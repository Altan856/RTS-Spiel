/**
 * Eigene Panzer, Jets und Hubschrauber für acht Länder. Die Formen folgen dem, was dort wirklich gebaut wird oder im Dienst steht:
 * Flügelgrundriss, Leitwerk, Lufteinläufe, Turmform, Kanzel. Alles frei nachgebaut, ohne echte Namen, Abzeichen oder Hersteller.
 */
import { jetSource, landingGear } from './aircraft.ts';
import { antenna, cannon, chassis, DARK, FORWARD, grille, hatch, rack, shell, sight, skirts, smoke, station, STEEL } from './armour.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import type { Decal, Livery } from './surface.ts';
import { SIDES, TURRET_AT } from './tank.ts';
import { lamp, number, vehicleSurface } from './vehicles.ts';

const { PI } = Math;
const along = { rot: FORWARD };
const GLASS = '#15211f';
type Side = 1 | -1;
type Ring = [z: number, y: number, rx: number, ry: number];
const twice = <T>(f: (s: Side) => T): T[] => SIDES.map((s) => f(s as Side));
const top = (part: string, at: P3, size: [number, number]): Decal => ({ part, at, normal: [0, 1, 0], up: [0, 0, 1], size, shape: 'streifen', color: 'team' });
const side = (part: string, s: number, at: P3, size: [number, number]): Decal => ({ part, at, normal: [s, 0, 0], up: [0, 1, 0], size, shape: 'streifen', color: 'team' });
const tube = (m: Mesh, rings: Ring[], segments: number, boxy: number, x = 0): Mesh => m.tube(rings.map(([z, y, rx, ry]) => [x, z, -y, rx, ry]), segments, { ...along, boxy });
const mirror = (points: P2[], s: number): P2[] => (s > 0 ? points : [...points].reverse()).map(([x, z]): P2 => [x * s, z]);

/* ---------- Jets ---------- */

/** Fläche aus vier Ecken: innen vorn, außen vorn, außen hinten, innen hinten. */
type Plan = [P2, P2, P2, P2] | P2[];
interface Fin { x: number; z: number; h: number; c: number; lean?: number; y?: number }
export interface Jet {
  /** Grundton, leer = Tarnmuster des Landes. */
  paint?: string;
  dark?: string;
  body: Ring[];
  boxy?: number;
  /** Heller Radarbug: Anfang, Halbmesser, Länge. */
  radome?: [number, number, number, number];
  canopy?: { z: [number, number]; y: number; r: number; seats?: 1 | 2 };
  wing: Plan;
  wingY?: [number, number];
  canard?: { plan: Plan; y: number };
  tail?: { plan: Plan; y: number };
  fins: Fin[];
  ventral?: Fin[];
  intake: 'seite' | 'bauch' | 'schulter' | 'keiner';
  engines: { x: number; y: number; z: number; r: number };
  /** Lasten unter den Flügeln: Ort und Art. */
  stores: [x: number, z: number, kind: 'rakete' | 'bombe' | 'tank'][];
  tips?: boolean;
  prop?: number;
  booms?: number;
  spine?: boolean;
  probe?: boolean;
}

function plate(m: Mesh, plan: Plan, s: number, y0: number, y1: number, h: number): void {
  const far = Math.max(...plan.map(([x]) => x));
  const near = Math.min(...plan.map(([x]) => x));
  const low = mirror(plan, -s).reverse().map(([x, z]): P2 => [-x, z]);
  const ring = s > 0 ? [...low].reverse() : low;
  // Umlaufsinn wie bei den übrigen Flächen: von oben gesehen gegen den Uhrzeiger
  const area = ring.reduce((a, [x, z], i) => a + x * ring[(i + 1) % ring.length]![1] - ring[(i + 1) % ring.length]![0] * z, 0);
  const use = area > 0 ? ring : [...ring].reverse();
  const lift = (x: number): number => y0 + ((Math.abs(x) - near) / Math.max(0.01, far - near)) * (y1 - y0);
  const thick = (x: number): number => h * (1 - 0.6 * ((Math.abs(x) - near) / Math.max(0.01, far - near)));
  m.loft(use, use.map(([x]) => lift(x)), use, use.map(([x]) => lift(x) + thick(x)), { bevel: 0.01 });
}

function nozzle(m: Mesh, x: number, y: number, z: number, r: number): void {
  m.use('metall', '#4b4640').cylinder(r * 1.05, r * 0.98, 0.36, 20, { at: [x, y, z + 0.34], rot: [-PI / 2, 0, 0], bevel: 0 });
  m.use('metall', '#2f2b29').cylinder(r * 0.98, r * 0.76, 0.36, 20, { at: [x, y, z], rot: [-PI / 2, 0, 0], bevel: 0 });
  for (let k = 0; k < 12; k++) m.use('metall', '#5e564c').box(0.03, 0.02, 0.34, { at: [x + Math.sin(k * 0.524) * r * 0.87, y + Math.cos(k * 0.524) * r * 0.87, z - 0.18], rot: [0.12 * Math.cos(k * 0.524), 0, -k * 0.524], bevel: 0 });
  m.use('licht', '#ff8a3a', 1, 1.4).cylinder(r * 0.6, r * 0.6, 0.02, 14, { at: [x, y, z - 0.33], rot: [-PI / 2, 0, 0], bevel: 0 }).set({ glow: 0 });
}

function load(m: Mesh, kind: 'rakete' | 'bombe' | 'tank', x: number, y: number, z: number): void {
  const [paint, r, l] = kind === 'rakete' ? ['#e2dfd2', 0.055, 1.05] as const : kind === 'bombe' ? ['#5b6048', 0.105, 0.8] as const : ['#a7adab', 0.16, 1.5] as const;
  const n = kind === 'bombe' ? [-0.115, 0.115] : [0];
  m.use('metall', DARK).box(0.05, 0.12, 0.45, { at: [x, y - 0.1, z], bevel: 0 });
  for (const d of n) {
    m.use('lack', paint).cylinder(r, r, l, 12, { at: [x + d, y - 0.1 - r, z - l / 2], ...along }).lathe([[r, 0], [r * 0.65, r * 1.6], [0, r * 2.9]], 12, { at: [x + d, y - 0.1 - r, z + l / 2], ...along });
    if (kind === 'bombe') m.use('lack', '#c9a23c').cylinder(r * 1.03, r * 1.03, 0.05, 12, { at: [x + d, y - 0.1 - r, z + l * 0.3], ...along, bevel: 0 });
    if (kind !== 'tank') for (let k = 0; k < 4; k++) m.use('metall', STEEL).box(0.018, r * 3, 0.17, { at: [x + d, y - 0.1 - r, z - l * 0.42], rot: [0, 0, (k * PI) / 2 + 0.785], bevel: 0 });
  }
}

