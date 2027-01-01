/**
 * Global Resistance Front: Zelte, Lehmhäuser und Wellblech statt Beton, keine Stromleitungen, Fahrzeuge mit angeschweißtem Schrott.
 * Lagen von Toren, Drehkränzen und Mündungen stimmen mit den übrigen Ländern überein, damit das Spiel nichts umrechnen muss.
 */
import { flakTank, interceptor, strikeJet } from './aircraft.ts';
import { airbase } from './airbase.ts';
import { DARK, FORWARD, GLASS } from './armour.ts';
import { barrel, crate, dish, flag, sandbags } from './buildings.ts';
import { gunship, heavyTank, rocketLauncher } from './generals.ts';
import type { Part } from './glb.ts';
import { camoNet, earth, lateSources, type Style } from './late.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import { staged } from './staging.ts';
import type { Decal, Livery, SurfaceSpec } from './surface.ts';
import { tank } from './tank.ts';
import { bulldozer, harvester, helicopter, howitzer, lamp, number, scoutCar, vehicleSurface, wheel } from './vehicles.ts';

const MUD = '#b08f64';
const MUD_DARK = '#8f7149';
const TIN = '#8a6f56';
const RUST = '#7a4a30';
const WOOD = '#6e5333';
const PLANK = '#8f7046';
const CLOTH = '#a99568';
const CLOTH_DARK = '#7f7048';
const SIDES = [-1, 1] as const;

export const GRF_LIVERY: Livery = { camo: ['#a08659', '#6b5638', '#c0a878'], building: MUD };
const NET: [string, string] = ['#8b7a4a', '#6d6238'];

const surface = (o: Partial<SurfaceSpec> = {}): SurfaceSpec => ({ resolution: 1024, style: 'gebaeude', dustHeight: 1.4, dustAmount: 1, reach: 1, noBottom: ['body'], livery: GRF_LIVERY, ...o });
const grf = (type: string, parts: Part[], o: Partial<SurfaceSpec> = {}): ModelSource => staged({ name: `grf-${type}`, parts, surface: surface(o) }, type, 'grf');
const rect = (x: number, z: number, w: number, d: number): P2[] => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];

/** Lehmhaus mit Flachdach: schiefe Wände, vorstehende Balken, Brüstung, Holztür und kleine Fenster. */
function mudHouse(m: Mesh, x: number, z: number, w: number, d: number, h: number, o: { door?: boolean; windows?: number; y?: number } = {}): void {
  const y = o.y ?? 0.18;
  m.use('beton', MUD).box(w, h, d, { at: [x, y, z], top: [0.95, 0.95], bevel: 0.1 });
  m.use('beton', MUD_DARK, 1.05).box(w * 1.0, 0.22, d * 1.0, { at: [x, y + h - 0.02, z], bevel: 0.06 });
  m.use('erde', '#9a7a50').box(w * 0.86, 0.05, d * 0.86, { at: [x, y + h + 0.17, z], bevel: 0 });
  // Sockel mit abgeplatztem Putz
  m.use('beton', MUD_DARK, 0.85).box(w + 0.08, 0.26, d + 0.08, { at: [x, y, z], bevel: 0.05 });
  const n = Math.max(2, Math.round(w / 0.55));
  for (let i = 0; i < n; i++) m.use('holz', WOOD).cylinder(0.055, 0.05, 0.34, 7, { at: [x - w / 2 + ((i + 0.5) * w) / n, y + h - 0.2, z + (d / 2) * 0.95 - 0.02], rot: FORWARD });
  const front = z + d / 2;
  if (o.door) {
    m.use('holz', WOOD).box(0.86, 1.22, 0.08, { at: [x, y, front - 0.02], bevel: 0.02 });
    for (let i = 0; i < 4; i++) m.use('holz', PLANK, 0.9 + (i % 2) * 0.12).box(0.17, 1.1, 0.05, { at: [x - 0.27 + i * 0.18, y, front + 0.03], bevel: 0 });
    m.use('holz', WOOD).box(1.1, 0.12, 0.2, { at: [x, y + 1.2, front - 0.02], bevel: 0.02 });
  }
  for (let i = 0; i < (o.windows ?? 0); i++) {
    const px = x + (i % 2 ? 1 : -1) * w * 0.32;
    m.use('holz', WOOD).box(0.52, 0.46, 0.07, { at: [px, y + h * 0.5, front - 0.03], bevel: 0.02 });
    m.use('licht', '#ffb45e', 1, 0.45).box(0.4, 0.34, 0.03, { at: [px, y + h * 0.5 + 0.06, front + 0.01], bevel: 0 }).set({ glow: 0 });
    for (const k of [-0.07, 0.07]) m.use('metall', '#4a3a2c').box(0.02, 0.36, 0.02, { at: [px + k, y + h * 0.5 + 0.05, front + 0.03], bevel: 0 });
  }
}

/** Großes Zelt: durchhängende Bahnen über einem First, Abspannseile, offener Eingang vorn. */
function tent(m: Mesh, x: number, z: number, w: number, d: number, h: number, a: string, b: string): void {
  const n = Math.round(d / 0.55);
  const eave = h * 0.42;
  // Querschnitt: Boden, Traufe, zwei Zwischenpunkte, First
  const half: P2[] = [[w * 0.5, 0], [w * 0.46, eave], [w * 0.24, h * 0.7], [0, h]];
  for (const s of SIDES) for (let i = 0; i < n; i++) for (let k = 1; k < half.length; k++) {
    const [p, q] = [half[k - 1]!, half[k]!];
    const sag = 0.05 * Math.sin((i / (n - 1)) * Math.PI);
    m.use('stoff', i % 3 === 1 ? b : a, 0.92 + ((i + k) % 2) * 0.1)
      .box(Math.hypot(q[0] - p[0], q[1] - p[1]) + 0.03, 0.05, d / n + 0.02, { at: [x + (s * (p[0] + q[0])) / 2, 0.18 + (p[1] + q[1]) / 2 - sag, z - d / 2 + ((i + 0.5) * d) / n], rot: [0, 0, Math.atan2(q[1] - p[1], s * (q[0] - p[0]))], bevel: 0.012 });
  }
  // Giebel hinten geschlossen, vorn zwei zurückgeschlagene Bahnen
  for (let i = 0; i < 6; i++) {
    const px = -w * 0.41 + (i * w * 0.82) / 5;
    const top = h * (1 - Math.abs(px) / (w * 0.62));
    m.use('stoff', b).box(w * 0.17, Math.max(0.3, top), 0.04, { at: [x + px, 0.18, z - d / 2 + 0.04], bevel: 0.01 });
    if (Math.abs(px) > w * 0.2) m.use('stoff', b).box(w * 0.17, Math.max(0.3, top), 0.04, { at: [x + px, 0.18, z + d / 2 - 0.06], bevel: 0.01 });
  }
  m.use('metall', '#0d0c0a').box(w * 0.46, h * 0.62, 0.03, { at: [x, 0.18, z + d / 2 - 0.4], bevel: 0 });
  m.use('holz', WOOD).rod([x, 0.18, z + d / 2], [x, h + 0.45, z + d / 2], 0.05, 6).rod([x, h + 0.16, z - d / 2 - 0.1], [x, h + 0.16, z + d / 2 + 0.12], 0.045, 6);
  for (const s of SIDES) for (const k of [-0.42, 0, 0.42]) m.use('stoff', '#cbb98c').rod([x + s * w * 0.46, 0.18 + eave, z + k * d], [x + s * (w * 0.5 + 0.5), 0.2, z + k * d], 0.014, 4);
  m.use('stoff', 'T').box(0.05, 0.3, d * 0.9, { at: [x, h + 0.18, z], bevel: 0 });
}

