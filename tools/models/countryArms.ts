/**
 * Waffen auf den Abwehranlagen, je Land anders gebaut: Werferrohre, Schilde, Türme, Flakrohre und Radare.
 * Drehpunkte und Mündungen bleiben gleich, damit die Spielwerte für alle stimmen. Länder ohne Eintrag behalten die gemeinsame Form.
 */
import type { Look } from '../../src/data/construction.ts';
import { DARK, FORWARD, STEEL } from './armour.ts';
import type { Mesh, P2, P3 } from './mesh.ts';

const SIDES = [-1, 1] as const;
const { PI, sin, cos } = Math;
const along = { rot: FORWARD };
const HOLE = '#0b0b0b';
const SOOT = '#17150f';
const rect = (x: number, z: number, w: number, d: number): P2[] => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];
const poly = (n: number, r: number, z: number, turn = 0): P2[] => Array.from({ length: n }, (_, i): P2 => [-sin((i / n) * PI * 2 + turn) * r, z + cos((i / n) * PI * 2 + turn) * r]).reverse();

/** Gitter aus Spalten und Zeilen, oder ein Ring aus so vielen Rohren um ein mittleres. */
type Layout = readonly [number, number] | { ring: number };
interface Arms {
  tube: 'rund' | 'acht' | 'eckig' | 'offen';
  /** Farbe der Kappen oder Raketenspitzen. */
  cap: string;
  salvo: Layout;
  shield: Layout;
  tank: Layout;
  air: Layout;
  frame: 'ringe' | 'kasten' | 'gitter' | 'platten';
  turret: 'keil' | 'kuppel' | 'kasten' | 'zylinder' | 'pyramide' | 'facetten' | 'lehm' | 'keule';
  /** Flak: Rohre als Abstand zur Mitte, Länge und Mantel. */
  flak: { barrels: readonly P2[]; long: number; jacket: 'rippen' | 'kasten' | 'glatt' | 'loecher'; muzzle: 'trichter' | 'bremse' | 'ring'; shield: 'platte' | 'zwei' | 'rund' | 'keins' | 'holz' };
  radar: 'tafel' | 'schuessel' | 'balken' | 'kugel' | 'rechen' | 'trommel';
  /** Landestypischer Aufsatz auf dem Drehteil, Höhe `y`, halbe Breite `w`. */
  extra?: (top: Mesh, y: number, w: number) => void;
}

const quad: readonly P2[] = [[-0.42, -0.13], [-0.42, 0.17], [0.42, -0.13], [0.42, 0.17]];
const pair: readonly P2[] = [[-0.42, 0.02], [0.42, 0.02]];

/** Zweige rund um den Drehkranz. */
function leaves(m: Mesh, _y: number, w: number): void {
  for (let i = 0; i < 14; i++) m.use('stoff', ['#3f5a2a', '#5a6f33', '#2f4522'][i % 3]!).box(0.5, 0.03, 0.13, { at: [sin((i * PI) / 7) * w * 0.84, 0.14 + (i % 3) * 0.08, cos((i * PI) / 7) * w * 0.84], rot: [0.35, (i * PI) / 7 + PI / 2 + (i % 2) * 0.5, 0.2], bevel: 0 });
}
function plane(m: Mesh, y: number, w: number, tones: readonly string[]): void {
  for (const x of SIDES) for (const z of [-0.9, 0.05]) m.use('metall', STEEL).rod([x * w * 0.9, 0.3, z], [x * w, y, z], 0.03, 5);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) m.use('stoff', tones[(i * 2 + j) % tones.length]!).box((w * 2) / 6, 0.035, 0.36, { at: [-w + ((i + 0.5) * w) / 3, y - 0.06 + sin(((i + 0.5) / 6) * PI) * -0.05 - (j % 2) * 0.03, -0.78 + j * 0.34], bevel: 0 });
}

