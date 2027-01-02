/**
 * Truppentransporter und Spähwagen je Land, jeder mit eigenem Umriss: hoch auf großen Rädern, flach wie ein Boot, kantiger Kasten oder auf Ketten.
 * Turm, Mündung und Heckrampe liegen bei allen dort, wo es `src/data/units.ts` und das Spiel erwarten.
 */
import type { Look } from '../../src/data/construction.ts';
import { antenna, chassis, DARK, FORWARD, GLASS, hatch, shell, sight, skirts, smoke, STEEL } from './armour.ts';
import type { Part } from './glb.ts';
import { Mesh, type P2, type P3, type Paint } from './mesh.ts';
import type { ModelSource } from './model.ts';
import type { Decal, Livery } from './surface.ts';
import { SIDES } from './tank.ts';
import { lamp, number, vehicleSurface, wheel } from './vehicles.ts';

const { PI } = Math;
const along = { rot: FORWARD };
const DUST = '#6a6f4b';
const CANVAS = '#7d7048';
type Extras = { path: number[]; length: number };
type Mount = 'fern' | 'schild' | 'kegel' | 'kanone';

const twice = <T>(f: (s: 1 | -1) => T): T[] => SIDES.map((s) => f(s as 1 | -1));
const roofMark = (at: P3, size: [number, number]): Decal => ({ part: 'hull', at, normal: [0, 1, 0], up: [0, 0, 1], size, shape: 'streifen', color: 'team' });
const sideMark = (s: number, x: number, y: number, z: number): Decal => ({ part: 'hull', at: [s * x, y, z], normal: [s, 0, 0], up: [0, 1, 0], size: [0.34, 0.34], shape: 'raute', color: 'team' });

/* ---------- Bausteine ---------- */

function wheels(list: readonly number[], x: number, r: number, width: number): Mesh {
  const gear = new Mesh();
  for (const s of SIDES) for (const z of list) wheel(gear, s as 1 | -1, x, r, z, r, width);
  for (const z of list) gear.use('metall', DARK).rod([-x, r, z], [x, r, z], 0.08, 6);
  return gear;
}

/** Zwei Frontscheiben, geneigt um `lean`. */
function windscreen(m: Mesh, x: number, y: number, z: number, w: number, h: number, lean: number): void {
  for (const s of SIDES) m.use('glas', GLASS).box(w, h, 0.05, { at: [s * x, y, z], rot: [-lean, 0, 0], bevel: 0.01 });
}

/** Scheiben genau auf einer schrägen Fläche, die von (y0, z0) nach hinten oben zu (y1, z1) läuft. `from` und `to` sind Anteile davon. */
function slopeGlass(m: Mesh, [y0, z0]: P2, [y1, z1]: P2, from: number, to: number, xs: readonly number[], w: number): void {
  const [dy, dz] = [y1 - y0, z1 - z0];
  const length = Math.hypot(dy, dz);
  const [oy, oz] = [-dz / length, dy / length].map((v) => v * 0.02) as [number, number];
  for (const x of xs) {
    const at: P3 = [x, y0 + dy * from + oy, z0 + dz * from + oz];
    m.use('metall', DARK).box(w + 0.08, length * (to - from), 0.05, { at, rot: [-Math.atan2(-dz, dy), 0, 0], bevel: 0.01 });
    m.use('glas', GLASS).box(w, length * (to - from) - 0.08, 0.05, { at: [x, at[1] + (dy / length) * 0.04 + oy * 0.5, at[2] + (dz / length) * 0.04 + oz * 0.5], rot: [-Math.atan2(-dz, dy), 0, 0], bevel: 0 });
  }
}

/** Seitenfenster mit Schießklappe darunter. */
function sideWindow(m: Mesh, x: number, y: number, z: number, w: number, h: number, lean = 0.08): void {
  for (const s of SIDES) {
    m.use('metall', DARK).box(0.04, h + 0.08, w + 0.08, { at: [s * x, y - 0.04, z], rot: [0, 0, s * lean], bevel: 0.01 });
    m.use('glas', GLASS).box(0.05, h, w, { at: [s * (x + 0.006), y, z], rot: [0, 0, s * lean], bevel: 0 });
  }
}

const port = (m: Mesh, x: number, y: number, z: number, lean = 0.1): void => twice((s) => m.use('lack', 'D').cylinder(0.09, 0.08, 0.05, 10, { at: [s * x, y, z], rot: [0, 0, -s * (PI / 2 - lean)] }).use('glas', GLASS).box(0.03, 0.09, 0.24, { at: [s * (x - 0.02), y + 0.16, z], rot: [0, 0, s * lean], bevel: 0 })) && undefined;

const fender = (m: Mesh, x: number, y: number, z: number, length: number, w = 0.42): void => void twice((s) => m.use('lack', 'D').box(w, 0.06, length, { at: [s * x, y, z], bevel: 0.02 }).box(w, 0.06, 0.3, { at: [s * x, y - 0.13, z - length / 2 - 0.08], rot: [-0.8, 0, 0], bevel: 0.02 }));

function lamps(m: Mesh, front: P3, back: P3): void {
  twice((s) => {
    lamp(m, s * front[0], front[1], front[2]);
    lamp(m, s * back[0], back[1], back[2], true);
  });
}

const spare = (m: Mesh, at: P3, rot: P3, r = 0.42): void => void m.use('gummi', '#1d1d1c').cylinder(r, r, 0.2, 16, { at, rot, bevel: 0.05 }).use('lack', 'D').cylinder(r * 0.5, r * 0.46, 0.23, 12, { at, rot });
const pack = (m: Mesh, x: number, y: number, z: number, w: number, h: number, d: number, paint: Paint = CANVAS): void => void m.use('stoff', paint).box(w, h, d, { at: [x, y, z], bevel: Math.min(w, h, d) * 0.3 });
const cans = (m: Mesh, x: number, y: number, z: number, n: number): void => void twice((s) => Array.from({ length: n }, (_, i) => m.use('lack', DUST).box(0.14, 0.36, 0.25, { at: [s * x, y, z + i * 0.3], bevel: 0.03 })));

/** Waffe auf dem Dach. Die Mündung liegt bei allen gleich weit vorn. */
function mount(kind: Mount, k = 1): Mesh {
  const t = new Mesh();
  const gun = (x: number, y: number, r: number, to = 1.25): void => {
    t.use('metall', DARK).box(3 * r + 0.04, 4 * r + 0.02, 0.56, { at: [x, y - 2 * r, 0.16], bevel: 0.02 }).cylinder(r, r * 0.86, to - 0.4, 8, { at: [x, y, 0.4], ...along, bevel: 0 }).cylinder(r * 1.5, r * 1.4, 0.13, 8, { at: [x, y, to - 0.1], ...along, bevel: 0 });
  };
  t.use('metall', DARK).cylinder(0.5 * k, 0.47 * k, 0.07, 20, { at: [0, -0.02, 0] });
  if (kind === 'fern') {
    t.use('lack', 'D').box(0.36 * k, 0.26 * k, 0.42 * k, { at: [0, 0.04, -0.05], bevel: 0.04 }).box(0.08, 0.34 * k, 0.5 * k, { at: [-0.24 * k, 0.1, 0.06], bevel: 0.02 });
    gun(0, 0.34 * k, 0.045 * k);
    t.use('lack', DUST).box(0.22, 0.24, 0.32, { at: [0.28 * k, 0.16, 0.05], bevel: 0.03 });
    sight(t, -0.1, 0.42 * k, -0.12, 0.8 * k);
  } else if (kind === 'schild') {
    for (let i = 0; i < 7; i++) {
      const a = -2.1 + i * 0.7;
      if (i !== 3) t.use('lack', 'H', i % 2 ? 0.92 : 1.03).box(0.37 * k, 0.46 * k, 0.05, { at: [Math.sin(a) * 0.52 * k, 0.04, Math.cos(a) * 0.52 * k], rot: [-0.12, a, 0], bevel: 0.02 });
    }
    gun(0, 0.3 * k, 0.042 * k);
    t.use('lack', DUST).box(0.2, 0.22, 0.26, { at: [0.22 * k, 0.16, 0.08], bevel: 0.02 });
  } else if (kind === 'kegel') {
    t.use('lack', 'H').lathe([[0.62 * k, 0.03], [0.58 * k, 0.16], [0.36 * k, 0.46 * k], [0.3 * k, 0.5 * k], [0, 0.52 * k]], 22);
    gun(0, 0.28 * k, 0.062 * k, 1.35);
    gun(0.17 * k, 0.26 * k, 0.035 * k, 1.0);
    hatch(t, -0.06, 0.5 * k, -0.06, 0.19 * k, 5, 0.06);
    sight(t, -0.3 * k, 0.3 * k, 0.18, 0.6 * k);
  } else {
    t.use('lack', 'H').loft([[-0.56, -0.7], [0.56, -0.7], [0.46, 0.5], [-0.46, 0.5]].map(([x, z]): P2 => [x! * k, z! * k]), 0.03, [[-0.44, -0.6], [0.44, -0.6], [0.32, 0.24], [-0.32, 0.24]].map(([x, z]): P2 => [x! * k, z! * k]), 0.48 * k, { bevel: 0.04 });
    gun(0, 0.28 * k, 0.07 * k, 1.5);
    hatch(t, 0.14 * k, 0.48 * k, -0.25 * k, 0.18 * k, 5, 0.06);
    sight(t, -0.2 * k, 0.46 * k, -0.05, 0.7 * k);
    smoke(t, 0.52 * k, 0.16, 0.05, 2, 0.8);
  }
  return t;
}

