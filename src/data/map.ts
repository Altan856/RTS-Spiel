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
    name: 'Stromland', text: 'Ein breiter Strom teilt das Land, drei hohe Brücken führen hinüber. Schiffe fahren darunter hindurch', climate: 'mild', seed: 58, grid: 290, naval: true, fixed: true,
    rocks: [[14, 200, 8, 7], [98, 256, 8, 7], [192, 256, 8, 7]],
    lakes: [[145, 145, 36, 22], [102, 141, 34, 22], [58, 149, 34, 22], [12, 144, 32, 22]],
    towns: [{ x: 145, z: 208, nx: 4, nz: 2, block: 9, tall: 0.4 }],
    roads: [
      { path: [[145, 193], [145, 172], [145, 145], [145, 118], [145, 97]], through: true },
      { path: [[76, 214], [76, 196], [76, 176], [76, 146], [76, 116], [76, 94], [76, 76]] },
      { path: [[115, 208], [96, 212], [76, 212]] }, { path: [[175, 208], [194, 212], [214, 212]] },
    ],
    homes: [[46, 222], [244, 68], [244, 222], [46, 68], [145, 256], [145, 34]],
    ore: [...supplies(46, 222, 145), ...supplies(244, 222, 145), ...supplies(145, 256, 145), [104, 190, 12, 2800], [186, 190, 12, 2800]],
    houses: [['oelpumpe', 20, 184], ['oelpumpe', 262, 184], ['lagerhalle', 96, 200], ['oelpumpe', 76, 250], ['oelpumpe', 210, 250], ['tankstelle', 82, 218]],
  },
  bucht: {
    name: 'Smaragdbucht', text: 'Rund um eine große Bucht, darin eine Inselstadt mit zwei Brücken. Panzer und Flotte zugleich', climate: 'tropen', seed: 12, grid: 290, naval: true, fixed: true,
    rocks: [[12, 180, 7, 10], [96, 268, 8, 6], [190, 270, 8, 5], [24, 112, 6, 5]],
    lakes: [[145, 145, 92, 68]],
    isles: [[145, 145, 41, 32]],
    towns: [{ x: 145, z: 145, nx: 3, nz: 2, block: 9, tall: 0.35 }],
    roads: [{ path: [[145, 240], [145, 220], [145, 190], [145, 160]] }, { path: [[64, 238], [100, 244], [145, 240]] }, { path: [[226, 238], [190, 244], [145, 240]] }],
    homes: [[46, 244], [244, 46], [244, 244], [46, 46]],
    ore: [...supplies(46, 244, 145), ...supplies(244, 244, 145), [26, 146, 13, 2700], [118, 258, 12, 2500]],
    houses: [['oelpumpe', 34, 170], ['oelpumpe', 168, 254], ['lagerhalle', 118, 236], ['wohnhaus', 36, 122], ['oelpumpe', 254, 166]],
  },
  fjord: {
    name: 'Nordfjord', text: 'Ein tiefer Fjord zwischen zwei Ufern im Eis. Drei Brücken, auf jeder Seite eine Hafenstadt', climate: 'schnee', seed: 83, grid: 280, naval: true, fixed: true,
    rocks: [[12, 142, 9, 15], [88, 188, 7, 8], [92, 92, 7, 8], [96, 262, 8, 7], [14, 92, 7, 7]],
    lakes: [[140, 140, 21, 34], [134, 98, 20, 32], [140, 58, 21, 32], [134, 14, 21, 30]],
    towns: [{ x: 70, z: 140, nx: 2, nz: 3, block: 9, tall: 0.25 }],
    roads: [{ path: [[85, 140], [110, 140], [140, 140], [170, 140], [195, 140]], through: true }, { path: [[80, 66], [100, 60], [138, 58], [180, 58], [202, 62]] }],
    homes: [[58, 224], [222, 56], [56, 56], [224, 224]],
    ore: [...supplies(58, 224, 140), ...supplies(56, 56, 140), [98, 212, 12, 2600], [28, 178, 12, 2600]],
    houses: [['wohnhaus', 62, 180], ['wohnhaus', 68, 184], ['oelpumpe', 98, 116], ['oelpumpe', 38, 108], ['lagerhalle', 92, 166], ['oelpumpe', 86, 236]],
  },
  inselstadt: {
    name: 'Inselstadt', text: 'Eine Stadt auf der Insel in der Mitte, vier große Brücken führen hinein, darunter kreuzt die Flotte', climate: 'tropen', seed: 323, grid: 300, naval: true, fixed: true,
    rocks: [[14, 284, 6, 5], [286, 284, 6, 5]],
    lakes: [],
    islands: [[150, 150, 67, 53], [48, 250, 50, 46], [252, 250, 50, 46]],
    towns: [{ x: 150, z: 150, nx: 4, nz: 3, block: 10, tall: 0.4 }],
    roads: [{ path: [[60, 238], [82, 216], [104, 193], [118, 174]] }, { path: [[240, 238], [218, 216], [196, 193], [182, 174]] }],
    homes: [[44, 254], [256, 46], [256, 254], [44, 46]],
    ore: [...supplies(44, 254, 150, 2400), ...supplies(256, 254, 150, 2400), [102, 150, 10, 3200]],
    houses: [['oelpumpe', 108, 124], ['oelpumpe', 74, 262], ['oelpumpe', 222, 262], ['lagerhalle', 190, 172]],
  },
  archipel: {
    name: 'Brückenkette', text: 'Neun Inseln, von Brücke zu Brücke verbunden. Jede Brücke ist ein Nadelöhr, und die Schiffe fahren darunter', climate: 'tropen', seed: 31, grid: 320, naval: true, fixed: true,
    rocks: [[12, 304, 6, 5], [12, 16, 6, 5]],
    lakes: [],
    islands: [[48, 270, 47, 44], [48, 50, 47, 44], [70, 172, 32, 30], [146, 266, 30, 28], [160, 160, 38, 34]],
    towns: [{ x: 160, z: 160, nx: 2, nz: 2, block: 10, tall: 0.4 }],
    roads: [
      { path: [[54, 246], [60, 222], [66, 192], [70, 176]] }, { path: [[66, 268], [96, 268], [122, 266], [142, 264]] },
      { path: [[72, 172], [98, 168], [122, 163], [144, 160]] }, { path: [[146, 262], [150, 230], [156, 200], [160, 176]] },
      { path: [[54, 74], [60, 98], [66, 140], [70, 168]] },
    ],
    homes: [[42, 276], [278, 44], [42, 44], [278, 276]],
    ore: [...supplies(42, 276, 160, 2300), ...supplies(42, 44, 160, 2300), [60, 158, 12, 3000], [156, 276, 12, 3000]],
    houses: [['oelpumpe', 80, 182], ['oelpumpe', 136, 276], ['oelpumpe', 82, 286], ['lagerhalle', 184, 150]],
  },
  /* ---------- Fast nur Wasser ---------- */
  inseln: {
    name: 'Inselkrieg', text: 'Zwei große Inseln und ein Marktflecken dazwischen. Es zählen Schiffe, Jets und Landungsboote', climate: 'tropen', seed: 5, grid: 270,
    rocks: [[20, 236, 6, 5], [40, 166, 5, 5]],
    lakes: [],
    islands: [[62, 206, 56, 54], [58, 84, 24, 20], [135, 135, 28, 22]],
    towns: [{ x: 135, z: 135, nx: 2, nz: 1, block: 9, tall: 0.1 }],
    homes: [[60, 210], [210, 60]],
    ore: [...supplies(60, 210, 135, 2600), [90, 178, 12, 2800], [58, 84, 12, 3200]],
    houses: [['oelpumpe', 46, 78], ['oelpumpe', 80, 236], ['wohnhaus', 32, 192], ['oelpumpe', 154, 126]],
  },
  atoll: {
    name: 'Korallenatoll', text: 'Zwei Inselbögen um eine Lagune, darin eine Stadt ohne Brücken. Landungsboote bringen Truppen hinüber', climate: 'tropen', seed: 64, grid: 290, fixed: true,
    rocks: [[12, 146, 5, 7], [14, 272, 5, 5], [14, 18, 5, 5]],
    lakes: [],
    islands: [[52, 236, 47, 44], [52, 54, 47, 44], [32, 146, 25, 64], [145, 145, 38, 32]],
    towns: [{ x: 145, z: 145, nx: 2, nz: 2, block: 9, tall: 0.3 }],
    homes: [[48, 240], [242, 50], [48, 50], [242, 240]],
    ore: [...supplies(48, 240, 145, 2400), ...supplies(48, 50, 145, 2400), [32, 150, 13, 3000]],
    houses: [['oelpumpe', 36, 122], ['oelpumpe', 82, 246], ['oelpumpe', 118, 138], ['lagerhalle', 80, 40]],
  },
  weltmeer: {
    name: 'Weltmeer', text: 'Sechs Inseln, sechs Generäle, in der Mitte eine Hafenstadt. Wer die See beherrscht, gewinnt', climate: 'tropen', seed: 47, grid: 330, fixed: true,
    rocks: [[12, 314, 5, 5], [318, 314, 5, 5]],
    lakes: [],
    islands: [[52, 278, 47, 44], [165, 284, 44, 40], [278, 278, 47, 44], [165, 165, 50, 36], [60, 165, 24, 22]],
    towns: [{ x: 165, z: 165, nx: 3, nz: 2, block: 10, tall: 0.4 }],
    homes: [[48, 282], [282, 48], [165, 288], [165, 42], [282, 282], [48, 48]],
    ore: [...supplies(48, 282, 165, 2400), ...supplies(165, 288, 165, 2200), ...supplies(282, 282, 165, 2400), [60, 166, 13, 3200]],
    houses: [['oelpumpe', 46, 158], ['oelpumpe', 124, 160], ['oelpumpe', 84, 290], ['oelpumpe', 240, 290]],
  },
  ozean: {
    name: 'Offene See', text: 'Vier Inseln in den Ecken, dazwischen nichts als Wasser und zwei Ölinseln. Hier entscheiden Flotte und Flugzeuge', climate: 'tropen', seed: 296, grid: 310, fixed: true,
    rocks: [[14, 294, 6, 5], [14, 16, 6, 5]],
    lakes: [],
    islands: [[54, 256, 50, 47], [54, 54, 50, 47], [155, 214, 16, 14]],
    homes: [[50, 260], [260, 50], [50, 50], [260, 260]],
    ore: [...supplies(50, 260, 155, 2700), ...supplies(50, 50, 155, 2700), [155, 220, 9, 3600]],
    houses: [['oelpumpe', 150, 206], ['oelpumpe', 158, 208], ['oelpumpe', 84, 266], ['oelpumpe', 84, 40], ['wohnhaus', 26, 244]],
  },
};
export const MAP_TYPES = Object.keys(MAPS) as MapType[];
