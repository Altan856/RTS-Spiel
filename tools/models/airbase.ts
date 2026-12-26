/**
 * Flughäfen aller Länder: Startbahn, zwei Hangars über den hinteren Stellplätzen, Strahlabweiser, Tanklager und hoher Kontrollturm.
 * Maße stehen in `src/data/airfield.ts`, das Spiel rollt danach. Jedes Land gibt nur Farben und Formen vor.
 */
import { AIRFIELD } from '../../src/data/airfield.ts';
import type { Look } from '../../src/data/construction.ts';
import { cooler, crate, floodlight, flag, radarBar } from './buildings.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import { staged } from './staging.ts';
import type { Livery } from './surface.ts';

const DARK = '#26282a';
const STEEL = '#656b6e';
const SIDES = [-1, 1] as const;
const HALF = 7.85;
const TOWER_X = 6.85;
/** Höhe der Kanzel über dem Boden, hebt Schaft und Kanzel gemeinsam an. */
const LIFT = 0.9;

export interface AirbaseStyle {
  pad: string;
  asphalt: string;
  wall: string;
  roof: string;
  trim: string;
  /** Farbe der Lichter und der Leitlinien. */
  light: string;
  line: string;
  /** Querschnitt eines Hangars, halbe Breite 1. */
  arch: P2[];
  tower: 'eckig' | 'schlank' | 'rund';
  livery?: Livery;
}

export function airbase(look: Look, style: AirbaseStyle): ModelSource {
  const m = new Mesh();
  apron(m, style);
  for (const [x, z] of AIRFIELD.slots) (z < 0 ? hangar : revetment)(m, style, x);
  controlTower(m, style);
  serviceYard(m, style);
  floodlight(m, -2.95, 7.3, 3.8);
  floodlight(m, 1.6, 7.55, 3.8);
  floodlight(m, 7.45, -7.4, 3.8);
  crate(m, 1.45, 0.15, 6.7, 0.4, 0.3, '#7a7258');
  crate(m, 1.85, 0.15, 6.75, 0.34, -0.2, '#7a7258');
  // Windsack
  m.set({ late: true });
  m.use('metall', STEEL).cylinder(0.04, 0.03, 2.4, 6, { at: [-7.65, 0.15, 7.5] });
  for (let i = 0; i < 5; i++) m.use('stoff', i % 2 ? '#e9e2d2' : '#d9763a').tube([[0, 0, 0, 0.18 - i * 0.024, 0.18 - i * 0.024], [0, 0.2, 0, 0.156 - i * 0.024, 0.156 - i * 0.024]], 8, { at: [-7.65 + i * 0.195, 2.45 + i * 0.044, 7.5], rot: [0, 0, -1.35] });
  m.set({ late: false });
  flag(m, -2.95, -2.4, 0.15, 5.6);

  const at: P3 = [TOWER_X, 6.3 + LIFT, 0];
  const beacon = new Mesh();
  beacon.use('metall', DARK).cylinder(0.12, 0.1, 0.12, 10, { at: [0, 0, 0] });
  for (const s of SIDES) beacon.use('licht', s > 0 ? '#ffffff' : '#4dff9a', 1, 1.6).box(0.16, 0.16, 0.07, { at: [0, 0.12, s * 0.07], bevel: 0 }).set({ glow: 0 });
  const beaconAt: P3 = [-0.55, 0.05, 0.4];
  const name = look ? `${look}-flugfeld` : 'flugfeld';
  return staged({
    name, parts: [{ name: 'body', mesh: m }, { name: 'top', mesh: radarBar(1.5), at }, { name: 'radar', mesh: beacon, at: beaconAt }],
    surface: {
      style: 'gebaeude', dustHeight: 0.9, dustAmount: 0.65, reach: 0.95, noBottom: ['body'], resolution: 1536, livery: style.livery,
      place: { top: at, radar: [TOWER_X - 0.55, 6.35 + LIFT, 0.4] }, alone: ['top', 'radar'],
      soot: [
        ...SIDES.map((s) => ({ part: 'body', at: [AIRFIELD.runwayX, 0.2, s * 6.5] as P3, radius: 1.5, strength: 0.4 })),
        ...AIRFIELD.slots.map(([x, z]) => ({ part: 'body', at: [x, 0.5, z < 0 ? -7.4 : 7.2] as P3, radius: 1.0, strength: 0.55 })),
      ],
      decals: [
        { part: 'body', at: [1.6, 0.2, 0], normal: [0, 1, 0], up: [0, 0, -1], size: [1.1, 1.1], shape: 'raute', color: 'team' },
        ...SIDES.map((s) => ({ part: 'body', at: [AIRFIELD.runwayX, 0.2, s * 5.7] as P3, normal: [0, 1, 0] as P3, up: [0, 0, -s] as P3, size: [1.5, 0.9] as [number, number], shape: 'zahl' as const, text: s > 0 ? '36' : '18', color: '#e4e2d8' })),
      ],
    },
  }, 'flugfeld', look);
}

