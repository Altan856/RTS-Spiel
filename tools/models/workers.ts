/**
 * Sammler und Bulldozer je Land: eigene Kabine, eigene Mulde, eigene Schaufel.
 * Ladefläche, Drehpunkt der Schaufel und Auspuff liegen bei allen gleich, weil das Spiel dort Ladung, Bewegung und Rauch zeigt.
 */
import type { Look } from '../../src/data/construction.ts';
import { DARK, FORWARD, GLASS, shell, STEEL } from './armour.ts';
import { Mesh, type P2, type P3, type Paint } from './mesh.ts';
import type { ModelSource } from './model.ts';
import type { Decal, Livery } from './surface.ts';
import { buildRunningGear, SIDES } from './tank.ts';
import { lamp, number, vehicleSurface, wheel } from './vehicles.ts';

const { PI } = Math;
const along = { rot: FORWARD };
const YELLOW = '#c8962a';
const WHITE = '#dcdccf';
const WOOD = '#7d6440';
const PAINTED = ['#c23a2c', '#e0b23a', '#2f7f5a', '#2f5f9a', '#d9662c', '#7a3f8f'];

type Cab = 'kantig' | 'rund' | 'haube' | 'hoch' | 'flach' | 'bunt' | 'kipper' | 'panzer';
type Bed = 'rippen' | 'holz' | 'container' | 'mulde' | 'gitter' | 'bunt' | 'glatt' | 'rungen';

interface Harvester {
  cab: Cab;
  bed: Bed;
  wheels: readonly number[];
  r: number;
  extra?: 'kran' | 'schild' | 'gepaeck' | 'haken' | 'rohr';
}

const HARVESTERS: Partial<Record<Look, Harvester>> = {
  usa: { cab: 'panzer', bed: 'glatt', wheels: [-2.05, -0.75, 1.0, 2.05], r: 0.6, extra: 'kran' },
  china: { cab: 'rund', bed: 'rippen', wheels: [-1.85, -0.5, 1.7], r: 0.64, extra: 'schild' },
  tuerkei: { cab: 'hoch', bed: 'mulde', wheels: [-1.9, -0.55, 1.75], r: 0.64 },
  russland: { cab: 'haube', bed: 'holz', wheels: [-1.9, -0.6, 1.8], r: 0.7, extra: 'gepaeck' },
  europa: { cab: 'kantig', bed: 'container', wheels: [-1.95, -0.65, 1.75], r: 0.6, extra: 'haken' },
  arabien: { cab: 'kipper', bed: 'mulde', wheels: [-1.35, 1.6], r: 0.9 },
  indien: { cab: 'rund', bed: 'gitter', wheels: [-1.85, -0.55, 1.75], r: 0.6, extra: 'schild' },
  pakistan: { cab: 'bunt', bed: 'bunt', wheels: [-1.85, -0.55, 1.75], r: 0.6 },
  japan: { cab: 'flach', bed: 'glatt', wheels: [-1.9, -0.7, 1.75], r: 0.56, extra: 'kran' },
  afrika: { cab: 'haube', bed: 'gitter', wheels: [-1.7, 1.8], r: 0.72, extra: 'gepaeck' },
  suedamerika: { cab: 'kantig', bed: 'rungen', wheels: [-1.9, -0.6, 1.75], r: 0.64, extra: 'rohr' },
};

const glass = (m: Mesh, w: number, h: number, d: number, at: P3, rot: P3 = [0, 0, 0]): void => void m.use('metall', DARK).box(w + (d > 0.1 ? 0 : 0.08), h + 0.08, d + (w > 0.1 ? 0 : 0.08), { at: [at[0], at[1] - 0.04, at[2]], rot, bevel: 0.01 }).use('glas', GLASS).box(w + (w > 0.1 ? 0 : 0.015), h, d + (d > 0.1 ? 0 : 0.015), { at, rot, bevel: 0 });

function beacons(m: Mesh, y: number, z: number, x = 0.75): void {
  for (const s of SIDES) m.use('licht', '#ff9a2a', 1, 0.9).cylinder(0.08, 0.07, 0.14, 9, { at: [s * x, y, z] });
  m.set({ glow: 0 });
}

function mirrors(m: Mesh, x: number, y: number, z: number): void {
  for (const s of SIDES) m.use('metall', DARK).rod([s * x, y + 0.3, z], [s * (x + 0.3), y + 0.36, z + 0.1], 0.018, 4).box(0.06, 0.4, 0.2, { at: [s * (x + 0.31), y, z + 0.1], bevel: 0.02 });
}