const ARMS: Partial<Record<Look, Arms>> = {
  usa: { tube: 'eckig', cap: '#a5462e', salvo: [4, 3], shield: [4, 4], tank: [1, 2], air: [2, 2], frame: 'kasten', turret: 'keil', flak: { barrels: quad, long: 1.6, jacket: 'kasten', muzzle: 'bremse', shield: 'platte' }, radar: 'tafel' },
  china: { tube: 'rund', cap: '#b8402f', salvo: [4, 3], shield: [5, 4], tank: [1, 2], air: [2, 2], frame: 'ringe', turret: 'kuppel', flak: { barrels: quad, long: 1.6, jacket: 'rippen', muzzle: 'trichter', shield: 'rund' }, radar: 'rechen' },
  tuerkei: { tube: 'eckig', cap: '#d8d2c0', salvo: [3, 2], shield: [3, 3], tank: [2, 2], air: [2, 2], frame: 'platten', turret: 'keule', flak: { barrels: pair, long: 2.0, jacket: 'kasten', muzzle: 'bremse', shield: 'zwei' }, radar: 'balken' },
  russland: {
    tube: 'rund', cap: '#8d3a2c', salvo: [5, 3], shield: [4, 3], tank: { ring: 3 }, air: [2, 2], frame: 'ringe', turret: 'zylinder', flak: { barrels: quad, long: 1.5, jacket: 'loecher', muzzle: 'trichter', shield: 'keins' }, radar: 'schuessel',
    extra(t, y, w) { for (const x of SIDES) for (const z of [-1, 0.1]) t.use('metall', '#4c4a40').rod([x * w * 0.85, 0.3, z], [x * w, y, z], 0.03, 5); for (let i = 0; i <= 6; i++) { t.rod([-w, y, -1 + i * 0.183], [w, y, -1 + i * 0.183], 0.018, 4); t.rod([-w + (i * w) / 3, y, -1], [-w + (i * w) / 3, y, 0.1], 0.018, 4); } },
  },
  europa: { tube: 'eckig', cap: '#c8b25a', salvo: [2, 2], shield: [3, 2], tank: [1, 1], air: [1, 2], frame: 'platten', turret: 'facetten', flak: { barrels: pair, long: 1.9, jacket: 'glatt', muzzle: 'ring', shield: 'zwei' }, radar: 'kugel' },
  arabien: { tube: 'acht', cap: '#b5452f', salvo: [4, 2], shield: [4, 3], tank: [1, 2], air: [2, 1], frame: 'gitter', turret: 'kuppel', flak: { barrels: quad, long: 1.6, jacket: 'glatt', muzzle: 'bremse', shield: 'platte' }, radar: 'kugel', extra(t, y, w) { plane(t, y, w, ['#b99f6c', '#a48a58', '#c8ad78']); } },
  indien: { tube: 'rund', cap: '#e2d8c2', salvo: [3, 2], shield: [3, 3], tank: [1, 2], air: [2, 1], frame: 'kasten', turret: 'kasten', flak: { barrels: pair, long: 1.8, jacket: 'rippen', muzzle: 'trichter', shield: 'platte' }, radar: 'schuessel' },
  pakistan: {
    tube: 'offen', cap: '#2c6b4c', salvo: [4, 2], shield: [4, 3], tank: [1, 2], air: [2, 2], frame: 'gitter', turret: 'pyramide', flak: { barrels: quad, long: 1.45, jacket: 'loecher', muzzle: 'trichter', shield: 'zwei' }, radar: 'rechen',
    extra(t, y, w) { for (let i = 0; i < 16; i++) { const a = PI * 0.4 + (i / 15) * PI * 1.2; t.use('stoff', ['#8b7f55', '#6b6a45', '#a39565'][i % 3]!).box(0.32, 0.4 + (i % 3) * 0.08, 0.04, { at: [sin(a) * w, y - 1.15, -0.15 + cos(a) * w * 0.85], rot: [0.12, a, 0], bevel: 0 }); } },
  },
  japan: { tube: 'acht', cap: '#b9bdb8', salvo: [3, 3], shield: [5, 3], tank: [1, 2], air: [2, 2], frame: 'platten', turret: 'facetten', flak: { barrels: [[0, 0.02]], long: 2.1, jacket: 'kasten', muzzle: 'ring', shield: 'zwei' }, radar: 'tafel' },
  afrika: { tube: 'offen', cap: '#c9913a', salvo: { ring: 8 }, shield: { ring: 10 }, tank: [1, 2], air: [2, 1], frame: 'ringe', turret: 'lehm', flak: { barrels: pair, long: 1.7, jacket: 'loecher', muzzle: 'trichter', shield: 'holz' }, radar: 'trommel', extra(t, y, w) { for (let i = 0; i < 4; i++) t.use('stoff', ['#a8824a', '#7d5a38', '#8f8254'][i % 3]!).box(0.36, 0.2, 0.34, { at: [(i - 1.5) * w * 0.3, 0.4, -0.62], rot: [0, i, 0], bevel: 0.08 }); void y; } },
  suedamerika: { tube: 'rund', cap: '#e0b030', salvo: { ring: 6 }, shield: { ring: 9 }, tank: { ring: 3 }, air: { ring: 3 }, frame: 'ringe', turret: 'keil', flak: { barrels: quad, long: 1.5, jacket: 'rippen', muzzle: 'bremse', shield: 'platte' }, radar: 'balken', extra: leaves },
};
export const armsOf = (look: Look): Arms | undefined => ARMS[look];

