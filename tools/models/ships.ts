/**
 * Schiffe und Häfen aller Länder. Die Wasserlinie liegt bei y = 0, der Bug zeigt nach +z.
 * Lagen und Schussfelder der Geschütze stehen in `src/data/ships.ts`, hier entsteht jedes Teil einmal, das Spiel setzt es an seine Plätze.
 */
import { DECK_PLAN, MAIN_TURRET, LANDING, SHIP_LONG } from '../../src/data/ships.ts';
import { DARK, FORWARD, GLASS, STEEL } from './armour.ts';
import { barrel, cooler, crate, flag, floodlight, sandbags } from './buildings.ts';
import type { Part } from './glb.ts';
import type { Style } from './late.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import { staged } from './staging.ts';
import type { Decal, SurfaceSpec, Trace } from './surface.ts';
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
  // Umlaufender Rand in der Farbe der Seite, darauf das graue Dach
  m.use('lack', 'T', 0.92).box(w * k * 1.05, 0.09, d * k * 1.05, { at: [0, y + h - 0.02, z + f], bevel: 0.015 });
  m.use('lack', p.house, 0.84).box(w * k * 0.84, 0.03, d * k * 0.84, { at: [0, y + h + 0.07, z + f], bevel: 0 });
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
  for (const s of SIDES) m.use('lack', 'T', 0.95).box(0.55, 0.36, 0.7, { at: [s * (w / 2) * 1.04, y + h * 0.16, z + d * 0.2], bevel: 0.03 });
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
    m.apart('radar', [0, h * 0.58 + 0.2, 0.46], (r) => {
      for (let i = 0; i < 9; i++) r.use('metall', '#6d7476').box(0.17, 0.42, 0.03, { at: [(i - 4) * 0.17, 0, 0.06 - ((i - 4) / 4) ** 2 * 0.1], rot: [0, (i - 4) * 0.07, 0], bevel: 0 });
      r.use('metall', DARK).box(0.5, 0.08, 0.16, { at: [0, 0, -0.02], bevel: 0.01 });
    });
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
  // Breites Farbband unter der Kappe
  const at = 0.72;
  const wide = 1 - (1 - lean) * at;
  m.use('lack', 'T', 0.95).box(w * wide * 1.02, h * 0.2, d * wide * 1.02, { at: [0, y + h * at, z - d * 0.08 * at], top: [1 - (1 - lean) * 0.24, 1 - (1 - lean) * 0.24], bevel: 0.01 });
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
  if (p.form === 'kantig') t.use('lack', 'T', 0.95).box(0.5, 0.035, 0.78, { at: [0, 0.75, -0.16], bevel: 0.01 });
  else t.use('lack', 'T', 0.95).box(0.9, 0.035, 0.34, { at: [0, 0.69, 0.12], bevel: 0.01 });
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

/** So viel größer als gezeichnet sitzt der Drillingsturm auf dem Schiff. */
const HEAVY_SIZE = 1.32;
/** Drehachse der Rohre im Turm. */
const TRUNNION: P3 = [0, 0.72 * HEAVY_SIZE, 0.75 * HEAVY_SIZE];

/** Drillingsturm schweren Kalibers: flacher, keilförmiger Panzerkasten mit breitem Heck, Entfernungsmesser und Luken. */
function tripleTurret(p: Paint): Mesh {
  const t = new Mesh();
  const c = p.form === 'frachter' ? '#6b6a48' : p.house;
  t.group({ scale: HEAVY_SIZE }, () => {
    t.use('metall', '#3a3f41').cylinder(1.42, 1.36, 0.22, 34);
    // Kasten mit schräger Stirn, die Seiten ziehen nach hinten ein, das Heck lädt aus
    t.use('lack', c).loft([[-1.25, -2.15], [1.25, -2.15], [1.6, -0.5], [1.38, 1.2], [-1.38, 1.2], [-1.6, -0.5]], 0.2, [[-1.12, -2.05], [1.12, -2.05], [1.42, -0.5], [1.12, 0.5], [-1.12, 0.5], [-1.42, -0.5]], [1.12, 1.12, 1.18, 1.08, 1.08, 1.18], { bevel: 0.045 });
    t.use('lack', c, 0.9).box(2.1, 0.62, 0.42, { at: [0, 0.32, -2.2], bevel: 0.05 });
    t.use('lack', 'T', 0.95).box(1.75, 0.05, 1.05, { at: [0, 1.13, -1.15], bevel: 0.01 });
    // Stirnplatte mit drei Scharten
    t.use('metall', '#2a2e30').box(0.42, 0.52, 0.2, { at: [-0.5, 0.42, 0.86], rot: [-0.5, 0, 0], bevel: 0.02 }).box(0.42, 0.52, 0.2, { at: [0, 0.42, 0.86], rot: [-0.5, 0, 0], bevel: 0.02 }).box(0.42, 0.52, 0.2, { at: [0.5, 0.42, 0.86], rot: [-0.5, 0, 0], bevel: 0.02 });
    // Entfernungsmesser quer durch den Turm
    t.use('lack', c, 0.95).box(3.7, 0.26, 0.34, { at: [0, 0.74, -1.5], bevel: 0.05 });
    for (const k of SIDES) {
      t.use('glas', '#0d1518').box(0.03, 0.13, 0.18, { at: [k * 1.86, 0.8, -1.5], bevel: 0 });
      t.use('metall', STEEL).cylinder(0.21, 0.19, 0.09, 14, { at: [k * 0.74, 1.15, -0.25] });
      // Griffstangen und Plattenstöße an den Seiten
      for (let i = 0; i < 4; i++) t.use('metall', '#8a9092').rod([k * (1.5 - i * 0.012), 0.35 + i * 0.17, -0.95], [k * (1.5 - i * 0.012), 0.35 + i * 0.17, -0.62], 0.016, 4);
      t.use('lack', c, 0.8).box(0.03, 0.7, 0.04, { at: [k * 1.47, 0.3, 0.1], rot: [0, 0, k * 0.14], bevel: 0 });
    }
    t.use('metall', DARK).box(0.34, 0.2, 0.5, { at: [0, 1.14, -0.2], bevel: 0.03 });
    for (let i = 0; i < 5; i++) t.use('metall', '#8a9092').box(0.32, 0.02, 0.03, { at: [0.7, 0.3 + i * 0.16, -2.43], bevel: 0 });
    return t;
  });
  return t;
}

/** Die drei Rohre dazu, vom Drehpunkt nach vorn: Manschette, Mantelrohr, schlankes Rohr, verdickte Mündung. */
function tripleBarrels(): Mesh {
  const t = new Mesh();
  t.group({ scale: HEAVY_SIZE }, () => {
    for (const k of [-0.5, 0, 0.5]) {
      t.use('stoff', '#26292a').cylinder(0.27, 0.19, 0.42, 14, { at: [k, 0, 0.12], rot: FORWARD, bevel: 0.04 });
      t.use('metall', '#7b8386').cylinder(0.175, 0.15, 1.25, 16, { at: [k, 0, 0.5], rot: FORWARD, bevel: 0 }).cylinder(0.135, 0.105, 2.35, 16, { at: [k, 0, 1.72], rot: FORWARD, bevel: 0 }).cylinder(0.13, 0.13, 0.17, 16, { at: [k, 0, 4.03], rot: FORWARD, bevel: 0.02 });
      t.use('metall', '#4d5355').cylinder(0.165, 0.165, 0.07, 16, { at: [k, 0, 1.7], rot: FORWARD, bevel: 0.01 });
      t.use('metall', '#080808').cylinder(0.075, 0.075, 0.012, 12, { at: [k, 0, 4.2], rot: FORWARD, bevel: 0 });
    }
    return t;
  });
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
  /** Hebbare Rohre, Lage des Drehpunkts im Turm. */
  barrels?: { mesh: Mesh; at: P3 };
  mounts?: Partial<Record<'geschuetz' | 'nah' | 'werfer' | 'rail' | 'mg', Mesh>>;
  /** Bugklappe des Landungsboots. */
  ramp?: Mesh;
  /** Fahrender Aufzug des Trägers. */
  lift?: { mesh: Mesh; at: P3 };
  half: [number, number];
  freeboard: number;
  text: string;
  resolution: number;
  soot?: P3;
  extra?: Partial<SurfaceSpec>;
}