/** Kabine vor der Ladefläche, von z = 0,9 bis höchstens 2,9. */
function cabin(m: Mesh, kind: Cab): void {
  const grille = (w: number, y: number, z: number, n = 6): void => {
    for (let i = 0; i < n; i++) m.use('metall', DARK).box(w, 0.045, 0.05, { at: [0, y + i * 0.085, z], bevel: 0 });
  };
  m.use('lack', 'H');
  if (kind === 'kantig' || kind === 'hoch' || kind === 'flach') {
    const [h, lean, w] = kind === 'hoch' ? [1.75, 0.22, 1.2] : kind === 'flach' ? [1.25, 0.05, 1.16] : [1.5, 0.12, 1.2];
    m.loft([[-w, 0.95], [w, 0.95], [w, 2.5], [-w, 2.5]], 0.92, [[-w + 0.06, 1.0], [w - 0.06, 1.0], [w - 0.08, 2.5 - lean], [-w + 0.08, 2.5 - lean]], 0.92 + h, { bevel: kind === 'flach' ? 0.03 : 0.07 });
    const glassH = kind === 'hoch' ? 0.72 : 0.6;
    const top = 0.92 + h - glassH - 0.16;
    glass(m, 1.9, glassH, 0.05, [0, top, 2.52 - (lean * (top - 0.92)) / h], [-Math.atan2(lean, h), 0, 0]);
    for (const s of SIDES) {
      glass(m, 0.05, glassH - 0.06, 0.78, [s * (w - 0.02), top, 1.85], [0, 0, s * 0.04]);
      m.use('lack', 'H', 0.94).box(0.05, 0.5, 0.86, { at: [s * (w + 0.01), 0.98, 1.85], bevel: 0.02 });
    }
    m.use('lack', kind === 'flach' ? WHITE : 'D').box(2.1, 0.28, 0.08, { at: [0, 1.0, 2.52], bevel: 0.02 });
    grille(1.2, 1.02, 2.57, 3);
    if (kind === 'hoch') {
      // Windabweiser, Dachlampen
      m.use('lack', 'H').loft([[-1.0, 1.05], [1.0, 1.05], [0.95, 2.1], [-0.95, 2.1]], 2.66, [[-0.9, 1.05], [0.9, 1.05], [0.86, 1.35], [-0.86, 1.35]], 3.05, { bevel: 0.05 });
      for (let i = 0; i < 4; i++) m.use('licht', '#ffe9b8', 1, 0.8).box(0.2, 0.1, 0.05, { at: [-0.54 + i * 0.36, 2.68, 2.24], bevel: 0 }).set({ glow: 0 });
    }
    beacons(m, 0.92 + h + (kind === 'hoch' ? 0.38 : 0.02), 1.3);
    mirrors(m, w - 0.06, 1.6, 2.4);
  } else if (kind === 'rund') {
    m.tube([[0, 0.92, -0.98, 1.16, 0.3], [0, 1.05, -1.5, 1.2, 0.72], [0, 1.9, -1.5, 1.18, 0.72], [0, 2.42, -1.35, 1.06, 0.58], [0, 2.6, -1.24, 0.86, 0.34]], 24, { ...along, boxy: 5 });
    glass(m, 1.7, 0.56, 0.05, [0, 1.52, 2.3], [-0.55, 0, 0]);
    for (const s of SIDES) glass(m, 0.05, 0.46, 0.7, [s * 1.18, 1.56, 1.55], [0, 0, s * 0.06]);
    grille(0.9, 1.0, 2.6, 4);
    m.use('lack', WHITE).box(1.5, 0.1, 0.06, { at: [0, 1.38, 2.56], bevel: 0.02 });
    beacons(m, 2.18, 1.45, 0.6);
    mirrors(m, 1.12, 1.52, 2.1);
  } else if (kind === 'haube') {
    shell(m, [[0.82, 1.6], [0.8, 2.4], [0.7, 3.0]], 0.9, [[0.78, 1.6], [0.72, 2.4], [0.58, 2.92]], [1.72, 1.66, 1.52], 0.09);
    m.box(2.2, 1.45, 1.0, { at: [0, 0.95, 1.18], top: [0.92, 0.84], bevel: 0.08 });
    glass(m, 1.7, 0.5, 0.05, [0, 1.74, 1.66], [-0.12, 0, 0]);
    for (const s of SIDES) {
      glass(m, 0.05, 0.46, 0.6, [s * 1.07, 1.72, 1.18], [0, 0, s * 0.06]);
      m.use('lack', 'D').box(0.52, 0.07, 1.2, { at: [s * 1.1, 1.44, 2.2], bevel: 0.03 }).box(0.5, 0.07, 0.5, { at: [s * 1.1, 1.2, 1.5], rot: [-0.9, 0, 0], bevel: 0.03 });
    }
    for (let i = 0; i < 7; i++) m.use('metall', DARK).box(0.07, 0.44, 0.05, { at: [-0.42 + i * 0.14, 0.98, 2.98], bevel: 0 });
    beacons(m, 2.38, 1.2, 0.7);
    mirrors(m, 1.0, 1.55, 1.7);
  } else if (kind === 'bunt') {
    m.loft([[-1.16, 0.95], [1.16, 0.95], [1.16, 2.5], [-1.16, 2.5]], 0.92, [[-1.1, 1.0], [1.1, 1.0], [1.06, 2.42], [-1.06, 2.42]], 2.3, { bevel: 0.07 });
    glass(m, 1.8, 0.56, 0.05, [0, 1.56, 2.48], [-0.06, 0, 0]);
    for (const s of SIDES) {
      glass(m, 0.05, 0.5, 0.7, [s * 1.12, 1.58, 1.85], [0, 0, s * 0.04]);
      for (let i = 0; i < 4; i++) m.use('lack', PAINTED[i]!).box(0.05, 0.22, 0.22, { at: [s * 1.17, 1.06, 1.42 + i * 0.28], rot: [PI / 4, 0, 0], bevel: 0 });
    }
    // Krone über der Kabine
    m.use('lack', PAINTED[2]!).box(2.3, 0.14, 0.8, { at: [0, 2.28, 2.2], bevel: 0.03 });
    for (let i = 0; i < 7; i++) m.use('lack', PAINTED[i % 6]!).box(0.32, 0.66 - Math.abs(i - 3) * 0.1, 0.1, { at: [-0.96 + i * 0.32, 2.38, 2.5], rot: [0.24, 0, 0], bevel: 0.02 });
    for (let i = 0; i < 9; i++) m.use('metall', i % 2 ? '#c9ccc8' : '#d9b23a').rod([-0.88 + i * 0.22, 0.86, 2.6], [-0.88 + i * 0.22, 0.56, 2.64], 0.02, 4);
    m.use('lack', PAINTED[0]!).box(2.2, 0.3, 0.08, { at: [0, 1.02, 2.53], bevel: 0.02 });
    for (let i = 0; i < 5; i++) m.use('lack', PAINTED[(i + 1) % 6]!).box(0.22, 0.22, 0.03, { at: [-0.8 + i * 0.4, 1.02, 2.59], rot: [0, 0, PI / 4], bevel: 0 });
    mirrors(m, 1.08, 1.55, 2.4);
  } else if (kind === 'kipper') {
    // Muldenkipper: Kabine sitzt links auf dem breiten Vorbau, das Dach der Mulde ragt darüber
    m.box(2.5, 0.62, 1.9, { at: [0, 0.92, 1.85], bevel: 0.07 });
    m.use('lack', YELLOW).box(2.56, 0.16, 1.96, { at: [0, 1.5, 1.85], bevel: 0.03 });
    m.use('lack', 'H').box(1.15, 0.86, 1.15, { at: [-0.6, 1.64, 1.75], top: [0.94, 0.9], bevel: 0.05 });
    glass(m, 0.96, 0.5, 0.05, [-0.6, 1.84, 2.3], [-0.06, 0, 0]);
    for (const s of SIDES) glass(m, 0.05, 0.48, 0.8, [-0.6 + s * 0.57, 1.84, 1.75]);
    for (let i = 0; i < 7; i++) m.use('metall', DARK).box(1.2, 0.04, 0.05, { at: [0.5, 0.98 + i * 0.07, 2.82], bevel: 0 });
    for (const x of [0.15, 1.15]) m.use('metall', STEEL).rod([x, 1.66, 2.7], [x, 2.1, 2.7], 0.025, 5);
    m.rod([0.15, 2.1, 2.7], [1.15, 2.1, 2.7], 0.025, 5).rod([0.15, 1.88, 2.7], [1.15, 1.88, 2.7], 0.025, 5);
    for (let i = 0; i < 6; i++) m.use('metall', STEEL).box(0.5, 0.03, 0.07, { at: [0.75, 0.5 + i * 0.2, 2.92 - i * 0.01], bevel: 0 });
    beacons(m, 2.5, 1.5, 0.95);
  } else {
    shell(m, [[1.18, 0.95], [1.18, 2.0], [0.95, 2.85]], 0.9, [[1.1, 1.0], [1.05, 1.5], [0.85, 1.95]], [2.2, 2.2, 2.14], 0.05);
    for (const s of SIDES) {
      glass(m, 0.05, 0.3, 0.44, [s * 1.12, 1.62, 1.5], [0, 0, s * 0.07]);
      m.use('lack', 'H', 0.94).box(0.07, 0.6, 0.72, { at: [s * 1.19, 0.94, 1.5], bevel: 0.02 });
    }
    for (const s of SIDES) m.use('glas', GLASS).box(0.7, 0.36, 0.05, { at: [s * 0.42, 1.68, 2.33], rot: [-0.63, 0, 0], bevel: 0.01 });
    for (let i = 0; i < 5; i++) m.use('metall', DARK).box(0.16, 0.05, 0.3, { at: [-0.5 + i * 0.25, 1.2, 2.68], rot: [-0.63, 0, 0], bevel: 0 });
    beacons(m, 2.2, 1.25, 0.8);
  }
  m.use('metall', DARK).box(2.3, 0.28, 0.2, { at: [0, 0.56, kind === 'haube' ? 3.04 : kind === 'kipper' || kind === 'panzer' ? 2.92 : 2.64], bevel: 0.05 });
  const front = kind === 'haube' ? 3.14 : kind === 'kipper' || kind === 'panzer' ? 3.02 : 2.74;
  for (const s of SIDES) lamp(m, s * 0.9, 0.6, front);
}

