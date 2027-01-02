/**
 * Neuere Gebäude und Fahrzeuge für alle Länder: Raketenstellung, Bunker, Handelsposten, Truppentransporter, Taifun, Transporthubschrauber.
 * Jedes Land hat eigene Formen, die Lage von Drehkränzen und Mündungen ist überall gleich.
 */
import type { AirbaseStyle } from './airbase.ts';
import { defenceSources } from './defence.ts';
import { cargobase } from './cargobase.ts';
import { countryCarrier } from './carriers.ts';
import { freighter } from './freighter.ts';
import { market } from './markets.ts';
import type { Look } from '../../src/data/construction.ts';
import { armsOf, flakGuns, launcher, radarHead } from './countryArms.ts';
import { DARK, FORWARD, GLASS, hatch, shell, sight, smoke, station, STEEL } from './armour.ts';
import { scoutDrone } from './drones.ts';
import { barrel, cooler, crate, dish, flag, floodlight, pipe, sandbags, slab, warningStripes, windowPane } from './buildings.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import { staged } from './staging.ts';
import type { Decal, Livery, SurfaceSpec } from './surface.ts';
import { lamp, number, vehicleSurface, wheel } from './vehicles.ts';
import { bomberOf } from './bombers.ts';
import { pedestal, pillbox, ringWall } from './plans2.ts';
import { prison } from './prison.ts';
import { countryCab, countryCatcher, countryLaunch, countryPack, countryRadar, hasPack } from './rocketTrucks.ts';

const SIDES = [-1, 1] as const;
const { PI } = Math;

export interface Style {
  look: Look;
  wall: string;
  stone: string;
  roof: string;
  trim: string;
  /** Anstrich von Geschützen auf Gebäuden. */
  gun: string;
  livery?: Livery;
  /** Anstrich und Bauart der Schiffe, sonst nach `look`. */
  ship?: import('./ships.ts').Paint;
  /** Baukasten des Landes, sonst nach `look`. */
  kit?: import('./kit.ts').Kit;
}

const nameOf = (s: Style, type: string): string => (s.look ? `${s.look}-${type}` : type);
const surface = (s: Style, o: Partial<SurfaceSpec>): SurfaceSpec => ({ resolution: 1024, style: 'gebaeude', dustHeight: 1, dustAmount: s.look === 'grf' ? 1 : 0.65, reach: 0.95, noBottom: ['body'], livery: s.livery, ...o });
const band = (part: string, at: P3, size: [number, number]): Decal => ({ part, at, normal: [0, 0, 1], up: [0, 1, 0], size, shape: 'streifen', color: 'team' });
const rect = (x: number, z: number, w: number, d: number): P2[] => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];

/** Festgetretene Erde mit Reifenspuren statt einer Betonplatte. */
export function earth(m: Mesh, size: number): void {
  m.use('erde', '#9a7448', 0.95).box(size, 0.3, size, { at: [0, -0.12, 0], top: [0.96, 0.96], bevel: 0.1 });
  for (let i = 0; i < 7; i++) m.use('erde', '#7d5c38', 0.9).box(0.9 + (i % 3) * 0.5, 0.012, 0.35 + (i % 2) * 0.25, { at: [Math.sin(i * 2.4) * size * 0.32, 0.18, Math.cos(i * 2.4) * size * 0.32], rot: [0, i * 1.3, 0], bevel: 0 });
}

/** Ruht auf Beton oder bei der GRF auf Erde. */
const ground = (m: Mesh, s: Style, size: number): void => (s.look === 'grf' ? earth(m, size) : slab(m, size));

/** Tarnnetz über vier Stangen, in der Mitte durchhängend. */
export function camoNet(m: Mesh, x: number, y: number, z: number, w: number, d: number, tones: [string, string]): void {
  const n = 5;
  const h = (i: number, k: number): number => y - 0.34 * Math.sin((i / n) * Math.PI) * Math.sin((k / n) * Math.PI) + 0.07 * Math.sin(i * 2.3 + k * 1.7);
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
    const [cx, cz] = [x - w / 2 + ((i + 0.5) * w) / n, z - d / 2 + ((k + 0.5) * d) / n];
    const y0 = (h(i, k) + h(i + 1, k + 1)) / 2;
    m.use('stoff', tones[(i * 3 + k * 2) % 2]!, 0.85 + ((i + k) % 3) * 0.1).box(w / n + 0.05, 0.03, d / n + 0.05, { at: [cx, y0, cz], rot: [Math.atan2(h(i, k) - h(i, k + 1), d / n), (i * k) % 3 ? 0.03 : -0.04, Math.atan2(h(i + 1, k) - h(i, k), w / n)], bevel: 0 });
  }
  for (const a of SIDES) for (const b of SIDES) m.use('holz', '#7a5c38').rod([x + (a * w) / 2, 0.2, z + (b * d) / 2], [x + (a * w) / 2, y + 0.12, z + (b * d) / 2], 0.045, 6);
}

/* ---------- Raketenstellung ---------- */

function rocketSite(s: Style): ModelSource {
  const m = new Mesh();
  ground(m, s, 3.7);
  // Unterbau je Land
  if (s.look === 'usa') {
    m.use('beton', s.wall).cylinder(1.62, 1.4, 1.15, 8, { at: [0, 0.2, 0], bevel: 0.07 });
    for (let k = 0; k < 8; k++) m.use('lack', s.trim).box(0.62, 0.3, 0.08, { at: [Math.sin((k * Math.PI) / 4 + 0.39) * 1.44, 0.6, Math.cos((k * Math.PI) / 4 + 0.39) * 1.44], rot: [0, (k * Math.PI) / 4 + 0.39, 0], bevel: 0.02 });
  } else if (s.look === 'china') {
    m.use('beton', s.stone).cylinder(1.62, 1.5, 0.4, 24, { at: [0, 0.2, 0], bevel: 0.05 });
    m.use('beton', s.wall).cylinder(1.4, 1.15, 0.8, 24, { at: [0, 0.55, 0], bevel: 0.05 });
    m.use('lack', s.trim).cylinder(1.2, 1.18, 0.14, 24, { at: [0, 1.18, 0], bevel: 0.02 });
  } else if (s.look === 'grf') {
    // Alter Lkw-Rahmen auf Holzbohlen, eingegraben hinter Sandsäcken
    for (const x of [-0.75, 0, 0.75]) m.use('holz', '#6e5333').box(0.34, 0.3, 2.9, { at: [x, 0.16, 0], bevel: 0.04 });
    m.use('metall', '#6b4a32').box(2.0, 0.24, 2.7, { at: [0, 0.46, 0], bevel: 0.04 }).cylinder(0.95, 0.85, 0.7, 12, { at: [0, 0.68, 0] });
    for (const x of SIDES) m.use('gummi', '#1d1b19').cylinder(0.42, 0.42, 0.3, 14, { at: [x * 1.12 - 0.15, 0.55, -0.9], rot: [0, 0, -Math.PI / 2] });
    for (const [a, b, c, d] of [[-1.7, 1.6, 1.7, 1.6], [-1.7, -1.6, -1.7, 1.4], [1.7, -1.6, 1.7, 1.4]] as const) sandbags(m, a, b, c, d, 3);
  } else if (!pedestal(m, s, 1.35, 1.0)) {
    m.use('beton', s.wall).box(2.9, 1.05, 2.9, { at: [0, 0.2, 0], top: [0.8, 0.8], bevel: 0.1 });
    m.use('beton', s.stone).box(2.4, 0.16, 2.4, { at: [0, 1.2, 0], bevel: 0.05 });
  }
  if (s.look !== 'grf') {
    sandbags(m, -1.6, 1.62, -0.4, 1.62);
    sandbags(m, 0.5, 1.62, 1.6, 1.62);
    m.use('metall', STEEL).box(0.55, 0.8, 0.1, { at: [0.75, 0.2, 1.32], rot: [-0.15, 0.35, 0], bevel: 0.03 });
  }
  // Nachschub
  for (let i = 0; i < 4; i++) m.use('lack', '#6c6a4c').cylinder(0.085, 0.085, 1.3, 9, { at: [-1.55 + (i % 2) * 0.19, 0.3 + (i >> 1) * 0.17, -1.45], rot: FORWARD });
  crate(m, 1.45, 0.2, -1.45, 0.42, 0.3, '#5f5a3e');
  m.use('metall', DARK).cylinder(0.92, 0.88, 0.16, 24, { at: [0, 1.32, 0] });

  const top = new Mesh();
  top.use('metall', STEEL).cylinder(0.82, 0.78, 0.14, 22, { at: [0, -0.02, 0] });
  top.use('lack', s.gun).box(1.5, 0.34, 1.7, { at: [0, 0.1, -0.1], top: [0.92, 0.92], bevel: 0.05 });
  for (const x of SIDES) {
    top.box(0.16, 1.35, 0.8, { at: [x * 0.98, 0.3, -0.2], top: [1, 0.5], bevel: 0.03 });
    top.use('metall', STEEL).rod([x * 0.45, 0.42, 0.7], [x * 0.45, 1.35, 0.55], 0.06, 7).use('lack', s.gun);
  }
  top.box(0.5, 0.5, 0.45, { at: [0, 0.42, -0.85], bevel: 0.05 });

  // Rohrpaket, Drehpunkt in der Mitte
  const gun = new Mesh();
  const arms = armsOf(s.look);
  arms?.extra?.(top, 2.5, 1.05);
  if (arms) launcher(gun, arms, arms.salvo, { y: 0.16, w: 0.94, h: 0.62, z0: -1.3, z1: 1.15, paint: s.look === 'usa' ? '#cfcdc2' : 'H', color: s.gun });
  else if (s.look === 'usa') {
    for (const x of SIDES) {
      gun.use('lack', '#cfcdc2').box(0.86, 1.0, 2.5, { at: [x * 0.46, -0.3, 0], bevel: 0.04 });
      for (const z of [-0.8, 0, 0.8]) gun.use('metall', STEEL).box(0.9, 1.04, 0.07, { at: [x * 0.46, -0.32, z], bevel: 0.01 });
      for (let i = 0; i < 6; i++) gun.use('lack', '#a5462e').cylinder(0.16, 0.16, 0.03, 12, { at: [x * 0.46 + ((i % 2) - 0.5) * 0.4, -0.13 + (i >> 1) * 0.31, 1.25], rot: FORWARD, bevel: 0 });
    }
  } else if (s.look === 'china') {
    for (let i = 0; i < 12; i++) {
      const [x, y] = [((i % 4) - 1.5) * 0.45, ((i / 4) | 0) * 0.42 - 0.22];
      gun.use('lack', s.gun).cylinder(0.2, 0.2, 2.7, 14, { at: [x, y, -1.3], rot: FORWARD, bevel: 0.01 });
      gun.use('metall', '#0b0b0b').cylinder(0.16, 0.16, 0.015, 12, { at: [x, y, 1.4], rot: FORWARD, bevel: 0 });
      gun.use('lack', s.trim).cylinder(0.12, 0.02, 0.18, 10, { at: [x, y, 1.32], rot: FORWARD, bevel: 0 });
    }
    for (const z of [-0.9, 0, 0.9]) gun.use('metall', DARK).box(1.98, 1.36, 0.1, { at: [0, -0.46, z], bevel: 0.02 });
  } else if (s.look === 'grf') {
    // Schienen aus Profilstahl mit ungleichen Raketen
    for (let i = 0; i < 8; i++) {
      const [x, y] = [((i % 4) - 1.5) * 0.46, (i >> 2) * 0.62 - 0.18];
      gun.use('metall', '#7a4f33').box(0.1, 0.08, 2.5, { at: [x, y - 0.17, 0], bevel: 0 });
      const paint = ['#8a7a52', '#5f5a3e', '#93432c', '#77705a'][i % 4]!;
      gun.use('lack', paint).cylinder(0.13, 0.13, 1.9, 10, { at: [x, y, -0.95 + (i % 3) * 0.08], rot: FORWARD }).lathe([[0.15, 0], [0.16, 0.2], [0.08, 0.44], [0, 0.55]], 10, { at: [x, y, 0.95 + (i % 3) * 0.08], rot: FORWARD });
      for (let k = 0; k < 4; k++) gun.use('blech', '#6d6152').box(0.02, 0.36, 0.26, { at: [x, y, -0.8], rot: [0, 0, (k * Math.PI) / 2 + 0.785], bevel: 0 });
    }
    for (const z of [-0.8, 0.7]) for (const y of [-0.4, 0.22]) gun.use('metall', '#59402e').box(1.9, 0.07, 0.09, { at: [0, y, z], bevel: 0 });
    for (const x of SIDES) gun.rod([x * 0.9, -0.4, -0.8], [x * 0.9, 0.3, -0.8], 0.04, 5).rod([x * 0.9, -0.4, 0.7], [x * 0.9, 0.3, 0.7], 0.04, 5);
  } else {
    gun.use('lack', 'H').box(1.86, 1.05, 2.4, { at: [0, -0.34, -0.1], bevel: 0.05 });
    for (const z of [-0.9, 0.1, 1.0]) gun.use('metall', DARK).box(1.92, 1.1, 0.08, { at: [0, -0.37, z], bevel: 0.015 });
    for (let i = 0; i < 20; i++) {
      const [x, y] = [((i % 5) - 2) * 0.35, ((i / 5) | 0) * 0.25 - 0.19];
      gun.use('metall', STEEL).cylinder(0.12, 0.12, 0.1, 10, { at: [x, y, 1.08], rot: FORWARD, bevel: 0 });
      gun.use('metall', '#0b0b0b').cylinder(0.095, 0.095, 0.012, 9, { at: [x, y, 1.185], rot: FORWARD, bevel: 0 });
    }
  }
  const at: P3 = [0, 1.48, 0];
  const gunAt: P3 = [0, 1.5, 0];
  return staged({
    name: nameOf(s, 'raketen'), parts: [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }, { name: 'gun', mesh: gun, at: gunAt }],
    surface: surface(s, {
      place: { top: at, gun: [0, 2.98, 0] }, alone: ['gun'], soot: [{ part: 'gun', at: [0, 3.0, -1.35], radius: 1.1, strength: 0.85 }],
      decals: [{ part: 'gun', at: [0, 3.7, -0.4], normal: [0, 1, 0], up: [0, 0, 1], size: [1.8, 0.22], shape: 'streifen', color: 'team' }, { part: 'top', at: [0, 1.75, 0.75], normal: [0, 0, 1], up: [0, 1, 0], size: [1.2, 0.14], shape: 'streifen', color: 'team' }],
    }),
  }, 'raketen', s.look);
}

