/**
 * Haubitzen, Raketenwerfer, Flugabwehrpanzer und Spähwagen für Russland und die acht übrigen Länder.
 * Auch hier folgt die Bauart dem, was es dort wirklich gibt: Rad oder Kette, offene Lafette oder Turm, Rohrbündel oder große Kästen.
 * Drehpunkte und Mündungen liegen bei allen so, wie es die Werte in `src/data/units.ts` erwarten.
 */
import { antenna, chassis, DARK, FORWARD, GLASS, grille, hatch, rack, shell, sight, skirts, smoke, station, STEEL } from './armour.ts';
import type { Part } from './glb.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import type { Decal, Livery, SurfaceSpec } from './surface.ts';
import { SIDES } from './tank.ts';
import { lamp, number, vehicleSurface, wheel } from './vehicles.ts';

const { PI } = Math;
const along = { rot: FORWARD };
type Side = 1 | -1;
const twice = <T>(f: (s: Side) => T): T[] => SIDES.map((s) => f(s as Side));
const top = (part: string, at: P3, size: [number, number]): Decal => ({ part, at, normal: [0, 1, 0], up: [0, 0, 1], size, shape: 'streifen', color: 'team' });

/* ---------- Fahrgestelle ---------- */

/** Geländelaster: Achsen, Länge, Kabine vorn. Oberkante der Ladefläche bei 1,05. */
function truck(m: Mesh, gear: Mesh, axles: number[], length: number, cab: 'kantig' | 'rund' | 'panzer' | 'nase'): void {
  for (const s of SIDES) for (const z of axles) wheel(gear, s as Side, 1.2, 0.58, z, 0.58, 0.42);
  for (const z of axles) gear.use('metall', DARK).rod([-1.15, 0.58, z], [1.15, 0.58, z], 0.08, 6);
  const l = length / 2;
  m.use('metall', DARK).box(1.4, 0.32, length - 0.3, { at: [0, 0.66, 0], bevel: 0.04 });
  m.use('lack', 'H');
  const f = l;
  if (cab === 'nase') {
    m.loft([[-1.0, f - 1.0], [1.0, f - 1.0], [0.82, f], [-0.82, f]], 0.95, [[-0.92, f - 1.0], [0.92, f - 1.0], [0.72, f - 0.1], [-0.72, f - 0.1]], [1.62, 1.62, 1.45, 1.45], { bevel: 0.07 });
    m.box(2.35, 1.35, 1.25, { at: [0, 0.98, f - 1.6], top: [0.93, 0.8], bevel: 0.07 });
    m.use('glas', GLASS).box(1.85, 0.48, 0.04, { at: [0, 1.68, f - 1.03], rot: [-0.18, 0, 0], bevel: 0 });
    for (let i = 0; i < 6; i++) m.use('metall', DARK).box(0.07, 0.36, 0.04, { at: [-0.35 + i * 0.14, 1.02, f + 0.0], bevel: 0 });
  } else {
    const [lean, h] = cab === 'panzer' ? [0.75, 1.42] : cab === 'rund' ? [0.35, 1.4] : [0.22, 1.42];
    m.loft([[-1.24, f - 1.65], [1.24, f - 1.65], [1.2, f - 0.05], [-1.2, f - 0.05]], 0.92, [[-1.14, f - 1.6], [1.14, f - 1.6], [1.04, f - 0.05 - lean], [-1.04, f - 0.05 - lean]], 0.92 + h, { bevel: cab === 'rund' ? 0.14 : 0.05 });
    m.use('glas', GLASS);
    if (cab === 'panzer') for (const s of SIDES) m.box(0.82, 0.42, 0.05, { at: [s * 0.5, 1.66, f - 0.42], rot: [-0.49, 0, 0], bevel: 0.01 });
    else m.box(1.9, 0.52, 0.05, { at: [0, 1.6, f - 0.04 - (lean * 0.68) / h], rot: [-Math.atan2(lean, h), 0, 0], bevel: 0.01 });
    for (let i = 0; i < 5; i++) m.use('metall', DARK).box(1.1, 0.045, 0.05, { at: [0, 1.0 + i * 0.09, f + 0.0 - i * lean * 0.06], bevel: 0 });
  }
  const door = cab === 'nase' ? f - 1.6 : f - 0.95;
  for (const s of SIDES) {
    m.use('glas', GLASS).box(0.05, 0.4, 0.55, { at: [s * (cab === 'nase' ? 1.13 : 1.18), 1.66, door], rot: [0, 0, s * 0.06], bevel: 0 });
    m.use('lack', 'H', 0.93).box(0.05, 0.55, 0.8, { at: [s * (cab === 'nase' ? 1.18 : 1.24), 1.05, door], bevel: 0.02 });
    m.use('lack', '#d3cfbf').cylinder(0.15, 0.13, 0.06, 14, { at: [s * 0.86, 1.08, f + 0.0], ...along }).use('licht', '#ffe9b8', 1, 0.8).cylinder(0.11, 0.11, 0.02, 12, { at: [s * 0.86, 1.08, f + 0.06], ...along, bevel: 0 }).set({ glow: 0 });
    lamp(m, s * 1.0, 0.95, -l + 0.08, true);
    m.use('metall', DARK).rod([s * 1.1, 1.95, f - 0.6], [s * 1.46, 2.0, f - 0.4], 0.018, 4).box(0.06, 0.32, 0.18, { at: [s * 1.47, 1.74, f - 0.4], bevel: 0.02 });
    m.use('lack', 'D').box(0.5, 0.06, length - 2.2, { at: [s * 1.2, 1.2, -0.85], bevel: 0.02 });
    // Kästen, Tank und Stützen zwischen den Achsen
    m.use('lack', 'D').box(0.3, 0.42, 0.75, { at: [s * 1.1, 0.62, (axles[1]! + axles[2]!) / 2], bevel: 0.05 });
    m.use('metall', STEEL).box(0.18, 0.5, 0.18, { at: [s * 0.95, 0.42, -l + 0.32], bevel: 0.02 }).cylinder(0.2, 0.2, 0.06, 12, { at: [s * 0.95, 0.3, -l + 0.32] });
  }
  m.use('metall', DARK).box(2.35, 0.26, 0.18, { at: [0, 0.62, f + 0.02], bevel: 0.05 });
  m.use('lack', 'D').box(2.4, 0.12, length - 1.9, { at: [0, 0.96, -0.9], bevel: 0.03 });
}

