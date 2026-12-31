/** Gefangene: abgesprungene Piloten und schwer Verletzte, die am Gefängnis Geld bringen. */
import type { UnitType } from './units';

export const CAPTIVES = {
  /** Aus diesen Flugzeugen kommt der Pilot mit dem Schleudersitz heraus. Bei Hubschraubern überlebt er mit dieser Wahrscheinlichkeit den Absturz. */
  ejects: ['sperber', 'habicht'] as readonly UnitType[],
  helicopters: ['falke', 'adler'] as readonly UnitType[],
  helicopterLuck: 0.5,
  /** Schleudersitz: Drift nach vorn und zur Seite, Sinkrate und Höhe, in der der Schirm aufgeht. Darstellung und Spiel rechnen damit. */
  seat: { boost: 0.9, boostSpeed: 6, drift: 0.7, aside: 0.9, delay: 0.25, rise: 4.76, riseFor: 0.7, fall: 2.2 },
  /** Anteil der erschossenen Soldaten, die schwer verletzt liegen bleiben, höchstens so viele auf der Karte, und so lange. */
  woundedShare: 0.2,
  most: 20,
  lieFor: 80,
  /** So nah und so lange muss ein Soldat danebenstehen, um jemanden festzunehmen oder zu retten. */
  reach: 3,
  seconds: 1.1,
  /** Aus dieser Nähe geht ein freier Soldat von selbst hin. */
  fetch: 15,
  /** Schritttempo auf dem Weg ins Gefängnis. */
  pace: 2.7,
  /** Geld bei der Einlieferung, und je Häftling und Sekunde. Ohne Landweg wird er für einen Teil ausgetauscht. */
  reward: { pilot: 400, verwundet: 150 },
  perSecond: 0.6,
  exchange: 0.5,
  /** Geld für einen geretteten eigenen Piloten. Verletzte Soldaten kämpfen mit diesem Teil ihrer Leben weiter. */
  rescued: 250,
  revived: 0.4,
  /** So viele Ausbrecher greifen höchstens wieder zur Waffe, wenn das Gefängnis fällt. */
  breakout: 6,
} as const;
export type CaptiveKind = keyof typeof CAPTIVES.reward;
