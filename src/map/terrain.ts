/** Karte: Geländeform, begehbare Zellen und Kupfervorkommen. Kennt keine Grafik. */
import { clamp, lerp, smoothstep, sq } from '../core/math';
import { MapRng } from '../core/rng';
import { DECK, type Ellipse, MAP_CELL, MAP_GRID, type MapDef, MAPS, type MapType } from '../data/map';
import { HILLS } from '../data/landscape';
import { planStreets, roadRaster, type Streets } from './roads';

export const CELL = MAP_CELL;
/** Größe der geladenen Karte: Zellen je Seite, Spieleinheiten je Seite, alle Zellen. Ändert sich mit `useMap`. */
export let GRID = MAP_GRID;
export let WORLD = GRID * CELL;
export let CELLS = GRID * GRID;

/** Geladene Karte. Alles in dieser Datei gilt für sie, gewechselt wird mit `useMap`. */
export let mapType: MapType = 'rotfels';
export let MAP: MapDef = MAPS.rotfels;
export let HOMES = MAP.homes;

const PERM = new Float64Array(4096);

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

/** Rauschen punktsymmetrisch machen, damit beide Seiten fair sind. */
const symmetric = (f: (x: number, z: number) => number, x: number, z: number): number =>
  (f(x, z) + f(GRID - x, GRID - z)) / 2;

const mirrored = (list: readonly Ellipse[]): Ellipse[] => [...list, ...list.map(([x, z, rx, rz]): Ellipse => [GRID - x, GRID - z, rx, rz])];
let rocks: Ellipse[] = [];
let lakes: Ellipse[] = [];
let islands: Ellipse[] = [];
/** Straßen, Kreuzungen und Häuser der Städte. */
export let STREETS: Streets = { roads: [], junctions: [], plots: [], parks: [], towns: [] };

/** Abstand zum Straßenrand in Zellen, vorab in halben Zellen gerastert. Weiter weg als `ROAD_FAR` zählt nicht. */
const ROAD_FAR = 5;
const ROAD_FINE = 2;
let roadGrid = new Float32Array(0);
export function roadDistance(cx: number, cz: number): number {
  if (!roadGrid.length) return ROAD_FAR;
  const row = GRID * ROAD_FINE + 1;
  const [x, z] = [clamp(cx * ROAD_FINE, 0, row - 1.001), clamp(cz * ROAD_FINE, 0, row - 1.001)];
  const [i, j] = [Math.floor(x), Math.floor(z)];
  const k = j * row + i;
  return lerp(lerp(roadGrid[k]!, roadGrid[k + 1]!, x - i), lerp(roadGrid[k + row]!, roadGrid[k + row + 1]!, x - i), z - j);
}

/** 1 in der Stadt, am Rand auslaufend. Dort ist der Boden eben und frei von Felsen. */
function inTown(cx: number, cz: number): number {
  let v = 0;
  for (const t of STREETS.towns) v = Math.max(v, 1 - smoothstep(0, 4, Math.max(Math.abs(cx - t.x) - t.w / 2, Math.abs(cz - t.z) - t.d / 2)));
  return v;
}

/** Größter Wert aller Ellipsen: 1 in der Mitte, 0 am Rand. */
function inEllipses(list: Ellipse[], cx: number, cz: number): number {
  let v = -9;
  for (const [x, z, rx, rz] of list) v = Math.max(v, 1 - (sq((cx - x) / rx) + sq((cz - z) / rz)));
  return v;
}

/** Felsfeld in Zellkoordinaten: über 0 liegt Fels. */
export function rockField(cx: number, cz: number): number {
  let v = inEllipses(rocks, cx, cz);
  // Rundherum Berge, nur Inselkarten enden im offenen Meer
  if (!islands.length) v = Math.max(v, (2.6 - Math.min(cx, cz, GRID - cx, GRID - cz)) * 0.45);
  v += symmetric((x, z) => fbm(x * 0.22, z * 0.22), cx, cz) * 0.55;
  // Straßen und Städte schlagen eine Schneise
  const clear = Math.max(smoothstep(3, 0.3, roadDistance(cx, cz)), STREETS.towns.length ? inTown(cx, cz) : 0);
  return clear > 0 ? Math.min(v, lerp(v, -0.6, clear)) : v;
}

