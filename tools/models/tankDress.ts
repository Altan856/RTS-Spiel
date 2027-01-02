/**
 * Auffällige Anbauten für Kampf- und Großpanzer je Land. Sie ändern den Umriss, damit man die Panzer auch von weit oben auseinanderhält.
 * Der Schussbereich der Kanone und die Waffe auf dem Turmdach bleiben frei.
 */
import type { Look } from '../../src/data/construction.ts';
import { DARK, FORWARD, STEEL } from './armour.ts';
import type { Mesh, P2 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import { SIDES } from './tank.ts';

const { PI } = Math;
const along = { rot: FORWARD };
const IRON = '#4c4a40';
type Draw = (hull: Mesh, turret: Mesh, k: number) => void;

/** Gitterzaun entlang der Flanke oder am Heck. */
function bars(m: Mesh, k: number, x: number, z0: number, z1: number, y0: number, y1: number, step = 0.24): void {
  const n = Math.round((z1 - z0) / step);
  for (const s of SIDES) {
    for (const y of [y0, (y0 + y1) / 2, y1]) m.use('metall', IRON).rod([s * x * k, y * k, z0 * k], [s * x * k, y * k, z1 * k], 0.028, 5);
    for (let i = 0; i <= n; i++) m.rod([s * x * k, y0 * k, (z0 + i * step) * k], [s * x * k, y1 * k, (z0 + i * step) * k], 0.018, 4);
    for (const z of [z0 + 0.3, z1 - 0.3]) m.rod([s * (x - 0.25) * k, y0 * k, z * k], [s * x * k, (y0 + 0.1) * k, z * k], 0.03, 5);
  }
}

/** Blattwerk und Netzstreifen rund um den Turm. */
function rags(m: Mesh, k: number, tones: readonly string[], n: number, radius: number, y: number, hang: number): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 1.5 + PI * 0.25;
    const r = radius + ((i * 7) % 5) * 0.03;
    m.use('stoff', tones[i % tones.length]!, 0.88 + ((i * 3) % 5) * 0.06).box(0.34 * k, (hang + ((i * 5) % 4) * 0.06) * k, 0.05, { at: [Math.sin(a) * r * k, (y - hang) * k, (Math.cos(a) * r - 0.35) * k], rot: [0.12, a, ((i % 3) - 1) * 0.12], bevel: 0.01 });
  }
}

