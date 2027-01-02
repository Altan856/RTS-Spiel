/**
 * Flugzeughallen und Kontrolltürme: Jedes Land baut anders, sodass man es schon am Umriss erkennt.
 * Die Lage der Hallen gibt `AIRFIELD.slots` vor: Jets parken darin, deshalb bleibt die Einfahrt überall gleich groß und frei.
 */
import { AIRFIELD } from '../../src/data/airfield.ts';
import type { Look } from '../../src/data/construction.ts';
import type { AirbaseStyle } from './airbase.ts';
import { sandbags } from './buildings.ts';
import { cap, dome, gable, hip, type Kit, mudRoof, parapet, roof } from './kit.ts';
import type { Kind, Mesh, P2, P3, Paint } from './mesh.ts';

const PI = Math.PI;
const DARK = '#26282a';
const STEEL = '#656b6e';
const WHITE = '#e8eae6';
const LEAF = '#5d7a3c';
const SIDES = [-1, 1] as const;
const FORWARD: P3 = [PI / 2, 0, 0];

const BAYS = AIRFIELD.slots.filter(([, z]) => z < 0).map(([x]) => x);
const MIDDLE = BAYS[1]!;
/** Pfeiler links und rechts jeder Halle. */
const PIERS = [BAYS[0]! - 2.28, (BAYS[0]! + BAYS[1]!) / 2, (BAYS[1]! + BAYS[2]!) / 2, BAYS[2]! + 2.28];
const SPAN = PIERS[3]! - PIERS[0]!;
const CENTRE = (PIERS[3]! + PIERS[0]!) / 2;
const [BACK, FRONT] = [-10.7, -6.3];
const DEEP = FRONT - BACK;
const MID = (BACK + FRONT) / 2;
const GROUND = 0.15;
/** Halbe Breite und Höhe der freien Einfahrt. */
const GATE = { half: 1.98, high: 2.3 };
const TX = 9.6;

export interface Site {
  m: Mesh;
  s: AirbaseStyle;
  k: Kit;
}
type Arch = 'rund' | 'spitz' | 'kiel';

/* ---------- Bausteine ---------- */

/** Platte mit dem Umriss `shape` in x und y, von `z` aus nach vorn. */
function plate(m: Mesh, shape: P2[], z: number, depth: number): void {
  const flat = shape.map(([x, y]): P2 => [x, -y]);
  m.loft(flat, 0, flat, depth, { at: [0, 0, z], rot: FORWARD, bevel: 0 });
}

const rise = (arch: Arch, t: number): number => {
  const u = 1 - Math.abs(t);
  if (arch === 'rund') return Math.sqrt(Math.max(0, 1 - t * t));
  return arch === 'spitz' ? u ** 0.55 : Math.sqrt(Math.max(0, 1 - t * t)) * 0.72 + u ** 3 * 0.28;
};

/** Torwand mit Bogen und abgesetzter Kante. */
function archGate(m: Mesh, kind: Kind, wall: Paint, edge: Paint, x: number, arch: Arch, o: { spring: number; rise: number; top: number; depth?: number; outer?: number }): void {
  const { half } = GATE;
  const outer = o.outer ?? 2.3;
  const depth = o.depth ?? 0.3;
  const z = FRONT - 0.05;
  for (const d of SIDES) m.use(kind, wall).box(outer - half, o.top - GROUND, depth, { at: [x + (d * (outer + half)) / 2, GROUND, z + depth / 2], bevel: 0.02 });
  const N = 12;
  const at = (i: number): P2 => [x + (-1 + (2 * i) / N) * half, o.spring + o.rise * rise(arch, -1 + (2 * i) / N)];
  for (let i = 0; i < N; i++) {
    const [a, b] = [at(i), at(i + 1)];
    m.use(kind, wall);
    plate(m, [a, b, [b[0], o.top], [a[0], o.top]], z, depth);
    m.use('beton', edge).rod([a[0], a[1], z + depth], [b[0], b[1], z + depth], 0.07, 6);
  }
  for (const d of SIDES) m.rod([x + d * half, GROUND, z + depth], [x + d * half, o.spring, z + depth], 0.07, 6);
}

/** Seitenwände und Rückwand einer Halle. */
function shell(m: Mesh, kind: Kind, wall: Paint, x: number, h: number): void {
  for (const d of SIDES) m.use(kind, wall, 0.96).box(0.2, h, DEEP, { at: [x + d * 2.18, GROUND, MID], bevel: 0.02 });
  m.use(kind, wall, 0.9).box(4.5, h, 0.16, { at: [x, GROUND, BACK + 0.08], bevel: 0.02 });
}

/** Lichtleiste und Teamstreifen über der Einfahrt. */
function marks(m: Mesh, s: AirbaseStyle, x: number, y: number, z = FRONT + 0.32): void {
  m.use('lack', 'T').box(1.7, 0.24, 0.05, { at: [x, y, z], bevel: 0.01 });
  m.use('licht', s.light, 1, 1.2).box(1.9, 0.05, 0.05, { at: [x, y - 0.1, z], bevel: 0 }).set({ glow: 0 });
}

const turn = (i: number, n: number, r: number): P2 => [Math.sin((i / n) * PI * 2) * r, Math.cos((i / n) * PI * 2) * r];

/** Verglaste Kanzel mit Pfosten, davor ein Umlauf mit Geländer. */
function cabin(m: Mesh, s: AirbaseStyle, y: number, r0: number, r1: number, h: number, n: number, deck: Paint = s.trim): void {
  m.use('beton', deck).cylinder(r0 * 0.9, r0 + 0.28, 0.22, n, { at: [TX, y - 0.22, 0], bevel: 0.03 });
  m.use('glas', '#16323d', 1, 0.3).cylinder(r0, r1, h, n, { at: [TX, y, 0], bevel: 0 }).set({ glow: 0 });
  for (let i = 0; i < 12; i++) {
    const [[ax, az], [bx, bz]] = [turn(i, 12, r0 + 0.25), turn(i + 1, 12, r0 + 0.25)];
    m.use('metall', STEEL).rod([TX + ax, y, az], [TX + ax, y + 0.28, az], 0.018, 4).rod([TX + ax, y + 0.28, az], [TX + bx, y + 0.28, bz], 0.018, 4);
  }
  const posts = n > 12 ? n / 2 : n;
  for (let i = 0; i < posts; i++) {
    const [[ax, az], [bx, bz]] = [turn(i, posts, r0 + 0.02), turn(i, posts, r1 + 0.02)];
    m.use('metall', DARK).rod([TX + ax, y, az], [TX + bx, y + h, bz], 0.03, 5);
  }
}

/** Kleine Plattform für das Radar auf der Turmspitze. */
function radarDeck(m: Mesh, y: number): number {
  m.use('metall', STEEL).cylinder(0.16, 0.16, 0.35, 8, { at: [TX, y - 0.3, 0], bevel: 0 }).cylinder(0.6, 0.66, 0.08, 12, { at: [TX, y, 0], bevel: 0.01 });
  return y + 0.08;
}

/** Dienstgebäude am Fuß des Turms. */
function foot(m: Mesh, kind: Kind, wall: Paint, top: Paint, light: string): void {
  m.use(kind, wall).box(1.9, 1.25, 2.1, { at: [TX, GROUND, 0], bevel: 0.06 });
  m.use('beton', top).box(2.04, 0.12, 2.24, { at: [TX, 1.4, 0], bevel: 0.03 });
  for (const z of [-0.5, 0.5]) m.use('licht', light, 1, 0.6).box(0.03, 0.36, 0.5, { at: [TX - 0.96, 0.72, z], bevel: 0 }).box(0.5, 0.36, 0.03, { at: [TX + z, 0.72, 1.06], bevel: 0 }).set({ glow: 0 });
}

const slits = (m: Mesh, light: string, from: number, count: number, gap: number, out: (i: number) => number): void => {
  for (let i = 0; i < count; i++) m.use('licht', light, 1, 0.7).box(0.18, 0.34, 0.04, { at: [TX, from + i * gap, out(i)], bevel: 0 }).box(0.04, 0.34, 0.18, { at: [TX - out(i), from + i * gap, 0], bevel: 0 }).set({ glow: 0 });
};