/** Wellblechwand aus verschieden rostigen Tafeln. */
function tinWall(m: Mesh, x: number, y: number, z: number, w: number, h: number, turn = 0): void {
  const n = Math.max(1, Math.round(w / 0.75));
  for (let i = 0; i < n; i++) {
    const along = -w / 2 + ((i + 0.5) * w) / n;
    const [px, pz] = [x + Math.cos(turn) * along, z - Math.sin(turn) * along];
    const paint = [TIN, '#93826c', RUST, '#7d705e', '#9b8a70'][(i * 3 + Math.round(x * 2 + z)) % 5 & 7] ?? TIN;
    m.use('blech', paint).box(w / n + 0.03, h - (i % 3) * 0.06, 0.05, { at: [px, y, pz], rot: [0, turn, ((i % 2) - 0.5) * 0.02], bevel: 0 });
    for (let k = 0; k < 4; k++) {
      const a = along + (k - 1.5) * (w / n / 4);
      m.use('blech', paint, 0.8).box(0.03, h - 0.12, 0.09, { at: [x + Math.cos(turn) * a, y + 0.03, z - Math.sin(turn) * a], rot: [0, turn, 0], bevel: 0 });
    }
  }
}

/** Feuerschale, die einzige Beleuchtung. */
function brazier(m: Mesh, x: number, z: number): void {
  m.set({ late: true });
  m.use('metall', '#4b3a2c').cylinder(0.2, 0.24, 0.42, 11, { at: [x, 0.18, z], bevel: 0.02 });
  m.use('licht', '#ff8a2e', 1, 1.6).cylinder(0.2, 0.05, 0.16, 9, { at: [x, 0.58, z], bevel: 0 }).set({ glow: 0 });
  m.set({ late: false });
}

function rug(m: Mesh, x: number, z: number, w: number, d: number, turn: number): void {
  m.use('stoff', '#7b3a2c').box(w, 0.02, d, { at: [x, 0.18, z], rot: [0, turn, 0], bevel: 0 });
  m.use('stoff', '#c2a25a').box(w * 0.8, 0.022, d * 0.8, { at: [x, 0.181, z], rot: [0, turn, 0], bevel: 0 });
  m.use('stoff', '#5b2f4e').box(w * 0.62, 0.024, d * 0.6, { at: [x, 0.182, z], rot: [0, turn, 0], bevel: 0 });
}

/* ---------- Gebäude ---------- */

function camp(): ModelSource {
  const m = new Mesh();
  earth(m, 7.7);
  tent(m, -1.1, -0.7, 3.9, 4.4, 2.9, CLOTH, CLOTH_DARK);
  tent(m, -2.6, 2.45, 1.9, 1.9, 1.5, '#8f8355', CLOTH);
  // Wachhaus aus Lehm trägt die drehende Antenne
  mudHouse(m, 1.95, -1.75, 2.4, 2.5, 2.1, { door: true, windows: 0 });
  mudHouse(m, 1.4, -1.6, 1.3, 1.3, 1.3, { y: 2.4 });
  m.use('holz', WOOD).cylinder(0.34, 0.3, 0.36, 9, { at: [1.4, 3.86, -1.6] });
  for (const s of SIDES) m.use('holz', PLANK).box(0.08, 0.4, 2.3, { at: [1.95 + s * 1.12, 2.42, -1.75], bevel: 0 });
  camoNet(m, 1.75, 2.2, 1.35, 2.9, 2.6, NET);
  rug(m, -1.1, 2.0, 1.5, 0.9, 0.1);
  // Funkgeräte und Karten unter dem Netz
  m.use('holz', PLANK).box(1.5, 0.07, 0.8, { at: [1.6, 0.75, 1.3], bevel: 0 });
  for (const x of [1.0, 2.2]) for (const z of [1.0, 1.6]) m.rod([x, 0.18, z], [x, 0.76, z], 0.04, 5);
  m.use('lack', '#5a5f45').box(0.42, 0.3, 0.3, { at: [1.3, 0.82, 1.15], bevel: 0.02 }).box(0.3, 0.24, 0.3, { at: [1.75, 0.82, 1.12], bevel: 0.02 });
  m.use('stoff', '#d8c69a').box(0.7, 0.012, 0.42, { at: [1.75, 0.82, 1.5], rot: [0, 0.15, 0], bevel: 0 });
  sandbags(m, -0.6, 3.45, 0.9, 3.45, 3);
  sandbags(m, 2.1, 3.45, 3.5, 3.3, 3);
  brazier(m, 0.1, 2.75);
  brazier(m, 3.3, 0.0);
  crate(m, 3.2, 0.18, 2.4, 0.5, 0.3, PLANK);
  crate(m, 3.3, 0.68, 2.4, 0.38, -0.2, PLANK);
  barrel(m, -3.4, 0.9, '#8f3d2c');
  barrel(m, -3.45, 0.5, '#5a5f45');
  flag(m, -3.5, 3.4, 0.18, 5.4);
  const top = new Mesh();
  top.use('metall', RUST).cylinder(0.12, 0.08, 1.1, 8, { at: [0, 0, 0] });
  // Selbst gebaute Richtantenne aus Stangen und Drahtgitter
  for (let i = 0; i < 7; i++) top.use('metall', '#8d8476').rod([-0.75 + i * 0.05, 1.0, -0.6 + i * 0.28], [0.75 - i * 0.05, 1.0, -0.6 + i * 0.28], 0.02, 4);
  top.use('metall', RUST).rod([0, 1.0, -0.75], [0, 1.0, 1.25], 0.035, 5).rod([-0.8, 0.6, -0.65], [-0.8, 1.45, -0.65], 0.025, 5).rod([0.8, 0.6, -0.65], [0.8, 1.45, -0.65], 0.025, 5);
  for (let i = 0; i < 5; i++) top.rod([-0.8, 0.65 + i * 0.19, -0.65], [0.8, 0.65 + i * 0.19, -0.65], 0.012, 4);
  const at: P3 = [1.4, 4.2, -1.6];
  return grf('hq', [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }], { place: { top: at }, alone: ['top'] });
}

