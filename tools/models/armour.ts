/** Baukasten für Militärfahrzeuge aller Länder: Wannen, Schürzen, Luken, Rohre, Waffenstationen. Vorne ist +z. */
import { Mesh, type P2, type P3 } from './mesh.ts';
import { buildRunningGear, SIDES } from './tank.ts';

export const DARK = '#2b2c2c';
export const STEEL = '#55544f';
export const GLASS = '#101c21';
export const FORWARD = [Math.PI / 2, 0, 0] as const;

const outline = (right: P2[]): P2[] => {
  const left = right.map(([x, z]): P2 => [-x, z]);
  return [left[0]!, ...right, ...left.slice(1).reverse()];
};

/** Körper aus zwei Umrissen, angegeben nur für die rechte Seite von hinten nach vorn. Höhen je Punkt oder gemeinsam. */
export function shell(m: Mesh, low: P2[], y0: number | number[], high: P2[], y1: number | number[], bevel = 0.05): Mesh {
  const ring = (y: number | number[]): number | number[] => (typeof y === 'number' ? y : [y[0]!, ...y, ...y.slice(1).reverse()]);
  return m.loft(outline(low), ring(y0), outline(high), ring(y1), { bevel });
}

/** Laufwerk mit Unterwanne. `scale`: 1 für normale, größer für schwere Panzer. */
export function chassis(m: Mesh, heavy = false): { gear: Mesh; extras: { path: number[]; length: number } } {
  const wheels: [number, number, number][] = heavy
    ? [[2.72, 0.84, 0.36], [2.02, 0.54, 0.45], [1.2, 0.54, 0.45], [0.38, 0.54, 0.45], [-0.44, 0.54, 0.45], [-1.26, 0.54, 0.45], [-2.08, 0.54, 0.45], [-2.76, 0.86, 0.36]]
    : [[2.02, 0.68, 0.3], [1.5, 0.45, 0.37], [0.9, 0.45, 0.37], [0.3, 0.45, 0.37], [-0.3, 0.45, 0.37], [-0.9, 0.45, 0.37], [-1.5, 0.45, 0.37], [-2.05, 0.7, 0.3]];
  const { gear, path, length } = heavy ? buildRunningGear({ x: 1.6, width: 0.8, links: 50, thickness: 0.09 }, wheels) : buildRunningGear();
  const [x, k] = heavy ? [1.6, 1.29] : [1.27, 1];
  for (const s of SIDES) m.use('gummi', '#0c0c0c').box(0.3 * k, 0.62 * k, 3.9 * k, { at: [s * x, 0.14 * k, 0], bevel: 0 });
  const w = heavy ? 1.15 : 0.93;
  m.use('lack', 'D').loft([[-w, -2 * k], [w, -2 * k], [w, 1.95 * k], [-w, 1.95 * k]], [0.62 * k, 0.62 * k, 0.5 * k, 0.5 * k], [[-w, -2.2 * k], [w, -2.2 * k], [w, 2.33 * k], [-w, 2.33 * k]], 0.86 * k);
  return { gear, extras: { path, length } };
}

/** Schürzen aus `n` Platten. `tiles`: aufgesetzte Kacheln statt glatter Platten. */
export function skirts(m: Mesh, x: number, y: number, h: number, z0: number, z1: number, n: number, o: { tiles?: boolean; rubber?: string; lean?: number } = {}): void {
  const l = (z1 - z0) / n;
  for (const s of SIDES) for (let i = 0; i < n; i++) {
    const z = z0 + (i + 0.5) * l;
    const last = i === 0 ? 0.1 : 0;
    m.use('lack', 'H', i % 2 ? 0.94 : 1.02).box(0.08, h - last, l - 0.03, { at: [s * x, y + last, z], rot: [0, 0, s * (o.lean ?? 0.04)], bevel: 0.02 });
    if (o.tiles) for (const dy of [0.08, h * 0.52]) m.use('lack', 'H', (i + (dy > 0.1 ? 1 : 0)) % 2 ? 0.88 : 1.05).box(0.1, h * 0.38, l * 0.86, { at: [s * (x + 0.07), y + dy + last * 0.5, z], rot: [0, 0, s * (o.lean ?? 0.04)], bevel: 0.03 });
    else m.use('metall', STEEL).box(0.03, 0.05, 0.09, { at: [s * (x + 0.055), y + h * 0.72, z], bevel: 0 });
    if (o.rubber) m.use('gummi', o.rubber).box(0.04, 0.16, l - 0.02, { at: [s * x, y - 0.12, z], bevel: 0 });
  }
}

