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
export const TOWN = { street: 6, country: 5.6, parks: 0.13, /** Breite der Allee. */ avenue: 8, /** Blöcke werden um bis zu so viele Zellen breiter oder schmaler, nie schmaler als. */ uneven: 3, narrowest: 7, /** So oft wird ein Block mit dem Nachbarn zusammengelegt. */ joined: 0.16 };
/** Fahrbahnhöhe von Brücken. */
export const DECK = 0.5;

export type MapType = 'rotfels' | 'duenen' | 'frost' | 'bucht' | 'inseln' | 'kreuzstadt' | 'zweistrom' | 'archipel' | 'metropole' | 'atoll' | 'fjord' | 'meerenge' | 'weltmeer' | 'canyon'
  | 'grossstadt' | 'hafenstadt' | 'zwillinge' | 'schlucht' | 'winterstadt' | 'wuestenstadt' | 'grenzstrom' | 'offensee' | 'vierecke' | 'ozean' | 'altstadt' | 'inselstadt' | 'dreistaedte' | 'polarhafen';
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
  /** Die Basen liegen fest: Du startest immer unten oder links, der Gegner gegenüber. */
  fixed?: boolean;
  /** Startplätze, immer paarweise: erst der eigene, dann der gespiegelte des Gegners. Zwei Plätze reichen für 1 gegen 1, sechs für 3 gegen 3. */
  homes: readonly (readonly [number, number])[];
  /** Vorratslager: Mitte x, Mitte z, Anzahl der Stapel, Menge je Stapel. */
  ore: readonly (readonly [number, number, number, number])[];
  /** Zivilgebäude: linke obere Zelle. Die andere Hälfte entsteht gespiegelt. */
  houses: readonly (readonly [CivilType, number, number])[];
}

