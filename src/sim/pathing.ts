/** Wegfindung: ein Flussfeld je Ziel, das sich alle Einheiten mit diesem Ziel teilen. */
import { at } from '../core/facing';
import { CELL, CELLS, cellAt, cellX, cellZ, GRID, hasSea, ROAD_CELLS, ROCK_CELLS, SEA_CELLS, SEA_ROOM, STREETS } from '../map/terrain';
import { RULES } from '../data/rules';
import type { Building, Team, World } from './types';

const UNREACHED = 65535;
const MAX_FIELDS = 64;
/** Nachbarzellen mit Wegkosten: gerade 10, schräg 14. */
const NEIGHBOURS = [
  [1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10],
  [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14],
] as const;
/** Dasselbe als flache Listen für die innerste Schleife, die Schrägen zuletzt. */
const STEP_X = Int8Array.from(NEIGHBOURS, ([dx]) => dx);
const STEP_Z = Int8Array.from(NEIGHBOURS, ([, dz]) => dz);
const STEP_COST = Uint8Array.from(NEIGHBOURS, ([, , cost]) => cost);
const NEAR_BLOCKED_COST = 7;

/**
 * Gerade wird für ein Schiff gerechnet. Alle Wegfunktionen dieser Datei gelten dann auf dem Wasser statt an Land.
 * Gesetzt wird das nur über `onWater`, damit es nie vergessen wird zurückzustellen.
 */
let atSea = false;

/** Fahrzeuge an Land: Gibt es auf der Karte Straßen, lohnt sich für sie der Umweg dorthin. */
const preferRoads = (wide: boolean): boolean => wide && !atSea && STREETS.roads.length > 0;

/** Platzbedarf des Schiffs, für das gerade gesucht wird, in Zellen vom Kiel bis zum freien Wasser. 0 = kleines Boot. */
let hull = 0;
export function onWater<T>(sea: boolean, run: () => T, room = 0): T {
  const before = [atSea, hull] as const;
  atSea = sea;
  hull = sea && room >= HULL_FROM ? Math.min(room, HULL_MOST) : 0;
  try {
    return run();
  } finally {
    [atSea, hull] = before;
  }
}
const HULL_FROM = 3;
const HULL_MOST = 7;
/** Zuschlag je fehlender Zelle Wasser neben dem Rumpf. Große Schiffe meiden damit Ufer und Engstellen, gesperrt sind sie nicht. */
const SHALLOW_COST = 4;
/** Mehr passt nicht in den Ring der offenen Zellen. */
const SHALLOW_MOST = 24;

export const isBlocked = (w: World, c: number): boolean => (atSea ? !SEA_CELLS[c] : ROCK_CELLS[c] !== 0) || (w.occupied[c] !== 0 && (!w.gateAt[c] || shut(w, c)));

/**
 * Wer gerade läuft. Für ihn sind eigene und verbündete Tore offen, feindliche zu.
 * -1 = niemand Bestimmtes: Dann zählt jedes Tor als offen, so wird geplant und vermessen.
 */
let walker = -1;
export function walkAs(team: Team | -1): void {
  walker = team;
}

const shut = (w: World, c: number): boolean => walker >= 0 && w.sides[w.gateAt[c]! - 1] !== w.sides[walker];
/** Fest zu für alle, Tore zählen als offen. */
export const isWalled = (w: World, c: number): boolean => (atSea ? !SEA_CELLS[c] : ROCK_CELLS[c] !== 0) || (w.occupied[c] !== 0 && !w.gateAt[c]);

const inside = (x: number, z: number): boolean => x >= 0 && z >= 0 && x < GRID && z < GRID;

/** Nach jeder Änderung an Gebäuden aufrufen. */
export function gridChanged(w: World): void {
  forget(w);
  if (w.gates) w.gateAt.fill(0);
  w.gates = 0;
  for (const b of w.buildings) {
    if (!b.gate || b.dead) continue;
    w.gateAt[cellAt(b.x, b.z)] = b.team + 1;
    w.gates++;
  }
  survey(w, w.nearBlocked, w.narrow, w.solid, 1);
  // Schiffe halten mehr Abstand zum Ufer.
  if (hasSea) onWater(true, () => survey(w, w.nearShore, w.straits, w.solidSea, 2));
  w.emit({ type: 'gridChanged' });
}

/**
 * Merkt sich Zellen neben Hindernissen und Engstellen. Läuft bei jedem gesetzten oder zerstörten Gebäude,
 * darum wird nur die Umgebung der Zellen neu vermessen, die sich wirklich geändert haben.
 */
