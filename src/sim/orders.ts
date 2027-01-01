/** Aufträge an Einheiten verteilen, mit lockerer Formation um den Zielpunkt. */
import { AIRFIELD } from '../data/airfield';
import { sq, TAU } from '../core/math';
import { GUARD, STEERING } from '../data/rules';
import { CELL, cellAt, cellX, cellZ, GRID, SEA_ROOM, WORLD } from '../map/terrain';
import { freeCellNear, isBlocked, lineIsFree, onWater } from './pathing';
import type { Entity, Unit, World } from './types';
import { layerOf, LAYERS } from './units';

/** Plätze um den Zielpunkt, von innen nach außen. */
const SPOTS: [number, number][] = [[0, 0]];
for (let ring = 1; ring <= 26; ring++) {
  const count = Math.round(ring * 5.2);
  for (let i = 0; i < count; i++) SPOTS.push([Math.cos((i / count) * TAU + ring) * ring, Math.sin((i / count) * TAU + ring) * ring]);
}

type MoveKind = 'move' | 'attackMove';

export function setGoal(w: World, u: Unit, x: number, z: number, kind: MoveKind, goalCell?: number): void {
  u.order = kind;
  u.guard = null;
  u.landAt = null;
  u.escort = null;
  u.pace = undefined;
  delete u.berth;
  u.goalX = x;
  u.goalZ = z;
  u.goalCell = goalCell ?? freeCellNear(w, cellAt(x, z));
  u.target = null;
  u.repathIn = 0;
  u.stuckFor = u.blockedFor = u.reverseFor = u.steerIn = u.noProgressFor = u.squeezeFor = 0;
  u.closest = Infinity;
  u.waypoint = null;
  u.march = null;
}

/** Halber Platzbedarf einer Einheit in einer Aufstellung. */
const roomOf = (u: Unit): number => u.def.armor === 'ship' ? u.def.body.length * STEERING.berthRoom + 1 : (u.def.body.width + u.def.body.length) / 4 + (u.def.turnRate ? STEERING.parkingRoom : 0.3);

/** Schickt eine Gruppe los. Jede Einheit bekommt einen Platz, auf den sie mit ihrer Größe passt. */
export function orderMove(w: World, units: Unit[], kind: MoveKind, x: number, z: number): void {
  // Fahrzeuge zuerst in die Mitte, Infanterie füllt den Rand. Hubschrauber und Schiffe haben ihre eigene Ebene.
  for (const layer of LAYERS) {
    const left = units.filter((u) => layerOf(u) === layer).sort((a, b) => roomOf(b) - roomOf(a));
    if (left.length) onWater(layer === 'sea', () => spreadOut(w, left, kind, x, z, layer === 'air', layer === 'sea' ? STEERING.fleetSpread : 1));
    keepOrder(units.filter((u) => layerOf(u) === layer));
  }
}

/**
 * Gleich große tauschen ihre Plätze so lange, bis jeder in der Gruppe bleibt, wo er schon war.
 * Wer vorn fährt, bekommt den vorderen Platz, links bleibt links, und niemand liegt einem anderen im Weg.
 */
function keepOrder(ships: Unit[]): void {
  const middle = (at: (u: Unit) => [number, number]): [number, number] => {
    const all = ships.map(at);
    return [all.reduce((s, p) => s + p[0], 0) / all.length, all.reduce((s, p) => s + p[1], 0) / all.length];
  };
  if (ships.length < 2) return;
  const [mx, mz] = middle((u) => [u.x, u.z]);
  const [gx, gz] = middle((u) => [u.goalX, u.goalZ]);
  const off = (u: Unit, g: Unit): number => sq(u.x - mx - g.goalX + gx) + sq(u.z - mz - g.goalZ + gz);
  for (let round = 0, better = true; better && round < 12; round++) {
    better = false;
    for (const a of ships) for (const b of ships) {
      if (a.id >= b.id || roomOf(a) !== roomOf(b) || off(a, b) + off(b, a) >= off(a, a) + off(b, b) - 0.01) continue;
      [a.goalX, a.goalZ, b.goalX, b.goalZ] = [b.goalX, b.goalZ, a.goalX, a.goalZ];
      better = true;
    }
  }
}

/** So viele Zellen freies Wasser braucht ein Schiff rundum. Kleine Boote dürfen bis ans Ufer. */
const depthOf = (u: Unit): number => (u.def.carries ? 1 : Math.ceil(u.def.body.width / 2 / CELL) + 1);

/** Nächste Zelle mit genug Wasser rundum. Gibt es in der Nähe keine, bleibt es beim gewünschten Ort. */
function deepCell(cell: number, depth: number): number {
  if (SEA_ROOM[cell]! >= depth) return cell;
  const [cx, cz] = [cell % GRID, Math.floor(cell / GRID)];
  let best = cell;
  let least = Infinity;
  for (let dz = -DEEP_REACH; dz <= DEEP_REACH; dz++) for (let dx = -DEEP_REACH; dx <= DEEP_REACH; dx++) {
    const [px, pz] = [cx + dx, cz + dz];
    const d = dx * dx + dz * dz;
    if (d >= least || px < 0 || pz < 0 || px >= GRID || pz >= GRID || SEA_ROOM[pz * GRID + px]! < depth) continue;
    [best, least] = [pz * GRID + px, d];
  }
  return best;
}
const DEEP_REACH = 22;

