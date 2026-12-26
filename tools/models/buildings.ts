/** Gebäude außer dem Kraftwerk. Das Tor zeigt nach +z, der Boden liegt bei y = 0. */
import { AIRFIELD } from '../../src/data/airfield.ts';
import { Mesh, type P3, type Placement } from './mesh.ts';
import type { ModelSource } from './model.ts';
import { staged } from './staging.ts';
import type { Decal, SurfaceSpec } from './surface.ts';

const DARK = '#26282a';
const STEEL = '#5b5c59';
const RUSTY = '#6b5444';
const CONCRETE = '#9f9785';
const LIGHT_CONCRETE = '#b3aa97';
const SAND = '#8f7a55';
const GLASS = '#13242b';
const WINDOW = '#ffd58a';
const YELLOW = '#b98d2e';
const SIDES = [-1, 1] as const;
const FORWARD = [Math.PI / 2, 0, 0] as const;

const surface = (o: Partial<SurfaceSpec> = {}): SurfaceSpec => ({
  resolution: 1024, style: 'gebaeude', dustHeight: 1.1, dustAmount: 0.8, reach: 1.0, noBottom: ['body'], ...o,
});

/** Bodenplatte mit Fugen und angeschütteter Erde am Rand. */
export function slab(m: Mesh, size: number): void {
  m.use('beton', CONCRETE, 0.92).box(size, 0.32, size, { at: [0, -0.12, 0], bevel: 0.07 });
  m.use('beton', CONCRETE, 0.55);
  for (const p of [-size / 6, size / 6]) m.box(0.035, 0.012, size - 0.2, { at: [p, 0.196, 0], bevel: 0 }).box(size - 0.2, 0.012, 0.035, { at: [0, 0.196, p], bevel: 0 });
}

export function warningStripes(m: Mesh, width: number, z: number): void {
  m.set({ late: true });
  const n = Math.round(width / 0.24);
  for (let i = 0; i < n; i++) m.use('lack', i % 2 ? DARK : YELLOW).box(width / n, 0.02, 0.18, { at: [-width / 2 + (i + 0.5) * (width / n), 0.2, z], bevel: 0 });
  m.set({ late: false });
}

/** Sandsackreihe zwischen zwei Punkten. */
export function sandbags(m: Mesh, x0: number, z0: number, x1: number, z1: number, rows = 2): void {
  m.set({ late: true });
  const length = Math.hypot(x1 - x0, z1 - z0);
  const angle = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2;
  const n = Math.max(2, Math.round(length / 0.42));
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < n - r; i++) {
      const t = (i + 0.5 + r * 0.5) / n;
      m.use('stoff', SAND, 0.88 + ((i * 7 + r * 3) % 5) * 0.05)
        .box(0.45, 0.2, 0.26, { at: [x0 + (x1 - x0) * t, 0.2 + r * 0.17, z0 + (z1 - z0) * t], rot: [0, angle + (((i * 5) % 3) - 1) * 0.07, 0], bevel: 0.085 });
    }
  }
  m.set({ late: false });
}

export function windowPane(m: Mesh, x: number, y: number, z: number, w: number, h: number, lit = true): void {
  m.use('metall', DARK).box(w + 0.1, h + 0.1, 0.06, { at: [x, y - 0.05, z], bevel: 0.015 });
  m.use(lit ? 'licht' : 'glas', lit ? WINDOW : GLASS, 1, lit ? 0.75 : 0);
  const n = Math.max(1, Math.round(w / 0.42));
  for (let i = 0; i < n; i++) m.box(w / n - 0.05, h - 0.04, 0.03, { at: [x - w / 2 + (i + 0.5) * (w / n), y + 0.02, z + 0.025], bevel: 0 });
  m.set({ glow: 0 });
}

/** Klimagerät mit Lüfter. */
export function cooler(m: Mesh, x: number, y: number, z: number, s = 1): void {
  m.use('lack', '#8d8f88').box(0.62 * s, 0.34 * s, 0.62 * s, { at: [x, y, z], bevel: 0.035 });
  m.use('metall', DARK).cylinder(0.23 * s, 0.23 * s, 0.04, 14, { at: [x, y + 0.34 * s, z], bevel: 0 });
  for (let k = 0; k < 4; k++) m.use('metall', STEEL).box(0.42 * s, 0.015, 0.06, { at: [x, y + 0.34 * s + 0.045, z], rot: [0, (k * Math.PI) / 4, 0], bevel: 0 });
}

/** Kleine Satellitenschüssel, von beiden Seiten sichtbar. */
export function dish(m: Mesh, o: Placement): void {
  m.use('lack', '#a7a599').lathe([[0.02, 0], [0.24, 0.05], [0.36, 0.14]], 14, o).lathe([[0.36, 0.15], [0.24, 0.07], [0.02, 0.02]], 14, o);
}

export function floodlight(m: Mesh, x: number, z: number, height: number): void {
  m.set({ late: true });
  m.use('metall', STEEL).cylinder(0.05, 0.035, height, 7, { at: [x, 0.2, z] });
  for (const s of SIDES) {
    m.use('metall', DARK).box(0.24, 0.16, 0.12, { at: [x + s * 0.15, height + 0.12, z + 0.03], rot: [0.5, 0, 0], bevel: 0.02 });
    m.use('licht', '#fff0c8', 1, 1).box(0.19, 0.11, 0.02, { at: [x + s * 0.15, height + 0.1, z + 0.1], rot: [0.5, 0, 0], bevel: 0 }).set({ glow: 0 });
  }
  m.set({ late: false });
}

export function flag(m: Mesh, x: number, z: number, from: number, top: number): void {
  m.set({ late: true });
  m.use('metall', STEEL).cylinder(0.05, 0.03, top - from, 7, { at: [x, from, z] });
  m.use('stoff', 'T').box(0.85, 0.5, 0.025, { at: [x + 0.46, top - 0.62, z], rot: [0, 0.12, 0], bevel: 0 });
  m.set({ late: false });
}

export function crate(m: Mesh, x: number, y: number, z: number, s: number, turn: number, paint = '#55573c'): void {
  m.set({ late: true });
  m.use('holz', paint).box(s * 1.3, s, s, { at: [x, y, z], rot: [0, turn, 0], bevel: 0.02 });
  for (const k of SIDES) m.use('metall', DARK).box(s * 0.07, s * 1.02, s * 1.03, { at: [x + Math.cos(turn) * k * s * 0.4, y, z - Math.sin(turn) * k * s * 0.4], rot: [0, turn, 0], bevel: 0 });
  m.set({ late: false });
}

export function barrel(m: Mesh, x: number, z: number, paint: string, y = 0.2): void {
  m.set({ late: true });
  m.use('lack', paint).cylinder(0.17, 0.17, 0.48, 12, { at: [x, y, z], bevel: 0.02 });
  for (const k of [0.15, 0.31]) m.cylinder(0.18, 0.18, 0.025, 12, { at: [x, y + k, z], bevel: 0 });
  m.set({ late: false });
}

export function pipe(m: Mesh, points: P3[], r: number, paint = '#7d8078'): void {
  m.use('metall', paint);
  for (let i = 1; i < points.length; i++) m.rod(points[i - 1]!, points[i]!, r, 9);
  for (const p of points.slice(1, -1)) m.lathe([[0, -r * 1.25], [r * 1.25, 0], [0, r * 1.25]], 9, { at: p });
}

export function ladder(m: Mesh, x: number, z: number, from: number, to: number, dx: number, dz: number): void {
  m.use('metall', STEEL);
  for (const s of SIDES) m.rod([x + s * dx, from, z + s * dz], [x + s * dx, to, z + s * dz], 0.018, 4);
  for (let y = from + 0.15; y < to; y += 0.24) m.rod([x - dx, y, z - dz], [x + dx, y, z + dz], 0.013, 4);
}

const roofBand = (part: string, at: P3, size: [number, number]): Decal => ({ part, at, normal: [0, 1, 0], up: [0, 0, 1], size, shape: 'streifen', color: 'team' });

/* ---------- Hauptquartier ---------- */

