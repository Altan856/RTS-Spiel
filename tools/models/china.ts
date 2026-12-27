/**
 * Gebäude Chinas: massiver heller Beton, grüne Walmdächer mit geschwungenen Ecken, rote Pfeiler, goldene Kanten.
 * Lagen von Toren, Drehkränzen und Mündungen stimmen mit den übrigen Ländern überein, damit das Spiel nichts umrechnen muss.
 */
import { airbase } from './airbase.ts';
import { barrel, cooler, crate, dish, flag, floodlight, ladder, pipe, radarBar, rollerDoor, sandbags, slab, warningStripes } from './buildings.ts';
import type { Part } from './glb.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import { staged } from './staging.ts';
import type { Decal, Livery, SurfaceSpec } from './surface.ts';

const WALL = '#bdb8a8';
const STONE = '#8d897c';
const ROOF = '#3d5c48';
const RED = '#8c2a20';
const GOLD = '#b3903c';
const DARK = '#26292a';
const STEEL = '#666c6e';
const WARM = '#ffcb82';
const SIDES = [-1, 1] as const;
const FORWARD = [Math.PI / 2, 0, 0] as const;

export const CHINA_LIVERY: Livery = { camo: ['#5f6f3d', '#37452a', '#8f8f5a'], building: WALL };

const surface = (o: Partial<SurfaceSpec> = {}): SurfaceSpec => ({
  resolution: 1024, style: 'gebaeude', dustHeight: 0.9, dustAmount: 0.6, reach: 0.95, noBottom: ['body'], livery: CHINA_LIVERY, ...o,
});
const china = (type: string, parts: Part[], o: Partial<SurfaceSpec>): ModelSource => staged({ name: `china-${type}`, parts, surface: surface(o) }, type, 'china');
const band = (part: string, at: P3, size: [number, number]): Decal => ({ part, at, normal: [0, 0, 1], up: [0, 1, 0], size, shape: 'streifen', color: 'team' });
const roofMark = (part: string, at: P3, size: [number, number]): Decal => ({ part, at, normal: [0, 1, 0], up: [0, 0, 1], size, shape: 'streifen', color: 'team' });

const rect = (x: number, z: number, w: number, d: number): P2[] => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];

/** Walmdach mit Überstand, Ziegelrippen, First und hochgezogenen Ecken. */
function hipRoof(m: Mesh, x: number, y: number, z: number, w: number, d: number, h: number, over = 0.32): void {
  const [ow, od] = [w + over * 2, d + over * 2];
  const long = w >= d;
  const [rw, rd] = long ? [Math.max(0.3, w - d * 0.75), 0.16] : [0.16, Math.max(0.3, d - w * 0.75)];
  m.use('holz', RED).loft(rect(x, z, w + 0.1, d + 0.1), y - 0.12, rect(x, z, ow - 0.1, od - 0.1), y + 0.02, { bevel: 0.01 });
  // Zweistufig, damit der Schwung nach außen flacher wird
  m.use('blech', ROOF).loft(rect(x, z, ow, od), y + 0.02, rect(x, z, ow * 0.8, od * 0.74), y + h * 0.3, { bevel: 0.01 });
  m.loft(rect(x, z, ow * 0.8, od * 0.74), y + h * 0.3, rect(x, z, rw, rd), y + h, { bevel: 0.01 });
  m.use('blech', ROOF, 0.78);
  const n = Math.round(ow / 0.34);
  for (let i = 0; i < n; i++) {
    const px = -ow / 2 + (i + 0.5) * (ow / n);
    const inner = Math.max(-ow * 0.4, Math.min(ow * 0.4, px));
    for (const s of SIDES) m.rod([x + px, y + 0.05, z + (s * od) / 2], [x + inner, y + h * 0.31, z + s * od * 0.37], 0.022, 4);
  }
  m.use('lack', GOLD).box(long ? rw + 0.25 : 0.18, 0.13, long ? 0.18 : rd + 0.25, { at: [x, y + h - 0.02, z], bevel: 0.03 });
  for (const sx of SIDES) for (const sz of SIDES) {
    m.use('lack', GOLD).rod([x + sx * ow * 0.4, y + h * 0.31, z + sz * od * 0.37], [x + (sx * ow) / 2, y + 0.07, z + (sz * od) / 2], 0.04, 5);
    m.rod([x + (sx * ow) / 2, y + 0.07, z + (sz * od) / 2], [x + sx * (ow / 2 + 0.14), y + 0.24, z + sz * (od / 2 + 0.14)], 0.045, 5);
  }
}

/** Wandblock auf Steinsockel mit roten Pfeilern und Gesims. */
function block(m: Mesh, x: number, z: number, w: number, d: number, h: number, y = 0.2, pillars = true): void {
  m.use('beton', STONE).box(w + 0.2, 0.36, d + 0.2, { at: [x, y, z], bevel: 0.04 });
  m.use('beton', WALL).box(w, h, d, { at: [x, y, z], bevel: 0.05 });
  m.use('beton', STONE, 1.1).box(w + 0.16, 0.12, d + 0.16, { at: [x, y + h - 0.02, z], bevel: 0.03 });
  if (!pillars) return;
  const n = Math.max(1, Math.round(w / 1.15));
  for (let i = 0; i <= n; i++) for (const s of SIDES) m.use('lack', RED).box(0.15, h - 0.4, 0.1, { at: [x - w / 2 + 0.1 + (i * (w - 0.2)) / n, y + 0.36, z + s * (d / 2 + 0.03)], bevel: 0.015 });
  const k = Math.max(1, Math.round(d / 1.3));
  for (let i = 1; i < k; i++) for (const s of SIDES) m.use('lack', RED).box(0.1, h - 0.4, 0.15, { at: [x + s * (w / 2 + 0.03), y + 0.36, z - d / 2 + (i * d) / k], bevel: 0.015 });
}

