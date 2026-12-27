/** Wer startet wo? */
import type { Rng } from '../core/rng';
import { MAPS, type MapType } from '../data/map';

type Home = readonly [number, number];

/**
 * Startplätze je Seite: Das Bündnis des Menschen bekommt die geraden Plätze der Karte, die Gegner die gespiegelten.
 * `picks`: selbst gewählte Plätze je Seite (Nummer auf der Karte). Verbündete rücken dann daneben, Gegner möglichst weit weg.
 */
export function homesFor(map: MapType, sides: readonly number[], rng: Rng | null = null, picks: readonly (number | null | undefined)[] = []): Home[] {
  const all = MAPS[map].homes;
  if (picks.some((p) => p !== null && p !== undefined && all[p])) return pickedHomes(all, sides, picks);
  const homes = rng && !MAPS[map].fixed ? shuffled(all, rng) : all;
  const free = homes.map((_, i) => i);
  const allies = sides.length > 2 && new Set(sides).size === 2;
  return sides.map((side, t) => {
    const wanted = allies ? free.find((i) => i % 2 === (side === sides[0] ? 0 : 1)) : free[0];
    const slot = wanted ?? free[0] ?? t % homes.length;
    free.splice(free.indexOf(slot), 1);
    return homes[slot]!;
  });
}

/** Erst die selbst gewählten Plätze, dann verteilt sich der Rest: Freunde nah, Gegner fern. */
function pickedHomes(all: readonly Home[], sides: readonly number[], picks: readonly (number | null | undefined)[]): Home[] {
  const slots: (number | undefined)[] = sides.map(() => undefined);
  const free = new Set(all.keys());
  sides.forEach((_, t) => {
    const p = picks[t];
    if (p === null || p === undefined || !free.delete(p)) return;
    slots[t] = p;
  });
  const gap = (a: number, b: number): number => Math.hypot(all[a]![0] - all[b]![0], all[a]![1] - all[b]![1]);
  // Reihenfolge fest, damit alle Mitspieler dieselbe Aufstellung sehen: zuerst Verbündete von jemandem, der schon steht
  const open = [...sides.keys()].filter((t) => slots[t] === undefined).sort((a, b) => Number(!placedFriend(a)) - Number(!placedFriend(b)) || a - b);
  function placedFriend(t: number): boolean {
    return sides.some((s, o) => s === sides[t] && slots[o] !== undefined);
  }
  for (const t of open) {
    let best = -1;
    let most = -Infinity;
    for (const i of free) {
      let score = 0;
      sides.forEach((s, o) => {
        const at = slots[o];
        if (at === undefined || o === t) return;
        score = s === sides[t] ? score - gap(i, at) : score + gap(i, at);
      });
      if (score > most) [most, best] = [score, i];
    }
    if (best < 0) best = t % all.length;
    free.delete(best);
    slots[t] = best;
  }
  return slots.map((i) => all[i!]!);
}

/** Andere Reihenfolge der Paare, und mal beginnt man auf der einen, mal auf der anderen Seite. Gegenüber bleibt gegenüber. */
function shuffled(homes: readonly Home[], rng: Rng): Home[] {
  const pairs = Array.from({ length: homes.length / 2 }, (_, i) => [homes[i * 2]!, homes[i * 2 + 1]!]);
  for (let i = pairs.length - 1; i > 0; i--) {
    const k = Math.floor(rng.next() * (i + 1));
    [pairs[i], pairs[k]] = [pairs[k]!, pairs[i]!];
  }
  const flip = rng.next() < 0.5;
  return pairs.flatMap(([a, b]) => (flip ? [b!, a!] : [a!, b!]));
}