function headquarters(): ModelSource {
  const m = new Mesh();
  slab(m, 7.7);
  // Bunker mit schrägen Wänden und Stützpfeilern
  m.use('beton', LIGHT_CONCRETE).box(5.8, 2.3, 4.7, { at: [-0.4, 0.2, -0.9], top: [0.93, 0.92], bevel: 0.1 });
  for (let i = 0; i < 6; i++) m.use('beton', CONCRETE).box(0.3, 2.2, 0.36, { at: [-2.95 + i * 1.02, 0.2, 1.42], top: [0.9, 0.35], shift: [0, -0.18], bevel: 0.04 });
  m.use('beton', CONCRETE).box(5.7, 0.3, 4.6, { at: [-0.4, 2.4, -0.9], bevel: 0.07 });
  // Obergeschoss und Leitstand mit Panoramafenstern
  m.use('beton', LIGHT_CONCRETE, 1.03).box(3.5, 1.25, 3.1, { at: [-1.1, 2.68, -1.1], bevel: 0.08 });
  m.use('blech', 'H').box(3.7, 0.16, 3.3, { at: [-1.1, 3.9, -1.1], bevel: 0.04 });
  m.use('beton', LIGHT_CONCRETE).box(1.9, 0.5, 1.9, { at: [-1.5, 4.04, -1.4], bevel: 0.06 });
  m.use('glas', GLASS).box(1.86, 0.62, 1.86, { at: [-1.5, 4.5, -1.4], top: [1.12, 1.12], bevel: 0.03 });
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
    m.use('metall', DARK).rod([-1.5 + x * 0.94, 4.5, -1.4 + z * 0.94], [-1.5 + x * 1.05, 5.13, -1.4 + z * 1.05], 0.035, 4);
  }
  m.use('blech', 'H').box(2.4, 0.18, 2.4, { at: [-1.5, 5.12, -1.4], bevel: 0.05 });
  // Schleuse mit Panzertor
  m.use('beton', CONCRETE).box(2.1, 2.0, 0.7, { at: [-0.4, 0.2, 1.6], top: [0.94, 0.8], bevel: 0.08 });
  m.use('metall', STEEL).box(1.35, 1.5, 0.14, { at: [-0.4, 0.22, 1.93], bevel: 0.03 });
  for (const s of SIDES) for (const y of [0.45, 0.95, 1.4]) m.use('metall', DARK).box(0.5, 0.09, 0.06, { at: [-0.4 + s * 0.33, y, 2.02], bevel: 0.015 });
  warningStripes(m, 1.8, 2.5);
  for (const x of [-2.4, 1.6]) windowPane(m, x, 1.25, 1.42, 0.72, 0.42);
  windowPane(m, -1.1, 3.05, 0.47, 2.4, 0.46);
  // Anbau rechts mit Generator
  m.use('blech', 'H', 0.95).box(1.9, 1.6, 2.2, { at: [2.6, 0.2, 1.6], bevel: 0.04 });
  m.use('blech', '#5d5a52').box(2.05, 0.12, 2.35, { at: [2.6, 1.8, 1.6], rot: [0, 0, 0.05], bevel: 0.03 });
  windowPane(m, 2.6, 1.0, 2.72, 0.8, 0.36);
  cooler(m, 2.3, 1.92, 1.2);
  m.use('metall', DARK).cylinder(0.09, 0.09, 0.8, 8, { at: [3.2, 1.85, 2.2] });
  // Dachtechnik
  cooler(m, 1.5, 2.7, 0.7, 1.15);
  cooler(m, 0.75, 2.7, 0.7, 1.15);
  pipe(m, [[1.0, 2.85, 0.1], [1.0, 2.85, -2.6], [1.9, 2.85, -2.6]], 0.07);
  m.use('beton', CONCRETE).cylinder(0.75, 0.8, 1.45, 18, { at: [1.4, 2.7, -1.6] });
  m.use('metall', STEEL).cylinder(0.86, 0.86, 0.08, 18, { at: [1.4, 4.08, -1.6], bevel: 0.015 });
  // Funkmast mit Schüsseln und Fahne
  for (const [x, z] of [[-0.14, -0.14], [0.14, -0.14], [0, 0.16]] as const) m.use('metall', STEEL).rod([-2.7 + x, 2.7, -2.7 + z], [-2.7 + x * 0.35, 7.6, -2.7 + z * 0.35], 0.03, 4);
  for (let i = 0; i < 9; i++) m.rod([-2.84, 3.0 + i * 0.5, -2.84], [-2.56, 3.25 + i * 0.5, -2.84], 0.016, 3).rod([-2.56, 3.0 + i * 0.5, -2.84], [-2.7, 3.25 + i * 0.5, -2.54], 0.016, 3);
  dish(m, { at: [-2.62, 5.6, -2.45], rot: [1.3, 0.3, 0] });
  dish(m, { at: [-2.95, 6.3, -2.6], rot: [1.3, -0.9, 0] });
  m.use('licht', '#ff4030', 1, 1).box(0.08, 0.1, 0.08, { at: [-2.7, 7.6, -2.7], bevel: 0 }).set({ glow: 0 });
  flag(m, -3.35, 2.9, 0.2, 4.4);
  sandbags(m, -3.3, 3.35, -1.6, 3.35);
  sandbags(m, 0.9, 3.35, 2.4, 3.35);
  crate(m, 3.1, 0.2, -0.6, 0.55, 0.2);
  crate(m, 3.15, 0.2, -1.5, 0.6, -0.15);
  crate(m, 3.1, 0.75, -0.65, 0.45, 0.5);
  floodlight(m, -3.5, -3.45, 2.6);
  floodlight(m, 3.5, 3.45, 2.6);

  // Drehende Radarschüssel
  const top = new Mesh();
  top.use('metall', STEEL).cylinder(0.2, 0.14, 0.8, 12, { at: [0, -0.02, 0] }).box(0.5, 0.35, 0.4, { at: [0, 0.7, 0.05], bevel: 0.04 });
  top.use('lack', '#b1ae9f').lathe([[0.05, 0], [0.55, 0.09], [1.0, 0.32], [1.32, 0.62]], 24, { at: [0, 1.1, -0.35], rot: [-1.25, 0, 0] });
  top.use('lack', '#8f8c7f').lathe([[1.32, 0.64], [1.0, 0.35], [0.55, 0.12], [0.05, 0.03]], 24, { at: [0, 1.1, -0.35], rot: [-1.25, 0, 0] });
  for (const a of [0, 2.1, 4.2]) top.use('metall', DARK).rod([Math.sin(a) * 1.2, 1.35 + Math.cos(a) * 1.12, -0.88 - Math.cos(a) * 0.38], [0, 1.55, -1.75], 0.02, 4);
  top.box(0.14, 0.14, 0.2, { at: [0, 1.48, -1.75], bevel: 0.02 });
  const at: P3 = [1.4, 4.2, -1.6];
  return staged({
    name: 'hq', parts: [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }],
    surface: surface({
      place: { top: at }, alone: ['top'],
      decals: [roofBand('body', [-1.5, 5.3, -0.5], [2.3, 0.2]), { part: 'body', at: [-0.4, 1.98, 1.98], normal: [0, 0.1, 1], up: [0, 1, 0], size: [0.42, 0.42], shape: 'raute', color: 'team' }],
      soot: [{ part: 'body', at: [3.2, 2.7, 2.2], radius: 0.4, strength: 0.8 }],
    }),
  });
}

/* ---------- Raffinerie ---------- */

