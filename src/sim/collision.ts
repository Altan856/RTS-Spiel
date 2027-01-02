/**
 * Abstand halten: Einheiten stehen nie ineinander, nicht in Wracks und nicht in Gebäuden.
 * Jedes Fahrzeug ist eine Kapsel in Fahrtrichtung: eine Strecke mit runden Enden.
 */
import { UNITS, type UnitType } from '../data/units';
import { CRASH, SQUEEZE, WRECKS } from '../data/rules';
import { CELL, cellAt, GRID, ROCK_CELLS, WORLD } from '../map/terrain';
import { isBlocked, onWater, walkAs } from './pathing';
import type { Building, Unit, World } from './types';
import { flies, type Layer, layerOf, shift, squeezes, swims } from './units';
import { allied, TICK } from './world';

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
    // Schiffe sinken, da bleibt nichts im Weg.
    if (UNITS[r.type].armor === 'ship') continue;
    // Noch in der Luft
    if (r.crash && r.age < (r.big ? CRASH.giant : CRASH.jet)) continue;
    // Ein Hubschrauberwrack ist so breit wie sein Rumpf, nicht wie der Rotor.
    if (UNITS[r.type].armor === 'air') list.push({ x: r.x, z: r.z, hx: Math.sin(r.heading) * 2.2, hz: Math.cos(r.heading) * 2.2, r: 1 });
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

/** Felszellen sind eckig, der sichtbare Fels ist runder. So weit darf ein Fahrzeug hineinragen. */
const ROCK_SLACK = 0.45;
/** Größter Schub je Schritt. */
const ROCK_PUSH = 0.03;

/** Schub weg von Felsen neben einem Fahrzeug, geprüft an Bug, Mitte und Heck. */
function pushFromRock(c: Capsule): [number, number] | null {
  const r = c.r - ROCK_SLACK;
  if (r <= 0) return null;
  let [px, pz] = [0, 0];
  for (const t of [-1, 0, 1]) {
    const x = c.x + c.hx * t;
    const z = c.z + c.hz * t;
    const [cx, cz] = [Math.floor(x / CELL), Math.floor(z / CELL)];
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const [gx, gz] = [cx + dx, cz + dz];
        if (gx < 0 || gz < 0 || gx >= GRID || gz >= GRID || !ROCK_CELLS[gz * GRID + gx]) continue;
        // Nächster Punkt der Zelle
        const nx = x - Math.max(gx * CELL, Math.min((gx + 1) * CELL, x));
        const nz = z - Math.max(gz * CELL, Math.min((gz + 1) * CELL, z));
        const d = Math.hypot(nx, nz);
        if (d >= r || d < 1e-4) continue;
        const k = (r - d) / d;
        if (Math.abs(nx * k) > Math.abs(px)) px = nx * k;
        if (Math.abs(nz * k) > Math.abs(pz)) pz = nz * k;
      }
    }
  }
  const length = Math.hypot(px, pz);
  if (!length) return null;
  // Sanft, damit es eher wie Gegenlenken wirkt und an Engstellen niemanden festhält
  const k = Math.min(ROCK_PUSH, length) / length;
  return [px * k, pz * k];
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
  layer: Layer;
  /** Wer wartet, wird nicht weggeschoben. */
  still: boolean;
  parked: boolean;
}

function bodyOf(u: Unit): Body {
  const { width, length } = u.def.body;
  return { u, c: capsuleOf(u), reach: length / 2, mass: width * length, air: flies(u), layer: layerOf(u), still: Math.abs(u.speed) < 0.4, parked: u.order === 'idle' && !u.target };
}

const limited = (d: number): number => Math.max(-MAX_PUSH, Math.min(MAX_PUSH, d));

function move(w: World, b: Body, dx: number, dz: number): void {
  const { u } = b;
  const { x, z } = u;
  walkAs(u.team);
  shift(w, u, limited(dx), limited(dz));
  walkAs(-1);
  b.c.x = u.x;
  b.c.z = u.z;
  // Wer nur wartet, soll nach dem Beiseitegehen nicht wieder zurückwollen.
  if (b.parked) {
    u.homeX += u.x - x;
    u.homeZ += u.z - z;
  }
}

/**
 * Anteil, um den a nachgibt, wenn sich zwei trotz Ausweichen berühren. Stehende Fahrzeuge bleiben stehen,
 * Soldaten springen Fahrzeugen aus dem Weg.
 */
function yieldShare(a: Body, b: Body): number {
  // Der Träger hat Vorfahrt vor seinen Begleitern
  if (a.u.escort?.ship === b.u.id) return 0.97;
  if (b.u.escort?.ship === a.u.id) return 0.03;
  const [ca, cb] = [Boolean(a.u.def.turnRate), Boolean(b.u.def.turnRate)];
  if (ca !== cb) return ca ? 0.04 : 0.96;
  if (a.u.squeezeFor <= 0 && b.u.squeezeFor <= 0 && a.still !== b.still) return a.still ? 0.04 : 0.96;
  return b.mass / (a.mass + b.mass);
}

