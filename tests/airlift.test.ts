import { expect, it } from 'vitest';
import { AIRLIFT } from '../src/data/airlift';
import { CELL, WORLD } from '../src/map/terrain';
import { hubLoad, planesOf } from '../src/sim/airlift';
import { destroy } from '../src/sim/combat';
import { execute } from '../src/sim/commands';
import { canPlace } from '../src/sim/placement';
import { loadWorld, saveWorld } from '../src/sim/save';
import { step } from '../src/sim/step';
import type { Building, Team, Unit, World } from '../src/sim/types';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

/** Welt mit fertigem Transportflugplatz der Seite. */
function base(facing: 0 | 1 | 2 | 3 = 0, team: Team = 0, ai: Team[] = []): { w: World; hub: Building } {
  const w = createMatch(1, 5, ai, ['luft', 'panzer'], ['usa', 'russland'], { map: 'duenen', money: 9000 });
  w.sandbox = w.revealAll = true;
  w.units = [];
  const hq = w.buildings.find((b) => b.team === team)!;
  for (let r = 24; r < 150; r += 4) for (let a = 0; a < 24; a++) {
    const [x, z] = [hq.x + Math.sin(a / 3.8) * r, hq.z + Math.cos(a / 3.8) * r];
    if (canPlace(w, 'frachthof', x, z, undefined, facing)) return { w, hub: spawnBuilding(w, 'frachthof', team, x / CELL - 8, z / CELL - 8, true, facing) };
  }
  throw new Error('kein Platz');
}
const parked = (w: World, hub: Building): boolean => planesOf(w, hub).length === 4 && planesOf(w, hub).every((p) => p.flight!.phase === 'parked');
const until = (w: World, limit: number, done: () => boolean): number => {
  let t = 0;
  while (t < limit && !done()) {
    run(w, 0.5);
    t += 0.5;
  }
  return t;
};
const crowd = (w: World, hub: Building, count: number, type: Unit['type'] = 'schuetze'): Unit[] =>
  Array.from({ length: count }, (_, i) => spawnUnit(w, type, hub.team, hub.x + 24 + (i % 10) * (type === 'schuetze' ? 1.4 : 6), hub.z + 26 + Math.floor(i / 10) * (type === 'schuetze' ? 1.5 : 7)));
const board = (w: World, hub: Building, units: Unit[], house = hub.id): string => execute(w, hub.team, { type: 'garrison', units: units.map((u) => u.id), house });

it.each([0, 1, 2, 3] as const)('Ausrichtung %i: vier Flugzeuge kommen von der nächsten Kartenkante, landen und stehen auf ihren Plätzen', (facing) => {
  const { w, hub } = base(facing);
  until(w, 30, () => planesOf(w, hub).length === 1);
  const first = planesOf(w, hub)[0]!;
  const edge = Math.min(hub.x, WORLD - hub.x, hub.z, WORLD - hub.z);
  expect(first.x < 0 || first.z < 0 || first.x > WORLD || first.z > WORLD).toBe(true);
  expect(Math.hypot(first.x - hub.x, first.z - hub.z)).toBeLessThan(edge + AIRLIFT.outside + 25);
  expect(until(w, 140, () => parked(w, hub))).toBeLessThan(120);
  expect(new Set(planesOf(w, hub).map((p) => p.flight!.slot)).size).toBe(4);
  run(w, 30);
  expect(planesOf(w, hub)).toHaveLength(4);
});

it('zwanzig Soldaten oder vier Fahrzeuge je Flugzeug, der Rest füllt die nächsten, mehr passt nicht', () => {
  const { w, hub } = base();
  until(w, 140, () => parked(w, hub));
  const men = crowd(w, hub, 30);
  const cars = crowd(w, hub, 4, 'bulle').map((u) => Object.assign(u, { z: u.z + 14 }));
  expect(board(w, hub, [...men, ...cars])).toBe('');
  until(w, 90, () => hubLoad(w, hub).coming === 0);
  expect(hubLoad(w, hub).load).toBe(50);
  const loads = planesOf(w, hub).map((p) => p.occupants.map((o) => o.type));
  expect(loads.some((l) => l.length === 4 && l.every((t) => t === 'bulle'))).toBe(true);
  expect(loads.some((l) => l.length === 20)).toBe(true);
  expect(board(w, hub, crowd(w, hub, 40))).toBe('');
  until(w, 90, () => hubLoad(w, hub).coming === 0);
  expect(hubLoad(w, hub).load).toBe(80);
  expect(w.units.filter((u) => u.type === 'schuetze')).toHaveLength(10);
  expect(board(w, hub, crowd(w, hub, 2))).toContain('voll');
});