function spreadOut(w: World, left: Unit[], kind: MoveKind, x: number, z: number, air: boolean, stretch: number): void {
  // Große Schiffe brauchen Wasser unter dem ganzen Rumpf, sonst lägen sie mit dem Heck auf dem Strand
  const sea = left[0]!.def.armor === 'ship';
  const wanted = sea ? deepCell(cellAt(x, z), depthOf(left[0]!)) : cellAt(x, z);
  const goalCell = freeCellNear(w, wanted);
  // Über Fels und Dächern darf nur geflogen werden.
  const [gx, gz] = (isBlocked(w, wanted) || wanted !== cellAt(x, z)) && !air ? [cellX(goalCell), cellZ(goalCell)] : [x, z];
  const taken: { x: number; z: number; room: number }[] = [];
  let from = 0;
  while (left.length) {
    const room = roomOf(left[0]!);
    const spot = findSpot(w, gx, gz, room, air, taken, from, stretch, sea ? depthOf(left[0]!) : 0);
    if (!spot) {
      for (const u of left) setGoal(w, u, gx, gz, kind, goalCell);
      break;
    }
    from = spot.index;
    taken.push({ ...spot, room });
    // Von allen gleich großen Einheiten nimmt die nächste den Platz.
    let nearest = 0;
    let nearestDist = Infinity;
    for (let i = 0; i < left.length && roomOf(left[i]!) === room; i++) {
      const d = Math.hypot(left[i]!.x - spot.x, left[i]!.z - spot.z);
      if (d < nearestDist) [nearestDist, nearest] = [d, i];
    }
    setGoal(w, left.splice(nearest, 1)[0]!, spot.x, spot.z, kind, goalCell);
    if (left.length && roomOf(left[0]!) !== room) from = 0;
  }
}

function findSpot(
  w: World, gx: number, gz: number, room: number, air: boolean, taken: { x: number; z: number; room: number }[], from: number, stretch: number, depth: number,
): { x: number; z: number; index: number } | null {
  for (let index = from; index < SPOTS.length; index++) {
    const x = gx + SPOTS[index]![0] * stretch;
    const z = gz + SPOTS[index]![1] * stretch;
    if (x < 2 || z < 2 || x > WORLD - 2 || z > WORLD - 2) continue;
    if (taken.some((t) => sq(t.x - x) + sq(t.z - z) < sq(t.room + room))) continue;
    if (depth && SEA_ROOM[cellAt(x, z)]! < Math.min(depth, SEA_ROOM[cellAt(gx, gz)]!)) continue;
    if (!air && index > 0 && (isBlocked(w, cellAt(x, z)) || !lineIsFree(w, gx, gz, x, z, 0.3))) continue;
    return { x, z, index };
  }
  return null;
}

export function orderAttack(units: Unit[], target: Entity): void {
  for (const u of units) {
    u.order = 'attack';
    u.escort = null;
    u.guard = null;
    u.march = null;
    u.target = target;
    u.repathIn = 0;
    u.stuckFor = 0;
  }
}

/** Bereich sichern: Jeder bekommt einen Platz darin, Jets kreisen darüber. */
export function orderGuard(w: World, units: Unit[], x: number, z: number): void {
  orderMove(w, units, 'attackMove', x, z);
  for (const u of units) {
    u.order = 'guard';
    u.guard = { x, z, r: u.flight ? GUARD.jetRadius : u.def.armor === 'air' ? GUARD.heliRadius : GUARD.radius };
    u.rival = null;
    [u.homeX, u.homeZ] = [u.goalX, u.goalZ];
  }
}

/** Gemeinsam losgeschickte Jets fliegen in Rotten: Jäger zu zweit, Bomber zu dritt, wer übrig bleibt, schließt sich an. */
export function formWing(w: World, units: Unit[]): void {
  const jets = units.filter((u) => u.flight);
  for (const type of new Set(jets.map((u) => u.type))) {
    const list = jets.filter((u) => u.type === type).sort((a, b) => a.flight!.base - b.flight!.base || a.flight!.slot - b.flight!.slot);
    const size = list[0]!.def.weapon?.kind === 'bomb' ? AIRFIELD.bombers : AIRFIELD.pair;
    for (let i = 0; i < list.length; ) {
      // Ein Einzelner am Ende fliegt nicht allein, sondern mit der letzten Rotte
      const rest = list.length - i;
      const wing = list.slice(i, i + (rest === size + 1 ? size + 1 : size));
      const id = w.nextId++;
      wing.forEach((u, index) => (u.flight!.wing = wing.length > 1 ? { id, index, waited: 0 } : null));
      i += wing.length;
    }
  }
}

export function orderStop(units: Unit[]): void {
  for (const u of units) {
    u.escort = null;
    standHere(u);
  }
}

/** Auftrag beenden und diese Stelle halten. */
export function standHere(u: Unit): void {
  u.order = 'idle';
  u.landAt = null;
  delete u.berth;
  u.guard = null;
  u.march = null;
  u.target = null;
  u.homeX = u.x;
  u.homeZ = u.z;
}
