/** Karte: Geländeform, begehbare Zellen und Kupfervorkommen. Kennt keine Grafik. */
import { clamp, lerp, smoothstep } from '../core/math';
import { MapRng } from '../core/rng';
import { MAP } from '../data/map';

export const GRID = MAP.grid;
export const CELL = MAP.cell;
export const WORLD = GRID * CELL;
export const CELLS = GRID * GRID;

const rng = new MapRng(MAP.seed);
const PERM = Float64Array.from({ length: 4096 }, () => rng.next());

const hash = (a: number, b: number): number => PERM[(a * 73 + b * 179) & 4095]!;

function valueNoise(x: number, y: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const f = smoothstep(0, 1, x - i);
  const g = smoothstep(0, 1, y - j);
  return lerp(lerp(hash(i, j), hash(i + 1, j), f), lerp(hash(i, j + 1), hash(i + 1, j + 1), f), g) * 2 - 1;
}

/** Fraktales Rauschen, etwa -1 bis 1. */
export const fbm = (x: number, y: number): number =>
  valueNoise(x, y) * 0.55 + valueNoise(x * 2.1 + 9, y * 2.1 + 5) * 0.3 + valueNoise(x * 4.3 + 3, y * 4.3 + 8) * 0.15;

/** Fester Streuwert je Index, für leichte Farbunterschiede im Gelände. */
export const grain = (i: number): number => PERM[i & 4095]!;

/** Rauschen punktsymmetrisch machen, damit beide Seiten fair sind. */
const symmetric = (f: (x: number, z: number) => number, x: number, z: number): number =>
  (f(x, z) + f(GRID - x, GRID - z)) / 2;

const ROCKS = [...MAP.rocks, ...MAP.rocks.map(([x, z, rx, rz]) => [GRID - x, GRID - z, rx, rz] as const)];

/** Felsfeld in Zellkoordinaten: über 0 liegt Fels. */
export function rockField(cx: number, cz: number): number {
  let v = -9;
  for (const [x, z, rx, rz] of ROCKS) v = Math.max(v, 1 - (((cx - x) / rx) ** 2 + ((cz - z) / rz) ** 2));
  const edge = Math.min(cx, cz, GRID - cx, GRID - cz);
  v = Math.max(v, (2.6 - edge) * 0.45);
  return v + symmetric((x, z) => fbm(x * 0.22, z * 0.22), cx, cz) * 0.55;
}

/** Seefeld in Zellkoordinaten: über 0 liegt Wasser. */
export const lakeField = (cx: number, cz: number): number =>
  1 -
  (((cx - MAP.lake.x) / MAP.lake.rx) ** 2 + ((cz - MAP.lake.z) / MAP.lake.rz) ** 2) +
  symmetric((x, z) => fbm(x * 0.25 + 40, z * 0.25), cx, cz) * 0.4;

function computeHeight(x: number, z: number): number {
  const cx = x / CELL;
  const cz = z / CELL;
  const rock = rockField(cx, cz);
  let h = fbm(x * 0.05, z * 0.05) * 0.45;
  if (rock > 0) {
    h += smoothstep(0, 0.42, rock) * (5.2 + 2.6 * fbm(cx * 0.3, cz * 0.3)) + smoothstep(0.55, 0.75, rock) * 1.8;
  }
  const lake = lakeField(cx, cz);
  if (lake > -0.1) h -= smoothstep(-0.1, 0.5, lake) * 2.4;
  return h;
}

/** Höhenraster, zugleich die Eckpunkte des Geländemodells. */
export const HEIGHT_SEGMENTS = 200;
const HEIGHT_ROW = HEIGHT_SEGMENTS + 1;
const HEIGHTS = new Float32Array(HEIGHT_ROW * HEIGHT_ROW);
for (let j = 0; j < HEIGHT_ROW; j++) {
  for (let i = 0; i < HEIGHT_ROW; i++) {
    HEIGHTS[j * HEIGHT_ROW + i] = computeHeight((i / HEIGHT_SEGMENTS) * WORLD, (j / HEIGHT_SEGMENTS) * WORLD);
  }
}

