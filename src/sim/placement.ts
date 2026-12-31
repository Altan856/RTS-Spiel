/** Bauplatz prüfen: frei auf der Karte, aber mit Abstand, freien Ausfahrten und offenen Wegen. */
import { HILLS } from '../data/landscape';
import { type Facing, turned, unturned } from '../core/facing';
import { type BuildingDef, BUILDINGS, type BuildingType } from '../data/buildings';
import { RULES } from '../data/rules';
import { CELL, cellAt, CELLS, GRID, groundAt, lakeField, ORE_AT, ROAD_CELLS, ROCK_CELLS, SEA_CELLS, SEA_ROOM, WORLD } from '../map/terrain';
import { HARBOUR } from '../data/ships';
import { UNITS, type UnitType } from '../data/units';
import { cellsUnder, doorOf, isWalled } from './pathing';
import type { Building, World } from './types';

/** Leer, wenn hier gebaut werden darf, sonst der Grund. `x`, `z`: Mitte des Gebäudes in Spieleinheiten. */
export function whyNotHere(w: World, type: BuildingType, x: number, z: number, buildGap: number = RULES.buildGap, facing: Facing = 0, overOre = false): string {
  const def = BUILDINGS[type];
  const half = (def.size * CELL) / 2;
  const apron = (def.apron ?? 0) * CELL;
  if (x - half < CELL || z - half < CELL || x + half > WORLD - CELL || z + half > WORLD - CELL) return 'Hier endet das Gelände';
  // Etwas Spiel am Rand, damit eine angeschnittene Felszelle nicht gleich stört
  const slack = 0.35;
  let [wet, dry, cells] = [0, 0, 0];
  for (const c of cellsInside(x - half + slack, z - half + slack, x + half - slack, z + half - slack)) {
    cells++;
    if (def.shore && isWater(c)) {
      wet++;
      continue;
    }
    if (!ROCK_CELLS[c]) dry++;
    if (ROAD_CELLS[c]) return 'Hier verläuft eine Straße';
    if (ROCK_CELLS[c]) return 'Fels oder Wasser ist im Weg';
    if (!overOre && ORE_AT[c]! >= 0 && w.ore[ORE_AT[c]!]!.amount > 0) return 'Hier lagern Vorräte';
  }
  if (def.shore) {
    if (wet < cells * 0.35 || dry < cells * 0.15) return 'Der Hafen muss halb an Land und halb im Wasser stehen';
    if (launchCell(w, x, z, half) < 0) return 'Hier ist das Wasser zu flach oder zu eng für Schiffe';
  }
  if (!def.shore && slopeUnder(x, z, half) > (def.hub ? HILLS.platform : HILLS.buildable)) return 'Das Gelände ist hier zu steil';
  // Fahrzeuge brauchen vor dem Tor Platz zum Rangieren.
  const lane = Math.max(apron, CELL);
  if (!def.shore) {
    const [ax, az] = turned(facing, -half + slack, half);
    const [bx, bz] = turned(facing, half - slack, half + lane - slack);
    for (const c of cellsInside(x + Math.min(ax, bx), z + Math.min(az, bz), x + Math.max(ax, bx), z + Math.max(az, bz))) {
      if (ROCK_CELLS[c]) return 'Die Ausfahrt ist versperrt';
    }
  }
  // Vor den Rampen der Transportflugzeuge muss freies Gelände liegen
  for (const f of def.flanks ? sides(facing) : []) {
    const [ax, az] = turned(f, -half + slack, half);
    const [bx, bz] = turned(f, half - slack, half + def.flanks! * CELL - slack);
    for (const c of cellsInside(x + Math.min(ax, bx), z + Math.min(az, bz), x + Math.max(ax, bx), z + Math.max(az, bz))) {
      if (ROCK_CELLS[c]) return 'Vor den Rampen muss Platz bleiben';
    }
  }
  for (const b of [...w.buildings, ...w.houses]) {
    const problem = b.dead ? '' : tooClose(b, x, z, half, def, buildGap, facing);
    if (problem) return problem;
  }
  return waysStayOpen(w, cellsUnder(x, z, half)) ? '' : 'Das würde den Weg versperren';
}

/** Größter Höhenunterschied unter einem Gebäude. */
function slopeUnder(x: number, z: number, half: number): number {
  let [low, high] = [Infinity, -Infinity];
  for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) {
    const h = groundAt(x + dx * half, z + dz * half);
    [low, high] = [Math.min(low, h), Math.max(high, h)];
  }
  return high - low;
}