/** Mittelpunkte und Halbmesser der Rohre in einem Feld der halben Breite `w` und halben Höhe `h`. */
function spots(l: Layout, w: number, h: number): { at: P2; rx: number; ry: number }[] {
  if ('ring' in l) {
    const r = Math.min(w, h * 1.15);
    const t = l.ring < 5 ? r * 0.44 : Math.min(r * 0.36, (r * 0.68 * PI) / l.ring);
    const out = Array.from({ length: l.ring }, (_, i) => ({ at: [sin((i / l.ring) * PI * 2 + PI) * (r - t) * 1.0, cos((i / l.ring) * PI * 2 + PI) * (r - t)] as P2, rx: t, ry: t }));
    if (l.ring >= 5) out.push({ at: [0, 0], rx: t * 1.15, ry: t * 1.15 });
    return out;
  }
  const [c, n] = l;
  const [rx, ry] = [w / c, h / n];
  return Array.from({ length: c * n }, (_, i) => ({ at: [-w + rx + (i % c) * rx * 2, -h + ry + ((i / c) | 0) * ry * 2] as P2, rx, ry }));
}

interface Field { x?: number; y: number; w: number; h: number; z0: number; z1: number; paint: string; color: string }
/** Ein Bündel Startrohre in Richtung +z, mit Rahmen. */
export function launcher(m: Mesh, a: Arms, l: Layout, f: Field): void {
  const [cx, cy, long, mid] = [f.x ?? 0, f.y, f.z1 - f.z0, (f.z0 + f.z1) / 2];
  for (const [i, s] of spots(l, f.w, f.h).entries()) {
    const [x, y, r] = [cx + s.at[0], cy + s.at[1], Math.min(s.rx, s.ry) * 0.94];
    const shade = i % 2 ? 1.05 : 0.95;
    if (a.tube === 'eckig') {
      const [w, h] = [s.rx * 2 - 0.03, s.ry * 2 - 0.03];
      m.use('lack', f.paint, shade).box(w, h, long, { at: [x, y - h / 2, mid], bevel: 0.03 });
      m.use('metall', DARK).box(w * 0.86, h * 0.86, 0.04, { at: [x, y - h * 0.43, f.z1], bevel: 0 });
      m.use('lack', a.cap).box(w * 0.7, h * 0.7, 0.04, { at: [x, y - h * 0.35, f.z1 + 0.02], bevel: 0.01 });
      m.use('metall', SOOT).box(w * 0.7, h * 0.7, 0.04, { at: [x, y - h * 0.35, f.z0 - 0.01], bevel: 0 });
    } else if (a.tube === 'offen') {
      const b = r * 0.62;
      m.use('metall', '#5a4a38').box(b * 0.7, b * 0.5, long, { at: [x, y - r, mid], bevel: 0 });
      m.use('lack', '#d2ccb8', shade).cylinder(b, b, long * 0.84, 12, { at: [x, y, f.z0 + 0.06], ...along, bevel: 0 });
      m.use('lack', a.cap).lathe([[b, 0], [b * 0.8, b * 1.6], [b * 0.3, b * 3], [0, b * 3.4]], 12, { at: [x, y, f.z0 + 0.06 + long * 0.84], ...along });
      for (let k = 0; k < 4; k++) m.use('lack', a.cap, 0.85).box(0.022, r * 1.7, 0.26, { at: [x, y, f.z0 + 0.24], rot: [0, 0, (k * PI) / 2 + PI / 4], bevel: 0 });
    } else {
      const n = a.tube === 'acht' ? 8 : 14;
      const rot: P3 = [PI / 2, n === 8 ? PI / 8 : 0, 0];
      m.use('lack', f.paint, shade).cylinder(r, r, long, n, { at: [x, y, f.z0], rot, bevel: 0.01 });
      m.use('metall', HOLE).cylinder(r * 0.84, r * 0.84, 0.012, n, { at: [x, y, f.z1], rot, bevel: 0 });
      m.use('lack', a.cap).lathe([[r * 0.7, 0], [r * 0.5, r * 0.35], [0, r * 0.75]], 10, { at: [x, y, f.z1], ...along });
      m.use('metall', SOOT).cylinder(r * 0.7, r * 0.8, 0.05, 10, { at: [x, y, f.z0 - 0.04], ...along, bevel: 0 });
    }
  }
  const [w, h] = [f.w + 0.06, f.h + 0.06];
  const bands = [0.16, 0.5, 0.84].map((t) => f.z0 + long * t);
  if (a.frame === 'ringe' && 'ring' in l) for (const z of bands) m.use('metall', DARK).cylinder(Math.min(f.w, f.h * 1.15) * 1.04, Math.min(f.w, f.h * 1.15) * 1.04, 0.09, 20, { at: [cx, cy, z], ...along, bevel: 0.01 });
  else for (const z of bands) for (const s of SIDES) m.use('metall', a.frame === 'gitter' ? '#5a4a38' : DARK).box(0.06, h * 2, 0.1, { at: [cx + s * w, cy - h, z], bevel: 0.01 }).box(w * 2 + 0.06, 0.06, 0.1, { at: [cx, cy + s * h - 0.03, z], bevel: 0.01 });
  if (a.frame === 'kasten') for (const s of SIDES) m.use('lack', f.color).box(0.05, h * 2, long * 0.96, { at: [cx + s * w, cy - h, mid], bevel: 0.01 }).box(w * 2, 0.05, long * 0.96, { at: [cx, cy + s * h - 0.025, mid], bevel: 0.01 });
  if (a.frame === 'platten') for (const s of SIDES) m.use('lack', f.color).box(0.09, h * 1.7, long * 0.7, { at: [cx + s * (w + 0.03), cy - h * 0.85, mid - long * 0.06], top: [1, 0.8], bevel: 0.03 });
  if (a.frame === 'gitter') for (const s of SIDES) m.use('metall', '#5a4a38').rod([cx + s * w, cy - h, bands[0]!], [cx + s * w, cy + h, bands[1]!], 0.03, 5).rod([cx + s * w, cy - h, bands[1]!], [cx + s * w, cy + h, bands[2]!], 0.03, 5);
  // Teamfarbe als schmaler Ring oder zwei Streifen
  const z = f.z0 + long * 0.34;
  if ('ring' in l) m.use('lack', 'T', 0.95).cylinder(Math.min(f.w, f.h * 1.15) * 1.03, Math.min(f.w, f.h * 1.15) * 1.03, 0.14, 20, { at: [cx, cy, z], ...along, bevel: 0 });
  else for (const s of SIDES) m.use('lack', 'T', 0.95).box(0.05, h * 1.9, 0.14, { at: [cx + s * (w + 0.06), cy - h * 0.95, z], bevel: 0 }).box(w * 1.8, 0.05, 0.14, { at: [cx, cy + s * (h + 0.03) - 0.025, z], bevel: 0 });
}

