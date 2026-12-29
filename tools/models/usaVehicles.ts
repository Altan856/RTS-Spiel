/** Fahrzeuge und Flugzeuge der USA: flache, glatte Formen, lange Schürzen, fernbediente Waffenstationen, viel Elektronik. */
import { antenna, cannon, chassis, DARK, FORWARD, GLASS, grille, hatch, rack, sight, shell, skirts, smoke, station, STEEL } from './armour.ts';
import { jetSource, landingGear, mirror } from './aircraft.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import type { Decal, SurfaceSpec } from './surface.ts';
import { SIDES, TURRET_AT } from './tank.ts';
import { USA_LIVERY } from './usa.ts';
import { lamp, number, vehicleSurface, wheel } from './vehicles.ts';

const along = { rot: FORWARD };
const GREY = '#8d9498';
const DEEP = '#6b7276';
const paint = (o: Partial<SurfaceSpec>): SurfaceSpec => vehicleSurface({ livery: USA_LIVERY, ...o });
const top = (part: string, at: P3, size: [number, number]): Decal => ({ part, at, normal: [0, 1, 0], up: [0, 0, 1], size, shape: 'streifen', color: 'team' });
const mark = (part: string, at: P3, normal: P3, size: number): Decal => ({ part, at, normal, up: Math.abs(normal[1]) > 0.7 ? [0, 0, -1] : [0, 1, 0], size: [size, size], shape: 'raute', color: 'team' });
const twice = (f: (s: 1 | -1) => Decal): Decal[] => SIDES.map(f);

/** Kampfpanzer: breiter, flacher Turm mit schrägen Wangen, lange glatte Schürzen, Turbinenheck. */
function battleTank(): ModelSource {
  const m = new Mesh();
  const { gear, extras } = chassis(m);
  m.use('lack', 'H');
  shell(m, [[1.62, -2.35], [1.62, 1.95], [1.1, 2.5]], [0.96, 0.96, 0.86], [[1.52, -2.3], [1.52, 0.9], [1.0, 1.02]], [1.3, 1.34, 1.34]);
  skirts(m, 1.66, 0.6, 0.46, -2.3, 2.1, 7, { rubber: '#2a2823' });
  grille(m, 0, 1.31, -1.75, 2.4, 0.9, 7);
  m.use('metall', DARK).box(2.5, 0.42, 0.08, { at: [0, 0.86, -2.36], bevel: 0.02 });
  for (let i = 0; i < 5; i++) m.use('metall', STEEL).box(2.4, 0.03, 0.07, { at: [0, 0.9 + i * 0.075, -2.41], rot: [0.5, 0, 0], bevel: 0 });
  for (const s of SIDES) {
    lamp(m, s * 1.15, 1.08, 1.95);
    lamp(m, s * 1.35, 1.08, -2.4, true);
    m.use('lack', 'D').box(0.62, 0.05, 0.46, { at: [s * 1.32, 1.0, 2.22], rot: [0.36, 0, 0], bevel: 0.02 });
    m.use('metall', STEEL).box(0.12, 0.14, 0.16, { at: [s * 0.62, 0.72, 2.44], bevel: 0.03 });
  }
  hatch(m, 0, 1.35, 0.62, 0.28, 3, 0.06);
  m.use('metall', DARK).cylinder(1.0, 0.95, 0.05, 26, { at: [0, 1.33, TURRET_AT[2]], bevel: 0.01 });
  const t = new Mesh();
  t.use('lack', 'H');
  shell(t, [[1.12, -1.35], [1.22, 0.1], [1.05, 0.72], [0.52, 1.12]], [0.1, 0.06, 0.08, 0.1], [[0.98, -1.3], [1.02, -0.05], [0.88, 0.4], [0.42, 0.68]], [0.66, 0.7, 0.66, 0.62], 0.05);
  for (const s of SIDES) {
    // Seitliche Staukästen, Fugen der Wangenpanzerung, Munitionsluken im Heck
    t.use('lack', 'H', 0.93).box(0.16, 0.34, 0.95, { at: [s * 1.2, 0.18, -0.72], rot: [0, 0, s * 0.18], bevel: 0.035 });
    t.use('metall', STEEL).box(0.03, 0.05, 0.12, { at: [s * 1.29, 0.36, -0.5], bevel: 0 }).box(0.03, 0.05, 0.12, { at: [s * 1.29, 0.36, -0.95], bevel: 0 });
    t.use('lack', 'D').box(0.62, 0.035, 0.6, { at: [s * 0.45, 0.66, -0.98], bevel: 0.012 });
    t.use('lack', 'H', 1.05).box(0.5, 0.05, 0.42, { at: [s * 0.62, 0.58, 0.5], rot: [0.42, s * 0.5, 0], bevel: 0.02 });
  }
  smoke(t, 1.12, 0.42, 0.3, 6);
  rack(t, 0.2, -1.58, 2.0, 0.42);
  hatch(t, 0.42, 0.68, -0.32, 0.31, 8, 0.12);
  hatch(t, -0.45, 0.68, -0.3, 0.27);
  station(t, 0.42, 0.85, -0.3, 1.05);
  sight(t, 0.5, 0.64, 0.24, 1.05);
  sight(t, -0.42, 0.68, 0.16, 0.8);
  // Drohnenabwehr und Antennen
  t.use('lack', DEEP).box(0.24, 0.16, 0.24, { at: [-0.75, 0.68, -0.72], bevel: 0.04 });
  antenna(t, 0.86, 0.62, -1.18, 1.5);
  antenna(t, -0.86, 0.62, -1.18, 1.2);
  const at: P3 = [...TURRET_AT];
  return {
    name: 'usa-bulle',
    parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: t, at }, { name: 'barrel', mesh: cannon({ y: 0.37, from: 1.05, to: 4.06, r: 0.105, evac: 0.5, bands: 3, mantlet: [0.72, 0.42, 0.4] }), at }, { name: 'gear', mesh: gear, extras }],
    surface: paint({
      dustHeight: 1.2, reach: 0.6, noBottom: ['hull', 'barrel'], alone: ['barrel', 'gear'], place: { turret: at, barrel: at },
      soot: [{ part: 'barrel', at: [0, 1.73, 3.95], radius: 0.7, strength: 0.9 }, { part: 'hull', at: [0, 1.05, -2.5], radius: 1.1, strength: 0.7 }],
      decals: [top('turret', [0, 2.05, -0.56], [1.5, 0.16]), mark('hull', [0.62, 1.24, 1.5], [0, 0.96, 0.3], 0.34), ...twice((s) => number('turret', s, [s * 1.28, 1.72, -0.92], '66')), ...twice((s) => mark('hull', [s * 1.7, 0.85, -1.4], [s, 0, 0], 0.3))],
      seams: [{ part: 'turret', normal: [0, 0, 1], offset: -0.86, min: [-1, 1.95, -1.6], max: [1, 2.15, 0] }, { part: 'turret', normal: [1, 0, 0], offset: 0, min: [-1, 1.95, -0.8], max: [1, 2.15, 0.7] }],
    }),
  };
}