/** Für diese Straßenbreite sind die Städte im Grundmaß gezeichnet. */
const DRAWN_STREET = 4;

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
      [27, 19],
      [81, 89],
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
    homes: [[19, 87], [89, 21], [26, 28], [82, 80]],
    ore: [[33, 94, 14, 1450], [9, 73, 11, 1450], [24, 60, 12, 1600], [56, 84, 13, 1600], [54, 54, 9, 2400], [84, 92, 13, 1900], [16, 22, 14, 1900]],
    houses: [['lagerhalle', 44, 66], ['wohnhaus', 31, 51], ['wohnhaus', 45, 53], ['oelpumpe', 47, 92], ['oelpumpe', 12, 58], ['oelpumpe', 70, 78]],
  },
  frost: {
    name: 'Frostpass', text: 'Ein Gebirge trennt die Lager, drei Pässe führen hindurch', climate: 'schnee', seed: 41,
    rocks: [[8, 9, 6, 6], [20, 22, 8.5, 8], [30, 31, 7, 6], [44, 45, 8, 7], [40, 97, 3, 6], [8, 62, 6, 3], [36, 72, 3.4, 3]],
    lakes: [[50, 76, 6, 4]],
    homes: [[19, 87], [89, 21], [37, 16], [71, 92]],
    ore: [[33, 96, 14, 1450], [8, 75, 10, 1450], [22, 58, 13, 1600], [58, 90, 13, 1600], [12, 40, 13, 1900], [84, 96, 13, 1900], [54, 54, 8, 2400]],
    houses: [['wohnhaus', 28, 66], ['wohnhaus', 33, 62], ['lagerhalle', 60, 78], ['oelpumpe', 46, 86], ['oelpumpe', 16, 50], ['hochhaus', 58, 47]],
  },
  bucht: {
    name: 'Smaragdbucht', text: 'Meer in der Mitte, Kampf an Land und auf See', climate: 'tropen', seed: 12, naval: true,
    rocks: [[6, 40, 4, 5], [44, 100, 5, 3.4], [23, 66, 2.6, 2.4]],
    lakes: [[54, 54, 15, 12], [40, 41, 13, 11], [26, 27, 11, 9], [42, 68, 11, 9], [60, 40, 8, 7]],
    homes: [[18, 88], [90, 20], [16, 17], [92, 91]],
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
    ore: [[34, 132, 13, 1900], [10, 122, 12, 1900], [36, 108, 13, 1900], [54, 134, 12, 1900], [78, 134, 12, 1900], [18, 58, 14, 2400], [34, 22, 14, 2400], [67, 91, 12, 2400]],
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
    ore: [[35, 158, 14, 1600], [8, 142, 12, 1600], [80, 166, 14, 1600], [53, 152, 12, 1600], [8, 116, 13, 1600], [28, 116, 12, 1600], [22, 88, 12, 1750], [82, 122, 14, 1900], [130, 146, 14, 2100], [10, 40, 14, 2250], [146, 160, 14, 2250], [37, 44, 14, 2250]],
    houses: [['oelpumpe', 30, 66], ['oelpumpe', 86, 140], ['oelpumpe', 132, 134], ['wohnhaus', 36, 106], ['tankstelle', 74, 142], ['oelpumpe', 24, 46], ['lagerhalle', 122, 158]],
  },
  atoll: {
    name: 'Korallenatoll', text: 'Zwei Inselbögen um eine Lagune. Landungsboote bringen Truppen und Panzer hinüber', climate: 'tropen', seed: 64, grid: 120,
    rocks: [[10, 60, 3, 3.4], [56, 109, 3.4, 2.8], [36, 78, 2.4, 2.2]],
    lakes: [],
    islands: [[29, 88, 20, 18], [17, 68, 15, 16], [18, 48, 13, 12], [50, 101, 18, 14], [68, 104, 12, 11], [60, 60, 10, 9]],
    homes: [[28, 89], [92, 31], [20, 60], [100, 60]],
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
    homes: [[20, 99], [100, 21], [18, 19], [102, 101]],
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
  grossstadt: {
    name: 'Großstadt', text: 'Eine Stadt aus vierzig Blöcken trennt die Lager. Lager im Süden und Norden, dazwischen Häuserkampf', climate: 'mild', seed: 201, grid: 204, fixed: true,
    rocks: [[8, 146, 5, 6], [22, 120, 5, 4], [196, 148, 5, 7], [182, 122, 4, 4]],
    lakes: [[20, 98, 8, 6]],
    towns: [{ x: 102, z: 102, nx: 8, nz: 5, block: 10, tall: 0.55 }],
    roads: [
      { path: [[102, 166], [102, 152], [102, 137]] },
      { path: [[60, 168], [60, 152], [60, 137]] },
      { path: [[144, 168], [144, 152], [144, 137]] },
      { path: [[46, 123], [32, 128], [26, 142], [30, 160]] },
    ],
    homes: [[102, 178], [102, 26], [52, 180], [152, 24], [152, 180], [52, 24]],
    ore: [[118, 190, 14, 2000], [86, 190, 14, 2000], [36, 190, 13, 2000], [68, 192, 11, 2000], [168, 190, 13, 2000], [136, 192, 11, 2000], [16, 166, 12, 2300], [188, 168, 12, 2300], [34, 104, 13, 2600]],
    houses: [['oelpumpe', 80, 148], ['oelpumpe', 122, 148], ['tankstelle', 40, 146], ['tankstelle', 164, 146], ['oelpumpe', 12, 132]],
  },
  hafenstadt: {
    name: 'Hafenstadt', text: 'Stadt zwischen zwei Meeresbuchten. Panzer durch die Straßen, Schiffe an den Flanken', climate: 'mild', seed: 214, grid: 196, naval: true, fixed: true,
    rocks: [[140, 186, 5, 4], [22, 186, 5, 4]],
    lakes: [[8, 98, 25, 34], [12, 76, 20, 18]],
    towns: [{ x: 98, z: 98, nx: 5, nz: 4, block: 10, tall: 0.45 }],
    roads: [
      { path: [[91, 160], [91, 144], [91, 126]] },
      { path: [[54, 160], [60, 144], [63, 126]] },
      { path: [[140, 158], [136, 142], [133, 126]] },
    ],
    homes: [[98, 172], [98, 24], [50, 172], [146, 24]],
    ore: [[114, 184, 14, 2000], [80, 184, 13, 2000], [36, 180, 13, 2000], [62, 186, 11, 2000], [164, 176, 14, 2300], [172, 148, 12, 2300], [44, 146, 12, 2300]],
    houses: [['oelpumpe', 116, 142], ['oelpumpe', 70, 142], ['lagerhalle', 48, 124], ['oelpumpe', 180, 162]],
  },
  zwillinge: {
    name: 'Zwillingsstädte', text: 'Zwei Städte an einem Fluss, drei Brücken. Jeder hält sein Ufer, wer hinüberkommt, gewinnt', climate: 'mild', seed: 223, grid: 200, fixed: true,
    rocks: [[8, 70, 5, 6], [8, 134, 5, 6], [62, 186, 5, 5], [58, 14, 5, 5]],
    lakes: [[100, 100, 8, 17], [98, 72, 8, 17], [101, 44, 8, 17], [98, 14, 8, 18]],
    towns: [{ x: 62, z: 100, nx: 3, nz: 5, block: 10, tall: 0.45 }],
    roads: [
      { path: [[83, 93], [92, 97], [100, 100], [108, 103], [117, 107]], through: true },
      { path: [[69, 65], [82, 53], [100, 48], [118, 53], [131, 65]] },
      { path: [[29, 96], [41, 93]] },
      { path: [[34, 154], [44, 146], [55, 135]] },
    ],
    homes: [[20, 101], [180, 99], [26, 166], [174, 34], [26, 34], [174, 166]],
    ore: [[12, 118, 13, 2000], [12, 84, 13, 2000], [12, 180, 13, 2000], [42, 182, 12, 2000], [12, 20, 13, 2000], [42, 18, 12, 2000], [76, 164, 13, 2400], [76, 36, 13, 2400]],
    houses: [['oelpumpe', 70, 152], ['oelpumpe', 70, 46], ['tankstelle', 42, 54], ['lagerhalle', 34, 122]],
  },
  schlucht: {
    name: 'Häuserschlucht', text: 'Ein langer Streifen Hochhäuser quer über die ganze Karte. Zwölf Straßen führen hindurch', climate: 'wueste', seed: 236, grid: 204, fixed: true,
    rocks: [[8, 150, 5, 5], [196, 150, 5, 5], [74, 152, 4, 3.4], [130, 152, 4, 3.4]],
    lakes: [],
    towns: [{ x: 102, z: 102, nx: 12, nz: 2, block: 10, tall: 0.7 }],
    roads: [
      { path: [[102, 164], [102, 142], [102, 116]] },
      { path: [[46, 166], [46, 142], [46, 116]] },
      { path: [[158, 166], [158, 142], [158, 116]] },
      { path: [[46, 142], [74, 138], [102, 142], [130, 138], [158, 142]] },
    ],
    homes: [[102, 176], [102, 28], [48, 178], [156, 26], [156, 178], [48, 26]],
    ore: [[118, 190, 14, 2000], [86, 190, 14, 2000], [32, 190, 13, 2000], [64, 192, 11, 2000], [172, 190, 13, 2000], [140, 192, 11, 2000], [18, 130, 13, 2400], [186, 130, 13, 2400]],
    houses: [['oelpumpe', 84, 128], ['oelpumpe', 118, 128], ['oelpumpe', 28, 152], ['tankstelle', 172, 150]],
  },
  winterstadt: {
    name: 'Winterstadt', text: 'Verschneite Stadt zwischen Bergen und zugefrorenen Seen. Die Lager liegen im Westen und Osten', climate: 'schnee', seed: 248, grid: 200, fixed: true,
    rocks: [[52, 60, 9, 7], [54, 146, 8, 7], [96, 182, 12, 6], [8, 66, 6, 7], [8, 134, 6, 7], [100, 152, 6, 4]],
    lakes: [[76, 160, 9, 7], [44, 100, 6, 9]],
    towns: [{ x: 100, z: 100, nx: 4, nz: 4, block: 10, tall: 0.35 }],
    roads: [
      { path: [[30, 118], [48, 118], [72, 114]] },
      { path: [[38, 170], [60, 170], [84, 160], [100, 142], [100, 128]] },
    ],
    homes: [[21, 100], [179, 100], [30, 172], [170, 28], [30, 28], [170, 172]],
    ore: [[12, 116, 13, 2000], [12, 84, 13, 2000], [14, 186, 13, 2000], [46, 186, 12, 2000], [14, 14, 13, 2000], [46, 14, 12, 2000], [124, 158, 13, 2500], [76, 44, 13, 2500]],
    houses: [['wohnhaus', 58, 124], ['wohnhaus', 62, 130], ['oelpumpe', 60, 84], ['oelpumpe', 120, 146], ['lagerhalle', 84, 142]],
  },
  wuestenstadt: {
    name: 'Wüstenmetropole', text: 'Altstadt in der Mitte, zwei Vororte an den Seiten, viel offenes Bauland vor den Toren', climate: 'duenen', seed: 259, grid: 208, fixed: true,
    rocks: [[74, 150, 4, 3.4], [134, 150, 4, 3.4], [8, 152, 5, 6]],
    lakes: [[104, 146, 7, 5]],
    towns: [{ x: 104, z: 104, nx: 4, nz: 3, block: 10, tall: 0.5 }, { x: 34, z: 104, nx: 2, nz: 4, block: 9, tall: 0.15 }],
    roads: [
      { path: [[76, 97], [62, 99], [47, 104]] },
      { path: [[60, 172], [70, 152], [76, 125]] },
      { path: [[148, 172], [138, 152], [132, 125]] },
      { path: [[34, 130], [38, 150], [44, 166]] },
    ],
    homes: [[104, 180], [104, 28], [48, 182], [160, 26], [160, 182], [48, 26]],
    ore: [[120, 194, 14, 2000], [88, 194, 14, 2000], [32, 194, 13, 2000], [64, 196, 11, 2000], [176, 194, 13, 2000], [144, 196, 11, 2000], [18, 164, 13, 2400], [188, 164, 13, 2400], [62, 118, 10, 2600]],
    houses: [['oelpumpe', 90, 154], ['oelpumpe', 116, 154], ['tankstelle', 52, 134], ['oelpumpe', 160, 138]],
  },
  grenzstrom: {
    name: 'Grenzstrom', text: 'Ein schiffbarer Strom als Grenze, an jedem Ufer eine Stadt, drei Brücken. Boote, Panzer und Flugzeuge', climate: 'mild', seed: 267, grid: 208, naval: true, fixed: true,
    rocks: [[8, 146, 5, 6], [200, 146, 5, 6], [30, 156, 4, 4]],
    lakes: [[104, 104, 17, 11], [78, 102, 17, 11], [52, 106, 17, 11], [26, 103, 17, 11], [2, 106, 16, 12]],
    towns: [{ x: 104, z: 146, nx: 4, nz: 2, block: 10, tall: 0.4 }],
    roads: [
      { path: [[104, 132], [104, 118], [104, 104], [104, 90], [104, 76]], through: true },
      { path: [[62, 170], [52, 150], [50, 128], [50, 106], [50, 82], [56, 66], [76, 62]] },
      { path: [[76, 160], [66, 168], [56, 176]] },
      { path: [[132, 160], [142, 168], [152, 176]] },
    ],
    homes: [[104, 184], [104, 24], [44, 186], [164, 22], [164, 186], [44, 22]],
    ore: [[122, 196, 14, 2000], [86, 196, 14, 2000], [28, 196, 13, 2000], [62, 198, 11, 2000], [180, 196, 13, 2000], [146, 198, 11, 2000], [18, 170, 13, 2400], [190, 170, 13, 2400], [160, 134, 12, 2600]],
    houses: [['oelpumpe', 30, 134], ['oelpumpe', 176, 128], ['lagerhalle', 66, 134], ['oelpumpe', 140, 128]],
  },
  offensee: {
    name: 'Offene See', text: 'Nichts als Wasser, in zwei Ecken je eine große Insel. Hier entscheiden Flotte und Flugzeuge', climate: 'tropen', seed: 271, grid: 200, fixed: true,
    rocks: [[12, 188, 4, 3.4]],
    lakes: [],
    islands: [[33, 166, 32, 31]],
    homes: [[33, 167], [167, 33]],
    ore: [[50, 180, 14, 3000], [16, 156, 13, 3000], [36, 146, 13, 3000], [22, 180, 12, 3000], [52, 158, 11, 3000]],
    houses: [['oelpumpe', 28, 188], ['oelpumpe', 44, 142], ['wohnhaus', 12, 166]],
  },
  vierecke: {
    name: 'Vier Ecken', text: 'Vier Inseln in den Ecken, dazwischen offenes Meer und in der Mitte ein Eiland mit Öl', climate: 'tropen', seed: 283, grid: 208, fixed: true,
    rocks: [[12, 196, 3.6, 3.2], [12, 12, 3.6, 3.2]],
    lakes: [],
    islands: [[33, 176, 31, 29], [33, 32, 31, 29], [104, 104, 12, 11]],
    homes: [[33, 177], [175, 31], [33, 31], [175, 177]],
    ore: [[50, 190, 14, 2700], [15, 166, 13, 2700], [38, 156, 12, 2700], [50, 18, 14, 2700], [15, 42, 13, 2700], [38, 52, 12, 2700], [99, 109, 8, 3200]],
    houses: [['oelpumpe', 98, 98], ['oelpumpe', 24, 194], ['oelpumpe', 24, 12]],
  },
  ozean: {
    name: 'Großer Ozean', text: 'Vier Inselgruppen in den Ecken, je eine Hauptinsel mit zwei Nachschubinseln. Die größte Seekarte', climate: 'tropen', seed: 296, grid: 216, fixed: true,
    rocks: [[12, 204, 3.6, 3.2], [12, 12, 3.6, 3.2]],
    lakes: [],
    islands: [[32, 184, 29, 27], [76, 200, 11, 9], [18, 142, 10, 11], [32, 32, 29, 27], [76, 16, 11, 9], [18, 74, 10, 11]],
    homes: [[32, 185], [184, 31], [32, 31], [184, 185]],
    ore: [[48, 197, 13, 2500], [15, 174, 13, 2500], [38, 165, 12, 2500], [76, 200, 12, 3400], [18, 142, 12, 3400], [48, 19, 13, 2500], [15, 42, 13, 2500], [38, 51, 12, 2500], [76, 16, 12, 3400], [18, 74, 12, 3400]],
    houses: [['oelpumpe', 80, 203], ['oelpumpe', 12, 146], ['oelpumpe', 80, 10], ['oelpumpe', 12, 68]],
  },
  altstadt: {
    name: 'Altstadt', text: 'Enge Gassen, rote Dächer, sechsunddreißig kleine Blöcke. Hier zählt, wer die Häuser hat', climate: 'mild', seed: 311, grid: 200, fixed: true,
    rocks: [[100, 186, 7, 5], [8, 100, 5, 9]],
    lakes: [[44, 118, 6, 9]],
    towns: [{ x: 100, z: 100, nx: 6, nz: 6, block: 8, tall: 0.1 }],
    roads: [
      { path: [[42, 164], [54, 150], [64, 138]] },
      { path: [[158, 164], [146, 150], [136, 138]] },
      { path: [[100, 172], [104, 156], [100, 138]] },
    ],
    homes: [[28, 172], [172, 28], [172, 172], [28, 28]],
    ore: [[14, 186, 14, 2200], [46, 186, 13, 2200], [14, 154, 12, 2200], [186, 186, 14, 2200], [154, 186, 13, 2200], [186, 154, 12, 2200], [76, 168, 12, 2600], [28, 134, 11, 2600]],
    houses: [['oelpumpe', 66, 156], ['oelpumpe', 132, 156], ['oelpumpe', 20, 118], ['tankstelle', 116, 162]],
  },
  inselstadt: {
    name: 'Inselstadt', text: 'Eine Stadt auf der Insel in der Mitte, vier Brücken führen hinein. Wer sie hält, hat das Öl und den Hafen', climate: 'tropen', seed: 323, grid: 204, naval: true, fixed: true,
    rocks: [[12, 192, 4, 4], [192, 192, 4, 4]],
    lakes: [],
    islands: [[102, 102, 47, 36], [34, 172, 37, 33], [170, 172, 37, 33]],
    towns: [{ x: 102, z: 102, nx: 4, nz: 3, block: 10, tall: 0.4 }],
    roads: [
      { path: [[46, 160], [58, 146], [70, 132], [76, 122]] },
      { path: [[158, 160], [146, 146], [134, 132], [128, 122]] },
    ],
    homes: [[32, 174], [172, 30], [172, 174], [32, 30]],
    ore: [[50, 186, 14, 2600], [14, 162, 13, 2600], [40, 154, 12, 2600], [154, 186, 14, 2600], [190, 162, 13, 2600], [164, 154, 12, 2600], [66, 108, 9, 3000]],
    houses: [['oelpumpe', 68, 92], ['oelpumpe', 134, 92], ['oelpumpe', 24, 190]],
  },
  dreistaedte: {
    name: 'Drei Städte', text: 'Drei kleine Städte in einer Reihe, dazwischen Felder. Jede hat Tankstelle und Markthalle, also Geld', climate: 'wueste', seed: 337, grid: 208, fixed: true,
    rocks: [[72, 134, 5, 4], [136, 134, 5, 4], [104, 178, 8, 5], [8, 150, 5, 8]],
    lakes: [[72, 78, 6, 4]],
    towns: [{ x: 104, z: 104, nx: 3, nz: 3, block: 9, tall: 0.45 }, { x: 34, z: 104, nx: 2, nz: 3, block: 9, tall: 0.2 }],
    roads: [
      { path: [[47, 104], [66, 107], [84, 104]] },
      { path: [[104, 164], [100, 146], [104, 124]] },
      { path: [[52, 172], [40, 150], [34, 124]] },
    ],
    homes: [[104, 160], [104, 48], [40, 180], [168, 28], [168, 180], [40, 28]],
    ore: [[122, 172, 13, 2200], [84, 172, 13, 2200], [22, 194, 13, 2200], [58, 192, 12, 2200], [186, 194, 13, 2200], [150, 192, 12, 2200], [14, 134, 11, 2600], [194, 134, 11, 2600]],
    houses: [['tankstelle', 58, 116], ['oelpumpe', 84, 142], ['oelpumpe', 122, 142], ['tankstelle', 131, 118], ['oelpumpe', 60, 152]],
  },
  polarhafen: {
    name: 'Polarhafen', text: 'Ein Eismeer in der Mitte, an jedem Ufer eine Hafenstadt. Zwei schmale Landbrücken außen herum', climate: 'schnee', seed: 349, grid: 208, naval: true, fixed: true,
    rocks: [[8, 128, 5, 5], [62, 184, 7, 5], [150, 182, 6, 5]],
    lakes: [[104, 104, 44, 17], [70, 104, 30, 13]],
    towns: [{ x: 104, z: 146, nx: 4, nz: 2, block: 9, tall: 0.25 }],
    roads: [
      { path: [[78, 146], [48, 142], [22, 124], [18, 104]] },
      { path: [[104, 174], [108, 166], [104, 159]] },
      { path: [[60, 170], [70, 162], [78, 158]] },
    ],
    homes: [[104, 184], [104, 24], [36, 178], [172, 30], [172, 178], [36, 30]],
    ore: [[122, 196, 14, 2200], [86, 196, 14, 2200], [18, 190, 13, 2200], [52, 194, 12, 2200], [190, 190, 13, 2200], [156, 194, 12, 2200], [16, 156, 12, 2600], [192, 152, 12, 2600]],
    houses: [['oelpumpe', 34, 132], ['oelpumpe', 168, 134], ['lagerhalle', 58, 132], ['oelpumpe', 140, 164]],
  },
};
/** Kantenlänge, auf die jede Karte wächst, in Zellen. */
const SIZE: Record<MapType, number> = {
  rotfels: 194, duenen: 204, frost: 194, bucht: 204, inseln: 208, kreuzstadt: 224, zweistrom: 238, archipel: 236, metropole: 260, atoll: 228, fjord: 224, meerenge: 248, weltmeer: 264, canyon: 234,
  grossstadt: 260, hafenstadt: 248, zwillinge: 254, schlucht: 260, winterstadt: 254, wuestenstadt: 264, grenzstrom: 264, offensee: 254, vierecke: 264, ozean: 264, altstadt: 254, inselstadt: 260, dreistaedte: 264, polarhafen: 264,
};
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
      const [w, h] = [(t.from.nx * (t.from.block + DRAWN_STREET)) / 2 + 3, (t.from.nz * (t.from.block + DRAWN_STREET)) / 2 + 3];
      // Breitere Straßen machen die Stadt größer, alles darin rückt entsprechend nach außen
      const wider = (t.from.block + TOWN.street) / (t.from.block + DRAWN_STREET);
      if (Math.abs(x - t.from.x) <= w && Math.abs(z - t.from.z) <= h) return [t.x + (x - t.from.x) * wider, t.z + (z - t.from.z) * wider];
      // Dasselbe für die gespiegelte Stadt
      if (Math.abs(old - x - t.from.x) <= w && Math.abs(old - z - t.from.z) <= h) return [grid - (t.x + (old - x - t.from.x) * wider), grid - (t.z + (old - z - t.from.z) * wider)];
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