export const jet = (o: Jet) => (livery: Livery, name: string): ModelSource => {
  const m = new Mesh();
  const paint = o.paint ?? 'H';
  const dark = o.dark ?? 'D';
  const [wy0, wy1] = o.wingY ?? [0.06, 0.06];
  m.use('lack', paint);
  tube(m, o.body, 18, o.boxy ?? 2.5);
  if (o.radome) {
    const [z, y, r, l] = o.radome;
    m.use('lack', '#d3d6cf').lathe([[r, 0], [r * 0.82, l * 0.35], [r * 0.45, l * 0.75], [0, l]], 16, { at: [0, y, z], ...along });
  }
  if (o.canopy) {
    const { z: [z0, z1], y, r, seats = 1 } = o.canopy;
    const l = z1 - z0;
    m.use('glas', '#26281b').tube([[0, z0, -y, r * 0.55, r * 0.3], [0, z0 + l * 0.3, -(y + r * 0.42), r, r], [0, z0 + l * 0.62, -(y + r * 0.3), r * 0.95, r * 0.95], [0, z1, -(y - r * 0.35), r * 0.35, r * 0.3]], 14, { ...along, boxy: 2.1 });
    for (const k of seats === 2 ? [0.34, 0.6] : [0.62]) m.use('lack', dark).box(r * 1.96, 0.02, 0.05, { at: [0, y + r * 0.55, z0 + l * k], bevel: 0 });
  }
  if (o.spine) tube(m.use('lack', dark), [[o.body[0]![0] + 0.6, 0.38, 0.1, 0.05], [-0.4, 0.46, 0.17, 0.12], [o.canopy ? o.canopy.z[0] + 0.15 : 0.6, 0.5, 0.15, 0.12]], 10, 2.3);
  for (const s of SIDES) {
    m.use('lack', paint);
    if (o.wing.length > 4) {
      // Geknickte Vorderkante: innen und außen je eine Fläche, sonst wäre der Umriss nicht konvex
      const [a, b, c, d, e] = o.wing as [P2, P2, P2, P2, P2];
      const share = (b[0] - e[0]) / (d[0] - e[0]);
      const back: P2 = [b[0], e[1] + (d[1] - e[1]) * share];
      const y = wy0 + ((b[0] - a[0]) / (c[0] - a[0])) * (wy1 - wy0);
      plate(m, [a, b, back, e], s, wy0, y, 0.11);
      plate(m, [b, c, d, back], s, y, wy1, 0.085);
    } else plate(m, o.wing, s, wy0, wy1, 0.1);
    if (o.canard) plate(m, o.canard.plan, s, o.canard.y, o.canard.y + 0.02, 0.055);
    if (o.tail) plate(m, o.tail.plan, s, o.tail.y, o.tail.y, 0.06);
    // Querruder als dunklere Streifen auf der Hinterkante
    const [tip, outer, inner] = o.wing.slice(-3) as [P2, P2, P2];
    for (const t of [0.35, 0.72]) {
      const [x, z] = [inner[0] + (outer[0] - inner[0]) * t, inner[1] + (outer[1] - inner[1]) * t];
      const y = wy0 + (wy1 - wy0) * t;
      m.use('lack', dark).box(Math.abs(outer[0] - inner[0]) * 0.3, 0.05, 0.16, { at: [s * x, y + 0.02, z + 0.06], rot: [0, s * Math.atan2(inner[1] - outer[1], outer[0] - inner[0]), 0], bevel: 0 });
    }
    if (o.intake === 'seite') {
      m.use('lack', dark).box(0.26, 0.44, 1.9, { at: [s * 0.45, -0.14, 0.0], top: [0.82, 0.96], bevel: 0.06 });
      m.use('metall', '#0c0d0e').box(0.2, 0.36, 0.03, { at: [s * 0.46, -0.1, 0.96], rot: [0, -s * 0.25, 0], bevel: 0 });
    } else if (o.intake === 'schulter') {
      m.use('lack', paint, 0.95).loft(mirror([[0.28, -1.5], [0.28, 1.0], [0.6, 0.72], [0.62, -1.5]], s), -0.24, mirror([[0.2, -1.5], [0.24, 0.72], [0.52, 0.5], [0.56, -1.5]], s), 0.2, { bevel: 0.04 });
      m.use('metall', '#0c0d0e').box(0.28, 0.3, 0.03, { at: [s * 0.43, -0.18, 0.86], rot: [-0.3, -s * 0.65, 0], bevel: 0 });
    }
    m.use('licht', s > 0 ? '#42e07a' : '#ff4030', 1, 1).box(0.05, 0.05, 0.13, { at: [s * (Math.max(...o.wing.map(([x]) => x)) - 0.01), wy1 + 0.02, tip[1] - 0.2], bevel: 0 }).set({ glow: 0 });
    for (const [x, z, kind] of o.stores) load(m, kind, s * x, wy0 + (wy1 - wy0) * (x / 2.35), z);
    if (o.tips) load(m, 'rakete', s * Math.max(...o.wing.map(([x]) => x)), wy1 + 0.19, tip[1] - 0.2);
    if (o.booms) m.use('lack', paint).cylinder(0.1, 0.06, 2.6, 12, { at: [s * o.booms, wy0 + 0.05, -2.9], ...along });
  }
  if (o.intake === 'bauch') {
    m.use('lack', dark).box(0.62, 0.32, 1.9, { at: [0, -0.52, -0.1], top: [1.1, 1.05], bevel: 0.09 });
    m.use('metall', '#0c0d0e').box(0.5, 0.22, 0.03, { at: [0, -0.47, 0.86], bevel: 0 });
  }
  for (const f of [...o.fins, ...(o.ventral ?? []).map((v) => ({ ...v, h: -v.h }))]) for (const s of f.x ? SIDES : [1]) {
    const down = f.h < 0;
    const h = Math.abs(f.h);
    m.use('lack', paint).group({ at: [s * f.x, f.y ?? (down ? -0.1 : 0.16), f.z], rot: [0, 0, (down ? PI : 0) - s * (f.lean ?? 0) * (down ? -1 : 1)] }, () => {
      m.box(0.065, h, f.c, { top: [0.65, 0.5], shift: [0, -f.c * 0.38], bevel: 0.015 });
      if (!down) m.use('lack', dark).box(0.07, h * 0.75, f.c * 0.2, { at: [0, 0.06, -f.c * 0.48], rot: [-0.3, 0, 0], bevel: 0 });
    });
  }
  const { x, y, z, r } = o.engines;
  const nozzles: P3[] = [];
  const prop = new Mesh();
  if (o.prop) {
    // Eigenes Teil, damit er sich im Spiel dreht
    const pusher = z < 0;
    prop.use('metall', '#3b4042').lathe([[0.15, 0], [0.12, 0.14], [0, 0.3]], 14, { rot: [pusher ? -PI / 2 : PI / 2, 0, 0] });
    for (let k = 0; k < 5; k++) prop.group({ at: [0, 0, pusher ? -0.1 : 0.1], rot: [0, 0, (k * PI * 2) / 5] }, () => {
      prop.use('metall', '#26292b').box(0.13, o.prop!, 0.035, { rot: [0, 0.4, 0], top: [0.7, 1], bevel: 0 }).use('lack', '#d9b23a').box(0.095, 0.09, 0.04, { at: [0, o.prop! - 0.08, 0], rot: [0, 0.4, 0], bevel: 0 });
    });
    for (const s of SIDES) m.use('metall', '#4d4038').cylinder(0.07, 0.07, 0.4, 10, { at: [s * 0.3, y + 0.02, z - (pusher ? -0.7 : 0.9)], rot: [-PI / 2, 0, s * 0.35] });
    nozzles.push([0.35, y, z - 0.9]);
  } else for (const s of x ? SIDES : [1]) {
    nozzle(m, s * x, y, z, r);
    nozzles.push([s * x, y, z - 0.35]);
  }
  if (o.probe) m.use('metall', STEEL).rod([0.2, 0.22, 1.7], [0.24, 0.34, 2.45], 0.022, 6);
  const span = Math.max(...o.wing.map(([px]) => px));
  const mid = o.wing[0]![1] * 0.35 + o.wing.at(-2)![1] * 0.65;
  const f = o.fins[0]!;
  const source = jetSource(name, m, landingGear(1.6, -0.6, 0.6, 0.78), [
    ...twice((s) => top('hull', [s * span * 0.7, wy1 + 0.09, mid], [0.24, 0.9])),
    ...twice((s) => side('hull', s, [s * (f.x + 0.04), 0.16 + f.h * 0.72, f.z - f.c * 0.28], [0.55, 0.2])),
    ...twice((s) => number('hull', s, [s * 0.34, 0.16, 1.2], '21')),
  ], nozzles, livery);
  if (!o.prop) return source;
  const at: P3 = [0, y, z];
  return { ...source, parts: [...source.parts, { name: 'rotor', mesh: prop, at }], surface: { ...source.surface, place: { ...source.surface.place, rotor: at }, alone: [...(source.surface.alone ?? []), 'rotor'] } };
};

