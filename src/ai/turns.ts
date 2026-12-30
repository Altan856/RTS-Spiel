/** Verbündete Computer sprechen sich ab: Am Anfang greift immer nur einer an, später schlagen sie gemeinsam zu, dann gibt es eine Warnung. */
import { AI } from '../data/ai';
import { DIFFICULTIES } from '../data/difficulty';
import type { Team, World } from '../sim/types';
import { allied } from '../sim/world';

const mates = (w: World, team: Team): Team[] => w.teams.filter((t) => t !== team && w.ai[t] && allied(w, t, team));
const lately = (w: World, team: Team, seconds: number): boolean => w.time - (w.ai[team]?.attacked ?? -Infinity) < seconds;

/** Ist diese Seite gerade an der Reihe? */
export function mayAttack(w: World, team: Team): boolean {
  const { turnsUntil, turnGap } = DIFFICULTIES[w.difficulty];
  if (w.time >= turnsUntil) return true;
  const others = mates(w, team);
  if (others.some((t) => lately(w, t, turnGap))) return false;
  // Wer zuletzt dran war, lässt die anderen vor. Zum selben Angriff darf er kurz nachlegen
  const last = others.every((t) => (w.ai[t]!.attacked ?? -1) < (w.ai[team]!.attacked ?? -1));
  return !others.length || !last || lately(w, team, AI.joint.within) || !lately(w, team, turnGap * (others.length + 1));
}

/** Darf man sich dem Angriff eines Verbündeten anschließen? */
export const mayJoin = (w: World): boolean => w.time >= DIFFICULTIES[w.difficulty].turnsUntil;

/** Eine Welle, Landung oder Flotte ist unterwegs. */
export function attacks(w: World, team: Team): void {
  const ai = w.ai[team]!;
  ai.attacked = w.time;
  if (!mates(w, team).some((t) => lately(w, t, AI.joint.within)) || w.time < (w.jointAt ?? -Infinity) + AI.joint.quiet) return;
  w.jointAt = w.time;
  w.emit({ type: 'jointAttack', team });
}
