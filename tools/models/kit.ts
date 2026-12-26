/**
 * Architektur-Baukasten für Länder: Wände, Dächer, Bögen, Wahrzeichen und Kraftwerke, dazu alle Gebäude, die daraus entstehen.
 * Lagen von Toren, Drehkränzen und Mündungen stimmen mit den übrigen Ländern überein, damit das Spiel nichts umrechnen muss.
 */
import type { Look } from '../../src/data/construction.ts';
import { airbase, type AirbaseStyle } from './airbase.ts';
import { barrel, cooler, crate, dish, flag, floodlight, ladder, pipe, radarBar, rollerDoor, sandbags, slab, warningStripes } from './buildings.ts';
import type { Part } from './glb.ts';
import { type Kind, Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import { staged } from './staging.ts';
import type { Decal, Livery, SurfaceSpec } from './surface.ts';

const DARK = '#26292a';
const STEEL = '#666c6e';
const SIDES = [-1, 1] as const;
const FORWARD = [Math.PI / 2, 0, 0] as const;
const { PI } = Math;

export interface Kit {
  look: Look;
  livery: Livery;
  /** Farben: Wand, Sockel, Dach, Zierteile, Metallschmuck, Klinker, Tür, Fensterlicht, Lampen, Geschütze. */
  wall: string;
  stone: string;
  roof: string;
  trim: string;
  gold: string;
  brick: string;
  door: string;
  light: string;
  lamp: string;
  gun: string;
  gunDark: string;
  wallKind: Kind;
  cover: 'walm' | 'pagode' | 'sattel' | 'ziegel' | 'kuppel' | 'zinnen' | 'lehm' | 'pavillon' | 'saege' | 'tonne' | 'flach';
  arch: 'eckig' | 'rund' | 'spitz' | 'kiel';
  /** Kuppelform: flach gewölbt, bauchig oder spitz zulaufend. */
  dome: 'flach' | 'bauchig' | 'spitz';
  pillars: boolean;
  crown: 'kuppel' | 'zwiebel' | 'pagode' | 'glas' | 'windturm' | 'kiosk' | 'lehm' | 'glockengiebel' | 'weiss';
  power: 'erdwaerme' | 'gas' | 'wind' | 'solarturm' | 'solarpark' | 'damm' | 'fusion' | 'biogas' | 'lehmsolar';
  tower: 'zwilling' | 'licht' | 'rail' | 'raketen';
  /** Zweckbauten sehen anders aus als Repräsentationsbauten: Abweichungen je Gebäude. */
  works?: Partial<Record<'fabrik' | 'raffinerie' | 'kaserne' | 'kraftwerk' | 'waffe', Partial<Kit>>>;
  airbase: AirbaseStyle;
}

const surface = (k: Kit, o: Partial<SurfaceSpec> = {}): SurfaceSpec => ({
  resolution: 1024, style: 'gebaeude', dustHeight: 0.9, dustAmount: k.cover === 'lehm' ? 0.95 : 0.6, reach: 0.95, noBottom: ['body'], livery: k.livery, ...o,
});
const make = (k: Kit, type: string, parts: Part[], o: Partial<SurfaceSpec>): ModelSource => staged({ name: `${k.look}-${type}`, parts, surface: surface(k, o) }, type, k.look);
const band = (part: string, at: P3, size: [number, number]): Decal => ({ part, at, normal: [0, 0, 1], up: [0, 1, 0], size, shape: 'streifen', color: 'team' });
const roofMark = (part: string, at: P3, size: [number, number]): Decal => ({ part, at, normal: [0, 1, 0], up: [0, 0, 1], size, shape: 'streifen', color: 'team' });
const rect = (x: number, z: number, w: number, d: number): P2[] => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];

const thrifty = (): Mesh => Object.assign(new Mesh(), { thrifty: true });
/** Rechteck, das sich mit gleich großen eine Textur teilt. */
const twin = (m: Mesh, w: number, h: number, d: number, o: Parameters<Mesh['box']>[3]): Mesh => m.share(`quader ${m.kind} ${m.paint} ${m.shade} ${w.toFixed(1)} ${h.toFixed(1)} ${d.toFixed(1)} ${o?.top?.join()}`, () => m.box(w, h, d, o));

/* ---------- Dächer ---------- */

/** Kuppel auf einem Tambour mit Fenstern, Rippen und Metallspitze. */
export function dome(k: Kit, m: Mesh, x: number, y: number, z: number, r: number, o: { drum?: number; paint?: string; ribs?: number } = {}): void {
  const drum = o.drum ?? r * 0.35;
  const paint = o.paint ?? k.roof;
  if (drum > 0.05) {
    m.use(k.wallKind, k.wall).cylinder(r * 1.0, r * 0.98, drum, 28, { at: [x, y, z], bevel: 0.02 });
    m.use('beton', k.stone, 1.08).cylinder(r * 1.07, r * 1.07, 0.07, 28, { at: [x, y + drum - 0.03, z], bevel: 0.01 });
    const n = Math.max(6, Math.round(r * 9));
    if (drum > 0.22) for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2;
      m.use('licht', k.light, 1, 0.45).box(0.12, drum * 0.5, 0.03, { at: [x + Math.sin(a) * r * 0.99, y + drum * 0.22, z + Math.cos(a) * r * 0.99], rot: [0, a, 0], bevel: 0 }).set({ glow: 0 });
    }
  }
  const N = 14;
  const profile = Array.from({ length: N + 1 }, (_, i): P2 => {
    const t = i / N;
    const a = t * PI * 0.5;
    if (k.dome === 'flach') return [Math.max(0.01, Math.cos(a)) * r, Math.sin(a) * r * 0.62];
    if (k.dome === 'spitz') return [Math.max(0.01, Math.cos(a) ** 0.85 * (1 - t * 0.04)) * r, (Math.sin(a) * 0.86 + t ** 5 * 0.24) * r];
    // Bauchig: wölbt sich über den Tambour hinaus und läuft in eine Spitze
    return [Math.max(0.01, (Math.cos(a * 1.0) ** 0.72 + Math.sin(t * PI) * 0.14) * (1 - t ** 6)) * r, (Math.sin(a) * 0.98 + t ** 4 * 0.42) * r];
  });
  const base = y + drum + 0.03;
  m.use(paint === k.gold ? 'metall' : 'blech', paint).lathe(profile, 30, { at: [x, base, z] });
  const ribs = o.ribs ?? 16;
  m.use('blech', paint, 0.78);
  for (let i = 0; i < ribs; i++) {
    const a = (i / ribs) * PI * 2;
    for (let j = 0; j < N - 2; j += 2) {
      const [p, q] = [profile[j]!, profile[j + 2]!];
      m.rod([x + Math.sin(a) * p[0] * 1.004, base + p[1], z + Math.cos(a) * p[0] * 1.004], [x + Math.sin(a) * q[0] * 1.004, base + q[1], z + Math.cos(a) * q[0] * 1.004], Math.min(0.022, r * 0.018), 3);
    }
  }
  const tip = base + profile[N]![1];
  m.use('metall', k.gold).lathe([[0.02, 0], [r * 0.09 + 0.02, 0.05], [0.03, 0.12], [r * 0.06 + 0.015, 0.18], [0.012, 0.25], [0.008, 0.25 + r * 0.3], [0, 0.26 + r * 0.3]], 10, { at: [x, tip - 0.04, z] });
}

/** Zinnenkranz oder glatte Brüstung um ein Flachdach. */
function parapet(k: Kit, m: Mesh, x: number, y: number, z: number, w: number, d: number, teeth: boolean): void {
  m.use(k.wallKind, k.wall, 0.86).box(w, 0.06, d, { at: [x, y, z], bevel: 0.01 });
  for (const s of SIDES) {
    m.use(k.wallKind, k.wall, 1.03).box(w + 0.12, 0.22, 0.12, { at: [x, y, z + (s * d) / 2], bevel: 0.02 }).box(0.12, 0.22, d + 0.12, { at: [x + (s * w) / 2, y, z], bevel: 0.02 });
    m.use('beton', k.stone, 1.1).box(w + 0.18, 0.05, 0.18, { at: [x, y + 0.21, z + (s * d) / 2], bevel: 0.01 }).box(0.18, 0.05, d + 0.18, { at: [x + (s * w) / 2, y + 0.21, z], bevel: 0.01 });
    if (!teeth) continue;
    const [nx, nz] = [Math.round(w / 0.42), Math.round(d / 0.42)];
    for (let i = 0; i <= nx; i++) twin(m.use(k.wallKind, k.wall, 1.05), 0.2, 0.2, 0.13, { at: [x - w / 2 + (i * w) / nx, y + 0.25, z + (s * d) / 2], top: [0.55, 1], bevel: 0.015 });
    for (let i = 1; i < nz; i++) twin(m.use(k.wallKind, k.wall, 1.05), 0.13, 0.2, 0.2, { at: [x + (s * w) / 2, y + 0.25, z - d / 2 + (i * d) / nz], top: [1, 0.55], bevel: 0.015 });
  }
}

/** Kleiner Pavillon auf vier Säulen mit Kuppel. */
function kiosk(k: Kit, m: Mesh, x: number, y: number, z: number, r: number): void {
  m.share(`kiosk ${r}`, () => drawKiosk(k, m, x, y, z, r));
}

function drawKiosk(k: Kit, m: Mesh, x: number, y: number, z: number, r: number): void {
  m.use('beton', k.stone, 1.05).box(r * 2.1, 0.08, r * 2.1, { at: [x, y, z], bevel: 0.015 });
  for (const sx of SIDES) for (const sz of SIDES) m.use('beton', k.wall).cylinder(r * 0.13, r * 0.11, r * 1.25, 8, { at: [x + sx * r * 0.8, y + 0.08, z + sz * r * 0.8] });
  m.use('beton', k.stone, 1.05).box(r * 2.3, 0.07, r * 2.3, { at: [x, y + 0.06 + r * 1.25, z], top: [0.9, 0.9], bevel: 0.01 });
  dome(k, m, x, y + 0.12 + r * 1.25, z, r * 0.85, { drum: 0.04, ribs: 8 });
}

/** Lehmdach: weiche Kante, Hörner an den Ecken, Balkenköpfe in der Wand. */
function mudRoof(k: Kit, m: Mesh, x: number, y: number, z: number, w: number, d: number, h: number): void {
  m.use('beton', k.wall, 0.88).box(w, 0.08, d, { at: [x, y - 0.02, z], bevel: 0.02 });
  for (const s of SIDES) {
    m.use('beton', k.wall).box(w + 0.16, 0.26, 0.2, { at: [x, y - 0.02, z + (s * d) / 2], top: [0.98, 0.55], bevel: 0.07 }).box(0.2, 0.26, d + 0.16, { at: [x + (s * w) / 2, y - 0.02, z], top: [0.55, 0.98], bevel: 0.07 });
    const n = Math.max(2, Math.round(w / 0.8));
    for (let i = 0; i <= n; i++) m.share(`horn ${h}`, () => m.use('beton', k.wall, 1.04).cylinder(0.12, 0.03, 0.3 + h * 0.3, 8, { at: [x - w / 2 + (i * w) / n, y + 0.12, z + (s * d) / 2] }));
    m.use('holz', '#5b4028');
    for (let r = 0; r < 2; r++) for (let i = 0; i < n * 2; i++) m.rod([x - w / 2 + ((i + 0.5) * w) / (n * 2), y - 0.35 - r * 0.42, z + s * (d / 2 - 0.05)], [x - w / 2 + ((i + 0.5) * w) / (n * 2), y - 0.35 - r * 0.42, z + s * (d / 2 + 0.24)], 0.028, 5);
    const nz = Math.max(1, Math.round(d / 0.7));
    for (let r = 0; r < 2; r++) for (let i = 0; i < nz; i++) m.rod([x + s * (w / 2 - 0.05), y - 0.35 - r * 0.42, z - d / 2 + ((i + 0.5) * d) / nz], [x + s * (w / 2 + 0.24), y - 0.35 - r * 0.42, z - d / 2 + ((i + 0.5) * d) / nz], 0.028, 5);
  }
}

/** Geneigte Dächer. `swing`: wie weit die Ecken hochgezogen sind. */
function hip(k: Kit, m: Mesh, x: number, y: number, z: number, w: number, d: number, h: number, over: number, swing: number): void {
  const [ow, od] = [w + over * 2, d + over * 2];
  const long = w >= d;
  const [rw, rd] = long ? [Math.max(0.3, w - d * 0.75), 0.16] : [0.16, Math.max(0.3, d - w * 0.75)];
  m.use('holz', k.trim).loft(rect(x, z, w + 0.1, d + 0.1), y - 0.12, rect(x, z, ow - 0.1, od - 0.1), y + 0.02, { bevel: 0.01 });
  m.use(k.cover === 'ziegel' || k.cover === 'pagode' ? 'beton' : 'blech', k.roof).loft(rect(x, z, ow, od), y + 0.02, rect(x, z, ow * 0.8, od * 0.74), y + h * 0.3, { bevel: 0.01 }).loft(rect(x, z, ow * 0.8, od * 0.74), y + h * 0.3, rect(x, z, rw, rd), y + h, { bevel: 0.01 });
  // Ziegelbahnen
  const tiles = k.cover === 'ziegel' || k.cover === 'pagode';
  m.use(tiles ? 'beton' : 'blech', k.roof, tiles ? 0.86 : 0.76);
  for (const [axis, len, deep] of [['x', ow, od], ['z', od, ow]] as const) {
    const n = Math.round(len / (tiles ? 0.22 : 0.3));
    for (let i = 0; i < n; i++) {
      const p = -len / 2 + (i + 0.5) * (len / n);
      const lim = len * (axis === 'x' ? 0.4 : 0.37);
      const inner = Math.max(-lim, Math.min(lim, p));
      for (const s of SIDES) {
        const out = (s * deep) / 2;
        const mid = s * deep * (axis === 'x' ? 0.37 : 0.4);
        const ridge = axis === 'x' ? rw / 2 : rd / 2;
        const top = Math.max(-ridge, Math.min(ridge, inner));
        const at = (a: number, b: number, c: number): P3 => (axis === 'x' ? [x + a, c, z + b] : [x + b, c, z + a]);
        m.rod(at(p, out, y + 0.05), at(inner, mid, y + h * 0.31), tiles ? 0.045 : 0.022, tiles ? 5 : 4);
        m.rod(at(inner, mid, y + h * 0.31), at(top, s * 0.08, y + h), tiles ? 0.04 : 0.02, tiles ? 5 : 4);
      }
    }
  }
  m.use(k.cover === 'pagode' ? 'lack' : 'beton', k.cover === 'pagode' ? k.gold : k.roof, k.cover === 'pagode' ? 1 : 0.72).box(long ? rw + 0.25 : 0.18, 0.13, long ? 0.18 : rd + 0.25, { at: [x, y + h - 0.02, z], bevel: 0.03 });
  if (!swing) return;
  for (const sx of SIDES) for (const sz of SIDES) {
    m.use('lack', k.cover === 'pagode' ? k.stone : k.gold).rod([x + sx * ow * 0.4, y + h * 0.31, z + sz * od * 0.37], [x + (sx * ow) / 2, y + 0.07, z + (sz * od) / 2], 0.045, 5);
    m.rod([x + (sx * ow) / 2, y + 0.07, z + (sz * od) / 2], [x + sx * (ow / 2 + 0.16), y + swing, z + sz * (od / 2 + 0.16)], 0.05, 5);
  }
}

