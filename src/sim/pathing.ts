/** Wegfindung: ein Flussfeld je Ziel, das sich alle Einheiten mit diesem Ziel teilen. */
import { at } from '../core/facing';
import { CELL, CELLS, cellAt, cellX, cellZ, GRID, hasSea, ROAD_CELLS, ROCK_CELLS, SEA_CELLS, STREETS } from '../map/terrain';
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

export function onWater<T>(sea: boolean, run: () => T): T {
  const before = atSea;
  atSea = sea;
  try {
    return run();
  } finally {
    atSea = before;
  }
}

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
  w.fields.clear();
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

/** Merkt sich Zellen neben Hindernissen und Engstellen. Läuft bei jedem gesetzten Gebäude, darum erst Zeilen, dann Spalten statt jeder Umgebung einzeln. */
function survey(w: World, nearBlocked: Uint8Array, narrow: Uint8Array, solid: Uint8Array, reach: number): void {
  // Mit einem Rand aus gesperrten Zellen, so braucht es keine Prüfung auf den Kartenrand
  const row = GRID + reach * 2;
  const closed = new Uint8Array(row * row).fill(1);
  for (let c = 0; c < CELLS; c++) solid[c] = isWalled(w, c) ? 1 : 0;
  for (let z = 0; z < GRID; z++) for (let x = 0; x < GRID; x++) closed[(z + reach) * row + x + reach] = solid[z * GRID + x]!;
  const wide = new Uint8Array(row * row);
  for (let z = 0; z < row; z++) {
    for (let x = reach; x < GRID + reach; x++) {
      const c = z * row + x;
      for (let a = -reach; a <= reach; a++) if (closed[c + a]) { wide[c] = 1; break; }
    }
  }
  for (let z = 0; z < GRID; z++) {
    for (let x = 0; x < GRID; x++) {
      const c = (z + reach) * row + x + reach;
      let near = 0;
      for (let a = -reach; a <= reach && !near; a++) near = wide[c + a * row]!;
      nearBlocked[z * GRID + x] = near;
      narrow[z * GRID + x] = (closed[c - 1] && closed[c + 1]) || (closed[c - row] && closed[c + row]) ? 1 : 0;
    }
  }
}

/** Schräge Schritte nur, wenn beide angrenzenden Zellen frei sind. Tore zählen als offen: Durch fremde schießt man sich den Weg frei. */
function canStep(solid: Uint8Array, x: number, z: number, dx: number, dz: number): boolean {
  const nx = x + dx;
  const nz = z + dz;
  if (!inside(nx, nz) || solid[nz * GRID + nx]) return false;
  return !(dx && dz) || (!solid[z * GRID + nx] && !solid[nz * GRID + x]);
}

const RING = 31;
const buckets: number[][] = Array.from({ length: RING + 1 }, () => []);
/** Ein feindliches Tor aufzuschießen lohnt sich nur, wenn der Weg außen herum viel weiter ist. */
const GATE_COST = 420;
/** Abstand der acht Nachbarzellen im Feld, hängt von der Kartengröße ab. */
const stepBy = new Int32Array(8);
/** Zellen hinter feindlichen Toren, die erst bei dieser Entfernung an der Reihe sind. */
const later: { at: number; cell: number }[] = [];

/** `wide`: für Fahrzeuge, Engstellen gelten dann als gesperrt. */
function field(w: World, name: string, seeds: number[], wide: boolean): Uint16Array {
  const key = `${name}${wide ? 'w' : ''}${atSea ? 's' : ''}${w.gates && walker >= 0 ? `#${w.sides[walker]}` : ''}`;
  const [nearBlocked, narrow, solid] = atSea ? [w.nearShore, w.straits, w.solidSea] : [w.nearBlocked, w.narrow, w.solid];
  const { gateAt } = w;
  const cached = w.fields.get(key);
  if (cached) {
    // Zuletzt benutzte Felder ans Ende, damit die ältesten zuerst gelöscht werden.
    w.fields.delete(key);
    w.fields.set(key, cached);
    return cached;
  }
  const dist = new Uint16Array(CELLS).fill(UNREACHED);
  let open = 0;
  for (const s of seeds) {
    dist[s] = 0;
    buckets[0]!.push(s);
    open++;
  }
  const gates = w.gates > 0;
  const rough = preferRoads(wide) ? RULES.offRoad : 0;
  // Millionenfach gebraucht: Kartengröße und Abstand zu den Nachbarzellen einmal nachschlagen
  const size = GRID;
  for (let i = 0; i < 8; i++) stepBy[i] = STEP_Z[i]! * size + STEP_X[i]!;
  for (let d = 0; open > 0 || later.length; d++) {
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
        let v = d + STEP_COST[i]! + nearBlocked[n]! * NEAR_BLOCKED_COST;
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
  if (w.fields.size >= MAX_FIELDS) w.fields.delete(w.fields.keys().next().value!);
  w.fields.set(key, dist);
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
  if (dist[c] === UNREACHED) return null;
  let best: [number, number] | null = null;
  const solid = atSea ? w.solidSea : w.solid;
  // Wer schon auf der Straße ist, kürzt nicht quer durchs Gelände ab
  const keepRoad = byRoad && preferRoads(true) && ROAD_CELLS[c] === 1;
  for (let i = 0; i < 13; i++) {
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
    if (!best || (lineIsFree(w, x, z, point[0], point[1], width) && (!keepRoad || !ROAD_CELLS[c] || staysOnRoad(x, z, point[0], point[1])))) best = point;
    else if (i > 3) break;
  }
  return best;
}

/** Punkt vor dem Tor: `out` ab der Vorderkante, `side` zur Seite. */
export const inFront = (b: Building, out: number, side = 0): [number, number] => at(b, side, (b.def.size * CELL) / 2 + out);
/** Stelle vor dem Tor, an der Sammler abladen, mit Platz für das ganze Fahrzeug. */
export const doorOf = (b: Building): [number, number] => inFront(b, 3.4);
