import { expect, it } from 'vitest';
import { hasUnit } from '../src/data/generals';
import { useMap } from '../src/map/terrain';
import { damageEntity } from '../src/sim/combat';
import { execute } from '../src/sim/commands';
import type { World } from '../src/sim/types';
import { createMatch, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

const field = (map: 'duenen' | 'weltmeer' = 'duenen', country: 'grf' | 'japan' = 'grf'): World => {
  const w = createMatch(1, 5, [], ['panzer', 'panzer'], [country, 'usa'], { map });
  w.sandbox = w.revealAll = true;
  w.units = [];
  return w;
};

it('Sprengwagen gibt es nur bei der GRF, der Träger mit Sturzdrohnen gehört Japan', () => {
  expect(hasUnit('panzer', 'sprengwagen', 'grf')).toBe(true);
  expect(hasUnit('panzer', 'sprengwagen', 'usa')).toBe(false);
  const own = (c: 'japan' | 'usa'): string => {
    const w = createMatch(1, 5, [], ['panzer', 'panzer'], [c, 'usa'], { map: 'duenen' });
    return spawnUnit(w, 'traeger', 0, 100, 100).def.squadron!.type;
  };
  expect([own('japan'), own('usa')]).toEqual(['sturzdrohne', 'bordjet']);
});

it('der Sprengwagen fährt ans Ziel, explodiert einmal und trifft auch die Nachbarn, aber keine eigenen Leute', () => {
  const w = field();
  const hq = w.buildings.find((b) => b.team === 0)!;
  const car = spawnUnit(w, 'sprengwagen', 0, hq.x + 14, hq.z - 14);
  const tanks = [0, 1, 2].map((i) => spawnUnit(w, 'bulle', 1, hq.x + 44, hq.z - 14 + [0, 4.5, -4.5][i]!, { stance: 'ruhe' }));
  const own = spawnUnit(w, 'schuetze', 0, hq.x + 38, hq.z - 9, { stance: 'ruhe' });
  let blasts = 0;
  w.emit = (e) => void (e.type === 'impact' && e.weapon === 'ballistic' && blasts++);
  execute(w, 0, { type: 'attack', units: [car.id], target: tanks[0]!.id });
  run(w, 8);
  expect(car.dead).toBe(true);
  expect(blasts).toBe(1);
  expect(tanks.filter((t) => t.hp < t.maxHp).length).toBeGreaterThanOrEqual(2);
  expect(own.hp).toBe(own.maxHp);
});

it('gegen Gebäude funktioniert er genauso', () => {
  const w = field();
  const [own, foe] = [0, 1].map((t) => w.buildings.find((b) => b.team === t)!) as [World['buildings'][0], World['buildings'][0]];
  const car = spawnUnit(w, 'sprengwagen', 0, foe.x + (own.x - foe.x) * 0.25, foe.z + (own.z - foe.z) * 0.25);
  execute(w, 0, { type: 'attack', units: [car.id], target: foe.id });
  run(w, 12);
  expect(car.dead).toBe(true);
  expect(foe.hp).toBeLessThan(foe.maxHp - 200);
});

it('wird er vorher abgeschossen, trifft es die Schützen daneben schwächer', () => {
  const w = field();
  const hq = w.buildings.find((b) => b.team === 0)!;
  const car = spawnUnit(w, 'sprengwagen', 0, hq.x + 30, hq.z - 14, { stance: 'ruhe' });
  const [near, far] = [3, 14].map((d) => spawnUnit(w, 'bulle', 1, hq.x + 30 + d, hq.z - 14, { stance: 'ruhe' })) as [ReturnType<typeof spawnUnit>, ReturnType<typeof spawnUnit>];
  damageEntity(w, car, 9999, 'cannon', far);
  expect(near.maxHp - near.hp).toBeGreaterThan(60);
  expect(near.maxHp - near.hp).toBeLessThan(car.def.oneWay!.damage * 0.75);
  expect(far.hp).toBe(far.maxHp);
});

it('Sturzdrohnen starten vom Träger, stürzen sich ins Ziel und werden ersetzt', () => {
  const w = field('weltmeer', 'japan');
  useMap('weltmeer');
  const foe = w.buildings.find((b) => b.team === 1)!;
  const ship = spawnUnit(w, 'traeger', 0, 175 * 2 * 0.5, 175 * 2 * 0.5);
  run(w, 45);
  const drones = (): number => w.units.filter((u) => u.type === 'sturzdrohne' && !u.dead).length;
  expect(drones()).toBeGreaterThanOrEqual(5);
  execute(w, 0, { type: 'strike', units: [ship.id], target: foe.id });
  let least = 9;
  for (let i = 0; i < 40; i++) {
    run(w, 1);
    least = Math.min(least, drones());
  }
  expect(foe.hp).toBeLessThan(foe.maxHp - 300);
  expect(least).toBeLessThan(5);
  expect(w.units.every((u) => u.type !== 'bordjet')).toBe(true);
});