/** Schwerer Panzer mit Doppelrohr, Raketenkästen am Turm und Kachelpanzerung. */
function siegeTank(): ModelSource {
  const m = new Mesh();
  const { gear, extras } = chassis(m, true);
  m.use('lack', 'H');
  shell(m, [[2.08, -2.95], [2.08, 2.45], [1.4, 3.2]], [1.18, 1.18, 1.05], [[1.95, -2.88], [1.95, 1.2], [1.3, 1.4]], [1.6, 1.68, 1.68], 0.06);
  skirts(m, 2.12, 0.68, 0.64, -2.85, 2.6, 7, { tiles: true, rubber: '#2a2823' });
  for (const x of [-0.78, 0.78]) grille(m, x, 1.62, -2.1, 1.35, 1.2, 7);
  for (const s of SIDES) {
    lamp(m, s * 1.4, 1.34, 2.55);
    lamp(m, s * 1.7, 1.34, -2.98, true);
    m.use('lack', 'D').box(0.84, 0.06, 0.6, { at: [s * 1.64, 1.24, 2.86], rot: [0.36, 0, 0], bevel: 0.02 });
    m.use('metall', DARK).box(0.8, 0.3, 0.1, { at: [s * 0.9, 1.2, -2.98], bevel: 0.02 });
    for (let i = 0; i < 5; i++) m.use('lack', 'H', i % 2 ? 0.92 : 1.04).box(0.4, 0.08, 0.4, { at: [s * (0.24 + (i % 3) * 0.44), 1.5 - Math.floor(i / 3) * 0.2, 1.95 + Math.floor(i / 3) * 0.48], rot: [0.36, 0, 0], bevel: 0.02 });
  }
  hatch(m, 0, 1.68, 0.95, 0.3, 3, 0.06);
  m.use('metall', DARK).cylinder(1.4, 1.34, 0.06, 28, { at: [0, 1.67, -0.15], bevel: 0.01 });
  const t = new Mesh();
  t.use('lack', 'H');
  shell(t, [[1.35, -1.9], [1.62, -0.6], [1.55, 0.55], [0.95, 1.4]], [0.16, 0.08, 0.08, 0.1], [[1.15, -1.8], [1.32, -0.6], [1.22, 0.25], [0.76, 0.86]], [0.84, 0.9, 0.86, 0.8], 0.06);
  for (const s of SIDES) {
    // Raketenkästen mit je vier Klappen
    t.use('lack', 'H', 0.95).box(0.46, 0.52, 1.25, { at: [s * 1.78, 0.32, -0.45], rot: [-0.12, 0, 0], bevel: 0.05 });
    for (const y of [0.42, 0.66]) for (const x of [-0.1, 0.1]) t.use('metall', '#15181a').box(0.17, 0.19, 0.03, { at: [s * 1.78 + x, y - 0.08, 0.2], rot: [-0.12, 0, 0], bevel: 0.01 });
    t.use('lack', 'H', 1.04).box(0.72, 0.06, 0.55, { at: [s * 0.86, 0.74, 0.62], rot: [0.42, s * 0.5, 0], bevel: 0.02 });
  }
  smoke(t, 1.3, 0.72, -1.0, 6, 1.1);
  rack(t, 0.3, -2.12, 2.1, 0.46);
  hatch(t, -0.52, 0.88, -0.55, 0.38, 8, 0.15);
  hatch(t, 0.55, 0.88, -0.7, 0.3);
  station(t, -0.52, 1.08, -0.5, 1.35);
  sight(t, 0.66, 0.82, 0.18, 1.3);
  t.use('lack', DEEP).cylinder(0.2, 0.17, 0.26, 12, { at: [0.1, 0.9, -1.15] });
  antenna(t, 0.95, 0.84, -1.55, 1.8);
  antenna(t, -0.95, 0.84, -1.55, 1.4);
  t.use('lack', 'D').box(1.6, 0.5, 0.46, { at: [0, 0.22, 1.3], top: [0.95, 0.8], bevel: 0.07 });
  const at: P3 = [0, 1.7, -0.15];
  const gun = (s: 1 | -1): Mesh => cannon({ x: s * 0.42, y: 0.5, from: 1.7, to: 4.97, r: 0.13, evac: 0.42, bands: 3, mantlet: [0.54, 0.44, 0.42] });
  return {
    name: 'usa-koloss',
    parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: t, at }, { name: 'barrel', mesh: gun(1), at }, { name: 'barrel2', mesh: gun(-1), at }, { name: 'gear', mesh: gear, extras }],
    surface: paint({
      dustHeight: 1.5, reach: 0.65, alone: ['barrel', 'barrel2', 'gear'], place: { turret: at, barrel: at, barrel2: at }, noBottom: ['hull', 'barrel', 'barrel2'],
      soot: [{ part: 'barrel', at: [0.42, 2.2, 4.8], radius: 0.8, strength: 0.9 }, { part: 'barrel2', at: [-0.42, 2.2, 4.8], radius: 0.8, strength: 0.9 }, { part: 'hull', at: [0, 1.4, -3.1], radius: 1.3, strength: 0.7 }],
      decals: [top('turret', [0, 2.58, -1.4], [1.9, 0.2]), mark('hull', [0, 1.62, 1.75], [0, 0.95, 0.3], 0.42), ...twice((s) => mark('turret', [s * 2.02, 2.3, -0.6], [s, 0, 0], 0.36)), ...twice((s) => number('hull', s, [s * 2.0, 1.45, -2.2], '07'))],
      seams: [{ part: 'turret', normal: [1, 0, 0], offset: 0, min: [-1, 2.4, -1.6], max: [1, 2.8, 0.9] }],
    }),
  };
}

