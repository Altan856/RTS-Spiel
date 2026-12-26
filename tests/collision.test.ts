import { expect, it } from 'vitest';
import { Benchmark } from '../src/app/benchmark';
import { Showcase } from '../src/app/showcase';
import { BENCHMARK } from '../src/data/graphics';
import { capsuleOf, gapBetween, pushFromBuilding, wreckCapsules } from '../src/sim/collision';
import { step } from '../src/sim/step';
import { squeezes } from '../src/sim/units';
import type { World } from '../src/sim/types';
import { createMatch } from '../src/sim/world';

/** Anteil der Einheiten, die mehr als `limit` in etwas anderem stecken. */
function overlapping(w: World, limit = 0.3): [stuck: number, all: number] {
  // Sammler und Bulldozer dürfen sich an engen Stellen kurz durchzwängen, das zählt nicht.
  const units = w.units.filter((u) => u.fall <= 0 && !squeezes(u));
  const shapes = units.map(capsuleOf);
  const wrecks = wreckCapsules(w);
  let stuck = 0;
  units.forEach((u, i) => {
    const air = u.def.armor === 'air';
    const inUnit = units.some((o, j) => i !== j && (o.def.armor === 'air') === air && gapBetween(shapes[i]!, shapes[j]!).distance < -limit);
    const inWreck = !air && wrecks.some((r) => gapBetween(shapes[i]!, r).distance < -limit);
    const inBuilding = !air && w.buildings.some((b) => b.id !== u.exit?.building && Math.hypot(...(pushFromBuilding(shapes[i]!, b) ?? [0, 0])) > limit);
    if (inUnit || inWreck || inBuilding) stuck++;
  });
  return [stuck, units.length];
}

function share(w: World, seconds: number, before: () => void = () => {}): number {
  let [stuck, all] = [0, 0];
  for (let i = 0; i < seconds * 30; i++) {
    before();
    step(w);
    if (i < 60 || i % 10) continue;
    const [s, a] = overlapping(w);
    stuck += s;
    all += a;
  }
  return stuck / all;
}

it('Panzer stehen nicht ineinander und nicht in Wracks', () => {
  const b = new Benchmark(BENCHMARK.presets.panzer);
  expect(share(b.world, 25, () => b.beforeStep())).toBeLessThan(0.01);
});

it('in der Animationsprobe überlappt so gut wie nichts', () => {
  const s = new Showcase();
  expect(share(s.world, 25, () => s.beforeStep())).toBeLessThan(0.005);
});

it('in einer Partie stehen Einheiten nicht in Gebäuden', () => {
  expect(share(createMatch(1, 1, [0, 1]), 300)).toBeLessThan(0.005);
});
