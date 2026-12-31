/** Bulldozer: fahren zur Baustelle, arbeiten sich um sie herum und übernehmen danach die nächste. */
import { BUILDER } from '../data/rules';
import { CELL, cellAt, WORLD } from '../map/terrain';
import { turnTowards } from '../core/math';
import { construct } from './buildings';
import { capsuleAt, pushFromBuilding } from './collision';
import { standHere } from './orders';
import { fieldToBuilding, fieldToCell, freeCellNear, isBlocked } from './pathing';
import type { Building, Team, Unit, World } from './types';
import { moveTowards } from './units';

export const isBuilder = (u: Unit): boolean => u.type === 'bulldozer';

export const buildersOf = (w: World, team: Team): Unit[] => w.units.filter((u) => u.team === team && isBuilder(u) && !u.dead);

/** Wer an dieser Baustelle arbeitet oder zu ihr unterwegs ist. */
export const builderAt = (w: World, b: Building): Unit | undefined =>
  w.units.find((u) => u.order === 'build' && u.buildId === b.id && !u.dead);

export function startBuilding(u: Unit, b: Building): void {
  u.order = 'build';
  u.buildId = b.id;
  u.workSpot = null;
  u.workLeft = 0;
  u.stayPut = false;
  u.repathIn = 0;
  u.waypoint = null;
  u.stuckFor = 0;
}

/** Nächste Baustelle, um die sich noch niemand kümmert. */
function waitingSite(w: World, u: Unit): Building | null {
  let site: Building | null = null;
  let best = Infinity;
  // Eine gespeicherte Basis entsteht der Reihe nach, eigene Baustellen gehen vor
  let turn = Infinity;
  for (const b of w.buildings) {
    if (b.team !== u.team || b.done || b.dead) continue;
    const d = Math.hypot(b.x - u.x, b.z - u.z);
    const place = b.plan ?? 0;
    if ((place < turn || (place === turn && d < best)) && !builderAt(w, b)) [turn, best, site] = [place, d, b];
  }
  return site;
}

export function stepBuilder(w: World, u: Unit, dt: number): void {
  if (u.order === 'build') {
    const site = w.buildings.find((b) => b.id === u.buildId && !b.dead && !b.done);
    if (site) work(w, u, site, dt);
    else {
      // An einer Mauer geht es ohne Pause beim nächsten Stück weiter
      const next = waitingSite(w, u);
      if (next?.type === 'mauer' || next?.plan) startBuilding(u, next);
      else standHere(u);
    }
    return;
  }
  if (!u.stayPut && u.scanIn <= 0) {
    u.scanIn = BUILDER.lookEvery;
    const site = waitingSite(w, u);
    if (site) {
      startBuilding(u, site);
      return;
    }
  }
  if (u.order === 'idle') u.speed = 0;
  else if (moveTowards(w, u, u.goalX, u.goalZ, (wide) => fieldToCell(w, u.goalCell, wide), dt)) standHere(u);
}

const halfOf = (b: Building): number => (b.def.size * CELL) / 2;

function work(w: World, u: Unit, b: Building, dt: number): void {
  u.workLeft -= dt;
  if (!u.workSpot || u.workLeft <= 0) {
    u.workSpot = chooseSpot(w, u, b);
    u.workLeft = BUILDER.spotSeconds * (0.8 + w.rng.next() * 0.4);
    u.repathIn = 0;
  }
  const reach = halfOf(b) + BUILDER.reach;
  const near = Math.abs(u.x - b.x) < reach && Math.abs(u.z - b.z) < reach;
  const [x, z] = u.workSpot;
  // Die Zeit an einer Stelle zählt erst, wenn der Bulldozer bei der Baustelle ist.
  if (!near) u.workLeft = Math.max(u.workLeft, 1);
  const arrived = moveTowards(w, u, x, z, (wide) => (near ? fieldToCell(w, freeCellNear(w, cellAt(x, z)), wide) : fieldToBuilding(w, b, wide)), dt, 0.8);
  if (arrived) {
    if (!near) u.workLeft = 0;
    u.heading = turnTowards(u.heading, Math.atan2(b.x - u.x, b.z - u.z), (u.def.turnRate ?? 3) * dt);
  }
  if (near) construct(w, b, dt);
}

/** Freie Stelle am Rand der Baustelle: zuerst die nächste, danach reihum. */
function chooseSpot(w: World, u: Unit, b: Building): [number, number] {
  const out = halfOf(b) + BUILDER.distance;
  const spots: [number, number][] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    // Auf ein Quadrat um das Gebäude projiziert
    const k = out / Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a)));
    const [x, z] = [b.x + Math.sin(a) * k, b.z + Math.cos(a) * k];
    if (x < 3 || z < 3 || x > WORLD - 3 || z > WORLD - 3 || isBlocked(w, cellAt(x, z))) continue;
    const c = capsuleAt(u.type, x, z, Math.atan2(b.x - x, b.z - z));
    if (w.buildings.some((o) => o !== b && !o.dead && pushFromBuilding(c, o))) continue;
    spots.push([x, z]);
  }
  if (!spots.length) return [b.x, b.z + out];
  const distance = (s: [number, number]): number => Math.hypot(s[0] - u.x, s[1] - u.z);
  spots.sort((p, q) => distance(p) - distance(q));
  // Schon vor Ort: ein Stück weiterrücken statt stehen zu bleiben
  const here = u.workSpot && spots.length > 2 ? 1 + Math.floor(w.rng.next() * 2) : 0;
  return spots[here]!;
}
