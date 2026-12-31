/** Verbündete Computer sprechen sich ab: Am Anfang greift immer nur einer an, später schlagen sie gemeinsam zu, dann gibt es eine Warnung. */
import { AI } from '../data/ai';
import { DIFFICULTIES } from '../data/difficulty';
import type { Team, Unit, World } from '../sim/types';
import { allied } from '../sim/world';

const mates = (w: World, team: Team): Team[] => w.teams.filter((t) => t !== team && w.ai[t] && allied(w, t, team));
const lately = (w: World, team: Team, seconds: number): boolean => w.time - (w.ai[team]?.attacked ?? -Infinity) < seconds;

/** Kämpfer, die gerade beim Gegner oder auf dem Weg dorthin sind. */
const raiders = (w: World, team: Team): Unit[] => w.units.filter((u) => u.team === team && !u.dead && u.def.weapon && (u.inWave || u.fall > 0));

/** Läuft gerade ein eigener Angriff? Wer eben erst aufgebrochen ist, zählt immer. */
function running(w: World, team: Team): boolean {
  const { oneFront } = DIFFICULTIES[w.difficulty];
  return !!oneFront && (lately(w, team, 45) || (lately(w, team, oneFront.longest) && raiders(w, team).length > 1));
}

/** Merkt sich, bis wann zuletzt angegriffen wurde. Danach beginnt die Pause. */
export function watchFront(w: World, team: Team): void {
  if (running(w, team)) w.ai[team]!.busy = w.time;
}

/** Nur eine Front zur selben Zeit: Hat der Mensch gerade Ruhe, und lange genug? */
function calm(w: World, team: Team): boolean {
  const { oneFront } = DIFFICULTIES[w.difficulty];
  return !oneFront || [team, ...mates(w, team)].every((t) => !running(w, t) && w.time - (w.ai[t]!.busy ?? -Infinity) > oneFront.pause);
}

/**
 * Dürfen Jets, Trägerstaffeln und Luftschläge dieses Ziel angreifen? Sonst immer.
 * Mit nur einer Front helfen sie allein dort, wo die eigenen Truppen gerade kämpfen.
 */
export function strikeFilter(w: World, team: Team): ((at: { x: number; z: number }) => boolean) | null {
  if (!DIFFICULTIES[w.difficulty].oneFront) return () => true;
  const front = running(w, team) ? raiders(w, team).filter((u) => !u.flight) : [];
  return front.length ? (at) => front.some((u) => Math.hypot(u.x - at.x, u.z - at.z) < AI.frontRadius) : null;
}

/** Ist diese Seite gerade an der Reihe? */
export function mayAttack(w: World, team: Team): boolean {
  if (!calm(w, team)) return false;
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