const isWater = (c: number): boolean => lakeField((c % GRID) + 0.5, Math.floor(c / GRID) + 0.5) > -0.02;

let basinOf: Uint8Array | null = null;
let openSea = new Uint8Array(0);
/** Gehört diese Stelle zum großen Meer? Kleine abgeschnittene Becken und Buchten, aus denen kein Schiff herauskommt, zählen nicht. */
export function inOpenSea(c: number): boolean {
  if (basinOf !== SEA_ROOM) {
    basinOf = SEA_ROOM;
    const label = new Int32Array(CELLS).fill(-1);
    const sizes: number[] = [];
    for (let s = 0; s < CELLS; s++) {
      if (label[s]! >= 0 || SEA_ROOM[s]! < HARBOUR.passage) continue;
      const stack = [s];
      label[s] = sizes.length;
      let size = 0;
      while (stack.length) {
        const at = stack.pop()!;
        size++;
        const [x, z] = [at % GRID, Math.floor(at / GRID)];
        for (const [nx, nz] of [[x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]] as const) {
          const n = nz * GRID + nx;
          if (nx < 0 || nz < 0 || nx >= GRID || nz >= GRID || label[n]! >= 0 || SEA_ROOM[n]! < HARBOUR.passage) continue;
          label[n] = sizes.length;
          stack.push(n);
        }
      }
      sizes.push(size);
    }
    const most = Math.max(0, ...sizes);
    openSea = Uint8Array.from(label, (l) => (l >= 0 && sizes[l]! > most * HARBOUR.basinShare ? 1 : 0));
  }
  return openSea[c] === 1;
}

/** Reede: freier Ankerplatz ein Stück vor dem Hafen, damit neue Schiffe den Kai räumen. */
export function roadstead(w: World, type: UnitType, b: Building): [x: number, z: number] | null {
  const { length } = UNITS[type].body;
  const { near, far, step, deep } = HARBOUR.road;
  const others = w.units.filter((u) => u.def.armor === 'ship' && !u.dead).map((u) => ({ len: u.def.body.length, at: u.order === 'move' || u.order === 'attackMove' ? [u.goalX, u.goalZ] : [u.x, u.z] }));
  for (let r = near; r <= far; r += step) {
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const [x, z] = [b.x + Math.sin(a) * r, b.z + Math.cos(a) * r];
      if (x < 12 || z < 12 || x > WORLD - 12 || z > WORLD - 12) continue;
      const c = cellAt(x, z);
      if (SEA_ROOM[c]! < deep || !inOpenSea(c)) continue;
      if (others.some((o) => Math.hypot(o.at[0]! - x, o.at[1]! - z) < (o.len + length) * 0.55 + 4)) continue;
      return [x, z];
    }
  }
  return null;
}

/** Nächste Stelle mit tiefem Wasser direkt am Hafen, -1 wenn es keine gibt. */
export function launchCell(w: World, x: number, z: number, half: number): number {
  let best = -1;
  let nearest = Infinity;
  const { reach } = HARBOUR;
  for (const c of cellsInside(x - half - reach, z - half - reach, x + half + reach, z + half + reach)) {
    const [cx, cz] = [((c % GRID) + 0.5) * CELL, (Math.floor(c / GRID) + 0.5) * CELL];
    const out = Math.max(Math.abs(cx - x), Math.abs(cz - z)) - half;
    if (SEA_ROOM[c]! < HARBOUR.room || w.occupied[c] || out < 1.5 || !inOpenSea(c)) continue;
    const d = Math.abs(out - 5);
    if (d < nearest) [nearest, best] = [d, c];
  }
  return best;
}