/** Vorfeld mit Fugen, Startbahn mit Markierung und Lichtern, Rollweg. */
function apron(m: Mesh, s: AirbaseStyle): void {
  m.use('beton', s.pad, 0.95).box(HALF * 2, 0.3, HALF * 2, { at: [0, -0.14, 0], bevel: 0.07 });
  m.use('beton', s.pad, 0.6);
  for (let i = -1; i <= 4; i++) m.box(0.03, 0.01, HALF * 2 - 0.2, { at: [-1.2 + i * 1.95, 0.16, 0], bevel: 0 });
  for (let i = -3; i <= 3; i++) m.box(10.6, 0.01, 0.03, { at: [2.4, 0.16, i * 2.2], bevel: 0 });
  // Ausgebesserte Platten und Ölflecken
  for (let i = 0; i < 9; i++) m.use('beton', s.pad, i % 2 ? 0.8 : 1.1).box(1.85, 0.008, 2.1, { at: [-0.22 + ((i * 3) % 4) * 1.95, 0.161, -5.5 + ((i * 5) % 6) * 2.2], bevel: 0 });
  const rx = AIRFIELD.runwayX;
  m.use('beton', s.asphalt).box(3.5, 0.05, HALF * 2 - 0.1, { at: [rx, 0.14, 0], bevel: 0.01 });
  m.use('lack', '#e4e2d8');
  for (let i = 0; i < 5; i++) m.box(0.13, 0.012, 1.1, { at: [rx, 0.19, -3.9 + i * 1.95], bevel: 0 });
  // Dunkle Gummispuren der Landungen
  for (const dx of [-0.42, 0.42]) for (const e of SIDES) for (let i = 0; i < 3; i++) m.use('beton', s.asphalt, 0.62).box(0.2 - i * 0.03, 0.006, 2.2 - i * 0.4, { at: [rx + dx + i * 0.05, 0.188 + i * 0.001, e * (3.6 - i * 0.6)], bevel: 0 });
  for (const side of SIDES) {
    for (let i = 0; i < 4; i++) for (const e of SIDES) m.use('lack', '#e4e2d8').box(0.2, 0.012, 0.75, { at: [rx + side * (0.35 + i * 0.36), 0.19, e * 7.2], bevel: 0 });
    m.box(0.07, 0.012, HALF * 2 - 0.5, { at: [rx + side * 1.6, 0.19, 0], bevel: 0 });
    for (let i = 0; i < 11; i++) {
      m.use('metall', DARK).cylinder(0.08, 0.06, 0.08, 8, { at: [rx + side * 1.85, 0.16, -7.25 + i * 1.45], bevel: 0 });
      m.use('licht', i === 0 || i === 10 ? '#ff5038' : s.light, 1, 1.3).box(0.09, 0.06, 0.09, { at: [rx + side * 1.85, 0.24, -7.25 + i * 1.45], bevel: 0 }).set({ glow: 0 });
    }
  }
  m.use('lack', s.line).box(9.0, 0.012, 0.1, { at: [0.7, 0.17, 0], bevel: 0 });
  for (const [x, z] of AIRFIELD.slots) {
    const out = z < 0 ? -1 : 1;
    m.use('lack', s.line).box(0.1, 0.012, 6.0, { at: [x, 0.17, out * 3.1], bevel: 0 }).box(1.1, 0.012, 0.1, { at: [x, 0.17, z + out * 1.5], bevel: 0 });
    for (const side of SIDES) for (let i = 0; i < 4; i++) m.use('licht', s.light, 1, 1).box(0.07, 0.04, 0.07, { at: [x + side * 0.6, 0.16, out * (0.7 + i * 0.75)], bevel: 0 }).set({ glow: 0 });
  }
}

