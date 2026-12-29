/**
 * Eigene Grundrisse je Land: Hauptquartier und Fabrik. Jedes Land hat hier seinen eigenen Baukörper, nicht nur ein anderes Dach.
 * Fest bleiben nur Lagen, die das Spiel kennt: Radar des Hauptquartiers bei (1.4, 4.2, -1.6), Tor der Fabrik in der Mitte vorn.
 */
import { cooler, crate, flag, ladder, pipe } from './buildings.ts';
import { dome, doorway, hip, type Kit, parapet, roof, window } from './kit.ts';
import type { Mesh, P2, P3 } from './mesh.ts';

export type Plan = (k: Kit, m: Mesh) => void;

const { PI, sin, cos } = Math;
const SIDES = [-1, 1] as const;
const STEEL = '#666c6e';
const DARK = '#26292a';
const GLASS = '#17303b';
const FORWARD: P3 = [PI / 2, 0, 0];

/* ---------- Werkzeug ---------- */

/** Regelmäßiges Vieleck. */
export const ngon = (n: number, r: number, x = 0, z = 0, turn = PI / n): P2[] => Array.from({ length: n }, (_, i): P2 => {
  const a = turn - (i / n) * PI * 2;
  return [x + sin(a) * r, z + cos(a) * r];
}).reverse();
/** Rechteck mit abgeschrägten Ecken. */
export const chamfered = (x: number, z: number, w: number, d: number, c: number): P2[] => [
  [x - w / 2 + c, z - d / 2], [x + w / 2 - c, z - d / 2], [x + w / 2, z - d / 2 + c], [x + w / 2, z + d / 2 - c], [x + w / 2 - c, z + d / 2], [x - w / 2 + c, z + d / 2], [x - w / 2, z + d / 2 - c], [x - w / 2, z - d / 2 + c],
];
export const scaled = (p: P2[], s: number, x: number, z: number): P2[] => p.map(([a, b]): P2 => [x + (a - x) * s, z + (b - z) * s]);
/** Säule zwischen zwei Höhen aus einem beliebigen, nach außen gewölbten Umriss. */
export const prism = (m: Mesh, p: P2[], y0: number, y1: number, s: number, x: number, z: number, bevel = 0.04): Mesh => m.loft(p, y0, scaled(p, s, x, z), y1, { bevel });

/** Glasband mit Sprossen in einer Wand. `turn` dreht um die Hochachse. */
export function glazing(m: Mesh, x: number, y: number, z: number, w: number, h: number, turn = 0, lit = false): void {
  m.group({ at: [x, y, z], rot: [0, turn, 0] }, () => {
    m.share(`glasband ${w.toFixed(1)} ${h.toFixed(1)} ${lit}`, () => {
      m.use('metall', '#4c5356').box(w + 0.1, h + 0.1, 0.05, { at: [0, -0.05, 0], bevel: 0.01 });
      if (lit) m.use('licht', '#ffe2b0', 1, 0.55).box(w, h, 0.03, { at: [0, 0, 0.03], bevel: 0 }).set({ glow: 0 });
      else m.use('glas', GLASS).box(w, h, 0.03, { at: [0, 0, 0.03], bevel: 0 });
      const n = Math.max(1, Math.round(w / 0.42));
      m.use('metall', '#aeb5b7');
      for (let i = 1; i < n; i++) m.box(0.03, h, 0.03, { at: [-w / 2 + (i * w) / n, 0, 0.045], bevel: 0 });
    });
    return m;
  });
}

/** Teamfarbenes Banner oder Band an einer Wand. */
export const banner = (m: Mesh, x: number, y: number, z: number, w: number, h: number, turn = 0): Mesh => m.use('lack', 'T').box(w, h, 0.05, { at: [x, y, z], rot: [0, turn, 0], bevel: 0.01 });

/** Freitreppe zum Eingang. */
export function steps(m: Mesh, k: Kit, x: number, z: number, w: number, n = 3): void {
  for (let i = 0; i < n; i++) m.use('beton', k.stone, 1.05).box(w - i * 0.12, 0.09, 1.0 - i * 0.26, { at: [x, 0.2 + i * 0.09, z - i * 0.12], bevel: 0.02 });
}

/** Kegeldach aus Stroh in Lagen. */
export function thatch(m: Mesh, x: number, y: number, z: number, r: number, h: number): void {
  for (let i = 0; i < 4; i++) {
    const [a, b] = [i / 4, (i + 1) / 4];
    m.use('stoff', '#a98a4e', 0.86 + i * 0.07).lathe([[r * (1 - a) + 0.05, y + h * a - 0.05], [r * (1 - a) + 0.03, y + h * a], [Math.max(0.03, r * (1 - b)), y + h * b + 0.04]], 20, { at: [x, 0, z] });
  }
  m.use('holz', '#5b4028').cylinder(0.05, 0.02, 0.34, 6, { at: [x, y + h - 0.02, z] });
}

/** Runder, nach oben schlanker Lehmturm mit Balkenköpfen. */
export function mudTower(k: Kit, m: Mesh, x: number, z: number, r: number, h: number, top: 'stroh' | 'offen' = 'stroh'): void {
  m.use('beton', k.stone).cylinder(r * 1.08, r * 1.05, 0.3, 20, { at: [x, 0.2, z], bevel: 0.06 });
  m.use('beton', k.wall).lathe([[r, 0.3], [r * 0.96, h * 0.4], [r * 0.84, h], [r * 0.7, h + 0.02]], 22, { at: [x, 0.15, z] });
  m.use('holz', '#5b4028');
  for (const f of [0.52, 0.78]) for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2 + f;
    m.rod([x + sin(a) * r * 0.7, 0.2 + h * f, z + cos(a) * r * 0.7], [x + sin(a) * (r + 0.13), 0.2 + h * f, z + cos(a) * (r + 0.13)], 0.03, 5);
  }
  if (top === 'stroh') thatch(m, x, h + 0.1, z, r * 1.22, r * 1.15);
  else {
    m.use('beton', k.wall, 0.86).cylinder(r * 0.82, r * 0.82, 0.08, 20, { at: [x, h + 0.12, z], bevel: 0 });
    for (let i = 0; i < 8; i++) m.use('beton', k.wall, 1.05).cylinder(0.12, 0.03, 0.42, 8, { at: [x + sin((i / 8) * PI * 2) * r * 0.8, h + 0.1, z + cos((i / 8) * PI * 2) * r * 0.8] });
  }
}

/** Felsbrocken: unregelmäßig, nach oben schmaler. */
export function rock(m: Mesh, x: number, z: number, w: number, d: number, h: number, seed: number, y = 0.15): void {
  const wob = (i: number): number => 0.86 + (((i * 7 + seed * 13) % 9) / 9) * 0.22;
  const foot = Array.from({ length: 9 }, (_, i): P2 => [x + sin(-(i / 9) * PI * 2) * (w / 2) * wob(i), z + cos(-(i / 9) * PI * 2) * (d / 2) * wob(i)]).reverse();
  m.use('beton', '#8d8069', 0.9 + (seed % 3) * 0.05).loft(foot, y, scaled(foot, 0.8, x, z), y + h * 0.6, { bevel: 0.06 }).loft(scaled(foot, 0.8, x, z), y + h * 0.6, scaled(foot, 0.42, x + 0.1, z - 0.05), y + h, { bevel: 0.05 });
}

/** Runder Turm mit Zinnen. */
export function bastion(k: Kit, m: Mesh, x: number, z: number, r: number, h: number): void {
  m.use('beton', k.stone).cylinder(r * 1.12, r * 1.06, 0.36, 22, { at: [x, 0.2, z], bevel: 0.05 });
  m.use(k.wallKind, k.wall).cylinder(r * 1.04, r * 0.86, h - 0.4, 22, { at: [x, 0.5, z], bevel: 0.03 });
  m.use('beton', k.stone, 1.08).cylinder(r * 1.0, r * 1.0, 0.1, 22, { at: [x, h + 0.08, z], bevel: 0.02 });
  const n = Math.max(7, Math.round(r * 13));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2;
    m.share(`zinne ${r}`, () => m.use(k.wallKind, k.wall, 1.05).box(0.2, 0.26, 0.13, { at: [x + sin(a) * r * 0.92, h + 0.16, z + cos(a) * r * 0.92], rot: [0, a, 0], top: [0.6, 1], bevel: 0.015 }));
  }
}

/** Halle mit offenem Tor vorn: Seiten, Rückwand, Torpfeiler. Das Dach kommt je Land dazu. */
interface Hall { w?: number; d?: number; z?: number; h?: number; wall?: string; pier?: string; kind?: Kit['wallKind']; piers?: boolean }
function hall(k: Kit, m: Mesh, { w = 6.9, d = 5.3, z = -0.95, h = 2.6, wall = k.wall, pier = k.stone, kind = k.wallKind, piers = true }: Hall = {}): { front: number; h: number; w: number; d: number; z: number } {
  const front = z + d / 2;
  for (const s of SIDES) {
    m.use(kind, wall).box(0.18, h, d, { at: [(s * w) / 2, 0.2, z], bevel: 0.03 });
    m.use(kind, wall).box((w - 4.0) / 2, h, 0.18, { at: [s * (2.0 + (w - 4.0) / 4), 0.2, front], bevel: 0.03 });
    if (piers) m.use('beton', pier).box(0.36, h + 0.1, 0.36, { at: [s * 2.12, 0.2, front + 0.04], bevel: 0.04 });
  }
  m.use(kind, wall).box(w, h, 0.18, { at: [0, 0.2, z - d / 2], bevel: 0.03 });
  m.use('beton', pier).box(4.6, 0.3, 0.34, { at: [0, h + 0.02, front + 0.02], bevel: 0.04 });
  // Montageplatz mit Laufkran
  m.use('beton', '#4c4840').box(w - 0.3, 0.03, d - 0.2, { at: [0, 0.2, z], bevel: 0 });
  m.use('lack', '#c49a2e').box(w - 0.5, 0.22, 0.3, { at: [0, 2.32, 0.3], bevel: 0.03 });
  m.use('metall', DARK).rod([0.6, 2.32, 0.3], [0.6, 1.7, 0.3], 0.02, 4);
  for (const s of SIDES) m.use('licht', '#fff0c8', 1, 0.9).box(0.9, 0.04, 0.12, { at: [s * 1.1, 2.56, 0.9], bevel: 0 }).set({ glow: 0 });
  m.use('lack', k.gun).box(1.7, 0.55, 2.2, { at: [0.1, 0.5, -1.6], bevel: 0.08 });
  for (const s of SIDES) m.use('licht', k.lamp, 1, 1).cylinder(0.09, 0.08, 0.15, 9, { at: [s * 2.12, h + 0.32, front + 0.22] }).set({ glow: 0 });
  banner(m, 0, h + 0.09, front + 0.21, 3.8, 0.15);
  return { front, h, w, d, z };
}