function smelter(): ModelSource {
  const m = new Mesh();
  earth(m, 7.7);
  // Lehmofen mit Schlot, glühender Öffnung und Blasebalg
  m.use('beton', MUD).lathe([[1.75, 0], [1.6, 0.9], [1.15, 1.9], [0.72, 2.5], [0.6, 2.7]], 22, { at: [-1.7, 0.18, -1.5] });
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    m.use('holz', WOOD).rod([-1.7 + Math.sin(a) * 1.8, 0.18, -1.5 + Math.cos(a) * 1.8], [-1.7 + Math.sin(a) * 1.0, 2.15, -1.5 + Math.cos(a) * 1.0], 0.05, 5);
  }
  for (const y of [0.75, 1.5]) m.use('metall', RUST).lathe([[1.72 - y * 0.36, 0], [1.76 - y * 0.36, 0], [1.72 - y * 0.38, 0.14], [1.68 - y * 0.38, 0.14]], 22, { at: [-1.7, 0.18 + y, -1.5] });
  m.use('beton', MUD_DARK).cylinder(0.62, 0.42, 3.1, 14, { at: [-3, 0.18, -2.85], bevel: 0.05 }).cylinder(0.42, 0.34, 2.3, 14, { at: [-3, 3.25, -2.85], bevel: 0.04 });
  m.use('beton', MUD_DARK).rod([-2.2, 1.9, -2.0], [-3, 2.6, -2.85], 0.34, 10);
  m.use('metall', '#120d09').box(0.95, 0.75, 0.2, { at: [-1.35, 0.3, 0.05], rot: [-0.28, 0.2, 0], bevel: 0.05 });
  m.use('licht', '#ff6a1e', 1, 1.9).box(0.72, 0.5, 0.08, { at: [-1.32, 0.4, 0.17], rot: [-0.28, 0.2, 0], bevel: 0 }).set({ glow: 0 });
  m.use('licht', '#ff8a2e', 1, 1.5).box(0.2, 0.04, 1.3, { at: [-1.1, 0.2, 0.95], rot: [0, 0.2, 0], bevel: 0 }).set({ glow: 0 });
  // Lager unter Wellblech
  for (const [x, z] of [[0.3, -3.1], [3.4, -3.1], [0.3, -0.7], [3.4, -0.7]] as const) m.use('holz', WOOD).rod([x, 0.18, z], [x, z < -2 ? 2.7 : 2.2, z], 0.09, 7);
  for (let i = 0; i < 6; i++) m.use('blech', [TIN, RUST, '#93826c'][i % 3]!, 0.95).box(0.58, 0.05, 2.9, { at: [0.35 + i * 0.6, 2.42 + (i % 2) * 0.04, -1.9], rot: [0.2, 0, 0], bevel: 0 });
  tinWall(m, 1.85, 0.18, -3.1, 3.1, 2.0);
  for (let i = 0; i < 10; i++) m.use('metall', '#b06a3c', 0.9 + (i % 3) * 0.1).box(0.62, 0.15, 0.24, { at: [1.1 + (i % 3) * 0.7, 0.18 + Math.floor(i / 6) * 0.16, -2.5 + ((i % 6) > 2 ? 0.35 : 0)], bevel: 0.03 });
  crate(m, 2.9, 0.18, -1.3, 0.5, 0.2, PLANK);
  // Abladerampe
  m.use('holz', PLANK).box(3.7, 0.3, 2.0, { at: [-0.1, 0.18, 2.55], top: [0.96, 0.86], bevel: 0.04 });
  for (let i = 0; i < 9; i++) m.use('holz', WOOD, 0.9 + (i % 3) * 0.12).box(0.36, 0.05, 1.8, { at: [-1.75 + i * 0.41, 0.46, 2.55], bevel: 0 });
  m.use('erde', '#6a4332').lathe([[1.0, 0], [0.7, 0.35], [0.3, 0.62], [0, 0.68]], 13, { at: [-0.1, 0.48, 2.5] });
  m.use('holz', WOOD).rod([-2.0, 0.18, 2.6], [-2.0, 2.7, 2.6], 0.09, 7).rod([1.8, 0.18, 2.6], [1.8, 2.7, 2.6], 0.09, 7).rod([-2.2, 2.6, 2.6], [2.0, 2.6, 2.6], 0.08, 7);
  m.use('metall', DARK).rod([0, 2.55, 2.6], [0, 1.6, 2.6], 0.02, 4).box(0.3, 0.2, 0.3, { at: [0, 1.4, 2.6], bevel: 0.03 });
  m.use('stoff', 'T').box(1.6, 0.4, 0.03, { at: [-0.1, 2.12, 3.42], bevel: 0 });
  m.use('holz', WOOD).rod([-1.0, 0.18, 3.42], [-1.0, 2.6, 3.42], 0.04, 5).rod([0.8, 0.18, 3.42], [0.8, 2.6, 3.42], 0.04, 5);
  barrel(m, -3.3, 1.6, '#8f3d2c');
  barrel(m, -3.0, 1.9, RUST);
  brazier(m, 3.2, 1.0);
  flag(m, 3.45, 2.6, 0.18, 4.2);
  return grf('raffinerie', [{ name: 'body', mesh: m }], { soot: [{ part: 'body', at: [-3, 5.4, -2.85], radius: 0.9, strength: 1 }, { part: 'body', at: [-1.35, 0.8, 0.0], radius: 0.8, strength: 0.8 }] });
}

function trainingCamp(): ModelSource {
  const m = new Mesh();
  earth(m, 5.7);
  tent(m, -1.4, -1.35, 2.3, 2.7, 1.95, CLOTH, CLOTH_DARK);
  tent(m, 1.4, -1.5, 2.1, 2.3, 1.75, '#8f8355', CLOTH);
  // Übungsplatz: Strohpuppen, Zielscheiben, Kletterwand aus Balken
  for (const [x, z] of [[-2.1, 1.7], [-1.35, 2.1]] as const) {
    m.use('holz', WOOD).rod([x, 0.18, z], [x, 1.45, z], 0.045, 5).rod([x - 0.36, 1.05, z], [x + 0.36, 1.05, z], 0.035, 5);
    m.use('stoff', '#b89a5a').tube([[x, 0.6, z, 0.13, 0.12], [x, 0.85, z, 0.19, 0.16], [x, 1.15, z, 0.16, 0.14], [x, 1.25, z, 0.07, 0.07]], 9).lathe([[0, 0], [0.11, 0.06], [0.12, 0.17], [0, 0.26]], 9, { at: [x, 1.25, z] });
  }
  for (const x of [1.0, 1.75, 2.5]) {
    m.use('holz', PLANK).cylinder(0.3, 0.3, 0.05, 16, { at: [x, 0.95, 0.6], rot: [Math.PI / 2 - 0.12, 0, 0], bevel: 0 });
    m.use('lack', '#a5342a').cylinder(0.19, 0.19, 0.055, 14, { at: [x, 0.95, 0.603], rot: [Math.PI / 2 - 0.12, 0, 0], bevel: 0 });
    m.use('lack', '#e9e2cc').cylinder(0.08, 0.08, 0.06, 10, { at: [x, 0.95, 0.606], rot: [Math.PI / 2 - 0.12, 0, 0], bevel: 0 });
    m.use('holz', WOOD).rod([x, 0.18, 0.5], [x, 0.9, 0.6], 0.035, 5);
  }
  for (const x of [0.4, 1.6]) m.use('holz', WOOD).rod([x, 0.18, 2.2], [x, 1.7, 2.2], 0.06, 6);
  for (const y of [0.55, 0.95, 1.35, 1.68]) m.rod([0.3, y, 2.2], [1.7, y, 2.2], 0.045, 6);
  sandbags(m, -2.6, 2.62, -0.7, 2.62, 2);
  rug(m, -1.4, 0.35, 1.0, 0.6, 0.05);
  brazier(m, 0.0, 0.6);
  crate(m, 2.4, 0.18, 1.6, 0.42, 0.3, PLANK);
  flag(m, 2.55, 2.5, 0.18, 4.3);
  return grf('kaserne', [{ name: 'body', mesh: m }]);
}

/** Tor aus zusammengenagelten Blechen. */
function patchDoor(at: P3): Part {
  const g = new Mesh();
  for (let i = 0; i < 6; i++) for (let k = 0; k < 2; k++) g.use('blech', [TIN, RUST, '#93826c', '#6f6757'][(i + k * 3) % 4]!).box(0.62, 1.22, 0.08, { at: [-1.6 + i * 0.64, -2.4 + k * 1.2, (i % 2) * 0.02], bevel: 0.012 });
  for (const y of [-2.2, -1.2, -0.25]) g.use('holz', WOOD).box(3.8, 0.13, 0.07, { at: [0, y, 0.07], bevel: 0 });
  g.use('lack', 'T').box(1.2, 0.5, 0.02, { at: [0, -1.85, 0.075], bevel: 0 });
  return { name: 'gate', mesh: g, at };
}