/** Turm der Schnellfeuerstellung, 1,8 breit und 1,2 hoch. Das Rohr sitzt auf 0,7 bei z = 0,5. */
export function gatlingTurret(t: Mesh, a: Arms, gun: string): void {
  const k = t.use('lack', gun);
  const drums = (r: number, l: number, y = 0.62): void => { for (const x of SIDES) t.use('lack', gun, 0.86).cylinder(r, r, l, 18, { at: [x * 0.72, y, -0.35], rot: [0, 0, (-x * PI) / 2], bevel: 0.04 }).use('metall', STEEL).cylinder(r * 0.5, r * 0.5, 0.03, 14, { at: [x * (0.72 + l), y, -0.35], rot: [0, 0, (-x * PI) / 2], bevel: 0 }); };
  const boxes = (w: number, h: number, d: number): void => { for (const x of SIDES) t.use('lack', gun, 0.88).box(w, h, d, { at: [x * (0.82 + w / 2), 0.28, -0.35], top: [0.86, 0.9], bevel: 0.05 }); };
  if (a.turret === 'kuppel') { k.lathe([[0.9, 0.1], [0.94, 0.34], [0.84, 0.72], [0.58, 1.02], [0.26, 1.16], [0, 1.19]], 24, { at: [0, 0, -0.25] }); drums(0.34, 0.36); } else if (a.turret === 'kasten') { k.box(1.6, 1.02, 1.5, { at: [0, 0.1, -0.3], bevel: 0.07 }).box(1.1, 0.16, 1.0, { at: [0, 1.06, -0.3], bevel: 0.05 }); boxes(0.34, 0.62, 0.8); } else if (a.turret === 'zylinder') {
    k.cylinder(0.84, 0.84, 0.72, 24, { at: [0, 0.1, -0.25], bevel: 0.05 }).cylinder(0.6, 0.7, 0.34, 20, { at: [0, 0.82, -0.25], bevel: 0.05 });
    for (const x of SIDES) for (const y of [0.42, 0.78]) t.use('lack', gun, 1.06).cylinder(0.15, 0.15, 1.6, 12, { at: [x * 0.98, y, -1.0], ...along, bevel: 0.01 }).use('lack', a.cap).lathe([[0.13, 0], [0.08, 0.1], [0, 0.15]], 10, { at: [x * 0.98, y, 0.6], ...along });
  } else if (a.turret === 'pyramide') { k.loft(rect(0, -0.2, 1.9, 1.8), 0.1, rect(0, -0.3, 0.7, 0.66), 1.24, { bevel: 0.06 }); drums(0.3, 0.5, 0.5); } else if (a.turret === 'facetten') { k.loft(poly(8, 1.0, -0.25, PI / 8), 0.1, poly(8, 1.06, -0.25, PI / 8), 0.5, { bevel: 0.03 }).loft(poly(8, 1.06, -0.25, PI / 8), 0.5, poly(8, 0.56, -0.3, PI / 8), 1.16, { bevel: 0.03 }); } else if (a.turret === 'keule') {
    k.loft([[-0.62, -1.15], [0.62, -1.15], [0.9, -0.5], [0.72, 0.5], [-0.72, 0.5], [-0.9, -0.5]], 0.1, [[-0.5, -1.0], [0.5, -1.0], [0.66, -0.5], [0.44, 0.15], [-0.44, 0.15], [-0.66, -0.5]], 1.08, { bevel: 0.05 }); boxes(0.22, 0.56, 1.1);
  } else if (a.turret === 'lehm') {
    for (const x of SIDES) t.use('lack', gun).box(0.12, 1.15, 1.2, { at: [x * 0.78, 0.1, -0.1], rot: [0, x * 0.12, 0], top: [1, 0.6], bevel: 0.03 });
    t.use('holz', '#6e5333').box(1.7, 0.1, 1.5, { at: [0, 0.1, -0.3], bevel: 0.02 }).use('metall', DARK).box(0.5, 0.6, 0.9, { at: [0, 0.2, -0.3], bevel: 0.04 }); drums(0.28, 0.24, 0.45);
  } else { k.loft(rect(0, -0.15, 1.75, 1.75), 0.1, rect(0, -0.25, 1.2, 1.15), 1.2, { bevel: 0.08 }); drums(0.42, 0.42); }
  t.use('metall', DARK).box(0.8, 0.5, 0.1, { at: [0, 0.42, 0.56], rot: [-0.28, 0, 0], bevel: 0.02 });
  t.use('metall', STEEL).cylinder(0.2, 0.17, 0.2, 12, { at: [-0.28, a.turret === 'lehm' ? 0.8 : 1.14, -0.35] }).use('glas', '#2f6f8c').box(0.2, 0.12, 0.03, { at: [-0.28, a.turret === 'lehm' ? 0.86 : 1.2, -0.16], bevel: 0 });
  t.use('metall', DARK).rod([0.4, 0.9, -0.65], [0.44, 2.2, -0.75], 0.014, 4);
  a.extra?.(t, 1.85, 1.0);
}