const JETS: Record<string, { sperber: Jet; habicht: Jet }> = {
  // Kantiger Tarnkappenjäger mit schrägen Leitwerken; der Bomber ist unbemannt, mit Entenflügeln und ohne Kanzel
  tuerkei: {
    sperber: {
      paint: '#8c979c', dark: '#69757b', boxy: 3.4, body: [[-2.2, 0.06, 0.52, 0.2], [-1.0, 0.08, 0.58, 0.28], [0.2, 0.08, 0.5, 0.32], [1.2, 0.06, 0.36, 0.28], [2.1, 0.0, 0.24, 0.19], [2.8, -0.06, 0.1, 0.08], [3.05, -0.08, 0.01, 0.01]],
      canopy: { z: [0.7, 2.1], y: 0.24, r: 0.23 }, wing: [[0.35, 0.95], [2.3, -0.75], [2.15, -1.35], [0.45, -1.35]], tail: { plan: [[0.55, -1.6], [1.45, -2.2], [1.35, -2.75], [0.55, -2.55]], y: 0.04 },
      fins: [{ x: 0.62, z: -1.75, h: 0.95, c: 0.95, lean: 0.5 }], intake: 'schulter', engines: { x: 0.29, y: 0.05, z: -2.35, r: 0.24 }, stores: [], spine: false,
    },
    habicht: {
      paint: '#9aa3a6', dark: '#5e686c', boxy: 2.7, body: [[-2.0, 0.08, 0.36, 0.22], [-0.8, 0.12, 0.46, 0.34], [0.4, 0.12, 0.42, 0.34], [1.3, 0.08, 0.32, 0.27], [2.1, -0.01, 0.2, 0.16], [2.6, -0.06, 0.09, 0.08]], radome: [2.5, -0.05, 0.11, 0.55],
      canopy: { z: [0.7, 2.05], y: 0.24, r: 0.21 }, probe: true,
      wing: [[0.35, 0.35], [2.3, -1.0], [2.25, -1.5], [0.4, -1.55]], canard: { plan: [[0.3, 1.55], [1.05, 1.1], [1.0, 0.85], [0.32, 0.95]], y: 0.1 }, fins: [{ x: 0.42, z: -1.7, h: 0.95, c: 0.85, lean: 0.42 }],
      intake: 'seite', engines: { x: 0, y: 0.08, z: -2.25, r: 0.27 }, stores: [[0.95, -0.55, 'bombe'], [1.5, -0.85, 'bombe']],
    },
  },
  // Entenflügel und Delta, Einlauf unter dem Bauch; der Bomber mit hohem Leitwerk und zwei Sitzen
  europa: {
    sperber: {
      paint: '#9ba6aa', dark: '#7b878c', body: [[-2.3, 0.08, 0.46, 0.24], [-1.0, 0.08, 0.46, 0.34], [0.4, 0.08, 0.36, 0.36], [1.4, 0.08, 0.27, 0.29], [2.2, 0.02, 0.2, 0.2], [2.7, -0.04, 0.13, 0.13]], radome: [2.65, -0.04, 0.14, 0.5],
      canopy: { z: [0.75, 2.05], y: 0.3, r: 0.21 }, wing: [[0.3, 0.55], [2.3, -1.6], [2.3, -1.95], [0.4, -1.95]], canard: { plan: [[0.2, 2.0], [1.0, 1.5], [1.0, 1.25], [0.2, 1.45]], y: 0.1 },
      fins: [{ x: 0, z: -1.65, h: 1.25, c: 1.25 }], intake: 'bauch', engines: { x: 0.23, y: 0.06, z: -2.5, r: 0.22 }, stores: [[0.95, -0.75, 'rakete'], [1.55, -1.2, 'rakete']], tips: true, spine: true,
    },
    habicht: {
      body: [[-2.4, 0.1, 0.48, 0.28], [-1.0, 0.14, 0.52, 0.4], [0.4, 0.14, 0.46, 0.42], [1.5, 0.08, 0.32, 0.33], [2.3, 0.0, 0.22, 0.22], [2.7, -0.04, 0.14, 0.14]], radome: [2.65, -0.04, 0.15, 0.55],
      canopy: { z: [0.55, 2.15], y: 0.36, r: 0.22, seats: 2 }, wing: [[0.45, 0.35], [2.35, -0.75], [2.3, -1.15], [0.5, -0.95]], wingY: [0.34, 0.24], tail: { plan: [[0.45, -1.85], [1.35, -2.45], [1.35, -2.85], [0.45, -2.75]], y: 0.12 },
      fins: [{ x: 0, z: -1.7, h: 1.45, c: 1.45 }], intake: 'seite', engines: { x: 0.24, y: 0.08, z: -2.6, r: 0.23 }, stores: [[0.85, -0.3, 'bombe'], [1.4, -0.6, 'bombe'], [1.95, -0.85, 'tank']], spine: true,
    },
  },
  // Reiner Delta mit Halbkegel-Einläufen; der Bomber groß und zweistrahlig mit zwei steilen Leitwerken
  arabien: {
    sperber: {
      paint: '#cbb68a', dark: '#a08a5c', body: [[-2.3, 0.06, 0.3, 0.28], [-1.0, 0.08, 0.34, 0.34], [0.5, 0.08, 0.32, 0.34], [1.5, 0.06, 0.25, 0.27], [2.3, 0.0, 0.17, 0.18], [2.7, -0.03, 0.12, 0.12]], radome: [2.65, -0.03, 0.125, 0.6],
      canopy: { z: [0.9, 2.1], y: 0.28, r: 0.19 }, wing: [[0.3, 0.75], [2.3, -1.75], [2.25, -1.95], [0.35, -1.95]], wingY: [-0.06, -0.06], fins: [{ x: 0, z: -1.6, h: 1.25, c: 1.35 }], intake: 'seite',
      engines: { x: 0, y: 0.06, z: -2.5, r: 0.27 }, stores: [[0.9, -0.9, 'rakete'], [1.5, -1.35, 'rakete']], spine: true, probe: true,
    },
    habicht: {
      paint: '#8c8876', dark: '#6b6859', boxy: 2.8, body: [[-2.3, 0.1, 0.5, 0.24], [-0.8, 0.12, 0.52, 0.34], [0.5, 0.14, 0.42, 0.38], [1.5, 0.1, 0.3, 0.32], [2.3, 0.02, 0.21, 0.22], [2.7, -0.03, 0.14, 0.14]], radome: [2.65, -0.03, 0.15, 0.5],
      canopy: { z: [0.55, 2.2], y: 0.34, r: 0.23, seats: 2 }, wing: [[0.45, 0.65], [2.35, -0.75], [2.2, -1.25], [0.5, -1.2]], wingY: [0.26, 0.24], tail: { plan: [[0.7, -1.95], [1.7, -2.55], [1.65, -2.95], [0.7, -2.75]], y: 0.1 },
      fins: [{ x: 0.68, z: -1.95, h: 1.2, c: 0.95 }], intake: 'seite', engines: { x: 0.28, y: 0.06, z: -2.6, r: 0.25 }, stores: [[0.95, -0.2, 'bombe'], [1.5, -0.5, 'bombe'], [0.0, 0.0, 'tank']],
    },
  },
  // Kleiner geknickter Delta; der Bomber schwer, zweistrahlig, mit Entenflügeln und zwei Leitwerken
  indien: {
    sperber: {
      paint: '#97a2a4', dark: '#748084', body: [[-2.2, 0.06, 0.28, 0.27], [-0.8, 0.08, 0.34, 0.34], [0.5, 0.1, 0.32, 0.36], [1.4, 0.06, 0.25, 0.28], [2.1, 0.0, 0.18, 0.18], [2.5, -0.04, 0.12, 0.12]], radome: [2.45, -0.04, 0.125, 0.5],
      canopy: { z: [0.7, 1.95], y: 0.32, r: 0.2 }, wing: [[0.28, 1.0], [1.1, 0.25], [2.25, -1.5], [2.25, -1.75], [0.35, -1.8]], wingY: [0.18, 0.12], fins: [{ x: 0, z: -1.45, h: 1.2, c: 1.25 }], intake: 'seite',
      engines: { x: 0, y: 0.06, z: -2.4, r: 0.26 }, stores: [[0.9, -0.55, 'rakete'], [1.4, -0.95, 'rakete']], spine: true,
    },
    habicht: {
      paint: '#8f9ba0', dark: '#5f6d74', body: [[-2.0, 0.14, 0.38, 0.18], [-0.8, 0.16, 0.44, 0.28], [0.5, 0.2, 0.38, 0.36], [1.5, 0.18, 0.3, 0.32], [2.3, 0.06, 0.22, 0.22], [2.75, -0.02, 0.14, 0.14]], radome: [2.7, -0.02, 0.15, 0.5],
      canopy: { z: [0.6, 2.2], y: 0.42, r: 0.23, seats: 2 }, wing: [[0.35, 1.0], [0.95, 0.2], [2.35, -0.95], [2.35, -1.4], [0.6, -1.4]], wingY: [0.14, 0.14], canard: { plan: [[0.35, 1.5], [1.05, 1.0], [1.05, 0.75], [0.4, 0.9]], y: 0.16 },
      tail: { plan: [[0.75, -1.95], [1.65, -2.45], [1.65, -2.8], [0.75, -2.7]], y: 0.08 }, fins: [{ x: 0.74, z: -1.9, h: 1.15, c: 0.95 }], intake: 'schulter', engines: { x: 0.45, y: 0.0, z: -2.6, r: 0.25 },
      stores: [[1.0, -0.3, 'bombe'], [1.5, -0.6, 'bombe'], [0, 0.1, 'bombe']], spine: true,
    },
  },
  // Kleiner einstrahliger Jäger mit Flügelwurzeln und Raketen an den Spitzen; der Bomber mit Entenflügeln und Bauch-Einlauf
  pakistan: {
    sperber: {
      paint: '#a3a99b', dark: '#7b816f', body: [[-2.3, 0.06, 0.27, 0.27], [-0.8, 0.08, 0.33, 0.33], [0.6, 0.1, 0.32, 0.35], [1.5, 0.06, 0.25, 0.27], [2.2, 0.0, 0.17, 0.17], [2.55, -0.03, 0.12, 0.12]], radome: [2.5, -0.03, 0.125, 0.5],
      canopy: { z: [0.75, 1.95], y: 0.32, r: 0.2 }, wing: [[0.28, 1.25], [0.62, 0.45], [2.15, -0.7], [2.15, -1.05], [0.35, -1.0]], wingY: [0.14, 0.1], tail: { plan: [[0.3, -1.85], [1.15, -2.35], [1.15, -2.65], [0.3, -2.55]], y: 0.04 },
      fins: [{ x: 0, z: -1.7, h: 1.15, c: 1.1 }], ventral: [{ x: 0.2, z: -1.9, h: 0.34, c: 0.6, lean: 0.35 }], intake: 'seite', engines: { x: 0, y: 0.06, z: -2.5, r: 0.26 }, stores: [[0.95, -0.35, 'rakete'], [1.5, -0.6, 'rakete']], tips: true,
    },
    habicht: {
      body: [[-2.4, 0.08, 0.32, 0.3], [-0.8, 0.1, 0.4, 0.38], [0.6, 0.1, 0.36, 0.38], [1.5, 0.08, 0.28, 0.3], [2.3, 0.0, 0.18, 0.18], [2.7, -0.04, 0.12, 0.12]], radome: [2.65, -0.04, 0.125, 0.55],
      canopy: { z: [0.55, 2.05], y: 0.36, r: 0.21, seats: 2 }, wing: [[0.32, 0.45], [2.3, -1.3], [2.2, -1.8], [0.4, -1.75]], wingY: [0.02, 0.0], canard: { plan: [[0.28, 1.7], [1.1, 1.1], [1.1, 0.85], [0.28, 1.0]], y: 0.16 },
      fins: [{ x: 0, z: -1.75, h: 1.35, c: 1.35 }], ventral: [{ x: 0.26, z: -1.9, h: 0.36, c: 0.6, lean: 0.3 }], intake: 'bauch', engines: { x: 0, y: 0.08, z: -2.6, r: 0.29 }, stores: [[0.85, -0.5, 'bombe'], [1.4, -0.9, 'bombe']], spine: true,
    },
  },
  // Breite Flügel in Seeblau mit Bauch-Einlauf; der Bomber ist ein runder Tarnkappenjet mit einem Triebwerk
  japan: {
    sperber: {
      paint: '#4f7488', dark: '#36566a', body: [[-2.3, 0.08, 0.3, 0.29], [-0.8, 0.1, 0.38, 0.34], [0.6, 0.1, 0.34, 0.34], [1.5, 0.08, 0.26, 0.27], [2.3, 0.02, 0.17, 0.17], [2.65, 0.0, 0.12, 0.12]], radome: [2.6, 0.0, 0.125, 0.55],
      canopy: { z: [0.6, 2.05], y: 0.3, r: 0.22 }, wing: [[0.3, 1.3], [0.6, 0.55], [2.35, -0.8], [2.35, -1.2], [0.4, -1.25]], wingY: [0.1, 0.1], tail: { plan: [[0.32, -1.8], [1.25, -2.35], [1.25, -2.65], [0.32, -2.55]], y: 0.04 },
      fins: [{ x: 0, z: -1.7, h: 1.25, c: 1.15 }], ventral: [{ x: 0.22, z: -1.7, h: 0.34, c: 0.55, lean: 0.3 }], intake: 'bauch', engines: { x: 0, y: 0.08, z: -2.5, r: 0.28 }, stores: [[1.0, -0.3, 'rakete'], [1.6, -0.65, 'rakete']], tips: true,
    },
    habicht: {
      paint: '#7e888d', dark: '#626c71', boxy: 2.9, body: [[-2.1, 0.08, 0.38, 0.28], [-0.9, 0.12, 0.58, 0.36], [0.3, 0.12, 0.56, 0.38], [1.3, 0.08, 0.4, 0.3], [2.1, 0.02, 0.26, 0.2], [2.75, -0.04, 0.09, 0.07], [2.95, -0.05, 0.01, 0.01]],
      canopy: { z: [0.75, 2.05], y: 0.28, r: 0.24 }, wing: [[0.45, 0.75], [2.3, -0.7], [2.25, -1.15], [0.5, -1.35]], wingY: [0.12, 0.12], tail: { plan: [[0.55, -1.75], [1.6, -2.4], [1.55, -2.8], [0.55, -2.65]], y: 0.06 },
      fins: [{ x: 0.6, z: -1.65, h: 0.95, c: 0.9, lean: 0.42 }], intake: 'schulter', engines: { x: 0, y: 0.08, z: -2.4, r: 0.31 }, stores: [[1.05, -0.35, 'bombe'], [1.6, -0.65, 'bombe']],
    },
  },
  // Delta mit kleinen Entenflügeln an den Einläufen; der Bomber ein Doppelrumpf-Flugzeug mit Druckpropeller
  afrika: {
    sperber: {
      paint: '#a99a72', dark: '#7b6c45', body: [[-2.3, 0.06, 0.28, 0.27], [-0.8, 0.08, 0.33, 0.33], [0.6, 0.08, 0.3, 0.32], [1.6, 0.04, 0.22, 0.24], [2.4, -0.06, 0.14, 0.14], [2.75, -0.1, 0.1, 0.1]], radome: [2.7, -0.1, 0.105, 0.6],
      canopy: { z: [0.85, 2.05], y: 0.27, r: 0.19 }, wing: [[0.3, 0.55], [2.25, -1.65], [2.2, -1.9], [0.35, -1.9]], wingY: [-0.08, -0.08], canard: { plan: [[0.5, 1.0], [1.05, 0.62], [1.05, 0.45], [0.5, 0.6]], y: 0.2 },
      fins: [{ x: 0, z: -1.6, h: 1.2, c: 1.3 }], intake: 'seite', engines: { x: 0, y: 0.06, z: -2.5, r: 0.26 }, stores: [[0.9, -0.95, 'rakete'], [1.45, -1.35, 'rakete']], spine: true,
    },
    habicht: {
      boxy: 2.6, body: [[-1.1, 0.12, 0.2, 0.2], [-0.4, 0.12, 0.36, 0.36], [0.8, 0.08, 0.36, 0.38], [1.7, 0.0, 0.3, 0.3], [2.4, -0.1, 0.18, 0.18], [2.75, -0.14, 0.02, 0.02]],
      canopy: { z: [0.1, 1.95], y: 0.36, r: 0.26, seats: 2 }, wing: [[0.3, 0.35], [2.35, 0.2], [2.35, -0.35], [0.35, -0.55]], wingY: [0.36, 0.36], tail: { plan: [[0, -2.35], [0.85, -2.35], [0.85, -2.8], [0, -2.8]], y: 1.12 },
      fins: [{ x: 0.8, z: -2.45, h: 1.0, c: 0.75, y: 0.3 }], intake: 'keiner', engines: { x: 0, y: 0.12, z: -1.15, r: 0.2 }, prop: 0.62, booms: 0.8, stores: [[0.6, -0.05, 'bombe'], [1.25, -0.05, 'bombe'], [1.8, -0.05, 'rakete']],
    },
  },
  // Wendiger Deltajäger mit Entenflügeln; der Bomber ein Propellerflugzeug mit Haifischnase
  suedamerika: {
    sperber: {
      paint: '#7f8d86', dark: '#57665d', body: [[-2.3, 0.06, 0.27, 0.26], [-0.8, 0.08, 0.33, 0.33], [0.6, 0.08, 0.3, 0.33], [1.6, 0.05, 0.23, 0.25], [2.4, -0.02, 0.15, 0.15], [2.7, -0.05, 0.11, 0.11]], radome: [2.65, -0.05, 0.115, 0.5],
      canopy: { z: [0.9, 2.1], y: 0.28, r: 0.2 }, wing: [[0.32, 0.2], [2.2, -1.4], [2.2, -1.75], [0.35, -1.75]], wingY: [0.02, 0.02], canard: { plan: [[0.42, 1.25], [1.25, 0.75], [1.25, 0.45], [0.42, 0.6]], y: 0.2 },
      fins: [{ x: 0, z: -1.6, h: 1.15, c: 1.2 }], intake: 'seite', engines: { x: 0, y: 0.06, z: -2.5, r: 0.26 }, stores: [[0.85, -0.7, 'rakete'], [1.4, -1.05, 'rakete']], tips: true,
    },
    habicht: {
      boxy: 2.2, body: [[-3.0, 0.2, 0.07, 0.1], [-1.8, 0.16, 0.18, 0.24], [-0.4, 0.12, 0.29, 0.36], [0.9, 0.06, 0.29, 0.34], [1.7, 0.02, 0.24, 0.26], [2.3, 0.0, 0.17, 0.17]],
      canopy: { z: [-0.75, 1.15], y: 0.4, r: 0.23, seats: 2 }, wing: [[0.2, 0.55], [2.35, 0.25], [2.35, -0.2], [0.25, -0.55]], wingY: [-0.12, 0.06], tail: { plan: [[0.05, -2.35], [1.05, -2.5], [1.05, -2.8], [0.05, -2.95]], y: 0.24 },
      fins: [{ x: 0, z: -2.4, h: 1.0, c: 0.95, y: 0.24 }], intake: 'keiner', engines: { x: 0, y: 0, z: 2.3, r: 0.16 }, prop: 0.78, stores: [[0.75, 0.05, 'bombe'], [1.35, 0.05, 'bombe'], [1.9, 0.0, 'rakete']],
    },
  },
};