const DRESS: Partial<Record<Look, Draw>> = {
  /** USA: hoher Heckkorb voller Rucksäcke, Staukästen an den Flanken. */
  usa(m, t, k) {
    for (const y of [0.1, 0.34, 0.58]) t.use('metall', IRON).rod([-0.95 * k, y * k, -2.35 * k], [0.95 * k, y * k, -2.35 * k], 0.025, 5);
    for (let i = 0; i < 6; i++) t.use('stoff', ['#9a8656', '#7d7048', '#b09a68'][i % 3]!).box(0.34 * k, (0.34 + (i % 2) * 0.1) * k, 0.3 * k, { at: [(-0.8 + i * 0.32) * k, 0.14 * k, -2.15 * k], bevel: 0.09 });
    for (const s of SIDES) m.use('lack', 'D').box(0.2 * k, 0.3 * k, 1.5 * k, { at: [s * 1.66 * k, 1.16 * k, -1.2 * k], bevel: 0.05 });
  },
  /** China: Zusatztanks quer am Heck und Kettenglieder auf dem Turm. */
  china(m, t, k) {
    for (const s of SIDES) m.use('lack', 'D').cylinder(0.3 * k, 0.3 * k, 1.1 * k, 16, { at: [s > 0 ? 0.06 * k : -1.16 * k, 1.3 * k, -2.6 * k], rot: [0, 0, -PI / 2], bevel: 0.04 }).use('metall', STEEL).cylinder(0.31 * k, 0.31 * k, 0.07 * k, 16, { at: [(s > 0 ? 0.55 : -0.65) * k, 1.3 * k, -2.6 * k], rot: [0, 0, -PI / 2], bevel: 0 });
    for (const s of SIDES) for (let i = 0; i < 4; i++) t.use('metall', IRON).box(0.1 * k, 0.28 * k, 0.24 * k, { at: [s * (1.08 - i * 0.07) * k, 0.18 * k, (-0.9 + i * 0.28) * k], rot: [0, s * i * 0.12, 0], bevel: 0.02 });
  },
  /** Türkei: dicke Panzermodule an den Flanken, breite Kästen am Turmheck, Sensormast. */
  tuerkei(m, t, k) {
    for (const s of SIDES) {
      for (let i = 0; i < 5; i++) m.use('lack', 'H', i % 2 ? 0.9 : 1.06).box(0.34 * k, 0.56 * k, 0.8 * k, { at: [s * 1.82 * k, 0.72 * k, (-1.75 + i * 0.86) * k], top: [0.62, 0.95], shift: [-s * 0.06 * k, 0], bevel: 0.05 });
      t.use('lack', 'H', 1.02).box(0.36 * k, 0.5 * k, 1.35 * k, { at: [s * 1.3 * k, 0.1 * k, -1.2 * k], top: [0.7, 0.94], bevel: 0.06 });
    }
    t.use('metall', STEEL).cylinder(0.05 * k, 0.035 * k, 0.9 * k, 8, { at: [0, 0.66 * k, -1.5 * k], bevel: 0 });
    t.use('lack', 'D').box(0.26 * k, 0.2 * k, 0.24 * k, { at: [0, 1.5 * k, -1.5 * k], bevel: 0.04 });
  },
  /** Russland: Gitterdach gegen Drohnen über dem Turm und Räumpflug am Bug. */
  russland(m, t, k) {
    const [w, front, back, y] = [1.15, 0.75, -1.5, 1.62];
    for (const s of SIDES) {
      for (const z of [front, back]) t.use('metall', IRON).rod([s * 0.95 * k, 0.3 * k, z * 0.9 * k], [s * w * k, y * k, z * k], 0.04, 6);
      t.rod([s * w * k, y * k, front * k], [s * w * k, y * k, back * k], 0.045, 6);
    }
    for (let i = 0; i <= 8; i++) t.rod([-w * k, y * k, (back + (i * (front - back)) / 8) * k], [w * k, y * k, (back + (i * (front - back)) / 8) * k], 0.022, 4);
    for (let i = 1; i < 8; i++) t.rod([(-w + (i * 2 * w) / 8) * k, y * k, front * k], [(-w + (i * 2 * w) / 8) * k, y * k, back * k], 0.018, 4);
    for (const s of SIDES) {
      m.use('metall', '#6b6862').box(0.85 * k, 0.42 * k, 0.1 * k, { at: [s * 1.2 * k, 0.16 * k, 2.95 * k], rot: [-0.25, s * 0.45, 0], bevel: 0.03 });
      for (let i = 0; i < 4; i++) m.box(0.08 * k, 0.2 * k, 0.3 * k, { at: [s * (0.9 + i * 0.22) * k, 0.06 * k, (3.12 - i * 0.1) * k], rot: [0.3, 0, 0], bevel: 0.02 });
      m.use('metall', DARK).rod([s * 1.0 * k, 0.7 * k, 2.3 * k], [s * 1.15 * k, 0.45 * k, 2.95 * k], 0.07 * k, 6);
    }
  },
  /** Europa: glatte Schürzen, die die Ketten ganz verdecken, und ein schräger Kettenschutz vorn. */
  europa(m, t, k) {
    for (const s of SIDES) {
      const ring = (x: number): P2[] => { const r: P2[] = [[x, -2.35], [x, 1.9], [x - 0.12, 2.55], [x - 0.24, 2.55], [x - 0.14, -2.35]]; return (s > 0 ? r : [...r].reverse()).map(([a, z]): P2 => [s * a * k, z * k]); };
      m.use('lack', 'H', 1.04).loft(ring(1.9), 0.46 * k, ring(1.76), 1.24 * k, { bevel: 0.03 });
      for (let i = 0; i < 4; i++) m.use('metall', DARK).box(0.03, 0.62 * k, 0.035, { at: [s * 1.88 * k, 0.52 * k, (-1.5 + i * 0.95) * k], rot: [0, 0, s * 0.17], bevel: 0 });
      t.use('lack', 'D').box(0.1 * k, 0.5 * k, 0.9 * k, { at: [s * 0.9 * k, 0.5 * k, -1.35 * k], rot: [0, 0, -s * 0.5], bevel: 0.02 });
    }
  },
  /** Arabien: flache Tarnplane über dem Turmheck, Stoffschürzen und Wasserkanister. */
  arabien(m, t, k) {
    for (const s of SIDES) {
      for (const z of [-0.95, -2.1]) t.use('metall', STEEL).rod([s * 0.85 * k, 0.55 * k, z * k], [s * 0.95 * k, 1.12 * k, z * k], 0.03, 5);
      for (let i = 0; i < 12; i++) m.use('stoff', i % 2 ? '#c9ab74' : '#a98f5c').box(0.05, (0.42 + (i % 3) * 0.05) * k, 0.36 * k, { at: [s * 1.76 * k, 0.36 * k, (-2.1 + i * 0.38) * k], rot: [0, 0, s * 0.05], bevel: 0.01 });
      for (let i = 0; i < 3; i++) m.use('lack', i === 1 ? '#4a6a7a' : '#8a7a4c').box(0.16 * k, 0.34 * k, 0.24 * k, { at: [s * 1.5 * k, 1.28 * k, (-1.9 + i * 0.3) * k], bevel: 0.03 });
    }
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) t.use('stoff', ['#b99f6c', '#a48a58', '#c8ad78'][(i * 2 + j) % 3]!).box(0.36 * k, 0.04, 0.36 * k, { at: [(-0.9 + i * 0.36) * k, (1.1 - Math.sin((i / 5) * PI) * 0.07 - (j % 2) * 0.03) * k, (-2.05 + j * 0.35) * k], rot: [((i + j) % 3 - 1) * 0.06, 0, ((i * 3 + j) % 3 - 1) * 0.06], bevel: 0 });
  },
  /** Indien: hoher Gitterkorb um das Turmheck, Suchscheinwerfer und Räumwalze. */
  indien(m, t, k) {
    for (let i = 0; i <= 16; i++) {
      const a = PI * 0.56 + (i / 16) * PI * 0.88;
      const [x, z] = [Math.sin(a) * 1.55 * k, (Math.cos(a) * 1.65 - 0.3) * k];
      t.use('metall', IRON).rod([x, 0.05 * k, z], [x, 0.95 * k, z], 0.024, 4);
      if (i) {
        const b = PI * 0.56 + ((i - 1) / 16) * PI * 0.88;
        for (const y of [0.1, 0.5, 0.92]) t.rod([Math.sin(b) * 1.55 * k, y * k, (Math.cos(b) * 1.65 - 0.3) * k], [x, y * k, z], 0.026, 4);
      }
    }
    for (const s of SIDES) {
      for (let i = 0; i < 3; i++) m.use('metall', '#5d5a54').cylinder(0.36 * k, 0.36 * k, 0.16 * k, 14, { at: [s * (0.95 + i * 0.24) * k - (s > 0 ? 0 : 0.16 * k), 0.37 * k, 3.15 * k], rot: [0, 0, -PI / 2], bevel: 0.03 });
      m.use('metall', DARK).rod([s * 1.2 * k, 0.75 * k, 2.3 * k], [s * 1.2 * k, 0.55 * k, 3.1 * k], 0.07 * k, 6);
    }
  },
  /** Pakistan: Tarnnetz über Turm und Flanken, oben ein Rollbündel. */
  pakistan(m, t, k) {
    rags(t, k, ['#8b7f55', '#6b6a45', '#a39565'], 20, 1.36, 0.58, 0.42);
    for (const s of SIDES) for (let i = 0; i < 10; i++) m.use('stoff', ['#8b7f55', '#6b6a45', '#a39565'][i % 3]!).box(0.05, (0.36 + ((i * 5) % 4) * 0.07) * k, 0.42 * k, { at: [s * 1.78 * k, 0.72 * k, (-2.05 + i * 0.44) * k], rot: [0, 0, s * 0.12], bevel: 0.01 });
    t.use('stoff', '#6f6a48').cylinder(0.17 * k, 0.17 * k, 1.9 * k, 10, { at: [-0.95 * k, 0.68 * k, -1.45 * k], rot: [0, 0, -PI / 2], bevel: 0.05 });
  },
  /** Japan: kantige Verkleidung über Bug und Ketten, flacher Turm mit Sensormast. */
  japan(m, t, k) {
    for (const s of SIDES) {
      const ring = (x: number, front: number): P2[] => { const r: P2[] = [[x, -2.4], [x, front], [x - 0.2, front + 0.3], [x - 0.34, front + 0.3], [x - 0.2, -2.4]]; return (s > 0 ? r : [...r].reverse()).map(([a, z]): P2 => [s * a * k, z * k]); };
      m.use('lack', 'H', 0.98).loft(ring(1.82, 2.1), 0.72 * k, ring(1.62, 1.5), 1.3 * k, { bevel: 0.02 });
      m.use('lack', 'H', 1.06).loft(ring(1.84, 2.1), 0.5 * k, ring(1.84, 2.1), 0.7 * k, { bevel: 0.02 });
      t.use('lack', 'D').box(0.3 * k, 0.16 * k, 0.5 * k, { at: [s * 0.95 * k, 0.5 * k, -0.9 * k], bevel: 0.03 });
    }
    t.use('metall', STEEL).cylinder(0.07 * k, 0.05 * k, 0.55 * k, 8, { at: [0, 0.6 * k, -1.2 * k], bevel: 0 });
    t.use('lack', 'H').box(0.5 * k, 0.28 * k, 0.2 * k, { at: [0, 1.1 * k, -1.2 * k], bevel: 0.03 });
    t.use('glas', '#2f6f8c').box(0.4 * k, 0.16 * k, 0.03, { at: [0, 1.16 * k, -1.09 * k], bevel: 0 });
  },
  /** Afrika: Gitterpanzerung rundum, Ersatzrollen am Turm, Dachgepäck. */
  afrika(m, t, k) {
    bars(m, k, 1.95, -2.3, 2.0, 0.5, 1.35);
    for (let i = 0; i <= 14; i++) m.use('metall', IRON).rod([(-1.7 + i * 0.243) * k, 0.5 * k, -2.75 * k], [(-1.7 + i * 0.243) * k, 1.35 * k, -2.75 * k], 0.018, 4);
    for (const y of [0.5, 0.92, 1.35]) m.rod([-1.8 * k, y * k, -2.75 * k], [1.8 * k, y * k, -2.75 * k], 0.028, 5);
    for (const s of SIDES) {
      t.use('gummi', '#1f1f1d').cylinder(0.3 * k, 0.3 * k, 0.14 * k, 14, { at: [s * 1.12 * k - (s > 0 ? 0 : 0.14 * k), 0.34 * k, -0.2 * k], rot: [0, 0, -PI / 2], bevel: 0.03 });
      t.use('lack', 'D').cylinder(0.17 * k, 0.17 * k, 0.17 * k, 12, { at: [s * 1.12 * k - (s > 0 ? 0 : 0.16 * k), 0.34 * k, -0.2 * k], rot: [0, 0, -PI / 2], bevel: 0.01 });
    }
    for (let i = 0; i < 5; i++) t.use('stoff', ['#a8824a', '#7d5a38', '#8f8254'][i % 3]!).box(0.4 * k, (0.2 + (i % 2) * 0.1) * k, 0.4 * k, { at: [(-0.7 + i * 0.35) * k, 0.58 * k, -1.4 * k], rot: [0, i, 0], bevel: 0.08 });
  },
  /** Südamerika: hoher Schnorchel für Flussdurchfahrten, Baumstämme an den Flanken, viel Grün. */
  suedamerika(m, t, k) {
    m.use('lack', 'D').cylinder(0.15 * k, 0.13 * k, 1.25 * k, 12, { at: [-1.05 * k, 1.2 * k, -2.15 * k], bevel: 0.02 }).cylinder(0.2 * k, 0.2 * k, 0.12 * k, 12, { at: [-1.05 * k, 2.42 * k, -2.15 * k], bevel: 0.03 });
    for (const s of SIDES) for (let i = 0; i < 2; i++) m.use('holz', i ? '#7a5c38' : '#6b5232').cylinder(0.15 * k, 0.14 * k, 3.6 * k, 9, { at: [s * (1.84 - i * 0.1) * k, (1.0 + i * 0.28) * k, -1.9 * k], ...along, bevel: 0.03 });
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4;
      const r = 0.75 + ((i * 7) % 6) * 0.1;
      const mesh = i % 2 ? m : t;
      const y = mesh === m ? 1.38 : 0.5;
      mesh.use('stoff', ['#3f5a2a', '#5a6f33', '#2f4522', '#6f8a3c'][i % 4]!).box(0.62 * k, 0.03, 0.14 * k, { at: [Math.sin(a) * r * 1.3 * k, (y + (i % 3) * 0.08) * k, (-0.9 + Math.cos(a) * r) * k], rot: [0.35, a, 0.35], bevel: 0 });
    }
  },
};

/** Hängt die Anbauten des Landes an einen fertigen Panzer. */
export function dressTank(look: Look, source: ModelSource, heavy: boolean): ModelSource {
  const part = (name: string): Mesh | undefined => source.parts.find((p) => p.name === name)?.mesh;
  const [hull, turret] = [part('hull'), part('turret')];
  if (hull && turret) DRESS[look]?.(hull, turret, heavy ? 1.24 : 1);
  return source;
}