/** Gewölbe längs zur Halle, aus Blechbahnen. */
export function vault(m: Mesh, x: number, y: number, z: number, w: number, d: number, h: number, paint: string, n = 12, kind: 'blech' | 'beton' = 'blech'): void {
  const at = (i: number): P2 => [x - cos((i / n) * PI) * (w / 2), y + sin((i / n) * PI) * h];
  for (let i = 0; i < n; i++) {
    const [a, b] = [at(i), at(i + 1)];
    m.use(kind, paint, i % 2 ? 0.97 : 1.03).box(Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.03, 0.08, d, { at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.04, z], rot: [0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])], bevel: 0 });
  }
}
/** Stirnwand unter einem Gewölbe. */
export function lunette(m: Mesh, x: number, y: number, z: number, w: number, h: number, thick = 0.1, n = 12): void {
  const shape = Array.from({ length: n + 1 }, (_, i): P2 => [-cos((i / n) * PI) * (w / 2), -sin((i / n) * PI) * h]);
  m.loft(shape, 0, shape, thick, { at: [x, y, z], rot: FORWARD, bevel: 0 });
}
/** Bogenrippe aus Stäben, die bis zum Boden reicht. */
function rib(m: Mesh, y: number, z: number, w: number, h: number, r: number, n = 12): void {
  const at = (i: number): P3 => [-cos((i / n) * PI) * (w / 2), y + sin((i / n) * PI) * h, z];
  for (let i = 0; i < n; i++) m.rod(at(i), at(i + 1), r, 6);
}

/** Schlot mit Ringen. */
export function stack(k: Kit, m: Mesh, x: number, z: number, from: number, h: number, r: number, paint = k.brick, kind: 'beton' | 'metall' = 'beton'): void {
  m.use(kind, paint).cylinder(r, r * 0.74, h, 16, { at: [x, from, z], bevel: 0.02 });
  m.use('lack', k.trim).cylinder(r * 0.86, r * 0.84, 0.2, 16, { at: [x, from + h * 0.72, z], bevel: 0 });
  m.use('beton', k.stone).cylinder(r * 0.9, r * 0.9, 0.14, 16, { at: [x, from + h - 0.08, z], bevel: 0.02 });
}

const radarFoot = (k: Kit, m: Mesh, y = 3.85): void => {
  m.use('beton', k.stone).cylinder(1.0, 0.95, 0.18, 20, { at: [1.4, y, -1.6], bevel: 0.03 });
  m.use('metall', STEEL).cylinder(0.6, 0.55, 0.12, 16, { at: [1.4, y + 0.18, -1.6] });
};

/* ---------- Hauptquartiere ---------- */