/** Ladefläche: innen 2,2 breit, Boden bei 1,38, Rand bei 2,5. Die Ladung selbst zeichnet das Spiel. */
function bed(m: Mesh, kind: Bed): void {
  const [z0, z1, rim] = [-2.7, 0.78, 2.5];
  const long = z1 - z0;
  const mid = (z0 + z1) / 2;
  m.use('metall', '#4a4038').box(2.3, 0.1, long - 0.1, { at: [0, 1.28, mid], bevel: 0 });
  const ends = (kindOf: 'lack' | 'holz' | 'metall', paint: Paint, h = rim - 1.3): void => void m.use(kindOf, paint).box(2.45, h, 0.1, { at: [0, 1.28, z1 - 0.06], bevel: 0.02 }).box(2.45, h - 0.1, 0.1, { at: [0, 1.28, z0 + 0.05], bevel: 0.02 });
  for (const s of SIDES) {
    if (kind === 'holz') {
      for (let i = 0; i < 4; i++) m.use('holz', WOOD, 0.88 + ((i * 3) % 4) * 0.07).box(0.08, 0.26, long, { at: [s * 1.2, 1.32 + i * 0.3, mid], bevel: 0.015 });
      for (let i = 0; i < 5; i++) m.use('metall', STEEL).box(0.07, 1.22, 0.1, { at: [s * 1.27, 1.28, z0 + 0.15 + (i * (long - 0.3)) / 4], bevel: 0 });
    } else if (kind === 'rungen') {
      for (let i = 0; i < 7; i++) m.use('holz', WOOD, 0.9 + (i % 3) * 0.08).rod([s * 1.22, 1.2, z0 + 0.15 + (i * (long - 0.3)) / 6], [s * 1.3, 2.6, z0 + 0.15 + (i * (long - 0.3)) / 6], 0.06, 7);
      for (let i = 0; i < 3; i++) m.use('holz', '#8a6f48', 0.9 + i * 0.07).box(0.07, 0.24, long, { at: [s * 1.2, 1.34 + i * 0.38, mid], bevel: 0.01 });
    } else if (kind === 'gitter') {
      m.use('lack', 'H', 0.95).box(0.1, 0.5, long, { at: [s * 1.2, 1.28, mid], bevel: 0.02 });
      for (let i = 0; i <= 12; i++) m.use('metall', STEEL).rod([s * 1.2, 1.75, z0 + 0.05 + (i * (long - 0.1)) / 12], [s * 1.24, rim, z0 + 0.05 + (i * (long - 0.1)) / 12], 0.022, 4);
      for (const y of [1.95, 2.2, rim]) m.use('metall', STEEL).rod([s * 1.23, y, z0], [s * 1.23, y, z1], 0.026, 4);
    } else if (kind === 'mulde') {
      m.use('lack', YELLOW).box(0.12, 1.28, long, { at: [s * 1.16, 1.28, mid], rot: [0, 0, -s * 0.15], bevel: 0.03 }).box(0.22, 0.14, long + 0.06, { at: [s * 1.36, rim - 0.04, mid], bevel: 0.03 });
      for (let i = 0; i < 4; i++) m.use('lack', YELLOW, 0.82).box(0.16, 1.24, 0.2, { at: [s * 1.25, 1.28, z0 + 0.35 + i * 0.92], rot: [0, 0, -s * 0.15], bevel: 0.04 });
    } else if (kind === 'container') {
      m.use('lack', '#3f6f8a').box(0.1, 1.26, long, { at: [s * 1.2, 1.28, mid], bevel: 0.02 });
      for (let i = 0; i < 12; i++) m.use('lack', '#3f6f8a', 0.84).box(0.06, 1.14, 0.13, { at: [s * 1.26, 1.32, z0 + 0.2 + i * 0.28], bevel: 0 });
      m.use('lack', '#3f6f8a', 1.1).box(0.16, 0.1, long + 0.04, { at: [s * 1.22, rim, mid], bevel: 0.02 });
    } else if (kind === 'bunt') {
      m.use('lack', PAINTED[2]!).box(0.1, 1.24, long, { at: [s * 1.2, 1.28, mid], bevel: 0.02 });
      for (let i = 0; i < 6; i++) m.use('lack', PAINTED[i]!).box(0.04, 0.4, 0.4, { at: [s * 1.26, 1.58, z0 + 0.35 + i * 0.56], rot: [PI / 4, 0, 0], bevel: 0 }).use('lack', PAINTED[(i + 3) % 6]!).box(0.05, 0.18, 0.18, { at: [s * 1.27, 1.69, z0 + 0.35 + i * 0.56], rot: [PI / 4, 0, 0], bevel: 0 });
      for (const y of [1.3, 2.38]) m.use('lack', PAINTED[1]!).box(0.13, 0.1, long + 0.02, { at: [s * 1.22, y, mid], bevel: 0.01 });
    } else if (kind === 'glatt') {
      m.use('lack', 'H', 0.97).box(0.12, 1.2, long, { at: [s * 1.2, 1.28, mid], rot: [0, 0, -s * 0.05], bevel: 0.03 });
      for (let i = 0; i < 3; i++) m.use('lack', 'D').box(0.05, 0.8, 0.98, { at: [s * 1.28, 1.44, z0 + 0.62 + i * 1.13], rot: [0, 0, -s * 0.05], bevel: 0.03 });
    } else {
      m.use('lack', 'H', 0.97).box(0.11, 1.26, long, { at: [s * 1.18, 1.28, mid], rot: [0, 0, -s * 0.1], bevel: 0.03 }).box(0.18, 0.1, long, { at: [s * 1.3, rim - 0.04, mid], bevel: 0.02 });
      for (let i = 0; i < 6; i++) m.use('lack', 'D').box(0.13, 1.2, 0.13, { at: [s * 1.27, 1.28, z0 + 0.15 + i * 0.63], rot: [0, 0, -s * 0.1], bevel: 0.02 });
    }
  }
  if (kind === 'holz' || kind === 'rungen') ends('holz', WOOD);
  else if (kind === 'mulde') {
    ends('lack', YELLOW);
    m.use('lack', YELLOW).box(2.5, 0.1, 1.0, { at: [0, rim + 0.06, 1.15], rot: [-0.1, 0, 0], bevel: 0.03 });
  } else if (kind === 'container') ends('lack', '#3f6f8a');
  else if (kind === 'bunt') ends('lack', PAINTED[4]!);
  else ends('lack', 'H');
}

