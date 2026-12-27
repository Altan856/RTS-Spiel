/** Laufbahn der Generäle: Abschüsse bringen Ränge, Ränge bringen Punkte, Punkte schalten Fähigkeiten frei. */
import { CAREER, MAX_LEVEL, POWER_TYPES, POWERS, powersOf, type PowerType } from '../data/powers';
import type { Career, Team, World } from './types';

export const newCareer = (): Career => ({
  xp: 0, rank: 1, points: CAREER.points[0]!,
  levels: Object.fromEntries(POWER_TYPES.map((p) => [p, 0])) as Record<PowerType, number>,
});

export function earnCareer(w: World, team: Team, value: number): void {
  const c = w.careers[team];
  c.xp += value;
  while (c.rank < CAREER.thresholds.length && c.xp >= CAREER.thresholds[c.rank]!) {
    c.points += CAREER.points[c.rank]!;
    c.rank++;
    w.emit({ type: 'generalRank', team, rank: c.rank });
  }
}

/** Warum die nächste Stufe gerade nicht freigeschaltet werden kann, sonst leer. */
export function whyNotLearn(w: World, team: Team, power: PowerType): string {
  if (!powersOf(w.generals[team], w.countries[team]).includes(power)) return 'Diese Fähigkeit hat dein General nicht';
  const c = w.careers[team];
  const level = c.levels[power];
  if (level >= MAX_LEVEL) return 'Schon voll ausgebaut';
  const rank = POWERS[power].ranks[level]!;
  if (c.rank < rank) return `Dafür brauchst du Generalsrang ${rank}`;
  return c.points > 0 ? '' : 'Kein Generalspunkt übrig. Abschüsse bringen neue Ränge';
}

export function learn(w: World, team: Team, power: PowerType): string {
  const problem = whyNotLearn(w, team, power);
  if (problem) return problem;
  w.careers[team].points--;
  w.careers[team].levels[power]++;
  return '';
}

/** Anteil am nächsten Rang von 0 bis 1. */
export function rankProgress(c: Career): number {
  const next = CAREER.thresholds[c.rank];
  const from = CAREER.thresholds[c.rank - 1]!;
  return next === undefined ? 1 : (c.xp - from) / (next - from);
}