/* ---------- Flakbatterie ---------- */

/** Vier lange Rohre auf einer Drehscheibe in einer Splitterschutzgrube, dahinter Munitionskisten und Zielradar. */
function flakSite(s: Style): ModelSource {
  const m = new Mesh();
  ground(m, s, 3.7);
  // Ringwall, vorn und hinten offen für die Mannschaft
  if (s.look === 'grf') {
    for (let k = 0; k < 22; k++) {
      const a = (k / 22) * Math.PI * 2;
      if (Math.abs(Math.sin(a)) < 0.2) continue;
      for (let r = 0; r < 4; r++) m.use('stoff', '#a58a5c', 0.85 + ((k * 3 + r) % 5) * 0.06).box(0.5, 0.2, 0.34, { at: [Math.sin(a + r * 0.12) * 1.62, 0.2 + r * 0.17, Math.cos(a + r * 0.12) * 1.62], rot: [0, a + r * 0.12, 0], bevel: 0.08 });
    }
  } else if (!ringWall(m, s)) {
    for (let k = 0; k < 10; k++) {
      const a = ((k + 0.5) / 10) * Math.PI * 2;
      if (Math.abs(Math.sin(a)) < 0.35) continue;
      m.use('beton', s.wall).box(1.0, 0.95, 0.34, { at: [Math.sin(a) * 1.6, 0.2, Math.cos(a) * 1.6], rot: [0, a, 0], top: [0.94, 0.6], bevel: 0.05 });
      m.use('lack', 'T', 0.95).box(0.9, 0.1, 0.04, { at: [Math.sin(a) * 1.755, 0.82, Math.cos(a) * 1.755], rot: [-0.14, a, 0], bevel: 0 });
    }
    sandbags(m, -1.55, 1.2, -1.2, 1.55, 3);
    sandbags(m, 1.2, 1.55, 1.55, 1.2, 3);
  }
  m.use('beton', s.stone).cylinder(1.05, 0.98, 0.5, 26, { at: [0, 0.2, 0], bevel: 0.05 });
  m.use('metall', DARK).cylinder(0.92, 0.88, 0.14, 26, { at: [0, 0.68, 0] });
  // Munition griffbereit
  for (const x of SIDES) {
    crate(m, x * 1.18, 0.2, -1.42, 0.34, x * 0.3, '#5f5a3e');
    for (let i = 0; i < 5; i++) m.use('metall', '#b08a3c').cylinder(0.05, 0.05, 0.34, 8, { at: [x * (0.86 + i * 0.12), 0.2, 1.42], bevel: 0 }).lathe([[0.05, 0], [0.03, 0.1], [0, 0.16]], 8, { at: [x * (0.86 + i * 0.12), 0.54, 1.42] });
  }

  const top = new Mesh();
  top.use('metall', STEEL).cylinder(0.86, 0.82, 0.12, 24);
  top.use('lack', s.gun).box(1.3, 0.3, 1.35, { at: [0, 0.1, -0.1], top: [0.92, 0.92], bevel: 0.05 });
  for (const x of SIDES) {
    top.use('lack', s.gun).box(0.14, 1.05, 0.7, { at: [x * 0.86, 0.2, -0.05], top: [1, 0.55], bevel: 0.03 });
    // Trommeln mit Munitionsgurt und ein Sitz mit Handrad
    top.use('lack', s.gun, 0.85).cylinder(0.3, 0.3, 0.34, 18, { at: [x * 0.98, 0.95, -0.35], rot: [0, 0, (-x * Math.PI) / 2], bevel: 0.03 });
    top.use('leder', '#2b2825').box(0.3, 0.07, 0.3, { at: [x * 0.52, 0.55, -0.78], bevel: 0.03 }).box(0.3, 0.36, 0.06, { at: [x * 0.52, 0.6, -0.95], rot: [-0.15, 0, 0], bevel: 0.02 });
    top.use('metall', STEEL).cylinder(0.13, 0.13, 0.04, 14, { at: [x * 0.52, 0.85, -0.42], rot: [1.1, 0, 0], bevel: 0 });
  }
  top.use('metall', DARK).rod([0, 0.4, -0.75], [0, 1.65, -0.8], 0.045, 7);
  const arms = armsOf(s.look);
  if (arms) radarHead(top, arms, 0, 1.6, -0.76, 0.8, -0.35);
  else top.use('lack', '#c9cbc3').box(0.62, 0.34, 0.06, { at: [0, 1.6, -0.76], rot: [-0.35, 0, 0], bevel: 0.02 });

  // Rohre, Drehpunkt am Schildzapfen
  const gun = new Mesh();
  if (arms) flakGuns(gun, arms, s.gun);
  else plainFlak(gun, s);
  const at: P3 = [0, 0.8, 0];
  const gunAt: P3 = [0, 1.12, 0];
  return staged({
    name: nameOf(s, 'flak'), parts: [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }, { name: 'gun', mesh: gun, at: gunAt }],
    surface: surface(s, { place: { top: at, gun: [0, 1.92, 0] }, alone: ['gun'], soot: [{ part: 'gun', at: [0, 1.95, 2.7], radius: 0.7, strength: 0.8 }], decals: [] }),
  }, 'flak', s.look);
}

function plainFlak(gun: Mesh, s: Style): void {
  gun.use('metall', '#3a3f42').box(1.5, 0.3, 0.75, { at: [0, -0.15, -0.1], bevel: 0.05 });
  gun.use('lack', s.gun).box(1.3, 0.75, 0.06, { at: [0, -0.3, 0.42], rot: [-0.12, 0, 0], bevel: 0.02 });
  gun.use('lack', 'T', 0.95).box(1.1, 0.14, 0.03, { at: [0, 0.22, 0.47], rot: [-0.12, 0, 0], bevel: 0 });
  for (const x of SIDES) for (const y of [-0.13, 0.17]) {
    const cx = x * 0.42;
    gun.use('metall', '#4c5255').cylinder(0.1, 0.085, 0.9, 14, { at: [cx, y, 0.2], rot: FORWARD, bevel: 0 }).cylinder(0.062, 0.05, 1.6, 12, { at: [cx, y, 1.05], rot: FORWARD, bevel: 0 });
    // Mündungsbremse mit Schlitzen
    gun.use('metall', '#2b2f31').cylinder(0.088, 0.088, 0.3, 12, { at: [cx, y, 2.55], rot: FORWARD, bevel: 0.01 });
    gun.use('metall', '#0a0a0a').cylinder(0.05, 0.05, 0.012, 10, { at: [cx, y, 2.85], rot: FORWARD, bevel: 0 });
    for (const k of [0, 1]) gun.use('metall', '#0f1112').box(0.19, 0.05, 0.05, { at: [cx, y - 0.025, 2.63 + k * 0.11], bevel: 0 });
    gun.use('metall', '#6d7476').cylinder(0.13, 0.13, 0.5, 12, { at: [cx, y, -0.65], rot: FORWARD, bevel: 0.02 });
  }
}

/* ---------- Bunker ---------- */