/** Radpanzer: schräge Wanne auf sechs oder acht Rädern. Dach bei `roof`. */
function wheeledHull(m: Mesh, gear: Mesh, axles: number[], length: number, roof: number, width = 1.28): void {
  for (const s of SIDES) for (const z of axles) wheel(gear, s as Side, width - 0.12, 0.55, z, 0.55, 0.36);
  for (const z of axles) gear.use('metall', DARK).rod([-1.1, 0.55, z], [1.1, 0.55, z], 0.07, 6);
  const l = length / 2;
  m.use('metall', DARK).box(1.5, 0.3, length - 0.6, { at: [0, 0.55, 0], bevel: 0.04 });
  m.use('lack', 'H');
  shell(m, [[width - 0.12, -l], [width - 0.04, l * 0.4], [width * 0.6, l]], [0.8, 0.8, 0.95], [[width, -l + 0.08], [width + 0.04, l * 0.3], [width * 0.76, l - 0.6]], [roof - 0.04, roof, roof - 0.22], 0.05);
  for (const s of SIDES) {
    for (let i = 0; i < 3; i++) m.use('lack', 'H', i % 2 ? 0.92 : 1.05).box(0.09, 0.4, length * 0.21, { at: [s * (width + 0.03), 1.12, -l * 0.7 + i * length * 0.225], rot: [0, 0, s * 0.05], bevel: 0.025 });
    m.use('lack', 'D').box(0.34, 0.06, length - 0.9, { at: [s * (width - 0.04), 1.1, -0.1], bevel: 0.02 });
    lamp(m, s * 0.8, 1.02, l - 0.24);
    lamp(m, s * 0.95, 1.02, -l + 0.02, true);
    m.use('metall', DARK).rod([s * (width - 0.15), roof - 0.1, l * 0.3], [s * (width + 0.22), roof + 0.04, l * 0.34], 0.018, 5).box(0.06, 0.25, 0.15, { at: [s * (width + 0.22), roof - 0.08, l * 0.34], bevel: 0.01 });
  }
  grille(m, 0.5, roof, l * 0.22, 0.8, 0.7);
  hatch(m, -0.48, roof, l * 0.35, 0.25, 3, 0.06);
  m.use('lack', 'D').box(1.4, 0.8, 0.07, { at: [0, 0.78, -l - 0.01], bevel: 0.03 });
}

/** Kettenwanne mit niedrigem Bug. */
function tracked(m: Mesh, tiles = false): { gear: Mesh; extras: { path: number[]; length: number } } {
  const { gear, extras } = chassis(m);
  m.use('lack', 'H');
  shell(m, [[1.6, -2.3], [1.6, 1.4], [1.0, 2.42]], [0.96, 0.96, 0.8], [[1.54, -2.25], [1.5, 0.85], [0.9, 1.25]], 1.32);
  skirts(m, 1.62, 0.64, 0.44, -2.1, 1.95, 6, { tiles });
  grille(m, -0.62, 1.33, 0.95, 0.85, 0.6);
  hatch(m, 0.68, 1.32, 0.92, 0.26, 3, 0.07);
  for (const s of SIDES) {
    lamp(m, s * 1.0, 1.05, 2.05);
    lamp(m, s * 1.35, 1.08, -2.33, true);
  }
  return { gear, extras };
}

const build = (livery: Livery, name: string, parts: Part[], decals: Decal[], o: Partial<SurfaceSpec> = {}): ModelSource => ({
  name, parts,
  surface: vehicleSurface({
    livery, dustHeight: 1.25, noBottom: ['hull'], place: Object.fromEntries(parts.filter((p) => p.at).map((p) => [p.name, p.at!])),
    alone: parts.map((p) => p.name).filter((p) => p !== 'hull' && p !== 'turret'), decals, ...o,
  }),
});

/* ---------- Haubitzen ---------- */

export interface Howitzer {
  base: 'kette' | 'laster6' | 'laster8' | 'rad6';
  /** Turm: groß und kantig, schmal, oder offene Lafette auf der Ladefläche. */
  mount: 'turm' | 'schmal' | 'offen';
  length: number;
  brake: 'doppelt' | 'lang';
  cab?: 'kantig' | 'rund' | 'panzer' | 'nase';
}