function survey(w: World, nearBlocked: Uint8Array, narrow: Uint8Array, solid: Uint8Array, reach: number): void {
  const size = GRID;
  let [x0, z0, x1, z1] = [size, size, -1, -1];
  for (let z = 0, c = 0; z < size; z++) for (let x = 0; x < size; x++, c++) {
    const now = isWalled(w, c) ? 1 : 0;
    if (solid[c] === now) continue;
    solid[c] = now;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (z < z0) z0 = z;
    z1 = z;
  }
  // Frisch angelegte Karte: Der Rand gilt als gesperrt und muss einmal vermessen werden
  if (!surveyed.has(nearBlocked)) {
    surveyed.add(nearBlocked);
    [x0, z0, x1, z1] = [0, 0, size - 1, size - 1];
  }
  if (x1 < 0) return;
  const closed = (x: number, z: number): boolean => x < 0 || z < 0 || x >= size || z >= size || solid[z * size + x] === 1;
  for (let z = Math.max(0, z0 - reach); z <= Math.min(size - 1, z1 + reach); z++) {
    for (let x = Math.max(0, x0 - reach); x <= Math.min(size - 1, x1 + reach); x++) {
      let near = 0;
      for (let dz = -reach; dz <= reach && !near; dz++) for (let dx = -reach; dx <= reach; dx++) if (closed(x + dx, z + dz)) { near = 1; break; }
      nearBlocked[z * size + x] = near;
      narrow[z * size + x] = (closed(x - 1, z) && closed(x + 1, z)) || (closed(x, z - 1) && closed(x, z + 1)) ? 1 : 0;
    }
  }
}
const surveyed = new WeakSet<Uint8Array>();

/** Schräge Schritte nur, wenn beide angrenzenden Zellen frei sind. Tore zählen als offen: Durch fremde schießt man sich den Weg frei. */
function canStep(solid: Uint8Array, x: number, z: number, dx: number, dz: number): boolean {
  const nx = x + dx;
  const nz = z + dz;
  if (!inside(nx, nz) || solid[nz * GRID + nx]) return false;
  return !(dx && dz) || (!solid[z * GRID + nx] && !solid[nz * GRID + x]);
}

const RING = 31;
/** Ein feindliches Tor aufzuschießen lohnt sich nur, wenn der Weg außen herum viel weiter ist. */
const GATE_COST = 420;
/** Abstand der acht Nachbarzellen im Feld, hängt von der Kartengröße ab. */
const stepBy = new Int32Array(8);

/**
 * Ein Feld wächst nur so weit, wie es jemand braucht: Die Welle vom Ziel aus hält an, sobald die fragende Einheit erreicht ist, und läuft später weiter.
 * Alles, was schon ausgerechnet ist, ist endgültig. Das Ergebnis ist deshalb dasselbe wie bei der ganzen Karte.
 */
interface Growth {
  buckets: number[][];
  /** Zellen hinter feindlichen Toren, die erst bei dieser Entfernung an der Reihe sind. */
  later: { at: number; cell: number }[];
  /** Bis unter diese Entfernung ist alles endgültig. */
  d: number;
  open: number;
  wide: boolean;
  sea: boolean;
  hull: number;
  walker: Team | -1;
}
const growths = new WeakMap<Uint16Array, Growth>();
/** Ausgediente Felder zum Wiederverwenden, sonst müsste ständig Speicher aufgeräumt werden, und das ruckelt. */
const spare: { dist: Uint16Array; buckets: number[][] }[] = [];

function retire(dist: Uint16Array): void {
  const g = growths.get(dist);
  if (!g || spare.length >= MAX_FIELDS) return;
  growths.delete(dist);
  for (const b of g.buckets) b.length = 0;
  spare.push({ dist, buckets: g.buckets });
}

function forget(w: World): void {
  for (const dist of w.fields.values()) retire(dist);
  w.fields.clear();
}

/** `wide`: für Fahrzeuge, Engstellen gelten dann als gesperrt. */
function field(w: World, name: string, seeds: readonly number[], wide: boolean): Uint16Array {
  const key = `${name}${wide ? 'w' : ''}${atSea ? `s${hull || ''}` : ''}${w.gates && walker >= 0 ? `#${w.sides[walker]}` : ''}`;
  const cached = w.fields.get(key);
  if (cached) {
    // Zuletzt benutzte Felder ans Ende, damit die ältesten zuerst gelöscht werden.
    w.fields.delete(key);
    w.fields.set(key, cached);
    return cached;
  }
  if (w.fields.size >= MAX_FIELDS) {
    const oldest = w.fields.keys().next().value!;
    retire(w.fields.get(oldest)!);
    w.fields.delete(oldest);
  }
  const old = spare.pop();
  const dist = old?.dist.length === CELLS ? old.dist : new Uint16Array(CELLS);
  dist.fill(UNREACHED);
  const buckets = old?.buckets ?? Array.from({ length: RING + 1 }, () => []);
  for (const s of seeds) {
    dist[s] = 0;
    buckets[0]!.push(s);
  }
  growths.set(dist, { buckets, later: [], d: 0, open: seeds.length, wide, sea: atSea, hull, walker: walker as Team | -1 });
  w.fields.set(key, dist);
  return dist;
}

