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
  flugfeld: [[1.1, -1.5, 1.1, 1.5], [6.2, 1.8, 6.2, -1.8]],
};
export const WORKER = { pace: 1.5, workSeconds: 4.5, turn: 7 };
/** So viele bauen gleichzeitig an einer Baustelle. */
export const BUILDERS = 3;