/** Das Rohr steht schräg nach oben, die Mündung liegt 4,1 vor und 4 über dem Drehpunkt der Einheit. */
function gunTube(o: Howitzer): Mesh {
  const b = new Mesh();
  b.group({ at: [0, 0.78, 0.95], rot: [-0.42, 0, 0] }, () => {
    b.use('lack', 'D').cylinder(0.3, 0.24, 0.42, 16, { ...along });
    b.use('lack', 'H').cylinder(0.175, 0.155, 1.9, 16, { at: [0, 0, 0.35], ...along }).cylinder(0.135, 0.12, o.length - 1.6, 16, { at: [0, 0, 2.1], ...along });
    b.use('lack', 'D').cylinder(0.215, 0.215, 0.42, 16, { at: [0, 0, 2.3], ...along });
    b.use('metall', STEEL).cylinder(0.085, 0.085, 1.3, 9, { at: [0.12, 0.25, 0.3], ...along }).cylinder(0.085, 0.085, 1.3, 9, { at: [-0.12, 0.25, 0.3], ...along }).cylinder(0.09, 0.09, 0.9, 9, { at: [0, -0.26, 0.3], ...along });
    const end = o.length + 0.5;
    const n = o.brake === 'doppelt' ? 2 : 5;
    for (let i = 0; i < n; i++) b.use('metall', DARK).cylinder(0.205, 0.205, n === 2 ? 0.17 : 0.07, 14, { at: [0, 0, end - 0.55 + i * (n === 2 ? 0.28 : 0.13)], ...along });
    b.use('metall', DARK).cylinder(0.12, 0.12, 0.7, 12, { at: [0, 0, end - 0.6], ...along }).use('metall', '#0a0a0a').cylinder(0.08, 0.08, 0.015, 12, { at: [0, 0, end + 0.1], ...along, bevel: 0 });
    return b;
  });
  return b;
}

export const howitzer = (o: Howitzer) => (livery: Livery, name: string): ModelSource => {
  const m = new Mesh();
  const t = new Mesh();
  let gear = new Mesh();
  let extras: { path: number[]; length: number } | undefined;
  const at: P3 = [0, 1.36, -0.6];
  if (o.base === 'kette') {
    ({ gear, extras } = tracked(m));
    for (const s of SIDES) m.use('metall', STEEL).box(0.75, 0.5, 0.09, { at: [s * 0.62, 0.6, -2.48], rot: [-0.24, 0, 0], bevel: 0.03 });
  } else if (o.base === 'rad6') wheeledHull(m, gear, [1.75, -0.35, -1.75], 5.6, 1.36, 1.36);
  else truck(m, gear, o.base === 'laster6' ? [2.0, -0.95, -2.05] : [2.35, 1.3, -1.15, -2.2], o.base === 'laster6' ? 6.0 : 6.6, o.cab ?? 'kantig');
  m.use('metall', DARK).cylinder(o.mount === 'offen' ? 0.85 : 1.15, o.mount === 'offen' ? 0.8 : 1.1, 0.28, 26, { at: [0, 1.08, -0.6], bevel: 0.01 });
  if (o.mount === 'offen') {
    // Offene Lafette: Wiege, Richtsitze, Schutzschild, Lademulde, dazu Erdsporn am Heck
    t.use('lack', 'H');
    for (const s of SIDES) {
      t.box(0.16, 1.15, 1.5, { at: [s * 0.42, 0.04, 0.25], top: [1, 0.4], shift: [0, 0.35], bevel: 0.03 });
      t.use('metall', STEEL).rod([s * 0.36, 0.2, -0.75], [s * 0.3, 0.85, 0.75], 0.08, 8).use('lack', 'H');
      t.box(0.75, 0.85, 0.05, { at: [s * 0.72, 0.35, 0.95], rot: [-0.2, -s * 0.2, 0], bevel: 0.02 });
      t.use('leder', '#2c2a26').box(0.32, 0.08, 0.32, { at: [s * 0.8, 0.4, 0.1], bevel: 0.03 }).box(0.32, 0.36, 0.07, { at: [s * 0.8, 0.44, -0.1], bevel: 0.03 });
      t.use('metall', DARK).cylinder(0.14, 0.14, 0.04, 16, { at: [s * 0.62, 0.75, 0.55], rot: [0, 0, PI / 2] });
      m.use('metall', STEEL).rod([s * 0.8, 1.0, -2.6], [s * 0.95, 0.12, -3.25], 0.09, 7).box(0.8, 0.1, 0.4, { at: [s * 0.8, 0.06, -3.3], rot: [0.3, 0, 0], bevel: 0.03 });
      // Munition in Regalen hinter der Kabine
      for (let i = 0; i < 4; i++) m.use('lack', i % 2 ? '#6b6f4a' : '#5a5e40').cylinder(0.1, 0.1, 0.55, 10, { at: [s * (0.3 + i * 0.22), 1.12, 0.72] }).lathe([[0.1, 0], [0.06, 0.16], [0, 0.26]], 10, { at: [s * (0.3 + i * 0.22), 1.67, 0.72] });
    }
    t.use('lack', 'D').box(0.7, 0.35, 0.8, { at: [0, 0.55, 0.35], bevel: 0.05 }).use('metall', STEEL).box(0.34, 0.08, 1.1, { at: [0, 0.4, -0.75], bevel: 0.03 });
    sight(t, -0.62, 0.95, 0.55, 0.7);
  } else {
    const wide = o.mount === 'turm' ? 1 : 0.82;
    const h = o.mount === 'turm' ? 1.3 : 1.12;
    t.use('lack', 'H');
    shell(t, ([[1.12, -1.75], [1.46, -1.2], [1.5, 0.35], [0.82, 1.15]] as P2[]).map(([x, z]): P2 => [x * wide, z]), 0.04, ([[1.02, -1.68], [1.3, -1.15], [1.28, 0.15], [0.66, 0.62]] as P2[]).map(([x, z]): P2 => [x * wide, z]), [h - 0.08, h, h, h - 0.06], 0.05);
    for (const s of SIDES) {
      t.use('lack', 'D').box(0.24, 0.5, 1.0, { at: [s * 1.5 * wide, 0.14, -0.45], bevel: 0.05 });
      t.use('lack', 'H', 0.93).box(0.05, 0.75, 0.7, { at: [s * 1.36 * wide, 0.28, 0.0], rot: [0, 0, s * 0.13], bevel: 0.02 });
    }
    t.use('lack', 'D').box(1.3 * wide, 0.7, 0.4, { at: [0, 0.2, -1.85], bevel: 0.05 });
    hatch(t, 0.55 * wide, h - 0.01, -0.45, 0.32, 7, 0.12);
    hatch(t, -0.55 * wide, h - 0.01, -0.6, 0.27);
    station(t, 0.55 * wide, h + 0.12, -0.4);
    sight(t, -0.6 * wide, h - 0.02, 0.0);
    smoke(t, 0.95 * wide, h - 0.4, 0.45, 4);
    rack(t, 0.95, -2.05, 1.5 * wide, 0.36);
    antenna(t, -0.9 * wide, h - 0.05, -1.3, 1.8);
    t.use('lack', 'D').cylinder(0.4, 0.4, 0.86 * wide, 18, { at: [-0.43 * wide, 0.76, 0.88], rot: [0, 0, -PI / 2] });
  }
  return build(livery, name, [{ name: 'hull', mesh: m }, { name: 'turret', mesh: t, at }, { name: 'barrel', mesh: gunTube(o), at }, { name: 'gear', mesh: gear, ...(extras && { extras }) }],
    [o.mount === 'offen' ? top('hull', [0, 2.36, (o.base === 'laster8' ? 3.3 : 3.0) - 1.1], [1.7, 0.22]) : top('turret', [0, 1.36 + (o.mount === 'turm' ? 1.31 : 1.13), -0.95], [1.9, 0.2]), ...twice((s) => number('hull', s, [s * (o.base === 'kette' ? 1.7 : 1.3), 1.0, o.base === 'kette' ? 0.5 : 1.4], '206'))],
    { soot: [{ part: 'barrel', at: [0, 3.9, 3.9], radius: 0.8, strength: 0.9 }] });
};