function extras(m: Mesh, kind: Harvester['extra']): void {
  if (kind === 'kran') {
    // Ladekran hinter der Kabine, zusammengefaltet
    m.use('lack', YELLOW).cylinder(0.16, 0.14, 1.5, 10, { at: [0.95, 1.3, 0.92] }).rod([0.95, 2.78, 0.92], [0.1, 2.95, 0.9], 0.1, 7).rod([0.1, 2.95, 0.9], [-0.85, 2.72, 0.9], 0.08, 7);
    m.use('metall', DARK).rod([0.95, 2.2, 0.92], [0.4, 2.86, 0.92], 0.05, 6).rod([-0.85, 2.72, 0.9], [-0.85, 2.3, 0.9], 0.03, 5);
    for (let i = 0; i < 4; i++) m.use('metall', STEEL).rod([-0.85, 2.32, 0.9], [-0.85 + Math.sin(i * 1.57) * 0.18, 2.05, 0.9 + Math.cos(i * 1.57) * 0.18], 0.03, 5);
  } else if (kind === 'schild') {
    m.use('lack', YELLOW).box(2.7, 0.56, 0.1, { at: [0, 0.3, 2.98], rot: [0.12, 0, 0], bevel: 0.03 });
    m.use('metall', STEEL).box(2.72, 0.12, 0.14, { at: [0, 0.2, 2.98], bevel: 0.02 });
    for (const s of SIDES) m.use('metall', DARK).rod([s * 0.6, 0.72, 2.45], [s * 0.6, 0.52, 2.94], 0.07, 6);
  } else if (kind === 'gepaeck') {
    m.use('stoff', '#7d7048').box(1.5, 0.28, 0.66, { at: [0, 2.42, 1.0], bevel: 0.1 });
    for (const x of [-0.4, 0.4]) m.use('stoff', '#4d4632').box(0.07, 0.3, 0.68, { at: [x, 2.42, 1.0], bevel: 0 });
    m.use('gummi', '#1d1d1c').cylinder(0.46, 0.46, 0.22, 16, { at: [1.3, 0.95, 0.62], rot: [0, 0, -PI / 2], bevel: 0.05 });
  } else if (kind === 'haken') {
    m.use('lack', YELLOW).rod([0, 1.3, 0.72], [0, 2.7, 0.86], 0.12, 7).rod([0, 2.7, 0.86], [0, 2.78, 0.5], 0.1, 7);
    for (const s of SIDES) m.use('metall', STEEL).rod([s * 0.45, 0.9, 0.6], [s * 0.45, 1.24, -1.5], 0.08, 7);
  } else if (kind === 'rohr') {
    for (const s of SIDES) m.use('metall', '#c3c7c6').cylinder(0.09, 0.09, 1.9, 10, { at: [s * 1.12, 1.0, 0.86] }).cylinder(0.12, 0.12, 0.9, 10, { at: [s * 1.12, 1.4, 0.86] });
  }
}