/** Hangar über dem hinteren Teil eines Stellplatzes: Rippen, Dachplatten, Oberlichter, Rückwand und Licht am Tor. */
function hangar(m: Mesh, s: AirbaseStyle, x: number): void {
  const w = 2.42;
  const outline = s.arch.map(([a, h]): P2 => [a * w, h]);
  const [back, front, bays] = [-7.7, -3.3, 5];
  const d = (front - back) / bays;
  for (let i = 0; i < bays; i++) for (let k = 1; k < outline.length; k++) {
    const [p, q] = [outline[k - 1]!, outline[k]!];
    const upper = p[1] > 1 && q[1] > 1;
    const middle = Math.abs((p[0] + q[0]) / 2) < w * 0.5;
    const glass = upper && middle && i === 2 || (upper && middle && i === 3);
    m.use(glass ? 'glas' : 'blech', glass ? '#2a4a55' : upper ? s.roof : s.wall, i % 2 ? 0.95 : 1.03)
      .box(Math.hypot(q[0] - p[0], q[1] - p[1]) + 0.02, 0.1, d - 0.04, { at: [x + (p[0] + q[0]) / 2, 0.12 + (p[1] + q[1]) / 2, back + (i + 0.5) * d], rot: [0, 0, Math.atan2(q[1] - p[1], q[0] - p[0])], bevel: 0.015 });
  }
  for (let i = 0; i <= bays; i++) for (let k = 1; k < outline.length; k++) {
    const [p, q] = [outline[k - 1]!, outline[k]!];
    m.use('metall', i === bays ? s.trim : STEEL).rod([x + p[0], 0.24 + p[1], back + i * d], [x + q[0], 0.24 + q[1], back + i * d], i === bays ? 0.11 : 0.06, 6);
  }
  // Rückwand aus Paneelen
  const top = Math.max(...outline.map((p) => p[1]));
  for (let i = 0; i < 5; i++) {
    const px = (i - 2) * 0.88;
    m.use('blech', s.wall, i % 2 ? 0.86 : 0.92).box(0.86, top * (1 - 0.32 * (Math.abs(px) / w) ** 2) - 0.25, 0.08, { at: [x + px, 0.15, back + 0.05], bevel: 0.01 });
  }
  // Aufgeschobene Torflügel mit Rippen und Fenstern links und rechts der Einfahrt
  for (const side of SIDES) for (let k = 0; k < 2; k++) {
    const px = x + side * (w - 0.24 - k * 0.3);
    m.use('blech', s.wall, k ? 0.88 : 0.98).box(0.5, 2.15, 0.07, { at: [px, 0.15, front + 0.1 + k * 0.09], bevel: 0.012 });
    for (let i = 0; i < 3; i++) m.use('metall', STEEL).box(0.04, 2.05, 0.03, { at: [px - 0.17 + i * 0.17, 0.2, front + 0.15 + k * 0.09], bevel: 0 });
  }
  m.use('metall', STEEL).box(w * 1.96, 0.12, 0.2, { at: [x, 2.3, front + 0.14], bevel: 0 });
  // Regale, Triebwerk auf dem Bock und Leitern im Inneren
  m.use('metall', STEEL).box(1.5, 0.06, 0.4, { at: [x - 1.1, 0.95, back + 0.45], bevel: 0 }).box(1.5, 0.06, 0.4, { at: [x - 1.1, 1.5, back + 0.45], bevel: 0 });
  for (let i = 0; i < 6; i++) m.use('lack', ['#a03c2a', '#3f6a7a', '#b9822c'][i % 3]!).box(0.2, 0.24, 0.26, { at: [x - 1.72 + i * 0.25, i % 2 ? 1.01 : 1.56, back + 0.45], bevel: 0.02 });
  m.use('metall', '#8f9699').cylinder(0.24, 0.17, 0.95, 13, { at: [x - 1.85, 0.62, -5.4], rot: [Math.PI / 2, 0, 0] });
  m.use('lack', '#b9822c').box(0.5, 0.4, 0.8, { at: [x - 1.85, 0.15, -4.95], top: [0.7, 1], bevel: 0.02 });
  // Lichtleiste und Teamstreifen am Torbogen, Lampen und Werkbank innen
  m.use('licht', s.light, 1, 1.2).box(2.2, 0.06, 0.06, { at: [x, top - 0.02, front + 0.08], bevel: 0 }).set({ glow: 0 });
  m.use('lack', 'T').box(1.7, 0.24, 0.05, { at: [x, top + 0.2, front + 0.06], bevel: 0.01 });
  m.use('licht', '#fff0c8', 1, 0.9).box(0.1, 0.04, 2.4, { at: [x, top - 0.1, (back + front) / 2], bevel: 0 }).set({ glow: 0 });
  m.use('lack', '#b9822c').box(0.34, 0.5, 1.1, { at: [x + 2.05, 0.15, -6.4], bevel: 0.03 });
  cooler(m, x + 0.9, top + 0.2, -6.3, 0.7);
  cooler(m, x - 0.8, top + 0.2, -6.9, 0.6);
  for (const side of SIDES) m.use('lack', side > 0 ? DARK : s.line).box(0.18, 0.7, 0.2, { at: [x + side * (w + 0.05), 0.15, front + 0.3], bevel: 0.03 });
}