/** Seefeld in Zellkoordinaten: über 0 liegt Wasser. */
export function lakeField(cx: number, cz: number): number {
  const noise = symmetric((x, z) => fbm(x * 0.25 + 40, z * 0.25), cx, cz) * 0.4;
  if (islands.length) return -inEllipses(islands, cx, cz) * 1.6 + noise;
  return inEllipses(lakes, cx, cz) + noise;
}

/** Stellen, die eben bleiben: Mitte x, Mitte z und Abstand, ab dem es hügelig werden darf. */
let level: Ellipse[] = [];
function levelSpots({ homes, ore, houses }: MapDef): Ellipse[] {
  return [
    ...homes.map(([x, z]): Ellipse => [x, z, HILLS.keepFromHome, 0]),
    ...mirrored(ore.map(([x, z]): Ellipse => [x, z, HILLS.keepFromOre, 0])),
    ...mirrored(houses.map(([, x, z]): Ellipse => [x + 1.5, z + 1.5, HILLS.keepFromHouse, 0])),
  ];
}

/** Sanfte Hügel im offenen Gelände, 0 wo gebaut, gesammelt und gefahren wird. */
export function hills(cx: number, cz: number, lake: number): number {
  let room = smoothstep(-0.55, -1.6, lake) * smoothstep(HILLS.keepFromRoad * 0.2, HILLS.keepFromRoad, roadDistance(cx, cz));
  if (room <= 0) return 0;
  if (STREETS.towns.length) room *= 1 - inTown(cx, cz);
  for (let i = 0; i < level.length; i++) {
    const [x, z, keep] = level[i]!;
    const [dx, dz, far] = [cx - x, cz - z, keep + HILLS.fade];
    // Die meisten Stellen sind weit weg, dafür reicht der Vergleich ohne Wurzel
    if (dx >= far || dx <= -far || dz >= far || dz <= -far) continue;
    const d = Math.hypot(dx, dz);
    if (d < far) room *= smoothstep(keep, far, d);
    if (room <= 0) return 0;
  }
  const wave = symmetric((x, z) => fbm(x * HILLS.scale + 77, z * HILLS.scale + 19), cx, cz);
  return room * smoothstep(-0.2, 0.26, wave) * HILLS.height;
}

/** Genaue Höhe ohne Raster, nur für die Darstellung der Felsen. */
export function computeHeight(x: number, z: number): number {
  const cx = x / CELL;
  const cz = z / CELL;
  const rock = rockField(cx, cz);
  let h = fbm(x * 0.05, z * 0.05) * 0.45;
  if (STREETS.towns.length) h = lerp(h, 0.08, inTown(cx, cz));
  if (rock > 0) {
    h += smoothstep(0, 0.42, rock) * (5.2 + 2.6 * fbm(cx * 0.3, cz * 0.3)) + smoothstep(0.55, 0.75, rock) * 1.8;
  }
  const lake = lakeField(cx, cz);
  h += hills(cx, cz, lake);
  if (lake > -0.1) h -= smoothstep(-0.1, 0.5, lake) * 2.4;
  if (lake > -0.8 && lake < 0.05 && roadGrid.length) {
    // Rampe hinauf zur Brücke
    const ramp = smoothstep(1.4, -0.2, roadDistance(cx, cz)) * smoothstep(-0.8, -0.16, lake) * smoothstep(0.05, -0.08, lake);
    h = lerp(h, DECK, ramp);
  }
  return h;
}

/** Höhenraster, zugleich die Eckpunkte des Geländemodells. */
const HEIGHTS_PER_CELL = 300 / MAP_GRID;
export let HEIGHT_SEGMENTS = 0;
let HEIGHT_ROW = 0;
let HEIGHTS = new Float32Array(0);

/** Höhe, auf der jemand steht: das Gelände oder die Fahrbahn einer Brücke. */
export const heightAt = (x: number, z: number): number => (hasBridge && BRIDGE_CELLS[cellAt(x, z)] ? DECK : groundAt(x, z));