/** Sturzdrohne vom Träger: kleiner Deltaflügler mit Suchkopf in der Nase, ohne Kanzel. */
export const DIVE_DRONE: Jet = {
  paint: '#8b979c', dark: '#4e5a60', body: [[-2.1, 0.02, 0.24, 0.22], [-0.8, 0.02, 0.34, 0.32], [0.8, 0.02, 0.33, 0.32], [1.7, 0.0, 0.24, 0.24], [2.15, 0, 0.15, 0.15]], radome: [2.1, 0, 0.155, 0.32],
  wing: [[0.3, 0.9], [2.2, -1.35], [2.2, -1.75], [0.32, -1.7]], wingY: [-0.02, 0.02], fins: [{ x: 1.9, z: -1.55, h: 0.7, c: 0.7, lean: 0.1, y: 0.02 }], intake: 'bauch', engines: { x: 0, y: 0.02, z: -2.2, r: 0.2 }, stores: [], spine: true,
};

/* ---------- Hubschrauber ---------- */

export interface Heli {
  paint?: string;
  /** Halbe Breite und Höhe des Rumpfs. */
  w: number;
  h: number;
  boxy: number;
  nose: number;
  /** Sitze hintereinander oder nebeneinander. */
  seats: 'tandem' | 'breit';
  /** Triebwerke: hoch über dem Rumpf oder seitlich als dicke Gondeln. */
  engines: 'dach' | 'seite' | 'schulter';
  wing: number;
  blades: number;
  tail: 'rotor' | 'ring' | 'v';
  gear: 'raeder' | 'kufen';
  mast?: 'kugel' | 'auge';
  gun: 'kinn' | 'nase';
  /** Behälter je Seite von innen nach außen. */
  pods: ('rohr' | 'lenk' | 'tank')[];
}

function podOf(m: Mesh, kind: 'rohr' | 'lenk' | 'tank', x: number, y: number, z: number): void {
  if (kind === 'rohr') {
    m.use('lack', '#59614a').cylinder(0.23, 0.23, 1.25, 16, { at: [x, y - 0.24, z - 0.65], ...along });
    m.use('metall', DARK).cylinder(0.2, 0.2, 0.02, 16, { at: [x, y - 0.24, z + 0.6], ...along, bevel: 0 });
    for (let k = 0; k < 7; k++) m.use('metall', '#0e0e0e').cylinder(0.042, 0.042, 0.012, 7, { at: [x + (k ? Math.sin(k * 1.047) * 0.13 : 0), y - 0.24 + (k ? Math.cos(k * 1.047) * 0.13 : 0), z + 0.62], ...along, bevel: 0 });
  } else if (kind === 'lenk') {
    m.use('metall', DARK).box(0.34, 0.05, 0.7, { at: [x, y - 0.12, z], bevel: 0 });
    for (const dx of [-0.13, 0.13]) for (const dy of [-0.2, -0.42]) {
      m.use('lack', '#d3d0c3').cylinder(0.075, 0.075, 1.05, 10, { at: [x + dx, y + dy, z - 0.55], ...along }).lathe([[0.075, 0], [0.05, 0.1], [0, 0.15]], 10, { at: [x + dx, y + dy, z + 0.5], ...along });
      m.use('lack', '#c9402e').cylinder(0.078, 0.078, 0.05, 10, { at: [x + dx, y + dy, z + 0.3], ...along, bevel: 0 });
    }
  } else m.use('lack', '#8a8f84').cylinder(0.2, 0.2, 1.1, 14, { at: [x, y - 0.24, z - 0.7], ...along }).lathe([[0.2, 0], [0.13, 0.2], [0, 0.32]], 14, { at: [x, y - 0.24, z + 0.4], ...along });
}