/** Umlaufende Dachkante um eine Terrasse, je nach Baustil Zinnen, Brüstung, Lehmkante oder Ziegelschräge. */
function terrace(k: Kit, m: Mesh, x: number, y: number, z: number, w: number, d: number): void {
  if (k.cover === 'lehm') return mudRoof(k, m, x, y, z, w * 0.94, d * 0.94, 0.7);
  if (k.cover === 'zinnen' || k.cover === 'kuppel' || k.cover === 'pavillon') {
    parapet(k, m, x, y - 0.04, z, w, d, k.cover === 'zinnen');
    if (k.cover === 'pavillon') for (const sx of SIDES) kiosk(k, m, x + sx * (w / 2 - 0.25), y + 0.15, z + d / 2 - 0.25, 0.27);
    return;
  }
  const metal = k.cover === 'walm';
  const [out, rise] = [0.36, 0.3];
  m.use('holz', k.trim).box(w + out * 1.7, 0.07, d + out * 1.7, { at: [x, y - 0.12, z], bevel: 0.01 });
  m.use(metal ? 'blech' : 'beton', k.roof).loft(rect(x, z, w + out * 2, d + out * 2), y - 0.06, rect(x, z, w - 0.3, d - 0.3), y + rise - 0.06, { bevel: 0.01 });
  m.use('beton', k.stone, 0.95).box(w - 0.4, 0.03, d - 0.4, { at: [x, y + rise - 0.07, z], bevel: 0 });
  m.use(metal ? 'blech' : 'beton', k.roof, 0.82);
  for (const [axis, len, deep] of [['x', w, d], ['z', d, w]] as const) {
    const n = Math.round(len / (metal ? 0.32 : 0.21));
    for (let i = 0; i <= n; i++) for (const s of SIDES) {
      const p = -len / 2 + (i * len) / n;
      const at = (b: number, h: number, a = p): P3 => (axis === 'x' ? [x + a, h, z + b] : [x + b, h, z + a]);
      m.rod(at(s * (deep / 2 + out), y - 0.03, p * (1 + (out * 2) / len)), at(s * (deep / 2 - 0.15), y + rise - 0.03, p * (1 - 0.3 / len)), metal ? 0.022 : 0.042, metal ? 4 : 5);
    }
  }
  if (k.cover === 'pagode') for (const sx of SIDES) for (const sz of SIDES) m.use('lack', k.stone).rod([x + sx * (w / 2 + out), y, z + sz * (d / 2 + out)], [x + sx * (w / 2 + out + 0.18), y + 0.36, z + sz * (d / 2 + out + 0.18)], 0.05, 5);
}

/** Satteldach mit Giebeln, Dachziegeln, Gauben und Regenrinne. */
function gable(k: Kit, m: Mesh, x: number, y: number, z: number, w: number, d: number, h: number, over: number): void {
  const long = w >= d;
  const [L, D] = long ? [w, d] : [d, w];
  m.group({ at: [x, y, z], rot: [0, long ? 0 : PI / 2, 0] }, () => {
    // Giebelwände
    for (const s of SIDES) m.use(k.wallKind, k.wall).loft(rect((s * (L - 0.16)) / 2, 0, 0.16, D), 0, rect((s * (L - 0.16)) / 2, 0, 0.16, 0.05), h, { bevel: 0.01 });
    const slope = Math.atan2(h, D / 2);
    const len = Math.hypot(h, D / 2) + over;
    for (const s of SIDES) {
      m.group({ at: [0, h + 0.04, 0], rot: [s * slope, 0, 0] }, () => {
        m.use('beton', k.roof).box(L + over * 1.4, 0.09, len, { at: [0, -0.05, (s * len) / 2], bevel: 0.01 });
        const n = Math.round((L + over) / 0.2);
        for (let i = 0; i < n; i++) m.use('beton', k.roof, 0.86 + ((i * 5) % 4) * 0.05).rod([-(L + over) / 2 + (i + 0.5) * ((L + over) / n), 0.045, 0.05 * s], [-(L + over) / 2 + (i + 0.5) * ((L + over) / n), 0.045, s * len], 0.035, 4);
        for (let i = 1; i < Math.round(len / 0.26); i++) m.use('beton', k.roof, 0.74).box(L + over * 1.35, 0.012, 0.03, { at: [0, 0.05, s * i * 0.26], bevel: 0 });
        return m;
      });
      m.use('metall', STEEL).rod([-(L + over) / 2, -0.02, s * (D / 2 + over * 0.7)], [(L + over) / 2, -0.02, s * (D / 2 + over * 0.7)], 0.035, 6);
      if (L > 2.6 && h > 0.7) for (const gx of [-L * 0.24, L * 0.24]) {
        m.use(k.wallKind, k.wall).box(0.5, 0.42, 0.5, { at: [gx, h * 0.3, s * D * 0.26], bevel: 0.02 });
        m.use('licht', k.light, 1, 0.6).box(0.32, 0.24, 0.02, { at: [gx, h * 0.3 + 0.1, s * (D * 0.26 + 0.255)], bevel: 0 }).set({ glow: 0 });
        m.use('beton', k.roof).box(0.64, 0.07, 0.6, { at: [gx, h * 0.3 + 0.42, s * D * 0.26], bevel: 0.01 });
      }
    }
    m.use('beton', k.roof, 0.8).box(L + over * 1.4, 0.09, 0.2, { at: [0, h + 0.02, 0], bevel: 0.03 });
    return m;
  });
}

/** Sägezahndach einer Werkhalle: steile Glasbänder, dahinter flach abfallendes Blech. */
function sawtooth(k: Kit, m: Mesh, x: number, y: number, z: number, w: number, d: number, h: number): void {
  const n = Math.max(2, Math.round(d / 1.3));
  const t = d / n;
  m.use('beton', k.stone, 1.05).box(w + 0.12, 0.12, d + 0.12, { at: [x, y - 0.1, z], bevel: 0.02 });
  for (let i = 0; i < n; i++) {
    const front = z + d / 2 - i * t;
    m.share(`zahn ${w} ${t}`, () => {
      m.use('blech', k.roof).loft(rect(x, front - t / 2, w, t - 0.02), y, rect(x, front - 0.05, w, 0.08), y + h * 0.95, { bevel: 0.01 });
      m.use('glas', '#4a7886').box(w * 0.94, h * 0.7, 0.03, { at: [x, y + h * 0.13, front + 0.005], bevel: 0 });
      m.use('metall', '#d3d6d3');
      const bars = Math.round(w / 0.32);
      for (let b = 0; b <= bars; b++) m.box(0.028, h * 0.72, 0.03, { at: [x - w * 0.47 + (b * w * 0.94) / bars, y + h * 0.12, front + 0.02], bevel: 0 });
      m.box(w * 0.94, 0.028, 0.03, { at: [x, y + h * 0.47, front + 0.02], bevel: 0 });
      m.use('metall', STEEL).box(w + 0.08, 0.05, 0.16, { at: [x, y + h * 0.95, front - 0.05], bevel: 0.01 });
      return m;
    });
  }
}

/** Tonnendach aus Wellblech mit Lüftern auf dem First. */
function barrelVault(k: Kit, m: Mesh, x: number, y: number, z: number, w: number, d: number, h: number): void {
  const N = 10;
  const at = (i: number): P2 => [x - Math.cos((i / N) * PI) * (w / 2 + 0.05), y + Math.sin((i / N) * PI) * h];
  for (let i = 0; i < N; i++) {
    const [a, b] = [at(i), at(i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    m.use('blech', k.roof, i % 2 ? 0.97 : 1.03).box(len + 0.03, 0.07, d + 0.2, { at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.03, z], rot: [0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])], bevel: 0 });
  }
  for (const s of SIDES) m.use(k.wallKind, k.wall).loft(Array.from({ length: N + 1 }, (_, i): P2 => [at(i)[0] - x, -(at(i)[1] - y)]), 0, Array.from({ length: N + 1 }, (_, i): P2 => [at(i)[0] - x, -(at(i)[1] - y)]), 0.06, { at: [x, y, z + (s * d) / 2 - 0.03], rot: FORWARD, bevel: 0 });
  for (const dz of [-d * 0.28, d * 0.28]) m.use('metall', '#a9aeac').cylinder(0.13, 0.13, 0.22, 12, { at: [x, y + h, z + dz] }).lathe([[0.2, 0], [0.16, 0.1], [0, 0.16]], 12, { at: [x, y + h + 0.2, z + dz] });
}

/** Schlichtes Flachdach mit Brüstung, Oberlicht und Lüftung. */
function flatRoof(k: Kit, m: Mesh, x: number, y: number, z: number, w: number, d: number): void {
  parapet(k, m, x, y - 0.05, z, w, d, false);
  m.use('glas', '#20414e').box(Math.min(1.1, w * 0.35), 0.1, Math.min(0.7, d * 0.35), { at: [x - w * 0.18, y + 0.02, z], bevel: 0.01 });
  if (Math.min(w, d) > 1.5) cooler(m, x + w * 0.24, y + 0.02, z - d * 0.1, 0.75);
}

export function roof(k: Kit, m: Mesh, x: number, y: number, z: number, w: number, d: number, h: number, over = 0.32): void {
  const small = Math.min(w, d) < 0.8;
  if (!small) {
    if (k.cover === 'saege') return sawtooth(k, m, x, y, z, w, d, h);
    if (k.cover === 'tonne') return barrelVault(k, m, x, y, z, w, d, h);
    if (k.cover === 'flach') return flatRoof(k, m, x, y, z, w, d);
  }
  switch (k.cover) {
    case 'walm': return hip(k, m, x, y, z, w, d, h, over, 0);
    case 'pagode':
      hip(k, m, x, y, z, w, d, h * 0.62, over * 1.5, 0.42);
      if (Math.min(w, d) > 1.9) {
        // Zweites, steileres Dach mit weißem Giebel
        m.use(k.wallKind, k.wall).box(w * 0.62, h * 0.4, d * 0.62, { at: [x, y + h * 0.3, z], bevel: 0.01 });
        hip(k, m, x, y + h * 0.62, z, w * 0.6, d * 0.6, h * 0.62, over * 0.9, 0.34);
      }
      return;
    case 'ziegel': return hip(k, m, x, y, z, w, d, h * 0.78, over, 0);
    case 'sattel': return small ? hip(k, m, x, y, z, w, d, h, over, 0) : gable(k, m, x, y, z, w, d, h * 1.15, over);
    case 'lehm': return mudRoof(k, m, x, y, z, w, d, h);
    default: {
      if (small) {
        m.use('beton', k.stone, 1.06).box(w + over * 1.6, 0.12, d + over * 1.6, { at: [x, y - 0.06, z], bevel: 0.03 }).use('lack', k.trim).box(w + over * 1.5, 0.07, d + over * 1.5, { at: [x, y - 0.13, z], bevel: 0.01 }).use('metall', k.gold).box(w + over * 1.62, 0.03, 0.02, { at: [x, y - 0.015, z + d / 2 + over * 0.8], bevel: 0 });
        return;
      }
      parapet(k, m, x, y - 0.05, z, w, d, k.cover === 'zinnen');
      const [L, D] = w >= d ? [w, d] : [d, w];
      const n = Math.max(1, Math.round(L / D));
      const r = Math.min(D * 0.4, (L / n) * 0.4);
      if (k.cover === 'zinnen') {
        // Windturm: Schlitze fangen den Wind und kühlen das Haus
        const [tx, tz] = [x + w * 0.28, z - d * 0.2];
        const t = Math.min(0.75, D * 0.36);
        m.use(k.wallKind, k.wall).box(t, h * 1.5, t, { at: [tx, y, tz], bevel: 0.02 });
        for (const s of SIDES) for (let i = -1; i <= 1; i++) m.use('metall', '#2a2118').box(t * 0.16, h * 0.62, 0.02, { at: [tx + i * t * 0.28, y + h * 0.72, tz + s * (t / 2 + 0.004)], bevel: 0 }).box(0.02, h * 0.62, t * 0.16, { at: [tx + s * (t / 2 + 0.004), y + h * 0.72, tz + i * t * 0.28], bevel: 0 });
        m.use('beton', k.stone, 1.08).box(t * 1.2, 0.07, t * 1.2, { at: [tx, y + h * 1.5, tz], bevel: 0.015 });
        m.use('holz', '#6b4a2c').rod([tx - t * 0.75, y + h * 1.05, tz], [tx + t * 0.75, y + h * 1.05, tz], 0.02, 5);
        if (D > 1.6) dome(k, m, x - w * 0.2, y, z + d * 0.06, r * 0.82, { drum: 0.12 });
        return;
      }
      if (k.cover === 'pavillon') {
        for (const sx of SIDES) for (const sz of SIDES) kiosk(k, m, x + sx * (w / 2 - 0.24), y + 0.12, z + sz * (d / 2 - 0.24), 0.2);
        for (let i = 0; i < n; i++) dome(k, m, x + (w >= d ? -L / 2 + (i + 0.5) * (L / n) : 0), y, z + (w >= d ? 0 : -L / 2 + (i + 0.5) * (L / n)), r * 0.72, { drum: 0.2 });
        return;
      }
      for (let i = 0; i < n; i++) dome(k, m, x + (w >= d ? -L / 2 + (i + 0.5) * (L / n) : 0), y, z + (w >= d ? 0 : -L / 2 + (i + 0.5) * (L / n)), r, { drum: 0.2 });
    }
  }
}