/** Unregelmäßiger Felsblock. */
function rock(m: Mesh, paint: Paint, x: number, y: number, z: number, w: number, h: number, d: number, seed: number, tip = 0.55): void {
  const wobble = (i: number): number => 0.86 + 0.14 * Math.sin(seed * 12.9 + i * 78.2);
  const ring = (k: number, off: number): P2[] => Array.from({ length: 8 }, (_, i): P2 => {
    const [a, b] = turn(i + 0.5, 8, k * wobble(i + off));
    return [x + (a * w) / 2, z + (b * d) / 2];
  });
  m.use('beton', paint, 0.92 + 0.1 * Math.sin(seed * 5.1)).loft(ring(1.05, 0), y, ring((1 + tip) / 2 + 0.1, 3), y + h * 0.55, { bevel: 0.05 });
  m.loft(ring((1 + tip) / 2 + 0.08, 3), y + h * 0.5, ring(tip, 5), y + h, { bevel: 0.08 });
}

/** Gespannte Zeltbahn mit Spitze. */
function sail(m: Mesh, x: number, z: number, rx: number, rz: number, y: number, h: number, lean = 0, curve = 1.9): void {
  const N = 10;
  m.tube(Array.from({ length: N + 1 }, (_, i): [number, number, number, number, number] => {
    const t = i / N;
    const r = (1 - t) ** curve * 0.97 + 0.03;
    return [lean * t, h * t, lean * 0.5 * t, rx * r, rz * r];
  }), 28, { at: [x, y, z], boxy: 5 });
}

const bush = (m: Mesh, x: number, y: number, z: number, r: number, i: number): void => void m.use('stoff', LEAF, 0.85 + (i % 3) * 0.12).lathe([[r * 0.6, 0], [r, r * 0.5], [r * 0.7, r * 1.1], [0, r * 1.35]], 8, { at: [x, y, z] });

/* ---------- Hallen ---------- */

/** USA: gefaltete Schalen mit Schild über der Einfahrt, Pfeilern aus Stahl und Solarfeldern. */
function usaHalls({ m, s }: Site): void {
  for (const x of BAYS) {
    const shape: P2[] = [[-2.2, 0.1], [-2.28, 2.0], [-1.15, 3.35], [1.15, 3.35], [2.28, 2.0], [2.2, 0.1]];
    for (let k = 1; k < shape.length; k++) {
      const [p, q] = [shape[k - 1]!, shape[k]!];
      const [nx, ny] = [q[1] - p[1], p[0] - q[0]].map((v) => (v / Math.hypot(q[0] - p[0], q[1] - p[1])) * -0.14) as [number, number];
      m.use('blech', k === 3 ? s.roof : s.wall, k % 2 ? 0.96 : 1.04);
      plate(m, [[x + p[0], p[1]], [x + q[0], q[1]], [x + q[0] + nx, q[1] + ny], [x + p[0] + nx, p[1] + ny]], BACK, DEEP);
      // Schild: ragt oben weit nach vorn
      const reach = k === 3 ? 1.15 : 0.55;
      m.use('blech', s.trim);
      plate(m, [[x + p[0], p[1]], [x + q[0], q[1]], [x + q[0] + nx * 1.7, q[1] + ny * 1.7], [x + p[0] + nx * 1.7, p[1] + ny * 1.7]], FRONT, reach);
    }
    m.use('blech', s.wall, 0.88).box(4.1, 2.4, 0.12, { at: [x, GROUND, BACK + 0.1], bevel: 0.01 });
    for (const dz of [-3.3, -1.5]) for (const dx of [-0.55, 0.55]) m.use('glas', '#1d3c66').box(0.95, 0.05, 1.5, { at: [x + dx, 3.62, FRONT + dz], rot: [0.16, 0, 0], bevel: 0.01 });
    m.use('licht', s.light, 1, 1.5).box(2.3, 0.06, 0.06, { at: [x, 3.3, FRONT + 1.17], bevel: 0 }).set({ glow: 0 });
    m.use('lack', 'T').box(1.9, 0.18, 0.04, { at: [x, 3.4, FRONT + 1.17], bevel: 0 });
  }
  for (const x of PIERS) {
    m.use('blech', s.trim).box(0.34, 3.0, 0.5, { at: [x, GROUND, FRONT + 0.1], top: [0.5, 0.5], bevel: 0.04 });
    for (const z of [BACK + 0.6, MID]) m.use('metall', STEEL).rod([x, 1.9, z], [x, 3.9, z], 0.05, 6).rod([x, 3.9, z], [x - 0.5, 3.1, z], 0.03, 5).rod([x, 3.9, z], [x + 0.5, 3.1, z], 0.03, 5);
  }
}

/** China: eine lange Halle mit grünem Schwungdach auf roten Säulen, in der Mitte ein zweites Dach. */
function chinaHalls({ m, s, k }: Site): void {
  for (const x of BAYS) {
    shell(m, 'beton', s.wall, x, 2.5);
    m.use('lack', s.trim).box(4.3, 0.34, 0.24, { at: [x, 2.35, FRONT + 0.05], bevel: 0.03 });
    for (let i = 0; i < 6; i++) m.use('lack', i % 2 ? '#3f7d78' : k.gold).box(0.5, 0.14, 0.04, { at: [x - 1.5 + i * 0.6, 2.45, FRONT + 0.19], bevel: 0 });
    marks(m, s, x, 2.05, FRONT + 0.12);
  }
  for (const x of PIERS) for (const z of [FRONT + 0.1, FRONT + 0.75]) {
    m.use('beton', k.stone).cylinder(0.24, 0.2, 0.2, 10, { at: [x, GROUND, z] });
    m.use('lack', s.trim).cylinder(0.14, 0.13, 2.4, 12, { at: [x, 0.3, z], bevel: 0 });
  }
  hip(k, m, CENTRE, 2.72, MID + 0.3, SPAN, DEEP + 0.9, 1.5, 0.3, 0.55);
  m.use('beton', s.wall).box(5.6, 1.0, 1.9, { at: [MIDDLE, 3.5, MID + 0.3], bevel: 0.03 });
  for (let i = 0; i < 7; i++) m.use('licht', '#ffcf86', 1, 0.6).box(0.5, 0.4, 0.04, { at: [MIDDLE - 2.1 + i * 0.7, 3.9, MID + 1.27], bevel: 0 }).set({ glow: 0 });
  hip(k, m, MIDDLE, 4.5, MID + 0.3, 5.8, 2.1, 1.1, 0.5, 0.5);
}

/** GRF: Tarnnetze auf Pfählen über Wänden aus Stämmen und Sandsäcken. */
function campHalls({ m }: Site): void {
  BAYS.forEach((x, b) => {
    for (const d of SIDES) for (let i = 0; i < 5; i++) m.use('holz', '#6d5136', 0.85 + ((i + b) % 3) * 0.12).rod([x + d * 2.15, 0.35 + i * 0.3, BACK + 0.1], [x + d * 2.15, 0.35 + i * 0.3, FRONT + 0.1], 0.16, 7);
    for (let i = 0; i < 10; i++) m.use('holz', '#6d5136', 0.85 + (i % 4) * 0.1).cylinder(0.2, 0.17, 2.1 + (i % 3) * 0.15, 7, { at: [x - 1.95 + i * 0.43, GROUND, BACK + 0.2], bevel: 0.03 });
    for (const dx of [-2.15, 0, 2.15]) for (const z of [BACK + 0.2, MID, FRONT + 0.4]) if (dx) m.use('holz', '#59402e').rod([x + dx, GROUND, z], [x + dx, 2.5, z], 0.07, 6);
    const [cx, high] = [x + [0.5, -0.4, 0.2][b]!, [1.9, 2.5, 1.6][b]!];
    m.use('stoff', ['#6f6a42', '#84714a', '#5f6540'][b]!);
    sail(m, x, MID + 0.15, 2.45, 2.55, 2.3, high, cx - x, 1.35);
    for (let i = 0; i < 16; i++) {
      // Stofffetzen im Netz
      const [dx, dz] = [Math.sin(i * 7.3 + b) * 1.7, Math.cos(i * 4.1 + b * 2) * 1.8];
      const t = 1 - Math.max(Math.abs(dx) / 2.45, Math.abs(dz) / 2.55) ** (1 / 1.35);
      m.use('stoff', ['#4b5232', '#a08c5c', '#3f4630'][i % 3]!).box(0.6, 0.05, 0.42, { at: [x + dx + (cx - x) * t, 2.34 + high * t, MID + 0.15 + dz], rot: [dz * 0.28, i, -dx * 0.28], bevel: 0 });
    }
    m.use('holz', '#59402e').rod([cx, 2.2, MID + 0.2], [cx, 2.5 + high, MID + 0.2], 0.07, 6);
    for (const d of SIDES) m.use('stoff', '#cbb78a').rod([x + d * 2.4, 2.3, FRONT + 0.35], [x + d * 1.9, GROUND, FRONT + 1.3], 0.02, 4);
    m.use('lack', 'T').box(1.3, 0.3, 0.05, { at: [x, 2.1, FRONT + 0.45], rot: [0, 0, 0.05], bevel: 0.01 });
  });
  for (const x of PIERS) sandbags(m, x - 0.45, FRONT + 0.75, x + 0.45, FRONT + 0.75, 3);
}