function workshop(): ModelSource {
  const m = new Mesh();
  earth(m, 7.7);
  const [w, d, z, h] = [6.9, 5.3, -0.95, 2.6];
  const front = z + d / 2;
  for (const s of SIDES) {
    tinWall(m, (s * w) / 2, 0.18, z, d, h, Math.PI / 2);
    tinWall(m, s * 2.75, 0.18, front, 1.35, h);
    for (let i = 0; i < 4; i++) m.use('holz', WOOD).rod([s * (w / 2 + 0.05), 0.18, z - d / 2 + 0.2 + i * 1.62], [s * (w / 2 + 0.05), h + 0.35, z - d / 2 + 0.2 + i * 1.62], 0.1, 7);
    m.use('holz', WOOD).box(0.26, h + 0.3, 0.26, { at: [s * 2.12, 0.18, front + 0.04], bevel: 0.03 });
  }
  tinWall(m, 0, 0.18, z - d / 2, w, h);
  // Krummes Satteldach, ein Feld mit Plane geflickt
  for (const s of SIDES) for (let i = 0; i < 7; i++) {
    const patch = s > 0 && i === 4;
    m.use(patch ? 'stoff' : 'blech', patch ? '#5b6a4a' : [TIN, '#93826c', RUST, '#7d705e'][(i * 3 + (s > 0 ? 1 : 0)) % 4]!).box(3.75, 0.06, 0.82, { at: [s * 1.78, h + 0.75 + (i % 2) * 0.03, z - d / 2 + 0.38 + i * 0.78], rot: [0, 0, -s * 0.26], bevel: 0 });
  }
  m.use('holz', WOOD).rod([0, h + 1.22, z - d / 2 - 0.2], [0, h + 1.22, front + 0.35], 0.09, 7).box(4.5, 0.24, 0.24, { at: [0, h + 0.05, front + 0.05], bevel: 0.03 });
  for (let i = 0; i < 5; i++) m.use('blech', i % 2 ? RUST : TIN).box(1.3, 0.9 - Math.abs(i - 2) * 0.32, 0.05, { at: [-2.6 + i * 1.3, h + 0.22, front + 0.02], bevel: 0 });
  m.use('gummi', '#1d1b18').cylinder(0.36, 0.36, 0.2, 14, { at: [0, h + 0.55, front + 0.05], rot: FORWARD });
  // Innen: Rahmen auf Böcken, Flaschenzug
  m.use('erde', '#5a4530').box(w - 0.3, 0.03, d - 0.2, { at: [0, 0.18, z], bevel: 0 });
  m.use('metall', RUST).box(1.7, 0.5, 2.3, { at: [0.1, 0.55, -1.6], bevel: 0.07 });
  m.use('licht', '#ffb45e', 1, 1).box(0.2, 0.1, 0.2, { at: [0, 2.3, 0.6], bevel: 0 }).set({ glow: 0 });
  m.use('metall', DARK).rod([0, 2.5, -1.2], [0, 1.4, -1.2], 0.03, 5);
  // Schrottberg, Reifenstapel, Esse
  for (let i = 0; i < 16; i++) m.use('metall', [RUST, '#5b5147', TIN][i % 3]!).box(0.3 + (i % 4) * 0.13, 0.08 + (i % 3) * 0.05, 0.25 + (i % 5) * 0.08, { at: [-3.0 + Math.sin(i * 2.4) * 0.45, 0.2 + (i % 5) * 0.11, 2.75 + Math.cos(i * 2.4) * 0.5], rot: [Math.sin(i) * 0.6, i * 1.7, Math.cos(i * 1.3) * 0.6], bevel: 0 });
  for (let i = 0; i < 4; i++) m.use('gummi', '#1d1b18').cylinder(0.34, 0.34, 0.2, 14, { at: [3.25, 0.18 + i * 0.2, 2.5], bevel: 0.05 });
  m.use('beton', MUD_DARK).cylinder(0.42, 0.28, 3.6, 13, { at: [2.9, 2.6, -3.1], bevel: 0.04 });
  barrel(m, 3.3, 3.3, '#8f3d2c');
  brazier(m, 2.6, 3.3);
  flag(m, 3.5, 1.95, 0.18, 4.6);
  const door: P3 = [0, 2.6, front - 0.12];
  return grf('fabrik', [{ name: 'body', mesh: m }, patchDoor(door)], { place: { gate: door }, alone: ['gate'], soot: [{ part: 'body', at: [2.9, 6.0, -3.1], radius: 0.8, strength: 0.9 }] });
}

/** Turm aus Balken mit Sandsäcken, oben schwenkt eine Lafette mit zwei Werfern. */
function rocketNest(): ModelSource {
  const m = new Mesh();
  earth(m, 3.7);
  for (const a of SIDES) for (const b of SIDES) {
    m.use('holz', WOOD).rod([a * 1.25, 0.18, b * 1.25], [a * 0.95, 3.0, b * 0.95], 0.13, 7);
    m.rod([a * 1.2, 0.5, b * 1.2], [-a * 1.0, 2.5, b * 1.0], 0.05, 5);
  }
  for (const y of [1.1, 2.0]) for (const s of SIDES) m.use('holz', PLANK).box(2.4 - y * 0.18, 0.14, 0.09, { at: [0, y, s * (1.24 - y * 0.08)], bevel: 0 }).box(0.09, 0.14, 2.4 - y * 0.18, { at: [s * (1.24 - y * 0.08), y, 0], bevel: 0 });
  for (let i = 0; i < 8; i++) m.use('holz', PLANK, 0.88 + (i % 3) * 0.1).box(0.34, 0.1, 2.75, { at: [-1.2 + i * 0.343, 2.62, 0], bevel: 0 });
  // Brustwehr aus Sandsäcken rund um die Plattform
  for (let r = 0; r < 2; r++) for (let k = 0; k < 18; k++) {
    const a = ((k + r * 0.5) / 18) * Math.PI * 2;
    m.use('stoff', '#a58a5c', 0.86 + ((k * 7) % 5) * 0.06).box(0.46, 0.19, 0.27, { at: [Math.sin(a) * 1.27, 2.72 + r * 0.17, Math.cos(a) * 1.27], rot: [0, a, 0], bevel: 0.08 });
  }
  for (let i = 0; i < 7; i++) m.use('holz', WOOD).rod([-0.3, 0.35 + i * 0.36, 1.32 - i * 0.045], [0.3, 0.35 + i * 0.36, 1.32 - i * 0.045], 0.03, 5);
  m.rod([-0.32, 0.18, 1.36], [-0.32, 2.75, 1.02], 0.04, 5).rod([0.32, 0.18, 1.36], [0.32, 2.75, 1.02], 0.04, 5);
  for (let i = 0; i < 4; i++) m.use('lack', '#6c6a4c').cylinder(0.07, 0.07, 1.1, 8, { at: [-1.5 + (i % 2) * 0.16, 0.28 + (i >> 1) * 0.15, -0.6], rot: FORWARD });
  crate(m, 1.5, 0.18, -1.4, 0.4, 0.3, PLANK);
  sandbags(m, -1.65, 1.62, -0.7, 1.62);
  const top = new Mesh();
  top.use('metall', RUST).cylinder(0.5, 0.34, 0.1, 14, { at: [0, -0.28, 0] }).cylinder(0.12, 0.1, 0.95, 9, { at: [0, -0.2, 0] });
  top.use('metall', '#4b4238').box(1.3, 0.12, 0.2, { at: [0, 0.55, 0], bevel: 0.02 });
  // Schützenschild aus Schrottblech
  for (const s of SIDES) top.use('blech', s > 0 ? TIN : RUST).box(0.62, 0.72, 0.05, { at: [s * 0.36, 0.08, 0.5], rot: [-0.16, s * 0.22, 0], bevel: 0.012 });
  top.use('blech', '#6f6757').box(0.3, 0.3, 0.05, { at: [0, 0.1, 0.55], rot: [-0.16, 0, 0], bevel: 0 });
  top.use('stoff', 'T').box(0.5, 0.42, 0.02, { at: [0.72, -0.05, 0.1], rot: [0, 1.4, 0], bevel: 0 });
  const at: P3 = [0, 3.1, 0];
  const tube = (s: 1 | -1): Mesh => {
    const g = new Mesh();
    const x = s * 0.6;
    g.use('lack', '#5f5a3e').cylinder(0.1, 0.1, 1.9, 12, { at: [x, 0, -0.95], rot: FORWARD });
    g.use('metall', DARK).cylinder(0.17, 0.11, 0.26, 12, { at: [x, 0, -1.2], rot: FORWARD }).cylinder(0.115, 0.115, 0.07, 12, { at: [x, 0, 0.88], rot: FORWARD }).box(0.05, 0.2, 0.07, { at: [x, -0.26, 0.05], bevel: 0.01 }).box(0.09, 0.1, 0.2, { at: [x + s * 0.12, 0.06, 0.1], bevel: 0.02 });
    g.use('lack', '#7d3b28').cylinder(0.13, 0.03, 0.34, 10, { at: [x, 0, 1.02], rot: FORWARD }).cylinder(0.05, 0.13, 0.1, 10, { at: [x, 0, 0.93], rot: FORWARD, bevel: 0 });
    return g;
  };
  const gunAt: P3 = [0, 0.68, 0.12];
  const world: P3 = [0, 3.78, 0.12];
  return grf('turm', [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }, { name: 'gun', mesh: tube(1), at: gunAt }, { name: 'gun2', mesh: tube(-1), at: gunAt }], {
    place: { top: at, gun: world, gun2: world }, alone: ['gun', 'gun2'], soot: SIDES.map((s) => ({ part: s > 0 ? 'gun' : 'gun2', at: [s * 0.6, 3.78, -1.1] as P3, radius: 0.5, strength: 0.9 })),
  });
}

