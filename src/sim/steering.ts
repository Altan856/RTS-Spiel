/**
 * Vorausschauendes Fahren: Jede Einheit prüft einige Richtungen vor sich und nimmt die beste freie.
 * Ist alles zu, wartet sie, bittet parkende Kameraden um Platz oder setzt ein Stück zurück.
 */
import { STEERING } from '../data/rules';
import { WORLD } from '../map/terrain';
import { type Capsule, capsuleOf, freeSpot, gapBetween, wreckCapsules } from './collision';
import { setGoal } from './orders';
import { lineIsFree } from './pathing';
import type { Unit, World } from './types';
import { flies } from './units';

interface Neighbour {
  c: Capsule;
  /** null bei Wracks. */
  u: Unit | null;
}

/** Nachbarschaft in einem groben Raster, einmal je Schritt aufgebaut. */
const CELL = 8;
const COLUMNS = Math.ceil(WORLD / CELL);
let grid: Neighbour[][] = [];

export function buildNeighbourhood(w: World): void {
  grid = Array.from({ length: COLUMNS * COLUMNS }, () => []);
  const add = (n: Neighbour): void => {
    const x = Math.min(COLUMNS - 1, Math.max(0, Math.floor(n.c.x / CELL)));
    const z = Math.min(COLUMNS - 1, Math.max(0, Math.floor(n.c.z / CELL)));
    grid[z * COLUMNS + x]!.push(n);
  };
  for (const u of w.units) if (!u.dead) add({ c: capsuleOf(u), u });
  for (const c of wreckCapsules(w)) add({ c, u: null });
}

function around(u: Unit, reach: number): Neighbour[] {
  const list: Neighbour[] = [];
  const at = (v: number): number => Math.min(COLUMNS - 1, Math.max(0, Math.floor(v / CELL)));
  const air = flies(u);
  for (let z = at(u.z - reach); z <= at(u.z + reach); z++) {
    for (let x = at(u.x - reach); x <= at(u.x + reach); x++) {
      for (const n of grid[z * COLUMNS + x] ?? []) {
        if (n.u === u || (n.u ? flies(n.u) !== air : air)) continue;
        // Soldaten machen Fahrzeugen selbst Platz.
        if (n.u && u.def.turnRate && !n.u.def.turnRate) continue;
        if (Math.abs(n.c.x - u.x) < reach && Math.abs(n.c.z - u.z) < reach) list.push(n);
      }
    }
  }
  return list;
}

/** Steht die Einheit absichtlich, sodass andere um sie herum müssen? */
export const holdsPosition = (u: Unit): boolean => u.speed < 0.4;

export interface Steering {
  /** Fahrtrichtung als Winkel. */
  angle: number;
  /** Anteil der Höchstgeschwindigkeit, 0 = warten. */
  pace: number;
}

/** Seitliche Richtungen in Bogenmaß, von geradeaus nach außen. */
const OFFSETS = [0, 0.3, 0.6, 0.95, 1.35, 1.8];
const path: Capsule = { x: 0, z: 0, hx: 0, hz: 0, r: 0 };
const gap = { distance: 0, nx: 0, nz: 0 };
const result: Steering = { angle: 0, pace: 1 };

/** Beste Richtung zum Wegpunkt. `room`: Entfernung bis zum Ziel, dahinter ist egal, was steht. */
export function steer(w: World, u: Unit, angle: number, room: number, dt: number): Steering {
  u.steerIn -= dt;
  if (u.steerIn <= 0) {
    u.steerIn = STEERING.every * (0.8 + w.rng.next() * 0.4);
    decide(w, u, angle, room);
  }
  if (u.steerPace > 0.08) u.blockedFor = Math.max(0, u.blockedFor - dt * 2);
  else {
    u.blockedFor += dt;
    if (u.blockedFor > STEERING.askAfter && u.blockedFor - dt <= STEERING.askAfter) askForRoom(w, u, angle);
    if (u.blockedFor > STEERING.reverseAfter && u.def.turnRate) {
      u.blockedFor = 0;
      u.reverseFor = STEERING.reverseSeconds * (0.6 + w.rng.next() * 0.8);
      // Beim nächsten Versuch andersherum probieren
      u.steerSide = u.steerSide === 1 ? -1 : 1;
    }
  }
  result.angle = angle + u.steerOffset;
  result.pace = u.steerPace;
  return result;
}