/** Türkei: Steinhallen mit Spitzbögen, auf jeder eine große Bleikuppel, kleine Kuppeln an den Pfeilern. */
function domeHalls({ m, s, k }: Site): void {
  BAYS.forEach((x, b) => {
    shell(m, 'beton', s.wall, x, 2.75);
    archGate(m, 'beton', s.wall, s.trim, x, 'spitz', { spring: 1.5, rise: 0.95, top: 2.95 });
    m.use('beton', k.stone, 1.1).box(4.7, 0.16, DEEP + 0.5, { at: [x, 2.9, MID + 0.05], bevel: 0.03 });
    dome(k, m, x, 3.05, MID, b === 1 ? 2.0 : 1.8, { drum: b === 1 ? 0.7 : 0.45, ribs: 12 });
    marks(m, s, x, 2.66);
  });
  for (const x of PIERS) for (const z of [FRONT + 0.05, BACK + 0.35]) {
    m.use('beton', s.wall).box(0.56, 3.1, 0.56, { at: [x, GROUND, z], bevel: 0.03 });
    cap(k, m, x, 3.24, z, 0.32);
  }
}

/** Russland: Bunker unter Erde und Gras, dicke Betonportale mit Schiebetoren aus Stahl. */
function bunkerHalls({ m, s }: Site): void {
  const N = 12;
  const ring = (x: number, i: number, w: number, h: number): P2 => [x - Math.cos((i / N) * PI) * w, GROUND + Math.sin((i / N) * PI) ** 0.75 * h];
  for (const x of BAYS) {
    for (let i = 0; i < N; i++) {
      const quad = (w: number, h: number, W: number, H: number): P2[] => [ring(x, i, w, h), ring(x, i + 1, w, h), ring(x, i + 1, W, H), ring(x, i, W, H)];
      m.use('beton', s.wall, 0.8);
      plate(m, quad(2.0, 2.55, 2.12, 2.7), BACK, DEEP);
      m.use('erde', i % 2 ? '#66763f' : '#5b6c39');
      plate(m, quad(2.1, 2.68, 2.38, 3.75), BACK, DEEP - 0.75);
      m.use('beton', s.wall, 1.04);
      plate(m, quad(2.0, 2.55, 2.36, 3.3), FRONT - 0.8, 1.0);
      m.use('beton', s.wall, 0.9);
      plate(m, quad(2.1, 2.75, 2.32, 3.05), FRONT + 0.2, 0.25);
    }
    m.use('beton', s.wall, 0.7).box(4.2, 2.5, 0.25, { at: [x, GROUND, BACK + 0.13], bevel: 0.02 });
    // Tore: zwei schwere Platten, seitlich aufgeschoben
    for (const d of SIDES) {
      m.use('metall', '#566058').box(0.55, 2.35, 0.3, { at: [x + d * 2.05, GROUND, FRONT + 0.62], bevel: 0.04 });
      for (let i = 0; i < 4; i++) m.use('lack', i % 2 ? '#d8b23a' : DARK).box(0.57, 0.16, 0.02, { at: [x + d * 2.05, 0.3 + i * 0.16, FRONT + 0.78], bevel: 0 });
    }
    m.use('metall', STEEL).box(4.6, 0.08, 0.4, { at: [x, 0.12, FRONT + 0.62], bevel: 0 });
    m.use('lack', 'T').box(1.6, 0.26, 0.06, { at: [x, 2.95, FRONT + 0.45], bevel: 0.01 });
    m.use('licht', s.light, 1, 1.3).box(0.5, 0.1, 0.08, { at: [x, 2.72, FRONT + 0.45], bevel: 0 }).set({ glow: 0 });
    m.use('metall', STEEL).cylinder(0.14, 0.14, 0.8, 9, { at: [x + 0.7, 3.6, MID - 0.6], bevel: 0 }).lathe([[0.26, 0], [0.22, 0.14], [0, 0.22]], 10, { at: [x + 0.7, 4.3, MID - 0.6] });
    for (let i = 0; i < 6; i++) bush(m, x - 1.4 + i * 0.5, 3.45 + Math.sin(((i + 0.7) / 6.4) * PI) * 0.35, BACK + 0.5 + ((i * 7) % 5) * 0.55, 0.2 + (i % 3) * 0.07, i);
  }
  for (const x of PIERS) m.use('erde', '#5b6c39').box(0.9, 2.2, DEEP - 0.9, { at: [x, GROUND, BACK + (DEEP - 0.8) / 2], top: [0.45, 1], bevel: 0.15 });
}

/** Europa: ein durchgehendes Wellendach aus weißem Stahl und Glas auf schrägen Stützen. */
function waveHalls({ m, s }: Site): void {
  const WIDTH = BAYS[1]! - BAYS[0]!;
  const y = (x: number): number => 3.55 + 0.75 * Math.cos(((x - MIDDLE) / WIDTH) * PI * 2) + 0.35 * Math.cos(((x - MIDDLE) / (SPAN * 0.5)) * PI * 0.5);
  const N = 42;
  for (let i = 0; i < N; i++) {
    const [a, b] = [PIERS[0]! - 0.1 + ((SPAN + 0.2) * i) / N, PIERS[0]! - 0.1 + ((SPAN + 0.2) * (i + 1)) / N];
    const glass = i % 7 === 3;
    m.use(glass ? 'glas' : 'blech', glass ? '#3f7484' : WHITE, glass ? 1 : 0.97 + (i % 2) * 0.04);
    plate(m, [[a, y(a)], [b, y(b)], [b, y(b) + 0.14], [a, y(a) + 0.14]], BACK - 0.05, DEEP + 1.5);
    // Glasfront zwischen Tor und Dach
    m.use('glas', '#2c5663');
    plate(m, [[a, 2.45], [b, 2.45], [b, y(b)], [a, y(a)]], FRONT - 0.1, 0.05);
    if (i % 2 === 0) m.use('metall', WHITE).rod([a, 2.45, FRONT - 0.02], [a, y(a), FRONT - 0.02], 0.03, 5);
  }
  m.use('metall', WHITE).box(SPAN, 0.16, 0.2, { at: [CENTRE, 2.36, FRONT], bevel: 0.02 });
  for (const x of BAYS) {
    for (const d of SIDES) m.use('glas', '#2c5663').box(0.06, 2.3, DEEP - 0.3, { at: [x + d * 2.22, GROUND, MID], bevel: 0 });
    m.use('beton', s.wall).box(4.4, 2.9, 0.14, { at: [x, GROUND, BACK + 0.1], bevel: 0.01 });
    marks(m, s, x, 2.08, FRONT + 0.12);
  }
  for (const x of PIERS) {
    m.use('beton', s.wall).box(0.4, 0.4, 0.6, { at: [x, GROUND, FRONT + 0.5], top: [0.7, 0.7], bevel: 0.05 });
    for (const d of SIDES) {
      const to = Math.max(PIERS[0]!, Math.min(PIERS[3]!, x + d * 1.15));
      m.use('metall', WHITE).rod([x, 0.5, FRONT + 0.5], [to, y(to), FRONT + 1.1], 0.075, 8).rod([x, 0.5, FRONT + 0.5], [to, y(to), FRONT - 0.3], 0.06, 7);
    }
  }
}