/** Bastelwerkstatt: Lehmhaus mit Glaskolben, Drohne auf dem Tisch und selbst gebauter Schüssel. */
function tinkerers(): ModelSource {
  const m = new Mesh();
  earth(m, 5.7);
  mudHouse(m, -0.9, -0.9, 3.6, 3.2, 1.85, { door: true, windows: 2 });
  mudHouse(m, 1.6, -1.6, 1.7, 1.7, 3.0);
  m.use('holz', WOOD).box(0.6, 0.3, 0.6, { at: [1.6, 3.4, -1.6], bevel: 0.03 });
  // Dachterrasse unter Tuch
  for (const a of SIDES) for (const b of SIDES) m.use('holz', WOOD).rod([-0.9 + a * 1.3, 2.1, -0.9 + b * 1.1], [-0.9 + a * 1.3, b > 0 ? 3.2 : 3.6, -0.9 + b * 1.1], 0.045, 5);
  for (let i = 0; i < 6; i++) m.use('stoff', i % 2 ? 'T' : '#d8c69a').box(0.47, 0.03, 2.4, { at: [-2.07 + i * 0.47, 3.4, -0.9], rot: [0.18, 0, 0], bevel: 0 });
  // Werkbank im Hof mit Drohne und Fässern
  m.use('holz', PLANK).box(1.9, 0.08, 0.8, { at: [1.35, 0.78, 1.35], bevel: 0 });
  for (const x of [0.5, 2.2]) for (const z of [1.05, 1.65]) m.rod([x, 0.18, z], [x, 0.78, z], 0.045, 5);
  m.use('lack', '#7d7a68').box(0.18, 0.14, 1.1, { at: [1.6, 0.92, 1.35], rot: [0, 1.2, 0], bevel: 0.04 }).box(1.5, 0.04, 0.3, { at: [1.6, 0.98, 1.35], rot: [0, 1.2, 0], bevel: 0 });
  for (let i = 0; i < 4; i++) m.use('glas', ['#7fae2c', '#c49a2e', '#7fae2c', '#5b8a5a'][i]!, 1, 0.5).lathe([[0.02, 0], [0.09, 0.03], [0.1, 0.12], [0.03, 0.2], [0.03, 0.28]], 10, { at: [0.6 + i * 0.17, 0.86, 1.2 + (i % 2) * 0.2] }).set({ glow: 0 });
  barrel(m, -2.3, 1.7, '#c49a2e', 0.18);
  barrel(m, -1.9, 1.9, '#5f7a3a', 0.18);
  barrel(m, -2.35, 2.15, '#5f7a3a', 0.18);
  brazier(m, -0.2, 2.2);
  sandbags(m, 0.7, 2.62, 2.5, 2.62);
  flag(m, 2.5, 0.3, 0.18, 4.2);
  const top = new Mesh();
  top.use('metall', RUST).cylinder(0.09, 0.07, 0.8, 8, { at: [0, -0.2, 0] });
  dish(top, { at: [0, 0.75, 0.1], rot: [1.0, 0, 0], scale: 2.1 });
  top.use('metall', '#4b4238').rod([0, 0.62, 0.1], [0, 1.15, 0.95], 0.025, 4);
  const at: P3 = [1.6, 3.85, -1.6];
  return grf('labor', [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }], { place: { top: at }, alone: ['top'] });
}

/** Raketenversteck: Schacht im Hof, darüber ein halb zurückgezogenes Tarnnetz. */
function hideout(): ModelSource {
  const m = new Mesh();
  earth(m, 7.7);
  const [cx, cz] = [0.95, 0.35];
  m.use('erde', '#8f6a40').lathe([[3.0, 0], [2.6, 0.55], [2.1, 0.85], [1.8, 0.86], [1.7, 0.5]], 26, { at: [cx, 0.18, cz] });
  m.use('metall', '#0b0a08').cylinder(1.72, 1.72, 0.03, 26, { at: [cx, 0.72, cz], bevel: 0 });
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    m.use('holz', WOOD, 0.85 + (k % 3) * 0.1).rod([cx + Math.sin(a) * 1.72, 0.3, cz + Math.cos(a) * 1.72], [cx + Math.sin(a) * 1.72, 1.2, cz + Math.cos(a) * 1.72], 0.1, 6);
  }
  // Rakete auf dem Startgestell
  m.use('lack', '#8d8468').cylinder(0.52, 0.52, 2.0, 18, { at: [cx, 0.75, cz], bevel: 0.02 });
  m.use('lack', '#6f8a2c').cylinder(0.53, 0.53, 0.26, 18, { at: [cx, 2.0, cz], bevel: 0 });
  m.use('lack', '#93432c').lathe([[0.52, 0], [0.46, 0.45], [0.27, 1.0], [0, 1.4]], 18, { at: [cx, 2.75, cz] });
  for (const s of SIDES) {
    m.use('metall', RUST).rod([cx + s * 0.95, 0.75, cz - 0.6], [cx + s * 0.95, 3.6, cz - 0.6], 0.07, 6);
    for (let i = 0; i < 6; i++) m.rod([cx - 0.95, 1.0 + i * 0.45, cz - 0.6], [cx + 0.95, 1.0 + i * 0.45, cz - 0.6], 0.03, 5);
  }
  camoNet(m, 2.3, 3.4, -1.6, 2.6, 3.0, NET);
  camoNet(m, -0.7, 3.2, 1.9, 2.2, 2.6, NET);
  // Leitstand im Lehmturm, Lager
  mudHouse(m, -2.35, -2.2, 1.9, 1.9, 3.55, { windows: 0 });
  mudHouse(m, -2.45, 0.7, 1.9, 2.9, 1.45, { door: true, windows: 0 });
  for (let i = 0; i < 3; i++) m.use('lack', '#6f8a2c').cylinder(0.26, 0.26, 0.8, 12, { at: [-1.1 + i * 0.6, 0.18, -3.2], bevel: 0.03 });
  sandbags(m, -0.6, 3.55, 3.4, 3.55, 3);
  brazier(m, -1.2, 2.9);
  crate(m, 3.3, 0.18, 2.6, 0.5, 0.3, PLANK);
  flag(m, -3.5, 3.45, 0.18, 5.0);
  const top = new Mesh();
  top.use('metall', RUST).cylinder(0.12, 0.08, 1.0, 8, { at: [0, -0.3, 0] });
  dish(top, { at: [0, 0.95, 0.15], rot: [0.95, 0, 0], scale: 3 });
  top.use('metall', '#4b4238').rod([0, 0.8, 0.15], [0, 1.6, 1.3], 0.03, 4);
  const at: P3 = [-2.35, 4.2, -2.2];
  return grf('waffe', [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }], { place: { top: at }, alone: ['top'] });
}

