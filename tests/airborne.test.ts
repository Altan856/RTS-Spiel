import { expect, it } from 'vitest';
import { CRITICAL } from '../src/data/weapons';
import { execute } from '../src/sim/commands';
import type { World } from '../src/sim/types';
import { createMatch, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

const field = (): World => {
  const w = createMatch(1, 5, [], ['luft', 'panzer'], ['usa', 'russland'], { map: 'duenen', money: 9000 });
  w.revealAll = true;
  w.units = [];
  return w;
};
const home = (w: World): World['buildings'][0] => w.buildings.find((b) => b.team === 0)!;
const riders = (types: string[]): World['units'][0]['occupants'] => types.map((type) => ({ type, hp: 90, xp: 0, rank: 0, cooldown: 0 }) as World['units'][0]['occupants'][0]);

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
    for (let i = 0; i < 70; i++) {
      run(w, 1);
      for (const f of foes) f.hp = f.maxHp;
    }
    return crits;
  };
  expect(CRITICAL.factor).toBeGreaterThan(1.5);
  expect(count('rakete')).toBeGreaterThan(2);
  expect(count('bulle')).toBe(0);
});
