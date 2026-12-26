/**
 * Ablauf der sichtbaren Bauphasen. Zeiten sind Anteile der Bauzeit (0 bis 1),
 * Lagen in Einheiten ab der Gebäudemitte. Modell-Skript und Spiel benutzen dieselben Werte.
 * Fraktionen bekommen später eine eigene Bauweise, also eine eigene Tabelle wie `SITES`.
 */
import type { BuildingType } from './buildings';

export interface CraneLift {
  /** Was am Haken hängt: Turmring, Stahlträger oder das Oberteil des Gebäudes. */
  load: 'ring' | 'traeger' | 'top';
  /** Zu diesem Zeitpunkt sitzt das Teil an seinem Platz. */
  lands: number;
  x: number;
  y: number;
  z: number;
  /** Stapel, von dem der Kran das Teil holt. */
  fromX: number;
  fromZ: number;
}

export const PLANT = {
  towerX: 1.35,
  towerZ: -0.95,
  /** Höhen, an denen die Ringe der Kühltürme beginnen, zuletzt die Oberkante. */
  rings: [0.25, 1.75, 3.2, 4.55],
};

export const CRANE = {
  x: 0,
  z: -2.62,
  /** Höhe des Auslegers. */
  height: 7.6,
  /** Der Mast wächst in diesem Zeitraum und wird am Ende wieder abgebaut. */
  rises: [0.0, 0.1] as const,
  leaves: [0.9, 0.99] as const,
  /** Höhe des Hakens beim Schwenken. */
  carryHeight: 6.1,
  /** Abstand zwischen Haken und Unterkante eines hängenden Teils. */
  sling: 1.9,
};

const PILE = { x: 2.3, z: -2.5 };

/** Der Kran setzt die oberen Turmringe. Die unteren wachsen im Gerüst. */
export const LIFTS: CraneLift[] = [
  { load: 'ring', lands: 0.48, x: -PLANT.towerX, y: PLANT.rings[2]!, z: PLANT.towerZ, fromX: -PILE.x, fromZ: PILE.z },
  { load: 'ring', lands: 0.8, x: PLANT.towerX, y: PLANT.rings[2]!, z: PLANT.towerZ, fromX: PILE.x, fromZ: PILE.z },
];

/** Rechteck, um das ein Gerüst steht. */
export interface Scaffold {
  x: number;
  z: number;
  width: number;
  depth: number;
  from: number;
  to: number;
}

export interface SiteDef {
  /** Standort und Höhe des Krans. */
  crane: { x: number; z: number; height: number };
  lifts: CraneLift[];
  scaffolds: Scaffold[];
}

const around = (x: number, z: number, width: number, depth: number, to: number, from = 0.2): Scaffold => ({ x, z, width, depth, from, to });
const beams = (lands: number, x: number, y: number, z: number, fromX: number, fromZ: number): CraneLift => ({ load: 'traeger', lands, x, y, z, fromX, fromZ });

/** Ab hier sitzt das vom Kran gebrachte Oberteil (Radar, Geschützturm, Antenne). */
export const TOP_LANDS = 0.84;

