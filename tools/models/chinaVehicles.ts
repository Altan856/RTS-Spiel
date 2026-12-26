/** Fahrzeuge und Flugzeuge Chinas: Keilpanzerung, runde Türme, Kacheln, lange Rohre, Deltaflügel, dazu der Flammenpanzer. */
import { antenna, cannon, chassis, DARK, FORWARD, GLASS, grille, hatch, rack, shell, sight, skirts, smoke, station, STEEL } from './armour.ts';
import { jetSource, landingGear, mirror } from './aircraft.ts';
import { CHINA_LIVERY } from './china.ts';
import { Mesh, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import type { Decal, SurfaceSpec } from './surface.ts';
import { SIDES, TURRET_AT } from './tank.ts';
import { lamp, number, vehicleSurface, wheel } from './vehicles.ts';

const along = { rot: FORWARD };
const BLUE_GREY = '#7d8a90';
const RED_EYE = '#7a2c1c';
const paint = (o: Partial<SurfaceSpec>): SurfaceSpec => vehicleSurface({ livery: CHINA_LIVERY, ...o });
const top = (part: string, at: P3, size: [number, number]): Decal => ({ part, at, normal: [0, 1, 0], up: [0, 0, 1], size, shape: 'streifen', color: 'team' });
const mark = (part: string, at: P3, normal: P3, size: number): Decal => ({ part, at, normal, up: Math.abs(normal[1]) > 0.7 ? [0, 0, -1] : [0, 1, 0], size: [size, size], shape: 'raute', color: 'team' });
const twice = (f: (s: 1 | -1) => Decal): Decal[] => SIDES.map(f);
const logs = (m: Mesh, y: number, z: number, w: number): void => {
  m.use('holz', '#6b5232').cylinder(0.13, 0.12, w, 10, { at: [-w / 2, y, z], rot: [0, 0, -Math.PI / 2] });
  for (const s of SIDES) m.use('metall', DARK).cylinder(0.145, 0.145, 0.06, 10, { at: [s * w * 0.32, y, z], rot: [0, 0, -Math.PI / 2], bevel: 0 });
};
/** Zusatztanks am Heck. */
const drums = (m: Mesh, y: number, z: number, x: number, r: number): void => {
  for (const s of SIDES) {
    m.use('lack', 'D').cylinder(r, r, x * 0.95, 16, { at: [s > 0 ? x * 0.06 : -x * 1.01, y, z], rot: [0, 0, -Math.PI / 2], bevel: 0.03 });
    for (const k of [0.25, 0.8]) m.use('metall', STEEL).cylinder(r + 0.015, r + 0.015, 0.05, 16, { at: [s * x * k, y, z], rot: [0, 0, -Math.PI / 2], bevel: 0 });
  }
};
/** Laserwarner und Störer: kleine runde Kuppel. */
const dome = (m: Mesh, x: number, y: number, z: number, r: number): void => {
  m.use('metall', DARK).cylinder(r * 0.7, r * 0.6, r, 12, { at: [x, y, z] });
  m.use('glas', RED_EYE, 1, 0.3).lathe([[r, 0], [r * 0.9, r * 0.5], [r * 0.5, r * 0.88], [0, r]], 14, { at: [x, y + r, z] }).set({ glow: 0 });
};

/** Kampfpanzer: Pfeilspitze aus Zusatzpanzerung vorn am Turm, gekachelte Schürzen, langes Rohr. */
function battleTank(): ModelSource {
  const m = new Mesh();
  const { gear, extras } = chassis(m);
  m.use('lack', 'H');
  shell(m, [[1.6, -2.3], [1.6, 1.5], [0.95, 2.45]], [0.97, 0.97, 0.8], [[1.5, -2.22], [1.5, 0.7], [0.9, 1.0]], [1.3, 1.36, 1.36]);
  // Kacheln auf dem Bug
  for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) m.use('lack', 'H', (i + r) % 2 ? 0.88 : 1.06).box(0.36, 0.09, 0.32, { at: [-0.78 + i * 0.39, 1.3 - r * 0.145, 1.2 + r * 0.34], rot: [0.4, 0, 0], bevel: 0.025 });
  skirts(m, 1.62, 0.64, 0.46, -2.15, 2.0, 6, { tiles: true });
  grille(m, -0.5, 1.31, -1.7, 0.95, 0.9);
  grille(m, 0.5, 1.31, -1.7, 0.95, 0.9);
  drums(m, 1.2, -2.55, 1.15, 0.24);
  logs(m, 0.78, -2.5, 2.1);
  for (const s of SIDES) {
    lamp(m, s * 1.12, 1.02, 1.98);
    lamp(m, s * 1.38, 1.1, -2.32, true);
    m.use('gummi', '#24231f').box(0.62, 0.3, 0.05, { at: [s * 1.28, 0.72, 2.42], rot: [0.15, 0, 0], bevel: 0.01 });
  }
  hatch(m, 0, 1.36, 0.62, 0.27, 3, 0.06);
  m.use('metall', DARK).cylinder(0.98, 0.93, 0.05, 26, { at: [0, 1.33, TURRET_AT[2]], bevel: 0.01 });
  const t = new Mesh();
  t.use('lack', 'H');
  shell(t, [[0.72, -1.2], [1.05, -0.65], [1.1, 0.15], [0.5, 0.85]], [0.12, 0.08, 0.06, 0.08], [[0.56, -1.05], [0.82, -0.6], [0.84, 0.05], [0.4, 0.5]], [0.62, 0.68, 0.68, 0.62], 0.06);
  for (const s of SIDES) {
    // Pfeilspitze: zwei Keile, die sich vor der Blende fast treffen
    t.use('lack', 'H', 1.04).loft(mirror([[0.32, 1.42], [0.36, 0.55], [1.2, -0.02], [1.24, 0.2]], s), 0.1, mirror([[0.33, 1.2], [0.36, 0.5], [1.02, 0.02], [1.04, 0.16]], s), 0.6, { bevel: 0.035 });
    for (let i = 0; i < 3; i++) t.use('lack', 'H', i % 2 ? 0.9 : 1.05).box(0.12, 0.36, 0.34, { at: [s * (1.13 - i * 0.05), 0.2, -0.2 - i * 0.37], rot: [0, -s * i * 0.12, s * 0.3], bevel: 0.03 });
  }
  smoke(t, 1.0, 0.5, -0.95, 6);
  rack(t, 0.2, -1.42, 1.5, 0.42, '#6d6a47');
  hatch(t, -0.38, 0.66, -0.38, 0.3, 8, 0.12);
  hatch(t, 0.38, 0.66, -0.4, 0.26);
  station(t, -0.38, 0.8, -0.3, 0.95);
  sight(t, 0.4, 0.64, 0.12, 0.95);
  dome(t, 0.0, 0.66, -0.82, 0.14);
  antenna(t, 0.6, 0.6, -1.0, 1.6);
  antenna(t, -0.6, 0.6, -1.0, 1.2);
  const at: P3 = [...TURRET_AT];
  return {
    name: 'china-bulle',
    parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: t, at }, { name: 'barrel', mesh: cannon({ y: 0.37, from: 1.05, to: 4.08, r: 0.1, evac: 0.55, bands: 4, mantlet: [0.52, 0.4, 0.5] }), at }, { name: 'gear', mesh: gear, extras }],
    surface: paint({
      dustHeight: 1.2, reach: 0.6, noBottom: ['hull', 'barrel'], alone: ['barrel', 'gear'], place: { turret: at, barrel: at },
      soot: [{ part: 'barrel', at: [0, 1.73, 3.95], radius: 0.7, strength: 0.9 }],
      decals: [top('turret', [0, 2.04, -0.62], [1.4, 0.16]), ...twice((s) => mark('turret', [s * 0.86, 1.76, 0.42], [s * 0.6, 0.3, 0.7], 0.3)), ...twice((s) => number('hull', s, [s * 1.72, 0.9, 0.2], '108')), mark('hull', [0, 1.0, -2.3], [0, 0, -1], 0.3)],
      seams: [{ part: 'turret', normal: [1, 0, 0], offset: 0, min: [-1, 1.95, -0.8], max: [1, 2.15, 0.5] }],
    }),
  };
}