/* ---------- Truppentransporter ---------- */

interface Carrier {
  gear: Mesh;
  extras?: Extras;
  mount: Mount;
  /** Höhe des Dachs, auf dem der Turm sitzt, und seine Lage nach vorn. */
  deck: number;
  turretZ: number;
  /** Lage der Abzeichen an der Seite. */
  flank: [x: number, y: number, z: number];
}

/** Heck bei allen gleich: dunkler Laderaum mit Bänken, davor klappt die Rampe herunter. */
function stern(m: Mesh, ramp: Mesh, w = 1.75): void {
  m.use('lack', 'H').box(w + 0.5, 1.28, 0.12, { at: [0, 0.8, -2.66], bevel: 0.03 });
  m.use('metall', '#0c0d0e').box(w - 0.12, 1.06, 0.05, { at: [0, 0.88, -2.73], bevel: 0 });
  twice((s) => m.use('stoff', '#5b5134').box(0.34, 0.1, 0.03, { at: [s * 0.58, 1.2, -2.755], bevel: 0 }));
  m.use('licht', '#ff5a3a', 1, 1.1).box(0.4, 0.05, 0.03, { at: [0, 1.82, -2.755], bevel: 0 }).set({ glow: 0 });
  ramp.use('lack', 'D').box(w, 1.1, 0.08, { at: [0, 0, 0], bevel: 0.03 });
  twice((s) => ramp.use('metall', STEEL).rod([s * 0.75, 0.09, -0.08], [s * 0.75, 0.99, -0.06], 0.03, 5));
  for (let i = 0; i < 5; i++) ramp.use('metall', DARK).box(w - 0.45, 0.05, 0.03, { at: [0, 0.14 + i * 0.19, 0.05], bevel: 0 });
}

const roofHatches = (m: Mesh, y: number, z: number): void => void twice((s) => m.use('lack', 'D').box(0.78, 0.06, 1.25, { at: [s * 0.44, y, z], bevel: 0.02 }).use('metall', DARK).box(0.05, 0.05, 0.3, { at: [s * 0.12, y + 0.05, z + 0.3], bevel: 0 }));

type Draw = (m: Mesh) => Carrier;

/** Türkei: hohes Minenschutzfahrzeug mit V-Rumpf, kurzer Haube und großen Scheiben auf vier Riesenrädern. */
const minehull: Draw = (m) => {
  m.use('lack', 'D');
  shell(m, [[0.35, -2.6], [0.35, 1.9], [0.3, 2.3]], 0.62, [[1.2, -2.7], [1.2, 1.1], [0.95, 2.4]], [1.22, 1.22, 1.12], 0.04);
  m.use('lack', 'H');
  shell(m, [[1.24, -2.7], [1.24, 0.8], [1.18, 1.25]], 1.2, [[1.08, -2.62], [1.08, 0.5], [1.04, 0.72]], 2.24, 0.06);
  shell(m, [[1.1, 1.0], [1.05, 1.9], [0.92, 2.72]], 1.06, [[1.02, 0.95], [0.95, 1.85], [0.8, 2.6]], [1.66, 1.6, 1.44], 0.07);
  windscreen(m, 0.5, 1.7, 1.03, 0.9, 0.5, 0.47);
  for (const z of [0.45, -0.3, -1.05, -1.8]) sideWindow(m, 1.17, 1.72, z, 0.5, 0.28, 0.15);
  for (const z of [0.45, -0.3, -1.05, -1.8]) twice((s) => m.use('lack', 'D').cylinder(0.08, 0.08, 0.05, 9, { at: [s * 1.24, 1.5, z], rot: [0, 0, (-s * PI) / 2] }));
  for (let i = 0; i < 6; i++) m.use('metall', DARK).box(0.08, 0.36, 0.05, { at: [-0.4 + i * 0.16, 1.02, 2.68], bevel: 0 });
  m.use('metall', DARK).box(2.2, 0.26, 0.2, { at: [0, 0.74, 2.74], bevel: 0.05 });
  fender(m, 1.18, 1.52, 1.72, 1.35, 0.46);
  twice((s) => {
    m.use('lack', 'D').box(0.34, 0.42, 0.95, { at: [s * 1.16, 0.72, -0.35], bevel: 0.04 });
    for (const y of [0.55, 0.82]) m.use('metall', STEEL).box(0.16, 0.04, 0.6, { at: [s * 1.38, y, 0.52], bevel: 0 });
    m.use('metall', DARK).rod([s * 1.05, 1.75, 0.9], [s * 1.34, 1.85, 1.02], 0.018, 4).box(0.06, 0.3, 0.16, { at: [s * 1.36, 1.7, 1.03], bevel: 0.015 });
  });
  roofHatches(m, 2.24, -1.6);
  spare(m, [0.35, 2.42, -0.75], [0, 0, 0]);
  lamps(m, [0.72, 1.02, 2.72], [1.05, 1.0, -2.74]);
  antenna(m, 0.9, 2.24, -2.3, 1.6);
  return { gear: wheels([-1.72, 1.72], 1.18, 0.72, 0.5), mount: 'fern', deck: 2.24, turretZ: 0.15, flank: [1.235, 1.36, -2.15] };
};

/** Russland: flacher, langer Rumpf wie ein Boot mit spitzem Bug, acht Rädern und kegelförmigem Turm. */
const boat8: Draw = (m) => {
  m.use('lack', 'H');
  shell(m, [[0.9, -2.7], [0.98, 1.5], [0.3, 2.75]], [0.78, 0.72, 1.05], [[1.36, -2.72], [1.38, 1.3], [0.42, 3.0]], [1.3, 1.28, 1.34], 0.04);
  shell(m, [[1.36, -2.72], [1.38, 1.3], [0.42, 3.0]], [1.3, 1.28, 1.34], [[1.02, -2.62], [0.98, 0.9], [0.5, 1.75]], [2.08, 2.08, 1.86], 0.04);
  slopeGlass(m, [1.34, 3.0], [1.86, 1.75], 0.66, 0.88, [-0.26, 0.26], 0.4);
  for (const z of [0.5, -0.35, -1.2, -2.0]) port(m, 1.24, 1.62, z, 0.45);
  // Wellenbrecher am Bug, Auspuffkästen hinten
  m.use('lack', 'D').box(1.9, 0.06, 0.75, { at: [0, 1.5, 2.3], rot: [0.36, 0, 0], bevel: 0.02 });
  twice((s) => {
    m.use('lack', 'D').box(0.3, 0.3, 1.5, { at: [s * 1.16, 1.86, -1.85], bevel: 0.05 });
    m.use('metall', '#4d4038').cylinder(0.1, 0.1, 0.4, 9, { at: [s * 1.16, 2.0, -2.9], ...along });
    m.use('lack', 'D').box(0.05, 0.5, 0.62, { at: [s * 1.34, 0.95, -0.12], bevel: 0.02 });
    for (const z of [-2.1, -1.02, 0.78, 1.86]) m.use('lack', 'D').box(0.36, 0.05, 0.95, { at: [s * 1.28, 1.26, z], bevel: 0.02 });
  });
  m.use('holz', '#6b5232').cylinder(0.11, 0.1, 2.4, 9, { at: [-1.44, 1.42, -1.6], ...along });
  roofHatches(m, 2.08, -1.6);
  lamps(m, [0.78, 1.45, 2.32], [1.1, 1.05, -2.76]);
  antenna(m, -0.8, 2.08, -0.9, 1.7);
  return { gear: wheels([-2.1, -1.02, 0.78, 1.86], 1.16, 0.55, 0.42), mount: 'kegel', deck: 2.08, turretZ: 0.35, flank: [1.3, 1.5, 0.95] };
};

