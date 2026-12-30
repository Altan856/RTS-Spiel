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
/**
 * Hohe Brücken über schiffbares Wasser. `from`: ab so vielen Zellen Wasserbreite. `high`: Fahrbahn in der Mitte. Die Auffahrt beginnt
 * `ramp` Zellen vor dem Ufer und ist nach `climb` Zellen ganz oben. Die zwei Pylonen stehen bei diesem Anteil der Wasserbreite, dazwischen fahren die Schiffe.
 */
export const SPAN = { from: 15, high: 9.6, ramp: 12, climb: 27, tower: 0.24, /** Höhe der Pylonen über der Fahrbahn. */ rise: 13, /** Neben der Auffahrt kommt ab dieser Höhe niemand mehr hinauf. */ wall: 0.7, /** Freiraum unter der Fahrbahn für Masten, höhere fahren ein. */ clear: 1.1 };

export type MapType = 'rotfels' | 'duenen' | 'frost' | 'canyon' | 'dreistaedte' | 'grossstadt' | 'zweistrom' | 'bucht' | 'fjord' | 'inselstadt' | 'archipel' | 'inseln' | 'atoll' | 'weltmeer' | 'ozean';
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
  /** Inseln mitten in den Gewässern aus `lakes`. */
  isles?: readonly Ellipse[];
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

type Heap = readonly [number, number, number, number];
/**
 * Vorräte einer Basis: zwei Lager gleich daneben auf der vom Kartenkern abgewandten Seite, dazu eines etwas weiter weg.
 * `centre`: Kartenmitte in Zellen, `amount`: Menge je Stapel.
 */
function supplies(x: number, z: number, centre: number, amount = 2000): Heap[] {
  const away = Math.atan2(x - centre, z - centre);
  const at = (turn: number, distance: number, count: number, more = 1): Heap => [Math.round(x + Math.sin(away + turn) * distance), Math.round(z + Math.cos(away + turn) * distance), count, Math.round(amount * more)];
  return [at(1.25, 18, 14), at(-1.25, 18, 14), at(2.5, 27, 12, 1.25)];
}

