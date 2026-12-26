/**
 * Schiffe und Häfen aller Länder. Die Wasserlinie liegt bei y = 0, der Bug zeigt nach +z.
 * Lagen und Schussfelder der Geschütze stehen in `src/data/ships.ts`, hier entsteht jedes Teil einmal, das Spiel setzt es an seine Plätze.
 */
import { DECK } from '../../src/data/airfield.ts';
import { DARK, FORWARD, GLASS, STEEL } from './armour.ts';
import { barrel, cooler, crate, flag, floodlight, sandbags } from './buildings.ts';
import type { Part } from './glb.ts';
import type { Style } from './late.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import { staged } from './staging.ts';
import type { Decal, SurfaceSpec } from './surface.ts';
import { vehicleSurface } from './vehicles.ts';

const SIDES = [-1, 1] as const;
const { PI } = Math;

export interface Paint {
  hull: string;
  deck: string;
  house: string;
  /** Unterwasseranstrich. */
  boot: string;
  accent: string;
  /** Kantige Aufbauten gegen Radar, klassische mit Gittermast oder umgebaute Frachter. */
  form: 'kantig' | 'klassisch' | 'frachter';
  /** Kuppeln über den Antennen. */
  domes?: boolean;
  /** Sprungschanze am Träger. */
  ramp?: boolean;
  rust?: number;
}
const PAINTS: Record<string, Paint> = {
  '': { hull: '#6f7268', deck: '#4d4f48', house: '#7f8276', boot: '#5a2a22', accent: '#b98d2e', form: 'klassisch', rust: 0.28 },
  usa: { hull: '#7b858c', deck: '#43494d', house: '#8f999f', boot: '#6a2a22', accent: '#7fdcff', form: 'kantig', rust: 0.06 },
  china: { hull: '#a3abad', deck: '#70463a', house: '#b9c0c0', boot: '#8c2a20', accent: '#b8402c', form: 'klassisch', domes: true, ramp: true, rust: 0.1 },
  grf: { hull: '#5f6f74', deck: '#7d6244', house: '#a99a72', boot: '#7a3a26', accent: '#93432c', form: 'frachter', rust: 0.75 },
};
const paintOf = (s: Style): Paint => s.ship ?? PAINTS[s.look] ?? PAINTS['']!;
const nameOf = (s: Style, type: string): string => (s.look ? `${s.look}-${type}` : type);

interface HullShape {
  /** Halbe Länge, halbe Breite, Freibord. */
  l: number;
  w: number;
  d: number;
  /** Wie weit der Bug ansteigt, Breite am Heck, Ausfall der Bordwand. */
  sheer?: number;
  stern?: number;
  flare?: number;
}
interface Station {
  z: number;
  /** Halbe Breite: Kiel, Wasserlinie, Knick, Deck. */
  half: [number, number, number, number];
  top: number;
}

/** Querschnitt an einer Stelle zwischen Heck (0) und Bug (1). */
function station({ l, w, d, sheer = 0.6, stern = 0.84, flare = 0.72 }: HullShape, t: number): Station {
  const bow = Math.max(0, (t - 0.5) / 0.5);
  const aft = Math.max(0, (0.22 - t) / 0.22);
  const deck = Math.max(0.04, w * (1 - bow ** 2.6) * (1 - aft * (1 - stern)));
  const water = Math.max(0.02, w * 0.93 * (1 - bow ** 1.55) * (1 - aft * (1 - stern) * 1.1));
  // Vorn fällt die Bordwand weit aus, mittschiffs steht sie fast senkrecht
  const knee = water + (deck - water) * (1 - bow * (1 - flare) * 0.9);
  return { z: -l + t * 2 * l + bow ** 3 * 0.0, half: [water * 0.55, water, knee, deck], top: d + sheer * bow ** 2.1 };
}

/** Rumpf aus vielen Spanten, mit Wasserpass, Knickspant, Schanzkleid, Bullaugen, Anker und Reling. */
function hull(m: Mesh, p: Paint, shape: HullShape, o: { rail?: [number, number]; ports?: boolean } = {}): (t: number) => Station {
  const N = 26;
  const at = (t: number): Station => station(shape, t);
  for (let i = 0; i < N; i++) {
    const [a, b] = [at(i / N), at((i + 1) / N)];
    const ring = (k: number): P2[] => [[-a.half[k]!, a.z], [a.half[k]!, a.z], [b.half[k]!, b.z], [-b.half[k]!, b.z]];
    const mid = (s: Station): number => s.top * 0.56;
    const y = (f: (s: Station) => number): number[] => [f(a), f(a), f(b), f(b)];
    m.use('lack', p.boot).loft(ring(0), -0.9, ring(1), 0.02, { bevel: 0 });
    m.use('lack', '#1a1d1e').loft(ring(1), 0.02, ring(1).map(([x, z]): P2 => [x * 1.012, z]), 0.17, { bevel: 0 });
    m.use('lack', p.hull, 0.97 + (i % 3) * 0.02).loft(ring(1).map(([x, z]): P2 => [x * 1.012, z]), 0.17, ring(2), y(mid), { bevel: 0 });
    m.use('lack', p.hull, 1.03 - (i % 2) * 0.02).loft(ring(2), y(mid), ring(3), y((s) => s.top), { bevel: 0 });
    m.use('lack', p.deck, 0.96 + (i % 4) * 0.025).loft(ring(3).map(([x, z]): P2 => [x * 0.965, z]), y((s) => s.top - 0.03), ring(3).map(([x, z]): P2 => [x * 0.96, z]), y((s) => s.top + 0.015), { bevel: 0 });
  }
  // Schanzkleid am Bug
  for (let i = Math.round(N * 0.8); i < N; i++) {
    const [a, b] = [at(i / N), at((i + 1) / N)];
    for (const s of SIDES) m.use('lack', p.hull, 1.02).loft([[s * a.half[3] * 0.99, a.z], [s * a.half[3] * 0.93, a.z], [s * b.half[3] * 0.93, b.z], [s * b.half[3] * 0.99, b.z]], [a.top, a.top, b.top, b.top], [[s * a.half[3] * 1.02, a.z], [s * a.half[3] * 0.97, a.z], [s * b.half[3] * 0.97, b.z], [s * b.half[3] * 1.02, b.z]], [a.top + 0.3, a.top + 0.3, b.top + 0.36, b.top + 0.36], { bevel: 0 });
  }
  // Reling
  const [from, to] = o.rail ?? [0.02, 0.8];
  const n = Math.round(shape.l * 2 * (to - from) * 1.25);
  m.use('metall', '#a3aaab');
  for (let i = 0; i < n; i++) {
    const [a, b] = [at(from + ((to - from) * i) / n), at(from + ((to - from) * (i + 1)) / n)];
    for (const s of SIDES) {
      m.rod([s * a.half[3] * 0.95, a.top, a.z], [s * a.half[3] * 0.95, a.top + 0.36, a.z], 0.014, 4);
      for (const h of [0.2, 0.36]) m.rod([s * a.half[3] * 0.95, a.top + h, a.z], [s * b.half[3] * 0.95, b.top + h, b.z], 0.009, 3);
    }
  }
  // Bullaugen, Speigatten, Tiefgangsmarken
  if (o.ports !== false) for (let i = 0; i < Math.round(shape.l * 1.5); i++) {
    const c = at(0.16 + (0.6 * i) / (shape.l * 1.5));
    for (const s of SIDES) {
      m.use('glas', '#10181b').cylinder(0.055, 0.055, 0.03, 9, { at: [s * (c.half[2] + 0.005) - (s > 0 ? 0 : 0.03), c.top * 0.66, c.z], rot: [0, 0, -PI / 2], bevel: 0 });
      if (i % 3 === 0) m.use('metall', DARK).box(0.03, 0.05, 0.22, { at: [s * (c.half[3] - 0.005), c.top * 0.86, c.z + 0.2], bevel: 0 });
    }
  }
  const nose = at(0.86);
  for (const s of SIDES) {
    // Anker in der Klüse
    m.use('metall', DARK).box(0.07, 0.34, 0.09, { at: [s * (nose.half[2] + 0.06), nose.top * 0.58, nose.z], bevel: 0.02 }).box(0.09, 0.09, 0.34, { at: [s * (nose.half[2] + 0.05), nose.top * 0.56, nose.z], bevel: 0.03 });
    m.use('metall', '#3b3e3f').cylinder(0.12, 0.12, 0.05, 12, { at: [s * (nose.half[2] + 0.03) - 0.02, nose.top * 0.8, nose.z], rot: [0, 0, -PI / 2], bevel: 0 });
    for (let i = 0; i < 4; i++) m.use('lack', '#dcdcd4').box(0.012, 0.05, 0.1, { at: [s * (at(0.9).half[1] * 1.05 + i * 0.012), 0.24 + i * 0.13, at(0.9).z], bevel: 0 });
  }
  // Ankerketten, Spill, Poller
  const fore = at(0.8);
  for (const s of SIDES) {
    for (let i = 0; i < 9; i++) m.use('metall', '#33302c').box(0.05, 0.035, 0.1, { at: [s * (0.16 + i * 0.012), fore.top + 0.02 + i * 0.012, fore.z + 0.1 + i * shape.l * 0.02], rot: [0, 0, i % 2 ? 0.6 : 0], bevel: 0.01 });
    m.use('metall', STEEL).cylinder(0.13, 0.1, 0.24, 12, { at: [s * 0.24, fore.top, fore.z - 0.1] });
    for (const t of [0.05, 0.3, 0.68]) {
      const c = at(t);
      for (const k of [-0.11, 0.11]) m.use('metall', '#2a2c2d').cylinder(0.055, 0.055, 0.2, 9, { at: [s * c.half[3] * 0.82, c.top, c.z + k] });
    }
  }
  return at;
}