/** Europa: Fahrmodul vorn, dahinter ein großer kantiger Kampfraum mit Spalt dazwischen, acht Räder. */
const modular: Draw = (m) => {
  m.use('lack', 'D').box(2.1, 0.55, 5.3, { at: [0, 0.68, 0], bevel: 0.06 });
  m.use('lack', 'H');
  shell(m, [[1.24, 0.95], [1.22, 2.0], [0.98, 2.85]], [1.1, 1.1, 1.0], [[1.16, 0.95], [1.1, 1.2], [0.85, 2.3]], [2.0, 2.0, 1.5], 0.05);
  // Kampfraum: breiter und höher als der Rest
  shell(m, [[1.4, -2.72], [1.4, 0.4], [1.3, 0.78]], 1.14, [[1.28, -2.66], [1.28, 0.32], [1.18, 0.66]], 2.2, 0.07);
  m.use('metall', DARK).box(2.1, 0.9, 0.2, { at: [0, 1.1, 0.86], bevel: 0 });
  twice((s) => {
    for (let i = 0; i < 4; i++) m.use('lack', 'H', i % 2 ? 0.9 : 1.05).box(0.1, 0.78, 0.72, { at: [s * 1.39, 1.24, -2.28 + i * 0.78], rot: [0, 0, s * 0.11], bevel: 0.03 });
    m.use('glas', GLASS).box(0.05, 0.2, 0.32, { at: [s * 1.17, 1.66, 1.35], rot: [0, 0, s * 0.1], bevel: 0 });
    for (const z of [-2.0, -0.85, 0.85, 2.0]) m.use('lack', 'D').box(0.34, 0.05, 1.0, { at: [s * 1.26, 1.28, z], bevel: 0.02 });
  });
  windscreen(m, 0.34, 1.72, 1.86, 0.42, 0.16, 1.12);
  m.use('lack', 'D').box(0.9, 0.07, 0.8, { at: [-0.5, 1.78, 1.62], rot: [0.42, 0, 0], bevel: 0.02 });
  m.use('metall', DARK).box(1.0, 0.24, 0.12, { at: [0, 0.86, 2.82], bevel: 0.03 });
  roofHatches(m, 2.2, -1.7);
  smoke(m, 1.1, 2.1, 0.2, 4);
  pack(m, 0, 2.2, -2.45, 2.0, 0.24, 0.3, '#5f6348');
  lamps(m, [0.85, 1.12, 2.74], [1.15, 1.0, -2.76]);
  antenna(m, 1.05, 2.2, -2.3, 1.5);
  return { gear: wheels([-2.0, -0.85, 0.85, 2.0], 1.18, 0.6, 0.44), mount: 'fern', deck: 2.2, turretZ: -0.15, flank: [1.45, 1.72, -2.28] };
};

/** Arabien: langer Wüstenlaster mit Panzerkasten, Motorhaube, sechs Rädern und Dachgepäck. */
const desertTruck: Draw = (m) => {
  m.use('metall', DARK).box(1.5, 0.3, 5.2, { at: [0, 0.66, 0], bevel: 0.04 });
  m.use('lack', 'H').box(2.5, 1.3, 3.55, { at: [0, 0.9, -0.95], top: [0.93, 0.98], bevel: 0.06 });
  shell(m, [[1.02, 0.75], [1.0, 1.8], [0.9, 2.7]], 0.92, [[0.98, 0.75], [0.94, 1.8], [0.8, 2.62]], [1.56, 1.5, 1.4], 0.08);
  windscreen(m, 0.52, 1.62, 0.84, 0.94, 0.46, 0.1);
  for (const z of [0.3, -0.45, -1.2, -1.95]) sideWindow(m, 1.2, 1.66, z, 0.56, 0.32, 0.06);
  twice((s) => {
    m.use('lack', 'H', 0.94).box(0.06, 0.62, 0.72, { at: [s * 1.25, 0.96, 0.3], bevel: 0.02 });
    m.use('metall', STEEL).box(0.3, 0.05, 1.1, { at: [s * 1.2, 0.62, 0.4], bevel: 0 });
    m.use('metall', DARK).rod([s * 1.05, 1.6, 0.8], [s * 1.36, 1.72, 0.95], 0.018, 4).box(0.06, 0.32, 0.17, { at: [s * 1.38, 1.56, 0.96], bevel: 0.015 });
  });
  for (let i = 0; i < 7; i++) m.use('metall', DARK).box(1.1, 0.035, 0.04, { at: [0, 0.98 + i * 0.06, 2.7], bevel: 0 });
  m.use('metall', DARK).box(2.1, 0.22, 0.22, { at: [0, 0.68, 2.78], bevel: 0.05 }).rod([-0.8, 0.9, 2.86], [-0.8, 1.4, 2.8], 0.04, 6).rod([0.8, 0.9, 2.86], [0.8, 1.4, 2.8], 0.04, 6).rod([-0.8, 1.4, 2.8], [0.8, 1.4, 2.8], 0.04, 6);
  fender(m, 1.14, 1.3, 1.78, 1.2, 0.44);
  fender(m, 1.24, 1.34, -1.4, 2.3, 0.3);
  // Dachkorb mit Zelten, Wasser und Sandblechen
  for (const z of [-2.5, -0.75]) m.use('metall', STEEL).rod([-1.1, 2.44, z], [1.1, 2.44, z], 0.025, 5);
  twice((s) => m.use('metall', STEEL).rod([s * 1.1, 2.44, -2.5], [s * 1.1, 2.44, -0.75], 0.025, 5).rod([s * 1.1, 2.2, -2.5], [s * 1.1, 2.44, -2.5], 0.025, 5).rod([s * 1.1, 2.2, -0.75], [s * 1.1, 2.44, -0.75], 0.025, 5));
  pack(m, -0.5, 2.2, -1.9, 0.9, 0.32, 1.0);
  pack(m, 0.55, 2.2, -2.05, 0.8, 0.26, 0.7, '#a58a58');
  for (let i = 0; i < 3; i++) m.use('lack', i ? DUST : '#4a6a7a').box(0.24, 0.36, 0.14, { at: [0.3 + i * 0.28, 2.2, -1.1], bevel: 0.03 });
  twice((s) => m.use('blech', '#8f8a78').box(0.05, 0.3, 1.5, { at: [s * 1.3, 1.16, -1.55], bevel: 0.01 }));
  lamps(m, [0.72, 1.06, 2.72], [1.05, 1.0, -2.76]);
  antenna(m, 1.0, 2.2, -2.5, 1.7);
  return { gear: wheels([-2.0, -0.8, 1.78], 1.16, 0.62, 0.44), mount: 'schild', deck: 2.2, turretZ: 0.15, flank: [1.285, 1.1, -0.42] };
};