function bunker(s: Style): ModelSource {
  const m = new Mesh();
  ground(m, s, 3.7);
  const slit = (x: number, y: number, z: number, w: number, turn = 0): void => {
    m.use('beton', s.stone).box(w + 0.24, 0.42, 0.16, { at: [x, y - 0.13, z], rot: [0, turn, 0], bevel: 0.03 });
    m.use('metall', '#0b0c0d').box(w, 0.16, 0.08, { at: [x + Math.sin(turn) * 0.06, y, z + Math.cos(turn) * 0.06], rot: [0, turn, 0], bevel: 0 });
  };
  let roofAt = 0;
  if (s.look === 'grf') {
    // Erdbunker: Sandsackwände, Balkendecke mit Erde darauf
    for (let r = 0; r < 6; r++) {
      const inset = r * 0.03;
      for (const [x0, z0, x1, z1] of [[-1.5, 1.4, 1.5, 1.4], [-1.5, -1.4, 1.5, -1.4], [-1.55, -1.35, -1.55, 1.35], [1.55, -1.35, 1.55, 1.35]] as const) {
        const length = Math.hypot(x1 - x0, z1 - z0);
        const n = Math.round(length / 0.44);
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5 + (r % 2) * 0.35) / n;
          if (t > 1) continue;
          const [x, z] = [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t];
          // Scharten bleiben offen
          if (r === 4 && Math.abs(t - 0.5) < 0.24) continue;
          m.use('stoff', '#a58a5c', 0.85 + ((i * 7 + r * 3) % 5) * 0.06).box(0.46, 0.21, 0.32, { at: [x * (1 - inset * 0.3), 0.2 + r * 0.185, z * (1 - inset * 0.3)], rot: [0, Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2 + (((i * 5) % 3) - 1) * 0.06, 0], bevel: 0.085 });
        }
      }
    }
    m.use('metall', '#0b0c0d').box(2.7, 1.1, 2.5, { at: [0, 0.2, 0], bevel: 0 });
    for (let i = 0; i < 9; i++) m.use('holz', '#6e5333', 0.9 + (i % 3) * 0.08).cylinder(0.13, 0.12, 3.5, 8, { at: [-1.75, 1.42, -1.4 + i * 0.35], rot: [0, 0, -Math.PI / 2] });
    m.use('erde', '#8f6a40').loft(rect(0, 0, 3.2, 3.0), 1.52, rect(0, 0, 2.2, 2.0), 1.98, { bevel: 0.12 });
    camoNet(m, 0, 2.5, 0, 3.4, 3.4, ['#8b7a4a', '#6d6238']);
    barrel(m, 1.62, 1.62, '#6e3a28');
  } else if (s.look === 'usa') {
    m.use('beton', s.wall).cylinder(1.78, 1.5, 1.35, 8, { at: [0, 0.2, 0], rot: [0, Math.PI / 8, 0], bevel: 0.08 });
    m.use('beton', s.stone).cylinder(1.72, 1.62, 0.26, 8, { at: [0, 1.52, 0], rot: [0, Math.PI / 8, 0], bevel: 0.06 });
    for (let k = 0; k < 8; k++) slit(Math.sin((k * Math.PI) / 4) * 1.53, 1.12, Math.cos((k * Math.PI) / 4) * 1.53, 0.78, (k * Math.PI) / 4);
    m.use('lack', s.roof).cylinder(0.95, 0.85, 0.3, 8, { at: [0, 1.76, 0], bevel: 0.05 });
    hatch(m, 0.3, 2.04, -0.2, 0.32, 6);
    station(m, -0.4, 2.04, 0.25, 1.15);
    m.use('metall', DARK).rod([0.9, 1.76, -0.6], [0.95, 3.0, -0.7], 0.014, 4);
  } else if (s.look === 'china') {
    m.use('beton', s.stone).box(3.1, 0.5, 3.1, { at: [0, 0.2, 0], bevel: 0.06 });
    m.use('beton', s.wall).box(2.8, 1.35, 2.8, { at: [0, 0.6, 0], top: [0.94, 0.94], bevel: 0.05 });
    for (const [x, z, a] of [[0, 1.4, 0], [1.4, 0, Math.PI / 2], [0, -1.4, Math.PI], [-1.4, 0, -Math.PI / 2]] as const) slit(x, 1.25, z, 1.5, a);
    for (const x of SIDES) for (const z of SIDES) m.use('lack', s.trim).box(0.26, 1.7, 0.26, { at: [x * 1.42, 0.2, z * 1.42], bevel: 0.03 });
    // Zinnen wie an einer alten Mauer
    for (let i = 0; i < 5; i++) for (const k of SIDES) m.use('beton', s.stone).box(0.38, 0.34, 0.24, { at: [-1.2 + i * 0.6, 1.93, k * 1.28], bevel: 0.03 }).box(0.24, 0.34, 0.38, { at: [k * 1.28, 1.93, -1.2 + i * 0.6], bevel: 0.03 });
    m.use('beton', s.stone).box(2.75, 0.12, 2.75, { at: [0, 1.88, 0], bevel: 0.03 });
    station(m, 0, 2.0, 0.3, 1.25);
  } else if ((roofAt = pillbox(m, s, slit))) {
    if (roofAt > 1) {
      hatch(m, -0.3, roofAt - 0.02, -0.15, 0.3, 6);
      m.use('metall', STEEL).cylinder(0.1, 0.1, 0.45, 9, { at: [0.45, roofAt - 0.06, -0.3] });
    }
  } else {
    m.use('beton', s.wall).box(3.2, 1.45, 3.0, { at: [0, 0.2, 0], top: [0.82, 0.8], bevel: 0.14 });
    m.use('beton', s.stone).box(2.85, 0.24, 2.65, { at: [0, 1.6, 0], bevel: 0.08 });
    slit(0, 1.15, 1.3, 1.7);
    slit(0, 1.15, -1.3, 1.7, Math.PI);
    for (const x of SIDES) slit(x * 1.4, 1.15, 0, 1.3, (x * Math.PI) / 2);
    hatch(m, -0.5, 1.84, -0.3, 0.36, 6);
    m.use('metall', STEEL).cylinder(0.12, 0.12, 0.5, 9, { at: [0.8, 1.8, -0.7] });
  }
  if (s.look !== 'grf') {
    sandbags(m, -1.6, 1.68, 0.5, 1.68);
    crate(m, 1.5, 0.2, 1.55, 0.36, 0.2, '#5f5a3e');
  }
  flag(m, -1.6, -1.6, 0.2, 3.4);
  return staged({ name: nameOf(s, 'bunker'), parts: [{ name: 'body', mesh: m }], surface: surface(s, { decals: s.look === 'grf' || roofAt ? [] : [band('body', [0, 1.62, 1.3], [1.8, 0.13])] }) }, 'bunker', s.look);
}

/* ---------- Handelsposten ---------- */

/** Frachtcontainer mit Sicken und Türen. */
function container(m: Mesh, x: number, y: number, z: number, paint: string, turn = 0, l = 2.2): void {
  m.group({ at: [x, y, z], rot: [0, turn, 0] }, () => {
    m.use('blech', paint).box(l, 0.86, 0.88, { at: [0, 0, 0], bevel: 0.02 });
    const n = Math.round(l / 0.2);
    for (let i = 0; i < n; i++) for (const k of SIDES) m.use('blech', paint, 0.84).box(0.07, 0.72, 0.03, { at: [-l / 2 + ((i + 0.5) * l) / n, 0.07, k * 0.445], bevel: 0 });
    for (const dz of [-0.2, 0.2]) m.use('metall', STEEL).rod([l / 2 + 0.02, 0.08, dz], [l / 2 + 0.02, 0.8, dz], 0.016, 4);
    for (const dx of SIDES) for (const dz of SIDES) m.use('metall', DARK).box(0.07, 0.88, 0.07, { at: [dx * (l / 2 - 0.02), -0.005, dz * 0.42], bevel: 0 });
  });
}