/** Schwerer Panzer: gewaltiger runder Turm mit Doppelrohr, Lautsprecher und Rundumpanzerung aus Kacheln. */
function siegeTank(): ModelSource {
  const m = new Mesh();
  const { gear, extras } = chassis(m, true);
  m.use('lack', 'H');
  shell(m, [[2.06, -2.95], [2.06, 2.0], [1.2, 3.15]], [1.18, 1.18, 0.98], [[1.92, -2.86], [1.92, 1.05], [1.15, 1.35]], [1.62, 1.7, 1.7], 0.07);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) m.use('lack', 'H', (i + r) % 2 ? 0.88 : 1.06).box(0.4, 0.1, 0.38, { at: [-1.1 + i * 0.44, 1.62 - r * 0.18, 1.6 + r * 0.42], rot: [0.4, 0, 0], bevel: 0.03 });
  skirts(m, 2.08, 0.7, 0.66, -2.8, 2.5, 7, { tiles: true });
  for (const x of [-0.7, 0.7]) grille(m, x, 1.63, -2.15, 1.25, 1.1, 7);
  drums(m, 1.5, -3.2, 1.55, 0.32);
  logs(m, 0.95, -3.1, 2.9);
  for (const s of SIDES) {
    lamp(m, s * 1.45, 1.3, 2.5);
    lamp(m, s * 1.75, 1.36, -2.95, true);
    for (const x of [1.35, 1.6]) m.use('metall', '#4d4038').cylinder(0.12, 0.12, 0.7, 10, { at: [s * x, 1.72, -1.5], rot: [0.9, 0, 0] });
  }
  hatch(m, 0.6, 1.7, 0.85, 0.3, 3, 0.06);
  m.use('metall', DARK).cylinder(1.45, 1.38, 0.06, 28, { at: [0, 1.68, -0.15], bevel: 0.01 });
  const t = new Mesh();
  // Runder Gussturm
  t.use('lack', 'H').lathe([[1.55, 0.08], [1.62, 0.3], [1.5, 0.62], [1.15, 0.9], [0.6, 1.0], [0, 1.02]], 28, { at: [0, 0, -0.2] });
  for (let k = 0; k < 11; k++) {
    const a = -1.95 + (k / 10) * 3.9;
    if (Math.abs(a) < 0.42) continue;
    t.use('lack', 'H', k % 2 ? 0.88 : 1.06).box(0.44, 0.42, 0.12, { at: [Math.sin(a) * 1.62, 0.2, -0.2 + Math.cos(a) * 1.62], rot: [-0.28, a, 0], bevel: 0.035 });
  }
  rack(t, 0.25, -2.0, 1.9, 0.5, '#6d6a47');
  hatch(t, -0.55, 0.92, -0.5, 0.4, 8, 0.16);
  hatch(t, 0.6, 0.9, -0.65, 0.3);
  station(t, -0.55, 1.1, -0.4, 1.35);
  sight(t, 0.72, 0.86, 0.2, 1.2);
  dome(t, 0.1, 1.0, -1.0, 0.2);
  smoke(t, 1.35, 0.72, -1.15, 6, 1.1);
  // Lautsprecher
  t.use('metall', STEEL).cylinder(0.05, 0.05, 0.6, 7, { at: [1.0, 0.8, -1.2] });
  for (const s of SIDES) t.use('lack', '#a9a68f').lathe([[0.05, 0], [0.09, 0.14], [0.22, 0.34], [0.2, 0.34], [0.03, 0.05]], 12, { at: [1.0, 1.42, -1.2], rot: [s * 1.2, 0, 0] });
  antenna(t, -0.95, 0.7, -1.4, 1.9);
  t.use('lack', 'D').box(1.5, 0.52, 0.55, { at: [0, 0.22, 1.25], top: [0.9, 0.75], bevel: 0.1 });
  const at: P3 = [0, 1.7, -0.15];
  const gun = (s: 1 | -1): Mesh => cannon({ x: s * 0.42, y: 0.5, from: 1.7, to: 4.97, r: 0.125, evac: 0.6, bands: 4, brake: true, mantlet: [0.5, 0.42, 0.45] });
  return {
    name: 'china-koloss',
    parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: t, at }, { name: 'barrel', mesh: gun(1), at }, { name: 'barrel2', mesh: gun(-1), at }, { name: 'gear', mesh: gear, extras }],
    surface: paint({
      dustHeight: 1.5, reach: 0.65, alone: ['barrel', 'barrel2', 'gear'], place: { turret: at, barrel: at, barrel2: at }, noBottom: ['hull', 'barrel', 'barrel2'],
      soot: [{ part: 'barrel', at: [0.42, 2.2, 4.8], radius: 0.8, strength: 0.9 }, { part: 'barrel2', at: [-0.42, 2.2, 4.8], radius: 0.8, strength: 0.9 }],
      decals: [top('turret', [0, 2.7, -0.3], [1.5, 0.2]), ...twice((s) => mark('hull', [s * 2.0, 1.4, 1.2], [s, 0.2, 0], 0.4)), ...twice((s) => number('hull', s, [s * 2.0, 1.42, -2.3], '888'))],
    }),
  };
}

/** Geländewagen mit schräger Schnauze, offenem Schützenstand hinter Schildern und Reserverad. */
function scoutCar(): ModelSource {
  const m = new Mesh();
  const gear = new Mesh();
  for (const s of SIDES) for (const z of [-1.2, 1.25]) wheel(gear, s, 0.98, 0.53, z, 0.53, 0.38);
  for (const z of [-1.2, 1.25]) gear.use('metall', DARK).rod([-0.95, 0.53, z], [0.95, 0.53, z], 0.06, 6);
  m.use('metall', DARK).box(1.2, 0.2, 3.7, { at: [0, 0.48, 0], bevel: 0.03 });
  m.use('lack', 'H');
  shell(m, [[0.75, -1.8], [0.75, 0.95], [0.62, 1.75]], 0.6, [[0.98, -1.9], [0.98, 1.0], [0.8, 1.95]], [1.1, 1.05, 0.92], 0.03);
  shell(m, [[0.96, -1.85], [0.96, 0.85], [0.78, 1.95]], [1.06, 1.06, 0.92], [[0.8, -1.65], [0.78, 0.1], [0.5, 1.1]], [1.84, 1.84, 1.36], 0.06);
  m.use('glas', GLASS);
  for (const s of SIDES) {
    m.box(0.52, 0.4, 0.04, { at: [s * 0.3, 1.42, 0.68], rot: [-1.08, 0, 0], bevel: 0.01 });
    for (const z of [-0.1, -0.85]) m.box(0.04, 0.26, 0.42, { at: [s * 0.905, 1.4, z], rot: [0, 0, s * 0.2], bevel: 0.01 });
  }
  for (const s of SIDES) {
    for (const z of [-0.1, -0.85]) {
      m.use('lack', 'H', 0.93).box(0.05, 0.44, 0.64, { at: [s * 0.99, 0.84, z], bevel: 0.02 });
      m.use('metall', DARK).box(0.03, 0.04, 0.14, { at: [s * 1.02, 1.14, z - 0.2], bevel: 0 });
    }
    m.use('lack', 'D');
    for (const z of [-1.2, 1.25]) m.box(0.42, 0.06, 0.95, { at: [s * 0.98, 1.1, z], bevel: 0.02 });
    lamp(m, s * 0.66, 0.78, 1.95);
    lamp(m, s * 0.74, 0.82, -1.93, true);
    m.use('metall', DARK).rod([s * 0.85, 1.3, 0.8], [s * 1.12, 1.42, 0.86], 0.015, 4).box(0.05, 0.2, 0.13, { at: [s * 1.13, 1.33, 0.86], bevel: 0.015 });
    m.use('lack', '#6a6f4b').box(0.16, 0.34, 0.26, { at: [s * 0.62, 1.12, -1.98], bevel: 0.03 });
  }
  m.use('gummi', '#1d1d1c').cylinder(0.42, 0.42, 0.22, 16, { at: [0, 1.25, -1.86], rot: [-Math.PI / 2, 0, 0], bevel: 0.06 });
  m.use('metall', DARK).box(1.8, 0.2, 0.16, { at: [0, 0.54, 2.0], bevel: 0.04 }).cylinder(0.07, 0.07, 1.4, 8, { at: [-0.7, 0.86, 2.05], rot: [0, 0, -Math.PI / 2] });
  antenna(m, 0.7, 1.75, -1.5, 1.6);
  const t = new Mesh();
  t.use('metall', DARK).cylinder(0.48, 0.46, 0.07, 18, { at: [0, -0.02, 0] });
  // Runder Schild aus fünf Platten
  for (let k = 0; k < 7; k++) {
    const a = -2.1 + k * 0.7;
    if (k === 3) continue;
    t.use('lack', 'H', k % 2 ? 0.92 : 1.03).box(0.36, 0.42, 0.05, { at: [Math.sin(a) * 0.5, 0.04, Math.cos(a) * 0.5], rot: [-0.12, a, 0], bevel: 0.02 });
  }
  for (const x of [-0.1, 0.1]) t.use('metall', DARK).box(0.09, 0.13, 0.56, { at: [x, 0.17, 0.2], bevel: 0.02 }).cylinder(0.034, 0.03, 0.85, 8, { at: [x, 0.24, 0.48], rot: FORWARD, bevel: 0 }).cylinder(0.05, 0.045, 0.14, 8, { at: [x, 0.24, 1.24], rot: FORWARD, bevel: 0 });
  t.use('lack', '#6a6f4b').box(0.2, 0.2, 0.26, { at: [0.3, 0.12, 0.08], bevel: 0.02 });
  const at: P3 = [0, 1.85, -0.35];
  return {
    name: 'china-fuchs', parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: t, at }, { name: 'gear', mesh: gear }],
    surface: paint({
      place: { turret: at }, noBottom: ['hull'], soot: [{ part: 'turret', at: [0, 2.09, 1.03], radius: 0.4, strength: 0.7 }],
      decals: [{ part: 'hull', at: [0, 1.16, 1.5], normal: [0, 0.9, 0.45], up: [0, 0.45, -0.9], size: [1.1, 0.14], shape: 'streifen', color: 'team' }, ...twice((s) => mark('hull', [s * 0.98, 0.98, -0.85], [s, 0, 0], 0.28)), ...twice((s) => number('hull', s, [s * 0.99, 1.0, -0.1], '35'))],
    }),
  };
}