/** Fenster mit warmem Licht und Sprossen. */
function window(m: Mesh, x: number, y: number, z: number, w: number, h: number, turn = 0): void {
  const rot: P3 = [0, turn, 0];
  const out = (d: number, side = 0): P3 => [x + Math.sin(turn) * d + Math.cos(turn) * side, y, z + Math.cos(turn) * d - Math.sin(turn) * side];
  m.use('metall', DARK).box(w + 0.1, h + 0.1, 0.06, { at: [out(0)[0], y - 0.05, out(0)[2]], rot, bevel: 0.015 });
  m.use('licht', WARM, 1, 0.6).box(w, h, 0.03, { at: out(0.03), rot, bevel: 0 }).set({ glow: 0 });
  const n = Math.max(2, Math.round(w / 0.3));
  for (let i = 1; i < n; i++) m.use('metall', DARK).box(0.03, h, 0.02, { at: out(0.05, -w / 2 + (i * w) / n), rot, bevel: 0 });
}

function doorway(m: Mesh, x: number, z: number, w: number, h: number): void {
  m.use('beton', STONE).box(w + 0.5, h + 0.3, 0.22, { at: [x, 0.2, z], bevel: 0.04 });
  for (const s of SIDES) {
    m.use('metall', '#4a3a33').box(w / 2 - 0.02, h, 0.08, { at: [x + (s * w) / 4, 0.2, z + 0.1], bevel: 0.015 });
    m.use('lack', GOLD).box(0.05, 0.22, 0.04, { at: [x + s * 0.08, 0.2 + h * 0.45, z + 0.16], bevel: 0 });
    m.use('lack', RED).cylinder(0.1, 0.09, h + 0.3, 12, { at: [x + s * (w / 2 + 0.34), 0.2, z + 0.42] });
  }
  hipRoof(m, x, h + 0.56, z + 0.3, w + 0.8, 0.5, 0.36, 0.16);
}

const lamps = (m: Mesh, points: [number, number][]): void => {
  m.set({ late: true });
  for (const [x, z] of points) {
    m.use('metall', DARK).cylinder(0.05, 0.035, 0.95, 7, { at: [x, 0.2, z] });
    m.use('licht', '#ff6a3c', 1, 0.9).lathe([[0.03, 0], [0.13, 0.05], [0.15, 0.13], [0.13, 0.21], [0.03, 0.26]], 10, { at: [x, 1.13, z] }).set({ glow: 0 });
  }
  m.set({ late: false });
};

/* ---------- Gebäude ---------- */

function command(): ModelSource {
  const m = new Mesh();
  slab(m, 7.7);
  block(m, -0.3, -0.9, 6.0, 4.5, 1.9);
  // Mittelbau mit zweitem Stock und Walmdach
  block(m, -1.15, -1.0, 3.3, 3.1, 1.25, 2.1);
  hipRoof(m, -1.15, 3.5, -1.0, 3.3, 3.1, 1.15);
  for (const x of [-2.0, -1.15, -0.3]) window(m, x, 2.62, 0.56, 0.55, 0.46);
  for (const x of [-2.6, -1.6, 1.2, 2.1]) window(m, x, 0.95, 1.38, 0.6, 0.6);
  for (const s of SIDES) window(m, -0.3 + s * 3.02, 0.95, -1.4, 0.9, 0.6, (s * Math.PI) / 2);
  doorway(m, -0.2, 1.42, 1.3, 1.35);
  for (let i = 0; i < 3; i++) m.use('beton', STONE, 1.05).box(2.6 - i * 0.1, 0.09, 1.0 - i * 0.26, { at: [-0.2, 0.2 + i * 0.09, 2.1 - i * 0.12], bevel: 0.02 });
  // Runder Turm trägt das drehende Radar
  m.use('beton', WALL).cylinder(0.95, 0.85, 1.75, 20, { at: [1.4, 2.1, -1.6], bevel: 0.04 });
  m.use('lack', RED).cylinder(0.9, 0.9, 0.16, 20, { at: [1.4, 3.3, -1.6], bevel: 0.02 });
  m.use('beton', STONE).cylinder(1.05, 1.0, 0.18, 20, { at: [1.4, 3.85, -1.6], bevel: 0.03 });
  m.use('metall', STEEL).cylinder(0.6, 0.55, 0.12, 16, { at: [1.4, 4.03, -1.6] });
  cooler(m, 1.0, 2.2, 0.3, 0.9);
  cooler(m, 1.9, 2.2, 0.3, 0.9);
  m.use('metall', STEEL).cylinder(0.05, 0.04, 0.4, 7, { at: [2.45, 2.1, -0.4] });
  dish(m, { at: [2.45, 2.6, -0.4], rot: [0.8, 0.5, 0] });
  // Ummauerter Hof
  for (const s of SIDES) {
    m.use('beton', WALL).box(2.1, 0.7, 0.24, { at: [s * 2.6, 0.2, 3.45], bevel: 0.03 });
    m.use('blech', ROOF).box(2.24, 0.12, 0.42, { at: [s * 2.6, 0.9, 3.45], top: [0.98, 0.4], bevel: 0.02 });
    m.use('lack', RED).box(0.3, 1.0, 0.34, { at: [s * 1.45, 0.2, 3.45], bevel: 0.03 });
    m.use('lack', GOLD).box(0.36, 0.08, 0.4, { at: [s * 1.45, 1.2, 3.45], bevel: 0.02 });
  }
  lamps(m, [[-1.4, 2.6], [1.0, 2.6]]);
  crate(m, 3.1, 0.2, 2.5, 0.42, 0.2, '#6a6f4b');
  flag(m, -3.3, 2.6, 0.2, 5.6);
  const top = new Mesh();
  top.use('metall', STEEL).cylinder(0.2, 0.15, 0.5, 12, { at: [0, 0, 0] }).box(0.5, 0.3, 0.4, { at: [0, 0.45, -0.1], bevel: 0.05 });
  // Gewölbte Gitterantenne
  for (let i = 0; i < 7; i++) {
    const a = (i - 3) * 0.2;
    top.use('metall', '#b7bcb8').box(0.36, 1.2, 0.05, { at: [Math.sin(a) * 1.9, 0.42, 0.55 - Math.cos(a) * 0.5 + 0.25], rot: [-0.14, -a, 0], bevel: 0 });
  }
  for (const y of [0.55, 0.95, 1.4]) top.use('metall', DARK).rod([-1.05, y, 0.36], [1.05, y, 0.36], 0.03, 5);
  top.rod([0, 0.6, 0.2], [0, 0.75, 1.15], 0.03, 5).box(0.22, 0.2, 0.2, { at: [0, 0.68, 1.15], bevel: 0.03 });
  const at: P3 = [1.4, 4.2, -1.6];
  return china('hq', [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }], {
    place: { top: at }, alone: ['top'],
    decals: [band('body', [-1.15, 3.24, 0.58], [3.2, 0.16]), band('body', [1.65, 1.8, 1.38], [2.2, 0.16]), band('body', [-2.1, 1.8, 1.38], [2.2, 0.16])],
  });
}

