/**
 * Flughäfen aller Länder: Startbahn, zwei Hangars über den hinteren Stellplätzen, Strahlabweiser, Tanklager und hoher Kontrollturm.
 * Maße stehen in `src/data/airfield.ts`, das Spiel rollt danach. Hallen und Turm jedes Landes stehen in `airhalls.ts`.
 */
import { AIRFIELD } from '../../src/data/airfield.ts';
import type { Look } from '../../src/data/construction.ts';
import { cornerHouse, countryAirbase, PAVING } from './airhalls.ts';
import { cooler, crate, floodlight, flag, radarBar } from './buildings.ts';
import type { Kit } from './kit.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import { staged } from './staging.ts';
import type { Livery } from './surface.ts';

const DARK = '#26282a';
const STEEL = '#656b6e';
const SIDES = [-1, 1] as const;
const HALF = 10.85;
/** Um so viel ist der Platz auf jeder Seite größer als das Grundmaß der Einzelteile. */
const OUT = 3;
export const TOWER_X = 9.6;
/** Höhe der Kanzel über dem Boden, hebt Schaft und Kanzel gemeinsam an. */
export const LIFT = 2.1;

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

export function airbase(look: Look, given: AirbaseStyle, kit?: Kit): ModelSource {
  const style = { ...given, pad: PAVING[look] ?? given.pad };
  const m = new Mesh();
  apron(m, style);
  const own = countryAirbase(m, look, style, kit);
  for (const [x, z] of AIRFIELD.slots) {
    if (z > 0) revetment(m, style, x);
    else if (own) equipment(m, x);
    else hangar(m, style, x);
  }
  if (!own) controlTower(m, style);
  m.group({ at: [TOWER_X - 6.85, 0, 0] }, () => serviceYard(m, style));
  helipad(m, style, -0.15, -2.9);
  helipad(m, style, 4.55, -2.9);
  if (!cornerHouse(m, look, style, 9.7, -9.1)) radome(m, style, 9.55, -8.9);
  terminal(m, style, 9.55, 8.7, own?.terminal);
  for (const x of [-4.75, -0.15, 4.55]) floodlight(m, x, 10.35, 4.4);
  floodlight(m, 4.55, -10.35, 4.4);
  crate(m, -0.35, 0.15, 9.4, 0.4, 0.3, '#7a7258');
  crate(m, 0.1, 0.15, 9.45, 0.34, -0.2, '#7a7258');
  // Windsack
  m.set({ late: true });
  m.use('metall', STEEL).cylinder(0.04, 0.03, 2.4, 6, { at: [-4.75, 0.15, 5.2] });
  for (let i = 0; i < 5; i++) m.use('stoff', i % 2 ? '#e9e2d2' : '#d9763a').tube([[0, 0, 0, 0.18 - i * 0.024, 0.18 - i * 0.024], [0, 0.2, 0, 0.156 - i * 0.024, 0.156 - i * 0.024]], 8, { at: [-4.75 + i * 0.195, 2.45 + i * 0.044, 5.2], rot: [0, 0, -1.35] });
  m.set({ late: false });
  flag(m, -4.7, -4.6, 0.15, 6.2);

  const at: P3 = [TOWER_X, own?.radarAt ?? 6.3 + LIFT, 0];
  const beacon = new Mesh();
  beacon.use('metall', DARK).cylinder(0.12, 0.1, 0.12, 10, { at: [0, 0, 0] });
  for (const s of SIDES) beacon.use('licht', s > 0 ? '#ffffff' : '#4dff9a', 1, 1.6).box(0.16, 0.16, 0.07, { at: [0, 0.12, s * 0.07], bevel: 0 }).set({ glow: 0 });
  const beaconAt: P3 = own ? [-0.34, 0, 0.26] : [-0.55, 0.05, 0.4];
  const name = look ? `${look}-flugfeld` : 'flugfeld';
  return staged({
    name, parts: [{ name: 'body', mesh: m }, { name: 'top', mesh: radarBar(1.5), at }, { name: 'radar', mesh: beacon, at: beaconAt }],
    surface: {
      style: 'gebaeude', dustHeight: 0.9, dustAmount: 0.65, reach: 0.95, noBottom: ['body'], resolution: 1536, livery: style.livery,
      place: { top: at, radar: [at[0] + beaconAt[0], at[1] + beaconAt[1], beaconAt[2]] }, alone: ['top', 'radar'],
      soot: [
        ...AIRFIELD.runways.flatMap((x) => SIDES.map((s) => ({ part: 'body', at: [x, 0.2, s * 8.8] as P3, radius: 1.5, strength: 0.4 }))),
        ...AIRFIELD.slots.map(([x, z]) => ({ part: 'body', at: [x, 0.5, z < 0 ? -10.4 : 10.2] as P3, radius: 1.0, strength: 0.55 })),
      ],
      decals: [
        { part: 'body', at: [-0.15, 0.2, 2.9], normal: [0, 1, 0], up: [0, 0, -1], size: [1.1, 1.1], shape: 'raute', color: 'team' },
        ...AIRFIELD.runways.flatMap((x, i) => SIDES.map((s) => ({ part: 'body', at: [x, 0.2, s * 8.3] as P3, normal: [0, 1, 0] as P3, up: [0, 0, -s] as P3, size: [1.5, 0.9] as [number, number], shape: 'zahl' as const, text: s > 0 ? (i ? '35' : '36') : i ? '17' : '18', color: '#e4e2d8' }))),
      ],
    },
  }, 'flugfeld', look);
}