function tradePost(s: Style): ModelSource {
  const m = new Mesh();
  ground(m, s, 5.7);
  const decals: Decal[] = [];
  if (s.look === 'usa') {
    // Abwurfplatz mit Landekreis, Hochregal und Fallschirmpaletten
    m.use('beton', '#4a4c4a').cylinder(1.75, 1.75, 0.04, 36, { at: [0.75, 0.2, 0.85], bevel: 0 });
    m.use('lack', '#e4e2d8').lathe([[1.5, 0], [1.62, 0], [1.62, 0.014], [1.5, 0.014]], 40, { at: [0.75, 0.245, 0.85] });
    for (const x of SIDES) m.box(0.18, 0.014, 1.3, { at: [0.75 + x * 0.42, 0.245, 0.85], bevel: 0 });
    m.box(0.84, 0.014, 0.18, { at: [0.75, 0.246, 0.85], bevel: 0 });
    for (let k = 0; k < 10; k++) m.use('licht', '#6fe0ff', 1, 1.2).box(0.09, 0.05, 0.09, { at: [0.75 + Math.sin(k * 0.628) * 1.85, 0.2, 0.85 + Math.cos(k * 0.628) * 1.85], bevel: 0 }).set({ glow: 0 });
    m.use('blech', s.wall).box(4.9, 1.75, 1.8, { at: [0, 0.2, -1.75], bevel: 0.05 });
    m.use('blech', s.roof).box(5.1, 0.16, 2.0, { at: [0, 1.93, -1.75], bevel: 0.04 });
    for (const x of [-1.6, 0, 1.6]) {
      m.use('blech', '#8f9493').box(1.15, 1.25, 0.07, { at: [x, 0.2, -0.84], bevel: 0.02 });
      for (let i = 0; i < 5; i++) m.use('blech', '#7d8281').box(1.13, 0.03, 0.02, { at: [x, 0.38 + i * 0.22, -0.8], bevel: 0 });
    }
    cooler(m, -1.3, 2.08, -1.8, 1.1);
    cooler(m, 0.2, 2.08, -1.8, 1.1);
    dish(m, { at: [1.8, 2.5, -1.8], rot: [0.8, -0.4, 0] });
    m.use('metall', STEEL).cylinder(0.05, 0.04, 0.42, 7, { at: [1.8, 2.08, -1.8] });
    for (const [x, z, t] of [[-2.0, 0.4, 0.1], [-2.05, 1.5, -0.15]] as const) {
      m.use('holz', '#8a6a42').box(1.05, 0.12, 0.95, { at: [x, 0.2, z], rot: [0, t, 0], bevel: 0 });
      m.use('stoff', '#8b8462').box(0.95, 0.75, 0.85, { at: [x, 0.32, z], rot: [0, t, 0], bevel: 0.08 });
      for (const k of [-0.25, 0.25]) m.use('stoff', '#c8b98a').box(0.06, 0.77, 0.87, { at: [x + k, 0.32, z], rot: [0, t, 0], bevel: 0 });
    }
    decals.push(band('body', [0, 1.7, -0.84], [4.4, 0.16]));
  } else if (s.look === 'china') {
    // Zwei Serverhallen mit Kühltechnik, Glasfront und Trafos
    for (const [z, h] of [[-1.75, 1.9], [0.15, 1.5]] as const) {
      m.use('beton', s.stone).box(4.9, 0.3, 1.7, { at: [-0.1, 0.2, z], bevel: 0.03 });
      m.use('beton', s.wall).box(4.7, h, 1.5, { at: [-0.1, 0.3, z], bevel: 0.05 });
      m.use('beton', s.stone).box(4.86, 0.14, 1.66, { at: [-0.1, 0.3 + h, z], bevel: 0.03 });
      for (let i = 0; i < 4; i++) cooler(m, -1.9 + i * 1.2, 0.44 + h, z, 1.05);
      for (let i = 0; i < 9; i++) m.use('metall', DARK).box(0.07, h - 0.5, 0.1, { at: [-2.25 + i * 0.54, 0.55, z + 0.78], bevel: 0 });
    }
    for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) m.use('licht', (i * 5 + k * 3) % 4 ? '#52c8ff' : '#7dff9a', 1, 1.1).box(0.3, 0.05, 0.03, { at: [-1.98 + i * 0.54, 0.75 + k * 0.3, 0.92], bevel: 0 }).set({ glow: 0 });
    for (const x of [-1.7, -0.6, 0.5]) {
      m.use('blech', '#70796f').box(0.75, 0.8, 0.7, { at: [x, 0.2, 2.15], bevel: 0.04 });
      for (let i = 0; i < 3; i++) m.use('beton', '#7c4433').cylinder(0.05, 0.05, 0.22, 8, { at: [x - 0.2 + i * 0.2, 1.0, 2.15] });
    }
    m.use('lack', s.trim).box(1.1, 0.16, 0.7, { at: [1.75, 1.62, 1.1], bevel: 0.03 });
    windowPane(m, 1.75, 0.6, 0.94, 0.8, 0.7);
    pipe(m, [[2.45, 0.6, -1.75], [2.6, 0.6, -1.75], [2.6, 0.6, 0.15], [2.4, 0.6, 0.15]], 0.09, '#9ea49c');
    decals.push(band('body', [-0.1, 1.64, 0.92], [4.4, 0.14]), band('body', [-0.1, 2.05, -0.98], [4.4, 0.14]));
  } else if (s.look === 'grf') {
    // Schwarzmarkt: Stände unter bunten Planen, Kisten, alter Kleinlaster, Lichterkette
    const stall = (x: number, z: number, w: number, a: string, b: string, turn: number): Mesh => m.group({ at: [x, 0.18, z], rot: [0, turn, 0] }, () => {
      for (const dx of SIDES) for (const dz of SIDES) m.use('holz', '#6e5333').rod([dx * w * 0.5, 0, dz * 0.6], [dx * w * 0.5, dz > 0 ? 1.35 : 1.75, dz * 0.6], 0.04, 5);
      const n = Math.round(w / 0.28);
      for (let i = 0; i < n; i++) m.use('stoff', i % 2 ? a : b).box(w / n + 0.01, 0.03, 1.55, { at: [-w / 2 + ((i + 0.5) * w) / n, 1.55, 0.02], rot: [0.27, 0, 0], bevel: 0 });
      m.use('holz', '#8a6a42').box(w * 0.95, 0.5, 0.5, { at: [0, 0, 0.3], bevel: 0.02 });
      for (let i = 0; i < 6; i++) m.use(i % 2 ? 'metall' : 'stoff', ['#8f3d2c', '#c49a2e', '#4d6a4a', '#7a7468', '#5b3a78', '#2f4a5c'][i]!).box(0.16 + (i % 3) * 0.05, 0.14 + (i % 2) * 0.1, 0.2, { at: [-w * 0.38 + i * w * 0.15, 0.5, 0.3], rot: [0, i, 0], bevel: 0.02 });
    });
    stall(-1.5, -1.6, 2.0, 'T', '#d8c69a', 0.05);
    stall(1.1, -1.8, 2.2, '#8f3d2c', '#d8c69a', -0.06);
    stall(-1.9, 0.9, 1.7, '#3f5f4a', '#d8c69a', 1.45);
    for (const [x, y, z, k] of [[2.3, 0.2, 0.0, 0.5], [2.35, 0.7, 0.05, 0.4], [1.75, 0.2, -0.3, 0.45], [2.4, 0.2, 0.75, 0.42]] as const) crate(m, x, y, z, k, x * 3, '#8a6a42');
    // Kleinlaster mit offener Ladefläche
    m.group({ at: [0.9, 0.18, 1.55], rot: [0, 1.35, 0] }, () => {
      m.use('lack', '#5f7a86').box(1.25, 0.42, 1.0, { at: [0, 0.32, 0.95], bevel: 0.08 }).box(1.2, 0.5, 0.75, { at: [0, 0.72, 0.6], top: [0.86, 0.7], bevel: 0.07 });
      m.use('glas', GLASS).box(1.0, 0.3, 0.03, { at: [0, 0.82, 0.96], rot: [-0.32, 0, 0], bevel: 0 });
      m.use('holz', '#8a6a42').box(1.3, 0.08, 1.7, { at: [0, 0.42, -0.65], bevel: 0 });
      for (const x of SIDES) m.box(0.05, 0.34, 1.7, { at: [x * 0.63, 0.5, -0.65], bevel: 0 });
      m.use('stoff', '#b09a72').box(1.0, 0.45, 1.2, { at: [0, 0.5, -0.65], bevel: 0.15 });
      for (const x of SIDES) for (const z of [0.95, -0.95]) m.use('gummi', '#1b1a18').cylinder(0.27, 0.27, 0.2, 12, { at: [x * 0.6 - 0.1, 0.27, z], rot: [0, 0, -Math.PI / 2] });
    });
    const poles: P3[] = [[-2.6, 2.5, -2.5], [2.6, 2.6, -2.5], [2.6, 2.4, 2.5], [-2.6, 2.4, 2.5]];
    poles.forEach((p, i) => {
      m.use('holz', '#6e5333').rod([p[0], 0.15, p[2]], [...p], 0.05, 6);
      const q = poles[(i + 1) % 4]!;
      for (let k = 0; k < 9; k++) {
        const t = (k + 0.5) / 9;
        const sag = Math.sin(t * Math.PI) * 0.35;
        const at: P3 = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - sag, p[2] + (q[2] - p[2]) * t];
        m.use('licht', ['#ffcb70', '#ff8a4a', '#ffe6a8'][k % 3]!, 1, 1.3).box(0.08, 0.1, 0.08, { at, bevel: 0.02 }).set({ glow: 0 });
      }
    });
  } else if (!market(m, s.look, s.kit)) {
    // Umschlagplatz: gestapelte Container, Portalkran, Büro
    container(m, -1.5, 0.2, -1.9, '#8c4a36');
    container(m, 0.8, 0.2, -1.95, '#3f5f6e');
    container(m, -0.6, 1.07, -1.92, '#a9822e');
    container(m, -1.6, 0.2, -0.85, '#4d6a4a');
    container(m, 0.75, 0.2, -0.85, '#77705a');
    m.use('beton', s.wall).box(1.7, 1.4, 1.5, { at: [1.75, 0.2, 1.75], bevel: 0.07 });
    m.use('blech', s.roof).box(1.85, 0.14, 1.65, { at: [1.75, 1.6, 1.75], bevel: 0.04 });
    windowPane(m, 1.75, 0.85, 2.5, 1.1, 0.42);
    cooler(m, 1.75, 1.74, 1.6, 0.9);
    // Portalkran über den Containern
    for (const x of [-2.55, 2.5]) {
      for (const z of [-2.4, 0]) m.use('lack', '#c49a2e').box(0.16, 2.9, 0.16, { at: [x, 0.2, z], bevel: 0.02 });
      m.box(0.18, 0.18, 2.6, { at: [x, 3.05, -1.2], bevel: 0.02 });
      m.rod([x, 0.4, -2.4], [x, 3.0, 0], 0.035, 5);
    }
    m.use('lack', '#c49a2e').box(5.3, 0.26, 0.24, { at: [0, 3.22, -1.2], bevel: 0.03 });
    m.use('metall', DARK).box(0.5, 0.26, 0.5, { at: [0.5, 2.96, -1.2], bevel: 0.03 }).rod([0.5, 2.95, -1.2], [0.5, 2.25, -1.2], 0.02, 4).box(0.8, 0.08, 0.5, { at: [0.5, 2.15, -1.2], bevel: 0.01 });
    crate(m, -1.8, 0.2, 1.4, 0.55, 0.2);
    crate(m, -1.1, 0.2, 1.7, 0.45, -0.3);
    barrel(m, -2.3, 2.1, '#3f5f6e');
    barrel(m, -2.0, 2.3, '#8c4a36');
    warningStripes(m, 2.2, 2.65);
    decals.push(band('body', [1.75, 1.5, 2.51], [1.5, 0.14]));
  }
  if (s.look !== 'grf') floodlight(m, 2.6, -2.6, 2.7);
  flag(m, -2.55, 2.55, 0.2, 4.0);
  return staged({ name: nameOf(s, 'handel'), parts: [{ name: 'body', mesh: m }], surface: surface(s, { decals }) }, 'handel', s.look);
}

/* ---------- Fahrzeuge ---------- */

const stripe = (part: string, at: P3, size: [number, number]): Decal => ({ part, at, normal: [0, 1, 0], up: [0, 0, -1], size, shape: 'streifen', color: 'team' });
const rhombus = (part: string, x: number, y: number, z: number): Decal[] => SIDES.map((s) => ({ part, at: [s * x, y, z] as P3, normal: [s, 0, 0] as P3, up: [0, 1, 0] as P3, size: [0.34, 0.34] as [number, number], shape: 'raute' as const, color: 'team' }));

function axles(list: number[], x: number, r: number, width: number): Mesh {
  const gear = new Mesh();
  for (const s of SIDES) for (const z of list) wheel(gear, s, x, r, z, r, width);
  for (const z of list) gear.use('metall', DARK).rod([-x, r, z], [x, r, z], 0.08, 6);
  return gear;
}