/** Aufbau mit schrägen Wänden, Türen, Leitern und auf Wunsch Fensterband. */
function house(m: Mesh, p: Paint, z: number, y: number, w: number, d: number, h: number, o: { windows?: boolean; lean?: number; front?: number; doors?: boolean } = {}): void {
  const k = o.lean ?? (p.form === 'kantig' ? 0.82 : 0.94);
  const f = o.front ?? 0;
  m.use('lack', p.house).box(w, h, d, { at: [0, y, z], top: [k, k], shift: [0, f], bevel: 0.035 });
  // Dachkante
  m.use('lack', p.house, 0.86).box(w * k * 1.03, 0.045, d * k * 1.03, { at: [0, y + h, z + f], bevel: 0.01 });
  if (o.doors !== false) for (const s of SIDES) {
    const lean = Math.atan(((1 - k) * w) / 2 / h);
    m.use('lack', p.house, 0.78).box(0.035, Math.min(0.62, h * 0.7), 0.3, { at: [s * (w / 2 - ((1 - k) * w * 0.17)), y + 0.05, z - d * 0.22], rot: [0, 0, s * lean], bevel: 0.01 });
    for (let i = 0; i < 3; i++) m.use('metall', '#50565a').box(0.03, 0.2, 0.26, { at: [s * (w / 2 - (1 - k) * w * 0.3), y + h * 0.52, z + d * (0.05 + i * 0.13)], rot: [0, 0, s * lean], bevel: 0 });
  }
  if (!o.windows) return;
  const y0 = y + h * 0.6;
  const kk = 1 - (1 - k) * 0.68;
  m.use('glas', '#0b1417').box(w * kk + 0.02, h * 0.23, d * kk + 0.02, { at: [0, y0, z + f * 0.68], bevel: 0 });
  const n = Math.max(5, Math.round(w / 0.28));
  for (let i = 0; i <= n; i++) for (const s of SIDES) m.use('lack', p.house, 1.04).box(0.035, h * 0.24, 0.03, { at: [(-w / 2 + (i * w) / n) * kk, y0 - 0.004, z + f * 0.68 + s * ((d / 2) * kk + 0.012)], bevel: 0 });
  // Brückennocken
  for (const s of SIDES) m.use('lack', p.house, 0.95).box(0.55, 0.36, 0.7, { at: [s * (w / 2) * 1.04, y + h * 0.16, z + d * 0.2], bevel: 0.03 });
}

const dome = (m: Mesh, x: number, y: number, z: number, r: number): void => {
  m.use('lack', '#d9dbd4').lathe([[r * 0.7, 0], [r * 0.95, r * 0.35], ...Array.from({ length: 8 }, (_, i): P2 => [Math.max(0.005, Math.cos((i / 7) * PI * 0.5) * r), r * 0.7 + Math.sin((i / 7) * PI * 0.5) * r])], 18, { at: [x, y, z] });
};

/** Mast: geschlossener Turm oder Gitter, mit Rahen, Suchradar, Antennen und Positionslichtern. */
function mast(m: Mesh, p: Paint, z: number, y: number, h: number, x0 = 0): void {
  m.group({ at: [x0, y, z] }, () => {
    if (p.form === 'kantig') {
      m.use('lack', p.house).box(1.0, h * 0.62, 1.1, { top: [0.5, 0.5], bevel: 0.03 }).box(0.5, h * 0.4, 0.55, { at: [0, h * 0.6, 0], top: [0.45, 0.45], bevel: 0.02 });
      for (const s of SIDES) m.use('lack', '#aeb6ba').box(0.03, 0.5, 0.5, { at: [s * 0.41, h * 0.2, 0], rot: [0, 0, s * 0.2], bevel: 0.01 });
    } else {
      const legs: [number, number][] = [[-0.34, -0.3], [0.34, -0.3], [-0.34, 0.3], [0.34, 0.3]];
      const at = (i: number, k: number): P3 => [legs[i]![0] * (1 - k * 0.72), h * k, legs[i]![1] * (1 - k * 0.72)];
      m.use('metall', '#8a9092');
      for (let i = 0; i < 4; i++) m.rod(at(i, 0), at(i, 1), 0.035, 6);
      for (let k = 0; k < 5; k++) for (const [a, b] of [[0, 1], [1, 3], [3, 2], [2, 0]] as const) m.rod(at(a, k / 5), at(b, (k + 1) / 5), 0.017, 4).rod(at(a, (k + 1) / 5), at(b, (k + 1) / 5), 0.017, 4);
      m.use('lack', p.house, 0.9).box(0.9, 0.06, 0.9, { at: [0, h * 0.56, 0], bevel: 0.01 });
    }
    m.use('metall', '#8a9092').rod([-1.0, h * 0.7, 0], [1.0, h * 0.7, 0], 0.024, 6).rod([-0.62, h * 0.88, 0], [0.62, h * 0.88, 0], 0.02, 5);
    for (const s of SIDES) {
      m.rod([s * 0.98, h * 0.7, 0], [s * 0.98, h * 0.7 + 0.42, 0], 0.012, 4).rod([s * 0.6, h * 0.88, 0], [s * 0.6, h * 0.88 + 0.36, 0], 0.012, 4).rod([s * 0.5, h * 0.7, 0], [s * 0.5, h * 0.7 + 0.24, 0], 0.012, 4);
      m.use('lack', '#d9dbd4').cylinder(0.075, 0.075, 0.16, 10, { at: [s * 0.78, h * 0.7 + 0.02, 0] }).use('metall', '#8a9092');
    }
    // Suchradar als gewölbte Gitterwand
    m.use('metall', DARK).cylinder(0.11, 0.09, 0.2, 10, { at: [0, h * 0.58, 0.46] });
    for (let i = 0; i < 9; i++) m.use('metall', '#6d7476').box(0.17, 0.42, 0.03, { at: [(i - 4) * 0.17, h * 0.58 + 0.2, 0.5 - ((i - 4) / 4) ** 2 * 0.1], rot: [0, (i - 4) * 0.07, 0], bevel: 0 });
    m.use('metall', '#8a9092').rod([0, h, 0], [0, h + 0.95, 0], 0.016, 5);
    m.use('licht', '#ff4030', 1, 1.4).box(0.07, 0.07, 0.07, { at: [0, h + 0.92, 0], bevel: 0 }).set({ glow: 0 });
    return m;
  });
}

/** Raketenstartzellen im Deck: Deckel mit Scharnieren und Abgasschacht. */
function cells(m: Mesh, p: Paint, z: number, y: number, nx: number, nz: number): void {
  const s = 0.34;
  m.use('lack', p.house, 0.82).box(nx * s + 0.2, 0.14, nz * s + 0.2, { at: [0, y, z], bevel: 0.02 });
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const [cx, cz] = [(i - (nx - 1) / 2) * s, z + (k - (nz - 1) / 2) * s];
    m.use('lack', (i * 3 + k) % 5 ? '#70787d' : '#8d9599').box(s * 0.84, 0.035, s * 0.84, { at: [cx, y + 0.14, cz], bevel: 0.012 });
    m.use('metall', '#2f3436').box(s * 0.5, 0.02, 0.03, { at: [cx, y + 0.175, cz - s * 0.32], bevel: 0 });
  }
  if (nx > 3) m.use('metall', '#24282a').box(0.05, 0.02, nz * s, { at: [0, y + 0.145, z], bevel: 0 });
}

/** Schlauchboot im Davit. */
function dinghy(m: Mesh, x: number, y: number, z: number): void {
  const s = Math.sign(x);
  m.use('gummi', '#d2622a');
  for (const k of SIDES) m.cylinder(0.12, 0.12, 1.35, 9, { at: [x + k * 0.22, y + 0.34, z - 0.7], rot: FORWARD });
  m.cylinder(0.12, 0.05, 0.42, 9, { at: [x, y + 0.34, z + 0.62], rot: FORWARD });
  m.use('lack', '#3b4043').box(0.34, 0.1, 1.2, { at: [x, y + 0.26, z - 0.05], bevel: 0.02 }).box(0.24, 0.22, 0.2, { at: [x, y + 0.36, z - 0.15], bevel: 0.03 }).box(0.16, 0.3, 0.16, { at: [x, y + 0.3, z - 0.78], bevel: 0.03 });
  m.use('metall', '#8a9092');
  for (const k of [-0.5, 0.5]) m.rod([x - s * 0.42, y, z + k], [x - s * 0.42, y + 0.85, z + k], 0.03, 5).rod([x - s * 0.42, y + 0.85, z + k], [x + s * 0.05, y + 0.95, z + k], 0.028, 5).rod([x, y + 0.94, z + k], [x, y + 0.42, z + k], 0.008, 3);
}

/** Rettungsinseln in Tonnen, Lüfter, Kisten, Schlauchrollen. */
function clutter(m: Mesh, p: Paint, x: number, y: number, z0: number, z1: number, n: number): void {
  for (let i = 0; i < n; i++) for (const s of SIDES) {
    const z = z0 + ((z1 - z0) * i) / Math.max(1, n - 1);
    m.use('lack', '#e2e0d6').cylinder(0.11, 0.11, 0.4, 10, { at: [s * x, y + 0.13, z - 0.2], rot: FORWARD, bevel: 0.03 });
    m.use('metall', STEEL).box(0.26, 0.04, 0.05, { at: [s * x, y, z - 0.1], bevel: 0 }).box(0.26, 0.04, 0.05, { at: [s * x, y, z + 0.1], bevel: 0 });
    if (i % 2) m.use('lack', '#b23a26').box(0.1, 0.2, 0.14, { at: [s * (x - 0.3), y, z + 0.34], bevel: 0.02 });
    else m.use('lack', p.house, 0.9).cylinder(0.08, 0.08, 0.22, 9, { at: [s * (x - 0.34), y, z + 0.3] }).cylinder(0.13, 0.11, 0.09, 9, { at: [s * (x - 0.34), y + 0.2, z + 0.3] });
  }
}