/** Geländewagen: breite Spur, kantige Kabine, schräges Heck, Waffenstation auf dem Dach. */
function scoutCar(): ModelSource {
  const m = new Mesh();
  const gear = new Mesh();
  for (const s of SIDES) for (const z of [-1.25, 1.28]) wheel(gear, s, 1.0, 0.54, z, 0.54, 0.4);
  for (const z of [-1.25, 1.28]) gear.use('metall', DARK).rod([-0.95, 0.54, z], [0.95, 0.54, z], 0.06, 6);
  m.use('metall', DARK).box(1.2, 0.2, 3.8, { at: [0, 0.5, 0], bevel: 0.03 });
  m.use('lack', 'H');
  shell(m, [[0.8, -1.9], [0.8, 1.85]], 0.64, [[1.0, -2.0], [0.98, 1.98]], [1.1, 1.04], 0.03);
  // Kurze Haube, Kabine über fast die ganze Länge, abfallendes Heck
  shell(m, [[0.96, 0.7], [0.86, 1.98]], [1.08, 1.03], [[0.86, 0.78], [0.72, 1.84]], [1.42, 1.22], 0.04);
  shell(m, [[1.0, -1.98], [1.0, 0.82]], 1.08, [[0.78, -1.15], [0.78, 0.22]], 1.86, 0.05);
  for (const s of SIDES) {
    m.use('glas', GLASS).box(0.7, 0.46, 0.04, { at: [s * 0.39, 1.24, 0.66], rot: [-0.66, 0, 0], bevel: 0.01 });
    for (const z of [0.12, -0.62]) {
      m.use('glas', GLASS).box(0.04, 0.32, 0.5, { at: [s * 0.925, 1.36, z], rot: [0, 0, s * 0.28], bevel: 0.01 });
      m.use('lack', 'H', 0.94).box(0.05, 0.44, 0.7, { at: [s * 1.0, 0.86, z], bevel: 0.02 });
      m.use('metall', DARK).box(0.03, 0.04, 0.14, { at: [s * 1.035, 1.16, z - 0.2], bevel: 0 });
    }
    m.use('lack', 'D');
    for (const z of [-1.25, 1.28]) m.box(0.46, 0.06, 1.0, { at: [s * 1.0, 1.14, z], bevel: 0.02 });
    m.use('metall', DARK).rod([s * 0.95, 1.36, 0.72], [s * 1.18, 1.46, 0.78], 0.015, 4).box(0.05, 0.22, 0.14, { at: [s * 1.19, 1.36, 0.78], bevel: 0.015 });
    m.box(0.16, 0.05, 1.3, { at: [s * 1.02, 0.5, 0], bevel: 0.015 });
    lamp(m, s * 0.68, 0.86, 2.0);
    lamp(m, s * 0.78, 0.84, -2.03, true);
    m.use('lack', '#6d6850').box(0.14, 0.34, 0.28, { at: [s * 0.62, 1.2, -1.75], rot: [-0.7, 0, 0], bevel: 0.03 });
  }
  m.use('metall', DARK).box(2.0, 0.22, 0.16, { at: [0, 0.58, 2.05], bevel: 0.04 });
  for (let i = 0; i < 7; i++) m.box(0.05, 0.24, 0.03, { at: [-0.36 + i * 0.12, 0.98, 1.97], bevel: 0 });
  m.cylinder(0.05, 0.05, 1.0, 8, { at: [0.9, 1.1, 0.72] }).cylinder(0.08, 0.08, 0.14, 8, { at: [0.9, 2.06, 0.72] });
  antenna(m, -0.72, 1.6, -1.2, 1.5);
  antenna(m, 0.72, 1.6, -1.2, 1.1);
  const t = new Mesh();
  t.use('metall', DARK).cylinder(0.42, 0.4, 0.07, 18, { at: [0, -0.02, 0] }).box(0.32, 0.18, 0.34, { at: [0, 0.03, -0.04], bevel: 0.04 });
  for (const x of [-0.1, 0.1]) t.use('metall', DARK).box(0.09, 0.14, 0.56, { at: [x, 0.17, 0.2], bevel: 0.02 }).cylinder(0.034, 0.03, 0.85, 8, { at: [x, 0.24, 0.48], rot: FORWARD, bevel: 0 }).cylinder(0.045, 0.045, 0.1, 8, { at: [x, 0.24, 1.28], rot: FORWARD, bevel: 0 });
  t.use('lack', 'H').box(0.24, 0.26, 0.4, { at: [0.34, 0.1, 0.02], bevel: 0.035 }).box(0.22, 0.24, 0.26, { at: [-0.34, 0.14, 0.08], bevel: 0.035 });
  t.use('glas', '#2a6f8c', 1, 0.3).box(0.14, 0.12, 0.02, { at: [-0.34, 0.2, 0.22], bevel: 0 }).set({ glow: 0 });
  const at: P3 = [0, 1.85, -0.35];
  return {
    name: 'usa-fuchs', parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: t, at }, { name: 'gear', mesh: gear }],
    surface: paint({
      place: { turret: at }, noBottom: ['hull'], soot: [{ part: 'turret', at: [0, 2.09, 1.03], radius: 0.4, strength: 0.7 }],
      decals: [top('hull', [0, 1.36, 1.3], [1.3, 0.14]), ...twice((s) => mark('hull', [s * 1.0, 1.0, -0.62], [s, 0, 0], 0.28)), ...twice((s) => number('hull', s, [s * 1.0, 1.02, 0.14], '23'))],
      seams: [{ part: 'hull', normal: [1, 0, 0], offset: 0, min: [-0.1, 1.1, 0.7], max: [0.1, 1.5, 1.8] }],
    }),
  };
}

/** Selbstfahrlafette: kantiger großer Turm weit hinten, langes Rohr. */
function howitzer(): ModelSource {
  const m = new Mesh();
  const { gear, extras } = chassis(m);
  m.use('lack', 'H');
  shell(m, [[1.62, -2.35], [1.62, 1.75], [1.25, 2.45]], [0.96, 0.96, 0.84], [[1.55, -2.3], [1.52, 0.95], [1.12, 1.35]], 1.32);
  skirts(m, 1.65, 0.68, 0.36, -2.2, 2.0, 5);
  grille(m, 0.55, 1.33, 1.02, 0.9, 0.6);
  hatch(m, -0.75, 1.32, 0.95, 0.27, 3, 0.07);
  for (const s of SIDES) {
    lamp(m, s * 1.15, 1.08, 2.1);
    lamp(m, s * 1.35, 1.08, -2.38, true);
    m.use('metall', STEEL).box(0.8, 0.5, 0.09, { at: [s * 0.62, 0.62, -2.5], rot: [-0.24, 0, 0], bevel: 0.03 });
  }
  m.use('metall', DARK).cylinder(1.2, 1.15, 0.06, 26, { at: [0, 1.31, -0.6], bevel: 0.01 });
  const at: P3 = [0, 1.36, -0.6];
  const t = new Mesh();
  t.use('lack', 'H');
  shell(t, [[1.48, -1.65], [1.48, 0.55], [0.95, 1.2]], 0.04, [[1.3, -1.6], [1.3, 0.2], [0.8, 0.52]], [1.3, 1.36, 1.3], 0.06);
  for (const s of SIDES) {
    for (let i = 0; i < 3; i++) t.use('lack', 'H', i % 2 ? 0.93 : 1.03).box(0.07, 0.8, 0.62, { at: [s * 1.44, 0.28, -1.2 + i * 0.68], rot: [0, 0, s * 0.14], bevel: 0.025 });
    t.use('metall', STEEL).box(0.03, 0.05, 0.14, { at: [s * 1.47, 0.72, -0.4], bevel: 0 });
  }
  smoke(t, 1.0, 1.02, 0.45, 4);
  t.use('lack', 'D').box(1.7, 0.85, 0.1, { at: [0, 0.2, -1.68], bevel: 0.03 });
  hatch(t, 0.6, 1.33, -0.4, 0.33, 7, 0.12);
  hatch(t, -0.55, 1.33, -0.6, 0.27);
  station(t, 0.6, 1.48, -0.36);
  sight(t, -0.6, 1.32, 0.0);
  t.use('lack', DEEP).box(0.7, 0.18, 0.5, { at: [-0.45, 1.33, -1.25], bevel: 0.04 });
  antenna(t, 1.1, 1.3, -1.4, 1.7);
  t.use('lack', 'D').box(0.9, 0.76, 0.5, { at: [0, 0.36, 0.84], bevel: 0.07 });
  const b = new Mesh();
  b.group({ at: [0, 0.78, 0.95], rot: [-0.42, 0, 0] }, () => {
    b.use('lack', 'D').box(0.62, 0.56, 0.4, { at: [0, -0.28, 0.12], bevel: 0.06 });
    b.use('lack', 'H').cylinder(0.18, 0.165, 1.7, 14, { at: [0, 0, 0.3], ...along }).cylinder(0.14, 0.125, 1.8, 14, { at: [0, 0, 1.9], ...along });
    b.use('lack', 'D').cylinder(0.215, 0.215, 0.42, 14, { at: [0, 0, 2.0], ...along });
    for (const x of [-0.14, 0.14]) b.use('metall', STEEL).cylinder(0.075, 0.075, 1.2, 8, { at: [x, 0.24, 0.3], ...along });
    for (const z of [1.15, 1.7, 2.9]) b.use('metall', STEEL).cylinder(0.185, 0.185, 0.05, 14, { at: [0, 0, z], ...along });
    b.use('metall', DARK).box(0.44, 0.3, 0.42, { at: [0, -0.15, 3.68], bevel: 0.05 }).cylinder(0.1, 0.1, 0.05, 10, { at: [0, 0, 3.9], ...along });
  });
  return {
    name: 'usa-haubitze', parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: t, at }, { name: 'barrel', mesh: b, at }, { name: 'gear', mesh: gear, extras }],
    surface: paint({
      dustHeight: 1.25, alone: ['barrel', 'gear'], place: { turret: at, barrel: at }, noBottom: ['hull'], soot: [{ part: 'barrel', at: [0, 3.7, 3.9], radius: 0.8, strength: 0.9 }],
      decals: [top('turret', [0, 2.7, -1.5], [2.1, 0.18]), mark('hull', [0, 1.2, 1.9], [0, 0.9, 0.4], 0.34), ...twice((s) => mark('turret', [s * 1.42, 2.1, 0.1], [s, 0, 0], 0.36)), ...twice((s) => number('turret', s, [s * 1.44, 2.1, -1.1], '52'))],
    }),
  };
}