/* ---------- Wände, Fenster, Türen ---------- */

/** Umriss eines Bogens, halbe Breite `r`, bis zum Kämpfer gerade. */
function archShape(k: Kit, w: number, h: number): P2[] {
  const r = w / 2;
  if (k.arch === 'eckig') return [[-r, 0], [r, 0], [r, -h], [-r, -h]];
  const rise = k.arch === 'rund' ? r : r * 1.25;
  const foot = Math.max(0.05, h - rise);
  const N = 7;
  const right = Array.from({ length: N + 1 }, (_, i): P2 => {
    const t = i / N;
    if (k.arch === 'rund') return [Math.cos(t * PI * 0.5) * r, foot + Math.sin(t * PI * 0.5) * rise];
    // Spitzbogen, beim Kielbogen mit Gegenschwung
    const x = Math.cos(t * PI * 0.5) ** (k.arch === 'kiel' ? 1.25 : 0.9) * r;
    return [x, foot + (k.arch === 'kiel' ? t ** 0.9 * 0.7 + t ** 4 * 0.3 : Math.sin(t * PI * 0.46) / Math.sin(PI * 0.46)) * rise];
  });
  const left = right.slice(0, -1).reverse().map(([x, y]): P2 => [-x, y]);
  return [[-r, 0], [r, 0], ...right, ...left].map(([x, y]): P2 => [x, -y]);
}

/** Bogenfläche in einer Wand: aus dem Umriss wird eine dünne Platte, `turn` dreht sie um die Hochachse. */
function archPanel(k: Kit, m: Mesh, x: number, y: number, z: number, w: number, h: number, depth: number, turn: number): void {
  const shape = archShape(k, w, h);
  m.group({ at: [x, y, z], rot: [0, turn, 0] }, () => m.loft(shape, 0, shape, depth, { rot: FORWARD, bevel: 0 }));
}

export function window(k: Kit, m: Mesh, x: number, y: number, z: number, w: number, h: number, turn = 0): void {
  m.share(`fenster ${w.toFixed(2)} ${h.toFixed(2)}`, () => drawWindow(k, m, x, y, z, w, h, turn));
}

function drawWindow(k: Kit, m: Mesh, x: number, y: number, z: number, w: number, h: number, turn: number): void {
  const out = (d: number, side = 0): P3 => [x + Math.sin(turn) * d + Math.cos(turn) * side, y, z + Math.cos(turn) * d - Math.sin(turn) * side];
  const rot: P3 = [0, turn, 0];
  const tall = k.arch === 'eckig' ? h : h * 1.25;
  m.use('beton', k.stone, 1.1);
  archPanel(k, m, out(-0.03)[0], y - 0.06, out(-0.03)[2], w + 0.16, tall + 0.14, 0.07, turn);
  m.use('licht', k.light, 1, 0.55);
  archPanel(k, m, out(0.0)[0], y, out(0.0)[2], w, tall, 0.055, turn);
  m.set({ glow: 0 });
  const n = Math.max(2, Math.round(w / 0.28));
  m.use('metall', DARK);
  for (let i = 1; i < n; i++) m.box(0.028, tall * (k.arch === 'eckig' ? 1 : 0.86), 0.02, { at: out(0.06, -w / 2 + (i * w) / n), rot, bevel: 0 });
  m.box(w, 0.028, 0.02, { at: [out(0.06)[0], y + tall * 0.52, out(0.06)[2]], rot, bevel: 0 });
  m.use('beton', k.stone, 1.12).box(w + 0.26, 0.06, 0.16, { at: [out(0.04)[0], y - 0.1, out(0.04)[2]], rot, bevel: 0.015 });
}

export function block(k: Kit, m: Mesh, x: number, z: number, w: number, d: number, h: number, y = 0.2, pillars = true): void {
  const mud = k.cover === 'lehm';
  m.use('beton', k.stone).box(w + 0.2, 0.36, d + 0.2, { at: [x, y, z], bevel: mud ? 0.12 : 0.04 });
  m.use(k.wallKind, k.wall).box(w, h, d, { at: [x, y, z], ...(mud && { top: [0.94, 0.94] as P2 }), bevel: mud ? 0.1 : 0.04 });
  if (!mud) m.use('beton', k.stone, 1.1).box(w + 0.16, 0.12, d + 0.16, { at: [x, y + h - 0.02, z], bevel: 0.03 }).use('beton', k.trim).box(w + 0.05, 0.07, d + 0.05, { at: [x, y + h - 0.16, z], bevel: 0.01 });
  if (!pillars) return;
  const n = Math.max(1, Math.round(w / 1.15));
  const post = (px: number, pz: number, a: number, b: number): void => void m.share(`pfeiler ${h.toFixed(1)} ${a}`, () => {
    if (mud) m.use('beton', k.wall, 1.04).box(a + 0.1, h + 0.1, b + 0.12, { at: [px, y, pz], top: [0.5, 0.5], bevel: 0.06 });
    else if (k.pillars) m.use('lack', k.trim).box(a, h - 0.4, b, { at: [px, y + 0.36, pz], bevel: 0.015 });
    else m.use(k.wallKind, k.wall, 1.07).box(a * 1.15, h - 0.42, b * 0.8, { at: [px, y + 0.36, pz], bevel: 0.015 });
  });
  for (let i = 0; i <= n; i++) for (const s of SIDES) post(x - w / 2 + 0.1 + (i * (w - 0.2)) / n, z + s * (d / 2 + 0.03), 0.15, 0.1);
  const q = Math.max(1, Math.round(d / 1.3));
  for (let i = 1; i < q; i++) for (const s of SIDES) post(x + s * (w / 2 + 0.03), z - d / 2 + (i * d) / q, 0.1, 0.15);
}

export function doorway(k: Kit, m: Mesh, x: number, z: number, w: number, h: number): void {
  const tall = k.arch === 'eckig' ? h : h * 1.18;
  m.use('beton', k.stone, 1.05).box(w + 0.62, tall + 0.36, 0.2, { at: [x, 0.2, z], bevel: 0.03 });
  m.use('beton', k.trim).box(w + 0.44, 0.07, 0.24, { at: [x, 0.2 + tall + 0.2, z], bevel: 0.01 });
  m.use('beton', k.gold);
  archPanel(k, m, x, 0.2, z + 0.08, w + 0.14, tall + 0.08, 0.05, 0);
  m.use('holz', k.door);
  archPanel(k, m, x, 0.2, z + 0.1, w, tall, 0.06, 0);
  m.use('metall', DARK).box(0.025, tall * 0.9, 0.02, { at: [x, 0.2, z + 0.165], bevel: 0 });
  for (const s of SIDES) {
    m.use('metall', k.gold).box(0.04, 0.2, 0.03, { at: [x + s * 0.08, 0.2 + tall * 0.42, z + 0.17], bevel: 0 });
    if (k.cover === 'lehm') m.use('holz', '#5b4028').cylinder(0.07, 0.06, h + 0.4, 9, { at: [x + s * (w / 2 + 0.34), 0.2, z + 0.42] });
    else m.use('beton', k.pillars ? k.trim : k.wall, 1.08).cylinder(0.1, 0.085, h + 0.3, 14, { at: [x + s * (w / 2 + 0.34), 0.2, z + 0.42] }).use('beton', k.stone, 1.1).cylinder(0.14, 0.12, 0.08, 14, { at: [x + s * (w / 2 + 0.34), 0.42 + h, z + 0.42] });
  }
  roof(k, m, x, h + 0.56, z + 0.3, w + 0.8, 0.5, 0.36, 0.16);
}

const lamps = (k: Kit, m: Mesh, points: [number, number][]): void => {
  m.set({ late: true });
  for (const [x, z] of points) m.share('laterne', () => {
    if (k.cover === 'pagode') {
      // Steinlaterne
      m.use('beton', k.stone).cylinder(0.15, 0.12, 0.12, 6, { at: [x, 0.2, z] }).cylinder(0.06, 0.06, 0.5, 8, { at: [x, 0.3, z] }).cylinder(0.17, 0.17, 0.07, 6, { at: [x, 0.8, z] });
      m.use('licht', k.lamp, 1, 0.9).box(0.16, 0.18, 0.16, { at: [x, 0.87, z], bevel: 0 }).set({ glow: 0 });
      m.use('beton', k.stone, 0.9).lathe([[0.27, 0], [0.14, 0.12], [0.03, 0.2], [0, 0.26]], 6, { at: [x, 1.05, z] });
      return;
    }
    m.use('metall', DARK).cylinder(0.05, 0.035, 0.95, 7, { at: [x, 0.2, z] });
    m.use('licht', k.lamp, 1, 0.9).lathe([[0.03, 0], [0.1, 0.05], [0.13, 0.15], [0.07, 0.25], [0.02, 0.3]], 6, { at: [x, 1.13, z] }).set({ glow: 0 });
    m.use('metall', k.gold).cylinder(0.09, 0.02, 0.08, 6, { at: [x, 1.42, z], bevel: 0 });
  });
  m.set({ late: false });
};

/* ---------- Wahrzeichen über dem Hauptquartier ---------- */