/** Gepanzerter Truppentransporter. */
function carrier(s: Style): ModelSource {
  const own = countryCarrier(s.look, s.livery, nameOf(s, 'transporter'));
  if (own) return own;
  const m = new Mesh();
  const ramp = new Mesh();
  const usa = s.look === 'usa';
  const grf = s.look === 'grf';
  const wheels = s.look === 'china' ? [-1.75, 0, 1.75] : grf ? [-1.6, 1.7] : [-2.0, -0.72, 0.72, 2.0];
  const gear = axles(wheels, 1.16, grf ? 0.56 : 0.58, 0.42);
  m.use('metall', DARK).box(1.5, 0.3, 5.0, { at: [0, 0.55, 0], bevel: 0.04 });
  if (grf) {
    // Umgebauter Bus: Blech und Gitter von Hand angeschweißt
    m.use('lack', '#a99a72').box(2.3, 1.35, 4.9, { at: [0, 0.85, -0.1], top: [0.9, 0.98], bevel: 0.12 });
    m.use('lack', 'H').box(2.1, 0.12, 4.6, { at: [0, 2.18, -0.1], bevel: 0.04 });
    for (const x of SIDES) for (let i = 0; i < 5; i++) {
      m.use('blech', ['#7c5a3c', '#8d8468', '#6b4a32', '#9a8a5c', '#70604a'][(i + (x > 0 ? 2 : 0)) % 5]!).box(0.05, 0.78 + (i % 2) * 0.12, 0.92, { at: [x * 1.2, 0.72, -2.0 + i * 0.95], rot: [0, 0, x * 0.05], bevel: 0.01 });
      m.use('glas', GLASS).box(0.03, 0.3, 0.6, { at: [x * 1.115, 1.68, -2.0 + i * 0.95], rot: [0, 0, x * 0.08], bevel: 0 });
      for (let k = 0; k < 4; k++) m.use('metall', '#59402e').rod([x * 1.24, 1.58, -2.26 + i * 0.95 + k * 0.17], [x * 1.18, 2.04, -2.26 + i * 0.95 + k * 0.17], 0.013, 4);
    }
    m.use('glas', GLASS).box(1.7, 0.42, 0.04, { at: [0, 1.6, 2.35], rot: [-0.05, 0, 0], bevel: 0 });
    m.use('blech', '#6b4a32').box(1.9, 0.62, 0.1, { at: [0, 0.75, 2.5], rot: [-0.15, 0, 0], bevel: 0.02 });
    for (let i = 0; i < 7; i++) m.use('metall', '#59402e').rod([-0.9 + i * 0.3, 0.5, 2.68], [-0.9 + i * 0.3, 1.32, 2.55], 0.025, 5);
    m.use('stoff', '#7b4a38').box(1.5, 0.24, 1.2, { at: [0, 2.3, -1.3], bevel: 0.1 });
    m.use('gummi', '#1b1a18').cylinder(0.42, 0.42, 0.22, 14, { at: [0.4, 2.3, -0.2] });
    crate(m, -0.5, 2.3, -0.2, 0.34, 0.3, '#8a6a42');
  } else {
    const nose = usa ? 0.5 : 0.75;
    m.use('lack', 'H');
    shell(m, [[0.95, -2.7], [1.05, 1.7], [0.6, 2.75]], [0.78, 0.72, 0.8], [[1.32, -2.72], [1.34, 1.35], [0.8, 2.7]], [1.32, 1.3, 1.12], 0.05);
    shell(m, [[1.32, -2.72], [1.34, 1.35], [0.8, 2.7]], [1.32, 1.3, 1.12], [[1.06, -2.6], [1.02, 1.55 - nose], [0.6, 2.0 - nose]], [2.14, 2.12, 2.0], 0.05);
    for (const x of SIDES) {
      m.use('lack', 'D');
      for (const z of wheels) m.box(0.34, 0.05, 1.05, { at: [x * 1.24, 1.24, z], bevel: 0.02 });
      m.use('lack', 'H', 0.93);
      for (let i = 0; i < 4; i++) m.box(0.07, 0.42, 1.0, { at: [x * 1.27, 1.42, -2.1 + i * 1.06], rot: [0, 0, x * 0.33], bevel: 0.02 });
      m.use('glas', GLASS).box(0.05, 0.16, 0.3, { at: [x * 1.15, 1.75, 0.95], rot: [0, 0, x * 0.33], bevel: 0 });
      lamp(m, x * 0.7, 1.0, 2.76);
      lamp(m, x * 1.0, 1.1, -2.78, true);
      m.use('metall', DARK).cylinder(0.09, 0.09, 0.8, 9, { at: [x * 1.28, 1.72, 0.1], rot: FORWARD });
    }
    for (const x of [-0.42, 0.42]) m.use('glas', GLASS).box(0.46, 0.2, 0.05, { at: [x, 1.72, 2.12 - nose * 0.4], rot: [-0.72, 0, 0], bevel: 0 });
    // Heckrampe: eigenes Teil, das herunterklappt. Dahinter der dunkle Laderaum mit Sitzbänken
    m.use('metall', '#0c0d0e').box(1.62, 1.06, 0.06, { at: [0, 0.88, -2.715], rot: [0.08, 0, 0], bevel: 0 });
    for (const x of SIDES) m.use('stoff', '#5b5134').box(0.34, 0.1, 0.03, { at: [x * 0.58, 1.2, -2.735], rot: [0.08, 0, 0], bevel: 0 });
    m.use('licht', '#ff5a3a', 1, 1.1).box(0.4, 0.05, 0.03, { at: [0, 1.82, -2.7], rot: [0.08, 0, 0], bevel: 0 }).set({ glow: 0 });
    ramp.use('lack', 'D').box(1.75, 1.1, 0.08, { at: [0, 0, 0], bevel: 0.03 });
    for (const x of SIDES) ramp.use('metall', STEEL).rod([x * 0.75, 0.09, -0.08], [x * 0.75, 0.99, -0.06], 0.03, 5);
    for (let i = 0; i < 5; i++) ramp.use('metall', DARK).box(1.3, 0.05, 0.03, { at: [0, 0.14 + i * 0.19, 0.05], bevel: 0 });
    m.use('lack', 'D');
    for (const x of SIDES) m.use('lack', 'D').box(0.8, 0.06, 1.3, { at: [x * 0.46, 2.12, -1.55], bevel: 0.02 });
    smoke(m, 0.95, 1.95, 1.0, 4);
    m.use('stoff', usa ? '#8b7a52' : '#5f5a40').box(0.3, 0.3, 1.8, { at: [1.28, 1.9, -1.4], bevel: 0.1 }).box(0.3, 0.3, 1.8, { at: [-1.28, 1.9, -1.4], bevel: 0.1 });
  }
  if (grf) {
    m.use('metall', '#0c0d0e').box(1.3, 1.1, 0.06, { at: [0, 0.92, -2.54], bevel: 0 });
    ramp.use('blech', '#7c5a3c').box(1.42, 1.16, 0.06, { at: [0, 0, 0], bevel: 0.01 });
    for (let i = 0; i < 4; i++) ramp.use('metall', '#59402e').box(1.36, 0.05, 0.05, { at: [0, 0.12 + i * 0.28, -0.05], bevel: 0 });
  }
  const hinge: P3 = grf ? [0, 0.88, -2.6] : [0, 0.86, -2.79];
  const turret = new Mesh();
  const deck = grf ? 2.28 : 2.12;
  turret.use('metall', DARK).cylinder(0.5, 0.46, 0.08, 18, { at: [0, 0, 0] });
  if (s.look === 'china') turret.use('lack', 'H').lathe([[0.52, 0.06], [0.5, 0.3], [0.3, 0.46], [0, 0.48]], 18);
  else turret.use('lack', 'H').box(0.8, 0.34, 0.8, { at: [0, 0.06, -0.04], top: [0.85, 0.85], bevel: 0.05 });
  for (const x of [-0.24, 0.24]) turret.use('lack', 'D').box(0.05, 0.46, 0.5, { at: [x * 2, 0.1, 0.32], rot: [0, x, 0], bevel: 0.01 });
  turret.use('metall', DARK).box(0.16, 0.18, 0.7, { at: [0, 0.4, 0.15], bevel: 0.02 }).cylinder(0.045, 0.036, 0.75, 8, { at: [0, 0.5, 0.45], rot: FORWARD, bevel: 0 }).cylinder(0.06, 0.06, 0.12, 8, { at: [0, 0.5, 1.1], rot: FORWARD, bevel: 0 }).box(0.24, 0.24, 0.28, { at: [0.24, 0.34, 0.1], bevel: 0.03 });
  if (!grf) sight(turret, -0.28, 0.38, -0.05, 0.8);
  const at: P3 = [0, deck, grf ? 1.1 : 0.35];
  return {
    name: nameOf(s, 'transporter'), parts: [{ name: 'hull', mesh: m }, { name: 'blade', mesh: ramp, at: hinge }, { name: 'turret', mesh: turret, at }, { name: 'gear', mesh: gear }],
    surface: vehicleSurface({
      livery: s.livery, dustHeight: 1.3, place: { turret: at, blade: hinge }, noBottom: ['hull'], alone: ['blade'], soot: SIDES.map((x) => ({ part: 'hull', at: [x * 1.28, 1.75, -0.1] as P3, radius: 0.4, strength: 0.7 })),
      decals: [stripe('hull', [0, deck, -0.65], [1.6, 0.2]), ...(grf ? [] : rhombus('hull', 1.2, 1.62, -0.2)), number('hull', 1, [grf ? 1.22 : 1.18, 1.62, grf ? 1.9 : -1.2], '62'), number('hull', -1, [grf ? -1.22 : -1.18, 1.62, grf ? 1.9 : -1.2], '62')],
    }),
  };
}

/** Achtachsiger Werfer mit einer oder zwei schweren Raketen auf einem Aufrichter. */
/** Achträdriger Lkw mit Kabine, Staukästen und Abstützungen. */
function heavyTruck(s: Style): { m: Mesh; gear: Mesh } {
  const m = new Mesh();
  const gear = axles([-2.65, -1.45, 0.75, 2.35], 1.26, 0.62, 0.48);
  m.use('metall', DARK).box(1.4, 0.36, 6.5, { at: [0, 0.7, 0], bevel: 0.04 });
  const own = countryCab(m, s.look);
  if (own) { /* eigenes Fahrerhaus */ } else if (s.look === 'grf') {
    // Alter Lkw mit Haube
    m.use('lack', '#8a7a52').box(1.5, 0.75, 1.35, { at: [0, 1.0, 2.75], top: [0.9, 0.95], bevel: 0.12 }).box(2.1, 1.15, 1.15, { at: [0, 1.0, 1.6], top: [0.88, 0.8], bevel: 0.1 });
    for (const x of SIDES) m.use('lack', '#6b4a32').box(0.5, 0.08, 1.35, { at: [x * 1.15, 1.32, 2.5], bevel: 0.03 });
    m.use('glas', GLASS).box(1.6, 0.42, 0.04, { at: [0, 1.62, 2.12], rot: [-0.18, 0, 0], bevel: 0 });
    for (let i = 0; i < 6; i++) m.use('metall', STEEL).rod([-0.5 + i * 0.2, 1.08, 3.45], [-0.5 + i * 0.2, 1.62, 3.42], 0.025, 5);
  } else {
    m.use('lack', 'H').loft(rect(0, 2.55, 2.55, 1.6), 1.02, rect(0, 2.4, 2.2, 1.15), 2.28, { bevel: 0.08 });
    m.use('lack', 'D').box(2.2, 0.08, 1.2, { at: [0, 2.26, 2.4], bevel: 0.03 });
    m.use('glas', GLASS).box(1.9, 0.5, 0.05, { at: [0, 1.6, 3.17], rot: [-0.2, 0, 0], bevel: 0.01 });
  }
  for (const x of SIDES) {
    if (!own && s.look !== 'grf') m.use('glas', GLASS).box(0.05, 0.42, 0.62, { at: [x * 1.2, 1.62, 2.45], rot: [0, 0, x * 0.13], bevel: 0.01 });
    lamp(m, x * 0.92, 1.12, s.look === 'grf' ? 3.3 : 3.38);
    lamp(m, x * 1.05, 1.0, -3.3, true);
    m.use('lack', 'D').box(0.56, 0.06, 2.7, { at: [x * 1.26, 1.32, -2.05], bevel: 0.02 }).box(0.56, 0.06, 1.3, { at: [x * 1.26, 1.32, 0.75], bevel: 0.02 });
    m.use('lack', 'H', 0.93).box(0.5, 0.5, 0.95, { at: [x * 1.16, 0.75, -0.35], bevel: 0.05 });
    m.use('metall', STEEL).box(0.22, 0.6, 0.22, { at: [x * 1.05, 0.5, -3.2], bevel: 0.03 }).cylinder(0.24, 0.24, 0.07, 12, { at: [x * 1.05, 0.28, -3.2] });
    m.use('metall', DARK).cylinder(0.08, 0.08, 1.1, 9, { at: [x * 1.2, 1.35, 1.6 - 0.35] });
  }
  m.use('lack', 'D').box(2.3, 0.14, 4.4, { at: [0, 1.06, -1.1], bevel: 0.03 }).box(2.0, 0.8, 0.7, { at: [0, 1.18, 0.95], bevel: 0.05 });
  m.use('metall', DARK).cylinder(0.95, 0.9, 0.12, 22, { at: [0, 1.18, -1.2] });
  return { m, gear };
}

