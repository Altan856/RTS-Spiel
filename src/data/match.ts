/** Einstellungen eines Gefechts, wählbar vor dem Start. Sie gelten für beide Seiten. */
import type { TeamColor } from './teamColors';

/** Startgeld in Kupfer. */
export const START_MONEY = [5000, 10000, 20000, 50000] as const;
export const DEFAULT_MONEY = 10000;

/** Spieltempo: So viele Spielsekunden vergehen je echter Sekunde. */
export const SPEEDS = [
  { name: 'Ruhig', factor: 0.75 },
  { name: 'Normal', factor: 1 },
  { name: 'Schnell', factor: 1.4 },
  { name: 'Sehr schnell', factor: 1.8 },
] as const;
export const DEFAULT_SPEED = 1;

export const DEFAULT_COLORS: [TeamColor, TeamColor] = ['blau', 'rot'];

/** Karten zur Auswahl. Weitere folgen in einem späteren Meilenstein. */
export const MAPS = [{ name: 'Rotfelstal', text: '1 gegen 1, Dorf und See in der Mitte' }] as const;