/** Raketenwerfer auf Lkw: zwei große Startbehälter mit je sechs Rohren. */
function rocketTruck(): ModelSource {
  const m = new Mesh();
  const gear = new Mesh();
  const axles = [-2.1, -1.0, 2.0];
  for (const s of SIDES) for (const z of axles) wheel(gear, s, 1.24, 0.62, z, 0.62, 0.48);
  for (const z of axles) gear.use('metall', DARK).rod([-1.2, 0.62, z], [1.2, 0.62, z], 0.08, 6);
  m.use('metall', DARK).box(1.4, 0.34, 6.0, { at: [0, 0.68, 0], bevel: 0.04 });
  m.use('lack', 'H');
  shell(m, [[1.32, 1.2], [1.32, 2.7], [1.1, 3.12]], 1.0, [[1.22, 1.25], [1.22, 2.35], [1.0, 2.6]], [2.3, 2.3, 2.22], 0.06);
  for (const s of SIDES) {
    m.use('glas', GLASS).box(0.92, 0.5, 0.05, { at: [s * 0.52, 1.62, 2.9], rot: [-0.36, 0, 0], bevel: 0.015 }).box(0.05, 0.46, 0.7, { at: [s * 1.28, 1.62, 2.0], rot: [0, 0, s * 0.08], bevel: 0.015 });
    m.use('lack', 'H', 0.93).box(0.05, 0.5, 0.95, { at: [s * 1.33, 1.06, 2.0], bevel: 0.02 });
    lamp(m, s * 0.95, 1.08, 3.14);
    lamp(m, s * 1.05, 1.08, -3.03, true);
    m.use('lack', 'D').box(0.56, 0.06, 2.6, { at: [s * 1.24, 1.32, -1.55], bevel: 0.02 });
    m.use('lack', 'H', 0.95).box(0.5, 0.6, 1.5, { at: [s * 1.18, 0.72, 0.42], bevel: 0.05 });
    m.use('metall', STEEL).box(0.22, 0.5, 0.22, { at: [s * 0.86, 0.5, -2.9], bevel: 0.03 }).cylinder(0.22, 0.22, 0.07, 12, { at: [s * 0.86, 0.3, -2.9] });
    m.use('metall', DARK).rod([s * 1.24, 1.95, 2.6], [s * 1.54, 2.03, 2.72], 0.018, 4).box(0.06, 0.34, 0.18, { at: [s * 1.55, 1.76, 2.72], bevel: 0.02 });
  }
  m.use('metall', DARK).box(2.5, 0.28, 0.18, { at: [0, 0.68, 3.16], bevel: 0.04 });
  hatch(m, 0.5, 2.3, 1.75, 0.27);
  m.use('lack', DEEP).box(0.6, 0.2, 0.4, { at: [-0.5, 2.3, 1.7], bevel: 0.05 });
  m.use('lack', 'D').box(2.5, 0.12, 4.1, { at: [0, 1.0, -0.95], bevel: 0.03 });
  m.use('metall', DARK).cylinder(0.95, 0.9, 0.12, 24, { at: [0, 1.1, -1.25], bevel: 0.01 });
  const at: P3 = [0, 1.24, -1.25];
  const lift = 0.62;
  const t = new Mesh();
  t.use('lack', 'D').box(1.6, 0.3, 1.6, { at: [0, 0, 0], bevel: 0.05 });
  for (const s of SIDES) {
    t.use('lack', 'H').box(0.2, 0.95, 0.9, { at: [s * 0.95, 0.2, -0.45], top: [1, 0.5], bevel: 0.03 });
    t.use('metall', STEEL).rod([s * 0.5, 0.3, 0.62], [s * 0.5, 1.25, 0.55], 0.08, 7);
  }
  t.group({ at: [0, 0.78, -0.5], rot: [-lift, 0, 0] }, () => {
    t.use('lack', 'D').box(2.2, 0.14, 2.8, { at: [0, 0, 0.5], bevel: 0.03 });
    for (const s of SIDES) {
      t.use('lack', 'H').box(1.04, 0.86, 3.3, { at: [s * 0.56, 0.14, 0.55], bevel: 0.05 });
      for (const z of [-0.85, 0.1, 1.05, 2.0]) t.use('lack', 'D').box(1.09, 0.9, 0.09, { at: [s * 0.56, 0.12, z], bevel: 0.015 });
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
        const [x, y] = [s * 0.56 + (i - 1) * 0.31, 0.38 + j * 0.38];
        t.use('metall', STEEL).cylinder(0.145, 0.145, 0.05, 14, { at: [x, y, 2.18], ...along, bevel: 0 });
        t.use('lack', '#c8c2b2').lathe([[0.12, 0], [0.08, 0.06], [0, 0.09]], 12, { at: [x, y, 2.23], ...along });
        t.use('metall', '#15130f').cylinder(0.13, 0.13, 0.03, 12, { at: [x, y, -1.13], ...along, bevel: 0 });
      }
    }
  });
  const slope: [P3, P3] = [[0, Math.cos(lift), -Math.sin(lift)], [0, Math.sin(lift), Math.cos(lift)]];
  return {
    name: 'usa-hagel', parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: t, at }, { name: 'gear', mesh: gear }],
    surface: paint({
      dustHeight: 1.3, place: { turret: at }, noBottom: ['hull'], alone: ['turret'], soot: [{ part: 'turret', at: [0, 1.6, -2.7], radius: 1.1, strength: 0.8 }],
      decals: [{ part: 'turret', at: [0, 3.1, -1.65], normal: slope[0], up: slope[1], size: [2.1, 0.28], shape: 'streifen', color: 'team' }, mark('hull', [0, 2.3, 2.2], [0, 1, 0], 0.4), ...twice((s) => number('hull', s, [s * 1.34, 1.32, 2.0], '31'))],
    }),
  };
}