/** Schornstein mit Lamellen und Rußkappe. */
function funnel(m: Mesh, p: Paint, z: number, y: number, w: number, d: number, h: number): void {
  if (p.form === 'frachter') {
    m.use('blech', '#7a4a30').cylinder(w * 0.42, w * 0.36, h, 16, { at: [0, y, z] });
    m.use('lack', 'T').cylinder(w * 0.4, w * 0.39, h * 0.2, 16, { at: [0, y + h * 0.62, z], bevel: 0 });
    m.use('metall', '#15130f').cylinder(w * 0.3, w * 0.3, 0.05, 14, { at: [0, y + h, z], bevel: 0 });
    return;
  }
  const lean = p.form === 'kantig' ? 0.66 : 0.8;
  m.use('lack', p.house, 0.95).box(w, h, d, { at: [0, y, z], top: [lean, lean], shift: [0, -d * 0.08], bevel: 0.05 });
  for (const s of SIDES) for (let i = 0; i < 5; i++) m.use('metall', '#2b3033').box(0.03, 0.05, d * 0.5, { at: [s * (w / 2 - (0.12 + i * 0.09) * (1 - lean) * w * 0.55), y + h * (0.2 + i * 0.09), z], rot: [0, 0, s * 0.18], bevel: 0 });
  m.use('metall', '#15130f').box(w * lean * 0.8, 0.1, d * lean * 0.8, { at: [0, y + h, z - d * 0.08], bevel: 0.02 });
  for (const k of [-0.18, 0.18]) m.use('metall', '#0d0c0b').cylinder(w * 0.17, w * 0.17, 0.22, 12, { at: [0, y + h, z - d * 0.08 + k * d], bevel: 0 });
}

function helipad(m: Mesh, y: number, z: number, r: number): void {
  const white = m.use('lack', '#e4e2d8');
  white.lathe([[r * 0.88, 0], [r, 0], [r, 0.012], [r * 0.88, 0.012]], 30, { at: [0, y, z] });
  for (const k of SIDES) white.box(r * 0.16, 0.014, r * 0.95, { at: [k * r * 0.32, y, z], bevel: 0 });
  white.box(r * 0.6, 0.014, r * 0.15, { at: [0, y, z], bevel: 0 });
}

/* ---------- Geschütze ---------- */

/** Zwillingsturm mittleren Kalibers. */
function gunTurret(s: Style, p: Paint): Mesh {
  const t = new Mesh();
  t.use('metall', DARK).cylinder(0.66, 0.62, 0.12, 22);
  const c = p.form === 'frachter' ? '#6b6a48' : p.house;
  if (p.form === 'kantig') t.use('lack', c).box(1.15, 0.66, 1.45, { at: [0, 0.1, -0.05], top: [0.5, 0.62], shift: [0, -0.1], bevel: 0.03 });
  else {
    t.use('lack', c).box(1.2, 0.6, 1.35, { at: [0, 0.1, -0.1], top: [0.8, 0.78], shift: [0, -0.06], bevel: 0.07 });
    t.use('lack', c, 0.9).cylinder(0.2, 0.17, 0.12, 12, { at: [0.26, 0.69, -0.3] }).box(0.2, 0.12, 0.3, { at: [-0.28, 0.69, -0.25], bevel: 0.03 });
  }
  t.use('metall', '#33383a').box(0.62, 0.34, 0.16, { at: [0, 0.32, 0.6], bevel: 0.03 });
  for (const k of SIDES) {
    const x = k * 0.17;
    t.use('stoff', '#2c2f30').cylinder(0.12, 0.09, 0.22, 12, { at: [x, 0.5, 0.58], rot: FORWARD, bevel: 0.02 });
    t.use('metall', '#565c5e').cylinder(0.085, 0.07, 0.55, 12, { at: [x, 0.5, 0.74], rot: FORWARD, bevel: 0 }).cylinder(0.056, 0.05, 1.05, 12, { at: [x, 0.5, 1.26], rot: FORWARD, bevel: 0 }).cylinder(0.07, 0.07, 0.12, 12, { at: [x, 0.5, 2.24], rot: FORWARD, bevel: 0.01 });
    t.use('metall', '#0a0a0a').cylinder(0.034, 0.034, 0.01, 10, { at: [x, 0.5, 2.36], rot: FORWARD, bevel: 0 });
  }
  void s;
  return t;
}

/** Nahbereichsabwehr: Radarkuppel über einer sechsrohrigen Schnellfeuerkanone. */
function closeIn(p: Paint): Mesh {
  const t = new Mesh();
  t.use('metall', DARK).cylinder(0.44, 0.4, 0.14, 18);
  t.use('lack', p.house, 0.95).box(0.62, 0.32, 0.62, { at: [0, 0.13, -0.04], top: [0.85, 0.85], bevel: 0.04 });
  for (const k of SIDES) t.box(0.12, 0.6, 0.5, { at: [k * 0.3, 0.3, -0.05], top: [0.9, 0.7], bevel: 0.03 });
  t.use('metall', '#2f3435').cylinder(0.17, 0.17, 0.5, 14, { at: [0, 0.62, -0.32], rot: FORWARD }).cylinder(0.26, 0.26, 0.22, 16, { at: [-0.11, 0.38, -0.05], rot: [0, 0, -PI / 2] });
  for (let k = 0; k < 6; k++) t.use('metall', '#1f2223').cylinder(0.026, 0.024, 0.95, 7, { at: [Math.sin(k * 1.047) * 0.075, 0.62 + Math.cos(k * 1.047) * 0.075, 0.16], rot: FORWARD, bevel: 0 });
  for (const z of [0.45, 0.85]) t.cylinder(0.115, 0.115, 0.035, 14, { at: [0, 0.62, z], rot: FORWARD, bevel: 0 });
  if (p.form === 'frachter') t.use('blech', '#7a6a48').box(0.9, 0.55, 0.05, { at: [0, 0.35, 0.3], bevel: 0 });
  else {
    t.use('lack', '#e3e4dd').cylinder(0.25, 0.25, 0.52, 18, { at: [0, 0.82, -0.12] }).lathe([[0.25, 0], [0.22, 0.12], [0.13, 0.21], [0, 0.25]], 18, { at: [0, 1.34, -0.12] });
    t.use('metall', '#3a4043').box(0.3, 0.2, 0.06, { at: [0, 0.95, 0.12], bevel: 0.01 });
  }
  return t;
}

/** Kastenwerfer für Lenkraketen: acht Rohre in zwei Blöcken. */
function boxLauncher(p: Paint): Mesh {
  const t = new Mesh();
  t.use('metall', DARK).cylinder(0.48, 0.44, 0.14, 18);
  t.use('lack', p.house, 0.95).box(0.5, 0.45, 0.6, { at: [0, 0.12, -0.05], top: [0.8, 0.8], bevel: 0.04 });
  t.group({ at: [0, 0.72, -0.05], rot: [-0.34, 0, 0] }, () => {
    for (const k of SIDES) {
      t.use('lack', p.form === 'frachter' ? '#7a7650' : p.hull, 1.08).box(0.52, 0.52, 1.6, { at: [k * 0.36, -0.2, 0], bevel: 0.03 });
      for (const z of [-0.6, 0, 0.6]) t.use('metall', STEEL).box(0.55, 0.55, 0.05, { at: [k * 0.36, -0.215, z], bevel: 0 });
      for (let i = 0; i < 4; i++) {
        const [x, y] = [k * 0.36 + ((i % 2) - 0.5) * 0.25, -0.06 + (i > 1 ? 0.25 : 0)];
        t.use('metall', '#0b0b0b').cylinder(0.1, 0.1, 0.02, 12, { at: [x, y, 0.8], rot: FORWARD, bevel: 0 });
        t.use('lack', p.accent).cylinder(0.068, 0.012, 0.14, 10, { at: [x, y, 0.77], rot: FORWARD, bevel: 0 });
      }
    }
    return t;
  });
  return t;
}

/** Railgun: zwei lange Schienen im Trägerkasten, Kondensatorblöcke, Kühlrippen und glimmende Spulen. */
function railgun(p: Paint): Mesh {
  const t = new Mesh();
  t.use('metall', DARK).cylinder(0.86, 0.8, 0.14, 24);
  t.use('lack', p.house).box(1.5, 0.62, 1.9, { at: [0, 0.12, -0.35], top: [0.62, 0.72], shift: [0, -0.1], bevel: 0.04 });
  for (const k of SIDES) {
    t.use('metall', '#3a4145').box(0.3, 0.42, 1.25, { at: [k * 0.72, 0.2, -0.55], bevel: 0.04 });
    for (let i = 0; i < 7; i++) t.use('metall', '#6f777b').box(0.34, 0.46, 0.05, { at: [k * 0.73, 0.18, -1.05 + i * 0.17], bevel: 0 });
    // Schienen
    t.use('metall', '#454c50').box(0.13, 0.34, 3.0, { at: [k * 0.15, 0.45, 1.85], top: [1, 1], bevel: 0.02 });
  }
  t.use('lack', p.hull, 0.8).box(0.56, 0.5, 1.2, { at: [0, 0.37, 0.75], top: [0.8, 0.9], bevel: 0.05 });
  for (let i = 0; i < 6; i++) {
    t.use('metall', '#2a3033').box(0.5, 0.46, 0.1, { at: [0, 0.39, 1.45 + i * 0.36], bevel: 0.02 });
    t.use('licht', '#7fd0ff', 1, 1.1).box(0.52, 0.035, 0.045, { at: [0, 0.6, 1.63 + i * 0.36], bevel: 0 }).set({ glow: 0 });
  }
  t.use('licht', '#a8e4ff', 1, 1.4).box(0.1, 0.1, 0.04, { at: [0, 0.57, 3.32], bevel: 0 }).set({ glow: 0 });
  t.use('metall', '#50575a').box(0.62, 0.55, 0.14, { at: [0, 0.35, 3.2], bevel: 0.02 });
  t.use('lack', '#d9dbd4').cylinder(0.16, 0.16, 0.2, 14, { at: [-0.42, 0.72, -0.5] });
  t.use('metall', '#20262a').rod([0.5, 0.3, -1.1], [0.62, 0.05, -1.35], 0.06, 7).rod([-0.5, 0.3, -1.1], [-0.62, 0.05, -1.35], 0.06, 7);
  return t;
}