/** Vierlingsflak auf einem runden Wall aus Sandsäcken und Reifen. */
function flakPit(): ModelSource {
  const m = new Mesh();
  earth(m, 3.7);
  m.use('erde', '#8f6a40').lathe([[1.8, 0], [1.5, 0.75], [1.15, 1.3], [0.95, 1.4], [0, 1.4]], 22, { at: [0, 0.18, 0] });
  for (let r = 0; r < 3; r++) for (let k = 0; k < 18; k++) {
    const a = ((k + r * 0.5) / 18) * Math.PI * 2;
    // Hinten bleibt der Zugang frei
    if (Math.abs(a - Math.PI) < 0.35) continue;
    m.use('stoff', '#a58a5c', 0.86 + ((k * 7 + r) % 5) * 0.06).box(0.48, 0.2, 0.28, { at: [Math.sin(a) * (1.32 - r * 0.02), 1.32 + r * 0.17, Math.cos(a) * (1.32 - r * 0.02)], rot: [0, a, 0], bevel: 0.085 });
  }
  for (const [x, z] of [[-1.45, -1.45], [1.5, -1.3]] as const) for (let i = 0; i < 2; i++) m.use('gummi', '#1d1b18').cylinder(0.34, 0.34, 0.2, 13, { at: [x, 0.18 + i * 0.2, z], bevel: 0.05 });
  m.use('metall', RUST).cylinder(0.8, 0.74, 0.32, 18, { at: [0, 1.56, 0] });
  crate(m, 1.5, 0.18, 1.45, 0.4, 0.2, PLANK);
  const top = new Mesh();
  top.use('metall', '#4b4238').cylinder(0.72, 0.66, 0.12, 18, { at: [0, -0.02, 0] });
  for (const s of SIDES) top.use('lack', '#6b6a48').box(0.1, 1.25, 0.6, { at: [s * 0.42, 0.1, 0], top: [1, 0.6], bevel: 0.02 });
  top.use('leder', '#4a3322').box(0.4, 0.1, 0.36, { at: [0, 0.6, -0.75], bevel: 0.03 }).box(0.4, 0.45, 0.08, { at: [0, 0.66, -0.96], rot: [0.15, 0, 0], bevel: 0.03 });
  top.use('metall', RUST).rod([0, 0.1, -0.35], [0, 0.62, -0.75], 0.05, 6);
  for (const s of SIDES) top.use('blech', s > 0 ? TIN : '#6f6757').box(0.62, 0.85, 0.05, { at: [s * 0.85, 0.7, 0.42], rot: [-0.15, s * 0.3, 0], bevel: 0.012 });
  const guns = new Mesh();
  guns.use('metall', DARK).rod([-0.42, 0, 0], [0.42, 0, 0], 0.07, 8);
  for (const x of [-0.5, 0.5]) for (const y of [-0.16, 0.18]) {
    guns.use('lack', '#5f5a3e').box(0.15, 0.2, 0.75, { at: [x, y - 0.1, -0.25], bevel: 0.03 });
    guns.use('metall', DARK).cylinder(0.045, 0.036, 1.5, 9, { at: [x, y, 0.45], rot: FORWARD }).lathe([[0.036, 0], [0.085, 0.24], [0.06, 0.24]], 9, { at: [x, y, 1.9], rot: FORWARD });
    guns.use('metall', RUST).cylinder(0.17, 0.17, 0.12, 12, { at: [x + (x > 0 ? 0.08 : -0.2), y + 0.05, -0.1], rot: [0, 0, -Math.PI / 2] });
  }
  guns.use('metall', RUST).rod([0, 0.05, 0], [0, 0.4, 0.15], 0.025, 5).lathe([[0.16, 0], [0.18, 0], [0.18, 0.02], [0.16, 0.02]], 14, { at: [0, 0.5, 0.15], rot: FORWARD });
  const at: P3 = [0, 1.9, 0];
  return grf('luftabwehr', [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }, { name: 'gun', mesh: guns, at: [0, 1.4, -0.03] }], { place: { top: at, gun: [0, 3.3, -0.03] }, alone: ['gun'], soot: [{ part: 'gun', at: [0, 3.3, 2.0], radius: 0.6, strength: 0.8 }] });
}

const airstrip = (): ModelSource => airbase('grf', {
  pad: '#a5845a', asphalt: '#7d6344', wall: '#8d7a58', roof: '#7f7048', trim: WOOD, light: '#ffb45e', line: '#d8c69a', tower: 'eckig', livery: GRF_LIVERY,
  arch: Array.from({ length: 7 }, (_, i): P2 => [-Math.cos((i / 6) * Math.PI), Math.sin((i / 6) * Math.PI) ** 0.9 * 2.8]),
});

/* ---------- Fahrzeuge ---------- */

const CAGE = '#59402e';

/** Vorhandenes Fahrzeug in den Farben der GRF, mit angeschweißten Extras. */
function weld(source: ModelSource, name: string, draw: (hull: Mesh, turret: Mesh | null) => void): ModelSource {
  const part = (n: string): Mesh | null => source.parts.find((p) => p.name === n)?.mesh ?? null;
  draw(part('hull')!, part('turret'));
  return { ...source, name: `grf-${name}`, surface: { ...source.surface, livery: GRF_LIVERY, dustAmount: 1.1 } };
}

/** Gitterkäfig gegen Raketen an beiden Seiten. */
function cage(m: Mesh, x: number, y: number, z0: number, z1: number, h: number): void {
  for (const s of SIDES) {
    for (const dy of [0, h]) m.use('metall', CAGE).rod([s * x, y + dy, z0], [s * x, y + dy, z1], 0.025, 5);
    const n = Math.round((z1 - z0) / 0.2);
    for (let i = 0; i <= n; i++) m.rod([s * x, y, z0 + ((z1 - z0) * i) / n], [s * x, y + h, z0 + ((z1 - z0) * i) / n], 0.015, 4);
  }
}

/** Gepäck: Kanister, Decken, Kisten. */
function luggage(m: Mesh, x: number, y: number, z: number, w: number): void {
  m.use('stoff', '#7b4a38').cylinder(0.13, 0.13, w, 9, { at: [x - w / 2, y + 0.13, z], rot: [0, 0, -Math.PI / 2] });
  m.use('lack', '#5a5f45').box(0.16, 0.34, 0.26, { at: [x - w * 0.3, y, z - 0.3], bevel: 0.03 });
  m.use('lack', '#8f3d2c').box(0.16, 0.34, 0.26, { at: [x - w * 0.12, y, z - 0.3], bevel: 0.03 });
  m.use('holz', PLANK).box(0.42, 0.26, 0.3, { at: [x + w * 0.22, y, z - 0.3], bevel: 0.02 });
}