/* ---------- Raketenwerfer ---------- */

export interface Launcher {
  base: 'kette' | 'laster6' | 'laster8';
  cab?: 'kantig' | 'rund' | 'panzer' | 'nase';
  /** Rohre: Reihen und Spalten in einem Bündel oder zwei Kästen mit je so vielen Öffnungen. */
  pack: 'rohre' | 'kaesten';
  rows: number;
  columns: number;
  radius: number;
}

export const launcher = (o: Launcher) => (livery: Livery, name: string): ModelSource => {
  const m = new Mesh();
  let gear = new Mesh();
  let extras: { path: number[]; length: number } | undefined;
  const at: P3 = [0, 1.24, -1.25];
  if (o.base === 'kette') {
    ({ gear, extras } = tracked(m));
    m.use('lack', 'H').loft([[-1.35, 0.55], [1.35, 0.55], [1.2, 1.95], [-1.2, 1.95]], 1.25, [[-1.25, 0.6], [1.25, 0.6], [1.05, 1.45], [-1.05, 1.45]], 2.05, { bevel: 0.05 });
    m.use('glas', GLASS);
    for (const x of [-0.72, 0, 0.72]) m.box(0.56, 0.4, 0.04, { at: [x, 1.52, 1.72], rot: [-0.56, 0, 0], bevel: 0 });
  } else truck(m, gear, o.base === 'laster6' ? [2.05, -0.95, -2.05] : [2.3, 1.2, -1.05, -2.15], 6.4, o.cab ?? 'kantig');
  m.use('metall', DARK).cylinder(0.95, 0.9, 0.2, 24, { at: [0, 1.04, -1.25], bevel: 0.01 });
  const lift = 0.62;
  const t = new Mesh();
  t.use('lack', 'D').cylinder(0.85, 0.8, 0.3, 20, { bevel: 0.03 });
  for (const s of SIDES) {
    t.use('lack', 'H').box(0.16, 0.95, 0.9, { at: [s * 0.8, 0.2, -0.45], top: [1, 0.5], bevel: 0.03 });
    t.use('metall', STEEL).rod([s * 0.4, 0.3, 0.62], [s * 0.4, 1.25, 0.55], 0.07, 7);
  }
  let height = 1.02;
  t.group({ at: [0, 0.78, -0.5], rot: [-lift, 0, 0] }, () => {
    t.use('lack', 'D').box(2.2, 0.1, 2.7, { at: [0, 0, 0.55], bevel: 0.03 });
    const mouth = (x: number, y: number, r: number): void => {
      t.use('metall', '#0b0b0b').cylinder(r * 0.82, r * 0.82, 0.02, 12, { at: [x, y, 2.17], ...along, bevel: 0 });
      t.use('lack', '#8c2a20').cylinder(r * 0.64, r * 0.1, r * 0.85, 10, { at: [x, y, 2.185], ...along, bevel: 0 });
    };
    if (o.pack === 'rohre') {
      const step = o.radius * 2.22;
      height = 0.12 + o.rows * step;
      for (let r = 0; r < o.rows; r++) for (let i = 0; i < o.columns; i++) {
        const [x, y] = [(i - (o.columns - 1) / 2) * step, 0.14 + o.radius + r * step];
        t.use('lack', 'H', (i + r) % 2 ? 0.94 : 1.05).cylinder(o.radius, o.radius, 3.1, o.radius > 0.14 ? 14 : 8, { at: [x, y, -0.95], ...along, bevel: 0 });
        mouth(x, y, o.radius);
      }
      for (const z of [-0.7, 0.5, 1.7]) t.use('lack', 'D').box(o.columns * step + 0.12, height, 0.11, { at: [0, 0.07, z], bevel: 0.02 });
    } else {
      const step = o.radius * 2.25;
      height = o.rows * step + 0.2;
      const w = o.columns * step + 0.12;
      for (const s of SIDES) {
        t.use('lack', 'H', s > 0 ? 1.03 : 0.97).box(w, height, 3.05, { at: [s * (w / 2 + 0.04), 0.1, 0.6], bevel: 0.04 });
        for (const z of [-0.6, 0.6, 1.8]) t.use('lack', 'D').box(w + 0.05, height + 0.05, 0.09, { at: [s * (w / 2 + 0.04), 0.075, z], bevel: 0.015 });
        for (let r = 0; r < o.rows; r++) for (let i = 0; i < o.columns; i++) mouth(s * (w / 2 + 0.04) + (i - (o.columns - 1) / 2) * step, 0.2 + o.radius + r * step, o.radius);
      }
    }
    return t;
  });
  const [up, forward]: [P3, P3] = [[0, Math.cos(lift), -Math.sin(lift)], [0, Math.sin(lift), Math.cos(lift)]];
  const d = height + 0.1;
  return build(livery, name, [{ name: 'hull', mesh: m }, { name: 'turret', mesh: t, at }, { name: 'gear', mesh: gear, ...(extras && { extras }) }],
    [{ part: 'turret', at: [0, 1.24 + 0.78 + Math.cos(lift) * d + Math.sin(lift) * 0.1, -1.75 - Math.sin(lift) * d + Math.cos(lift) * 0.1], normal: up, up: forward, size: [2.0, 0.3], shape: 'streifen', color: 'team' }, ...twice((s) => number('hull', s, [s * (o.base === 'kette' ? 1.7 : 1.28), o.base === 'kette' ? 0.9 : 1.34, 2.0], '61'))],
    { dustHeight: 1.3, alone: ['turret', 'gear'], soot: [{ part: 'turret', at: [0, 1.6, -2.7], radius: 1.1, strength: 0.8 }] });
};