function ship(s: Style, p: Paint, type: string, m: Mesh, o: Fitting): ModelSource {
  // Alle Lagen längs wandern mit der Streckung des Rumpfs
  const long = m.long;
  const [w, l] = [o.half[0], o.half[1] * long];
  const spread = ([x, y, z]: P3): P3 => [x, y, z * long];
  const parts: Part[] = [{ name: 'hull', mesh: m }];
  if (o.turret) parts.push({ name: 'turret', mesh: o.turret.mesh, at: spread(o.turret.at) });
  if (o.barrels) parts.push({ name: 'rohre', mesh: o.barrels.mesh, at: o.barrels.at });
  if (o.lift) parts.push({ name: 'aufzug', mesh: o.lift.mesh, at: o.lift.at });
  if (o.ramp) parts.push({ name: 'klappe', mesh: o.ramp, at: [...LANDING.ramp.at] });
  // Die weiteren Geschütze liegen beim Backen weit weg, damit sie keinen Schatten auf den Rumpf malen.
  const place: Record<string, P3> = { ...(o.turret && { turret: [40, 0, 0] as P3 }), ...(o.ramp && { klappe: [40, 0, 0] as P3 }), ...(o.barrels && { rohre: [40, 30, 0] as P3 }), ...(o.lift && { aufzug: [40, 30, 0] as P3 }) };
  Object.entries(o.mounts ?? {}).forEach(([name, mesh], i) => {
    parts.push({ name, mesh, at: [0, 0, 0] });
    place[name] = [60 + i * 20, 0, 0];
  });
  return {
    name: nameOf(s, type), parts,
    surface: vehicleSurface({
      livery: s.livery, dustHeight: 0.25, dustAmount: p.form === 'frachter' ? 0.35 : 0.06, reach: 0.9, noBottom: ['hull'], resolution: o.resolution, rust: p.rust ?? 0.2, wear: p.form === 'frachter' ? 1 : 0.5,
      place, alone: Object.keys(place),
      ...(o.soot && { soot: [{ part: 'hull', at: spread(o.soot), radius: 0.9, strength: 0.85 }] }),
      decals: [
        { part: 'hull', at: [0, o.freeboard + 0.02, -l * 0.94], normal: [0, 1, 0], up: [0, 0, -1], size: [w * 1.36, 0.7], shape: 'streifen', color: 'team' },
        ...SIDES.flatMap((k): Decal[] => [
          { part: 'hull', at: [k * w * 0.86, o.freeboard * 0.7, l * 0.55], normal: [k, 0, 0], up: [0, 1, 0], size: [l * 0.13, o.freeboard * 0.42], shape: 'zahl', text: o.text, color: '#e8e8e0' },
          { part: 'hull', at: [k * w * 0.97, o.freeboard * 0.84, -l * 0.2], normal: [k, 0, 0], up: [0, 1, 0], size: [l * 1.15, o.freeboard * 0.2], shape: 'streifen', color: 'team' },
        ]),
      ],
      ...o.extra,
    }),
  };
}

function patrolBoat(s: Style, p: Paint): ModelSource {
  const m = new Mesh();
  m.long = SHIP_LONG.patrouille;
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
  return ship(s, p, 'patrouille', m, { turret: { mesh: t, at: [...MAIN_TURRET.patrouille.at] }, mounts: { werfer: boxLauncher(p) }, half: [1.42, 4.3], freeboard: d, text: '07', resolution: 1024 });
}

function destroyer(s: Style, p: Paint): ModelSource {
  const m = new Mesh();
  m.long = SHIP_LONG.zerstoerer;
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
    turret: { mesh: gunTurret(s, p), at: [...MAIN_TURRET.zerstoerer.at] }, mounts: { geschuetz: gunTurret(s, p), nah: closeIn(p) },
    half: [2.2, 8.3], freeboard: d, text: '41', resolution: 1536, soot: p.form === 'frachter' ? [0, d + 3.3, -4.7] : [0, d + 2.6, -1.7],
  });
}

function cruiser(s: Style, p: Paint): ModelSource {
  const m = new Mesh();
  m.long = SHIP_LONG.kreuzer;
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
    turret: { mesh: t, at: [...MAIN_TURRET.kreuzer.at] }, mounts: { rail: railgun(p), geschuetz: gunTurret(s, p), nah: closeIn(p) },
    half: [2.6, 10], freeboard: d, text: '58', resolution: 1536, soot: p.form === 'frachter' ? [0, d + 3.7, -6.5] : [0, d + 2.3, -3.1],
  });
}