function plant(): ModelSource {
  const m = new Mesh();
  slab(m, 5.7);
  // Zwei Kühltürme mit eingezogener Taille
  for (const s of SIDES) {
    const x = s * 1.35;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      m.use('beton', STONE).rod([x + Math.sin(a) * 1.2, 0.2, -0.95 + Math.cos(a) * 1.2], [x + Math.sin(a + 0.26) * 1.12, 0.62, -0.95 + Math.cos(a + 0.26) * 1.12], 0.06, 5);
    }
    m.use('beton', WALL).lathe([[1.16, 0], [1.0, 0.7], [0.86, 1.6], [0.8, 2.4], [0.84, 3.2], [0.93, 3.9], [0.86, 3.9], [0.76, 3.2]], 28, { at: [x, 0.6, -0.95] });
    m.use('metall', '#0d0e0e').cylinder(0.78, 0.78, 0.02, 22, { at: [x, 3.75, -0.95], bevel: 0 });
    for (const [y, r] of [[3.95, 0.915], [4.28, 0.945]] as const) m.use('lack', RED).lathe([[r, 0], [r + 0.012, 0.02], [r + 0.012, 0.15], [r, 0.17]], 28, { at: [x, y, -0.95] });
  }
  block(m, -0.25, 1.35, 4.1, 1.4, 1.25);
  hipRoof(m, -0.25, 1.62, 1.35, 4.1, 1.4, 0.62, 0.22);
  for (const x of [-1.75, -0.85]) window(m, x, 0.75, 2.07, 0.55, 0.45);
  doorway(m, 0.65, 2.02, 0.75, 0.9);
  // Kohlehalde mit Förderband, Trafos
  pipe(m, [[0, 0.8, 0.5], [0, 0.8, -0.95]], 0.13, '#8d9490');
  for (const z of [0.3, 1.3]) {
    m.use('blech', '#70796f').box(0.6, 0.85, 0.62, { at: [2.42, 0.2, z], bevel: 0.04 });
    for (const dx of [-0.16, 0.16]) for (let i = 0; i < 3; i++) m.use('beton', '#7c4433').cylinder(0.07 - i * 0.008, 0.07 - i * 0.008, 0.06, 8, { at: [2.42 + dx, 1.05 + i * 0.09, z], bevel: 0 });
  }
  floodlight(m, -2.6, -2.6, 2.8);
  lamps(m, [[-0.1, 2.6], [1.6, 2.6]]);
  flag(m, 2.5, 2.45, 0.2, 3.8);
  return china('kraftwerk', [{ name: 'body', mesh: m }], { decals: [band('body', [-0.25, 1.4, 2.06], [3.6, 0.12])], soot: SIDES.map((s) => ({ part: 'body', at: [s * 1.35, 4.5, -0.95] as P3, radius: 0.9, strength: 0.4 })) });
}

