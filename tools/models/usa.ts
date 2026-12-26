/**
 * Gebäude der USA: vorgefertigte, kantige Module in Sand mit blauem Licht, Solarflächen, Radarkuppeln und Schutzkörben.
 * Lagen von Toren, Drehkränzen und Mündungen stimmen mit den übrigen Ländern überein, damit das Spiel nichts umrechnen muss.
 */
import { AIRFIELD } from '../../src/data/airfield.ts';
import { cooler, crate, dish, ladder, pipe, radarBar } from './buildings.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { Part as ModelPart } from './glb.ts';
import type { ModelSource } from './model.ts';
import { staged } from './staging.ts';
import type { Decal, Livery, SurfaceSpec } from './surface.ts';

const PANEL = '#b9ab8d';
const LIGHT = '#cfc4a8';
const DEEP = '#8a7d63';
const DARK = '#25292c';
const STEEL = '#6a7074';
const PAD = '#a9a596';
const GLASS = '#0f2833';
const CYAN = '#7fdcff';
const WHITE = '#d9dad2';
const SIDES = [-1, 1] as const;
const FORWARD = [Math.PI / 2, 0, 0] as const;

/** Blau und Rot nur als Kennfarbe, der Anstrich bleibt derselbe. */
export const USA_LIVERIES: [Livery, Livery] = [
  { name: 'oliv', team: '#1f6fd0', camo: ['#a8946d', '#7d6a4b', '#c4b48f'], building: PANEL },
  { name: 'wueste', team: '#b02a1c', camo: ['#a8946d', '#7d6a4b', '#c4b48f'], building: PANEL },
];

const surface = (o: Partial<SurfaceSpec> = {}): SurfaceSpec => ({
  resolution: 1024, style: 'gebaeude', dustHeight: 0.9, dustAmount: 0.6, reach: 0.95, noBottom: ['body'], liveries: USA_LIVERIES, ...o,
});
const usa = (type: string, parts: ModelPart[], o: Partial<SurfaceSpec>): ModelSource => staged({ name: `usa-${type}`, parts, surface: surface(o) }, type, 'usa');
const band = (part: string, at: P3, size: [number, number]): Decal => ({ part, at, normal: [0, 1, 0], up: [0, 0, 1], size, shape: 'streifen', color: 'team' });
const star = (part: string, at: P3, normal: P3, size: number): Decal => ({ part, at, normal, up: normal[1] > 0.7 ? [0, 0, -1] : [0, 1, 0], size: [size, size], shape: 'raute', color: 'team' });

/** Bodenplatte aus Fertigteilen mit Randmarkierung. */
function pad(m: Mesh, size: number): void {
  const n = Math.round(size / 1.9);
  const t = size / n;
  for (let x = 0; x < n; x++) for (let z = 0; z < n; z++) {
    m.use('beton', PAD, 0.93 + ((x * 3 + z * 5) % 4) * 0.03).box(t - 0.03, 0.32, t - 0.03, { at: [-size / 2 + (x + 0.5) * t, -0.12, -size / 2 + (z + 0.5) * t], bevel: 0.03 });
  }
}

/** Kantiges Modul: schräger Sockel, Wände mit abgeschrägten Ecken, Plattenfugen, Dachkante. */
function block(m: Mesh, x: number, z: number, w: number, d: number, h: number, y = 0.2, tone = PANEL): void {
  const c = Math.min(w, d) * 0.12;
  const ring = (o: number): P2[] => {
    const [a, b] = [w / 2 + o, d / 2 + o];
    return [[x - a + c, z - b], [x + a - c, z - b], [x + a, z - b + c], [x + a, z + b - c], [x + a - c, z + b], [x - a + c, z + b], [x - a, z + b - c], [x - a, z - b + c]];
  };
  m.use('beton', DEEP).loft(ring(0.14), y, ring(0.02), y + 0.42, { bevel: 0.03 });
  m.use('blech', tone).loft(ring(0), y + 0.42, ring(-0.05), y + h, { bevel: 0.03 });
  m.use('blech', LIGHT).loft(ring(0.07), y + h, ring(0.0), y + h + 0.14, { bevel: 0.03 });
  // Fugen zwischen den Platten
  m.use('metall', '#6d6350');
  for (const s of SIDES) {
    for (let i = 1; i < Math.round(w / 1.05); i++) m.box(0.03, h - 0.5, 0.03, { at: [x - w / 2 + (i * w) / Math.round(w / 1.05), y + 0.46, z + s * (d / 2 - 0.02)], bevel: 0 });
    for (let i = 1; i < Math.round(d / 1.05); i++) m.box(0.03, h - 0.5, 0.03, { at: [x + s * (w / 2 - 0.02), y + 0.46, z - d / 2 + (i * d) / Math.round(d / 1.05)], bevel: 0 });
  }
}

/** Schmales Fensterband mit kühlem Licht. `turn`: Blickrichtung. */
function lightBand(m: Mesh, x: number, y: number, z: number, w: number, turn = 0, h = 0.24): void {
  const rot: P3 = [0, turn, 0];
  const out = (d: number): P3 => [x + Math.sin(turn) * d, y, z + Math.cos(turn) * d];
  m.use('metall', DARK).box(w + 0.12, h + 0.12, 0.07, { at: [out(0)[0], y - 0.06, out(0)[2]], rot, bevel: 0.02 });
  m.use('licht', CYAN, 1, 0.55).box(w, h, 0.03, { at: out(0.035), rot, bevel: 0 }).set({ glow: 0 });
}

function solar(m: Mesh, x: number, y: number, z: number, columns: number, tilt = 0.5): void {
  m.use('metall', STEEL).rod([x - columns * 0.33, y, z - 0.18], [x - columns * 0.33, y + 0.5, z - 0.18], 0.025, 5).rod([x + columns * 0.33, y, z - 0.18], [x + columns * 0.33, y + 0.5, z - 0.18], 0.025, 5);
  m.group({ at: [x, y + 0.3, z], rot: [tilt, 0, 0] }, () => {
    m.use('metall', '#8d9498').box(columns * 0.7 + 0.06, 0.05, 1.02, { at: [0, 0, 0], bevel: 0.01 });
    for (let i = 0; i < columns; i++) for (const s of SIDES) m.use('glas', '#132a52', 1, 0.03).box(0.64, 0.02, 0.44, { at: [(i - (columns - 1) / 2) * 0.7, 0.05, s * 0.24], bevel: 0 });
    m.set({ glow: 0 });
  });
}