export const heli = (o: Heli, heavy = false) => (livery: Livery, name: string): ModelSource => {
  const m = new Mesh();
  const k = heavy ? 1.16 : 1;
  const paint = o.paint ?? 'H';
  const { w, h } = o;
  const draw = (): Mesh => {
    m.use('lack', paint);
    // Rumpf: schlanker Heckträger, bauchige Mitte, Nase
    tube(m, [[-4.5, 0.92, 0.09, 0.13], [-3.1, 0.8, 0.16, 0.21], [-1.9, 0.66, w * 0.62, h * 0.62], [-0.9, 0.52, w, h * 0.92], [0.7, 0.44, w, h], [1.7, 0.28, w * 0.86, h * 0.8], [2.4, 0.12, w * 0.62, h * 0.56], [2.4 + o.nose, 0.02, w * 0.2, h * 0.2]], 16, o.boxy);
    if (o.seats === 'tandem') {
      const c = w * 0.66;
      m.use('glas', GLASS).loft([[-c, 0.1], [c, 0.1], [c * 0.95, 1.1], [-c * 0.95, 1.1]], 0.44 + h * 0.8, [[-c * 0.62, 0.3], [c * 0.62, 0.3], [c * 0.6, 0.85], [-c * 0.6, 0.85]], 0.44 + h * 0.8 + 0.5, { bevel: 0.03 });
      m.loft([[-c * 0.95, 1.12], [c * 0.95, 1.12], [c * 0.72, 2.2], [-c * 0.72, 2.2]], [0.66, 0.66, 0.42, 0.42], [[-c * 0.6, 1.2], [c * 0.6, 1.2], [c * 0.5, 1.75], [-c * 0.5, 1.75]], [1.16, 1.16, 0.98, 0.98], { bevel: 0.03 });
      for (const s of SIDES) m.use('lack', 'D').rod([s * c * 0.95, 0.44 + h * 0.8, 1.1], [s * c * 0.6, 0.94 + h * 0.8, 0.85], 0.026, 5).rod([s * c * 0.94, 0.68, 1.14], [s * c * 0.6, 1.17, 1.2], 0.026, 5).rod([s * c * 0.72, 0.44, 2.2], [s * c * 0.5, 0.98, 1.75], 0.026, 5);
    } else {
      m.use('glas', GLASS);
      tube(m, [[0.55, 0.9, w * 0.8, h * 0.42], [1.2, 0.86, w * 0.88, h * 0.52], [1.9, 0.58, w * 0.76, h * 0.55], [2.4, 0.3, w * 0.45, h * 0.4]], 14, 2.7);
      m.use('lack', 'D').box(0.05, 0.03, 1.4, { at: [0, 0.98, 1.7], rot: [0.5, 0, 0], bevel: 0 }).box(w * 1.66, 0.03, 0.06, { at: [0, 0.86 + h * 0.5, 1.1], bevel: 0 });
      for (const s of SIDES) m.use('metall', '#101213').box(0.03, h * 1.1, 0.95, { at: [s * (w + 0.005), 0.44 - h * 0.5, 0.0], bevel: 0 });
    }
    const roof = 0.46 + h * 0.86;
    for (const s of SIDES) {
      // Triebwerke
      const [ex, ey, r] = o.engines === 'dach' ? [0.27, roof + 0.16, 0.2] : o.engines === 'schulter' ? [w * 0.95, roof + 0.08, 0.27] : [w + 0.2, 0.74, 0.29];
      m.use('lack', o.engines === 'seite' ? paint : 'D');
      tube(m, [[-1.55, ey - 0.02, r * 0.7, r * 0.75], [-1.05, ey, r, r], [0.05, ey, r, r], [0.45, ey - 0.02, r * 0.75, r * 0.78]], 14, 2.4, s * ex);
      m.use('metall', '#0f1110').lathe([[r * 0.72, 0], [r * 0.45, 0.1], [0, 0.15]], 14, { at: [s * ex, ey - 0.02, 0.43], ...along });
      m.use('metall', '#4d4038').cylinder(r * 0.7, r * 0.58, 0.4, 12, { at: [s * (ex + 0.05), ey + 0.02, -1.45], rot: [-PI / 2, 0, s * 0.45] });
      // Stummelflügel mit Waffen
      const wing = o.wing * (heavy ? 1.15 : 1);
      m.use('lack', paint).box(wing, 0.11, 0.7, { at: [s * (w + wing / 2 - 0.1), 0.4, -0.35], rot: [0, 0, -s * 0.05], top: [0.98, 0.76], bevel: 0.03 });
      o.pods.forEach((kind, i) => {
        const x = w + 0.28 + ((wing - 0.42) * (i + 0.35)) / o.pods.length;
        m.use('metall', DARK).box(0.07, 0.16, 0.45, { at: [s * x, 0.28, -0.35], bevel: 0 });
        podOf(m, kind, s * x, 0.36, -0.3);
      });
      if (heavy) for (const y of [0.34, 0.54]) m.use('lack', '#e2dfd2').cylinder(0.055, 0.055, 0.95, 9, { at: [s * (w + wing + 0.02), y, -0.8], ...along }).lathe([[0.055, 0], [0.03, 0.08], [0, 0.14]], 9, { at: [s * (w + wing + 0.02), y, 0.15], ...along });
      if (o.gear === 'kufen') {
        m.use('metall', '#33372f').rod([s * 0.62, -0.62, -1.25], [s * 0.62, -0.62, 1.35], 0.045, 7).rod([s * 0.62, -0.62, 1.35], [s * 0.6, -0.48, 1.62], 0.045, 7);
        for (const z of [-0.7, 0.85]) m.rod([s * w * 0.6, 0.0, z], [s * 0.62, -0.62, z], 0.038, 6);
      } else {
        m.use('metall', DARK).rod([s * w * 0.85, 0.02, 0.75], [s * (w + 0.3), -0.5, 0.9], 0.05, 6);
        m.use('gummi', '#1d1d1c').cylinder(0.22, 0.22, 0.16, 14, { at: [s * (w + 0.24), -0.54, 0.9], rot: [0, 0, (-s * PI) / 2] });
      }
      m.use('lack', paint).box(0.8, 0.055, 0.4, { at: [s * 0.44, 0.9, -3.75], bevel: 0.015 });
      if (o.tail === 'ring') m.box(0.05, 0.42, 0.42, { at: [s * 0.84, 0.78, -3.78], top: [0.8, 0.7], bevel: 0.012 });
      m.use('licht', s > 0 ? '#42e07a' : '#ff4030', 1, 0.9).box(0.06, 0.05, 0.08, { at: [s * (w + wing - 0.08), 0.46, -0.05], bevel: 0 }).set({ glow: 0 });
    }
    // Leitwerk
    m.use('lack', paint);
    if (o.tail === 'ring') {
      m.box(0.16, 1.45, 1.05, { at: [0, 0.5, -4.55], top: [0.7, 0.6], shift: [0, -0.4], bevel: 0.04 });
      for (const s of SIDES) m.use('metall', '#1c1f1f').cylinder(0.36, 0.36, 0.02, 24, { at: [s * 0.085, 0.98, -4.62], rot: [0, 0, (-s * PI) / 2], bevel: 0 });
      m.apart('heck', [0, 0.98, -4.62], (r) => {
        for (let i = 0; i < 9; i++) r.use('metall', '#767c78').box(0.19, 0.3, 0.05, { rot: [(i * PI * 2) / 9, 0, 0], bevel: 0 });
      });
    } else {
      m.box(0.12, 1.25, 0.8, { at: [0, 0.85, -4.4], top: [0.8, 0.62], shift: [0, -0.42], bevel: 0.03 });
      if (o.tail === 'v') m.box(0.1, 0.55, 0.6, { at: [0, 0.35, -4.35], top: [1, 1.2], bevel: 0.03 });
      m.tailRotor([0.2, 1.7, -4.72], [0, 1, 2, 3].map((i) => 0.5 + (i * PI) / 2), 0.9, 0.13, DARK);
    }
    // Sichtgerät und Bordkanone
    m.use('lack', '#5b6468').lathe([[0, -0.19], [0.14, -0.12], [0.19, 0], [0.14, 0.12], [0, 0.19]], 16, { at: [0, o.gun === 'nase' ? -0.3 : 0.02, o.gun === 'nase' ? 1.9 : 2.42 + o.nose * 0.6] });
    m.use('glas', '#2f7f9c', 1, 0.3).cylinder(0.085, 0.085, 0.02, 12, { at: [0, o.gun === 'nase' ? -0.3 : 0.02, (o.gun === 'nase' ? 1.9 : 2.42 + o.nose * 0.6) + 0.18], ...along, bevel: 0 }).set({ glow: 0 });
    const gz = o.gun === 'nase' ? 2.35 : 1.55;
    m.use('metall', DARK).cylinder(0.17, 0.17, 0.18, 14, { at: [0, 0.34 - h - 0.08, gz] }).box(0.2, 0.17, 0.5, { at: [0, 0.26 - h - 0.06, gz + 0.06], bevel: 0.03 });
    for (const dx of heavy ? [-0.05, 0.05] : [0]) m.cylinder(0.042, 0.036, 1.05, 9, { at: [dx, 0.36 - h - 0.06, gz + 0.28], ...along, bevel: 0 });
    // Mast
    tube(m.use('lack', 'D'), [[-1.2, roof, 0.16, 0.1], [-0.5, roof + 0.08, 0.32, 0.24], [0.4, roof + 0.06, 0.28, 0.2], [0.75, roof, 0.14, 0.1]], 12, 2.6);
    return m.use('metall', STEEL).cylinder(0.13, 0.16, 0.42, 12, { at: [0, roof + 0.22, -0.15] });
  };
  if (heavy) m.group({ at: [0, 0.06, 0], scale: k } as Parameters<Mesh['group']>[0], draw);
  else draw();
  const at: P3 = [0, (0.46 + h * 0.86 + 0.6) * k + (heavy ? 0.06 : 0), -0.15 * k];
  const rotor = new Mesh();
  const [n, l] = [heavy ? Math.max(5, o.blades) : o.blades, heavy ? 3.55 : 2.95];
  rotor.use('metall', STEEL).cylinder(0.2, 0.17, 0.16, 14);
  for (let i = 0; i < n; i++) rotor.group({ rot: [0, (i * PI * 2) / n, 0] }, () => {
    rotor.use('metall', STEEL).box(0.12, 0.07, 0.55, { at: [0, 0.04, 0.42], bevel: 0.015 });
    rotor.use('metall', '#24261f').box(n < 4 ? 0.38 : 0.26, 0.035, l, { at: [0, 0.06, 0.6 + l / 2], rot: [0.015, 0, 0.07], bevel: 0 });
    rotor.use('lack', '#d8b23a').box(n < 4 ? 0.385 : 0.265, 0.04, 0.16, { at: [0, 0.045, 0.5 + l], rot: [0.015, 0, 0.07], bevel: 0 });
    return rotor;
  });
  if (o.mast) {
    rotor.use('metall', STEEL).cylinder(0.08, 0.08, 0.24, 10, { at: [0, 0.14, 0] });
    if (o.mast === 'kugel') rotor.use('lack', '#c9ccc4').lathe([[0, 0], [0.26, 0.05], [0.36, 0.2], [0.26, 0.34], [0, 0.4]], 18, { at: [0, 0.36, 0] });
    else rotor.use('lack', '#4b5253').lathe([[0, 0], [0.14, 0.04], [0.19, 0.18], [0.14, 0.32], [0, 0.36]], 16, { at: [0, 0.36, 0] }).use('glas', '#2f7f9c', 1, 0.3).cylinder(0.08, 0.08, 0.02, 12, { at: [0, 0.54, 0.18], ...along, bevel: 0 }).set({ glow: 0 });
  }
  return {
    name, parts: [{ name: 'hull', mesh: m }, { name: 'rotor', mesh: rotor, at }],
    surface: vehicleSurface({
      livery, dustHeight: 0.05, dustAmount: 0.3, place: { rotor: at }, alone: ['rotor'], soot: twice((s) => ({ part: 'hull', at: [s * (w + 0.1) * k, 1.1 * k, -1.8 * k] as P3, radius: 0.8, strength: 0.75 })),
      decals: [top('hull', [0, 1.0 * k + 0.06, -2.75 * k], [0.55 * k, 0.3 * k]), ...twice((s) => side('hull', s, [s * 0.22 * k, 0.8 * k, -2.75 * k], [0.95 * k, 0.24 * k])), ...twice((s) => number('hull', s, [s * w * k, 0.5 * k, -1.0 * k], '36'))],
    }),
  };
};