/** Alle Karten in Spielgröße. Jede hat ihre eigene Idee, und auf fast jeder gibt es eine Stadt, die Verstärkung liefert. */
export const MAPS: Record<MapType, MapDef> = {
  /* ---------- Nur Land ---------- */
  rotfels: {
    name: 'Rotfelstal', text: 'Übersichtliches Tal mit einem Dorf in der Mitte. Gut zum Kennenlernen', climate: 'wueste', seed: 7, grid: 230,
    rocks: [[92, 206, 7, 11], [16, 122, 11, 7], [64, 84, 7, 10], [150, 172, 8, 6], [118, 176, 5, 8], [40, 104, 6, 5]],
    lakes: [[72, 142, 9, 7]],
    towns: [{ x: 115, z: 115, nx: 2, nz: 2, block: 8, tall: 0.15 }],
    roads: [{ path: [[58, 174], [84, 162], [96, 146], [101, 129]] }, { path: [[174, 172], [152, 154], [129, 129]] }],
    homes: [[42, 188], [188, 42], [188, 186], [42, 44]],
    ore: [...supplies(42, 188, 115, 1700), ...supplies(188, 186, 115, 1700), [22, 90, 12, 2300], [115, 206, 12, 2300]],
    houses: [['oelpumpe', 60, 116], ['oelpumpe', 134, 188], ['tankstelle', 88, 164], ['wohnhaus', 104, 168], ['hochhaus', 122, 158], ['lagerhalle', 40, 134]],
  },
  duenen: {
    name: 'Dünenmeer', text: 'Weite Wüste mit einer Oasenstadt. Viel Platz für große Panzerschlachten', climate: 'duenen', seed: 23, grid: 280,
    rocks: [[92, 226, 9, 5], [150, 238, 9, 5], [24, 142, 7, 11], [118, 92, 8, 5], [78, 158, 5, 8], [196, 196, 6, 8], [62, 108, 6, 5]],
    lakes: [[104, 178, 9, 7]],
    towns: [{ x: 140, z: 140, nx: 2, nz: 2, block: 10, tall: 0.2 }],
    roads: [{ path: [[60, 220], [84, 194], [108, 166], [124, 156]] }, { path: [[222, 220], [196, 176], [172, 162], [156, 156]] }],
    homes: [[46, 234], [234, 46], [234, 234], [46, 46]],
    ore: [...supplies(46, 234, 140), ...supplies(234, 234, 140), [140, 214, 14, 2600], [38, 168, 12, 2600], [90, 130, 10, 3000]],
    houses: [['oelpumpe', 66, 168], ['oelpumpe', 122, 212], ['oelpumpe', 160, 212], ['oelpumpe', 30, 116], ['tankstelle', 112, 170], ['lagerhalle', 90, 146]],
  },
  frost: {
    name: 'Frostpass', text: 'Ein Gebirge trennt die Lager. Drei Pässe führen hindurch, im mittleren liegt eine Stadt', climate: 'schnee', seed: 41, grid: 270,
    rocks: [[14, 14, 24, 21], [46, 48, 24, 20], [76, 78, 19, 17], [112, 108, 11, 11], [100, 240, 11, 9], [18, 172, 11, 8], [92, 168, 6, 6], [154, 208, 11, 9], [182, 232, 8, 8]],
    lakes: [[122, 196, 10, 7]],
    towns: [{ x: 135, z: 135, nx: 2, nz: 2, block: 9, tall: 0.25 }],
    roads: [{ path: [[60, 206], [84, 186], [106, 162], [120, 150]] }, { path: [[56, 126], [78, 134], [100, 138], [120, 135]] }],
    homes: [[46, 222], [224, 48], [40, 122], [230, 148]],
    ore: [...supplies(46, 222, 135), ...supplies(40, 122, 135), [138, 232, 13, 2500], [94, 94, 10, 3000]],
    houses: [['wohnhaus', 72, 166], ['wohnhaus', 78, 162], ['oelpumpe', 116, 220], ['oelpumpe', 62, 90], ['lagerhalle', 96, 124], ['oelpumpe', 170, 200]],
  },
  canyon: {
    name: 'Roter Canyon', text: 'Enge Schluchten und weite Kessel, kein Tropfen Wasser. Mauern lohnen sich hier', climate: 'wueste', seed: 92, grid: 270,
    rocks: [[94, 206, 10, 32], [16, 170, 26, 9], [128, 244, 10, 22], [64, 148, 25, 9], [148, 198, 11, 23], [22, 62, 14, 20], [98, 102, 25, 9], [66, 74, 9, 20], [190, 214, 9, 17], [112, 180, 7, 9], [184, 176, 9, 8]],
    lakes: [],
    towns: [{ x: 135, z: 135, nx: 2, nz: 2, block: 9, tall: 0.15 }],
    roads: [{ path: [[60, 210], [68, 186], [82, 168], [104, 160], [120, 150]] }, { path: [[58, 116], [80, 126], [102, 132], [120, 135]] }],
    homes: [[44, 224], [226, 46], [40, 116], [230, 154]],
    ore: [...supplies(44, 224, 135), ...supplies(40, 116, 135), [116, 190, 11, 2600], [120, 74, 12, 2600]],
    houses: [['oelpumpe', 74, 232], ['oelpumpe', 104, 210], ['oelpumpe', 48, 160], ['lagerhalle', 88, 172], ['wohnhaus', 98, 144]],
  },
  dreistaedte: {
    name: 'Drei Städte', text: 'Drei Städte in einer Reihe. Jede liefert Verstärkung, wer zwei hält, hat das Spiel in der Hand', climate: 'wueste', seed: 337, grid: 290,
    rocks: [[96, 198, 9, 7], [194, 198, 9, 7], [14, 192, 8, 10], [98, 262, 7, 6], [192, 262, 7, 6]],
    lakes: [[96, 104, 10, 7]],
    towns: [{ x: 145, z: 145, nx: 3, nz: 3, block: 10, tall: 0.45 }, { x: 50, z: 145, nx: 2, nz: 3, block: 9, tall: 0.2 }],
    roads: [{ path: [[65, 145], [92, 150], [121, 145]] }, { path: [[145, 222], [140, 196], [145, 169]] }, { path: [[56, 226], [46, 196], [50, 167.5]] }, { path: [[234, 226], [244, 196], [240, 167.5]] }],
    homes: [[48, 242], [242, 48], [145, 240], [145, 50], [242, 242], [48, 48]],
    ore: [...supplies(48, 242, 145), ...supplies(145, 240, 145), ...supplies(242, 242, 145), [78, 178, 12, 2800], [212, 178, 12, 2800]],
    houses: [['tankstelle', 76, 158], ['oelpumpe', 118, 190], ['oelpumpe', 168, 190], ['oelpumpe', 76, 216], ['oelpumpe', 212, 216]],
  },
  grossstadt: {
    name: 'Metropole', text: 'Eine Millionenstadt füllt die Mitte. Häuserkampf, breite Alleen, Platz für sechs Generäle', climate: 'mild', seed: 239, grid: 300,
    rocks: [[12, 196, 7, 11], [98, 268, 6, 8], [202, 268, 6, 8]],
    lakes: [[100, 226, 10, 7]],
    towns: [{ x: 150, z: 150, nx: 6, nz: 5, block: 11, tall: 0.5 }, { x: 38, z: 150, nx: 2, nz: 2, block: 8, tall: 0.1 }],
    roads: [{ path: [[60, 238], [78, 216], [99, 192.5]] }, { path: [[150, 244], [150, 218], [150, 192.5]] }, { path: [[240, 238], [222, 216], [201, 192.5]] }, { path: [[52, 150], [76, 150], [99, 150]] }],
    homes: [[46, 254], [254, 46], [150, 260], [150, 40], [254, 254], [46, 46]],
    ore: [...supplies(46, 254, 150), ...supplies(150, 260, 150), ...supplies(254, 254, 150), [28, 190, 12, 2600], [272, 190, 12, 2600]],
    houses: [['oelpumpe', 72, 182], ['oelpumpe', 226, 182], ['tankstelle', 84, 158], ['oelpumpe', 180, 224], ['lagerhalle', 60, 176]],
  },
  /* ---------- Land und Meer, mit Brücken, unter denen Schiffe durchfahren ---------- */
  zweistrom: {
    name: 'Stromland', text: 'Ein mächtiger Strom teilt das Land, drei hohe Brücken führen hinüber. Darunter ist Platz für ganze Flotten', climate: 'mild', seed: 58, grid: 350, naval: true, fixed: true,
    rocks: [[14, 246, 8, 7], [116, 314, 8, 7], [234, 314, 8, 7]],
    lakes: [[175, 175, 44, 38], [122, 170, 42, 38], [70, 180, 42, 38], [14, 174, 40, 38]],
    towns: [{ x: 175, z: 250, nx: 4, nz: 2, block: 9, tall: 0.4 }],
    roads: [
      { path: [[175, 235], [175, 210], [175, 175], [175, 140], [175, 115]], through: true },
      { path: [[88, 258], [88, 240], [88, 214], [88, 175], [88, 136], [88, 110], [88, 92]] },
      { path: [[145, 250], [114, 255], [88, 256]] }, { path: [[205, 250], [236, 255], [262, 256]] },
    ],
    homes: [[48, 272], [302, 78], [302, 272], [48, 78], [175, 312], [175, 38]],
    ore: [...supplies(48, 272, 175), ...supplies(302, 272, 175), ...supplies(175, 312, 175), [122, 234, 12, 2800], [228, 234, 12, 2800]],
    houses: [['oelpumpe', 20, 226], ['oelpumpe', 324, 226], ['lagerhalle', 108, 242], ['oelpumpe', 96, 300], ['oelpumpe', 250, 300], ['tankstelle', 95, 262]],
  },
  bucht: {
    name: 'Smaragdbucht', text: 'Rund um eine riesige Bucht, darin eine Inselstadt mit zwei Brücken. Panzer und Flotte zugleich', climate: 'tropen', seed: 12, grid: 360, naval: true, fixed: true,
    rocks: [[10, 228, 6, 9], [112, 346, 8, 6], [248, 348, 8, 5], [14, 132, 5, 5]],
    lakes: [[180, 180, 134, 115]],
    isles: [[180, 180, 46, 36]],
    towns: [{ x: 180, z: 180, nx: 3, nz: 2, block: 9, tall: 0.35 }],
    roads: [{ path: [[180, 318], [180, 290], [180, 240], [180, 195]] }, { path: [[66, 310], [116, 322], [180, 318]] }, { path: [[294, 310], [244, 322], [180, 318]] }],
    homes: [[46, 314], [314, 46], [314, 314], [46, 46]],
    ore: [...supplies(46, 314, 180), ...supplies(314, 314, 180), [20, 182, 12, 2700], [146, 338, 12, 2500]],
    houses: [['oelpumpe', 22, 208], ['oelpumpe', 208, 334], ['lagerhalle', 150, 324], ['wohnhaus', 20, 152], ['oelpumpe', 334, 206]],
  },
  fjord: {
    name: 'Nordfjord', text: 'Ein breiter, tiefer Fjord zwischen zwei Ufern im Eis. Drei Brücken, auf jeder Seite eine Hafenstadt', climate: 'schnee', seed: 83, grid: 340, naval: true, fixed: true,
    rocks: [[12, 172, 9, 16], [104, 230, 7, 8], [104, 112, 7, 8], [112, 320, 8, 7], [14, 112, 7, 7]],
    lakes: [[170, 170, 36, 40], [164, 120, 35, 38], [170, 72, 36, 38], [164, 18, 36, 38]],
    towns: [{ x: 74, z: 170, nx: 2, nz: 3, block: 9, tall: 0.25 }],
    roads: [{ path: [[89, 170], [125, 170], [170, 170], [215, 170], [251, 170]], through: true }, { path: [[94, 80], [114, 72], [168, 70], [222, 70], [246, 76]] }],
    homes: [[70, 278], [270, 62], [70, 62], [270, 278]],
    ore: [...supplies(70, 278, 170), ...supplies(70, 62, 170), [112, 258, 12, 2600], [30, 220, 12, 2600]],
    houses: [['wohnhaus', 70, 222], ['wohnhaus', 76, 226], ['oelpumpe', 108, 142], ['oelpumpe', 40, 128], ['lagerhalle', 102, 200], ['oelpumpe', 100, 296]],
  },
  inselstadt: {
    name: 'Inselstadt', text: 'Eine Stadt auf der Insel in der Mitte, vier große Brücken führen hinein, ringsum weites Meer für die Flotte', climate: 'tropen', seed: 323, grid: 370, naval: true, fixed: true,
    rocks: [[14, 354, 6, 5], [356, 354, 6, 5]],
    lakes: [],
    islands: [[185, 185, 67, 53], [50, 318, 52, 48], [320, 318, 52, 48]],
    towns: [{ x: 185, z: 185, nx: 4, nz: 3, block: 10, tall: 0.4 }],
    roads: [{ path: [[64, 304], [92, 274], [124, 239], [153, 209]] }, { path: [[306, 304], [278, 274], [246, 239], [217, 209]] }],
    homes: [[46, 322], [324, 48], [324, 322], [46, 48]],
    ore: [...supplies(46, 322, 185, 2400), ...supplies(324, 322, 185, 2400), [137, 185, 10, 3200]],
    houses: [['oelpumpe', 143, 159], ['oelpumpe', 78, 330], ['oelpumpe', 288, 330], ['lagerhalle', 225, 207]],
  },
  archipel: {
    name: 'Brückenkette', text: 'Neun Inseln, von Brücke zu Brücke verbunden. Jede Brücke ist ein Nadelöhr, und die Schiffe fahren darunter', climate: 'tropen', seed: 31, grid: 400, naval: true, fixed: true,
    rocks: [[12, 384, 6, 5], [12, 16, 6, 5]],
    lakes: [],
    islands: [[52, 346, 50, 47], [52, 54, 50, 47], [78, 212, 35, 32], [178, 336, 33, 30], [200, 200, 42, 38]],
    towns: [{ x: 200, z: 200, nx: 2, nz: 2, block: 10, tall: 0.4 }],
    roads: [
      { path: [[58, 320], [64, 290], [72, 246], [78, 216]] }, { path: [[70, 344], [106, 342], [146, 338], [174, 334]] },
      { path: [[80, 212], [112, 208], [156, 202], [184, 200]] }, { path: [[178, 332], [184, 296], [194, 250], [200, 216]] },
      { path: [[58, 80], [62, 110], [70, 160], [78, 208]] },
    ],
    homes: [[46, 352], [354, 48], [46, 48], [354, 352]],
    ore: [...supplies(46, 352, 200, 2300), ...supplies(46, 48, 200, 2300), [66, 200, 12, 3000], [190, 348, 12, 3000]],
    houses: [['oelpumpe', 90, 222], ['oelpumpe', 166, 346], ['oelpumpe', 86, 360], ['lagerhalle', 224, 190]],
  },
  /* ---------- Fast nur Wasser ---------- */
  inseln: {
    name: 'Zwei Inseln', text: 'Zwei große Inseln, dazwischen ein riesiger Ozean mit zwei kleinen Ölinseln. Hier treffen ganze Flotten aufeinander', climate: 'tropen', seed: 5, grid: 380,
    rocks: [[22, 350, 6, 5], [46, 266, 5, 5]],
    lakes: [],
    islands: [[70, 308, 64, 60], [92, 118, 17, 15]],
    homes: [[82, 298], [298, 82]],
    ore: [...supplies(82, 298, 190, 3000), [44, 322, 13, 3200], [54, 278, 12, 3200], [92, 124, 9, 3800]],
    houses: [['oelpumpe', 86, 110], ['oelpumpe', 96, 112], ['oelpumpe', 92, 344], ['wohnhaus', 34, 300], ['oelpumpe', 74, 262]],
  },
  atoll: {
    name: 'Korallenatoll', text: 'Zwei Inselbögen um eine weite Lagune, darin eine Stadt ohne Brücken. Landungsboote bringen Truppen hinüber', climate: 'tropen', seed: 64, grid: 370, fixed: true,
    rocks: [[12, 186, 5, 7], [14, 352, 5, 5], [14, 18, 5, 5]],
    lakes: [],
    islands: [[56, 310, 50, 47], [56, 60, 50, 47], [34, 185, 27, 96], [185, 185, 42, 36]],
    towns: [{ x: 185, z: 185, nx: 2, nz: 2, block: 9, tall: 0.3 }],
    homes: [[52, 314], [318, 56], [52, 56], [318, 314]],
    ore: [...supplies(52, 314, 185, 2400), ...supplies(52, 56, 185, 2400), [34, 192, 13, 3000]],
    houses: [['oelpumpe', 38, 160], ['oelpumpe', 88, 320], ['oelpumpe', 156, 178], ['lagerhalle', 86, 46]],
  },
  weltmeer: {
    name: 'Weltmeer', text: 'Sechs Inseln, sechs Generäle, in der Mitte eine Hafenstadt. Wer die See beherrscht, gewinnt', climate: 'tropen', seed: 47, grid: 420, fixed: true,
    rocks: [[12, 404, 5, 5], [408, 404, 5, 5]],
    lakes: [],
    islands: [[54, 366, 49, 46], [210, 370, 46, 42], [366, 366, 49, 46], [210, 210, 52, 38], [66, 210, 24, 22]],
    towns: [{ x: 210, z: 210, nx: 3, nz: 2, block: 10, tall: 0.4 }],
    homes: [[50, 370], [370, 50], [210, 374], [210, 46], [370, 370], [50, 50]],
    ore: [...supplies(50, 370, 210, 2400), ...supplies(210, 374, 210, 2200), ...supplies(370, 370, 210, 2400), [66, 211, 13, 3200]],
    houses: [['oelpumpe', 52, 203], ['oelpumpe', 168, 205], ['oelpumpe', 86, 378], ['oelpumpe', 332, 378]],
  },
  ozean: {
    name: 'Vier Inseln', text: 'Vier Inseln in den Ecken, dazwischen nichts als Ozean und zwei Ölinseln. Bis zu vier Flotten auf offener See', climate: 'tropen', seed: 296, grid: 400, fixed: true,
    rocks: [[14, 384, 6, 5], [14, 16, 6, 5]],
    lakes: [],
    islands: [[58, 342, 55, 51], [58, 58, 55, 51], [200, 274, 17, 15]],
    homes: [[68, 332], [332, 68], [68, 68], [332, 332]],
    ore: [...supplies(68, 332, 200, 2900), ...supplies(68, 68, 200, 2900), [200, 280, 9, 3800]],
    houses: [['oelpumpe', 194, 266], ['oelpumpe', 204, 268], ['oelpumpe', 80, 366], ['oelpumpe', 80, 30], ['wohnhaus', 24, 330]],
  },
};
export const MAP_TYPES = Object.keys(MAPS) as MapType[];