function refinery(): ModelSource {
  const m = new Mesh();
  slab(m, 7.7);
  // Betriebsgebäude
  m.use('blech', 'H').box(3.5, 2.5, 3.6, { at: [-1.85, 0.2, -1.5], bevel: 0.05 });
  m.use('blech', '#5d5a52').box(3.75, 0.14, 3.85, { at: [-1.85, 2.7, -1.5], rot: [0, 0, 0.04], bevel: 0.03 });
  for (let i = 0; i < 4; i++) m.use('metall', RUSTY).box(0.12, 2.5, 0.14, { at: [-3.5 + i * 1.1, 0.2, 0.33], bevel: 0.02 });
  windowPane(m, -2.4, 1.5, 0.34, 1.5, 0.42);
  m.use('metall', DARK).box(0.8, 1.5, 0.08, { at: [-0.72, 0.2, 0.34], bevel: 0.02 });
  cooler(m, -2.6, 2.86, -1.0, 1.1);
  cooler(m, -1.4, 2.86, -2.2, 1.1);
  // Rauchender Schornstein
  m.use('beton', LIGHT_CONCRETE).cylinder(0.46, 0.3, 5.6, 16, { at: [-3, 0.2, -2.85] });
  for (const y of [4.6, 5.3]) m.use('lack', '#8a3a2c').cylinder(0.335 + (5.6 - y) * 0.03, 0.33 + (5.4 - y) * 0.03, 0.26, 16, { at: [-3, y, -2.85], bevel: 0 });
  // Destillationskolonne mit Umläufen und Leiter
  m.use('metall', '#8f8d82').cylinder(0.62, 0.62, 4.6, 18, { at: [0.95, 0.2, -2.6] }).lathe([[0.62, 0], [0.48, 0.24], [0, 0.36]], 18, { at: [0.95, 4.8, -2.6] });
  for (const y of [1.7, 3.1, 4.3]) {
    m.use('metall', STEEL).cylinder(0.95, 0.95, 0.06, 16, { at: [0.95, y, -2.6], bevel: 0 });
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const b = ((k + 1) / 10) * Math.PI * 2;
      const p = (t: number, h: number): P3 => [0.95 + Math.sin(t) * 0.93, y + h, -2.6 + Math.cos(t) * 0.93];
      m.rod(p(a, 0), p(a, 0.4), 0.014, 3).rod(p(a, 0.4), p(b, 0.4), 0.014, 3);
    }
  }
  ladder(m, 0.95, -1.9, 0.2, 4.6, 0.13, 0);
  // Kugeltank auf Stützen, liegende und stehende Tanks
  m.use('lack', '#a9a698').lathe([[0, 0], [0.62, 0.16], [1.07, 0.6], [1.22, 1.2], [1.07, 1.8], [0.62, 2.24], [0, 2.4]], 22, { at: [2.55, 0.75, -2.2] });
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    m.use('metall', STEEL).rod([2.55 + Math.sin(a) * 1.15, 0.2, -2.2 + Math.cos(a) * 1.15], [2.55 + Math.sin(a) * 1.12, 1.9, -2.2 + Math.cos(a) * 1.12], 0.06, 6);
  }
  m.use('metall', STEEL).lathe([[1.23, 1.14], [1.27, 1.2], [1.23, 1.26]], 22, { at: [2.55, 0.75, -2.2] });
  for (const x of [0.75, 1.8]) {
    m.use('lack', '#9a978a').cylinder(0.46, 0.46, 1.9, 16, { at: [x, 0.2, 0.0] }).lathe([[0.46, 0], [0.34, 0.14], [0, 0.2]], 16, { at: [x, 2.1, 0.0] });
    for (const y of [0.7, 1.4]) m.use('metall', STEEL).cylinder(0.475, 0.475, 0.05, 16, { at: [x, y, 0.0], bevel: 0 });
  }
  m.use('lack', '#8f5a34').cylinder(0.36, 0.36, 1.5, 14, { at: [3.2, 0.75, -0.55], rot: FORWARD });
  for (const z of [-0.2, 0.6]) m.use('beton', CONCRETE).box(0.6, 0.3, 0.2, { at: [3.2, 0.2, z], bevel: 0.02 });
  // Rohrbrücke
  pipe(m, [[-0.1, 1.9, -1.5], [0.95, 1.9, -1.5], [0.95, 1.9, -0.45]], 0.09, '#8b8a80');
  pipe(m, [[0.95, 3.7, -1.98], [0.95, 3.7, -1.2], [2.55, 3.7, -1.2], [2.55, 3.1, -2.2]], 0.08, '#8b8a80');
  pipe(m, [[1.8, 2.3, 0.0], [1.8, 2.65, 0.0], [0.75, 2.65, 0.0], [0.75, 2.3, 0.0]], 0.07, '#7a5a3a');
  pipe(m, [[2.55, 0.9, -1.0], [2.55, 0.45, -0.6], [2.55, 0.45, 0.8], [3.2, 0.6, 0.95]], 0.07, '#7a5a3a');
  // Entladerampe mit Trichter und Förderband nach vorn
  m.use('beton', CONCRETE).box(3.6, 0.42, 2.0, { at: [-0.1, 0.18, 2.55], top: [0.96, 0.86], bevel: 0.05 });
  m.use('metall', RUSTY).box(1.9, 0.75, 1.3, { at: [-0.1, 0.5, 2.55], top: [1.3, 1.25], bevel: 0.03 });
  m.use('erde', '#5c4032').box(2.1, 0.16, 1.35, { at: [-0.1, 1.12, 2.55], top: [0.7, 0.7], bevel: 0.03 });
  m.use('metall', STEEL).box(0.62, 0.12, 3.2, { at: [-2.0, 1.55, 1.55], rot: [0.36, 0.95, 0], bevel: 0.02 });
  m.use('gummi', '#1f1d1b').box(0.46, 0.04, 3.1, { at: [-2.0, 1.66, 1.55], rot: [0.36, 0.95, 0], bevel: 0 });
  for (const s of SIDES) m.use('metall', RUSTY).box(0.2, 2.0, 0.2, { at: [-0.1 + s * 1.75, 0.2, 3.3], bevel: 0.03 });
  m.box(3.9, 0.22, 0.26, { at: [-0.1, 2.2, 3.3], bevel: 0.03 });
  warningStripes(m, 3.2, 3.66);
  barrel(m, -3.3, 2.7, '#3f5a6b');
  barrel(m, -2.95, 2.95, '#8a3a2c');
  barrel(m, -3.35, 3.15, '#8a3a2c');
  floodlight(m, 3.5, 3.45, 2.8);
  flag(m, 3.45, 1.5, 0.2, 3.6);
  return staged({
    name: 'raffinerie', parts: [{ name: 'body', mesh: m }],
    surface: surface({
      decals: [roofBand('body', [-1.85, 2.85, -0.1], [3.4, 0.22]), { part: 'body', at: [2.55, 2.2, -0.98], normal: [0, 0.1, 1], up: [0, 1, 0], size: [0.6, 0.6], shape: 'raute', color: 'team' }],
      soot: [{ part: 'body', at: [-3, 5.85, -2.85], radius: 0.75, strength: 0.9 }],
    }),
  });
}

/* ---------- Kaserne ---------- */

function barracks(): ModelSource {
  const m = new Mesh();
  slab(m, 5.7);
  // Halbrunde Wellblechhalle quer zum Tor
  const arch = 14;
  const r = 1.62;
  for (let i = 0; i < arch; i++) {
    const a = ((i + 0.5) / arch) * Math.PI;
    m.use('blech', 'H', i % 2 ? 0.97 : 1.02)
      .box(4.9, 0.09, (Math.PI * r) / arch + 0.03, { at: [0, 0.42 + Math.sin(a) * r, -1.05 + Math.cos(a) * r], rot: [-a + Math.PI / 2, 0, 0], bevel: 0 });
  }
  for (const x of [-2.42, -0.8, 0.8, 2.42]) {
    for (let i = 0; i < arch; i++) {
      const [a, b] = [(i / arch) * Math.PI, ((i + 1) / arch) * Math.PI];
      m.use('metall', STEEL).rod([x, 0.44 + Math.sin(a) * (r + 0.1), -1.05 + Math.cos(a) * (r + 0.1)], [x, 0.44 + Math.sin(b) * (r + 0.1), -1.05 + Math.cos(b) * (r + 0.1)], 0.045, 5);
    }
  }
  m.use('beton', CONCRETE).box(5.0, 0.35, 3.5, { at: [0, 0.18, -1.05], bevel: 0.05 });
  for (const s of SIDES) {
    // Stirnwände als Vieleck
    for (let i = 0; i < 7; i++) {
      const z = -1.05 - r + ((i + 0.5) * 2 * r) / 7;
      const h = Math.sqrt(Math.max(0.05, r * r - (z + 1.05) ** 2));
      m.use('blech', 'H', 0.94).box(0.08, h, (2 * r) / 7 + 0.01, { at: [s * 2.36, 0.45, z], bevel: 0 });
    }
    m.use('metall', DARK).cylinder(0.26, 0.26, 0.08, 12, { at: [s * 2.42, 1.45, -1.05], rot: [0, 0, (-s * Math.PI) / 2] });
  }
  // Eingang aus Beton mit Vordach
  m.use('beton', LIGHT_CONCRETE).box(1.9, 1.75, 1.0, { at: [0, 0.2, 0.55], bevel: 0.07 });
  m.use('blech', '#5d5a52').box(2.3, 0.1, 1.5, { at: [0, 1.95, 0.75], rot: [0.08, 0, 0], bevel: 0.02 });
  m.use('metall', DARK).box(1.0, 1.35, 0.08, { at: [0, 0.2, 1.06], bevel: 0.02 });
  m.use('metall', STEEL).box(0.46, 1.25, 0.05, { at: [-0.24, 0.22, 1.1], bevel: 0.02 }).box(0.46, 1.25, 0.05, { at: [0.24, 0.22, 1.1], bevel: 0.02 });
  for (const s of SIDES) {
    windowPane(m, s * 0.74, 1.05, 1.06, 0.24, 0.4);
    m.use('metall', STEEL).rod([s * 1.05, 0.2, 1.42], [s * 1.05, 1.92, 1.42], 0.035, 6);
  }
  for (const x of [-1.7, 1.7]) {
    // Dachfenster
    m.use('blech', 'H').box(0.8, 0.5, 0.6, { at: [x, 1.05, 0.28], bevel: 0.03 });
    windowPane(m, x, 1.18, 0.58, 0.5, 0.26);
    m.use('metall', DARK).cylinder(0.12, 0.12, 0.35, 9, { at: [x, 2.05, -1.05] }).cylinder(0.18, 0.12, 0.1, 9, { at: [x, 2.4, -1.05] });
  }
  cooler(m, -2.3, 0.2, 1.25);
  // Übungsplatz: Sandsäcke, Kisten, Tarnnetz über Munition
  sandbags(m, -2.6, 2.5, -0.9, 2.5);
  sandbags(m, 0.9, 2.5, 2.6, 2.5);
  sandbags(m, 2.6, 2.4, 2.6, 1.3);
  crate(m, 1.75, 0.2, 1.7, 0.42, 0.15);
  crate(m, 1.2, 0.2, 1.95, 0.36, 0.4, '#6b5a3a');
  crate(m, 1.72, 0.62, 1.72, 0.34, -0.2, '#6b5a3a');
  for (const [x, z] of [[-2.4, 2.05], [-1.1, 2.05]] as const) m.use('holz', '#6b5a3a').rod([x, 0.2, z], [x, 1.35, z], 0.035, 5);
  m.use('stoff', '#4c5238').box(1.6, 0.04, 1.0, { at: [-1.75, 1.3, 1.7], rot: [-0.18, 0, 0.03], bevel: 0 });
  crate(m, -1.75, 0.2, 1.75, 0.4, 0.05);
  flag(m, 2.45, 0.75, 0.2, 4.3);
  floodlight(m, -2.55, -2.6, 2.7);
  return staged({
    name: 'kaserne', parts: [{ name: 'body', mesh: m }],
    surface: surface({
      decals: [roofBand('body', [0, 2.1, -1.05], [4.7, 0.22]), { part: 'body', at: [0, 1.75, 1.05], normal: [0, 0, 1], up: [0, 1, 0], size: [0.3, 0.3], shape: 'winkel', color: 'team' }],
    }),
  });
}

