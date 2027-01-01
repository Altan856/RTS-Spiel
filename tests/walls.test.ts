import { expect, it } from 'vitest';
import { BUILDINGS } from '../src/data/buildings';
import { WALLS } from '../src/data/walls';
import { CELL } from '../src/map/terrain';
import { damageEntity } from '../src/sim/combat';
import { execute } from '../src/sim/commands';
import { step } from '../src/sim/step';
import type { World } from '../src/sim/types';
import { covered, isWall, planWall, wallBetween, standing, wholeWall } from '../src/sim/walls';
import { createMatch, spawnBuilding, spawnUnit, TICK } from '../src/sim/world';

function match(): { w: World; x: number; z: number } {
  const w = createMatch(1, 4, []);
  w.sandbox = true;
  w.money[0] = 10000;
  const hq = w.buildings.find((b) => b.team === 0)!;
  spawnBuilding(w, 'kaserne', 0, hq.cellX + 8, hq.cellZ, true);
  // Erste freie Stelle für eine gerade Mauer aus acht Stücken
  for (let r = 10; r < 40; r += 2) for (let a = 0; a < 12; a++) {
    const [x, z] = [hq.x + Math.cos(a / 2) * r, hq.z + Math.sin(a / 2) * r];
    const p = planWall(w, 0, x, z, x + 7 * CELL, z);
    // Dahinter muss Platz für Soldaten sein
    const behind = [2, 3, 4, 5].every((k) => planWall(w, 0, x, z + k * CELL, x + 7 * CELL, z + k * CELL).count === 8);
    if (!p.problem && p.count === 8 && p.cells.length === 8 && behind) return { w, x, z };
  }
  throw new Error('kein Platz');
}
const walls = (w: World) => w.buildings.filter(isWall);
const run = (w: World, seconds: number): void => {
  for (let i = 0; i < seconds / TICK; i++) step(w);
};

it('kostet je Länge und wird Stück für Stück gebaut', () => {
  const { w, x, z } = match();
  const money = w.money[0]!;
  expect(execute(w, 0, { type: 'wall', lines: [[x, z, x + 7 * CELL, z]] })).toBe('');
  expect(walls(w)).toHaveLength(8);
  expect(money - w.money[0]!).toBe(8 * BUILDINGS.mauer.cost);
  let seconds = 0;
  const seen: number[] = [];
  while (walls(w).some((b) => !b.done) && seconds < 90) {
    run(w, 1);
    seconds++;
    seen.push(walls(w).filter((b) => b.done).length);
  }
  expect(walls(w).every((b) => b.done)).toBe(true);
  expect(seconds).toBeLessThan(60);
  expect(seen.some((n) => n > 0 && n < 8)).toBe(true);
  expect(wholeWall(w, walls(w)[3]!)).toHaveLength(8);
});

it('schließt niemanden ein und begrenzt die Länge', () => {
  const { w, x, z } = match();
  expect(planWall(w, 0, x, z, x + 900, z).cells.length).toBeLessThanOrEqual(WALLS.longest);
  const hq = w.buildings.find((b) => b.team === 0)!;
  const r = 13 * CELL;
  const corners = [[-r, -r], [r, -r], [r, r], [-r, r], [-r, -r]] as const;
  w.money[0] = 1e6;
  const answers = corners.slice(1).map(([a, b], i) => execute(w, 0, { type: 'wall', lines: [[hq.x + corners[i]![0], hq.z + corners[i]![1], hq.x + a, hq.z + b]] }));
  // Entweder bleibt von selbst eine Lücke, oder das letzte Stück wird abgelehnt: Heraus kommt man immer
  expect(planWall(w, 0, hq.x, hq.z + r, hq.x, hq.z + r).problem === '' || answers.length === 4).toBe(true);
  const out = spawnUnit(w, 'bulle', 0, hq.x + 14, hq.z + 14);
  execute(w, 0, { type: 'move', units: [out.id], x: x + 4, z: z + 60 > 200 ? z - 60 : z + 60 });
  const from = { x: out.x, z: out.z };
  run(w, 40);
  expect(Math.hypot(out.x - from.x, out.z - from.z)).toBeGreaterThan(25);
});

