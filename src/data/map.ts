/** Kartendaten in Zellen. Die Karte ist punktsymmetrisch, angegeben ist nur eine Hälfte. */
export const MAP = {
  /** Zellen je Seite. */
  grid: 72,
  /** Kantenlänge einer Zelle in Spieleinheiten. */
  cell: 2,
  seed: 7,
  /** Felsen: Mitte x, Mitte z, Radius x, Radius z. */
  rocks: [
    [27, 64, 3.6, 8],
    [8, 41, 8, 3.6],
    [31, 48, 3.6, 3.2],
    [46, 61, 5, 2.8],
    [17, 29, 3, 5],
  ] as const,
  lake: { x: 36, z: 36, rx: 7, rz: 5.6 },
  /** Startplätze: Mensch, Computer. */
  homes: [
    [13, 58],
    [59, 14],
  ] as const,
  /** Kupferfelder: Mitte x, Mitte z, Anzahl der Vorkommen, Kupfer je Vorkommen. */
  ore: [
    [20, 65, 13, 900],
    [13, 48, 6, 800],
    [14, 34, 11, 900],
    [38, 55, 12, 1000],
  ] as const,
};