/* ---------- Fabrik ---------- */

function factory(): ModelSource {
  const m = new Mesh();
  slab(m, 7.7);
  const [w, d, z, h] = [6.9, 5.3, -0.95, 2.6];
  // Stahlbau mit Trapezblech, das Tor bleibt offen
  for (const s of SIDES) m.use('blech', 'H').box(0.14, h, d, { at: [(s * w) / 2, 0.2, z], bevel: 0.03 });
  m.use('blech', 'H').box(w, h, 0.14, { at: [0, 0.2, z - d / 2], bevel: 0.03 });
  for (const s of SIDES) m.use('blech', 'H').box(1.5, h, 0.14, { at: [s * 2.68, 0.2, z + d / 2], bevel: 0.03 });
  m.use('blech', 'H').box(3.9, 0.5, 0.14, { at: [0, 0.2 + h - 0.5, z + d / 2], bevel: 0.03 });
  for (let i = 0; i < 5; i++) for (const s of SIDES) m.use('metall', RUSTY).box(0.2, h + 0.05, 0.22, { at: [s * (w / 2 + 0.05), 0.2, z - d / 2 + 0.15 + i * ((d - 0.3) / 4)], bevel: 0.03 });
  // Halleninneres: dunkler Boden, Laufkran, halbfertige Wanne
  m.use('beton', '#4c4840').box(w - 0.3, 0.03, d - 0.2, { at: [0, 0.2, z], bevel: 0 });
  m.use('lack', YELLOW).box(3.8, 0.22, 0.3, { at: [0, 2.3, 0.6], bevel: 0.03 });
  m.use('metall', DARK).rod([0.4, 2.3, 0.6], [0.4, 1.7, 0.6], 0.02, 4);
  m.use('lack', '#6a5a44').box(1.7, 0.55, 2.2, { at: [0.1, 0.5, -1.2], bevel: 0.08 });
  for (const s of SIDES) m.use('licht', '#fff0c8', 1, 0.9).box(0.9, 0.04, 0.12, { at: [s * 1.1, 2.68, 1.0], bevel: 0 }).set({ glow: 0 });
  // Torrahmen, Führungsschienen, Warnstreifen
  for (const s of SIDES) {
    m.use('lack', YELLOW).box(0.24, h - 0.35, 0.34, { at: [s * 1.97, 0.2, z + d / 2 + 0.05], bevel: 0.03 });
    for (let i = 0; i < 4; i++) m.use('lack', DARK).box(0.25, 0.2, 0.35, { at: [s * 1.97, 0.35 + i * 0.55, z + d / 2 + 0.052], bevel: 0 });
    m.use('metall', STEEL).box(0.1, 0.05, 2.0, { at: [s * 1.3, 0.19, 2.75], bevel: 0.01 });
    m.use('licht', '#ff9a2a', 1, 0.9).cylinder(0.08, 0.07, 0.14, 8, { at: [s * 1.97, 2.45, z + d / 2 + 0.2] }).set({ glow: 0 });
    windowPane(m, s * 2.7, 1.5, z + d / 2 + 0.07, 0.8, 0.4);
  }
  m.use('metall', DARK).cylinder(0.2, 0.2, 3.7, 12, { at: [-1.85, 0.2 + h - 0.12, z + d / 2 + 0.2], rot: [0, 0, -Math.PI / 2] });
  warningStripes(m, 3.6, 3.62);
  // Sheddach: drei Zacken, steile Seite verglast
  for (let i = 0; i < 3; i++) {
    const x = -2.3 + i * 2.3;
    m.use('blech', '#625f57', 1 - i * 0.02).box(2.32, 0.1, d + 0.2, { at: [x - 0.02, 0.24 + h + 0.5, z], rot: [0, 0, 0.46], bevel: 0.02 });
    m.use('metall', DARK).box(0.1, 1.0, d + 0.05, { at: [x + 1.08, 0.2 + h, z], bevel: 0.02 });
    for (let k = 0; k < 6; k++) m.use('licht', WINDOW, 0.9, 0.35).box(0.05, 0.72, 0.68, { at: [x + 1.125, 0.36 + h, z - d / 2 + 0.55 + k * 0.84], bevel: 0 });
    m.set({ glow: 0 });
    for (const s of SIDES) m.use('blech', 'H', 0.95).loft([[x - 1.12, z + (s * d) / 2 - 0.05], [x + 1.12, z + (s * d) / 2 - 0.05], [x + 1.12, z + (s * d) / 2 + 0.05], [x - 1.12, z + (s * d) / 2 + 0.05]], 0.2 + h,
      [[x - 1.12, z + (s * d) / 2 - 0.05], [x + 1.12, z + (s * d) / 2 - 0.05], [x + 1.12, z + (s * d) / 2 + 0.05], [x - 1.12, z + (s * d) / 2 + 0.05]], [0.22 + h, 1.26 + h, 1.26 + h, 0.22 + h], { bevel: 0.005 });
  }
  // Schornsteine, Lüftungsrohr, Lagerplatz
  for (const x of [-2.9, 2.9]) {
    m.use('metall', RUSTY).cylinder(0.34, 0.27, 2.9, 14, { at: [x, 2.7, -2.75] }).cylinder(0.33, 0.33, 0.12, 14, { at: [x, 5.5, -2.75], bevel: 0.02 });
    m.use('metall', STEEL).cylinder(0.33, 0.33, 0.07, 14, { at: [x, 4.4, -2.75], bevel: 0 });
  }
  pipe(m, [[3.62, 0.6, -2.4], [3.62, 1.9, -2.4], [3.62, 1.9, 0.9], [3.62, 0.5, 0.9]], 0.12, '#7d8078');
  barrel(m, 3.35, 2.4, '#3f5a6b');
  barrel(m, 3.0, 2.2, '#3f5a6b');
  barrel(m, 3.4, 2.85, '#8a3a2c');
  crate(m, -3.1, 0.2, 2.7, 0.55, 0.1);
  crate(m, -3.05, 0.2, 3.35, 0.45, 0.3, '#6b5a3a');
  for (let i = 0; i < 4; i++) m.use('metall', RUSTY).box(1.5, 0.09, 0.1, { at: [-2.5, 0.2 + Math.floor(i / 2) * 0.1, 2.15 + (i % 2) * 0.16], rot: [0, 0.05 * i, 0], bevel: 0 });
  flag(m, 3.5, 3.45, 0.2, 3.7);
  return staged({
    name: 'fabrik', parts: [{ name: 'body', mesh: m }],
    surface: surface({
      decals: [{ part: 'body', at: [0, 2.55, 1.77], normal: [0, 0, 1], up: [0, 1, 0], size: [2.8, 0.16], shape: 'streifen', color: 'team' }, { part: 'body', at: [-2.7, 0.95, 1.77], normal: [0, 0, 1], up: [0, 1, 0], size: [0.5, 0.5], shape: 'raute', color: 'team' }],
      soot: [{ part: 'body', at: [-2.9, 5.6, -2.75], radius: 0.9, strength: 0.85 }, { part: 'body', at: [2.9, 5.6, -2.75], radius: 0.9, strength: 0.85 }],
    }),
  });
}

/* ---------- Wachturm ---------- */