/** Selbstfahrlafette mit rundem Heckturm, Gerätekästen und Mehrkammer-Mündungsbremse. */
function howitzer(): ModelSource {
  const m = new Mesh();
  const { gear, extras } = chassis(m);
  m.use('lack', 'H');
  shell(m, [[1.6, -2.3], [1.6, 1.4], [1.0, 2.42]], [0.96, 0.96, 0.8], [[1.54, -2.25], [1.5, 0.85], [0.9, 1.25]], 1.32);
  skirts(m, 1.62, 0.66, 0.4, -2.1, 1.9, 6, { tiles: true });
  grille(m, -0.6, 1.33, 0.95, 0.9, 0.6);
  hatch(m, 0.7, 1.32, 0.9, 0.27, 3, 0.07);
  for (const s of SIDES) {
    lamp(m, s * 1.0, 1.05, 2.05);
    lamp(m, s * 1.35, 1.08, -2.33, true);
    m.use('metall', STEEL).box(0.75, 0.5, 0.09, { at: [s * 0.62, 0.6, -2.48], rot: [-0.24, 0, 0], bevel: 0.03 });
  }
  m.use('metall', DARK).cylinder(1.2, 1.15, 0.06, 26, { at: [0, 1.31, -0.6], bevel: 0.01 });
  const at: P3 = [0, 1.36, -0.6];
  const t = new Mesh();
  t.use('lack', 'H');
  shell(t, [[1.05, -1.7], [1.45, -1.1], [1.5, 0.2], [0.75, 1.15]], 0.04, [[0.92, -1.6], [1.22, -1.05], [1.2, 0.05], [0.6, 0.55]], [1.24, 1.32, 1.32, 1.24], 0.08);
  for (const s of SIDES) {
    t.use('lack', 'D').box(0.3, 0.55, 0.95, { at: [s * 1.5, 0.14, -0.35], bevel: 0.05 });
    t.use('metall', STEEL);
    for (let i = 0; i < 4; i++) t.rod([s * 1.66, 0.2 + i * 0.13, -0.8], [s * 1.66, 0.2 + i * 0.13, 0.1], 0.014, 4);
    for (let i = 0; i < 3; i++) t.use('lack', 'H', i % 2 ? 0.88 : 1.05).box(0.36, 0.42, 0.1, { at: [s * (0.95 + i * 0.12), 0.36, 0.95 - i * 0.32], rot: [-0.3, s * 0.95, 0], bevel: 0.03 });
  }
  hatch(t, -0.6, 1.3, -0.45, 0.33, 7, 0.12);
  hatch(t, 0.55, 1.3, -0.6, 0.27);
  station(t, -0.6, 1.45, -0.4);
  sight(t, 0.6, 1.3, 0.0);
  dome(t, 0, 1.3, -1.1, 0.15);
  smoke(t, 0.95, 1.0, 0.4, 4);
  rack(t, 0.35, -1.88, 1.6, 0.4, '#6d6a47');
  antenna(t, -1.0, 1.26, -1.3, 1.8);
  t.use('lack', 'D').cylinder(0.42, 0.42, 0.9, 18, { at: [-0.45, 0.76, 0.85], rot: [0, 0, -Math.PI / 2] });
  const b = new Mesh();
  b.group({ at: [0, 0.78, 0.95], rot: [-0.42, 0, 0] }, () => {
    b.use('lack', 'D').cylinder(0.3, 0.24, 0.42, 14, { at: [0, 0, 0], ...along });
    b.use('lack', 'H').cylinder(0.17, 0.155, 2.0, 14, { at: [0, 0, 0.35], ...along }).cylinder(0.135, 0.125, 1.5, 14, { at: [0, 0, 2.2], ...along });
    b.use('lack', 'D').cylinder(0.22, 0.22, 0.45, 14, { at: [0, 0, 2.45], ...along });
    b.use('metall', STEEL).cylinder(0.09, 0.09, 1.3, 8, { at: [0, 0.26, 0.3], ...along }).cylinder(0.09, 0.09, 1.0, 8, { at: [0, -0.26, 0.3], ...along });
    for (let i = 0; i < 4; i++) b.use('metall', DARK).cylinder(0.2, 0.2, 0.08, 12, { at: [0, 0, 3.42 + i * 0.14], ...along });
    b.use('metall', DARK).cylinder(0.12, 0.12, 0.6, 10, { at: [0, 0, 3.36], ...along });
  });
  return {
    name: 'china-haubitze', parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: t, at }, { name: 'barrel', mesh: b, at }, { name: 'gear', mesh: gear, extras }],
    surface: paint({
      dustHeight: 1.25, alone: ['barrel', 'gear'], place: { turret: at, barrel: at }, noBottom: ['hull'], soot: [{ part: 'barrel', at: [0, 3.7, 3.9], radius: 0.8, strength: 0.9 }],
      decals: [top('turret', [0, 2.68, -0.9], [2.1, 0.18]), ...twice((s) => mark('turret', [s * 1.34, 2.3, -0.4], [s, 0.2, 0], 0.34)), ...twice((s) => number('hull', s, [s * 1.72, 0.86, 0.5], '206'))],
    }),
  };
}