/** Arabien: weiße Segel mit hohen Spitzen über Lehmmauern mit Zinnen. */
function sailHalls({ m, s, k }: Site): void {
  BAYS.forEach((x, b) => {
    shell(m, 'beton', s.wall, x, 2.2);
    const high = b === 1 ? 3.6 : 2.7;
    m.use('stoff', b === 1 ? '#f2ecdc' : '#e9dfc8');
    sail(m, x, MID + 0.35, 2.34, 2.75, 2.38, high);
    m.use('stoff', s.trim);
    m.tube([[0, 0, 0, 2.36, 2.77], [0, 0.14, 0, 2.3, 2.7]], 28, { at: [x, 2.34, MID + 0.35], boxy: 5, open: true });
    m.use('metall', k.gold).cylinder(0.06, 0.04, 0.8, 8, { at: [x, 2.3 + high, MID + 0.35], bevel: 0 }).lathe([[0, 0], [0.13, 0.13], [0, 0.26]], 10, { at: [x, 3.0 + high, MID + 0.35] });
    for (const dx of SIDES) for (const z of [FRONT + 0.75, BACK + 0.2]) m.use('metall', WHITE).rod([x + dx * 2.2, GROUND, z], [x + dx * 2.2, 2.5, z], 0.06, 7);
    m.use('lack', 'T').box(1.7, 0.2, 0.05, { at: [x, 2.2, FRONT + 1.12], bevel: 0.01 });
  });
  for (const x of PIERS) {
    m.use('beton', s.wall).box(0.6, 2.9, 0.6, { at: [x, GROUND, FRONT + 0.1], top: [0.8, 0.8], bevel: 0.04 }).box(0.6, 2.9, 0.6, { at: [x, GROUND, BACK + 0.35], top: [0.8, 0.8], bevel: 0.04 });
    for (const z of [FRONT + 0.1, BACK + 0.35]) for (const dx of SIDES) for (const dz of SIDES) m.box(0.16, 0.22, 0.16, { at: [x + dx * 0.16, 3.05, z + dz * 0.16], top: [0.5, 0.5], bevel: 0.02 });
    m.use('metall', k.gold).box(0.5, 0.05, 0.5, { at: [x, 2.7, FRONT + 0.1], bevel: 0 });
  }
}

/** Indien: roter Sandsteinbau mit Kielbögen, Kuppelpavillons auf den Pfeilern und einer großen Kuppel in der Mitte. */
function palaceHalls({ m, s, k }: Site): void {
  BAYS.forEach((x, b) => {
    const top = b === 1 ? 3.7 : 3.1;
    shell(m, 'beton', s.wall, x, top - 0.2);
    archGate(m, 'beton', s.wall, k.stone, x, 'kiel', { spring: 1.35, rise: 1.25, top });
    m.use('beton', k.stone, 1.08).box(4.0, 0.08, 0.06, { at: [x, top - 0.34, FRONT + 0.28], bevel: 0 });
    for (let i = 0; i < 7; i++) m.use('beton', k.stone).box(0.2, 0.2, 0.05, { at: [x - 1.5 + i * 0.5, top - 0.24, FRONT + 0.27], rot: [0, 0, PI / 4], bevel: 0 });
    m.use('beton', k.stone).box(4.7, 0.12, 0.7, { at: [x, top, FRONT + 0.1], bevel: 0.02 });
    parapet(k, m, x, top, MID, 4.4, DEEP, false);
    dome(k, m, x, top + 0.05, MID - 0.1, b === 1 ? 1.5 : 1.0, { drum: 0.5, ribs: 10 });
    m.use('lack', 'T').box(1.3, 0.18, 0.04, { at: [x, top - 0.55, FRONT + 0.28], bevel: 0 });
  });
  for (const x of PIERS) {
    m.use('beton', s.wall, 0.92).cylinder(0.42, 0.38, 3.5, 8, { at: [x, GROUND, FRONT + 0.1], bevel: 0.03 });
    for (const y of [1.3, 2.4]) m.use('beton', k.stone).cylinder(0.46, 0.46, 0.1, 8, { at: [x, y, FRONT + 0.1], bevel: 0.01 });
    const y = 3.62;
    m.use('beton', k.stone, 1.05).cylinder(0.56, 0.56, 0.1, 8, { at: [x, y, FRONT + 0.1], bevel: 0.01 });
    for (let c = 0; c < 6; c++) {
      const [a, b] = turn(c, 6, 0.42);
      m.use('beton', s.wall).rod([x + a, y + 0.1, FRONT + 0.1 + b], [x + a, y + 0.75, FRONT + 0.1 + b], 0.055, 6);
    }
    m.use('beton', k.stone, 1.05).cylinder(0.62, 0.52, 0.1, 8, { at: [x, y + 0.72, FRONT + 0.1], bevel: 0.01 });
    cap(k, m, x, y + 0.8, FRONT + 0.1, 0.44);
  }
}

/** Pakistan: Kavernen im Fels, davor weiße Portale mit grünem Rand. */
function caveHalls({ m, s, k }: Site): void {
  const stone = ['#9b8c72', '#8c7e66', '#a89a80'];
  BAYS.forEach((x, b) => {
    shell(m, 'beton', stone[1]!, x, 2.7);
    archGate(m, 'beton', s.wall, s.trim, x, 'spitz', { spring: 1.45, rise: 1.0, top: 3.0, depth: 0.55 });
    m.use('beton', k.stone, 1.1).box(4.7, 0.14, 0.75, { at: [x, 2.98, FRONT + 0.2], bevel: 0.02 });
    m.use('beton', stone[0]!, 0.9).box(4.6, 0.3, DEEP, { at: [x, 2.7, MID], bevel: 0.05 });
    const high = [2.1, 3.3, 1.7][b]!;
    rock(m, stone[b]!, x - 0.3, 2.85, MID - 0.5, 4.5, high, 3.6, b + 1, 0.38);
    rock(m, stone[(b + 1) % 3]!, x + 1.2, 2.85, MID + 0.6, 2.6, high * 0.55, 2.4, b + 4, 0.5);
    rock(m, stone[(b + 2) % 3]!, x - 1.4, 2.85, MID + 0.8, 2.1, high * 0.42, 2.0, b + 7, 0.55);
    for (let i = 0; i < 4; i++) bush(m, x - 1.5 + i * 0.95, 2.98, MID + 1.6 - (i % 2) * 0.35, 0.17 + (i % 2) * 0.06, i);
    marks(m, s, x, 2.66, FRONT + 0.52);
  });
  PIERS.forEach((x, i) => rock(m, stone[i % 3]!, x, 0.05, FRONT + 0.15, 0.95, 2.5 + (i % 2) * 0.9, 1.5, i + 11, 0.5));
}

/** Japan: Holzhallen mit weißen Feldern, jede mit eigenem gestaffeltem Schwungdach. */
function shrineHalls({ m, s, k }: Site): void {
  BAYS.forEach((x, b) => {
    shell(m, 'beton', s.wall, x, 2.6);
    for (const d of SIDES) for (let i = 0; i < 5; i++) m.use('holz', s.trim).box(0.05, 2.6, 0.14, { at: [x + d * 2.29, GROUND, BACK + 0.2 + i * 1.0], bevel: 0 });
    m.use('holz', s.trim).box(4.6, 0.3, 0.3, { at: [x, 2.3, FRONT + 0.05], bevel: 0.03 }).box(4.9, 0.16, 0.36, { at: [x, 2.72, FRONT + 0.05], bevel: 0.02 });
    for (let i = 0; i < 6; i++) m.use('beton', s.wall, 1.05).box(0.6, 0.13, 0.05, { at: [x - 1.65 + i * 0.66, 2.6, FRONT + 0.12], bevel: 0 });
    hip(k, m, x, 2.95, MID + 0.1, 3.9, DEEP + 0.2, 1.15, 0.38, 0.55);
    m.use('beton', s.wall).box(2.6, 0.7, 2.6, { at: [x, 3.5, MID + 0.1], bevel: 0.02 });
    for (let i = 0; i < 4; i++) m.use('licht', k.light, 1, 0.6).box(0.42, 0.3, 0.04, { at: [x - 0.9 + i * 0.6, 3.78, MID + 1.42], bevel: 0 }).set({ glow: 0 });
    gable(k, m, x, 4.2, MID + 0.1, 2.3, 2.9, b === 1 ? 1.5 : 1.15, 0.42);
    marks(m, s, x, 2.02, FRONT + 0.14);
  });
  for (const x of PIERS) m.use('holz', s.trim).box(0.3, 2.6, 0.34, { at: [x, GROUND, FRONT + 0.12], bevel: 0.03 });
}