/** Sammler des Landes oder null, wenn es beim gemeinsamen bleibt. */
export function countryHarvester(look: Look, livery: Livery, name: string): ModelSource | null {
  const o = HARVESTERS[look];
  if (!o) return null;
  const m = Object.assign(new Mesh(), { thrifty: true });
  const gear = new Mesh();
  const width = o.r > 0.8 ? 0.62 : 0.46;
  for (const s of SIDES) for (const z of o.wheels) wheel(gear, s as 1 | -1, 1.2, o.r, z, o.r, width);
  for (const z of o.wheels) gear.use('metall', DARK).rod([-1.15, o.r, z], [1.15, o.r, z], 0.08, 6);
  m.use('metall', DARK).box(1.3, 0.34, 5.1, { at: [0, 0.68, 0], bevel: 0.04 });
  cabin(m, o.cab);
  bed(m, o.bed);
  extras(m, o.extra);
  for (const s of SIDES) {
    lamp(m, s * 1.0, 1.02, -2.78, true);
    m.use('metall', DARK).cylinder(0.22, 0.22, 0.8, 12, { at: [s * 0.95, 0.7, 0.05], ...along });
    if (o.extra !== 'rohr') m.cylinder(0.08, 0.08, 1.5, 9, { at: [s * 1.02, 1.1, 0.87] });
    if (o.r < 0.8) m.use('lack', 'D').box(0.5, 0.06, 2.5, { at: [s * 1.2, o.r * 2 + 0.08, -1.25], bevel: 0.02 });
  }
  const cargo = new Mesh();
  // Kleiner Haufen als Platzhalter, im Spiel liegt dort die echte Ladung
  for (const [x, z, r, paint] of [[0, 0, 1.0, '#6a4a36'], [-0.45, 0.7, 0.6, '#8a4c2c'], [0.4, -0.7, 0.66, '#5e4334']] as const) cargo.use('erde', paint).box(r * 1.5, r, r * 1.5, { at: [x, -0.15, z], rot: [0.1, r * 3, 0.1], top: [0.45, 0.5], bevel: r * 0.2 });
  const at: P3 = [0, 1.75, -1.0];
  return {
    name, parts: [{ name: 'hull', mesh: m }, { name: 'cargo', mesh: cargo, at }, { name: 'gear', mesh: gear }],
    surface: vehicleSurface({
      livery, dustHeight: 1.5, alone: ['gear', 'cargo'], place: { cargo: at }, noBottom: ['hull', 'cargo'],
      soot: SIDES.map((s) => ({ part: 'hull', at: [s * 1.02, 2.6, 0.87] as P3, radius: 0.35, strength: 0.8 })),
      decals: SIDES.map((s): Decal => ({ part: 'hull', at: [s * 1.2, 1.24, o.cab === 'haube' ? 1.2 : 1.85], normal: [s, 0, 0], up: [0, 1, 0], size: [0.34, 0.34], shape: 'raute', color: 'team' })),
    }),
  };
}

/* ---------- Bulldozer ---------- */

interface Dozer {
  cab: 'panzer' | 'glas' | 'offen' | 'rund' | 'gitter';
  hood: 'lang' | 'schraeg' | 'kurz' | 'rund';
  blade: 'gewoelbt' | 'pflug' | 'zaehne' | 'u';
  rear: 'reisser' | 'winde' | 'kran' | 'tank' | 'kiste';
  /** Farbe von Haube und Schaufelstreifen, sonst Landesanstrich. */
  paint: Paint;
}