/** Offener Stellplatz: Strahlabweiser aus Lamellen, Schutzwände, Bodenstromgerät. */
function revetment(m: Mesh, s: AirbaseStyle, x: number): void {
  for (let i = 0; i < 5; i++) m.use('metall', i % 2 ? '#7e868a' : '#8b9397').box(4.2, 0.3, 0.05, { at: [x, 0.18 + i * 0.25, 7.1 + i * 0.09], rot: [-0.55, 0, 0], bevel: 0 });
  for (let i = 0; i < 6; i++) m.use('metall', STEEL).rod([x - 2 + i * 0.8, 0.15, 7.65], [x - 2 + i * 0.8, 1.42, 7.52], 0.04, 5);
  for (const side of SIDES) {
    m.use('beton', s.wall).box(0.3, 0.95, 1.5, { at: [x + side * 2.4, 0.15, 6.6], top: [0.6, 0.9], bevel: 0.05 });
    m.use('lack', 'T').box(0.32, 0.12, 0.3, { at: [x + side * 2.4, 0.6, 5.86], bevel: 0.02 });
  }
  m.use('lack', '#b9822c').box(0.44, 0.42, 0.62, { at: [x - 1.95, 0.2, 5.3], bevel: 0.05 });
  m.use('metall', DARK).box(0.3, 0.16, 0.05, { at: [x - 1.95, 0.34, 4.96], bevel: 0 });
  m.use('gummi', '#1d1d1c').tube([[0, 0, 0, 0.03, 0.03], [0.4, 0, 0.1, 0.03, 0.03], [0.9, 0, -0.1, 0.03, 0.03], [1.4, 0, 0, 0.03, 0.03]], 5, { at: [x - 1.8, 0.19, 5.1] });
}

