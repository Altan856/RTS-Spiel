import type { CivilType } from './buildings';

/** Zellen je Seite, wenn die Karte nichts anderes sagt. */
export const MAP_GRID = 108;
/** Kantenlänge einer Zelle in Spieleinheiten. */
export const MAP_CELL = 2;
/** Höhe des Wasserspiegels. */
export const SEA_LEVEL = -0.75;

/** Ellipse in Zellen: Mitte x, Mitte z, Radius x, Radius z. */
export type Ellipse = readonly [x: number, z: number, rx: number, rz: number];
/** Städte: Straßenbreite, Breite der Landstraßen, Anteil der Parks und der Lücken zwischen Häusern. */
export const TOWN = { street: 4, country: 3.4, parks: 0.14, gaps: 0.1 };
/** Fahrbahnhöhe von Brücken. */
export const DECK = 0.5;

export type MapType = 'rotfels' | 'duenen' | 'frost' | 'bucht' | 'inseln' | 'kreuzstadt' | 'zweistrom' | 'archipel' | 'metropole' | 'atoll' | 'fjord' | 'meerenge' | 'weltmeer' | 'canyon';
/** Aussehen des Geländes und des Lichts. */
export type Climate = 'wueste' | 'duenen' | 'schnee' | 'tropen' | 'mild';

/** Kartendaten in Zellen. Jede Karte ist punktsymmetrisch, angegeben ist nur eine Hälfte. */
export interface MapDef {
  name: string;
  text: string;
  climate: Climate;
  seed: number;
  /** Zellen je Seite, sonst `MAP_GRID`. */
  grid?: number;
  /** Landstraßen als Folge von Punkten. Über Wasser entsteht von selbst eine Brücke. `through`: verläuft durch die Kartenmitte und wird nicht gespiegelt. */
  roads?: readonly { path: readonly (readonly [number, number])[]; through?: boolean }[];
  /** Städte: Mitte, Häuserblöcke in x und z, Kantenlänge eines Blocks, Anteil hoher Häuser. */
  towns?: readonly { x: number; z: number; nx: number; nz: number; block: number; tall?: number }[];
  rocks: readonly Ellipse[];
  lakes: readonly Ellipse[];
  /** Nur diese Flächen sind Land, alles andere ist Meer. */
  islands?: readonly Ellipse[];
  /** Hat ein Meer für Schiffe, obwohl es Landwege gibt. */
  naval?: boolean;
  /** Startplätze, immer paarweise: erst der eigene, dann der gespiegelte des Gegners. Zwei Plätze reichen für 1 gegen 1, sechs für 3 gegen 3. */
  homes: readonly (readonly [number, number])[];
  /** Vorratslager: Mitte x, Mitte z, Anzahl der Stapel, Menge je Stapel. */
  ore: readonly (readonly [number, number, number, number])[];
  /** Zivilgebäude: linke obere Zelle. Die andere Hälfte entsteht gespiegelt. */
  houses: readonly (readonly [CivilType, number, number])[];
}