/** Indien: niedriger Schützenpanzer auf Ketten mit spitzem Rippenbug und rundem Turm. */
const pointed: Draw = (m) => {
  const { gear, extras } = chassis(m);
  m.use('lack', 'H');
  shell(m, [[1.6, -2.7], [1.6, 1.2], [0.75, 2.6]], [0.95, 0.95, 0.85], [[1.56, -2.7], [1.5, 0.9], [0.7, 2.5]], [1.5, 1.5, 1.02], 0.04);
  shell(m, [[1.5, -2.7], [1.45, 0.3], [1.2, 1.3]], [1.48, 1.48, 1.42], [[1.18, -2.6], [1.1, 0.1], [0.85, 0.75]], 2.06, 0.05);
  for (let i = 0; i < 7; i++) m.use('lack', 'H', 0.9).box(1.9 - i * 0.05, 0.05, 0.07, { at: [0, 1.46 - i * 0.07, 1.25 + i * 0.19], rot: [0.32, 0, 0], bevel: 0.01 });
  skirts(m, 1.66, 0.62, 0.5, -2.2, 2.0, 7, {});
  for (const z of [0.1, -0.7, -1.5, -2.25]) port(m, 1.37, 1.72, z, 0.55);
  hatch(m, -0.5, 1.5, 1.0, 0.24, 3, 0.06);
  roofHatches(m, 2.06, -1.75);
  twice((s) => m.use('lack', DUST).box(0.24, 0.24, 1.0, { at: [s * 1.5, 1.5, -1.9], bevel: 0.05 }));
  m.use('holz', '#6b5232').cylinder(0.12, 0.11, 2.3, 9, { at: [-1.15, 1.42, -2.82], rot: [0, 0, -PI / 2] });
  lamps(m, [0.95, 1.16, 1.98], [1.35, 1.2, -2.76]);
  antenna(m, 0.9, 2.06, -2.2, 1.7);
  return { gear, extras, mount: 'kegel', deck: 2.06, turretZ: -0.1, flank: [1.72, 0.86, 0.7] };
};

/** Pakistan: schlichter Kettenkasten mit schräger Front, Schwallbrett und Waffenständen auf dem Dach. */
const trackedBox: Draw = (m) => {
  const { gear, extras } = chassis(m);
  m.use('lack', 'H');
  shell(m, [[1.58, -2.7], [1.58, 1.7], [1.52, 2.35]], [0.92, 0.92, 0.8], [[1.56, -2.68], [1.56, 1.05], [1.5, 1.35]], [2.1, 2.1, 1.98], 0.05);
  m.use('lack', 'D').box(2.5, 0.07, 0.9, { at: [0, 1.28, 2.0], rot: [0.95, 0, 0], bevel: 0.02 });
  for (let i = 0; i < 5; i++) m.use('metall', STEEL).box(0.05, 0.04, 0.85, { at: [-1.0 + i * 0.5, 1.33, 2.04], rot: [0.95, 0, 0], bevel: 0 });
  skirts(m, 1.64, 0.62, 0.46, -2.15, 1.9, 5, { rubber: '#1d1d1c' });
  twice((s) => {
    for (let i = 0; i < 4; i++) m.use('lack', 'H', i % 2 ? 0.9 : 1.04).box(0.1, 0.62, 0.88, { at: [s * 1.6, 1.28, -2.15 + i * 0.95], bevel: 0.03 });
    m.use('metall', '#7d8178').cylinder(0.14, 0.14, 0.05, 10, { at: [s * 1.0, 2.12, 0.75], bevel: 0.01 });
  });
  // Zweiter Waffenstand hinten links, Gepäck rechts
  m.use('lack', 'D').box(0.06, 0.36, 0.5, { at: [-1.15, 2.1, -1.7], bevel: 0.01 }).box(0.06, 0.36, 0.5, { at: [-0.65, 2.1, -1.7], bevel: 0.01 });
  m.use('metall', DARK).cylinder(0.035, 0.03, 0.8, 7, { at: [-0.9, 2.44, -1.6], ...along, bevel: 0 }).box(0.1, 0.13, 0.4, { at: [-0.9, 2.36, -1.75], bevel: 0.02 });
  pack(m, 0.75, 2.1, -2.1, 1.1, 0.3, 0.8);
  pack(m, 0.6, 2.1, -1.35, 0.8, 0.22, 0.5, '#8f8258');
  m.use('lack', 'D').box(1.3, 0.05, 1.0, { at: [0.0, 2.1, -0.95], bevel: 0.015 });
  lamps(m, [1.28, 1.5, 1.86], [1.35, 1.2, -2.76]);
  antenna(m, 1.3, 2.1, -2.5, 1.6);
  return { gear, extras, mount: 'schild', deck: 2.1, turretZ: 0.25, flank: [1.66, 1.58, -1.2] };
};

/** Japan: glatter Keil mit einer langen Frontfläche, senkrechten Flanken und aufgesetzten Platten, acht Räder. */
const wedge8: Draw = (m) => {
  m.use('lack', 'D').box(2.0, 0.5, 5.1, { at: [0, 0.68, -0.05], bevel: 0.05 });
  m.use('lack', 'H');
  shell(m, [[1.3, -2.72], [1.3, 1.5], [1.1, 2.85]], [1.12, 1.12, 0.98], [[1.24, -2.68], [1.22, 0.35], [1.2, 0.4]], [2.14, 2.14, 2.12], 0.03);
  twice((s) => {
    for (let i = 0; i < 5; i++) m.use('lack', 'H', i % 2 ? 0.92 : 1.04).box(0.12, 0.44 + (i % 2) * 0.1, 0.64, { at: [s * 1.34, 1.2, -2.35 + i * 0.7], bevel: 0.025 });
    for (let i = 0; i < 3; i++) m.use('metall', DARK).box(0.1, 0.05, 0.5, { at: [s * 1.29, 1.95, -2.1 + i * 0.85], bevel: 0 });
    for (const z of [-2.0, -0.8, 0.7, 1.9]) m.use('lack', 'D').box(0.3, 0.05, 1.02, { at: [s * 1.24, 1.2, z], bevel: 0.01 });
    // Schmale Lichtschlitze in der Front
    m.use('licht', '#dff1ff', 1, 0.9).box(0.42, 0.06, 0.04, { at: [s * 0.72, 1.16, 2.78], bevel: 0 }).set({ glow: 0 });
    m.use('lack', 'H', 0.9).box(0.8, 0.05, 0.9, { at: [s * 0.58, 1.44, 1.86], rot: [0.44, 0, 0], bevel: 0.015 });
  });
  windscreen(m, 0.32, 1.83, 1.1, 0.5, 0.18, 1.1);
  m.use('lack', 'D').box(1.1, 0.06, 0.12, { at: [0, 1.0, 2.84], bevel: 0.02 });
  roofHatches(m, 2.14, -1.75);
  smoke(m, 1.05, 2.06, 0.5, 4);
  m.use('lack', 'D').box(0.5, 0.2, 0.5, { at: [0.65, 2.14, -0.75], bevel: 0.04 });
  lamps(m, [1.0, 1.05, 2.76], [1.1, 1.05, -2.76]);
  antenna(m, 0.95, 2.14, -2.4, 1.4);
  antenna(m, -0.95, 2.14, -2.4, 1.4);
  return { gear: wheels([-2.0, -0.8, 0.7, 1.9], 1.14, 0.56, 0.42), mount: 'fern', deck: 2.14, turretZ: -0.1, flank: [1.41, 1.42, -0.95] };
};