function longRange(s: Style): ModelSource {
  const { m, gear } = heavyTruck(s);

  const tilt = 0.5;
  const own = countryLaunch(s.look);
  const sealed = own ? !own.rocket : s.look === 'usa';
  const turret = new Mesh();
  turret.use('lack', 'D').box(1.6, 0.3, 1.7, { at: [0, 0, 0], bevel: 0.05 });
  for (const x of SIDES) {
    turret.use('lack', 'H').box(0.18, 0.95, 0.9, { at: [x * 0.8, 0.24, -0.5], top: [1, 0.55], bevel: 0.03 });
    turret.use('metall', STEEL).rod([x * 0.4, 0.3, 0.7], [x * 0.4, 1.45, 0.95], 0.08, 8);
  }
  turret.group({ at: [0, 0.95, -0.5], rot: [-tilt, 0, 0] }, () => {
    if (own) return own.cradle(turret);
    if (s.look === 'usa') {
      for (const x of SIDES) {
        turret.use('lack', 'H').box(0.84, 0.86, 4.4, { at: [x * 0.45, 0, 0.75], bevel: 0.05 });
        for (const z of [-1.2, 0, 1.2, 2.4]) turret.use('metall', STEEL).box(0.9, 0.92, 0.1, { at: [x * 0.45, -0.03, z], bevel: 0.02 });
        turret.use('lack', '#a5462e').box(0.7, 0.7, 0.03, { at: [x * 0.45, 0.08, 2.96], bevel: 0 });
      }
      return;
    }
    // Offene Rakete auf Schiene: Rumpf, Gefechtskopf, Leitwerk
    turret.use('metall', STEEL).box(0.5, 0.18, 4.6, { at: [0, -0.02, 0.6], bevel: 0.02 });
    for (const z of [-1.2, 0.4, 1.9]) turret.use('metall', DARK).box(0.9, 0.24, 0.16, { at: [0, 0.08, z], bevel: 0.02 });
  });
  // Die Rakete ist ein eigenes Teil: Nach dem Schuss ist die Schiene leer, bis die nächste aus dem Magazin hochkommt
  const rocket = new Mesh();
  if (!sealed) rocket.group({ at: [0, 0.95, -0.5], rot: [-tilt, 0, 0] }, () => {
    if (own) return own.rocket?.(rocket);
    const body = s.look === 'china' ? '#5a6a3c' : s.look === 'grf' ? '#8d8468' : '#6a6c5a';
    const head = s.look === 'china' ? s.trim : s.look === 'grf' ? '#93432c' : '#c9c5b6';
    rocket.use('lack', body).cylinder(0.4, 0.4, 3.6, 20, { at: [0, 0.68, -1.55], rot: FORWARD, bevel: 0.03 });
    rocket.use('lack', head).lathe([[0.4, 0], [0.36, 0.5], [0.22, 1.05], [0.06, 1.42], [0, 1.45]], 20, { at: [0, 0.68, 2.05], rot: FORWARD });
    rocket.use('lack', 'T').cylinder(0.408, 0.408, 0.2, 20, { at: [0, 0.68, 1.5], rot: FORWARD, bevel: 0 });
    for (const z of [-0.6, 0.6]) rocket.use('metall', DARK).cylinder(0.408, 0.408, 0.05, 20, { at: [0, 0.68, z], rot: FORWARD, bevel: 0 });
    rocket.use('metall', '#17150f').cylinder(0.3, 0.34, 0.2, 16, { at: [0, 0.68, -1.74], rot: FORWARD, bevel: 0 });
    for (let k = 0; k < 4; k++) rocket.use('lack', body, 0.85).box(0.04, 0.62, 0.7, { at: [Math.sin(k * 1.571 + 0.785) * 0.36, 0.68 + Math.cos(k * 1.571 + 0.785) * 0.36, -1.25], rot: [0, 0, -(k * 1.571 + 0.785)], top: [1, 0.5], shift: [0, -0.12], bevel: 0 });
  });
  const at: P3 = [0, 1.3, -1.2];
  return {
    name: nameOf(s, 'taifun'), parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: turret, at }, ...(sealed ? [] : [{ name: 'barrel', mesh: rocket, at }]), { name: 'gear', mesh: gear }],
    surface: vehicleSurface({
      livery: s.livery, dustHeight: 1.4, place: { turret: at, ...(!sealed && { barrel: at }) }, noBottom: ['hull'], alone: sealed ? ['turret'] : ['turret', 'barrel'],
      soot: [{ part: 'turret', at: [0, 1.6, -3.3], radius: 1, strength: 0.8 }, { part: 'hull', at: [0, 1.2, -3.0], radius: 0.9, strength: 0.6 }],
      decals: [stripe('hull', [0, s.look === 'grf' ? 2.15 : 2.34, s.look === 'grf' ? 1.55 : 2.4], [1.5, 0.22]), number('hull', 1, [1.24, 1.3, 2.4], '15'), number('hull', -1, [-1.24, 1.3, 2.4], '15')],
    }),
  };
}

/**
 * Fahrbare Fernabwehr: vier dicke Startbehälter liegen während der Fahrt über dem Lkw. In Stellung richten sie sich senkrecht auf.
 * `barrel` ist das ganze Rohrpaket mit Drehpunkt am Heck, im Modell liegt es flach.
 */
function skyShield(s: Style): ModelSource {
  const { m, gear } = heavyTruck(s);
  // Leitstand und klappbares Radar hinter der Kabine
  m.use('lack', 'H').box(2.2, 0.95, 1.05, { at: [0, 1.2, 1.05], top: [0.95, 0.94], bevel: 0.06 });
  m.use('lack', 'D').box(0.5, 0.6, 0.04, { at: [1.12, 1.3, 1.05], rot: [0, PI / 2, 0], bevel: 0.01 });
  if (!countryRadar(m, s.look)) {
    m.use('metall', STEEL).cylinder(0.09, 0.09, 0.5, 10, { at: [0.75, 2.12, 1.15] });
    m.use('lack', '#c3c7bf').box(0.75, 0.55, 0.08, { at: [0.75, 2.45, 1.2], rot: [-0.25, 0, 0], bevel: 0.02 });
  }
  const at: P3 = [0, 1.36, -2.75];
  const turret = new Mesh();
  turret.use('metall', DARK).cylinder(0.72, 0.68, 0.14, 20);
  for (const x of SIDES) turret.use('lack', 'H').box(0.2, 0.72, 0.62, { at: [x * 1.12, 0, 0], top: [1, 0.6], bevel: 0.03 }).use('metall', STEEL).cylinder(0.14, 0.14, 0.1, 14, { at: [x * 1.24, 0.55, 0], rot: [0, 0, (-x * PI) / 2] });
  const pack = new Mesh();
  const paint = s.look === 'usa' ? '#b9b39c' : s.look === 'grf' ? '#8a7a52' : 'H';
  if (!countryPack(pack, s.look)) for (const x of [-0.5, 0.5]) for (const y of [0.1, 1.05]) {
    if (s.look === 'usa') {
      pack.use('lack', paint).box(0.9, 0.88, 5.1, { at: [x, y - 0.44 + 0.46, 2.05], bevel: 0.05 });
      for (const z of [0, 1.3, 2.6, 3.9]) pack.use('metall', STEEL).box(0.94, 0.92, 0.09, { at: [x, y, z], bevel: 0.015 });
      pack.use('lack', '#a5462e').box(0.76, 0.74, 0.03, { at: [x, y + 0.09, 4.61], bevel: 0 });
    } else {
      pack.use('lack', paint, y > 0.5 ? 1.05 : 0.95).cylinder(0.45, 0.45, 5.1, 22, { at: [x, y + 0.45, -0.5], rot: FORWARD, bevel: 0.03 });
      for (const z of [0, 1.35, 2.7, 4.05]) pack.use('metall', DARK).cylinder(0.475, 0.475, 0.12, 22, { at: [x, y + 0.45, z], rot: FORWARD, bevel: 0.01 });
      pack.use('lack', s.look === 'china' ? s.trim : '#c9c5b6').lathe([[0.42, 0], [0.38, 0.08], [0.2, 0.15], [0, 0.17]], 20, { at: [x, y + 0.45, 4.6], rot: FORWARD });
    }
    pack.use('metall', '#17150f').cylinder(0.34, 0.38, 0.14, 16, { at: [x, y + 0.45, -0.62], rot: FORWARD, bevel: 0 });
  }
  // Teamstreifen rund um das Paket und der Rahmen, der alles hält
  const own = hasPack(s.look);
  if (own) for (const z of [0.75, 3.3]) for (const x of SIDES) pack.use('lack', 'T', 0.95).box(0.07, 1.5, 0.2, { at: [x * 1.06, 0.25, z], bevel: 0.02 }).box(0.7, 0.06, 0.2, { at: [x * 0.6, 2.03, z], bevel: 0.02 });
  else for (const z of [0.65, 3.35]) pack.use('lack', 'T', 0.95).box(2.02, 2.02, 0.2, { at: [0, 0.05, z], bevel: 0.03 });
  pack.use('metall', STEEL).box(1.5, 0.16, 4.2, { at: [0, -0.06, 1.8], bevel: 0.02 });
  return {
    name: nameOf(s, 'kuppel'), parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: turret, at }, { name: 'barrel', mesh: pack, at }, { name: 'gear', mesh: gear }],
    surface: vehicleSurface({
      livery: s.livery, dustHeight: 1.4, place: { turret: at, barrel: [0, 1.36, -2.75] }, noBottom: ['hull'], alone: ['turret', 'barrel', 'gear'],
      soot: [{ part: 'barrel', at: [0, 2.0, -3.3], radius: 1, strength: 0.7 }],
      decals: [stripe('hull', [0, s.look === 'grf' ? 2.15 : 2.34, s.look === 'grf' ? 1.55 : 2.4], [1.5, 0.22]), number('hull', 1, [1.24, 1.3, 2.4], '40'), number('hull', -1, [-1.24, 1.3, 2.4], '40')],
    }),
  };
}