/** Geländehöhe an einer Stelle, zwischen den Rasterpunkten gemittelt. */
export function groundAt(x: number, z: number): number {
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

/** 1 = für Bodentruppen dauerhaft unpassierbar (Fels, Wasser oder von den Startplätzen aus nicht erreichbar). */
export let ROCK_CELLS = new Uint8Array(CELLS);
/** 1 = Straße. Dort fährt man schneller, gebaut wird nicht. */
export let ROAD_CELLS = new Uint8Array(CELLS);
/** 1 = Brücke über Wasser. */
export let BRIDGE_CELLS = new Uint8Array(CELLS);
export let hasBridge = false;
/** 1 = tiefes Wasser, auf dem Schiffe fahren. Kleine Teiche zählen nicht. */
export let SEA_CELLS = new Uint8Array(CELLS);
/** Freies Wasser rundum, in Zellen bis zum nächsten Ufer oder Kartenrand. Höchstens 20. */
export let SEA_ROOM = new Uint8Array(CELLS);
/** So viele zusammenhängende Wasserzellen braucht ein Schiff mindestens. */
const SMALLEST_SEA = 260;
/** Gewässer unter diesem Anteil des größten zählen nicht. */
const SEA_SHARE = 0.25;
/** Gibt es auf dieser Karte Platz für Schiffe? */
export let hasSea = false;
/** Kommen Bodentruppen von einem Startplatz zum anderen? */
export let landConnected = true;

/** Alle Zellen, die von hier aus über freie Nachbarn erreichbar sind. */
function flood(start: number, open: (c: number) => boolean): Uint8Array {
  const reached = new Uint8Array(CELLS);
  const stack = [start];
  reached[start] = 1;
  while (stack.length) {
    const c = stack.pop()!;
    const x = c % GRID;
    for (const d of [1, -1, GRID, -GRID]) {
      const n = c + d;
      if (n < 0 || n >= CELLS || reached[n] || !open(n) || (d === 1 && x === GRID - 1) || (d === -1 && x === 0)) continue;
      reached[n] = 1;
      stack.push(n);
    }
  }
  return reached;
}

function markCells(): void {
  hasBridge = false;
  for (let z = 0; z < GRID; z++) {
    for (let x = 0; x < GRID; x++) {
      const c = z * GRID + x;
      const lake = lakeField(x + 0.5, z + 0.5);
      const rock = rockField(x + 0.5, z + 0.5);
      const road = roadDistance(x + 0.5, z + 0.5);
      ROAD_CELLS[c] = road < 0.1 ? 1 : 0;
      const bridge = road < 0.1 && lake > -0.1;
      if (bridge) hasBridge = true;
      BRIDGE_CELLS[c] = bridge ? 1 : 0;
      ROCK_CELLS[c] = !bridge && (rock > -0.04 || lake > -0.02) ? 1 : 0;
      SEA_CELLS[c] = !bridge && lake > 0.1 && rock < -0.04 && Math.min(x, z, GRID - 1 - x, GRID - 1 - z) > 0 ? 1 : 0;
    }
  }
  // Teiche sind kein Meer, und abgeschnittene Buchten am Kartenrand auch nicht: Von dort käme kein Schiff je heraus
  const seas: { part: Uint8Array; size: number }[] = [];
  const seen = new Uint8Array(CELLS);
  for (let c = 0; c < CELLS; c++) {
    if (!SEA_CELLS[c] || seen[c]) continue;
    const part = flood(c, (n) => SEA_CELLS[n] === 1);
    let size = 0;
    for (let i = 0; i < CELLS; i++) if (part[i]) {
      seen[i] = 1;
      size++;
    }
    seas.push({ part, size });
  }
  const least = Math.max(SMALLEST_SEA, SEA_SHARE * Math.max(0, ...seas.map((o) => o.size)));
  hasSea = false;
  for (const { part, size } of seas) {
    if (size >= least) hasSea = true;
    else for (let i = 0; i < CELLS; i++) if (part[i]) SEA_CELLS[i] = 0;
  }
  const homes = HOMES.map(([x, z]) => flood(z * GRID + x, (n) => !ROCK_CELLS[n]));
  landConnected = HOMES.every(([x, z]) => homes[0]![z * GRID + x] === 1);
  // Auf Inselkarten bleiben auch die übrigen Inseln offen, dorthin fliegen Hubschrauber.
  if (!islands.length) for (let i = 0; i < CELLS; i++) if (!homes[0]![i]) ROCK_CELLS[i] = 1;
  measureSea();
}

/** Zweimal über die Karte, hin und zurück: Jede Zelle hat eine mehr als ihr knappster Nachbar. */
function measureSea(): void {
  const at = (x: number, z: number): number => (x < 0 || z < 0 || x >= GRID || z >= GRID ? 0 : SEA_ROOM[z * GRID + x]!);
  for (let i = 0; i < CELLS; i++) {
    const [x, z] = [i % GRID, Math.floor(i / GRID)];
    SEA_ROOM[i] = SEA_CELLS[i] ? 1 + Math.min(19, at(x - 1, z), at(x, z - 1), at(x - 1, z - 1), at(x + 1, z - 1)) : 0;
  }
  for (let i = CELLS - 1; i >= 0; i--) {
    const [x, z] = [i % GRID, Math.floor(i / GRID)];
    if (SEA_ROOM[i]) SEA_ROOM[i] = Math.min(SEA_ROOM[i]!, 1 + Math.min(19, at(x + 1, z), at(x, z + 1), at(x + 1, z + 1), at(x - 1, z + 1)));
  }
}

export interface OreSpot {
  cell: number;
  amount: number;
}

export let ORE_SPOTS: readonly OreSpot[] = [];

function placeOre(rng: MapRng): OreSpot[] {
  const spots: OreSpot[] = [];
  for (const [cx, cz, count, amount] of MAP.ore) {
    let placed = 0;
    let tries = 0;
    while (placed < count && tries++ < 400) {
      const angle = rng.next() * 7;
      const dist = Math.sqrt(rng.next()) * 3.6;
      const x = Math.floor(cx + Math.cos(angle) * dist);
      const z = Math.floor(cz + Math.sin(angle) * dist);
      const cell = z * GRID + x;
      if (ROCK_CELLS[cell] || ROAD_CELLS[cell] || spots.some((o) => o.cell === cell)) continue;
      placed++;
      spots.push({ cell, amount }, { cell: CELLS - 1 - cell, amount });
    }
  }
  return spots.filter((o) => !ROCK_CELLS[o.cell]);
}

/** Zellindex -> Nummer des Vorkommens, sonst -1. */
export let ORE_AT = new Int16Array(CELLS);

/** Stand der Zufallsfolge nach dem Kartenbau. Die Deko macht hier weiter. */
export let DECORATION_SEED = 0;

/** Legt alle Felder in der Größe der Karte neu an. */
function resize(grid: number): void {
  if (grid === GRID && HEIGHTS.length) return;
  GRID = grid;
  WORLD = GRID * CELL;
  CELLS = GRID * GRID;
  HEIGHT_SEGMENTS = Math.round(GRID * HEIGHTS_PER_CELL);
  HEIGHT_ROW = HEIGHT_SEGMENTS + 1;
  HEIGHTS = new Float32Array(HEIGHT_ROW * HEIGHT_ROW);
  ROCK_CELLS = new Uint8Array(CELLS);
  ROAD_CELLS = new Uint8Array(CELLS);
  BRIDGE_CELLS = new Uint8Array(CELLS);
  SEA_CELLS = new Uint8Array(CELLS);
  SEA_ROOM = new Uint8Array(CELLS);
  ORE_AT = new Int16Array(CELLS);
}

/** Lädt eine Karte: Gelände, begehbare Zellen und Kupfer. Danach muss auch die Darstellung neu entstehen. */
export function useMap(type: MapType): void {
  if (type === mapType && DECORATION_SEED) return;
  mapType = type;
  MAP = MAPS[type];
  HOMES = MAP.homes;
  resize(MAP.grid ?? MAP_GRID);
  const rng = new MapRng(MAP.seed);
  for (let i = 0; i < PERM.length; i++) PERM[i] = rng.next();
  rocks = mirrored(MAP.rocks);
  lakes = mirrored(MAP.lakes);
  islands = mirrored(MAP.islands ?? []);
  level = levelSpots(MAP);
  STREETS = planStreets(MAP, GRID);
  roadGrid = new Float32Array(0);
  if (STREETS.roads.length) roadGrid = roadRaster(STREETS.roads, GRID, ROAD_FINE, ROAD_FAR);
  for (let j = 0; j < HEIGHT_ROW; j++) {
    for (let i = 0; i < HEIGHT_ROW; i++) {
      HEIGHTS[j * HEIGHT_ROW + i] = computeHeight((i / HEIGHT_SEGMENTS) * WORLD, (j / HEIGHT_SEGMENTS) * WORLD);
    }
  }
  markCells();
  ORE_SPOTS = placeOre(rng);
  ORE_AT.fill(-1);
  ORE_SPOTS.forEach((o, i) => (ORE_AT[o.cell] = i));
  DECORATION_SEED = rng.state;
}

useMap('rotfels');
