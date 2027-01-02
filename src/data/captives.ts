/** Gefangene: abgesprungene Piloten und schwer Verletzte, die am Gefängnis Geld bringen. */
import type { UnitType } from './units';

export const CAPTIVES = {
  /** Aus diesen Flugzeugen kommt der Pilot mit dem Schleudersitz heraus. Bei Hubschraubern überlebt er mit dieser Wahrscheinlichkeit den Absturz. */
  ejects: ['sperber', 'habicht', 'bordjet'] as readonly UnitType[],
  helicopters: ['falke', 'adler'] as readonly UnitType[],
  helicopterLuck: 0.5,
  /** Schleudersitz: Drift nach vorn und zur Seite, Sinkrate und Höhe, in der der Schirm aufgeht. Darstellung und Spiel rechnen damit. */
  seat: { boost: 0.9, boostSpeed: 6, drift: 0.7, aside: 0.9, delay: 0.25, rise: 4.76, riseFor: 0.7, fall: 2.2 },
  /** Anteil der erschossenen Soldaten, die schwer verletzt liegen bleiben, höchstens so viele auf der Karte, und so lange. */
  woundedShare: 0.32,
  most: 30,
  lieFor: 80,
  /** So nah und so lange muss ein Soldat danebenstehen, um jemanden festzunehmen oder zu retten. */
  reach: 3,
  seconds: 1.1,
  /** Aus dieser Nähe geht ein freier Soldat von selbst hin. */
  fetch: 15,
  /** Schritttempo auf dem Weg ins Gefängnis. */
  pace: 2.7,
  /** Geld bei der Einlieferung, und je Häftling und Sekunde. Ohne Landweg wird er für einen Teil ausgetauscht. */
  reward: { pilot: 400, besatzung: 200, verwundet: 150 },
  perSecond: 0.6,
  exchange: 0.5,
  /** Geld für gerettete eigene Leute. Verletzte Soldaten kämpfen mit diesem Teil ihrer Leben weiter. */
  rescued: { pilot: 250, besatzung: 120 },
  /** Panzer, denen der Turm nicht wegfliegt: So oft steigt noch einer aus, so weit rennt er weg, so schnell, und so lange braucht er aus der Luke. */
  crew: { share: 0.9, run: [7, 11], pace: 5.4, climb: 0.7, delay: 0.5 },
  revived: 0.4,
  /** Piloten halten länger durch, im Wasser auf ihrer Rettungsinsel. */
  pilotFor: 170,
  /**
   * Rettung mit dem Transporthubschrauber: So nah muss er sein, so lange dauert das Hochziehen, von so weit her kommt ein freier von selbst,
   * diesen Abstand hält er dann von feindlicher Flugabwehr, und so viele Piloten passen hinein. `walk`: Schritttempo zum Flugzeug.
   */
  rescue: { reach: 3.4, seconds: 1.9, near: 14, auto: 420, shy: 12, seats: 4, walk: 3.2, unload: 0.7, home: 9 },
  /** Ein Kamerad zieht den Verletzten erst aus der Schusslinie: so lange und so schnell, weg vom nächsten Gegner in dieser Nähe. */
  drag: { seconds: 2.8, pace: 1.35, from: 45, behind: 1.15 },
  /** So viele Ausbrecher greifen höchstens wieder zur Waffe, wenn das Gefängnis fällt. */
  breakout: 6,
} as const;
/**
 * Sanitäter: aus dieser Entfernung laufen sie hin, aber nicht, solange ein Gegner näher als `shy` am Verletzten steht. So nah und so lange verbinden sie.
 * Danach wartet der Verletzte `wait` Sekunden auf einen Hubschrauber, sonst kämpft er mit `revived` seiner Leben weiter.
 * `seats`: So viele Verletzte passen in den Hubschrauber, so lange dauert das Einladen. `healed`: Leben nach der Behandlung in der Kaserne.
 */
export const MEDIC = { reach: 42, shy: 13, near: 1.9, seconds: 3.2, wait: 40, revived: 0.65, seats: 8, load: 1.5, healed: 1 } as const;
export type CaptiveKind = keyof typeof CAPTIVES.reward;
