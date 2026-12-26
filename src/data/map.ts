import type { CivilType } from './buildings';

/** Zellen je Seite und Kantenlänge einer Zelle in Spieleinheiten, auf allen Karten gleich. */
export const MAP_GRID = 108;
export const MAP_CELL = 2;
/** Höhe des Wasserspiegels. */
export const SEA_LEVEL = -0.75;

/** Ellipse in Zellen: Mitte x, Mitte z, Radius x, Radius z. */
export type Ellipse = readonly [x: number, z: number, rx: number, rz: number];
export type MapType = 'rotfels' | 'duenen' | 'frost' | 'bucht' | 'inseln';
/** Aussehen des Geländes und des Lichts. */
export type Climate = 'wueste' | 'duenen' | 'schnee' | 'tropen';

/** Kartendaten in Zellen. Jede Karte ist punktsymmetrisch, angegeben ist nur eine Hälfte. */
export interface MapDef {
  name: string;
  text: string;
  climate: Climate;
  seed: number;
  rocks: readonly Ellipse[];
  lakes: readonly Ellipse[];
  /** Nur diese Flächen sind Land, alles andere ist Meer. */
  islands?: readonly Ellipse[];
  /** Hat ein Meer für Schiffe, obwohl es Landwege gibt. */
  naval?: boolean;
  /** Startplätze: Mensch, Computer. */
  homes: readonly [readonly [number, number], readonly [number, number]];
  /** Kupferfelder: Mitte x, Mitte z, Anzahl der Vorkommen, Kupfer je Vorkommen. */
  ore: readonly (readonly [number, number, number, number])[];
  /** Zivilgebäude: linke obere Zelle. Die andere Hälfte entsteht gespiegelt. */
  houses: readonly (readonly [CivilType, number, number])[];
}

export const MAPS: Record<MapType, MapDef> = {
  rotfels: {
    name: 'Rotfelstal', text: 'Dorf und See in der Mitte, viele Wege', climate: 'wueste',
    seed: 7,
    /** Felsen: Mitte x, Mitte z, Radius x, Radius z. */
    rocks: [
      [44, 98, 3.6, 8],
      [8, 61, 8, 3.8],
      [47, 74, 4.6, 3.6],
      [30, 66, 3, 2.6],
      [68, 91, 6.5, 3],
      [27, 42, 3.4, 5.6],
      [9, 30, 4.5, 3.4],
      [83, 77, 3.4, 4.6],
    ],
    lakes: [[54, 54, 9, 7]],
    /** Startplätze: Mensch, Computer. */
    homes: [
      [19, 87],
      [89, 21],
    ],
    /** Kupferfelder: Mitte x, Mitte z, Anzahl der Vorkommen, Kupfer je Vorkommen. */
    ore: [
      [33, 95, 14, 900],
      [9, 74, 10, 900],
      [21, 55, 13, 1000],
      [57, 89, 13, 1000],
      [40, 60, 10, 1100],
      [80, 95, 12, 1100],
      [17, 20, 14, 1200],
    ],
    /** Zivilgebäude: linke obere Zelle. Die andere Hälfte entsteht gespiegelt. */
    houses: [
      ['hochhaus', 59, 68],
      ['wohnhaus', 65, 67],
      ['wohnhaus', 60, 74],
      ['lagerhalle', 66, 73],
      ['wohnhaus', 38, 82],
      ['oelpumpe', 47, 83],
      ['oelpumpe', 13, 47],
      ['wohnhaus', 28, 74],
    ],
  },
  duenen: {
    name: 'Dünenmeer', text: 'Weite Wüste mit Oasen, ideal für Panzer', climate: 'duenen', seed: 23,
    rocks: [[34, 78, 3.4, 2.8], [62, 96, 5, 2.8], [10, 48, 3, 5], [48, 40, 3, 2.6]],
    lakes: [[38, 58, 5, 4]],
    homes: [[19, 87], [89, 21]],
    ore: [[33, 94, 14, 900], [9, 73, 11, 900], [24, 60, 12, 1000], [56, 84, 13, 1000], [54, 54, 9, 1500], [84, 92, 13, 1200], [16, 22, 14, 1200]],
    houses: [['lagerhalle', 44, 66], ['wohnhaus', 31, 51], ['wohnhaus', 45, 53], ['oelpumpe', 47, 92], ['oelpumpe', 12, 58], ['oelpumpe', 70, 78]],
  },
  frost: {
    name: 'Frostpass', text: 'Ein Gebirge trennt die Lager, drei Pässe führen hindurch', climate: 'schnee', seed: 41,
    rocks: [[8, 9, 6, 6], [20, 22, 8.5, 8], [30, 31, 7, 6], [44, 45, 8, 7], [40, 97, 3, 6], [8, 62, 6, 3], [36, 72, 3.4, 3]],
    lakes: [[50, 76, 6, 4]],
    homes: [[19, 87], [89, 21]],
    ore: [[33, 96, 14, 900], [8, 75, 10, 900], [22, 58, 13, 1000], [58, 90, 13, 1000], [12, 40, 13, 1200], [84, 96, 13, 1200], [54, 54, 8, 1500]],
    houses: [['wohnhaus', 28, 66], ['wohnhaus', 33, 62], ['lagerhalle', 60, 78], ['oelpumpe', 46, 86], ['oelpumpe', 16, 50], ['hochhaus', 58, 47]],
  },
  bucht: {
    name: 'Smaragdbucht', text: 'Meer in der Mitte, Kampf an Land und auf See', climate: 'tropen', seed: 12, naval: true,
    rocks: [[6, 40, 4, 5], [44, 100, 5, 3.4], [23, 66, 2.6, 2.4]],
    lakes: [[54, 54, 15, 12], [40, 41, 13, 11], [26, 27, 11, 9], [42, 68, 11, 9], [60, 40, 8, 7]],
    homes: [[18, 88], [90, 20]],
    ore: [[32, 97, 13, 900], [8, 74, 11, 900], [18, 56, 12, 1000], [60, 92, 13, 1000], [10, 14, 12, 1300], [82, 94, 12, 1200]],
    houses: [['wohnhaus', 27, 73], ['wohnhaus', 13, 63], ['lagerhalle', 48, 86], ['oelpumpe', 9, 28], ['oelpumpe', 72, 88], ['wohnhaus', 64, 82]],
  },
  inseln: {
    name: 'Inselkrieg', text: 'Jeder auf seiner Insel. Es zählen Schiffe, Jets und Hubschrauber', climate: 'tropen', seed: 5,
    rocks: [[12, 97, 3.4, 3], [10, 68, 2.8, 3.4]],
    lakes: [],
    islands: [[23, 84, 23, 22], [20, 62, 12, 9], [46, 94, 10, 9], [22, 24, 9, 8], [54, 54, 9, 8]],
    homes: [[20, 84], [88, 24]],
    ore: [[33, 96, 14, 1300], [8, 80, 12, 1300], [22, 66, 14, 1400], [45, 94, 12, 1400], [22, 24, 8, 1500]],
    houses: [['oelpumpe', 27, 25], ['wohnhaus', 15, 21], ['oelpumpe', 50, 50], ['wohnhaus', 31, 73]],
  },
};
export const MAP_TYPES = Object.keys(MAPS) as MapType[];