/** Rechnet weiter, bis die Entfernung dieser Zelle feststeht. Ohne Zelle die ganze Karte. */
function grow(w: World, dist: Uint16Array, until = -1): void {
  const g = growths.get(dist);
  if (!g || (until >= 0 && dist[until]! < g.d)) return;
  const { buckets, later, wide } = g;
  const [nearBlocked, narrow, solid] = g.sea ? [w.nearShore, w.straits, w.solidSea] : [w.nearBlocked, w.narrow, w.solid];
  const { gateAt } = w;
  const gates = w.gates > 0;
  const rough = !g.sea && wide && STREETS.roads.length > 0 ? RULES.offRoad : 0;
  const [walkerBefore, seaBefore] = [walker, atSea];
  [walker, atSea] = [g.walker, g.sea];
  // Millionenfach gebraucht: Kartengröße und Abstand zu den Nachbarzellen einmal nachschlagen
  const size = GRID;
  for (let i = 0; i < 8; i++) stepBy[i] = STEP_Z[i]! * size + STEP_X[i]!;
  let { d, open } = g;
  for (; (open > 0 || later.length) && (until < 0 || dist[until]! >= d); d++) {
    const bucket = buckets[d & RING]!;
    if (later.length) {
      for (let i = later.length - 1; i >= 0; i--) {
        const { at, cell } = later[i]!;
        if (at !== d) continue;
        bucket.push(cell);
        open++;
        later.splice(i, 1);
      }
    }
    while (bucket.length) {
      const c = bucket.pop()!;
      open--;
      if (dist[c] !== d) continue;
      const x = c % size;
      for (let i = 0; i < 8; i++) {
        // Erst die billige Prüfung: Schon besser erreichte Nachbarn sind der häufigste Fall.
        const n = c + stepBy[i]!;
        let v = d + STEP_COST[i]! + (g.hull ? Math.min(SHALLOW_MOST, Math.max(0, g.hull - SEA_ROOM[n]!) * SHALLOW_COST) : nearBlocked[n]! * NEAR_BLOCKED_COST);
        if (rough && !ROAD_CELLS[n]) v += i > 3 ? (rough * 7) / 5 : rough;
        if (v >= dist[n]! || solid[n] || (wide && narrow[n]) || n < 0 || n >= dist.length) continue;
        const nx = x + STEP_X[i]!;
        if (nx < 0 || nx >= size) continue;
        // Schräg nur, wenn beide angrenzenden Zellen frei sind
        if (i > 3 && (solid[c + STEP_X[i]!] || solid[n - STEP_X[i]!])) continue;
        if (gates && gateAt[n] && shut(w, n)) {
          v += GATE_COST;
          if (v >= dist[n]!) continue;
          dist[n] = v;
          later.push({ at: v, cell: n });
          continue;
        }
        dist[n] = v;
        buckets[v & RING]!.push(n);
        open++;
      }
    }
  }
  // Nichts mehr offen: Alles steht fest, auch dass der Rest unerreichbar ist
  g.d = open > 0 || later.length ? d : UNREACHED + 1;
  g.open = open;
  [walker, atSea] = [walkerBefore, seaBefore];
}

/** Entfernung einer Zelle vom Ziel des Feldes. Nur so lesen, nie direkt: Das Feld ist vielleicht noch nicht so weit. */
export function distAt(w: World, dist: Uint16Array, cell: number): number {
  grow(w, dist, cell);
  return dist[cell]!;
}

/** Rechnet das Feld für die ganze Karte aus. */
export function whole(w: World, dist: Uint16Array): Uint16Array {
  grow(w, dist);
  return dist;
}

export const fieldToCell = (w: World, cell: number, wide = false): Uint16Array => field(w, `c${cell}`, [cell], wide);
export const fieldToBuilding = (w: World, b: Building, wide = false): Uint16Array => field(w, `b${b.id}`, footprint(b), wide);

/** Zellen, die ein Quadrat zu mindestens einem Viertel bedeckt. Gebäude stehen frei, Wege rechnen weiter in Zellen. */
export function cellsUnder(x: number, z: number, half: number): number[] {
  const cells: number[] = [];
  const reach = half + CELL * 0.25;
  const from = (v: number): number => Math.max(0, Math.ceil((v - reach) / CELL - 0.5));
  const to = (v: number): number => Math.min(GRID - 1, Math.floor((v + reach) / CELL - 0.5));
  for (let cz = from(z); cz <= to(z); cz++) for (let cx = from(x); cx <= to(x); cx++) cells.push(cz * GRID + cx);
  return cells;
}