/** Raketenwerfer: Lkw mit vierzig dünnen Rohren in vier Reihen. */
function rocketTruck(): ModelSource {
  const m = new Mesh();
  const gear = new Mesh();
  const axles = [-2.05, -0.95, 1.05, 2.1];
  for (const s of SIDES) for (const z of axles) wheel(gear, s, 1.24, 0.6, z, 0.6, 0.44);
  for (const z of axles) gear.use('metall', DARK).rod([-1.2, 0.6, z], [1.2, 0.6, z], 0.08, 6);
  m.use('metall', DARK).box(1.4, 0.34, 6.0, { at: [0, 0.68, 0], bevel: 0.04 });
  m.use('lack', 'H');
  shell(m, [[1.3, 1.5], [1.3, 2.9], [0.95, 3.2]], [1.02, 1.02, 0.95], [[1.16, 1.55], [1.16, 2.45], [0.85, 2.7]], [2.32, 2.32, 2.2], 0.1);
  for (const s of SIDES) {
    m.use('glas', GLASS).box(0.82, 0.48, 0.05, { at: [s * 0.48, 1.68, 2.93], rot: [-0.34, 0, 0], bevel: 0.015 }).box(0.05, 0.42, 0.6, { at: [s * 1.23, 1.66, 2.15], rot: [0, 0, s * 0.11], bevel: 0.015 });
    m.use('lack', 'H', 0.93).box(0.05, 0.52, 0.86, { at: [s * 1.3, 1.08, 2.15], bevel: 0.02 });
    m.use('lack', '#d3cfbf').cylinder(0.17, 0.15, 0.06, 14, { at: [s * 0.85, 1.12, 3.14], rot: FORWARD });
    m.use('licht', '#ffe9b8', 1, 0.8).cylinder(0.12, 0.12, 0.02, 12, { at: [s * 0.85, 1.12, 3.2], rot: FORWARD, bevel: 0 }).set({ glow: 0 });
    lamp(m, s * 1.05, 1.08, -3.03, true);
    m.use('lack', 'D').box(0.54, 0.06, 2.5, { at: [s * 1.24, 1.28, -1.5], bevel: 0.02 }).box(0.54, 0.06, 1.3, { at: [s * 1.24, 1.26, 1.05], bevel: 0.02 });
    m.use('metall', STEEL).box(0.2, 0.5, 0.2, { at: [s * 0.86, 0.5, -2.88], bevel: 0.03 }).cylinder(0.2, 0.2, 0.07, 12, { at: [s * 0.86, 0.3, -2.88] });
    m.use('metall', DARK).rod([s * 1.18, 1.95, 2.7], [s * 1.5, 2.02, 2.8], 0.018, 4).box(0.06, 0.32, 0.18, { at: [s * 1.51, 1.75, 2.8], bevel: 0.02 });
  }
  m.use('metall', DARK).box(2.4, 0.28, 0.2, { at: [0, 0.66, 3.2], bevel: 0.05 });
  for (let i = 0; i < 6; i++) m.box(0.06, 0.26, 0.04, { at: [-0.35 + i * 0.14, 1.04, 3.18], bevel: 0 });
  // Reserveraketen hinter dem Fahrerhaus
  m.use('lack', 'D').box(2.5, 0.12, 4.1, { at: [0, 1.0, -0.95], bevel: 0.03 }).box(2.3, 0.8, 0.8, { at: [0, 1.1, 0.95], bevel: 0.05 });
  for (let i = 0; i < 6; i++) m.use('metall', STEEL).cylinder(0.12, 0.12, 0.05, 10, { at: [-0.95 + i * 0.38, 1.55, 0.53], rot: [-Math.PI / 2, 0, 0], bevel: 0 });
  m.use('metall', DARK).cylinder(0.95, 0.9, 0.12, 24, { at: [0, 1.1, -1.25], bevel: 0.01 });
  const at: P3 = [0, 1.24, -1.25];
  const lift = 0.62;
  const t = new Mesh();
  t.use('lack', 'D').cylinder(0.85, 0.8, 0.3, 20, { at: [0, 0, 0], bevel: 0.03 });
  for (const s of SIDES) {
    t.use('lack', 'H').box(0.16, 0.95, 0.9, { at: [s * 0.8, 0.2, -0.45], top: [1, 0.5], bevel: 0.03 });
    t.use('metall', STEEL).rod([s * 0.4, 0.3, 0.62], [s * 0.4, 1.25, 0.55], 0.07, 7);
  }
  t.group({ at: [0, 0.78, -0.5], rot: [-lift, 0, 0] }, () => {
    t.use('lack', 'D').box(2.3, 0.1, 2.7, { at: [0, 0, 0.55], bevel: 0.03 });
    for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) {
      const [x, y] = [-0.98 + i * 0.245, 0.23 + r * 0.235];
      t.use('lack', 'H', (i + r) % 2 ? 0.94 : 1.04).cylinder(0.108, 0.108, 3.1, 8, { at: [x, y, -0.95], ...along, bevel: 0 });
      t.use('metall', '#0b0b0b').cylinder(0.086, 0.086, 0.02, 8, { at: [x, y, 2.145], ...along, bevel: 0 });
      t.use('lack', '#8c2a20').cylinder(0.07, 0.012, 0.09, 7, { at: [x, y, 2.16], ...along, bevel: 0 });
    }
    for (const z of [-0.7, 0.5, 1.7]) t.use('lack', 'D').box(2.36, 1.02, 0.12, { at: [0, 0.07, z], bevel: 0.02 });
  });
  const slope: [P3, P3] = [[0, Math.cos(lift), -Math.sin(lift)], [0, Math.sin(lift), Math.cos(lift)]];
  return {
    name: 'china-hagel', parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: t, at }, { name: 'gear', mesh: gear }],
    surface: paint({
      dustHeight: 1.3, place: { turret: at }, noBottom: ['hull'], alone: ['turret'], soot: [{ part: 'turret', at: [0, 1.6, -2.7], radius: 1.1, strength: 0.8 }],
      decals: [{ part: 'turret', at: [0, 3.05, -1.35], normal: slope[0], up: slope[1], size: [2.3, 0.3], shape: 'streifen', color: 'team' }, mark('hull', [0, 2.32, 2.05], [0, 1, 0], 0.44), ...twice((s) => number('hull', s, [s * 1.31, 1.34, 2.15], '91'))],
    }),
  };
}