function battleship(s: Style, p: Paint): ModelSource {
  const m = new Mesh();
  m.long = SHIP_LONG.schlachtschiff;
  const d = 1.7;
  const at = hull(m, p, { l: 12.5, w: 2.9, d, sheer: 0.8, stern: 0.72, flare: 0.66 });
  const heavy = p.form === 'frachter' ? '#6b6a48' : p.house;
  const box = (x: number, y: number, z: number, w: number, h: number, l: number, o: { c?: string; tone?: number; top?: [number, number]; shift?: [number, number] } = {}): void => {
    m.use('lack', o.c ?? p.house, o.tone ?? 1).box(w, h, l, { at: [x, y, z], ...(o.top && { top: o.top }), ...(o.shift && { shift: o.shift }), bevel: 0.05 });
  };
  // Barbetten der beiden schweren Türme, davor Wellenbrecher
  m.use('lack', heavy, 0.88).cylinder(1.95, 1.88, 0.83, 36, { at: [0, d + 0.01, 6.4] }).cylinder(1.95, 1.88, 0.27, 36, { at: [0, d, -7.6] });
  for (const k of SIDES) m.use('lack', p.hull, 1.05).box(0.07, 0.42, 1.9, { at: [k * 0.72, d + 0.42, 9.9], rot: [0, k * 0.95, 0], bevel: 0.01 });

  // Panzerdeck über die ganze Mitte, darauf in Stufen: Brückenblock, Mast, Schornstein, achterer Aufbau
  box(0, d, -0.1, 4.7, 0.62, 10.6, { top: [0.93, 0.98] });
  m.use('lack', p.deck, 1.12).box(4.2, 0.03, 10.1, { at: [0, d + 0.63, -0.1], bevel: 0 });
  // Teamfarbene Decksplanen zwischen den Aufbauten
  for (const [z, l] of [[4.15, 0.8], [-0.95, 0.62], [-5.0, 0.6]] as const) m.use('lack', 'T').box(3.5, 0.09, l * 1.3, { at: [0, d + 0.64, z], bevel: 0.02 });

  // Brückenblock: Sockel, breite Admiralsbrücke mit abgeschrägten Ecken, Steuerhaus, runder Feuerleitstand
  box(0, d + 0.62, 2.35, 3.1, 0.85, 3.2, { top: [0.94, 0.96] });
  const ring = (w: number, l: number, cut: number, z: number): P2[] => [[-w, z - l], [w, z - l], [w, z + l - cut], [w - cut, z + l], [-w + cut, z + l], [-w, z + l - cut]];
  m.use('lack', p.house, 1.04).loft(ring(1.62, 1.35, 0.7, 2.55), d + 1.47, ring(1.72, 1.45, 0.72, 2.55), d + 2.12, { bevel: 0.04 });
  m.use('glas', '#0b1417').loft(ring(1.735, 1.465, 0.73, 2.55), d + 2.12, ring(1.735, 1.465, 0.73, 2.55), d + 2.4, { bevel: 0 });
  m.use('lack', p.house).loft(ring(1.8, 1.53, 0.76, 2.55), d + 2.4, ring(1.72, 1.45, 0.72, 2.55), d + 2.56, { bevel: 0.03 });
  for (let i = -5; i <= 5; i++) m.use('lack', p.house, 1.05).box(0.05, 0.3, 0.04, { at: [i * 0.2, d + 2.11, 2.55 + 1.48], bevel: 0 });
  m.use('lack', 'T').box(2.3, 0.05, 1.1, { at: [0, d + 2.56, 2.0], bevel: 0.01 });
  box(0, d + 2.56, 2.75, 2.0, 0.78, 1.3, { top: [0.9, 0.9] });
  m.use('glas', '#0b1417').box(1.88, 0.2, 1.22, { at: [0, d + 2.95, 2.75], bevel: 0 });
  m.use('lack', p.house).cylinder(0.72, 0.62, 0.95, 24, { at: [0, d + 3.34, 2.6] }).cylinder(0.86, 0.82, 0.12, 26, { at: [0, d + 3.8, 2.6] }).cylinder(0.6, 0.6, 0.42, 22, { at: [0, d + 4.29, 2.6] });
  m.use('glas', '#0b1417').cylinder(0.75, 0.74, 0.16, 24, { at: [0, d + 4.0, 2.6], bevel: 0 });
  // Feuerleitgerät: langer Querbalken mit Linsen
  m.use('lack', p.house, 1.05).box(2.9, 0.3, 0.38, { at: [0, d + 4.6, 2.6], bevel: 0.06 });
  for (const k of SIDES) m.use('glas', '#0d1518').box(0.04, 0.16, 0.22, { at: [k * 1.46, d + 4.67, 2.6], bevel: 0 });

  // Hoher Gittermast auf vier Beinen, oben Plattform, Rahenantennen und das große Suchradar
  const [mz, foot, top] = [0.62, d + 0.62, d + 8.1];
  const leg = (i: number, y: number): P3 => {
    const t = (y - foot) / (top - foot);
    return [(i % 2 ? 1 : -1) * (0.82 - t * 0.56), y, mz + ((i < 2 ? -1 : 1) * (0.78 - t * 0.55)) / m.long];
  };
  const steel = p.form === 'frachter' ? '#7a5a40' : '#5c6467';
  for (let i = 0; i < 4; i++) m.use('metall', steel).rod(leg(i, foot), leg(i, top), 0.065, 7);
  for (let k = 0; k < 9; k++) {
    const [y0, y1] = [foot + ((top - foot) * k) / 9, foot + ((top - foot) * (k + 1)) / 9];
    for (const [a, b] of [[0, 1], [1, 3], [3, 2], [2, 0]] as const) m.use('metall', steel).rod(leg(a, y0), leg(b, y1), 0.03, 4).rod(leg(b, y0), leg(a, y1), 0.03, 4).rod(leg(a, y1), leg(b, y1), 0.032, 4);
  }
  for (const [y, w] of [[d + 4.7, 1.5], [top, 1.1]] as const) {
    m.use('metall', '#3b4143').box(w, 0.07, w, { at: [0, y, mz], bevel: 0.01 });
    for (const a of SIDES) for (const b of SIDES) m.use('metall', '#8a9092').rod([(a * w) / 2, y, mz + (b * w) / 2 / m.long], [(a * w) / 2, y + 0.34, mz + (b * w) / 2 / m.long], 0.014, 4);
  }
  for (const [y, w] of [[d + 6.2, 1.5], [d + 7.3, 1.0]] as const) {
    m.use('metall', '#8a9092').rod([-w, y, mz], [w, y, mz], 0.032, 5);
    for (const k of SIDES) for (const e of [1, 0.6]) m.rod([k * w * e, y, mz], [k * w * e, y + 0.5, mz], 0.014, 4);
  }
  if (p.domes) dome(m, 0, d + 4.76, mz - 0.2, 0.42);
  m.use('metall', DARK).cylinder(0.16, 0.13, 0.36, 12, { at: [0, top + 0.07, mz] });
  m.apart('radar', [0, top + 0.42, mz], (r) => {
    // Gewölbte Gitterwand mit Speisehorn
    const bend = (x: number): number => 0.22 - 0.2 * x * x;
    for (let i = -4; i <= 4; i++) r.use('metall', '#aab1b2').rod([i * 0.26, -0.06 + Math.abs(i) * 0.03, bend(i * 0.26) - 0.3], [i * 0.26, 0.74 - Math.abs(i) * 0.03, bend(i * 0.26) - 0.24], 0.018, 4);
    for (let k = 0; k < 5; k++) for (let i = -4; i < 4; i++) r.use('metall', '#c2c8c8').rod([i * 0.26, 0.06 + k * 0.15, bend(i * 0.26) - 0.28], [(i + 1) * 0.26, 0.06 + k * 0.15, bend((i + 1) * 0.26) - 0.28], 0.015, 4);
    r.use('metall', DARK).rod([0, 0, 0], [0, 0.3, 0.62], 0.026, 5).box(0.16, 0.14, 0.18, { at: [0, 0.26, 0.6], bevel: 0.02 }).box(0.3, 0.2, 0.24, { at: [0, -0.02, -0.16], bevel: 0.03 });
  });
  m.use('metall', '#8a9092').rod([0.35, top, mz], [0.35, top + 2.1, mz], 0.018, 5);
  m.use('licht', '#ff3826', 1, 1.6).box(0.1, 0.1, 0.1, { at: [0.35, top + 2.1, mz], bevel: 0 }).set({ glow: 0 });

  funnel(m, p, -1.9, d + 0.62, 2.0, 2.4, 2.5);
  // Achterer Aufbau mit Sockel für die Railgun
  box(0, d + 0.62, -4.0, 3.0, 0.9, 2.7, { top: [0.93, 0.95] });
  m.use('lack', p.house, 0.9).cylinder(1.0, 0.95, 0.5, 26, { at: [0, d + 1.5, -4.0] });

  for (const k of SIDES) {
    // Sockel der vier Seitentürme und der Nahbereichsabwehr
    for (const z of [2.5, -2.7]) m.use('lack', p.house, 0.88).cylinder(0.86, 0.8, 0.66, 24, { at: [k * 2.1, d, z] });
    m.use('lack', p.house, 0.9).box(1.0, 1.85, 0.62, { at: [k * 1.45, d, 0.2], top: [0.95, 0.95], bevel: 0.04 });
    m.use('lack', p.house, 0.9).cylinder(0.52, 0.46, 0.1, 18, { at: [k * 1.55, d + 1.82, 0.2] });
    dinghy(m, k * 2.35, d + 0.64, -0.75);
    dome(m, k * 1.1, d + 1.52, -3.1, 0.24);
    clutter(m, p, 2.3, d, 4.9, 5.9, 2);
    // Bullaugen am Sockeldeck, Panzergürtel mit Plattenstößen
    for (let i = 0; i < 12; i++) m.use('metall', '#1b1f21').box(0.03, 0.15, 0.17, { at: [k * 2.3, d + 0.26, -4.6 + i * 0.8], bevel: 0 });
    for (let i = 0; i < 12; i++) {
      const [z0, z1] = [-7 + i * 1.08, -7 + i * 1.08 + 1.05];
      const x = (z: number, y: number): number => { const c = at((z + 12.5) / 25); return k * (c.half[1] + (c.half[2] - c.half[1]) * y); };
      m.use('lack', p.hull, 0.9 + (i % 2) * 0.06).loft([[x(z0, 0.15), z0], [x(z0, 0.15) + k * 0.08, z0], [x(z1, 0.15) + k * 0.08, z1], [x(z1, 0.15), z1]], 0.3, [[x(z0, 0.95), z0], [x(z0, 0.95) + k * 0.08, z0], [x(z1, 0.95) + k * 0.08, z1], [x(z1, 0.95), z1]], 0.95, { bevel: 0.012 });
    }
  }
  cells(m, p, -10.4, d + 0.16, 5, 2);
  return ship(s, p, 'schlachtschiff', m, {
    turret: { mesh: tripleTurret(p), at: [...MAIN_TURRET.schlachtschiff.at] }, barrels: { mesh: tripleBarrels(), at: TRUNNION }, mounts: { geschuetz: gunTurret(s, p), nah: closeIn(p), rail: railgun(p) },
    half: [2.9, 12.5], freeboard: d, text: '01', resolution: 2048, soot: [0, d + 3.2, -2.1],
  });
}

function landingCraft(s: Style, p: Paint): ModelSource {
  const m = new Mesh();
  m.long = LANDING.long;
  m.group({ scale: LANDING.scale }, () => {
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
    house(m, p, -3.5, 0.35, 3.1, 1.6, 1.55);
    house(m, p, -3.5, 1.9, 2.0, 1.25, 0.85, { windows: true, lean: 0.95 });
    if (p.form === 'frachter') {
      m.use('stoff', '#8b7a4a').box(2.8, 0.05, 2.4, { at: [0, 2.0, -1.3], rot: [0.06, 0, 0], bevel: 0 });
      sandbags(m, -1.2, 3.0, 1.2, 3.0, 2);
    } else {
      mast(m, p, -3.8, 2.75, 1.2);
      for (const k of SIDES) m.use('lack', '#e2e0d6').cylinder(0.12, 0.12, 0.44, 10, { at: [k * 1.2, 2.05, -3.2], rot: FORWARD, bevel: 0.03 });
    }
    return m;
  });
  // Bugklappe als eigenes Teil, Drehpunkt unten. Sie steht senkrecht und legt sich im Spiel nach vorn auf den Strand
  const ramp = new Mesh();
  ramp.use('lack', p.hull).box(4.5, LANDING.ramp.length, 0.17, { bevel: 0.03 });
  ramp.use('lack', p.deck).box(4.1, LANDING.ramp.length - 0.2, 0.04, { at: [0, 0.1, -0.1], bevel: 0 });
  for (let i = 0; i < 9; i++) ramp.use('metall', STEEL).box(4.0, 0.06, 0.06, { at: [0, 0.25 + i * 0.27, -0.13], bevel: 0 });
  for (const k of SIDES) ramp.use('lack', 'T', 0.95).box(0.5, 0.5, 0.03, { at: [k * 1.6, LANDING.ramp.length - 0.8, 0.09], bevel: 0 });
  return ship(s, p, 'landungsboot', m, { ramp, mounts: { mg: machineGun() }, half: [2.1 * LANDING.scale, 4.5 * LANDING.scale], freeboard: 1.15 * LANDING.scale, text: '23', resolution: 1024 });
}

/** Westenfarben der Decksmannschaft: Katapult, Flugzeugleiter, Waffen, Treibstoff, Schlepper, Sicherheit. */
const VESTS = ['#3f9a4a', '#e8c437', '#c43a2c', '#7a4aa0', '#3565b0', '#e6e6de'] as const;