const HELIS: Record<string, Heli> = {
  tuerkei: { w: 0.44, h: 0.56, boxy: 2.9, nose: 0.55, seats: 'tandem', engines: 'schulter', wing: 1.7, blades: 5, tail: 'rotor', gear: 'raeder', gun: 'nase', pods: ['rohr', 'lenk'] },
  europa: { w: 0.42, h: 0.62, boxy: 3.2, nose: 0.45, seats: 'tandem', engines: 'schulter', wing: 1.75, blades: 4, tail: 'v', gear: 'raeder', mast: 'auge', gun: 'nase', pods: ['rohr', 'lenk'] },
  arabien: { w: 0.46, h: 0.6, boxy: 3.8, nose: 0.4, seats: 'tandem', engines: 'seite', wing: 1.9, blades: 4, tail: 'rotor', gear: 'raeder', mast: 'kugel', gun: 'kinn', pods: ['lenk', 'rohr'] },
  indien: { w: 0.42, h: 0.6, boxy: 4.4, nose: 0.75, seats: 'tandem', engines: 'schulter', wing: 1.7, blades: 4, tail: 'v', gear: 'raeder', gun: 'nase', pods: ['rohr', 'lenk'] },
  pakistan: { w: 0.36, h: 0.6, boxy: 2.7, nose: 0.65, seats: 'tandem', engines: 'dach', wing: 1.5, blades: 2, tail: 'rotor', gear: 'kufen', gun: 'nase', pods: ['rohr', 'lenk'] },
  japan: { w: 0.38, h: 0.54, boxy: 2.6, nose: 0.6, seats: 'tandem', engines: 'schulter', wing: 1.55, blades: 4, tail: 'ring', gear: 'raeder', mast: 'auge', gun: 'nase', pods: ['tank', 'lenk'] },
  afrika: { w: 0.54, h: 0.64, boxy: 3.0, nose: 0.55, seats: 'tandem', engines: 'schulter', wing: 2.0, blades: 4, tail: 'rotor', gear: 'raeder', gun: 'kinn', pods: ['rohr', 'lenk'] },
  suedamerika: { w: 0.6, h: 0.62, boxy: 2.5, nose: 0.35, seats: 'breit', engines: 'dach', wing: 1.5, blades: 3, tail: 'rotor', gear: 'kufen', gun: 'nase', pods: ['rohr', 'rohr'] },
};

/* ---------- Panzer ---------- */

export interface Tank {
  /** Turm: Umriss unten und oben von hinten nach vorn, halbe Breite und Lage. `rund` = gegossene Kuppel. */
  low: P2[];
  high: P2[];
  height: number;
  round?: boolean;
  gun: { to: number; r: number; evac: number; brake?: boolean; sleeve?: number };
  skirt: 'platten' | 'gummi' | 'kacheln' | 'schwer';
  /** Neigung der Bugplatte: Lage der oberen Kante. */
  glacis: number;
  /** Was auf der Bugplatte sitzt: Modulplatten, Wellenbrecher, Ersatzkette oder Kacheln. */
  bow: 'module' | 'brecher' | 'kette' | 'kacheln';
  extra(t: Mesh, m: Mesh, k: number): void;
}

/** Bugplatte und Kettenabdeckungen: Panzerung, Fahrerluke, Schleppseile, Kisten und Werkzeug. */
function bow(m: Mesh, o: Tank, k: number): void {
  const [rise, run] = [0.56, 2.5 - o.glacis];
  const slope = Math.atan2(rise, run);
  const length = Math.hypot(rise, run) * k;
  m.group({ at: [0, 1.04 * k, (o.glacis + run / 2) * k], rot: [slope, 0, 0] }, () => {
    if (o.bow === 'module') for (const [z, l] of [[-length * 0.24, length * 0.42], [length * 0.2, length * 0.34]] as const) for (const x of [-0.56, 0.02, 0.6]) m.use('lack', 'H', x === 0.02 ? 1.07 : 0.95).box(0.53 * k, 0.09 * k, l, { at: [(x - 0.02) * k, 0, z], bevel: 0.025 });
    else if (o.bow === 'kacheln') for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) m.use('lack', 'H', (i + r) % 2 ? 0.86 : 1.08).box(0.29 * k, 0.09 * k, length * 0.2, { at: [(-0.77 + i * 0.31) * k, 0, -length * 0.34 + r * length * 0.215], bevel: 0.022 });
    else {
      for (const s of SIDES) m.use('lack', 'D').box(0.95 * k, 0.14 * k, 0.05, { at: [s * 0.46 * k, 0, length * 0.12], rot: [0, s * 0.35, 0], bevel: 0.01 });
      if (o.bow === 'kette') for (let i = 0; i < 6; i++) m.use('metall', '#4a463c').box(0.24 * k, 0.09 * k, 0.32 * k, { at: [(-0.65 + i * 0.26) * k, 0, length * 0.32], bevel: 0.025 }).use('gummi', '#1f1f1d').box(0.16 * k, 0.04, 0.2 * k, { at: [(-0.65 + i * 0.26) * k, 0.09 * k, length * 0.32], bevel: 0.01 });
      else m.use('lack', 'H', 1.05).box(1.5 * k, 0.05 * k, length * 0.3, { at: [0, 0, length * 0.32], bevel: 0.015 });
    }
    // Fahrerluke mit Winkelspiegeln
    m.use('lack', 'D').cylinder(0.25 * k, 0.24 * k, 0.12 * k, 18, { at: [0.0, 0.02, -length * 0.42] });
    for (const x of [-0.17, 0, 0.17]) m.use('glas', '#1d3a42').box(0.12 * k, 0.09 * k, 0.05, { at: [x * k, 0.1 * k, -length * 0.42 + 0.27 * k], rot: [0, x * 1.4, 0], bevel: 0 });
    return m;
  });
  for (const s of SIDES) {
    // Schleppseil, Kisten und Kanister auf den Abdeckungen
    m.use('metall', '#4f4a40').rod([s * 1.42 * k, 1.31 * k, 0.9 * k], [s * 1.38 * k, 1.35 * k, -0.4 * k], 0.03, 6).rod([s * 1.38 * k, 1.35 * k, -0.4 * k], [s * 1.44 * k, 1.31 * k, -1.5 * k], 0.03, 6);
    m.use('lack', 'H', 0.92).box(0.3 * k, 0.2 * k, 0.72 * k, { at: [s * 1.42 * k, 1.27 * k, -1.7 * k], bevel: 0.04 });
    m.use('lack', '#5a5f45').box(0.26 * k, 0.28 * k, 0.16 * k, { at: [s * 0.98 * k, 0.86 * k, -2.44 * k], bevel: 0.03 });
    m.use('metall', STEEL).rod([s * 0.62 * k, 0.66 * k, 2.56 * k], [s * 0.62 * k, 0.8 * k, 2.6 * k], 0.045, 6);
  }
  m.use('holz', '#7a5c38').rod([-1.3 * k, 1.38 * k, 0.55 * k], [-1.32 * k, 1.38 * k, -0.9 * k], 0.022, 5).use('metall', STEEL).box(0.16 * k, 0.03, 0.22 * k, { at: [-1.32 * k, 1.36 * k, -1.0 * k], bevel: 0 });
}