/** Flugabwehrpanzer: große Radarschüssel vorn am Turm, zwei Zwillingskanonen. */
function flakTank(): ModelSource {
  const m = new Mesh();
  const { gear, extras } = chassis(m);
  m.use('lack', 'H');
  shell(m, [[1.58, -2.28], [1.58, 1.45], [0.95, 2.42]], [0.96, 0.96, 0.8], [[1.48, -2.22], [1.46, 0.85], [0.88, 1.1]], 1.3);
  skirts(m, 1.61, 0.66, 0.4, -2.15, 1.95, 6, { tiles: true });
  grille(m, 0, 1.31, -1.7, 1.7, 0.8);
  hatch(m, -0.5, 1.3, 0.75, 0.26, 3, 0.06);
  for (const s of SIDES) {
    lamp(m, s * 1.0, 1.02, 1.98);
    lamp(m, s * 1.33, 1.06, -2.31, true);
  }
  m.use('metall', DARK).cylinder(1.05, 1.0, 0.07, 24, { at: [0, 1.28, -0.2], bevel: 0.01 });
  const at: P3 = [0, 1.34, -0.2];
  const t = new Mesh();
  t.use('lack', 'H').lathe([[0.78, 0.04], [0.82, 0.3], [0.74, 0.7], [0.5, 0.96], [0, 1.0]], 20, { at: [0, 0, -0.15] });
  hatch(t, -0.1, 0.98, -0.3, 0.26, 6);
  // Zielradar vorn, Suchradar hinten
  t.use('metall', DARK).box(0.3, 0.3, 0.3, { at: [0, 0.6, 0.55], bevel: 0.05 });
  t.use('lack', '#cfccbe').lathe([[0.42, 0.2], [0.24, 0.06], [0.03, 0]], 18, { at: [0, 0.76, 0.78], rot: FORWARD }).lathe([[0.03, 0.03], [0.24, 0.09], [0.42, 0.22]], 18, { at: [0, 0.76, 0.78], rot: FORWARD });
  t.use('metall', DARK).cylinder(0.05, 0.03, 0.3, 8, { at: [0, 0.76, 0.8], rot: FORWARD });
  t.use('metall', STEEL).cylinder(0.09, 0.07, 0.5, 10, { at: [0, 0.92, -0.85] });
  for (let i = 0; i < 6; i++) t.use('metall', '#aeb1a8').box(0.24, 0.62, 0.04, { at: [-0.65 + i * 0.26, 1.4, -0.85 - Math.abs(i - 2.5) * -0.05], rot: [-0.25, (i - 2.5) * -0.12, 0], bevel: 0 });
  t.use('metall', DARK).rod([-0.78, 1.7, -0.92], [0.78, 1.7, -0.92], 0.03, 5);
  for (const s of SIDES) t.use('metall', DARK).cylinder(0.2, 0.2, 0.2, 14, { at: [s * 0.74 - (s < 0 ? 0.2 : 0), 0.55, 0.1], rot: [0, 0, -Math.PI / 2] });
  const b = new Mesh();
  for (const s of SIDES) b.group({ at: [0, 0.55, 0.1], rot: [-0.5, 0, 0] }, () => {
    b.use('lack', 'H').box(0.44, 0.44, 1.2, { at: [s * 1.06, -0.22, -0.2], bevel: 0.07 });
    b.use('lack', 'D').cylinder(0.24, 0.24, 0.3, 14, { at: [s * 1.3 - (s < 0 ? 0.3 : 0), 0, -0.2], rot: [0, 0, -Math.PI / 2] });
    for (const x of [-0.11, 0.11]) {
      b.use('metall', DARK).cylinder(0.075, 0.065, 0.45, 10, { at: [s * 1.06 + x, 0, 0.42], ...along }).cylinder(0.044, 0.038, 1.55, 9, { at: [s * 1.06 + x, 0, 0.8], ...along }).lathe([[0.045, 0], [0.1, 0.2], [0.07, 0.2]], 10, { at: [s * 1.06 + x, 0, 2.24], ...along });
      for (let i = 0; i < 4; i++) b.use('metall', STEEL).cylinder(0.06, 0.06, 0.03, 9, { at: [s * 1.06 + x, 0, 0.95 + i * 0.13], ...along, bevel: 0 });
    }
  });
  return {
    name: 'china-stachel', parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: t, at }, { name: 'barrel', mesh: b, at }, { name: 'gear', mesh: gear, extras }],
    surface: paint({
      dustHeight: 1.2, alone: ['barrel', 'gear'], place: { turret: at, barrel: at }, noBottom: ['hull'], soot: SIDES.map((s) => ({ part: 'barrel', at: [s * 1.06, 3.0, 2.0] as P3, radius: 0.6, strength: 0.9 })),
      decals: [top('turret', [0, 2.31, -0.62], [1.0, 0.16]), mark('hull', [0.45, 1.16, 1.4], [0, 0.95, 0.3], 0.34), ...twice((s) => number('hull', s, [s * 1.7, 0.88, -0.2], '72'))],
    }),
  };
}

/** Flammenpanzer: zwei Düsen am flachen Turm, Brennstofftanks auf dem Rücken. */
function flameTank(): ModelSource {
  const m = new Mesh();
  const { gear, extras } = chassis(m);
  m.use('lack', 'H');
  shell(m, [[1.6, -2.3], [1.6, 1.5], [1.0, 2.45]], [0.97, 0.97, 0.8], [[1.5, -2.22], [1.5, 0.75], [0.92, 1.05]], [1.3, 1.36, 1.36]);
  skirts(m, 1.62, 0.64, 0.48, -2.15, 2.0, 6, { tiles: true });
  hatch(m, 0, 1.36, 0.72, 0.27, 3, 0.06);
  // Zwei große rote Brennstofftanks mit Leitungen
  for (const s of SIDES) {
    m.use('lack', '#8c2a20').tube([[0, 0, 0, 0.08, 0.08], [0, 0.12, 0, 0.42, 0.42], [0, 1.5, 0, 0.42, 0.42], [0, 1.62, 0, 0.08, 0.08]], 18, { at: [s * 0.62, 1.78, -2.45], ...along });
    for (const z of [-2.05, -1.25]) m.use('metall', STEEL).cylinder(0.435, 0.435, 0.07, 18, { at: [s * 0.62, 1.78, z], ...along, bevel: 0 });
    m.use('lack', '#d9b23c').cylinder(0.428, 0.428, 0.14, 18, { at: [s * 0.62, 1.78, -1.7], ...along, bevel: 0 });
    lamp(m, s * 1.12, 1.02, 1.98);
    lamp(m, s * 1.38, 1.1, -2.32, true);
    m.use('metall', DARK).rod([s * 0.62, 2.12, -0.95], [s * 0.45, 1.6, -0.6], 0.06, 7);
  }
  m.use('metall', DARK).cylinder(0.98, 0.93, 0.05, 26, { at: [0, 1.33, TURRET_AT[2] + 0.3], bevel: 0.01 });
  const at: P3 = [0, 1.36, 0.1];
  const t = new Mesh();
  t.use('lack', 'H').lathe([[0.95, 0.05], [1.0, 0.25], [0.85, 0.5], [0.5, 0.66], [0, 0.68]], 22, { at: [0, 0, 0] });
  hatch(t, -0.3, 0.62, -0.2, 0.28, 7, 0.1);
  sight(t, 0.36, 0.56, 0.1, 0.9);
  t.use('lack', 'D').box(1.1, 0.4, 0.5, { at: [0, 0.14, 0.85], bevel: 0.08 });
  smoke(t, 0.88, 0.42, -0.4, 4);
  const b = new Mesh();
  for (const s of SIDES) {
    const x = s * 0.3;
    b.use('lack', 'D').cylinder(0.15, 0.12, 0.5, 14, { at: [x, 0.34, 1.0], ...along });
    b.use('metall', '#4d4038').cylinder(0.1, 0.1, 0.9, 12, { at: [x, 0.34, 1.45], ...along }).lathe([[0.1, 0], [0.18, 0.3], [0.15, 0.3], [0.07, 0.05]], 14, { at: [x, 0.34, 2.3], ...along });
    for (let i = 0; i < 5; i++) b.use('metall', STEEL).cylinder(0.125, 0.125, 0.04, 12, { at: [x, 0.34, 1.6 + i * 0.13], ...along, bevel: 0 });
    // Zündflamme
    b.use('licht', '#ff9a3a', 1, 1.6).cylinder(0.035, 0.035, 0.05, 8, { at: [x, 0.17, 2.55], ...along, bevel: 0 }).set({ glow: 0 });
    b.use('metall', DARK).rod([x, 0.2, 1.3], [x, 0.17, 2.55], 0.022, 5);
  }
  return {
    name: 'walze', parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: t, at }, { name: 'barrel', mesh: b, at }, { name: 'gear', mesh: gear, extras }],
    surface: paint({
      dustHeight: 1.2, reach: 0.6, noBottom: ['hull'], alone: ['barrel', 'gear'], place: { turret: at, barrel: at }, soot: [{ part: 'barrel', at: [0, 1.7, 2.7], radius: 1.1, strength: 0.95 }, { part: 'hull', at: [0, 1.2, 2.1], radius: 0.7, strength: 0.4 }],
      decals: [top('turret', [0, 2.03, -0.3], [1.4, 0.16]), ...twice((s) => number('hull', s, [s * 1.72, 0.9, 0.2], '451')), mark('hull', [0.55, 1.18, 1.5], [0, 0.95, 0.3], 0.32)],
    }),
  };
}

const tube = (m: Mesh, rings: [number, number, number, number][], n: number, boxy: number, x = 0): Mesh =>
  m.tube(rings.map(([z, y, rx, ry]) => [x, z, -y, rx, ry]), n, { ...along, boxy });