/** Radarkuppel aus Dreiecksfeldern. */
function radome(m: Mesh, x: number, y: number, z: number, r: number): void {
  m.use('metall', STEEL).cylinder(r * 0.8, r * 0.72, 0.18, 18, { at: [x, y, z] });
  const profile: P2[] = Array.from({ length: 9 }, (_, i) => {
    const a = -0.75 + (i / 8) * (Math.PI / 2 + 0.75);
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  m.use('lack', WHITE).lathe(profile, 18, { at: [x, y + 0.1 + r * 0.72, z] });
  m.use('metall', '#a9aca6');
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    for (let i = 1; i < profile.length; i++) {
      const [p, q] = [profile[i - 1]!, profile[i]!];
      const cy = y + 0.1 + r * 0.72;
      m.rod([x + Math.sin(a) * p[0], cy + p[1], z + Math.cos(a) * p[0]], [x + Math.sin(a) * q[0], cy + q[1], z + Math.cos(a) * q[0]], 0.016, 3);
    }
  }
}

/** Schutzkörbe aus Drahtgitter, mit Erde gefüllt. */
function bastion(m: Mesh, x0: number, z0: number, x1: number, z1: number, rows = 1): void {
  m.set({ late: true });
  const length = Math.hypot(x1 - x0, z1 - z0);
  const turn = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2;
  const n = Math.max(1, Math.round(length / 0.62));
  for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const at: P3 = [x0 + (x1 - x0) * t, 0.2 + r * 0.6, z0 + (z1 - z0) * t];
    m.use('stoff', '#a08c62', 0.9 + ((i * 5 + r) % 3) * 0.06).box(length / n - 0.02, 0.6, 0.52, { at, rot: [0, turn, 0], bevel: 0.05 });
    m.use('erde', '#8a6e48').box(length / n - 0.1, 0.06, 0.42, { at: [at[0], at[1] + 0.58, at[2]], rot: [0, turn, 0], bevel: 0.03 });
  }
  m.set({ late: false });
}

function mast(m: Mesh, x: number, z: number, h: number, y = 0.2): void {
  m.set({ late: true });
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    m.use('metall', STEEL).rod([x + Math.sin(a) * 0.16, y, z + Math.cos(a) * 0.16], [x + Math.sin(a) * 0.05, y + h, z + Math.cos(a) * 0.05], 0.018, 4);
  }
  for (let i = 1; i < h / 0.4; i++) m.rod([x - 0.1, y + i * 0.4, z], [x + 0.1, y + i * 0.4 + 0.18, z], 0.01, 3);
  m.use('lack', WHITE).box(0.1, 0.42, 0.05, { at: [x + 0.12, y + h - 0.6, z + 0.04], bevel: 0.01 }).box(0.1, 0.42, 0.05, { at: [x - 0.12, y + h - 0.6, z + 0.04], bevel: 0.01 });
  m.use('licht', '#ff4030', 1, 1.2).box(0.07, 0.07, 0.07, { at: [x, y + h, z], bevel: 0 }).set({ glow: 0 });
  m.set({ late: false });
}

function flagPole(m: Mesh, x: number, z: number, top: number): void {
  m.set({ late: true });
  m.use('metall', '#a9adad').cylinder(0.05, 0.03, top - 0.2, 7, { at: [x, 0.2, z] });
  m.use('stoff', 'T').box(0.95, 0.56, 0.025, { at: [x + 0.5, top - 0.68, z], rot: [0, 0.12, 0], bevel: 0 });
  m.use('stoff', WHITE).box(0.95, 0.07, 0.03, { at: [x + 0.5, top - 0.44, z], rot: [0, 0.12, 0], bevel: 0 });
  m.set({ late: false });
}

/** Sektionaltor mit Lichtleiste. */
function gate(m: Mesh, x: number, z: number, w: number, h: number, open = 0): void {
  m.use('metall', DARK).box(w + 0.3, h + 0.2, 0.16, { at: [x, 0.2, z], bevel: 0.03 });
  m.use('metall', '#0d0f10').box(w, h, 0.05, { at: [x, 0.2, z + 0.07], bevel: 0 });
  const rows = 5;
  for (let i = Math.round(rows * open); i < rows; i++) m.use('blech', '#7d8587').box(w - 0.04, h / rows - 0.03, 0.06, { at: [x, 0.21 + (i * h) / rows, z + 0.1], bevel: 0.015 });
  m.use('licht', CYAN, 1, 0.9).box(w * 0.8, 0.05, 0.04, { at: [x, h + 0.3, z + 0.1], bevel: 0 }).set({ glow: 0 });
}

/* ---------- Gebäude ---------- */

function command(): ModelSource {
  const m = new Mesh();
  pad(m, 7.7);
  block(m, -0.4, -0.9, 5.8, 4.7, 2.3);
  block(m, -1.1, -1.1, 3.5, 3.1, 1.55, 2.64, LIGHT);
  lightBand(m, -1.1, 3.45, 0.42, 2.7, 0, 0.42);
  for (const s of SIDES) lightBand(m, -1.1 + s * 1.72, 3.45, -1.1, 2.1, (s * Math.PI) / 2, 0.42);
  lightBand(m, -2.2, 1.55, 1.46, 1.4);
  lightBand(m, 1.55, 1.55, 1.46, 1.1);
  gate(m, -0.35, 1.44, 1.4, 1.65);
  m.use('blech', LIGHT).box(2.2, 0.12, 1.1, { at: [-0.35, 2.1, 1.9], rot: [0.09, 0, 0], bevel: 0.03 });
  for (const s of SIDES) m.use('metall', STEEL).rod([-0.35 + s * 0.95, 0.2, 2.35], [-0.35 + s * 0.95, 2.05, 2.35], 0.045, 6);
  // Dach: Radarkuppeln, Klimageräte, Schüsseln
  radome(m, -1.75, 4.32, -1.7, 0.66);
  cooler(m, -0.3, 4.32, -0.5, 0.95);
  cooler(m, -0.3, 4.32, -1.35, 0.95);
  m.use('metall', STEEL).cylinder(0.05, 0.04, 0.4, 7, { at: [-2.4, 4.32, -0.2] });
  dish(m, { at: [-2.4, 4.8, -0.2], rot: [0.8, 0.5, 0] });
  // Anbau trägt das drehende Radar
  m.use('blech', PANEL, 0.96).cylinder(0.85, 0.72, 1.5, 8, { at: [1.4, 2.6, -1.6], bevel: 0.04 });
  m.use('metall', STEEL).cylinder(0.6, 0.55, 0.12, 16, { at: [1.4, 4.1, -1.6] });
  solar(m, 1.55, 2.7, 0.3, 2, 0.45);
  block(m, 3.05, 0.9, 1.3, 2.4, 1.25, 0.2, LIGHT);
  cooler(m, 3.05, 1.6, 0.4, 0.8);
  lightBand(m, 3.05, 0.95, 2.13, 0.7);
  bastion(m, -3.6, 3.45, -1.7, 3.45);
  bastion(m, 1.2, 3.45, 3.5, 3.45);
  bastion(m, -3.55, 2.8, -3.55, 1.6);
  mast(m, -3.4, -3.3, 4.8);
  flagPole(m, 2.2, 2.85, 4.4);
  crate(m, -2.6, 0.2, 2.5, 0.42, 0.2, '#8a7a55');
  crate(m, -2.05, 0.2, 2.65, 0.34, -0.3, '#8a7a55');

  const top = new Mesh();
  top.use('metall', STEEL).cylinder(0.2, 0.15, 0.5, 12, { at: [0, 0, 0] }).box(0.5, 0.3, 0.4, { at: [0, 0.45, -0.1], bevel: 0.05 });
  top.use('lack', WHITE).box(2.5, 1.25, 0.14, { at: [0, 0.4, 0.2], rot: [-0.2, 0, 0], bevel: 0.05 });
  for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) top.use('metall', '#8f979b').box(0.34, 0.3, 0.03, { at: [-0.98 + i * 0.39, 0.5 + r * 0.36, 0.3 - r * 0.072], rot: [-0.2, 0, 0], bevel: 0.01 });
  const at: P3 = [1.4, 4.2, -1.6];
  return usa('hq', [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }], {
    place: { top: at }, alone: ['top'],
    decals: [band('body', [-1.1, 4.34, 0.2], [3.0, 0.2]), star('body', [-0.4, 2.55, 1.0], [0, 1, 0], 0.7), star('body', [2.05, 1.2, 1.5], [0, 0, 1], 0.5)],
  });
}