export const tank = (o: Tank, heavy = false) => (livery: Livery, name: string): ModelSource => {
  const m = new Mesh();
  const { gear, extras } = chassis(m, heavy);
  const k = heavy ? 1.24 : 1;
  const p = (list: P2[]): P2[] => list.map(([x, z]) => [x * k, z * k]);
  m.use('lack', 'H');
  shell(m, p([[1.6, -2.35], [1.6, 1.5], [0.98, 2.5]]), [0.95 * k, 0.95 * k, 0.76 * k], p([[1.5, -2.26], [1.5, o.glacis], [0.92, o.glacis + 0.3]]), [1.27 * k, 1.32 * k, 1.32 * k]);
  if (o.skirt === 'kacheln') skirts(m, 1.63 * k, 0.6 * k, 0.5 * k, -2.15 * k, 2.05 * k, 7, { tiles: true });
  else if (o.skirt === 'gummi') skirts(m, 1.62 * k, 0.52 * k, 0.56 * k, -2.15 * k, 2.05 * k, 5, { rubber: '#2a2a26' });
  else skirts(m, 1.63 * k, 0.58 * k, 0.52 * k, -2.15 * k, 2.05 * k, o.skirt === 'schwer' ? 4 : 6, {});
  if (o.skirt === 'schwer') for (const s of SIDES) for (let i = 0; i < 3; i++) m.use('lack', 'H', i % 2 ? 0.92 : 1.06).box(0.16 * k, 0.5 * k, 0.72 * k, { at: [s * 1.74 * k, 0.62 * k, (0.35 + i * 0.75) * k], top: [0.7, 0.96], bevel: 0.035 });
  bow(m, o, k);
  grille(m, -0.5 * k, 1.27 * k, -1.72 * k, 0.95 * k, 0.9 * k);
  grille(m, 0.5 * k, 1.27 * k, -1.72 * k, 0.95 * k, 0.9 * k);
  for (const s of SIDES) {
    lamp(m, s * 1.12 * k, 1.0 * k, 2.05 * k);
    lamp(m, s * 1.38 * k, 1.06 * k, -2.38 * k, true);
    m.use('gummi', '#24231f').box(0.62 * k, 0.3 * k, 0.05, { at: [s * 1.28 * k, 0.68 * k, 2.48 * k], rot: [0.15, 0, 0], bevel: 0.01 });
    m.use('metall', STEEL).rod([s * 1.0 * k, 1.36 * k, 0.4 * k], [s * 1.0 * k, 1.36 * k, -0.6 * k], 0.025, 5);
  }
  m.use('metall', DARK).cylinder(1.04 * k, 1.0 * k, 0.06, 28, { at: [0, (TURRET_AT[1] - 0.06) * k, TURRET_AT[2] * k], bevel: 0.01 });
  const t = new Mesh();
  t.use('lack', 'H');
  if (o.round) t.lathe([[1.02 * k, 0], [1.1 * k, 0.14 * k], [1.0 * k, 0.38 * k], [0.72 * k, 0.56 * k], [0.4 * k, 0.62 * k], [0, 0.63 * k]], 28);
  shell(t, p(o.low), 0.04, p(o.high), o.height * k, 0.045);
  o.extra(t, m, k);
  smoke(t, (o.low[1]![0] - 0.12) * k, 0.32 * k, (o.low[2]![1] - 0.3) * k, 6, k);
  antenna(t, 0.6 * k, o.height * k - 0.04, (o.low[0]![1] + 0.4) * k, 1.6);
  antenna(t, -0.6 * k, o.height * k - 0.04, (o.low[0]![1] + 0.4) * k, 1.25);
  const at: P3 = [TURRET_AT[0], (TURRET_AT[1] - 0.03) * k, TURRET_AT[2] * k];
  const front = o.low.at(-1)![1];
  const parts = (heavy ? [-0.24, 0.24] : [0]).map((x, i) => {
    const mesh = cannon({ x: x * k, y: 0.35 * k, from: (front - 0.05) * k, to: o.gun.to * k, r: o.gun.r * k, evac: o.gun.evac, bands: 3, brake: o.gun.brake ?? false, mantlet: [0.56 * k, 0.4 * k, 0.45 * k] });
    if (o.gun.sleeve) mesh.use('lack', 'H', 1.05).box(o.gun.sleeve * k, o.gun.sleeve * k, 1.3 * k, { at: [x * k, 0.35 * k - (o.gun.sleeve * k) / 2, (front + 0.95) * k], bevel: 0.03 });
    return { name: i ? 'barrel2' : 'barrel', mesh, at };
  });
  return {
    name, parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: t, at }, ...parts, { name: 'gear', mesh: gear, extras }],
    surface: vehicleSurface({
      livery, dustHeight: 1.2 * k, reach: 0.6, noBottom: heavy ? ['hull', 'barrel', 'barrel2'] : ['hull', 'barrel'], alone: heavy ? ['barrel', 'barrel2', 'gear'] : ['barrel', 'gear'], place: { turret: at, barrel: at, ...(heavy && { barrel2: at }) },
      soot: [{ part: 'barrel', at: [0, at[1] + 0.35 * k, (o.gun.to - 0.1) * k], radius: 0.7, strength: 0.9 }],
      decals: [top('turret', [0, at[1] + o.height * k + 0.02, -0.5 * k], [1.3 * k, 0.18 * k]), ...twice((s) => number('hull', s, [s * 1.74 * k, 0.86 * k, -0.6 * k], '205'))],
    }),
  };
};

const bricks = (t: Mesh, k: number, x: number, y: number, z0: number, n: number, step: number, lean: number): void => {
  for (const s of SIDES) for (let i = 0; i < n; i++) t.use('lack', 'H', i % 2 ? 0.88 : 1.07).box(0.13 * k, 0.32 * k, (step - 0.04) * k, { at: [s * x * k, y * k, (z0 + i * step) * k], rot: [0, 0, s * lean], bevel: 0.025 });
};
const wedge = (t: Mesh, k: number, points: P2[], y0: number, y1: number, shrink = 0.86): void => {
  for (const s of SIDES) {
    const ring = mirror(points.map(([x, z]): P2 => [x * k, z * k]), s);
    t.use('lack', 'H', 1.05).loft(ring, y0 * k, ring.map(([x, z]): P2 => [x * shrink, z * shrink]), y1 * k, { bevel: 0.035 });
  }
};