/** Karten im Grundmaß. Gespielt wird auf den vergrößerten, siehe `enlarge`. */
const BASE: Record<MapType, MapDef> = {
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
    roads: [{ path: [[25, 82], [37, 79], [47, 67], [54, 54], [61, 41], [71, 29], [83, 26]], through: true }],
    /** Startplätze: Mensch, Computer. */
    homes: [
      [19, 87],
      [89, 21],
    ],
    /** Vorratslager: Mitte x, Mitte z, Anzahl der Stapel, Menge je Stapel. */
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
    ore: [[33, 94, 14, 1450], [9, 73, 11, 1450], [24, 60, 12, 1600], [56, 84, 13, 1600], [54, 54, 9, 2400], [84, 92, 13, 1900], [16, 22, 14, 1900]],
    houses: [['lagerhalle', 44, 66], ['wohnhaus', 31, 51], ['wohnhaus', 45, 53], ['oelpumpe', 47, 92], ['oelpumpe', 12, 58], ['oelpumpe', 70, 78]],
  },
  frost: {
    name: 'Frostpass', text: 'Ein Gebirge trennt die Lager, drei Pässe führen hindurch', climate: 'schnee', seed: 41,
    rocks: [[8, 9, 6, 6], [20, 22, 8.5, 8], [30, 31, 7, 6], [44, 45, 8, 7], [40, 97, 3, 6], [8, 62, 6, 3], [36, 72, 3.4, 3]],
    lakes: [[50, 76, 6, 4]],
    homes: [[19, 87], [89, 21]],
    ore: [[33, 96, 14, 1450], [8, 75, 10, 1450], [22, 58, 13, 1600], [58, 90, 13, 1600], [12, 40, 13, 1900], [84, 96, 13, 1900], [54, 54, 8, 2400]],
    houses: [['wohnhaus', 28, 66], ['wohnhaus', 33, 62], ['lagerhalle', 60, 78], ['oelpumpe', 46, 86], ['oelpumpe', 16, 50], ['hochhaus', 58, 47]],
  },
  bucht: {
    name: 'Smaragdbucht', text: 'Meer in der Mitte, Kampf an Land und auf See', climate: 'tropen', seed: 12, naval: true,
    rocks: [[6, 40, 4, 5], [44, 100, 5, 3.4], [23, 66, 2.6, 2.4]],
    lakes: [[54, 54, 15, 12], [40, 41, 13, 11], [26, 27, 11, 9], [42, 68, 11, 9], [60, 40, 8, 7]],
    homes: [[18, 88], [90, 20]],
    ore: [[32, 97, 13, 1450], [8, 74, 11, 1450], [18, 56, 12, 1600], [60, 92, 13, 1600], [10, 14, 12, 2100], [82, 94, 12, 1900]],
    houses: [['wohnhaus', 27, 73], ['wohnhaus', 13, 63], ['lagerhalle', 48, 86], ['oelpumpe', 9, 28], ['oelpumpe', 72, 88], ['wohnhaus', 64, 82]],
  },
  inseln: {
    name: 'Inselkrieg', text: 'Jeder auf seiner Insel. Es zählen Schiffe, Jets und Hubschrauber', climate: 'tropen', seed: 5,
    rocks: [[12, 97, 3.4, 3], [10, 68, 2.8, 3.4]],
    lakes: [],
    islands: [[23, 84, 23, 22], [20, 62, 12, 9], [46, 94, 10, 9], [22, 24, 9, 8], [54, 54, 9, 8]],
    homes: [[20, 84], [88, 24]],
    ore: [[33, 96, 14, 2100], [8, 80, 12, 2100], [22, 66, 14, 2250], [45, 94, 12, 2250], [22, 24, 8, 2400]],
    houses: [['oelpumpe', 27, 25], ['wohnhaus', 15, 21], ['oelpumpe', 50, 50], ['wohnhaus', 31, 73]],
  },
  kreuzstadt: {
    name: 'Kreuzstadt', text: 'Eine Großstadt in der Mitte. Häuserkampf und breite Straßen', climate: 'mild', seed: 31, grid: 132,
    rocks: [[6, 84, 5, 4], [22, 44, 6, 4.4], [44, 20, 5, 6], [36, 104, 3.4, 3], [8, 24, 5, 6]],
    lakes: [[30, 30, 6, 5]],
    towns: [{ x: 66, z: 66, nx: 3, nz: 3, block: 9, tall: 0.42 }],
    roads: [
      { path: [[23, 109], [31, 99], [38, 90], [46.5, 85.5]] },
      { path: [[63, 111], [61, 102], [59.5, 94], [59.5, 85.5]] },
      { path: [[46.5, 59.5], [34, 58], [21, 60], [8, 56]] },
    ],
    homes: [[18, 114], [114, 18], [62, 117], [70, 15]],
    ore: [[33, 119, 14, 1600], [8, 101, 13, 1600], [77, 121, 14, 1600], [47, 108, 12, 1600], [22, 72, 14, 1750], [36, 72, 10, 1750], [11, 42, 14, 2100], [34, 16, 14, 2100], [96, 108, 13, 1900]],
    houses: [['oelpumpe', 14, 62], ['oelpumpe', 40, 44], ['tankstelle', 27, 85], ['oelpumpe', 92, 96]],
  },
  zweistrom: {
    name: 'Zweistromland', text: 'Ein Fluss teilt das Land. Wer die drei Brücken hält, gewinnt', climate: 'mild', seed: 58, grid: 150,
    rocks: [[8, 98, 5, 6], [18, 60, 5, 4], [84, 118, 5, 4], [40, 120, 3, 3], [104, 140, 6, 4]],
    lakes: [[3, 3, 9, 9], [16, 19, 9, 7], [31, 30, 8, 8], [45, 46, 9, 7.5], [59, 58, 8.5, 8], [75, 75, 11, 8]],
    towns: [{ x: 46, z: 92, nx: 2, nz: 2, block: 8, tall: 0.25 }],
    roads: [
      { path: [[58, 80], [66, 76.5], [75, 75], [84, 73.5], [92, 70]], through: true },
      { path: [[25, 124], [29, 114], [34, 104]] },
      { path: [[58, 129], [54, 117], [46, 104]] },
      { path: [[34, 80], [26, 66], [28, 48], [33, 31], [46, 21], [66, 18], [83, 17]] },
    ],
    homes: [[19, 129], [131, 21], [61, 136], [89, 14]],
    ore: [[34, 134, 14, 1600], [8, 116, 13, 1600], [76, 138, 14, 1600], [48, 126, 11, 1600], [14, 80, 14, 1900], [66, 98, 14, 1900], [8, 40, 14, 2250], [108, 124, 14, 2100], [130, 138, 12, 2400]],
    houses: [['oelpumpe', 20, 92], ['oelpumpe', 66, 110], ['tankstelle', 24, 74], ['wohnhaus', 96, 128], ['oelpumpe', 120, 126]],
  },
  archipel: {
    name: 'Archipel', text: 'Große Seekarte für bis zu vier Generäle, in der Mitte eine Insel mit Stadt', climate: 'tropen', seed: 31, grid: 150,
    rocks: [[8, 108, 3.4, 3], [44, 134, 3, 2.6], [30, 100, 3, 2.4]],
    lakes: [],
    islands: [[26, 118, 25, 23], [67, 127, 21, 16], [75, 75, 25, 19], [18, 60, 13, 12], [34, 22, 14, 11], [62, 46, 7, 6]],
    towns: [{ x: 75, z: 75, nx: 3, nz: 2, block: 8, tall: 0.35 }],
    homes: [[21, 121], [129, 29], [66, 127], [84, 23]],
    ore: [[34, 132, 13, 1900], [10, 122, 12, 1900], [36, 108, 13, 1900], [54, 134, 12, 1900], [78, 134, 12, 1900], [18, 58, 14, 2400], [34, 22, 14, 2400], [60, 86, 12, 2400]],
    houses: [['oelpumpe', 12, 64], ['oelpumpe', 40, 26], ['wohnhaus', 24, 66], ['lagerhalle', 80, 118], ['wohnhaus', 22, 102]],
  },
  metropole: {
    name: 'Metropole', text: 'Riesige Karte für bis zu sechs Generäle rund um eine Weltstadt', climate: 'wueste', seed: 77, grid: 176,
    rocks: [[6, 132, 5, 6], [40, 60, 7, 5], [12, 60, 6, 7], [42, 146, 3.4, 4], [92, 128, 5, 4], [146, 128, 7, 6], [60, 46, 6, 4], [128, 164, 6, 4]],
    lakes: [[24, 32, 9, 7], [44, 24, 7, 6]],
    towns: [{ x: 88, z: 88, nx: 5, nz: 3, block: 10, tall: 0.5 }, { x: 110, z: 146, nx: 2, nz: 1, block: 8, tall: 0.15 }],
    roads: [
      { path: [[27, 147], [40, 131], [46, 118], [53, 109]] },
      { path: [[67, 153], [68, 138], [67, 122], [67, 109]] },
      { path: [[24, 103], [38, 99], [45, 95.5], [53, 95]] },
      { path: [[72, 157], [85, 154], [98, 152]] },
      { path: [[110, 140], [109, 125], [109, 109]] },
      { path: [[53, 81], [40, 80], [22, 78], [8, 82]] },
    ],
    homes: [[21, 153], [155, 23], [66, 160], [110, 16], [17, 104], [159, 72]],
    ore: [[35, 158, 14, 1600], [8, 142, 12, 1600], [80, 166, 14, 1600], [53, 152, 12, 1600], [8, 116, 13, 1600], [28, 116, 12, 1600], [22, 88, 12, 1750], [82, 122, 14, 1900], [130, 146, 14, 2100], [10, 40, 14, 2250], [146, 160, 14, 2250], [42, 42, 14, 2250]],
    houses: [['oelpumpe', 30, 66], ['oelpumpe', 86, 140], ['oelpumpe', 132, 134], ['wohnhaus', 36, 106], ['tankstelle', 74, 142], ['oelpumpe', 24, 46], ['lagerhalle', 122, 158]],
  },
  atoll: {
    name: 'Korallenatoll', text: 'Zwei Inselbögen um eine Lagune. Landungsboote bringen Truppen und Panzer hinüber', climate: 'tropen', seed: 64, grid: 120,
    rocks: [[10, 60, 3, 3.4], [56, 109, 3.4, 2.8], [36, 78, 2.4, 2.2]],
    lakes: [],
    islands: [[29, 88, 20, 18], [17, 68, 15, 16], [18, 48, 13, 12], [50, 101, 18, 14], [68, 104, 12, 11], [60, 60, 10, 9]],
    homes: [[28, 89], [92, 31]],
    ore: [[39, 99, 14, 2000], [16, 82, 12, 2000], [22, 68, 13, 2200], [52, 100, 12, 2200], [17, 49, 13, 2500], [69, 104, 10, 2500]],
    houses: [['oelpumpe', 55, 56], ['wohnhaus', 24, 52], ['oelpumpe', 11, 72], ['lagerhalle', 60, 98]],
  },
  fjord: {
    name: 'Nordfjord', text: 'Ein tiefer Fjord teilt das Eisland. Drei Brücken, dazwischen kreuzen die Schiffe', climate: 'schnee', seed: 83, grid: 120, naval: true,
    rocks: [[7, 62, 5, 7], [34, 58, 4, 3.2], [40, 113, 5, 3.6], [30, 12, 6, 4], [12, 32, 4.5, 5]],
    lakes: [[60, 60, 13, 11], [53, 43, 12, 12], [57, 25, 12, 12], [51, 7, 12, 12]],
    roads: [
      { path: [[30, 88], [45, 73], [60, 60], [75, 47], [90, 32]], through: true },
      { path: [[18, 62], [22, 42], [36, 27], [54, 22], [74, 20], [86, 20]] },
    ],
    homes: [[20, 99], [100, 21]],
    ore: [[33, 109, 14, 1600], [8, 86, 12, 1600], [22, 74, 12, 1750], [44, 98, 13, 1750], [12, 16, 13, 2200], [33, 42, 12, 2100]],
    houses: [['wohnhaus', 26, 63], ['wohnhaus', 32, 67], ['lagerhalle', 40, 84], ['oelpumpe', 14, 50], ['oelpumpe', 48, 111], ['wohnhaus', 28, 31]],
  },
  meerenge: {
    name: 'Meerenge', text: 'Eine breite Wasserstraße zwischen zwei Wüstenküsten, nur eine Brücke. Für bis zu vier Generäle', climate: 'wueste', seed: 19, grid: 150, naval: true,
    rocks: [[8, 98, 5, 6], [31, 84, 5, 4], [86, 129, 6, 4], [40, 113, 3, 3], [112, 142, 6, 4]],
    lakes: [[75, 75, 17, 13], [55, 60, 16, 13], [37, 45, 15, 13], [19, 31, 15, 13], [3, 17, 13, 13]],
    roads: [{ path: [[42, 104], [54, 94], [64, 85], [75, 75], [86, 65], [96, 56], [108, 46]], through: true }],
    homes: [[20, 129], [130, 21], [62, 135], [88, 15]],
    ore: [[34, 139, 14, 1600], [8, 115, 13, 1600], [77, 142, 13, 1600], [48, 124, 11, 1700], [14, 78, 14, 2000], [68, 106, 13, 2000], [9, 58, 13, 2300], [106, 122, 14, 2200], [133, 138, 12, 2500]],
    houses: [['oelpumpe', 24, 68], ['oelpumpe', 94, 112], ['wohnhaus', 48, 100], ['wohnhaus', 56, 103], ['lagerhalle', 36, 98], ['oelpumpe', 122, 128]],
  },
  weltmeer: {
    name: 'Weltmeer', text: 'Sechs Inseln, sechs Generäle und sehr viel Wasser. Wer die See beherrscht, gewinnt', climate: 'tropen', seed: 47, grid: 176,
    rocks: [[10, 156, 3.4, 3], [92, 162, 3, 2.6], [8, 104, 3, 3.4]],
    lakes: [],
    islands: [[27, 148, 26, 23], [79, 153, 22, 19], [20, 98, 19, 20], [88, 88, 15, 12], [55, 117, 11, 10], [53, 71, 11, 10], [30, 43, 13, 11], [66, 29, 11, 10]],
    homes: [[26, 150], [150, 26], [78, 154], [98, 22], [20, 98], [156, 78]],
    ore: [[39, 159, 13, 2000], [11, 140, 12, 2000], [36, 136, 12, 2000], [66, 161, 11, 2000], [90, 150, 12, 2000], [12, 86, 12, 2000], [28, 109, 12, 2000], [55, 118, 10, 2700], [53, 72, 10, 2700], [31, 44, 12, 2700], [67, 30, 10, 2700]],
    houses: [['oelpumpe', 82, 84], ['wohnhaus', 90, 80], ['oelpumpe', 24, 37], ['oelpumpe', 60, 25]],
  },
  canyon: {
    name: 'Roter Canyon', text: 'Enge Schluchten und weite Kessel, kein Tropfen Wasser. Mauern lohnen sich hier', climate: 'wueste', seed: 92, grid: 140,
    rocks: [[37, 104, 4, 11], [9, 93, 9, 3.4], [49, 113, 3, 7], [31, 79, 9, 3.4], [58, 94, 3.6, 8], [13, 61, 5, 8], [41, 58, 8, 3.8], [28, 40, 4, 7], [60, 76, 6, 3.2], [92, 118, 4, 8], [112, 128, 7, 3.6]],
    lakes: [],
    homes: [[18, 121], [122, 19], [68, 126], [72, 14]],
    ore: [[31, 131, 14, 1600], [7, 106, 12, 1600], [82, 131, 13, 1600], [54, 131, 10, 1600], [21, 91, 12, 1850], [47, 93, 12, 1850], [27, 65, 13, 2100], [68, 88, 10, 2100], [11, 40, 13, 2350], [102, 122, 13, 2250]],
    houses: [['oelpumpe', 22, 70], ['oelpumpe', 48, 70], ['oelpumpe', 80, 108], ['wohnhaus', 40, 84], ['lagerhalle', 20, 52], ['oelpumpe', 124, 126]],
  },
};
/** Kantenlänge, auf die jede Karte wächst, in Zellen. */
const SIZE: Record<MapType, number> = { rotfels: 140, duenen: 140, frost: 140, bucht: 144, inseln: 144, kreuzstadt: 160, zweistrom: 176, archipel: 176, metropole: 200, atoll: 164, fjord: 160, meerenge: 184, weltmeer: 200, canyon: 172 };
/** Umkreis eines Startplatzes, in dem die Vorräte nah an der Basis bleiben, und wie weit sie trotzdem hinausrücken. */
const NEAR_HOME = { radius: 20, spread: 1.12 };

