/** Wer startet wo? */
import type { Rng } from '../core/rng';
import { MAPS, type MapType } from '../data/map';

/** Startplätze je Seite: Das Bündnis des Menschen bekommt die geraden Plätze der Karte, die Gegner die gespiegelten. */
export function homesFor(map: MapType, sides: readonly number[], rng: Rng | null = null): (readonly [number, number])[] {
  const homes = rng && !MAPS[map].fixed ? shuffled(MAPS[map].homes, rng) : MAPS[map].homes;
  const free = homes.map((_, i) => i);
  const allies = sides.length > 2 && new Set(sides).size === 2;
  return sides.map((side, t) => {
    const wanted = allies ? free.find((i) => i % 2 === (side === sides[0] ? 0 : 1)) : free[0];
    const slot = wanted ?? free[0] ?? t % homes.length;
    free.splice(free.indexOf(slot), 1);
    return homes[slot]!;
  });
}

/** Andere Reihenfolge der Paare, und mal beginnt man auf der einen, mal auf der anderen Seite. Gegenüber bleibt gegenüber. */
function shuffled(homes: readonly (readonly [number, number])[], rng: Rng): (readonly [number, number])[] {
  const pairs = Array.from({ length: homes.length / 2 }, (_, i) => [homes[i * 2]!, homes[i * 2 + 1]!]);
  for (let i = pairs.length - 1; i > 0; i--) {
    const k = Math.floor(rng.next() * (i + 1));
    [pairs[i], pairs[k]] = [pairs[k]!, pairs[i]!];
  }
  const flip = rng.next() < 0.5;
  return pairs.flatMap(([a, b]) => (flip ? [b!, a!] : [a!, b!]));
}