/** Betriebshof: Tanklager mit Rohren, Tankwagen, Löschfahrzeug, Bombenkarren und Zaun an der Kante. */
function serviceYard(m: Mesh, s: AirbaseStyle): void {
  // Zwei liegende Tanks in einer Auffangwanne
  m.use('beton', s.wall).box(1.7, 0.34, 1.9, { at: [6.85, 0.13, -2.15], bevel: 0.04 });
  for (const z of [-2.6, -1.7]) {
    m.use('lack', '#d6d2c4').tube([[0, 0, 0, 0.05, 0.05], [0, 0.1, 0, 0.34, 0.34], [0, 1.4, 0, 0.34, 0.34], [0, 1.5, 0, 0.05, 0.05]], 18, { at: [7.6, 0.86, z], rot: [0, 0, Math.PI / 2] });
    m.use('lack', '#a5342a').cylinder(0.345, 0.345, 0.12, 18, { at: [6.95, 0.86, z], rot: [0, 0, Math.PI / 2], bevel: 0 });
    m.use('metall', STEEL).rod([6.2, 0.86, z], [6.05, 0.86, z], 0.06, 7).rod([6.05, 0.86, z], [6.05, 0.3, z], 0.06, 7);
  }
  const wheels = (list: [number, number][], y: number, r: number): void => {
    for (const [x, z] of list) m.use('gummi', '#1b1b1a').cylinder(r, r, 0.13, 12, { at: [x - 0.065, y, z], rot: [0, 0, -Math.PI / 2] });
  };
  m.set({ late: true });
  // Tankwagen
  const [tx, tz] = [6.75, 2.35];
  m.use('metall', DARK).box(0.62, 0.1, 2.1, { at: [tx, 0.34, tz], bevel: 0.02 });
  m.use('lack', '#d9d4c4').box(0.74, 0.62, 0.6, { at: [tx, 0.36, tz + 0.75], top: [0.92, 0.8], bevel: 0.06 });
  m.use('glas', '#13242b').box(0.62, 0.2, 0.03, { at: [tx, 0.7, tz + 1.03], rot: [-0.2, 0, 0], bevel: 0 });
  m.use('lack', '#c9c5b6').tube([[0, 0, 0, 0.05, 0.04], [0, 0.06, 0, 0.38, 0.3], [0, 1.2, 0, 0.38, 0.3], [0, 1.26, 0, 0.05, 0.04]], 16, { at: [tx, 0.76, tz - 0.95], rot: [Math.PI / 2, 0, 0] });
  m.use('lack', 'T').box(0.79, 0.09, 1.1, { at: [tx, 0.72, tz - 0.32], bevel: 0 });
  wheels([[tx - 0.34, tz + 0.75], [tx + 0.34, tz + 0.75], [tx - 0.34, tz - 0.3], [tx + 0.34, tz - 0.3], [tx - 0.34, tz - 0.7], [tx + 0.34, tz - 0.7]], 0.3, 0.17);
  // Löschfahrzeug mit Leiter und Blaulicht
  const [fx, fz] = [6.75, 4.9];
  m.use('lack', '#b02a1e').box(0.82, 0.72, 2.1, { at: [fx, 0.34, fz], bevel: 0.06 });
  m.use('glas', '#13242b').box(0.7, 0.24, 0.03, { at: [fx, 0.76, fz + 1.05], bevel: 0 });
  m.use('lack', '#e9e4d4').box(0.84, 0.08, 2.12, { at: [fx, 0.6, fz], bevel: 0 });
  for (const dx of [-0.14, 0.14]) m.use('metall', '#c3c7c6').rod([fx + dx, 1.12, fz - 1.0], [fx + dx, 1.2, fz + 0.7], 0.022, 4);
  for (let i = 0; i < 7; i++) m.rod([fx - 0.14, 1.13 + i * 0.012, fz - 0.9 + i * 0.25], [fx + 0.14, 1.13 + i * 0.012, fz - 0.9 + i * 0.25], 0.014, 4);
  for (const dx of [-0.25, 0.25]) m.use('licht', '#4aa8ff', 1, 1.4).box(0.12, 0.09, 0.1, { at: [fx + dx, 1.06, fz + 0.85], bevel: 0.02 }).set({ glow: 0 });
  wheels([[fx - 0.38, fz + 0.65], [fx + 0.38, fz + 0.65], [fx - 0.38, fz - 0.65], [fx + 0.38, fz - 0.65]], 0.32, 0.2);
  // Schlepper mit zwei Bombenkarren
  m.use('lack', s.line).box(0.46, 0.34, 0.8, { at: [1.65, 0.25, 1.35], bevel: 0.04 });
  wheels([[1.42, 1.6], [1.88, 1.6], [1.42, 1.1], [1.88, 1.1]], 0.27, 0.13);
  for (const z of [2.25, 3.15]) {
    m.use('metall', DARK).box(0.5, 0.06, 0.75, { at: [1.65, 0.3, z], bevel: 0 });
    for (const dx of [-0.13, 0.13]) m.use('lack', '#59614a').cylinder(0.09, 0.09, 0.55, 9, { at: [1.65 + dx, 0.46, z - 0.28], rot: [Math.PI / 2, 0, 0] }).lathe([[0.09, 0], [0.05, 0.1], [0, 0.14]], 9, { at: [1.65 + dx, 0.46, z + 0.27], rot: [Math.PI / 2, 0, 0] });
    wheels([[1.42, z], [1.88, z]], 0.24, 0.11);
  }
  // Zaun mit Stacheldraht an der rechten Kante
  for (let i = 0; i < 9; i++) {
    const z = -7.6 + i * 0.75;
    m.use('metall', STEEL).rod([7.72, 0.15, z], [7.72, 1.15, z], 0.025, 5);
    if (i < 8) for (const y of [0.45, 0.8, 1.12]) m.rod([7.72, y, z], [7.72, y, z + 0.75], 0.009, 3);
  }
  m.set({ late: false });
}