/** Transporthubschrauber mit Schiebetüren und Winde über der Tür. */
function liftHelicopter(s: Style): ModelSource {
  const m = new Mesh();
  const along = { rot: FORWARD };
  const hull = (rings: [number, number, number, number][], segments: number, boxy: number): Mesh => m.tube(rings.map(([z, y, rx, ry]) => [0, z, -y, rx, ry]), segments, { ...along, boxy });
  const old = s.look === 'china' || s.look === 'grf';
  m.use('lack', 'H');
  // Alte Bauart: rundlich mit Glasnase und Hecktüren. Neue: flach und kantig.
  if (old) hull([[-5.3, 1.0, 0.1, 0.14], [-3.9, 0.92, 0.2, 0.26], [-2.7, 0.78, 0.45, 0.5], [-1.9, 0.6, 0.78, 0.8], [-1.0, 0.52, 0.86, 0.88], [1.3, 0.52, 0.86, 0.88], [2.0, 0.44, 0.8, 0.8], [2.5, 0.36, 0.62, 0.62], [2.8, 0.3, 0.36, 0.36], [2.9, 0.3, 0.1, 0.1]], 18, 2.7);
  else hull([[-5.2, 0.86, 0.1, 0.14], [-3.8, 0.76, 0.2, 0.26], [-2.4, 0.62, 0.42, 0.46], [-1.7, 0.48, 0.82, 0.66], [-0.8, 0.44, 0.88, 0.72], [1.2, 0.44, 0.88, 0.72], [2.0, 0.34, 0.74, 0.62], [2.7, 0.18, 0.46, 0.42], [3.05, 0.08, 0.18, 0.2]], 16, 3.6);
  const roof = old ? 1.42 : 1.16;
  hull([[-1.9, roof - 0.02, 0.2, 0.14], [-1.4, roof + 0.08, 0.5, 0.32], [0.5, roof + 0.08, 0.5, 0.32], [1.1, roof, 0.3, 0.16]], 14, 3);
  for (const x of SIDES) {
    // Triebwerke, Auspuff, offene Tür mit dunklem Innenraum und Schütze am Tür-MG
    m.use('lack', 'D').tube([[x * 0.46, -1.0, -(roof + 0.16), 0.2, 0.2], [x * 0.46, -0.6, -(roof + 0.16), 0.27, 0.27], [x * 0.46, 0.75, -(roof + 0.16), 0.27, 0.27], [x * 0.46, 1.0, -(roof + 0.16), 0.2, 0.2]], 13, along);
    m.use('metall', '#0e0e0e').cylinder(0.18, 0.18, 0.03, 13, { at: [x * 0.46, roof + 0.16, 1.0], ...along, bevel: 0 });
    m.use('metall', '#3b3531').cylinder(0.17, 0.14, 0.34, 11, { at: [x * 0.56, roof + 0.18, -1.0], rot: [-Math.PI / 2, 0, x * 0.5] });
    m.use('metall', '#0d0e0f').box(0.05, 1.02, 1.35, { at: [x * 0.86, 0.04, 0.35], bevel: 0.01 });
    m.use('lack', 'H', 0.94).box(0.06, 1.06, 1.2, { at: [x * 0.91, 0.03, -0.95], bevel: 0.02 });
    m.use('metall', STEEL).rod([x * 0.93, 1.1, -1.5], [x * 0.93, 1.1, 1.05], 0.025, 5).rod([x * 0.93, 0.02, -1.5], [x * 0.93, 0.02, 1.05], 0.025, 5);
    m.use('stoff', '#7a6a48').box(0.05, 0.5, 1.1, { at: [x * 0.78, 0.1, 0.35], bevel: 0 });
    m.use('metall', DARK).rod([x * 0.88, 0.1, 0.9], [x * 0.98, 0.42, 0.95], 0.03, 5).box(0.1, 0.12, 0.42, { at: [x * 1.05, 0.4, 0.95], bevel: 0.01 }).rod([x * 1.05, 0.46, 1.1], [x * 1.1, 0.44, 1.75], 0.022, 5);
    // Balken für die Seile
    m.use('metall', STEEL).rod([x * 0.6, 1.22, 0.35], [x * 1.18, 1.26, 0.35], 0.04, 6);
    // Fenster im Rumpf
    if (old) for (let i = 0; i < 4; i++) m.use('glas', GLASS).cylinder(0.14, 0.14, 0.04, 12, { at: [x * 0.86 - (x > 0 ? 0 : 0.04), 0.86, -1.85 + i * 0.42], rot: [0, 0, -Math.PI / 2], bevel: 0 });
    else m.use('glas', GLASS).box(0.05, 0.34, 0.42, { at: [x * 0.93, 0.5, -0.75], bevel: 0 });
    // Fahrwerk
    m.use('metall', DARK).rod([x * 0.75, 0.05, old ? -0.9 : 1.4], [x * 1.15, -0.46, old ? -0.9 : 1.4], 0.06, 7);
    m.use('gummi', '#1b1a18').cylinder(0.27, 0.27, 0.18, 14, { at: [x * 1.13 - 0.09, -0.52, old ? -0.9 : 1.4], rot: [0, 0, -Math.PI / 2] });
    m.use('lack', 'H').box(1.0, 0.06, 0.46, { at: [x * 0.58, 0.98, -4.6], bevel: 0.02 });
    m.use('licht', x > 0 ? '#42e07a' : '#ff4030', 1, 1).box(0.07, 0.06, 0.1, { at: [x * 0.94, 1.0, 1.4], bevel: 0 }).set({ glow: 0 });
    if (s.look === 'china') m.use('lack', 'D').cylinder(0.24, 0.24, 1.9, 13, { at: [x * 1.08, -0.02, -1.9], ...along });
  }
  // Kanzel
  if (old) {
    m.use('glas', GLASS).tube([[0, 1.75, -0.78, 0.72, 0.42], [0, 2.3, -0.62, 0.62, 0.46], [0, 2.68, -0.46, 0.42, 0.38], [0, 2.86, -0.4, 0.16, 0.18]], 14, { ...along, boxy: 2.8 });
    for (const x of [-0.42, 0, 0.42]) m.use('lack', 'H').rod([x, 1.2, 1.9], [x * 0.6, 0.6, 2.8], 0.035, 5);
  } else {
    m.use('glas', GLASS).tube([[0, 1.45, -0.78, 0.68, 0.34], [0, 2.0, -0.6, 0.6, 0.34], [0, 2.45, -0.36, 0.4, 0.26]], 12, { ...along, boxy: 3.6 });
    m.use('lack', 'H').box(0.07, 0.04, 1.3, { at: [0, 0.94, 1.95], rot: [0.42, 0, 0], bevel: 0 });
    m.use('lack', 'D').lathe([[0, -0.2], [0.15, -0.12], [0.2, 0], [0.15, 0.12], [0, 0.2]], 13, { at: [0, -0.14, 2.75] });
  }
  // Leitwerk und Heckrotor
  m.use('lack', 'H').box(0.12, 1.55, 0.85, { at: [0, 0.9, -5.0], top: [0.8, 0.55], shift: [0, -0.5], bevel: 0.04 });
  m.use('metall', DARK).cylinder(0.08, 0.08, 0.28, 9, { at: [0.02, 2.2, -5.45], rot: [0, 0, -Math.PI / 2] });
  m.tailRotor([0.28, 2.2, -5.45], (old ? [0, 1, 2] : [0, 1, 2, 3]).map((k) => (k * Math.PI * 2) / (old ? 3 : 4)), 1.0, 0.15, DARK);
  m.use('gummi', '#1b1a18').cylinder(0.19, 0.19, 0.13, 12, { at: [-0.065, -0.45, old ? 2.0 : -4.2], rot: [0, 0, -Math.PI / 2] });
  m.use('metall', DARK).rod([0, old ? 0 : 0.6, old ? 1.9 : -4.1], [0, -0.42, old ? 2.0 : -4.2], 0.05, 6);
  if (s.look === 'grf') for (const [x, y, z, w, h] of [[0.88, 0.2, -1.7, 0.7, 0.5], [-0.88, 0.45, -1.2, 0.8, 0.4], [0.88, 0.7, 1.35, 0.4, 0.34]] as const) m.use('blech', '#7c5a3c').box(0.04, h, w, { at: [x, y, z], bevel: 0.01 });
  m.use('metall', STEEL).cylinder(0.14, 0.17, 0.42, 11, { at: [0, roof + 0.32, 0] });

  const rotor = new Mesh();
  const blades = old ? 5 : 4;
  rotor.use('metall', STEEL).cylinder(0.27, 0.22, 0.16, 13, { at: [0, 0.02, 0] }).cylinder(0.12, 0.08, 0.12, 10, { at: [0, 0.17, 0] });
  for (let k = 0; k < blades; k++) rotor.group({ rot: [0, (k * Math.PI * 2) / blades, 0] }, () => {
    rotor.use('metall', STEEL).box(0.16, 0.08, 0.7, { at: [0, 0.05, 0.52], bevel: 0.02 });
    rotor.use('metall', '#2a2b2b').box(0.34, 0.04, 3.7, { at: [0, 0.07, 2.65], rot: [0.018, 0, 0.07], bevel: 0 });
    rotor.use('lack', '#b8a050').box(0.345, 0.045, 0.2, { at: [0, 0.055, 4.35], rot: [0.018, 0, 0.07], bevel: 0 });
  });
  const at: P3 = [0, roof + 0.72, 0];
  return {
    name: nameOf(s, 'lastenheli'), parts: [{ name: 'hull', mesh: m }, { name: 'rotor', mesh: rotor, at }],
    surface: vehicleSurface({
      livery: s.livery, dustHeight: 0.05, dustAmount: 0.35, place: { rotor: at }, alone: ['rotor'],
      soot: SIDES.map((x) => ({ part: 'hull', at: [x * 0.65, roof + 0.2, -1.7] as P3, radius: 1.1, strength: 0.75 })),
      decals: [
        { part: 'hull', at: [0, 1.1, -3.3], normal: [0, 1, 0], up: [0, 0, 1], size: [1, 0.3], shape: 'streifen', color: 'team' },
        ...SIDES.map((x): Decal => ({ part: 'hull', at: [x * 0.32, 0.85, -3.3], normal: [x, 0, 0], up: [0, 1, 0], size: [0.3, 1.2], shape: 'streifen', color: 'team' })),
        number('hull', 1, [0.94, 0.62, -1.0], '23'), number('hull', -1, [-0.94, 0.62, -1.0], '23'),
      ],
      seams: [-1.6, 1.15].map((z) => ({ part: 'hull', normal: [0, 0, 1] as P3, offset: z, min: [-1, -0.4, -2] as P3, max: [1, 1.4, 2] as P3 })),
    }),
  };
}

const TOWERS: Partial<Record<Style['look'], 'gitter' | 'beton' | 'holz' | 'rund'>> = {
  usa: 'gitter', russland: 'gitter', pakistan: 'gitter', china: 'beton', europa: 'beton', japan: 'beton', indien: 'beton', grf: 'holz', afrika: 'holz', tuerkei: 'rund', arabien: 'rund', suedamerika: 'rund',
};

/** Großes Suchradar: gewölbtes Gitter auf Rippen, davor das Speisehorn, hinten das Gegengewicht. */
function searchRadar(): Mesh {
  const m = new Mesh();
  const bend = (x: number): number => 0.3 - 0.105 * x * x;
  m.use('metall', '#7b8487').cylinder(0.24, 0.17, 0.5, 12, { bevel: 0.02 }).box(0.34, 0.3, 0.9, { at: [0, 0.42, -0.1], bevel: 0.03 });
  for (let i = -6; i <= 6; i++) {
    const x = i * 0.3;
    const h = 0.62 - Math.abs(i) * 0.03;
    m.use('metall', '#c9cfcf').rod([x, 0.75 - h * 0.62, bend(x) - 0.62], [x, 0.75 + h, bend(x) - 0.52], 0.024, 4);
  }
  for (let k = 0; k < 7; k++) for (let i = -6; i < 6; i++) {
    const [x0, x1] = [i * 0.3, (i + 1) * 0.3];
    const y = 0.4 + k * 0.15;
    m.use('metall', '#dfe3e2').rod([x0, y, bend(x0) - 0.6 + k * 0.012], [x1, y, bend(x1) - 0.6 + k * 0.012], 0.017, 4);
  }
  m.use('lack', '#c8402c').box(0.12, 0.95, 0.05, { at: [-1.83, 0.4, bend(1.83) - 0.58], bevel: 0 }).box(0.12, 0.95, 0.05, { at: [1.83, 0.4, bend(1.83) - 0.58], bevel: 0 });
  m.use('metall', '#7b8487').rod([0, 0.55, 0.2], [0, 0.78, 0.95], 0.035, 5).box(0.22, 0.2, 0.26, { at: [0, 0.7, 0.9], bevel: 0.03 });
  for (const k of [-1, 1]) m.rod([k * 0.12, 0.5, -0.2], [k * 1.2, 0.6, bend(1.2) - 0.62], 0.03, 5);
  m.use('metall', '#4a5154').box(0.6, 0.34, 0.3, { at: [0, 0.42, -0.72], bevel: 0.03 });
  return m;
}