/** Flugabwehrpanzer: flacher Turm mit zwei Drehrohrkanonen und Suchradar. */
function flakTank(): ModelSource {
  const m = new Mesh();
  const { gear, extras } = chassis(m);
  m.use('lack', 'H');
  shell(m, [[1.6, -2.3], [1.6, 1.7], [1.05, 2.45]], [0.96, 0.96, 0.82], [[1.5, -2.25], [1.48, 0.9], [0.95, 1.1]], 1.3);
  skirts(m, 1.64, 0.64, 0.42, -2.2, 2.0, 6);
  grille(m, 0, 1.31, -1.7, 1.9, 0.8);
  hatch(m, 0.5, 1.3, 0.75, 0.26, 3, 0.06);
  for (const s of SIDES) {
    lamp(m, s * 1.1, 1.06, 1.98);
    lamp(m, s * 1.33, 1.06, -2.33, true);
  }
  m.use('metall', DARK).cylinder(1.05, 1.0, 0.07, 24, { at: [0, 1.28, -0.2], bevel: 0.01 });
  const at: P3 = [0, 1.34, -0.2];
  const t = new Mesh();
  t.use('lack', 'H');
  shell(t, [[0.72, -1.2], [0.82, 0.4], [0.5, 0.95]], 0.04, [[0.56, -1.1], [0.6, 0.15], [0.36, 0.5]], [0.95, 1.0, 0.95]);
  hatch(t, 0, 0.98, -0.3, 0.27, 6);
  t.use('metall', DARK).cylinder(0.2, 0.17, 0.26, 14, { at: [0, 0.74, 0.5] });
  t.use('glas', '#2a7f9c', 1, 0.3).box(0.2, 0.13, 0.03, { at: [0, 0.8, 0.7], bevel: 0 }).set({ glow: 0 });
  t.use('metall', STEEL).cylinder(0.09, 0.07, 0.45, 10, { at: [0, 0.96, -0.9] });
  t.use('lack', '#d2d3cb').box(1.3, 0.5, 0.12, { at: [0, 1.38, -0.9], rot: [-0.2, 0, 0], bevel: 0.04 });
  for (let i = 0; i < 5; i++) t.use('metall', DEEP).box(0.2, 0.38, 0.02, { at: [-0.5 + i * 0.25, 1.44, -0.83], rot: [-0.2, 0, 0], bevel: 0 });
  for (const s of SIDES) t.use('metall', DARK).cylinder(0.22, 0.22, 0.2, 14, { at: [s * 0.7 - (s < 0 ? 0.2 : 0), 0.55, 0.1], rot: [0, 0, -Math.PI / 2] });
  const b = new Mesh();
  for (const s of SIDES) b.group({ at: [0, 0.55, 0.1], rot: [-0.5, 0, 0] }, () => {
    b.use('lack', 'H').box(0.4, 0.56, 1.25, { at: [s * 1.06, -0.28, -0.15], bevel: 0.05 });
    // Darüber zwei Startrohre für Flugabwehrraketen
    for (const x of [-0.1, 0.1]) b.use('lack', 'D').cylinder(0.085, 0.085, 1.5, 10, { at: [s * 1.06 + x, 0.4, -0.55], ...along });
    b.use('metall', DARK).cylinder(0.15, 0.15, 0.24, 14, { at: [s * 1.06, 0, 0.46], ...along });
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      b.use('metall', DARK).cylinder(0.034, 0.032, 1.65, 7, { at: [s * 1.06 + Math.sin(a) * 0.09, Math.cos(a) * 0.09, 0.66], ...along, bevel: 0 });
    }
    for (const z of [1.15, 1.7, 2.24]) b.use('metall', STEEL).cylinder(0.14, 0.14, 0.05, 14, { at: [s * 1.06, 0, z], ...along });
  });
  return {
    name: 'usa-stachel', parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: t, at }, { name: 'barrel', mesh: b, at }, { name: 'gear', mesh: gear, extras }],
    surface: paint({
      dustHeight: 1.2, alone: ['barrel', 'gear'], place: { turret: at, barrel: at }, noBottom: ['hull'], soot: SIDES.map((s) => ({ part: 'barrel', at: [s * 1.06, 3.0, 2.0] as P3, radius: 0.6, strength: 0.9 })),
      decals: [top('turret', [0, 2.33, -0.72], [0.9, 0.16]), mark('hull', [0, 1.18, 1.5], [0, 0.97, 0.3], 0.34), ...twice((s) => number('hull', s, [s * 1.68, 0.86, -0.3], '88'))],
    }),
  };
}

/** Rumpf als Schlauch entlang z. Ringe: Länge, Höhe, halbe Breite, halbe Höhe. */
const tube = (m: Mesh, rings: [number, number, number, number][], n: number, boxy: number, x = 0): Mesh =>
  m.tube(rings.map(([z, y, rx, ry]) => [x, z, -y, rx, ry]), n, { ...along, boxy });

function rotorOf(blades: number, length: number, k = 1): Mesh {
  const r = new Mesh();
  r.use('metall', STEEL).cylinder(0.2 * k, 0.17 * k, 0.14 * k, 12, { at: [0, 0.02, 0] }).cylinder(0.09 * k, 0.06 * k, 0.1, 10, { at: [0, 0.15 * k, 0] });
  for (let i = 0; i < blades; i++) r.group({ rot: [0, (i * Math.PI * 2) / blades, 0] }, () => {
    r.use('metall', STEEL).box(0.12 * k, 0.07, 0.55 * k, { at: [0, 0.05, 0.42 * k], bevel: 0.015 });
    r.use('metall', '#26282a').box(0.26 * k, 0.035, length, { at: [0, 0.07, 0.6 * k + length / 2], rot: [0.015, 0, 0.07], bevel: 0 });
    r.use('lack', '#c9b24a').box(0.265 * k, 0.04, 0.16, { at: [0, 0.055, 0.5 * k + length], rot: [0.015, 0, 0.07], bevel: 0 });
  });
  return r;
}