function refinery(): ModelSource {
  const m = new Mesh();
  slab(m, 7.7);
  block(m, -1.85, -1.5, 3.5, 3.5, 1.9);
  hipRoof(m, -1.6, 2.25, -1.4, 2.9, 3.1, 1.0);
  for (const x of [-2.8, -1.9]) window(m, x, 1.0, 0.27, 0.55, 0.6);
  doorway(m, -0.85, 0.24, 0.7, 1.1);
  // Gemauerter Schornstein
  m.use('beton', '#8a5a48').cylinder(0.42, 0.3, 5.6, 20, { at: [-3, 0.2, -2.85], bevel: 0.03 });
  for (const y of [2.4, 4.0, 5.3]) m.use('lack', y > 5 ? 'T' : RED).cylinder(0.41 - y * 0.02, 0.41 - y * 0.02, 0.2, 20, { at: [-3, y, -2.85], bevel: 0 });
  // Kugeltanks auf Stützen
  for (const [x, z, r] of [[1.05, -2.45, 0.95], [2.85, -2.2, 0.8]] as const) {
    m.use('lack', '#d0cdc0').lathe(Array.from({ length: 11 }, (_, i): P2 => [Math.max(0.01, Math.sin((i / 10) * Math.PI)) * r, -Math.cos((i / 10) * Math.PI) * r]), 24, { at: [x, 0.75 + r, z] });
    m.use('lack', RED).cylinder(r + 0.015, r + 0.015, 0.12, 24, { at: [x, 0.69 + r, z], bevel: 0 });
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      m.use('metall', STEEL).rod([x + Math.sin(a) * r * 0.95, 0.2, z + Math.cos(a) * r * 0.95], [x + Math.sin(a) * r * 0.95, 0.75 + r, z + Math.cos(a) * r * 0.95], 0.05, 5);
    }
    ladder(m, x + r + 0.02, z, 0.2, 0.6 + r, 0, 0);
  }
  // Destillationsturm mit Bühnen
  m.use('metall', '#a9aca6').cylinder(0.36, 0.36, 3.9, 18, { at: [2.7, 0.2, -0.5] }).lathe([[0.36, 0], [0.26, 0.16], [0, 0.22]], 18, { at: [2.7, 4.1, -0.5] });
  for (const y of [1.3, 2.4, 3.5]) m.use('metall', STEEL).cylinder(0.6, 0.6, 0.05, 14, { at: [2.7, y, -0.5], bevel: 0 });
  pipe(m, [[-0.1, 1.6, -2.2], [0.3, 1.6, -2.2], [0.3, 1.6, -1.2], [2.3, 1.6, -1.2], [2.6, 1.6, -0.8]], 0.1, '#9ea49c');
  pipe(m, [[2.7, 3.0, -0.3], [2.7, 3.0, 0.7], [1.6, 3.0, 0.7], [1.6, 0.4, 0.7]], 0.08, '#9ea49c');
  // Entladestation mit rotem Torbogen
  m.use('beton', STONE).box(3.7, 0.36, 2.0, { at: [-0.1, 0.18, 2.55], top: [0.96, 0.86], bevel: 0.05 });
  m.use('metall', DARK).box(1.9, 0.7, 1.3, { at: [-0.1, 0.45, 2.55], top: [1.25, 1.2], bevel: 0.03 });
  m.use('erde', '#5c4032').box(2.0, 0.14, 1.3, { at: [-0.1, 1.04, 2.55], top: [0.7, 0.7], bevel: 0.03 });
  for (const s of SIDES) for (const z of [1.75, 3.35]) m.use('lack', RED).cylinder(0.14, 0.12, 2.3, 12, { at: [-0.1 + s * 1.85, 0.2, z] });
  hipRoof(m, -0.1, 2.55, 1.75, 3.9, 0.36, 0.4, 0.18);
  m.use('lack', RED).box(4.3, 0.18, 0.24, { at: [-0.1, 2.42, 3.35], bevel: 0.03 });
  m.use('lack', GOLD).box(4.5, 0.08, 0.3, { at: [-0.1, 2.6, 3.35], bevel: 0.02 });
  barrel(m, -3.3, 1.6, '#4f6a4a');
  barrel(m, -3.0, 1.85, '#4f6a4a');
  barrel(m, -3.35, 2.05, '#8c2a20');
  flag(m, 3.45, 2.6, 0.2, 4.2);
  return china('raffinerie', [{ name: 'body', mesh: m }], { decals: [band('body', [-1.85, 1.86, 0.27], [3.0, 0.13]), band('body', [-0.1, 2.51, 3.48], [1.6, 0.14])], soot: [{ part: 'body', at: [-3, 5.8, -2.85], radius: 0.6, strength: 0.9 }] });
}

function barracks(): ModelSource {
  const m = new Mesh();
  slab(m, 5.7);
  // Hufeisen: Hauptbau hinten, zwei Flügel, Hof mit Tor
  block(m, 0, -1.6, 5.0, 1.8, 1.7);
  hipRoof(m, 0, 2.06, -1.6, 5.0, 1.8, 0.85, 0.26);
  for (const s of SIDES) {
    block(m, s * 1.85, 0.35, 1.3, 2.1, 1.2);
    hipRoof(m, s * 1.85, 1.56, 0.35, 1.3, 2.1, 0.6, 0.2);
    window(m, s * 1.85, 0.75, 1.42, 0.6, 0.45);
    window(m, s * 2.52, 0.75, 0.35, 0.8, 0.45, (s * Math.PI) / 2);
  }
  for (const x of [-0.75, 0.75]) window(m, x, 1.25, -0.68, 0.5, 0.4);
  doorway(m, 0, -0.72, 0.85, 1.05);
  // Sandsäcke, Boxsack, Klimmzugstange, Waffenständer
  sandbags(m, -2.6, 2.55, -1.1, 2.55);
  sandbags(m, 1.1, 2.55, 2.6, 2.55);
  m.set({ late: true });
  m.use('metall', STEEL).rod([-0.7, 0.2, 1.4], [-0.7, 1.5, 1.4], 0.03, 5).rod([0.1, 0.2, 1.4], [0.1, 1.5, 1.4], 0.03, 5).rod([-0.7, 1.5, 1.4], [0.1, 1.5, 1.4], 0.025, 5);
  m.use('leder', '#6d2b22').cylinder(0.14, 0.14, 0.6, 12, { at: [0.75, 0.55, 1.5], bevel: 0.04 });
  m.use('metall', STEEL).rod([0.75, 1.15, 1.5], [0.75, 1.6, 1.5], 0.012, 4).rod([0.75, 1.6, 1.5], [1.1, 1.6, 1.2], 0.03, 5).rod([1.1, 0.2, 1.2], [1.1, 1.6, 1.2], 0.035, 5);
  m.set({ late: false });
  lamps(m, [[-0.95, 2.4], [0.95, 2.4]]);
  crate(m, -2.3, 0.2, 1.95, 0.4, 0.2, '#6a6f4b');
  flag(m, 2.5, 1.9, 0.2, 4.4);
  return china('kaserne', [{ name: 'body', mesh: m }], { decals: [band('body', [0, 1.72, -0.68], [4.6, 0.14]), ...SIDES.map((s): Decal => band('body', [s * 1.85, 1.22, 1.42], [1.1, 0.1]))] });
}