/** Geländehöhe an einer Stelle, zwischen den Rasterpunkten gemittelt. */
export function heightAt(x: number, z: number): number {
  const fx = clamp((x / WORLD) * HEIGHT_SEGMENTS, 0, HEIGHT_SEGMENTS - 1e-6);
  const fz = clamp((z / WORLD) * HEIGHT_SEGMENTS, 0, HEIGHT_SEGMENTS - 1e-6);
  const i = Math.floor(fx);
  const j = Math.floor(fz);
  const k = j * HEIGHT_ROW + i;
  return lerp(
    lerp(HEIGHTS[k]!, HEIGHTS[k + 1]!, fx - i),
    lerp(HEIGHTS[k + HEIGHT_ROW]!, HEIGHTS[k + HEIGHT_ROW + 1]!, fx - i),
    fz - j,
  );
}

export const cellAt = (x: number, z: number): number =>
  clamp(Math.floor(z / CELL), 0, GRID - 1) * GRID + clamp(Math.floor(x / CELL), 0, GRID - 1);
/** Mittelpunkt einer Zelle in Spieleinheiten. */
export const cellX = (c: number): number => ((c % GRID) + 0.5) * CELL;
export const cellZ = (c: number): number => (Math.floor(c / GRID) + 0.5) * CELL;

export const HOMES = MAP.homes;

/** 1 = dauerhaft unpassierbar (Fels, Wasser oder von den Startplätzen aus nicht erreichbar). */
export const ROCK_CELLS = new Uint8Array(CELLS);
for (let z = 0; z < GRID; z++) {
  for (let x = 0; x < GRID; x++) {
    if (rockField(x + 0.5, z + 0.5) > -0.04 || lakeField(x + 0.5, z + 0.5) > -0.02) ROCK_CELLS[z * GRID + x] = 1;
  }
}
closeUnreachableCells();

function closeUnreachableCells(): void {
  const reached = new Uint8Array(CELLS);
  const start = HOMES[0][1] * GRID + HOMES[0][0];
  const stack = [start];
  reached[start] = 1;
  while (stack.length) {
    const c = stack.pop()!;
    for (const d of [1, -1, GRID, -GRID]) {
      const n = c + d;
      if (n >= 0 && n < CELLS && !reached[n] && !ROCK_CELLS[n]) {
        reached[n] = 1;
        stack.push(n);
      }
    }
  }
  for (let i = 0; i < CELLS; i++) if (!reached[i]) ROCK_CELLS[i] = 1;
}

export interface OreSpot {
  cell: number;
  amount: number;
}

export const ORE_SPOTS: readonly OreSpot[] = placeOre();

function placeOre(): OreSpot[] {
  const spots: OreSpot[] = [];
  for (const [cx, cz, count, amount] of MAP.ore) {
    let placed = 0;
    let tries = 0;
    while (placed < count && tries++ < 400) {
      const angle = rng.next() * 7;
      const dist = Math.sqrt(rng.next()) * 3.4;
      const x = Math.floor(cx + Math.cos(angle) * dist);
      const z = Math.floor(cz + Math.sin(angle) * dist);
      const cell = z * GRID + x;
      if (ROCK_CELLS[cell] || spots.some((o) => o.cell === cell)) continue;
      placed++;
      spots.push({ cell, amount }, { cell: CELLS - 1 - cell, amount });
    }
  }
  return spots.filter((o) => !ROCK_CELLS[o.cell]);
}

/** Zellindex -> Nummer des Vorkommens, sonst -1. */
export const ORE_AT = new Int16Array(CELLS).fill(-1);
ORE_SPOTS.forEach((o, i) => (ORE_AT[o.cell] = i));

/** Stand der Zufallsfolge nach dem Kartenbau. Die Deko macht hier weiter, wie im Prototyp. */
export const DECORATION_SEED = rng.state;