/** Drillingsturm schweren Kalibers mit Entfernungsmesser und Panzerkeil. */
function tripleTurret(p: Paint): Mesh {
  const t = new Mesh();
  t.use('metall', '#3a3f41').cylinder(1.36, 1.3, 0.22, 30);
  const c = p.form === 'frachter' ? '#6b6a48' : p.house;
  t.use('lack', c).loft([[-1.2, -1.75], [1.2, -1.75], [1.55, -0.3], [1.25, 1.25], [-1.25, 1.25], [-1.55, -0.3]], 0.2, [[-1.05, -1.65], [1.05, -1.65], [1.35, -0.3], [1.0, 0.7], [-1.0, 0.7], [-1.35, -0.3]], [1.08, 1.08, 1.12, 0.98, 0.98, 1.12], { bevel: 0.05 });
  t.use('lack', c, 0.92).box(1.5, 0.05, 1.2, { at: [0, 1.08, -0.6], bevel: 0.01 });
  // Entfernungsmesser
  t.use('lack', c, 0.95).box(3.3, 0.22, 0.3, { at: [0, 0.72, -1.25], bevel: 0.05 });
  for (const k of SIDES) t.use('glas', '#0d1518').box(0.03, 0.12, 0.16, { at: [k * 1.66, 0.77, -1.25], bevel: 0 });
  for (const [x, z] of [[-0.7, -0.4], [0.7, -0.4]] as const) t.use('metall', STEEL).cylinder(0.22, 0.2, 0.08, 14, { at: [x, 1.1, z] });
  for (const k of [-0.5, 0, 0.5]) {
    t.use('stoff', '#26292a').cylinder(0.25, 0.17, 0.34, 14, { at: [k, 0.68, 0.92], rot: FORWARD, bevel: 0.04 });
    t.use('metall', '#4d5355').cylinder(0.16, 0.135, 1.0, 16, { at: [k, 0.7, 1.18], rot: FORWARD, bevel: 0 }).cylinder(0.12, 0.095, 1.75, 16, { at: [k, 0.7, 2.18], rot: FORWARD, bevel: 0 }).cylinder(0.115, 0.115, 0.14, 16, { at: [k, 0.7, 3.9], rot: FORWARD, bevel: 0.02 });
    t.use('metall', '#080808').cylinder(0.068, 0.068, 0.01, 12, { at: [k, 0.7, 4.04], rot: FORWARD, bevel: 0 });
  }
  // Leiter und Rettungsflöße auf dem Dach
  for (let i = 0; i < 4; i++) t.use('metall', '#8a9092').box(0.3, 0.02, 0.03, { at: [0, 0.35 + i * 0.18, -1.76 + i * 0.02], bevel: 0 });
  t.use('stoff', '#a5854f').box(0.7, 0.12, 0.5, { at: [0.35, 1.12, -1.2], bevel: 0.05 });
  return t;
}

function machineGun(): Mesh {
  const t = new Mesh();
  t.use('metall', DARK).cylinder(0.1, 0.08, 0.36, 9);
  for (const k of SIDES) t.use('lack', '#5d6365').box(0.3, 0.42, 0.03, { at: [k * 0.2, 0.2, 0.2], rot: [0, k * -0.35, 0], bevel: 0.01 });
  t.use('metall', '#1f2223').box(0.1, 0.12, 0.5, { at: [0, 0.4, 0.05], bevel: 0.02 }).cylinder(0.028, 0.022, 0.75, 8, { at: [0, 0.45, 0.28], rot: FORWARD, bevel: 0 }).box(0.12, 0.14, 0.18, { at: [0.14, 0.36, 0.05], bevel: 0.02 });
  return t;
}

/* ---------- Rümpfe ---------- */

interface Fitting {
  /** Hauptturm und seine Lage. */
  turret?: { mesh: Mesh; at: P3 };
  mounts?: Partial<Record<'geschuetz' | 'nah' | 'werfer' | 'rail' | 'mg', Mesh>>;
  half: [number, number];
  freeboard: number;
  text: string;
  resolution: number;
  soot?: P3;
  extra?: Partial<SurfaceSpec>;
}

function ship(s: Style, p: Paint, type: string, m: Mesh, o: Fitting): ModelSource {
  const [w, l] = o.half;
  const parts: Part[] = [{ name: 'hull', mesh: m }];
  if (o.turret) parts.push({ name: 'turret', mesh: o.turret.mesh, at: o.turret.at });
  // Die weiteren Geschütze liegen beim Backen weit weg, damit sie keinen Schatten auf den Rumpf malen.
  const place: Record<string, P3> = o.turret ? { turret: [40, 0, 0] } : {};
  Object.entries(o.mounts ?? {}).forEach(([name, mesh], i) => {
    parts.push({ name, mesh, at: [0, 0, 0] });
    place[name] = [60 + i * 20, 0, 0];
  });
  return {
    name: nameOf(s, type), parts,
    surface: vehicleSurface({
      livery: s.livery, dustHeight: 0.25, dustAmount: p.form === 'frachter' ? 0.35 : 0.06, reach: 0.9, noBottom: ['hull'], resolution: o.resolution, rust: p.rust ?? 0.2, wear: p.form === 'frachter' ? 1 : 0.5,
      place, alone: Object.keys(place),
      ...(o.soot && { soot: [{ part: 'hull', at: o.soot, radius: 0.9, strength: 0.85 }] }),
      decals: [
        { part: 'hull', at: [0, o.freeboard + 0.02, -l * 0.94], normal: [0, 1, 0], up: [0, 0, -1], size: [w * 1.3, 0.32], shape: 'streifen', color: 'team' },
        ...SIDES.flatMap((k): Decal[] => [
          { part: 'hull', at: [k * w * 0.86, o.freeboard * 0.7, l * 0.55], normal: [k, 0, 0], up: [0, 1, 0], size: [l * 0.13, o.freeboard * 0.42], shape: 'zahl', text: o.text, color: '#e8e8e0' },
          { part: 'hull', at: [k * w * 0.97, o.freeboard * 0.78, -l * 0.42], normal: [k, 0, 0], up: [0, 1, 0], size: [l * 0.26, o.freeboard * 0.2], shape: 'streifen', color: 'team' },
        ]),
      ],
      ...o.extra,
    }),
  };
}

function patrolBoat(s: Style, p: Paint): ModelSource {
  const m = new Mesh();
  const d = 0.85;
  hull(m, p, { l: 4.3, w: 1.42, d, sheer: 0.5, stern: 0.93 }, { ports: false });
  if (p.form === 'frachter') {
    house(m, p, -0.5, d, 1.6, 1.7, 1.35, { windows: true, lean: 0.96 });
    m.use('blech', '#7a4a30').box(1.85, 0.07, 2.0, { at: [0, d + 1.42, -0.5], bevel: 0.02 });
    m.use('holz', '#6e5333').rod([0, d, -1.6], [0, d + 2.8, -1.5], 0.06, 7).rod([0, d + 2.2, -1.5], [0.9, d + 2.5, -3.0], 0.04, 5).rod([0, d + 2.2, -1.5], [-0.9, d + 2.5, -3.0], 0.04, 5);
    for (let i = 0; i < 11; i++) m.use('stoff', '#a58a5c', 0.9 + (i % 3) * 0.07).box(0.42, 0.2, 0.26, { at: [Math.sin((i / 10 - 0.5) * 2.8) * 0.9, d + 0.02 + (i % 2) * 0.04, 1.6 + Math.cos((i / 10 - 0.5) * 2.8) * 0.8], rot: [0, (i / 10 - 0.5) * 2.8, 0], bevel: 0.08 });
    barrel(m, -0.9, -1.9, '#8f3d2c', d);
    for (const k of SIDES) for (const z of [-1.6, 0.4]) m.use('gummi', '#1b1a18').cylinder(0.3, 0.3, 0.16, 14, { at: [k * 1.42 - 0.08, d - 0.35, z], rot: [0, 0, -PI / 2] });
  } else {
    house(m, p, -0.35, d, 1.95, 2.5, 0.85, { front: -0.1 });
    house(m, p, -0.1, d + 0.85, 1.6, 1.5, 0.72, { windows: true, front: -0.12 });
    mast(m, p, -0.75, d + 1.6, 1.35);
    if (p.domes) dome(m, 0, d + 1.6, 0.15, 0.24);
    dinghy(m, 0, d, -3.55);
    clutter(m, p, 1.12, d, -1.9, 0.5, 3);
    for (const k of SIDES) m.use('metall', '#4a5053').box(0.26, 0.2, 0.36, { at: [k * 0.62, d + 0.86, -1.25], rot: [0, k * 0.5, 0], bevel: 0.03 });
    m.use('lack', '#ffffff', 0.9).box(0.12, 0.12, 0.12, { at: [0.55, d + 1.62, 0.5], bevel: 0.03 });
  }
  const t = new Mesh();
  t.use('metall', DARK).cylinder(0.44, 0.4, 0.14, 18);
  t.use('lack', p.form === 'frachter' ? '#6b6a48' : p.house).box(0.72, 0.52, 0.95, { at: [0, 0.12, -0.12], top: [0.66, 0.7], shift: [0, -0.08], bevel: 0.04 });
  t.use('metall', '#33383a').cylinder(0.1, 0.09, 0.3, 12, { at: [0, 0.5, 0.28], rot: FORWARD });
  for (const k of SIDES) t.use('metall', '#4b5153').cylinder(0.042, 0.034, 1.05, 10, { at: [k * 0.09, 0.5, 0.5], rot: FORWARD, bevel: 0 }).cylinder(0.05, 0.05, 0.09, 10, { at: [k * 0.09, 0.5, 1.5], rot: FORWARD, bevel: 0 });
  return ship(s, p, 'patrouille', m, { turret: { mesh: t, at: [0, d + 0.42, 2.0] }, mounts: { werfer: boxLauncher(p) }, half: [1.42, 4.3], freeboard: d, text: '07', resolution: 1024 });
}