export const footprint = (b: Building): number[] => cellsUnder(b.x, b.z, (b.def.size * CELL) / 2);

/** Nächste freie Zelle, falls die gewünschte belegt ist. */
export function freeCellNear(w: World, cell: number, maxRadius = atSea ? 70 : 14): number {
  if (!isBlocked(w, cell)) return cell;
  const x = cell % GRID;
  const z = (cell - x) / GRID;
  for (let r = 1; r < maxRadius; r++) {
    let best = -1;
    let bestDist = Infinity;
    for (let a = -r; a <= r; a++) {
      for (let b = -r; b <= r; b++) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== r || !inside(x + a, z + b)) continue;
        const n = (z + b) * GRID + x + a;
        const d = a * a + b * b;
        if (d < bestDist && !isBlocked(w, n)) {
          bestDist = d;
          best = n;
        }
      }
    }
    if (best >= 0) return best;
  }
  return cell;
}

/** Ist der gerade Weg in der angegebenen Breite frei? */
export function lineIsFree(w: World, x0: number, z0: number, x1: number, z1: number, width = 0.8): boolean {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const length = Math.hypot(dx, dz);
  if (length < 0.01) return true;
  const steps = Math.ceil(length);
  const px = (-dz / length) * width;
  const pz = (dx / length) * width;
  for (let i = 1; i <= steps; i++) {
    const x = x0 + (dx * i) / steps;
    const z = z0 + (dz * i) / steps;
    if (isBlocked(w, cellAt(x + px, z + pz)) || isBlocked(w, cellAt(x - px, z - pz))) return false;
  }
  return true;
}

/** Führt die gerade Linie die ganze Zeit über Straße? */
function staysOnRoad(x0: number, z0: number, x1: number, z1: number): boolean {
  const steps = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / CELL);
  for (let i = 1; i < steps; i++) if (!ROAD_CELLS[cellAt(x0 + ((x1 - x0) * i) / steps, z0 + ((z1 - z0) * i) / steps)]) return false;
  return true;
}

/** Feindliches Tor, auf das der zuletzt gesuchte Weg stößt, als Zelle. -1 = keines. */
export let gateOnWay = -1;

/** Folgt dem Feld einige Zellen weit und kürzt so weit wie möglich ab. null = Ziel nicht erreichbar. */
export function nextWaypoint(w: World, x: number, z: number, dist: Uint16Array, width = 0.8, byRoad = false): [number, number] | null {
  gateOnWay = -1;
  let c = cellAt(x, z);
  if (isBlocked(w, c)) {
    c = freeCellNear(w, c);
    return [cellX(c), cellZ(c)];
  }
  if (distAt(w, dist, c) === UNREACHED) return null;
  let best: [number, number] | null = null;
  // Dicht am Ufer passt der ganze Rumpf nirgends hin: Dann zählt, wohin der Kiel freie Bahn hat
  let keel: [number, number] | null = null;
  const solid = atSea ? w.solidSea : w.solid;
  // Wer schon auf der Straße ist, kürzt nicht quer durchs Gelände ab
  const keepRoad = byRoad && preferRoads(true) && ROAD_CELLS[c] === 1;
  for (let i = 0; i < (hull ? 26 : 13); i++) {
    const cx = c % GRID;
    const cz = (c - cx) / GRID;
    let next = -1;
    let nextDist = dist[c]!;
    for (const [dx, dz] of NEIGHBOURS) {
      if (!inside(cx + dx, cz + dz)) continue;
      const n = (cz + dz) * GRID + cx + dx;
      if (dist[n]! < nextDist && (dist[n] === 0 || canStep(solid, cx, cz, dx, dz))) {
        nextDist = dist[n]!;
        next = n;
      }
    }
    if (next < 0) break;
    c = next;
    if (w.gateAt[c] && shut(w, c)) {
      gateOnWay = c;
      best ??= [cellX(c), cellZ(c)];
      break;
    }
    const point: [number, number] = [cellX(c), cellZ(c)];
    if (hull && lineIsFree(w, x, z, point[0], point[1], 2)) keel = point;
    if (!best || (lineIsFree(w, x, z, point[0], point[1], width) && (!keepRoad || !ROAD_CELLS[c] || staysOnRoad(x, z, point[0], point[1])))) best = point;
    else if (i > 3 && !hull) break;
  }
  return keel && best && Math.hypot(best[0] - x, best[1] - z) < hull * CELL * 2 ? keel : best;
}

/** Punkt vor dem Tor: `out` ab der Vorderkante, `side` zur Seite. */
export const inFront = (b: Building, out: number, side = 0): [number, number] => at(b, side, (b.def.size * CELL) / 2 + out);
/** Stelle vor dem Tor, an der Sammler abladen, mit Platz für das ganze Fahrzeug. */
export const doorOf = (b: Building): [number, number] => inFront(b, 3.4);