function reactor(): ModelSource {
  const m = new Mesh();
  pad(m, 5.7);
  // Zwei Reaktorkuppeln mit Kühlrippen, davor die Turbinenhalle
  for (const s of SIDES) {
    const x = s * 1.35;
    m.use('beton', LIGHT).cylinder(1.18, 1.12, 2.5, 24, { at: [x, 0.2, -0.95], bevel: 0.05 });
    m.use('blech', WHITE).lathe([[1.14, 0], [1.02, 0.42], [0.76, 0.76], [0.4, 0.96], [0.32, 0.98]], 24, { at: [x, 2.7, -0.95] });
    m.use('metall', STEEL).cylinder(0.36, 0.42, 0.9, 16, { at: [x, 3.6, -0.95] }).cylinder(0.46, 0.46, 0.08, 16, { at: [x, 4.42, -0.95], bevel: 0.02 });
    m.use('metall', '#0c0d0d').cylinder(0.36, 0.36, 0.02, 16, { at: [x, 4.5, -0.95], bevel: 0 });
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      m.use('blech', DEEP).box(0.07, 2.2, 0.16, { at: [x + Math.sin(a) * 1.2, 0.3, -0.95 + Math.cos(a) * 1.2], rot: [0, a, 0], bevel: 0.01 });
    }
    m.use('licht', CYAN, 1, 0.9).lathe([[1.17, 0], [1.19, 0.03], [1.17, 0.06]], 24, { at: [x, 2.62, -0.95] }).set({ glow: 0 });
  }
  block(m, -0.3, 1.25, 4.0, 1.35, 1.35);
  lightBand(m, -1.35, 1.0, 1.94, 1.1);
  gate(m, 0.45, 1.93, 0.95, 1.05);
  cooler(m, -1.6, 1.72, 1.2, 0.85);
  cooler(m, -0.7, 1.72, 1.2, 0.85);
  solar(m, 0.75, 1.68, 1.15, 2, 0.4);
  pipe(m, [[-0.2, 1.4, -0.95], [0.2, 1.4, -0.95]], 0.14, '#9aa0a2');
  pipe(m, [[0, 1.4, -0.95], [0, 1.4, 0.6]], 0.12, '#9aa0a2');
  // Umspannwerk
  for (const z of [0.4, 1.3]) {
    m.use('blech', '#7f8a8c').box(0.6, 0.8, 0.62, { at: [2.4, 0.2, z], bevel: 0.04 });
    for (const dx of [-0.16, 0.16]) for (let i = 0; i < 3; i++) m.use('beton', '#6b4a3a').cylinder(0.065 - i * 0.008, 0.065 - i * 0.008, 0.06, 8, { at: [2.4 + dx, 1.0 + i * 0.09, z], bevel: 0 });
  }
  m.use('licht', '#ffcf5a', 1, 1).box(0.02, 0.1, 0.16, { at: [2.71, 0.7, 0.4], bevel: 0 }).set({ glow: 0 });
  bastion(m, -2.6, 2.6, -1.0, 2.6);
  mast(m, -2.6, -2.6, 3.4);
  flagPole(m, 2.55, 2.5, 3.3);
  return usa('kraftwerk', [{ name: 'body', mesh: m }], {
    decals: [band('body', [-0.3, 1.72, 1.78], [3.6, 0.14]), star('body', [-2.0, 0.9, 1.95], [0, 0, 1], 0.36)],
    soot: SIDES.map((s) => ({ part: 'body', at: [s * 1.35, 4.5, -0.95] as P3, radius: 0.5, strength: 0.5 })),
  });
}

function refinery(): ModelSource {
  const m = new Mesh();
  pad(m, 7.7);
  block(m, -1.85, -1.5, 3.5, 3.6, 2.4);
  lightBand(m, -2.3, 1.7, 0.31, 1.7);
  gate(m, -0.7, 0.3, 0.8, 1.5);
  cooler(m, -2.7, 2.72, -1.2, 1.05);
  cooler(m, -1.7, 2.72, -1.2, 1.05);
  solar(m, -1.6, 2.72, -2.4, 3, 0.45);
  // Abgasreinigung mit schlankem Kamin
  m.use('blech', WHITE).cylinder(0.36, 0.3, 5.6, 18, { at: [-3, 0.2, -2.85], bevel: 0.03 });
  for (const y of [1.6, 3.2, 4.8]) m.use('lack', 'T').cylinder(0.37 - y * 0.008, 0.37 - y * 0.008, 0.16, 18, { at: [-3, y, -2.85], bevel: 0 });
  // Zwei Säulen im Stahlgerüst
  for (const [x, r, h] of [[0.7, 0.5, 4.4], [1.75, 0.38, 3.6]] as const) {
    m.use('metall', '#b6babb').cylinder(r, r, h, 20, { at: [x, 0.2, -2.6] }).lathe([[r, 0], [r * 0.72, r * 0.42], [0, r * 0.6]], 20, { at: [x, 0.2 + h, -2.6] });
    for (let i = 1; i < 5; i++) m.use('metall', STEEL).cylinder(r + 0.03, r + 0.03, 0.05, 20, { at: [x, 0.2 + (i * h) / 5, -2.6], bevel: 0 });
  }
  for (const x of [-0.05, 2.35]) for (const z of [-3.35, -1.85]) m.use('metall', '#7e868a').rod([x, 0.2, z], [x, 4.3, z], 0.05, 5);
  for (const y of [1.6, 3.0, 4.3]) {
    for (const z of [-3.35, -1.85]) m.rod([-0.05, y, z], [2.35, y, z], 0.035, 5);
    m.box(2.4, 0.04, 0.5, { at: [1.15, y, -1.75], bevel: 0 });
  }
  // Weiße Tanks
  for (const [x, z] of [[2.9, -0.55], [1.55, -0.2]] as const) {
    m.use('lack', WHITE).cylinder(0.72, 0.72, 1.7, 24, { at: [x, 0.2, z], bevel: 0.04 }).lathe([[0.72, 0], [0.4, 0.14], [0, 0.18]], 24, { at: [x, 1.9, z] });
    m.use('lack', 'T').cylinder(0.727, 0.727, 0.12, 24, { at: [x, 1.45, z], bevel: 0 });
  }
  pipe(m, [[-0.1, 2.0, -1.5], [0.7, 2.0, -1.5], [0.7, 2.0, -2.1]], 0.1, '#aeb3b4');
  pipe(m, [[1.75, 2.9, -2.2], [1.75, 2.9, -1.2], [2.9, 2.9, -1.2], [2.9, 2.0, -0.6]], 0.08, '#aeb3b4');
  pipe(m, [[1.55, 0.6, 0.5], [1.55, 0.6, 1.0], [0.6, 0.6, 1.4]], 0.08, '#aeb3b4');
  // Überdachte Entladestation
  m.use('beton', PAD).box(3.7, 0.36, 2.0, { at: [-0.1, 0.18, 2.55], top: [0.96, 0.86], bevel: 0.05 });
  m.use('metall', DARK).box(1.9, 0.7, 1.3, { at: [-0.1, 0.45, 2.55], top: [1.25, 1.2], bevel: 0.03 });
  m.use('erde', '#5c4032').box(2.0, 0.14, 1.3, { at: [-0.1, 1.04, 2.55], top: [0.7, 0.7], bevel: 0.03 });
  for (const s of SIDES) m.use('blech', PANEL).box(0.26, 2.3, 0.3, { at: [-0.1 + s * 1.8, 0.2, 3.3], bevel: 0.04 }).box(0.26, 2.3, 0.3, { at: [-0.1 + s * 1.8, 0.2, 1.75], bevel: 0.04 });
  m.use('blech', LIGHT).box(4.1, 0.16, 0.42, { at: [-0.1, 2.46, 3.3], bevel: 0.04 }).box(4.1, 0.16, 0.42, { at: [-0.1, 2.46, 1.75], bevel: 0.04 });
  m.use('licht', CYAN, 1, 0.9).box(3.2, 0.05, 0.05, { at: [-0.1, 2.42, 3.53], bevel: 0 }).set({ glow: 0 });
  bastion(m, -3.55, 3.4, -3.55, 1.6);
  mast(m, 3.5, -3.5, 4.6);
  flagPole(m, 3.45, 2.6, 3.7);
  return usa('raffinerie', [{ name: 'body', mesh: m }], {
    decals: [band('body', [-1.85, 2.76, 0.05], [3.2, 0.18]), star('body', [-1.85, 2.76, -0.45], [0, 1, 0], 0.5)],
    soot: [{ part: 'body', at: [-3, 5.8, -2.85], radius: 0.5, strength: 0.8 }],
  });
}