it('schützt Soldaten nur vor Schüssen von der anderen Seite', () => {
  const { w, x, z } = match();
  execute(w, 0, { type: 'wall', lines: [[x, z, x + 7 * CELL, z]] });
  for (const b of walls(w)) [b.done, b.progress, b.hp] = [true, 1, b.maxHp];
  const wall = walls(w)[3]!;
  // Oben ist alles besetzt, die nächsten stellen sich dahinter
  for (const b of walls(w)) b.occupants = Array.from({ length: 2 }, () => ({ type: 'schuetze' as const, hp: 70, xp: 0, rank: 0, cooldown: 99 }));
  const men = Array.from({ length: 6 }, (_, i) => spawnUnit(w, 'schuetze', 0, wall.x + i - 3, wall.z + 9));
  expect(execute(w, 0, { type: 'man', units: men.map((u) => u.id), wall: wall.id })).toBe('');
  run(w, 12);
  for (const u of men) {
    expect(u.z, 'steht auf seiner Seite').toBeGreaterThan(wall.z + 0.8);
    expect(covered(w, u, u.x, wall.z - 20), `${u.x - wall.x} ${u.z - wall.z}`).toBe(true);
    expect(covered(w, u, u.x, wall.z + 25)).toBe(false);
  }
  const foe = spawnUnit(w, 'schuetze', 1, men[0]!.x, wall.z - 15);
  const [a, b] = [men[0]!, men[1]!];
  a.hp = b.hp = 1000;
  damageEntity(w, a, 50, 'mg', foe);
  foe.z = wall.z + 25;
  damageEntity(w, b, 50, 'mg', foe);
  expect((1000 - a.hp) / (1000 - b.hp)).toBeCloseTo(WALLS.cover.share, 2);
});

it('gibt den Weg frei, wenn ein Stück fällt, und zählt nicht als Basis', () => {
  const { w, x, z } = match();
  execute(w, 0, { type: 'wall', lines: [[x, z, x + 7 * CELL, z]] });
  const b = walls(w)[2]!;
  const cell = w.occupied.indexOf(b.id);
  expect(cell).toBeGreaterThan(0);
  damageEntity(w, b, 1e6, 'cannon', spawnUnit(w, 'bulle', 1, x, z - 20));
  run(w, 0.2);
  expect(w.occupied[cell]).toBe(0);
  expect(walls(w)).toHaveLength(7);
  for (const o of w.buildings) if (o.team === 0 && !isWall(o)) o.dead = true;
  w.buildings = w.buildings.filter((o) => !o.dead);
  expect(standing(w, false)).toBe(false);
});

it('hält Kugeln und Granaten des Gegners auf, Artillerie kommt darüber, die eigene Seite schießt hindurch', () => {
  const { w, x, z } = match();
  const hq = w.buildings.find((b) => b.team === 0)!;
  w.revealAll = true;
  const cells = [0, 1, 2, 3, 4, 5, 6].map((i) => spawnBuilding(w, 'mauer', 0, Math.floor(x / CELL) + i, Math.floor(z / CELL), true));
  const wall = cells[3]!;
  const mine = spawnUnit(w, 'bulle', 0, wall.x, wall.z + 5);
  const tank = spawnUnit(w, 'bulle', 1, wall.x, wall.z - 5);
  const gun = spawnUnit(w, 'haubitze', 1, wall.x, wall.z - 20);
  expect(wallBetween(w, tank, mine, 'cannon')).toBe(wall);
  expect(wallBetween(w, mine, tank, 'cannon')).toBeNull();
  expect(wallBetween(w, gun, mine, 'artillery')).toBeNull();
  // Hohe Gebäude ragen darüber hinaus
  expect(wallBetween(w, tank, hq, 'cannon')).toBeNull();
  const before = mine.hp;
  for (const u of [mine, gun]) u.stance = 'ruhe';
  execute(w, 1, { type: 'attack', units: [tank.id], target: mine.id });
  run(w, 1.5);
  expect(mine.hp).toBe(before);
  expect(wall.hp).toBeLessThan(wall.maxHp);
});

it('Soldaten steigen auf die Mauer, schießen von oben, und kommen wieder herunter', () => {
  const { w, x, z } = match();
  w.revealAll = true;
  const pieces = [0, 1, 2, 3, 4, 5, 6].map((i) => spawnBuilding(w, 'mauer', 0, Math.floor(x / CELL) + i, Math.floor(z / CELL), true));
  const men = Array.from({ length: 10 }, (_, i) => spawnUnit(w, 'schuetze', 0, pieces[0]!.x + i * 1.2, pieces[0]!.z + 7));
  expect(execute(w, 0, { type: 'man', units: men.map((u) => u.id), wall: pieces[3]!.id })).toBe('');
  run(w, 9);
  const up = (): number => pieces.reduce((n, b) => n + b.occupants.length, 0);
  expect(up()).toBe(10);
  expect(Math.max(...pieces.map((b) => b.occupants.length))).toBe(2);
  const foe = spawnUnit(w, 'schuetze', 1, pieces[3]!.x, pieces[3]!.z - 12);
  foe.stance = 'ruhe';
  run(w, 5);
  expect(foe.dead).toBe(true);
  execute(w, 0, { type: 'evacuate', house: pieces[3]!.id });
  expect(up()).toBe(8);
});