/** Liegeplatz für ein neues Schiff: nah am Hafen, mit Wasser unter dem ganzen Rumpf und Abstand zu allen anderen. */
export function launchSpot(w: World, type: UnitType, b: Building): [x: number, z: number] | null {
  const { length, width } = UNITS[type].body;
  const half = (b.def.size * CELL) / 2;
  const reach = half + HARBOUR.basin + length;
  const room = Math.max(3, Math.min(HARBOUR.room, Math.ceil(width / CELL)));
  const ships = w.units.filter((u) => u.def.armor === 'ship' && !u.dead);
  let best: [number, number] | null = null;
  let least = Infinity;
  for (const c of cellsInside(b.x - reach, b.z - reach, b.x + reach, b.z + reach)) {
    if (SEA_ROOM[c]! < room || w.occupied[c] || !inOpenSea(c)) continue;
    const [cx, cz] = [((c % GRID) + 0.5) * CELL, (Math.floor(c / GRID) + 0.5) * CELL];
    const out = Math.max(Math.abs(cx - b.x), Math.abs(cz - b.z)) - half;
    // Der Bug zeigt vom Hafen weg, das Heck darf nicht in den Kai ragen
    if (out < length * 0.5 + 1 || out >= least) continue;
    if (ships.some((u) => Math.hypot(u.x - cx, u.z - cz) < (u.def.body.length + length) * 0.42)) continue;
    const stern = cellAt(cx - ((cx - b.x) / Math.hypot(cx - b.x, cz - b.z)) * length * 0.4, cz - ((cz - b.z) / Math.hypot(cx - b.x, cz - b.z)) * length * 0.4);
    if (!SEA_CELLS[stern]) continue;
    [best, least] = [[cx, cz], out];
  }
  return best;
}

/**
 * Schnelle Vorauswahl für die Suche des Computers: sagt für viele Plätze in einem Gebiet sofort „hier sicher nicht“.
 * Wer durchkommt, wird danach mit `canPlace` richtig geprüft.
 */
export function roughPlaces(w: World, type: BuildingType, x: number, z: number, reach: number, buildGap: number): (x: number, z: number) => boolean {
  const def = BUILDINGS[type];
  const half = (def.size * CELL) / 2;
  const far = reach + half * 2 + 20;
  // Mitte und verbotener Abstand je Gebäude in der Nähe, flach hintereinander
  const near: number[] = [];
  for (const list of [w.buildings, w.houses]) for (const b of list) {
    if (b.dead || Math.abs(b.x - x) > far + b.radius || Math.abs(b.z - z) > far + b.radius) continue;
    near.push(b.x, b.z, half + (b.def.size * CELL) / 2 + (b.type === 'mauer' ? -0.01 : buildGap * CELL - 0.01));
  }
  const ground = def.shore ? null : def.size;
  return (px, pz) => {
    for (let i = 0; i < near.length; i += 3) if (Math.abs(near[i]! - px) < near[i + 2]! && Math.abs(near[i + 1]! - pz) < near[i + 2]!) return false;
    if (px - half < CELL || pz - half < CELL || px + half > WORLD - CELL || pz + half > WORLD - CELL) return false;
    if (ground === null) return true;
    const [x0, z0] = [Math.floor((px - half + 0.35) / CELL), Math.floor((pz - half + 0.35) / CELL)];
    for (let cz = z0; cz < z0 + ground; cz++) for (let c = cz * GRID + x0, end = c + ground; c < end; c++) if (ROCK_CELLS[c] || ROAD_CELLS[c]) return false;
    return true;
  };
}

export const canPlace = (w: World, type: BuildingType, x: number, z: number, buildGap?: number, facing?: Facing): boolean =>
  whyNotHere(w, type, x, z, buildGap, facing) === '';

function tooClose(b: Building, x: number, z: number, half: number, def: BuildingDef, buildGap: number, facing: Facing): string {
  const other = (b.def.size * CELL) / 2;
  const gapX = Math.abs(b.x - x) - half - other;
  const gapZ = Math.abs(b.z - z) - half - other;
  // Mauern dürfen direkt an Gebäude anschließen, nur nicht hineinragen
  const least = b.type === 'mauer' ? -0.01 : buildGap * CELL - 0.01;
  if (gapX < least && gapZ < least) return 'Zu dicht am nächsten Gebäude';
  // Vorplätze bleiben frei, der eigene und der des anderen Gebäudes.
  const blocked = keepsFree(def, x, z, facing, b.x, b.z, other) || keepsFree(b.def, b.x, b.z, b.facing, x, z, half);
  return blocked ? 'Eine Ausfahrt muss frei bleiben' : '';
}

const sides = (f: Facing): Facing[] => [((f + 1) % 4) as Facing, ((f + 3) % 4) as Facing];

/** Muss dieses Quadrat für das Gebäude frei bleiben, vor dem Tor oder vor den Rampen? */
export function keepsFree(def: BuildingDef, x: number, z: number, facing: Facing, ox: number, oz: number, other: number): boolean {
  const half = (def.size * CELL) / 2;
  if (coversApron(x, z, half, (def.apron ?? 0) * CELL, facing, ox, oz, other)) return true;
  return def.flanks !== undefined && sides(facing).some((f) => coversApron(x, z, half, def.flanks! * CELL, f, ox, oz, other));
}