/** Hoher Kontrollturm mit Rundumverglasung, Umlauf und Dienstgebäude. */
function controlTower(m: Mesh, s: AirbaseStyle): void {
  const x = TOWER_X;
  // Dienstgebäude am Fuß
  m.use('beton', s.wall).box(1.65, 1.25, 1.9, { at: [x, 0.15, 0], bevel: 0.07 });
  m.use('blech', s.roof).box(1.78, 0.14, 2.03, { at: [x, 1.4, 0], bevel: 0.04 });
  for (const z of [-0.5, 0.5]) {
    m.use('licht', '#cfeaff', 1, 0.6).box(0.03, 0.34, 0.6, { at: [x - 0.84, 0.75, z], bevel: 0 });
    m.box(0.55, 0.3, 0.03, { at: [x + z * 0.8, 0.78, 0.96], bevel: 0 }).set({ glow: 0 });
  }
  const n = s.tower === 'rund' ? 20 : s.tower === 'schlank' ? 6 : 8;
  if (s.tower === 'eckig') {
    m.use('beton', s.wall).box(1.15, 3.2 + LIFT, 1.15, { at: [x, 1.5, 0], top: [0.82, 0.82], bevel: 0.06 });
    for (const dx of SIDES) m.use('beton', s.pad, 0.8).box(0.14, 3.1 + LIFT, 0.2, { at: [x + dx * 0.5, 1.5, 0.45], rot: [0, 0, dx * 0.03], bevel: 0.02 });
  } else m.use(s.tower === 'rund' ? 'beton' : 'blech', s.wall).cylinder(s.tower === 'rund' ? 0.62 : 0.72, s.tower === 'rund' ? 0.46 : 0.42, 3.3 + LIFT, n, { at: [x, 1.5, 0], bevel: 0.03 });
  for (let i = 0; i < 5; i++) m.use('licht', '#cfeaff', 1, 0.7).box(0.2, 0.32, 0.05, { at: [x, 1.8 + i * 0.7, 0.56 - i * 0.03], bevel: 0 }).set({ glow: 0 });
  m.group({ at: [0, LIFT, 0] }, () => {
    // Umlauf mit Geländer
    m.use('beton', s.trim).cylinder(0.85, 1.25, 0.36, n, { at: [x, 4.55, 0], bevel: 0.03 });
    for (let k = 0; k < 12; k++) {
      const [a, b] = [(k / 12) * Math.PI * 2, ((k + 1) / 12) * Math.PI * 2];
      m.use('metall', STEEL).rod([x + Math.sin(a) * 1.22, 4.9, Math.cos(a) * 1.22], [x + Math.sin(a) * 1.22, 5.2, Math.cos(a) * 1.22], 0.018, 4).rod([x + Math.sin(a) * 1.22, 5.2, Math.cos(a) * 1.22], [x + Math.sin(b) * 1.22, 5.2, Math.cos(b) * 1.22], 0.018, 4);
    }
    // Kanzel
    m.use('glas', '#16323d', 1, 0.3).cylinder(0.86, 1.08, 0.88, n, { at: [x, 4.92, 0], bevel: 0 }).set({ glow: 0 });
    for (let k = 0; k < n; k += s.tower === 'rund' ? 2 : 1) {
      const a = ((k + 0.5) / n) * Math.PI * 2;
      m.use('metall', DARK).rod([x + Math.sin(a) * 0.88, 4.92, Math.cos(a) * 0.88], [x + Math.sin(a) * 1.1, 5.8, Math.cos(a) * 1.1], 0.03, 5);
    }
    m.use('blech', s.roof).cylinder(1.35, 1.1, 0.2, n, { at: [x, 5.8, 0], bevel: 0.03 });
    m.use('lack', 'T').cylinder(1.2, 1.2, 0.09, n, { at: [x, 5.96, 0], bevel: 0 });
    m.use('blech', s.wall).cylinder(0.8, 0.7, 0.24, n, { at: [x, 6.04, 0], bevel: 0.02 });
    for (const [dx, dz, h] of [[0.5, -0.45, 1.5], [-0.5, -0.5, 1.1]] as const) m.use('metall', STEEL).rod([x + dx, 6.2, dz], [x + dx, 6.2 + h, dz], 0.02, 5);
    m.use('licht', '#ff4030', 1, 1.4).box(0.09, 0.09, 0.09, { at: [x + 0.5, 7.68, -0.45], bevel: 0 }).set({ glow: 0 });
  });
}