const patch = (m: Mesh, x: number, y: number, z: number, h: number, d: number, i: number): void => {
  for (const s of SIDES) m.use('blech', [TIN, RUST, '#6f6757', '#93826c'][(i + (s > 0 ? 2 : 0)) % 4]!).box(0.05, h, d, { at: [s * x, y, z], rot: [0, 0, s * 0.04 * ((i % 3) - 1)], bevel: 0.01 });
};

function technical(): ModelSource {
  const m = new Mesh();
  const gear = new Mesh();
  for (const s of SIDES) for (const z of [-1.35, 1.4]) wheel(gear, s, 0.92, 0.46, z, 0.46, 0.3);
  for (const z of [-1.35, 1.4]) gear.use('metall', DARK).rod([-0.9, 0.46, z], [0.9, 0.46, z], 0.055, 6);
  m.use('metall', DARK).box(1.0, 0.18, 4.1, { at: [0, 0.46, 0], bevel: 0.03 });
  // Pick-up: Haube, Kabine, Pritsche mit offener Klappe
  m.use('lack', '#b3a27a').loft(rect(0, 1.55, 1.72, 1.2), 0.62, rect(0, 1.5, 1.6, 1.15), 1.14, { bevel: 0.07 });
  m.loft(rect(0, 0.3, 1.78, 1.45), 0.62, rect(0, 0.3, 1.7, 1.4), 1.18, { bevel: 0.05 }).loft(rect(0, 0.32, 1.68, 1.3), 1.16, rect(0, 0.2, 1.36, 0.85), 1.78, { bevel: 0.06 });
  m.use('glas', GLASS).box(1.36, 0.46, 0.04, { at: [0, 1.22, 0.86], rot: [-0.42, 0, 0], bevel: 0 });
  for (const s of SIDES) {
    m.use('glas', GLASS).box(0.04, 0.38, 0.8, { at: [s * 0.79, 1.24, 0.26], rot: [0, 0, s * 0.22], bevel: 0 });
    m.use('lack', '#b3a27a', 0.95).box(0.07, 0.5, 1.75, { at: [s * 0.86, 0.72, -1.32], bevel: 0.02 });
    m.use('lack', '#8d7f5e').box(0.24, 0.06, 0.92, { at: [s * 0.9, 0.96, 1.4], bevel: 0.03 }).box(0.24, 0.06, 0.92, { at: [s * 0.9, 0.96, -1.35], bevel: 0.03 });
    m.use('metall', DARK).rod([s * 0.8, 1.25, 0.85], [s * 1.02, 1.3, 0.9], 0.014, 4).box(0.05, 0.18, 0.12, { at: [s * 1.03, 1.22, 0.9], bevel: 0 });
    lamp(m, s * 0.62, 0.78, 2.14);
    lamp(m, s * 0.74, 0.74, -2.24, true);
  }
  m.use('lack', '#8d7f5e').box(1.7, 0.06, 1.8, { at: [0, 0.68, -1.32], bevel: 0 }).box(1.6, 0.42, 0.06, { at: [0, 0.5, -2.32], rot: [1.25, 0, 0], bevel: 0.01 });
  // Rammbügel, Dachlampen, Panzerblech an den Türen, Gepäck
  m.use('metall', CAGE).rod([-0.8, 0.55, 2.24], [0.8, 0.55, 2.24], 0.05, 6).rod([-0.8, 0.95, 2.24], [0.8, 0.95, 2.24], 0.045, 6);
  for (const x of [-0.5, 0, 0.5]) m.rod([x, 0.5, 2.24], [x, 1.0, 2.22], 0.035, 5);
  for (const x of [-0.45, -0.15, 0.15, 0.45]) m.use('licht', '#fff0c8', 1, 0.9).cylinder(0.09, 0.09, 0.05, 10, { at: [x, 1.9, 0.5], rot: FORWARD, bevel: 0 }).set({ glow: 0 });
  m.use('metall', CAGE).rod([-0.65, 1.8, 0.45], [0.65, 1.8, 0.45], 0.03, 5);
  patch(m, 0.93, 0.64, 0.28, 0.56, 0.95, 1);
  luggage(m, 0, 0.74, -0.72, 1.2);
  m.use('stoff', 'T').box(1.3, 0.02, 0.8, { at: [0, 1.17, 1.55], rot: [0.03, 0, 0], bevel: 0 });
  m.use('gummi', '#1b1a18').cylinder(0.36, 0.36, 0.2, 14, { at: [0.45, 0.74, -2.02] });

  // Werferblock auf Drehkranz, Schütze dahinter
  const turret = new Mesh();
  turret.use('metall', RUST).cylinder(0.32, 0.26, 0.1, 14, { at: [0, 0, 0] }).cylinder(0.09, 0.08, 0.75, 8, { at: [0, 0.05, 0] });
  turret.use('metall', CAGE).box(0.9, 0.1, 0.14, { at: [0, 0.76, 0], bevel: 0.01 });
  for (let i = 0; i < 6; i++) {
    const [x, y] = [((i % 3) - 1) * 0.29, 0.98 + (i > 2 ? 0.3 : 0)];
    turret.use('lack', i % 2 ? '#5f5a3e' : '#77705a').cylinder(0.12, 0.12, 1.55, 11, { at: [x, y, -0.65], rot: FORWARD, bevel: 0.008 });
    turret.use('metall', '#0d0c0a').cylinder(0.095, 0.095, 0.012, 10, { at: [x, y, 0.905], rot: FORWARD, bevel: 0 });
    turret.use('lack', '#93432c').cylinder(0.08, 0.015, 0.13, 9, { at: [x, y, 0.9], rot: FORWARD, bevel: 0 });
  }
  for (const z of [-0.4, 0.5]) turret.use('metall', RUST).box(0.96, 0.7, 0.06, { at: [0, 0.8, z], bevel: 0 });
  turret.use('blech', TIN).box(0.5, 0.6, 0.04, { at: [0.72, 0.6, 0.2], rot: [0, -0.35, 0], bevel: 0 });
  const at: P3 = [0, 0.74, -1.3];
  return {
    name: 'grf-technical', parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: turret, at }, { name: 'gear', mesh: gear }],
    surface: vehicleSurface({
      livery: GRF_LIVERY, dustAmount: 1.2, dustHeight: 1.1, place: { turret: at }, noBottom: ['hull'],
      soot: [{ part: 'turret', at: [0, 1.85, -2.0], radius: 0.6, strength: 0.8 }],
      decals: [number('hull', 1, [0.9, 1.0, -1.4], '9'), number('hull', -1, [-0.9, 1.0, -1.4], '9')] as Decal[],
    }),
  };
}