const DOZERS: Partial<Record<Look, Dozer>> = {
  usa: { cab: 'panzer', hood: 'schraeg', blade: 'u', rear: 'reisser', paint: 'H' },
  china: { cab: 'rund', hood: 'lang', blade: 'gewoelbt', rear: 'winde', paint: YELLOW },
  tuerkei: { cab: 'glas', hood: 'schraeg', blade: 'gewoelbt', rear: 'reisser', paint: '#c9802a' },
  russland: { cab: 'panzer', hood: 'lang', blade: 'pflug', rear: 'kran', paint: 'H' },
  europa: { cab: 'glas', hood: 'kurz', blade: 'u', rear: 'winde', paint: '#d8a52e' },
  arabien: { cab: 'gitter', hood: 'schraeg', blade: 'u', rear: 'tank', paint: YELLOW },
  indien: { cab: 'offen', hood: 'rund', blade: 'gewoelbt', rear: 'kiste', paint: '#c9a02e' },
  pakistan: { cab: 'offen', hood: 'lang', blade: 'zaehne', rear: 'kiste', paint: '#b98a30' },
  japan: { cab: 'glas', hood: 'kurz', blade: 'pflug', rear: 'kran', paint: '#d9d6c6' },
  afrika: { cab: 'offen', hood: 'rund', blade: 'zaehne', rear: 'tank', paint: '#b5702c' },
  suedamerika: { cab: 'gitter', hood: 'lang', blade: 'zaehne', rear: 'winde', paint: '#c4672a' },
};

function dozerHood(m: Mesh, o: Dozer): void {
  m.use('lack', o.paint);
  if (o.hood === 'rund') m.tube([[0, 0.1, -1.4, 0.74, 0.55], [0, 1.45, -1.38, 0.72, 0.54], [0, 1.9, -1.34, 0.62, 0.46], [0, 2.04, -1.32, 0.45, 0.34]], 20, { ...along, boxy: 3.4 });
  else {
    const [end, drop, w] = o.hood === 'lang' ? [2.04, 0.14, 0.76] : o.hood === 'schraeg' ? [2.1, 0.62, 0.8] : [1.7, 0.1, 0.84];
    m.loft([[-w, 0.05], [w, 0.05], [w - 0.06, end], [-w + 0.06, end]], 0.95, [[-w + 0.08, 0.08], [w - 0.08, 0.08], [w - 0.16, end - 0.1], [-w + 0.16, end - 0.1]], [2.02, 2.02, 2.02 - drop, 2.02 - drop], { bevel: 0.07 });
  }
  const front = o.hood === 'kurz' ? 1.72 : o.hood === 'rund' ? 2.0 : o.hood === 'lang' ? 2.04 : 2.1;
  const high = o.hood === 'schraeg' ? 0.42 : 0.72;
  for (let i = 0; i < Math.round(high / 0.085); i++) m.use('metall', DARK).box(1.05, 0.035, 0.05, { at: [0, 1.05 + i * 0.085, front], bevel: 0 });
  for (const s of SIDES) for (let i = 0; i < (o.hood === 'kurz' ? 4 : 6); i++) m.use('metall', DARK).box(0.04, 0.38, 0.1, { at: [s * (o.hood === 'kurz' ? 0.81 : 0.755), 1.18, 0.45 + i * 0.24], rot: [0, 0, s * 0.08], bevel: 0 });
  m.use('metall', '#4d4038').cylinder(0.08, 0.08, 1.0, 10, { at: [0.42, 1.8, 1.2] }).cylinder(0.13, 0.13, 0.42, 10, { at: [0.42, 2.02, 1.2] }).cylinder(0.14, 0.14, 0.14, 10, { at: [-0.38, 2.0, 1.0] });
}

function dozerCabin(m: Mesh, o: Dozer): void {
  const roof = (paint: Paint, y = 2.6, w = 2.0, d = 1.65): void => void m.use('lack', paint).box(w, 0.1, d, { at: [0, y, -0.64], bevel: 0.03 });
  const posts = (r: number, paint: Paint): void => {
    for (const s of SIDES) for (const z of [-1.3, 0.02]) m.use('metall', paint).rod([s * 0.88, 1.05, z], [s * 0.84, 2.62, z * 0.95], r, 6);
  };
  if (o.cab === 'panzer') {
    m.use('lack', 'H').loft([[-0.98, -1.4], [0.98, -1.4], [0.98, 0.16], [-0.98, 0.16]], 1.05, [[-0.84, -1.28], [0.84, -1.28], [0.82, -0.1], [-0.82, -0.1]], 2.62, { bevel: 0.05 });
    for (const s of SIDES) {
      glass(m, 0.62, 0.34, 0.05, [s * 0.38, 1.98, 0.04], [-0.16, 0, 0]);
      glass(m, 0.05, 0.34, 0.5, [s * 0.9, 1.98, -0.62], [0, 0, s * 0.09]);
      m.use('lack', 'D').box(0.08, 0.7, 0.84, { at: [s * 1.0, 1.1, -0.62], rot: [0, 0, s * 0.09], bevel: 0.03 });
    }
    roof('D', 2.6, 1.8, 1.35);
  } else if (o.cab === 'glas') {
    m.use('lack', o.paint).box(1.9, 0.55, 1.5, { at: [0, 1.05, -0.64], bevel: 0.05 });
    m.use('glas', GLASS).loft([[-0.9, -1.32], [0.9, -1.32], [0.9, 0.06], [-0.9, 0.06]], 1.58, [[-0.84, -1.26], [0.84, -1.26], [0.8, -0.12], [-0.8, -0.12]], 2.58, { bevel: 0.02 });
    posts(0.05, DARK);
    for (const s of SIDES) m.use('metall', DARK).rod([s * 0.9, 1.6, -0.64], [s * 0.84, 2.58, -0.64], 0.035, 5);
    roof(o.paint, 2.58, 2.0, 1.75);
    for (let i = 0; i < 4; i++) m.use('licht', '#ffe9b8', 1, 0.8).box(0.2, 0.1, 0.05, { at: [-0.6 + i * 0.4, 2.48, 0.22], bevel: 0 }).set({ glow: 0 });
  } else if (o.cab === 'rund') {
    m.use('lack', 'H').tube([[0, -1.38, -1.75, 0.9, 0.66], [0, -1.2, -1.8, 0.98, 0.78], [0, -0.1, -1.8, 0.96, 0.78], [0, 0.14, -1.72, 0.84, 0.62]], 20, { ...along, boxy: 4.5 });
    glass(m, 1.3, 0.5, 0.05, [0, 1.78, 0.14], [-0.1, 0, 0]);
    for (const s of SIDES) glass(m, 0.05, 0.5, 0.86, [s * 0.96, 1.78, -0.64], [0, 0, 0]);
    roof('D', 2.56, 1.7, 1.3);
  } else {
    // Offen: Sitz, Hebel, Überrollbügel; beim Gitter zusätzlich Stäbe rundum
    m.use('lack', o.paint).box(1.8, 0.3, 1.5, { at: [0, 1.05, -0.64], bevel: 0.04 });
    m.use('stoff', '#3a3630').box(0.6, 0.16, 0.56, { at: [0, 1.35, -0.72], bevel: 0.05 }).box(0.6, 0.6, 0.14, { at: [0, 1.45, -1.02], rot: [-0.14, 0, 0], bevel: 0.05 });
    for (const s of SIDES) m.use('metall', STEEL).rod([s * 0.34, 1.3, -0.3], [s * 0.34, 1.72, -0.22], 0.025, 5).use('lack', '#a33022').lathe([[0, 0], [0.05, 0.05], [0, 0.1]], 8, { at: [s * 0.34, 1.7, -0.22] });
    posts(0.07, 'H');
    roof(o.cab === 'offen' ? 'H' : 'D', 2.6, 2.05, 1.8);
    if (o.cab === 'gitter') {
      for (const s of SIDES) for (let i = 0; i < 6; i++) m.use('metall', STEEL).rod([s * 0.9, 1.3, -1.2 + i * 0.22], [s * 0.86, 2.6, -1.2 + i * 0.22], 0.02, 4);
      for (let i = 0; i < 7; i++) m.use('metall', STEEL).rod([-0.72 + i * 0.24, 1.4, 0.04], [-0.72 + i * 0.24, 2.6, 0], 0.02, 4);
      for (const y of [1.7, 2.15]) for (const s of SIDES) m.use('metall', STEEL).rod([s * 0.89, y, -1.3], [s * 0.89, y, 0], 0.022, 4);
    } else m.use('stoff', 'T').box(1.9, 0.04, 1.5, { at: [0, 2.7, -0.64], bevel: 0 });
  }
  m.use('licht', '#ff9a2a', 1, 0.9).cylinder(0.09, 0.08, 0.15, 10, { at: [-0.6, 2.7, -1.0] }).set({ glow: 0 });
  for (const s of SIDES) lamp(m, s * 0.68, 2.44, 0.2);
}