function blades(r: Mesh, count: number, length: number, k: number, y: number, turn = 0): void {
  r.use('metall', STEEL).cylinder(0.2 * k, 0.17 * k, 0.14 * k, 12, { at: [0, y, 0] });
  for (let i = 0; i < count; i++) r.group({ rot: [0, turn + (i * Math.PI * 2) / count, 0] }, () => {
    r.use('metall', STEEL).box(0.12 * k, 0.07, 0.55 * k, { at: [0, y + 0.03, 0.42 * k], bevel: 0.015 });
    r.use('metall', '#2a2c28').box(0.25 * k, 0.035, length, { at: [0, y + 0.05, 0.6 * k + length / 2], rot: [0.015, 0, 0.07], bevel: 0 });
    r.use('lack', '#b13a2a').box(0.255 * k, 0.04, 0.16, { at: [0, y + 0.035, 0.5 * k + length], rot: [0.015, 0, 0.07], bevel: 0 });
  });
}

/** Schlanker Kampfhubschrauber mit Tandemkanzel und Radom am Bug. */
function scoutHelicopter(): ModelSource {
  const m = new Mesh();
  m.use('lack', 'H');
  tube(m, [[-4.7, 0.82, 0.08, 0.12], [-3.4, 0.74, 0.13, 0.18], [-2.2, 0.64, 0.22, 0.28], [-1.2, 0.52, 0.4, 0.48], [0.4, 0.44, 0.44, 0.58], [1.5, 0.32, 0.38, 0.46], [2.4, 0.12, 0.26, 0.3], [2.9, 0.02, 0.1, 0.12]], 14, 2.8);
  m.use('glas', '#1a2a24');
  tube(m, [[0.1, 1.0, 0.2, 0.14], [0.45, 1.06, 0.31, 0.32], [0.95, 0.98, 0.31, 0.3], [1.15, 0.86, 0.26, 0.2]], 10, 2.6);
  tube(m, [[1.1, 0.72, 0.24, 0.18], [1.4, 0.72, 0.3, 0.3], [1.9, 0.52, 0.26, 0.26], [2.25, 0.32, 0.12, 0.12]], 10, 2.6);
  for (const s of SIDES) {
    tube(m.use('lack', 'D'), [[-1.5, 1.05, 0.13, 0.14], [-1.1, 1.06, 0.2, 0.22], [0.0, 1.06, 0.2, 0.22], [0.35, 1.05, 0.15, 0.17]], 12, 2, s * 0.42);
    m.use('metall', '#0f1110').cylinder(0.13, 0.13, 0.05, 12, { at: [s * 0.42, 1.05, 0.34], ...along, bevel: 0 });
    m.use('metall', '#4d4038').cylinder(0.15, 0.12, 0.4, 10, { at: [s * 0.46, 1.06, -1.4], rot: [-Math.PI / 2 - 0.5, 0, 0] });
    m.use('lack', 'H').box(1.5, 0.1, 0.6, { at: [s * 1.1, 0.36, -0.25], rot: [0, 0, s * 0.05], top: [0.97, 0.75], bevel: 0.025 });
    m.use('lack', 'D').cylinder(0.19, 0.19, 1.1, 12, { at: [s * 1.5, 0.06, -0.8], ...along });
    m.use('metall', '#0e0e0e').cylinder(0.16, 0.16, 0.02, 12, { at: [s * 1.5, 0.06, 0.3], ...along, bevel: 0 });
    for (const y of [0.02, 0.2]) m.use('lack', '#d3d0c3').cylinder(0.06, 0.06, 1.0, 8, { at: [s * 0.98, y, -0.7], ...along }).lathe([[0.06, 0], [0.04, 0.08], [0, 0.14]], 8, { at: [s * 0.98, y, 0.3], ...along });
    m.use('metall', DARK).rod([s * 0.35, 0.05, 0.7], [s * 0.75, -0.42, 0.85], 0.045, 6);
    m.use('gummi', '#1d1d1c').cylinder(0.2, 0.2, 0.14, 12, { at: [s * 0.71, -0.46, 0.85], rot: [0, 0, (-s * Math.PI) / 2] });
    m.use('lack', 'H').box(0.75, 0.05, 0.36, { at: [s * 0.42, 0.85, -3.9], bevel: 0.015 });
    m.use('licht', s > 0 ? '#42e07a' : '#ff4030', 1, 0.9).box(0.06, 0.05, 0.08, { at: [s * 1.85, 0.42, -0.25], bevel: 0 }).set({ glow: 0 });
  }
  m.use('lack', 'H').box(0.1, 1.2, 0.7, { at: [0, 0.75, -4.6], top: [0.8, 0.6], shift: [0, -0.4], bevel: 0.03 });
  for (let k = 0; k < 4; k++) m.use('metall', DARK).box(0.03, 0.82, 0.12, { at: [0.2, 1.6, -4.85], rot: [0.5 + (k * Math.PI) / 2, 0, 0], bevel: 0 });
  // Bug: runde Sensorkugel und Kanone
  m.use('lack', BLUE_GREY).lathe([[0, -0.2], [0.15, -0.13], [0.2, 0], [0.15, 0.13], [0, 0.2]], 14, { at: [0, 0.02, 2.95] });
  m.use('glas', RED_EYE, 1, 0.4).cylinder(0.09, 0.09, 0.02, 12, { at: [0, 0.02, 3.14], ...along, bevel: 0 }).set({ glow: 0 });
  m.use('metall', DARK).cylinder(0.15, 0.15, 0.14, 10, { at: [0, -0.3, 1.4] }).cylinder(0.04, 0.035, 0.95, 8, { at: [0, -0.28, 1.5], ...along, bevel: 0 }).cylinder(0.1, 0.13, 0.4, 10, { at: [0, 1.15, -0.1] });
  const at: P3 = [0, 1.5, 0];
  const rotor = new Mesh();
  blades(rotor, 5, 2.9, 1, 0.02);
  return {
    name: 'china-falke', parts: [{ name: 'hull', mesh: m }, { name: 'rotor', mesh: rotor, at }],
    surface: paint({
      dustHeight: 0.05, dustAmount: 0.3, place: { rotor: at }, alone: ['rotor'], soot: SIDES.map((s) => ({ part: 'hull', at: [s * 0.46, 1.2, -1.7] as P3, radius: 0.7, strength: 0.7 })),
      decals: [top('hull', [0, 0.95, -2.9], [0.8, 0.24]), ...twice((s): Decal => ({ part: 'hull', at: [s * 0.2, 0.7, -2.9], normal: [s, 0, 0], up: [0, 1, 0], size: [0.24, 0.9], shape: 'streifen', color: 'team' })), ...twice((s) => number('hull', s, [s * 0.42, 0.5, -0.8], '63'))],
    }),
  };
}