function guardTower(): ModelSource {
  const m = new Mesh();
  slab(m, 3.7);
  m.use('beton', LIGHT_CONCRETE).box(2.8, 2.5, 2.8, { at: [0, 0.2, 0], top: [0.7, 0.7], bevel: 0.12 });
  m.use('beton', CONCRETE).box(2.35, 0.3, 2.35, { at: [0, 2.62, 0], bevel: 0.07 });
  // Schießscharten, Tür, Leiter, Armierung
  for (const [x, z, a] of [[0, 1.17, 0], [1.17, 0, Math.PI / 2], [-1.17, 0, -Math.PI / 2]] as const) {
    m.use('beton', CONCRETE).box(1.0, 0.36, 0.2, { at: [x * 0.97, 1.42, z * 0.97], rot: [0, a, 0], bevel: 0.04 });
    m.use('metall', '#0e0f10').box(0.78, 0.13, 0.06, { at: [x * 1.05, 1.53, z * 1.05], rot: [0, a, 0], bevel: 0 });
  }
  m.use('metall', STEEL).box(0.62, 1.05, 0.1, { at: [0, 0.2, 1.36], rot: [-0.16, 0, 0], bevel: 0.03 });
  m.use('metall', DARK).box(0.08, 0.1, 0.08, { at: [0.2, 0.7, 1.36], bevel: 0.01 });
  ladder(m, -0.75, -1.3, 0.2, 2.9, 0.15, 0);
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) m.use('metall', RUSTY).rod([x * 1.36, 0.2, z * 1.36], [x * 0.98, 2.68, z * 0.98], 0.06, 5);
  // Geländer und Kabel oben
  for (const s of SIDES) m.use('metall', STEEL).rod([s * 1.12, 3.2, -1.12], [s * 1.12, 3.2, 1.12], 0.02, 4).rod([-1.12, 3.2, s * 1.12], [1.12, 3.2, s * 1.12], 0.02, 4);
  for (const [x, z] of [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]] as const) m.rod([x * 1.12, 2.9, z * 1.12], [x * 1.12, 3.2, z * 1.12], 0.02, 4);
  m.use('metall', DARK).cylinder(0.95, 0.9, 0.16, 20, { at: [0, 2.92, 0] });
  sandbags(m, -1.55, 1.6, -0.5, 1.6);
  sandbags(m, 0.5, 1.6, 1.55, 1.6);
  sandbags(m, 1.6, 1.4, 1.6, -0.2);
  crate(m, -1.45, 0.2, 0.4, 0.4, 1.5);
  barrel(m, -1.5, -0.5, '#8a3a2c');

  // Turm mit schräger Panzerung, Munitionskästen, Optik und Nebelwerfern
  const top = new Mesh();
  top.use('metall', STEEL).cylinder(0.94, 0.88, 0.14, 24, { at: [0, -0.02, 0] });
  for (let k = 0; k < 16; k++) top.use('metall', DARK).box(0.07, 0.06, 0.07, { at: [Math.sin((k / 16) * 6.283) * 0.86, 0.1, Math.cos((k / 16) * 6.283) * 0.86], bevel: 0 });
  top.use('lack', 'H').loft([[-0.98, -1.15], [0.98, -1.15], [1.04, 0.3], [0.62, 0.78], [-0.62, 0.78], [-1.04, 0.3]], 0.12, [[-0.7, -1.02], [0.7, -1.02], [0.7, 0.1], [0.44, 0.38], [-0.44, 0.38], [-0.7, 0.1]], 1.12, { bevel: 0.06 });
  for (const s of SIDES) {
    top.use('lack', 'H', 0.93).box(0.08, 0.62, 0.9, { at: [s * 0.94, 0.26, -0.3], rot: [0, 0, s * 0.3], bevel: 0.03 });
    top.use('lack', 'D').box(0.3, 0.46, 0.7, { at: [s * 1.14, 0.22, -0.72], bevel: 0.04 });
    // Gurtzuführung vom Kasten zur Waffe
    for (let i = 0; i < 6; i++) top.use('metall', '#7a6a3a').box(0.1, 0.13, 0.07, { at: [s * (1.02 - i * 0.05), 0.62 + Math.sin(i * 0.5) * 0.06, -0.3 + i * 0.14], rot: [0.2, 0, s * 0.3], bevel: 0 });
    for (let i = 0; i < 4; i++) top.use('metall', DARK).cylinder(0.05, 0.055, 0.22, 7, { at: [s * (0.86 - (i % 2) * 0.03), 0.8 + (i >> 1) * 0.13, 0.05 + (i % 2) * 0.16], rot: [0.8, 0, -s * 0.85] });
    top.use('metall', STEEL).rod([s * 0.62, 1.12, -0.95], [s * 0.62, 1.32, -0.95], 0.02, 4).rod([s * 0.62, 1.32, -0.95], [s * 0.62, 1.32, -0.3], 0.02, 4).rod([s * 0.62, 1.32, -0.3], [s * 0.62, 1.12, -0.3], 0.02, 4);
  }
  top.use('lack', 'D').cylinder(0.27, 0.25, 0.13, 16, { at: [-0.3, 1.1, -0.4] }).box(0.9, 0.62, 0.4, { at: [0, 0.32, 0.62], bevel: 0.07 });
  // Optik mit Laserauge
  top.use('metall', DARK).box(0.36, 0.3, 0.34, { at: [0.3, 1.1, -0.08], bevel: 0.04 });
  top.use('glas', '#1c4a5c', 1, 0.2).box(0.24, 0.14, 0.03, { at: [0.3, 1.19, 0.1], bevel: 0 });
  top.use('licht', '#ff4030', 1, 1).box(0.05, 0.05, 0.03, { at: [0.45, 1.13, 0.1], bevel: 0 }).set({ glow: 0 });
  top.use('metall', DARK).rod([-0.62, 1.1, -0.95], [-0.68, 2.5, -1.05], 0.012, 4);
  const at: P3 = [0, 3.1, 0];

  /** Ein Rohr, Drehpunkt in der Blende. Beide laufen beim Schuss einzeln zurück. */
  const gun = (s: 1 | -1): Mesh => {
    const g = new Mesh();
    const x = s * 0.32;
    g.use('lack', 'D').box(0.34, 0.38, 0.4, { at: [x, -0.19, 0.12], bevel: 0.06 });
    g.use('metall', DARK).cylinder(0.125, 0.11, 0.5, 14, { at: [x, 0, 0.45], rot: FORWARD }).cylinder(0.075, 0.068, 1.25, 12, { at: [x, 0, 0.9], rot: FORWARD });
    g.use('metall', STEEL);
    for (let i = 0; i < 6; i++) g.cylinder(0.1, 0.1, 0.035, 12, { at: [x, 0, 0.98 + i * 0.12], rot: FORWARD, bevel: 0 });
    g.use('metall', DARK).cylinder(0.105, 0.105, 0.1, 12, { at: [x, 0, 2.02], rot: FORWARD }).cylinder(0.07, 0.07, 0.06, 10, { at: [x, 0, 2.11], rot: FORWARD, bevel: 0 }).cylinder(0.105, 0.1, 0.1, 12, { at: [x, 0, 2.16], rot: FORWARD });
    g.use('metall', '#0a0a0a').cylinder(0.05, 0.05, 0.012, 10, { at: [x, 0, 2.258], rot: FORWARD, bevel: 0 });
    return g;
  };
  const gunAt: P3 = [0, 0.68, 0.62];
  const gunWorld: P3 = [0, 3.78, 0.62];
  const radar = radarBar(1.05);
  const radarAt: P3 = [0.05, 1.26, -0.72];
  return staged({
    name: 'turm',
    parts: [
      { name: 'body', mesh: m }, { name: 'top', mesh: top, at }, { name: 'gun', mesh: gun(1), at: gunAt }, { name: 'gun2', mesh: gun(-1), at: gunAt }, { name: 'radar', mesh: radar, at: radarAt },
    ],
    surface: surface({
      place: { top: at, gun: gunWorld, gun2: gunWorld, radar: [0.05, 4.36, -0.72] }, alone: ['gun', 'gun2', 'radar'],
      soot: [{ part: 'gun', at: [0.32, 3.78, 2.8], radius: 0.6, strength: 0.95 }, { part: 'gun2', at: [-0.32, 3.78, 2.8], radius: 0.6, strength: 0.95 }],
      decals: [roofBand('top', [0, 4.22, -0.86], [1.3, 0.15]), { part: 'body', at: [0.92, 2.1, 1.0], normal: [0, 0.2, 1], up: [0, 1, 0], size: [0.3, 0.3], shape: 'winkel', color: 'team' }],
    }),
  });
}

/** Schmaler Radarbalken auf einem Drehfuß. */
export function radarBar(width: number): Mesh {
  const r = new Mesh();
  r.use('metall', STEEL).cylinder(0.07, 0.05, 0.22, 10, { at: [0, 0, 0] });
  r.use('lack', '#a7a599').box(width, 0.2, 0.1, { at: [0, 0.2, 0.03], rot: [-0.12, 0, 0], bevel: 0.03 });
  r.use('metall', DARK).box(width * 0.92, 0.12, 0.02, { at: [0, 0.24, 0.09], rot: [-0.12, 0, 0], bevel: 0 }).box(0.16, 0.12, 0.16, { at: [0, 0.18, -0.08], bevel: 0.02 });
  return r;
}