function destroyer(s: Style, p: Paint): ModelSource {
  const m = new Mesh();
  const d = 1.3;
  hull(m, p, { l: 8.3, w: 2.2, d, sheer: 0.95, stern: 0.86 });
  if (p.form === 'frachter') {
    house(m, p, -3.7, d, 3.1, 2.6, 1.6);
    house(m, p, -3.3, d + 1.6, 2.7, 1.7, 0.95, { windows: true, lean: 0.96 });
    funnel(m, p, -4.7, d + 1.5, 1.1, 1.1, 1.7);
    for (const [x, z, c] of [[-0.85, -1.2, '#8c4a36'], [0.85, -1.1, '#3f5f6e'], [-0.8, 0.4, '#77705a'], [0.8, 1.3, '#6b6a48']] as const) m.use('blech', c).box(1.4, 0.95, 1.35, { at: [x, d, z], bevel: 0.02 });
    m.use('lack', '#c49a2e').rod([0, d, -0.2], [0, d + 3.6, -0.2], 0.09, 8).rod([0, d + 3.3, -0.2], [0, d + 2.2, 2.6], 0.06, 7).rod([0, d + 3.3, -0.2], [0, d + 2.2, -2.2], 0.06, 7);
    for (const k of SIDES) for (let i = 0; i < 8; i++) m.use('blech', ['#7a4a30', '#8a6f56', '#6f6757'][i % 3]!).box(0.05, 0.75, 1.0, { at: [k * 2.08, d - 0.05, -5 + i * 1.03], bevel: 0 });
  } else {
    // Unterer und oberer Aufbau, Brücke, Hangar
    house(m, p, 0.2, d, 3.3, 4.6, 1.15);
    house(m, p, 1.15, d + 1.15, 2.9, 2.0, 0.85, { front: -0.12 });
    house(m, p, 1.25, d + 2.0, 2.5, 1.4, 0.78, { windows: true, front: -0.12 });
    if (p.form === 'kantig') for (const k of SIDES) {
      // Feste Radarflächen
      m.use('lack', '#c2c9cc').lathe([[0, 0], [0.44, 0], [0.42, 0.05], [0, 0.05]], 8, { at: [k * 1.22, d + 1.62, 1.55], rot: [0, 0, -k * (PI / 2 - 0.24)] });
      m.lathe([[0, 0], [0.4, 0], [0.38, 0.05], [0, 0.05]], 8, { at: [k * 0.6, d + 1.62, 1.98], rot: [PI / 2 - 0.3, 0, -k * 0.4] });
    }
    mast(m, p, 0.1, d + 2.0, 3.0);
    funnel(m, p, -1.55, d + 1.1, 1.6, 1.5, 1.35);
    house(m, p, -3.3, d, 3.1, 2.1, 1.7, { doors: false });
    // Hangartor mit Lamellen
    for (let i = 0; i < 7; i++) m.use('lack', '#6b7276', 0.95 + (i % 2) * 0.1).box(1.9, 0.17, 0.05, { at: [0, d + 0.12 + i * 0.18, -4.32 + i * 0.025], rot: [0.13, 0, 0], bevel: 0 });
    helipad(m, d + 0.02, -7.35, 0.62);
    if (p.domes) dome(m, 0, d + 2.8, 1.35, 0.42);
    for (const k of SIDES) {
      dome(m, k * 0.95, d + 1.7, -2.75, 0.2);
      dinghy(m, k * 1.85, d, -1.1);
      // Torpedorohre
      for (let i = 0; i < 3; i++) m.use('metall', '#5d6568').cylinder(0.1, 0.1, 1.1, 10, { at: [k * (1.75 + (i % 2) * 0.12), d + 0.2 + i * 0.16, 2.6], rot: [PI / 2, 0, -k * 0.4] });
    }
    clutter(m, p, 1.88, d, -4.6, -2.4, 3);
    clutter(m, p, 1.35, d + 1.15, -0.6, 0.3, 2);
  }
  cells(m, p, 3.1, d + 0.25, 5, 3);
  m.use('lack', p.house, 0.9).cylinder(0.85, 0.75, 0.32, 24, { at: [0, d + 0.2, 5.3] }).cylinder(0.78, 0.7, 0.22, 24, { at: [0, d - 0.02, -6.1] });
  return ship(s, p, 'zerstoerer', m, {
    turret: { mesh: gunTurret(s, p), at: [0, d + 0.5, 5.3] }, mounts: { geschuetz: gunTurret(s, p), nah: closeIn(p) },
    half: [2.2, 8.3], freeboard: d, text: '41', resolution: 1536, soot: p.form === 'frachter' ? [0, d + 3.3, -4.7] : [0, d + 2.6, -1.7],
  });
}

function cruiser(s: Style, p: Paint): ModelSource {
  const m = new Mesh();
  const d = 1.45;
  hull(m, p, { l: 10, w: 2.6, d, sheer: 1.0, stern: 0.88 });
  if (p.form === 'frachter') {
    house(m, p, -5.4, d, 3.7, 3.0, 1.75);
    house(m, p, -5.0, d + 1.75, 3.2, 2.0, 1.05, { windows: true, lean: 0.96 });
    funnel(m, p, -6.5, d + 1.7, 1.25, 1.25, 1.9);
    for (const x of SIDES) for (const z of [-2.7, 1.9, 3.5]) m.use('blech', z > 3 ? '#8c4a36' : z > 0 ? '#4d6a4a' : '#3f5f6e').box(1.9, 1.05, 1.45, { at: [x * 1.12, d, z], bevel: 0.02 });
    for (const k of SIDES) for (let i = 0; i < 10; i++) m.use('blech', ['#7a4a30', '#8a6f56', '#6f6757'][(i + (k > 0 ? 1 : 0)) % 3]!).box(0.05, 0.85, 1.05, { at: [k * 2.48, d - 0.05, -6 + i * 1.08], bevel: 0 });
    crate(m, 0.8, d, 5.4, 0.5, 0.3, '#8a6a42');
  } else {
    house(m, p, 1.9, d, 3.9, 4.0, 1.25);
    house(m, p, 2.5, d + 1.25, 3.4, 2.3, 0.95, { front: -0.14 });
    house(m, p, 2.65, d + 2.2, 2.9, 1.6, 0.85, { windows: true, front: -0.12 });
    mast(m, p, 1.2, d + 2.2, 3.5);
    if (p.domes) dome(m, 0, d + 3.05, 2.6, 0.46);
    for (const z of [-3.0, -5.6]) funnel(m, p, z, d + (z > -4 ? 0.4 : 0.9), 1.7, 1.4, 1.75);
    house(m, p, -4.4, d, 3.6, 4.2, 1.45);
    mast(m, p, -4.3, d + 1.5, 2.2);
    helipad(m, d + 0.02, -9.1, 0.6);
    for (const k of SIDES) {
      dome(m, k * 1.2, d + 1.45, -3.0, 0.24);
      dinghy(m, k * 2.1, d, 0.6);
      // Schwere Startrohre entlang der Bordwand
      for (let i = 0; i < 4; i++) {
        m.group({ at: [k * 2.12, d + 0.32, -1.9 - i * 1.15], rot: [-0.3, k * 0.1, 0] }, () => {
          m.use('lack', p.hull, 0.94).cylinder(0.27, 0.27, 1.9, 16, { at: [0, 0, -0.7], rot: FORWARD }).use('lack', p.accent).cylinder(0.24, 0.2, 0.06, 16, { at: [0, 0, 1.2], rot: FORWARD, bevel: 0 });
          for (const z of [-0.4, 0.4]) m.use('metall', STEEL).cylinder(0.29, 0.29, 0.07, 16, { at: [0, 0, z], rot: FORWARD, bevel: 0 });
          return m;
        });
      }
    }
    clutter(m, p, 2.2, d, -7.4, -6.6, 2);
    clutter(m, p, 1.6, d + 1.25, 0.6, 1.6, 2);
  }
  cells(m, p, 4.9, d + 0.3, 6, 3);
  m.use('lack', p.house, 0.9).cylinder(1.0, 0.92, 0.3, 26, { at: [0, d + 0.15, 7.1] }).cylinder(0.8, 0.72, 0.24, 24, { at: [0, d - 0.02, -8] }).cylinder(1.05, 0.95, 0.42, 26, { at: [0, d, -0.9] });
  // Drehbarer Werferblock mittschiffs
  const t = new Mesh();
  t.use('metall', DARK).cylinder(0.98, 0.92, 0.16, 26);
  t.use('lack', p.house).box(1.3, 0.56, 1.3, { at: [0, 0.14, -0.1], top: [0.85, 0.85], bevel: 0.05 });
  t.group({ at: [0, 1.1, -0.15], rot: [-0.42, 0, 0] }, () => {
    for (const x of SIDES) {
      t.use('lack', p.form === 'frachter' ? '#7a7650' : p.hull, 1.1).box(1.0, 1.0, 2.4, { at: [x * 0.56, -0.35, 0.1], bevel: 0.04 });
      for (const z of [-0.8, 0.1, 1.0]) t.use('metall', STEEL).box(1.05, 1.05, 0.07, { at: [x * 0.56, -0.375, z], bevel: 0.01 });
      for (let i = 0; i < 9; i++) {
        const [cx, cy] = [x * 0.56 + ((i % 3) - 1) * 0.31, -0.16 + Math.floor(i / 3) * 0.31];
        t.use('metall', '#0b0b0b').cylinder(0.125, 0.125, 0.02, 12, { at: [cx, cy, 1.3], rot: FORWARD, bevel: 0 });
        t.use('lack', p.accent).cylinder(0.085, 0.02, 0.14, 10, { at: [cx, cy, 1.28], rot: FORWARD, bevel: 0 });
      }
    }
    return t;
  });
  return ship(s, p, 'kreuzer', m, {
    turret: { mesh: t, at: [0, d + 0.42, -0.9] }, mounts: { rail: railgun(p), geschuetz: gunTurret(s, p), nah: closeIn(p) },
    half: [2.6, 10], freeboard: d, text: '58', resolution: 1536, soot: p.form === 'frachter' ? [0, d + 3.7, -6.5] : [0, d + 2.3, -3.1],
  });
}

