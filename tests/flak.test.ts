import { expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { FLAK } from '../src/data/flak';
import { Flak, type Stray } from '../src/render/flak';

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
