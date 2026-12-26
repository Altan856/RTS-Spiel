import type { CivilType } from './buildings';

/** Kartendaten in Zellen. Die Karte ist punktsymmetrisch, angegeben ist nur eine Hälfte. */
export const MAP = {
  /** Zellen je Seite. */
  grid: 108,
  /** Kantenlänge einer Zelle in Spieleinheiten. */
  cell: 2,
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
  ] as const,
  lake: { x: 54, z: 54, rx: 9, rz: 7 },
  /** Startplätze: Mensch, Computer. */
  homes: [
    [19, 87],
    [89, 21],
  ] as const,
  /** Kupferfelder: Mitte x, Mitte z, Anzahl der Vorkommen, Kupfer je Vorkommen. */
  ore: [
    [33, 95, 14, 900],
    [9, 74, 10, 900],
    [21, 55, 13, 1000],
    [57, 89, 13, 1000],
    [40, 60, 10, 1100],
    [80, 95, 12, 1100],
    [17, 20, 14, 1200],
  ] as const,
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
  ] as [CivilType, number, number][],
};
