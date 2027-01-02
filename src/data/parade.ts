/** Siegesparade nach gewonnener Partie. Nur Darstellung, die Spiellogik weiß nichts davon. Strecken in Spieleinheiten, Zeiten in Sekunden. */
import type { CountryType } from './countries';
import type { UnitType } from './units';

export const PARADE = {
  /** So lange bleibt vorher das Schlachtfeld im Bild, und so lange dauert der Umzug. */
  after: 2.6, seconds: 15,
  /** Wie schnell die Kolonne geht, und wo ihre Spitze am Anfang steht, gemessen ab der Bildmitte in Marschrichtung. */
  pace: 2.5, lead: 1,
  /** Freie gerade Strecke: halbe Länge, halbe Breite, höchster Unterschied in der Höhe. Ohne Straße braucht es mehr Breite, weil die Zuschauer daneben stehen. */
  route: { reach: 30, wide: 4, open: 9, slope: 1.8, lane: 5.2 },
  /** Findet sich keine, geht es auf kleinen Inseln auch kürzer, schmaler und hügeliger. */
  tight: [{ reach: 26, open: 7, slope: 4 }, { reach: 21, open: 6, slope: 7 }],
  camera: { from: 31, to: 26, upstream: 5, /** Mehr Abstand im Hochformat. */ tall: 1.5 },
  /** Marschblock: Spalten, Reihen, Abstände. */
  troops: { columns: 4, rows: 5, aside: 1.35, along: 1.75, behind: 4.5 },
  /** Fahrzeuge in Zweierreihen dahinter: Abstand der ersten Reihe und zwischen den Reihen, und wie weit sie aus der Mitte fahren. */
  rows: ['koloss', 'bulle', 'koloss', 'hagel'] as readonly UnitType[],
  vehicles: { after: 16, gap: 8.6, aside: 2.45 },
  /** Überflüge: Beginn, Jets je Staffel, Höhe, Tempo und Abstand in der Keilform. Quer im Bild fliegen sie etwas näher am Betrachter, sonst verdeckt sie das Banner. */
  jets: { waves: [1.2, 8.4], count: 5, alt: 8, speed: 27, from: 62, gap: 3.3, nearer: 3, puffEvery: 0.5 },
  /** Bewohner: je Seite so viele hintereinander, Reihen, Abstände, jeder wievielte eine Fahne schwenkt. */
  folk: { each: 26, rows: 2, along: 1.35, out: 1.1, deep: 1.05, flagEvery: 3 },
  confetti: { count: 200, top: 11, across: 11, along: 17, fall: 1.7 },
} as const;

/** Rauchfarben der Jets und Konfetti je Land, von links nach rechts. */
export const PARADE_COLORS: Record<CountryType, readonly [string, string, string]> = {
  usa: ['#c8313a', '#f4f2ec', '#2f4fa8'], china: ['#d8262c', '#f2c230', '#d8262c'], grf: ['#b0502e', '#e2c27a', '#5d6b3a'], syndikat: ['#8d8f92', '#d8a13a', '#3b3e42'],
  tuerkei: ['#d8232f', '#f6f4f0', '#d8232f'], russland: ['#f2f2ee', '#2f55b0', '#cf2b33'], europa: ['#2c4ea6', '#f0c93c', '#2c4ea6'], arabien: ['#1f7a4c', '#f4f1e8', '#24272a'],
  indien: ['#ee8a33', '#f5f3ec', '#2c8a4a'], pakistan: ['#1d6b44', '#f5f4ef', '#1d6b44'], japan: ['#f5f3ef', '#cf2638', '#f5f3ef'], afrika: ['#2f8a4c', '#efc33a', '#c8352f'], suedamerika: ['#2f8f58', '#f0c93a', '#2c5cab'],
};
