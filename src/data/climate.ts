/** Gelände und Licht je Klima. Alle Werte ändern nur das Aussehen. */
import type { Climate } from './map';

export interface ClimateDef {
  /** Sonne: Farbe und Stärke. Himmel und Boden füllen die Schatten auf. */
  sun: string;
  intensity: number;
  sky: string;
  ground: string;
  ambient: number;
  /** Einfärbung des Bodens. */
  tint: readonly [number, number, number];
  /** Schneedecke und Bewuchs, 0 bis 1. */
  snow: number;
  lush: number;
  /** Wie weit das Gras die kahlen Stellen überwächst, 0 = viele Lücken. */
  cover?: number;
  /** Anteil des Gerölls. */
  gravel: number;
  /** Wasser: flach und tief, als linearer Farbwert. */
  shallow: readonly [number, number, number];
  deep: readonly [number, number, number];
  /** Bewuchs je Art gegenüber der Wüste. */
  plants: { baum: number; akazie: number; busch: number; fels: number };
  /** Einfärbung der Pflanzen. */
  leaf: string;
  /** Tannen statt Laubbäumen und Palmen. */
  firs?: boolean;
  /** Fels: Anteil Grau statt Rot, und Färbung der losen Brocken. */
  grey: number;
  stone: string;
  /** Farben der Karte: Boden, Fels, Wasser. */
  map: readonly [string, string, string];
}

export const CLIMATES: Record<Climate, ClimateDef> = {
  wueste: {
    sun: '#ffe2bd', intensity: 3.15, sky: '#bdd0e0', ground: '#a88a6c', ambient: 1.5, tint: [1, 1, 1], snow: 0, lush: 0, gravel: 1,
    shallow: [0.2, 0.23, 0.15], deep: [0.015, 0.062, 0.066], plants: { baum: 1, akazie: 1, busch: 1, fels: 1 }, leaf: '#ffffff', grey: 0, stone: '#ffffff', map: ['#d3a067', '#8a4a30', '#2c8d8c'],
  },
  duenen: {
    sun: '#ffdca6', intensity: 3.3, sky: '#c6d4e0', ground: '#b89a72', ambient: 1.55, tint: [1.1, 1.05, 0.95], snow: 0, lush: 0, gravel: 0.35,
    shallow: [0.15, 0.26, 0.21], deep: [0.012, 0.055, 0.068], plants: { baum: 0.25, akazie: 1.3, busch: 0.55, fels: 0.6 }, leaf: '#fff6dc', grey: 0, stone: '#ffe9cf', map: ['#e2bb78', '#a5673f', '#2aa3a0'],
  },
  schnee: {
    sun: '#fff1de', intensity: 2.8, sky: '#bdd3ec', ground: '#98a0ad', ambient: 1.55, tint: [0.86, 0.9, 1], snow: 1, lush: 0, gravel: 0.8,
    shallow: [0.18, 0.27, 0.32], deep: [0.012, 0.05, 0.085], plants: { baum: 4.6, akazie: 0, busch: 0.22, fels: 1.5 }, leaf: '#dfe9ee', firs: true, grey: 0.9, stone: '#8ea3bd', map: ['#dfe8ee', '#77808d', '#3f7f9f'],
  },
  mild: {
    sun: '#fff0d6', intensity: 3.0, sky: '#bad2e8', ground: '#868468', ambient: 1.6, tint: [0.92, 0.96, 0.86], snow: 0, lush: 0.96, cover: 0.42, gravel: 0.7,
    shallow: [0.1, 0.2, 0.16], deep: [0.01, 0.042, 0.056], plants: { baum: 2.4, akazie: 0.9, busch: 1.6, fels: 0.8 }, leaf: '#cfe6b8', grey: 0.6, stone: '#c4c2b8', map: ['#8fa062', '#76705f', '#3b7f98'],
  },
  tropen: {
    sun: '#ffeccb', intensity: 3.2, sky: '#b2d3e8', ground: '#889066', ambient: 1.55, tint: [1.04, 1.02, 0.92], snow: 0, lush: 1, cover: 0.24, gravel: 0.55,
    shallow: [0.06, 0.3, 0.28], deep: [0.008, 0.042, 0.066], plants: { baum: 1.7, akazie: 1.6, busch: 1.5, fels: 0.7 }, leaf: '#ddf5c8', grey: 0.3, stone: '#d8d2c2', map: ['#a7b06a', '#7b5a3c', '#1f86a8'],
  },
};
