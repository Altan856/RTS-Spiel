import { expect, it } from 'vitest';
import { intrudersOf } from '../src/app/intruders';
import { AI } from '../src/data/ai';
import { DIFFICULTIES } from '../src/data/difficulty';
import { MARKING } from '../src/data/rules';
import { attacks, mayAttack } from '../src/ai/turns';
import { WORLD } from '../src/map/terrain';
import { damageEntity } from '../src/sim/combat';
import type { World } from '../src/sim/types';
import { createMatch, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

const field = (): World => {
  const w = createMatch(1, 3, [], ['panzer', 'panzer'], ['usa', 'russland'], { map: 'duenen', truce: 0 });
  w.sandbox = w.revealAll = true;
  w.units = [];
  return w;
};

it('die Aufklärungsdrohne markiert Feinde, markierte nehmen mehr Schaden', () => {
  const w = field();
  const c = WORLD / 2;
  const [near, far] = [c + 12, c + 60].map((z) => spawnUnit(w, 'bulle', 1, c, z, { stance: 'ruhe' }));
  const tank = spawnUnit(w, 'bulle', 0, c, c - 60, { stance: 'ruhe' });
  spawnUnit(w, 'spaeher', 0, c, c);
  run(w, 2.5);
  expect(near!.marked!.until).toBeGreaterThan(w.time);
  expect(far!.marked).toBeUndefined();
  for (const u of [near!, far!]) damageEntity(w, u, 40, 'cannon', { ...tank, x: u.x, z: u.z + 5 } as typeof tank);
  expect(near!.maxHp - near!.hp).toBeCloseTo((far!.maxHp - far!.hp) * MARKING.bonus, 1);
});

it('Feinde in der eigenen Basis werden gemeldet, solange sie da sind', () => {
  const w = field();
  const hq = w.buildings.find((b) => b.team === 0)!;
  const foe = spawnUnit(w, 'bulle', 1, hq.x + 14, hq.z, { stance: 'ruhe' });
  const away = spawnUnit(w, 'bulle', 1, WORLD / 2, WORLD / 2, { stance: 'ruhe' });
  spawnUnit(w, 'bulle', 0, hq.x, hq.z + 14, { stance: 'ruhe' });
  expect(intrudersOf(w)).toEqual([foe]);
  foe.dead = true;
  expect(intrudersOf(w)).toEqual([]);
  expect(away.dead).toBe(false);
});

it('auf „Normal“ wechseln sich verbündete Gegner ab, später gemeinsam mit Warnung, auf „Schwer“ sofort', () => {
  const match = (d: 1 | 2): World => createMatch(d, 5, [1, 2], ['panzer', 'panzer', 'luft'], ['usa', 'russland', 'china'], { map: 'duenen', truce: 0, sides: [0, 1, 1] });
  const w = match(1);
  let warned = 0;
  w.emit = (e) => void (e.type === 'jointAttack' && warned++);
  const { turnGap, turnsUntil } = DIFFICULTIES[1];
  w.time = 300;
  expect(mayAttack(w, 1)).toBe(true);
  attacks(w, 1);
  w.time += turnGap / 2;
  expect(mayAttack(w, 2)).toBe(false);
  w.time += turnGap;
  // Jetzt ist der andere dran, nicht noch einmal derselbe
  expect(mayAttack(w, 2)).toBe(true);
  expect(mayAttack(w, 1)).toBe(false);
  expect(warned).toBe(0);
  w.time = turnsUntil + 100;
  attacks(w, 1);
  expect(mayAttack(w, 2)).toBe(true);
  w.time += AI.joint.within / 2;
  attacks(w, 2);
  expect(warned).toBe(1);
  const hard = match(2);
  hard.time = 300;
  attacks(hard, 1);
  expect(mayAttack(hard, 2)).toBe(true);
});