export function grille(m: Mesh, x: number, y: number, z: number, w: number, d: number, n = 6): void {
  m.use('metall', DARK).box(w, 0.03, d, { at: [x, y, z], bevel: 0 });
  for (let i = 0; i < n; i++) m.use('metall', STEEL).box(w - 0.04, 0.035, 0.05, { at: [x, y + 0.015, z - d / 2 + ((i + 0.5) * d) / n], rot: [0.5, 0, 0], bevel: 0 });
}

/** Luke mit Winkelspiegeln rundum. */
export function hatch(m: Mesh, x: number, y: number, z: number, r: number, mirrors = 0, h = 0.09): void {
  m.use('lack', 'D').cylinder(r, r * 0.93, h, 16, { at: [x, y, z] });
  m.use('lack', 'H').cylinder(r * 0.68, r * 0.6, 0.05, 14, { at: [x, y + h, z] });
  for (let i = 0; i < mirrors; i++) {
    const a = (i / mirrors) * Math.PI * 2;
    m.use('glas', GLASS).box(r * 0.4, 0.07, 0.04, { at: [x + Math.sin(a) * r * 0.93, y + h * 0.55, z + Math.cos(a) * r * 0.93], rot: [0, a, 0], bevel: 0 });
  }
}

/** Fernbediente Waffenstation mit MG, Munitionskasten und Kamera. */
export function station(m: Mesh, x: number, y: number, z: number, k = 1): void {
  m.use('metall', DARK).cylinder(0.13 * k, 0.1 * k, 0.2 * k, 10, { at: [x, y, z] }).box(0.14 * k, 0.18 * k, 0.5 * k, { at: [x, y + 0.18 * k, z + 0.08 * k], bevel: 0.025 })
    .cylinder(0.028 * k, 0.024 * k, 0.75 * k, 7, { at: [x, y + 0.29 * k, z + 0.32 * k], rot: FORWARD });
  m.use('lack', 'D').box(0.2 * k, 0.2 * k, 0.26 * k, { at: [x + 0.19 * k, y + 0.16 * k, z], bevel: 0.03 }).box(0.16 * k, 0.16 * k, 0.18 * k, { at: [x - 0.17 * k, y + 0.22 * k, z + 0.12 * k], bevel: 0.03 });
  m.use('glas', '#2a6f8c', 1, 0.25).box(0.1 * k, 0.09 * k, 0.02, { at: [x - 0.17 * k, y + 0.255 * k, z + 0.22 * k], bevel: 0 }).set({ glow: 0 });
}

/** Optik des Richtschützen mit Klappe. */
export function sight(m: Mesh, x: number, y: number, z: number, k = 1): void {
  m.use('lack', 'D').box(0.32 * k, 0.24 * k, 0.34 * k, { at: [x, y, z], top: [0.9, 0.85], bevel: 0.04 });
  m.use('glas', '#1d5468', 1, 0.2).box(0.22 * k, 0.12 * k, 0.02, { at: [x, y + 0.06 * k, z + 0.17 * k], rot: [-0.08, 0, 0], bevel: 0 }).set({ glow: 0 });
}

export function smoke(m: Mesh, x: number, y: number, z: number, n = 4, k = 1): void {
  for (const s of SIDES) for (let i = 0; i < n; i++) m.use('metall', DARK).cylinder(0.045 * k, 0.05 * k, 0.2 * k, 7, { at: [s * (x + (i % 2) * 0.03), y + (i >> 1) * 0.11 * k, z + (i % 2) * 0.14 * k], rot: [0.85, 0, -s * 0.9] });
}