const HQ: Record<string, Plan> = {
  /** Türkei: zwei verdrehte Achtecke, darüber eine flache Kuppel. Hohes Bogenportal, achteckiger Funkturm. */
  tuerkei(k, m) {
    const [x, z] = [-0.75, -0.85];
    m.use('beton', k.stone); prism(m, ngon(8, 3.05, x, z), 0.2, 0.55, 0.99, x, z);
    m.use(k.wallKind, k.wall); prism(m, ngon(8, 2.9, x, z), 0.5, 2.15, 0.98, x, z);
    m.use('beton', k.stone, 1.08); prism(m, ngon(8, 3.02, x, z), 2.12, 2.26, 1, x, z);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2;
      const r = 2.9 * cos(PI / 8);
      if (i !== 0) for (const s of SIDES) window(k, m, x + sin(a) * r + cos(a) * s * 0.5, 1.0, z + cos(a) * r - sin(a) * s * 0.5, 0.5, 0.6, a);
      const b = a + PI / 8;
      m.use('beton', k.stone).box(0.32, 2.2, 0.32, { at: [x + sin(b) * 2.88, 0.2, z + cos(b) * 2.88], rot: [0, b, 0], top: [0.7, 0.7], bevel: 0.04 });
    }
    m.use(k.wallKind, k.wall, 1.03); prism(m, ngon(8, 2.1, x, z, 0), 2.24, 3.0, 0.96, x, z);
    m.use('lack', 'T'); prism(m, ngon(8, 2.07, x, z, 0), 2.72, 2.86, 1, x, z, 0.01);
    m.use('beton', k.stone, 1.08); prism(m, ngon(8, 2.14, x, z, 0), 2.98, 3.1, 1, x, z);
    dome(k, m, x, 3.08, z, 1.62, { drum: 0.42, ribs: 24 });
    // Portal: hoher Block mit Bogennische
    m.use('beton', k.stone, 1.12).box(2.3, 2.75, 0.75, { at: [x, 0.2, 1.75], bevel: 0.05 });
    m.use('lack', k.trim).box(2.42, 0.16, 0.85, { at: [x, 2.92, 1.75], bevel: 0.03 });
    window(k, m, x, 0.5, 2.13, 1.5, 1.75);
    m.use('metall', k.door).box(0.95, 1.25, 0.06, { at: [x, 0.36, 2.24], bevel: 0.02 });
    steps(m, k, x, 2.7, 2.4);
    // Funkturm
    m.use(k.wallKind, k.wall); prism(m, ngon(8, 0.95, 1.4, -1.6), 0.2, 3.9, 0.8, 1.4, -1.6);
    for (const y of [2.6, 3.3]) { m.use('lack', k.trim); prism(m, ngon(8, 0.86, 1.4, -1.6), y, y + 0.12, 1, 1.4, -1.6, 0.01); }
    radarFoot(k, m);
    m.use('metall', '#c9ced0').cylinder(0.07, 0.03, 3.2, 8, { at: [2.55, 0.2, 0.6] });
    for (const y of [2.2, 2.7]) m.rod([2.3, y, 0.6], [2.8, y, 0.6], 0.02, 4);
    m.use('blech', '#8d948c').box(1.0, 0.8, 1.6, { at: [2.9, 0.2, 0.7], bevel: 0.05 });
    cooler(m, 2.9, 1.0, 0.9, 0.8);
    crate(m, 2.8, 0.2, 2.6, 0.45, 0.2, '#6a6f4b');
    flag(m, -3.35, 2.9, 0.2, 5.6);
  },

  /** Russland: gestaffelter Turmbau mit langen Flügeln, Lisenen und vergoldeter Spitze. */
  russland(k, m) {
    const x = -0.9;
    m.use('beton', k.stone).box(7.0, 0.4, 3.3, { at: [0, 0.2, -1.75], bevel: 0.05 });
    m.use(k.wallKind, k.wall).box(6.7, 1.75, 3.0, { at: [0, 0.5, -1.75], bevel: 0.04 });
    for (const s of SIDES) {
      m.use('beton', k.stone).box(1.75, 0.4, 2.6, { at: [s * 2.6, 0.2, 0.7], bevel: 0.05 });
      m.use(k.wallKind, k.wall).box(1.55, 1.75, 2.5, { at: [s * 2.6, 0.5, 0.6], bevel: 0.04 });
      roof(k, m, s * 2.6, 2.3, 0.5, 1.55, 2.6, 0.7, 0.18);
      window(k, m, s * 2.6, 1.05, 1.86, 0.8, 0.75);
      for (const z of [-0.1, 1.0]) window(k, m, s * 3.38, 1.05, z, 0.55, 0.65, s * PI / 2);
    }
    for (let i = 0; i < 9; i++) m.use('beton', k.stone, 1.08).box(0.16, 1.72, 0.14, { at: [-3.2 + i * 0.8, 0.5, -3.26], bevel: 0.02 });
    m.use('beton', k.stone, 1.1).box(6.95, 0.14, 3.25, { at: [0, 2.22, -1.75], bevel: 0.03 });
    // Mittelbau in drei Stufen
    for (const [w, d, y, h] of [[3.1, 2.7, 2.3, 1.35], [2.2, 2.0, 3.6, 1.3], [1.35, 1.25, 4.85, 1.0]] as const) {
      m.use(k.wallKind, k.wall, 1.02).box(w, h, d, { at: [x, y, -1.7], bevel: 0.04 });
      const n = Math.round(w / 0.45);
      for (let i = 0; i <= n; i++) m.use('beton', k.stone, 1.12).box(0.12, h, 0.1, { at: [x - w / 2 + 0.08 + (i * (w - 0.16)) / n, y, -1.7 + d / 2 + 0.03], bevel: 0.01 });
      for (let i = 0; i < n; i++) m.use('licht', k.light, 1, 0.5).box(0.2, h * 0.55, 0.03, { at: [x - w / 2 + 0.08 + ((i + 0.5) * (w - 0.16)) / n, y + h * 0.22, -1.7 + d / 2 + 0.01], bevel: 0 }).set({ glow: 0 });
      m.use('beton', k.stone, 1.12).box(w + 0.22, 0.13, d + 0.22, { at: [x, y + h - 0.04, -1.7], bevel: 0.03 });
      for (const sx of SIDES) for (const sz of SIDES) m.use('beton', k.stone, 1.05).lathe([[0.1, 0], [0.06, 0.2], [0.02, 0.42], [0, 0.44]], 8, { at: [x + sx * w * 0.47, y + h + 0.06, -1.7 + sz * d * 0.47] });
    }
    banner(m, x, 2.75, -0.24, 0.5, 0.9);
    m.use('blech', k.roof).lathe([[0.74, 0], [0.42, 0.35], [0.2, 1.0], [0.06, 1.7]], 8, { at: [x, 5.88, -1.7], rot: [0, PI / 8, 0] });
    m.use('metall', k.gold).lathe([[0.06, 0], [0.14, 0.1], [0.05, 0.24], [0.02, 1.0], [0, 1.02]], 10, { at: [x, 7.5, -1.7] });
    // Portikus
    m.use('beton', k.stone, 1.1).box(2.7, 0.2, 0.9, { at: [0, 2.1, 0.1], bevel: 0.03 }).box(2.9, 0.22, 1.1, { at: [0, 0.2, 0.15], bevel: 0.03 });
    for (let i = 0; i < 4; i++) m.use('beton', k.stone, 1.15).cylinder(0.14, 0.12, 1.75, 12, { at: [-1.1 + i * 0.735, 0.38, 0.38] });
    doorway(k, m, 0, -0.22, 1.0, 1.3);
    steps(m, k, 0, 1.2, 2.4);
    m.use('beton', k.wall).box(1.55, 1.75, 1.5, { at: [1.4, 2.3, -1.6], bevel: 0.05 });
    radarFoot(k, m);
    flag(m, 0, 3.2, 0.2, 5.4);
  },

  /** Europa: Glasriegel, der frei über dem Eingang schwebt, auf einem Sockel mit begrüntem Dach. */
  europa(k, m) {
    m.use('beton', '#b9b8b0').box(6.6, 0.3, 4.9, { at: [-0.1, 0.2, -1.0], bevel: 0.03 });
    m.use('holz', '#9a6b43').box(6.3, 1.5, 4.5, { at: [-0.1, 0.45, -1.1], bevel: 0.03 });
    for (let i = 0; i < 26; i++) m.use('holz', '#83583a', 0.9 + (i % 3) * 0.06).box(0.06, 1.46, 0.05, { at: [-3.15 + i * 0.244, 0.47, 1.16], bevel: 0 });
    glazing(m, 0.3, 0.6, 1.17, 2.6, 1.15, 0, true);
    for (const s of SIDES) glazing(m, -0.1 + s * 3.16, 0.8, -1.2, 2.6, 0.75, s * PI / 2);
    m.use('beton', k.wall).box(6.6, 0.16, 4.8, { at: [-0.1, 1.95, -1.1], bevel: 0.02 });
    // Dachgarten
    m.use('erde', '#5f7a3c').box(2.6, 0.12, 3.9, { at: [-1.85, 2.08, -1.2], bevel: 0.03 });
    for (let i = 0; i < 14; i++) m.use('stoff', i % 2 ? '#4f6d33' : '#6f8a45').lathe([[0.2, 0], [0.24, 0.12], [0.12, 0.3], [0, 0.34]], 8, { at: [-2.9 + ((i * 7) % 10) * 0.22, 2.18, -2.9 + ((i * 11) % 13) * 0.26] });
    // Schwebender Glasriegel
    m.use('beton', k.wall).box(2.6, 0.18, 5.6, { at: [0.35, 2.9, -0.1], bevel: 0.02 }).box(2.6, 0.18, 5.6, { at: [0.35, 4.15, -0.1], bevel: 0.02 });
    m.use('glas', GLASS).box(2.36, 1.1, 5.35, { at: [0.35, 3.07, -0.1], bevel: 0 });
    for (const s of SIDES) glazing(m, 0.35 + s * 1.19, 3.1, -0.1, 5.2, 1.0, s * PI / 2, s < 0);
    glazing(m, 0.35, 3.1, 2.58, 2.2, 1.0, 0, true);
    m.use('lack', 'T').box(2.62, 0.12, 5.62, { at: [0.35, 4.2, -0.1], bevel: 0.01 });
    m.use('lack', k.gold);
    for (const s of SIDES) m.rod([0.35 + s * 1.1, 0.4, 2.0], [0.35 + s * 0.8, 2.92, 1.7], 0.06, 7).rod([0.35 + s * 1.1, 0.4, 2.0], [0.35 + s * 1.1, 2.92, 2.4], 0.06, 7);
    m.use('beton', k.wall).box(1.6, 0.95, 1.8, { at: [0.35, 2.05, -1.9], bevel: 0.03 });
    for (const z of [-2.0, -1.0, 0]) m.use('glas', '#1b2f57').box(0.95, 0.05, 0.75, { at: [-0.1, 4.45, z + 0.3], rot: [0.3, 0, 0], bevel: 0 });
    // Runder Treppenturm aus Glas trägt das Radar
    m.use('glas', '#28505e').cylinder(0.82, 0.82, 3.7, 22, { at: [1.4, 0.2, -1.6], bevel: 0 });
    for (let i = 0; i < 12; i++) m.use('metall', '#c9ced0').rod([1.4 + sin((i / 12) * PI * 2) * 0.84, 0.3, -1.6 + cos((i / 12) * PI * 2) * 0.84], [1.4 + sin((i / 12) * PI * 2) * 0.84, 3.9, -1.6 + cos((i / 12) * PI * 2) * 0.84], 0.03, 4);
    m.use('beton', k.wall).cylinder(0.95, 0.95, 0.34, 22, { at: [1.4, 3.86, -1.6], bevel: 0.02 });
    m.use('metall', STEEL).cylinder(0.6, 0.55, 0.12, 16, { at: [1.4, 4.12, -1.6] });
    steps(m, k, 0.3, 1.9, 2.6, 2);
    for (const x of [-3.0, -2.3, -1.6]) m.use('beton', '#a7a498').box(0.5, 0.35, 0.5, { at: [x, 0.2, 2.7], bevel: 0.04 }).use('stoff', '#55753a').lathe([[0.2, 0], [0.32, 0.22], [0.2, 0.6], [0, 0.74]], 9, { at: [x, 0.52, 2.7] });
    flag(m, 3.3, 2.9, 0.2, 5.6);
  },

  /** Arabien: Wüstenfestung mit vier Rundtürmen, Torbau, Goldkuppel und Windturm. */
  arabien(k, m) {
    for (const [x, z, h] of [[-3.0, -3.0, 2.8], [2.75, -3.0, 2.8], [-3.0, 1.5, 2.5], [2.75, 1.5, 2.5]] as const) bastion(k, m, x, z, 0.72, h);
    for (const z of [-3.0, 1.5]) m.use(k.wallKind, k.wall).box(5.4, 1.9, 0.5, { at: [-0.1, 0.2, z], top: [1, 0.8], bevel: 0.03 });
    for (const x of [-3.0, 2.75]) m.use(k.wallKind, k.wall).box(0.5, 1.9, 4.2, { at: [x, 0.2, -0.75], top: [0.8, 1], bevel: 0.03 });
    for (let i = 0; i < 11; i++) for (const z of [-3.0, 1.5]) if (z < 0 || Math.abs(i - 5) > 2) m.share('zinne mauer', () => m.use(k.wallKind, k.wall, 1.05).box(0.22, 0.24, 0.2, { at: [-2.1 + i * 0.4, 2.08, z], top: [0.55, 1], bevel: 0.015 }));
    for (let i = 0; i < 8; i++) for (const x of [-3.0, 2.75]) m.share('zinne seite', () => m.use(k.wallKind, k.wall, 1.05).box(0.2, 0.24, 0.22, { at: [x, 2.08, -2.2 + i * 0.42], top: [1, 0.55], bevel: 0.015 }));
    // Innenhaus
    m.use(k.wallKind, k.wall, 1.02).box(3.7, 2.9, 3.0, { at: [-0.85, 0.2, -1.3], bevel: 0.04 });
    parapet(k, m, -0.85, 3.06, -1.3, 3.7, 3.0, true);
    for (const x of [-1.9, -0.85, 0.2]) window(k, m, x, 2.3, 0.21, 0.5, 0.42);
    dome(k, m, -0.65, 3.08, -1.0, 1.15, { drum: 0.45, paint: k.gold, ribs: 20 });
    // Windturm
    m.use(k.wallKind, k.wall).box(0.95, 5.4, 0.95, { at: [-2.35, 0.2, -2.2], top: [0.88, 0.88], bevel: 0.03 });
    for (const s of SIDES) for (const i of [-1, 0, 1]) m.use('metall', '#2a2118').box(0.13, 1.25, 0.02, { at: [-2.35 + i * 0.24, 4.05, -2.2 + s * 0.425], bevel: 0 }).box(0.02, 1.25, 0.13, { at: [-2.35 + s * 0.425, 4.05, -2.2 + i * 0.24], bevel: 0 });
    m.use('beton', k.stone, 1.1).box(1.05, 0.12, 1.05, { at: [-2.35, 5.56, -2.2], bevel: 0.02 });
    for (const y of [3.6, 5.3]) m.use('holz', '#6b4a2c').rod([-3.05, y, -2.2], [-1.65, y, -2.2], 0.03, 5);
    // Torbau
    m.use(k.wallKind, k.wall, 1.04).box(2.1, 2.7, 0.9, { at: [-0.1, 0.2, 1.65], bevel: 0.04 });
    m.use('lack', k.trim).box(2.2, 0.14, 1.0, { at: [-0.1, 2.72, 1.65], bevel: 0.02 });
    parapet(k, m, -0.1, 2.9, 1.65, 2.05, 0.9, true);
    window(k, m, -0.1, 0.3, 2.11, 1.15, 1.45);
    m.use('holz', k.door).box(0.95, 1.3, 0.06, { at: [-0.1, 0.24, 2.2], bevel: 0.02 });
    banner(m, -0.85, 1.0, 2.13, 0.26, 1.3);
    banner(m, 0.65, 1.0, 2.13, 0.26, 1.3);
    bastion(k, m, 1.4, -1.6, 0.85, 3.65);
    radarFoot(k, m);
    // Palmen vor dem Tor
    for (const [x, h] of [[-2.5, 1.9], [2.2, 1.6]] as const) {
      m.set({ late: true }).use('holz', '#7a5c3a').cylinder(0.11, 0.07, h, 8, { at: [x, 0.2, 2.9] });
      for (let i = 0; i < 8; i++) m.use('stoff', i % 2 ? '#55702f' : '#6a8439').box(0.16, 0.03, 0.85, { at: [x + sin(i * 0.785) * 0.4, h + 0.12, 2.9 + cos(i * 0.785) * 0.4], rot: [0.35, i * 0.785, 0], top: [0.5, 1], bevel: 0 });
      m.set({ late: false });
    }
    flag(m, 3.4, 3.1, 0.2, 5.6);
  },

  /** Indien: runder Säulengang aus rotem Sandstein mit weißer Kuppel, zwei Eckpavillons, Wasserbecken davor. */
  indien(k, m) {
    const [x, z] = [-0.45, -0.95];
    m.use('beton', k.stone).box(7.1, 0.35, 5.2, { at: [0, 0.2, -0.95], bevel: 0.05 });
    m.use(k.wallKind, k.wall).cylinder(2.05, 2.05, 1.9, 32, { at: [x, 0.5, z], bevel: 0.02 });
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * PI * 2;
      m.share('saeule', () => m.use('beton', k.stone, 1.08).cylinder(0.13, 0.1, 1.75, 10, { at: [x + sin(a) * 2.42, 0.52, z + cos(a) * 2.42] }));
      if (i % 2) m.use('licht', k.light, 1, 0.45).box(0.3, 0.8, 0.03, { at: [x + sin(a) * 2.06, 0.9, z + cos(a) * 2.06], rot: [0, a, 0], bevel: 0 }).set({ glow: 0 });
    }
    m.use(k.wallKind, k.wall, 0.92).cylinder(2.72, 2.62, 0.3, 32, { at: [x, 2.25, z], bevel: 0.03 });
    m.use('beton', k.stone, 1.1).cylinder(2.8, 2.8, 0.08, 32, { at: [x, 2.53, z], bevel: 0.01 });
    m.use('lack', 'T').cylinder(2.68, 2.68, 0.08, 32, { at: [x, 2.36, z], bevel: 0 });
    for (let i = 0; i < 24; i++) m.share('gelaender', () => m.use(k.wallKind, k.wall, 1.05).box(0.2, 0.3, 0.12, { at: [x + sin((i / 24) * PI * 2) * 2.62, 2.58, z + cos((i / 24) * PI * 2) * 2.62], rot: [0, (i / 24) * PI * 2, 0], bevel: 0.02 }));
    dome({ ...k, wall: k.stone }, m, x, 2.58, z, 1.55, { drum: 0.65, paint: k.roof, ribs: 18 });
    // Flügel mit Pavillons
    for (const s of SIDES) {
      m.use(k.wallKind, k.wall).box(1.35, 1.7, 1.5, { at: [s * 2.8, 0.5, 0.65], bevel: 0.04 });
      m.use('beton', k.stone, 1.1).box(1.75, 0.09, 1.9, { at: [s * 2.8, 2.05, 0.65], top: [0.92, 0.92], bevel: 0.02 });
      window(k, m, s * 2.8, 0.85, 1.41, 0.7, 0.8);
      for (const sx of SIDES) for (const sz of SIDES) m.use('beton', k.wall).cylinder(0.08, 0.07, 0.8, 8, { at: [s * 2.8 + sx * 0.45, 2.14, 0.65 + sz * 0.45] });
      m.use('beton', k.stone, 1.08).box(1.35, 0.08, 1.35, { at: [s * 2.8, 2.92, 0.65], top: [0.9, 0.9], bevel: 0.02 });
      dome(k, m, s * 2.8, 2.98, 0.65, 0.5, { drum: 0.06, ribs: 10 });
    }
    m.use(k.wallKind, k.wall).box(1.5, 3.4, 1.5, { at: [1.4, 0.5, -1.9], bevel: 0.04 });
    m.use('beton', k.stone, 1.1).box(1.85, 0.1, 1.85, { at: [1.4, 3.3, -1.9], top: [0.9, 0.9], bevel: 0.02 });
    radarFoot(k, m);
    doorway(k, m, x, 1.12, 1.1, 1.35);
    steps(m, k, x, 2.0, 2.0);
    // Wasserbecken
    m.use('beton', k.stone, 0.95).box(1.5, 0.16, 1.0, { at: [x, 0.2, 3.05], bevel: 0.03 });
    m.use('glas', '#2f6d7a').box(1.25, 0.03, 0.76, { at: [x, 0.35, 3.05], bevel: 0 });
    for (const s of SIDES) m.use('stoff', '#55753a').lathe([[0.16, 0], [0.24, 0.2], [0.14, 0.8], [0, 1.0]], 9, { at: [x + s * 1.3, 0.2, 3.05] });
    flag(m, 3.35, 2.9, 0.2, 5.6);
  },

  /** Pakistan: Bergbunker. Schräge Betonfront vor gewachsenem Fels, darüber drei weiße Schalen. */
  pakistan(k, m) {
    rock(m, -2.0, -2.2, 3.6, 3.0, 3.4, 1);
    rock(m, 0.4, -2.5, 3.6, 2.6, 2.9, 4);
    rock(m, 2.6, -2.0, 2.4, 3.2, 2.3, 2);
    rock(m, -3.1, 0.2, 1.5, 2.2, 1.4, 5);
    rock(m, 3.1, 0.6, 1.4, 1.9, 1.0, 3);
    // Bunkerfront
    m.use('beton', k.stone, 0.95).loft([[-2.9, -1.6], [2.7, -1.6], [2.7, 1.4], [-2.9, 1.4]], 0.2, [[-2.3, -1.6], [2.1, -1.6], [2.1, 0.55], [-2.3, 0.55]], 1.95, { bevel: 0.05 });
    m.use('beton', k.wall).box(4.6, 0.2, 2.4, { at: [-0.1, 1.92, -0.6], bevel: 0.04 });
    for (const x of [-2.0, 1.8]) m.use('metall', '#0d0e0f').box(0.95, 0.17, 0.4, { at: [x, 1.15, 0.93], bevel: 0 }).use('beton', k.wall).box(1.2, 0.12, 0.6, { at: [x, 1.34, 0.95], bevel: 0.02 });
    // Portal mit Flügelwänden
    m.use('beton', k.wall).box(1.9, 1.7, 0.9, { at: [-0.1, 0.2, 1.3], bevel: 0.05 });
    m.use('metall', k.door).box(1.15, 1.25, 0.08, { at: [-0.1, 0.22, 1.77], bevel: 0.02 });
    for (let i = 0; i < 4; i++) m.use('metall', STEEL).box(1.1, 0.05, 0.05, { at: [-0.1, 0.42 + i * 0.27, 1.82], bevel: 0 });
    for (const s of SIDES) m.use('beton', k.wall, 0.95).loft([[-0.1 + s * 1.0 - 0.1, 1.3], [-0.1 + s * 1.0 + 0.1, 1.3], [-0.1 + s * 1.5 + 0.1, 2.9], [-0.1 + s * 1.5 - 0.1, 2.9]], 0.2, [[-0.1 + s * 1.0 - 0.1, 1.3], [-0.1 + s * 1.0 + 0.1, 1.3], [-0.1 + s * 1.4 + 0.1, 2.55], [-0.1 + s * 1.4 - 0.1, 2.55]], [1.75, 1.75, 0.6, 0.6], { bevel: 0.02 });
    banner(m, -0.1, 1.6, 1.78, 1.7, 0.18);
    // Drei Schalen über der Lagehalle
    for (let i = 0; i < 3; i++) {
      const a = -0.35 + (i - 1) * 1.15;
      m.group({ at: [-0.95, 2.1, -0.75], rot: [0, a, 0] }, () => {
        for (let j = 0; j < 6; j++) {
          const [t, u] = [j / 6, (j + 1) / 6];
          const w = (v: number): number => 1.35 * cos(v * PI * 0.48) + 0.05;
          const p = (v: number): [number, number] => [1.35 - v * 1.25 - sin(v * PI) * 0.1, 2.5 * sin(v * PI * 0.5)];
          const [q, r] = [p(t), p(u)];
          m.use('beton', '#f0ede4', 1 - j * 0.015).loft([[-w(t), q[0]], [w(t), q[0]], [w(t), q[0] - 0.09], [-w(t), q[0] - 0.09]].reverse() as unknown as P2[], q[1], [[-w(u), r[0]], [w(u), r[0]], [w(u), r[0] - 0.09], [-w(u), r[0] - 0.09]].reverse() as unknown as P2[], r[1], { bevel: 0 });
        }
        glazing(m, 0, 0.05, 1.1, 1.9, 0.5, 0, true);
        return m;
      });
    }
    m.use('beton', k.wall).cylinder(1.0, 0.85, 2.4, 10, { at: [1.4, 1.5, -1.6], bevel: 0.05 });
    m.use('lack', k.trim).cylinder(0.9, 0.9, 0.14, 10, { at: [1.4, 3.3, -1.6], bevel: 0.01 });
    radarFoot(k, m);
    for (const x of [-2.9, 2.5]) m.use('stoff', '#4b6237').lathe([[0.22, 0], [0.3, 0.2], [0.12, 0.9], [0, 1.25]], 9, { at: [x, 0.2, 2.5] });
    flag(m, 3.35, 3.0, 0.2, 5.4);
  },

  /** Japan: Burg auf geböschtem Steinsockel, seitlich versetzter Bergfried, überdachter Gang zum Radarturm. */
  japan(k, m) {
    // Sockel aus Bruchstein
    m.use('beton', '#77756f').loft([[-3.6, -3.6], [3.4, -3.6], [3.4, 1.3], [-3.6, 1.3]], 0.2, [[-3.15, -3.15], [2.95, -3.15], [2.95, 0.75], [-3.15, 0.75]], 1.45, { bevel: 0.04 });
    for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) if (Math.abs(i - 5) > 1 || r > 2) m.share(`stein ${i % 3}`, () => m.use('beton', '#85827a', 0.85 + ((i * 5 + r * 3) % 5) * 0.07).box(0.72, 0.27, 0.12, { at: [-3.05 + i * 0.73 + (r % 2) * 0.2, 0.26 + r * 0.3, 1.24 - r * 0.13], rot: [-0.4, 0, 0], bevel: 0.05 }));
    const x = -1.45;
    const z = -1.35;
    for (const [w, d, y, h, up] of [[3.3, 3.1, 1.45, 1.05, 0.5], [2.5, 2.3, 2.85, 0.9, 0.46], [1.7, 1.55, 4.1, 0.8, 0.85]] as const) {
      m.use(k.wallKind, k.wall).box(w, h, d, { at: [x, y, z], bevel: 0.02 });
      m.use('holz', k.trim).box(w + 0.06, 0.24, d + 0.06, { at: [x, y, z], bevel: 0.01 });
      const n = Math.round(w / 0.55);
      for (let i = 0; i < n; i++) m.use('licht', k.light, 1, 0.5).box(0.26, 0.34, 0.03, { at: [x - w / 2 + ((i + 0.5) * w) / n, y + 0.42, z + d / 2 + 0.01], bevel: 0 }).set({ glow: 0 });
      hip(k, m, x, y + h + 0.06, z, w, d, up, 0.42, 0.4);
    }
    for (const s of SIDES) m.use('metall', k.gold).lathe([[0.05, 0], [0.1, 0.1], [0.03, 0.3], [0, 0.34]], 8, { at: [x + s * 0.3, 5.78, z] });
    // Gang und Seitenturm
    m.use(k.wallKind, k.wall).box(1.6, 0.8, 1.4, { at: [0.5, 1.45, -1.5], bevel: 0.02 });
    hip(k, m, 0.5, 2.32, -1.5, 1.4, 1.4, 0.35, 0.2, 0);
    m.use(k.wallKind, k.wall).box(1.75, 1.95, 1.75, { at: [1.4, 1.45, -1.6], bevel: 0.03 });
    m.use('holz', k.trim).box(1.82, 0.26, 1.82, { at: [1.4, 1.45, -1.6], bevel: 0.01 });
    for (const y of [2.0]) glazing(m, 1.4, y, -0.72, 1.2, 0.5, 0, true);
    m.use('beton', k.roof).loft([[0.1, -2.9], [2.7, -2.9], [2.7, -0.3], [0.1, -0.3]], 3.38, [[0.65, -2.35], [2.15, -2.35], [2.15, -0.85], [0.65, -0.85]], 3.72, { bevel: 0.01 });
    m.use('beton', k.stone).box(1.5, 0.3, 1.5, { at: [1.4, 3.7, -1.6], bevel: 0.03 });
    m.use('metall', STEEL).cylinder(0.6, 0.55, 0.14, 16, { at: [1.4, 3.98, -1.6] });
    // Treppe und Tor
    for (let i = 0; i < 7; i++) m.use('beton', '#8f8c84').box(1.4, 0.18, 0.3, { at: [0.6, 0.2 + i * 0.17, 2.35 - i * 0.24], bevel: 0.02 });
    for (const s of SIDES) m.use('lack', 'T').cylinder(0.11, 0.1, 2.0, 12, { at: [0.6 + s * 0.95, 0.2, 2.75] });
    m.use('holz', k.trim).box(2.6, 0.14, 0.24, { at: [0.6, 2.2, 2.75], bevel: 0.03 }).use('lack', 'T').box(2.1, 0.1, 0.14, { at: [0.6, 1.8, 2.75], bevel: 0.02 });
    for (const [px, pz] of [[-2.7, 2.5], [-1.6, 2.9]] as const) {
      m.use('beton', '#8f8c84').box(0.5, 0.2, 0.4, { at: [px, 0.2, pz], bevel: 0.08 });
      m.use('holz', '#5b4028').rod([px, 0.3, pz], [px + 0.15, 0.85, pz], 0.05, 6);
      m.use('stoff', '#486338').lathe([[0.36, 0], [0.4, 0.1], [0.14, 0.28], [0, 0.3]], 9, { at: [px + 0.15, 0.8, pz] });
    }
    flag(m, 3.3, 2.7, 0.2, 5.4);
  },

  /** Afrika: Gruppe runder Lehmtürme mit Strohdächern, verbunden durch geschwungene Mauern. */
  afrika(k, m) {
    mudTower(k, m, -0.9, -1.4, 1.5, 3.5);
    mudTower(k, m, -2.75, -2.6, 0.9, 2.3);
    mudTower(k, m, -2.7, 0.35, 1.0, 1.9);
    mudTower(k, m, 0.95, 0.65, 0.95, 1.7);
    mudTower(k, m, 2.9, -0.2, 0.75, 1.5);
    // Radarturm ohne Dach
    m.use('beton', k.wall).lathe([[1.15, 0.2], [1.05, 1.6], [0.86, 3.8], [0.7, 3.85]], 22, { at: [1.4, 0, -1.6] });
    m.use('holz', '#5b4028');
    for (const y of [1.8, 2.5, 3.2]) for (let i = 0; i < 10; i++) m.rod([1.4 + sin(i * 0.628) * 0.7, y, -1.6 + cos(i * 0.628) * 0.7], [1.4 + sin(i * 0.628) * 1.22, y, -1.6 + cos(i * 0.628) * 1.22], 0.03, 5);
    m.use('lack', 'T').cylinder(0.93, 0.91, 0.18, 22, { at: [1.4, 3.42, -1.6], bevel: 0.01 });
    radarFoot(k, m, 3.8);
    // Mauern dazwischen
    for (const [x0, z0, x1, z1, h] of [[-2.7, 0.35, 0.95, 0.65, 1.15], [0.95, 0.65, 2.9, -0.2, 1.0], [2.9, -0.2, 1.8, -2.4, 1.0], [-2.75, -2.6, -2.7, 0.35, 1.2]] as const) {
      const len = Math.hypot(x1 - x0, z1 - z0);
      m.use('beton', k.wall, 0.96).box(len, h, 0.42, { at: [(x0 + x1) / 2, 0.2, (z0 + z1) / 2], rot: [0, -Math.atan2(z1 - z0, x1 - x0), 0], top: [1, 0.6], bevel: 0.1 });
    }
    m.use('beton', k.wall, 1.05).box(1.5, 1.75, 0.7, { at: [-0.9, 0.2, 0.62], top: [0.86, 0.8], bevel: 0.12 });
    m.use('holz', k.door).box(0.85, 1.2, 0.08, { at: [-0.9, 0.22, 0.98], bevel: 0.03 });
    for (const s of SIDES) m.use('beton', k.wall, 1.08).cylinder(0.16, 0.05, 0.6, 8, { at: [-0.9 + s * 0.55, 1.85, 0.62] });
    for (const [a, w] of [[-0.6, 0.3], [0.6, 0.3]] as const) window(k, m, -0.9 + sin(a) * 1.4, 2.0, -1.4 + cos(a) * 1.4, w, 0.45, a);
    window(k, m, -2.7, 0.9, 1.32, 0.34, 0.4);
    window(k, m, 0.95, 0.85, 1.57, 0.34, 0.4);
    // Gemusterte Bänder
    for (const [x, z, r, y] of [[-0.9, -1.4, 1.36, 2.7], [-2.7, 0.35, 0.94, 1.35], [0.95, 0.65, 0.9, 1.2]] as const) for (let i = 0; i < 16; i++) m.share('raute', () => m.use('beton', k.trim).box(0.13, 0.13, 0.05, { at: [x + sin(i * 0.3927) * r, y, z + cos(i * 0.3927) * r], rot: [0, i * 0.3927, PI / 4], bevel: 0 }));
    // Schirmakazie
    m.use('holz', '#6b5033').rod([2.6, 0.2, 2.5], [2.8, 1.5, 2.4], 0.08, 7).rod([2.8, 1.5, 2.4], [2.3, 2.1, 2.3], 0.045, 5).rod([2.8, 1.5, 2.4], [3.2, 2.1, 2.5], 0.045, 5);
    m.use('stoff', '#66803b').lathe([[0.4, 0], [1.0, 0.12], [0.8, 0.34], [0, 0.42]], 12, { at: [2.75, 2.05, 2.4] });
    crate(m, -2.9, 0.2, 2.3, 0.45, 0.4, '#7a6440');
    flag(m, -3.3, 3.0, 0.2, 5.4);
  },

  /** Südamerika: Stufenpyramide mit breiter Treppe, obenauf die Lagezentrale mit Ziegeldach. */
  suedamerika(k, m) {
    const [x, z] = [-0.5, -0.85];
    const tiers = [[6.3, 5.4, 0.85], [5.0, 4.2, 0.8], [3.8, 3.1, 0.75]] as const;
    let y = 0.2;
    for (const [w, d, h] of tiers) {
      m.use('beton', k.stone, 0.95).box(w, h, d, { at: [x, y, z], top: [0.93, 0.92], bevel: 0.04 });
      m.use('beton', k.stone, 1.12).box(w * 0.95, 0.12, d * 0.95, { at: [x, y + h - 0.06, z], bevel: 0.03 });
      const n = Math.round(w / 0.7);
      for (let i = 0; i < n; i++) if (Math.abs(-w / 2 + ((i + 0.5) * w) / n) > 1.0) m.share('relief', () => m.use('beton', k.stone, 0.78).box(0.36, 0.3, 0.08, { at: [x - w / 2 + ((i + 0.5) * w) / n, y + h * 0.3, z + d * 0.485], bevel: 0.03 }));
      y += h;
    }
    // Freitreppe über alle Stufen
    for (let i = 0; i < 12; i++) m.use('beton', k.wall, 0.95 + (i % 2) * 0.05).box(1.5, 0.2, 0.4, { at: [x, 0.2 + i * 0.2, 2.85 - i * 0.2], bevel: 0.01 });
    for (const s of SIDES) for (let i = 0; i < 4; i++) m.use('beton', k.stone, 1.08).box(0.26, 0.75, 0.75, { at: [x + s * 0.9, 0.2 + i * 0.6, 2.65 - i * 0.6], bevel: 0.03 });
    // Lagezentrale
    m.use(k.wallKind, k.wall).box(2.7, 1.15, 2.1, { at: [x, 2.6, z - 0.15], bevel: 0.03 });
    for (const s of SIDES) glazing(m, x + s * 0.9, 2.85, z + 0.92, 0.65, 0.6, 0, true);
    m.use('holz', k.door).box(0.6, 0.95, 0.06, { at: [x, 2.62, z + 0.92], bevel: 0.02 });
    roof(k, m, x, 3.82, z - 0.15, 2.7, 2.1, 0.85, 0.3);
    banner(m, x, 3.62, z + 0.95, 2.4, 0.14);
    for (const s of SIDES) {
      m.use('beton', k.stone, 1.1).lathe([[0.22, 0], [0.3, 0.1], [0.2, 0.24], [0.26, 0.34]], 10, { at: [x + s * 1.25, 1.85, z + 1.95] });
      m.use('licht', '#ffb45e', 1, 1).lathe([[0.18, 0], [0.12, 0.16], [0, 0.34]], 8, { at: [x + s * 1.25, 2.18, z + 1.95] }).set({ glow: 0 });
    }
    m.use('beton', k.wall).box(1.6, 3.7, 1.6, { at: [1.4, 0.2, -1.6], top: [0.92, 0.92], bevel: 0.05 });
    m.use('beton', k.stone, 1.1).box(1.65, 0.12, 1.65, { at: [1.4, 3.05, -1.6], bevel: 0.03 });
    radarFoot(k, m);
    // Dschungel am Fuß
    for (let i = 0; i < 9; i++) m.use('stoff', i % 2 ? '#3f6a30' : '#5b8238').lathe([[0.24, 0], [0.36, 0.16], [0.2, 0.42], [0, 0.5]], 8, { at: [2.95 + sin(i * 2.4) * 0.4, 0.2, -0.4 + i * 0.36] });
    for (const [px, pz, h] of [[-3.3, 2.4, 2.1], [3.2, 3.0, 1.8]] as const) {
      m.use('holz', '#7a5c3a').cylinder(0.1, 0.06, h, 8, { at: [px, 0.2, pz] });
      for (let i = 0; i < 7; i++) m.use('stoff', i % 2 ? '#4a742f' : '#5f8a3a').box(0.18, 0.03, 0.8, { at: [px + sin(i * 0.9) * 0.36, h + 0.14, pz + cos(i * 0.9) * 0.36], rot: [0.4, i * 0.9, 0], top: [0.5, 1], bevel: 0 });
    }
    flag(m, 2.3, 2.9, 0.2, 5.4);
  },
};