function factory(): ModelSource {
  const m = new Mesh();
  slab(m, 7.7);
  const [w, d, z, h] = [6.9, 5.3, -0.95, 2.6];
  const front = z + d / 2;
  // Klinkerhalle mit Betonpfeilern
  for (const s of SIDES) {
    m.use('beton', '#94614c').box(0.16, h, d, { at: [(s * w) / 2, 0.2, z], bevel: 0.03 });
    for (let i = 0; i < 5; i++) m.use('beton', WALL).box(0.34, h + 0.1, 0.34, { at: [s * (w / 2 + 0.03), 0.2, z - d / 2 + 0.17 + (i * (d - 0.34)) / 4], bevel: 0.04 });
    m.use('beton', '#94614c').box(1.35, h, 0.18, { at: [s * 2.75, 0.2, front], bevel: 0.03 });
    m.use('beton', WALL).box(0.4, h + 0.15, 0.4, { at: [s * 2.12, 0.2, front + 0.04], bevel: 0.04 });
    window(m, s * 2.82, 1.35, front + 0.1, 0.65, 0.6);
    for (let i = 0; i < 4; i++) window(m, s * (w / 2 + 0.09), 1.35, z - 1.95 + i * 1.3, 0.75, 0.6, (s * Math.PI) / 2);
  }
  m.use('beton', '#94614c').box(w, h, 0.16, { at: [0, 0.2, z - d / 2], bevel: 0.03 });
  m.use('beton', WALL).box(w + 0.4, 0.42, 0.44, { at: [0, h + 0.02, front + 0.02], bevel: 0.05 });
  m.use('lack', RED).box(4.4, 0.26, 0.1, { at: [0, h + 0.1, front + 0.27], bevel: 0.02 });
  // Zwei Dachschiffe nebeneinander, dazwischen Oberlicht
  for (const s of SIDES) hipRoof(m, s * 1.75, h + 0.52, z, 3.35, d, 1.05, 0.14);
  // Innen: Laufkran, Montageplatz
  m.use('beton', '#4c4840').box(w - 0.3, 0.03, d - 0.2, { at: [0, 0.2, z], bevel: 0 });
  m.use('lack', '#c49a2e').box(6.4, 0.22, 0.3, { at: [0, 2.35, 0.3], bevel: 0.03 });
  m.use('metall', DARK).rod([0.6, 2.35, 0.3], [0.6, 1.7, 0.3], 0.02, 4);
  for (const s of SIDES) m.use('licht', '#fff0c8', 1, 0.9).box(0.9, 0.04, 0.12, { at: [s * 1.1, 2.62, 0.9], bevel: 0 }).set({ glow: 0 });
  m.use('lack', '#5f6f3d').box(1.7, 0.55, 2.2, { at: [0.1, 0.5, -1.6], bevel: 0.08 });
  // Klinkerschlote hinten
  for (const x of [-2.9, 2.9]) {
    m.use('beton', '#8a5a48').cylinder(0.36, 0.27, 3.2, 16, { at: [x, 2.7, -3.1], bevel: 0.02 });
    m.use('beton', WALL).cylinder(0.33, 0.33, 0.14, 16, { at: [x, 5.8, -3.1], bevel: 0.02 });
    m.use('lack', RED).cylinder(0.31, 0.3, 0.2, 16, { at: [x, 5.1, -3.1], bevel: 0 });
  }
  for (const s of SIDES) m.use('licht', '#ff6a3c', 1, 1).cylinder(0.09, 0.08, 0.15, 9, { at: [s * 2.12, 2.96, front + 0.22] }).set({ glow: 0 });
  warningStripes(m, 3.6, 3.62);
  barrel(m, 3.35, 2.5, '#4f6a4a');
  barrel(m, 3.0, 2.3, '#4f6a4a');
  crate(m, -3.1, 0.2, 2.7, 0.55, 0.1, '#6a6f4b');
  flag(m, 3.45, 3.3, 0.2, 4.4);
  const door: P3 = [0, 2.6, front - 0.12];
  return china('fabrik', [{ name: 'body', mesh: m }, rollerDoor(3.85, 2.4, door, '#5d6a52', GOLD)], {
    place: { gate: door }, alone: ['gate'], soot: SIDES.map((s) => ({ part: 'body', at: [s * 2.9, 5.9, -3.1] as P3, radius: 0.7, strength: 0.8 })),
    decals: [band('body', [0, 2.83, front + 0.33], [3.8, 0.13]), ...SIDES.map((s): Decal => band('body', [s * 2.82, 2.35, front + 0.1], [1.0, 0.14]))],
  });
}