/* ---------- Flugabwehr ---------- */

export interface AirGuard {
  base: 'kette' | 'rad8';
  /** Zwei einzelne Rohre, zwei Zwillinge, oder Zwillinge mit Raketenkästen darüber. */
  guns: 1 | 2;
  missiles?: 4 | 8 | 12;
  turret: 'rund' | 'kantig' | 'schmal';
  radar: 'schuessel' | 'platte' | 'balken';
  cage?: boolean;
}

export const airGuard = (o: AirGuard) => (livery: Livery, name: string): ModelSource => {
  const m = new Mesh();
  let gear = new Mesh();
  let extras: { path: number[]; length: number } | undefined;
  const at: P3 = [0, 1.34, -0.2];
  if (o.base === 'kette') ({ gear, extras } = tracked(m));
  else wheeledHull(m, gear, [1.95, 0.85, -0.75, -1.85], 5.4, 1.34);
  m.use('metall', DARK).cylinder(1.05, 1.0, 0.07, 24, { at: [0, 1.28, -0.2], bevel: 0.01 });
  const t = new Mesh();
  t.use('lack', 'H');
  if (o.turret === 'rund') t.lathe([[0.78, 0.04], [0.82, 0.3], [0.74, 0.7], [0.5, 0.94], [0, 1.0]], 22, { at: [0, 0, -0.15] });
  else {
    const w = o.turret === 'schmal' ? 0.78 : 1;
    shell(t, ([[0.62, -1.15], [0.8, -0.6], [0.78, 0.35], [0.5, 0.8]] as P2[]).map(([x, z]): P2 => [x * w, z]), 0.04, ([[0.54, -1.05], [0.68, -0.55], [0.64, 0.2], [0.4, 0.5]] as P2[]).map(([x, z]): P2 => [x * w, z]), 0.96, 0.045);
  }
  hatch(t, -0.1, 0.95, -0.35, 0.26, 6);
  // Zielradar vorn, Suchradar hinten
  t.use('metall', DARK).box(0.28, 0.28, 0.3, { at: [0, 0.56, 0.6], bevel: 0.05 });
  if (o.radar === 'platte') t.use('lack', '#c3c7bf').box(0.62, 0.5, 0.1, { at: [0, 0.5, 0.86], rot: [-0.2, 0, 0], bevel: 0.03 });
  else t.use('lack', '#cfccbe').lathe([[0.4, 0.2], [0.23, 0.06], [0.03, 0]], 18, { at: [0, 0.74, 0.8], ...along }).lathe([[0.03, 0.03], [0.23, 0.09], [0.4, 0.22]], 18, { at: [0, 0.74, 0.8], ...along });
  t.use('metall', STEEL).cylinder(0.09, 0.07, 0.5, 10, { at: [0, 0.9, -0.85] });
  if (o.radar === 'schuessel') for (let i = 0; i < 6; i++) t.use('metall', '#aeb1a8').box(0.24, 0.6, 0.04, { at: [-0.65 + i * 0.26, 1.38, -0.85 + Math.abs(i - 2.5) * 0.05], rot: [-0.25, (i - 2.5) * -0.12, 0], bevel: 0 });
  else if (o.radar === 'platte') t.use('lack', '#aab0ab').box(1.0, 0.72, 0.14, { at: [0, 1.36, -0.85], rot: [-0.2, 0, 0], bevel: 0.03 }).use('lack', 'D').box(0.84, 0.56, 0.03, { at: [0, 1.44, -0.77], rot: [-0.2, 0, 0], bevel: 0 });
  else t.use('lack', '#c3c7bf').box(1.7, 0.26, 0.2, { at: [0, 1.38, -0.85], bevel: 0.05 }).use('lack', 'D').box(1.6, 0.16, 0.03, { at: [0, 1.43, -0.745], bevel: 0 });
  smoke(t, 0.66, 0.35, 0.5, 4, 0.9);
  antenna(t, 0.5, 0.92, -0.95, 1.4);
  for (const s of SIDES) t.use('metall', DARK).cylinder(0.2, 0.2, 0.2, 14, { at: [s * 0.74 - (s < 0 ? 0.2 : 0), 0.55, 0.1], rot: [0, 0, -PI / 2] });
  const b = new Mesh();
  for (const s of SIDES) b.group({ at: [0, 0.55, 0.1], rot: [-0.5, 0, 0] }, () => {
    b.use('lack', 'H').box(0.4, 0.42, 1.2, { at: [s * 1.06, -0.21, -0.2], bevel: 0.06 });
    b.use('lack', 'D').cylinder(0.22, 0.22, 0.26, 14, { at: [s * 1.28 - (s < 0 ? 0.26 : 0), 0, -0.2], rot: [0, 0, -PI / 2] });
    const r = o.guns === 1 ? 0.062 : 0.044;
    for (const x of o.guns === 1 ? [0] : [-0.1, 0.1]) {
      b.use('metall', DARK).cylinder(r * 1.7, r * 1.5, 0.45, 12, { at: [s * 1.06 + x, 0, 0.42], ...along }).cylinder(r, r * 0.85, 1.6, 10, { at: [s * 1.06 + x, 0, 0.8], ...along }).cylinder(r * 1.6, r * 1.6, 0.24, 12, { at: [s * 1.06 + x, 0, 2.2], ...along, bevel: 0.01 });
      for (let i = 0; i < 4; i++) b.use('metall', STEEL).cylinder(r * 1.35, r * 1.35, 0.03, 10, { at: [s * 1.06 + x, 0, 0.95 + i * 0.13], ...along, bevel: 0 });
    }
    if (o.missiles) for (let i = 0; i < o.missiles / 2; i++) {
      const [x, y] = [s * (1.0 + (i % 2) * 0.24), 0.36 + (i >> 1) * 0.25];
      b.use('lack', i % 2 ? '#6b7152' : '#767c5b').cylinder(0.11, 0.11, 1.7, 12, { at: [x, y, -0.75], ...along, bevel: 0.01 }).use('lack', '#c9c5b6').cylinder(0.09, 0.09, 0.02, 12, { at: [x, y, 0.955], ...along, bevel: 0 });
    }
    return b;
  });
  if (o.cage) for (const s of SIDES) for (const y of [0.75, 1.05]) m.use('metall', '#4c4a40').rod([s * 1.8, y, -2.0], [s * 1.8, y, 1.7], 0.024, 5);
  return build(livery, name, [{ name: 'hull', mesh: m }, { name: 'turret', mesh: t, at }, { name: 'barrel', mesh: b, at }, { name: 'gear', mesh: gear, ...(extras && { extras }) }],
    [top('hull', [0, 1.36, -1.75], [1.9, 0.2]), ...twice((s) => number('hull', s, [s * (o.base === 'kette' ? 1.7 : 1.38), 0.95, -0.2], '72'))],
    { soot: twice((s) => ({ part: 'barrel', at: [s * 1.06, 3.0, 2.0] as P3, radius: 0.6, strength: 0.9 })) });
};