/** Flugabwehr: Werfer mit vier Rohren, der sich dreht und hebt, dazu ein Suchradar. */
function airDefence(): ModelSource {
  const m = new Mesh();
  slab(m, 3.7);
  m.use('beton', LIGHT_CONCRETE).box(2.9, 1.3, 2.9, { at: [0, 0.2, 0], top: [0.82, 0.82], bevel: 0.12 });
  m.use('beton', CONCRETE).box(2.5, 0.2, 2.5, { at: [0, 1.5, 0], bevel: 0.06 });
  m.use('metall', DARK).cylinder(0.95, 0.9, 0.18, 24, { at: [0, 1.7, 0] });
  m.use('metall', STEEL).box(0.6, 0.9, 0.1, { at: [0.6, 0.2, 1.42], rot: [-0.17, 0, 0], bevel: 0.03 });
  windowPane(m, -0.5, 0.8, 1.37, 0.7, 0.26);
  ladder(m, -1.44, 0.2, 0.2, 1.7, 0.12, 0.1);
  for (const s of SIDES) {
    m.use('metall', STEEL).rod([s * 1.18, 2.0, -1.18], [s * 1.18, 2.0, 1.18], 0.02, 4).rod([-1.18, 2.0, s * 1.18], [1.18, 2.0, s * 1.18], 0.02, 4);
    for (const z of [-1.18, 0, 1.18]) m.rod([s * 1.18, 1.7, z], [s * 1.18, 2.0, z], 0.02, 4);
  }
  // Ersatzraketen, Stromkasten, Kabel
  for (let i = 0; i < 3; i++) m.use('lack', '#b9b4a4').cylinder(0.09, 0.09, 1.1, 10, { at: [-1.62, 0.34 + (i === 2 ? 0.17 : 0), -0.2 + (i === 2 ? 0.1 : i * 0.2)], rot: FORWARD }).lathe([[0.09, 0], [0.05, 0.12], [0, 0.18]], 10, { at: [-1.62, 0.34 + (i === 2 ? 0.17 : 0), 0.9 + (i === 2 ? 0.1 : i * 0.2)], rot: FORWARD });
  m.use('blech', '#58665f').box(0.5, 0.75, 0.7, { at: [1.6, 0.2, -1.0], bevel: 0.03 });
  m.use('licht', '#6dff9e', 1, 0.9).box(0.02, 0.05, 0.3, { at: [1.34, 0.7, -1.0], bevel: 0 }).set({ glow: 0 });
  pipe(m, [[1.6, 0.3, -0.65], [1.6, 0.3, 0.4], [1.3, 0.3, 0.6]], 0.04, '#2a2c2e');
  sandbags(m, -1.5, 1.62, -0.6, 1.62);
  sandbags(m, 1.62, 0.7, 1.62, 1.5);
  crate(m, 1.5, 0.2, -1.6, 0.36, 0.3, '#6d7068');

  const top = new Mesh();
  top.use('metall', STEEL).cylinder(0.84, 0.8, 0.14, 24, { at: [0, -0.02, 0] });
  top.use('lack', 'H').box(1.3, 0.5, 1.5, { at: [0, 0.1, -0.1], top: [0.86, 0.86], bevel: 0.06 });
  for (const s of SIDES) {
    top.use('lack', 'H', 0.94).loft([[s * 0.5 - 0.1, -0.5], [s * 0.5 + 0.1, -0.5], [s * 0.5 + 0.1, 0.4], [s * 0.5 - 0.1, 0.4]], 0.55, [[s * 0.5 - 0.09, -0.22], [s * 0.5 + 0.09, -0.22], [s * 0.5 + 0.09, 0.16], [s * 0.5 - 0.09, 0.16]], 1.55, { bevel: 0.03 });
    top.use('metall', DARK).cylinder(0.17, 0.17, 0.12, 14, { at: [s * 0.5 - (s > 0 ? 0 : 0.12) + 0.0, 1.4, -0.03], rot: [0, 0, -Math.PI / 2] });
    top.use('metall', STEEL).rod([s * 0.3, 0.55, 0.45], [s * 0.3, 1.1, 0.35], 0.045, 7);
  }
  top.use('metall', DARK).box(0.34, 0.26, 0.3, { at: [0, 0.6, 0.55], bevel: 0.04 });
  top.use('glas', '#1c4a5c', 1, 0.25).box(0.22, 0.13, 0.03, { at: [0, 0.68, 0.71], bevel: 0 }).set({ glow: 0 });
  top.use('lack', 'D').box(0.8, 0.5, 0.35, { at: [0, 0.35, -0.85], bevel: 0.05 });

  const launcher = new Mesh();
  launcher.use('metall', DARK).rod([-0.52, 0, 0], [0.52, 0, 0], 0.09, 8);
  launcher.use('lack', 'D').box(0.8, 0.16, 1.5, { at: [0, -0.1, 0], bevel: 0.03 });
  for (const x of [-0.62, 0.62]) {
    launcher.use('lack', 'D').box(0.62, 0.12, 1.3, { at: [x * 0.96, -0.08, 0], bevel: 0.02 });
    for (const y of [0.2, 0.55]) for (const dx of [-0.16, 0.16]) {
      launcher.use('lack', 'H').cylinder(0.15, 0.15, 2.1, 14, { at: [x + dx, y, -0.95], rot: FORWARD, bevel: 0.01 });
      launcher.use('metall', DARK).cylinder(0.165, 0.165, 0.07, 14, { at: [x + dx, y, 1.08], rot: FORWARD, bevel: 0 }).cylinder(0.165, 0.165, 0.07, 14, { at: [x + dx, y, -0.98], rot: FORWARD, bevel: 0 });
      launcher.use('metall', '#0b0b0b').cylinder(0.125, 0.125, 0.012, 12, { at: [x + dx, y, 1.152], rot: FORWARD, bevel: 0 });
      launcher.use('lack', '#c8c2b2').lathe([[0.1, 0], [0.06, 0.12], [0, 0.17]], 10, { at: [x + dx, y, 1.12], rot: FORWARD });
    }
  }
  const at: P3 = [0, 1.9, 0];
  const gunAt: P3 = [0, 1.4, -0.03];
  const radarAt: P3 = [0, 0.85, -0.85];
  return staged({
    name: 'luftabwehr',
    parts: [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }, { name: 'gun', mesh: launcher, at: gunAt }, { name: 'radar', mesh: radarBar(1.5), at: radarAt }],
    surface: surface({
      place: { top: at, gun: [0, 3.3, -0.03], radar: [0, 2.75, -0.85] }, alone: ['gun', 'radar'],
      soot: [{ part: 'gun', at: [0.6, 3.7, -1.1], radius: 0.7, strength: 0.85 }, { part: 'gun', at: [-0.6, 3.7, -1.1], radius: 0.7, strength: 0.85 }],
      decals: [...SIDES.map((s): Decal => ({ part: 'gun', at: [s * 0.62, 4.0, -0.3], normal: [0, 1, 0], up: [0, 0, 1], size: [0.62, 0.18], shape: 'streifen', color: 'team' })), { part: 'body', at: [0.0, 1.1, 1.3], normal: [0, 0.2, 1], up: [0, 1, 0], size: [0.34, 0.34], shape: 'raute', color: 'team' }],
    }),
  });
}