function dozerRear(m: Mesh, kind: Dozer['rear'], paint: Paint): void {
  m.use('metall', STEEL).box(1.5, 0.34, 0.3, { at: [0, 0.72, -2.15], bevel: 0.05 });
  if (kind === 'reisser') for (const x of [-0.5, 0, 0.5]) m.use('metall', STEEL).box(0.13, 0.95, 0.2, { at: [x, 0.12, -2.48], top: [1, 1.2], shift: [0, 0.12], bevel: 0.03 });
  else if (kind === 'winde') {
    m.use('metall', '#7a7f80').cylinder(0.3, 0.3, 1.1, 14, { at: [-0.55, 1.15, -2.2], rot: [0, 0, -PI / 2], bevel: 0.03 });
    for (const s of SIDES) m.use('lack', paint).cylinder(0.42, 0.42, 0.1, 14, { at: [s * 0.62 - 0.05, 1.15, -2.2], rot: [0, 0, -PI / 2], bevel: 0.02 });
    m.use('metall', DARK).rod([0, 0.95, -2.5], [0, 0.5, -2.75], 0.03, 5);
  } else if (kind === 'kran') {
    m.use('lack', paint).cylinder(0.2, 0.18, 0.7, 10, { at: [0.5, 1.0, -1.95] }).rod([0.5, 1.7, -1.95], [0.35, 2.75, -2.5], 0.1, 7).rod([0.35, 2.75, -2.5], [-0.3, 2.35, -2.95], 0.08, 7);
    m.use('metall', DARK).rod([-0.3, 2.35, -2.95], [-0.3, 1.7, -2.95], 0.02, 4).lathe([[0, 0], [0.1, 0.08], [0.04, 0.22]], 8, { at: [-0.3, 1.5, -2.95] });
  } else if (kind === 'tank') {
    m.use('lack', '#4a6a7a').cylinder(0.36, 0.36, 1.5, 16, { at: [-0.75, 1.35, -2.1], rot: [0, 0, -PI / 2], bevel: 0.05 });
    for (const x of [-0.4, 0.4]) m.use('metall', STEEL).cylinder(0.375, 0.375, 0.07, 16, { at: [x, 1.35, -2.1], rot: [0, 0, -PI / 2], bevel: 0 });
  } else {
    m.use('holz', WOOD).box(1.5, 0.5, 0.6, { at: [0, 1.05, -2.15], bevel: 0.03 });
    for (let i = 0; i < 3; i++) m.use('metall', STEEL).rod([-0.4 + i * 0.4, 1.5, -2.2], [-0.55 + i * 0.5, 2.15, -2.3], 0.03, 5);
  }
}