/** Steht ein Quadrat (Mitte `ox`, `oz`, halbe Kante `other`) auf dem Vorplatz eines Gebäudes? */
export function coversApron(x: number, z: number, half: number, apron: number, facing: Facing, ox: number, oz: number, other: number): boolean {
  const [side, ahead] = unturned(facing, ox - x, oz - z);
  return apron > 0 && ahead > 0 && Math.abs(side) < half + other && ahead - half - other < apron;
}

function* cellsInside(x0: number, z0: number, x1: number, z1: number): Generator<number> {
  const at = (v: number): number => Math.min(GRID - 1, Math.max(0, Math.floor(v / CELL)));
  for (let z = at(z0); z <= at(z1); z++) for (let x = at(x0); x <= at(x1); x++) yield z * GRID + x;
}

/* ---------- Wege offen halten ---------- */

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
/** So weit um den Bauplatz wird zuerst geprüft, in Zellen. */
const AROUND = 4;
/** Abgeschnittene Ecken bis zu dieser Größe stören niemanden, solange dort nichts Wichtiges liegt. */
const POCKET = 10;

/**
 * Bleiben alle Orte für Fahrzeuge erreichbar, wenn diese Zellen bebaut sind?
 * Meist genügt der Blick auf die nähere Umgebung. Nur wenn sie zerfällt, wird die ganze Karte geprüft.
 */
export function waysStayOpen(w: World, covered: number[]): boolean {
  const taken = new Set(covered);
  const closed = (x: number, z: number): boolean => x < 0 || z < 0 || x >= GRID || z >= GRID || taken.has(z * GRID + x) || isWalled(w, z * GRID + x);
  /** Breit genug für Fahrzeuge: keine Gasse von nur einer Zelle. */
  const wide = (x: number, z: number): boolean =>
    !closed(x, z) && !(closed(x - 1, z) && closed(x + 1, z)) && !(closed(x, z - 1) && closed(x, z + 1));
  const xs = covered.map((c) => c % GRID);
  const zs = covered.map((c) => Math.floor(c / GRID));
  const [x0, x1] = [Math.max(0, Math.min(...xs) - AROUND), Math.min(GRID - 1, Math.max(...xs) + AROUND)];
  const [z0, z1] = [Math.max(0, Math.min(...zs) - AROUND), Math.min(GRID - 1, Math.max(...zs) + AROUND)];

  /** Füllt von einer Zelle aus, begrenzt auf ein Rechteck. */
  const flood = (start: number, seen: Uint8Array, bx0: number, bz0: number, bx1: number, bz1: number): number[] => {
    const list = [start];
    seen[start] = 1;
    for (let i = 0; i < list.length; i++) {
      const x = list[i]! % GRID;
      const z = (list[i]! - x) / GRID;
      for (const [dx, dz] of STEPS) {
        const [nx, nz] = [x + dx, z + dz];
        const n = nz * GRID + nx;
        if (nx < bx0 || nz < bz0 || nx > bx1 || nz > bz1 || seen[n] || !wide(nx, nz)) continue;
        seen[n] = 1;
        list.push(n);
      }
    }
    return list;
  };

  const seen = new Uint8Array(GRID * GRID);
  const parts: number[][] = [];
  for (let z = z0; z <= z1; z++) {
    // Was vorher schon eng war, zählt nicht.
    for (let x = x0; x <= x1; x++) if (!seen[z * GRID + x] && wide(x, z) && !w.narrow[z * GRID + x]) parts.push(flood(z * GRID + x, seen, x0, z0, x1, z1));
  }
  if (parts.length <= 1) return true;
  parts.sort((a, b) => b.length - a.length);
  const all = new Uint8Array(GRID * GRID);
  flood(parts[0]![0]!, all, 0, 0, GRID - 1, GRID - 1);
  const matters = (c: number): boolean =>
    (ORE_AT[c]! >= 0 && w.ore[ORE_AT[c]!]!.amount > 0) || w.buildings.some((b) => !b.dead && cellAt(...doorOf(b)) === c);
  return parts.every((part) => {
    if (all[part[0]!]) return true;
    // Vorher schon getrennt? Dann ist nicht dieses Gebäude schuld.
    const alone = new Uint8Array(GRID * GRID);
    const pocket = flood(part[0]!, alone, 0, 0, GRID - 1, GRID - 1);
    return pocket.length <= POCKET && !pocket.some(matters);
  });
}