function tower(): ModelSource {
  const m = new Mesh();
  slab(m, 3.7);
  // Runder Bunker, der sich nach oben verjüngt
  m.use('beton', STONE).cylinder(1.6, 1.5, 0.4, 24, { at: [0, 0.2, 0], bevel: 0.05 });
  m.use('beton', WALL).cylinder(1.45, 1.0, 2.1, 24, { at: [0, 0.55, 0], bevel: 0.05 });
  m.use('lack', RED).cylinder(1.13, 1.1, 0.2, 24, { at: [0, 2.1, 0], bevel: 0.02 });
  m.use('beton', STONE).cylinder(1.12, 1.3, 0.3, 24, { at: [0, 2.6, 0], bevel: 0.04 });
  m.use('metall', DARK).cylinder(0.95, 0.9, 0.12, 24, { at: [0, 2.92, 0] });
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    m.use('beton', STONE).box(0.7, 0.3, 0.2, { at: [Math.sin(a) * 1.22, 1.3, Math.cos(a) * 1.22], rot: [0, a, 0], bevel: 0.04 });
    m.use('metall', '#0d0e0f').box(0.5, 0.1, 0.06, { at: [Math.sin(a) * 1.32, 1.4, Math.cos(a) * 1.32], rot: [0, a, 0], bevel: 0 });
  }
  m.use('metall', '#4a3a33').box(0.6, 0.95, 0.1, { at: [0, 0.2, 1.52], rot: [-0.16, 0, 0], bevel: 0.03 });
  sandbags(m, -1.6, 1.62, -0.5, 1.62);
  sandbags(m, 0.5, 1.62, 1.6, 1.62);
  crate(m, -1.5, 0.2, -1.3, 0.4, 0.5, '#6a6f4b');
  const top = new Mesh();
  top.use('metall', STEEL).cylinder(0.94, 0.88, 0.14, 24, { at: [0, -0.02, 0] });
  // Gegossener runder Turm
  top.use('lack', '#5f6f3d').lathe([[1.08, 0.12], [1.1, 0.4], [0.98, 0.78], [0.7, 1.05], [0.3, 1.14], [0, 1.15]], 22, { at: [0, 0, -0.2] });
  top.use('lack', '#4c5a33').box(0.95, 0.62, 0.45, { at: [0, 0.34, 0.6], bevel: 0.09 }).cylinder(0.3, 0.27, 0.14, 16, { at: [-0.35, 1.08, -0.35] });
  for (const s of SIDES) {
    top.box(0.34, 0.42, 0.75, { at: [s * 1.1, 0.24, -0.35], bevel: 0.06 });
    for (let i = 0; i < 4; i++) top.use('metall', DARK).cylinder(0.05, 0.055, 0.22, 7, { at: [s * 0.93, 0.62 + (i >> 1) * 0.13, 0.15 + (i % 2) * 0.16], rot: [0.8, 0, -s * 0.85] }).use('lack', '#4c5a33');
  }
  top.use('metall', DARK).box(0.36, 0.3, 0.34, { at: [0.36, 1.02, 0.02], bevel: 0.04 });
  top.use('glas', '#6b2a1c', 1, 0.35).cylinder(0.1, 0.1, 0.02, 12, { at: [0.36, 1.18, 0.2], rot: FORWARD, bevel: 0 }).set({ glow: 0 });
  const at: P3 = [0, 3.1, 0];
  const gun = (s: 1 | -1): Mesh => {
    const g = new Mesh();
    const x = s * 0.32;
    g.use('lack', '#4c5a33').cylinder(0.2, 0.17, 0.5, 14, { at: [x, 0, 0.05], rot: FORWARD });
    g.use('metall', DARK).cylinder(0.11, 0.095, 0.55, 14, { at: [x, 0, 0.5], rot: FORWARD }).cylinder(0.078, 0.066, 1.2, 12, { at: [x, 0, 0.95], rot: FORWARD });
    g.use('metall', STEEL).cylinder(0.12, 0.12, 0.3, 14, { at: [x, 0, 1.35], rot: FORWARD });
    g.use('metall', DARK).lathe([[0.07, 0], [0.13, 0.2], [0.1, 0.2]], 12, { at: [x, 0, 2.05], rot: FORWARD });
    g.use('metall', '#0a0a0a').cylinder(0.09, 0.09, 0.012, 10, { at: [x, 0, 2.24], rot: FORWARD, bevel: 0 });
    return g;
  };
  const gunAt: P3 = [0, 0.68, 0.62];
  const world: P3 = [0, 3.78, 0.62];
  return china('turm', [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }, { name: 'gun', mesh: gun(1), at: gunAt }, { name: 'gun2', mesh: gun(-1), at: gunAt }, { name: 'radar', mesh: radarBar(0.95), at: [0, 1.16, -0.75] }], {
    place: { top: at, gun: world, gun2: world, radar: [0, 4.26, -0.75] }, alone: ['gun', 'gun2', 'radar'],
    soot: SIDES.map((s) => ({ part: s > 0 ? 'gun' : 'gun2', at: [s * 0.32, 3.78, 2.8] as P3, radius: 0.55, strength: 0.9 })),
    decals: [roofMark('top', [0, 4.2, -0.5], [1.5, 0.16]), band('body', [0, 2.2, 1.12], [1.3, 0.14])],
  });
}

function laboratory(): ModelSource {
  const m = new Mesh();
  slab(m, 5.7);
  block(m, 0, -0.35, 4.7, 4.2, 1.45);
  // Runde Halle mit gestuftem Dach
  m.use('beton', WALL).cylinder(1.55, 1.5, 0.75, 28, { at: [-0.6, 1.7, -0.4], bevel: 0.03 });
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    m.use('lack', RED).box(0.12, 0.7, 0.1, { at: [-0.6 + Math.sin(a) * 1.54, 1.72, -0.4 + Math.cos(a) * 1.54], rot: [0, a, 0], bevel: 0.01 });
    m.use('licht', WARM, 1, 0.5).box(0.34, 0.34, 0.03, { at: [-0.6 + Math.sin(a + 0.196) * 1.53, 1.92, -0.4 + Math.cos(a + 0.196) * 1.53], rot: [0, a + 0.196, 0], bevel: 0 }).set({ glow: 0 });
  }
  m.use('blech', ROOF).lathe([[1.95, 0], [1.3, 0.3], [0.7, 0.72]], 28, { at: [-0.6, 2.42, -0.4] });
  m.use('beton', WALL).cylinder(0.72, 0.68, 0.36, 24, { at: [-0.6, 3.1, -0.4], bevel: 0.02 });
  m.use('blech', ROOF).lathe([[1.02, 0], [0.55, 0.26], [0.1, 0.75], [0, 0.78]], 24, { at: [-0.6, 3.44, -0.4] });
  m.use('lack', GOLD).lathe([[0.05, 0], [0.12, 0.08], [0.05, 0.18], [0.02, 0.4], [0, 0.42]], 10, { at: [-0.6, 4.18, -0.4] });
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    m.use('blech', ROOF, 0.75).rod([-0.6 + Math.sin(a) * 1.94, 2.45, -0.4 + Math.cos(a) * 1.94], [-0.6 + Math.sin(a) * 0.72, 3.12, -0.4 + Math.cos(a) * 0.72], 0.028, 4);
  }
  m.use('beton', WALL).box(1.35, 3.5, 1.35, { at: [1.6, 0.2, -1.6], bevel: 0.06 });
  m.use('beton', STONE).box(1.55, 0.18, 1.55, { at: [1.6, 3.62, -1.6], bevel: 0.03 });
  for (const y of [2.0, 2.85]) window(m, 1.6, y, -0.91, 0.65, 0.4);
  for (const x of [-1.7, -0.9]) window(m, x, 0.8, 1.77, 0.55, 0.5);
  doorway(m, 0.55, 1.74, 0.85, 1.0);
  cooler(m, 1.75, 1.7, 0.6, 0.85);
  for (const x of [-2.55, -2.1]) m.use('lack', '#cfccbe').cylinder(0.19, 0.19, 1.2, 14, { at: [x, 0.2, -2.6], bevel: 0.05 });
  lamps(m, [[-0.35, 2.6], [1.5, 2.6]]);
  flag(m, 2.5, 1.95, 0.2, 4.0);
  const top = new Mesh();
  top.use('metall', STEEL).cylinder(0.16, 0.1, 0.5, 12, { at: [0, -0.05, 0] }).box(0.34, 0.28, 0.34, { at: [0, 0.38, 0], bevel: 0.05 });
  top.group({ at: [0, 0.85, 0.12], rot: [1.1, 0, 0] }, () => {
    top.use('lack', '#cfccbe').lathe([[0.04, 0], [0.5, 0.1], [0.86, 0.34]], 22, {}).lathe([[0.86, 0.36], [0.5, 0.13], [0.04, 0.03]], 22, {});
    for (let k = 0; k < 3; k++) top.use('metall', STEEL).rod([Math.sin(k * 2.094) * 0.72, 0.26, Math.cos(k * 2.094) * 0.72], [0, 0.85, 0], 0.02, 4);
    top.use('metall', DARK).cylinder(0.08, 0.08, 0.16, 10, { at: [0, 0.78, 0] });
  });
  const at: P3 = [1.6, 3.85, -1.6];
  return china('labor', [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }], { place: { top: at }, alone: ['top'], decals: [band('body', [0, 1.5, 1.77], [4.3, 0.13]), band('body', [1.6, 3.35, -0.91], [1.1, 0.16])] });
}