/** Sprengwagen: kleiner Laster ohne Fahrer. Fenster verblecht, Fässer auf der Pritsche, Kameramast und Antennen für die Fernsteuerung. */
function bombTruck(): ModelSource {
  const m = new Mesh();
  const gear = new Mesh();
  for (const s of SIDES) for (const z of [-1.3, 1.3]) wheel(gear, s, 0.88, 0.44, z, 0.44, 0.28);
  for (const z of [-1.3, 1.3]) gear.use('metall', DARK).rod([-0.86, 0.44, z], [0.86, 0.44, z], 0.055, 6);
  m.use('metall', DARK).box(1.0, 0.18, 4.0, { at: [0, 0.44, 0], bevel: 0.03 });
  m.use('lack', '#8a6f4a').loft(rect(0, 1.45, 1.62, 1.1), 0.6, rect(0, 1.38, 1.5, 1.0), 1.12, { bevel: 0.08 });
  m.loft(rect(0, 0.4, 1.68, 1.15), 0.6, rect(0, 0.36, 1.46, 0.95), 1.72, { bevel: 0.07 });
  // Verblechte Scheiben mit Sehschlitz für die Kamera
  m.use('blech', TIN).box(1.36, 0.5, 0.05, { at: [0, 1.12, 0.9], rot: [-0.12, 0, 0], bevel: 0.01 });
  for (const s of SIDES) {
    m.use('blech', '#7c5a3c').box(0.05, 0.5, 0.8, { at: [s * 0.8, 1.08, 0.38], rot: [0, 0, s * 0.09], bevel: 0.01 });
    m.use('lack', '#6f5a3c').box(0.24, 0.06, 0.9, { at: [s * 0.86, 0.94, 1.3], bevel: 0.03 }).box(0.24, 0.06, 0.9, { at: [s * 0.86, 0.94, -1.3], bevel: 0.03 });
    m.use('holz', '#7a5c38').box(0.06, 0.4, 2.0, { at: [s * 0.84, 0.72, -1.2], bevel: 0.01 });
    lamp(m, s * 0.58, 0.76, 2.02);
    m.use('metall', RUST).rod([s * 0.7, 0.5, 2.12], [s * 0.7, 1.0, 2.08], 0.04, 6);
  }
  m.use('metall', RUST).rod([-0.8, 0.62, 2.14], [0.8, 0.62, 2.14], 0.055, 7).rod([-0.75, 0.95, 2.1], [0.75, 0.95, 2.1], 0.045, 6);
  m.use('holz', '#6b5232').box(1.7, 0.07, 2.05, { at: [0, 0.66, -1.2], bevel: 0.01 });
  // Ladung: rote Fässer, Kisten, Kabel und Spanngurte
  for (let i = 0; i < 6; i++) {
    const [x, z] = [((i % 3) - 1) * 0.5, -0.65 - Math.floor(i / 3) * 0.55];
    m.use('lack', i % 2 ? '#a8321f' : '#8c2a1c').cylinder(0.24, 0.24, 0.72, 16, { at: [x, 0.73, z], bevel: 0.03 });
    for (const y of [0.92, 1.2]) m.use('metall', '#5b2016').cylinder(0.25, 0.25, 0.035, 16, { at: [x, y, z], bevel: 0 });
    m.use('metall', DARK).rod([x, 1.45, z], [x * 0.4, 1.56, z - 0.1], 0.018, 4);
  }
  m.use('holz', '#8b7550').box(1.3, 0.44, 0.46, { at: [0, 0.73, -1.82], bevel: 0.02 });
  for (const x of [-0.4, 0, 0.4]) m.use('lack', '#d8b23a').box(0.16, 0.17, 0.02, { at: [x, 0.86, -2.06], bevel: 0 });
  for (const z of [-0.65, -1.2]) m.use('stoff', '#3b3a30').box(1.66, 0.03, 0.09, { at: [0, 1.46, z], bevel: 0 });
  m.use('stoff', 'T').box(1.1, 0.02, 0.7, { at: [0, 1.14, 1.42], rot: [0.03, 0, 0], bevel: 0 });
  m.use('licht', '#ff3a26', 1, 1.2).cylinder(0.07, 0.07, 0.08, 10, { at: [0.45, 1.72, 0.2], bevel: 0 }).set({ glow: 0 });
  for (const [x, h] of [[-0.55, 1.5], [-0.35, 1.0]] as const) m.use('metall', DARK).rod([x, 1.7, 0.05], [x - 0.08, 1.7 + h, -0.1], 0.013, 4);
  // Kamerakopf sucht das Ziel
  const eye = new Mesh();
  eye.use('metall', DARK).cylinder(0.05, 0.04, 0.34, 8).box(0.34, 0.2, 0.26, { at: [0, 0.34, 0], bevel: 0.03 });
  eye.use('glas', '#2f7f9c', 1, 0.3).cylinder(0.07, 0.07, 0.03, 12, { at: [-0.07, 0.44, 0.13], rot: FORWARD, bevel: 0 }).cylinder(0.04, 0.04, 0.03, 10, { at: [0.09, 0.44, 0.13], rot: FORWARD, bevel: 0 }).set({ glow: 0 });
  const at: P3 = [0, 1.7, 0.45];
  return {
    name: 'grf-sprengwagen', parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: eye, at }, { name: 'gear', mesh: gear }],
    surface: vehicleSurface({ resolution: 768, livery: GRF_LIVERY, dustAmount: 1.2, dustHeight: 1.1, place: { turret: at }, noBottom: ['hull'], alone: ['gear'], decals: [] }),
  };
}

export const GRF_STYLE: Style = { look: 'grf', wall: MUD, stone: MUD_DARK, roof: TIN, trim: '#93432c', gun: '#6b6a48', livery: GRF_LIVERY };

export const GRF_SOURCES: Record<string, () => ModelSource> = {
  'grf-hq': camp, 'grf-raffinerie': smelter, 'grf-kaserne': trainingCamp, 'grf-fabrik': workshop, 'grf-turm': rocketNest, 'grf-labor': tinkerers,
  'grf-waffe': hideout, 'grf-luftabwehr': flakPit, 'grf-flugfeld': airstrip, 'grf-technical': technical, 'grf-sprengwagen': bombTruck,
  'grf-bulldozer': () => weld(bulldozer(), 'bulldozer', (m) => cage(m, 0.95, 1.5, -1.2, 0.2, 0.7)),
  'grf-sammler': () => weld(harvester(), 'sammler', (m) => { cage(m, 1.5, 1.45, -2.5, 0.5, 0.95); luggage(m, 0, 2.68, 0.95, 1.6); }),
  'grf-bulle': () => weld(tank(), 'bulle', (m, t) => { cage(m, 1.86, 0.75, -2.1, 1.7, 0.7); patch(m, 1.72, 0.95, 0.9, 0.4, 0.9, 0); if (t) luggage(t, 0, 0.55, -1.35, 1.4); }),
  'grf-koloss': () => weld(heavyTank(), 'koloss', (m, t) => { cage(m, 2.22, 0.95, -2.7, 2.2, 0.85); if (t) luggage(t, 0, 0.8, -1.8, 1.8); }),
  'grf-fuchs': () => weld(scoutCar(), 'fuchs', (m) => { patch(m, 1.03, 0.7, 0.05, 0.55, 0.8, 2); patch(m, 1.03, 0.7, -0.75, 0.5, 0.7, 1); luggage(m, 0, 1.6, -1.45, 1.3); m.use('stoff', 'T').box(1.1, 0.02, 0.9, { at: [0, 1.4, 1.2], rot: [0.13, 0, 0], bevel: 0 }); }),
  'grf-haubitze': () => weld(howitzer(), 'haubitze', (m) => { cage(m, 1.86, 0.75, -2.1, 1.7, 0.6); luggage(m, 0, 1.45, 2.0, 1.4); }),
  'grf-hagel': () => weld(rocketLauncher(), 'hagel', (m) => { patch(m, 1.42, 1.0, 1.95, 0.75, 1.2, 1); cage(m, 1.62, 1.35, -2.8, 0.2, 0.5); }),
  'grf-stachel': () => weld(flakTank(), 'stachel', (m) => { cage(m, 1.86, 0.75, -2.1, 1.7, 0.6); patch(m, 1.72, 0.95, -0.9, 0.4, 0.9, 3); }),
  'grf-falke': () => weld(helicopter(), 'falke', (m) => patch(m, 0.6, 0.25, 0.6, 0.45, 0.7, 1)),
  'grf-adler': () => weld(gunship(), 'adler', (m) => patch(m, 0.78, 0.2, 0.4, 0.45, 0.9, 2)),
  'grf-sperber': () => weld(interceptor(), 'sperber', () => undefined),
  'grf-habicht': () => weld(strikeJet(), 'habicht', () => undefined),
  ...lateSources(GRF_STYLE),
};


