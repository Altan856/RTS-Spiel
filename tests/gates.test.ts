import { expect, it } from 'vitest';
import { BUILDINGS } from '../src/data/buildings';
import { WALLS } from '../src/data/walls';
import { CELL, cellAt } from '../src/map/terrain';
import { execute } from '../src/sim/commands';
import { loadWorld, saveWorld } from '../src/sim/save';
import type { Building, World } from '../src/sim/types';
import { isWall, planWalls, type WallLine } from '../src/sim/walls';
import { buildingDefOf, createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

const walls = (w: World): Building[] => w.buildings.filter(isWall);
const finish = (w: World): void => {
  for (const b of walls(w)) [b.done, b.progress, b.hp] = [true, 1, b.maxHp];
};
/** Ring aus Mauern um eine freie Stelle in der Wüste. */
function ring(): { w: World; x: number; z: number; r: number } {
  const w = createMatch(1, 5, [], ['luft', 'panzer'], ['usa', 'russland'], { map: 'duenen', money: 90000 });
  w.sandbox = w.revealAll = true;
  const hq = w.buildings.find((b) => b.team === 0)!;
  spawnBuilding(w, 'kaserne', 0, hq.cellX - 12, hq.cellZ, true);
  w.units = w.units.filter((u) => u.type === 'bulldozer' && u.team === 0);
  const r = 8 * CELL;
  for (let d = 40; d < 160; d += 4) for (let a = 0; a < 16; a++) {
    const [x, z] = [hq.x + Math.sin(a) * d, hq.z + Math.cos(a) * d];
    if (x < 40 || z < 40 || w.houses.some((h) => Math.hypot(h.x - x, h.z - z) < 40)) continue;
    const lines: WallLine[] = [[x - r, z - r, x + r, z - r], [x + r, z - r, x + r, z + r], [x + r, z + r, x - r, z + r], [x - r, z + r, x - r, z - r]];
    if (planWalls(w, 0, lines, false).count !== 64) continue;
    const money = w.money[0]!;
    expect(execute(w, 0, { type: 'wall', lines })).toBe('');
    expect(money - w.money[0]!).toBe(64 * buildingDefOf(w, 0, 'mauer').cost + WALLS.gate.cost);
    finish(w);
    return { w, x, z, r };
  }
  throw new Error('kein Platz');
}

it('ein geschlossener Ring bekommt von selbst ein Tor, eigene Panzer kommen hinein und heraus', () => {
  const { w, x, z, r } = ring();
  expect(walls(w).filter((b) => b.gate)).toHaveLength(WALLS.gate.pieces);
  const tank = spawnUnit(w, 'bulle', 0, x, z);
  execute(w, 0, { type: 'move', units: [tank.id], x: x + r + 30, z });
  run(w, 30);
  expect(Math.hypot(tank.x - x - r - 30, tank.z - z)).toBeLessThan(4);
  const men = [0, 1, 2, 3].map((i) => spawnUnit(w, 'schuetze', 0, tank.x + i, tank.z + 5));
  execute(w, 0, { type: 'move', units: [tank.id, ...men.map((u) => u.id)], x, z });
  run(w, 45);
  for (const u of [tank, ...men]) expect(Math.max(Math.abs(u.x - x), Math.abs(u.z - z)), u.type).toBeLessThan(r);
});

it('Gegner kommen nicht durch, sondern schießen sich den Weg frei', () => {
  const { w, x, z, r } = ring();
  const doors = walls(w).filter((b) => b.gate);
  const foes = [0, 1, 2].map((i) => spawnUnit(w, 'bulle', 1, x + r + 26 + i * 5, z + 6));
  execute(w, 1, { type: 'attackMove', units: foes.map((u) => u.id), x, z });
  let through = false;
  for (let i = 0; i < 90 && doors.every((b) => !b.dead); i++) {
    run(w, 1);
    through ||= foes.some((u) => Math.max(Math.abs(u.x - x), Math.abs(u.z - z)) < r - 1);
  }
  expect(through, 'vor dem Aufschießen drinnen').toBe(false);
  expect(doors.some((b) => b.dead)).toBe(true);
  // Unterwegs nehmen sie noch mit, was in Schussweite steht
  run(w, 75);
  expect(foes.some((u) => Math.max(Math.abs(u.x - x), Math.abs(u.z - z)) < r)).toBe(true);
});

it('Tor nachträglich einbauen, wieder zumauern und speichern', () => {
  const { w, x, z, r } = ring();
  const piece = walls(w).find((b) => Math.abs(b.x - x) < 1.5 && Math.abs(b.z - (z + r)) < 2 && !b.gate) ?? walls(w).find((b) => Math.abs(b.z - z) < 1.5 && !b.gate)!;
  const money = w.money[0]!;
  expect(execute(w, 0, { type: 'gate', wall: piece.id })).toBe('');
  expect(money - w.money[0]!).toBe(WALLS.gate.cost);
  expect(walls(w).filter((b) => b.gate)).toHaveLength(2 * WALLS.gate.pieces);
  const loaded = loadWorld(JSON.parse(JSON.stringify(saveWorld(w))))!;
  expect(loaded.gates).toBe(6);
  expect(loaded.buildings.filter((b) => b.gate).every((b) => b.maxHp > BUILDINGS.mauer.hp * 1.5 && loaded.gateAt[cellAt(b.x, b.z)] === 1)).toBe(true);
  const fresh = walls(w).filter((b) => b.gate).reduce((a, b) => (Math.hypot(b.x - piece.x, b.z - piece.z) < Math.hypot(a.x - piece.x, a.z - piece.z) ? b : a));
  expect(execute(w, 0, { type: 'gate', wall: fresh.id })).toBe('');
  expect(walls(w).filter((b) => b.gate)).toHaveLength(WALLS.gate.pieces);
  // Das letzte Tor darf nicht zu, sonst wäre der Ring dicht
  expect(execute(w, 0, { type: 'gate', wall: walls(w).find((b) => b.gate)!.id })).toContain('niemand mehr durch');
});

it('der Computer mauert sich mit Tor ein, seine Truppen und Sammler kommen weiter hinaus', () => {
  const w = createMatch(1, 4, [1], ['luft', 'panzer'], ['usa', 'russland'], { map: 'duenen', money: 9000 });
  w.sandbox = true;
  w.ai[1]!.nextWave = 1e9;
  let seconds = 0;
  const own = (): Building[] => walls(w).filter((b) => b.team === 1);
  for (; seconds < 420 && !own().some((b) => b.gate && b.done); seconds += 5) {
    w.money[1] = Math.max(w.money[1]!, 6000);
    run(w, 5);
  }
  expect(own().filter((b) => b.gate).length, `nach ${seconds} s`).toBe(WALLS.gate.pieces);
  expect(own().length).toBeGreaterThan(10);
  const hq = w.buildings.find((b) => b.team === 1)!;
  const tank = spawnUnit(w, 'bulle', 1, hq.x + 14, hq.z + 14);
  const foe = w.buildings.find((b) => b.team === 0)!;
  const before = Math.hypot(tank.x - foe.x, tank.z - foe.z);
  execute(w, 1, { type: 'move', units: [tank.id], x: foe.x + 30, z: foe.z });
  run(w, 40);
  expect(before - Math.hypot(tank.x - foe.x, tank.z - foe.z)).toBeGreaterThan(80);
});