/** Afrika: hoher, schmaler Busch-Transporter mit offenem Dach, Fensterreihe und Wassertank. */
const bushBus: Draw = (m) => {
  m.use('lack', 'D');
  shell(m, [[0.25, -2.6], [0.25, 1.1]], 0.74, [[1.0, -2.7], [1.0, 1.15]], 1.3, 0.04);
  m.use('lack', 'H');
  twice((s) => m.use('lack', 'H').box(0.1, 0.96, 3.75, { at: [s * 1.02, 1.26, -0.82], rot: [0, 0, s * 0.03], bevel: 0.02 }));
  m.box(2.1, 0.96, 0.12, { at: [0, 1.26, 1.04], bevel: 0.02 }).box(2.1, 0.1, 3.7, { at: [0, 1.24, -0.82], bevel: 0 });
  // Offenes Dach: Bänke, Überrollbügel und Plane, vorn ein festes Dach unter der Waffe
  m.box(2.14, 0.1, 1.35, { at: [0, 2.14, 0.4], bevel: 0.03 });
  twice((s) => m.use('stoff', '#5b5134').box(0.42, 0.12, 2.4, { at: [s * 0.68, 1.62, -1.5], bevel: 0.03 }));
  for (const z of [-0.45, -1.2, -1.95, -2.6]) m.use('metall', STEEL).rod([-1.0, 2.18, z], [-0.7, 2.5, z], 0.035, 6).rod([-0.7, 2.5, z], [0.7, 2.5, z], 0.035, 6).rod([0.7, 2.5, z], [1.0, 2.18, z], 0.035, 6);
  m.use('stoff', '#8a7a4c').box(1.5, 0.05, 1.3, { at: [0, 2.52, -2.0], bevel: 0.01 });
  for (const z of [0.55, -0.12, -0.8, -1.48, -2.15]) sideWindow(m, 1.07, 1.62, z, 0.48, 0.34, 0.03);
  windscreen(m, 0.46, 1.6, 1.11, 0.8, 0.42, 0.03);
  shell(m.use('lack', 'H'), [[0.8, 1.0], [0.78, 1.9], [0.7, 2.68]], 0.98, [[0.74, 1.0], [0.72, 1.9], [0.6, 2.6]], [1.58, 1.54, 1.46], 0.08);
  for (let i = 0; i < 6; i++) m.use('metall', DARK).box(0.07, 0.34, 0.05, { at: [-0.35 + i * 0.14, 1.06, 2.66], bevel: 0 });
  m.use('metall', DARK).box(2.1, 0.24, 0.18, { at: [0, 0.78, 2.78], bevel: 0.04 });
  fender(m, 1.04, 1.6, 1.78, 1.3, 0.5);
  fender(m, 1.14, 1.56, -1.7, 1.4, 0.4);
  twice((s) => m.use('lack', s > 0 ? '#4a6a7a' : DUST).cylinder(0.2, 0.2, 1.1, 12, { at: [s * 1.18, 1.0, -0.55], ...along }));
  spare(m, [1.2, 1.35, 0.85], [0, 0, -PI / 2], 0.44);
  lamps(m, [0.56, 1.06, 2.7], [0.85, 1.0, -2.76]);
  antenna(m, -0.9, 2.2, 0.2, 1.7);
  return { gear: wheels([-1.72, 1.78], 1.12, 0.76, 0.46), mount: 'schild', deck: 2.22, turretZ: 0.4, flank: [0.92, 1.18, 0.0] };
};

/** Südamerika: schwimmfähiger Sechsrad-Panzer mit rundem Bootsbug, Blattwerk und Schwallbrett. */
const river: Draw = (m) => {
  m.use('lack', 'H').tube([[0, -2.7, -1.35, 1.15, 0.5], [0, -1.2, -1.34, 1.25, 0.56], [0, 1.0, -1.34, 1.22, 0.54], [0, 2.0, -1.38, 1.0, 0.42], [0, 2.65, -1.45, 0.62, 0.24], [0, 2.85, -1.48, 0.25, 0.1]], 22, { ...along, boxy: 4 });
  shell(m, [[1.2, -2.7], [1.18, 0.9], [0.8, 1.9]], [1.5, 1.5, 1.5], [[0.96, -2.6], [0.92, 0.6], [0.6, 1.15]], [2.1, 2.1, 2.0], 0.06);
  m.use('lack', 'D').box(1.7, 0.06, 0.7, { at: [0, 1.74, 2.15], rot: [0.5, 0, 0], bevel: 0.02 });
  windscreen(m, 0.4, 1.76, 1.52, 0.44, 0.2, 0.95);
  for (const z of [0.5, -0.4, -1.3, -2.1]) port(m, 1.1, 1.72, z, 0.38);
  twice((s) => {
    m.use('lack', 'D').box(0.34, 0.05, 2.1, { at: [s * 1.2, 1.3, -1.25], bevel: 0.02 }).box(0.34, 0.05, 1.1, { at: [s * 1.2, 1.3, 1.5], bevel: 0.02 });
    m.use('metall', '#4d4038').cylinder(0.08, 0.08, 1.2, 9, { at: [s * 1.2, 1.7, -0.9], ...along });
  });
  m.use('holz', '#6b5232').cylinder(0.12, 0.11, 2.6, 9, { at: [1.34, 1.46, -2.4], ...along });
  for (let i = 0; i < 16; i++) {
    const [x, z] = [Math.sin(i * 2.4) * (0.45 + (i % 4) * 0.16), -1.3 + Math.cos(i * 2.4) * (0.5 + (i % 3) * 0.3)];
    m.use('stoff', ['#3f5a2a', '#5a6f33', '#2f4522'][i % 3]!).box(0.55, 0.03, 0.13, { at: [x, 2.14 + (i % 3) * 0.05, z], rot: [0.25, i, 0.22], bevel: 0 });
  }
  lamps(m, [0.62, 1.5, 2.48], [1.0, 1.05, -2.76]);
  antenna(m, 0.8, 2.1, -2.3, 1.7);
  return { gear: wheels([-1.75, -0.62, 1.5], 1.12, 0.6, 0.44), mount: 'kanone', deck: 2.1, turretZ: 0.3, flank: [1.27, 1.42, -0.1] };
};

const CARRIERS: Partial<Record<Look, Draw>> = {
  tuerkei: minehull, russland: boat8, europa: modular, arabien: desertTruck, indien: pointed, pakistan: trackedBox, japan: wedge8, afrika: bushBus, suedamerika: river,
};

/** Truppentransporter des Landes oder null, wenn es beim gemeinsamen bleibt. */
export function countryCarrier(look: Look, livery: Livery | undefined, name: string): ModelSource | null {
  const draw = CARRIERS[look];
  if (!draw) return null;
  const [m, ramp] = [new Mesh(), new Mesh()];
  const c = draw(m);
  stern(m, ramp, look === 'afrika' ? 1.55 : 1.75);
  const hinge: P3 = [0, 0.86, -2.81];
  const at: P3 = [0, c.deck, c.turretZ];
  const [fx, fy, fz] = c.flank;
  const parts: Part[] = [{ name: 'hull', mesh: m }, { name: 'blade', mesh: ramp, at: hinge }, { name: 'turret', mesh: mount(c.mount, 1.12), at }, { name: 'gear', mesh: c.gear, ...(c.extras && { extras: c.extras }) }];
  return {
    name, parts,
    surface: vehicleSurface({
      livery, dustHeight: 1.3, noBottom: ['hull'], place: { turret: at, blade: hinge }, alone: ['blade', ...(c.extras ? ['gear'] : [])],
      soot: [{ part: 'turret', at: [0, c.deck + 0.35, c.turretZ + 1.3], radius: 0.35, strength: 0.6 }],
      decals: [roofMark([0, c.deck + 0.05, c.turretZ - 1.0], [1.4, 0.18]), ...twice((s) => sideMark(s, fx, fy, fz)), ...twice((s) => number('hull', s, [s * fx, fy, fz - 0.45], '62'))],
    }),
  };
}

/* ---------- Spähwagen ---------- */

interface Scout {
  wheels: readonly number[];
  r: number;
  x?: number;
  mount: Mount;
  flank: [x: number, y: number, z: number];
}
type DrawScout = (m: Mesh) => Scout;

const bumper = (m: Mesh, z = 2.02): void => void m.use('metall', DARK).box(1.8, 0.2, 0.16, { at: [0, 0.54, z], bevel: 0.04 }).cylinder(0.06, 0.06, 1.2, 8, { at: [-0.6, 0.84, z + 0.06], rot: [0, 0, -PI / 2] });
const mirrors = (m: Mesh, y: number, z: number): void => void twice((s) => m.use('metall', DARK).rod([s * 0.82, y, z], [s * 1.1, y + 0.1, z + 0.08], 0.015, 4).box(0.05, 0.2, 0.13, { at: [s * 1.11, y + 0.02, z + 0.08], bevel: 0.015 }));

