/**
 * Abstand halten: Einheiten stehen nie ineinander, nicht in Wracks und nicht in Gebäuden.
 * Jedes Fahrzeug ist eine Kapsel in Fahrtrichtung: eine Strecke mit runden Enden.
 */
import { UNITS, type UnitType } from '../data/units';
import { WRECKS } from '../data/rules';
import { CELL, cellAt, WORLD } from '../map/terrain';
import { isBlocked } from './pathing';
import type { Building, Unit, World } from './types';
import { flies, shift } from './units';
import { TICK } from './world';

export interface Capsule {
  x: number;
  z: number;
  /** Halbe Strecke zwischen den runden Enden, als Vektor. */
  hx: number;
  hz: number;
  r: number;
}

export function capsuleAt(type: UnitType, x: number, z: number, heading: number): Capsule {
  const { width, length } = UNITS[type].body;
  const half = Math.max(0, (length - width) / 2);
  return { x, z, hx: Math.sin(heading) * half, hz: Math.cos(heading) * half, r: width / 2 };
}

export const capsuleOf = (u: Unit): Capsule => capsuleAt(u.type, u.x, u.z, u.heading);

/** Hindernisse durch Wracks, abgesprengte Türme eingeschlossen, sobald sie gelandet sind. */
export function wreckCapsules(w: World): Capsule[] {
  const list: Capsule[] = [];
  for (const r of w.wrecks) {
    // Ein Hubschrauberwrack ist so breit wie sein Rumpf, nicht wie der Rotor.
    if (r.type === 'falke') list.push({ x: r.x, z: r.z, hx: Math.sin(r.heading) * 2.2, hz: Math.cos(r.heading) * 2.2, r: 1 });
    else list.push(capsuleAt(r.type, r.x, r.z, r.heading));
    if (r.turret && r.age > WRECKS.turretFlight) list.push({ x: r.turret.x, z: r.turret.z, hx: 0, hz: 0, r: WRECKS.turretRadius });
  }
  return list;
}

interface Gap {
  /** Abstand der Umrisse, negativ = Überlappung. */
  distance: number;
  /** Richtung von a nach b. */
  nx: number;
  nz: number;
}

// Zwischenergebnis für den nächsten Punkt. Diese Rechnung läuft tausende Male je Schritt, deshalb ohne neue Objekte.
let best = 0;
let bestX = 0;
let bestZ = 0;

/** Abstand eines Punktes zur Strecke von c. `sign` dreht die Richtung so, dass sie immer von a nach b zeigt. */
function nearest(px: number, pz: number, c: Capsule, sign: number): void {
  const l2 = c.hx * c.hx + c.hz * c.hz;
  let t = 0;
  if (l2) t = Math.max(-1, Math.min(1, ((px - c.x) * c.hx + (pz - c.z) * c.hz) / l2));
  const dx = (c.x + c.hx * t - px) * sign;
  const dz = (c.z + c.hz * t - pz) * sign;
  const d = dx * dx + dz * dz;
  if (d < best) {
    best = d;
    bestX = dx;
    bestZ = dz;
  }
}

/** Kürzester Abstand zweier Kapseln. Mit `out` wird kein neues Objekt angelegt. */
export function gapBetween(a: Capsule, b: Capsule, out: Gap = { distance: 0, nx: 1, nz: 0 }): Gap {
  best = Infinity;
  nearest(a.x - a.hx, a.z - a.hz, b, 1);
  nearest(b.x - b.hx, b.z - b.hz, a, -1);
  nearest(a.x + a.hx, a.z + a.hz, b, 1);
  nearest(b.x + b.hx, b.z + b.hz, a, -1);
  // Kreuzen sich die Strecken, zeigt der Abstand der Mittelpunkte den Weg hinaus.
  const cross = a.hx * b.hz - a.hz * b.hx;
  if (Math.abs(cross) > 1e-6) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    if (Math.abs(dx * b.hz - dz * b.hx) < Math.abs(cross) && Math.abs(dx * a.hz - dz * a.hx) < Math.abs(cross)) {
      best = 0;
      bestX = dx;
      bestZ = dz;
    }
  }
  const length = Math.sqrt(bestX * bestX + bestZ * bestZ);
  out.distance = Math.sqrt(best) - a.r - b.r;
  out.nx = length < 1e-4 ? 1 : bestX / length;
  out.nz = length < 1e-4 ? 0 : bestZ / length;
  return out;
}

const gap: Gap = { distance: 0, nx: 1, nz: 0 };

