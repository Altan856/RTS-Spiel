import { describe, expect, it } from 'vitest';
import { CELL, cellAt, CELLS, cellX, cellZ, SEA_ROOM } from '../src/map/terrain';
import { crewOf } from '../src/sim/carrier';
import { destroy } from '../src/sim/combat';
import { execute } from '../src/sim/commands';
import { escortsOf } from '../src/sim/escort';
import { inOpenSea, whyNotHere } from '../src/sim/placement';
import { step } from '../src/sim/step';
import type { Building, Unit, World } from '../src/sim/types';
import type { UnitType } from '../src/data/units';
import type { MapType } from '../src/data/map';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { openWater } from './helpers';

const run = (w: World, seconds: number): void => {
  for (let i = 0; i < seconds * 30; i++) step(w);
};

/** Partie mit eigenem Hafen am nächsten erlaubten Platz. */
function port(map: MapType): { w: World; hq: Building; port: Building } {
  const w = createMatch(1, 7, [], ['panzer', 'panzer'], ['usa', 'russland'], { map, money: 1e6, truce: 0 });
  w.sandbox = w.revealAll = true;
  const hq = w.buildings.find((b) => b.team === 0)!;
  const [x, z] = Array.from({ length: CELLS }, (_, c) => [cellX(c), cellZ(c)] as const).sort((a, b) => Math.hypot(a[0] - hq.x, a[1] - hq.z) - Math.hypot(b[0] - hq.x, b[1] - hq.z)).find(([a, b]) => whyNotHere(w, 'werft', a, b) === '')!;
  const yard = spawnBuilding(w, 'werft', 0, Math.floor(x / CELL), Math.floor(z / CELL), true);
  for (let i = 0; i < 4; i++) spawnBuilding(w, 'kraftwerk', 0, hq.cellX - 12 + i * 6, hq.cellZ - 14, true);
  spawnBuilding(w, 'labor', 0, hq.cellX + 12, hq.cellZ, true);
  return { w, hq, port: yard };
}
function build(w: World, yard: Building, types: UnitType[]): Unit[] {
  for (const unit of types) {
    expect(execute(w, 0, { type: 'train', unit })).toBe('');
    while (yard.queue.length) {
      yard.queueProgress = Math.min(1, yard.queueProgress + 0.02);
      step(w);
    }
    run(w, 4);
  }
  return w.units.filter((u) => u.team === 0 && u.def.armor === 'ship');
}

