import { expect, it, onTestFinished } from 'vitest';
import { FATAL } from '../src/data/weapons';
import { Rng } from '../src/core/rng';
import { FLAK } from '../src/data/flak';
import { Flak, type Stray } from '../src/render/flak';
import { step } from '../src/sim/step';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';

it('jeder Fehlschuss zerplatzt neben dem Flugzeug, nie daran und nie erst irgendwo', () => {
  const rng = new Rng(5);
  const misses: number[] = [];
  for (let round = 0; round < 60; round++) {
    const flak = new Flak(() => rng.next());
    const plane = { x: 20 + rng.next() * 10, y: 13, z: 5 };
    const speed = rng.next() < 0.5 ? 9 : 24;
    flak.launch({ x: 0, y: 3, z: 0 }, 1.3, plane, 3);
    expect(flak.flying).toHaveLength(3);
    let started = 0;
    const burst = (s: Stray): void => {
      misses.push(Math.hypot(s.x - plane.x, s.y - plane.y, s.z - plane.z));
      expect(s.y).toBeGreaterThan(1);
    };
    for (let i = 0; i < 60 * 6 && flak.flying.length; i++) {
      plane.x -= speed / 60;
      flak.step(1 / 60, burst, () => started++);
    }
    expect(flak.flying).toHaveLength(0);
    expect(started).toBe(3);
  }
  misses.sort((a, b) => a - b);
  expect(misses[0]).toBeGreaterThan(1.6);
  // Fast alle so nah, dass sie dem Flugzeug gelten
  expect(misses[Math.floor(misses.length * 0.9)]).toBeLessThan(14);
});

it('bleibt auch bei großem Luftangriff begrenzt', () => {
  const flak = new Flak();
  for (let i = 0; i < 60; i++) flak.launch({ x: 0, y: 3, z: 0 }, 0, { x: 30, y: 13, z: 0 }, 3);
  expect(flak.flying.length).toBeLessThanOrEqual(FLAK.most);
});

it('Flugabwehr schießt weiter als früher, trifft außen aber selten und nah am meisten', () => {
  // Gemessen wird der Schaden, Volltreffer würden den Test-Hubschrauber sofort vernichten
  const { kinds } = FATAL;
  FATAL.kinds = {};
  onTestFinished(() => void (FATAL.kinds = kinds));
  const dealt = (type: 'flak' | 'luftabwehr', away: number): number => {
    const w = createMatch(1, 5, [], ['luft', 'panzer'], ['usa', 'russland'], { map: 'duenen' });
    w.sandbox = w.revealAll = true;
    w.units = [];
    const hq = w.buildings.find((b) => b.team === 0)!;
    const tower = spawnBuilding(w, type, 0, hq.cellX - 6, hq.cellZ, true);
    const { range, sure } = tower.def.weapon!;
    expect(range).toBeGreaterThan(sure! * 1.3);
    const a = Math.atan2(200 - tower.x, 200 - tower.z);
    const heli = spawnUnit(w, 'lastenheli', 1, tower.x + Math.sin(a) * away, tower.z + Math.cos(a) * away, { stance: 'ruhe' });
    heli.flares = 0;
    heli.maxHp = heli.hp = 1e6;
    for (let i = 0; i < 30 * 40; i++) {
      [heli.x, heli.z, heli.flares, heli.flareIn] = [tower.x + Math.sin(a) * away, tower.z + Math.cos(a) * away, 0, 99];
      step(w);
    }
    return 1e6 - heli.hp;
  };
  for (const [type, near, edge, far] of [['flak', 18, 46, 70], ['luftabwehr', 15, 38, 57]] as const) {
    const [n, e, f] = [dealt(type, near), dealt(type, edge), dealt(type, far)];
    expect(n, `${type} nah`).toBeGreaterThan(e);
    // Knapp daneben kostet durch Splitter auch etwas, deshalb ist der Abstand nicht riesig
    expect(e, `${type} am Rand des sicheren Bereichs`).toBeGreaterThan(f * 1.3);
    expect(f, `${type} ganz außen`).toBeGreaterThan(0);
  }
});