/** Afrika: Lehmhallen mit runden Bögen, hohen Lehmkegeln voller Holzpflöcke und Strohdächern. */
function clayHalls({ m, s, k }: Site): void {
  BAYS.forEach((x, b) => {
    shell(m, 'beton', s.wall, x, 2.8);
    archGate(m, 'beton', s.wall, k.stone, x, 'rund', { spring: 1.2, rise: 1.25, top: 3.0, depth: 0.4 });
    mudRoof(k, m, x, 2.95, MID, 4.3, DEEP, 0.5);
    if (b === 1) {
      m.use('beton', s.wall).cylinder(1.35, 1.25, 1.0, 18, { at: [x, 2.95, MID], bevel: 0.05 });
      thatch(m, x, 3.9, MID, 1.9, 1.7);
    } else thatch(m, x, 3.05, MID - 0.3, 1.5, 1.3);
    m.use('lack', 'T').box(1.5, 0.2, 0.05, { at: [x, 2.62, FRONT + 0.38], bevel: 0.01 });
  });
  PIERS.forEach((x, i) => clayCone(m, s.wall, x, FRONT + 0.15, 0.55, i === 1 || i === 2 ? 5.2 : 4.2));
}

function clayCone(m: Mesh, wall: Paint, x: number, z: number, r: number, h: number): void {
  m.use('beton', wall, 1.04).lathe([[r, 0], [r * 0.92, h * 0.35], [r * 0.7, h * 0.7], [r * 0.42, h * 0.92], [0, h]], 14, { at: [x, GROUND, z] });
  for (let y = 0; y < 5; y++) for (let i = 0; i < 6; i++) {
    const at = 0.24 + y * 0.15;
    const [a, b] = turn(i + (y % 2) * 0.5, 6, 1);
    const w = r * (1 - at ** 2.2 * 0.62);
    m.use('holz', '#5b4028').rod([x + a * w * 0.8, GROUND + h * at, z + b * w * 0.8], [x + a * (w + 0.22), GROUND + h * at + 0.03, z + b * (w + 0.22)], 0.032, 5);
  }
}

/** Strohdach in drei Lagen. */
function thatch(m: Mesh, x: number, y: number, z: number, r: number, h: number): void {
  for (let i = 0; i < 3; i++) m.use('stoff', '#b99a57', 0.9 + i * 0.07).lathe([[r * (1 - i * 0.3), 0], [r * (0.97 - i * 0.3), 0.1], [r * (0.55 - i * 0.24) + 0.03, h * 0.55]], 18, { at: [x, y + i * h * 0.27, z] });
  m.use('holz', '#6b4a2c').cylinder(0.07, 0.03, 0.45, 7, { at: [x, y + h, z] });
}

/** Südamerika: Stufenterrassen aus Stein mit Trapeztoren, begrünten Absätzen und Ziegeldach. */
function terraceHalls({ m, s, k }: Site): void {
  BAYS.forEach((x, b) => {
    shell(m, 'beton', k.stone, x, 2.6);
    for (const d of SIDES) {
      m.use('beton', k.stone, 1.02);
      plate(m, d < 0 ? [[x - 2.35, GROUND], [x - 1.98, GROUND], [x - 1.7, 2.4], [x - 2.35, 2.4]] : [[x + 1.98, GROUND], [x + 2.35, GROUND], [x + 2.35, 2.4], [x + 1.7, 2.4]], FRONT - 0.05, 0.5);
    }
    m.use('beton', k.stone, 1.1).box(4.7, 0.5, 0.62, { at: [x, 2.38, FRONT + 0.2], bevel: 0.04 });
    for (let i = 0; i < 6; i++) m.use('beton', s.trim).box(0.3, 0.2, 0.05, { at: [x - 1.6 + i * 0.64, 2.53, FRONT + 0.52], rot: [0, 0, i % 2 ? 0.5 : -0.5], bevel: 0 });
    const tiers = b === 1 ? 4 : 3;
    for (let i = 0; i < tiers; i++) {
      const [w, d] = [4.65 - i * 0.95, DEEP - i * 0.85];
      const y = 2.85 + i * 0.52;
      m.use('beton', i % 2 ? s.wall : k.stone, 1.02).box(w, 0.55, d, { at: [x, y, MID - 0.1], top: [0.95, 0.95], bevel: 0.03 });
      m.use('beton', k.stone, 1.12).box(w + 0.04, 0.08, d + 0.04, { at: [x, y + 0.48, MID - 0.1], bevel: 0.01 });
      for (let g = 0; g < 7 - i; g++) bush(m, x - w * 0.42 + (g * w * 0.84) / (6 - i), y + 0.54, MID - 0.1 + d / 2 - 0.2, 0.13 + ((g + i) % 3) * 0.04, g + i);
    }
    const y = 2.85 + tiers * 0.52;
    if (b === 1) {
      m.use('beton', s.wall).box(1.3, 0.7, 1.2, { at: [x, y, MID - 0.1], bevel: 0.02 });
      m.use('metall', DARK).box(0.42, 0.5, 0.03, { at: [x, y, MID + 0.51], bevel: 0 });
      hip(k, m, x, y + 0.75, MID - 0.1, 1.4, 1.3, 0.65, 0.22, 0);
    }
    m.use('lack', 'T').box(1.5, 0.18, 0.04, { at: [x, 2.22, FRONT + 0.46], bevel: 0 });
  });
}

/* ---------- Kontrolltürme: liefern die Höhe, auf der das Radar steht ---------- */

function usaTower({ m, s }: Site): number {
  foot(m, 'blech', s.wall, s.roof, '#cfeaff');
  m.use('blech', s.wall).cylinder(0.85, 0.48, 4.9, 6, { at: [TX, 1.5, 0], bevel: 0.03 });
  for (let i = 0; i < 3; i++) {
    const [a, b] = turn(i + 0.5, 3, 1);
    m.use('blech', s.trim).rod([TX + a * 0.95, 1.5, b * 0.95], [TX + a * 0.95, 6.3, b * 0.95], 0.1, 4);
    m.use('licht', s.light, 1, 1.3).rod([TX + a * 1.04, 1.9, b * 1.04], [TX + a * 1.04, 5.9, b * 1.04], 0.025, 4).set({ glow: 0 });
  }
  m.use('blech', s.trim).cylinder(0.5, 1.3, 0.55, 6, { at: [TX, 5.95, 0], bevel: 0.03 });
  cabin(m, s, 6.6, 1.15, 1.5, 0.95, 6);
  m.use('blech', s.roof).cylinder(1.68, 1.2, 0.3, 6, { at: [TX, 7.55, 0], bevel: 0.04 });
  m.use('lack', 'T').cylinder(1.22, 1.22, 0.08, 6, { at: [TX, 7.84, 0], bevel: 0 });
  for (const d of SIDES) m.use('metall', STEEL).rod([TX + d * 0.8, 7.8, -0.5], [TX + d * 0.8, 9.3, -0.5], 0.02, 5);
  return radarDeck(m, 8.1);
}

function pagodaTower({ m, s, k }: Site): number {
  foot(m, 'beton', s.wall, k.stone, '#ffcf86');
  for (let i = 0; i < 4; i++) {
    const [r, y] = [0.95 - i * 0.07, 1.5 + i * 1.35];
    m.use('beton', s.wall).cylinder(r, r * 0.96, 1.1, 8, { at: [TX, y, 0], bevel: 0.01 });
    for (let c = 0; c < 8; c++) {
      const [a, b] = turn(c + 0.5, 8, r + 0.02);
      m.use('lack', s.trim).rod([TX + a, y, b], [TX + a, y + 1.1, b], 0.05, 6);
    }
    if (i < 3) slits(m, '#ffcf86', y + 0.35, 1, 1, () => r * 0.95);
    eaves(m, s.roof, k.gold, y + 1.05, r + 0.5, r * 0.85);
  }
  cabin(m, s, 6.72, 0.82, 0.9, 0.72, 8);
  eaves(m, s.roof, k.gold, 7.42, 1.35, 0.2, 0.7);
  return radarDeck(m, 8.35);
}

/** Achteckiges Traufdach mit aufgebogenen Ecken. */
function eaves(m: Mesh, roofing: Paint, gold: Paint, y: number, r0: number, r1: number, h = 0.34): void {
  m.use('blech', roofing).lathe([[r0 * 0.96, 0], [r0, 0.05], [(r0 + r1) / 2, h * 0.42], [r1, h]], 8, { at: [TX, y, 0], smooth: false });
  for (let c = 0; c < 8; c++) {
    const [a, b] = turn(c, 8, 1);
    m.use('lack', gold).rod([TX + a * r1, y + h, b * r1], [TX + a * r0, y + 0.06, b * r0], 0.035, 5).rod([TX + a * r0, y + 0.06, b * r0], [TX + a * (r0 + 0.14), y + 0.24, b * (r0 + 0.14)], 0.035, 5);
  }
}

