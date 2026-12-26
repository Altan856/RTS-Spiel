/** Wer startet wo? */
import { MAPS, type MapType } from '../data/map';

/** Startplätze je Seite: Das Bündnis des Menschen bekommt die geraden Plätze der Karte, die Gegner die gespiegelten. */
export function homesFor(map: MapType, sides: readonly number[]): (readonly [number, number])[] {
  const { homes } = MAPS[map];
  const free = homes.map((_, i) => i);
  const allies = sides.length > 2 && new Set(sides).size === 2;
  return sides.map((side, t) => {
    const wanted = allies ? free.find((i) => i % 2 === (side === sides[0] ? 0 : 1)) : free[0];
    const slot = wanted ?? free[0] ?? t % homes.length;
    free.splice(free.indexOf(slot), 1);
    return homes[slot]!;
  });
}