const TANKS: Record<string, Tank> = {
  // Langer, kantiger Turm mit breitem Heckkorb
  tuerkei: {
    low: [[1.08, -1.95], [1.24, -1.0], [1.2, 0.35], [0.52, 1.2]], high: [[0.86, -1.8], [0.96, -0.95], [0.9, 0.15], [0.42, 0.72]], height: 0.7, gun: { to: 4.3, r: 0.1, evac: 0.5 }, skirt: 'schwer', glacis: 0.75, bow: 'module',
    extra(t, _, k) {
      for (const s of SIDES) t.use('lack', 'H', 0.95).box(0.24 * k, 0.36 * k, 1.1 * k, { at: [s * 1.2 * k, 0.18 * k, -1.15 * k], bevel: 0.04 });
      hatch(t, 0.4 * k, 0.69 * k, -0.45 * k, 0.28 * k, 7, 0.1); hatch(t, -0.4 * k, 0.69 * k, -0.5 * k, 0.26 * k);
      station(t, -0.4 * k, 0.76 * k, -0.35 * k, 1.05 * k); sight(t, 0.42 * k, 0.68 * k, 0.02, 1.15 * k); rack(t, 0.18 * k, -2.12 * k, 1.7 * k, 0.42 * k);
    },
  },
  // Pfeilförmige Vorpanzerung, langes Rohr
  europa: {
    low: [[1.12, -1.85], [1.2, -0.9], [1.16, 0.25], [0.6, 0.62]], high: [[0.98, -1.75], [1.04, -0.85], [0.98, 0.1], [0.5, 0.42]], height: 0.66, gun: { to: 4.55, r: 0.1, evac: 0.42 }, skirt: 'schwer', glacis: 1.0, bow: 'module',
    extra(t, _, k) {
      wedge(t, k, [[0.3, 1.55], [0.34, 0.5], [1.2, 0.0], [1.3, 0.3]], 0.1, 0.62, 0.88);
      for (const s of SIDES) t.use('lack', 'H', 1.03).box(0.14 * k, 0.44 * k, 1.5 * k, { at: [s * 1.24 * k, 0.12 * k, -0.85 * k], top: [0.6, 0.97], bevel: 0.03 });
      hatch(t, 0.4 * k, 0.65 * k, -0.4 * k, 0.29 * k, 8, 0.12); hatch(t, -0.4 * k, 0.65 * k, -0.45 * k, 0.26 * k);
      station(t, -0.4 * k, 0.72 * k, -0.3 * k, 0.9 * k); sight(t, 0.0, 0.65 * k, -0.35 * k, 1.2 * k); sight(t, 0.55 * k, 0.6 * k, 0.12 * k, 0.8 * k); rack(t, 0.12 * k, -2.0 * k, 1.9 * k, 0.32 * k);
    },
  },
  // Schmaler Modulturm mit Ladeautomat und großem Rundblickgerät
  arabien: {
    low: [[0.96, -2.0], [1.06, -1.25], [1.08, 0.4], [0.72, 1.1]], high: [[0.9, -1.95], [0.94, -1.2], [0.9, 0.3], [0.56, 0.8]], height: 0.62, gun: { to: 4.35, r: 0.1, evac: 0.55, sleeve: 0.24 }, skirt: 'platten', glacis: 0.85, bow: 'brecher',
    extra(t, _, k) {
      for (const s of SIDES) for (let i = 0; i < 3; i++) t.use('lack', 'H', i % 2 ? 0.93 : 1.05).box(0.2 * k, 0.4 * k, 0.72 * k, { at: [s * 1.12 * k, 0.1 * k, (-1.35 + i * 0.75) * k], top: [0.75, 0.96], bevel: 0.035 });
      hatch(t, 0.36 * k, 0.61 * k, -0.4 * k, 0.27 * k, 8, 0.1); hatch(t, -0.36 * k, 0.61 * k, -0.4 * k, 0.27 * k);
      t.use('lack', 'D').cylinder(0.19 * k, 0.17 * k, 0.34 * k, 16, { at: [-0.45 * k, 0.61 * k, 0.1 * k] }).use('glas', '#1d5468', 1, 0.2).box(0.2 * k, 0.14 * k, 0.03, { at: [-0.45 * k, 0.72 * k, 0.28 * k], bevel: 0 }).set({ glow: 0 });
      station(t, 0.36 * k, 0.68 * k, -0.3 * k, 0.95 * k); sight(t, 0.5 * k, 0.58 * k, 0.3 * k, 0.85 * k); rack(t, 0.1 * k, -2.15 * k, 1.5 * k, 0.32 * k, '#a58f5e');
      for (let i = 0; i < 3; i++) t.use('stoff', i % 2 ? '#b99f6c' : '#a48a58').box(0.5 * k, 0.12 * k, 0.24 * k, { at: [(-0.5 + i * 0.5) * k, 0.62 * k, -1.55 * k], bevel: 0.05 });
    },
  },
  // Breiter Turm mit steilen, flachen Wänden
  indien: {
    low: [[1.16, -1.75], [1.28, -0.95], [1.26, 0.55], [0.66, 0.98]], high: [[1.1, -1.7], [1.2, -0.92], [1.16, 0.45], [0.58, 0.84]], height: 0.76, gun: { to: 4.2, r: 0.1, evac: 0.55 }, skirt: 'kacheln', glacis: 0.7, bow: 'kacheln',
    extra(t, _, k) {
      bricks(t, k, 1.3, 0.16, -0.75, 4, 0.34, 0.06);
      hatch(t, 0.45 * k, 0.75 * k, -0.4 * k, 0.29 * k, 7, 0.12); hatch(t, -0.45 * k, 0.75 * k, -0.45 * k, 0.27 * k);
      station(t, -0.45 * k, 0.82 * k, -0.35 * k, 1.05 * k); sight(t, 0.5 * k, 0.74 * k, 0.2 * k, 1.1 * k); rack(t, 0.16 * k, -1.95 * k, 1.8 * k, 0.4 * k);
      for (const s of SIDES) t.use('lack', '#5a5f45').box(0.16 * k, 0.36 * k, 0.26 * k, { at: [s * 1.26 * k, 0.16 * k, -1.35 * k], bevel: 0.03 });
    },
  },
  // Rundlicher Turm mit kleinem Heck und Kachelpfeil
  pakistan: {
    low: [[0.72, -1.6], [0.95, -0.7], [0.9, 0.2], [0.42, 0.9]], high: [[0.58, -1.5], [0.72, -0.65], [0.66, 0.1], [0.32, 0.55]], height: 0.62, round: true, gun: { to: 4.25, r: 0.1, evac: 0.6 }, skirt: 'gummi', glacis: 0.75, bow: 'kacheln',
    extra(t, _, k) {
      wedge(t, k, [[0.3, 1.3], [0.34, 0.6], [1.05, 0.05], [1.12, 0.35]], 0.08, 0.52, 0.9);
      bricks(t, k, 1.08, 0.2, -0.65, 3, 0.32, 0.2);
      hatch(t, 0.38 * k, 0.61 * k, -0.3 * k, 0.28 * k, 7, 0.1); hatch(t, -0.38 * k, 0.61 * k, -0.35 * k, 0.25 * k);
      station(t, 0.38 * k, 0.68 * k, -0.2 * k, 0.95 * k); sight(t, -0.42 * k, 0.56 * k, 0.22 * k, 0.95 * k); rack(t, 0.14 * k, -1.8 * k, 1.35 * k, 0.4 * k);
      for (const s of SIDES) t.use('stoff', '#8c7f58').box(0.24 * k, 0.24 * k, 0.6 * k, { at: [s * 0.95 * k, 0.24 * k, -1.2 * k], bevel: 0.08 });
    },
  },
  // Kleiner, facettierter Modulturm, sehr aufgeräumt
  japan: {
    low: [[0.9, -1.75], [1.12, -1.2], [1.16, 0.2], [0.46, 1.25]], high: [[0.78, -1.62], [0.86, -1.1], [0.82, 0.05], [0.34, 0.7]], height: 0.6, gun: { to: 4.15, r: 0.095, evac: 0.48, sleeve: 0.22 }, skirt: 'gummi', glacis: 0.9, bow: 'module',
    extra(t, _, k) {
      for (const s of SIDES) t.use('lack', 'H', 1.05).loft(mirror([[1.02, -1.5], [1.02, 0.1], [1.26, 0.0], [1.26, -1.35]].map(([x, z]): P2 => [x! * k, z! * k]), s), 0.1 * k, mirror([[0.94, -1.45], [0.94, 0.0], [1.1, -0.08], [1.1, -1.3]].map(([x, z]): P2 => [x! * k, z! * k]), s), 0.5 * k, { bevel: 0.03 });
      hatch(t, 0.36 * k, 0.59 * k, -0.45 * k, 0.26 * k, 7, 0.09); hatch(t, -0.36 * k, 0.59 * k, -0.45 * k, 0.25 * k);
      t.use('lack', 'D').box(0.3 * k, 0.34 * k, 0.32 * k, { at: [0.36 * k, 0.6 * k, -0.02], bevel: 0.05 }).use('glas', '#1d5468', 1, 0.2).box(0.22 * k, 0.16 * k, 0.02, { at: [0.36 * k, 0.7 * k, 0.16 * k], bevel: 0 }).set({ glow: 0 });
      station(t, -0.36 * k, 0.66 * k, -0.35 * k, 0.9 * k);
      for (const y of [0.12, 0.28, 0.44]) t.use('metall', '#4b4d48').box(1.6 * k, 0.03, 0.03, { at: [0, y * k, -1.98 * k], bevel: 0 });
      for (let i = 0; i < 9; i++) t.use('metall', '#4b4d48').box(0.03, 0.36 * k, 0.03, { at: [(-0.78 + i * 0.195) * k, 0.12 * k, -1.98 * k], bevel: 0 });
      t.use('stoff', '#6d6b52').box(1.4 * k, 0.24 * k, 0.24 * k, { at: [0, 0.16 * k, -1.84 * k], bevel: 0.06 });
    },
  },
  // Gegossener Turm mit langem Heck, breite Schürzen, Mündungsbremse
  afrika: {
    low: [[0.8, -2.0], [1.0, -1.0], [0.96, 0.15], [0.45, 0.8]], high: [[0.72, -1.92], [0.8, -0.95], [0.72, 0.05], [0.36, 0.5]], height: 0.6, round: true, gun: { to: 4.1, r: 0.095, evac: 0.42, brake: true }, skirt: 'platten', glacis: 0.8, bow: 'kette',
    extra(t, m, k) {
      for (const s of SIDES) {
        t.use('lack', 'H', 0.95).box(0.3 * k, 0.34 * k, 1.05 * k, { at: [s * 1.05 * k, 0.14 * k, -1.15 * k], bevel: 0.05 });
        m.use('stoff', '#7d6f45').box(0.3 * k, 0.24 * k, 0.8 * k, { at: [s * 1.42 * k, 1.12 * k, -1.2 * k], bevel: 0.08 });
      }
      for (let i = 0; i < 4; i++) t.use('metall', '#3d3c36').box(0.26 * k, 0.28 * k, 0.07, { at: [(-0.45 + i * 0.3) * k, 0.2 * k, 0.94 * k + Math.abs(i - 1.5) * -0.08], rot: [-0.2, 0, 0], bevel: 0.02 });
      hatch(t, 0.36 * k, 0.61 * k, -0.4 * k, 0.29 * k, 8, 0.14); hatch(t, -0.36 * k, 0.6 * k, -0.45 * k, 0.26 * k);
      station(t, 0.36 * k, 0.72 * k, -0.3 * k, k); rack(t, 0.1 * k, -2.2 * k, 1.5 * k, 0.4 * k, '#8a7a4a');
      t.use('metall', DARK).box(0.24 * k, 0.24 * k, 0.24 * k, { at: [0, 0.62 * k, 0.28 * k], bevel: 0.03 });
    },
  },
  // Leichter Panzer: flache lange Bugplatte, kleiner schräger Turm, Tarnzweige
  suedamerika: {
    low: [[0.86, -1.7], [1.06, -0.9], [0.98, 0.15], [0.42, 0.95]], high: [[0.62, -1.55], [0.7, -0.85], [0.64, 0.0], [0.3, 0.5]], height: 0.64, gun: { to: 4.0, r: 0.09, evac: 0.5 }, skirt: 'platten', glacis: 0.35, bow: 'brecher',
    extra(t, m, k) {
      for (const s of SIDES) t.use('lack', 'H', 0.94).box(0.2 * k, 0.26 * k, 0.8 * k, { at: [s * 1.0 * k, 0.12 * k, -1.0 * k], bevel: 0.05 });
      grille(m, 0.5 * k, 1.26 * k, 0.95 * k, 0.7 * k, 0.55 * k);
      hatch(t, 0.32 * k, 0.63 * k, -0.4 * k, 0.27 * k, 7, 0.12); hatch(t, -0.32 * k, 0.63 * k, -0.45 * k, 0.24 * k);
      station(t, -0.32 * k, 0.7 * k, -0.35 * k, 0.95 * k); sight(t, 0.38 * k, 0.58 * k, 0.1 * k, 0.9 * k); rack(t, 0.14 * k, -1.88 * k, 1.4 * k, 0.4 * k, '#4d5a34');
      for (const [mesh, y, n, z0] of [[m, 1.3, 9, -1.3], [t, 0.62, 6, -0.6]] as const) for (let i = 0; i < n; i++) {
        const [a, r] = [i * 2.4, (mesh === t ? 0.3 + ((i * 5) % 7) / 25 : 0.45 + ((i * 5) % 7) / 10) * k];
        mesh.use('stoff', ['#3f5a2a', '#5a6f33', '#2f4522'][i % 3]!).box(0.46, 0.03, 0.12, { at: [Math.sin(a) * r, y * k + (i % 3) * 0.04, (z0 + Math.cos(a) * r / k) * k], rot: [0.3, a, 0.25], bevel: 0 });
      }
    },
  },
};

export type OwnShapes = Partial<Record<'bulle' | 'koloss' | 'sperber' | 'habicht' | 'falke' | 'adler', (livery: Livery, name: string) => ModelSource>>;
export const ownShapes = (look: string): OwnShapes | undefined => {
  const [t, j, h] = [TANKS[look], JETS[look], HELIS[look]];
  return t && j && h ? { bulle: tank(t), koloss: tank(t, true), sperber: jet(j.sperber), habicht: jet(j.habicht), falke: heli(h), adler: heli(h, true) } : undefined;
};
