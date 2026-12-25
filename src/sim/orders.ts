/** Aufträge an Einheiten verteilen, mit lockerer Formation um den Zielpunkt. */
import { TAU } from '../core/math';
import { cellAt, cellX, cellZ, WORLD } from '../map/terrain';
import { freeCellNear, isBlocked, lineIsFree } from './pathing';
import type { Entity, Unit, World } from './types';

/** Plätze in Ringen um den Zielpunkt. */
const SLOTS: [number, number][] = [[0, 0]];
for (let ring = 1; ring < 8; ring++) {
  for (let i = 0; i < ring * 6; i++) {
    const a = (i / (ring * 6)) * TAU;
    SLOTS.push([Math.cos(a) * ring * 2.9, Math.sin(a) * ring * 2.9]);
  }
}

type MoveKind = 'move' | 'attackMove';

export function setGoal(w: World, u: Unit, x: number, z: number, kind: MoveKind, goalCell?: number): void {
  u.order = kind;
  u.goalX = x;
  u.goalZ = z;
  u.goalCell = goalCell ?? freeCellNear(w, cellAt(x, z));
  u.target = null;
  u.repathIn = 0;
  u.stuckFor = 0;
  u.waypoint = null;
}

/** Schickt eine Gruppe los. Jede Einheit bekommt den nächstgelegenen freien Platz. */
export function orderMove(w: World, units: Unit[], kind: MoveKind, x: number, z: number): void {
  const wanted = cellAt(x, z);
  const goalCell = freeCellNear(w, wanted);
  const blocked = isBlocked(w, wanted);
  const gx = blocked ? cellX(goalCell) : x;
  const gz = blocked ? cellZ(goalCell) : z;
  const left = units.slice();
  for (const [a, b] of SLOTS) {
    if (!left.length) break;
    const sx = gx + a;
    const sz = gz + b;
    if (sx < 2 || sz < 2 || sx > WORLD - 2 || sz > WORLD - 2) continue;
    const airOnly = isBlocked(w, cellAt(sx, sz)) || ((a !== 0 || b !== 0) && !lineIsFree(w, gx, gz, sx, sz, 0.3));
    let nearest = -1;
    let nearestDist = Infinity;
    for (let i = 0; i < left.length; i++) {
      const u = left[i]!;
      if (airOnly && u.def.armor !== 'air') continue;
      const d = Math.hypot(u.x - sx, u.z - sz);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = i;
      }
    }
    if (nearest >= 0) setGoal(w, left.splice(nearest, 1)[0]!, sx, sz, kind, goalCell);
  }
  for (const u of left) setGoal(w, u, gx, gz, kind, goalCell);
}

export function orderAttack(units: Unit[], target: Entity): void {
  for (const u of units) {
    u.order = 'attack';
    u.target = target;
    u.repathIn = 0;
    u.stuckFor = 0;
  }
}

export function orderStop(units: Unit[]): void {
  for (const u of units) standHere(u);
}

/** Auftrag beenden und diese Stelle halten. */
export function standHere(u: Unit): void {
  u.order = 'idle';
  u.target = null;
  u.homeX = u.x;
  u.homeZ = u.z;
}