function barracks(): ModelSource {
  const m = new Mesh();
  pad(m, 5.7);
  // Drei gekoppelte Unterkunftsmodule, eins quer obenauf
  for (const [i, x] of [-1.62, 0, 1.62].entries()) {
    block(m, x, -1.05, 1.52, 3.3, 1.6, 0.2, i === 1 ? LIGHT : PANEL);
    if (i !== 1) lightBand(m, x, 1.15, 0.61, 0.8);
  }
  block(m, 0, -1.4, 4.3, 1.7, 1.1, 1.94, PANEL);
  lightBand(m, -1.0, 2.55, -0.54, 1.3);
  lightBand(m, 1.0, 2.55, -0.54, 1.3);
  // Schleuse
  block(m, 0, 0.85, 1.7, 0.9, 1.5, 0.2, LIGHT);
  gate(m, 0, 1.29, 0.95, 1.25);
  m.use('blech', LIGHT).box(2.0, 0.1, 0.8, { at: [0, 1.75, 1.55], rot: [0.12, 0, 0], bevel: 0.03 });
  for (const s of SIDES) cooler(m, s * 1.6, 1.94, 0.1, 0.8);
  solar(m, -0.9, 3.18, -1.45, 2, 0.4);
  solar(m, 0.9, 3.18, -1.45, 2, 0.4);
  ladder(m, 2.44, -1.0, 0.2, 2.0, 0.1, 0);
  // Ausbildungsplatz: Hindernis, Waffenständer, Sonnensegel
  bastion(m, -2.6, 2.55, -1.0, 2.55);
  bastion(m, 1.0, 2.55, 2.6, 2.55);
  for (const [x, z] of [[-2.5, 1.9], [-1.2, 1.9], [-2.5, 1.0], [-1.2, 1.0]] as const) m.use('metall', STEEL).rod([x, 0.2, z], [x, 1.5 - (z < 1.5 ? 0.25 : 0), z], 0.03, 5);
  m.use('stoff', '#b8a67c').box(1.5, 0.04, 1.15, { at: [-1.85, 1.38, 1.45], rot: [-0.26, 0, 0], bevel: 0.01 });
  crate(m, -1.85, 0.2, 1.5, 0.42, 0.1, '#8a7a55');
  for (let i = 0; i < 3; i++) m.use('metall', DARK).box(0.05, 0.62, 0.05, { at: [1.5 + i * 0.2, 0.2, 1.6], rot: [0.18, 0, 0], bevel: 0 });
  m.use('metall', STEEL).rod([1.4, 0.65, 1.62], [2.0, 0.65, 1.62], 0.025, 5);
  mast(m, 2.55, -2.6, 3.8);
  flagPole(m, 2.3, 0.85, 4.1);
  return usa('kaserne', [{ name: 'body', mesh: m }], {
    decals: [band('body', [0, 3.2, -0.66], [4.0, 0.14]), star('body', [0, 1.72, 1.36], [0, 0, 1], 0.3), star('body', [0, 1.98, 0.1], [0, 1, 0], 0.6)],
  });
}

