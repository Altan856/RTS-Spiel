/**
 * Schwere Bomber, je Land mit eigener Silhouette. Alle rund 14 Einheiten lang, Flügelspitzen bei x = ±7.6, Nase zeigt nach +z.
 * Gestaltet nach allgemeinen Bauarten, nicht nach bestimmten Mustern.
 */
import type { Look } from '../../src/data/construction.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import type { Decal, Livery, SurfaceSpec } from './surface.ts';
import { vehicleSurface } from './vehicles.ts';

const { PI, sin, cos } = Math;
const SIDES = [-1, 1] as const;
const FORWARD: P3 = [PI / 2, 0, 0];
const BACK: P3 = [-PI / 2, 0, 0];
const GLASS = '#1b2a30';

/** Flügelfläche: Wurzel und Spitze, jeweils (x, Hinterkante, Vorderkante). */
type Wing = readonly [readonly [number, number, number], readonly [number, number, number]];
interface Shape {
  /** Rumpfquerschnitte: z, Höhe, halbe Breite, halbe Höhe. */
  body: readonly (readonly [number, number, number, number])[];
  boxy: number;
  wings: readonly Wing[];
  wingY: number;
  /** Triebwerke: Lage der Einlässe und Bauart. */
  engines: readonly (readonly [number, number, number])[];
  engine: 'gondel' | 'kasten' | 'propeller';
  /** Leitwerk. */
  tail: 'einzeln' | 't' | 'doppel' | 'v' | 'spitzen' | 'ausleger';
  canard?: boolean;
  /** Höhenleitwerk hinten. */
  rear?: boolean;
  glassNose?: boolean;
}

const LONG = [[-6.8, 0.45, 0.14, 0.16], [-5.4, 0.35, 0.4, 0.42], [-3, 0.2, 0.72, 0.7], [0, 0.12, 0.8, 0.78], [3, 0.12, 0.78, 0.76], [5, 0.08, 0.62, 0.62], [6.3, -0.02, 0.34, 0.36], [7, -0.08, 0.06, 0.07]] as const;
const FLAT = [[-5, 0.2, 0.3, 0.12], [-3.4, 0.2, 1.1, 0.4], [-0.5, 0.16, 1.5, 0.62], [2.4, 0.12, 1.15, 0.6], [4.6, 0.06, 0.62, 0.44], [6, 0, 0.26, 0.24], [6.8, -0.03, 0.05, 0.06]] as const;
const FAT = [[-6.6, 0.8, 0.16, 0.2], [-5, 0.5, 0.6, 0.65], [-2.6, 0.2, 0.95, 1.0], [2.8, 0.15, 0.95, 1.0], [4.8, 0.1, 0.82, 0.88], [6, 0, 0.5, 0.55], [6.7, -0.05, 0.12, 0.14]] as const;