/* ---------- Fabriken ---------- */

const FACTORY: Record<string, Plan> = {
  /** Türkei: Betongewölbe mit außen liegenden Bogenrippen, seitlich ein Prüfstand. */
  tuerkei(k, m) {
    const { front, z, d } = hall(k, m, { w: 6.1, h: 2.45, wall: '#cfc8b8' });
    vault(m, 0, 2.6, z, 6.3, d + 0.25, 1.75, '#c9c4b6', 14, 'beton');
    for (const at of [front - 0.02, z - d / 2]) m.use('beton', '#d6d1c4'), lunette(m, 0, 2.6, at, 6.1, 1.7, 0.12, 14);
    glazing(m, 0, 2.95, front + 0.12, 3.0, 0.8, 0, true);
    for (let i = 0; i < 5; i++) {
      const rz = z - d / 2 + 0.15 + (i * (d - 0.3)) / 4;
      m.use('beton', k.stone, 1.08); rib(m, 2.6, rz, 6.75, 2.0, 0.13, 14);
      for (const s of SIDES) m.box(0.34, 2.5, 0.34, { at: [s * 3.38, 0.2, rz], top: [0.75, 0.9], bevel: 0.04 });
    }
    for (const s of SIDES) for (let i = 0; i < 4; i++) glazing(m, s * 3.16, 1.3, z - 1.95 + i * 1.28, 0.8, 0.65, s * PI / 2, i % 2 === 0);
    for (const x of [-1.1, 0, 1.1]) m.use('metall', '#a9aeac').cylinder(0.17, 0.17, 0.4, 12, { at: [x, 4.3 - Math.abs(x) * 0.12, z - 1.4] }).lathe([[0.27, 0], [0.2, 0.12], [0, 0.18]], 12, { at: [x, 4.68 - Math.abs(x) * 0.12, z - 1.4] });
    flag(m, 3.45, 3.3, 0.2, 4.6);
  },

  /** Russland: hohes Mittelschiff mit Lichtband, niedrige Seitenschiffe, Kranbahn außen, ein mächtiger Schlot. */
  russland(k, m) {
    const { front, z, d } = hall(k, m, { h: 2.6, wall: k.brick });
    for (const s of SIDES) {
      m.use('blech', k.roof).box(1.75, 0.14, d + 0.2, { at: [s * 2.65, 2.72, z], rot: [0, 0, -s * 0.16], bevel: 0.02 });
      for (let i = 0; i < 5; i++) m.use('beton', k.wall).box(0.3, 2.5, 0.4, { at: [s * 3.5, 0.2, z - 2.4 + i * 1.2], top: [0.6, 1], bevel: 0.03 });
      for (let i = 0; i < 4; i++) window(k, m, s * 3.55, 1.2, z - 1.8 + i * 1.2, 0.6, 0.7, s * PI / 2);
      m.use('beton', k.wall).box(0.14, 1.25, d, { at: [s * 1.85, 2.7, z], bevel: 0.02 });
      glazing(m, s * 1.93, 3.1, z, 4.6, 0.55, s * PI / 2, true);
    }
    for (const at of [front, z - d / 2]) m.use('beton', k.wall).loft([[-1.9, 0], [1.9, 0], [1.9, -1.25], [0, -2.0], [-1.9, -1.25]].reverse() as unknown as P2[], 0, [[-1.9, 0], [1.9, 0], [1.9, -1.25], [0, -2.0], [-1.9, -1.25]].reverse() as unknown as P2[], 0.14, { at: [0, 2.7, at - 0.07], rot: FORWARD, bevel: 0 });
    for (const s of SIDES) m.use('blech', k.roof).box(2.2, 0.13, d + 0.4, { at: [s * 1.0, 4.27, z], rot: [0, 0, -s * 0.375], bevel: 0.02 });
    for (const s of SIDES) for (let i = 0; i < 9; i++) m.use('blech', k.roof, 0.78).box(2.18, 0.05, 0.05, { at: [s * 1.0, 4.4, z - 2.5 + i * 0.625], rot: [0, 0, -s * 0.375], bevel: 0 });
    glazing(m, 0, 3.1, front + 0.08, 2.4, 0.6, 0, true);
    stack(k, m, -2.85, -3.0, 0.2, 6.4, 0.52);
    for (const y of [3.4, 5.4]) m.use('lack', 'T').cylinder(0.46 - y * 0.016, 0.455 - y * 0.016, 0.3, 16, { at: [-2.85, y, -3.0], bevel: 0 });
    ladder(m, -2.35, -3.0, 0.2, 5.6, 0, 0);
    // Kohlenbunker
    m.use('metall', '#5e4a3c').box(1.1, 1.3, 1.1, { at: [3.0, 3.0, -2.9], top: [1.2, 1.2], bevel: 0.04 });
    for (const s of SIDES) m.use('metall', STEEL).rod([3.0 + s * 0.45, 2.7, -2.5], [3.0 + s * 0.45, 3.1, -2.5], 0.06, 6);
    flag(m, 3.45, 3.3, 0.2, 4.6);
  },

  /** Europa: weiße Halle, deren Dach an gelben Masten hängt. Glasfassade, Solarfeld, Oberlichter. */
  europa(k, m) {
    const { front, z, d, h, w } = hall(k, m, { h: 2.9, wall: '#e6e5df', pier: '#8f979b', kind: 'blech' });
    m.use('blech', '#d9dad5').box(w + 0.5, 0.22, d + 0.5, { at: [0, h + 0.3, z], bevel: 0.04 });
    m.use('lack', 'T').box(w + 0.54, 0.09, d + 0.54, { at: [0, h + 0.36, z], bevel: 0.01 });
    for (const s of SIDES) {
      glazing(m, s * 2.78, 0.6, front + 0.12, 1.0, 2.2, 0, true);
      glazing(m, s * (w / 2 + 0.1), 1.9, z, 4.8, 0.7, s * PI / 2);
    }
    // Masten mit Seilen
    for (const s of SIDES) for (const at of [-2.6, 0.7]) {
      m.use('lack', k.gold).cylinder(0.11, 0.08, 5.0, 10, { at: [s * 3.6, 0.2, at] });
      m.use('metall', '#c9ced0');
      for (const x of [0.6, 1.9]) m.rod([s * 3.6, 5.1, at], [s * x, h + 0.52, at], 0.025, 5);
      m.rod([s * 3.6, 5.1, at], [s * 3.75, 0.2, at + 0.9], 0.025, 5);
      m.use('lack', k.gold).box(3.5, 0.12, 0.14, { at: [s * 1.8, h + 0.5, at], bevel: 0.02 });
    }
    for (const x of [-1.7, 0, 1.7]) for (const at of [-1.8, -0.4]) m.use('glas', '#2c5a68').lathe([[0.36, 0], [0.3, 0.14], [0.16, 0.22], [0, 0.24]], 14, { at: [x, h + 0.52, at] });
    for (const x of [-2.2, -0.75, 0.75, 2.2]) m.use('glas', '#1b2f57').box(1.2, 0.05, 0.85, { at: [x, h + 0.72, -3.0], rot: [0.35, 0, 0], bevel: 0 });
    m.use('metall', '#c9ced0').cylinder(0.16, 0.16, 1.9, 12, { at: [2.7, h + 0.4, 0.0] }).cylinder(0.16, 0.16, 1.9, 12, { at: [3.1, h + 0.4, 0.0] });
    flag(m, 3.45, 3.3, 0.2, 4.6);
  },

  /** Arabien: Lehmmauern mit Gittern, darüber ein helles Zeltdach mit zwei Spitzen. */
  arabien(k, m) {
    const { front, z, d, h, w } = hall(k, m, { h: 2.5, w: 6.6 });
    for (const [x, at] of [[-1.7, z], [1.7, z]] as const) {
      const foot: P2[] = [[x - 1.75, at - 2.85], [x + 1.75, at - 2.85], [x + 1.75, at + 2.85], [x - 1.75, at + 2.85]];
      let [y, p] = [h + 0.25, foot];
      for (const [s, up] of [[0.72, 0.42], [0.46, 0.55], [0.22, 0.75], [0.07, 0.8]] as const) {
        const next = scaled(foot, s, x, at);
        m.use('stoff', '#eadfc6', 1.0).loft(p, y, next, y + up, { bevel: 0 });
        [y, p] = [y + up, next];
      }
      m.use('metall', STEEL).cylinder(0.07, 0.05, 0.6, 8, { at: [x, y - 0.1, at] });
      m.use('lack', 'T').lathe([[0.3, 0], [0.18, 0.1], [0.06, 0.24]], 10, { at: [x, y - 0.12, at] });
      for (const sx of SIDES) for (const sz of SIDES) m.use('metall', '#d8d2c2').rod([x + sx * 1.75, h + 0.25, at + sz * 2.85], [x, y, at], 0.03, 4);
    }
    for (const s of SIDES) for (let i = 0; i < 4; i++) {
      window(k, m, s * (w / 2 + 0.1), 1.0, z - 1.9 + i * 1.27, 0.65, 0.85, s * PI / 2);
    }
    for (const s of SIDES) bastion(k, m, s * 2.9, front + 0.05, 0.62, 2.9);
    // Lüftungstürme hinten
    for (const s of SIDES) {
      m.use(k.wallKind, k.wall).box(0.8, 4.6, 0.8, { at: [s * 3.05, 0.2, z - d / 2 + 0.2], top: [0.9, 0.9], bevel: 0.03 });
      for (const i of [-1, 0, 1]) m.use('metall', '#2a2118').box(0.11, 0.9, 0.03, { at: [s * 3.05 + i * 0.2, 3.6, z - d / 2 + 0.57], bevel: 0 });
      m.use('beton', k.stone, 1.1).box(0.9, 0.1, 0.9, { at: [s * 3.05, 4.76, z - d / 2 + 0.2], bevel: 0.02 });
    }
    flag(m, 3.45, 3.3, 0.2, 4.6);
  },

  /** Indien: Klinkerwerk mit quer liegenden Scheds, achteckigem Schlot und Wasserturm. */
  indien(k, m) {
    const { front, z, h } = hall(k, m, { h: 2.6, wall: k.brick, pier: k.stone });
    // Scheds quer: Glas zeigt nach rechts
    for (let i = 0; i < 5; i++) {
      const x = -2.75 + i * 1.375;
      m.share('sched', () => {
        m.use('blech', '#8d9492').loft([[x - 0.68, z - 2.65], [x + 0.68, z - 2.65], [x + 0.68, z + 2.65], [x - 0.68, z + 2.65]], h + 0.2, [[x + 0.56, z - 2.65], [x + 0.68, z - 2.65], [x + 0.68, z + 2.65], [x + 0.56, z + 2.65]], h + 1.15, { bevel: 0.01 });
        m.use('glas', '#4a7886').box(0.03, 0.62, 5.0, { at: [x + 0.69, h + 0.38, z], bevel: 0 });
        m.use('metall', '#d3d6d3');
        for (let b = 0; b < 9; b++) m.box(0.03, 0.62, 0.035, { at: [x + 0.705, h + 0.38, z - 2.4 + b * 0.6], bevel: 0 });
      });
    }
    // Schaufront mit Giebelbögen
    m.use('beton', k.stone, 1.06).box(7.1, 0.3, 0.3, { at: [0, h + 0.2, front], bevel: 0.03 });
    for (const s of SIDES) {
      m.use(k.wallKind, k.wall).box(1.15, 3.6, 0.6, { at: [s * 2.9, 0.2, front + 0.1], bevel: 0.03 });
      window(k, m, s * 2.9, 1.0, front + 0.42, 0.65, 0.9);
      dome(k, m, s * 2.9, 3.8, front + 0.1, 0.42, { drum: 0.16, ribs: 10 });
      for (let i = 0; i < 4; i++) window(k, m, s * 3.55, 1.1, z - 1.95 + i * 1.3, 0.7, 0.8, s * PI / 2);
    }
    m.use('beton', k.brick); prism(m, ngon(8, 0.5, -3.0, -3.05), 0.2, 6.3, 0.62, -3.0, -3.05);
    m.use('beton', k.stone, 1.08); prism(m, ngon(8, 0.42, -3.0, -3.05), 6.2, 6.42, 1, -3.0, -3.05);
    m.use('lack', 'T'); prism(m, ngon(8, 0.41, -3.0, -3.05), 5.0, 5.25, 0.98, -3.0, -3.05, 0);
    // Wasserturm
    for (let i = 0; i < 4; i++) m.use('metall', STEEL).rod([3.0 + sin(i * 1.571 + 0.785) * 0.5, 2.7, -2.9 + cos(i * 1.571 + 0.785) * 0.5], [3.0 + sin(i * 1.571 + 0.785) * 0.4, 4.5, -2.9 + cos(i * 1.571 + 0.785) * 0.4], 0.06, 6);
    m.use('metall', '#a7aca6').lathe([[0.1, 0], [0.62, 0.25], [0.66, 0.4], [0.66, 1.0], [0.4, 1.25], [0, 1.32]], 18, { at: [3.0, 4.35, -2.9] });
    flag(m, 3.45, 3.3, 0.2, 4.6);
  },

  /** Pakistan: Werk im Berg. Betonportal vor dem Fels, Lüftungsschächte im Hang. */
  pakistan(k, m) {
    const { front, z, h } = hall(k, m, { h: 2.6, wall: '#b9b09c', w: 6.4 });
    m.use('beton', k.stone, 0.92).box(6.6, 0.3, 5.3, { at: [0, h + 0.2, z], bevel: 0.05 });
    rock(m, -1.9, -2.2, 3.6, 3.0, 2.1, 3, 2.9);
    rock(m, 1.2, -2.4, 4.0, 2.7, 1.6, 1, 2.9);
    rock(m, 0.0, -0.6, 4.4, 2.2, 0.75, 6, 2.9);
    for (const s of SIDES) {
      rock(m, s * 3.35, -2.2, 1.4, 3.0, 2.9, s > 0 ? 2 : 5);
      rock(m, s * 3.4, 0.0, 1.1, 2.0, 1.9, s > 0 ? 7 : 4);
      // Flügelmauern leiten in das Tor
      m.use('beton', k.wall).loft([[s * 2.3 - 0.16, front], [s * 2.3 + 0.16, front], [s * 3.3 + 0.16, front + 1.9], [s * 3.3 - 0.16, front + 1.9]], 0.2, [[s * 2.3 - 0.13, front], [s * 2.3 + 0.13, front], [s * 3.05 + 0.13, front + 1.45], [s * 3.05 - 0.13, front + 1.45]], [2.9, 2.9, 0.9, 0.9], { bevel: 0.02 });
      m.use('metall', '#a9aeac').cylinder(0.24, 0.24, 0.9, 14, { at: [s * 1.5, 3.9, -0.7] }).lathe([[0.4, 0], [0.32, 0.16], [0, 0.26]], 14, { at: [s * 1.5, 4.75, -0.7] });
    }
    m.use('beton', k.wall).box(5.2, 1.0, 0.7, { at: [0, h + 0.1, front - 0.1], top: [0.92, 0.7], bevel: 0.06 });
    m.use('lack', k.trim).box(3.6, 0.3, 0.06, { at: [0, h + 0.5, front + 0.24], rot: [-0.1, 0, 0], bevel: 0.01 });
    for (const [x, at] of [[-2.7, -0.9], [2.6, -1.4], [0.3, -3.1]] as const) m.use('stoff', '#4b6237').lathe([[0.2, 0], [0.28, 0.2], [0.1, 0.75], [0, 1.0]], 8, { at: [x, 3.3, at] });
    flag(m, 3.5, 3.45, 0.2, 4.8);
  },

  /** Japan: dunkle Lamellenhalle mit geschwungenem Dach, Glasturm und zwei Montagerobotern. */
  japan(k, m) {
    const { front, z, d } = hall(k, m, { h: 2.6, wall: '#4a4f55', kind: 'blech', pier: '#d9d6cc' });
    // Welle: hinten hoch, vorn auslaufend
    const N = 10;
    const y = (t: number): number => 2.85 + 1.25 * (0.5 + 0.5 * cos(t * PI)) + 0.35 * sin(t * PI * 2) * -0.6;
    for (let i = 0; i < N; i++) {
      const [a, b] = [i / N, (i + 1) / N];
      const [za, zb] = [z - d / 2 - 0.2 + a * (d + 0.95), z - d / 2 - 0.2 + b * (d + 0.95)];
      m.use('blech', k.roof, 0.96 + (i % 2) * 0.06).box(7.3, 0.11, Math.hypot(zb - za, y(b) - y(a)) + 0.03, { at: [0, (y(a) + y(b)) / 2, (za + zb) / 2], rot: [Math.atan2(y(a) - y(b), zb - za), 0, 0], bevel: 0 });
      for (const s of SIDES) if (zb < front + 0.05) m.use('blech', '#3d4248').box(0.12, (y(a) + y(b)) / 2 - 2.7, zb - za, { at: [s * 3.42, 2.75, (za + zb) / 2], bevel: 0 });
    }
    for (const x of [-2.3, 0, 2.3]) for (let i = 2; i < 7; i++) {
      const [a, b] = [i / N, (i + 1) / N];
      const [za, zb] = [z - d / 2 - 0.2 + a * (d + 0.95), z - d / 2 - 0.2 + b * (d + 0.95)];
      m.share('dachband', () => {
        const rot: P3 = [Math.atan2(y(a) - y(b), zb - za), 0, 0];
        if (x) m.use('glas', '#142a4c').box(1.5, 0.04, (zb - za) * 0.9, { at: [x, (y(a) + y(b)) / 2 + 0.11, (za + zb) / 2], rot, bevel: 0 });
        else m.use('licht', '#ffe9c0', 1, 0.4).box(0.7, 0.04, (zb - za) * 1.0, { at: [x, (y(a) + y(b)) / 2 + 0.11, (za + zb) / 2], rot, bevel: 0 }).set({ glow: 0 });
      });
    }
    m.use('lack', 'T').box(7.34, 0.16, 0.08, { at: [0, y(1) - 0.04, front + 0.78], bevel: 0.01 });
    m.use('blech', '#3d4248').box(6.9, 1.35, 0.14, { at: [0, 2.7, z - d / 2], bevel: 0 });
    for (const s of SIDES) {
      for (let i = 0; i < 16; i++) m.share('lamelle', () => m.use('holz', '#8a6a48').box(0.07, 2.4, 0.07, { at: [s * 3.56, 0.25, z - 2.4 + i * 0.32], bevel: 0 }));
      for (let i = 0; i < 4; i++) m.share('lamelle', () => m.use('holz', '#8a6a48').box(0.07, 2.4, 0.07, { at: [s * (2.45 + i * 0.3), 0.25, front + 0.13], bevel: 0 }));
      m.use('licht', '#ffe0a6', 1, 0.5).box(0.02, 0.3, 4.6, { at: [s * 3.5, 1.6, z], bevel: 0 }).set({ glow: 0 });
    }
    // Glasturm mit Aufzug
    m.use('glas', '#28505e').box(1.0, 4.9, 1.0, { at: [3.1, 0.2, -3.0], bevel: 0.01 });
    for (const sx of SIDES) for (const sz of SIDES) m.use('metall', '#d0d4d4').box(0.08, 5.0, 0.08, { at: [3.1 + sx * 0.5, 0.2, -3.0 + sz * 0.5], bevel: 0 });
    m.use('lack', 'T').box(1.15, 0.18, 1.15, { at: [3.1, 5.1, -3.0], bevel: 0.02 });
    // Roboterarme neben dem Tor
    for (const s of SIDES) {
      const p: P3[] = [[s * 2.95, 0.55, 2.5], [s * 3.15, 1.45, 2.3], [s * 2.6, 2.05, 2.75], [s * 2.35, 1.6, 3.05]];
      m.use('lack', '#d8dad6').cylinder(0.3, 0.26, 0.4, 14, { at: [p[0]![0], 0.2, p[0]![2]], bevel: 0.03 });
      for (let i = 0; i < 3; i++) m.use('lack', i === 1 ? k.trim : '#d8dad6').rod(p[i]!, p[i + 1]!, 0.11 - i * 0.02, 10);
      for (const q of p.slice(1, 3)) m.use('metall', DARK).lathe([[0.02, -0.15], [0.15, -0.08], [0.15, 0.08], [0.02, 0.15]], 12, { at: q, rot: [0, 0, PI / 2] });
    }
    flag(m, -3.5, 3.3, 0.2, 4.6);
  },

  /** Afrika: offene Werkstatt aus Containern unter versetzten Wellblechdächern. */
  afrika(k, m) {
    const { front, z, d } = hall(k, m, { h: 2.5, w: 5.0, wall: '#a07a55', kind: 'blech', pier: '#7c5a3c' });
    const box = (x: number, y: number, at: number, paint: string): void => {
      m.use('blech', paint).box(1.15, 1.15, 2.5, { at: [x, y, at], bevel: 0.03 });
      m.share('rippen', () => { for (let i = 0; i < 9; i++) m.use('blech', paint, 0.82).box(0.03, 0.95, 0.09, { at: [x + Math.sign(x) * 0.585, y + 0.1, at - 1.05 + i * 0.262], bevel: 0 }); });
      for (const s of SIDES) m.use('metall', STEEL).rod([x + s * 0.2, y + 0.15, at + 1.27], [x + s * 0.2, y + 1.05, at + 1.27], 0.02, 4);
    };
    box(-3.15, 0.2, 0.3, '#a5482f'); box(-3.15, 0.2, -2.35, '#3f6f7a'); box(-3.15, 1.37, -1.1, '#c08a34');
    box(3.15, 0.2, 0.3, '#4f7046'); box(3.15, 0.2, -2.35, '#b0562f'); box(3.15, 1.37, -2.2, '#6a7478');
    for (const [x, w, y, tilt, at, len] of [[-1.4, 3.6, 3.35, 0.13, -1.7, 4.0], [1.5, 3.7, 3.0, -0.12, -1.3, 4.6], [-0.2, 4.9, 3.72, 0.04, -2.3, 2.2]] as const) {
      m.use('blech', '#9a8f7c').box(w, 0.06, len, { at: [x, y, at], rot: [0, 0, tilt], bevel: 0 });
      const n = Math.round(w / 0.24);
      for (let i = 0; i < n; i++) { const p = -w / 2 + (i + 0.5) * (w / n); m.use('blech', i % 5 === 2 ? '#8a5536' : '#a99d89').rod([x + p * cos(tilt), y + 0.06 + p * sin(tilt), at - len / 2], [x + p * cos(tilt), y + 0.06 + p * sin(tilt), at + len / 2], 0.05, 5); }
    }
    for (const x of [-2.35, 2.35]) for (const at of [-3.4, -0.6, 1.2]) m.use('metall', '#6d5038').cylinder(0.08, 0.08, 3.3, 8, { at: [x, 0.2, at] });
    for (const sx of SIDES) for (const at of [-3.2, -1.45]) m.use('metall', '#6d5038').cylinder(0.07, 0.07, 3.55, 8, { at: [-0.2 + sx * 2.2, 0.2, at] });
    m.use('blech', '#9a8f7c').box(5.2, 0.06, 1.5, { at: [0, 2.98, front + 0.55], rot: [0.16, 0, 0], bevel: 0 });
    for (const s of SIDES) m.use('holz', '#6b4a2c').rod([s * 2.45, 0.2, front + 1.15], [s * 2.45, 2.88, front + 1.15], 0.07, 7);
    m.use('lack', 'T').box(3.4, 0.4, 0.05, { at: [0, 3.15, front + 0.05], bevel: 0.01 });
    // Wassertank und Lehmschlot
    m.use('metall', '#5d6a6c').cylinder(0.5, 0.5, 0.95, 16, { at: [3.1, 2.55, -2.4], bevel: 0.03 });
    m.use('beton', k.wall).lathe([[0.62, 0.2], [0.5, 1.6], [0.36, 4.4], [0.42, 4.6]], 16, { at: [-3.05, 0, -3.35] });
    for (const [x, at] of [[-2.9, 2.6], [-2.4, 2.95], [2.9, 2.7]] as const) for (let i = 0; i < 2; i++) m.use('gummi', '#24211e').lathe([[0.18, 0], [0.33, 0.04], [0.33, 0.18], [0.18, 0.22]], 14, { at: [x, 0.2 + i * 0.22, at] });
    void z; void d;
    flag(m, 3.45, 3.3, 0.2, 4.6);
  },

  /** Südamerika: Missionsfassade mit geschweiftem Giebel, Ziegeldach und Arkaden an der Seite. */
  suedamerika(k, m) {
    const { front, z, d, h } = hall(k, m, { h: 2.6, w: 5.6 });
    roof({ ...k, cover: 'ziegel' }, m, 0, h + 0.25, z, 5.6, d, 1.35, 0.25);
    // Geschweifter Giebel über dem Tor
    m.use(k.wallKind, k.wall, 1.04).box(5.9, 0.8, 0.34, { at: [0, h + 0.2, front + 0.02], bevel: 0.03 });
    m.box(3.7, 0.65, 0.34, { at: [0, h + 0.98, front + 0.02], top: [0.72, 1], bevel: 0.03 });
    m.use(k.wallKind, k.wall, 1.04); lunette(m, 0, h + 1.6, front - 0.15, 1.9, 0.85, 0.34, 10);
    m.use('beton', k.trim).box(4.0, 0.09, 0.42, { at: [0, h + 0.96, front + 0.02], bevel: 0.01 });
    m.use('metall', '#0f0d0b').cylinder(0.34, 0.34, 0.04, 16, { at: [0, h + 1.65, front + 0.19], rot: FORWARD, bevel: 0 });
    m.use('beton', k.trim).lathe([[0.34, 0], [0.42, 0.03], [0.34, 0.06]], 16, { at: [0, h + 1.65, front + 0.19], rot: FORWARD });
    for (const s of SIDES) {
      m.use('beton', k.stone, 1.08).lathe([[0.16, 0], [0.1, 0.2], [0.17, 0.36], [0.03, 0.7], [0, 0.72]], 10, { at: [s * 2.75, h + 1.0, front + 0.02] });
      // Arkadengang
      m.use('beton', k.roof).box(1.25, 0.1, d - 0.3, { at: [s * 3.15, 2.0, z], rot: [0, 0, -s * 0.28], bevel: 0.01 });
      for (let i = 0; i < 14; i++) m.use('beton', k.roof, 0.85).rod([s * 2.6, 2.24, z - 2.35 + i * 0.36], [s * 3.72, 1.92, z - 2.35 + i * 0.36], 0.045, 5);
      for (let i = 0; i < 5; i++) m.use(k.wallKind, k.wall).cylinder(0.15, 0.13, 1.65, 10, { at: [s * 3.55, 0.2, z - 2.3 + i * 1.15] });
      for (let i = 0; i < 4; i++) window(k, m, s * 2.9, 0.8, z - 1.75 + i * 1.15, 0.55, 0.75, s * PI / 2);
    }
    m.use('beton', k.brick).box(0.85, 5.6, 0.85, { at: [-2.4, 0.2, -3.2], top: [0.66, 0.66], bevel: 0.03 });
    m.use('beton', k.stone).box(0.75, 0.16, 0.75, { at: [-2.4, 5.76, -3.2], bevel: 0.03 });
    m.use('metall', '#8d7a55').cylinder(0.55, 0.55, 1.6, 18, { at: [2.9, 0.2, -3.15], bevel: 0.05 }).lathe([[0.55, 0], [0.3, 0.3], [0, 0.36]], 18, { at: [2.9, 1.8, -3.15] });
    pipe(m, [[2.9, 2.1, -3.15], [2.9, 2.9, -3.15], [1.8, 2.9, -3.15]], 0.09, '#a8703c');
    flag(m, 3.5, 3.3, 0.2, 4.6);
  },
};