function dozerBlade(o: Dozer): Mesh {
  const b = new Mesh();
  const stripes: Paint = o.paint === 'H' ? '#b98d2e' : o.paint;
  if (o.blade === 'pflug') {
    // Keilpflug: zwei Flächen, die in der Mitte spitz zusammenlaufen
    for (const s of SIDES) {
      const line: P2[] = [[0, 2.5], [1.85, 1.62], [1.85, 1.5], [0, 2.34]];
      const ring = (k: number): P2[] => (s > 0 ? line : [...line].reverse()).map(([x, z]): P2 => [s * x, z + k]);
      b.use('metall', '#6b6862').loft(ring(0), -0.52, ring(0.12), 0.72, { bevel: 0.02 });
      b.use('metall', '#8a8780').loft(ring(0.06), -0.6, ring(0.05), -0.42, { bevel: 0.01 });
      for (let i = 0; i < 4; i++) b.use('lack', i % 2 ? DARK : stripes).box(0.5, 0.12, 0.04, { at: [s * (0.25 + i * 0.46), 0.58, 2.5 - i * 0.22], rot: [0, s * 0.444, 0], bevel: 0 });
    }
    b.use('metall', '#8a8780').rod([0, -0.55, 2.52], [0, 0.74, 2.64], 0.07, 6);
  } else {
    const curve: [number, number, number][] = [[-0.5, 2.02, 0.35], [-0.18, 1.86, 0.1], [0.16, 1.82, -0.12], [0.48, 1.92, -0.38]];
    const w = o.blade === 'u' ? 2.5 : 3.5;
    for (const [y, z, tilt] of curve) b.use('metall', '#6b6862').box(w, 0.47, 0.1, { at: [0, y - 0.04, z], rot: [tilt, 0, 0], bevel: 0.02 });
    b.use('metall', '#8a8780').box(w + 0.06, 0.16, 0.12, { at: [0, -0.6, 2.12], rot: [0.5, 0, 0], bevel: 0.02 });
    if (o.blade === 'u') for (const s of SIDES) {
      b.use('metall', '#6b6862').box(0.75, 1.3, 0.1, { at: [s * 1.54, -0.52, 2.12], rot: [0, -s * 0.62, 0], bevel: 0.03 });
      b.use('metall', '#8a8780').box(0.78, 0.14, 0.13, { at: [s * 1.54, -0.6, 2.14], rot: [0, -s * 0.62, 0], bevel: 0.02 });
    } else for (const s of SIDES) b.use('metall', '#5d5a54').box(0.09, 1.35, 0.5, { at: [s * 1.76, -0.52, 1.95], bevel: 0.03 });
    if (o.blade === 'zaehne') for (let i = 0; i < 9; i++) b.use('metall', '#8a8780').box(0.16, 0.14, 0.5, { at: [-1.6 + i * 0.4, -0.6, 2.32], top: [0.6, 0.9], bevel: 0.02 });
    for (let i = 0; i < 8; i++) b.use('lack', i % 2 ? DARK : stripes).box(w / 8, 0.12, 0.03, { at: [-w / 2 + ((i + 0.5) * w) / 8, 0.7, 1.94], rot: [-0.38, 0, 0], bevel: 0 });
  }
  for (const s of SIDES) {
    b.use('lack', 'D').box(0.2, 0.26, 2.1, { at: [s * 1.62, -0.28, 0.85], bevel: 0.04 });
    b.use('metall', DARK).rod([s * 0.62, 0.55, 1.5], [s * 0.62, 0.3, 1.8], 0.055, 7);
    for (const x of [0.5, 1.1]) b.use('metall', '#5d5a54').box(0.09, 1.1, 0.16, { at: [s * x, -0.4, 1.74], bevel: 0.02 });
  }
  return b;
}

/** Bulldozer des Landes oder null, wenn es beim gemeinsamen bleibt. */
export function countryDozer(look: Look, livery: Livery, name: string): ModelSource | null {
  const o = DOZERS[look];
  if (!o) return null;
  const { gear, path, length } = buildRunningGear();
  const m = Object.assign(new Mesh(), { thrifty: true });
  for (const s of SIDES) m.use('gummi', '#0c0c0c').box(0.3, 0.62, 3.9, { at: [s * 1.27, 0.14, 0], bevel: 0 });
  m.use('lack', 'D').box(1.9, 0.6, 4.2, { at: [0, 0.4, 0], bevel: 0.06 });
  for (const s of SIDES) {
    m.use('lack', o.paint, 0.95).box(0.72, 0.1, 4.3, { at: [s * 1.27, 1.02, -0.05], bevel: 0.03 });
    m.use('lack', 'D').box(0.5, 0.34, 1.0, { at: [s * 1.3, 1.12, -1.35], bevel: 0.05 });
    for (let i = 0; i < 3; i++) m.use('metall', STEEL).box(0.08, 0.04, 0.34, { at: [s * 1.66, 0.55 + i * 0.22, -0.3], bevel: 0 });
    m.use('metall', DARK).rod([s * 0.62, 1.55, 1.5], [s * 0.62, 1.25, 2.2], 0.08, 8);
    lamp(m, s * 1.35, 1.25, -2.12, true);
  }
  dozerHood(m, o);
  dozerCabin(m, o);
  dozerRear(m, o.rear, o.paint);
  const at: P3 = [0, 0.62, 0.6];
  return {
    name, parts: [{ name: 'hull', mesh: m }, { name: 'blade', mesh: dozerBlade(o), at }, { name: 'gear', mesh: gear, extras: { path, length } }],
    surface: vehicleSurface({
      livery, dustHeight: 1.3, dustAmount: 0.75, alone: ['blade', 'gear'], place: { blade: at }, noBottom: ['hull'],
      soot: [{ part: 'hull', at: [0.42, 2.85, 1.2], radius: 0.5, strength: 0.9 }],
      decals: [{ part: 'hull', at: [0, 2.7, -0.4], normal: [0, 1, 0], up: [0, 0, 1], size: [1.6, 0.18], shape: 'streifen', color: 'team' }, ...SIDES.map((s) => number('hull', s as 1 | -1, [s * 1.56, 1.28, -1.35], '08'))],
    }),
  };
}