/** Kleiner Tarnhubschrauber: kantiger Rumpf, ummantelter Heckrotor, geschlossene Waffenschächte. */
function scoutHelicopter(): ModelSource {
  const m = new Mesh();
  m.use('lack', 'H');
  tube(m, [[-4.5, 0.66, 0.12, 0.2], [-3.4, 0.62, 0.16, 0.24], [-2.2, 0.56, 0.3, 0.34], [-1.2, 0.5, 0.56, 0.54], [0.4, 0.44, 0.62, 0.6], [1.4, 0.34, 0.5, 0.48], [2.3, 0.18, 0.28, 0.28], [2.95, 0.06, 0.05, 0.07]], 8, 1.4);
  tube(m, [[-1.8, 0.98, 0.14, 0.08], [-1.1, 1.06, 0.36, 0.24], [0.2, 1.06, 0.38, 0.27], [0.8, 0.96, 0.16, 0.1]], 8, 1.4);
  m.use('glas', '#152126');
  tube(m, [[0.35, 0.92, 0.28, 0.18], [0.8, 0.94, 0.36, 0.34], [1.3, 0.74, 0.34, 0.32], [1.85, 0.48, 0.24, 0.24], [2.25, 0.26, 0.1, 0.1]], 8, 1.5);
  m.use('lack', 'D').box(0.05, 0.035, 1.75, { at: [0, 1.06, 1.28], rot: [0.42, 0, 0], bevel: 0 });
  for (const s of SIDES) {
    m.use('metall', '#101213').box(0.28, 0.24, 0.05, { at: [s * 0.36, 0.95, 0.66], rot: [0, s * 0.5, 0], bevel: 0.01 });
    // Klappen der Waffenschächte, kurze Flügel mit Startschienen
    m.use('lack', 'H', 0.92).box(0.05, 0.4, 1.3, { at: [s * 0.62, 0.2, -0.1], rot: [0, 0, s * 0.18], bevel: 0.02 });
    m.use('lack', 'H').box(1.0, 0.09, 0.62, { at: [s * 1.05, 0.44, -0.2], rot: [0, 0, -s * 0.12], top: [0.95, 0.7], bevel: 0.02 });
    for (const x of [1.0, 1.42]) {
      m.use('metall', DARK).box(0.06, 0.12, 0.7, { at: [s * x, 0.26, -0.15], bevel: 0.01 });
      for (const dx of [-0.08, 0.08]) m.use('lack', '#b9b7ab').cylinder(0.05, 0.05, 0.9, 8, { at: [s * x + dx, 0.2, -0.6], ...along }).lathe([[0.05, 0], [0.03, 0.08], [0, 0.12]], 8, { at: [s * x + dx, 0.2, 0.3], ...along });
    }
    m.use('metall', DARK).rod([s * 0.42, 0.05, 0.6], [s * 0.72, -0.44, 0.72], 0.04, 6);
    m.use('gummi', '#1d1d1c').cylinder(0.19, 0.19, 0.13, 12, { at: [s * 0.7, -0.47, 0.72], rot: [0, 0, (-s * Math.PI) / 2] });
    m.use('lack', 'H').box(0.8, 0.05, 0.4, { at: [s * 0.42, 1.62, -4.7], rot: [0, 0, s * 0.12], bevel: 0.015 });
    m.use('licht', s > 0 ? '#42e07a' : '#ff4030', 1, 0.9).box(0.06, 0.05, 0.08, { at: [s * 1.56, 0.4, -0.2], bevel: 0 }).set({ glow: 0 });
  }
  // Heck mit ummanteltem Rotor
  m.use('lack', 'H').box(0.18, 1.5, 0.5, { at: [0, 0.35, -5.05], top: [0.7, 0.8], shift: [0, -0.15], bevel: 0.03 }).box(0.16, 1.0, 0.24, { at: [0, 0.3, -4.2], bevel: 0.03 }).box(0.16, 0.2, 0.9, { at: [0, 0.18, -4.6], bevel: 0.03 }).box(0.16, 0.2, 0.9, { at: [0, 1.2, -4.6], bevel: 0.03 });
  m.use('metall', '#0e1011').cylinder(0.44, 0.44, 0.06, 20, { at: [-0.03, 0.76, -4.62], rot: [0, 0, -Math.PI / 2], bevel: 0 });
  m.tailRotor([0.055, 0.76, -4.62], [0, 1, 2, 3, 4, 5, 6].map((k) => (k * Math.PI * 2) / 7), 0.41, 0.09, STEEL);
  // Drehkanone am Kinn und Sensorkugel
  m.use('metall', DARK).cylinder(0.15, 0.15, 0.14, 10, { at: [0, -0.26, 1.5] }).cylinder(0.05, 0.04, 0.85, 8, { at: [0, -0.24, 1.55], ...along, bevel: 0 });
  m.use('lack', DEEP).lathe([[0, -0.16], [0.12, -0.1], [0.16, 0], [0.12, 0.1], [0, 0.16]], 12, { at: [0, -0.1, 2.45] });
  m.use('glas', '#2a7f9c', 1, 0.4).cylinder(0.07, 0.07, 0.02, 10, { at: [0, -0.1, 2.6], ...along, bevel: 0 }).set({ glow: 0 });
  m.use('metall', STEEL).cylinder(0.1, 0.13, 0.3, 10, { at: [0, 1.25, 0] });
  const at: P3 = [0, 1.5, 0];
  return {
    name: 'usa-falke', parts: [{ name: 'hull', mesh: m }, { name: 'rotor', mesh: rotorOf(5, 2.9), at }],
    surface: paint({
      dustHeight: 0.05, dustAmount: 0.3, place: { rotor: at }, alone: ['rotor'], soot: [{ part: 'hull', at: [0, 1.05, -1.9], radius: 0.8, strength: 0.6 }],
      decals: [top('hull', [0, 0.88, -2.8], [0.9, 0.24]), ...twice((s): Decal => ({ part: 'hull', at: [s * 0.24, 0.6, -2.8], normal: [s, 0, 0], up: [0, 1, 0], size: [0.24, 0.9], shape: 'streifen', color: 'team' })), ...twice((s) => number('hull', s, [s * 0.6, 0.55, -0.9], '17'))],
    }),
  };
}

