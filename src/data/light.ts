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
  /** Himmel, der sich im Wasser spiegelt. */
  sea: string;
  /** Dunst: Farbe und wie dicht er am fernen Bildrand steht. */
  haze: string;
  hazeAmount: number;
}
export const DAYTIMES = {
  tag: { name: 'Tag', sun: '#ffffff', intensity: 1, sky: '#ffffff', ambient: 1, plants: '#ffffff', lamps: 0, sea: '#ffffff', haze: '#b9cfe0', hazeAmount: 0.1 },
  abend: { name: 'Abend', sun: '#ffbd84', intensity: 1.3, sky: '#b7b6ea', ambient: 1.05, plants: '#e6b48e', lamps: 0.2, sea: '#ffd3ae', haze: '#ffbb8c', hazeAmount: 0.26 },
  nacht: { name: 'Nacht', sun: '#a9bcff', intensity: 0.5, sky: '#7f94d2', ambient: 0.84, plants: '#7086b8', lamps: 1, sea: '#6a7ca6', haze: '#3d5690', hazeAmount: 0.14 },
} satisfies Record<string, DaytimeDef>;
export type Daytime = keyof typeof DAYTIMES;
export const DAYTIME_TYPES = Object.keys(DAYTIMES) as Daytime[];

/** Lichtkegel am Boden: Größe, und wievielmal heller der Boden in der Mitte wird. */
export const LAMPS = {
  street: { radius: 7.4, strength: 7.5, color: '#ffc478', height: 4.72, reach: 1.15 },
  /** Schein der Gebäude: reicht weit über die Bodenplatte hinaus, `edge` ist der Abstand in Einheiten. */
  yard: { spread: 1.5, edge: 8, strength: 2.1, color: '#ffd39a' },
  /** Häuser in der Stadt: nur ein Schimmer aus den Fenstern, hell machen sie die Laternen. */
  house: { spread: 1.2, edge: 2.2, strength: 0.7, color: '#ffc98c' },
  /** Schwacher Schein um Truppen, damit man sie nachts findet. Wer dicht beieinander steht, teilt sich einen: ein Licht je Feld dieser Größe, sonst würde ein Trupp zur Sonne. */
  troop: { radius: 4.8, grid: 5, strength: 1.5, color: '#ffd9ab' },
  /** Scheinwerfer: läuft nach vorn und zu den Seiten ins Dunkel aus, ohne Kante. */
  beam: { length: 17, width: 9.5, strength: 5.2, color: '#ffeecb' },
};

/**
 * Feuerschein: Explosionen und Brände strahlen Boden, Fahrzeuge und Häuser ringsum an. Höchstens `most` Lichter zugleich, die stärksten zuerst.
 * `strength`: wie viel heller, `spread`: Reichweite gegenüber dem hellen Fleck am Boden, `flicker`: Flackern, `halo`: Lichthof um den Feuerball.
 */
export const FIRELIGHT = { most: 5, strength: 1.55, spread: 0.82, flicker: 0.22, color: '#ff7a2a', halo: { size: 2.2, alpha: 0.2, seconds: 0.7 } };
/** Leuchten um alles, was heller ist als `from`: Stärke, und wie weit der Schein ausläuft. */
export const BLOOM = { from: 1.15, strength: 0.17, spread: 0.92 };
/** Dunst: ab und bis zu welcher Entfernung von der Kamera, als Vielfaches des Kameraabstands. Zur Sonne hin wird er dichter. */
export const HAZE = { from: 0.5, to: 1.7, sunward: 0.35 };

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

/**
 * Befeuerung der Landebahnen und Flugdecks. `day` und `night`: Helligkeit, `lift`: Höhe über dem Belag. Größen als Radius des Lichthofs.
 * `run`: Lauflicht für landende und startende Jets. `field` und `deck`: Lage der Lichter, in Einheiten ab der Mitte.
 */
export const RUNWAY_LIGHTS = {
  day: 0.75, night: 2, lift: 0.22,
  colors: { edge: '#fff2cf', start: '#3dff8a', end: '#ff3a28', taxi: '#3f8dff', run: '#ffffff' },
  size: { edge: 0.52, taxi: 0.42, deck: 0.66, run: 1.35 },
  run: { speed: 0.75, count: 12, tail: 4 },
  field: { half: 10, every: 1.7, wide: 1.5, taxi: { from: -4.2, to: 8.6, every: 1.6, wide: 1.25 } },
  deck: { every: 3.4, wide: 2.55, start: 16 },
} as const;

/** Suchscheinwerfer bei Fliegeralarm: auf welchen Gebäuden, höchstens so viele, Länge und Breite des Kegels, wie weit sie ein Flugzeug finden, wie schnell sie schwenken und folgen. */
export const SEARCHLIGHTS = { on: ['hq', 'warnturm', 'flak', 'luftabwehr', 'abfang'], most: 4, length: 46, wide: 2.6, finds: 70, sweep: 0.6, follow: 2.6, color: '#cfe0ff', strength: 0.15 } as const;