function factory(): ModelSource {
  const m = new Mesh();
  pad(m, 7.7);
  const [w, d, z, h] = [6.9, 5.3, -0.95, 2.7];
  // Halle aus gebogenen Rahmen, das Tor bleibt offen
  const bays = 5;
  const outline: P2[] = [[-w / 2, 0], [-w / 2, h * 0.72], [-w / 2 + 0.75, h], [-0.9, h + 0.75], [0.9, h + 0.75], [w / 2 - 0.75, h], [w / 2, h * 0.72], [w / 2, 0]];
  for (let i = 0; i < bays; i++) {
    const zc = z - d / 2 + ((i + 0.5) * d) / bays;
    for (let k = 1; k < outline.length; k++) {
      const [p, q] = [outline[k - 1]!, outline[k]!];
      const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const angle = Math.atan2(q[1] - p[1], q[0] - p[0]);
      m.use('blech', k === 4 && i % 2 ? '#a9bcc2' : i % 2 ? PANEL : LIGHT, 0.98).box(length + 0.02, 0.1, d / bays - 0.05, { at: [(p[0] + q[0]) / 2, 0.15 + (p[1] + q[1]) / 2, zc], rot: [0, 0, angle], bevel: 0.015 });
    }
  }
  for (let i = 0; i <= bays; i++) {
    const zc = z - d / 2 + (i * d) / bays;
    for (let k = 1; k < outline.length; k++) m.use('metall', STEEL).rod([outline[k - 1]![0], 0.24 + outline[k - 1]![1], zc], [outline[k]![0], 0.24 + outline[k]![1], zc], 0.085, 6);
  }
  // Rückwand und Torwangen
  m.use('blech', PANEL, 0.95).loft([[-w / 2, z - d / 2 - 0.04], [w / 2, z - d / 2 - 0.04], [w / 2, z - d / 2 + 0.06], [-w / 2, z - d / 2 + 0.06]], 0.2, [[-w / 2 + 0.6, z - d / 2 - 0.04], [w / 2 - 0.6, z - d / 2 - 0.04], [w / 2 - 0.6, z - d / 2 + 0.06], [-w / 2 + 0.6, z - d / 2 + 0.06]], h + 0.3, { bevel: 0 });
  const front = z + d / 2;
  for (const s of SIDES) {
    block(m, s * 2.85, front + 0.05, 1.3, 0.75, 2.2, 0.2, LIGHT);
    lightBand(m, s * 2.85, 1.45, front + 0.44, 0.7);
    m.use('licht', '#ffb04a', 1, 1).cylinder(0.08, 0.07, 0.14, 9, { at: [s * 2.85, 2.56, front + 0.1] }).set({ glow: 0 });
  }
  m.use('blech', LIGHT).box(5.0, 0.62, 0.4, { at: [0, 2.55, front + 0.05], bevel: 0.05 });
  m.use('licht', CYAN, 1, 0.9).box(4.2, 0.06, 0.05, { at: [0, 2.6, front + 0.27], bevel: 0 }).set({ glow: 0 });
  // Halleninneres: Hebebühne, Roboterarme, Laufkran
  m.use('metall', '#33383b').box(3.3, 0.12, 3.6, { at: [0, 0.2, z], bevel: 0.03 });
  for (const s of SIDES) {
    m.use('lack', '#d08a2e').cylinder(0.24, 0.2, 0.5, 12, { at: [s * 2.3, 0.2, z] });
    m.rod([s * 2.3, 0.7, z], [s * 1.9, 1.7, z + 0.3], 0.1, 7).rod([s * 1.9, 1.7, z + 0.3], [s * 1.1, 1.45, z + 0.5], 0.075, 7);
    m.use('metall', DARK).box(0.16, 0.16, 0.24, { at: [s * 1.05, 1.32, z + 0.52], bevel: 0.02 });
  }
  m.use('metall', '#d08a2e').box(6.2, 0.2, 0.26, { at: [0, 2.55, z - 0.6], bevel: 0.03 });
  // Dach: Lüfter, Solar, Schornstein der Lackiererei
  for (const x of [-0.45, 0.45]) for (const dz of [-1.6, 0.0, 1.6]) if (x < 0 || dz) cooler(m, x, h + 0.96, z + dz, 0.75);
  solar(m, -2.2, h + 0.45, z - 1.2, 2, 0.1);
  solar(m, 2.2, h + 0.45, z + 0.9, 2, 0.1);
  bastion(m, -3.6, 3.4, -2.6, 3.4);
  bastion(m, 2.6, 3.4, 3.6, 3.4);
  for (let i = 0; i < 9; i++) m.use('lack', i % 2 ? DARK : '#d9b23c').box(0.42, 0.02, 0.18, { at: [-1.68 + i * 0.42, 0.2, 3.3], bevel: 0 });
  mast(m, 3.6, -3.6, 4.4);
  flagPole(m, 3.35, 2.5, 3.8);
  crate(m, -3.2, 0.2, 2.6, 0.46, 0.2, '#8a7a55');
  return usa('fabrik', [{ name: 'body', mesh: m }], {
    decals: [band('body', [0, 3.18, front + 0.05], [4.6, 0.2]), star('body', [0, 2.86, front + 0.27], [0, 0, 1], 0.42)],
  });
}

function tower(): ModelSource {
  const m = new Mesh();
  pad(m, 3.7);
  m.use('beton', DEEP).loft([[-1.5, -1.1], [-1.1, -1.5], [1.1, -1.5], [1.5, -1.1], [1.5, 1.1], [1.1, 1.5], [-1.1, 1.5], [-1.5, 1.1]], 0.2, [[-1.3, -0.95], [-0.95, -1.3], [0.95, -1.3], [1.3, -0.95], [1.3, 0.95], [0.95, 1.3], [-0.95, 1.3], [-1.3, 0.95]], 0.75, { bevel: 0.05 });
  m.use('blech', PANEL).loft([[-1.24, -0.9], [-0.9, -1.24], [0.9, -1.24], [1.24, -0.9], [1.24, 0.9], [0.9, 1.24], [-0.9, 1.24], [-1.24, 0.9]], 0.75, [[-0.95, -0.68], [-0.68, -0.95], [0.68, -0.95], [0.95, -0.68], [0.95, 0.68], [0.68, 0.95], [-0.68, 0.95], [-0.95, 0.68]], 2.62, { bevel: 0.05 });
  m.use('blech', LIGHT).cylinder(1.2, 1.28, 0.26, 8, { at: [0, 2.62, 0], bevel: 0.04 });
  m.use('metall', DARK).cylinder(0.95, 0.9, 0.16, 24, { at: [0, 2.92, 0] });
  for (const [x, z, a] of [[0, 1.13, 0], [1.13, 0, Math.PI / 2], [-1.13, 0, -Math.PI / 2]] as const) lightBand(m, x, 1.75, z, 0.8, a, 0.16);
  m.use('metall', STEEL).box(0.62, 1.05, 0.1, { at: [0, 0.2, 1.42], rot: [-0.2, 0, 0], bevel: 0.03 });
  ladder(m, -0.8, -1.32, 0.2, 2.7, 0.2, 0);
  bastion(m, -1.6, 1.62, -0.55, 1.62);
  bastion(m, 0.55, 1.62, 1.6, 1.62);
  m.use('blech', '#7f8a8c').box(0.5, 0.7, 0.42, { at: [1.6, 0.2, -0.6], bevel: 0.04 });

  const top = new Mesh();
  top.use('metall', STEEL).cylinder(0.94, 0.88, 0.14, 24, { at: [0, -0.02, 0] });
  // Flacher, facettierter Turm mit Optronik
  top.use('blech', PANEL).loft([[-0.7, -1.25], [0.7, -1.25], [1.12, -0.6], [1.12, 0.3], [0.55, 0.85], [-0.55, 0.85], [-1.12, 0.3], [-1.12, -0.6]], 0.12, [[-0.5, -1.05], [0.5, -1.05], [0.75, -0.5], [0.7, 0.05], [0.36, 0.36], [-0.36, 0.36], [-0.7, 0.05], [-0.75, -0.5]], 1.02, { bevel: 0.05 });
  top.use('blech', DEEP).box(0.9, 0.6, 0.4, { at: [0, 0.34, 0.6], bevel: 0.07 });
  for (const s of SIDES) {
    top.use('blech', LIGHT).box(0.28, 0.42, 0.85, { at: [s * 1.12, 0.24, -0.5], bevel: 0.05 });
    top.use('licht', CYAN, 1, 0.8).box(0.02, 0.05, 0.5, { at: [s * 1.265, 0.42, -0.5], bevel: 0 }).set({ glow: 0 });
  }
  top.use('metall', DARK).cylinder(0.2, 0.18, 0.2, 12, { at: [0.36, 1.0, -0.2] }).box(0.4, 0.3, 0.32, { at: [0.36, 1.18, -0.16], bevel: 0.05 });
  top.use('glas', '#2a7f9c', 1, 0.35).box(0.26, 0.15, 0.03, { at: [0.36, 1.27, 0.01], bevel: 0 }).set({ glow: 0 });
  const at: P3 = [0, 3.1, 0];
  const gun = (s: 1 | -1): Mesh => {
    const g = new Mesh();
    const x = s * 0.32;
    g.use('blech', DEEP).box(0.36, 0.4, 0.46, { at: [x, -0.2, 0.14], bevel: 0.07 });
    g.use('metall', DARK).box(0.2, 0.22, 0.7, { at: [x, -0.11, 0.7], bevel: 0.04 }).cylinder(0.062, 0.056, 1.15, 12, { at: [x, 0, 1.0], rot: FORWARD });
    g.use('metall', STEEL).cylinder(0.09, 0.09, 0.4, 12, { at: [x, 0, 1.2], rot: FORWARD });
    g.use('metall', DARK).box(0.2, 0.13, 0.26, { at: [x, -0.065, 2.12], bevel: 0.03 });
    g.use('metall', '#0a0a0a').cylinder(0.045, 0.045, 0.012, 10, { at: [x, 0, 2.252], rot: FORWARD, bevel: 0 });
    return g;
  };
  const gunAt: P3 = [0, 0.68, 0.62];
  const gunWorld: P3 = [0, 3.78, 0.62];
  return usa('turm', [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }, { name: 'gun', mesh: gun(1), at: gunAt }, { name: 'gun2', mesh: gun(-1), at: gunAt }, { name: 'radar', mesh: radarBar(0.9), at: [-0.3, 1.04, -0.6] }], {
    place: { top: at, gun: gunWorld, gun2: gunWorld, radar: [-0.3, 4.14, -0.6] }, alone: ['gun', 'gun2', 'radar'],
    soot: SIDES.map((s) => ({ part: s > 0 ? 'gun' : 'gun2', at: [s * 0.32, 3.78, 2.8] as P3, radius: 0.55, strength: 0.9 })),
    decals: [band('top', [0, 4.12, -0.78], [1.0, 0.14]), star('body', [0, 2.3, 1.06], [0, 0.2, 1], 0.34)],
  });
}