/* ---------- Spähwagen ---------- */

export interface Scout {
  wheels: 4 | 6;
  /** Form der Wanne: kantiger Geländewagen, V-förmig hochgestellt, oder flacher Radpanzer. */
  shape: 'jeep' | 'hoch' | 'flach';
  mount: 'schild' | 'turm' | 'fern';
  rack?: boolean;
}

export const scout = (o: Scout) => (livery: Livery, name: string): ModelSource => {
  const [m, gear, t] = [new Mesh(), new Mesh(), new Mesh()];
  const axles = o.wheels === 6 ? [1.4, -0.35, -1.4] : [1.3, -1.25];
  const r = o.wheels === 6 ? 0.47 : o.shape === 'hoch' ? 0.58 : 0.53;
  for (const s of SIDES) for (const z of axles) wheel(gear, s as Side, 0.98, r, z, r, 0.36);
  for (const z of axles) gear.use('metall', DARK).rod([-0.95, r, z], [0.95, r, z], 0.06, 6);
  m.use('metall', DARK).box(1.2, 0.2, 3.7, { at: [0, 0.48, 0], bevel: 0.03 });
  m.use('lack', 'H');
  if (o.shape === 'jeep') {
    shell(m, [[0.98, -1.95], [0.98, 1.1], [0.86, 1.95]], 0.66, [[1.0, -1.9], [1.0, 1.0], [0.84, 1.88]], [1.18, 1.18, 1.06], 0.04);
    shell(m, [[0.96, -1.85], [0.96, 0.2], [0.86, 0.75]], 1.14, [[0.82, -1.7], [0.82, 0.0], [0.74, 0.2]], 1.84, 0.05);
  } else if (o.shape === 'hoch') {
    shell(m, [[0.5, -1.9], [0.5, 1.2], [0.42, 1.8]], 0.62, [[1.0, -1.95], [1.0, 0.9], [0.8, 1.9]], [1.12, 1.12, 1.0], 0.04);
    shell(m, [[1.0, -1.95], [1.0, 0.55], [0.82, 1.9]], [1.08, 1.08, 0.98], [[0.9, -1.85], [0.88, 0.1], [0.62, 1.05]], [1.84, 1.84, 1.34], 0.05);
  } else {
    shell(m, [[0.8, -2.0], [0.8, 1.2], [0.5, 2.05]], [0.62, 0.62, 0.76], [[1.0, -2.0], [1.0, 1.0], [0.72, 1.95]], [1.14, 1.14, 0.98], 0.03);
    shell(m, [[0.98, -1.98], [0.98, 0.95], [0.7, 1.95]], [1.1, 1.1, 0.96], [[0.8, -1.8], [0.78, 0.2], [0.5, 0.95]], [1.84, 1.84, 1.5], 0.05);
  }
  for (const s of SIDES) {
    m.use('glas', GLASS);
    if (o.shape === 'jeep') m.box(0.68, 0.56, 0.05, { at: [s * 0.37, 1.3, 0.64], rot: [-0.666, 0, 0], bevel: 0.01 });
    else if (o.shape === 'hoch') m.box(0.58, 0.62, 0.05, { at: [s * 0.33, 1.4, 0.97], rot: [-1.086, 0, 0], bevel: 0.01 });
    else m.box(0.4, 0.24, 0.05, { at: [s * 0.28, 1.57, 0.83], rot: [-1.145, 0, 0], bevel: 0.01 });
    for (const z of o.shape === 'flach' ? [-0.6] : [-0.15, -0.95]) {
      m.use('glas', GLASS).box(0.04, 0.27, 0.44, { at: [s * 0.905, 1.42, z], rot: [0, 0, s * 0.17], bevel: 0.01 });
      m.use('lack', 'H', 0.93).box(0.05, 0.46, 0.66, { at: [s * 1.0, 0.8, z], bevel: 0.02 });
    }
    for (const z of axles) m.use('lack', 'D').box(0.42, 0.06, 0.92, { at: [s * 0.98, o.wheels === 6 ? 1.02 : 1.12, z], bevel: 0.02 });
    lamp(m, s * 0.66, 0.82, 1.94);
    lamp(m, s * 0.74, 0.86, -1.97, true);
    m.use('metall', DARK).rod([s * 0.85, 1.3, 0.7], [s * 1.12, 1.42, 0.8], 0.015, 4).box(0.05, 0.2, 0.13, { at: [s * 1.13, 1.33, 0.8], bevel: 0.015 });
    m.use('lack', '#6a6f4b').box(0.16, 0.34, 0.24, { at: [s * 0.62, 1.14, -2.0], bevel: 0.03 });
    if (o.rack) m.use('stoff', '#7d7048').box(0.3, 0.22, 0.9, { at: [s * 0.62, 1.84, -1.1], bevel: 0.08 });
  }
  if (o.shape === 'jeep') for (let i = 0; i < 6; i++) m.use('metall', DARK).box(0.06, 0.28, 0.04, { at: [-0.35 + i * 0.14, 0.74, 1.95], bevel: 0 });
  m.use('gummi', '#1d1d1c').cylinder(0.4, 0.4, 0.2, 16, { at: [0, 1.28, -1.95], rot: [-PI / 2, 0, 0], bevel: 0.06 });
  m.use('metall', DARK).box(1.8, 0.2, 0.16, { at: [0, 0.54, 2.0], bevel: 0.04 }).cylinder(0.06, 0.06, 1.3, 8, { at: [-0.65, 0.88, 2.08], rot: [0, 0, -PI / 2] });
  antenna(m, 0.7, 1.78, -1.5, 1.6);
  const at: P3 = [0, 1.85, -0.35];
  t.use('metall', DARK).cylinder(0.48, 0.46, 0.07, 20, { at: [0, -0.02, 0] });
  const gun = (x: number, y: number, k = 1): void => {
    t.use('metall', DARK).box(0.1 * k, 0.14 * k, 0.56, { at: [x, y - 0.07, 0.2], bevel: 0.02 }).cylinder(0.034 * k, 0.03 * k, 0.85, 8, { at: [x, y, 0.48], ...along, bevel: 0 }).cylinder(0.05 * k, 0.045 * k, 0.14, 8, { at: [x, y, 1.26], ...along, bevel: 0 });
  };
  if (o.mount === 'turm') {
    t.use('lack', 'H').loft([[-0.42, -0.5], [0.42, -0.5], [0.34, 0.45], [-0.34, 0.45]], 0.03, [[-0.32, -0.42], [0.32, -0.42], [0.24, 0.24], [-0.24, 0.24]], 0.46, { bevel: 0.04 });
    gun(0, 0.24, 1.5);
    gun(0.17, 0.2, 0.8);
    hatch(t, -0.05, 0.46, -0.14, 0.2, 5, 0.06);
  } else if (o.mount === 'fern') {
    t.use('lack', 'D').box(0.34, 0.24, 0.4, { at: [0, 0.04, -0.05], bevel: 0.04 });
    gun(0, 0.24, 1.3);
    t.use('lack', '#6a6f4b').box(0.2, 0.22, 0.3, { at: [0.26, 0.12, 0.05], bevel: 0.03 });
    sight(t, -0.25, 0.16, 0.1, 0.75);
  } else {
    for (let k = 0; k < 7; k++) {
      const a = -2.1 + k * 0.7;
      if (k !== 3) t.use('lack', 'H', k % 2 ? 0.92 : 1.03).box(0.36, 0.42, 0.05, { at: [Math.sin(a) * 0.5, 0.04, Math.cos(a) * 0.5], rot: [-0.12, a, 0], bevel: 0.02 });
    }
    gun(0, 0.24, 1.15);
    t.use('lack', '#6a6f4b').box(0.2, 0.2, 0.26, { at: [0.22, 0.12, 0.08], bevel: 0.02 });
  }
  return build(livery, name, [{ name: 'hull', mesh: m }, { name: 'turret', mesh: t, at }, { name: 'gear', mesh: gear }],
    [top('hull', [0, 1.88, -1.35], [1.1, 0.2]), ...twice((s) => number('hull', s, [s * 1.02, 1.0, 0.45], '33'))],
    { alone: ['gear'], soot: [{ part: 'turret', at: [0, 2.09, 1.03], radius: 0.4, strength: 0.7 }] });
};

