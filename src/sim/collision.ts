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

function capsule(type: UnitType, x: number, z: number, heading: number): Capsule {
  const { width, length } = UNITS[type].body;
  const half = Math.max(0, (length - width) / 2);
  return { x, z, hx: Math.sin(heading) * half, hz: Math.cos(heading) * half, r: width / 2 };
}

export const capsuleOf = (u: Unit): Capsule => capsule(u.type, u.x, u.z, u.heading);

/** Hindernisse durch Wracks, abgesprengte Türme eingeschlossen, sobald sie gelandet sind. */
export function wreckCapsules(w: World): Capsule[] {
  const list: Capsule[] = [];
  for (const r of w.wrecks) {
    // Ein Hubschrauberwrack ist so breit wie sein Rumpf, nicht wie der Rotor.
    if (r.type === 'falke') list.push({ x: r.x, z: r.z, hx: Math.sin(r.heading) * 2.2, hz: Math.cos(r.heading) * 2.2, r: 1 });
    else list.push(capsule(r.type, r.x, r.z, r.heading));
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

/** Kürzester Abstand zweier Kapseln. */
export function gapBetween(a: Capsule, b: Capsule): Gap {
  let best = Infinity;
  let nx = b.x - a.x;
  let nz = b.z - a.z;
  const test = (px: number, pz: number, c: Capsule, sign: 1 | -1): void => {
    const l2 = c.hx * c.hx + c.hz * c.hz;
    const t = l2 ? Math.max(-1, Math.min(1, ((px - c.x) * c.hx + (pz - c.z) * c.hz) / l2)) : 0;
    const dx = (c.x + c.hx * t - px) * sign;
    const dz = (c.z + c.hz * t - pz) * sign;
    const d = dx * dx + dz * dz;
    if (d < best) [best, nx, nz] = [d, dx, dz];
  };
  for (const s of [-1, 1] as const) {
    test(a.x + a.hx * s, a.z + a.hz * s, b, 1);
    test(b.x + b.hx * s, b.z + b.hz * s, a, -1);
  }
  // Kreuzen sich die Strecken, zeigt der Abstand der Mittelpunkte den Weg hinaus.
  const cross = a.hx * b.hz - a.hz * b.hx;
  if (Math.abs(cross) > 1e-6) {
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const s = (dx * b.hz - dz * b.hx) / cross;
    const t = (dx * a.hz - dz * a.hx) / cross;
    if (Math.abs(s) < 1 && Math.abs(t) < 1) [best, nx, nz] = [0, dx, dz];
  }
  const length = Math.hypot(nx, nz);
  if (length < 1e-4) return { distance: Math.sqrt(best) - a.r - b.r, nx: 1, nz: 0 };
  return { distance: Math.sqrt(best) - a.r - b.r, nx: nx / length, nz: nz / length };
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

const reachOf = (u: Unit): number => u.def.body.length / 2;
const massOf = (u: Unit): number => u.def.body.width * u.def.body.length;

function move(w: World, u: Unit, dx: number, dz: number): void {
  const [x, z] = [u.x, u.z];
  shift(w, u, Math.max(-MAX_PUSH, Math.min(MAX_PUSH, dx)), Math.max(-MAX_PUSH, Math.min(MAX_PUSH, dz)));
  // Wer nur wartet, soll nach dem Beiseitegehen nicht wieder zurückwollen.
  if (u.order === 'idle' && !u.target) {
    u.homeX += u.x - x;
    u.homeZ += u.z - z;
  }
}

export function resolveCollisions(w: World): void {
  const units = w.units.filter((u) => !u.dead);
  const wrecks = wreckCapsules(w);
  const before = units.map((u) => [u.x, u.z] as const);
  for (let pass = 0; pass < PASSES; pass++) {
    const shapes = units.map(capsuleOf);
    for (let i = 0; i < units.length; i++) {
      const a = units[i]!;
      for (let j = i + 1; j < units.length; j++) {
        const b = units[j]!;
        const reach = reachOf(a) + reachOf(b);
        if (Math.abs(a.x - b.x) > reach || Math.abs(a.z - b.z) > reach || flies(a) !== flies(b)) continue;
        const gap = gapBetween(shapes[i]!, shapes[j]!);
        if (gap.distance >= 0) continue;
        // Leichte Einheiten weichen schweren aus.
        const share = massOf(b) / (massOf(a) + massOf(b));
        const push = -gap.distance * 0.9;
        move(w, a, -gap.nx * push * share, -gap.nz * push * share);
        move(w, b, gap.nx * push * (1 - share), gap.nz * push * (1 - share));
      }
    }
    for (const u of units) {
      if (flies(u)) continue;
      const c = capsuleOf(u);
      for (const r of wrecks) {
        if (Math.abs(r.x - c.x) > 8 || Math.abs(r.z - c.z) > 8) continue;
        const gap = gapBetween(c, r);
        if (gap.distance < 0) move(w, u, gap.nx * gap.distance, gap.nz * gap.distance);
      }
      for (const b of w.buildings) {
        const reach = solidHalf(b) + reachOf(u);
        if (b.dead || b.id === u.exit?.building || Math.abs(b.x - u.x) > reach || Math.abs(b.z - u.z) > reach) continue;
        const push = pushFromBuilding(c, b);
        if (push) move(w, u, push[0], push[1]);
      }
    }
  }
  // Wer gegen andere anfährt, wird langsamer, statt sich in sie hineinzudrücken.
  units.forEach((u, i) => {
    const [x, z] = before[i]!;
    const back = -((u.x - x) * Math.sin(u.heading) + (u.z - z) * Math.cos(u.heading));
    if (back > 0) u.speed = Math.max(0, u.speed - (back / TICK) * 0.8);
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
      const c = capsule(type, px, pz, heading);
      if (!air && (isBlocked(w, cellAt(px, pz)) || w.buildings.some((b) => pushFromBuilding(c, b)))) continue;
      if (others.every((o) => gapBetween(c, o).distance > 0.1)) return [px, pz];
    }
  }
  return [x, z];
}