/** Schneller Vorabtest: Sind die Umkreise weit genug auseinander, gibt es keine Berührung. */
function touches(a: Body, b: Capsule, reach: number): boolean {
  const dx = a.c.x - b.x;
  const dz = a.c.z - b.z;
  return dx * dx + dz * dz < reach * reach && gapBetween(a.c, b, gap).distance < 0;
}

/** Halbe Kantenlänge des festen Teils eines Gebäudes. Der Rand der Bodenplatte ist befahrbar. */
const solidHalf = (b: Building): number => (b.def.size * CELL) / 2 - 0.35;

/** Wie tief ragt die Kapsel in ein Gebäude? Liefert den Schub nach draußen oder null. */
export function pushFromBuilding(c: Capsule, b: Building): [number, number] | null {
  const half = solidHalf(b);
  let deepest = 0;
  let push: [number, number] | null = null;
  for (const t of [-1, -0.5, 0, 0.5, 1]) {
    const px = c.x + c.hx * t - b.x;
    const pz = c.z + c.hz * t - b.z;
    const ex = Math.abs(px) - half;
    const ez = Math.abs(pz) - half;
    let depth: number;
    let dir: [number, number];
    if (ex <= 0 && ez <= 0) {
      depth = c.r - Math.max(ex, ez);
      dir = ex > ez ? [Math.sign(px) || 1, 0] : [0, Math.sign(pz) || 1];
    } else {
      const [ox, oz] = [Math.max(0, ex), Math.max(0, ez)];
      const d = Math.hypot(ox, oz);
      depth = c.r - d;
      dir = [(ox / d) * Math.sign(px), (oz / d) * Math.sign(pz)];
    }
    if (depth > deepest) {
      deepest = depth;
      push = [dir[0] * depth, dir[1] * depth];
    }
  }
  return push;
}

const PASSES = 5;
/** So weit wird eine Einheit pro Durchgang höchstens geschoben, damit nichts springt. */
const MAX_PUSH = 0.14;

/** Einheit mit allem, was während eines Schritts gleich bleibt. Nur die Lage der Kapsel wandert mit. */
interface Body {
  u: Unit;
  c: Capsule;
  reach: number;
  mass: number;
  air: boolean;
  /** Wer nur parkt, macht Fahrenden Platz. */
  parked: boolean;
}

function bodyOf(u: Unit): Body {
  const { width, length } = u.def.body;
  return { u, c: capsuleOf(u), reach: length / 2, mass: width * length, air: flies(u), parked: u.order === 'idle' && !u.target };
}

const limited = (d: number): number => Math.max(-MAX_PUSH, Math.min(MAX_PUSH, d));

function move(w: World, b: Body, dx: number, dz: number): void {
  const { u } = b;
  const { x, z } = u;
  shift(w, u, limited(dx), limited(dz));
  b.c.x = u.x;
  b.c.z = u.z;
  // Wer nur wartet, soll nach dem Beiseitegehen nicht wieder zurückwollen.
  if (b.parked) {
    u.homeX += u.x - x;
    u.homeZ += u.z - z;
  }
}

/** Anteil, um den a ausweicht: Parkende machen Platz, sonst weicht der Leichtere. */
function yieldShare(a: Body, b: Body): number {
  if (a.parked !== b.parked) return a.parked ? 0.9 : 0.1;
  return b.mass / (a.mass + b.mass);
}