/** Türkei: gewölbter Rumpf mit Bootsbug auf großen Rädern. */
const roundNose: DrawScout = (m) => {
  m.use('lack', 'H').tube([[0, -1.95, -1.02, 0.82, 0.34], [0, -1.5, -1.0, 0.98, 0.42], [0, 0.6, -1.0, 0.98, 0.42], [0, 1.5, -1.0, 0.82, 0.34], [0, 2.02, -1.0, 0.5, 0.2]], 20, { ...along, boxy: 3.6 });
  shell(m, [[0.94, -1.85], [0.94, 0.4], [0.72, 1.35]], [1.26, 1.26, 1.2], [[0.76, -1.7], [0.74, 0.05], [0.52, 0.52]], 1.84, 0.08);
  slopeGlass(m, [1.2, 1.35], [1.84, 0.52], 0.4, 0.92, [-0.28, 0.28], 0.48);
  for (const z of [0.05, -0.65, -1.3]) sideWindow(m, 0.9, 1.44, z, 0.4, 0.24, 0.3);
  fender(m, 0.98, 1.22, 1.28, 0.9);
  fender(m, 0.98, 1.22, -1.28, 0.9);
  spare(m, [0, 1.3, -2.0], [-PI / 2, 0, 0], 0.38);
  bumper(m, 2.06);
  mirrors(m, 1.36, 0.85);
  lamps(m, [0.62, 1.02, 1.82], [0.66, 0.98, -1.96]);
  antenna(m, 0.6, 1.82, -1.5, 1.5);
  return { wheels: [1.28, -1.28], r: 0.6, x: 1.0, mount: 'fern', flank: [1.0, 1.0, -0.15] };
};

/** Russland: eckiger schwerer Geländewagen mit Haube und steiler Kabine. */
const tiger: DrawScout = (m) => {
  m.use('lack', 'H').box(1.96, 0.5, 3.85, { at: [0, 0.66, -0.02], bevel: 0.05 });
  m.box(1.9, 0.72, 2.45, { at: [0, 1.12, -0.72], top: [0.9, 0.95], bevel: 0.05 });
  m.box(1.7, 0.3, 1.35, { at: [0, 1.12, 1.18], top: [0.95, 0.94], bevel: 0.05 });
  windscreen(m, 0.42, 1.34, 0.54, 0.74, 0.36, 0.12);
  for (const z of [0.1, -0.68, -1.45]) sideWindow(m, 0.93, 1.38, z, 0.56, 0.3, 0.13);
  twice((s) => m.use('lack', 'H', 0.93).box(0.05, 0.4, 0.68, { at: [s * 1.0, 0.72, 0.06], bevel: 0.02 }).box(0.05, 0.4, 0.68, { at: [s * 1.0, 0.72, -0.7], bevel: 0.02 }));
  for (let i = 0; i < 5; i++) m.use('metall', DARK).box(0.9, 0.04, 0.04, { at: [0, 0.82 + i * 0.07, 1.92], bevel: 0 });
  fender(m, 1.0, 1.14, 1.25, 1.0);
  fender(m, 1.0, 1.14, -1.3, 1.0);
  spare(m, [0.3, 1.2, -2.02], [-PI / 2, 0, 0], 0.42);
  pack(m, 0, 1.84, -1.55, 1.3, 0.2, 0.6);
  bumper(m);
  mirrors(m, 1.4, 0.56);
  lamps(m, [0.7, 0.86, 1.94], [0.78, 0.86, -1.98]);
  antenna(m, -0.75, 1.84, -1.5, 1.6);
  return { wheels: [1.28, -1.3], r: 0.56, mount: 'kegel', flank: [1.03, 0.94, -1.42] };
};

/** Europa: flach und breit, Räder weit außen, große Nase und ausfahrbarer Beobachtungsmast. */
const lowScout: DrawScout = (m) => {
  m.use('lack', 'H');
  shell(m, [[0.72, -1.95], [0.72, 1.1], [0.5, 2.0]], [0.5, 0.5, 0.62], [[1.02, -2.0], [1.02, 0.7], [0.72, 2.08]], [0.98, 0.98, 0.86], 0.04);
  shell(m, [[1.02, -2.0], [1.02, 0.7], [0.72, 2.08]], [0.98, 0.98, 0.86], [[0.78, -1.9], [0.8, -0.35], [0.6, 0.2]], [1.5, 1.8, 1.72], 0.05);
  slopeGlass(m, [0.86, 2.08], [1.72, 0.2], 0.62, 0.9, [-0.32, 0.32], 0.54);
  m.use('metall', DARK).box(0.9, 0.03, 0.5, { at: [0, 1.06, 1.66], rot: [0.43, 0, 0], bevel: 0 });
  sideWindow(m, 0.96, 1.36, -0.15, 0.56, 0.26, 0.28);
  twice((s) => m.use('lack', 'D').box(0.36, 0.06, 0.96, { at: [s * 1.06, 1.12, 1.3], rot: [0.1, 0, 0], bevel: 0.02 }).box(0.36, 0.06, 0.96, { at: [s * 1.06, 1.12, -1.3], bevel: 0.02 }));
  // Mast mit Kamerakopf
  m.use('metall', STEEL).cylinder(0.07, 0.05, 1.15, 9, { at: [-0.5, 1.5, -1.45], bevel: 0 });
  m.use('lack', 'D').box(0.34, 0.26, 0.3, { at: [-0.5, 2.6, -1.42], bevel: 0.05 });
  twice((s) => m.use('glas', '#2f6f8c').cylinder(0.07, 0.07, 0.03, 10, { at: [-0.5 + s * 0.08, 2.73, -1.27], ...along, bevel: 0 }));
  pack(m, 0.3, 1.5, -1.6, 0.9, 0.2, 0.5, '#5f6348');
  lamps(m, [0.6, 0.72, 2.04], [0.78, 0.84, -2.02]);
  antenna(m, 0.65, 1.5, -1.8, 1.7);
  return { wheels: [1.35, -1.3], r: 0.56, x: 1.06, mount: 'fern', flank: [1.02, 0.84, -0.1] };
};

/** Arabien: offener Wüstenwagen mit Überrollkäfig, Kanistern und Gepäck. */
const openTruck: DrawScout = (m) => {
  m.use('lack', 'H').box(1.9, 0.44, 3.7, { at: [0, 0.66, 0], bevel: 0.05 });
  m.box(1.7, 0.3, 1.2, { at: [0, 1.06, 1.2], top: [0.94, 0.9], bevel: 0.07 });
  twice((s) => m.use('lack', 'H', 0.95).box(0.08, 0.34, 2.3, { at: [s * 0.92, 1.06, -0.68], bevel: 0.02 }));
  m.use('lack', 'H').box(1.86, 0.4, 0.08, { at: [0, 1.06, -1.82], bevel: 0.02 });
  for (const z of [0.3, -0.45]) twice((s) => m.use('stoff', '#4d4632').box(0.5, 0.14, 0.5, { at: [s * 0.42, 1.04, z], bevel: 0.04 }).box(0.5, 0.5, 0.12, { at: [s * 0.42, 1.14, z - 0.26], rot: [-0.16, 0, 0], bevel: 0.04 }));
  // Käfig trägt die Waffe
  twice((s) => m.use('metall', DARK).rod([s * 0.84, 1.1, 0.66], [s * 0.66, 1.82, 0.28], 0.045, 7).rod([s * 0.66, 1.82, 0.28], [s * 0.66, 1.82, -1.0], 0.045, 7).rod([s * 0.66, 1.82, -1.0], [s * 0.86, 1.1, -1.3], 0.045, 7));
  for (const z of [0.28, -0.35, -1.0]) m.use('metall', DARK).rod([-0.66, 1.82, z], [0.66, 1.82, z], 0.045, 7);
  m.use('glas', GLASS).box(1.5, 0.3, 0.04, { at: [0, 1.3, 0.6], rot: [-0.4, 0, 0], bevel: 0 });
  for (let i = 0; i < 6; i++) m.use('metall', DARK).box(0.07, 0.26, 0.04, { at: [-0.35 + i * 0.14, 0.78, 1.88], bevel: 0 });
  pack(m, -0.35, 1.1, -1.42, 0.8, 0.4, 0.62);
  pack(m, 0.48, 1.1, -1.4, 0.6, 0.3, 0.6, '#a58a58');
  cans(m, 1.02, 1.0, -1.5, 3);
  spare(m, [0, 1.38, 1.2], [0, 0, 0], 0.36);
  fender(m, 1.0, 1.1, 1.25, 0.95);
  bumper(m);
  lamps(m, [0.66, 0.84, 1.9], [0.76, 0.84, -1.9]);
  antenna(m, 0.85, 1.4, -1.7, 1.9);
  return { wheels: [1.28, -1.25], r: 0.54, mount: 'schild', flank: [0.97, 0.86, 0.1] };
};

