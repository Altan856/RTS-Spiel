/** Wer bekommt welchen Platz im Raum? */
import type { Seat } from '../src/net/protocol';

export type Refusal = 'leer' | 'voll' | 'vergeben';

/**
 * `keys`: Schlüssel, die schon vergeben sind. `taken`: Ist auf dem Platz gerade jemand wirklich verbunden?
 * Wer seinen Schlüssel noch hat, bekommt immer seinen Platz. Ohne Schlüssel gibt es jeden Platz, auf dem gerade niemand sitzt:
 * So kommt man auch nach Neuladen, Absturz oder auf einem anderen Gerät wieder herein.
 */
export function freeSeat(keys: readonly string[], taken: readonly [boolean, boolean], key: string, create: boolean, playing: boolean): Seat | Refusal {
  if (key && keys.includes(key)) return keys.indexOf(key) as Seat;
  if (create) return keys.length || playing ? 'vergeben' : 0;
  if (!keys.length) return 'leer';
  return !taken[1] ? 1 : !taken[0] ? 0 : 'voll';
}