function decide(w: World, u: Unit, angle: number, room: number): void {
  const vehicle = Boolean(u.def.turnRate);
  const { width, length } = u.def.body;
  const front = length / 2;
  const look = Math.min(vehicle ? STEERING.look + u.speed * 0.7 : STEERING.lookInfantry, room + 0.4);
  const neighbours = around(u, look + front + 4);
  if (!neighbours.length) {
    u.steerOffset = 0;
    u.steerPace = 1;
    return;
  }
  const r = width / 2 + (vehicle ? STEERING.clearance : 0.12);
  let best = -Infinity;
  for (const amount of OFFSETS) {
    for (const side of amount ? [u.steerSide, -u.steerSide] : [1]) {
      const offset = amount * side;
      const a = angle + offset;
      const free = freeWay(w, u, neighbours, a, offset, look, front, r);
      // Lieber geradeaus und lieber auf der bisherigen Seite bleiben
      const score = Math.min(1, free / look) - amount * 0.3 + (Math.abs(offset - u.steerOffset) < 0.16 ? 0.1 : 0) - (side !== u.steerSide && amount ? 0.06 : 0);
      if (score <= best) continue;
      best = score;
      u.steerOffset = offset;
      u.steerPace = Math.min(1, Math.max(0, free - 0.15) / (0.6 + u.def.speed * 0.35));
    }
    // Schon geradeaus frei: mehr muss nicht geprüft werden.
    if (best > 0.98) break;
  }
  if (u.steerOffset) u.steerSide = u.steerOffset > 0 ? 1 : -1;
}

/** Freie Strecke in Richtung `a`, höchstens `look`. */
function freeWay(w: World, u: Unit, neighbours: Neighbour[], a: number, offset: number, look: number, front: number, r: number): number {
  const [sin, cos] = [Math.sin(a), Math.cos(a)];
  let free = look;
  const reach = look + front;
  path.x = u.x + sin * reach * 0.5;
  path.z = u.z + cos * reach * 0.5;
  path.hx = sin * reach * 0.5;
  path.hz = cos * reach * 0.5;
  path.r = r;
  for (const n of neighbours) {
    if (n.u && n.u === u.target && n.u.team !== u.team) continue;
    const dx = n.c.x - u.x;
    const dz = n.c.z - u.z;
    const along = dx * sin + dz * cos;
    // Was neben oder hinter uns ist, stört nicht beim Wegfahren.
    if (along <= 0.2) continue;
    if (gapBetween(path, n.c, gap).distance >= 0) continue;
    let distance = along - front - Math.abs(n.c.hx * sin + n.c.hz * cos) - n.c.r;
    if (n.u && n.u.speed > 0.5) {
      // Fährt der andere in dieselbe Richtung, bleibt der Abstand; kommt er entgegen, schrumpft er doppelt.
      const same = (Math.sin(n.u.heading) * sin + Math.cos(n.u.heading) * cos) * n.u.speed;
      distance += same > 0 ? same * 0.8 : same * 0.35;
    }
    if (distance < free) free = distance;
  }
  // Geradeaus ist der Weg schon geprüft, nur beim Ausweichen kann Fels oder ein Gebäude im Weg sein.
  if (offset && free > 0.4 && !flies(u)) {
    const probe = Math.min(free, 2.5) + front;
    if (!lineIsFree(w, u.x, u.z, u.x + sin * probe, u.z + cos * probe, u.def.body.width * 0.42)) free = Math.min(free, 0.3);
  }
  return Math.max(0, free);
}

/** Parkende Kameraden im Weg fahren selbst zur Seite. */
function askForRoom(w: World, u: Unit, angle: number): void {
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  for (const n of around(u, u.def.body.length + 4)) {
    const other = n.u;
    if (!other || other.team !== u.team || other.order !== 'idle' || other.target || other.exit) continue;
    const dx = other.x - u.x;
    const dz = other.z - u.z;
    if (dx * sin + dz * cos < 0) continue;
    const side = dx * cos - dz * sin >= 0 ? 1 : -1;
    const away = u.def.body.width / 2 + other.def.body.length / 2 + 1.2;
    const [x, z] = freeSpot(w, other.type, u.x + sin * 2 + cos * side * (away + 1), u.z + cos * 2 - sin * side * (away + 1), other.heading);
    if (Math.hypot(x - other.x, z - other.z) > 14) continue;
    setGoal(w, other, x, z, 'move');
  }
}