function laboratory(): ModelSource {
  const m = new Mesh();
  pad(m, 5.7);
  block(m, 0, -0.35, 4.7, 4.3, 1.45);
  lightBand(m, -0.8, 1.0, 1.81, 2.3, 0, 0.36);
  for (const s of SIDES) lightBand(m, s * 2.36, 1.0, -0.6, 2.2, (s * Math.PI) / 2, 0.36);
  gate(m, 1.45, 1.8, 0.9, 1.15);
  // Große Messkuppel und Ring aus Beschleunigerröhren
  radome(m, -0.6, 1.82, -0.5, 1.35);
  const ring: P3[] = Array.from({ length: 13 }, (_, i) => [-0.6 + Math.sin((i / 12) * 6.283) * 1.72, 2.02, -0.5 + Math.cos((i / 12) * 6.283) * 1.72]);
  pipe(m, ring, 0.09, '#9aa5a9');
  m.use('blech', LIGHT).box(1.4, 3.5, 1.4, { at: [1.6, 0.2, -1.6], top: [0.86, 0.86], bevel: 0.07 });
  m.use('metall', STEEL).cylinder(0.62, 0.62, 0.14, 8, { at: [1.6, 3.7, -1.6], bevel: 0.02 });
  for (const y of [1.9, 2.6, 3.2]) lightBand(m, 1.6, y, -0.92 - (y - 1.9) * 0.03, 0.7, 0, 0.16);
  cooler(m, 1.65, 1.82, 0.35, 0.85);
  cooler(m, 1.65, 1.82, 1.15, 0.85);
  solar(m, -1.6, 0.25, 2.45, 2, 0.6);
  // Kühlmitteltanks
  for (const x of [-2.55, -2.1]) m.use('lack', WHITE).cylinder(0.19, 0.19, 1.1, 14, { at: [x, 0.2, -2.6], bevel: 0.03 }).lathe([[0.19, 0], [0.12, 0.08], [0, 0.11]], 14, { at: [x, 1.3, -2.6] });
  bastion(m, 0.4, 2.6, 2.6, 2.6);
  mast(m, 2.6, 0.4, 3.6);
  flagPole(m, 2.55, 1.7, 3.5);
  const top = new Mesh();
  top.use('metall', STEEL).cylinder(0.16, 0.1, 0.5, 12, { at: [0, -0.05, 0] }).box(0.34, 0.28, 0.34, { at: [0, 0.38, 0], bevel: 0.05 });
  top.use('lack', WHITE).box(1.9, 0.85, 0.12, { at: [0, 0.42, 0.2], rot: [-0.25, 0, 0], bevel: 0.05 });
  for (let i = 0; i < 5; i++) top.use('metall', '#8f979b').box(0.3, 0.68, 0.03, { at: [-0.72 + i * 0.36, 0.5, 0.26], rot: [-0.25, 0, 0], bevel: 0.01 });
  const at: P3 = [1.6, 3.85, -1.6];
  return usa('labor', [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }], {
    place: { top: at }, alone: ['top'], decals: [band('body', [0, 1.81, 1.62], [4.2, 0.16]), star('body', [1.6, 1.5, -0.88], [0, 0, 1], 0.34)],
  });
}