/** Indien: kleiner runder Jeep mit Stoffverdeck und Rundscheinwerfern. */
const canvasJeep: DrawScout = (m) => {
  m.use('lack', 'H').box(1.7, 0.46, 3.5, { at: [0, 0.64, 0], bevel: 0.06 });
  m.box(1.2, 0.34, 1.3, { at: [0, 1.06, 1.06], top: [0.86, 0.96], bevel: 0.12 });
  m.box(1.66, 0.24, 2.1, { at: [0, 1.08, -0.68], bevel: 0.04 });
  m.use('glas', GLASS).box(1.34, 0.36, 0.04, { at: [0, 1.32, 0.42], rot: [-0.2, 0, 0], bevel: 0 });
  twice((s) => m.use('metall', DARK).rod([s * 0.72, 1.28, 0.46], [s * 0.7, 1.74, 0.34], 0.035, 5));
  m.rod([-0.7, 1.74, 0.34], [0.7, 1.74, 0.34], 0.035, 5);
  // Verdeck mit Bögen
  m.use('stoff', '#6f6a40').tube([[0, -1.72, -1.5, 0.74, 0.26], [0, -1.6, -1.52, 0.78, 0.3], [0, 0.2, -1.52, 0.76, 0.3], [0, 0.34, -1.5, 0.72, 0.26]], 18, { ...along, boxy: 4 });
  for (const z of [-1.5, -0.95, -0.4, 0.15]) m.use('stoff', '#5b5734').box(1.58, 0.03, 0.06, { at: [0, 1.82, z], bevel: 0 });
  twice((s) => {
    m.use('lack', 'D').box(0.42, 0.06, 1.0, { at: [s * 0.94, 1.06, 1.15], bevel: 0.03 }).box(0.42, 0.06, 0.4, { at: [s * 0.94, 0.94, 0.5], rot: [-0.6, 0, 0], bevel: 0.02 }).box(0.38, 0.06, 0.95, { at: [s * 0.94, 1.08, -1.2], bevel: 0.03 });
    m.use('metall', DARK).cylinder(0.16, 0.16, 0.08, 14, { at: [s * 0.5, 1.02, 1.72], ...along });
    m.use('licht', '#ffe9b8', 1, 0.8).cylinder(0.12, 0.12, 0.03, 14, { at: [s * 0.5, 1.02, 1.8], ...along, bevel: 0 }).set({ glow: 0 });
    lamp(m, s * 0.7, 0.82, -1.78, true);
  });
  for (let i = 0; i < 5; i++) m.use('metall', DARK).box(0.06, 0.3, 0.04, { at: [-0.24 + i * 0.12, 0.84, 1.77], bevel: 0 });
  spare(m, [0.35, 1.08, -1.86], [-PI / 2, 0, 0], 0.38);
  cans(m, 0.92, 0.68, -0.35, 1);
  m.use('metall', DARK).box(1.6, 0.16, 0.12, { at: [0, 0.54, 1.86], bevel: 0.03 });
  antenna(m, -0.7, 1.3, -1.6, 2.0);
  return { wheels: [1.16, -1.18], r: 0.5, x: 0.94, mount: 'schild', flank: [0.87, 0.86, -0.1] };
};

/** Pakistan: gepanzerter Pick-up mit Doppelkabine und beladener Pritsche. */
const pickup: DrawScout = (m) => {
  m.use('lack', 'H').box(1.86, 0.44, 4.0, { at: [0, 0.64, -0.02], bevel: 0.07 });
  m.box(1.7, 0.26, 1.15, { at: [0, 1.05, 1.34], top: [0.94, 0.94], bevel: 0.08 });
  m.loft([[-0.9, -1.0], [0.9, -1.0], [0.88, 0.95], [-0.88, 0.95]], 1.06, [[-0.76, -0.88], [0.76, -0.88], [0.74, 0.35], [-0.74, 0.35]], 1.82, { bevel: 0.07 });
  slopeGlass(m, [1.06, 0.95], [1.82, 0.35], 0.22, 0.92, [0], 1.36);
  for (const z of [0.05, -0.58]) sideWindow(m, 0.87, 1.34, z, 0.5, 0.34, 0.2);
  twice((s) => m.use('lack', 'H', 0.94).box(0.07, 0.36, 1.1, { at: [s * 0.88, 1.06, -1.5], bevel: 0.02 }));
  m.use('lack', 'H').box(1.8, 0.36, 0.07, { at: [0, 1.06, -2.02], bevel: 0.02 });
  for (let i = 0; i < 3; i++) m.use('holz', '#7a6a42').box(0.46, 0.34, 0.5, { at: [-0.5 + i * 0.5, 1.06, -1.35], bevel: 0.02 });
  pack(m, 0, 1.38, -1.5, 1.4, 0.24, 0.7);
  m.use('metall', DARK).rod([-0.78, 1.1, -1.05], [-0.78, 1.78, -1.05], 0.04, 6).rod([0.78, 1.1, -1.05], [0.78, 1.78, -1.05], 0.04, 6).rod([-0.78, 1.78, -1.05], [0.78, 1.78, -1.05], 0.04, 6);
  for (let i = 0; i < 4; i++) m.use('metall', DARK).box(1.0, 0.04, 0.04, { at: [0, 0.8 + i * 0.08, 1.98], bevel: 0 });
  m.use('lack', '#1f6b45').box(1.72, 0.1, 0.05, { at: [0, 1.2, 1.93], bevel: 0 });
  twice((s) => m.use('metall', DARK).rod([s * 0.6, 0.6, 2.1], [s * 0.6, 1.16, 2.06], 0.045, 6));
  m.rod([-0.6, 1.16, 2.06], [0.6, 1.16, 2.06], 0.045, 6);
  fender(m, 0.98, 1.1, 1.3, 0.96);
  fender(m, 0.98, 1.1, -1.35, 0.96);
  bumper(m, 2.06);
  mirrors(m, 1.24, 0.72);
  lamps(m, [0.7, 0.88, 1.98], [0.78, 0.84, -2.04]);
  antenna(m, 0.8, 1.4, -1.9, 2.0);
  return { wheels: [1.3, -1.35], r: 0.52, mount: 'schild', flank: [0.93, 0.86, -0.3] };
};