export function resolveCollisions(w: World): void {
  // Fahrzeuge am Fallschirm schweben noch über allem
  const units = w.units.filter((u) => !u.dead && !u.flight && !(u.fall > 1 && u.def.turnRate));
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
      if (dx > 26 + margin) break;
      const reach = a.reach + b.reach + margin;
      // Über eigene Schützengräben geht es hinweg, sonst versperrt eine Grabenlinie den eigenen Panzern den Weg
      if ((a.u.dug || b.u.dug) && allied(w, a.u.team, b.u.team)) continue;
      if (dx < reach && Math.abs(b.u.z - a.u.z) < reach && a.layer === b.layer && !(a.u.exit && a.u.exit.building === b.u.exit?.building)) pairs.push([a, b]);
    }
  }
  const wrecks = wreckCapsules(w);
  const solid = [...w.buildings, ...w.houses];
  /** Schmalerer Umriss, solange sich das Fahrzeug durchzwängt. */
  const slim = (c: Capsule, less: number): Capsule => ({ ...c, r: Math.max(0.3, c.r - less) });
  const obstacles: { b: Body; wrecks: Capsule[]; buildings: Building[] }[] = [];
  for (const b of order) {
    if (b.air || b.layer === 'sea') continue;
    const { u } = b;
    const reach = b.reach + margin;
    const nearWrecks = wrecks.filter((r) => Math.abs(r.x - u.x) < reach + 3 && Math.abs(r.z - u.z) < reach + 3);
    const nearBuildings = solid.filter((o) => {
      const far = solidHalf(o) + reach;
      // Durch eigene Tore fährt man hindurch
      return !o.dead && o.id !== u.exit?.building && !(o.gate && allied(w, o.team, u.team)) && Math.abs(o.x - u.x) < far && Math.abs(o.z - u.z) < far;
    });
    if (nearWrecks.length || nearBuildings.length) obstacles.push({ b, wrecks: nearWrecks, buildings: nearBuildings });
  }

  for (let pass = 0; pass < PASSES; pass++) {
    let touching = false;
    for (const [a, b] of pairs) {
      if (a.u.team === b.u.team && !a.u.def.turnRate && !b.u.def.turnRate && (a.u.squeezeFor > 0 || b.u.squeezeFor > 0)) continue;
      // Eigene Schiffe, die sich aneinander vorbeischieben, halten einander nicht fest
      if (a.layer === 'sea' && a.u.team === b.u.team && (a.u.squeezeFor > 0 || b.u.squeezeFor > 0)) continue;
      if (!touches(a, b.c, a.reach + b.reach)) continue;
      touching = true;
      const { nx, nz } = gap;
      const share = yieldShare(a, b);
      // Wer sich durchzwängt, darf eigene Einheiten streifen.
      const slack = a.u.team === b.u.team && (squeezes(a.u) || squeezes(b.u)) ? SQUEEZE.units : 0;
      const push = Math.max(0, -gap.distance - slack) * 0.9;
      if (!push) continue;
      // Wer sich an einer Engstelle vorbeidrängt, rutscht seitlich am anderen entlang.
      const slip = a.u.squeezeFor > 0 || b.u.squeezeFor > 0 ? push * 0.6 : 0;
      move(w, a, (-nx * push - nz * slip) * share, (-nz * push + nx * slip) * share);
      move(w, b, (nx * push + nz * slip) * (1 - share), (nz * push - nx * slip) * (1 - share));
    }
    for (const o of obstacles) {
      for (const r of o.wrecks) {
        if (!touches(o.b, squeezes(o.b.u) ? slim(r, SQUEEZE.wrecks) : r, 12)) continue;
        touching = true;
        move(w, o.b, gap.nx * gap.distance, gap.nz * gap.distance);
      }
      for (const b of o.buildings) {
        const push = pushFromBuilding(squeezes(o.b.u) ? slim(o.b.c, SQUEEZE.buildings) : o.b.c, b);
        if (!push) continue;
        touching = true;
        move(w, o.b, push[0], push[1]);
      }
    }
    if (!touching) break;
  }
  for (const b of order) {
    if (b.layer !== 'land' || !b.u.def.turnRate || b.u.exit) continue;
    const push = squeezes(b.u) ? null : pushFromRock(b.c);
    if (push) move(w, b, push[0], push[1]);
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

/** Freie Stelle für eine neue Einheit, möglichst nah am gewünschten Ort. */
export function freeSpot(w: World, type: UnitType, x: number, z: number, heading = 0): [number, number] {
  return onWater(UNITS[type].armor === 'ship', () => searchSpot(w, type, x, z, heading));
}

function searchSpot(w: World, type: UnitType, x: number, z: number, heading = 0): [number, number] {
  const air = UNITS[type].armor === 'air';
  const others = w.units.filter((u) => !u.dead && !u.flight && flies(u) === air && swims(u) === (UNITS[type].armor === 'ship')).map(capsuleOf);
  if (!air) others.push(...wreckCapsules(w));
  for (let ring = 0; ring < 16; ring++) {
    const count = ring ? ring * 6 : 1;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + ring;
      const [px, pz] = [x + Math.cos(a) * ring * 1.6, z + Math.sin(a) * ring * 1.6];
      if (px < 3 || pz < 3 || px > WORLD - 3 || pz > WORLD - 3) continue;
      const c = capsuleAt(type, px, pz, heading);
      if (!air && (isBlocked(w, cellAt(px, pz)) || [...w.buildings, ...w.houses].some((b) => pushFromBuilding(c, b)))) continue;
      if (others.every((o) => gapBetween(c, o).distance > 0.1)) return [px, pz];
    }
  }
  return [x, z];
}