function battleship(s: Style, p: Paint): ModelSource {
  const m = new Mesh();
  const d = 1.7;
  const at = hull(m, p, { l: 12.5, w: 3.3, d, sheer: 1.15, stern: 0.84 });
  // Barbetten der drei schweren Türme, der zweite überhöht
  const armor = p.form === 'frachter' ? '#6b6a48' : p.house;
  m.use('lack', armor, 0.92).cylinder(1.5, 1.45, 0.35, 32, { at: [0, d + 0.02, 8.6] }).cylinder(1.5, 1.45, 1.15, 32, { at: [0, d, 5.2] }).cylinder(1.5, 1.45, 0.25, 32, { at: [0, d, -7.3] });
  // Zitadelle in drei Stufen
  house(m, p, -0.4, d, 5.0, 7.2, 0.72, { lean: 0.97 });
  house(m, p, 1.9, d + 0.72, 3.6, 3.4, 1.05, { lean: 0.94 });
  house(m, p, 2.5, d + 1.77, 3.1, 2.0, 1.05, { lean: 0.94 });
  house(m, p, 2.6, d + 2.82, 2.6, 1.5, 0.85, { windows: true });
  // Kommandoturm mit Feuerleitgerät
  m.use('lack', p.house).cylinder(0.75, 0.6, 1.9, 20, { at: [0, d + 3.6, 1.9] });
  m.use('lack', p.house, 0.92).cylinder(0.95, 0.9, 0.12, 22, { at: [0, d + 4.4, 1.9] }).cylinder(0.72, 0.72, 0.5, 20, { at: [0, d + 5.4, 1.9] });
  m.use('lack', p.house, 1.04).box(2.6, 0.26, 0.34, { at: [0, d + 5.5, 1.9], bevel: 0.05 });
  mast(m, p, 0.6, d + 2.8, 4.4);
  funnel(m, p, -0.7, d + 0.7, 2.0, 1.9, 2.7);
  funnel(m, p, -2.7, d + 0.7, 1.8, 1.6, 2.3);
  house(m, p, -4.4, d + 0.0, 3.4, 2.4, 1.5, { lean: 0.94 });
  house(m, p, -4.3, d + 1.5, 2.3, 1.9, 1.12, { lean: 0.96, doors: false });
  if (p.domes) dome(m, 0, d + 3.7, 3.1, 0.4);
  // Sockel der Seitentürme
  for (const k of SIDES) {
    for (const z of [1.6, -2.4]) m.use('lack', p.house, 0.9).cylinder(0.82, 0.78, 0.72, 22, { at: [k * 2.35, d, z] });
    m.use('lack', p.house, 0.9).cylinder(0.55, 0.45, 0.3, 18, { at: [k * 1.35, d + 2.5, 3.1] });
    dinghy(m, k * 2.55, d + 0.02, -0.5);
    dinghy(m, k * 2.6, d + 0.02, -4.6);
    dome(m, k * 0.85, d + 2.62, -4.0, 0.26);
    clutter(m, p, 2.75, d, 3.4, 4.4, 2);
    // Panzergürtel mit Plattenstößen
    for (let i = 0; i < 11; i++) {
      const [z0, z1] = [-7 + i * 1.08, -7 + i * 1.08 + 1.05];
      const x = (z: number, y: number): number => { const c = at((z + 12.5) / 25); return k * (c.half[1] + (c.half[2] - c.half[1]) * y); };
      m.use('lack', p.hull, 0.9 + (i % 2) * 0.05).loft([[x(z0, 0.15), z0], [x(z0, 0.15) + k * 0.07, z0], [x(z1, 0.15) + k * 0.07, z1], [x(z1, 0.15), z1]], 0.3, [[x(z0, 0.95), z0], [x(z0, 0.95) + k * 0.07, z0], [x(z1, 0.95) + k * 0.07, z1], [x(z1, 0.95), z1]], 0.9, { bevel: 0.012 });
    }
  }
  cells(m, p, -10, d + 0.28, 5, 3);
  return ship(s, p, 'schlachtschiff', m, {
    turret: { mesh: tripleTurret(p), at: [0, d + 0.3, 8.6] }, mounts: { geschuetz: gunTurret(s, p), nah: closeIn(p), rail: railgun(p) },
    half: [3.3, 12.5], freeboard: d, text: '01', resolution: 2048, soot: [0, d + 3.6, -1.4],
  });
}

function landingCraft(s: Style, p: Paint): ModelSource {
  const m = new Mesh();
  // Kastenform mit offener Ladefläche und Bugklappe
  m.use('lack', p.boot).loft([[-1.7, -4.4], [1.7, -4.4], [1.7, 3.3], [-1.7, 3.3]], -0.6, [[-2.0, -4.6], [2.0, -4.6], [2.0, 4.1], [-2.0, 4.1]], 0.1, { bevel: 0.04 });
  m.use('lack', p.deck).box(3.2, 0.12, 7.1, { at: [0, 0.28, 0.1], bevel: 0 });
  for (let i = 0; i < 9; i++) m.use('metall', '#5a5f60').box(3.1, 0.03, 0.06, { at: [0, 0.4, -2.2 + i * 0.68], bevel: 0 });
  for (const k of SIDES) {
    m.use('lack', p.hull).box(0.46, 1.3, 8.6, { at: [k * 1.86, 0.08, -0.25], top: [0.8, 1], bevel: 0.05 });
    m.use('lack', p.deck).box(0.38, 0.03, 8.4, { at: [k * 1.86, 1.38, -0.25], bevel: 0 });
    for (let i = 0; i < 10; i++) m.use('lack', p.hull, 0.88).box(0.07, 1.05, 0.1, { at: [k * 1.6, 0.3, -3.2 + i * 0.78], bevel: 0 });
    m.use('gummi', '#1b1a18');
    for (let i = 0; i < 5; i++) m.cylinder(0.32, 0.32, 0.15, 14, { at: [k * 2.13 - 0.075, 0.74, -3.3 + i * 1.6], rot: [0, 0, -PI / 2] });
    m.use('holz', '#7a6040').box(0.32, 0.32, 4.8, { at: [k * 1.32, 0.38, 0.5], bevel: 0.02 });
    m.use('metall', '#8a9092');
    for (let i = 0; i < 8; i++) m.rod([k * 1.98, 1.4, -4.3 + i * 1.05], [k * 1.98, 1.74, -4.3 + i * 1.05], 0.014, 4);
    m.rod([k * 1.98, 1.74, -4.3], [k * 1.98, 1.74, 3.0], 0.011, 4);
    m.use('metall', STEEL).rod([k * 1.75, 1.35, 2.6], [k * 1.6, 1.3, 4.1], 0.03, 5);
  }
  m.use('lack', p.hull).box(3.7, 1.4, 0.14, { at: [0, 0.18, 4.15], rot: [0.32, 0, 0], bevel: 0.03 });
  for (let i = 0; i < 6; i++) m.use('metall', STEEL).box(3.4, 0.05, 0.05, { at: [0, 0.36 + i * 0.2, 4.18 + i * 0.068], rot: [0.32, 0, 0], bevel: 0 });
  house(m, p, -3.5, 0.35, 3.1, 1.6, 1.55);
  house(m, p, -3.5, 1.9, 2.0, 1.25, 0.85, { windows: true, lean: 0.95 });
  if (p.form === 'frachter') {
    m.use('stoff', '#8b7a4a').box(2.8, 0.05, 2.4, { at: [0, 2.0, -1.3], rot: [0.06, 0, 0], bevel: 0 });
    sandbags(m, -1.2, 3.0, 1.2, 3.0, 2);
  } else {
    mast(m, p, -3.8, 2.75, 1.2);
    for (const k of SIDES) m.use('lack', '#e2e0d6').cylinder(0.12, 0.12, 0.44, 10, { at: [k * 1.2, 2.05, -3.2], rot: FORWARD, bevel: 0.03 });
  }
  return ship(s, p, 'landungsboot', m, { mounts: { mg: machineGun() }, half: [2.1, 4.5], freeboard: 1.15, text: '23', resolution: 1024 });
}

