/** Leben in den Gebäuden, nur fürs Auge: Türen, Förderbänder, Arbeiter. Lagen ab der Gebäudemitte, z zeigt zum Tor. */
import type { BuildingType } from './buildings';
import type { Look } from './construction';

type P3 = readonly [number, number, number];

/** Kasernentür: Mitte der Schwelle, Breite, Höhe. Zelte haben keine. */
export const BARRACKS_DOOR: Partial<Record<Look, { at: P3; width: number; height: number } | null>> = {
  '': { at: [0, 0.2, 1.14], width: 0.94, height: 1.28 }, usa: { at: [0, 0.2, 1.4], width: 0.92, height: 1.22 }, grf: null,
};
export const DEFAULT_DOOR = { at: [0, 0.2, -0.52], width: 0.83, height: 1.02 } as const;
export const DOOR = { opening: 0.7, closing: 1.3, swing: 1.75, opensAt: 0.94 };

/** Förderband der Raffinerie: vom Trichter ins Haus. `frame`: Das Modell bringt schon ein Band mit. */
export const BELT: Partial<Record<Look, { from: P3; to: P3; frame: boolean } | null>> = {
  '': { from: [-0.74, 1.36, 2.4], to: [-3.26, 2.02, 0.7], frame: false }, usa: { from: [-0.75, 1.12, 2.35], to: [-1.28, 2.0, 0.34], frame: true }, grf: null,
};
export const DEFAULT_BELT = { from: [-0.8, 1.12, 2.35], to: [-2.35, 1.82, 0.3], frame: true } as const;
export const BELT_MOTION = { speed: 0.75, spacing: 0.34, lump: 0.17 };

/** Wege der Arbeiter: Sie gehen hin und her und arbeiten an beiden Enden. */
export const WALKS: Partial<Record<BuildingType, readonly (readonly [number, number, number, number])[]>> = {
  raffinerie: [[2.35, 1.55, 2.35, 3.25]],
  fabrik: [[-2.25, 2.35, -2.25, 3.55], [2.2, 3.5, 2.2, 2.4]],
  flugfeld: [[4.55, -1.2, 4.55, 4.2], [8.3, 3.2, 8.3, -3.2], [-0.15, 4.4, -0.15, 1.2]],
};
export const WORKER = { pace: 1.5, workSeconds: 4.5, turn: 7 };
/** Hof des Gefängnisses in Modelleinheiten: halbe Breite, von wo bis wo, Tempo, und so viele sind höchstens gleichzeitig draußen. */
export const JAIL_YARD = { x: 1.9, z: [0.55, 2.2], pace: 1.3, most: 6 } as const;
/** So viele bauen gleichzeitig an einer Baustelle. */
export const BUILDERS = 3;

/** Zivilverkehr auf Karten mit Straßen. Reine Kulisse, die Simulation kennt ihn nicht. */
export const TRAFFIC = {
  /** Ein Auto je so viele Meter Straße, höchstens `most`. */
  per: 95,
  most: 16,
  speed: 5.4,
  /** Tempo auf der Flucht, wie weit weg geschossen wird und wie lange die Angst anhält. */
  panicSpeed: 9.5,
  panicRadius: 26,
  panicSeconds: 9,
  /** Abstand, ab dem gebremst wird, Lenkgeschwindigkeit und Chance, an einer Kreuzung abzubiegen. */
  brakeAt: 7,
  turnRate: 2.1,
  turnChance: 0.45,
  /** Nach so vielen Sekunden kommt für ein zerstörtes Auto anderswo ein neues. */
  replaceAfter: 25,
};

/** Bäume und Büsche unter Ketten: Falldauer, wie lange sie liegen, und wann sich Büsche wieder aufrichten. */
export const FELLING = { seconds: 1.15, lieFor: 45, bushFor: 6 };

/** Vogelschwärme über der Karte. */
export const BIRDS = { flocks: 3, size: 9, height: 13, speed: 6.5, flap: 11 };

/** Passanten in Städten: Anzahl und Anteil je Grafikstufe, Abstand vom Bordstein, Tempo, wie weit sie Schüsse hören, wie lange sie rennen und bis zu welcher Kameraentfernung man sie zeichnet. */
export const CROWD = {
  count: 46, share: { niedrig: 0.3, mittel: 0.7, hoch: 1 },
  around: 70, visibleTo: 92, fromKerb: 0.6, kerb: 0.12,
  stroll: 1.5, run: 5.6, hears: 26, panicSeconds: 9, stopsPerSecond: 0.05,
};