export function resolveCollisions(w: World): void {
  const units = w.units.filter((u) => !u.dead);
  const before = units.map((u) => [u.x, u.z] as const);
  // Erst grob: Wer kann sich in diesem Schritt überhaupt berühren?
  const margin = 2 * PASSES * MAX_PUSH;
  const pairs: [Body, Body][] = [];
  const order = units.map(bodyOf).sort((p, q) => p.u.x - q.u.x);
  for (let i = 0; i < order.length; i++) {
    const a = order[i]!;
    for (let j = i + 1; j < order.length; j++) {
      const b = order[j]!;
      const dx = b.u.x - a.u.x;
      if (dx > 7 + margin) break;
      const reach = a.reach + b.reach + margin;
      if (dx < reach && Math.abs(b.u.z - a.u.z) < reach && a.air === b.air) pairs.push([a, b]);
    }
  }
  const wrecks = wreckCapsules(w);
  const obstacles: { b: Body; wrecks: Capsule[]; buildings: Building[] }[] = [];
  for (const b of order) {
    if (b.air) continue;
    const { u } = b;
    const reach = b.reach + margin;
    const nearWrecks = wrecks.filter((r) => Math.abs(r.x - u.x) < reach + 3 && Math.abs(r.z - u.z) < reach + 3);
    const nearBuildings = w.buildings.filter((o) => {
      const far = solidHalf(o) + reach;
      return !o.dead && o.id !== u.exit?.building && Math.abs(o.x - u.x) < far && Math.abs(o.z - u.z) < far;
    });
    if (nearWrecks.length || nearBuildings.length) obstacles.push({ b, wrecks: nearWrecks, buildings: nearBuildings });
  }

  for (let pass = 0; pass < PASSES; pass++) {
    let touching = false;
    for (const [a, b] of pairs) {
      if (!touches(a, b.c, a.reach + b.reach)) continue;
      touching = true;
      const { nx, nz } = gap;
      const share = yieldShare(a, b);
      const push = -gap.distance * 0.9;
      // Fahren zwei aufeinander zu, weicht jeder nach seiner rechten Seite aus. Sonst stünden sie Stirn an Stirn fest.
      const slip = a.u.order !== 'idle' && b.u.order !== 'idle' ? push * 0.5 : 0;
      move(w, a, (-nx * push - nz * slip) * share, (-nz * push + nx * slip) * share);
      move(w, b, (nx * push + nz * slip) * (1 - share), (nz * push - nx * slip) * (1 - share));
    }
    for (const o of obstacles) {
      for (const r of o.wrecks) {
        if (!touches(o.b, r, 12)) continue;
        touching = true;
        move(w, o.b, gap.nx * gap.distance, gap.nz * gap.distance);
      }
      for (const b of o.buildings) {
        const push = pushFromBuilding(o.b.c, b);
        if (!push) continue;
        touching = true;
        move(w, o.b, push[0], push[1]);
      }
    }
    if (!touching) break;
  }
  // Wer gegen andere anfährt, wird langsamer, statt sich in sie hineinzudrücken.
  units.forEach((u, i) => {
    const [x, z] = before[i]!;
    const back = -((u.x - x) * Math.sin(u.heading) + (u.z - z) * Math.cos(u.heading));
    if (back <= 0) return;
    // Kommt trotz Fahrt nicht vom Fleck: Das zählt als festgefahren.
    if (Math.hypot(u.x - u.prevX, u.z - u.prevZ) < u.def.speed * TICK * 0.15) u.stuckFor += TICK * 1.5;
    u.speed = Math.max(0, u.speed - (back / TICK) * 0.8);
  });
}

/** Legt den nächsten Wegpunkt neben ein Wrack, das im Weg liegt. */
export function avoidWrecks(w: World, u: Unit, point: [number, number]): [number, number] {
  if (!w.wrecks.length || flies(u)) return point;
  const dx = point[0] - u.x;
  const dz = point[1] - u.z;
  const length = Math.hypot(dx, dz);
  if (length < 0.5) return point;
  const [ux, uz] = [dx / length, dz / length];
  let nearest = Infinity;
  let result = point;
  for (const r of w.wrecks) {
    const along = (r.x - u.x) * ux + (r.z - u.z) * uz;
    if (along < 0 || along > Math.min(length + 1, 9) || along > nearest) continue;
    const side = (r.x - u.x) * uz - (r.z - u.z) * ux;
    const clear = u.def.body.width / 2 + UNITS[r.type].body.length * 0.42 + 0.3;
    if (Math.abs(side) > clear) continue;
    nearest = along;
    // Auf der Seite vorbei, auf der weniger im Weg ist
    const out = (side > 0 ? -1 : 1) * clear;
    result = [r.x + uz * out, r.z - ux * out];
  }
  return result;
}

/** Freie Stelle für eine neue Einheit, möglichst nah am gewünschten Ort. */
export function freeSpot(w: World, type: UnitType, x: number, z: number, heading = 0): [number, number] {
  const air = UNITS[type].armor === 'air';
  const others = w.units.filter((u) => !u.dead && flies(u) === air).map(capsuleOf);
  if (!air) others.push(...wreckCapsules(w));
  for (let ring = 0; ring < 16; ring++) {
    const count = ring ? ring * 6 : 1;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + ring;
      const [px, pz] = [x + Math.cos(a) * ring * 1.6, z + Math.sin(a) * ring * 1.6];
      if (px < 3 || pz < 3 || px > WORLD - 3 || pz > WORLD - 3) continue;
      const c = capsuleAt(type, px, pz, heading);
      if (!air && (isBlocked(w, cellAt(px, pz)) || w.buildings.some((b) => pushFromBuilding(c, b)))) continue;
      if (others.every((o) => gapBetween(c, o).distance > 0.1)) return [px, pz];
    }
  }
  return [x, z];
}