/** Schwerer Kampfhubschrauber: schmaler Rumpf, zwei freistehende Triebwerke, vier volle Waffenträger, Radar über dem Rotor. */
function attackHelicopter(): ModelSource {
  const m = new Mesh();
  m.use('lack', 'H');
  tube(m, [[-5.6, 1.0, 0.13, 0.18], [-4.2, 0.92, 0.2, 0.27], [-2.8, 0.78, 0.32, 0.4], [-1.7, 0.6, 0.55, 0.62], [-0.6, 0.5, 0.64, 0.76], [1.0, 0.46, 0.62, 0.74], [2.0, 0.34, 0.52, 0.58], [2.9, 0.16, 0.38, 0.4], [3.5, 0.02, 0.16, 0.18]], 12, 3.6);
  tube(m, [[-1.6, 1.36, 0.2, 0.14], [-1.0, 1.44, 0.36, 0.3], [0.6, 1.44, 0.34, 0.3], [1.1, 1.3, 0.16, 0.12]], 10, 3);
  // Gestufte, kantige Kanzel
  m.use('glas', '#142026');
  shell(m, [[0.44, 0.75], [0.44, 1.75]], [1.1, 1.0], [[0.32, 0.95], [0.32, 1.55]], [1.82, 1.62], 0.02);
  shell(m, [[0.42, 1.75], [0.36, 2.85]], [0.92, 0.55], [[0.3, 1.85], [0.24, 2.4]], [1.34, 1.05], 0.02);
  for (const s of SIDES) {
    m.use('lack', 'D').rod([s * 0.38, 1.05, 1.75], [s * 0.3, 1.64, 1.6], 0.03, 4).rod([s * 0.4, 1.12, 0.78], [s * 0.31, 1.84, 0.98], 0.03, 4);
    tube(m.use('lack', 'D'), [[-1.9, 1.24, 0.24, 0.24], [-1.4, 1.26, 0.33, 0.33], [0.1, 1.26, 0.33, 0.34], [0.5, 1.26, 0.24, 0.26]], 14, 2.4, s * 0.84);
    m.use('metall', '#0f1112').cylinder(0.22, 0.22, 0.05, 14, { at: [s * 0.84, 1.26, 0.48], ...along, bevel: 0 });
    m.use('metall', '#3b3531').box(0.4, 0.34, 0.5, { at: [s * 0.9, 1.08, -2.05], rot: [0, s * 0.3, 0], bevel: 0.05 });
    m.use('lack', 'H').box(2.3, 0.14, 0.86, { at: [s * 1.7, 0.5, -0.4], rot: [0, 0, -s * 0.03], top: [0.98, 0.76], bevel: 0.03 });
    // Innen Lenkraketen in Vierergruppen, außen Raketenbehälter
    m.use('metall', DARK).box(0.1, 0.24, 0.6, { at: [s * 1.45, 0.24, -0.4], bevel: 0.015 }).box(0.1, 0.24, 0.6, { at: [s * 2.35, 0.24, -0.4], bevel: 0.015 });
    for (const dx of [-0.13, 0.13]) for (const y of [0.0, 0.24]) m.use('lack', '#5c6152').cylinder(0.085, 0.085, 1.4, 9, { at: [s * 1.45 + dx, y, -1.1], ...along }).lathe([[0.085, 0], [0.06, 0.1], [0, 0.16]], 9, { at: [s * 1.45 + dx, y, 0.3], ...along });
    m.use('lack', 'D').cylinder(0.26, 0.26, 1.5, 14, { at: [s * 2.35, 0.08, -1.15], ...along });
    m.use('metall', DARK).cylinder(0.23, 0.23, 0.02, 14, { at: [s * 2.35, 0.08, 0.35], ...along, bevel: 0 });
    for (let k = 0; k < 7; k++) m.use('metall', '#0e0e0e').cylinder(0.045, 0.045, 0.012, 6, { at: [s * 2.35 + (k ? Math.sin(k * 1.047) * 0.14 : 0), 0.08 + (k ? Math.cos(k * 1.047) * 0.14 : 0), 0.37], ...along, bevel: 0 });
    m.use('lack', '#c9c7ba').cylinder(0.06, 0.06, 1.3, 8, { at: [s * 2.92, 0.5, -1.0], ...along }).lathe([[0.06, 0], [0.03, 0.12], [0, 0.18]], 8, { at: [s * 2.92, 0.5, 0.3], ...along });
    m.use('metall', DARK).rod([s * 0.5, 0.0, 0.9], [s * 1.0, -0.55, 0.7], 0.07, 6);
    m.use('gummi', '#1d1d1c').cylinder(0.28, 0.28, 0.2, 12, { at: [s * 0.95, -0.58, 0.7], rot: [0, 0, (-s * Math.PI) / 2] });
    m.use('lack', 'H').box(1.3, 0.07, 0.55, { at: [s * 0.7, 0.95, -5.0], bevel: 0.015 });
    m.use('licht', s > 0 ? '#42e07a' : '#ff4030', 1, 0.9).box(0.07, 0.06, 0.1, { at: [s * 2.86, 0.58, -0.4], bevel: 0 }).set({ glow: 0 });
  }
  m.use('lack', 'H').box(0.16, 1.7, 0.9, { at: [0, 0.95, -5.4], top: [0.8, 0.65], shift: [0, -0.4], bevel: 0.03 });
  m.tailRotor([0.3, 2.1, -5.7], [0, 1, 2, 3].map((k) => 0.4 + (k * Math.PI) / 2), 1.0, 0.15, DARK);
  // Bugsensoren und Kettenkanone
  m.use('lack', DEEP).box(0.5, 0.34, 0.36, { at: [0, 0.0, 3.5], bevel: 0.08 }).box(0.34, 0.26, 0.3, { at: [0, 0.34, 3.4], bevel: 0.07 });
  m.use('glas', '#2a7f9c', 1, 0.35).box(0.18, 0.16, 0.02, { at: [0.12, 0.08, 3.69], bevel: 0 }).box(0.16, 0.12, 0.02, { at: [0, 0.4, 3.56], bevel: 0 }).set({ glow: 0 });
  m.use('metall', DARK).cylinder(0.2, 0.2, 0.18, 12, { at: [0, -0.42, 1.8] }).box(0.2, 0.2, 0.55, { at: [0, -0.54, 1.95], bevel: 0.03 }).cylinder(0.055, 0.045, 1.2, 9, { at: [0, -0.44, 2.15], ...along, bevel: 0 });
  m.use('metall', STEEL).cylinder(0.15, 0.19, 0.42, 12, { at: [0, 1.66, 0] });
  const at: P3 = [0, 2.02, 0];
  const rotor = rotorOf(4, 3.9, 1.4);
  // Radarkuppel über dem Mast
  rotor.use('metall', STEEL).cylinder(0.08, 0.08, 0.36, 10, { at: [0, 0.2, 0] });
  rotor.use('lack', GREY).lathe([[0, -0.02], [0.42, 0.03], [0.5, 0.14], [0.4, 0.26], [0, 0.32]], 20, { at: [0, 0.5, 0] });
  return {
    name: 'usa-adler', parts: [{ name: 'hull', mesh: m }, { name: 'rotor', mesh: rotor, at }],
    surface: paint({
      dustHeight: 0.05, dustAmount: 0.3, place: { rotor: at }, alone: ['rotor'], soot: SIDES.map((s) => ({ part: 'hull', at: [s * 1.0, 1.25, -2.5] as P3, radius: 1.0, strength: 0.7 })),
      decals: [top('hull', [0, 1.2, -3.5], [1.0, 0.3]), ...twice((s): Decal => ({ part: 'hull', at: [s * 0.32, 0.86, -3.5], normal: [s, 0, 0], up: [0, 1, 0], size: [0.3, 1.0], shape: 'streifen', color: 'team' })), ...twice((s) => number('hull', s, [s * 0.64, 0.6, -0.9], '45'))],
    }),
  };
}

/** Tarnkappenjäger: breiter flacher Rumpf, Trapezflügel, ein Triebwerk, schräge Leitwerke. */
function stealthFighter(): ModelSource {
  const m = new Mesh();
  const half: P2[] = [[0.42, -2.6], [0.7, -1.9], [0.95, -0.4], [0.9, 0.55], [0.36, 1.5], [0.05, 3.0]];
  m.use('lack', GREY);
  shell(m, half, -0.08, half.map(([x, z]): P2 => [x * 0.72, z * 0.97]), [0.24, 0.32, 0.34, 0.3, 0.2, 0.02], 0.02);
  m.use('lack', DEEP);
  shell(m, half.map(([x, z]): P2 => [x * 0.7, z * 0.95]), [-0.24, -0.3, -0.3, -0.26, -0.18, -0.06], half, -0.08, 0.02);
  m.use('lack', GREY);
  tube(m, [[-2.4, 0.2, 0.3, 0.2], [-1.0, 0.3, 0.34, 0.26], [0.4, 0.34, 0.26, 0.24], [1.2, 0.26, 0.14, 0.12]], 14, 2.2);
  m.use('glas', '#3a3010').tube([[0, 0.55, -0.42, 0.1, 0.06], [0, 0.9, -0.48, 0.21, 0.18], [0, 1.35, -0.4, 0.2, 0.17], [0, 1.95, -0.2, 0.07, 0.06]], 12, { ...along, boxy: 2.1 });
  for (const s of SIDES) {
    m.use('metall', '#0c0d0e').box(0.36, 0.3, 0.04, { at: [s * 0.72, -0.14, 0.72], rot: [0, -s * 0.55, 0], bevel: 0 });
    m.use('lack', GREY).loft(mirror([[0.7, -1.7], [0.7, 0.45], [2.35, -0.75], [2.35, -1.35]], s), 0.0, mirror([[0.7, -1.68], [0.7, 0.38], [2.32, -0.78], [2.32, -1.32]], s), 0.1, { bevel: 0.015 });
    m.use('lack', DEEP).loft(mirror([[0.95, -1.8], [0.95, -1.55], [2.0, -1.28], [2.0, -1.45]], s), 0.01, mirror([[0.95, -1.8], [0.95, -1.55], [2.0, -1.28], [2.0, -1.45]], s), 0.08, { bevel: 0 });
    m.use('lack', GREY).loft(mirror([[0.5, -2.85], [0.5, -2.0], [1.5, -2.5], [1.5, -2.95]], s), 0.02, mirror([[0.5, -2.83], [0.5, -2.05], [1.47, -2.52], [1.47, -2.92]], s), 0.08, { bevel: 0.01 });
    m.box(0.06, 0.95, 0.95, { at: [s * 0.62, 0.16, -1.95], rot: [0, 0, -s * 0.5], top: [0.7, 0.5], shift: [0, -0.3], bevel: 0.015 });
    m.use('licht', s > 0 ? '#42e07a' : '#ff4030', 1, 1).box(0.05, 0.05, 0.12, { at: [s * 2.35, 0.05, -1.0], bevel: 0 }).set({ glow: 0 });
    // Offene Schachtklappen mit Raketen
    m.use('lack', DEEP).box(0.04, 0.22, 1.3, { at: [s * 0.62, -0.48, -0.4], rot: [0, 0, s * 0.35], bevel: 0.01 });
    m.use('lack', '#d2cfc2').cylinder(0.06, 0.06, 1.15, 9, { at: [s * 0.34, -0.36, -0.95], ...along }).lathe([[0.06, 0], [0.035, 0.12], [0, 0.2]], 9, { at: [s * 0.34, -0.36, 0.2], ...along });
    for (const x of [1.5]) m.use('lack', '#d2cfc2').cylinder(0.055, 0.055, 1.05, 9, { at: [s * x, -0.1, -1.2], ...along }).lathe([[0.055, 0], [0.03, 0.12], [0, 0.18]], 9, { at: [s * x, -0.1, -0.15], ...along });
  }
  for (const s of SIDES) {
    m.use('metall', '#3a3532').cylinder(0.26, 0.2, 0.5, 16, { at: [s * 0.24, 0.06, -2.45], rot: [-Math.PI / 2, 0, 0] });
    m.use('licht', '#ff8a3a', 1, 1.3).cylinder(0.15, 0.15, 0.02, 12, { at: [s * 0.24, 0.06, -2.94], rot: [-Math.PI / 2, 0, 0], bevel: 0 }).set({ glow: 0 });
  }
  return jetSource('usa-sperber', m, landingGear(1.7, -0.75, 0.62, 0.78), [
    ...twice((s) => top('hull', [s * 1.6, 0.1, -0.8], [0.18, 1.2])), ...twice((s) => mark('hull', [s * 0.88, 0.72, -2.25], [s, 0.5, 0], 0.32)), ...twice((s) => number('hull', s, [s * 0.45, 0.16, 1.2], '05')),
  ], [[0.24, 0.06, -2.8], [-0.24, 0.06, -2.8]], USA_LIVERY);
}