/** Flughafen: Startbahn, vier Stellplätze mit Splitterschutz, Rollweg und Kontrollturm. Maße in `src/data/airfield.ts`. */
function airfield(): ModelSource {
  const m = new Mesh();
  const half = 6.85;
  m.use('beton', CONCRETE, 0.9).box(half * 2, 0.3, half * 2, { at: [0, -0.14, 0], bevel: 0.07 });
  // Plattenfugen auf dem Vorfeld
  m.use('beton', CONCRETE, 0.55);
  for (let i = -1; i <= 3; i++) m.box(0.03, 0.01, half * 2 - 0.2, { at: [-0.6 + i * 1.9 - 0.4, 0.16, 0], bevel: 0 });
  for (let i = -3; i <= 3; i++) m.box(9.4, 0.01, 0.03, { at: [2.1, 0.16, i * 1.95], bevel: 0 });
  // Startbahn aus Asphalt mit Markierung und Randfeuern
  const rx = AIRFIELD.runwayX;
  m.use('beton', '#3d3d3c').box(3.5, 0.05, half * 2 - 0.1, { at: [rx, 0.14, 0], bevel: 0.01 });
  m.use('lack', '#d9d5c6');
  for (let i = 0; i < 6; i++) m.box(0.13, 0.012, 1.1, { at: [rx, 0.19, -4.6 + i * 1.84], bevel: 0 });
  for (const s of SIDES) {
    for (let i = 0; i < 4; i++) for (const e of SIDES) m.box(0.2, 0.012, 0.85, { at: [rx + s * (0.35 + i * 0.36), 0.19, e * 6.15], bevel: 0 });
    m.box(0.08, 0.012, half * 2 - 0.5, { at: [rx + s * 1.62, 0.19, 0], bevel: 0 });
    for (let i = 0; i < 8; i++) m.use('licht', i % 7 ? '#ffe9b8' : '#ff5038', 1, 1).box(0.1, 0.07, 0.1, { at: [rx + s * 1.86, 0.16, -6.3 + i * 1.8], bevel: 0 }).set({ glow: 0 });
    m.use('lack', '#d9d5c6');
  }
  // Rollweg und Stellplätze mit gelber Leitlinie
  m.use('lack', YELLOW).box(7.9, 0.012, 0.09, { at: [0.5, 0.17, 0], bevel: 0 });
  for (const [x, z] of AIRFIELD.slots) {
    const out = z < 0 ? -1 : 1;
    m.use('lack', YELLOW).box(0.09, 0.012, 5.4, { at: [x, 0.17, out * 2.8], bevel: 0 }).box(1.0, 0.012, 0.09, { at: [x, 0.17, z + out * 1.6], bevel: 0 });
    // Splitterschutz hinter dem Jet
    m.use('beton', LIGHT_CONCRETE).box(4.1, 1.15, 0.42, { at: [x, 0.15, out * 6.62], top: [1, 0.6], bevel: 0.05 });
    for (const s of SIDES) m.use('beton', LIGHT_CONCRETE, 0.95).box(0.32, 0.85, 1.3, { at: [x + s * 2.24, 0.15, out * 5.95], top: [0.6, 1], bevel: 0.05 });
    m.use('metall', DARK).box(0.5, 0.3, 0.36, { at: [x + 1.75, 0.15, out * 6.1], bevel: 0.04 });
    m.use('licht', '#6fd0ff', 1, 0.9).box(0.08, 0.06, 0.08, { at: [x - 1.6, 0.16, out * 1.5], bevel: 0 }).set({ glow: 0 });
  }
  // Kontrollturm
  const tx = 5.95;
  m.use('beton', LIGHT_CONCRETE).box(1.45, 3.1, 1.45, { at: [tx, 0.15, 0], top: [0.86, 0.86], bevel: 0.07 });
  m.use('metall', DARK).box(0.55, 0.95, 0.08, { at: [tx - 0.74, 0.15, 0.2], rot: [0, Math.PI / 2, 0.06], bevel: 0.02 });
  for (const y of [1.3, 2.1]) windowPane(m, tx, y, 0.68, 0.7, 0.26);
  m.use('beton', CONCRETE).cylinder(0.95, 1.05, 0.22, 8, { at: [tx, 3.22, 0], bevel: 0.03 });
  m.use('glas', '#18323c', 1, 0.12).cylinder(0.92, 1.08, 0.72, 8, { at: [tx, 3.44, 0], bevel: 0 }).set({ glow: 0 });
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    m.use('metall', STEEL).rod([tx + Math.sin(a) * 0.93, 3.44, Math.cos(a) * 0.93], [tx + Math.sin(a) * 1.09, 4.16, Math.cos(a) * 1.09], 0.035, 5);
  }
  m.use('blech', '#5d5a52').cylinder(1.22, 1.14, 0.14, 8, { at: [tx, 4.16, 0], bevel: 0.03 });
  cooler(m, tx - 0.25, 4.3, -0.4, 0.7);
  m.use('metall', STEEL).rod([tx + 0.5, 4.3, -0.4], [tx + 0.5, 5.7, -0.4], 0.02, 5);
  m.use('licht', '#ff4030', 1, 1.2).box(0.09, 0.09, 0.09, { at: [tx + 0.5, 5.68, -0.4], bevel: 0 }).set({ glow: 0 });
  // Tankwagenplatz: Fässer und Kisten, Windsack, Fahne
  for (const [x, z] of [[6.35, 1.45], [6.0, 1.6], [6.4, -1.5]] as const) barrel(m, x, z, '#8a3a2c');
  crate(m, 5.9, 0.15, -1.45, 0.42, 0.3, '#6d7068');
  m.use('metall', STEEL).cylinder(0.04, 0.03, 2.3, 6, { at: [-2.7, 0.15, 6.4] });
  m.use('stoff', '#d9763a').tube([[0, 0, 0, 0.17, 0.17], [0, 0.45, 0, 0.13, 0.13], [0, 0.95, 0, 0.07, 0.07]], 8, { at: [-2.7, 2.35, 6.4], rot: [0, 0, -1.35] });
  flag(m, -2.6, -6.4, 0.15, 3.4);
  const top = radarBar(1.3);
  const at: P3 = [tx + 0.1, 4.3, 0.25];
  return staged({
    name: 'flugfeld', parts: [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }],
    surface: surface({
      resolution: 1536, place: { top: at }, alone: ['top'],
      soot: [...SIDES.map((s) => ({ part: 'body', at: [rx, 0.2, s * 5.6] as P3, radius: 1.6, strength: 0.45 })), ...AIRFIELD.slots.map(([x, z]) => ({ part: 'body', at: [x, 0.2, z + (z < 0 ? -2 : 2)] as P3, radius: 1.2, strength: 0.4 }))],
      decals: [{ part: 'body', at: [1.7, 0.2, 0], normal: [0, 1, 0], up: [0, 0, -1], size: [0.9, 0.9], shape: 'raute', color: 'team' }],
    }),
  });
}


/* ---------- Techzentrum ---------- */

function laboratory(): ModelSource {
  const m = new Mesh();
  slab(m, 5.7);
  m.use('beton', LIGHT_CONCRETE).box(4.7, 1.6, 4.3, { at: [0, 0.2, -0.35], bevel: 0.1 });
  m.use('beton', CONCRETE).box(4.9, 0.18, 4.5, { at: [0, 1.8, -0.35], bevel: 0.06 });
  // Fensterband und Eingang
  windowPane(m, -0.75, 0.95, 1.82, 2.6, 0.42);
  m.use('metall', DARK).box(0.98, 1.3, 0.1, { at: [1.45, 0.2, 1.8], bevel: 0.03 });
  m.use('glas', GLASS).box(0.38, 1.1, 0.04, { at: [1.23, 0.25, 1.86], bevel: 0 }).box(0.38, 1.1, 0.04, { at: [1.67, 0.25, 1.86], bevel: 0 });
  m.use('blech', '#5d5a52').box(1.5, 0.08, 0.75, { at: [1.45, 1.6, 2.05], bevel: 0.02 });
  // Kuppel aus Segmenten mit Rippen
  const [cx, cz, r] = [-0.55, -0.5, 1.65];
  m.use('metall', STEEL).cylinder(r + 0.12, r + 0.08, 0.26, 24, { at: [cx, 1.94, cz], bevel: 0.03 });
  const dome = Array.from({ length: 8 }, (_, i): [number, number] => {
    const a = (i / 7) * (Math.PI / 2);
    return [Math.cos(a) * r, Math.sin(a) * r * 0.86];
  });
  m.use('lack', '#8f9189').lathe(dome, 24, { at: [cx, 2.18, cz] });
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    for (let i = 1; i < dome.length; i++) {
      const [p, q] = [dome[i - 1]!, dome[i]!];
      m.use('metall', STEEL).rod([cx + Math.sin(a) * p[0] * 1.01, 2.19 + p[1], cz + Math.cos(a) * p[0] * 1.01], [cx + Math.sin(a) * q[0] * 1.01, 2.19 + q[1], cz + Math.cos(a) * q[0] * 1.01], 0.026, 4);
    }
  }
  // Spalt der Kuppel mit Instrument
  m.use('glas', GLASS).box(0.44, 0.1, 1.5, { at: [cx, 3.02, cz + 0.62], rot: [0.72, 0, 0], bevel: 0.02 });
  // Technikturm
  m.use('beton', LIGHT_CONCRETE, 0.97).box(1.3, 3.5, 1.3, { at: [1.6, 0.2, -1.6], bevel: 0.07 });
  m.use('blech', '#5d5a52').box(1.5, 0.14, 1.5, { at: [1.6, 3.68, -1.6], bevel: 0.03 });
  for (const y of [1.5, 2.2, 2.9]) windowPane(m, 1.6, y, -0.94, 0.7, 0.28);
  ladder(m, 2.29, -1.6, 0.2, 3.7, 0, 0.14);
  // Dachtechnik: Klimageräte, Schüsseln, Kabelkanäle
  cooler(m, 1.6, 1.98, 0.3, 0.95);
  cooler(m, 1.6, 1.98, 1.1, 0.95);
  for (const [x, z, a] of [[-2.0, 1.3, 0.5], [-1.2, 1.45, -0.2]] as const) {
    m.use('metall', STEEL).cylinder(0.05, 0.04, 0.35, 7, { at: [x, 1.98, z] });
    dish(m, { at: [x, 2.4, z], rot: [0.75, a, 0] });
  }
  pipe(m, [[0.9, 2.05, 1.6], [0.9, 2.05, -0.9], [0.95, 2.05, -1.6]], 0.05, '#6d6e69');
  // Servercontainer und Kühlleitung an der Seite
  m.use('blech', '#58665f').box(0.75, 0.95, 1.9, { at: [-2.45, 0.2, 1.2], bevel: 0.04 });
  m.use('licht', '#6fd0c0', 1, 0.8).box(0.02, 0.05, 1.2, { at: [-2.06, 0.85, 1.2], bevel: 0 }).set({ glow: 0 });
  crate(m, 2.4, 0.2, 2.35, 0.4, 0.2, '#6d7068');
  crate(m, 0.4, 0.2, 2.45, 0.34, -0.3, '#6d7068');
  floodlight(m, -2.6, -2.6, 2.5);
  flag(m, 2.55, 0.9, 0.2, 3.6);

  const top = new Mesh();
  top.use('metall', STEEL).cylinder(0.14, 0.09, 0.55, 10, { at: [0, -0.05, 0] }).box(0.3, 0.24, 0.3, { at: [0, 0.4, 0], bevel: 0.04 });
  top.use('lack', '#a7a599').box(2.3, 0.62, 0.12, { at: [0, 0.5, 0.18], rot: [-0.15, 0, 0], bevel: 0.03 });
  for (let i = 0; i < 9; i++) top.use('metall', DARK).box(0.04, 0.6, 0.03, { at: [-1.0 + i * 0.25, 0.5, 0.26], rot: [-0.15, 0, 0], bevel: 0 });
  top.use('metall', STEEL).rod([-1.0, 0.75, 0.08], [0, 0.55, -0.35], 0.025, 4).rod([1.0, 0.75, 0.08], [0, 0.55, -0.35], 0.025, 4);
  const at: P3 = [1.6, 3.85, -1.6];
  return staged({
    name: 'labor', parts: [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }],
    surface: surface({
      place: { top: at }, alone: ['top'],
      decals: [roofBand('body', [-0.5, 1.98, 1.72], [2.7, 0.14]), { part: 'body', at: [1.6, 3.35, -0.94], normal: [0, 0, 1], up: [0, 1, 0], size: [0.34, 0.34], shape: 'raute', color: 'team' }],
    }),
  });
}