function campTower({ m }: Site): number {
  for (const dx of SIDES) for (const dz of SIDES) {
    m.use('holz', '#6d5136').rod([TX + dx * 1.0, GROUND, dz * 1.0], [TX + dx * 0.72, 5.2, dz * 0.72], 0.11, 7);
    for (let i = 0; i < 3; i++) m.use('holz', '#59402e').rod([TX + dx * (1.0 - i * 0.09), 0.4 + i * 1.55, dz * (1.0 - i * 0.09)], [TX - dx * (0.92 - i * 0.09) * (dx === dz ? 1 : -1), 1.9 + i * 1.5, dz * (0.92 - i * 0.09) * (dx === dz ? 1 : -1)], 0.05, 5);
  }
  m.use('holz', '#8a6a44').box(2.2, 0.14, 2.2, { at: [TX, 5.15, 0], bevel: 0.02 });
  for (const dz of SIDES) for (let i = 0; i < 5; i++) m.use('blech', i % 2 ? '#8a5b3c' : '#7f7f76').box(0.42, 0.7, 0.05, { at: [TX - 0.86 + i * 0.43, 5.28, dz * 1.05], rot: [0, 0, (i % 3) * 0.03], bevel: 0 }).box(0.05, 0.7, 0.42, { at: [TX + dz * 1.05, 5.28, -0.86 + i * 0.43], bevel: 0 });
  for (const dx of SIDES) for (const dz of SIDES) m.use('holz', '#59402e').rod([TX + dx * 0.98, 5.2, dz * 0.98], [TX + dx * 0.98, 6.9, dz * 0.98], 0.06, 6);
  m.use('glas', '#22414a', 1, 0.2).box(1.8, 0.72, 1.8, { at: [TX, 6.0, 0], bevel: 0 }).set({ glow: 0 });
  for (let i = 0; i < 6; i++) m.use('blech', ['#8a5b3c', '#7f7f76', '#6e6a52'][i % 3]!).box(0.46, 0.06, 2.7, { at: [TX - 1.13 + i * 0.45, 6.85 + (i % 2) * 0.03, 0], rot: [0.1, 0, 0], bevel: 0 });
  for (let i = 0; i < 12; i++) m.use('holz', '#8a6a44').rod([TX - 1.15, 0.4 + i * 0.4, 0.2], [TX - 1.15, 0.4 + i * 0.4, 0.6], 0.03, 4);
  for (const z of [0.2, 0.6]) m.rod([TX - 1.15, GROUND, z], [TX - 1.15, 5.3, z], 0.035, 5);
  m.use('lack', 'T').box(1.5, 0.5, 0.04, { at: [TX, 5.35, 1.1], bevel: 0 });
  return radarDeck(m, 7.3);
}

function stoneTower({ m, s, k }: Site): number {
  foot(m, 'beton', s.wall, k.stone, '#ffdf9e');
  m.use('beton', s.wall).cylinder(0.98, 0.86, 4.2, 24, { at: [TX, 1.5, 0], bevel: 0.02 });
  for (const y of [2.6, 3.9, 5.1]) m.use('beton', k.stone, 1.08).cylinder(1.0, 1.0, 0.12, 24, { at: [TX, y, 0], bevel: 0.02 });
  slits(m, '#ffdf9e', 1.95, 3, 1.25, () => 0.93);
  m.use('beton', k.stone, 1.05).lathe([[0.86, 0], [1.2, 0.35], [1.25, 0.45]], 24, { at: [TX, 5.55, 0] });
  cabin(m, s, 6.2, 1.0, 1.0, 0.85, 24, k.stone);
  m.use('beton', s.wall).cylinder(1.08, 1.08, 0.16, 24, { at: [TX, 7.02, 0], bevel: 0.02 });
  m.use('blech', s.roof).lathe([[1.28, 0], [1.22, 0.08], [0.62, 0.95], [0.2, 1.62], [0.1, 1.75]], 24, { at: [TX, 7.16, 0] });
  for (let i = 0; i < 12; i++) {
    const [a, b] = turn(i, 12, 1);
    m.use('blech', s.roof, 0.78).rod([TX + a * 1.22, 7.25, b * 1.22], [TX + a * 0.2, 8.8, b * 0.2], 0.025, 4);
  }
  return radarDeck(m, 8.95);
}

function blockTower({ m, s }: Site): number {
  const light = '#ffd27a';
  foot(m, 'beton', s.wall, s.wall, light);
  m.use('beton', s.wall).box(1.9, 2.2, 1.9, { at: [TX, 1.5, 0], top: [0.9, 0.9], bevel: 0.06 }).box(1.45, 2.4, 1.45, { at: [TX, 3.65, 0], top: [0.9, 0.9], bevel: 0.05 });
  for (const dx of SIDES) for (const dz of SIDES) m.use('beton', s.wall, 1.06).box(0.34, 4.9, 0.34, { at: [TX + dx * 0.78, 1.5, dz * 0.78], top: [0.6, 0.6], shift: [-dx * 0.2, -dz * 0.2], bevel: 0.03 });
  slits(m, light, 2.0, 4, 1.0, (i) => (i < 2 ? 0.92 : 0.71));
  m.use('beton', s.wall, 0.95).box(1.5, 0.5, 1.5, { at: [TX, 5.95, 0], top: [1.45, 1.45], bevel: 0.03 });
  m.use('glas', '#16323d', 1, 0.3).box(1.85, 0.8, 1.85, { at: [TX, 6.45, 0], top: [1.14, 1.14], bevel: 0 }).set({ glow: 0 });
  for (let i = 0; i < 4; i++) for (const d of SIDES) m.use('metall', DARK).rod([TX - 0.93 + i * 0.62, 6.45, d * 0.94], [TX - 1.06 + i * 0.707, 7.25, d * 1.07], 0.03, 5).rod([TX + d * 0.94, 6.45, -0.93 + i * 0.62], [TX + d * 1.07, 7.25, -1.06 + i * 0.707], 0.03, 5);
  m.use('blech', s.roof).box(2.5, 0.34, 2.5, { at: [TX, 7.25, 0], top: [0.72, 0.72], bevel: 0.04 });
  m.use('lack', 'T').box(1.5, 0.1, 1.5, { at: [TX, 7.58, 0], bevel: 0 });
  // Gittermast mit roten Ringen
  for (const d of SIDES) m.use('metall', d > 0 ? '#b23a2c' : WHITE).rod([TX - 0.6 + d * 0.12, 7.6, -0.6], [TX - 0.6, 10.6, -0.6], 0.03, 5);
  for (let i = 0; i < 4; i++) m.use('metall', i % 2 ? WHITE : '#b23a2c').cylinder(0.12 - i * 0.02, 0.12 - i * 0.02, 0.1, 8, { at: [TX - 0.6, 8.1 + i * 0.6, -0.6], bevel: 0 });
  m.use('licht', '#ff4030', 1, 1.5).box(0.1, 0.1, 0.1, { at: [TX - 0.6, 10.6, -0.6], bevel: 0 }).set({ glow: 0 });
  return radarDeck(m, 7.95);
}

function stemTower({ m, s }: Site): number {
  foot(m, 'glas', '#2c5663', WHITE, '#dff1ff');
  m.use('beton', WHITE).lathe([[0.62, 0], [0.42, 0.8], [0.34, 2.6], [0.4, 3.9], [0.72, 4.8], [1.3, 5.3]], 28, { at: [TX, 1.5, 0] });
  for (let i = 0; i < 4; i++) {
    const [a, b] = turn(i + 0.5, 4, 1);
    m.use('licht', '#dff1ff', 1, 0.9).rod([TX + a * 0.44, 2.3, b * 0.44], [TX + a * 0.37, 4.4, b * 0.37], 0.03, 5).set({ glow: 0 });
  }
  cabin(m, s, 6.85, 1.3, 1.62, 0.9, 28, WHITE);
  m.use('blech', WHITE).lathe([[0, 0], [1.95, 0.02], [2.0, 0.1], [1.2, 0.3], [0, 0.36]], 32, { at: [TX, 7.75, 0] });
  m.use('lack', 'T').cylinder(1.5, 1.44, 0.06, 28, { at: [TX, 7.95, 0], bevel: 0 });
  m.use('metall', WHITE).rod([TX + 0.8, 8.0, -0.6], [TX + 0.8, 10.0, -0.6], 0.03, 6);
  return radarDeck(m, 8.35);
}