/** Vorfeld mit Fugen, zwei Startbahnen mit Markierung und Lichtern, Rollwege. */
function apron(m: Mesh, s: AirbaseStyle): void {
  m.use('beton', s.pad, 0.95).box(HALF * 2, 0.3, HALF * 2, { at: [0, -0.14, 0], bevel: 0.07 });
  m.use('beton', s.pad, 0.6);
  for (let i = 0; i <= 7; i++) m.box(0.03, 0.01, HALF * 2 - 0.2, { at: [-4.3 + i * 2.05, 0.16, 0], bevel: 0 });
  for (let i = -4; i <= 4; i++) m.box(15.2, 0.01, 0.03, { at: [3.1, 0.16, i * 2.3], bevel: 0 });
  // Ausgebesserte Platten und Ölflecken
  for (let i = 0; i < 14; i++) m.use('beton', s.pad, i % 2 ? 0.8 : 1.1).box(1.95, 0.008, 2.2, { at: [-3.27 + ((i * 3) % 7) * 2.05, 0.161, -8.05 + ((i * 5) % 8) * 2.3], bevel: 0 });
  const long = HALF * 2 - 0.1;
  for (const rx of AIRFIELD.runways) {
    m.use('beton', s.asphalt).box(2.85, 0.05, long, { at: [rx, 0.14, 0], bevel: 0.01 });
    m.use('lack', '#e4e2d8');
    for (let i = 0; i < 8; i++) m.box(0.12, 0.012, 1.05, { at: [rx, 0.19, -6.3 + i * 1.8], bevel: 0 });
    // Dunkle Gummispuren der Landungen
    for (const dx of [-0.4, 0.4]) for (const e of SIDES) for (let i = 0; i < 3; i++) m.use('beton', s.asphalt, 0.62).box(0.2 - i * 0.03, 0.006, 2.4 - i * 0.4, { at: [rx + dx + i * 0.05, 0.188 + i * 0.001, e * (5.8 - i * 0.7)], bevel: 0 });
    for (const side of SIDES) {
      for (let i = 0; i < 4; i++) for (const e of SIDES) m.use('lack', '#e4e2d8').box(0.17, 0.012, 0.85, { at: [rx + side * (0.28 + i * 0.29), 0.19, e * 10.1], bevel: 0 });
      m.box(0.06, 0.012, long - 0.4, { at: [rx + side * 1.33, 0.19, 0], bevel: 0 });
      for (let i = 0; i < 13; i++) {
        m.use('metall', DARK).cylinder(0.07, 0.055, 0.08, 8, { at: [rx + side * 1.5, 0.16, -10.2 + i * 1.7], bevel: 0 });
        m.use('licht', i === 0 || i === 12 ? '#ff5038' : s.light, 1, 1.4).box(0.09, 0.06, 0.09, { at: [rx + side * 1.5, 0.24, -10.2 + i * 1.7], bevel: 0 }).set({ glow: 0 });
      }
    }
  }
  // Rollweg quer über beide Bahnen, gelb gestrichelte Haltelinie davor
  m.use('lack', s.line).box(16.4, 0.012, 0.1, { at: [-1.2, 0.17, 0], bevel: 0 });
  for (let i = 0; i < 5; i++) m.box(0.09, 0.012, 0.34, { at: [-4.45, 0.17, -0.95 + i * 0.47], bevel: 0 });
  for (const [x, z] of AIRFIELD.slots) {
    const out = z < 0 ? -1 : 1;
    m.use('lack', s.line).box(0.1, 0.012, 9.0, { at: [x, 0.17, out * 4.6], bevel: 0 }).box(1.1, 0.012, 0.1, { at: [x, 0.17, z + out * 1.5], bevel: 0 });
    for (const side of SIDES) for (let i = 0; i < 5; i++) m.use('licht', s.light, 1, 1).box(0.07, 0.04, 0.07, { at: [x + side * 0.6, 0.16, out * (0.7 + i * 0.95)], bevel: 0 }).set({ glow: 0 });
  }
}