function weaponCentre(): ModelSource {
  const m = new Mesh();
  pad(m, 7.7);
  const [cx, cz] = [0.95, 0.35];
  const ring = (r: number, n = 6): P2[] => Array.from({ length: n }, (_, i) => {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    return [cx - Math.sin(a) * r, cz + Math.cos(a) * r];
  });
  // Sechseckiger Bunker mit Segmentklappen, die wie Blütenblätter offen stehen
  m.use('beton', DEEP).loft(ring(2.75), 0.2, ring(2.45), 0.75, { bevel: 0.05 });
  m.use('blech', PANEL).loft(ring(2.4), 0.75, ring(1.95), 1.62, { bevel: 0.06 });
  m.use('metall', '#0b0c0d').cylinder(1.45, 1.45, 0.03, 30, { at: [cx, 1.64, cz], bevel: 0 });
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    m.use('blech', LIGHT).box(1.35, 1.25, 0.14, { at: [cx + Math.sin(a) * 1.72, 1.6, cz + Math.cos(a) * 1.72], rot: [0.55, a, 0], top: [0.55, 1], bevel: 0.04 });
    m.use('metall', STEEL).rod([cx + Math.sin(a) * 2.2, 1.1, cz + Math.cos(a) * 2.2], [cx + Math.sin(a) * 2.15, 2.1, cz + Math.cos(a) * 2.15], 0.06, 6);
    m.use('licht', CYAN, 1, 1).box(0.5, 0.05, 0.05, { at: [cx + Math.sin(a) * 1.4, 1.68, cz + Math.cos(a) * 1.4], rot: [0, a, 0], bevel: 0 }).set({ glow: 0 });
  }
  m.use('lack', WHITE).cylinder(0.56, 0.56, 0.75, 20, { at: [cx, 1.66, cz], bevel: 0.02 }).lathe([[0.56, 0], [0.5, 0.5], [0.3, 1.05], [0, 1.45]], 20, { at: [cx, 2.41, cz] });
  m.use('lack', 'T').cylinder(0.57, 0.57, 0.16, 20, { at: [cx, 2.1, cz], bevel: 0 });
  // Leitstand
  block(m, -2.35, -2.2, 1.9, 1.9, 3.6, 0.2, LIGHT);
  for (const y of [2.2, 3.0]) lightBand(m, -2.35, y, -1.26, 1.2, 0, 0.3);
  block(m, -2.45, 0.6, 1.9, 3.1, 1.45);
  gate(m, -2.45, 2.14, 0.9, 1.15);
  cooler(m, -2.8, 1.82, 1.2, 0.9);
  cooler(m, -2.05, 1.82, 1.2, 0.9);
  radome(m, -2.45, 1.82, -0.1, 0.55);
  ladder(m, -1.36, -2.5, 0.2, 3.7, 0, 0.14);
  for (const x of [0.3, 1.6, 2.9]) m.use('lack', WHITE).tube([[0, 0, 0, 0.05, 0.05], [0, 0.12, 0, 0.42, 0.42], [0, 1.0, 0, 0.42, 0.42], [0, 1.12, 0, 0.05, 0.05]], 16, { at: [x + 0.56, 0.72, -2.95], rot: [0, 0, Math.PI / 2] });
  pipe(m, [[0.3, 1.15, -2.95], [0.3, 1.3, -2.4], [0.7, 1.3, -1.9]], 0.08, '#aeb3b4');
  pipe(m, [[2.9, 1.15, -2.95], [2.9, 1.3, -2.4], [2.1, 1.3, -1.7]], 0.08, '#aeb3b4');
  bastion(m, -0.8, 3.5, 3.5, 3.5);
  bastion(m, 3.55, 3.2, 3.55, -1.4);
  mast(m, -3.5, 3.4, 4.0);
  flagPole(m, -1.2, 2.9, 4.0);
  const top = new Mesh();
  top.use('metall', STEEL).cylinder(0.22, 0.16, 0.6, 12, { at: [0, -0.05, 0] }).box(0.5, 0.36, 0.44, { at: [0, 0.48, 0], bevel: 0.05 });
  top.use('lack', WHITE).box(2.1, 1.3, 0.16, { at: [0, 0.6, 0.25], rot: [-0.35, 0, 0], bevel: 0.05 });
  for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) top.use('metall', '#8f979b').box(0.34, 0.32, 0.03, { at: [-0.76 + i * 0.38, 0.7 + r * 0.36, 0.33 - r * 0.13], rot: [-0.35, 0, 0], bevel: 0.01 });
  const at: P3 = [-2.35, 4.2, -2.2];
  return usa('waffe', [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }], {
    place: { top: at }, alone: ['top'], decals: [band('body', [-2.45, 1.84, 1.9], [1.7, 0.16]), star('body', [-2.35, 1.5, -1.22], [0, 0, 1], 0.42)],
    soot: [{ part: 'body', at: [cx, 1.7, cz], radius: 1.7, strength: 0.4 }],
  });
}

function airDefence(): ModelSource {
  const m = new Mesh();
  pad(m, 3.7);
  m.use('beton', DEEP).cylinder(1.5, 1.4, 0.55, 8, { at: [0, 0.2, 0], bevel: 0.05 });
  m.use('blech', PANEL).cylinder(1.3, 1.02, 0.95, 8, { at: [0, 0.75, 0], bevel: 0.05 });
  m.use('metall', DARK).cylinder(0.95, 0.9, 0.18, 24, { at: [0, 1.7, 0] });
  lightBand(m, 0, 1.15, 1.13, 0.7, 0, 0.16);
  m.use('metall', STEEL).box(0.55, 0.85, 0.1, { at: [0.75, 0.2, 1.2], rot: [-0.1, 0.4, 0], bevel: 0.03 });
  // Mobiler Generator und Ersatzbehälter
  m.use('blech', '#7f8a8c').box(0.6, 0.75, 1.2, { at: [1.55, 0.2, -0.7], bevel: 0.05 });
  for (const y of [0.24, 0.62]) m.use('blech', LIGHT).box(0.42, 0.34, 1.7, { at: [-1.6, y, 0.1], bevel: 0.03 });
  pipe(m, [[1.55, 0.3, -0.05], [1.55, 0.3, 0.7], [1.0, 0.3, 0.9]], 0.04, '#2a2c2e');
  bastion(m, -1.6, 1.62, -0.4, 1.62);
  bastion(m, 0.5, 1.62, 1.6, 1.62);
  const top = new Mesh();
  top.use('metall', STEEL).cylinder(0.84, 0.8, 0.14, 24, { at: [0, -0.02, 0] });
  top.use('blech', PANEL).box(1.25, 0.55, 1.5, { at: [0, 0.1, -0.1], top: [0.8, 0.82], bevel: 0.07 });
  for (const s of SIDES) {
    top.use('blech', DEEP).box(0.16, 1.15, 0.7, { at: [s * 0.4, 0.5, -0.05], top: [1, 0.5], bevel: 0.03 });
    top.use('metall', STEEL).rod([s * 0.26, 0.55, 0.5], [s * 0.26, 1.15, 0.4], 0.045, 7);
  }
  top.use('metall', DARK).box(0.34, 0.26, 0.3, { at: [0, 0.62, 0.55], bevel: 0.05 });
  top.use('glas', '#2a7f9c', 1, 0.35).box(0.22, 0.13, 0.03, { at: [0, 0.7, 0.71], bevel: 0 }).set({ glow: 0 });
  top.use('blech', DEEP).box(0.8, 0.5, 0.35, { at: [0, 0.35, -0.85], bevel: 0.05 });
  // Zwei Kastenwerfer mit je vier Zellen
  const launcher = new Mesh();
  launcher.use('metall', DARK).rod([-0.5, 0, 0], [0.5, 0, 0], 0.1, 8);
  for (const s of SIDES) {
    launcher.use('blech', LIGHT).box(0.74, 0.76, 2.1, { at: [s * 0.66, -0.12, 0.05], bevel: 0.05 });
    for (const z of [-0.8, 0.05, 0.9]) launcher.use('blech', DEEP).box(0.79, 0.81, 0.09, { at: [s * 0.66, -0.145, z], bevel: 0.02 });
    for (const dx of [-0.17, 0.17]) for (const y of [0.1, 0.45]) launcher.use('metall', '#1b1f21').box(0.28, 0.28, 0.03, { at: [s * 0.66 + dx, y - 0.04, 1.11], bevel: 0.01 }).use('lack', '#b4482e').lathe([[0.09, 0], [0.05, 0.06], [0, 0.08]], 10, { at: [s * 0.66 + dx, y + 0.1, 1.12], rot: FORWARD });
  }
  const at: P3 = [0, 1.9, 0];
  return usa('luftabwehr', [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }, { name: 'gun', mesh: launcher, at: [0, 1.4, -0.03] }, { name: 'radar', mesh: radarBar(1.4), at: [0, 0.85, -0.85] }], {
    place: { top: at, gun: [0, 3.3, -0.03], radar: [0, 2.75, -0.85] }, alone: ['gun', 'radar'],
    soot: SIDES.map((s) => ({ part: 'gun', at: [s * 0.66, 3.6, -1.1] as P3, radius: 0.6, strength: 0.8 })),
    decals: SIDES.map((s) => band('gun', [s * 0.66, 3.96, 0.45], [0.66, 0.2])),
  });
}