function windTower({ m, s, k }: Site): number {
  foot(m, 'beton', s.wall, k.stone, '#ffdf9e');
  m.use('beton', s.wall).box(1.6, 4.5, 1.6, { at: [TX, 1.5, 0], top: [0.86, 0.86], bevel: 0.04 });
  for (let r = 0; r < 3; r++) for (const d of SIDES) for (let i = -1; i <= 1; i++) m.use('metall', '#2a2118').box(0.13, 0.8, 0.03, { at: [TX + i * 0.34, 2.1 + r * 1.3, d * (0.79 - r * 0.035)], bevel: 0 }).box(0.03, 0.8, 0.13, { at: [TX + d * (0.79 - r * 0.035), 2.1 + r * 1.3, i * 0.34], bevel: 0 });
  for (const y of [3.0, 4.3]) for (const d of SIDES) m.use('holz', '#6b4a2c').rod([TX - 1.05, y, d * 0.4], [TX + 1.05, y, d * 0.4], 0.035, 5).rod([TX + d * 0.4, y, -1.05], [TX + d * 0.4, y, 1.05], 0.035, 5);
  m.use('beton', k.stone, 1.08).box(1.5, 0.35, 1.5, { at: [TX, 5.9, 0], top: [1.5, 1.5], bevel: 0.03 });
  for (let i = 0; i < 5; i++) for (const d of SIDES) m.use('beton', s.wall).box(0.28, 0.34, 0.14, { at: [TX - 0.98 + i * 0.49, 6.24, d * 1.06], top: [0.55, 1], bevel: 0.02 }).box(0.14, 0.34, 0.28, { at: [TX + d * 1.06, 6.24, -0.98 + i * 0.49], top: [1, 0.55], bevel: 0.02 });
  cabin(m, s, 6.3, 0.72, 0.78, 0.85, 8, k.stone);
  m.use('metall', k.gold).cylinder(0.95, 0.95, 0.1, 20, { at: [TX, 7.15, 0], bevel: 0.02 });
  dome(k, m, TX, 7.22, 0, 0.85, { drum: 0.04, paint: k.gold });
  return radarDeck(m, 8.75);
}

function kioskTower({ m, s, k }: Site): number {
  foot(m, 'beton', s.wall, k.stone, '#ffdf9e');
  for (let i = 0; i < 3; i++) {
    const [r, y] = [0.92 - i * 0.12, 1.5 + i * 1.5];
    m.use('beton', s.wall).cylinder(r, r * 0.94, 1.4, 8, { at: [TX, y, 0], bevel: 0.01 });
    for (let c = 0; c < 8; c++) {
      const [a, b] = turn(c, 8, r * 0.98);
      m.use('beton', k.stone).rod([TX + a, y, b], [TX + a * 0.95, y + 1.4, b * 0.95], 0.05, 6);
    }
    slits(m, '#ffdf9e', y + 0.5, 1, 1, () => r * 0.9);
    m.use('beton', k.stone, 1.06).cylinder(r * 0.94, r + 0.34, 0.18, 8, { at: [TX, y + 1.28, 0], bevel: 0.02 });
  }
  cabin(m, s, 6.15, 0.82, 0.82, 0.8, 8, k.stone);
  m.use('beton', k.stone, 1.06).cylinder(1.2, 1.1, 0.12, 8, { at: [TX, 6.95, 0], bevel: 0.02 });
  for (let c = 0; c < 8; c++) {
    const [a, b] = turn(c, 8, 1.02);
    m.use('beton', s.wall).cylinder(0.06, 0.06, 0.85, 6, { at: [TX + a, 6.12, b], bevel: 0 });
  }
  dome(k, m, TX, 7.05, 0, 0.9, { drum: 0.12 });
  return radarDeck(m, 8.95);
}

function finTower({ m, s, k }: Site): number {
  rock(m, '#9b8c72', TX, 0.05, 0, 2.5, 1.9, 2.7, 3, 0.62);
  m.use('beton', s.wall).cylinder(0.5, 0.4, 5.0, 16, { at: [TX, 1.4, 0], bevel: 0.02 });
  for (let i = 0; i < 4; i++) {
    const [a, b] = turn(i + 0.5, 4, 1);
    const line: [number, number][] = [[1.0, 1.5], [0.72, 2.9], [0.6, 4.3], [0.78, 5.5], [1.2, 6.5]];
    for (let j = 1; j < line.length; j++) m.use('beton', WHITE).rod([TX + a * line[j - 1]![0], line[j - 1]![1], b * line[j - 1]![0]], [TX + a * line[j]![0], line[j]![1], b * line[j]![0]], 0.13, 8);
  }
  for (const y of [2.6, 4.2]) m.use('lack', s.trim).cylinder(0.52, 0.5, 0.2, 16, { at: [TX, y, 0], bevel: 0 });
  slits(m, '#ffe2b0', 3.1, 2, 1.5, () => 0.47);
  cabin(m, s, 6.55, 1.1, 1.3, 0.85, 16, k.stone);
  m.use('beton', WHITE).lathe([[1.45, 0], [1.5, 0.08], [0.9, 0.34], [0.4, 0.75], [0.12, 1.15]], 4, { at: [TX, 7.4, 0], rot: [0, PI / 4, 0], smooth: false });
  return radarDeck(m, 8.55);
}

function keepTower({ m, s, k }: Site): number {
  m.use('beton', k.stone).box(2.3, 1.5, 2.5, { at: [TX, 0.1, 0], top: [0.8, 0.8], bevel: 0.05 });
  for (let i = 0; i < 9; i++) m.use('beton', k.stone, 0.82 + (i % 3) * 0.1).box(0.5, 0.26, 0.06, { at: [TX - 0.72 + (i % 3) * 0.68, 0.25 + Math.floor(i / 3) * 0.4, 1.19 - Math.floor(i / 3) * 0.07], rot: [-0.16, 0, 0], bevel: 0.02 });
  const tiers: [number, number, number][] = [[1.6, 1.55, 1.15], [1.3, 3.3, 1.0], [1.05, 4.9, 0.9]];
  for (const [w, y, h] of tiers) {
    m.use('beton', s.wall).box(w, h, w, { at: [TX, y, 0], bevel: 0.01 });
    m.use('holz', s.trim).box(w + 0.05, 0.1, w + 0.05, { at: [TX, y + 0.15, 0], bevel: 0 }).box(w + 0.05, 0.08, w + 0.05, { at: [TX, y + h - 0.18, 0], bevel: 0 });
    slits(m, k.light, y + 0.35, 1, 1, () => w / 2 + 0.01);
    hip(k, m, TX, y + h + 0.06, 0, w, w, 0.72, 0.36, 0.34);
  }
  cabin(m, s, 6.55, 0.66, 0.7, 0.72, 8);
  hip(k, m, TX, 7.35, 0, 1.3, 1.3, 0.75, 0.34, 0.36);
  return radarDeck(m, 8.4);
}

function clayTower({ m, s }: Site): number {
  m.use('beton', s.wall).cylinder(1.25, 1.15, 1.35, 18, { at: [TX, GROUND, 0], bevel: 0.08 });
  m.use('beton', s.wall, 1.04).lathe([[1.0, 0], [0.9, 1.6], [0.72, 3.4], [0.66, 4.6], [0.95, 4.95]], 18, { at: [TX, 1.45, 0] });
  for (let y = 0; y < 5; y++) for (let i = 0; i < 8; i++) {
    const [a, b] = turn(i + (y % 2) * 0.5, 8, 1);
    const w = 0.92 - y * 0.055;
    m.use('holz', '#5b4028').rod([TX + a * w * 0.8, 2.1 + y * 0.85, b * w * 0.8], [TX + a * (w + 0.26), 2.13 + y * 0.85, b * (w + 0.26)], 0.04, 5);
  }
  slits(m, '#ffdf9e', 1.9, 2, 1.7, (i) => 0.96 - i * 0.1);
  cabin(m, s, 6.5, 0.92, 0.92, 0.75, 12, '#8f5c3a');
  for (let i = 0; i < 8; i++) {
    const [a, b] = turn(i, 8, 1.15);
    m.use('holz', '#6b4a2c').rod([TX + a, 6.35, b], [TX + a, 7.35, b], 0.05, 6);
  }
  thatch(m, TX, 7.2, 0, 1.6, 1.25);
  return radarDeck(m, 8.75);
}