/** Warnturm: Beobachterkanzel auf hohem Schaft, vier große Sirenentrichter, drehendes Radar und rotes Blinklicht. */
function warnTower(s: Style): ModelSource {
  const m = new Mesh();
  ground(m, s, 3.7);
  const kind = TOWERS[s.look] ?? 'gitter';
  const top = 8.4;
  const legs = kind === 'holz' ? '#6e5333' : '#6b7276';
  if (kind === 'gitter' || kind === 'holz') {
    // Vier geneigte Beine mit Kreuzstreben
    const at = (k: number, y: number): [number, number, number] => {
      const w = 1.45 - (y / top) * 0.7;
      return [k % 3 ? w : -w, y, k < 2 ? -w : w];
    };
    m.use(kind === 'holz' ? 'holz' : 'metall', legs);
    for (let k = 0; k < 4; k++) m.rod(at(k, 0.15), at(k, top), kind === 'holz' ? 0.13 : 0.085, 7);
    for (let i = 0; i < 5; i++) {
      const [a, b] = [0.3 + i * 1.6, 1.9 + i * 1.6];
      for (let k = 0; k < 4; k++) {
        const n = (k + 1) % 4;
        m.rod(at(k, a), at(n, b), 0.045, 5).rod(at(n, a), at(k, b), 0.045, 5).rod(at(k, b), at(n, b), 0.05, 5);
      }
    }
  } else if (kind === 'beton') {
    m.use('beton', s.wall).box(1.5, top - 0.1, 1.5, { at: [0, 0.15, 0], top: [0.74, 0.74], bevel: 0.07 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.use('beton', s.stone).box(0.24, top - 0.5, 0.24, { at: [x * 0.68, 0.15, z * 0.68], rot: [z * 0.022, 0, -x * 0.022], bevel: 0.03 });
    for (let i = 0; i < 5; i++) m.use('licht', '#ffe2a6', 1, 0.6).box(0.26, 0.34, 0.05, { at: [0, 1.3 + i * 1.35, 0.76 - i * 0.045], bevel: 0 }).set({ glow: 0 });
  } else {
    m.use('beton', s.wall).cylinder(0.86, 0.6, top - 0.1, 20, { at: [0, 0.15, 0], bevel: 0.04 });
    for (const y of [1.5, 3.4, 5.2, 7.0]) m.use('beton', s.trim).cylinder(0.85 - y * 0.025, 0.84 - y * 0.025, 0.14, 20, { at: [0, y, 0], bevel: 0.02 });
    for (let i = 0; i < 5; i++) m.use('licht', '#ffe2a6', 1, 0.6).box(0.2, 0.36, 0.06, { at: [0, 1.1 + i * 1.4, 0.82 - i * 0.045], bevel: 0 }).set({ glow: 0 });
  }
  // Leiter, Fußhaus mit Tür und Schaltschrank
  m.use('metall', '#878d8f').rod([-0.18, 0.15, -1.32], [-0.18, top, -0.78], 0.025, 5).rod([0.18, 0.15, -1.32], [0.18, top, -0.78], 0.025, 5);
  for (let i = 0; i < 19; i++) m.rod([-0.18, 0.5 + i * 0.42, -1.3 + i * 0.0275], [0.18, 0.5 + i * 0.42, -1.3 + i * 0.0275], 0.016, 4);
  m.use('blech', s.roof).box(0.95, 0.95, 0.75, { at: [1.18, 0.15, 1.1], bevel: 0.04 });
  m.use('lack', 'T').box(0.97, 0.12, 0.77, { at: [1.18, 0.78, 1.1], bevel: 0.01 });
  m.use('metall', DARK).box(0.34, 0.62, 0.03, { at: [1.1, 0.18, 1.49], bevel: 0 });
  // Kanzel mit Rundumverglasung und Umlauf
  const n = kind === 'rund' ? 18 : 8;
  m.use(kind === 'holz' ? 'holz' : 'beton', kind === 'holz' ? '#7a5c3a' : s.trim).cylinder(1.35, 1.5, 0.2, n, { at: [0, top, 0], bevel: 0.03 });
  for (let k = 0; k < 14; k++) {
    const [a, b] = [(k / 14) * Math.PI * 2, ((k + 1) / 14) * Math.PI * 2];
    const p = (r: number, t: number, y: number): [number, number, number] => [Math.sin(t) * r, y, Math.cos(t) * r];
    m.use('metall', '#878d8f').rod(p(1.44, a, top + 0.2), p(1.44, a, top + 0.75), 0.02, 4).rod(p(1.44, a, top + 0.75), p(1.44, b, top + 0.75), 0.02, 4);
  }
  m.use(kind === 'holz' ? 'holz' : 'blech', kind === 'holz' ? '#86673f' : s.wall).cylinder(0.98, 0.98, 0.55, n, { at: [0, top + 0.2, 0], bevel: 0.03 });
  m.use('glas', '#17343f', 1, 0.25).cylinder(0.94, 1.02, 0.62, n, { at: [0, top + 0.75, 0], bevel: 0 }).set({ glow: 0 });
  m.use('blech', s.roof).cylinder(1.38, 1.1, 0.2, n, { at: [0, top + 1.37, 0], bevel: 0.03 }).cylinder(1.05, 0.4, 0.3, n, { at: [0, top + 1.57, 0], bevel: 0.02 });
  m.use('lack', 'T').cylinder(1.4, 1.4, 0.08, n, { at: [0, top + 1.33, 0], bevel: 0 });
  // Zwei Kränze aus Sirenentrichtern unter der Kanzel, nach außen offen
  const horn = (a: number, y: number, k: number): void => void m.group({ at: [Math.sin(a) * 0.95, y, Math.cos(a) * 0.95], rot: [-0.06, a, 0] }, () => {
    m.use('lack', '#c8402c').tube([[0, 0, 0, 0.11 * k, 0.11 * k], [0, 0.2 * k, 0, 0.14 * k, 0.13 * k], [0, 0.48 * k, 0, 0.27 * k, 0.24 * k], [0, 0.72 * k, 0, 0.5 * k, 0.42 * k], [0, 0.8 * k, 0, 0.56 * k, 0.47 * k]], 16, { rot: [Math.PI / 2, 0, 0] });
    m.use('metall', '#0d0e0f').cylinder(0.42 * k, 0.42 * k, 0.03, 16, { at: [0, 0, 0.8 * k], rot: [Math.PI / 2, 0, 0], bevel: 0 });
    m.use('lack', '#f0ebdc').cylinder(0.12 * k, 0.05 * k, 0.12, 10, { at: [0, 0, 0.8 * k], rot: [Math.PI / 2, 0, 0], bevel: 0.01 });
    m.use('metall', '#878d8f').box(0.1, 0.5, 0.1, { at: [0, -0.1, 0.1], bevel: 0 });
    return m;
  });
  for (let k = 0; k < 4; k++) horn((k * Math.PI) / 2 + Math.PI / 4, top - 0.45, 1.05);
  for (let k = 0; k < 4; k++) horn((k * Math.PI) / 2, top - 1.45, 0.8);
  // Rot-weißes Warnband und zwei Suchscheinwerfer auf dem Umlauf
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    m.use('lack', k % 2 ? '#c8402c' : '#ece7da').box(0.56, 0.2, 0.04, { at: [Math.sin(a) * 1.46, top + 0.02, Math.cos(a) * 1.46], rot: [0, a, 0], bevel: 0 });
  }
  for (const k of [-1, 1]) m.group({ at: [k * 1.42, top + 0.72, 0.5], rot: [0.25, k * 0.9, 0] }, () => {
    m.use('metall', '#4a5154').cylinder(0.26, 0.3, 0.36, 16, { rot: [Math.PI / 2, 0, 0], bevel: 0.02 });
    m.use('licht', '#fff3d0', 1, 1.2).cylinder(0.26, 0.26, 0.03, 16, { at: [0, 0, 0.36], rot: [Math.PI / 2, 0, 0], bevel: 0 }).set({ glow: 0 });
    return m;
  });
  m.use('metall', '#878d8f').rod([0.62, top + 1.5, -0.5], [0.62, top + 3.2, -0.5], 0.022, 5).rod([-0.6, top + 1.5, -0.55], [-0.6, top + 2.7, -0.55], 0.018, 5);
  // Halbe Höhe: Arbeitsbühne mit zwei Richtfunkschüsseln und Kabelstrang nach oben
  const deck = 4.2;
  m.use('metall', '#6b7276').box(2.7, 0.1, 2.7, { at: [0, deck, 0], bevel: 0.01 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    m.use('metall', '#878d8f').rod([x * 1.3, deck + 0.1, z * 1.3], [x * 1.3, deck + 0.62, z * 1.3], 0.022, 4).rod([x * 1.3, deck + 0.62, z * 1.3], [-x * 1.3, deck + 0.62, z * 1.3], 0.016, 4).rod([x * 1.3, deck + 0.62, z * 1.3], [x * 1.3, deck + 0.62, -z * 1.3], 0.016, 4);
  }
  for (const [x, z, a] of [[1.2, 0.75, 0.9], [-1.2, 0.9, -0.5]] as const) m.group({ at: [x, deck + 0.75, z], rot: [-0.12, a, 0] }, () => {
    m.use('blech', '#d9dcd8').lathe([[0.02, 0], [0.28, 0.05], [0.48, 0.17], [0.52, 0.22], [0.47, 0.2], [0.27, 0.09], [0.02, 0.05]], 18, { rot: [Math.PI / 2, 0, 0] });
    m.use('metall', '#4a5154').rod([0, 0, 0.04], [0, 0, 0.42], 0.025, 5).cylinder(0.06, 0.06, 0.09, 8, { at: [0, 0, 0.4], rot: [Math.PI / 2, 0, 0], bevel: 0 }).rod([0, -0.7, -0.05], [0, 0, -0.05], 0.045, 6);
    return m;
  });
  m.use('gummi', '#1c1d1d').rod([0.4, 0.2, -1.2], [0.3, top, -0.75], 0.05, 5);
  // Fuß: Generator, Sandsäcke, Zaunpfosten mit Warnschildern
  m.use('lack', '#4d5a4a').box(0.9, 0.6, 0.55, { at: [-1.2, 0.15, 1.2], bevel: 0.04 });
  m.use('metall', DARK).cylinder(0.05, 0.05, 0.5, 8, { at: [-1.45, 0.72, 1.2], bevel: 0 });
  for (let i = 0; i < 4; i++) m.use('metall', '#2b3134').box(0.12, 0.4, 0.02, { at: [-1.5 + i * 0.2, 0.25, 1.48], bevel: 0 });
  const at: P3 = [0, top + 1.85, 0];
  const lamp = new Mesh();
  for (const k of [-1, 1]) lamp.use('licht', '#ff3826', 1, 1.8).box(0.2, 0.2, 0.1, { at: [0, 0, k * 0.1], bevel: 0 }).set({ glow: 0 });
  return staged({
    name: nameOf(s, 'warnturm'), parts: [{ name: 'body', mesh: m }, { name: 'top', mesh: searchRadar(), at }, { name: 'radar', mesh: lamp, at: [0, 1.5, 0] }],
    surface: surface(s, { place: { top: at, radar: [0, top + 3.35, 0] }, alone: ['top', 'radar'], decals: [] }),
  }, 'warnturm', s.look);
}

/** Farben des Transportflugplatzes aus der Bauweise des Landes. */
const transportStyle = (s: Style): AirbaseStyle => ({
  pad: s.look === 'grf' || s.look === 'afrika' ? '#a08a62' : s.look === 'arabien' || s.look === 'usa' ? '#b5a888' : s.look === 'russland' || s.look === 'japan' ? '#9c9f9c' : '#a7a396',
  asphalt: s.look === 'grf' ? '#6f5f45' : '#4b4c4b', wall: s.wall, roof: s.roof, trim: s.trim, light: s.look === 'russland' || s.look === 'china' ? '#ffd27a' : '#8fd8ff', line: '#e8c23a', arch: [],
  tower: s.look === 'europa' || s.look === 'japan' || s.look === 'suedamerika' ? 'schlank' : s.look === 'china' || s.look === 'indien' || s.look === 'arabien' ? 'rund' : 'eckig', livery: s.livery,
});

export function lateSources(s: Style): Record<string, () => ModelSource> {
  return {
    ...defenceSources(s),
    [nameOf(s, 'raketen')]: () => rocketSite(s), [nameOf(s, 'flak')]: () => flakSite(s), [nameOf(s, 'bunker')]: () => bunker(s), [nameOf(s, 'handel')]: () => tradePost(s), [nameOf(s, 'gefaengnis')]: () => prison(s), [nameOf(s, 'warnturm')]: () => warnTower(s),
    ...(s.look && { [`${s.look}-bomber`]: () => bomberOf(s.look as Exclude<Look, ''>, s.livery) }),
    [nameOf(s, 'frachter')]: () => freighter(s.look), [nameOf(s, 'frachthof')]: () => cargobase(s.look, transportStyle(s), s.kit), [nameOf(s, 'transporter')]: () => carrier(s), [nameOf(s, 'taifun')]: () => longRange(s), [nameOf(s, 'kuppel')]: () => skyShield(s), ...(s.look && s.livery && { [`${s.look}-schirm`]: () => countryCatcher(s.look, s.livery!, `${s.look}-schirm`) }), [nameOf(s, 'lastenheli')]: () => liftHelicopter(s), [nameOf(s, 'spaeher')]: () => scoutDrone(s),
  };
}