/** Flugzeugträger. Die Stellplätze stehen in `airfield.ts`. */
function carrier(s: Style, p: Paint): ModelSource {
  const m = new Mesh();
  const y = DECK.height - 0.9;
  hull(m, p, { l: 14.2, w: 3.5, d: y - 0.55, sheer: 0.3, stern: 0.9, flare: 0.9 }, { rail: [0.02, 0.03] });
  // Flugdeck mit schräger Landebahn links
  const plan: P2[] = [[-3.2, -14.3], [4.3, -14.3], [4.7, -10.5], [4.7, 6], [3.6, 8.6], [2.6, 14.3], [-2.2, 14.3], [-3.6, 8], [-4.7, 3.4], [-4.7, -8.6]];
  const inner = plan.map(([x, z]): P2 => [x * 0.84, z * 0.96]);
  m.use('lack', p.hull, 0.86).loft(inner, y - 1.15, plan, y - 0.3, { bevel: 0 });
  m.use('lack', p.hull, 0.95).loft(plan, y - 0.3, plan, y - 0.05, { bevel: 0.02 });
  m.use('lack', p.form === 'frachter' ? '#6d6350' : '#3a3f42').loft(plan.map(([x, z]): P2 => [x * 0.985, z * 0.995]), y - 0.05, plan.map(([x, z]): P2 => [x * 0.985, z * 0.995]), y, { bevel: 0 });
  const line = (x0: number, z0: number, x1: number, z1: number, w: number, c = '#e4e2d8'): void => {
    m.use('lack', c).box(w, 0.012, Math.hypot(x1 - x0, z1 - z0), { at: [(x0 + x1) / 2, y, (z0 + z1) / 2], rot: [0, Math.atan2(x1 - x0, z1 - z0), 0], bevel: 0 });
  };
  // Decksplatten, Landebahn, Mittellinie, Startbahnen
  for (let i = -6; i <= 6; i++) m.use('metall', '#2c3134').box(8.6 - Math.abs(i) * 0.12, 0.006, 0.025, { at: [0, y, i * 2.1], bevel: 0 });
  line(1.4, -14, -3.4, 7, 0.13);
  line(-1.6, -14, -4.6, -1.2, 0.13);
  for (let i = 0; i < 10; i++) line(-0.1 - i * 0.4, -13.4 + i * 1.95, -0.32 - i * 0.4, -12.4 + i * 1.95, 0.13, '#e9d36a');
  line(0.85, 4.6, 0.85, 14, 0.08);
  line(-1.2, 6.4, -1.2, 14, 0.08);
  line(4.4, -13, 4.4, 5.4, 0.07, '#c23a2a');
  // Fangseile, Katapulte mit Strahlabweisern, Aufzüge
  for (let i = 0; i < 4; i++) m.use('metall', '#15181a').rod([-4.1, y + 0.03, -9.8 + i * 1.2], [0.8, y + 0.03, -8.8 + i * 1.2], 0.02, 5);
  for (const x of [-0.2, 1.85]) {
    m.use('metall', '#1a1f22').box(0.1, 0.02, 7.2, { at: [x, y, 10.2], bevel: 0 });
    m.use('metall', '#555c60').box(1.3, 0.05, 0.6, { at: [x, y + 0.18, 6.1], rot: [-0.7, 0, 0], bevel: 0.01 });
  }
  for (const z of [3.2, -7.2]) {
    m.use('lack', '#4b5154').box(2.3, 0.02, 3.0, { at: [3.35, y, z], bevel: 0 });
    m.use('lack', '#e9d36a').box(2.4, 0.014, 0.06, { at: [3.35, y, z + 1.52], bevel: 0 }).box(2.4, 0.014, 0.06, { at: [3.35, y, z - 1.52], bevel: 0 });
  }
  for (const [sx, sz] of DECK.slots) m.use('lack', '#e9d36a').lathe([[0.36, 0], [0.42, 0], [0.42, 0.012], [0.36, 0.012]], 18, { at: [sx, y, sz] });
  // Galerien und Netze unter der Deckskante, Rettungsinseln
  for (const k of SIDES) for (let i = 0; i < 18; i++) {
    m.use('metall', '#59605f').box(0.5, 0.02, 0.85, { at: [k * 4.82, y - 0.2, -8.4 + i * 0.82], rot: [0, 0, -k * 0.35], bevel: 0 });
    if (i % 3 === 0) m.use('lack', '#e2e0d6').cylinder(0.13, 0.13, 0.5, 10, { at: [k * 4.25, y - 0.62, -8 + i * 0.82], rot: FORWARD, bevel: 0.03 });
  }
  // Geschützplattformen
  for (const [x, z] of [[-4.15, -8.8], [4.35, -11.6], [-3.35, 8.6]] as const) m.use('lack', p.hull, 0.9).cylinder(0.8, 0.5, 0.4, 20, { at: [x, y - 0.4, z] });
  // Insel rechts
  const ix = 3.85;
  if (p.form === 'frachter') {
    m.use('lack', p.house).box(1.5, 1.9, 2.8, { at: [ix, y, 7.2], bevel: 0.05 });
    m.use('glas', GLASS).box(1.55, 0.3, 2.85, { at: [ix, y + 1.2, 7.2], bevel: 0 });
    m.group({ at: [ix, 0, 0] }, () => { funnel(m, p, 5.8, y, 1.2, 1.2, 3.2); return m; });
    m.use('stoff', '#8b7a4a').box(2.0, 0.05, 2.0, { at: [ix, y + 2.2, 7.6], rot: [0.1, 0, 0.05], bevel: 0 });
    for (const [x, z, c] of [[3.6, -13.2, '#8c4a36'], [3.5, -4.0, '#4d6a4a'], [-3.7, 2.4, '#3f5f6e']] as const) m.use('blech', c).box(1.1, 0.8, 1.2, { at: [x, y, z], bevel: 0.02 });
  } else {
    m.group({ at: [ix, 0, 0] }, () => {
      house(m, p, 6.6, y, 1.6, 4.6, 1.5);
      house(m, p, 7.0, y + 1.5, 1.5, 3.2, 1.0, { windows: true });
      house(m, p, 7.3, y + 2.5, 1.3, 2.0, 0.85, { windows: true });
      funnel(m, p, 5.2, y + 1.4, 1.2, 1.4, 2.0);
      mast(m, p, 6.7, y + 3.3, 3.0);
      dome(m, 0, y + 3.3, 8.0, 0.36);
      dome(m, 0, y + 1.5, 4.9 - 0.6, 0.26);
      return m;
    });
    if (p.ramp) {
      // Sprungschanze am Bug
      m.use('lack', '#3a3f42').loft([[-2.1, 10.8], [2.55, 10.8], [2.45, 14.3], [-2.0, 14.3]], y - 0.02, [[-2.1, 10.8], [2.55, 10.8], [2.45, 14.3], [-2.0, 14.3]], [y + 0.02, y + 0.02, y + 1.0, y + 1.0], { bevel: 0 });
    }
  }
  // Schlepper, Waffenwagen, Kran
  for (const [x, z] of [[1.4, -6.4], [1.6, 2.2], [-1.5, 3.6]] as const) {
    m.use('lack', '#d8b52c').box(0.46, 0.26, 0.8, { at: [x, y + 0.08, z], bevel: 0.04 }).box(0.36, 0.2, 0.26, { at: [x, y + 0.32, z - 0.18], bevel: 0.03 });
    for (const k of SIDES) for (const e of SIDES) m.use('gummi', '#1b1b1a').cylinder(0.1, 0.1, 0.08, 10, { at: [x + k * 0.22 - 0.04, y + 0.1, z + e * 0.25], rot: [0, 0, -PI / 2] });
  }
  for (let i = 0; i < 3; i++) m.use('lack', '#c9ccc6').cylinder(0.06, 0.06, 0.6, 8, { at: [2.1 + i * 0.16, y + 0.14, 5.2], rot: FORWARD, bevel: 0.02 });
  m.use('lack', '#d8b52c').box(0.6, 0.4, 1.3, { at: [4.1, y + 0.1, 2.0 + 0.4], bevel: 0.04 }).rod([4.1, y + 0.4, 2.0], [4.1, y + 1.9, 3.1], 0.06, 6);
  return ship(s, p, 'traeger', m, {
    turret: { mesh: closeIn(p), at: [2.3, y, 12.6] }, mounts: { nah: closeIn(p), werfer: boxLauncher(p) }, half: [3.5, 14.2], freeboard: y - 0.6, text: '71', resolution: 2048,
    extra: {
      decals: [
        { part: 'hull', at: [-0.6, y, 12.2], normal: [0, 1, 0], up: [0, 0, 1], size: [1.9, 1.5], shape: 'zahl', text: '71', color: '#e4e2d8' },
        { part: 'hull', at: [0.4, y, -13.7], normal: [0, 1, 0], up: [0, 0, 1], size: [6, 0.5], shape: 'streifen', color: 'team' },
        ...SIDES.map((k): Decal => ({ part: 'hull', at: [k * 3.3, 1.3, -5], normal: [k, 0, 0], up: [0, 1, 0], size: [5.5, 0.45], shape: 'streifen', color: 'team' })),
      ],
    },
  });
}