export const SITES: Record<BuildingType, SiteDef> = {
  kraftwerk: { crane: { x: CRANE.x, z: CRANE.z, height: CRANE.height }, lifts: LIFTS, scaffolds: [] },
  raffinerie: {
    crane: { x: -0.6, z: -3.65, height: 8.4 },
    lifts: [beams(0.4, -1.85, 2.6, -1.5, 3, 1.6), beams(0.7, 2.55, 3.2, -2.2, 3, 1.6)],
    scaffolds: [around(-1.85, -1.5, 3.5, 3.6, 2.9), around(0.95, -2.6, 1.8, 1.8, 4.4)],
  },
  kaserne: {
    crane: { x: 0.8, z: -3, height: 6.4 },
    lifts: [beams(0.42, -1, 2, -1.05, -2.2, 1.6), beams(0.72, 1, 2, -1.05, -2.2, 1.6)],
    scaffolds: [around(0, -1.05, 4.9, 3.4, 1.65)],
  },
  fabrik: {
    crane: { x: 0, z: -3.75, height: 8 },
    lifts: [beams(0.42, -2, 3, -0.95, -3, 2.6), beams(0.74, 2, 3, -0.95, 3, 2.6)],
    scaffolds: [around(0, -0.95, 6.9, 5.3, 3.1)],
  },
  turm: {
    crane: { x: 0, z: -1.95, height: 7.4 },
    lifts: [beams(0.45, 0, 2.6, 0, 1.5, 1.4), { load: 'top', lands: TOP_LANDS, x: 0, y: 3.1, z: 0, fromX: -1.5, fromZ: 2.4 }],
    scaffolds: [around(0, 0, 2.8, 2.8, 3.1)],
  },
  labor: {
    crane: { x: -0.4, z: -2.85, height: 7.6 },
    lifts: [beams(0.44, -0.55, 2, -0.5, -2.4, 2.4), { load: 'top', lands: TOP_LANDS, x: 1.6, y: 3.85, z: -1.6, fromX: 2.2, fromZ: 2.4 }],
    scaffolds: [around(0, -0.35, 4.7, 4.3, 1.65), around(1.6, -1.6, 1.4, 1.4, 4.4, 1.9)],
  },
  luftabwehr: {
    crane: { x: 0, z: -1.95, height: 7.2 },
    lifts: [beams(0.45, 0, 1.6, 0, 1.5, 1.4), { load: 'top', lands: TOP_LANDS, x: 0, y: 2.05, z: 0, fromX: -1.5, fromZ: 2.4 }],
    scaffolds: [around(0, 0, 2.9, 2.9, 1.7)],
  },
  flugfeld: {
    crane: { x: 6.1, z: -2.2, height: 9 },
    lifts: [beams(0.36, 5.95, 2, 0, 3, -5.6), beams(0.6, 5.95, 3.4, 0, 3, -5.6)],
    scaffolds: [around(5.95, 0, 1.6, 1.6, 4.2)],
  },
  // Zivilgebäude werden nie gebaut, brauchen aber dieselben Angaben.
  wohnhaus: { crane: { x: 0, z: -2.6, height: 7 }, lifts: [], scaffolds: [] },
  hochhaus: { crane: { x: 0, z: -2.6, height: 11 }, lifts: [], scaffolds: [] },
  lagerhalle: { crane: { x: 0, z: -3.6, height: 8 }, lifts: [], scaffolds: [] },
  oelpumpe: { crane: { x: 0, z: -2.6, height: 7 }, lifts: [], scaffolds: [] },
  waffe: {
    crane: { x: -0.2, z: -3.65, height: 8.4 },
    lifts: [beams(0.36, 0.9, 2, 0.5, -3, 2.4), beams(0.62, -2.3, 3.2, -1.9, -3, 2.4), { load: 'top', lands: TOP_LANDS, x: -2.35, y: 4.2, z: -2.2, fromX: -3, fromZ: 1.2 }],
    scaffolds: [around(0.95, 0.35, 4.6, 4.6, 1.7), around(-2.35, -2.2, 1.9, 1.9, 4.2)],
  },
  hq: {
    crane: { x: 0.4, z: -3.65, height: 9.2 },
    lifts: [
      beams(0.32, -0.4, 2.5, -0.9, 3, -0.6), beams(0.58, -1.1, 4, -1.1, 3, -0.6),
      { load: 'top', lands: TOP_LANDS, x: 1.4, y: 4.2, z: -1.6, fromX: 3.2, fromZ: 0.6 },
    ],
    scaffolds: [around(-0.4, -0.9, 5.8, 4.7, 2.7), around(-1.1, -1.1, 3.5, 3.1, 4.2, 2.7)],
  },
};