/**
 * Zieht eine Karte auseinander: Abstände wachsen, Städte behalten ihre Maße, und Straßen treffen sie weiter an derselben Stelle.
 * So passen auch große Gebäude wie der Flughafen bequem in die Basis.
 */
function enlarge(d: MapDef, grid: number): MapDef {
  const old = d.grid ?? MAP_GRID;
  const k = grid / old;
  const to = (v: number): number => grid / 2 + (v - old / 2) * k;
  const towns = (d.towns ?? []).map((t) => ({ from: t, x: Math.round(to(t.x) * 2) / 2, z: Math.round(to(t.z) * 2) / 2 }));
  const homes = d.homes.map(([x, z], i) => {
    // Der zweite eines Paars liegt genau gespiegelt
    const [a, b] = d.homes[i - (i % 2)]!;
    return i % 2 ? [grid - Math.round(to(a)), grid - Math.round(to(b))] as const : [Math.round(to(x)), Math.round(to(z))] as const;
  });
  const place = (x: number, z: number): [number, number] => {
    for (const t of towns) {
      const [w, h] = [(t.from.nx * (t.from.block + TOWN.street)) / 2 + 3, (t.from.nz * (t.from.block + TOWN.street)) / 2 + 3];
      if (Math.abs(x - t.from.x) <= w && Math.abs(z - t.from.z) <= h) return [t.x + x - t.from.x, t.z + z - t.from.z];
      // Dasselbe für die gespiegelte Stadt
      if (Math.abs(old - x - t.from.x) <= w && Math.abs(old - z - t.from.z) <= h) return [grid - (t.x + old - x - t.from.x), grid - (t.z + old - z - t.from.z)];
    }
    return [to(x), to(z)];
  };
  const nearHome = (x: number, z: number): [number, number] => {
    const i = d.homes.findIndex(([a, b]) => Math.hypot(a - x, b - z) < NEAR_HOME.radius);
    return i < 0 ? place(x, z) : [homes[i]![0] + (x - d.homes[i]![0]) * NEAR_HOME.spread, homes[i]![1] + (z - d.homes[i]![1]) * NEAR_HOME.spread];
  };
  const oval = (grow: number) => ([x, z, rx, rz]: Ellipse): Ellipse => [...place(x, z), rx * grow, rz * grow] as unknown as Ellipse;
  const whole = ([x, z]: [number, number]): [number, number] => [Math.round(x), Math.round(z)];
  return {
    ...d, grid, homes,
    rocks: d.rocks.map(oval(1 + (k - 1) * 0.35)), lakes: d.lakes.map(oval(k)), ...(d.islands && { islands: d.islands.map(oval(k)) }),
    ...(d.towns && { towns: towns.map((t) => ({ ...t.from, x: t.x, z: t.z })) }),
    ...(d.roads && { roads: d.roads.map((r) => ({ ...r, path: r.path.map(([x, z]) => place(x, z)) })) }),
    ore: d.ore.map(([x, z, count, amount]) => [...whole(nearHome(x, z)), count, amount] as const),
    houses: d.houses.map(([type, x, z]) => [type, ...whole(place(x, z))] as const),
  };
}

export const MAPS = Object.fromEntries((Object.keys(BASE) as MapType[]).map((m) => [m, enlarge(BASE[m], SIZE[m])])) as Record<MapType, MapDef>;
export const MAP_TYPES = Object.keys(MAPS) as MapType[];
