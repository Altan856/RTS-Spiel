import { expect, it } from 'vitest';
import { Benchmark } from '../src/app/benchmark';
import { BENCHMARK } from '../src/data/graphics';
import { freeSpot } from '../src/sim/collision';
import { execute } from '../src/sim/commands';
import { step } from '../src/sim/step';
import type { Unit, World } from '../src/sim/types';
import { createWorld, spawnUnit } from '../src/sim/world';

const isVehicle = (u: Unit): boolean => Boolean(u.def.turnRate) && u.def.armor !== 'air' && !u.exit;

/** Anteil der Bewegung quer zur Fahrtrichtung. Fahrzeuge, die geschoben werden, rutschen seitwärts. */
function sidewaysShare(w: World, seconds: number, before: () => void = () => {}): number {
  let [aside, all] = [0, 0];
  for (let i = 0; i < seconds * 30; i++) {
    before();
    step(w);
    if (i < 60) continue;
    for (const u of w.units.filter(isVehicle)) {
      const [dx, dz] = [u.x - u.prevX, u.z - u.prevZ];
      aside += Math.abs(dx * Math.cos(u.heading) - dz * Math.sin(u.heading));
      all += Math.hypot(dx, dz);
    }
  }
  return aside / all;
}

function field(): World {
  const w = createWorld(1, 3);
  w.sandbox = w.revealAll = true;
  return w;
}

it('zwei Kolonnen kommen an einer Engstelle aneinander vorbei, ohne sich ständig wegzuschieben', () => {
  const w = field();
  const group = (x: number, heading: number): Unit[] =>
    Array.from({ length: 6 }, (_, i) => spawnUnit(w, 'bulle', 0, ...freeSpot(w, 'bulle', x + (i % 2) * 5.5, 90 + i * 2.6, heading), { heading }));
  const [east, west] = [group(26, Math.PI / 2), group(66, -Math.PI / 2)];
  execute(w, 0, { type: 'move', units: east.map((u) => u.id), x: 72, z: 98 });
  execute(w, 0, { type: 'move', units: west.map((u) => u.id), x: 28, z: 98 });
  expect(sidewaysShare(w, 45)).toBeLessThan(0.12);
  expect(east.every((u) => u.x > 58)).toBe(true);
  expect(west.every((u) => u.x < 42)).toBe(true);
});

it('fährt um eine parkende Einheit herum, statt sie wegzuschieben', () => {
  const w = field();
  const parked = spawnUnit(w, 'bulle', 0, 46, 98, { heading: 0 });
  const mover = spawnUnit(w, 'bulle', 0, 32, 98, { heading: Math.PI / 2 });
  execute(w, 0, { type: 'move', units: [mover.id], x: 62, z: 98 });
  for (let i = 0; i < 30 * 14; i++) step(w);
  expect(mover.x).toBeGreaterThan(57);
  expect(Math.hypot(parked.x - 46, parked.z - 98)).toBeLessThan(0.6);
});

it('auch im dichten Gefecht wird kaum geschoben', () => {
  const b = new Benchmark(BENCHMARK.presets.panzer);
  expect(sidewaysShare(b.world, 25, () => b.beforeStep())).toBeLessThan(0.12);
});