export function antenna(m: Mesh, x: number, y: number, z: number, h: number): void {
  m.use('metall', DARK).cylinder(0.045, 0.04, 0.1, 6, { at: [x, y, z] }).rod([x, y + 0.08, z], [x * 1.06, y + h, z - h * 0.1], 0.012, 4);
}

/** Staukorb mit Gepäck am Turmheck. */
export function rack(m: Mesh, y: number, z: number, w: number, d: number, roll = '#7a6a48'): void {
  m.use('lack', 'D').box(w, 0.05, d, { at: [0, y, z], bevel: 0.015 });
  for (const dy of [0.16, 0.32]) m.use('metall', STEEL).rod([-w / 2, y + dy, z - d / 2], [w / 2, y + dy, z - d / 2], 0.016).rod([-w / 2, y + dy, z - d / 2], [-w / 2, y + dy, z + d / 2], 0.016).rod([w / 2, y + dy, z - d / 2], [w / 2, y + dy, z + d / 2], 0.016);
  for (let i = 0; i < 5; i++) m.rod([-w / 2 + (i * w) / 4, y, z - d / 2], [-w / 2 + (i * w) / 4, y + 0.32, z - d / 2], 0.014, 4);
  m.use('stoff', roll).cylinder(0.12, 0.12, w * 0.4, 9, { at: [-w * 0.42, y + 0.17, z], rot: [0, 0, -Math.PI / 2] });
  m.use('stoff', '#5f5a40').box(w * 0.36, 0.24, d * 0.7, { at: [w * 0.24, y + 0.05, z], bevel: 0.07 });
}

/** Kanonenrohr entlang z. `brake`: Mündungsbremse, sonst glatte Mündung. */
export function cannon(o: { x?: number; y: number; from: number; to: number; r: number; brake?: boolean; evac?: number; bands?: number; mantlet?: P3 }): Mesh {
  const m = new Mesh();
  const { x = 0, y, from, to, r } = o;
  const l = to - from;
  const [mw, mh, md] = o.mantlet ?? [r * 4.4, r * 3.4, 0.36];
  m.use('lack', 'H').box(mw, mh, md, { at: [x, y - mh / 2, from - md * 0.1], top: [0.88, 0.85], bevel: 0.05 });
  m.use('lack', 'D').cylinder(r * 1.45, r * 1.2, 0.3, 14, { at: [x, y, from + 0.1], rot: FORWARD });
  m.use('lack', 'H').cylinder(r, r * 0.82, l - 0.1, 14, { at: [x, y, from], rot: FORWARD });
  const evac = from + l * (o.evac ?? 0.45);
  m.use('lack', 'D').cylinder(r * 1.38, r * 1.38, l * 0.15, 14, { at: [x, y, evac], rot: FORWARD });
  for (let i = 0; i < (o.bands ?? 2); i++) m.use('metall', STEEL).cylinder(r * 1.1, r * 1.08, 0.05, 12, { at: [x, y, from + l * (0.24 + (i * 0.62) / Math.max(1, (o.bands ?? 2) - 1))], rot: FORWARD });
  if (o.brake) m.use('metall', DARK).cylinder(r * 1.25, r * 1.25, 0.13, 12, { at: [x, y, to - 0.36], rot: FORWARD }).cylinder(r * 0.85, r * 0.85, 0.12, 10, { at: [x, y, to - 0.24], rot: FORWARD }).cylinder(r * 1.25, r * 1.2, 0.13, 12, { at: [x, y, to - 0.14], rot: FORWARD });
  else m.use('metall', DARK).cylinder(r * 0.98, r * 0.98, 0.14, 12, { at: [x, y, to - 0.15], rot: FORWARD }).box(0.05, 0.06, 0.09, { at: [x, y + r * 0.85, to - 0.12], bevel: 0 });
  m.use('metall', '#0a0a0a').cylinder(r * 0.6, r * 0.6, 0.012, 10, { at: [x, y, to - 0.005], rot: FORWARD, bevel: 0 });
  return m;
}