const SHAPES: Record<Exclude<Look, ''>, Shape> = {
  usa: { body: LONG, boxy: 2.4, wingY: 0.45, wings: [[[0.6, -1.6, 2.1], [7.65, -4.4, -3.4]]], engines: [[2.4, -0.55, 1.0], [2.95, -0.55, 0.75], [4.6, -0.5, -0.4], [5.15, -0.5, -0.65]], engine: 'gondel', tail: 'einzeln', rear: true },
  china: { body: LONG, boxy: 2.1, wingY: 0.05, wings: [[[0.7, -2.1, 1.3], [7.6, -3.9, -2.7]]], engines: [[1.15, 0.05, 1.7]], engine: 'kasten', tail: 'einzeln', rear: true, glassNose: true },
  grf: { body: FAT, boxy: 2, wingY: -0.45, wings: [[[0.8, -1.7, 1.2], [7.6, -2.9, -2.0]]], engines: [[3.0, -0.95, 1.0]], engine: 'gondel', tail: 'einzeln', rear: true },
  tuerkei: { body: FLAT, boxy: 2.7, wingY: 0.1, wings: [[[0.7, -3.9, 2.8], [4.2, -4.1, -1.0]], [[4.1, -4.1, -0.9], [7.6, -4.6, -3.7]]], engines: [[1.35, -0.1, 0.9]], engine: 'kasten', tail: 'doppel' },
  russland: { body: LONG, boxy: 2, wingY: 0.3, wings: [[[0.7, -1.4, 1.7], [7.65, -3.9, -2.9]]], engines: [[2.7, 0.2, 1.5], [5.0, 0.22, 0.2]], engine: 'propeller', tail: 'einzeln', rear: true, glassNose: true },
  europa: { body: [[-5.6, 0.3, 0.12, 0.12], [-3.5, 0.25, 0.5, 0.45], [0, 0.15, 0.68, 0.64], [4, 0.1, 0.6, 0.56], [6, 0, 0.32, 0.32], [7.1, -0.08, 0.05, 0.06]], boxy: 2.2, wingY: 0.05, wings: [[[0.5, -4.4, 3.9], [3.2, -4.6, 0.2]], [[3.1, -4.6, 0.3], [7.6, -4.4, -3.6]]], engines: [[1.1, 0.02, 1.9], [1.95, 0.02, 1.2]], engine: 'kasten', tail: 'einzeln' },
  arabien: { body: FLAT, boxy: 2.4, wingY: 0.12, wings: [[[0.9, -3.4, 3.4], [3.6, -2.9, 0.3]], [[3.5, -2.9, 0.4], [7.5, -4.3, -3.2]]], engines: [[1.5, 0.75, -1.3]], engine: 'gondel', tail: 'spitzen' },
  indien: { body: FAT, boxy: 2.3, wingY: 0.85, wings: [[[0.7, -1.5, 1.6], [7.6, -3.7, -2.7]]], engines: [[2.8, 0.05, 1.2], [4.9, 0.0, 0.0]], engine: 'gondel', tail: 't', rear: true },
  pakistan: { body: LONG, boxy: 2.6, wingY: 0.0, wings: [[[0.6, -4.7, 1.5], [7.55, -4.9, -4.0]]], engines: [[1.1, -0.15, 1.4]], engine: 'kasten', tail: 'einzeln', canard: true },
  japan: { body: [[-3.6, 0.2, 0.5, 0.1], [-2, 0.22, 1.5, 0.42], [0.6, 0.2, 1.6, 0.62], [3, 0.12, 1.0, 0.5], [4.6, 0.03, 0.4, 0.26], [5.3, 0, 0.05, 0.06]], boxy: 2.2, wingY: 0.12, wings: [[[0.6, -3.2, 3.6], [3.4, -2.2, 0.9]], [[3.3, -2.2, 1.0], [7.6, -4.4, -3.4]]], engines: [[1.0, 0.55, 0.6]], engine: 'gondel', tail: 'v' },
  afrika: { body: [[-3, 0.35, 0.2, 0.25], [-1.6, 0.25, 0.8, 0.8], [2.6, 0.15, 0.85, 0.85], [4.6, 0.08, 0.7, 0.7], [5.8, 0, 0.35, 0.36], [6.3, -0.04, 0.08, 0.09]], boxy: 2.1, wingY: 0.5, wings: [[[0.6, -1.3, 1.5], [7.6, -1.6, 0.3]]], engines: [[2.9, 0.25, 1.9]], engine: 'propeller', tail: 'ausleger', glassNose: true },
  suedamerika: { body: LONG, boxy: 2.3, wingY: 0.0, wings: [[[0.6, -3.4, 0.4], [7.55, 0.5, 1.7]]], engines: [[1.25, 0.55, -2.2]], engine: 'gondel', tail: 't', rear: true },
};

