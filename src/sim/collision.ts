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

const parked = (u: Unit): boolean => u.order === 'idle' && !u.target;

/** Anteil, um den a ausweicht. Wer nur parkt, macht Fahrenden Platz, sonst weicht der Leichtere. */
function yieldShare(a: Unit, b: Unit): number {
  if (parked(a) !== parked(b)) return parked(a) ? 0.9 : 0.1;
  return massOf(b) / (massOf(a) + massOf(b));
}

export function resolveCollisions(w: World): void {
  const units = w.units.filter((u) => !u.dead);
  const before = units.map((u) => [u.x, u.z] as const);
  // Erst grob: Wer kann sich in diesem Schritt überhaupt berühren?
  const margin = 2 * PASSES * MAX_PUSH;
  const pairs: [Unit, Unit][] = [];
  const order = units.slice().sort((p, q) => p.x - q.x);
  for (let i = 0; i < order.length; i++) {
    const a = order[i]!;
    for (let j = i + 1; j < order.length; j++) {
      const b = order[j]!;
      if (b.x - a.x > 7 + margin) break;
      const reach = reachOf(a) + reachOf(b) + margin;
      if (b.x - a.x < reach && Math.abs(b.z - a.z) < reach && flies(a) === flies(b)) pairs.push([a, b]);
    }
  }
  const wrecks = wreckCapsules(w);
  const obstacles: { u: Unit; wrecks: Capsule[]; buildings: Building[] }[] = [];
  for (const u of units) {
    if (flies(u)) continue;
    const reach = reachOf(u) + margin;
    const nearWrecks = wrecks.filter((r) => Math.abs(r.x - u.x) < reach + 3 && Math.abs(r.z - u.z) < reach + 3);
    const nearBuildings = w.buildings.filter((b) => {
      const far = solidHalf(b) + reach;
      return !b.dead && b.id !== u.exit?.building && Math.abs(b.x - u.x) < far && Math.abs(b.z - u.z) < far;
    });
    if (nearWrecks.length || nearBuildings.length) obstacles.push({ u, wrecks: nearWrecks, buildings: nearBuildings });
  }

  for (let pass = 0; pass < PASSES; pass++) {
    let touching = false;
    for (const [a, b] of pairs) {
      const gap = gapBetween(capsuleOf(a), capsuleOf(b));
      if (gap.distance >= 0) continue;
      touching = true;
      // Leichte Einheiten weichen schweren aus.
      const share = yieldShare(a, b);
      const push = -gap.distance * 0.9;
      // Fahren zwei aufeinander zu, weicht jeder nach seiner rechten Seite aus. Sonst stünden sie Stirn an Stirn fest.
      const slip = a.order !== 'idle' && b.order !== 'idle' ? push * 0.5 : 0;
      move(w, a, -gap.nx * push * share - gap.nz * slip * share, -gap.nz * push * share + gap.nx * slip * share);
      move(w, b, gap.nx * push * (1 - share) + gap.nz * slip * (1 - share), gap.nz * push * (1 - share) - gap.nx * slip * (1 - share));
    }
    for (const o of obstacles) {
      for (const r of o.wrecks) {
        const gap = gapBetween(capsuleOf(o.u), r);
        if (gap.distance >= 0) continue;
        touching = true;
        move(w, o.u, gap.nx * gap.distance, gap.nz * gap.distance);
      }
      for (const b of o.buildings) {
        const push = pushFromBuilding(capsuleOf(o.u), b);
        if (!push) continue;
        touching = true;
        move(w, o.u, push[0], push[1]);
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
      const c = capsule(type, px, pz, heading);
      if (!air && (isBlocked(w, cellAt(px, pz)) || w.buildings.some((b) => pushFromBuilding(c, b)))) continue;
      if (others.every((o) => gapBetween(c, o).distance > 0.1)) return [px, pz];
    }
  }
  return [x, z];
}