function crown(k: Kit, m: Mesh): void {
  const [x, z] = [-1.15, -1.0];
  switch (k.crown) {
    case 'kuppel': {
      block(k, m, x, z, 3.3, 3.1, 0.6, 2.1, false);
      parapet(k, m, x, 2.68, z, 3.3, 3.1, false);
      dome(k, m, x, 2.66, z, 1.3, { drum: 0.5, ribs: 20 });
      for (const sx of SIDES) for (const sz of SIDES) {
        m.use(k.wallKind, k.wall).cylinder(0.24, 0.22, 1.1, 12, { at: [x + sx * 1.5, 2.6, z + sz * 1.4] });
        dome(k, m, x + sx * 1.5, 3.7, z + sz * 1.4, 0.27, { drum: 0.03, ribs: 8 });
      }
      return;
    }
    case 'weiss': {
      block(k, m, x, z, 3.3, 3.1, 0.75, 2.1);
      parapet(k, m, x, 2.82, z, 3.3, 3.1, false);
      dome(k, m, x, 2.8, z, 1.15, { drum: 0.42, paint: k.wall, ribs: 0 });
      for (const sx of SIDES) dome(k, m, x + sx * 1.18, 2.8, z + 0.95, 0.38, { drum: 0.16, paint: k.wall, ribs: 0 });
      m.use('beton', k.stone, 1.1).box(1.3, 1.25, 0.3, { at: [x, 2.1, z + 1.68], bevel: 0.03 });
      m.use('beton', k.trim);
      archPanel(k, m, x, 2.15, z + 1.82, 0.95, 1.05, 0.04, 0);
      return;
    }
    case 'kiosk': {
      block(k, m, x, z, 3.3, 3.1, 1.1, 2.1);
      for (const px of [-2.1, -1.15, -0.2]) window(k, m, px, 2.5, 0.56, 0.5, 0.42);
      parapet(k, m, x, 3.16, z, 3.3, 3.1, false);
      for (const sx of SIDES) for (const sz of SIDES) kiosk(k, m, x + sx * 1.3, 3.36, z + sz * 1.2, 0.34);
      dome(k, m, x, 3.15, z, 0.95, { drum: 0.34 });
      return;
    }
    case 'zwiebel': {
      block(k, m, x, z, 3.3, 3.1, 1.1, 2.1);
      for (const px of [-2.0, -0.3]) window(k, m, px, 2.55, 0.56, 0.5, 0.44);
      hip(k, m, x, 3.36, z, 3.3, 3.1, 0.75, 0.2, 0);
      // Mittelturm mit steilem Zeltdach und Uhr, daneben bauchige Hauben
      m.use(k.wallKind, k.wall).box(1.25, 1.5, 1.25, { at: [x, 3.5, z], bevel: 0.03 });
      m.use('beton', k.stone, 1.1).box(1.45, 0.12, 1.45, { at: [x, 4.98, z], bevel: 0.02 });
      m.use('lack', '#efe9d6').cylinder(0.36, 0.36, 0.05, 20, { at: [x, 4.4, z + 0.63], rot: FORWARD, bevel: 0 });
      m.use('metall', DARK).box(0.03, 0.28, 0.02, { at: [x, 4.4, z + 0.69], bevel: 0 }).box(0.2, 0.03, 0.02, { at: [x + 0.08, 4.39, z + 0.69], bevel: 0 });
      m.use('blech', k.roof).lathe([[0.86, 0], [0.5, 0.5], [0.16, 1.35], [0, 1.4]], 8, { at: [x, 5.08, z], rot: [0, PI / 8, 0] });
      m.use('metall', k.gold).lathe([[0.03, 0], [0.11, 0.09], [0.03, 0.18], [0.01, 0.6], [0, 0.61]], 10, { at: [x, 6.42, z] });
      for (const s of SIDES) dome({ ...k, dome: 'bauchig' }, m, x + s * 1.25, 3.55, z + 0.95, 0.34, { drum: 0.35, paint: k.gold, ribs: 10 });
      return;
    }
    case 'pagode': {
      block(k, m, x, z, 3.3, 3.1, 1.0, 2.1);
      for (const px of [-2.0, -1.15, -0.3]) window(k, m, px, 2.45, 0.56, 0.55, 0.42);
      hip(k, m, x, 3.24, z, 3.3, 3.1, 0.55, 0.62, 0.46);
      m.use(k.wallKind, k.wall).box(2.1, 0.85, 1.95, { at: [x, 3.6, z], bevel: 0.02 });
      for (let i = 0; i < 6; i++) m.use('holz', k.trim).box(0.08, 0.8, 0.05, { at: [x - 0.95 + i * 0.38, 3.62, z + 0.99], bevel: 0 });
      hip(k, m, x, 4.44, z, 2.1, 1.95, 0.5, 0.52, 0.42);
      m.use(k.wallKind, k.wall).box(1.15, 0.6, 1.05, { at: [x, 4.8, z], bevel: 0.02 });
      hip(k, m, x, 5.4, z, 1.15, 1.05, 0.75, 0.42, 0.4);
      m.use('metall', k.gold).lathe([[0.04, 0], [0.12, 0.08], [0.04, 0.16], [0.09, 0.3], [0.03, 0.4], [0.01, 0.75], [0, 0.76]], 10, { at: [x, 6.1, z] });
      return;
    }
    case 'glas': {
      // Glasatrium in Stahlrahmen mit Ziegeldach daneben
      m.use('beton', k.stone, 1.1).box(3.3, 0.14, 3.1, { at: [x, 2.1, z], bevel: 0.02 });
      m.use('glas', '#17303b').box(2.9, 1.5, 2.7, { at: [x, 2.2, z], top: [0.94, 0.94], bevel: 0.01 });
      for (let i = 0; i <= 6; i++) for (const s of SIDES) {
        m.use('metall', '#c9ced0').box(0.05, 1.52, 0.05, { at: [x + (-1.45 + (i * 2.9) / 6) * 0.98, 2.2, z + s * 1.33], rot: [s * -0.055, 0, 0], bevel: 0 });
        m.box(0.05, 1.52, 0.05, { at: [x + s * 1.43, 2.2, z + (-1.35 + (i * 2.7) / 6) * 0.98], rot: [0, 0, s * 0.055], bevel: 0 });
      }
      for (const y of [2.7, 3.2]) for (const s of SIDES) m.box(2.85, 0.04, 0.05, { at: [x, y, z + s * 1.34], bevel: 0 }).box(0.05, 0.04, 2.65, { at: [x + s * 1.43, y, z], bevel: 0 });
      gable(k, m, x, 3.7, z, 2.9, 2.7, 0.95, 0.3);
      m.use('metall', '#c9ced0').cylinder(0.05, 0.03, 1.4, 8, { at: [x + 1.1, 4.5, z] });
      return;
    }
    case 'windturm': {
      block(k, m, x, z, 3.3, 3.1, 0.9, 2.1);
      for (const px of [-2.0, -1.15, -0.3]) window(k, m, px, 2.4, 0.56, 0.45, 0.4);
      parapet(k, m, x, 2.98, z, 3.3, 3.1, true);
      dome(k, m, x + 0.35, 2.96, z + 0.15, 1.0, { drum: 0.36, paint: k.gold, ribs: 18 });
      for (const [tx, tz, h] of [[-2.35, -2.1, 2.3], [-2.35, 0.1, 1.7]] as const) {
        m.use(k.wallKind, k.wall).box(0.75, h, 0.75, { at: [tx, 2.95, tz], top: [0.94, 0.94], bevel: 0.03 });
        for (const s of SIDES) for (const i of [-1, 0, 1]) m.use('metall', '#2a2118').box(0.11, h * 0.42, 0.02, { at: [tx + i * 0.2, 2.95 + h * 0.5, tz + s * 0.365], bevel: 0 }).box(0.02, h * 0.42, 0.11, { at: [tx + s * 0.365, 2.95 + h * 0.5, tz + i * 0.2], bevel: 0 });
        m.use('beton', k.stone, 1.1).box(0.86, 0.09, 0.86, { at: [tx, 2.95 + h, tz], bevel: 0.02 });
        m.use('holz', '#6b4a2c').rod([tx - 0.55, 3.1 + h * 0.78, tz], [tx + 0.55, 3.1 + h * 0.78, tz], 0.025, 5);
      }
      return;
    }
    case 'lehm': {
      // Gestufter Lehmturm mit Balkenköpfen
      for (const [w, d, h, y] of [[3.3, 3.1, 1.2, 2.0], [2.2, 2.0, 1.2, 3.15], [1.2, 1.1, 1.3, 4.3]] as const) {
        m.use('beton', k.wall).box(w, h + 0.1, d, { at: [x, y, z], top: [0.86, 0.86], bevel: 0.14 });
        m.use('holz', '#5b4028');
        for (const s of SIDES) for (let i = 0; i < Math.round(w * 2.2); i++) {
          const px = x - w * 0.44 + (i * w * 0.88) / Math.max(1, Math.round(w * 2.2) - 1);
          m.rod([px, y + h * 0.55, z + s * d * 0.4], [px, y + h * 0.55, z + s * (d * 0.5 + 0.2)], 0.03, 5);
        }
        for (const sx of SIDES) for (const sz of SIDES) m.use('beton', k.wall, 1.05).cylinder(0.17, 0.04, 0.55, 8, { at: [x + sx * w * 0.38, y + h - 0.05, z + sz * d * 0.38] });
      }
      m.use('beton', k.wall, 1.05).cylinder(0.24, 0.05, 0.8, 9, { at: [x, 5.6, z] });
      m.use('metall', k.gold).lathe([[0.05, 0], [0.09, 0.1], [0, 0.22]], 9, { at: [x, 6.35, z] });
      for (const px of [-1.9, -0.4]) window(k, m, px, 2.45, 0.5, 0.35, 0.4);
      return;
    }
    default: {
      // Kolonialbau mit Glockengiebel und Eckturm
      block(k, m, x, z, 3.3, 3.1, 1.1, 2.1);
      for (const px of [-2.0, -0.3]) window(k, m, px, 2.5, 0.56, 0.5, 0.46);
      hip(k, m, x, 3.36, z, 3.3, 3.1, 0.75, 0.3, 0);
      m.use(k.wallKind, k.wall).box(1.5, 1.7, 0.3, { at: [x, 2.3, z + 1.62], bevel: 0.03 });
      m.use(k.wallKind, k.wall);
      archPanel({ ...k, arch: 'rund' }, m, x, 3.95, z + 1.48, 1.3, 0.95, 0.28, 0);
      m.use('metall', '#0f0d0b');
      archPanel({ ...k, arch: 'rund' }, m, x, 3.95, z + 1.75, 0.5, 0.62, 0.03, 0);
      m.use('metall', k.gold).lathe([[0.2, 0], [0.15, 0.12], [0.1, 0.24], [0.02, 0.28]], 12, { at: [x, 4.08, z + 1.72] });
      m.use('beton', k.trim).box(1.7, 0.08, 0.36, { at: [x, 3.9, z + 1.62], bevel: 0.01 });
      return;
    }
  }
}

/* ---------- Kraftwerke ---------- */

function solarField(m: Mesh, x: number, y: number, z: number, w: number, tilt = 0.5): void {
  m.group({ at: [x, y, z], rot: [tilt, 0, 0] }, () => {
    m.use('metall', '#9aa1a3').box(w + 0.06, 0.05, 0.84, { bevel: 0.01 });
    m.use('glas', '#122a55').box(w, 0.02, 0.78, { at: [0, 0.05, 0], bevel: 0 });
    m.use('metall', '#b9c0c2');
    const n = Math.round(w / 0.3);
    for (let i = 1; i < n; i++) m.box(0.012, 0.012, 0.78, { at: [-w / 2 + (i * w) / n, 0.066, 0], bevel: 0 });
    for (const dz of [-0.13, 0.13]) m.box(w, 0.012, 0.012, { at: [0, 0.066, dz], bevel: 0 });
    return m;
  });
  for (const s of SIDES) m.use('metall', STEEL).rod([x + s * w * 0.36, 0.2, z], [x + s * w * 0.36, y + 0.02, z], 0.03, 5);
}

const transformer = (m: Mesh, x: number, z: number): void => {
  m.use('blech', '#70796f').box(0.6, 0.85, 0.62, { at: [x, 0.2, z], bevel: 0.04 });
  for (let i = 0; i < 5; i++) m.use('metall', STEEL).box(0.05, 0.6, 0.66, { at: [x + 0.33, 0.3, z - 0.22 + i * 0.11 - 0.0], bevel: 0 });
  for (const dx of [-0.16, 0.16]) for (let i = 0; i < 3; i++) m.use('beton', '#7c4433').cylinder(0.07 - i * 0.008, 0.07 - i * 0.008, 0.06, 8, { at: [x + dx, 1.05 + i * 0.09, z], bevel: 0 });
};