/** Mann an Deck mit Helm und Weste. `signal`: hebt die Arme. */
/** Unbemanntes Sprengboot: niedriges Schnellboot, Sprengladung im Bug, Kamerakopf und Antennen, zwei Außenborder. */
function bombBoat(s: Style, p: Paint): ModelSource {
  const m = new Mesh();
  const d = 0.62;
  const rough = p.form === 'frachter';
  hull(m, p, { l: 3.3, w: 0.98, d, sheer: 0.3, stern: 0.94 }, { ports: false });
  // Flacher Aufbau ohne Kanzel
  m.use('lack', p.house).loft([[-0.62, -1.5], [0.62, -1.5], [0.62, 0.2], [0.34, 0.95], [-0.34, 0.95], [-0.62, 0.2]], d, [[-0.5, -1.4], [0.5, -1.4], [0.48, 0.05], [0.24, 0.55], [-0.24, 0.55], [-0.48, 0.05]], d + 0.42, { bevel: 0.03 });
  m.use('lack', 'T').box(0.7, 0.04, 0.75, { at: [0, d + 0.42, -0.85], bevel: 0.01 });
  // Sprengladung: Fässer unter Gurten, bei der GRF mit Gasflaschen und Blech
  for (const [x, z] of [[-0.3, 1.45], [0.3, 1.45], [0, 1.95], [0, 0.98]] as const) m.use('lack', rough ? '#8f3d2c' : '#b8862c').cylinder(0.21, 0.21, 0.5, 14, { at: [x, d - 0.02, z], bevel: 0.02 });
  for (const z of [1.2, 1.7]) m.use('stoff', '#22251f').box(0.95, 0.05, 0.09, { at: [0, d + 0.47, z], bevel: 0.01 });
  m.use('licht', '#ff3a26', 1, 1.6).cylinder(0.07, 0.07, 0.1, 10, { at: [0, d + 0.5, 1.95], bevel: 0 }).set({ glow: 0 });
  if (rough) m.use('blech', '#7a4a30').box(1.25, 0.5, 0.05, { at: [0, d + 0.05, 0.62], rot: [-0.3, 0, 0], bevel: 0 });
  // Kamerakopf und Antennen
  m.use('metall', DARK).cylinder(0.05, 0.04, 0.5, 8, { at: [0, d + 0.42, -0.2] }).box(0.3, 0.2, 0.24, { at: [0, d + 0.9, -0.2], bevel: 0.03 });
  m.use('glas', '#2f7f9c', 1, 0.3).cylinder(0.075, 0.075, 0.03, 12, { at: [0, d + 1.0, -0.075], rot: FORWARD, bevel: 0 }).set({ glow: 0 });
  for (const [x, h] of [[-0.4, 1.5], [0.4, 1.15]] as const) m.use('metall', '#8a9092').rod([x, d + 0.4, -1.3], [x * 1.1, d + 0.4 + h, -1.5], 0.014, 5);
  for (const k of SIDES) {
    m.use('metall', '#24282a').box(0.3, 0.55, 0.42, { at: [k * 0.36, d - 0.15, -3.35], bevel: 0.06 }).box(0.12, 0.6, 0.2, { at: [k * 0.36, d - 0.7, -3.4], bevel: 0.02 });
    m.use('lack', '#c7ccc9').box(0.31, 0.1, 0.43, { at: [k * 0.36, d + 0.38, -3.35], bevel: 0.04 });
  }
  return ship(s, p, 'sprengboot', m, { half: [0.98, 3.3], freeboard: d, text: rough ? '13' : '9', resolution: 768 });
}

/** Kamikaze-Drohne: Dreiecksflügel mit Endscheiben, Sprengkopf in der Nase, Druckpropeller am Heck. */
function strikeDrone(s: Style): ModelSource {
  const m = new Mesh();
  const coat = s.look === 'grf' ? '#9a8a63' : s.look === 'arabien' ? '#cbbb95' : '#c3c7c4';
  m.use('lack', coat).tube([[0, -1.5, 0, 0.16, 0.16], [0, -0.7, 0, 0.27, 0.25], [0, 0.7, 0, 0.27, 0.25], [0, 1.35, 0, 0.23, 0.22]], 18, { rot: FORWARD, boxy: 2.4 });
  m.use('lack', '#8c2f22').tube([[0, 1.35, 0, 0.23, 0.22], [0, 1.75, 0, 0.17, 0.165], [0, 2.05, 0, 0.05, 0.05]], 18, { rot: FORWARD });
  for (const k of SIDES) {
    const low: P2[] = [[k * 0.18, -1.45], [k * 0.18, 1.0], [k * 1.75, -1.0], [k * 1.75, -1.45]];
    const ring = k > 0 ? low : [...low].reverse();
    m.use('lack', coat, 0.96).loft(ring, -0.05, ring, 0.05, { bevel: 0.02 });
    // Endscheiben und Steuerklappen
    m.use('lack', coat, 0.9).box(0.05, 0.62, 0.62, { at: [k * 1.76, -0.22, -1.25], top: [0.7, 0.6], bevel: 0.012 });
    m.use('metall', '#3a4043').box(1.15, 0.035, 0.05, { at: [k * 0.98, 0.04, -1.38], bevel: 0 });
    m.use('lack', 'T').box(0.42, 0.02, 0.34, { at: [k * 1.15, 0.05, -0.95], bevel: 0 });
  }
  m.use('metall', DARK).cylinder(0.13, 0.1, 0.28, 12, { at: [0, 0, -1.72], rot: FORWARD });
  const prop = new Mesh();
  for (let i = 0; i < 2; i++) prop.use('holz', '#5d4630').box(0.09, 0.55, 0.03, { rot: [0, 0, i * PI], bevel: 0 });
  const at: P3 = [0, 0, -1.78];
  return {
    name: nameOf(s, 'kamikaze'), parts: [{ name: 'hull', mesh: m }, { name: 'rotor', mesh: prop, at }],
    surface: vehicleSurface({ resolution: 512, livery: s.livery, dustHeight: -9, dustAmount: 0.05, place: { rotor: at }, alone: ['rotor'], decals: [] }),
  };
}

/** Unbemannte Waffen, nur für die Länder, die sie bauen. */
export const unmannedSources = (s: Style): Record<string, () => ModelSource> => ({ [nameOf(s, 'sprengboot')]: () => bombBoat(s, paintOf(s)), [nameOf(s, 'kamikaze')]: () => strikeDrone(s) });

function sailor(m: Mesh, x: number, y: number, z: number, vest: string, turn: number, signal = false): void {
  m.group({ at: [x, y, z], rot: [0, turn, 0] }, () => {
    for (const k of SIDES) m.use('stoff', '#2c3440').box(0.09, 0.34, 0.1, { at: [k * 0.065, 0, k * 0.03], bevel: 0 });
    m.use('stoff', vest).box(0.27, 0.3, 0.16, { at: [0, 0.34, 0], bevel: 0.03 });
    for (const k of SIDES) {
      if (signal) m.use('stoff', vest).rod([k * 0.15, 0.6, 0], [k * 0.3, 0.86, 0.06], 0.035, 5);
      else m.use('stoff', vest).rod([k * 0.16, 0.6, 0], [k * 0.19, 0.36, 0.05], 0.035, 5);
    }
    m.use('lack', vest).cylinder(0.075, 0.06, 0.14, 8, { at: [0, 0.65, 0], bevel: 0.02 });
    return m;
  });
}

/** Bordhubschrauber mit angelegten Rotorblättern. */
function deckHelicopter(m: Mesh, p: Paint, x: number, y: number, z: number, turn: number): void {
  m.group({ at: [x, y, z], rot: [0, turn, 0] }, () => {
    m.use('lack', p.house, 1.05).loft([[-0.42, -0.9], [0.42, -0.9], [0.42, 0.9], [-0.42, 0.9]], 0.22, [[-0.34, -0.8], [0.34, -0.8], [0.3, 0.55], [-0.3, 0.55]], 1.0, { bevel: 0.08 });
    m.use('glas', GLASS).box(0.62, 0.3, 0.3, { at: [0, 0.55, 0.68], rot: [-0.5, 0, 0], bevel: 0.03 });
    m.use('lack', p.house).cylinder(0.2, 0.09, 1.9, 10, { at: [0, 0.72, -0.8], rot: [-PI / 2 - 0.08, 0, 0], bevel: 0.02 }).box(0.06, 0.6, 0.34, { at: [0, 0.75, -2.6], rot: [-0.3, 0, 0], bevel: 0.01 });
    m.use('metall', DARK).cylinder(0.08, 0.08, 0.26, 8, { at: [0, 1.0, 0] });
    for (const k of [-0.22, -0.08, 0.08, 0.22]) m.rod([0, 1.22, 0], [k * 3.2, 1.12, -2.4], 0.035, 5);
    for (const k of SIDES) m.use('gummi', '#1b1b1a').cylinder(0.12, 0.12, 0.08, 10, { at: [k * 0.4 - 0.04, 0.12, 0.5], rot: [0, 0, -PI / 2] });
    m.use('gummi', '#1b1b1a').cylinder(0.09, 0.09, 0.08, 10, { at: [-0.04, 0.09, -1.5], rot: [0, 0, -PI / 2] });
    return m;
  });
}