describe('Hafen und Schiffe', () => {
  it('neue Schiffe liegen im offenen Meer, räumen den Kai und fahren zusammen aus, ohne zu kreiseln', () => {
    const { w, port: yard } = port('archipel');
    const ships = build(w, yard, ['zerstoerer', 'kreuzer', 'patrouille', 'zerstoerer']);
    expect(ships.length).toBe(4);
    for (const u of ships) expect(inOpenSea(cellAt(u.x, u.z))).toBe(true);
    run(w, 25);
    for (const u of ships) expect(Math.hypot(u.x - yard.x, u.z - yard.z)).toBeGreaterThan(30);
    const goal = Array.from({ length: CELLS }, (_, c) => c).filter((c) => SEA_ROOM[c]! >= 10 && inOpenSea(c)).sort((a, b) => Math.abs(Math.hypot(cellX(a) - yard.x, cellZ(a) - yard.z) - 150) - Math.abs(Math.hypot(cellX(b) - yard.x, cellZ(b) - yard.z) - 150))[0]!;
    execute(w, 0, { type: 'move', units: ships.map((u) => u.id), x: cellX(goal), z: cellZ(goal) });
    const turned = ships.map(() => 0);
    for (let i = 0; i < 70 * 30; i++) {
      const before = ships.map((u) => u.heading);
      step(w);
      ships.forEach((u, k) => (turned[k]! += Math.abs(Math.atan2(Math.sin(u.heading - before[k]!), Math.cos(u.heading - before[k]!)))));
    }
    for (const u of ships) expect(Math.hypot(u.x - cellX(goal), u.z - cellZ(goal))).toBeLessThan(75);
    // Früher drehten sich einzelne Schiffe mehr als fünfmal im Kreis
    expect(Math.max(...turned)).toBeLessThan(Math.PI * 2 * 2);
  }, 60000);

  it('das Landungsboot holt Soldaten und Panzer am Strand ab', () => {
    const { w, hq, port: yard } = port('ozean');
    const boats = build(w, yard, ['landungsboot', 'landungsboot']);
    run(w, 12);
    const [x, z] = [hq.x + (yard.x - hq.x) * 0.45, hq.z + (yard.z - hq.z) * 0.45];
    const foot = Array.from({ length: 10 }, (_, i) => spawnUnit(w, 'schuetze', 0, x + (i % 5) * 1.6, z + Math.floor(i / 5) * 1.6));
    const tanks = [0, 1].map((i) => spawnUnit(w, 'bulle', 0, x + 10 + i * 5, z));
    run(w, 1);
    expect(execute(w, 0, { type: 'garrison', units: foot.map((u) => u.id), house: boats[0]!.id })).toBe('');
    expect(execute(w, 0, { type: 'garrison', units: tanks.map((u) => u.id), house: boats[1]!.id })).toBe('');
    run(w, 50);
    expect(boats.map((b) => b.occupants.length)).toEqual([10, 2]);
  }, 60000);

  it('sinkt der Träger, kämpfen fliegende Jets bis zur letzten Rakete, nehmen keine Befehle mehr an und verschwinden', () => {
    const w = createMatch(0, 5, [], [null, null], ['usa', 'russland'], { map: 'ozean', truce: 0 });
    w.revealAll = true;
    const c = openWater();
    const ship = spawnUnit(w, 'traeger', 0, cellX(c), cellZ(c));
    const foe = spawnUnit(w, 'schlachtschiff', 1, cellX(c) + 60, cellZ(c), { stance: 'ruhe' });
    foe.hp = foe.maxHp = 1e6;
    run(w, 14);
    const crew = crewOf(w, ship);
    const flying = crew.filter((u) => ['fly', 'home', 'final'].includes(u.flight!.phase));
    expect(flying.length).toBeGreaterThan(0);
    // Ein Flughafen mit freien Plätzen darf sie nicht aufnehmen
    const hq = w.buildings.find((b) => b.team === 0)!;
    const field = spawnBuilding(w, 'flugfeld', 0, hq.cellX + 14, hq.cellZ, true);
    foe.stance = 'ruhe';
    destroy(w, ship, null);
    run(w, 0.2);
    expect(crew.filter((u) => !u.dead).length).toBeLessThanOrEqual(flying.length);
    const left = crew.filter((u) => !u.dead);
    expect(left.every((u) => u.stray)).toBe(true);
    execute(w, 0, { type: 'move', units: left.map((u) => u.id), x: 40, z: 40 });
    expect(left.every((u) => u.order !== 'move')).toBe(true);
    let landed = false;
    for (let i = 0; i < 150 * 30 && left.some((u) => !u.dead); i++) {
      step(w);
      landed ||= left.some((u) => u.flight!.base === field.id);
    }
    expect(landed).toBe(false);
    expect(left.every((u) => u.dead)).toBe(true);
    expect(foe.hp).toBeLessThan(foe.maxHp);
  }, 60000);

  it('zwei Träger bilden einen gemeinsamen Verband, einzeln weggeschickte Schiffe bleiben weg', () => {
    const w = createMatch(0, 5, [], [null, null], ['usa', 'russland'], { map: 'ozean', truce: 0 });
    w.revealAll = true;
    const c = openWater();
    const [x, z] = [cellX(c), cellZ(c)];
    const carriers = [0, 1].map((i) => spawnUnit(w, 'traeger', 0, x, z + i * 34, { heading: Math.PI / 2 }));
    const escorts = [0, 1, 2, 3].map((i) => spawnUnit(w, 'zerstoerer', 0, x + (i % 2 ? 45 : -45), z - 20 + i * 24, { heading: Math.PI / 2 }));
    execute(w, 0, { type: 'move', units: carriers.map((u) => u.id), x: x + 120, z });
    const lead = carriers.find((u) => !u.escort)!;
    expect(escortsOf(w, lead).length).toBe(5);
    run(w, 45);
    expect(Math.hypot(carriers[0]!.x - carriers[1]!.x, carriers[0]!.z - carriers[1]!.z)).toBeLessThan(60);
    execute(w, 0, { type: 'move', units: [escorts[0]!.id], x: x + 60, z });
    run(w, 1);
    execute(w, 0, { type: 'move', units: carriers.map((u) => u.id), x: x + 60, z });
    expect(escorts[0]!.escort).toBeNull();
  }, 60000);
});