/** Alle Kraftwerke stehen auf 6 × 6 Einheiten. Drehende Teile heißen `spin0`, `spin1` … und drehen sich um ihre Längsachse. */
function plant(k: Kit): ModelSource {
  const m = thrifty();
  slab(m, 5.7);
  const parts: Part[] = [{ name: 'body', mesh: m }];
  const o: Partial<SurfaceSpec> = {};
  const hall = (x: number, z: number, w: number, d: number, h: number): void => {
    block(k, m, x, z, w, d, h);
    roof(k, m, x, h + 0.34, z, w, d, 0.62, 0.22);
    for (let i = 0; i < Math.floor(w / 1.3); i++) window(k, m, x - w / 2 + 0.75 + i * 1.05, 0.72, z + d / 2 + 0.02, 0.5, 0.42);
    doorway(k, m, x + w / 2 - 0.75, z + d / 2 + 0.02, 0.7, 0.85);
  };
  switch (k.power) {
    case 'wind': {
      hall(0.2, 1.55, 3.6, 1.3, 1.1);
      const blades = (r: number): Mesh => {
        const b = thrifty();
        b.use('lack', '#eceee9').lathe([[0.02, -0.2], [0.14, -0.05], [0.16, 0.14], [0.1, 0.26], [0, 0.3]], 14, { rot: FORWARD });
        for (let i = 0; i < 3; i++) b.group({ rot: [0, 0, (i * PI * 2) / 3] }, () => {
          b.use('lack', '#eceee9').loft([[-0.09, -0.03], [0.13, -0.03], [0.13, 0.03], [-0.09, 0.03]], 0.08, [[-0.02, -0.01], [0.05, -0.01], [0.05, 0.01], [-0.02, 0.01]], r, { bevel: 0 });
          b.use('lack', '#c23a2a').box(0.09, r * 0.09, 0.035, { at: [0.022, r * 0.8, 0], bevel: 0 });
          return b;
        });
        return b;
      };
      [[-1.75, -1.35, 5.4, 1.75], [0.35, -1.9, 6.3, 1.95], [2.1, -0.75, 4.7, 1.55]].forEach(([x, z, h, r], i) => {
        m.use('lack', '#e6e9e5').cylinder(0.2, 0.1, h!, 18, { at: [x!, 0.2, z!], bevel: 0.01 }).box(0.34, 0.32, 0.85, { at: [x!, h! + 0.1, z! - 0.05], bevel: 0.08 });
        m.use('beton', k.stone).cylinder(0.42, 0.38, 0.16, 18, { at: [x!, 0.2, z!] });
        m.use('lack', 'T').cylinder(0.205, 0.19, 0.2, 18, { at: [x!, 0.8, z!], bevel: 0 });
        parts.push({ name: `spin${i}`, mesh: blades(r!), at: [x!, h! + 0.26, z! + 0.52] });
      });
      for (const x of [-2.2, -1.75]) m.use('blech', '#d9dcd6').box(0.36, 0.8, 0.7, { at: [x, 0.2, 1.3], bevel: 0.03 }).use('licht', '#7dffb0', 1, 0.8).box(0.2, 0.05, 0.02, { at: [x, 0.85, 1.66], bevel: 0 }).set({ glow: 0 });
      o.place = Object.fromEntries(parts.slice(1).map((p) => [p.name, p.at!]));
      o.alone = parts.slice(1).map((p) => p.name);
      break;
    }
    case 'solarturm': {
      // Empfängerturm, ringsum Spiegel
      m.use('beton', k.wall).cylinder(0.62, 0.36, 4.6, 20, { at: [0, 0.2, -0.6], bevel: 0.03 });
      for (let i = 0; i < 4; i++) m.use('beton', k.stone, 1.05).cylinder(0.6 - i * 0.055, 0.6 - i * 0.055, 0.08, 20, { at: [0, 1.0 + i * 1.0, -0.6], bevel: 0.01 });
      m.use('licht', '#fff3c0', 1, 1.9).cylinder(0.4, 0.4, 0.75, 20, { at: [0, 4.85, -0.6], bevel: 0 }).set({ glow: 0 });
      m.use('metall', k.gold).cylinder(0.5, 0.5, 0.09, 20, { at: [0, 4.78, -0.6] }).cylinder(0.5, 0.3, 0.16, 20, { at: [0, 5.6, -0.6] });
      for (let r = 0; r < 2; r++) for (let i = 0; i < 9 + r * 4; i++) {
        const a = PI * 0.5 + ((i + 0.5) / (9 + r * 4)) * PI * 1.62 + 0.3;
        const d = 1.5 + r * 0.95;
        const [x, z] = [Math.sin(a) * d, -0.6 + Math.cos(a) * d];
        if (Math.abs(x) > 2.65 || Math.abs(z) > 2.65) continue;
        m.use('metall', STEEL).cylinder(0.04, 0.03, 0.5, 6, { at: [x, 0.2, z] });
        m.group({ at: [x, 0.78, z], rot: [0, a, 0] }, () => m.use('glas', '#9fc3d6').box(0.62, 0.52, 0.03, { at: [0, -0.24, 0], rot: [-0.45, 0, 0], bevel: 0.005 }).use('metall', DARK).box(0.66, 0.04, 0.05, { at: [0, -0.02, 0.02], rot: [-0.45, 0, 0], bevel: 0 }));
      }
      hall(1.0, 1.9, 2.6, 1.1, 0.95);
      break;
    }
    case 'solarpark':
    case 'lehmsolar': {
      const mud = k.power === 'lehmsolar';
      if (mud) {
        block(k, m, -0.9, -1.2, 3.3, 2.4, 1.6);
        mudRoof(k, m, -0.9, 1.94, -1.2, 3.1, 2.25, 0.6);
        for (const z of [-1.85, -0.9]) solarField(m, -0.9, 2.45, z, 2.6, 0.42);
        solarField(m, -1.2, 0.95, 1.6, 2.4);
        solarField(m, 1.75, 0.95, -1.7, 1.5);
        solarField(m, 1.75, 0.95, -0.4, 1.5);
        for (const x of [0.9, 1.7]) m.use('beton', k.wall).cylinder(0.42, 0.36, 1.1, 14, { at: [x, 0.2, 1.7], bevel: 0.1 }).use('holz', '#8f7046').cylinder(0.56, 0.04, 0.5, 14, { at: [x, 1.28, 1.7], bevel: 0 });
        doorway(k, m, -0.9, 0.05, 0.75, 1.0);
      } else {
        for (const z of [-2.1, -1.05, 0]) for (const x of [-1.45, 0.75]) solarField(m, x, 0.95, z, 2.0);
        hall(-0.6, 1.75, 3.2, 1.3, 1.1);
        for (let i = 0; i < 3; i++) m.use('blech', '#cfd3cd').box(0.5, 0.9, 0.55, { at: [2.4, 0.2, -2.2 + i * 0.75], bevel: 0.03 });
      }
      transformer(m, 2.3, 1.6);
      break;
    }
    case 'damm': {
      // Bogenstaumauer mit See dahinter, Überläufen und Turbinenhaus
      m.use('beton', k.stone, 0.85).box(5.4, 1.9, 0.5, { at: [0, 0.2, -2.55], bevel: 0.05 });
      for (const s of SIDES) m.box(0.5, 1.9, 2.2, { at: [s * 2.55, 0.2, -1.7], bevel: 0.05 });
      m.use('glas', '#1c5a6e').box(4.7, 0.06, 1.75, { at: [0, 1.82, -1.6], bevel: 0 });
      const N = 9;
      for (let i = 0; i < N; i++) {
        const a = ((i - (N - 1) / 2) / N) * 1.5;
        const [x, z] = [Math.sin(a) * 3.7, 2.9 - Math.cos(a) * 3.55];
        m.use('beton', k.wall, 0.95 + (i % 2) * 0.05).box(0.68, 2.15, 0.75, { at: [x, 0.2, z], rot: [0, -a, 0], top: [1, 0.45], shift: [0, -0.18], bevel: 0.02 });
        m.use('beton', k.stone, 1.1).box(0.7, 0.1, 0.5, { at: [x, 2.34, z - 0.18], rot: [0, -a, 0], bevel: 0.01 });
        if (i % 2 && i > 1 && i < 7) {
          m.use('metall', DARK).box(0.42, 0.4, 0.1, { at: [x, 1.9, z + 0.02], rot: [0, -a, 0], bevel: 0 });
          m.use('glas', '#d5ecf2').box(0.36, 1.75, 0.05, { at: [x, 0.25, z + 0.36], rot: [-0.2, -a, 0], bevel: 0 });
        }
      }
      m.use('glas', '#2b7387').box(3.6, 0.05, 1.0, { at: [0, 0.2, 0.55], bevel: 0 });
      hall(-0.2, 1.95, 3.8, 1.1, 0.95);
      transformer(m, 2.35, 1.4);
      for (const s of SIDES) m.use('metall', '#7d8684').cylinder(0.16, 0.16, 1.4, 12, { at: [s * 1.2, 0.45, 0.1], rot: FORWARD });
      break;
    }
    case 'fusion': {
      // Ringreaktor mit Magnetspulen
      m.use('beton', k.stone).cylinder(2.15, 2.05, 0.4, 36, { at: [0, 0.2, -0.65] });
      const ring = Array.from({ length: 15 }, (_, i): P2 => [1.35 + Math.cos((i / 14) * PI * 2) * 0.52, 1.2 + Math.sin((i / 14) * PI * 2) * 0.58]);
      m.use('metall', '#9aa4a8').lathe(ring.reverse(), 36, { at: [0, 0.1, -0.65] });
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * PI * 2;
        m.group({ at: [0, 0.1, -0.65], rot: [0, a, 0] }, () => {
          m.use('lack', '#d5dad9').box(0.22, 1.35, 0.13, { at: [0, 0.55, 1.93], bevel: 0.03 }).box(0.22, 0.13, 1.2, { at: [0, 1.76, 1.35], bevel: 0.03 }).box(0.22, 1.35, 0.13, { at: [0, 0.55, 0.77], bevel: 0.03 });
          m.use('metall', '#b7793c').box(0.1, 1.1, 0.06, { at: [0, 0.66, 2.02], bevel: 0 });
          return m;
        });
        m.use('licht', '#8fe3ff', 1, 1.5).box(0.18, 0.05, 0.05, { at: [Math.sin(a + 0.22) * 1.88, 1.3, -0.65 + Math.cos(a + 0.22) * 1.88], rot: [0, a + 0.22, 0], bevel: 0 }).set({ glow: 0 });
      }
      m.use('licht', '#c9f2ff', 1, 1.7).cylinder(0.42, 0.42, 1.8, 20, { at: [0, 0.6, -0.65], bevel: 0 }).set({ glow: 0 });
      m.use('metall', '#cfd5d6').cylinder(0.56, 0.5, 0.25, 20, { at: [0, 2.3, -0.65] }).cylinder(0.2, 0.16, 0.7, 12, { at: [0, 2.5, -0.65] });
      hall(-0.4, 2.1, 3.0, 1.05, 0.9);
      transformer(m, 2.3, 2.0);
      break;
    }
    case 'biogas': {
      for (const [x, z, r] of [[-1.35, -1.35, 1.3], [1.4, -1.2, 1.15]] as const) {
        m.use('beton', k.wall).cylinder(r, r, 1.0, 30, { at: [x, 0.2, z], bevel: 0.03 });
        for (let i = 0; i < 12; i++) m.use('metall', STEEL).box(0.05, 1.0, 0.05, { at: [x + Math.sin((i / 12) * PI * 2) * (r + 0.02), 0.2, z + Math.cos((i / 12) * PI * 2) * (r + 0.02)], rot: [0, (i / 12) * PI * 2, 0], bevel: 0 });
        m.use('stoff', '#4e7f49').lathe(Array.from({ length: 10 }, (_, i): P2 => [Math.max(0.01, Math.cos((i / 9) * PI * 0.5)) * (r + 0.05), Math.sin((i / 9) * PI * 0.5) * r * 0.82]), 28, { at: [x, 1.18, z] });
        m.use('lack', 'T').cylinder(r + 0.06, r + 0.06, 0.09, 30, { at: [x, 1.14, z], bevel: 0 });
      }
      pipe(m, [[-1.35, 2.2, -1.35], [-1.35, 2.5, -1.35], [0.1, 2.5, -1.35], [0.1, 0.8, -0.2], [0.1, 0.8, 1.0]], 0.09, '#d6b13a');
      pipe(m, [[1.4, 2.05, -1.2], [1.4, 2.5, -1.2], [0.1, 2.5, -1.35]], 0.09, '#d6b13a');
      hall(-0.5, 1.7, 3.3, 1.35, 1.1);
      m.use('erde', '#5f6b2c').box(1.1, 0.45, 0.9, { at: [2.0, 0.2, 0.75], top: [0.6, 0.55], bevel: 0.12 });
      m.use('metall', '#8f9694').cylinder(0.16, 0.13, 2.3, 12, { at: [2.45, 0.2, 2.1] });
      break;
    }
    case 'gas': {
      for (const [x, z] of [[-1.55, -1.45], [1.55, -1.45]] as const) {
        m.use('lack', '#d3d5cd').cylinder(1.12, 1.12, 1.7, 30, { at: [x, 0.2, z], bevel: 0.03 }).lathe([[1.12, 0], [0.75, 0.28], [0, 0.42]], 30, { at: [x, 1.88, z] });
        m.use('lack', k.trim).cylinder(1.13, 1.13, 0.2, 30, { at: [x, 1.35, z], bevel: 0 });
        for (let i = 0; i < 9; i++) m.use('metall', STEEL).box(0.24, 0.04, 0.12, { at: [x + Math.sin(-0.8 + i * 0.22) * 1.2, 0.35 + i * 0.18, z + Math.cos(-0.8 + i * 0.22) * 1.2], rot: [0, -0.8 + i * 0.22, 0], bevel: 0 });
      }
      for (const x of [-0.42, 0.42]) {
        m.use('beton', k.brick).cylinder(0.32, 0.24, 4.4, 18, { at: [x, 0.2, -2.35], bevel: 0.02 });
        for (const y of [3.4, 4.1]) m.use('lack', y > 4 ? '#c9402e' : '#e9e6da').cylinder(0.285 - y * 0.008, 0.285 - y * 0.008, 0.32, 18, { at: [x, y, -2.35], bevel: 0 });
      }
      hall(-0.2, 1.35, 4.2, 1.7, 1.3);
      pipe(m, [[-1.55, 0.7, -0.4], [-1.55, 0.7, 0.2], [0, 0.7, 0.2], [0, 0.7, 0.5]], 0.12, '#d6b13a');
      transformer(m, 2.4, 0.9);
      o.soot = [-0.42, 0.42].map((x) => ({ part: 'body', at: [x, 4.7, -2.35] as P3, radius: 0.5, strength: 0.8 }));
      break;
    }
    default: {
      // Erdwärme: Bohrköpfe, Abscheider, Dampftürme und gewundene Rohre
      for (const x of [-1.9, -0.75]) {
        m.use('lack', '#c3c8c2').cylinder(0.42, 0.42, 2.0, 20, { at: [x, 0.7, -1.7] }).lathe([[0.42, 0], [0.3, 0.2], [0, 0.28]], 20, { at: [x, 2.7, -1.7] });
        for (let i = 0; i < 4; i++) m.use('metall', STEEL).rod([x + Math.sin(i * 1.57 + 0.78) * 0.4, 0.2, -1.7 + Math.cos(i * 1.57 + 0.78) * 0.4], [x + Math.sin(i * 1.57 + 0.78) * 0.4, 0.9, -1.7 + Math.cos(i * 1.57 + 0.78) * 0.4], 0.05, 5);
        m.use('lack', k.trim).cylinder(0.43, 0.43, 0.12, 20, { at: [x, 1.9, -1.7], bevel: 0 });
      }
      for (const [x, z] of [[0.95, -1.9], [2.0, -1.55]] as const) {
        m.use('beton', k.wall).lathe([[0.62, 0], [0.5, 0.9], [0.42, 1.9], [0.48, 2.7], [0.42, 2.7], [0.36, 1.9]], 24, { at: [x, 0.2, z] });
        m.use('metall', '#0d0e0e').cylinder(0.4, 0.4, 0.02, 18, { at: [x, 2.72, z], bevel: 0 });
      }
      for (let i = 0; i < 4; i++) {
        const z = -0.75 + i * 0.24;
        pipe(m, [[-2.5, 0.55, z], [-1.4, 0.55, z], [-1.4, 1.05, z], [-0.8, 1.05, z], [-0.8, 0.55, z], [2.4, 0.55, z]], 0.07, i % 2 ? '#c9cfca' : '#b98a4a');
      }
      for (const x of [-2.3, 2.3]) {
        m.use('metall', DARK).cylinder(0.2, 0.16, 0.6, 12, { at: [x, 0.2, 0.75] });
        m.use('lack', '#c9402e').lathe([[0.2, 0], [0.24, 0.03], [0.2, 0.06]], 14, { at: [x, 0.9, 0.75] });
      }
      hall(-0.1, 1.75, 3.9, 1.35, 1.1);
    }
  }
  floodlight(m, -2.6, -2.6, 2.6);
  lamps(k, m, [[-2.4, 2.6], [2.45, 2.6]]);
  flag(m, 2.55, 2.3, 0.2, 3.8);
  return make(k, 'kraftwerk', parts, { decals: [band('body', [-0.4, 1.2, 2.62], [2.2, 0.12])], ...o });
}

/* ---------- Türme mit Laser oder Railgun ---------- */