/** Landeplatz für Hubschrauber: Kreis mit Kreuz und Randlichtern. */
function helipad(m: Mesh, s: AirbaseStyle, x: number, z: number): void {
  m.use('beton', s.asphalt, 1.1).cylinder(1.55, 1.55, 0.05, 28, { at: [x, 0.14, z], bevel: 0 });
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    m.use('lack', '#e8d24a').box(0.36, 0.012, 0.1, { at: [x + Math.sin(a) * 1.32, 0.19, z + Math.cos(a) * 1.32], rot: [0, a, 0], bevel: 0 });
    if (i % 4 === 0) m.use('licht', s.light, 1, 1.5).box(0.1, 0.07, 0.1, { at: [x + Math.sin(a) * 1.5, 0.18, z + Math.cos(a) * 1.5], bevel: 0 }).set({ glow: 0 });
  }
  m.use('lack', '#e4e2d8').box(0.17, 0.012, 1.25, { at: [x - 0.42, 0.192, z], bevel: 0 }).box(0.17, 0.012, 1.25, { at: [x + 0.42, 0.192, z], bevel: 0 }).box(0.8, 0.012, 0.17, { at: [x, 0.192, z], bevel: 0 });
}

/** Radarkuppel auf einem Technikhaus. */
export function radome(m: Mesh, s: AirbaseStyle, x: number, z: number): void {
  m.use('beton', s.wall).box(2.1, 1.5, 2.3, { at: [x, 0.15, z], bevel: 0.07 });
  m.use('blech', s.roof).box(2.24, 0.14, 2.44, { at: [x, 1.63, z], bevel: 0.04 });
  m.use('lack', '#e9e7de').lathe(Array.from({ length: 13 }, (_, i): P2 => [Math.sin((i / 12) * 2.5 + 0.62) * 1.02, 0.86 - Math.cos((i / 12) * 2.5 + 0.62) * 1.02]), 22, { at: [x, 1.72, z] });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI;
    for (let k = 0; k < 7; k++) {
      const [b, c] = [0.55 + k * 0.32, 0.87 + k * 0.32];
      m.use('metall', '#bfc0ba').rod([x + Math.sin(a) * Math.sin(b) * 1.03, 2.58 - Math.cos(b) * 1.03, z + Math.cos(a) * Math.sin(b) * 1.03], [x + Math.sin(a) * Math.sin(c) * 1.03, 2.58 - Math.cos(c) * 1.03, z + Math.cos(a) * Math.sin(c) * 1.03], 0.012, 3);
    }
  }
  m.use('lack', 'T').box(2.14, 0.2, 0.04, { at: [x, 1.2, z + 1.16], bevel: 0.01 });
  m.use('licht', '#cfeaff', 1, 0.6).box(0.04, 0.3, 1.2, { at: [x - 1.06, 0.75, z], bevel: 0 }).set({ glow: 0 });
  cooler(m, x + 0.4, 0.15, z + 1.55, 0.6);
}

/** Einsatzgebäude mit Glasfront und Dachantennen. */
export function terminal(m: Mesh, s: AirbaseStyle, x: number, z: number, cover?: (x: number, z: number) => void): void {
  m.use('beton', s.wall).box(2.1, 1.9, 3.4, { at: [x, 0.15, z], bevel: 0.07 });
  if (!cover) m.use('blech', s.roof).box(2.4, 0.16, 3.7, { at: [x - 0.08, 2.03, z], bevel: 0.05 });
  for (let i = 0; i < 5; i++) m.use(i % 3 === 1 ? 'licht' : 'glas', i % 3 === 1 ? '#cfeaff' : '#1c3a46', 1, i % 3 === 1 ? 0.6 : 0).box(0.05, 1.05, 0.56, { at: [x - 1.06, 0.65, z - 1.3 + i * 0.65], bevel: 0 }).set({ glow: 0 });
  m.use('lack', 'T').box(0.06, 0.2, 3.1, { at: [x - 1.08, 1.75, z], bevel: 0.01 });
  if (cover) return cover(x, z);
  m.use('metall', STEEL).rod([x + 0.6, 2.15, z - 1.2], [x + 0.6, 4.1, z - 1.2], 0.03, 5).rod([x + 0.25, 3.5, z - 1.2], [x + 0.95, 3.5, z - 1.2], 0.02, 4).rod([x + 0.35, 3.8, z - 1.2], [x + 0.85, 3.8, z - 1.2], 0.02, 4);
  cooler(m, x + 0.3, 2.2, z + 0.9, 0.8);
  cooler(m, x - 0.5, 2.2, z + 0.2, 0.6);
}