/** Flakrohre mit Wiege und Schild, Drehpunkt am Schildzapfen. */
export function flakGuns(g: Mesh, a: Arms, gun: string): void {
  const f = a.flak;
  g.use('metall', '#3a3f42').box(1.5, 0.3, 0.75, { at: [0, -0.15, -0.1], bevel: 0.05 });
  const team = (x: number, w: number): Mesh => g.use('lack', 'T', 0.95).box(w, 0.14, 0.03, { at: [x, 0.24, 0.47], rot: [-0.12, 0, 0], bevel: 0 });
  if (f.shield === 'platte') { g.use('lack', gun).box(1.3, 0.75, 0.06, { at: [0, -0.3, 0.42], rot: [-0.12, 0, 0], bevel: 0.02 }); team(0, 1.1); } else if (f.shield === 'zwei') for (const x of SIDES) { g.use('lack', gun).box(0.62, 1.05, 0.07, { at: [x * 0.78, -0.42, 0.38], rot: [-0.14, x * 0.35, 0], top: [0.7, 1], bevel: 0.03 }); g.use('lack', 'T', 0.95).box(0.4, 0.12, 0.03, { at: [x * 0.8, 0.28, 0.42], rot: [-0.14, x * 0.35, 0], bevel: 0 }); } else if (f.shield === 'rund') { g.use('lack', gun).cylinder(0.72, 0.72, 0.07, 22, { at: [0, 0.02, 0.38], ...along, bevel: 0.02 }); g.use('lack', 'T', 0.95).cylinder(0.6, 0.6, 0.02, 22, { at: [0, 0.02, 0.45], ...along, bevel: 0 }).use('lack', gun).cylinder(0.5, 0.5, 0.025, 22, { at: [0, 0.02, 0.45], ...along, bevel: 0 }); } else if (f.shield === 'holz') { for (let i = 0; i < 5; i++) g.use('holz', '#7a5c38', 0.9 + (i % 2) * 0.15).box(0.26, 0.85 + (i % 3) * 0.08, 0.07, { at: [-0.56 + i * 0.28, -0.34, 0.4], rot: [-0.12, 0, 0], bevel: 0.01 }); team(0, 1.2); } else team(0, 0.5);
  for (const [x, y] of f.barrels) {
    const big = f.barrels.length === 1 ? 2.0 : f.barrels.length === 2 ? 1.45 : 1;
    const end = 1.05 + f.long;
    if (f.jacket === 'kasten') g.use('lack', gun, 0.92).box(0.24 * big, 0.24 * big, 1.1, { at: [x, y - 0.12 * big, 0.75], bevel: 0.03 });
    else if (f.jacket === 'rippen') { g.use('metall', '#4c5255').cylinder(0.09 * big, 0.08 * big, 1.1, 12, { at: [x, y, 0.2], ...along, bevel: 0 }); for (let i = 0; i < 7; i++) g.use('metall', '#6d7476').cylinder(0.125 * big, 0.125 * big, 0.05, 12, { at: [x, y, 0.3 + i * 0.14], ...along, bevel: 0 }); } else if (f.jacket === 'loecher') { g.use('metall', '#4c5255').cylinder(0.11 * big, 0.11 * big, 1.3, 12, { at: [x, y, 0.2], ...along, bevel: 0.01 }); for (let i = 0; i < 5; i++) g.use('metall', HOLE).box(0.235 * big, 0.06, 0.1, { at: [x, y - 0.03, 0.45 + i * 0.22], bevel: 0 }); } else g.use('metall', '#59605f').cylinder(0.12 * big, 0.085 * big, 1.5, 14, { at: [x, y, 0.2], ...along, bevel: 0 });
    g.use('metall', '#4c5255').cylinder(0.062 * big, 0.05 * big, f.long, 12, { at: [x, y, 1.05], ...along, bevel: 0 });
    const r = 0.06 * big;
    if (f.muzzle === 'trichter') g.use('metall', '#2b2f31').lathe([[r, 0], [r * 1.1, 0.06], [r * 2.1, 0.3]], 14, { at: [x, y, end - 0.06], ...along }).use('metall', HOLE).cylinder(r * 1.6, r * 1.6, 0.012, 12, { at: [x, y, end + 0.16], ...along, bevel: 0 });
    else if (f.muzzle === 'ring') { for (const z of [-0.3, -0.05]) g.use('metall', '#2b2f31').cylinder(r * 1.7, r * 1.7, 0.1, 14, { at: [x, y, end + z], ...along, bevel: 0.01 }); g.use('metall', HOLE).cylinder(r, r, 0.012, 10, { at: [x, y, end + 0.06], ...along, bevel: 0 }); } else { g.use('metall', '#2b2f31').cylinder(r * 1.45, r * 1.45, 0.3, 12, { at: [x, y, end - 0.05], ...along, bevel: 0.01 }); for (const k of [0, 1]) g.use('metall', '#0f1112').box(r * 3.1, 0.05, 0.05, { at: [x, y - 0.025, end + 0.02 + k * 0.11], bevel: 0 }); g.use('metall', HOLE).cylinder(r * 0.8, r * 0.8, 0.012, 10, { at: [x, y, end + 0.25], ...along, bevel: 0 }); }
    g.use('metall', '#6d7476').cylinder(0.13 * big, 0.13 * big, 0.5, 12, { at: [x, y, -0.65], ...along, bevel: 0.02 });
  }
}