/** Hafen: Kai mit Halle auf Pfählen, zwei offene Seiten zum Wasser, Portalkran und Slipanlage. */
function harbour(s: Style): ModelSource {
  const m = new Mesh();
  const wood = paintOf(s).form === 'frachter';
  const half = 4.85;
  // Pfähle reichen bis auf den Grund
  for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) if (i % 4 === 0 || k % 4 === 0) m.use(wood ? 'holz' : 'beton', wood ? '#5b452b' : '#7d7a70').cylinder(0.22, 0.2, 2.6, 9, { at: [-4.5 + i * 2.25, -2.55, -4.5 + k * 2.25] });
  if (wood) for (let i = 0; i < 20; i++) m.use('holz', '#8f7046', 0.86 + ((i * 7) % 5) * 0.06).box(half * 2 / 20 - 0.03, 0.16, half * 2, { at: [-half + (i + 0.5) * (half / 10), 0.04, 0], bevel: 0 });
  else {
    m.use('beton', s.stone).box(half * 2, 0.42, half * 2, { at: [0, -0.22, 0], bevel: 0.06 });
    for (let i = -2; i <= 2; i++) m.use('beton', s.stone, 0.62).box(0.03, 0.01, half * 2 - 0.2, { at: [i * 1.9, 0.2, 0], bevel: 0 });
  }
  // Reifen als Fender, Poller, Leitern
  for (let i = 0; i < 5; i++) for (const k of SIDES) {
    m.use('gummi', '#1b1a18').cylinder(0.32, 0.32, 0.2, 12, { at: [-3.8 + i * 1.9, -0.35, k * (half + 0.1) - 0.1], rot: FORWARD }).cylinder(0.32, 0.32, 0.2, 12, { at: [k * (half + 0.1) - 0.1, -0.35, -3.8 + i * 1.9], rot: [0, 0, -Math.PI / 2] });
    if (i % 2) m.use('metall', DARK).cylinder(0.11, 0.14, 0.3, 9, { at: [-3.8 + i * 1.9, 0.2, k * 4.5] });
  }
  // Werfthalle mit Tor
  const [hx, hz, w, d, h] = [-2.3, -1.4, 4.2, 5.8, 3.2];
  if (wood) {
    for (const k of SIDES) for (let i = 0; i < 8; i++) m.use('blech', ['#8a6f56', '#7a4a30', '#93826c', '#6f6757'][(i + (k > 0 ? 2 : 0)) % 4]!).box(0.06, h - (i % 2) * 0.12, d / 8 + 0.02, { at: [hx + (k * w) / 2, 0.2, hz - d / 2 + (i + 0.5) * (d / 8)], bevel: 0 });
    for (let i = 0; i < 6; i++) m.use('blech', ['#8a6f56', '#93826c', '#7a4a30'][i % 3]!).box(w / 6 + 0.02, h, 0.06, { at: [hx - w / 2 + (i + 0.5) * (w / 6), 0.2, hz - d / 2], bevel: 0 });
    for (const k of SIDES) for (let i = 0; i < 6; i++) m.use(i === 2 && k > 0 ? 'stoff' : 'blech', i === 2 && k > 0 ? '#5b6a4a' : ['#93826c', '#8a6f56', '#7a4a30'][i % 3]!).box(w / 2 + 0.4, 0.06, d / 6 + 0.03, { at: [hx + k * (w / 4 + 0.05), h + 0.55, hz - d / 2 + (i + 0.5) * (d / 6)], rot: [0, 0, -k * 0.3], bevel: 0 });
  } else {
    for (const k of SIDES) {
      m.use('blech', s.wall).box(0.16, h, d, { at: [hx + (k * w) / 2, 0.2, hz], bevel: 0.03 });
      for (let i = 0; i < 5; i++) m.use('metall', STEEL).box(0.26, h, 0.16, { at: [hx + (k * w) / 2, 0.2, hz - d / 2 + 0.1 + i * 1.4], bevel: 0.02 });
      for (let i = 0; i < 3; i++) m.use('licht', '#ffe2a8', 1, 0.6).box(0.03, 0.45, 0.8, { at: [hx + k * (w / 2 + 0.09), 1.9, hz - 1.8 + i * 1.7], bevel: 0 }).set({ glow: 0 });
    }
    m.use('blech', s.wall).box(w, h, 0.16, { at: [hx, 0.2, hz - d / 2], bevel: 0.03 });
    // Bogendach aus Bahnen
    for (let i = 0; i < 8; i++) {
      const [a0, a1] = [(i / 8) * Math.PI, ((i + 1) / 8) * Math.PI];
      const [x0, y0, x1, y1] = [-Math.cos(a0) * (w / 2 + 0.15), Math.sin(a0) * 1.25, -Math.cos(a1) * (w / 2 + 0.15), Math.sin(a1) * 1.25];
      for (let k = 0; k < 4; k++) m.use(k === 1 && (i === 3 || i === 4) ? 'glas' : 'blech', k === 1 && (i === 3 || i === 4) ? '#2a4a55' : s.roof, 0.94 + ((i + k) % 2) * 0.09).box(Math.hypot(x1 - x0, y1 - y0) + 0.03, 0.09, d / 4 - 0.02, { at: [hx + (x0 + x1) / 2, h + 0.2 + (y0 + y1) / 2, hz - d / 2 + (k + 0.5) * (d / 4)], rot: [0, 0, Math.atan2(y1 - y0, x1 - x0)], bevel: 0.01 });
    }
    m.use('lack', s.trim).box(w + 0.3, 0.3, 0.22, { at: [hx, h + 0.05, hz + d / 2], bevel: 0.03 });
  }
  // Rohbau eines Boots in der Halle
  m.use('metall', '#7a4a30').box(1.5, 0.5, 3.6, { at: [hx, 0.7, hz + 0.3], top: [1.2, 1.05], bevel: 0.06 });
  for (const z of [-1.2, 0.4, 1.8]) m.use('holz', '#6e5333').box(2.0, 0.45, 0.2, { at: [hx, 0.2, hz + z], bevel: 0 });
  m.use('licht', '#cfeaff', 1, 1.6).box(0.1, 0.1, 0.1, { at: [hx + 0.8, 1.2, hz + 1.7], bevel: 0 }).set({ glow: 0 });
  // Portalkran über dem freien Kai
  const crane = wood ? '#8a6a42' : '#c49a2e';
  for (const x of [1.0, 4.3]) {
    for (const z of [-3.4, -1.4]) m.use(wood ? 'holz' : 'lack', crane).box(0.2, 4.6, 0.2, { at: [x, 0.2, z], bevel: 0.02 });
    m.rod([x, 0.6, -3.4], [x, 4.5, -1.4], 0.05, 5).box(0.22, 0.22, 2.4, { at: [x, 4.75, -2.4], bevel: 0.02 });
  }
  for (const z of [-3.3, -1.5]) m.use(wood ? 'holz' : 'lack', crane).box(3.8, 0.24, 0.2, { at: [2.65, 4.95, z], bevel: 0.02 });
  m.use('lack', crane).box(0.34, 0.34, 7.2, { at: [2.65, 5.15, 0.2], bevel: 0.03 });
  m.use('metall', DARK).box(0.6, 0.35, 0.7, { at: [2.65, 4.85, 2.6], bevel: 0.03 }).rod([2.65, 4.85, 2.6], [2.65, 2.0, 2.6], 0.025, 4).box(0.24, 0.3, 0.16, { at: [2.65, 1.75, 2.6], bevel: 0.03 });
  // Stapel und Leuchtfeuer
  for (const [x, z, c] of [[1.6, 1.2, '#8c4a36'], [1.6, 2.2, '#3f5f6e'], [3.9, 1.6, '#a9822e']] as const) m.use('blech', c).box(1.0, 0.8, 0.9, { at: [x, 0.2, z], bevel: 0.02 });
  barrel(m, 4.3, 3.4, '#8f3d2c');
  barrel(m, 4.0, 3.7, '#4f6a4a');
  crate(m, -4.2, 0.2, 3.6, 0.5, 0.3, '#8a6a42');
  m.use('beton', '#d6d2c4').cylinder(0.42, 0.28, 2.6, 14, { at: [4.35, 0.2, 4.35], bevel: 0.03 });
  for (const y of [0.8, 1.8]) m.use('lack', '#a5342a').cylinder(0.4 - y * 0.05, 0.38 - y * 0.05, 0.36, 14, { at: [4.35, 0.2 + y, 4.35], bevel: 0 });
  m.use('licht', '#ffe08a', 1, 1.8).cylinder(0.2, 0.2, 0.32, 12, { at: [4.35, 2.85, 4.35], bevel: 0 }).set({ glow: 0 });
  m.use('lack', '#a5342a').lathe([[0.34, 0], [0.2, 0.18], [0, 0.32]], 12, { at: [4.35, 3.17, 4.35] });
  if (!wood) {
    floodlight(m, -4.5, 4.4, 3.4);
    cooler(m, hx, h + 1.4, hz - 1.4, 0.9);
  }
  flag(m, -4.5, 2.4, 0.2, 5.4);
  return staged({ name: nameOf(s, 'werft'), parts: [{ name: 'body', mesh: m }], surface: { resolution: 1024, style: 'gebaeude', dustHeight: 0.6, dustAmount: 0.5, reach: 0.95, noBottom: ['body'], livery: s.livery, decals: [{ part: 'body', at: [hx, h + 0.2, hz + d / 2 + 0.12], normal: [0, 0, 1], up: [0, 1, 0], size: [w - 0.4, 0.2], shape: 'streifen', color: 'team' }] } }, 'werft', s.look);
}

const dim = (hex: string, k: number): string => `#${[1, 3, 5].map((i) => Math.round(Number.parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;

export function shipSources(s: Style): Record<string, () => ModelSource> {
  const bright = paintOf(s);
  // Unter der Sonne im Spiel wirkt Marinegrau heller als auf dem Farbfächer
  const p: Paint = { ...bright, hull: dim(bright.hull, 0.9), house: dim(bright.house, 0.8) };
  return {
    [nameOf(s, 'patrouille')]: () => patrolBoat(s, p), [nameOf(s, 'zerstoerer')]: () => destroyer(s, p), [nameOf(s, 'kreuzer')]: () => cruiser(s, p), [nameOf(s, 'schlachtschiff')]: () => battleship(s, p),
    [nameOf(s, 'landungsboot')]: () => landingCraft(s, p), [nameOf(s, 'traeger')]: () => carrier(s, p), [nameOf(s, 'werft')]: () => harbour(s),
  };
}