/** Schwerer Hubschrauber mit zwei Rotoren übereinander und Doppelleitwerk. */
function attackHelicopter(): ModelSource {
  const m = new Mesh();
  m.use('lack', 'H');
  tube(m, [[-4.9, 0.95, 0.2, 0.24], [-3.4, 0.86, 0.32, 0.36], [-2.0, 0.66, 0.62, 0.64], [-0.8, 0.5, 0.82, 0.84], [1.0, 0.44, 0.82, 0.82], [2.1, 0.3, 0.66, 0.62], [3.0, 0.1, 0.42, 0.4], [3.5, 0.0, 0.14, 0.16]], 16, 2.6);
  tube(m, [[-1.8, 1.36, 0.3, 0.16], [-1.1, 1.46, 0.56, 0.32], [0.5, 1.46, 0.54, 0.34], [1.2, 1.32, 0.24, 0.14]], 12, 2.6);
  m.use('glas', '#1a2a24');
  tube(m, [[1.0, 1.08, 0.42, 0.2], [1.45, 1.1, 0.56, 0.36], [2.1, 0.82, 0.5, 0.34], [2.7, 0.5, 0.28, 0.2]], 12, 2.6);
  m.use('lack', 'D').box(0.05, 0.04, 1.6, { at: [0, 1.3, 1.85], rot: [0.42, 0, 0], bevel: 0 }).box(1.0, 0.04, 0.06, { at: [0, 1.44, 1.55], rot: [0.3, 0, 0], bevel: 0 });
  for (const s of SIDES) {
    tube(m.use('lack', 'D'), [[-1.7, 1.3, 0.22, 0.24], [-1.3, 1.32, 0.3, 0.32], [0.3, 1.32, 0.3, 0.32], [0.7, 1.3, 0.22, 0.24]], 12, 2, s * 0.78);
    m.use('metall', '#0f1110').lathe([[0.2, 0], [0.12, 0.1], [0, 0.14]], 14, { at: [s * 0.78, 1.3, 0.68], ...along });
    m.use('metall', '#4d4038').cylinder(0.22, 0.17, 0.5, 12, { at: [s * 0.86, 1.32, -1.6], rot: [-Math.PI / 2, 0, s * 0.45] });
    for (const z of [-0.1, 0.5]) m.use('glas', '#1a2a24').cylinder(0.17, 0.17, 0.03, 14, { at: [s * 0.8, 0.72, z], rot: [0, 0, (-s * Math.PI) / 2], bevel: 0 });
    m.use('lack', 'H').box(2.0, 0.14, 0.9, { at: [s * 1.75, 0.5, -0.6], rot: [0, 0, -s * 0.1], top: [0.98, 0.76], bevel: 0.03 });
    for (const x of [1.35, 1.95]) {
      m.use('lack', '#5f6f3d').cylinder(0.27, 0.27, 1.5, 14, { at: [s * x, 0.08, -1.4], ...along });
      m.use('metall', DARK).cylinder(0.24, 0.24, 0.02, 14, { at: [s * x, 0.08, 0.1], ...along, bevel: 0 });
      for (let k = 0; k < 7; k++) m.use('metall', '#0e0e0e').cylinder(0.05, 0.05, 0.012, 6, { at: [s * x + (k ? Math.sin(k * 1.047) * 0.15 : 0), 0.08 + (k ? Math.cos(k * 1.047) * 0.15 : 0), 0.12], ...along, bevel: 0 });
    }
    for (const y of [0.1, 0.34]) m.use('lack', '#d3d0c3').cylinder(0.08, 0.08, 1.3, 9, { at: [s * 2.55, y, -1.3], ...along }).lathe([[0.08, 0], [0.05, 0.12], [0, 0.18]], 9, { at: [s * 2.55, y, 0], ...along });
    m.use('metall', DARK).rod([s * 0.6, 0.0, -0.6], [s * 1.05, -0.55, -0.7], 0.07, 6);
    m.use('gummi', '#1d1d1c').cylinder(0.27, 0.27, 0.2, 12, { at: [s * 0.98, -0.58, -0.7], rot: [0, 0, (-s * Math.PI) / 2] });
    // Doppelleitwerk statt Heckrotor
    m.use('lack', 'H').box(1.3, 0.09, 0.7, { at: [s * 0.65, 1.0, -4.7], bevel: 0.02 }).box(0.1, 1.5, 0.95, { at: [s * 1.3, 0.6, -4.8], top: [0.8, 0.7], shift: [0, -0.15], bevel: 0.03 });
    m.use('licht', s > 0 ? '#42e07a' : '#ff4030', 1, 0.9).box(0.07, 0.06, 0.1, { at: [s * 2.72, 0.42, -0.6], bevel: 0 }).set({ glow: 0 });
  }
  m.use('metall', DARK).cylinder(0.24, 0.24, 0.2, 12, { at: [0.45, -0.42, 1.6] }).box(0.26, 0.2, 0.6, { at: [0.45, -0.5, 1.75], bevel: 0.03 }).cylinder(0.05, 0.045, 1.2, 9, { at: [0.45, -0.4, 2.0], ...along, bevel: 0 });
  m.use('lack', BLUE_GREY).lathe([[0, -0.24], [0.18, -0.15], [0.24, 0], [0.18, 0.15], [0, 0.24]], 14, { at: [0, -0.3, 2.9] });
  m.use('glas', RED_EYE, 1, 0.4).cylinder(0.11, 0.11, 0.02, 12, { at: [0, -0.3, 3.13], ...along, bevel: 0 }).set({ glow: 0 });
  m.use('metall', STEEL).cylinder(0.17, 0.2, 0.42, 12, { at: [0, 1.68, 0] });
  const at: P3 = [0, 2.02, 0];
  const rotor = new Mesh();
  blades(rotor, 3, 3.6, 1.4, 0.02);
  rotor.use('metall', STEEL).cylinder(0.11, 0.09, 0.95, 10, { at: [0, 0.1, 0] });
  blades(rotor, 3, 3.6, 1.3, 0.82, Math.PI / 3);
  return {
    name: 'china-adler', parts: [{ name: 'hull', mesh: m }, { name: 'rotor', mesh: rotor, at }],
    surface: paint({
      dustHeight: 0.05, dustAmount: 0.3, place: { rotor: at }, alone: ['rotor'], soot: SIDES.map((s) => ({ part: 'hull', at: [s * 1.0, 1.3, -2.1] as P3, radius: 1.0, strength: 0.7 })),
      decals: [top('hull', [0, 1.24, -3.0], [1.1, 0.3]), ...twice((s) => mark('hull', [s * 1.35, 1.35, -4.75], [s, 0, 0], 0.44)), ...twice((s) => number('hull', s, [s * 0.82, 0.5, -0.9], '28'))],
    }),
  };
}

/** Jäger mit Entenflügeln, großem Deltaflügel und langem Bug. */
function deltaFighter(): ModelSource {
  const m = new Mesh();
  m.use('lack', BLUE_GREY);
  tube(m, [[-2.6, 0.05, 0.5, 0.22], [-1.4, 0.06, 0.6, 0.3], [0.0, 0.08, 0.5, 0.33], [1.0, 0.1, 0.32, 0.29], [2.0, 0.06, 0.2, 0.19], [2.9, -0.02, 0.07, 0.07], [3.15, -0.04, 0.01, 0.01]], 14, 2.8);
  m.use('glas', '#3a3010').tube([[0, 0.9, -0.34, 0.1, 0.05], [0, 1.2, -0.43, 0.19, 0.17], [0, 1.6, -0.38, 0.19, 0.16], [0, 2.1, -0.2, 0.07, 0.05]], 12, { ...along, boxy: 2.1 });
  tube(m.use('lack', '#6c797f'), [[-1.8, 0.4, 0.12, 0.06], [-0.4, 0.42, 0.16, 0.1], [1.0, 0.36, 0.1, 0.08]], 8, 2.4);
  for (const s of SIDES) {
    m.use('lack', '#6c797f').loft(mirror([[0.3, -1.3], [0.3, 0.85], [0.7, 0.75], [0.72, -1.3]], s), -0.24, mirror([[0.28, -1.3], [0.28, 0.75], [0.62, 0.66], [0.66, -1.3]], s), 0.17, { bevel: 0.03 });
    m.use('metall', '#0c0d0e').box(0.34, 0.27, 0.03, { at: [s * 0.51, -0.17, 0.8], rot: [0, -s * 0.2, 0], bevel: 0 });
    // Entenflügel, Deltaflügel, Seitenleitwerke
    m.use('lack', BLUE_GREY).loft(mirror([[0.4, 0.65], [0.4, 1.2], [1.35, 0.55], [1.3, 0.35]], s), 0.17, mirror([[0.4, 0.67], [0.4, 1.17], [1.32, 0.54], [1.28, 0.37]], s), 0.23, { bevel: 0.008 });
    m.loft(mirror([[0.5, -2.15], [0.5, 0.35], [2.4, -1.75], [2.4, -2.1]], s), -0.02, mirror([[0.5, -2.13], [0.5, 0.26], [2.36, -1.77], [2.36, -2.08]], s), 0.08, { bevel: 0.015 });
    m.use('lack', '#6c797f').loft(mirror([[0.75, -2.35], [0.75, -2.12], [2.1, -2.07], [2.1, -2.24]], s), 0.0, mirror([[0.75, -2.35], [0.75, -2.12], [2.1, -2.07], [2.1, -2.24]], s), 0.06, { bevel: 0 });
    m.use('lack', BLUE_GREY).box(0.055, 0.95, 0.85, { at: [s * 0.52, 0.16, -2.05], rot: [0, 0, -s * 0.3], top: [0.7, 0.45], shift: [0, -0.35], bevel: 0.015 });
    m.box(0.04, 0.32, 0.6, { at: [s * 0.55, -0.42, -2.05], rot: [0, 0, s * 0.35], bevel: 0.01 });
    m.use('licht', s > 0 ? '#42e07a' : '#ff4030', 1, 1).box(0.05, 0.05, 0.12, { at: [s * 2.38, 0.03, -1.9], bevel: 0 }).set({ glow: 0 });
    m.use('metall', '#3a3532').cylinder(0.24, 0.19, 0.5, 16, { at: [s * 0.27, 0.05, -2.4], rot: [-Math.PI / 2, 0, 0] });
    m.use('licht', '#ff8a3a', 1, 1.3).cylinder(0.14, 0.14, 0.02, 12, { at: [s * 0.27, 0.05, -2.89], rot: [-Math.PI / 2, 0, 0], bevel: 0 }).set({ glow: 0 });
    for (const [x, z] of [[1.05, -0.95], [1.65, -1.45]] as const) {
      m.use('metall', DARK).box(0.05, 0.1, 0.5, { at: [s * x, -0.11, z], bevel: 0 });
      m.use('lack', '#dcd9cc').cylinder(0.06, 0.06, 1.15, 9, { at: [s * x, -0.17, z - 0.5], ...along }).lathe([[0.06, 0], [0.035, 0.12], [0, 0.2]], 9, { at: [s * x, -0.17, z + 0.65], ...along });
      for (let k = 0; k < 4; k++) m.use('metall', STEEL).box(0.02, 0.22, 0.16, { at: [s * x, -0.17, z - 0.42], rot: [0, 0, (k * Math.PI) / 2 + 0.785], bevel: 0 });
    }
  }
  return jetSource('china-sperber', m, landingGear(1.7, -0.85, 0.62, 0.74), [
    ...twice((s) => top('hull', [s * 1.45, 0.08, -1.35], [0.18, 1.2])), ...twice((s) => mark('hull', [s * 0.68, 0.7, -2.3], [s, 0.3, 0], 0.32)), ...twice((s) => number('hull', s, [s * 0.33, 0.12, 1.35], '20')),
  ], [[0.27, 0.05, -2.8], [-0.27, 0.05, -2.8]], CHINA_LIVERY);
}