function weaponCentre(): ModelSource {
  const m = new Mesh();
  slab(m, 7.7);
  const [cx, cz] = [0.95, 0.35];
  // Runder Silo mit zwei geöffneten Halbklappen
  m.use('beton', STONE).cylinder(2.7, 2.5, 0.6, 32, { at: [cx, 0.2, cz], bevel: 0.05 });
  m.use('beton', WALL).cylinder(2.35, 2.0, 0.85, 32, { at: [cx, 0.8, cz], bevel: 0.06 });
  m.use('lack', RED).cylinder(2.06, 2.02, 0.14, 32, { at: [cx, 1.5, cz], bevel: 0.02 });
  m.use('metall', '#0b0c0d').cylinder(1.45, 1.45, 0.03, 30, { at: [cx, 1.66, cz], bevel: 0 });
  for (const s of SIDES) {
    m.use('blech', '#8d9186').box(0.24, 1.7, 2.9, { at: [cx + s * 2.0, 1.55, cz], rot: [0, 0, -s * 0.35], top: [1, 0.7], bevel: 0.06 });
    for (const z of [-0.8, 0.8]) m.use('metall', STEEL).rod([cx + s * 1.5, 1.5, cz + z], [cx + s * 2.15, 2.5, cz + z], 0.07, 6);
  }
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    m.use('licht', '#ff6a3c', 1, 1).box(0.2, 0.07, 0.07, { at: [cx + Math.sin(a) * 1.6, 1.68, cz + Math.cos(a) * 1.6], rot: [0, a, 0], bevel: 0 }).set({ glow: 0 });
  }
  m.use('lack', '#5f6f3d').cylinder(0.6, 0.6, 1.0, 20, { at: [cx, 1.66, cz], bevel: 0.02 });
  m.use('lack', '#c9c5b6').lathe([[0.6, 0], [0.52, 0.5], [0.3, 1.1], [0, 1.5]], 20, { at: [cx, 2.66, cz] });
  m.use('lack', 'T').cylinder(0.61, 0.61, 0.18, 20, { at: [cx, 2.3, cz], bevel: 0 });
  // Leitturm mit rundem Antennenteller, Bunkerhaus
  block(m, -2.35, -2.2, 1.8, 1.8, 3.6);
  m.use('metall', STEEL).cylinder(0.6, 0.55, 0.3, 16, { at: [-2.35, 3.85, -2.2] });
  for (const y of [2.0, 2.9]) window(m, -2.35, y, -1.28, 0.9, 0.42);
  block(m, -2.45, 0.7, 1.9, 2.9, 1.35);
  hipRoof(m, -2.45, 1.72, 0.7, 1.9, 2.9, 0.75, 0.24);
  doorway(m, -2.45, 2.18, 0.8, 0.95);
  for (const x of [0.2, 1.5, 2.8]) m.use('lack', '#cfccbe').tube([[0, 0, 0, 0.05, 0.05], [0, 0.12, 0, 0.4, 0.4], [0, 1.0, 0, 0.4, 0.4], [0, 1.12, 0, 0.05, 0.05]], 16, { at: [x + 0.56, 0.7, -3.0], rot: [0, 0, Math.PI / 2] });
  pipe(m, [[2.8, 1.1, -3.0], [2.8, 1.3, -2.4], [2.1, 1.3, -1.8]], 0.08, '#9ea49c');
  sandbags(m, -0.6, 3.5, 3.4, 3.5);
  floodlight(m, 3.5, -3.5, 3.6);
  lamps(m, [[-1.5, 2.9], [-3.4, 2.9]]);
  flag(m, -3.45, 3.4, 0.2, 5.0);
  const top = new Mesh();
  top.use('metall', STEEL).cylinder(0.22, 0.16, 0.6, 12, { at: [0, -0.05, 0] }).box(0.5, 0.36, 0.44, { at: [0, 0.48, 0], bevel: 0.05 });
  top.group({ at: [0, 1.1, 0.2], rot: [1.0, 0, 0] }, () => {
    top.use('lack', '#cfccbe').lathe([[0.05, 0], [0.65, 0.14], [1.15, 0.46]], 26, {}).lathe([[1.15, 0.48], [0.65, 0.17], [0.05, 0.03]], 26, {});
    for (let k = 0; k < 4; k++) top.use('metall', STEEL).rod([Math.sin(k * 1.571) * 0.95, 0.36, Math.cos(k * 1.571) * 0.95], [0, 1.15, 0], 0.025, 4);
    top.use('metall', DARK).cylinder(0.11, 0.11, 0.2, 10, { at: [0, 1.05, 0] });
  });
  const at: P3 = [-2.35, 4.2, -2.2];
  return china('waffe', [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }], {
    place: { top: at }, alone: ['top'], soot: [{ part: 'body', at: [cx, 1.7, cz], radius: 1.7, strength: 0.4 }], decals: [band('body', [-2.35, 3.6, -1.28], [1.6, 0.16]), band('body', [-2.45, 1.42, 2.16], [1.6, 0.1])],
  });
}