/** Radar auf einem Mast: Fuß bei (x, y, z), Blick nach +z. Größe `k`. */
export function radarHead(m: Mesh, a: Arms, x: number, y: number, z: number, k = 1, lean = -0.25): void {
  m.group({ at: [x, y, z], rot: [lean, 0, 0] }, () => {
    const pale = '#c3c7bf';
    if (a.radar === 'tafel') { m.use('lack', pale).box(0.82 * k, 0.62 * k, 0.1, { bevel: 0.03 }); for (let i = 0; i < 4; i++) m.use('metall', DARK).box(0.7 * k, 0.015, 0.02, { at: [0, (0.12 + i * 0.13) * k, 0.055], bevel: 0 }); } else if (a.radar === 'schuessel') m.use('lack', pale).lathe([[0.04, 0], [0.34 * k, 0.1 * k], [0.52 * k, 0.28 * k]], 20, { at: [0, 0.3 * k, 0], ...along }).lathe([[0.52 * k, 0.3 * k], [0.34 * k, 0.12 * k], [0.04, 0.03]], 20, { at: [0, 0.3 * k, 0], ...along }).use('metall', DARK).rod([0, 0.3 * k, 0.05], [0, 0.3 * k, 0.5 * k], 0.03, 5);
    else if (a.radar === 'balken') m.use('lack', pale).box(1.5 * k, 0.2 * k, 0.16 * k, { at: [0, 0.15 * k, 0], top: [0.96, 0.7], bevel: 0.04 }).use('metall', DARK).box(1.3 * k, 0.03, 0.02, { at: [0, 0.24 * k, 0.085 * k], bevel: 0 });
    else if (a.radar === 'kugel') m.use('lack', '#dfe0d8').lathe(Array.from({ length: 9 }, (_, i): P2 => [Math.max(0.01, sin((i / 8) * PI)) * 0.42 * k, (0.42 - cos((i / 8) * PI) * 0.42) * k]), 20).use('metall', DARK).cylinder(0.3 * k, 0.3 * k, 0.08, 16);
    else if (a.radar === 'rechen') { for (let i = 0; i < 5; i++) m.use('metall', '#8d9288').rod([-0.55 * k, (0.06 + i * 0.13) * k, 0], [0.55 * k, (0.06 + i * 0.13) * k, 0], 0.02, 5); for (const q of [-0.55, 0, 0.55]) m.rod([q * k, 0, 0], [q * k, 0.64 * k, 0], 0.025, 5); } else m.use('lack', '#b6a877').cylinder(0.34 * k, 0.34 * k, 0.2 * k, 18, { at: [0, 0.34 * k, -0.05], ...along, bevel: 0.05 }).use('metall', DARK).cylinder(0.24 * k, 0.24 * k, 0.02, 16, { at: [0, 0.34 * k, 0.16 * k], ...along, bevel: 0 });
  });
}