/** Hangar über dem hinteren Teil eines Stellplatzes: Rippen, Dachplatten, Oberlichter, Rückwand und Licht am Tor. */
function hangar(m: Mesh, s: AirbaseStyle, x: number): void {
  const w = 2.28;
  const outline = s.arch.map(([a, h]): P2 => [a * w, h]);
  const [back, front, bays] = [-7.7 - OUT, -3.3 - OUT, 5];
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
  equipment(m, x);
  // Lichtleiste und Teamstreifen am Torbogen, Lampen innen
  m.use('licht', s.light, 1, 1.2).box(2.2, 0.06, 0.06, { at: [x, top - 0.02, front + 0.08], bevel: 0 }).set({ glow: 0 });
  m.use('lack', 'T').box(1.7, 0.24, 0.05, { at: [x, top + 0.2, front + 0.06], bevel: 0.01 });
  m.use('licht', '#fff0c8', 1, 0.9).box(0.1, 0.04, 2.4, { at: [x, top - 0.1, (back + front) / 2], bevel: 0 }).set({ glow: 0 });
  cooler(m, x + 0.9, top + 0.2, -6.3 - OUT, 0.7);
  cooler(m, x - 0.8, top + 0.2, -6.9 - OUT, 0.6);
  for (const side of SIDES) m.use('lack', side > 0 ? DARK : s.line).box(0.18, 0.7, 0.2, { at: [x + side * (w + 0.05), 0.15, front + 0.3], bevel: 0.03 });
}

/** Regale, Triebwerk auf dem Bock und Werkbank in einer Halle. */
function equipment(m: Mesh, x: number): void {
  const back = -7.7 - OUT;
  m.use('metall', STEEL).box(1.5, 0.06, 0.4, { at: [x - 1.1, 0.95, back + 0.45], bevel: 0 }).box(1.5, 0.06, 0.4, { at: [x - 1.1, 1.5, back + 0.45], bevel: 0 });
  for (let i = 0; i < 6; i++) m.use('lack', ['#a03c2a', '#3f6a7a', '#b9822c'][i % 3]!).box(0.2, 0.24, 0.26, { at: [x - 1.72 + i * 0.25, i % 2 ? 1.01 : 1.56, back + 0.45], bevel: 0.02 });
  m.use('metall', '#8f9699').cylinder(0.24, 0.17, 0.95, 13, { at: [x - 1.8, 0.62, -5.4 - OUT], rot: [Math.PI / 2, 0, 0] });
  m.use('lack', '#b9822c').box(0.5, 0.4, 0.8, { at: [x - 1.8, 0.15, -4.95 - OUT], top: [0.7, 1], bevel: 0.02 });
  m.use('lack', '#b9822c').box(0.34, 0.5, 1.1, { at: [x + 1.9, 0.15, -6.4 - OUT], bevel: 0.03 });
}

/** Offener Stellplatz: Strahlabweiser aus Lamellen, Schutzwände, Bodenstromgerät. */
function revetment(m: Mesh, s: AirbaseStyle, x: number): void {
  for (let i = 0; i < 5; i++) m.use('metall', i % 2 ? '#7e868a' : '#8b9397').box(4.2, 0.3, 0.05, { at: [x, 0.18 + i * 0.25, 7.1 + OUT + i * 0.09], rot: [-0.55, 0, 0], bevel: 0 });
  for (let i = 0; i < 6; i++) m.use('metall', STEEL).rod([x - 2 + i * 0.8, 0.15, 7.65 + OUT], [x - 2 + i * 0.8, 1.42, 7.52 + OUT], 0.04, 5);
  for (const side of SIDES) {
    m.use('beton', s.wall).box(0.3, 0.95, 1.5, { at: [x + side * 2.28, 0.15, 6.6 + OUT], top: [0.6, 0.9], bevel: 0.05 });
    m.use('lack', 'T').box(0.32, 0.12, 0.3, { at: [x + side * 2.28, 0.6, 5.86 + OUT], bevel: 0.02 });
  }
  m.use('lack', '#b9822c').box(0.44, 0.42, 0.62, { at: [x - 1.95, 0.2, 5.3 + OUT], bevel: 0.05 });
  m.use('metall', DARK).box(0.3, 0.16, 0.05, { at: [x - 1.95, 0.34, 4.96 + OUT], bevel: 0 });
  m.use('gummi', '#1d1d1c').tube([[0, 0, 0, 0.03, 0.03], [0.4, 0, 0.1, 0.03, 0.03], [0.9, 0, -0.1, 0.03, 0.03], [1.4, 0, 0, 0.03, 0.03]], 5, { at: [x - 1.8, 0.19, 5.1 + OUT] });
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
export function controlTower(m: Mesh, s: AirbaseStyle): void {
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