/** Jagdbomber mit gepfeilten Schulterflügeln, zwei Triebwerken am Rumpf und vollen Bombenträgern. */
function fighterBomber(): ModelSource {
  const m = new Mesh();
  m.use('lack', 'H');
  tube(m, [[-2.7, 0.3, 0.42, 0.22], [-1.6, 0.25, 0.55, 0.36], [0.0, 0.15, 0.5, 0.42], [1.2, 0.1, 0.34, 0.36], [2.1, 0.02, 0.24, 0.24], [2.8, -0.06, 0.1, 0.1], [3.05, -0.08, 0.02, 0.02]], 14, 2.8);
  m.use('glas', '#1a2a24').tube([[0, 0.7, -0.42, 0.12, 0.06], [0, 1.0, -0.52, 0.21, 0.2], [0, 1.6, -0.44, 0.21, 0.19], [0, 2.1, -0.22, 0.08, 0.06]], 12, { ...along, boxy: 2.2 });
  m.use('lack', 'D').box(0.44, 0.02, 0.05, { at: [0, 0.7, 1.35], rot: [0.2, 0, 0], bevel: 0 });
  for (const s of SIDES) {
    m.use('lack', 'D').box(0.3, 0.5, 1.7, { at: [s * 0.55, -0.12, 0.0], top: [0.8, 0.95], bevel: 0.06 });
    m.use('metall', '#0c0d0e').box(0.24, 0.42, 0.03, { at: [s * 0.55, -0.08, 0.87], bevel: 0 });
    // Gepfeilter Flügel hoch am Rumpf, leicht hängend
    m.group({ at: [s * 0.45, 0.42, 0], rot: [0, 0, -s * 0.09] }, () => {
      m.use('lack', 'H').loft(mirror([[0, -1.1], [0, 0.65], [2.0, -0.75], [2.0, -1.35]], s), 0, mirror([[0, -1.08], [0, 0.58], [1.97, -0.78], [1.97, -1.32]], s), 0.1, { bevel: 0.015 });
      m.use('lack', 'D').loft(mirror([[0.3, -1.32], [0.3, -1.05], [1.7, -1.22], [1.7, -1.42]], s), 0.01, mirror([[0.3, -1.32], [0.3, -1.05], [1.7, -1.22], [1.7, -1.42]], s), 0.08, { bevel: 0 });
      m.use('licht', s > 0 ? '#42e07a' : '#ff4030', 1, 1).box(0.05, 0.06, 0.14, { at: [s * 2.0, 0.03, -1.0], bevel: 0 }).set({ glow: 0 });
      for (const [x, z] of [[0.5, -0.1], [0.98, -0.42], [1.46, -0.75]] as const) {
        m.use('metall', DARK).box(0.06, 0.2, 0.6, { at: [s * x, -0.2, z], bevel: 0 });
        m.use('lack', '#5f6f3d').cylinder(0.12, 0.12, 0.8, 10, { at: [s * x, -0.32, z - 0.45], ...along }).lathe([[0.12, 0], [0.085, 0.18], [0, 0.3]], 10, { at: [s * x, -0.32, z + 0.35], ...along });
        m.use('lack', '#8c2a20').cylinder(0.123, 0.123, 0.06, 10, { at: [s * x, -0.32, z + 0.2], ...along, bevel: 0 });
        for (let k = 0; k < 4; k++) m.use('metall', STEEL).box(0.02, 0.28, 0.18, { at: [s * x, -0.32, z - 0.46], rot: [0, 0, (k * Math.PI) / 2 + 0.785], bevel: 0 });
      }
    });
    m.use('lack', 'H').loft(mirror([[0.4, -2.95], [0.4, -2.1], [1.4, -2.75], [1.4, -3.05]], s), 0.2, mirror([[0.4, -2.93], [0.4, -2.15], [1.37, -2.77], [1.37, -3.02]], s), 0.27, { bevel: 0.01 });
    m.use('metall', '#3a3532').cylinder(0.23, 0.18, 0.4, 16, { at: [s * 0.26, 0.3, -2.55], rot: [-Math.PI / 2, 0, 0] });
    m.use('licht', '#ff8a3a', 1, 1.2).cylinder(0.14, 0.14, 0.02, 12, { at: [s * 0.26, 0.3, -2.94], rot: [-Math.PI / 2, 0, 0], bevel: 0 }).set({ glow: 0 });
  }
  m.use('lack', 'H').box(0.08, 1.15, 1.1, { at: [0, 0.45, -2.15], top: [0.8, 0.5], shift: [0, -0.45], bevel: 0.02 });
  return jetSource('china-habicht', m, landingGear(1.7, -0.5, 0.6, 0.78), [
    ...twice((s) => top('hull', [s * 1.7, 0.4, -0.65], [0.2, 1.1])), ...twice((s) => mark('hull', [s * 0.05, 1.05, -2.35], [s, 0, 0], 0.4)), ...twice((s) => number('hull', s, [s * 0.36, 0.15, 1.05], '54')),
  ], [[0.26, 0.3, -2.8], [-0.26, 0.3, -2.8]], CHINA_LIVERY);
}

export const CHINA_VEHICLES: Record<string, () => ModelSource> = {
  'china-bulle': battleTank, 'china-koloss': siegeTank, 'china-fuchs': scoutCar, 'china-haubitze': howitzer, 'china-hagel': rocketTruck, 'china-stachel': flakTank, walze: flameTank,
  'china-falke': scoutHelicopter, 'china-adler': attackHelicopter, 'china-sperber': deltaFighter, 'china-habicht': fighterBomber,
};