function beamTower(k: Kit): ModelSource {
  const m = thrifty();
  slab(m, 3.7);
  m.use('beton', k.stone).cylinder(1.6, 1.5, 0.4, 8, { at: [0, 0.2, 0], rot: [0, PI / 8, 0], bevel: 0.05 });
  m.use(k.wallKind, k.wall).cylinder(1.35, 1.0, 2.2, 8, { at: [0, 0.55, 0], rot: [0, PI / 8, 0], bevel: 0.04 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2;
    if (k.tower === 'raketen') break;
    m.use('metall', '#d0d5d5').rod([Math.sin(a) * 1.36, 0.55, Math.cos(a) * 1.36], [Math.sin(a) * 1.01, 2.72, Math.cos(a) * 1.01], 0.06, 6);
    m.use('licht', k.tower === 'licht' ? '#8dffb8' : '#8fdcff', 1, 1).box(0.4, 0.06, 0.03, { at: [Math.sin(a + PI / 8) * 1.02, 2.1, Math.cos(a + PI / 8) * 1.02], rot: [0, a + PI / 8, 0], bevel: 0 }).set({ glow: 0 });
  }
  m.use('beton', k.stone).cylinder(1.1, 1.28, 0.3, 8, { at: [0, 2.6, 0], rot: [0, PI / 8, 0], bevel: 0.04 });
  m.use('metall', DARK).cylinder(0.95, 0.9, 0.12, 24, { at: [0, 2.92, 0] });
  m.use('metall', k.door).box(0.6, 0.95, 0.1, { at: [0, 0.2, 1.42], rot: [-0.14, 0, 0], bevel: 0.03 });
  for (const s of SIDES) m.use('blech', '#c7ccca').box(0.5, 0.8, 0.9, { at: [s * 1.55, 0.2, -0.9], bevel: 0.04 }).use('metall', DARK).box(0.3, 0.05, 0.6, { at: [s * 1.55, 1.0, -0.9], bevel: 0 });
  const top = thrifty();
  top.use('metall', STEEL).cylinder(0.94, 0.88, 0.14, 24, { at: [0, -0.02, 0] });
  top.use('lack', k.gun).box(1.7, 0.62, 1.7, { at: [0, 0.1, -0.25], top: [0.7, 0.72], bevel: 0.06 });
  for (const s of SIDES) {
    top.use('metall', '#454c50').box(0.24, 0.75, 1.0, { at: [s * 0.62, 0.3, -0.1], top: [0.9, 0.6], bevel: 0.04 });
    for (let i = 0; i < 6; i++) top.use('metall', '#7d868a').box(0.3, 0.55, 0.04, { at: [s * 0.95, 0.2, -0.75 + i * 0.17], bevel: 0 });
  }
  top.use('metall', STEEL).cylinder(0.09, 0.06, 0.52, 10, { at: [0, 0.68, -0.75] });
  const gun = thrifty();
  if (k.tower === 'raketen') {
    // Zwei Startkästen mit je vier Lenkraketen
    gun.use('metall', STEEL).cylinder(0.12, 0.12, 1.5, 12, { at: [0.75, 0.05, -0.2], rot: [0, 0, PI / 2] });
    for (const s of SIDES) {
      gun.use('lack', k.gun).box(0.62, 0.72, 1.75, { at: [s * 0.72, -0.31, 0.1], bevel: 0.04 });
      for (const z of [-0.62, 0.1, 0.8]) gun.use('lack', k.gunDark).box(0.67, 0.77, 0.08, { at: [s * 0.72, -0.335, z], bevel: 0.015 });
      for (const dx of [-0.15, 0.15]) for (const dy of [-0.12, 0.22]) {
        gun.use('metall', '#0b0b0b').cylinder(0.125, 0.125, 0.02, 14, { at: [s * 0.72 + dx, dy, 0.975], rot: FORWARD, bevel: 0 });
        gun.use('lack', '#e4e0d2').lathe([[0.095, 0], [0.07, 0.1], [0, 0.19]], 12, { at: [s * 0.72 + dx, dy, 0.96], rot: FORWARD });
      }
    }
    gun.use('lack', k.gunDark).box(0.42, 0.34, 0.4, { at: [0, -0.1, 0.1], bevel: 0.04 });
    gun.use('glas', '#2f6f8c').cylinder(0.1, 0.1, 0.03, 14, { at: [0, 0.08, 0.31], rot: FORWARD, bevel: 0 });
  } else if (k.tower === 'licht') {
    gun.use('lack', k.gun).cylinder(0.42, 0.42, 1.1, 24, { at: [0, 0.05, -0.55], rot: FORWARD, bevel: 0.04 });
    gun.use('metall', '#d0d5d5').cylinder(0.46, 0.46, 0.12, 24, { at: [0, 0.05, 0.42], rot: FORWARD, bevel: 0.02 });
    gun.use('glas', '#0d3a24').cylinder(0.36, 0.36, 0.03, 24, { at: [0, 0.05, 0.54], rot: FORWARD, bevel: 0 });
    gun.use('licht', '#7dffae', 1, 1.6).cylinder(0.14, 0.14, 0.03, 18, { at: [0, 0.05, 0.56], rot: FORWARD, bevel: 0 }).set({ glow: 0 });
    for (const s of SIDES) gun.use('metall', DARK).cylinder(0.09, 0.09, 0.5, 10, { at: [s * 0.52, 0.25, 0.0], rot: FORWARD });
  } else {
    gun.use('lack', k.gun).box(0.5, 0.46, 1.1, { at: [0, -0.18, -0.35], bevel: 0.05 });
    for (const s of SIDES) gun.use('lack', k.gun, 1.1).box(0.13, 0.26, 2.5, { at: [s * 0.13, -0.08, 0.95], bevel: 0.03 }).use('metall', '#a9b2b6').box(0.03, 0.05, 2.5, { at: [s * 0.05, 0.02, 0.95], bevel: 0 });
    for (let i = 0; i < 4; i++) {
      gun.use('metall', '#50585c').box(0.42, 0.34, 0.12, { at: [0, -0.12, 0.42 + i * 0.5], bevel: 0.025 });
      gun.use('licht', '#8fdcff', 1, 1.2).box(0.05, 0.03, 0.32, { at: [0, 0.03, 0.68 + i * 0.5], bevel: 0 }).set({ glow: 0 });
    }
    gun.use('metall', '#50575a').box(0.42, 0.34, 0.12, { at: [0, -0.12, 2.14], bevel: 0.02 });
  }
  const at: P3 = [0, 3.1, 0];
  const gunAt: P3 = [0, 0.78, 0.35];
  const world: P3 = [0, 3.88, 0.35];
  return make(k, 'turm', [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }, { name: 'gun', mesh: gun, at: gunAt }, { name: 'radar', mesh: radarBar(0.95), at: [0, 1.16, -0.75] }], {
    place: { top: at, gun: world, radar: [0, 4.26, -0.75] }, alone: ['gun', 'radar'], decals: [roofMark('top', [0, 3.85, -0.6], [1.0, 0.14]), band('body', [0, 2.3, 1.08], [0.8, 0.12])],
  });
}

/* ---------- Gebäude ---------- */

function command(K: Kit): ModelSource {
  const m = thrifty();
  slab(m, 7.7);
  block(K, m, -0.3, -0.9, 6.0, 4.5, 1.9);
  terrace(K, m, -0.3, 2.16, -0.9, 6.0, 4.5);
  crown(K, m);
  for (const x of [-2.6, -1.6, 1.2, 2.1]) window(K, m, x, 0.95, 1.38, 0.6, 0.6);
  for (const s of SIDES) window(K, m, -0.3 + s * 3.02, 0.95, -1.4, 0.9, 0.6, (s * Math.PI) / 2);
  doorway(K, m, -0.2, 1.42, 1.3, 1.35);
  for (let i = 0; i < 3; i++) m.use('beton', K.stone, 1.05).box(2.6 - i * 0.1, 0.09, 1.0 - i * 0.26, { at: [-0.2, 0.2 + i * 0.09, 2.1 - i * 0.12], bevel: 0.02 });
  // Runder Turm trägt das drehende Radar
  m.use('beton', K.wall).cylinder(0.95, 0.85, 1.75, 20, { at: [1.4, 2.1, -1.6], bevel: 0.04 });
  m.use('lack', K.trim).cylinder(0.9, 0.9, 0.16, 20, { at: [1.4, 3.3, -1.6], bevel: 0.02 });
  m.use('beton', K.stone).cylinder(1.05, 1.0, 0.18, 20, { at: [1.4, 3.85, -1.6], bevel: 0.03 });
  m.use('metall', STEEL).cylinder(0.6, 0.55, 0.12, 16, { at: [1.4, 4.03, -1.6] });
  cooler(m, 1.0, 2.36, 0.3, 0.9);
  cooler(m, 1.9, 2.36, 0.3, 0.9);
  m.use('metall', STEEL).cylinder(0.05, 0.04, 0.4, 7, { at: [2.3, 2.3, -0.4] });
  dish(m, { at: [2.3, 2.8, -0.4], rot: [0.8, 0.5, 0] });
  // Ummauerter Hof
  for (const s of SIDES) {
    m.use('beton', K.wall).box(2.1, 0.7, 0.24, { at: [s * 2.6, 0.2, 3.45], bevel: 0.03 });
    m.use('blech', K.roof).box(2.24, 0.12, 0.42, { at: [s * 2.6, 0.9, 3.45], top: [0.98, 0.4], bevel: 0.02 });
    m.use('lack', K.trim).box(0.3, 1.0, 0.34, { at: [s * 1.45, 0.2, 3.45], bevel: 0.03 });
    m.use('lack', K.gold).box(0.36, 0.08, 0.4, { at: [s * 1.45, 1.2, 3.45], bevel: 0.02 });
  }
  lamps(K, m, [[-1.4, 2.6], [1.0, 2.6]]);
  crate(m, 3.1, 0.2, 2.5, 0.42, 0.2, '#6a6f4b');
  flag(m, -3.3, 2.6, 0.2, 5.6);
  const top = thrifty();
  top.use('metall', STEEL).cylinder(0.2, 0.15, 0.5, 12, { at: [0, 0, 0] }).box(0.5, 0.3, 0.4, { at: [0, 0.45, -0.1], bevel: 0.05 });
  // Gewölbte Gitterantenne
  for (let i = 0; i < 7; i++) {
    const a = (i - 3) * 0.2;
    top.use('metall', '#b7bcb8').box(0.36, 1.2, 0.05, { at: [Math.sin(a) * 1.9, 0.42, 0.55 - Math.cos(a) * 0.5 + 0.25], rot: [-0.14, -a, 0], bevel: 0 });
  }
  for (const y of [0.55, 0.95, 1.4]) top.use('metall', DARK).rod([-1.05, y, 0.36], [1.05, y, 0.36], 0.03, 5);
  top.rod([0, 0.6, 0.2], [0, 0.75, 1.15], 0.03, 5).box(0.22, 0.2, 0.2, { at: [0, 0.68, 1.15], bevel: 0.03 });
  const at: P3 = [1.4, 4.2, -1.6];
  return make(K, 'hq', [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }], {
    place: { top: at }, alone: ['top'],
    decals: [band('body', [1.65, 1.8, 1.38], [2.2, 0.16]), band('body', [-2.1, 1.8, 1.38], [2.2, 0.16])],
  });
}

/** Stählerner Portalkran mit Laufkatze und Greifer über dem Trichter. */
function gantry(m: Mesh): void {
  const paint = '#c8982c';
  for (const z of [1.75, 3.35]) {
    for (const s of SIDES) {
      const x = -0.1 + s * 1.85;
      m.use('lack', paint).box(0.09, 2.15, 0.26, { at: [x - 0.08, 0.2, z], bevel: 0.01 }).box(0.09, 2.15, 0.26, { at: [x + 0.08, 0.2, z], bevel: 0.01 }).box(0.1, 2.15, 0.06, { at: [x, 0.2, z], bevel: 0 });
      m.use('metall', STEEL).box(0.42, 0.06, 0.42, { at: [x, 0.2, z], bevel: 0.01 }).rod([x, 1.65, z], [x - s * 0.6, 2.36, z], 0.045, 6);
    }
    m.use('lack', paint).box(4.0, 0.07, 0.24, { at: [-0.1, 2.35, z], bevel: 0.01 }).box(4.0, 0.2, 0.07, { at: [-0.1, 2.4, z], bevel: 0 }).box(4.0, 0.07, 0.24, { at: [-0.1, 2.58, z], bevel: 0.01 });
  }
  for (const s of SIDES) m.use('lack', paint, 0.9).box(0.16, 0.18, 1.7, { at: [-0.1 + s * 1.85, 2.4, 2.55], bevel: 0.02 });
  // Laufkatze
  m.use('metall', '#4b5154').box(0.75, 0.16, 1.75, { at: [0.55, 2.66, 2.55], bevel: 0.02 });
  m.use('lack', '#8f959a').box(0.5, 0.34, 0.6, { at: [0.55, 2.8, 2.55], bevel: 0.05 });
  m.use('metall', DARK).rod([0.45, 2.66, 2.55], [0.45, 1.95, 2.55], 0.015, 4).rod([0.65, 2.66, 2.55], [0.65, 1.95, 2.55], 0.015, 4);
  m.use('metall', '#6b6257').box(0.42, 0.3, 0.42, { at: [0.55, 1.65, 2.55], top: [0.7, 0.7], bevel: 0.03 });
}

