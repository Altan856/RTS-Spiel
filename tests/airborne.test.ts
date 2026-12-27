import { expect, it } from 'vitest';
import { AIRBORNE } from '../src/data/sorties';
import { CRITICAL } from '../src/data/weapons';
import { destroy } from '../src/sim/combat';
import { execute } from '../src/sim/commands';
import type { World } from '../src/sim/types';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

const field = (): World => {
  const w = createMatch(1, 5, [], ['luft', 'panzer'], ['usa', 'russland'], { map: 'duenen', money: 9000 });
  w.revealAll = true;
  w.units = [];
  return w;
};
const home = (w: World): World['buildings'][0] => w.buildings.find((b) => b.team === 0)!;
const riders = (types: string[]): World['units'][0]['occupants'] => types.map((type) => ({ type, hp: 90, xp: 0, rank: 0, cooldown: 0 }) as World['units'][0]['occupants'][0]);

it('Luftlandestaffel: vier Flugzeuge, zwanzig Soldaten und vier Fahrzeuge am Schirm, kostet Geld und braucht Pause', () => {
  const w = field();
  const hq = home(w);
  expect(execute(w, 0, { type: 'airborne', x: 150, z: 150 })).toContain('Dafür brauchst du');
  spawnBuilding(w, 'flugfeld', 0, hq.cellX - 4, hq.cellZ + 14, true);
  spawnBuilding(w, 'kaserne', 0, hq.cellX - 12, hq.cellZ, true);
  expect(execute(w, 0, { type: 'airborne', x: 150, z: 150 })).toBe('');
  expect(w.money[0]).toBeLessThan(9000 - AIRBORNE.cost + 50);
  expect(w.units.filter((u) => u.sortie)).toHaveLength(AIRBORNE.planes);
  let falling = 0;
  let heavy = 0;
  for (let i = 0; i < 40; i++) {
    run(w, 0.5);
    falling = Math.max(falling, w.units.filter((u) => u.fall > 0 && !u.onRope).length);
    heavy = Math.max(heavy, w.units.filter((u) => u.fall > 0 && u.def.armor === 'vehicle').length);
  }
  const men = w.units.filter((u) => u.team === 0 && u.def.armor === 'infantry');
  expect(men).toHaveLength(AIRBORNE.planes * AIRBORNE.stick.length);
  const cars = w.units.filter((u) => u.team === 0 && u.def.armor === 'vehicle');
  expect(cars.map((u) => u.type).sort()).toEqual([...AIRBORNE.vehicles].sort());
  expect(heavy).toBeGreaterThan(1);
  expect(cars.every((u) => Math.hypot(u.x - 150, u.z - 150) < 40)).toBe(true);
  // Unten angekommen fahren sie los
  execute(w, 0, { type: 'move', units: [cars[0]!.id], x: 180, z: 150 });
  const from = [cars[0]!.x, cars[0]!.z] as const;
  run(w, 3);
  expect(Math.hypot(cars[0]!.x - from[0], cars[0]!.z - from[1])).toBeGreaterThan(5);
  expect(falling).toBeGreaterThan(8);
  expect(men.every((u) => Math.hypot(u.x - 150, u.z - 150) < 32)).toBe(true);
  expect(execute(w, 0, { type: 'airborne', x: 150, z: 150 })).toContain('noch nicht zurück');
});

it('wer vorher abgeschossen wird, setzt niemanden ab', () => {
  const w = field();
  const hq = home(w);
  spawnBuilding(w, 'flugfeld', 0, hq.cellX - 4, hq.cellZ + 14, true);
  spawnBuilding(w, 'kaserne', 0, hq.cellX - 12, hq.cellZ, true);
  execute(w, 0, { type: 'airborne', x: 150, z: 150 });
  destroy(w, w.units.find((u) => u.sortie)!, null);
  run(w, 20);
  expect(w.units.filter((u) => u.def.armor === 'infantry')).toHaveLength((AIRBORNE.planes - 1) * AIRBORNE.stick.length);
});

it('einzeln aussteigen: genau einer der gewünschten Art, die anderen bleiben sitzen', () => {
  const w = field();
  const hq = home(w);
  const truck = spawnUnit(w, 'transporter', 0, hq.x + 24, hq.z + 10);
  truck.occupants = riders(['schuetze', 'rakete', 'schuetze']);
  expect(execute(w, 0, { type: 'evacuate', house: truck.id, who: 'rakete' })).toBe('');
  expect(truck.occupants.map((o) => o.type)).toEqual(['schuetze', 'schuetze']);
  expect(w.units.filter((u) => u.type === 'rakete')).toHaveLength(1);
  expect(execute(w, 0, { type: 'evacuate', house: truck.id, who: 'rakete' })).toContain('nicht an Bord');
  const heli = spawnUnit(w, 'lastenheli', 0, hq.x + 40, hq.z - 20);
  heli.occupants = riders(['schuetze', 'schuetze', 'schuetze', 'schuetze']);
  execute(w, 0, { type: 'evacuate', house: heli.id, who: 'schuetze' });
  run(w, 6);
  expect(heli.occupants).toHaveLength(3);
  expect(heli.dropping).toBe(false);
});

it('im Flug springen sie aus dem Hubschrauber mit Fallschirmen ab, er fliegt weiter', () => {
  const w = field();
  const hq = home(w);
  const heli = spawnUnit(w, 'lastenheli', 0, hq.x + 30, hq.z);
  heli.occupants = riders(Array.from({ length: 8 }, () => 'schuetze'));
  execute(w, 0, { type: 'move', units: [heli.id], x: hq.x + 110, z: hq.z });
  run(w, 2);
  const from = heli.x;
  execute(w, 0, { type: 'evacuate', house: heli.id });
  run(w, 3.4);
  const men = w.units.filter((u) => u.type === 'schuetze');
  expect(men.length).toBeGreaterThanOrEqual(7);
  expect(men.every((u) => !u.onRope)).toBe(true);
  expect(heli.x).toBeGreaterThan(from + 20);
  run(w, 8);
  expect(heli.occupants).toHaveLength(0);
  expect(Math.max(...men.map((u) => u.x)) - Math.min(...men.map((u) => u.x))).toBeGreaterThan(12);
});

it('Raketen landen manchmal kritische Treffer, Kanonen nicht', () => {
  const count = (type: 'rakete' | 'bulle'): number => {
    const w = field();
    w.sandbox = true;
    const hq = home(w);
    let crits = 0;
    w.emit = (e) => void (e.type === 'critical' && crits++);
    for (let i = 0; i < 6; i++) spawnUnit(w, type, 0, hq.x + 30 + i * 5, hq.z);
    const foes = [0, 1, 2].map((i) => spawnUnit(w, 'koloss', 1, hq.x + 32 + i * 8, hq.z + 11, { stance: 'ruhe' }));
    for (let i = 0; i < 40; i++) {
      run(w, 1);
      for (const f of foes) f.hp = f.maxHp;
    }
    return crits;
  };
  expect(CRITICAL.factor).toBeGreaterThan(1.5);
  expect(count('rakete')).toBeGreaterThan(4);
  expect(count('bulle')).toBe(0);
});