/* ---------- Länder ---------- */

type Make = (livery: Livery, name: string) => ModelSource;
export type SupportShapes = Partial<Record<'haubitze' | 'hagel' | 'stachel' | 'fuchs', Make>>;

export const SUPPORT: Record<string, SupportShapes> = {
  // Kette mit großem Turm, 40 dünne Rohre auf langem Laster, Rohre und Raketen an einem Turm
  russland: {
    haubitze: howitzer({ base: 'kette', mount: 'turm', length: 3.45, brake: 'lang' }), hagel: launcher({ base: 'laster8', cab: 'rund', pack: 'rohre', rows: 3, columns: 4, radius: 0.2 }),
    stachel: airGuard({ base: 'kette', guns: 1, missiles: 8, turret: 'kantig', radar: 'platte' }), fuchs: scout({ wheels: 4, shape: 'jeep', mount: 'fern' }),
  },
  // Kettenhaubitze mit langem Rohr, Zwillingskanone auf acht Rädern
  tuerkei: {
    haubitze: howitzer({ base: 'kette', mount: 'turm', length: 3.5, brake: 'doppelt' }), hagel: launcher({ base: 'laster8', cab: 'kantig', pack: 'kaesten', rows: 2, columns: 2, radius: 0.21 }),
    stachel: airGuard({ base: 'rad8', guns: 1, turret: 'kantig', radar: 'balken' }), fuchs: scout({ wheels: 4, shape: 'hoch', mount: 'fern' }),
  },
  // Kanone offen auf dem Laster, Raketenkästen auf Kette, Kanonenpanzer mit zwei Rohren
  europa: {
    haubitze: howitzer({ base: 'laster6', mount: 'offen', length: 3.6, brake: 'doppelt', cab: 'panzer' }), hagel: launcher({ base: 'kette', pack: 'kaesten', rows: 2, columns: 3, radius: 0.16 }),
    stachel: airGuard({ base: 'kette', guns: 1, turret: 'kantig', radar: 'schuessel' }), fuchs: scout({ wheels: 4, shape: 'flach', mount: 'fern' }),
  },
  arabien: {
    haubitze: howitzer({ base: 'laster8', mount: 'offen', length: 3.4, brake: 'lang', cab: 'kantig' }), hagel: launcher({ base: 'laster8', cab: 'nase', pack: 'kaesten', rows: 3, columns: 4, radius: 0.12 }),
    stachel: airGuard({ base: 'rad8', guns: 2, missiles: 4, turret: 'schmal', radar: 'platte' }), fuchs: scout({ wheels: 4, shape: 'jeep', mount: 'schild', rack: true }),
  },
  // Zwei Kästen mit je sechs großen Raketen
  indien: {
    haubitze: howitzer({ base: 'kette', mount: 'turm', length: 3.55, brake: 'doppelt' }), hagel: launcher({ base: 'laster8', cab: 'rund', pack: 'kaesten', rows: 3, columns: 2, radius: 0.165 }),
    stachel: airGuard({ base: 'kette', guns: 2, turret: 'rund', radar: 'schuessel', cage: true }), fuchs: scout({ wheels: 4, shape: 'flach', mount: 'turm' }),
  },
  pakistan: {
    haubitze: howitzer({ base: 'laster6', mount: 'offen', length: 3.4, brake: 'lang', cab: 'nase' }), hagel: launcher({ base: 'laster8', cab: 'kantig', pack: 'rohre', rows: 4, columns: 8, radius: 0.11 }),
    stachel: airGuard({ base: 'kette', guns: 2, turret: 'rund', radar: 'balken' }), fuchs: scout({ wheels: 4, shape: 'hoch', mount: 'schild' }),
  },
  japan: {
    haubitze: howitzer({ base: 'laster8', mount: 'offen', length: 3.5, brake: 'doppelt', cab: 'kantig' }), hagel: launcher({ base: 'kette', pack: 'kaesten', rows: 2, columns: 3, radius: 0.16 }),
    stachel: airGuard({ base: 'kette', guns: 1, turret: 'kantig', radar: 'balken' }), fuchs: scout({ wheels: 4, shape: 'hoch', mount: 'fern' }),
  },
  // Haubitze auf sechs großen Rädern, Spähwagen mit Turm
  afrika: {
    haubitze: howitzer({ base: 'rad6', mount: 'turm', length: 3.6, brake: 'doppelt' }), hagel: launcher({ base: 'laster6', cab: 'nase', pack: 'rohre', rows: 4, columns: 8, radius: 0.115 }),
    stachel: airGuard({ base: 'rad8', guns: 1, turret: 'schmal', radar: 'schuessel', cage: true }), fuchs: scout({ wheels: 6, shape: 'flach', mount: 'turm' }),
  },
  // Panzerkabine mit großem Raketenkasten
  suedamerika: {
    haubitze: howitzer({ base: 'laster6', mount: 'offen', length: 3.4, brake: 'lang', cab: 'nase' }), hagel: launcher({ base: 'laster6', cab: 'panzer', pack: 'kaesten', rows: 4, columns: 4, radius: 0.11 }),
    stachel: airGuard({ base: 'rad8', guns: 2, turret: 'rund', radar: 'balken' }), fuchs: scout({ wheels: 6, shape: 'flach', mount: 'fern' }),
  },
};