function bellTower({ m, s, k }: Site): number {
  foot(m, 'beton', s.wall, k.stone, '#ffdf9e');
  m.use('beton', s.wall).box(1.45, 3.4, 1.45, { at: [TX, 1.5, 0], bevel: 0.03 });
  for (const dx of SIDES) for (const dz of SIDES) m.use('beton', k.stone, 1.06).box(0.24, 3.4, 0.24, { at: [TX + dx * 0.68, 1.5, dz * 0.68], bevel: 0.02 });
  for (const y of [3.1, 4.85]) m.use('beton', k.stone, 1.1).box(1.8, 0.16, 1.8, { at: [TX, y, 0], bevel: 0.03 });
  // Glockenstube mit offenen Bögen
  for (const dx of SIDES) for (const dz of SIDES) m.use('beton', s.wall).box(0.36, 1.1, 0.36, { at: [TX + dx * 0.52, 5.0, dz * 0.52], bevel: 0.02 });
  m.use('metall', k.gold).lathe([[0.3, 0], [0.24, 0.14], [0.16, 0.4], [0, 0.5]], 14, { at: [TX, 5.3, 0] });
  m.use('beton', k.stone, 1.1).box(1.7, 0.18, 1.7, { at: [TX, 6.08, 0], bevel: 0.03 });
  slits(m, '#ffdf9e', 1.95, 2, 1.6, () => 0.74);
  cabin(m, s, 6.45, 0.8, 0.84, 0.78, 8, k.stone);
  hip(k, m, TX, 7.32, 0, 1.7, 1.7, 0.95, 0.32, 0);
  return radarDeck(m, 8.55);
}

const FORMS: Record<Exclude<Look, ''>, { halls: (o: Site) => void; tower: (o: Site) => number }> = {
  usa: { halls: usaHalls, tower: usaTower }, china: { halls: chinaHalls, tower: pagodaTower }, grf: { halls: campHalls, tower: campTower },
  tuerkei: { halls: domeHalls, tower: stoneTower }, russland: { halls: bunkerHalls, tower: blockTower }, europa: { halls: waveHalls, tower: stemTower },
  arabien: { halls: sailHalls, tower: windTower }, indien: { halls: palaceHalls, tower: kioskTower }, pakistan: { halls: caveHalls, tower: finTower },
  japan: { halls: shrineHalls, tower: keepTower }, afrika: { halls: clayHalls, tower: clayTower }, suedamerika: { halls: terraceHalls, tower: bellTower },
};

/** Länder ohne eigenen Baukasten: nur die Werte, die Dächer und Kuppeln brauchen. */
const OWN: Partial<Record<Look, Partial<Kit>>> = {
  usa: { cover: 'flach', stone: '#a9a592', gold: '#8fd8ff', wallKind: 'blech' },
  china: { cover: 'pagode', stone: '#a39c8c', gold: '#c9a23c', wallKind: 'beton' },
  grf: { cover: 'flach', stone: '#8f7a55', gold: '#b08a3c', wallKind: 'beton' },
};
const kitFor = (look: Look, s: AirbaseStyle): Kit => ({ look, wall: s.wall, roof: s.roof, trim: s.trim, light: '#ffcf86', lamp: s.light, arch: 'eckig', dome: 'flach', ...OWN[look] }) as Kit;

/** Betonplatten in der Farbe der Gegend. */
export const PAVING: Partial<Record<Look, string>> = {
  tuerkei: '#b0a58c', russland: '#8b8d86', europa: '#b6b8b4', arabien: '#c9b184', indien: '#b79c80', pakistan: '#a39b8b', japan: '#8a8e90', afrika: '#b4875a', suedamerika: '#b5ab86',
};

const DISH: readonly Look[] = ['china', 'russland', 'tuerkei', 'pakistan'];
const RADOME: readonly Look[] = ['', 'usa', 'europa', 'japan'];

/** Technikhaus in der Ecke: große Schüssel oder Funkmast. Länder mit Radarkuppel bekommen `false`. */
export function cornerHouse(m: Mesh, look: Look, s: AirbaseStyle, x: number, z: number): boolean {
  if (RADOME.includes(look)) return false;
  m.use('beton', s.wall).box(1.9, 1.5, 2.2, { at: [x, GROUND, z], bevel: 0.06 });
  m.use('blech', s.roof).box(2.05, 0.14, 2.35, { at: [x, 1.63, z], bevel: 0.04 });
  m.use('lack', 'T').box(1.9, 0.2, 0.04, { at: [x, 1.2, z + 1.12], bevel: 0.01 });
  if (DISH.includes(look)) {
    m.use('metall', STEEL).cylinder(0.3, 0.22, 0.9, 10, { at: [x, 1.75, z], bevel: 0.02 });
    m.group({ at: [x, 2.9, z], rot: [0.75, -0.5, 0] }, () => {
      m.use('lack', '#dcd9cc').lathe([[0.05, 0], [0.7, 0.12], [1.15, 0.42], [1.35, 0.72]], 22);
      m.use('lack', '#a9a698').lathe([[1.35, 0.73], [1.15, 0.47], [0.7, 0.18], [0.05, 0.06]], 22);
      for (let i = 0; i < 3; i++) {
        const [a, b] = turn(i, 3, 1.1);
        m.use('metall', STEEL).rod([a, 0.45, b], [0, 1.35, 0], 0.03, 5);
      }
      m.use('metall', DARK).cylinder(0.1, 0.14, 0.24, 8, { at: [0, 1.25, 0] });
    });
    return true;
  }
  // Gittermast mit Abspannung
  for (let i = 0; i < 3; i++) {
    const [[a, b], [c, d]] = [turn(i, 3, 1), turn(i + 1, 3, 1)];
    m.use('metall', STEEL).rod([x + a * 0.42, 1.7, z + b * 0.42], [x + a * 0.1, 6.4, z + b * 0.1], 0.045, 5);
    for (let j = 0; j < 6; j++) {
      const [r, q] = [0.42 - j * 0.053, 0.42 - (j + 1) * 0.053];
      m.rod([x + a * r, 1.7 + j * 0.78, z + b * r], [x + c * q, 2.48 + j * 0.78, z + d * q], 0.022, 4);
    }
  }
  for (const [y, w] of [[4.6, 0.9], [5.3, 0.7], [5.9, 0.5]] as const) m.use('metall', '#c9ccc8').rod([x - w / 2, y, z], [x + w / 2, y, z], 0.03, 4).rod([x, y, z - w / 2], [x, y, z + w / 2], 0.03, 4);
  m.use('licht', '#ff4030', 1, 1.5).box(0.12, 0.12, 0.12, { at: [x, 6.4, z], bevel: 0 }).set({ glow: 0 });
  return true;
}

/** Kontrollturm eines Landes, Mitte bei x = 9,6. Liefert die Höhe für das Radar, ohne eigene Form null. */
export const countryTower = (m: Mesh, look: Look, s: AirbaseStyle, kit?: Kit): number | null => (look ? FORMS[look].tower({ m, s, k: kit ?? kitFor(look, s) }) : null);

/** Hallen und Turm eines Landes. Ohne eigene Form (Syndikat) bleibt es beim einfachen Flughafen. */
export function countryAirbase(m: Mesh, look: Look, s: AirbaseStyle, kit?: Kit): { radarAt: number; terminal: (x: number, z: number) => void } | null {
  if (!look) return null;
  const site: Site = { m, s, k: kit ?? kitFor(look, s) };
  FORMS[look].halls(site);
  return {
    radarAt: FORMS[look].tower(site),
    terminal: (x, z) => {
      // Kuppelländer bekommen hier kleine Kuppeln ohne Rippen, sonst wird das Modell zu schwer
      if (site.k.cover !== 'pavillon' && site.k.cover !== 'kuppel') return roof(site.k, m, x, 2.1, z, 2.1, 3.4, 0.95, 0.2);
      parapet(site.k, m, x, 2.05, z, 2.1, 3.4, false);
      for (const d of SIDES) cap(site.k, m, x, 2.1, z + d * 0.85, 0.7);
    },
  };
}