/* ---------- Radar auf dem Hauptquartier ---------- */

/** Jede Bauart hat ihre eigene Antenne. Sie dreht sich im Spiel um ihre Achse. */
const RADAR: Record<string, 'gitter' | 'flach' | 'doppel' | 'schuessel' | 'haube' | 'balken'> = {
  tuerkei: 'flach', russland: 'gitter', europa: 'balken', arabien: 'haube', indien: 'schuessel', pakistan: 'doppel', japan: 'flach', afrika: 'schuessel', suedamerika: 'gitter',
};
export function radarHead(k: Kit, top: Mesh): void {
  top.use('metall', STEEL).cylinder(0.2, 0.15, 0.5, 12, { at: [0, 0, 0] }).box(0.5, 0.3, 0.4, { at: [0, 0.45, -0.1], bevel: 0.05 });
  switch (RADAR[k.look]) {
    case 'flach':
      top.use('lack', '#9aa19c').box(1.7, 1.25, 0.2, { at: [0, 0.62, 0.12], rot: [-0.3, 0, 0], bevel: 0.05 });
      top.use('metall', '#4b5254');
      for (let i = 0; i < 9; i++) for (let j = 0; j < 6; j++) top.share('strahler', () => top.box(0.13, 0.13, 0.03, { at: [-0.72 + i * 0.18, 0.72 + j * 0.18, 0.21 - j * 0.055], rot: [-0.3, 0, 0], bevel: 0 }));
      top.use('lack', 'T').box(1.74, 0.1, 0.22, { at: [0, 1.76, -0.22], rot: [-0.3, 0, 0], bevel: 0.01 });
      return;
    case 'doppel':
      for (const s of SIDES) {
        top.use('lack', '#b9beb8').box(0.95, 1.0, 0.16, { at: [s * 0.55, 0.62, 0.12], rot: [-0.25, s * 0.3, 0], bevel: 0.05 });
        for (let j = 0; j < 4; j++) top.use('metall', '#4b5254').box(0.8, 0.06, 0.03, { at: [s * 0.57, 0.78 + j * 0.2, 0.2 - j * 0.045], rot: [-0.25, s * 0.3, 0], bevel: 0 });
      }
      top.use('metall', STEEL).cylinder(0.05, 0.03, 1.3, 7, { at: [0, 0.7, -0.15] });
      return;
    case 'schuessel':
      top.group({ at: [0, 0.95, 0.15], rot: [1.05, 0, 0] }, () => {
        top.use('lack', '#d5d2c6').lathe([[0.05, 0], [0.6, 0.14], [1.05, 0.44]], 26, {}).lathe([[1.05, 0.46], [0.6, 0.17], [0.05, 0.03]], 26, {});
        for (let i = 0; i < 3; i++) top.use('metall', STEEL).rod([sin(i * 2.094) * 0.88, 0.34, cos(i * 2.094) * 0.88], [0, 1.05, 0], 0.025, 5);
        top.use('metall', DARK).cylinder(0.1, 0.1, 0.18, 10, { at: [0, 0.97, 0] });
        return top;
      });
      return;
    case 'haube':
      top.use('lack', '#ece8dc').lathe([[0.55, 0], [0.84, 0.32], [0.88, 0.62], [0.7, 1.05], [0.35, 1.32], [0, 1.4]], 18, { at: [0, 0.3, 0] });
      for (let i = 0; i < 6; i++) top.use('metall', '#a9ada6').rod([sin(i * 1.047) * 0.86, 0.72, cos(i * 1.047) * 0.86], [sin(i * 1.047) * 0.37, 1.63, cos(i * 1.047) * 0.37], 0.02, 4);
      top.use('lack', 'T').cylinder(0.72, 0.76, 0.1, 18, { at: [0, 0.42, 0], bevel: 0 });
      return;
    case 'balken':
      for (const y of [0.72, 1.25]) top.use('lack', '#e6e6e0').box(2.3, 0.24, 0.2, { at: [0, y, 0], bevel: 0.05 }).use('lack', 'T').box(0.5, 0.25, 0.21, { at: [0, y, 0], bevel: 0.01 });
      top.use('metall', STEEL).cylinder(0.1, 0.09, 0.9, 10, { at: [0, 0.7, 0] }).cylinder(0.04, 0.02, 0.7, 7, { at: [0, 1.55, 0] });
      return;
    default:
      // Gewölbte Gitterantenne
      for (let i = 0; i < 7; i++) {
        const a = (i - 3) * 0.2;
        for (let j = 0; j < 4; j++) top.use('metall', '#b7bcb8').rod([sin(a) * 1.9 - 0.17, 0.45 + j * 0.34, 0.8 - cos(a) * 0.5 - j * 0.05], [sin(a) * 1.9 + 0.17, 0.45 + j * 0.34, 0.8 - cos(a) * 0.5 - j * 0.05], 0.025, 4);
        top.rod([sin(a) * 1.9, 0.4, 0.8 - cos(a) * 0.5], [sin(a) * 1.9, 1.6, 0.62 - cos(a) * 0.5], 0.03, 5);
      }
      for (const y of [0.55, 0.95, 1.4]) top.use('metall', DARK).rod([-1.05, y, 0.36], [1.05, y, 0.36], 0.035, 5);
      top.rod([0, 0.6, 0.2], [0, 0.75, 1.15], 0.03, 5).box(0.22, 0.2, 0.2, { at: [0, 0.68, 1.15], bevel: 0.03 });
  }
}

export const PLANS = { hq: HQ, fabrik: FACTORY };