/**
 * Flugzeugträger nach echtem Vorbild: schräge Landebahn links, zwei Katapulte am Bug und zwei auf dem Schrägdeck, Insel hinten rechts,
 * vier Außenaufzüge mit offenen Hangartoren. Stellplätze und Katapulte stehen in `airfield.ts`.
 */
function carrier(s: Style, p: Paint): ModelSource {
  const m = new Mesh();
  const y = DECK_PLAN.height;
  // Das Mittelstück ist eingesetzt: Was vor der Trennstelle liegt, rückt nach vorn, der Rest nach hinten
  const half = 5.2;
  const far = (z: number): number => z + (z > 3 ? half : -half);
  const deckTone = p.form === 'frachter' ? '#6d6350' : '#4d4841';
  // Fester Zufall, damit jedes Land dieselben Spuren bekommt
  let dice = 71;
  const chance = (): number => (dice = (dice * 16807) % 2147483647) / 2147483647;
  hull(m, p, { l: 18 + half, w: 3.7, d: y - 0.75, sheer: 0.1, stern: 0.88, flare: 0.9 }, { rail: [0.02, 0.03] });
  // Flugdeck: hinten breit, links ragt das Schrägdeck weit über den Rumpf hinaus
  const plan: P2[] = [[-7.6, -18.1], [4.0, -18.1], [5.2, -14.5], [5.65, -9], [5.65, 3.1], [5.6, 8.6], [4.5, 11.6], [3.3, 18], [-2.9, 18], [-3.7, 12.2], [-8.1, 7.6], [-8.4, 4.5], [-8.4, -13.5], [-8.1, -16.8]].map(([x, z]): P2 => [x!, far(z!)]);
  const scaled = (k: number, l: number): P2[] => plan.map(([x, z]): P2 => [x * k, z * l]);
  m.use('lack', p.hull, 0.84).loft(scaled(0.52, 0.94), y - 1.75, scaled(0.99, 0.995), y - 0.34, { bevel: 0 });
  m.use('lack', p.hull, 0.96).loft(plan, y - 0.34, plan, y - 0.05, { bevel: 0.02 });
  m.use('lack', deckTone).loft(scaled(0.985, 0.996), y - 0.05, scaled(0.985, 0.996), y, { bevel: 0 });
  const traces: Trace[] = [];
  // Alle Linien sind in die Oberfläche gemalt, etwas ungleichmäßig, damit sie abgefahren aussehen
  const line = (x0: number, z0: number, x1: number, z1: number, w: number, c = '#a9a496'): void => void traces.push({ part: 'hull', y, from: [x0, z0], to: [x1, z1], width: w * 1.25, color: c, strength: 0.88, soft: 0.25, square: true });
  for (let i = -10; i <= 10; i++) line(-8.2, i * 2.15, 5.5, i * 2.15, 0.03, '#1f1d1b');
  for (const x of [-4.7, 2.3]) line(x, -23, x, 22, 0.03, '#1f1d1b');

  // Ausgebesserte Platten in leicht anderem Ton, dunkel gefahrene Bahnen, ausgeblichene Linien: Das Deck ist seit Jahren im Dienst
  const [faded, worn] = ['#a9a496', '#8f8a7d'];
  const area = (x: number, z: number, w: number, l: number, color: string, strength: number, soft = 0.04): void => void traces.push({ part: 'hull', y, from: [x, z - l / 2], to: [x, z + l / 2], width: w, color, strength, soft, square: true });
  for (let i = 0; i < 70; i++) {
    const [w, l, z] = [0.8 + chance() * 1.9, 1.0 + chance() * 2.6, -21.5 + chance() * 40];
    const x = -7.2 + chance() * 11.6;
    if (x - w / 2 < -8 || x + w / 2 > (z > 15 ? 3 : 5.2) || (z + l / 2 > 11 && x - w / 2 < -3) || z + l / 2 > 22) continue;
    area(x, z, w, l, ['#6a6258', '#35302b', '#4c4d4b', '#6f675a', '#2f2c29'][Math.floor(chance() * 5)]!, 0.35 + chance() * 0.4);
  }
  const streak = (x: number, z0: number, z1: number, w: number, tone = '#2c2926'): void => void traces.push({ part: 'hull', y, from: [x, z0], to: [x + (chance() - 0.5) * 0.35, z1], width: w * 1.6, color: tone, strength: 0.55 + chance() * 0.35, soft: 0.6 });
  // Zwei Landebahnen: Gummiabrieb beim Aufsetzen, Ränder, gestrichelte Mitte, Querbalken am Anfang, Fangseile
  for (const { from, to } of DECK_PLAN.strips) {
    const [x, z0, z1] = [from[0], from[1] + 0.5, to[1]];
    area(x, (z0 + z1) / 2, 2.75, z1 - z0, '#2b2825', 0.5, 0.12);
    for (let i = 0; i < 22; i++) streak(x + (chance() - 0.5) * 1.9, z0 + 2 + chance() * 3, z0 + 12 + chance() * 12, 0.07 + chance() * 0.16);
    for (const k of SIDES) {
      line(x + k * 1.42, z0, x + k * 1.42, z1, 0.09, faded);
      for (let i = 0; i < 3; i++) line(x + k * (0.35 + i * 0.36), z0 + 0.1, x + k * (0.35 + i * 0.36), z0 + 1.5, 0.17, faded);
    }
    for (let z = z0 + 2.4; z < z1 - 1; z += 2.2) line(x, z, x, z + 1.15 + chance() * 0.2, 0.11, chance() < 0.3 ? worn : faded);
    for (let i = 0; i < 4; i++) {
      const z = -17.2 + i * 1.9;
      m.use('metall', '#0f1213').rod([x - 1.55, y + 0.035, z], [x + 1.55, y + 0.035, z], 0.02, 5);
      for (const k of SIDES) m.use('metall', '#4c4f4e').box(0.22, 0.07, 0.24, { at: [x + k * 1.58, y, z], bevel: 0.02 });
    }
    for (let i = 0; i < 10; i++) line(x - 1.3 + i * 0.29, z1 + 0.05, x - 1.15 + i * 0.29, z1 + 0.45, 0.1, i % 2 ? '#8a3a2c' : faded);
  }
  // Sperrlinie zwischen Landebahn und Rollbereich
  for (let i = 0; i < 44; i++) line(-1.28, -22 + i * 0.76, -1.28, -21.6 + i * 0.76, 0.09, i % 2 ? '#8a3a2c' : faded);
  // Zwei Startbahnen zum Bug: Startlinie, Schiene, vom Feuer der Triebwerke geschwärzt, davor Streifenfelder zum Aufrücken
  for (const { from, to } of DECK_PLAN.starts) {
    const [[x0, z0], [x1, z1]] = [from, to];
    traces.push({ part: 'hull', y, from: [x0, z0 - 3], to: [x1, z1], width: 2.6, color: '#1d1a18', strength: 0.75, soft: 0.7 });
    line(x0, z0, x1, z1 - 0.3, 0.26, '#24211f');
    line(x0, z0, x1, z1 - 0.3, 0.06, '#7f8482');
    for (const k of SIDES) line(x0 + k * 1.15, z0 + 0.8, x1 + k * 0.95, z1 - 0.4, 0.07, worn);
    line(x0 - 1.15, z0 + 1.9, x0 + 1.15, z0 + 1.9, 0.12, '#b09a4c');
    for (let i = 0; i < 5; i++) line(x0 - 0.75, z0 - 0.9 + i * 0.26, x0 + 0.75, z0 - 0.9 + i * 0.26, 0.1, faded);
    for (let i = 0; i < 10; i++) streak(x0 + (chance() - 0.5) * 1.6, z0 - 3 + chance() * 2, z0 + 3 + chance() * 3, 0.08 + chance() * 0.1, '#26231f');
    m.use('metall', '#3f4243').cylinder(0.16, 0.16, 0.1, 10, { at: [x1, y, z1 - 0.25] });
  }

  // Vier Außenaufzüge, darunter das offene Hangartor mit Licht
  for (const [x, z, w, l] of [[5.3, -1.6, 2.0, 3.3], [5.3, 9.6, 2.0, 3.3], [-8.1, far(-9.6), 1.6, 3.1]] as const) {
    const k = Math.sign(x);
    m.use('lack', p.hull, 0.9).box(w, 0.24, l, { at: [x, y - 0.25, z], bevel: 0.03 });
    m.use('lack', '#454b4e').box(w - 0.1, 0.012, l - 0.12, { at: [x, y, z], bevel: 0 });
    for (const e of SIDES) m.use('lack', '#e9d36a').box(w, 0.016, 0.07, { at: [x, y, z + (e * l) / 2 - e * 0.06], bevel: 0 });
    m.use('metall', '#101416').box(0.1, 0.72, l * 0.86, { at: [k * 3.62, y - 1.42, z], bevel: 0 });
    m.use('licht', '#ffd9a0', 1, 0.7).box(0.06, 0.07, l * 0.7, { at: [k * 3.69, y - 0.84, z], bevel: 0 }).set({ glow: 0 });
    for (const e of SIDES) m.use('metall', '#6b7376').rod([k * 3.7, y - 1.3, z + e * l * 0.42], [x + k * w * 0.4, y - 0.26, z + e * l * 0.42], 0.06, 5);
  }
  // Der große Aufzug hinten rechts fährt wirklich: eigenes Teil, dahinter das offene Hangartor mit Licht
  const { lift: L } = DECK_PLAN;
  const platform = new Mesh();
  platform.use('lack', p.hull, 0.9).box(L.w, 0.24, L.l, { at: [0, -0.25, 0], bevel: 0.03 });
  platform.use('lack', '#454b4e').box(L.w - 0.1, 0.012, L.l - 0.12, { bevel: 0 });
  for (const e of SIDES) platform.use('lack', '#e9d36a').box(L.w, 0.016, 0.09, { at: [0, 0.002, (e * L.l) / 2 - e * 0.08], bevel: 0 });
  platform.use('lack', '#e9d36a').box(0.09, 0.016, L.l, { at: [L.w / 2 - 0.08, 0.002, 0], bevel: 0 });
  m.use('metall', '#0c1012').box(0.12, 2.0, L.l * 0.94, { at: [3.66, y - 2.35, L.z], bevel: 0 });
  m.use('licht', '#ffd9a0', 1, 0.8).box(0.07, 0.08, L.l * 0.86, { at: [3.75, y - 0.42, L.z], bevel: 0 }).set({ glow: 0 });
  for (const e of SIDES) m.use('metall', '#6b7376').box(0.16, 2.3, 0.16, { at: [3.85, y - 2.45, L.z + (e * L.l) / 2 + e * 0.1], bevel: 0.02 });
  // Stellplätze: Kreis fürs Bugrad, dahinter die schräge Linie, an der die Jets ausgerichtet stehen
  for (const [sx, sz, turn] of DECK_PLAN.slots) {
    line(sx - 0.45, sz + 1.6, sx + 0.45, sz + 1.6, 0.08, '#a08d48');
    line(sx - Math.sin(turn) * 1.6, sz - Math.cos(turn) * 1.6, sx + Math.sin(turn) * 1.6, sz + Math.cos(turn) * 1.6, 0.05, '#a08d48');
    for (const k of SIDES) streak(sx + k * 0.42, sz - 2.1, sz + 2.1, 0.09, '#322e2a');
  }
  // Trennlinie zwischen den beiden Reihen, gestrichelt
  for (let i = 0; i < 20; i++) line(2.3, -13.2 + i * 1.3, 2.3, -12.6 + i * 1.3, 0.06, '#8f8c80');

  // Galerien mit Netzen, Rettungsinseln, umgelegte Antennen, Randbefeuerung
  for (const k of SIDES) for (let i = 0; i < 38; i++) {
    const z = far(-14) + i * 0.86;
    if (z > 7.4 + half) continue;
    const out = k > 0 ? 5.85 : 8.55;
    m.use('metall', '#565d5d').box(0.55, 0.02, 0.8, { at: [k * out, y - 0.2, z], rot: [0, 0, -k * 0.4], bevel: 0 });
    if (i % 3 === 0) m.use('lack', '#e2e0d6').cylinder(0.14, 0.14, 0.52, 10, { at: [k * (out - 1), y - 0.72, z], rot: FORWARD, bevel: 0.03 });
    if (i % 2 === 0) m.use('licht', '#bfe0ff', 1, 0.8).box(0.07, 0.04, 0.07, { at: [k * (out - 0.28), y, z], bevel: 0 }).set({ glow: 0 });
  }
  for (let i = 0; i < 5; i++) m.use('metall', '#3b4143').rod([-3.5 + i * 0.05, y - 0.15, far(11.5) + i * 1.1], [-5.2, y + 0.3, far(11.9) + i * 1.1], 0.022, 4);
  // Landehilfe links: Linse mit grünen Richtlichtern und rotem Balken
  m.use('metall', '#50575a').box(0.7, 0.5, 0.24, { at: [-8.5, y - 0.05, far(-3.4)], rot: [0, 0.1, 0], bevel: 0.03 });
  m.use('licht', '#49e06a', 1, 1.3).box(0.62, 0.07, 0.05, { at: [-8.5, y + 0.12, far(-3.55)], bevel: 0 }).set({ glow: 0 });
  m.use('licht', '#ffb02e', 1, 1.5).box(0.1, 0.3, 0.05, { at: [-8.5, y + 0.05, far(-3.56)], bevel: 0 }).set({ glow: 0 });
  // Geschützplattformen
  for (const [x, z] of [[-7.1, -14.4], [4.7, -16.2], [-4.7, 10.8], [4.9, 10.4]] as const) m.use('lack', p.hull, 0.9).cylinder(0.92, 0.5, 0.45, 20, { at: [x, y - 0.5, far(z)] });

  // Insel hinten rechts, weit außen
  const [ix, iz] = [4.65, far(-12.6)];
  if (p.form === 'frachter') {
    m.use('lack', p.house).box(1.5, 1.9, 2.8, { at: [ix, y, iz + 0.6], bevel: 0.05 });
    m.use('glas', GLASS).box(1.55, 0.3, 2.85, { at: [ix, y + 1.2, iz + 0.6], bevel: 0 });
    m.group({ at: [ix, 0, 0] }, () => { funnel(m, p, iz - 1.4, y, 1.2, 1.2, 3.2); mast(m, p, iz + 0.8, y + 1.9, 2.6); return m; });
    m.use('stoff', '#8b7a4a').box(2.0, 0.05, 2.0, { at: [ix, y + 2.2, iz + 1], rot: [0.1, 0, 0.05], bevel: 0 });
    for (const [x, z, c] of [[4.4, 9.4, '#8c4a36'], [4.5, 7.9, '#4d6a4a'], [-4.7, 6.2, '#3f5f6e'], [4.3, -17, '#7a6a3a']] as const) m.use('blech', c).box(1.1, 0.8, 1.2, { at: [x, y, far(z)], bevel: 0.02 });
  } else {
    m.group({ at: [ix, 0, 0] }, () => {
      house(m, p, iz, y, 1.6, 4.5, 1.7);
      house(m, p, iz + 0.25, y + 1.7, 1.75, 3.5, 0.95, { windows: true });
      house(m, p, iz + 0.6, y + 2.65, 1.6, 2.4, 0.95, { windows: true });
      house(m, p, iz + 0.7, y + 3.6, 1.2, 1.5, 0.6);
      funnel(m, p, iz - 1.6, y + 1.7, 1.15, 1.2, 1.9);
      mast(m, p, iz + 0.4, y + 4.2, 3.4);
      dome(m, 0, y + 4.2, iz + 1.25, 0.36);
      dome(m, 0, y + 2.65, iz - 0.85, 0.3);
      dome(m, 0, y + 1.7, iz - 2.6 + 0.25, 0.24);
      // Flache Radarfelder an allen Seiten und die Brückennock über dem Deck
      for (const k of SIDES) m.use('metall', '#5d666a').box(0.05, 0.62, 0.62, { at: [k * 0.83, y + 2.85, iz + 0.9], bevel: 0 });
      m.use('metall', '#5d666a').box(0.7, 0.62, 0.05, { at: [0, y + 2.85, iz + 1.83], bevel: 0 });
      m.use('lack', p.house).box(0.7, 0.1, 1.5, { at: [-1.05, y + 2.62, iz + 0.6], bevel: 0.01 });
      m.use('glas', GLASS).box(0.5, 0.35, 1.2, { at: [-1.05, y + 2.75, iz + 0.6], bevel: 0.02 });
      for (let i = 0; i < 4; i++) m.use('licht', '#ffe2a6', 1, 0.7).box(0.04, 0.12, 0.2, { at: [-0.82, y + 0.75, iz - 1.6 + i * 1.0], bevel: 0 }).set({ glow: 0 });
      m.use('licht', '#ff3826', 1, 1.6).box(0.09, 0.09, 0.09, { at: [0, y + 7.55, iz + 0.4], bevel: 0 }).set({ glow: 0 });
      return m;
    });
    // Sprungschanze am Bug
    if (p.ramp) m.use('lack', deckTone).loft([[-2.7, far(13.6)], [3.6, far(13.6)], [2.95, far(18)], [-2.65, far(18)]], y - 0.02, [[-2.7, far(13.6)], [3.6, far(13.6)], [2.95, far(18)], [-2.65, far(18)]], [y + 0.02, y + 0.02, y + 1.15, y + 1.15], { bevel: 0 });
  }

  // Schlepper, Löschwagen, Waffenwagen und Kran hinter der Insel
  for (const [x, at, c] of [[2.9, -15.0, '#b59a3a'], [3.3, -16.2, '#b59a3a'], [5.0, 8.35, '#a53f30']] as const) {
    const z = far(at);
    m.use('lack', c).box(0.46, 0.26, 0.8, { at: [x, y + 0.08, z], bevel: 0.04 }).box(0.36, 0.2, 0.26, { at: [x, y + 0.32, z - 0.18], bevel: 0.03 });
    for (const k of SIDES) for (const e of SIDES) m.use('gummi', '#1b1b1a').cylinder(0.1, 0.1, 0.08, 10, { at: [x + k * 0.22 - 0.04, y + 0.1, z + e * 0.25], rot: [0, 0, -PI / 2] });
  }
  for (const [x, at] of [[2.6, -12.4], [0.2, -15.6]] as const) {
    const z = far(at);
    m.use('metall', '#6a7174').box(0.62, 0.06, 0.9, { at: [x, y + 0.12, z], bevel: 0.01 });
    for (let i = 0; i < 3; i++) m.use('lack', '#d5d7d0').cylinder(0.075, 0.075, 0.8, 8, { at: [x - 0.2 + i * 0.2, y + 0.26, z - 0.4], rot: FORWARD, bevel: 0.03 });
  }
  deckHelicopter(m, p, 0.9, y, far(-15.4), 0.5);
  // Decksmannschaft: Einweiser an den Katapulten, Waffenleute, Tankwarte
  const crew: [number, number, number, number, boolean?][] = [
    [-0.1, 11.4, 1, PI, true], [0.05, 8.7, 0, 1.2], [3.4, 11.2, 1, -2.2, true], [3.45, 8.9, 0, 0.4], [2.25, 5.3, 2, 0.5], [2.3, 0.2, 2, -1.8], [2.2, -4.8, 3, 0.2], [2.7, -11.2, 4, 1.1],
    [3.4, -13.4, 3, -1.2], [2.9, -14.0, 4, 0.8], [-1.0, -9.4, 5, 2.9], [-8.0, -7.3, 5, PI * 0.9, true], [-7.95, -8.0, 5, PI], [-8.0, -0.6, 0, 0.2], [-0.9, -11.0, 1, 0.3], [2.3, 2.8, 4, 1.6], [-8.0, 1.4, 4, 0.6], [3.2, 13.6, 0, -2.6, true], [-2.5, 13.8, 0, 2.4, true],
  ];
  for (const [x, z, vest, turn, signal] of crew) sailor(m, x, y, far(z), VESTS[vest]!, turn, signal);

  return ship(s, p, 'traeger', m, {
    turret: { mesh: closeIn(p), at: [...MAIN_TURRET.traeger.at] }, lift: { mesh: platform, at: [L.x, y, L.z] }, mounts: { nah: closeIn(p), werfer: boxLauncher(p) }, half: [3.7, 18 + half], freeboard: y - 0.6, text: '71', resolution: 2048,
    extra: {
      // Ölflecken, Brandspuren und Rost überall dort, wo gearbeitet wird
      soot: Array.from({ length: 58 }, (_, i) => {
        const z = i < 40 ? -21.5 + chance() * 33 : 11 + chance() * 11;
        return { part: 'hull', at: [i < 40 ? -7.6 + chance() * 12.6 : -2.4 + chance() * 5.4, y, z] as P3, radius: 0.35 + chance() ** 2 * 1.7, strength: 0.2 + chance() * 0.4 };
      }),
      traces, rust: Math.min(0.13, Math.max(0.05, (p.rust ?? 0.1) * 0.6)), wear: 0.6, dustAmount: 0.16,
      decals: [
        { part: 'hull', at: [0.15, y, far(15.4)], normal: [0, 1, 0], up: [0, 0, 1], size: [2.3, 1.9], shape: 'zahl', text: '71', color: '#e4e2d8' },
        { part: 'hull', at: [0.3, y, far(-17.7)], normal: [0, 1, 0], up: [0, 0, 1], size: [6.4, 0.45], shape: 'streifen', color: 'team' },
        ...(p.form === 'frachter' ? [] : [{ part: 'hull', at: [ix - 0.81, y + 1.1, iz - 0.2], normal: [-1, 0, 0], up: [0, 1, 0], size: [1.7, 0.8], shape: 'zahl', text: '71', color: '#f0eee4' } as Decal]),
        ...SIDES.map((k): Decal => ({ part: 'hull', at: [k * 3.5, 1.2, far(-4)], normal: [k, 0, 0], up: [0, 1, 0], size: [5.5, 0.42], shape: 'streifen', color: 'team' })),
      ],
    },
  });
}