/** Waffenzentrale: Startschacht mit offenen Panzertoren, Leitstand und drehendes Radar. */
function weaponCentre(): ModelSource {
  const m = new Mesh();
  slab(m, 7.7);
  const [cx, cz] = [0.95, 0.35];
  // Abgeschrägter Betonsockel rund um den Schacht
  const ring = (r: number): [number, number][] => Array.from({ length: 8 }, (_, i) => {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    return [cx - Math.sin(a) * r, cz + Math.cos(a) * r];
  });
  m.use('beton', LIGHT_CONCRETE).loft(ring(2.55), 0.2, ring(2.05), 1.5, { bevel: 0.08 });
  m.use('beton', CONCRETE).cylinder(1.75, 1.75, 0.18, 32, { at: [cx, 1.5, cz], bevel: 0.04 });
  m.use('metall', '#0b0c0d').cylinder(1.38, 1.38, 0.03, 28, { at: [cx, 1.68, cz], bevel: 0 });
  m.use('metall', STEEL);
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    m.box(0.2, 0.1, 0.16, { at: [cx + Math.sin(a) * 1.56, 1.67, cz + Math.cos(a) * 1.56], rot: [0, a, 0], bevel: 0.02 });
  }
  // Im Schacht steht der Flugkörper bereit
  m.use('lack', '#b9b4a4').cylinder(0.62, 0.62, 0.5, 18, { at: [cx, 1.7, cz], bevel: 0.02 }).lathe([[0.62, 0], [0.55, 0.45], [0.34, 0.95], [0, 1.35]], 18, { at: [cx, 2.2, cz] });
  m.use('lack', '#a8402c').cylinder(0.635, 0.635, 0.14, 18, { at: [cx, 1.98, cz], bevel: 0 });
  m.use('licht', '#ff6a3a', 1, 0.9);
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    m.box(0.12, 0.05, 0.12, { at: [cx + Math.sin(a) * 1.18, 1.71, cz + Math.cos(a) * 1.18], bevel: 0 });
  }
  m.set({ glow: 0 });
  // Aufgeklappte Tore auf Hydraulikstempeln
  for (const s of SIDES) {
    m.use('blech', '#5d615c').box(0.26, 2.0, 2.5, { at: [cx + s * 1.98, 1.55, cz], rot: [0, 0, -s * 0.42], bevel: 0.05 });
    m.use('metall', DARK);
    for (const z of [-0.8, 0, 0.8]) m.box(0.12, 1.8, 0.16, { at: [cx + s * 2.1, 1.62, cz + z], rot: [0, 0, -s * 0.42], bevel: 0.02 });
    m.use('lack', YELLOW).box(0.28, 0.14, 2.5, { at: [cx + s * 2.72, 3.28, cz], rot: [0, 0, -s * 0.42], bevel: 0.02 });
    for (const z of [-1.0, 1.0]) m.use('metall', STEEL).rod([cx + s * 2.25, 0.9, cz + z], [cx + s * 2.42, 2.4, cz + z], 0.08, 7);
  }
  // Leitstand mit Turm
  m.use('beton', LIGHT_CONCRETE, 0.97).box(1.8, 4.0, 1.8, { at: [-2.35, 0.2, -2.2], bevel: 0.08 });
  m.use('beton', CONCRETE).box(2.1, 0.2, 2.1, { at: [-2.35, 3.6, -2.2], bevel: 0.05 });
  windowPane(m, -2.35, 2.75, -1.28, 1.3, 0.44);
  windowPane(m, -2.35, 1.7, -1.28, 0.8, 0.3);
  m.use('beton', LIGHT_CONCRETE).box(1.9, 1.5, 3.3, { at: [-2.45, 0.2, 0.45], bevel: 0.08 });
  m.use('beton', CONCRETE).box(2.05, 0.16, 3.45, { at: [-2.45, 1.7, 0.45], bevel: 0.05 });
  m.use('metall', DARK).box(0.95, 1.15, 0.1, { at: [-2.5, 0.2, 2.1], bevel: 0.03 });
  m.use('blech', '#5d5a52').box(1.3, 0.08, 0.6, { at: [-2.5, 1.4, 2.35], bevel: 0.02 });
  cooler(m, -2.8, 1.86, 1.3, 1.0);
  cooler(m, -2.0, 1.86, 1.3, 1.0);
  cooler(m, -2.4, 1.86, 0.2, 1.0);
  ladder(m, -1.41, -2.5, 0.2, 3.7, 0, 0.14);
  // Treibstofftanks und Leitungen
  for (const x of [0.2, 1.55, 2.9]) {
    m.use('lack', '#8f9189').tube([[0, 0, 0, 0.05, 0.05], [0, 0.12, 0, 0.42, 0.42], [0, 1.0, 0, 0.42, 0.42], [0, 1.12, 0, 0.05, 0.05]], 14, { at: [x + 0.56, 0.72, -2.95], rot: [0, 0, Math.PI / 2] });
    m.use('metall', DARK).box(0.12, 0.35, 0.7, { at: [x - 0.25, 0.2, -2.95], bevel: 0 }).box(0.12, 0.35, 0.7, { at: [x + 0.25, 0.2, -2.95], bevel: 0 });
  }
  pipe(m, [[0.2, 1.2, -2.95], [0.2, 1.35, -2.3], [0.6, 1.35, -1.8]], 0.07);
  pipe(m, [[1.6, 1.2, -2.95], [1.6, 1.35, -2.3], [1.4, 1.35, -1.8]], 0.07, '#a8402c');
  warningStripes(m, 4.4, 3.2);
  sandbags(m, -3.5, 3.3, -1.4, 3.45);
  crate(m, 3.3, 0.2, 2.9, 0.5, 0.3, '#6d7068');
  crate(m, 3.25, 0.2, -1.7, 0.42, -0.2, '#6d7068');
  floodlight(m, 3.5, 3.5, 3.0);
  floodlight(m, -3.5, -3.5, 3.0);
  flag(m, -3.5, 2.6, 0.2, 3.9);

  const top = new Mesh();
  top.use('metall', STEEL).cylinder(0.2, 0.14, 0.6, 12, { at: [0, -0.05, 0] }).box(0.44, 0.34, 0.44, { at: [0, 0.45, 0], bevel: 0.05 });
  top.use('lack', '#a7a599').lathe([[0.03, 0], [0.55, 0.1], [0.95, 0.32], [1.12, 0.52]], 20, { at: [0, 0.75, 0.25], rot: [1.05, 0, 0] }).lathe([[1.12, 0.54], [0.95, 0.35], [0.55, 0.13], [0.03, 0.03]], 20, { at: [0, 0.75, 0.25], rot: [1.05, 0, 0] });
  top.use('metall', DARK).rod([0, 0.75, 0.25], [0, 1.2, 1.05], 0.035, 5).box(0.16, 0.16, 0.16, { at: [0, 1.14, 1.05], bevel: 0.03 });
  const at: P3 = [-2.35, 4.2, -2.2];
  return staged({
    name: 'waffe', parts: [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }],
    surface: surface({
      place: { top: at }, alone: ['top'],
      soot: [{ part: 'body', at: [cx, 1.7, cz], radius: 1.9, strength: 0.55 }],
      decals: [roofBand('body', [-2.45, 1.86, 1.85], [1.9, 0.16]), { part: 'body', at: [-2.35, 3.35, -1.3], normal: [0, 0, 1], up: [0, 1, 0], size: [0.4, 0.4], shape: 'raute', color: 'team' }],
    }),
  });
}

export const BUILDING_SOURCES: Record<string, () => ModelSource> = {
  hq: headquarters, raffinerie: refinery, kaserne: barracks, fabrik: factory, turm: guardTower, luftabwehr: airDefence, flugfeld: airfield, labor: laboratory, waffe: weaponCentre,
};