function refinery(K: Kit): ModelSource {
  const m = thrifty();
  slab(m, 7.7);
  block(K, m, -1.85, -1.5, 3.5, 3.5, 1.9);
  roof(K, m, -1.6, 2.25, -1.4, 2.9, 3.1, 1.0);
  for (const x of [-2.8, -1.9]) window(K, m, x, 1.0, 0.27, 0.55, 0.6);
  doorway(K, m, -0.85, 0.24, 0.7, 1.1);
  // Gemauerter Schornstein
  m.use('beton', K.brick).cylinder(0.42, 0.3, 5.6, 20, { at: [-3, 0.2, -2.85], bevel: 0.03 });
  for (const y of [2.4, 4.0, 5.3]) m.use('lack', y > 5 ? 'T' : K.trim).cylinder(0.41 - y * 0.02, 0.41 - y * 0.02, 0.2, 20, { at: [-3, y, -2.85], bevel: 0 });
  // Kugeltanks auf Stützen
  for (const [x, z, r] of [[1.05, -2.45, 0.95], [2.85, -2.2, 0.8]] as const) {
    m.use('lack', '#d0cdc0').lathe(Array.from({ length: 11 }, (_, i): P2 => [Math.max(0.01, Math.sin((i / 10) * Math.PI)) * r, -Math.cos((i / 10) * Math.PI) * r]), 24, { at: [x, 0.75 + r, z] });
    m.use('lack', K.trim).cylinder(r + 0.015, r + 0.015, 0.12, 24, { at: [x, 0.69 + r, z], bevel: 0 });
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
  m.use('beton', K.stone).box(3.7, 0.36, 2.0, { at: [-0.1, 0.18, 2.55], top: [0.96, 0.86], bevel: 0.05 });
  m.use('metall', DARK).box(1.9, 0.7, 1.3, { at: [-0.1, 0.45, 2.55], top: [1.25, 1.2], bevel: 0.03 });
  m.use('erde', '#5c4032').box(2.0, 0.14, 1.3, { at: [-0.1, 1.04, 2.55], top: [0.7, 0.7], bevel: 0.03 });
  if (K.look === 'japan') {
    for (const s of SIDES) for (const z of [1.75, 3.35]) m.use('lack', K.trim).cylinder(0.14, 0.12, 2.3, 12, { at: [-0.1 + s * 1.85, 0.2, z] });
    roof(K, m, -0.1, 2.55, 1.75, 3.9, 0.36, 0.4, 0.18);
    m.use('lack', K.trim).box(4.3, 0.18, 0.24, { at: [-0.1, 2.42, 3.35], bevel: 0.03 });
    m.use('lack', K.gold).box(4.5, 0.08, 0.3, { at: [-0.1, 2.6, 3.35], bevel: 0.02 });
  } else gantry(m);
  barrel(m, -3.3, 1.6, '#4f6a4a');
  barrel(m, -3.0, 1.85, '#4f6a4a');
  barrel(m, -3.35, 2.05, '#8c2a20');
  flag(m, 3.45, 2.6, 0.2, 4.2);
  return make(K, 'raffinerie', [{ name: 'body', mesh: m }], { decals: [band('body', [-1.85, 1.86, 0.27], [3.0, 0.13]), band('body', [-0.1, 2.5, 3.4], [1.6, 0.13])], soot: [{ part: 'body', at: [-3, 5.8, -2.85], radius: 0.6, strength: 0.9 }] });
}

function barracks(K: Kit): ModelSource {
  const m = thrifty();
  slab(m, 5.7);
  // Hufeisen: Hauptbau hinten, zwei Flügel, Hof mit Tor
  block(K, m, 0, -1.6, 5.0, 1.8, 1.7);
  roof(K, m, 0, 2.06, -1.6, 5.0, 1.8, 0.85, 0.26);
  for (const s of SIDES) {
    block(K, m, s * 1.85, 0.35, 1.3, 2.1, 1.2);
    roof(K, m, s * 1.85, 1.56, 0.35, 1.3, 2.1, 0.6, 0.2);
    window(K, m, s * 1.85, 0.75, 1.42, 0.6, 0.45);
    window(K, m, s * 2.52, 0.75, 0.35, 0.8, 0.45, (s * Math.PI) / 2);
  }
  for (const x of [-0.75, 0.75]) window(K, m, x, 1.25, -0.68, 0.5, 0.4);
  doorway(K, m, 0, -0.72, 0.85, 1.05);
  // Sandsäcke, Boxsack, Klimmzugstange, Waffenständer
  sandbags(m, -2.6, 2.55, -1.1, 2.55);
  sandbags(m, 1.1, 2.55, 2.6, 2.55);
  m.set({ late: true });
  m.use('metall', STEEL).rod([-0.7, 0.2, 1.4], [-0.7, 1.5, 1.4], 0.03, 5).rod([0.1, 0.2, 1.4], [0.1, 1.5, 1.4], 0.03, 5).rod([-0.7, 1.5, 1.4], [0.1, 1.5, 1.4], 0.025, 5);
  m.use('leder', '#6d2b22').cylinder(0.14, 0.14, 0.6, 12, { at: [0.75, 0.55, 1.5], bevel: 0.04 });
  m.use('metall', STEEL).rod([0.75, 1.15, 1.5], [0.75, 1.6, 1.5], 0.012, 4).rod([0.75, 1.6, 1.5], [1.1, 1.6, 1.2], 0.03, 5).rod([1.1, 0.2, 1.2], [1.1, 1.6, 1.2], 0.035, 5);
  m.set({ late: false });
  lamps(K, m, [[-0.95, 2.4], [0.95, 2.4]]);
  crate(m, -2.3, 0.2, 1.95, 0.4, 0.2, '#6a6f4b');
  flag(m, 2.5, 1.9, 0.2, 4.4);
  return make(K, 'kaserne', [{ name: 'body', mesh: m }], { decals: [band('body', [0, 1.72, -0.68], [4.6, 0.14]), ...SIDES.map((s): Decal => band('body', [s * 1.85, 1.22, 1.42], [1.1, 0.1]))] });
}

function factory(K: Kit): ModelSource {
  const m = thrifty();
  slab(m, 7.7);
  const [w, d, z, h] = [6.9, 5.3, -0.95, 2.6];
  const front = z + d / 2;
  // Klinkerhalle mit Betonpfeilern
  for (const s of SIDES) {
    m.use('beton', K.brick).box(0.16, h, d, { at: [(s * w) / 2, 0.2, z], bevel: 0.03 });
    for (let i = 0; i < 5; i++) m.use('beton', K.wall).box(0.34, h + 0.1, 0.34, { at: [s * (w / 2 + 0.03), 0.2, z - d / 2 + 0.17 + (i * (d - 0.34)) / 4], bevel: 0.04 });
    m.use('beton', K.brick).box(1.35, h, 0.18, { at: [s * 2.75, 0.2, front], bevel: 0.03 });
    m.use('beton', K.wall).box(0.4, h + 0.15, 0.4, { at: [s * 2.12, 0.2, front + 0.04], bevel: 0.04 });
    window(K, m, s * 2.82, 1.35, front + 0.1, 0.65, 0.6);
    for (let i = 0; i < 4; i++) window(K, m, s * (w / 2 + 0.09), 1.35, z - 1.95 + i * 1.3, 0.75, 0.6, (s * Math.PI) / 2);
  }
  m.use('beton', K.brick).box(w, h, 0.16, { at: [0, 0.2, z - d / 2], bevel: 0.03 });
  m.use('beton', K.wall).box(w + 0.4, 0.42, 0.44, { at: [0, h + 0.02, front + 0.02], bevel: 0.05 });
  m.use('lack', K.trim).box(4.4, 0.26, 0.1, { at: [0, h + 0.1, front + 0.27], bevel: 0.02 });
  // Zwei Dachschiffe nebeneinander, dazwischen Oberlicht
  for (const s of SIDES) roof(K, m, s * 1.75, h + 0.52, z, 3.35, d, 1.05, 0.14);
  // Innen: Laufkran, Montageplatz
  m.use('beton', '#4c4840').box(w - 0.3, 0.03, d - 0.2, { at: [0, 0.2, z], bevel: 0 });
  m.use('lack', '#c49a2e').box(6.4, 0.22, 0.3, { at: [0, 2.35, 0.3], bevel: 0.03 });
  m.use('metall', DARK).rod([0.6, 2.35, 0.3], [0.6, 1.7, 0.3], 0.02, 4);
  for (const s of SIDES) m.use('licht', '#fff0c8', 1, 0.9).box(0.9, 0.04, 0.12, { at: [s * 1.1, 2.62, 0.9], bevel: 0 }).set({ glow: 0 });
  m.use('lack', K.gun).box(1.7, 0.55, 2.2, { at: [0.1, 0.5, -1.6], bevel: 0.08 });
  // Klinkerschlote hinten
  for (const x of [-2.9, 2.9]) {
    m.use('beton', K.brick).cylinder(0.36, 0.27, 3.2, 16, { at: [x, 2.7, -3.1], bevel: 0.02 });
    m.use('beton', K.wall).cylinder(0.33, 0.33, 0.14, 16, { at: [x, 5.8, -3.1], bevel: 0.02 });
    m.use('lack', K.trim).cylinder(0.31, 0.3, 0.2, 16, { at: [x, 5.1, -3.1], bevel: 0 });
  }
  for (const s of SIDES) m.use('licht', K.lamp, 1, 1).cylinder(0.09, 0.08, 0.15, 9, { at: [s * 2.12, 2.96, front + 0.22] }).set({ glow: 0 });
  warningStripes(m, 3.6, 3.62);
  barrel(m, 3.35, 2.5, '#4f6a4a');
  barrel(m, 3.0, 2.3, '#4f6a4a');
  crate(m, -3.1, 0.2, 2.7, 0.55, 0.1, '#6a6f4b');
  flag(m, 3.45, 3.3, 0.2, 4.4);
  const door: P3 = [0, 2.6, front - 0.12];
  return make(K, 'fabrik', [{ name: 'body', mesh: m }, rollerDoor(3.85, 2.4, door, K.door, K.gold)], {
    place: { gate: door }, alone: ['gate'], soot: SIDES.map((s) => ({ part: 'body', at: [s * 2.9, 5.9, -3.1] as P3, radius: 0.7, strength: 0.8 })),
    decals: [band('body', [0, 2.83, front + 0.33], [3.8, 0.13]), ...SIDES.map((s): Decal => band('body', [s * 2.82, 2.35, front + 0.1], [1.0, 0.14]))],
  });
}

function tower(K: Kit): ModelSource {
  if (K.tower !== 'zwilling') return beamTower(K);
  const m = thrifty();
  slab(m, 3.7);
  // Runder Bunker, der sich nach oben verjüngt
  m.use('beton', K.stone).cylinder(1.6, 1.5, 0.4, 24, { at: [0, 0.2, 0], bevel: 0.05 });
  m.use('beton', K.wall).cylinder(1.45, 1.0, 2.1, 24, { at: [0, 0.55, 0], bevel: 0.05 });
  m.use('lack', K.trim).cylinder(1.13, 1.1, 0.2, 24, { at: [0, 2.1, 0], bevel: 0.02 });
  m.use('beton', K.stone).cylinder(1.12, 1.3, 0.3, 24, { at: [0, 2.6, 0], bevel: 0.04 });
  m.use('metall', DARK).cylinder(0.95, 0.9, 0.12, 24, { at: [0, 2.92, 0] });
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    m.use('beton', K.stone).box(0.7, 0.3, 0.2, { at: [Math.sin(a) * 1.22, 1.3, Math.cos(a) * 1.22], rot: [0, a, 0], bevel: 0.04 });
    m.use('metall', '#0d0e0f').box(0.5, 0.1, 0.06, { at: [Math.sin(a) * 1.32, 1.4, Math.cos(a) * 1.32], rot: [0, a, 0], bevel: 0 });
  }
  m.use('metall', K.door).box(0.6, 0.95, 0.1, { at: [0, 0.2, 1.52], rot: [-0.16, 0, 0], bevel: 0.03 });
  sandbags(m, -1.6, 1.62, -0.5, 1.62);
  sandbags(m, 0.5, 1.62, 1.6, 1.62);
  crate(m, -1.5, 0.2, -1.3, 0.4, 0.5, '#6a6f4b');
  const top = thrifty();
  top.use('metall', STEEL).cylinder(0.94, 0.88, 0.14, 24, { at: [0, -0.02, 0] });
  // Gegossener runder Turm
  top.use('lack', K.gun).lathe([[1.08, 0.12], [1.1, 0.4], [0.98, 0.78], [0.7, 1.05], [0.3, 1.14], [0, 1.15]], 22, { at: [0, 0, -0.2] });
  top.use('lack', K.gunDark).box(0.95, 0.62, 0.45, { at: [0, 0.34, 0.6], bevel: 0.09 }).cylinder(0.3, 0.27, 0.14, 16, { at: [-0.35, 1.08, -0.35] });
  for (const s of SIDES) {
    top.box(0.34, 0.42, 0.75, { at: [s * 1.1, 0.24, -0.35], bevel: 0.06 });
    for (let i = 0; i < 4; i++) top.use('metall', DARK).cylinder(0.05, 0.055, 0.22, 7, { at: [s * 0.93, 0.62 + (i >> 1) * 0.13, 0.15 + (i % 2) * 0.16], rot: [0.8, 0, -s * 0.85] }).use('lack', K.gunDark);
  }
  top.use('metall', DARK).box(0.36, 0.3, 0.34, { at: [0.36, 1.02, 0.02], bevel: 0.04 });
  top.use('glas', '#6b2a1c', 1, 0.35).cylinder(0.1, 0.1, 0.02, 12, { at: [0.36, 1.18, 0.2], rot: FORWARD, bevel: 0 }).set({ glow: 0 });
  const at: P3 = [0, 3.1, 0];
  const gun = (s: 1 | -1): Mesh => {
    const g = thrifty();
    const x = s * 0.32;
    g.use('lack', K.gunDark).cylinder(0.2, 0.17, 0.5, 14, { at: [x, 0, 0.05], rot: FORWARD });
    g.use('metall', DARK).cylinder(0.11, 0.095, 0.55, 14, { at: [x, 0, 0.5], rot: FORWARD }).cylinder(0.078, 0.066, 1.2, 12, { at: [x, 0, 0.95], rot: FORWARD });
    g.use('metall', STEEL).cylinder(0.12, 0.12, 0.3, 14, { at: [x, 0, 1.35], rot: FORWARD });
    g.use('metall', DARK).lathe([[0.07, 0], [0.13, 0.2], [0.1, 0.2]], 12, { at: [x, 0, 2.05], rot: FORWARD });
    g.use('metall', '#0a0a0a').cylinder(0.09, 0.09, 0.012, 10, { at: [x, 0, 2.24], rot: FORWARD, bevel: 0 });
    return g;
  };
  const gunAt: P3 = [0, 0.68, 0.62];
  const world: P3 = [0, 3.78, 0.62];
  return make(K, 'turm', [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }, { name: 'gun', mesh: gun(1), at: gunAt }, { name: 'gun2', mesh: gun(-1), at: gunAt }, { name: 'radar', mesh: radarBar(0.95), at: [0, 1.16, -0.75] }], {
    place: { top: at, gun: world, gun2: world, radar: [0, 4.26, -0.75] }, alone: ['gun', 'gun2', 'radar'],
    soot: SIDES.map((s) => ({ part: s > 0 ? 'gun' : 'gun2', at: [s * 0.32, 3.78, 2.8] as P3, radius: 0.55, strength: 0.9 })),
    decals: [roofMark('top', [0, 4.2, -0.5], [1.5, 0.16]), band('body', [0, 2.2, 1.12], [1.3, 0.14])],
  });
}

