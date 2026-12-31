/**
 * Ablauf der sichtbaren Bauphasen. Zeiten sind Anteile der Bauzeit (0 bis 1),
 * Lagen in Einheiten ab der Gebäudemitte. Modell-Skript und Spiel benutzen dieselben Werte.
 * Länder können eine eigene Bauweise haben, siehe `USA_SITES`.
 */
import type { BuildingType } from './buildings';

export interface CraneLift {
  /** Was am Haken hängt: Turmring, Stahlträger, Fertigteil oder das Oberteil des Gebäudes. */
  load: 'ring' | 'traeger' | 'top' | 'modul';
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
  // Mauern wachsen ohne Kran aus dem Boden, siehe `drawWall`
  mauer: { crane: { x: 0, z: 0, height: 4 }, lifts: [], scaffolds: [] },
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
  raketen: {
    crane: { x: 0, z: -1.95, height: 7.2 },
    lifts: [beams(0.45, 0, 1.4, 0, 1.5, 1.4), { load: 'top', lands: TOP_LANDS, x: 0, y: 1.6, z: 0, fromX: -1.5, fromZ: 2.4 }],
    scaffolds: [around(0, 0, 2.9, 2.9, 1.5)],
  },
  flak: {
    crane: { x: 0, z: -1.95, height: 6.4 },
    lifts: [beams(0.45, 0, 0.9, 0, 1.5, 1.4), { load: 'top', lands: TOP_LANDS, x: 0, y: 0.92, z: 0, fromX: -1.5, fromZ: 2.4 }],
    scaffolds: [around(0, 0, 3, 3, 1.1)],
  },
  abfang: {
    crane: { x: 0, z: -1.95, height: 6.6 },
    lifts: [beams(0.45, 0, 1.2, 0, 1.5, 1.4), { load: 'top', lands: TOP_LANDS, x: 0, y: 1.2, z: 0, fromX: -1.5, fromZ: 2.4 }],
    scaffolds: [around(0, 0, 2.9, 2.9, 1.4)],
  },
  schnellfeuer: {
    crane: { x: 0, z: -1.95, height: 6.4 },
    lifts: [beams(0.45, 0, 1.2, 0, 1.5, 1.4), { load: 'top', lands: TOP_LANDS, x: 0, y: 1.58, z: 0, fromX: -1.5, fromZ: 2.4 }],
    scaffolds: [around(0, 0, 2.9, 2.9, 1.4)],
  },
  pak: {
    crane: { x: 0, z: -1.95, height: 7 },
    lifts: [beams(0.45, 0, 1.2, 0, 1.5, 1.4), { load: 'top', lands: TOP_LANDS, x: 0, y: 1.73, z: 0, fromX: -1.5, fromZ: 2.4 }],
    scaffolds: [around(0, 0, 2.9, 2.9, 1.4)],
  },
  rampe: {
    crane: { x: 0.4, z: -3.65, height: 9 },
    lifts: [beams(0.34, -2.1, 1.6, 0.9, 3, -0.8), beams(0.56, 0, 1.6, 0.9, 3, -0.8), beams(0.76, 2.1, 1.6, 0.9, 3, -0.8)],
    scaffolds: [around(-2.1, 0.9, 1.6, 1.6, 4), around(0, 0.9, 1.6, 1.6, 4), around(2.1, 0.9, 1.6, 1.6, 4)],
  },
  warnturm: { crane: { x: 0, z: -1.95, height: 10.6 }, lifts: [beams(0.42, 0, 3.4, 0, 1.5, 1.4), beams(0.8, 0, 7, 0, 1.5, 1.4)], scaffolds: [around(0, 0, 2.6, 2.6, 7.6)] },
  bunker: { crane: { x: 0, z: -1.95, height: 6 }, lifts: [beams(0.45, 0, 1.4, 0, 1.5, 1.4)], scaffolds: [around(0, 0, 3, 3, 1.5)] },
  handel: {
    crane: { x: 0.6, z: -2.9, height: 7 },
    lifts: [beams(0.4, -1, 1.8, -0.6, -2.2, 1.8), beams(0.7, 1, 1.8, -0.6, -2.2, 1.8)],
    scaffolds: [around(0, -0.6, 4.4, 3.2, 2.2)],
  },
  gefaengnis: {
    crane: { x: 0.6, z: -2.9, height: 7.5 },
    lifts: [beams(0.4, -1.2, 2.2, -1.5, -2.2, 1.8), beams(0.7, 1.2, 2.2, -1.5, -2.2, 1.8)],
    scaffolds: [around(0, -1.5, 5.4, 2.5, 2.6)],
  },
  werft: {
    crane: { x: 3.6, z: -3.9, height: 9 },
    lifts: [beams(0.35, -2.4, 1.8, -1, 3, 2.6), beams(0.65, 1.6, 2.4, -1, 3, 2.6)],
    scaffolds: [around(-2.6, -1, 3.2, 4.6, 3.2)],
  },
  flugfeld: {
    crane: { x: 9.8, z: -2.6, height: 12.2 },
    lifts: [beams(0.36, 9.6, 2, 0, 3.4, -1.2), beams(0.62, 9.6, 3.8, 0, 3.4, -1.2)],
    scaffolds: [around(9.6, 0, 1.6, 1.6, 5.6)],
  },
  frachthof: {
    crane: { x: 7.2, z: -12.6, height: 12.6 },
    lifts: [beams(0.36, 10.6, 2.2, -14.2, 4.4, -14), beams(0.62, 10.6, 4.4, -14.2, 4.4, -14)],
    scaffolds: [around(10.6, -14.2, 2.4, 2.4, 6.2)],
  },
  // Zivilgebäude werden nie gebaut, brauchen aber dieselben Angaben.
  wohnhaus: { crane: { x: 0, z: -2.6, height: 7 }, lifts: [], scaffolds: [] },
  hochhaus: { crane: { x: 0, z: -2.6, height: 11 }, lifts: [], scaffolds: [] },
  lagerhalle: { crane: { x: 0, z: -3.6, height: 8 }, lifts: [], scaffolds: [] },
  oelpumpe: { crane: { x: 0, z: -2.6, height: 7 }, lifts: [], scaffolds: [] },
  buero: { crane: { x: 0, z: -3.6, height: 12 }, lifts: [], scaffolds: [] },
  laden: { crane: { x: 0, z: -3.6, height: 7 }, lifts: [], scaffolds: [] },
  tankstelle: { crane: { x: 0, z: -3.6, height: 6 }, lifts: [], scaffolds: [] },
  altbau: { crane: { x: 0, z: -2.6, height: 8 }, lifts: [], scaffolds: [] },
  hotel: { crane: { x: 0, z: -3.6, height: 11 }, lifts: [], scaffolds: [] },
  glasturm: { crane: { x: 0, z: -3.6, height: 16 }, lifts: [], scaffolds: [] },
  markthalle: { crane: { x: 0, z: -3.6, height: 6 }, lifts: [], scaffolds: [] },
  parkhaus: { crane: { x: 0, z: -3.6, height: 7 }, lifts: [], scaffolds: [] },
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

/** Eigenes Aussehen eines Landes. Leer = die Bauweise des Syndikats. */
export type Look = '' | 'usa' | 'china' | 'grf' | 'tuerkei' | 'russland' | 'europa' | 'arabien' | 'indien' | 'pakistan' | 'japan' | 'afrika' | 'suedamerika';

const prefab = (lands: number, x: number, y: number, z: number, fromX: number, fromZ: number): CraneLift => ({ load: 'modul', lands, x, y, z, fromX, fromZ });
const topOf = (type: BuildingType): CraneLift[] => SITES[type].lifts.filter((l) => l.load === 'top');

/** USA: Fertigteile statt Gerüst. Der Kran setzt ein Modul nach dem anderen. */
export const USA_SITES: Partial<Record<BuildingType, SiteDef>> = {
  kraftwerk: { crane: { x: 0, z: -2.62, height: 7.4 }, lifts: [prefab(0.3, -1.35, 1.6, -0.95, -2.2, 1.6), prefab(0.52, 1.35, 1.6, -0.95, 2.2, 1.6), prefab(0.76, -0.3, 0.7, 1.25, 2.2, 1.6)], scaffolds: [] },
  raffinerie: { crane: { x: -0.6, z: -3.65, height: 8.4 }, lifts: [prefab(0.3, -2.6, 0.6, -1.5, 3, 1.6), prefab(0.5, -1.2, 1.6, -1.5, 3, 1.6), prefab(0.74, 1.2, 2.4, -2.2, 3, 1.6)], scaffolds: [] },
  kaserne: { crane: { x: 0.8, z: -3, height: 6.6 }, lifts: [prefab(0.28, -1.62, 0.7, -1.05, -2.2, 1.6), prefab(0.46, 0, 0.7, -1.05, -2.2, 1.6), prefab(0.64, 1.62, 0.7, -1.05, -2.2, 1.6), prefab(0.82, 0, 2, -1.4, -2.2, 1.6)], scaffolds: [] },
  fabrik: { crane: { x: 0, z: -3.75, height: 8 }, lifts: [prefab(0.3, -2.7, 1, -0.95, -3, 2.6), prefab(0.54, 2.7, 1, -0.95, 3, 2.6), prefab(0.78, 0, 2.6, -0.95, -3, 2.6)], scaffolds: [] },
  turm: { crane: { x: 0, z: -1.95, height: 7.4 }, lifts: [prefab(0.45, 0, 1.4, 0, 1.4, 1.4), ...topOf('turm')], scaffolds: [] },
  labor: { crane: { x: -0.4, z: -2.85, height: 7.8 }, lifts: [prefab(0.3, -1.4, 0.6, -0.5, -2.4, 2.4), prefab(0.55, 0.6, 0.6, 0.4, -2.4, 2.4), ...topOf('labor')], scaffolds: [] },
  waffe: { crane: { x: -0.2, z: -3.65, height: 8.4 }, lifts: [prefab(0.34, -2.35, 1.6, -2.2, -3, 2.4), prefab(0.6, -2.45, 0.6, 0.6, -3, 2.4), ...topOf('waffe')], scaffolds: [] },
  luftabwehr: { crane: { x: 0, z: -1.95, height: 7.2 }, lifts: [prefab(0.45, 0, 0.7, 0, 1.4, 1.4), ...topOf('luftabwehr')], scaffolds: [] },
  flugfeld: { crane: { x: 9.8, z: -2.6, height: 12.2 }, lifts: [prefab(0.36, 9.6, 0.8, 0, 3.4, -1.2), prefab(0.62, 9.6, 2.4, 0, 3.4, -1.2)], scaffolds: [] },
  hq: { crane: { x: 0.4, z: -3.65, height: 9.2 }, lifts: [prefab(0.24, -2, 0.8, -0.9, 3, -0.6), prefab(0.42, 0.8, 0.8, -0.9, 3, -0.6), prefab(0.62, -1.1, 2.7, -1.1, 3, -0.6), ...topOf('hq')], scaffolds: [] },
};

/** China: dichte Bambusgerüste um das ganze Gebäude, der Kran bringt nur die schweren Teile. */
export const CHINA_SCAFFOLDS: Partial<Record<BuildingType, Scaffold[]>> = {
  hq: [around(-0.3, -0.9, 6, 4.5, 2.4), around(-1.15, -1, 3.3, 3.1, 4.6, 2.4)],
  kraftwerk: [around(-1.35, -0.95, 2.1, 2.1, 4.4), around(1.35, -0.95, 2.1, 2.1, 4.4), around(-0.25, 1.35, 4.1, 1.4, 1.9)],
  raffinerie: [around(-1.85, -1.5, 3.5, 3.5, 3.1), around(1.05, -2.45, 1.9, 1.9, 2.6), around(2.7, -0.5, 0.9, 0.9, 4.2)],
  kaserne: [around(0, -1.6, 5, 1.8, 2.8), around(-1.85, 0.35, 1.3, 2.1, 1.7), around(1.85, 0.35, 1.3, 2.1, 1.7)],
  fabrik: [around(0, -0.95, 6.9, 5.3, 3.9)],
  labor: [around(0, -0.35, 4.7, 4.2, 1.7), around(-0.6, -0.4, 2.9, 2.9, 4.4, 1.7), around(1.6, -1.6, 1.35, 1.35, 4.2, 1.7)],
  waffe: [around(-2.35, -2.2, 1.8, 1.8, 4), around(-2.45, 0.7, 1.9, 2.9, 1.9)],
};

/** Kraftwerke der übrigen Länder haben keine Kühltürme, der Kran setzt Träger statt Turmringe. */
const PLANT_SITE: SiteDef = {
  crane: { x: 0, z: -2.62, height: 7.4 }, lifts: [beams(0.36, -1.4, 1.8, -1.3, 2.3, 1.6), beams(0.62, 1.4, 1.8, -1.3, 2.3, 1.6), beams(0.8, -0.2, 1.4, 1.5, 2.3, 1.6)],
  scaffolds: [around(-0.2, 1.5, 3.8, 1.6, 1.9), around(-0.2, -1.3, 3.6, 2.2, 2.6)],
};

export function siteOf(type: BuildingType, look: Look): SiteDef {
  if (type === 'kraftwerk' && !['', 'usa', 'china', 'grf'].includes(look)) return PLANT_SITE;
  if (look === 'usa') return USA_SITES[type] ?? SITES[type];
  if (look === 'china') return { ...SITES[type], scaffolds: CHINA_SCAFFOLDS[type] ?? SITES[type].scaffolds };
  return SITES[type];
}