/** Japan: kantige Zelle aus ebenen Flächen mit umlaufendem Fensterband. */
const facet: DrawScout = (m) => {
  m.use('lack', 'D').box(1.8, 0.34, 3.8, { at: [0, 0.56, 0], bevel: 0.04 });
  m.use('lack', 'H');
  shell(m, [[1.0, -1.95], [1.0, 1.35], [0.9, 2.02]], [0.84, 0.84, 0.8], [[1.0, -1.95], [1.0, 1.1], [0.84, 1.9]], [1.22, 1.22, 1.06], 0.02);
  shell(m, [[0.98, -1.93], [0.98, 0.55], [0.9, 1.15]], [1.22, 1.22, 1.2], [[0.84, -1.8], [0.84, 0.02], [0.78, 0.32]], 1.84, 0.02);
  slopeGlass(m, [1.2, 1.15], [1.84, 0.32], 0.12, 0.88, [-0.4, 0.4], 0.7);
  for (const z of [0.1, -0.52, -1.14]) sideWindow(m, 0.945, 1.4, z, 0.54, 0.3, 0.22);
  m.use('glas', GLASS).box(1.3, 0.3, 0.05, { at: [0, 1.4, -1.88], rot: [0.2, 0, 0], bevel: 0 });
  twice((s) => {
    for (let i = 0; i < 3; i++) m.use('lack', 'H', i % 2 ? 0.92 : 1.04).box(0.07, 0.34, 0.58, { at: [s * 1.02, 0.86, -0.55 + i * 0.0 + (i - 1) * 0.62 + 0.3], bevel: 0.015 });
    m.use('licht', '#dff1ff', 1, 0.9).box(0.34, 0.07, 0.04, { at: [s * 0.62, 0.94, 2.0], bevel: 0 }).set({ glow: 0 });
    lamp(m, s * 0.76, 0.94, -1.98, true);
    m.use('lack', 'D').box(0.4, 0.05, 1.0, { at: [s * 1.0, 1.16, 1.3], bevel: 0.01 }).box(0.4, 0.05, 1.0, { at: [s * 1.0, 1.16, -1.3], bevel: 0.01 });
  });
  m.use('metall', DARK).box(1.7, 0.16, 0.12, { at: [0, 0.6, 2.04], bevel: 0.02 });
  mirrors(m, 1.3, 0.85);
  smoke(m, 0.72, 1.72, 0.15, 2, 0.8);
  m.use('lack', 'D').box(0.9, 0.12, 0.6, { at: [0, 1.84, -1.4], bevel: 0.03 });
  antenna(m, 0.7, 1.84, -1.7, 1.3);
  antenna(m, -0.7, 1.84, -1.7, 1.3);
  return { wheels: [1.3, -1.3], r: 0.54, mount: 'fern', flank: [1.07, 1.02, 0.4] };
};

/** Afrika: runder alter Panzerspähwagen mit Kugelrumpf, freien Rädern und Kanonenturm. */
const roundCar: DrawScout = (m) => {
  m.use('lack', 'H').tube([[0, -1.9, -1.0, 0.5, 0.3], [0, -1.55, -1.0, 0.72, 0.46], [0, -0.6, -1.06, 0.84, 0.58], [0, 0.5, -1.06, 0.84, 0.58], [0, 1.4, -0.98, 0.66, 0.44], [0, 1.95, -0.9, 0.34, 0.22]], 18, { ...along, boxy: 2.7 });
  m.use('lack', 'H').lathe([[0.72, 0], [0.66, 0.16], [0.56, 0.3]], 20, { at: [0, 1.56, -0.35] });
  for (const a of [-0.55, 0, 0.55]) m.use('metall', DARK).box(0.3, 0.2, 0.07, { at: [a * 0.6, 1.43 - Math.abs(a) * 0.1, 1.24], rot: [-0.95, 0, 0], bevel: 0.02 }).use('glas', GLASS).box(0.22, 0.13, 0.06, { at: [a * 0.6, 1.47 - Math.abs(a) * 0.1, 1.24], rot: [-0.95, 0, 0], bevel: 0 });
  hatch(m, 0, 1.56, 0.45, 0.24, 0, 0.06);
  twice((s) => {
    m.use('lack', 'D').box(0.44, 0.06, 0.95, { at: [s * 1.0, 1.14, 1.22], bevel: 0.03 }).box(0.44, 0.06, 0.95, { at: [s * 1.0, 1.14, -1.22], bevel: 0.03 });
    m.use('lack', 'D').box(0.34, 0.42, 0.86, { at: [s * 0.92, 0.66, 0], bevel: 0.06 });
    m.use('lack', DUST).box(0.18, 0.34, 0.5, { at: [s * 1.0, 1.1, 0], bevel: 0.04 });
  });
  spare(m, [0, 1.06, -1.98], [-PI / 2, 0, 0], 0.4);
  for (let i = 0; i < 4; i++) m.use('metall', '#4c4a40').rod([-0.6 + i * 0.4, 0.62, 1.95], [-0.6 + i * 0.4, 1.02, 2.06], 0.03, 5);
  m.use('metall', '#4c4a40').rod([-0.7, 1.02, 2.06], [0.7, 1.02, 2.06], 0.035, 5).rod([-0.7, 0.62, 1.95], [0.7, 0.62, 1.95], 0.035, 5);
  lamps(m, [0.56, 1.0, 1.72], [0.5, 0.98, -1.82]);
  antenna(m, -0.55, 1.5, -1.2, 1.9);
  return { wheels: [1.25, -1.25], r: 0.58, x: 1.02, mount: 'kanone', flank: [1.1, 0.82, 0] };
};

/** Südamerika: niedriger Sechsrad-Spähpanzer mit langem Heck, Kanonenturm und Zweigen. */
const jungleSix: DrawScout = (m) => {
  m.use('lack', 'H');
  shell(m, [[0.62, -2.05], [0.62, 1.1], [0.35, 1.9]], [0.56, 0.56, 0.7], [[0.94, -2.1], [0.94, 0.9], [0.5, 2.12]], [1.04, 1.04, 1.0], 0.04);
  shell(m, [[0.94, -2.1], [0.94, 0.9], [0.5, 2.12]], [1.04, 1.04, 1.0], [[0.72, -2.0], [0.7, 0.5], [0.4, 1.05]], [1.52, 1.56, 1.46], 0.05);
  m.use('lack', 'H').lathe([[0.7, 0], [0.64, 0.2], [0.56, 0.32]], 20, { at: [0, 1.52, -0.35] });
  slopeGlass(m, [1.0, 2.12], [1.46, 1.05], 0.58, 0.84, [-0.2, 0.2], 0.3);
  for (let i = 0; i < 6; i++) m.use('metall', DARK).box(1.1, 0.03, 0.07, { at: [0, 1.54, -1.2 - i * 0.13], rot: [0.4, 0, 0], bevel: 0 });
  twice((s) => {
    m.use('lack', 'D').box(0.4, 0.05, 0.9, { at: [s * 1.0, 1.04, 1.38], bevel: 0.02 }).box(0.4, 0.05, 1.85, { at: [s * 1.0, 1.04, -1.0], bevel: 0.02 });
    m.use('metall', '#4d4038').cylinder(0.07, 0.07, 0.8, 8, { at: [s * 0.9, 1.34, -2.1], ...along });
    pack(m, s * 0.95, 1.1, -0.3, 0.26, 0.24, 0.8, '#5a6138');
  });
  for (let i = 0; i < 12; i++) m.use('stoff', ['#3f5a2a', '#5a6f33', '#2f4522'][i % 3]!).box(0.46, 0.03, 0.11, { at: [Math.sin(i * 2.4) * 0.6, 1.6 + (i % 3) * 0.05, -1.45 + Math.cos(i * 2.4) * 0.5], rot: [0.3, i, 0.25], bevel: 0 });
  lamps(m, [0.56, 1.06, 1.9], [0.78, 0.84, -2.12]);
  antenna(m, 0.6, 1.5, -1.8, 1.9);
  return { wheels: [1.38, -0.45, -1.45], r: 0.48, x: 1.0, mount: 'kanone', flank: [0.92, 0.86, 0.45] };
};

const SCOUTS: Partial<Record<Look, DrawScout>> = {
  tuerkei: roundNose, russland: tiger, europa: lowScout, arabien: openTruck, indien: canvasJeep, pakistan: pickup, japan: facet, afrika: roundCar, suedamerika: jungleSix,
};

/** Spähwagen des Landes oder null, wenn es beim gemeinsamen bleibt. */
export function countryScout(look: Look, livery: Livery, name: string): ModelSource | null {
  const draw = SCOUTS[look];
  if (!draw) return null;
  const m = new Mesh();
  const c = draw(m);
  const at: P3 = [0, 1.85, -0.35];
  const [fx, fy, fz] = c.flank;
  return {
    name, parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: mount(c.mount, c.mount === 'kanone' ? 0.95 : 0.86), at }, { name: 'gear', mesh: wheels(c.wheels, c.x ?? 0.98, c.r, 0.36) }],
    surface: vehicleSurface({
      livery, noBottom: ['hull'], place: { turret: at }, soot: [{ part: 'turret', at: [0, 2.1, 0.95], radius: 0.35, strength: 0.6 }],
      decals: [roofMark([0, 1.3, 1.15], [1.0, 0.16]), ...twice((s) => sideMark(s, fx, fy, fz)), ...twice((s) => number('hull', s, [s * fx, fy, fz - 0.42], '33'))],
    }),
  };
}