it('Einsatz: starten, in Formation fliegen, alle springen am Ziel, die Flugzeuge kommen zurück', () => {
  const { w, hub } = base(1);
  expect(execute(w, 0, { type: 'airborne', x: 200, z: 200 })).not.toBe('');
  until(w, 140, () => parked(w, hub));
  expect(execute(w, 0, { type: 'airborne', x: 200, z: 200 })).toContain('Schick erst Truppen');
  board(w, hub, [...crowd(w, hub, 44), ...crowd(w, hub, 3, 'fuchs').map((u) => Object.assign(u, { z: u.z + 14 }))]);
  until(w, 90, () => hubLoad(w, hub).coming === 0);
  const count = planesOf(w, hub).reduce((n, p) => n + p.occupants.length, 0);
  expect(count).toBe(47);
  expect(execute(w, 0, { type: 'airborne', x: 200, z: 200 })).toBe('');
  let falling = 0;
  let near = Infinity;
  until(w, 90, () => {
    const air = planesOf(w, hub).filter((p) => p.flight!.alt > 8);
    for (const a of air) for (const b of air) if (a.id < b.id) near = Math.min(near, Math.hypot(a.x - b.x, a.z - b.z, a.flight!.alt - b.flight!.alt));
    falling = Math.max(falling, w.units.filter((u) => u.fall > 0).length);
    return planesOf(w, hub).every((p) => !p.occupants.length) && w.units.every((u) => u.fall <= 0);
  });
  const landed = w.units.filter((u) => !u.def.hauler);
  expect(landed).toHaveLength(47);
  expect(falling).toBeGreaterThan(15);
  expect(near, 'Abstand in der Luft').toBeGreaterThan(5);
  expect(landed.every((u) => Math.hypot(u.x - 200, u.z - 200) < 45)).toBe(true);
  expect(until(w, 120, () => parked(w, hub))).toBeLessThan(110);
});

it('Aussteigen am Boden, Ersatz für Verluste, Speichern mit Truppen an Bord', () => {
  const { w, hub } = base();
  until(w, 140, () => parked(w, hub));
  board(w, hub, crowd(w, hub, 12));
  until(w, 60, () => hubLoad(w, hub).coming === 0);
  const plane = planesOf(w, hub).find((p) => p.occupants.length)!;
  expect(execute(w, 0, { type: 'evacuate', house: plane.id, who: 'schuetze' })).toBe('');
  run(w, 4);
  expect(plane.occupants).toHaveLength(11);
  const loaded = loadWorld(JSON.parse(JSON.stringify(saveWorld(w))))!;
  const same = loaded.buildings.find((b) => b.type === 'frachthof')!;
  expect(planesOf(loaded, same)).toHaveLength(4);
  expect(hubLoad(loaded, same).load).toBe(11);
  run(loaded, 5);
  expect(parked(loaded, same)).toBe(true);
  execute(w, 0, { type: 'evacuate', house: plane.id });
  run(w, 14);
  expect(plane.occupants).toHaveLength(0);
  expect(w.units.filter((u) => u.type === 'schuetze')).toHaveLength(12);
  destroy(w, plane, null);
  run(w, 1);
  expect(planesOf(w, hub)).toHaveLength(3);
  expect(until(w, 90, () => parked(w, hub))).toBeLessThan(80);
});

it('der Computer belädt seine Flugzeuge und lässt Truppen beim Gegner abspringen', () => {
  const { w, hub } = base(0, 1, [1]);
  w.ai[1]!.nextWave = 1e9;
  until(w, 140, () => parked(w, hub));
  crowd(w, hub, 36);
  const foe = w.buildings.find((b) => b.team === 0)!;
  let jumped = 0;
  const took = until(w, 240, () => {
    jumped = Math.max(jumped, w.units.filter((u) => u.team === 1 && u.fall > 0 && Math.hypot(u.x - foe.x, u.z - foe.z) < 90).length);
    return jumped > 6;
  });
  expect(jumped, `nach ${took} s`).toBeGreaterThan(6);
});

it('Gelandete Fallschirmjäger greifen von selbst an, ein eigener Befehl geht vor', () => {
  const w = createMatch(1, 5, [], ['luft', 'panzer'], ['usa', 'russland'], { map: 'duenen' });
  w.sandbox = w.revealAll = true;
  w.units = [];
  const foe = w.buildings.find((b) => b.team === 1)!;
  const jump = (dx: number): ReturnType<typeof spawnUnit> => spawnUnit(w, 'schuetze', 0, foe.x + dx, foe.z + 26, { fall: 6, raid: true });
  const [a, b] = [jump(0), jump(6)];
  while (a.fall > 0 || b.fall > 0) step(w);
  for (let i = 0; i < 60; i++) step(w);
  expect(a.order).toBe('attackMove');
  execute(w, 0, { type: 'stop', units: [b.id] });
  const before = foe.hp;
  const [x, z] = [b.x, b.z];
  for (let i = 0; i < 30 * 15; i++) step(w);
  expect(foe.hp).toBeLessThan(before);
  expect(b.raid).toBe(false);
  expect(Math.hypot(b.x - x, b.z - z)).toBeLessThan(8);
});