function airDefence(): ModelSource {
  const m = new Mesh();
  slab(m, 3.7);
  m.use('beton', STONE).cylinder(1.6, 1.45, 0.5, 24, { at: [0, 0.2, 0], bevel: 0.05 });
  m.use('beton', WALL).cylinder(1.3, 1.05, 1.05, 24, { at: [0, 0.65, 0], bevel: 0.05 });
  m.use('lack', RED).cylinder(1.13, 1.1, 0.14, 24, { at: [0, 1.42, 0], bevel: 0.02 });
  m.use('metall', DARK).cylinder(0.95, 0.9, 0.18, 24, { at: [0, 1.7, 0] });
  m.use('metall', '#4a3a33').box(0.55, 0.85, 0.1, { at: [0.75, 0.2, 1.3], rot: [-0.14, 0.4, 0], bevel: 0.03 });
  sandbags(m, -1.6, 1.62, -0.3, 1.62);
  sandbags(m, 0.6, 1.62, 1.6, 1.62);
  m.use('blech', '#70796f').box(0.6, 0.75, 1.1, { at: [1.6, 0.2, -0.7], bevel: 0.05 });
  for (const y of [0.24, 0.6]) m.use('lack', '#5f6f3d').cylinder(0.16, 0.16, 1.7, 12, { at: [-1.6, y + 0.12, -0.8], rot: FORWARD });
  const top = new Mesh();
  top.use('metall', STEEL).cylinder(0.84, 0.8, 0.14, 24, { at: [0, -0.02, 0] });
  top.use('lack', '#5f6f3d').lathe([[0.82, 0.1], [0.84, 0.3], [0.7, 0.6], [0.4, 0.72], [0, 0.74]], 20, { at: [0, 0, -0.1] });
  for (const s of SIDES) {
    top.use('lack', '#4c5a33').box(0.18, 1.1, 0.6, { at: [s * 0.36, 0.5, -0.05], top: [1, 0.55], bevel: 0.03 });
    top.use('metall', STEEL).rod([s * 0.22, 0.6, 0.5], [s * 0.22, 1.2, 0.4], 0.045, 7);
  }
  top.use('metall', DARK).box(0.34, 0.26, 0.3, { at: [0, 0.68, 0.5], bevel: 0.05 });
  top.use('glas', '#6b2a1c', 1, 0.35).cylinder(0.09, 0.09, 0.02, 12, { at: [0, 0.82, 0.66], rot: FORWARD, bevel: 0 }).set({ glow: 0 });
  top.use('lack', '#4c5a33').box(0.8, 0.5, 0.35, { at: [0, 0.35, -0.85], bevel: 0.05 });
  // Vier offene Raketen auf Schienen statt geschlossener Kästen
  const launcher = new Mesh();
  launcher.use('metall', DARK).rod([-0.95, 0, 0], [0.95, 0, 0], 0.1, 8);
  for (const s of SIDES) for (const [x, y] of [[0.42, 0.24], [0.92, 0.24], [0.42, -0.24], [0.92, -0.24]] as const) {
    launcher.use('lack', '#4c5a33').box(0.1, 0.12, 2.0, { at: [s * x, y - 0.16, 0], bevel: 0.02 });
    launcher.use('lack', '#d3d0c3').cylinder(0.12, 0.12, 1.9, 12, { at: [s * x, y + 0.08, -0.95], rot: FORWARD });
    launcher.use('lack', RED).lathe([[0.12, 0], [0.08, 0.2], [0, 0.36]], 12, { at: [s * x, y + 0.08, 0.95], rot: FORWARD });
    for (let k = 0; k < 4; k++) for (const z of [-0.8, 0.35]) launcher.use('metall', STEEL).box(0.02, 0.4, 0.2, { at: [s * x, y + 0.08, z], rot: [0, 0, (k * Math.PI) / 2 + 0.785], bevel: 0 });
  }
  const at: P3 = [0, 1.9, 0];
  return china('luftabwehr', [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }, { name: 'gun', mesh: launcher, at: [0, 1.4, -0.03] }, { name: 'radar', mesh: radarBar(1.4), at: [0, 0.85, -0.85] }], {
    place: { top: at, gun: [0, 3.3, -0.03], radar: [0, 2.75, -0.85] }, alone: ['gun', 'radar'], soot: SIDES.map((s) => ({ part: 'gun', at: [s * 0.66, 3.4, -1.1] as P3, radius: 0.6, strength: 0.7 })), decals: [band('body', [0, 1.02, 1.24], [1.6, 0.16]), roofMark('top', [0, 2.64, -0.3], [0.8, 0.16])],
  });
}

const airfield = (): ModelSource => airbase('china', {
  pad: '#a29d8e', asphalt: '#393b39', wall: WALL, roof: ROOF, trim: RED, light: '#ffb45e', line: '#d2a63a', tower: 'rund', livery: CHINA_LIVERY,
  arch: [[-1, 0], [-1, 2.35], [-1.08, 2.3], [-0.55, 2.75], [0, 3.35], [0.55, 2.75], [1.08, 2.3], [1, 2.35], [1, 0]],
});

export const CHINA_SOURCES: Record<string, () => ModelSource> = {
  'china-hq': command, 'china-kraftwerk': plant, 'china-raffinerie': refinery, 'china-kaserne': barracks, 'china-fabrik': factory, 'china-turm': tower,
  'china-labor': laboratory, 'china-waffe': weaponCentre, 'china-luftabwehr': airDefence, 'china-flugfeld': airfield,
};