/** Ausbau des Hafens: Schiff auf der Helling, Hammerkran, Leitturm, Tanks und Containerlager. */
function harbourYard(m: Mesh, s: Style, wood: boolean, half: number): void {
  const steel = wood ? '#7a6a4a' : '#5f686b';
  const paint = wood ? '#8a6a42' : '#c49a2e';
  // Helling unter dem Portalkran: Schiffsrohbau auf Pallen, Mennige unten, Spanten vorn noch offen, rundum Gerüst
  const [dx, dz] = [2.65, -2.5];
  m.use('metall', '#3b3f40').box(2.7, 0.03, 4.5, { at: [dx, 0.2, dz], bevel: 0 });
  for (const k of SIDES) m.use('lack', '#d8b52c').box(0.07, 0.035, 4.5, { at: [dx + k * 1.36, 0.2, dz], bevel: 0 });
  for (let i = 0; i < 6; i++) m.use('holz', '#6e5333', 0.9 + (i % 2) * 0.15).box(1.0, 0.24, 0.2, { at: [dx, 0.22, dz - 1.8 + i * 0.72], bevel: 0 });
  const rib = (z: number): number => 0.92 * Math.max(0.1, 1 - Math.max(0, (z + 0.4) / 2.7) ** 2.2);
  for (let i = 0; i < 9; i++) {
    const [z0, z1] = [-2.05 + i * 0.44, -2.05 + (i + 1) * 0.44];
    const ring = (k: number): P2[] => [[dx - rib(z0) * k, dz + z0], [dx + rib(z0) * k, dz + z0], [dx + rib(z1) * k, dz + z1], [dx - rib(z1) * k, dz + z1]];
    if (i < 6) {
      m.use('lack', '#8c3a28').loft(ring(0.55), 0.46, ring(0.86), 0.86, { bevel: 0 });
      m.use('lack', '#6f787b', 0.96 + (i % 2) * 0.05).loft(ring(0.86), 0.86, ring(1), 1.62, { bevel: 0 });
      m.use('metall', '#7a5a42').loft(ring(0.94), 1.6, ring(0.94), 1.63, { bevel: 0 });
    } else for (const k of SIDES) m.use('metall', '#8c4a34').rod([dx + k * rib(z0) * 0.5, 0.46, dz + z0], [dx + k * rib(z0) * 0.88, 0.9, dz + z0], 0.045, 5).rod([dx + k * rib(z0) * 0.88, 0.9, dz + z0], [dx + k * rib(z0), 1.6, dz + z0], 0.045, 5);
  }
  m.use('metall', '#8c4a34').box(0.1, 0.12, 4.0, { at: [dx, 0.42, dz], bevel: 0 });
  m.use('lack', '#7f888b').box(0.95, 0.5, 1.1, { at: [dx, 1.62, dz - 0.9], bevel: 0.03 }).box(0.7, 0.36, 0.6, { at: [dx, 2.12, dz - 0.8], bevel: 0.03 });
  for (const k of SIDES) {
    const x = dx + k * 1.18;
    for (let i = 0; i < 5; i++) m.use('metall', '#9aa2a3').rod([x, 0.2, dz - 1.9 + i * 0.9], [x, 1.9, dz - 1.9 + i * 0.9], 0.022, 4);
    for (const y of [0.85, 1.5]) {
      m.use('holz', '#a5835a').box(0.24, 0.03, 3.7, { at: [x, y, dz - 0.1], bevel: 0 });
      m.use('metall', '#9aa2a3').rod([x + k * 0.1, y + 0.3, dz - 1.95], [x + k * 0.1, y + 0.3, dz + 1.75], 0.014, 4);
    }
  }
  m.use('licht', '#cfeaff', 1, 1.8).box(0.09, 0.09, 0.09, { at: [dx + 0.75, 1.25, dz + 1.05], bevel: 0 }).set({ glow: 0 });

  // Hammerkran an der Kaikante: Gittermast, Drehbühne, langer Ausleger mit Gegengewicht
  const [cx, cz] = [3.7, 1.55];
  for (const x of SIDES) for (const z of SIDES) m.use('lack', paint).box(0.13, 3.9, 0.13, { at: [cx + x * 0.42, 0.2, cz + z * 0.42], bevel: 0 });
  for (let i = 0; i < 5; i++) for (const k of SIDES) {
    const [y0, y1] = [0.3 + i * 0.75, 1.05 + i * 0.75];
    m.use('lack', paint, 0.9).rod([cx - 0.42 * k, y0, cz + k * 0.42], [cx + 0.42 * k, y1, cz + k * 0.42], 0.03, 4).rod([cx + k * 0.42, y0, cz - 0.42 * k], [cx + k * 0.42, y1, cz + 0.42 * k], 0.03, 4);
  }
  m.use('metall', DARK).cylinder(0.62, 0.62, 0.2, 18, { at: [cx, 4.1, cz], bevel: 0.03 });
  m.group({ at: [cx, 4.3, cz], rot: [0, 0.62, 0] }, () => {
    m.use('lack', paint).box(0.9, 0.62, 1.0, { at: [0, 0, -0.1], bevel: 0.04 });
    m.use('glas', GLASS).box(0.5, 0.36, 0.2, { at: [0.55, 0.05, 0.42], bevel: 0.02 });
    for (const k of SIDES) {
      m.use('lack', paint).box(0.09, 0.12, 6.0, { at: [k * 0.26, 0.66, 1.1], bevel: 0 }).box(0.06, 0.08, 4.4, { at: [k * 0.2, 1.12, 1.2], bevel: 0 });
      for (let i = 0; i < 9; i++) m.rod([k * 0.26, 0.76, -0.9 + i * 0.5], [k * 0.2, 1.14, -0.65 + i * 0.5], 0.022, 4);
      m.use('metall', '#2e3335').rod([k * 0.12, 1.9, -0.1], [k * 0.24, 0.8, 3.7], 0.018, 4).rod([k * 0.12, 1.9, -0.1], [k * 0.24, 0.8, -1.7], 0.018, 4);
    }
    m.use('lack', paint).box(0.16, 1.2, 0.16, { at: [0, 0.7, -0.1], bevel: 0 });
    m.use('beton', '#6d6a62').box(0.8, 0.7, 0.55, { at: [0, 0.25, -1.75], bevel: 0.03 });
    m.use('metall', DARK).box(0.5, 0.16, 0.4, { at: [0, 0.52, 3.1], bevel: 0.02 });
    for (const k of SIDES) m.rod([k * 0.1, 0.55, 3.1], [k * 0.04, -1.9, 3.1], 0.012, 4);
    m.use('lack', '#d8b52c').box(0.2, 0.26, 0.14, { at: [0, -2.15, 3.1], bevel: 0.02 });
    m.use('licht', '#ff3826', 1, 1.6).box(0.08, 0.08, 0.08, { at: [0, 1.92, -0.1], bevel: 0 }).set({ glow: 0 });
    return m;
  });

  // Leitturm mit verglaster Kanzel, Umlauf und Antennen
  const [tx, tz] = [-4.1, 3.95];
  m.use(wood ? 'holz' : 'beton', wood ? '#7d6244' : s.wall).box(0.95, 3.1, 0.95, { at: [tx, 0.2, tz], top: [0.8, 0.8], bevel: 0.03 });
  for (let i = 0; i < 4; i++) m.use('glas', '#1b3038').box(0.2, 0.3, 0.03, { at: [tx, 0.6 + i * 0.68, tz + 0.46 - i * 0.02], bevel: 0 });
  m.use('metall', steel).box(1.35, 0.08, 1.35, { at: [tx, 3.3, tz], bevel: 0.01 });
  m.use('glas', GLASS).box(0.98, 0.5, 0.98, { at: [tx, 3.42, tz], top: [1.14, 1.14], bevel: 0 });
  m.use('lack', s.trim).box(1.26, 0.12, 1.26, { at: [tx, 3.92, tz], bevel: 0.03 });
  for (const k of SIDES) for (const e of SIDES) m.use('metall', steel).box(0.06, 0.52, 0.06, { at: [tx + k * 0.54, 3.4, tz + e * 0.54], bevel: 0 }).rod([tx + k * 0.64, 3.38, tz + e * 0.64], [tx + k * 0.64, 3.72, tz + e * 0.64], 0.014, 4);
  m.use('metall', '#c9cfcf').rod([tx - 0.3, 4.0, tz], [tx - 0.3, 5.3, tz], 0.018, 4).rod([tx + 0.1, 4.0, tz], [tx + 0.1, 4.5, tz], 0.03, 5).box(0.7, 0.13, 0.08, { at: [tx + 0.1, 4.5, tz], bevel: 0.01 });
  m.use('licht', '#ffe2a6', 1, 0.8).box(0.9, 0.05, 0.05, { at: [tx, 3.36, tz + 0.56], bevel: 0 }).set({ glow: 0 });

  // Containerlager, Tanks mit Leitung, Gabelstapler
  const colours = wood ? ['#7a4a30', '#5b6a4a', '#8a6f56'] : ['#8c4a36', '#3f5f6e', '#a9822e', '#4d6a4a', '#7c8386'];
  for (let row = 0; row < 2; row++) for (let i = 0; i < 4; i++) for (let h = 0; h < (row ? 1 + ((i + 1) % 2) : 1 + (i % 2)); h++) {
    const [x, z] = [-2.55 + i * 0.62, 3.05 + row * 1.35];
    m.use('blech', colours[(i + row * 2 + h) % colours.length]!, 0.95 + ((i * 3 + h) % 3) * 0.05).box(0.54, 0.54, 1.2, { at: [x, 0.2 + h * 0.55, z], bevel: 0.012 });
    m.use('metall', '#33383a').box(0.4, 0.42, 0.02, { at: [x, 0.26 + h * 0.55, z + 0.61], bevel: 0 });
  }
  for (const x of [-4.2, -3.3]) {
    m.use('lack', wood ? '#8a7a5a' : '#c9cdca').cylinder(0.38, 0.38, 0.95, 20, { at: [x, 0.2, 2.35], bevel: 0.05 });
    m.use('lack', s.trim).cylinder(0.385, 0.385, 0.1, 20, { at: [x, 0.8, 2.35], bevel: 0 });
  }
  m.use('metall', steel).rod([-3.75, 0.42, 2.35], [-2.95, 0.42, 1.95], 0.04, 6).rod([-2.95, 0.42, 1.95], [half - 0.3, 0.42, 1.95 + 0.05], 0.04, 6);
  m.use('lack', '#d8792a').box(0.34, 0.24, 0.5, { at: [0.55, 0.3, 2.7], bevel: 0.03 }).box(0.3, 0.26, 0.2, { at: [0.55, 0.54, 2.62], bevel: 0.02 });
  for (const k of SIDES) m.use('metall', DARK).rod([0.55 + k * 0.1, 0.25, 2.98], [0.55 + k * 0.1, 0.95, 2.98], 0.02, 4).box(0.05, 0.02, 0.32, { at: [0.55 + k * 0.1, 0.28, 3.14], bevel: 0 });
  // Warnstreifen an der Kaikante, Kranschienen, Geländer zur Landseite
  if (!wood) for (let i = 0; i < 24; i++) for (const k of SIDES) m.use('lack', i % 2 ? '#d8b52c' : '#26282a').box(0.1, 0.012, 0.4, { at: [k * (half - 0.07), 0.2, -half + 0.2 + i * 0.4], bevel: 0 });
  for (let i = 0; i < 10; i++) m.use('metall', steel).rod([-half + 0.12, 0.2, -4.6 + i * 0.62], [-half + 0.12, 0.62, -4.6 + i * 0.62], 0.02, 4);
  for (const y of [0.42, 0.62]) m.use('metall', steel).rod([-half + 0.12, y, -4.6], [-half + 0.12, y, 0.98], 0.014, 4);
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
  harbourYard(m, s, wood, half);
  // Leuchtfeuer
  barrel(m, 4.3, 3.4, '#8f3d2c');
  barrel(m, 4.0, 3.7, '#4f6a4a');
  m.use('beton', '#d6d2c4').cylinder(0.42, 0.28, 2.6, 14, { at: [4.35, 0.2, 4.35], bevel: 0.03 });
  for (const y of [0.8, 1.8]) m.use('lack', '#a5342a').cylinder(0.4 - y * 0.05, 0.38 - y * 0.05, 0.36, 14, { at: [4.35, 0.2 + y, 4.35], bevel: 0 });
  m.use('licht', '#ffe08a', 1, 1.8).cylinder(0.2, 0.2, 0.32, 12, { at: [4.35, 2.85, 4.35], bevel: 0 }).set({ glow: 0 });
  m.use('lack', '#a5342a').lathe([[0.34, 0], [0.2, 0.18], [0, 0.32]], 12, { at: [4.35, 3.17, 4.35] });
  if (!wood) {
    floodlight(m, 0.35, 4.55, 3.4);
    floodlight(m, -0.05, -4.5, 3.4);
    cooler(m, hx, h + 1.4, hz - 1.4, 0.9);
  }
  flag(m, -4.55, 1.55, 0.2, 5.4);
  return staged({ name: nameOf(s, 'werft'), parts: [{ name: 'body', mesh: m }], surface: { resolution: 2048, style: 'gebaeude', dustHeight: 0.6, dustAmount: 0.5, reach: 0.95, noBottom: ['body'], livery: s.livery, decals: [{ part: 'body', at: [hx, h + 0.2, hz + d / 2 + 0.12], normal: [0, 0, 1], up: [0, 1, 0], size: [w - 0.4, 0.2], shape: 'streifen', color: 'team' }] } }, 'werft', s.look);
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
