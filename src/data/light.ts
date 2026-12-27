/** Licht der Arena. Die Pflanzenbilder sind mit genau diesen Werten gerendert, nach Änderungen `npm run arena -- pflanzen`. */
export const CAMERA_PITCH = 0.98;
/** Unter diesem Abstand neigt sich die Kamera beim Heranzoomen bis zu diesem Winkel. */
export const CAMERA_NEAR = { from: 52, pitch: 0.62 };

export const SUN = {
  /** Richtung zur Sonne. */
  from: [-46, 62, 26] as const,
  color: '#ffe2bd',
  intensity: 3.6,
  sky: '#b5cfe3',
  ground: '#a07a58',
  ambient: 1.15,
};

/** Tageszeit eines Gefechts, wählbar in der Gefechtsauswahl. Faktoren auf das Licht des Klimas, ändert nur das Aussehen. */
export interface DaytimeDef {
  name: string;
  /** Färbt Sonne, Himmelslicht und die vorab beleuchteten Pflanzen. */
  sun: string;
  intensity: number;
  sky: string;
  ambient: number;
  plants: string;
  /** Laternen, Scheinwerfer und Hoflicht, 0 bis 1. */
  lamps: number;
}
export const DAYTIMES = {
  tag: { name: 'Tag', sun: '#ffffff', intensity: 1, sky: '#ffffff', ambient: 1, plants: '#ffffff', lamps: 0 },
  abend: { name: 'Abend', sun: '#ffb683', intensity: 1.02, sky: '#b9c0ea', ambient: 1.12, plants: '#d3a68a', lamps: 0.13 },
  nacht: { name: 'Nacht', sun: '#a9bcff', intensity: 0.5, sky: '#7f94d2', ambient: 0.84, plants: '#7086b8', lamps: 1 },
} satisfies Record<string, DaytimeDef>;
export type Daytime = keyof typeof DAYTIMES;
export const DAYTIME_TYPES = Object.keys(DAYTIMES) as Daytime[];

/** Lichtkegel am Boden: Größe, und wievielmal heller der Boden in der Mitte wird. */
export const LAMPS = {
  street: { radius: 6.6, strength: 24, color: '#ffc478', height: 4.72, reach: 1.15 },
  /** Schein der Gebäude: reicht weit über die Bodenplatte hinaus, `edge` ist der Abstand in Einheiten. */
  yard: { spread: 1.5, edge: 8, strength: 2.1, color: '#ffd39a' },
  /** Schwacher Schein um Truppen, damit man sie nachts findet. */
  troop: { radius: 4.2 },
  beam: { length: 9, width: 5.2, strength: 13, color: '#fff0cf' },
};

/** Gelände, das gerade niemand einsieht: Helligkeit je Farbkanal, und Deckkraft des Schleiers auf der Minikarte von 0 bis 255. */
export const UNSEEN = { tint: [0.56, 0.6, 0.66], minimap: 80 } as const;

/**
 * Detailstufen der Modelle: Anteil der Dreiecke und erlaubte Abweichung in Spieleinheiten. Ab der Kameraentfernung `farFrom` gilt `far`,
 * unter `tinyBelow` Bildpunkten je Spieleinheit `tiny`. `unroll`: So weit rollt die Kette zum Vereinfachen aus.
 */
export const DETAIL = {
  farFrom: 48, tinyBelow: 22, unroll: 400,
  far: { share: 0.3, tolerance: 0.045 },
  tiny: { share: 0.08, tolerance: 0.075 },
  shadow: { share: 0.25, tolerance: 0.05 },
  tinyShadow: { share: 0.08, tolerance: 0.07 },
};