/** Tarnkappenbomber: dunkler, facettierter Nurflügler. Die Bomben liegen im offenen Schacht. */
function stealthBomber(): ModelSource {
  const BLACK = '#3a3e42';
  const m = new Mesh();
  // Aus lauter einfachen Flächen: Mittelteil, zwei Außenflügel und die Zacken der Hinterkante
  const shade = '#2c3033';
  const centre: P2[] = [[-0.95, -1.85], [0.95, -1.85], [0.95, 1.15], [0, 2.95], [-0.95, 1.15]];
  m.use('lack', BLACK).loft(centre, -0.05, [[-0.42, -1.25], [0.42, -1.25], [0.46, 0.45], [0, 1.5], [-0.46, 0.45]], 0.5, { bevel: 0.012 });
  m.use('lack', shade).loft([[-0.5, -1.5], [0.5, -1.5], [0.5, 0.75], [0, 1.9], [-0.5, 0.75]], -0.34, centre, -0.05, { bevel: 0.012 });
  m.use('lack', shade).loft([[-0.55, -1.86], [0, -2.5], [0.55, -1.86]], -0.05, [[-0.4, -1.86], [0, -2.36], [0.4, -1.86]], 0.05, { bevel: 0 });
  for (const s of SIDES) {
    // Der Flügel reicht bis unter die Schräge des Mittelteils, so bleibt keine Fuge
    const heights = [0.3, 0.02, 0.02, 0.3];
    m.use('lack', BLACK).loft(mirror([[0.5, -1.84], [3.1, -1.72], [3.2, -1.32], [0.5, 1.62]], s), -0.05, mirror([[0.5, -1.55], [3.04, -1.68], [3.1, -1.36], [0.5, 0.95]], s), s > 0 ? heights : [...heights].reverse(), { bevel: 0.008 });
    m.use('lack', shade).loft(mirror([[0.5, -1.6], [2.7, -1.6], [2.75, -1.35], [0.5, 1.2]], s), -0.2, mirror([[0.5, -1.84], [3.1, -1.72], [3.2, -1.32], [0.5, 1.62]], s), -0.05, { bevel: 0.008 });
    m.use('lack', shade).loft(mirror([[0.95, -1.8], [1.5, -2.42], [2.05, -1.77]], s), -0.05, mirror([[1.05, -1.8], [1.5, -2.3], [1.95, -1.77]], s), 0.05, { bevel: 0 });
  }
  m.use('glas', '#3a3010');
  shell(m, [[0.34, 0.5], [0.3, 1.25]], [0.4, 0.28], [[0.16, 0.6], [0.12, 0.95]], [0.66, 0.58], 0.01);
  for (const s of SIDES) {
    m.use('metall', '#0d0e0f').box(0.5, 0.18, 0.05, { at: [s * 0.72, 0.28, 0.35], rot: [-0.5, -s * 0.3, 0], bevel: 0 });
    m.use('metall', '#3a3532').box(0.7, 0.05, 0.4, { at: [s * 0.62, 0.22, -1.85], bevel: 0.01 });
    m.use('licht', '#ff8a3a', 1, 1).box(0.56, 0.03, 0.08, { at: [s * 0.62, 0.25, -2.05], bevel: 0 }).set({ glow: 0 });
    m.use('lack', BLACK).box(0.06, 0.75, 0.75, { at: [s * 0.5, 0.18, -1.75], rot: [0, 0, -s * 0.6], top: [0.7, 0.5], shift: [0, -0.3], bevel: 0.01 });
    m.use('licht', s > 0 ? '#42e07a' : '#ff4030', 1, 1).box(0.06, 0.05, 0.12, { at: [s * 2.98, 0.0, -1.45], bevel: 0 }).set({ glow: 0 });
    // Bombenschacht: Klappen und je zwei gelenkte Bomben
    m.use('lack', '#2c3033').box(0.04, 0.3, 1.5, { at: [s * 0.62, -0.6, -0.1], rot: [0, 0, s * 0.3], bevel: 0.01 });
    m.use('lack', '#6a7053').cylinder(0.13, 0.13, 1.0, 10, { at: [s * 0.26, -0.42, -0.6], ...along }).lathe([[0.13, 0], [0.09, 0.18], [0, 0.3]], 10, { at: [s * 0.26, -0.42, 0.4], ...along });
    m.use('lack', '#c9a63a').cylinder(0.133, 0.133, 0.05, 10, { at: [s * 0.26, -0.42, 0.22], ...along, bevel: 0 });
  }
  return jetSource('usa-habicht', m, landingGear(1.5, -0.6, 1.1, 0.8), [
    ...twice((s) => top('hull', [s * 1.75, 0.12, -0.7], [0.2, 1.1])), ...twice((s) => mark('hull', [s * 0.75, 0.6, -1.95], [s, 0.6, 0], 0.3)), ...twice((s) => number('hull', s, [s * 0.5, 0.35, 0.6], '13')),
  ], [[0.62, 0.24, -2.0], [-0.62, 0.24, -2.0]], USA_LIVERY);
}

export const USA_VEHICLES: Record<string, () => ModelSource> = {
  'usa-bulle': battleTank, 'usa-koloss': siegeTank, 'usa-fuchs': scoutCar, 'usa-haubitze': howitzer, 'usa-hagel': rocketTruck, 'usa-stachel': flakTank,
  'usa-falke': scoutHelicopter, 'usa-adler': attackHelicopter, 'usa-sperber': stealthFighter, 'usa-habicht': stealthBomber,
};