export function bomberOf(look: Exclude<Look, ''>, livery?: Livery): ModelSource {
  const k = SHAPES[look];
  const m = new Mesh();
  const side = (points: P2[], s: 1 | -1): P2[] => (s > 0 ? points : points.map(([x, z]): P2 => [-x, z]).reverse());
  const plate = (x0: number, b0: number, f0: number, x1: number, b1: number, f1: number, s: 1 | -1): P2[] => side([[x0, b0], [x1, b1], [x1, f1], [x0, f0]], s);
  m.use('lack', 'H').tube(k.body.map(([z, y, rx, ry]) => [0, z, -y, rx, ry]), 20, { rot: FORWARD, boxy: k.boxy });
  // Cockpit auf dem vorderen Rumpf
  const nose = k.body.at(-1)![0];
  const [cz, cy, crx, cry] = k.body.at(-4)!;
  m.use('glas', GLASS).tube([[0, cz - 0.1, -(cy + cry * 0.86), crx * 0.4, 0.1], [0, cz + 0.4, -(cy + cry * 0.84), crx * 0.55, 0.2], [0, cz + 0.95, -(cy + cry * 0.66), crx * 0.5, 0.19], [0, cz + 1.4, -(cy + cry * 0.45), crx * 0.28, 0.1]], 12, { rot: FORWARD, boxy: 2.7 });
  if (k.glassNose) {
    m.use('glas', GLASS).tube([[0, nose - 0.95, 0.06, 0.36, 0.38], [0, nose - 0.4, 0.07, 0.25, 0.27], [0, nose + 0.03, 0.08, 0.07, 0.08]], 14, { rot: FORWARD });
    for (let i = 0; i < 5; i++) m.use('metall', '#7a7f80').rod([sin(i * 1.257) * 0.35, -0.06 + cos(i * 1.257) * 0.37, nose - 0.95], [sin(i * 1.257) * 0.08, -0.08 + cos(i * 1.257) * 0.09, nose + 0.03], 0.018, 4);
  } else m.use('metall', '#3a3d3f').rod([0, -0.05, nose - 0.05], [0, -0.05, nose + 0.6], 0.018, 5);

  for (const s of SIDES) {
    for (const [[x0, b0, f0], [x1, b1, f1]] of k.wings) {
      const thick = x0 < 2 ? 0.34 : 0.2;
      m.use('lack', 'H').loft(plate(x0, b0, f0, x1, b1, f1, s), k.wingY - thick * 0.4, plate(x0, b0 + 0.08, f0 - 0.2, x1 - 0.06, b1 + 0.05, f1 - 0.08, s), k.wingY + thick * 0.6, { bevel: 0.02 });
      // Klappen an der Hinterkante
      const t = (f: number, a: number, b: number): number => a + (b - a) * f;
      m.use('lack', 'D').loft(plate(t(0.15, x0, x1), t(0.15, b0, b1), t(0.15, b0, b1) + 0.32, t(0.9, x0, x1), t(0.9, b0, b1), t(0.9, b0, b1) + 0.22, s), k.wingY + thick * 0.3, plate(t(0.15, x0, x1), t(0.15, b0, b1), t(0.15, b0, b1) + 0.32, t(0.9, x0, x1), t(0.9, b0, b1), t(0.9, b0, b1) + 0.22, s), k.wingY + thick * 0.62, { bevel: 0 });
    }
    const [tx, tb, tf] = k.wings.at(-1)![1];
    m.use('licht', s > 0 ? '#42e07a' : '#ff4030', 1, 1.2).box(0.1, 0.09, 0.3, { at: [s * (tx - 0.02), k.wingY, (tb + tf) / 2], bevel: 0 }).set({ glow: 0 });

    for (const [x, y, z] of k.engines) {
      if (k.engine === 'kasten') {
        const len = z + 4.4;
        m.use('lack', 'D').loft(side([[x - 0.42, z - len], [x + 0.42, z - len], [x + 0.42, z], [x - 0.42, z + 0.25]], s), y - 0.38, side([[x - 0.46, z - len], [x + 0.46, z - len], [x + 0.44, z - 0.35], [x - 0.44, z - 0.1]], s), y + 0.4, { bevel: 0.06 });
        m.use('metall', '#0c0d0e').box(0.66, 0.56, 0.04, { at: [s * x, y - 0.29, z + 0.08], rot: [0.2, s * 0.28, 0], bevel: 0 });
        m.use('metall', '#3a3532').cylinder(0.33, 0.27, 0.6, 18, { at: [s * x, y, z - len + 0.05], rot: BACK });
        m.use('licht', '#ff8a3a', 1, 1.5).cylinder(0.2, 0.2, 0.02, 14, { at: [s * x, y, z - len - 0.56], rot: BACK, bevel: 0 }).set({ glow: 0 });
        continue;
      }
      const prop = k.engine === 'propeller';
      const r = prop ? 0.34 : look === 'grf' || look === 'indien' ? 0.44 : 0.36;
      const len = prop ? 3.2 : 2.3;
      m.use('lack', 'D').lathe([[r * 0.55, -len], [r * 0.95, -len * 0.6], [r, -len * 0.2], [r * 0.86, 0]], 18, { at: [s * x, y, z], rot: FORWARD });
      // Träger zum Flügel oder Rumpf
      if (Math.abs(y - k.wingY) > 0.3) m.use('lack', 'H').box(0.14, Math.abs(y - k.wingY), 1.3, { at: [s * x, Math.min(y, k.wingY), z - 1.2], bevel: 0.02 });
      if (prop) {
        m.use('metall', '#b9bdb8').lathe([[r * 0.7, 0], [r * 0.5, 0.3], [0, 0.55]], 14, { at: [s * x, y, z], rot: FORWARD });
        for (const [dz, turn] of [[0.12, 0], [0.32, 0.5]] as const) for (let i = 0; i < 4; i++) m.use('metall', '#4a4e50').group({ at: [s * x, y, z + dz], rot: [0, 0, i * PI * 0.5 + turn] }, () => m.box(0.17, 1.15, 0.04, { at: [0, 0.12, 0], rot: [0, 0.5, 0], top: [0.6, 1], bevel: 0.01 }));
      } else {
        m.use('metall', '#0c0d0e').cylinder(r * 0.8, r * 0.8, 0.03, 18, { at: [s * x, y, z], rot: FORWARD, bevel: 0 });
        m.use('metall', '#8d9294').lathe([[r * 0.86, 0], [r * 0.95, 0.04], [r * 0.8, 0.07]], 18, { at: [s * x, y, z], rot: FORWARD }).lathe([[r * 0.2, 0.02], [r * 0.1, 0.14], [0, 0.16]], 10, { at: [s * x, y, z], rot: FORWARD });
        m.use('licht', '#ff8a3a', 1, 1.3).cylinder(r * 0.5, r * 0.5, 0.02, 14, { at: [s * x, y, z - len - 0.01], rot: BACK, bevel: 0 }).set({ glow: 0 });
      }
    }
    if (k.canard) m.use('lack', 'H').loft(plate(0.5, 3.3, 4.7, 2.3, 2.7, 3.3, s), 0.2, plate(0.5, 3.35, 4.6, 2.27, 2.75, 3.25, s), 0.3, { bevel: 0.01 });
    const y = k.tail === 't' ? 2.75 : 0.5;
    if (k.rear) m.use('lack', 'H').loft(plate(0.1, -6.7, -5.2, 2.7, -7.3, -6.7, s), y, plate(0.1, -6.65, -5.3, 2.65, -7.25, -6.75, s), y + 0.13, { bevel: 0.015 });
    if (k.tail === 'doppel' || k.tail === 'v') m.group({ at: [s * (k.tail === 'v' ? 0.7 : 2.1), 0.25, k.tail === 'v' ? -2.4 : -3.2], rot: [0, 0, -s * (k.tail === 'v' ? 0.75 : 0.22)] }, () => { m.use('lack', 'H').box(0.14, 1.9, 1.8, { top: [0.6, 0.5], shift: [0, -0.75], bevel: 0.02 }); m.use('lack', 'T').box(0.16, 0.22, 0.95, { at: [0, 1.35, -0.52], bevel: 0 }); return m; });
    if (k.tail === 'spitzen') { m.use('lack', 'H').box(0.12, 1.5, 1.3, { at: [s * 7.45, 0.1, -3.75], top: [0.6, 0.45], shift: [0, -0.5], bevel: 0.02 }); m.use('lack', 'T').box(0.14, 0.2, 0.75, { at: [s * 7.45, 1.05, -4.1], bevel: 0 }); }
    if (k.tail === 'ausleger') {
      // Zwei Ausleger hinter den Motoren tragen das Leitwerk
      m.use('lack', 'H').tube([[0, -6.6, -0.35, 0.12, 0.14], [0, -3.5, -0.28, 0.2, 0.22], [0, -0.6, -0.25, 0.3, 0.32]].map(([, z, v, a, b]) => [s * 2.9, z!, v!, a!, b!]), 12, { rot: FORWARD });
      m.box(0.14, 1.5, 1.3, { at: [s * 2.9, 0.3, -6.0], top: [0.6, 0.55], shift: [0, -0.35], bevel: 0.02 });
      m.use('lack', 'T').box(0.16, 0.24, 0.8, { at: [s * 2.9, 1.3, -6.25], bevel: 0 });
    }
    // Bombenschacht
    m.use('lack', 'D').box(0.05, 0.42, 3.0, { at: [s * 0.52, -k.body[3]![3] - 0.22, 0.6], rot: [0, 0, s * 0.25], bevel: 0.01 });
  }
  if (k.tail === 'ausleger') m.use('lack', 'H').box(5.7, 0.1, 0.95, { at: [0, 0.75, -6.1], bevel: 0.02 });
  if (k.tail === 'einzeln' || k.tail === 't') {
    m.use('lack', 'H').box(0.2, 2.5, 2.3, { at: [0, 0.35, k.rear ? -5.5 : -4.2], top: [0.55, 0.5], shift: [0, -0.95], bevel: 0.03 });
    m.use('lack', 'T').box(0.19, 0.34, 1.35, { at: [0, 2.05, (k.rear ? -5.5 : -4.2) - 0.7], bevel: 0 });
  }
  const belly = -k.body[3]![3] + k.body[3]![1];
  m.use('metall', '#0d0e0f').box(0.9, 0.06, 3.0, { at: [0, belly + 0.05, 0.6], bevel: 0 });
  for (let i = 0; i < 5; i++) for (const s of SIDES) m.use('lack', '#5a6246').cylinder(0.13, 0.13, 0.55, 10, { at: [s * 0.2, belly, -0.75 + i * 0.52], rot: FORWARD }).lathe([[0.13, 0], [0.09, 0.12], [0, 0.18]], 10, { at: [s * 0.2, belly, -0.2 + i * 0.52], rot: FORWARD });
  if (look === 'grf') for (const [x, z, a, p] of [[0.5, 2.2, 0.2, '#8a5a3c'], [-0.4, -1.2, -0.3, '#6d7a70'], [0.1, 0.6, 0.1, '#a08a5a']] as const) m.use('blech', p).box(0.7, 0.03, 0.9, { at: [x, 1.13 - Math.abs(x) * 0.25, z], rot: [0, a, -x * 0.5], bevel: 0 });
  const [[wx, wb, wf], [vx, vb, vf]] = k.wings.at(-1)!;
  const f = 0.55;
  const surface: SurfaceSpec = vehicleSurface({
    resolution: 1024, dustHeight: -9, dustAmount: 0.1, ...(livery && { livery }),
    decals: SIDES.map((s): Decal => ({ part: 'hull', at: [s * (wx + (vx - wx) * f), k.wingY + 0.16, (wb + (vb - wb) * f + wf + (vf - wf) * f) / 2], normal: [0, 1, 0], up: [0, 0, 1], size: [0.6, 2.4], shape: 'streifen', color: 'team' })),
    seams: [-4.2, -2.8, -1.4, 0.2, 1.8, 3.2].map((z) => ({ part: 'hull', normal: [0, 0, 1] as P3, offset: z, min: [-1.6, -1.2, -5] as P3, max: [1.6, 1.3, 5] as P3 })),
  });
  // Düsen und Flügelspitzen für Glut und Kondensstreifen im Spiel
  const jets = k.engine === 'propeller' ? [] : k.engines.flatMap(([x, y, z]) => SIDES.map((s) => [s * x, y, k.engine === 'kasten' ? -5 : z - 2.4]));
  return { name: `${look}-bomber`, parts: [{ name: 'hull', mesh: m, extras: { jets, tips: [vx - 0.05, (vb + vf) / 2] } }], surface };
}