function laboratory(K: Kit): ModelSource {
  const m = thrifty();
  slab(m, 5.7);
  block(K, m, 0, -0.35, 4.7, 4.2, 1.45);
  // Runde Halle mit gestuftem Dach
  m.use('beton', K.wall).cylinder(1.55, 1.5, 0.75, 28, { at: [-0.6, 1.7, -0.4], bevel: 0.03 });
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    m.use('lack', K.trim).box(0.12, 0.7, 0.1, { at: [-0.6 + Math.sin(a) * 1.54, 1.72, -0.4 + Math.cos(a) * 1.54], rot: [0, a, 0], bevel: 0.01 });
    m.use('licht', K.light, 1, 0.5).box(0.34, 0.34, 0.03, { at: [-0.6 + Math.sin(a + 0.196) * 1.53, 1.92, -0.4 + Math.cos(a + 0.196) * 1.53], rot: [0, a + 0.196, 0], bevel: 0 }).set({ glow: 0 });
  }
  m.use('blech', K.roof).lathe([[1.95, 0], [1.3, 0.3], [0.7, 0.72]], 28, { at: [-0.6, 2.42, -0.4] });
  m.use('beton', K.wall).cylinder(0.72, 0.68, 0.36, 24, { at: [-0.6, 3.1, -0.4], bevel: 0.02 });
  m.use('blech', K.roof).lathe([[1.02, 0], [0.55, 0.26], [0.1, 0.75], [0, 0.78]], 24, { at: [-0.6, 3.44, -0.4] });
  m.use('lack', K.gold).lathe([[0.05, 0], [0.12, 0.08], [0.05, 0.18], [0.02, 0.4], [0, 0.42]], 10, { at: [-0.6, 4.18, -0.4] });
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    m.use('blech', K.roof, 0.75).rod([-0.6 + Math.sin(a) * 1.94, 2.45, -0.4 + Math.cos(a) * 1.94], [-0.6 + Math.sin(a) * 0.72, 3.12, -0.4 + Math.cos(a) * 0.72], 0.028, 4);
  }
  m.use('beton', K.wall).box(1.35, 3.5, 1.35, { at: [1.6, 0.2, -1.6], bevel: 0.06 });
  m.use('beton', K.stone).box(1.55, 0.18, 1.55, { at: [1.6, 3.62, -1.6], bevel: 0.03 });
  for (const y of [2.0, 2.85]) window(K, m, 1.6, y, -0.91, 0.65, 0.4);
  for (const x of [-1.7, -0.9]) window(K, m, x, 0.8, 1.77, 0.55, 0.5);
  doorway(K, m, 0.55, 1.74, 0.85, 1.0);
  cooler(m, 1.75, 1.7, 0.6, 0.85);
  for (const x of [-2.55, -2.1]) m.use('lack', '#cfccbe').cylinder(0.19, 0.19, 1.2, 14, { at: [x, 0.2, -2.6], bevel: 0.05 });
  lamps(K, m, [[-0.35, 2.6], [1.5, 2.6]]);
  flag(m, 2.5, 1.95, 0.2, 4.0);
  const top = thrifty();
  top.use('metall', STEEL).cylinder(0.16, 0.1, 0.5, 12, { at: [0, -0.05, 0] }).box(0.34, 0.28, 0.34, { at: [0, 0.38, 0], bevel: 0.05 });
  top.group({ at: [0, 0.85, 0.12], rot: [1.1, 0, 0] }, () => {
    top.use('lack', '#cfccbe').lathe([[0.04, 0], [0.5, 0.1], [0.86, 0.34]], 22, {}).lathe([[0.86, 0.36], [0.5, 0.13], [0.04, 0.03]], 22, {});
    for (let k = 0; k < 3; k++) top.use('metall', STEEL).rod([Math.sin(k * 2.094) * 0.72, 0.26, Math.cos(k * 2.094) * 0.72], [0, 0.85, 0], 0.02, 4);
    top.use('metall', DARK).cylinder(0.08, 0.08, 0.16, 10, { at: [0, 0.78, 0] });
  });
  const at: P3 = [1.6, 3.85, -1.6];
  return make(K, 'labor', [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }], { place: { top: at }, alone: ['top'], decals: [band('body', [0, 1.5, 1.77], [4.3, 0.13]), band('body', [1.6, 3.35, -0.91], [1.1, 0.16])] });
}

function weaponCentre(K: Kit): ModelSource {
  const m = thrifty();
  slab(m, 7.7);
  const [cx, cz] = [0.95, 0.35];
  // Runder Silo mit zwei geöffneten Halbklappen
  m.use('beton', K.stone).cylinder(2.7, 2.5, 0.6, 32, { at: [cx, 0.2, cz], bevel: 0.05 });
  m.use('beton', K.wall).cylinder(2.35, 2.0, 0.85, 32, { at: [cx, 0.8, cz], bevel: 0.06 });
  m.use('lack', K.trim).cylinder(2.06, 2.02, 0.14, 32, { at: [cx, 1.5, cz], bevel: 0.02 });
  m.use('metall', '#0b0c0d').cylinder(1.45, 1.45, 0.03, 30, { at: [cx, 1.66, cz], bevel: 0 });
  for (const s of SIDES) {
    m.use('blech', '#8d9186').box(0.24, 1.7, 2.9, { at: [cx + s * 2.0, 1.55, cz], rot: [0, 0, -s * 0.35], top: [1, 0.7], bevel: 0.06 });
    for (const z of [-0.8, 0.8]) m.use('metall', STEEL).rod([cx + s * 1.5, 1.5, cz + z], [cx + s * 2.15, 2.5, cz + z], 0.07, 6);
  }
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    m.use('licht', K.lamp, 1, 1).box(0.2, 0.07, 0.07, { at: [cx + Math.sin(a) * 1.6, 1.68, cz + Math.cos(a) * 1.6], rot: [0, a, 0], bevel: 0 }).set({ glow: 0 });
  }
  m.use('lack', K.gun).cylinder(0.6, 0.6, 1.0, 20, { at: [cx, 1.66, cz], bevel: 0.02 });
  m.use('lack', '#c9c5b6').lathe([[0.6, 0], [0.52, 0.5], [0.3, 1.1], [0, 1.5]], 20, { at: [cx, 2.66, cz] });
  m.use('lack', 'T').cylinder(0.61, 0.61, 0.18, 20, { at: [cx, 2.3, cz], bevel: 0 });
  // Leitturm mit rundem Antennenteller, Bunkerhaus
  block(K, m, -2.35, -2.2, 1.8, 1.8, 3.6);
  m.use('metall', STEEL).cylinder(0.6, 0.55, 0.3, 16, { at: [-2.35, 3.85, -2.2] });
  for (const y of [2.0, 2.9]) window(K, m, -2.35, y, -1.28, 0.9, 0.42);
  block(K, m, -2.45, 0.7, 1.9, 2.9, 1.35);
  roof(K, m, -2.45, 1.72, 0.7, 1.9, 2.9, 0.75, 0.24);
  doorway(K, m, -2.45, 2.18, 0.8, 0.95);
  for (const x of [0.2, 1.5, 2.8]) m.use('lack', '#cfccbe').tube([[0, 0, 0, 0.05, 0.05], [0, 0.12, 0, 0.4, 0.4], [0, 1.0, 0, 0.4, 0.4], [0, 1.12, 0, 0.05, 0.05]], 16, { at: [x + 0.56, 0.7, -3.0], rot: [0, 0, Math.PI / 2] });
  pipe(m, [[2.8, 1.1, -3.0], [2.8, 1.3, -2.4], [2.1, 1.3, -1.8]], 0.08, '#9ea49c');
  sandbags(m, -0.6, 3.5, 3.4, 3.5);
  floodlight(m, 3.5, -3.5, 3.6);
  lamps(K, m, [[-1.5, 2.9], [-3.4, 2.9]]);
  flag(m, -3.45, 3.4, 0.2, 5.0);
  const top = thrifty();
  top.use('metall', STEEL).cylinder(0.22, 0.16, 0.6, 12, { at: [0, -0.05, 0] }).box(0.5, 0.36, 0.44, { at: [0, 0.48, 0], bevel: 0.05 });
  top.group({ at: [0, 1.1, 0.2], rot: [1.0, 0, 0] }, () => {
    top.use('lack', '#cfccbe').lathe([[0.05, 0], [0.65, 0.14], [1.15, 0.46]], 26, {}).lathe([[1.15, 0.48], [0.65, 0.17], [0.05, 0.03]], 26, {});
    for (let k = 0; k < 4; k++) top.use('metall', STEEL).rod([Math.sin(k * 1.571) * 0.95, 0.36, Math.cos(k * 1.571) * 0.95], [0, 1.15, 0], 0.025, 4);
    top.use('metall', DARK).cylinder(0.11, 0.11, 0.2, 10, { at: [0, 1.05, 0] });
  });
  const at: P3 = [-2.35, 4.2, -2.2];
  return make(K, 'waffe', [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }], {
    place: { top: at }, alone: ['top'], soot: [{ part: 'body', at: [cx, 1.7, cz], radius: 1.7, strength: 0.4 }], decals: [band('body', [-2.35, 3.6, -1.28], [1.6, 0.16]), band('body', [-2.45, 1.42, 2.16], [1.6, 0.1])],
  });
}

function airDefence(K: Kit): ModelSource {
  const m = thrifty();
  slab(m, 3.7);
  m.use('beton', K.stone).cylinder(1.6, 1.45, 0.5, 24, { at: [0, 0.2, 0], bevel: 0.05 });
  m.use('beton', K.wall).cylinder(1.3, 1.05, 1.05, 24, { at: [0, 0.65, 0], bevel: 0.05 });
  m.use('lack', K.trim).cylinder(1.13, 1.1, 0.14, 24, { at: [0, 1.42, 0], bevel: 0.02 });
  m.use('metall', DARK).cylinder(0.95, 0.9, 0.18, 24, { at: [0, 1.7, 0] });
  m.use('metall', K.door).box(0.55, 0.85, 0.1, { at: [0.75, 0.2, 1.3], rot: [-0.14, 0.4, 0], bevel: 0.03 });
  sandbags(m, -1.6, 1.62, -0.3, 1.62);
  sandbags(m, 0.6, 1.62, 1.6, 1.62);
  m.use('blech', '#70796f').box(0.6, 0.75, 1.1, { at: [1.6, 0.2, -0.7], bevel: 0.05 });
  for (const y of [0.24, 0.6]) m.use('lack', K.gun).cylinder(0.16, 0.16, 1.7, 12, { at: [-1.6, y + 0.12, -0.8], rot: FORWARD });
  const top = thrifty();
  top.use('metall', STEEL).cylinder(0.84, 0.8, 0.14, 24, { at: [0, -0.02, 0] });
  top.use('lack', K.gun).lathe([[0.82, 0.1], [0.84, 0.3], [0.7, 0.6], [0.4, 0.72], [0, 0.74]], 20, { at: [0, 0, -0.1] });
  for (const s of SIDES) {
    top.use('lack', K.gunDark).box(0.18, 1.1, 0.6, { at: [s * 0.36, 0.5, -0.05], top: [1, 0.55], bevel: 0.03 });
    top.use('metall', STEEL).rod([s * 0.22, 0.6, 0.5], [s * 0.22, 1.2, 0.4], 0.045, 7);
  }
  top.use('metall', DARK).box(0.34, 0.26, 0.3, { at: [0, 0.68, 0.5], bevel: 0.05 });
  top.use('glas', '#6b2a1c', 1, 0.35).cylinder(0.09, 0.09, 0.02, 12, { at: [0, 0.82, 0.66], rot: FORWARD, bevel: 0 }).set({ glow: 0 });
  top.use('lack', K.gunDark).box(0.8, 0.5, 0.35, { at: [0, 0.35, -0.85], bevel: 0.05 });
  // Vier offene Raketen auf Schienen statt geschlossener Kästen
  const launcher = thrifty();
  launcher.use('metall', DARK).rod([-0.95, 0, 0], [0.95, 0, 0], 0.1, 8);
  for (const s of SIDES) for (const [x, y] of [[0.42, 0.24], [0.92, 0.24], [0.42, -0.24], [0.92, -0.24]] as const) {
    launcher.use('lack', K.gunDark).box(0.1, 0.12, 2.0, { at: [s * x, y - 0.16, 0], bevel: 0.02 });
    launcher.use('lack', '#d3d0c3').cylinder(0.12, 0.12, 1.9, 12, { at: [s * x, y + 0.08, -0.95], rot: FORWARD });
    launcher.use('lack', K.trim).lathe([[0.12, 0], [0.08, 0.2], [0, 0.36]], 12, { at: [s * x, y + 0.08, 0.95], rot: FORWARD });
    for (let k = 0; k < 4; k++) for (const z of [-0.8, 0.35]) launcher.use('metall', STEEL).box(0.02, 0.4, 0.2, { at: [s * x, y + 0.08, z], rot: [0, 0, (k * Math.PI) / 2 + 0.785], bevel: 0 });
  }
  const at: P3 = [0, 1.9, 0];
  return make(K, 'luftabwehr', [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }, { name: 'gun', mesh: launcher, at: [0, 1.4, -0.03] }, { name: 'radar', mesh: radarBar(1.4), at: [0, 0.85, -0.85] }], {
    place: { top: at, gun: [0, 3.3, -0.03], radar: [0, 2.75, -0.85] }, alone: ['gun', 'radar'], soot: SIDES.map((s) => ({ part: 'gun', at: [s * 0.66, 3.4, -1.1] as P3, radius: 0.6, strength: 0.7 })), decals: [band('body', [0, 1.02, 1.24], [1.6, 0.16]), roofMark('top', [0, 2.64, -0.3], [0.8, 0.16])],
  });
}


/** Alle zehn Gebäude eines Landes. */
export function buildingSources(k: Kit): Record<string, () => ModelSource> {
  const as = (type: keyof NonNullable<Kit['works']>): Kit => ({ ...k, ...k.works?.[type] });
  return {
    [`${k.look}-hq`]: () => command(k), [`${k.look}-kraftwerk`]: () => plant(as('kraftwerk')), [`${k.look}-raffinerie`]: () => refinery(as('raffinerie')), [`${k.look}-kaserne`]: () => barracks(as('kaserne')),
    [`${k.look}-fabrik`]: () => factory(as('fabrik')), [`${k.look}-turm`]: () => tower(k), [`${k.look}-labor`]: () => laboratory(k), [`${k.look}-waffe`]: () => weaponCentre(as('waffe')),
    [`${k.look}-luftabwehr`]: () => airDefence(k), [`${k.look}-flugfeld`]: () => airbase(k.look, k.airbase),
  };
}
