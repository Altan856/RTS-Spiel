/** Landschaft: Gras, Hügel und Krater. Alles nur Aussehen, außer den Hügeln, die auch die Bodenhöhe der Simulation bestimmen. */
import type { Climate } from './map';
import type { QualityLevel } from './graphics';

export interface GrassDef {
  /** Büschel je Quadrateinheit auf der dichtesten Wiese. */
  density: number;
  height: number;
  /** Halme unten, oben und Farbe der Blüten. Lineare Farbwerte. */
  root: readonly [number, number, number];
  tip: readonly [number, number, number];
  flowers: number;
}
export const GRASS: Record<Climate, GrassDef> = {
  mild: { density: 3.3, height: 0.74, root: [0.05, 0.075, 0.018], tip: [0.24, 0.31, 0.075], flowers: 0.035 },
  tropen: { density: 3.2, height: 0.86, root: [0.045, 0.075, 0.015], tip: [0.25, 0.36, 0.08], flowers: 0.02 },
  wueste: { density: 1.1, height: 0.6, root: [0.16, 0.1, 0.045], tip: [0.52, 0.38, 0.17], flowers: 0 },
  duenen: { density: 0.6, height: 0.62, root: [0.2, 0.14, 0.06], tip: [0.62, 0.48, 0.22], flowers: 0 },
  schnee: { density: 0.7, height: 0.5, root: [0.14, 0.13, 0.1], tip: [0.5, 0.48, 0.4], flowers: 0 },
};
/** Anteil der Büschel je Grafikstufe. 0 = kein Gras. */
export const GRASS_SHARE: Record<QualityLevel, number> = { niedrig: 0.3, mittel: 0.75, hoch: 1 };
export const GRASS_RULES = {
  /** Kantenlänge einer Kachel. Ab `thinFrom` Kameraabstand wird es lichter, bei `gone` ist fast nichts mehr da. */
  tile: 16,
  thinFrom: 48,
  gone: 118,
  /** Plattgefahrenes Gras richtet sich in so vielen Sekunden wieder auf. */
  recover: 70,
  wind: 0.16,
};

/** Hügel abseits von Basen, Vorräten, Straßen, Städten und Ufern. Höhe, Größe der Wellen und Abstände in Zellen. */
export const HILLS = {
  height: 2.5,
  scale: 0.052,
  keepFromHome: 23,
  keepFromOre: 5,
  keepFromHouse: 5,
  keepFromRoad: 5,
  fade: 7,
  /** Auf steilerem Gelände lässt sich nicht bauen: größter Höhenunterschied unter einem Gebäude. */
  buildable: 0.75,
  /** Der Transportflugplatz steht auf einem hohen Fundament und verträgt mehr Gefälle. */
  platform: 1.35,
};

/** Krater: Wall aus aufgeworfener Erde. So viele bleiben liegen, der älteste verschwindet zuerst. */
export const CRATERS = { most: 70, from: 3.2, scale: 0.36, seconds: 260 };