function airfield(): ModelSource {
  const m = new Mesh();
  const half = 6.85;
  m.use('beton', PAD, 0.95).box(half * 2, 0.3, half * 2, { at: [0, -0.14, 0], bevel: 0.07 });
  m.use('beton', PAD, 0.6);
  for (let i = -1; i <= 3; i++) m.box(0.03, 0.01, half * 2 - 0.2, { at: [-1.0 + i * 1.9, 0.16, 0], bevel: 0 });
  for (let i = -3; i <= 3; i++) m.box(9.4, 0.01, 0.03, { at: [2.1, 0.16, i * 1.95], bevel: 0 });
  const rx = AIRFIELD.runwayX;
  m.use('beton', '#34383a').box(3.5, 0.05, half * 2 - 0.1, { at: [rx, 0.14, 0], bevel: 0.01 });
  m.use('lack', '#e4e2d8');
  for (let i = 0; i < 6; i++) m.box(0.13, 0.012, 1.1, { at: [rx, 0.19, -4.6 + i * 1.84], bevel: 0 });
  for (const s of SIDES) {
    for (let i = 0; i < 4; i++) for (const e of SIDES) m.use('lack', '#e4e2d8').box(0.2, 0.012, 0.85, { at: [rx + s * (0.35 + i * 0.36), 0.19, e * 6.15], bevel: 0 });
    // Durchgehende Lichtleisten statt einzelner Lampen
    m.use('licht', CYAN, 1, 1).box(0.07, 0.05, half * 2 - 0.8, { at: [rx + s * 1.8, 0.16, 0], bevel: 0 }).set({ glow: 0 });
  }
  m.use('lack', '#3f8fd0').box(7.9, 0.012, 0.1, { at: [0.5, 0.17, 0], bevel: 0 });
  for (const [x, z] of AIRFIELD.slots) {
    const out = z < 0 ? -1 : 1;
    m.use('lack', '#3f8fd0').box(0.1, 0.012, 5.4, { at: [x, 0.17, out * 2.8], bevel: 0 });
    for (const s of SIDES) m.box(0.08, 0.012, 1.3, { at: [x + s * 1.9, 0.17, z + out * 0.6], bevel: 0 });
    // Strahlabweiser und Versorgungssäule
    m.use('metall', '#7e868a').box(4.0, 1.25, 0.1, { at: [x, 0.15, out * 6.35], rot: [out * 0.5, 0, 0], bevel: 0.02 });
    for (let i = 0; i < 5; i++) m.use('metall', STEEL).rod([x - 1.7 + i * 0.85, 0.15, out * 6.75], [x - 1.7 + i * 0.85, 1.15, out * 6.62], 0.04, 5);
    m.use('blech', LIGHT).box(0.42, 0.8, 0.36, { at: [x + 2.1, 0.15, out * 5.3], bevel: 0.05 });
    m.use('licht', CYAN, 1, 1).box(0.24, 0.05, 0.03, { at: [x + 2.1, 0.8, out * 5.3 - out * 0.19], bevel: 0 }).set({ glow: 0 });
  }
  const tx = 5.95;
  m.use('blech', PANEL).loft([[tx - 0.75, -0.75], [tx + 0.75, -0.75], [tx + 0.75, 0.75], [tx - 0.75, 0.75]], 0.15, [[tx - 0.5, -0.5], [tx + 0.5, -0.5], [tx + 0.5, 0.5], [tx - 0.5, 0.5]], 3.2, { bevel: 0.06 });
  lightBand(m, tx, 1.6, 0.66, 0.6, 0, 0.9);
  m.use('blech', LIGHT).cylinder(0.8, 1.12, 0.35, 6, { at: [tx, 3.15, 0], bevel: 0.03 });
  m.use('glas', GLASS, 1, 0.2).cylinder(1.05, 1.2, 0.62, 6, { at: [tx, 3.5, 0], bevel: 0 }).set({ glow: 0 });
  m.use('blech', LIGHT).cylinder(1.3, 1.1, 0.18, 6, { at: [tx, 4.12, 0], bevel: 0.03 });
  radome(m, tx - 0.35, 4.3, -0.35, 0.32);
  bastion(m, 6.5, 1.3, 6.5, 2.6);
  crate(m, 6.3, 0.15, -1.6, 0.42, 0.3, '#8a7a55');
  mast(m, -2.6, 6.4, 3.0, 0.15);
  flagPole(m, -2.6, -6.4, 3.5);
  const at: P3 = [tx + 0.1, 4.3, 0.25];
  return usa('flugfeld', [{ name: 'body', mesh: m }, { name: 'top', mesh: radarBar(1.3), at }], {
    resolution: 1536, place: { top: at }, alone: ['top'],
    soot: [...SIDES.map((s) => ({ part: 'body', at: [rx, 0.2, s * 5.6] as P3, radius: 1.4, strength: 0.35 })), ...AIRFIELD.slots.map(([x, z]) => ({ part: 'body', at: [x, 0.5, z < 0 ? -6.3 : 6.3] as P3, radius: 1.0, strength: 0.6 }))],
    decals: [star('body', [1.7, 0.2, 0], [0, 1, 0], 1.1)],
  });
}

/** Fertigteil am Kranhaken: Wandmodul mit Lichtband. */
export function prefab(): ModelSource {
  const m = new Mesh();
  m.use('blech', PANEL).box(1.5, 1.0, 1.9, { at: [0, 0, 0], bevel: 0.05 });
  m.use('blech', LIGHT).box(1.56, 0.1, 1.96, { at: [0, 0.98, 0], bevel: 0.03 }).box(1.56, 0.1, 1.96, { at: [0, -0.02, 0], bevel: 0.03 });
  for (const s of SIDES) lightBand(m, s * 0.75, 0.45, 0, 1.2, (s * Math.PI) / 2, 0.2);
  m.use('metall', DARK);
  for (const x of [-0.7, 0.7]) for (const z of [-0.9, 0.9]) m.rod([x, 1.08, z], [0, 1.9, 0], 0.014, 4);
  return { name: 'usa-modul', parts: [{ name: 'modul', mesh: m }], surface: surface({ resolution: 256, noBottom: [], neutral: true }) };
}

export const USA_SOURCES: Record<string, () => ModelSource> = {
  'usa-hq': command, 'usa-kraftwerk': reactor, 'usa-raffinerie': refinery, 'usa-kaserne': barracks, 'usa-fabrik': factory, 'usa-turm': tower,
  'usa-labor': laboratory, 'usa-waffe': weaponCentre, 'usa-luftabwehr': airDefence, 'usa-flugfeld': airfield, 'usa-modul': prefab,
};
