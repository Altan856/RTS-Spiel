/** Einstellungen eines Gefechts, wählbar vor dem Start. Sie gelten für alle Seiten. */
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

/** Spielarten. `sides`: Bündnis je Seite, 0 ist der Mensch. Verbündete stehen auf geraden Plätzen. */
export const MODES = {
  duell: { name: '1 gegen 1', text: 'Du gegen einen General.', sides: [0, 1] },
  zwei: { name: '2 gegen 2', text: 'Ein Verbündeter kämpft an deiner Seite. Ihr seht dasselbe und helft einander.', sides: [0, 1, 0, 1] },
  drei: { name: '3 gegen 3', text: 'Große Schlacht mit sechs Generälen.', sides: [0, 1, 0, 1, 0, 1] },
  alle: { name: 'Jeder gegen jeden', text: 'Vier Generäle, keine Freunde.', sides: [0, 1, 2, 3] },
} as const;
export type Mode = keyof typeof MODES;
export const MODE_TYPES = Object.keys(MODES) as Mode[];

/** Farbe je Seite, wenn nichts gewählt ist. */
export const DEFAULT_COLORS: readonly TeamColor[] = ['blau', 'rot', 'gruen', 'gelb', 'orange', 'lila'];

