/**
 * Raketenfahrzeuge je Land: Fahrerhaus des schweren Lkw, Werfer der Fernrakete (Taifun), Rohrpaket der Fernabwehr (Kuppel) und Hagelfänger.
 * Drehpunkte und Mündungen liegen überall gleich, damit die Spielwerte für alle stimmen. Länder ohne Eintrag behalten die gemeinsame Form.
 */
import type { Look } from '../../src/data/construction.ts';
import { interceptTank } from './aircraft.ts';
import { DARK, FORWARD, GLASS, STEEL } from './armour.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import type { Livery } from './surface.ts';

const SIDES = [-1, 1] as const;
const { PI } = Math;
const along = { rot: FORWARD };
const SOOT = '#17150f';
const rect = (x: number, z: number, w: number, d: number): P2[] => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];

type Cab = (m: Mesh) => void;
/** Fahrerhaus mit gerader Front: Breite und Tiefe unten und oben. */
const box = (m: Mesh, low: [number, number], high: [number, number], top = 2.28, z = 2.55): Mesh => m.use('lack', 'H').loft(rect(0, z, low[0], low[1]), 1.02, rect(0, z - (low[1] - high[1]) * 0.35, high[0], high[1]), top, { bevel: 0.08 });
const pane = (m: Mesh, x: number, y: number, z: number, w: number, h: number, lean: number): Mesh => m.use('glas', GLASS).box(w, h, 0.05, { at: [x, y, z], rot: [lean, 0, 0], bevel: 0.01 });
const sidePane = (m: Mesh, x: number, y: number, z: number, h: number, l: number, lean = 0.05): void => { for (const s of SIDES) m.use('glas', GLASS).box(0.05, h, l, { at: [s * x, y, z], rot: [0, 0, s * lean], bevel: 0.01 }); };
const bullbar = (m: Mesh, z: number): void => {
  for (const y of [1.0, 1.22, 1.44]) m.use('metall', DARK).rod([-1.05, y, z], [1.05, y, z], 0.035, 6);
  for (const x of [-1.05, -0.4, 0.4, 1.05]) m.rod([x, 0.85, z], [x, 1.5, z], 0.04, 6);
};

const CABS: Partial<Record<Look, Cab>> = {
  /** Zwei schmale Kabinen nebeneinander, dazwischen liegt die Nase des Werfers. */
  russland(m) {
    for (const s of SIDES) {
      m.use('lack', 'H').loft(rect(s * 0.82, 2.55, 0.92, 1.6), 1.02, rect(s * 0.8, 2.45, 0.78, 1.2), 2.24, { bevel: 0.07 });
      pane(m, s * 0.8, 1.64, 3.2, 0.68, 0.44, -0.2);
      m.use('glas', GLASS).box(0.05, 0.4, 0.62, { at: [s * 1.25, 1.62, 2.5], rot: [0, 0, s * 0.08], bevel: 0.01 });
      m.use('lack', 'D').box(0.7, 0.07, 0.8, { at: [s * 0.8, 2.22, 2.4], bevel: 0.02 });
    }
    m.use('lack', 'D').box(0.72, 0.55, 1.5, { at: [0, 0.98, 2.55], bevel: 0.06 }).box(1.5, 0.1, 0.34, { at: [0, 2.24, 2.4], bevel: 0.02 });
    for (let i = 0; i < 5; i++) m.use('metall', DARK).box(0.6, 0.04, 0.05, { at: [0, 1.06 + i * 0.09, 3.32], bevel: 0 });
  },
  /** Kantige, hohe Kabine mit Dachaufbau und Sonnenblende. */
  tuerkei(m) {
    box(m, [2.55, 1.6], [2.36, 1.42]);
    pane(m, 0, 1.64, 3.27, 2.1, 0.58, -0.1); sidePane(m, 1.23, 1.66, 2.6, 0.48, 0.78);
    m.use('lack', 'D').box(2.3, 0.07, 0.3, { at: [0, 2.06, 3.34], rot: [0.25, 0, 0], bevel: 0.02 }).box(1.7, 0.26, 0.8, { at: [0, 2.24, 2.2], top: [0.9, 0.8], bevel: 0.05 });
    for (const x of [-0.6, 0, 0.6]) m.use('licht', '#fff3cf', 1, 0.5).box(0.2, 0.1, 0.05, { at: [x, 2.34, 2.64], bevel: 0.01 }).set({ glow: 0 });
  },
  /** Flache, breite Kabine weit vor der Achse, zwei Scheiben, runde Ecken. */
  europa(m) {
    m.use('lack', 'H').loft([[-1.28, 1.85], [1.28, 1.85], [1.28, 3.2], [1.0, 3.5], [-1.0, 3.5], [-1.28, 3.2]], 0.95, [[-1.16, 1.9], [1.16, 1.9], [1.16, 2.85], [0.9, 3.0], [-0.9, 3.0], [-1.16, 2.85]], 2.1, { bevel: 0.07 });
    for (const s of SIDES) pane(m, s * 0.48, 1.62, 3.29, 0.86, 0.52, -0.41);
    sidePane(m, 1.23, 1.58, 2.5, 0.42, 0.7, 0.1);
    m.use('lack', 'D').box(2.0, 0.16, 0.9, { at: [0, 2.08, 2.3], bevel: 0.05 }).cylinder(0.2, 0.2, 0.1, 16, { at: [0.6, 2.24, 2.3] });
  },
  /** Kurzhauber mit Kuhfänger und Staufach auf dem Dach. */
  arabien(m) {
    m.use('lack', 'H').loft(rect(0, 2.2, 2.45, 1.0), 1.02, rect(0, 2.12, 2.2, 0.8), 2.28, { bevel: 0.08 }).box(1.7, 0.66, 0.85, { at: [0, 1.0, 2.98], top: [0.92, 0.9], bevel: 0.1 });
    pane(m, 0, 1.8, 2.63, 1.9, 0.42, -0.16); sidePane(m, 1.17, 1.74, 2.2, 0.4, 0.55, 0.1);
    for (const s of SIDES) m.use('lack', 'D').box(0.48, 0.1, 1.15, { at: [s * 1.1, 1.34, 2.75], rot: [0.12, 0, 0], bevel: 0.03 });
    bullbar(m, 3.5);
    for (let i = 0; i < 4; i++) m.use('stoff', i % 2 ? '#b99f6c' : '#8f7d50').box(0.44, 0.2, 0.6, { at: [-0.72 + i * 0.48, 2.28, 2.1], bevel: 0.08 });
  },
  /** Runde, bauchige Kabine. */
  indien(m) {
    m.use('lack', 'H').tube([[0, 1.7, -1.62, 1.18, 0.66], [0, 2.6, -1.62, 1.26, 0.72], [0, 3.15, -1.55, 1.18, 0.62], [0, 3.42, -1.48, 0.95, 0.45]], 22, { ...along, boxy: 4 });
    pane(m, 0, 1.72, 3.31, 1.8, 0.46, -0.34); sidePane(m, 1.25, 1.72, 2.55, 0.42, 0.68, 0.06);
    m.use('lack', 'D').box(1.9, 0.08, 0.9, { at: [0, 2.3, 2.4], bevel: 0.03 });
    bullbar(m, 3.52);
  },
  /** Kabine mit verziertem Aufsatz über der Scheibe. */
  pakistan(m) {
    box(m, [2.5, 1.55], [2.34, 1.35], 2.24);
    pane(m, 0, 1.64, 3.23, 2.0, 0.5, -0.1); sidePane(m, 1.22, 1.66, 2.55, 0.44, 0.7);
    m.use('lack', '#2c6b4c').box(2.5, 0.34, 0.5, { at: [0, 2.24, 2.95], top: [0.96, 1], rot: [0.1, 0, 0], bevel: 0.04 });
    for (let i = 0; i < 7; i++) m.use('lack', ['#d9a63a', '#b8402f', '#d8d2bd'][i % 3]!).box(0.2, 0.2, 0.04, { at: [-0.9 + i * 0.3, 2.3, 3.24], rot: [0.1, 0, PI / 4], bevel: 0 });
  },
  /** Facettierte, geschlossene Front. */
  japan(m) {
    m.use('lack', 'H').loft([[-1.26, 1.8], [1.26, 1.8], [1.26, 2.9], [0.7, 3.5], [-0.7, 3.5], [-1.26, 2.9]], 0.95, [[-1.1, 1.85], [1.1, 1.85], [1.1, 2.4], [0.62, 2.72], [-0.62, 2.72], [-1.1, 2.4]], 2.26, { bevel: 0.03 });
    pane(m, 0, 1.78, 3.03, 1.15, 0.5, -0.54); sidePane(m, 1.2, 1.74, 2.2, 0.36, 0.55, 0.13);
    for (const s of SIDES) m.use('glas', GLASS).box(0.52, 0.42, 0.04, { at: [s * 0.94, 1.76, 2.78], rot: [-0.38, s * 0.72, 0], bevel: 0.01 });
    m.use('lack', 'D').box(1.5, 0.14, 0.6, { at: [0, 2.25, 2.15], bevel: 0.03 });
  },
  /** Alter Langhauber mit freistehenden Kotflügeln. */
  afrika(m) {
    m.use('lack', 'H').box(1.35, 0.8, 1.35, { at: [0, 1.0, 2.85], top: [0.86, 0.96], bevel: 0.12 }).box(2.2, 1.2, 1.1, { at: [0, 1.0, 1.75], top: [0.9, 0.84], bevel: 0.09 });
    for (const s of SIDES) { m.use('lack', 'D').box(0.55, 0.09, 1.35, { at: [s * 1.08, 1.3, 2.6], bevel: 0.03 }); m.use('stoff', '#7d6f45').cylinder(0.15, 0.15, 1.2, 9, { at: [s * 0.5, 2.3, 1.2], ...along, bevel: 0.05 }); }
    pane(m, 0, 1.84, 2.25, 1.75, 0.42, -0.14); sidePane(m, 1.06, 1.8, 1.75, 0.38, 0.55, 0.08);
    for (let i = 0; i < 7; i++) m.use('metall', STEEL).rod([-0.48 + i * 0.16, 1.08, 3.56], [-0.46 + i * 0.153, 1.68, 3.53], 0.025, 5);
  },
  /** Kabine unter Tarnzweigen, hoher Ansaugstutzen an der Seite. */
  suedamerika(m) {
    box(m, [2.45, 1.5], [2.1, 1.05], 2.2);
    pane(m, 0, 1.6, 3.13, 1.8, 0.46, -0.24); sidePane(m, 1.15, 1.6, 2.45, 0.4, 0.6, 0.14);
    m.use('lack', 'D').cylinder(0.12, 0.12, 1.5, 10, { at: [1.24, 1.3, 1.75] }).cylinder(0.18, 0.18, 0.16, 10, { at: [1.24, 2.76, 1.75], bevel: 0.02 });
    bullbar(m, 3.42);
    leaves(m, 12, 2.26, 2.35, 0.6);
  },
};

function leaves(m: Mesh, n: number, y: number, z: number, radius: number): void {
  for (let i = 0; i < n; i++) m.use('stoff', ['#3f5a2a', '#5a6f33', '#2f4522'][i % 3]!).box(0.55, 0.03, 0.13, { at: [Math.sin(i * 2.4) * radius * 1.3, y + (i % 3) * 0.06, z + Math.cos(i * 2.4) * radius], rot: [0.3, i, 0.25], bevel: 0 });
}

/** Zeichnet das Fahrerhaus des Landes. Falsch, wenn es keins hat. */
export function countryCab(m: Mesh, look: Look): boolean {
  const draw = CABS[look];
  draw?.(m);
  return Boolean(draw);
}

/** Werfer der Fernrakete: `cradle` bleibt stehen, `rocket` fliegt los. Beide zeichnen in Richtung +z, schon angehoben. */
export interface Launch { cradle: (t: Mesh) => void; rocket?: (r: Mesh) => void }

const fins = (r: Mesh, color: string, at: number, radius: number, span: number, length: number, n = 4, sweep = -0.12): void => {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * PI * 2 + PI / 4;
    r.use('lack', color, 0.88).box(0.045, span, length, { at: [Math.sin(a) * radius, 0.68 + Math.cos(a) * radius, at], rot: [0, 0, -a], top: [1, 0.5], shift: [0, sweep], bevel: 0 });
  }
};
const ring = (r: Mesh, color: string, radius: number, z: number, l: number, kind: 'lack' | 'metall' = 'lack'): Mesh => r.use(kind, color).cylinder(radius, radius, l, 20, { at: [0, 0.68, z], ...along, bevel: 0 });
const nozzle = (r: Mesh, radius: number, z = -1.74): Mesh => r.use('metall', SOOT).cylinder(radius * 0.8, radius * 0.9, 0.2, 16, { at: [0, 0.68, z], ...along, bevel: 0 });

const LAUNCHES: Partial<Record<Look, Launch>> = {
  /** Lange, schlanke weiße Rakete in einem Fachwerk. */
  tuerkei: {
    cradle(t) {
      for (const s of SIDES) {
        for (const y of [0.1, 0.62]) t.use('metall', STEEL).rod([s * 0.52, y, -1.7], [s * 0.52, y, 3.0], 0.05, 6);
        for (let i = 0; i < 6; i++) t.rod([s * 0.52, i % 2 ? 0.1 : 0.62, -1.6 + i * 0.76], [s * 0.52, i % 2 ? 0.62 : 0.1, -0.84 + i * 0.76], 0.035, 5);
      }
      for (const z of [-1.5, 0, 1.5, 2.9]) t.use('metall', DARK).box(1.1, 0.12, 0.14, { at: [0, 0.08, z], bevel: 0.02 });
    },
    rocket(r) {
      r.use('lack', '#d8d6cb').cylinder(0.3, 0.3, 4.1, 20, { at: [0, 0.68, -1.6], ...along, bevel: 0.02 }).lathe([[0.3, 0], [0.24, 0.6], [0.12, 1.15], [0, 1.5]], 20, { at: [0, 0.68, 2.5], ...along });
      ring(r, '#b8402f', 0.306, 2.2, 0.16); ring(r, '#b8402f', 0.306, -0.9, 0.16); ring(r, 'T', 0.308, 1.0, 0.24);
      fins(r, '#d8d6cb', -1.3, 0.3, 0.55, 0.6); fins(r, '#4b4f52', 1.7, 0.28, 0.28, 0.3); nozzle(r, 0.3);
    },
  },
  /** Zwei dicke geschlossene Startrohre. */
  russland: {
    cradle(t) {
      for (const s of SIDES) {
        t.use('lack', 'H').cylinder(0.5, 0.5, 4.9, 22, { at: [s * 0.54, 0.5, -1.7], ...along, bevel: 0.03 });
        for (const z of [-1.5, -0.2, 1.1, 2.4]) t.use('metall', DARK).cylinder(0.535, 0.535, 0.14, 22, { at: [s * 0.54, 0.5, z], ...along, bevel: 0.015 });
        t.use('lack', '#8d3a2c').lathe([[0.47, 0], [0.42, 0.12], [0.22, 0.2], [0, 0.22]], 20, { at: [s * 0.54, 0.5, 3.2], ...along });
        t.use('metall', SOOT).cylinder(0.36, 0.42, 0.16, 16, { at: [s * 0.54, 0.5, -1.84], ...along, bevel: 0 });
      }
      t.use('lack', 'T').box(1.5, 0.05, 0.3, { at: [0, 0.99, 0.5], bevel: 0.01 });
    },
  },
  /** Flacher Kasten mit vier Zellen. */
  europa: {
    cradle(t) {
      t.use('lack', 'H').box(1.95, 1.1, 4.3, { at: [0, 0, 0.65], top: [0.94, 1], bevel: 0.06 });
      for (const z of [-1.1, 0.35, 1.8]) t.use('lack', 'D').box(2.02, 1.14, 0.16, { at: [0, -0.02, z], top: [0.94, 1], bevel: 0.03 });
      for (const s of SIDES) for (const y of [0.1, 0.58]) t.use('metall', DARK).box(0.8, 0.42, 0.04, { at: [s * 0.45, y, 2.8], bevel: 0.01 }).use('lack', '#c8b25a').box(0.62, 0.28, 0.03, { at: [s * 0.45, y + 0.07, 2.84], bevel: 0 });
      t.use('lack', 'T').box(1.4, 0.03, 0.26, { at: [0, 1.1, 1.05], bevel: 0 });
    },
  },
  /** Dicke sandfarbene Rakete mit Flügeln in der Mitte, hohe Seitenwangen. */
  arabien: {
    cradle(t) {
      t.use('metall', STEEL).box(0.6, 0.2, 4.4, { at: [0, -0.02, 0.5], bevel: 0.02 });
      for (const s of SIDES) t.use('lack', 'H').box(0.12, 0.62, 2.6, { at: [s * 0.66, 0.0, -0.3], top: [1, 0.8], bevel: 0.03 }).use('metall', DARK).box(0.06, 0.1, 2.2, { at: [s * 0.74, 0.3, -0.3], bevel: 0.01 });
    },
    rocket(r) {
      r.use('lack', '#b89b62').cylinder(0.46, 0.46, 3.0, 22, { at: [0, 0.68, -1.55], ...along, bevel: 0.03 }).cylinder(0.46, 0.34, 0.35, 22, { at: [0, 0.68, 1.45], ...along, bevel: 0 });
      r.use('lack', '#6d4a2e').lathe([[0.34, 0], [0.33, 0.5], [0.2, 1.15], [0, 1.5]], 20, { at: [0, 0.68, 1.8], ...along });
      ring(r, 'T', 0.468, 0.9, 0.24); ring(r, DARK, 0.468, -0.4, 0.06, 'metall');
      fins(r, '#9c8350', 0.2, 0.44, 0.5, 1.1, 4, -0.3); fins(r, '#9c8350', -1.3, 0.44, 0.45, 0.5); nozzle(r, 0.46);
    },
  },
  /** Ein einziges riesiges Startrohr mit Ringen und runder Kappe. */
  indien: {
    cradle(t) {
      t.use('lack', 'H').cylinder(0.68, 0.68, 4.9, 26, { at: [0, 0.66, -1.75], ...along, bevel: 0.03 });
      for (let i = 0; i < 7; i++) t.use('lack', 'D').cylinder(0.73, 0.73, 0.14, 26, { at: [0, 0.66, -1.6 + i * 0.74], ...along, bevel: 0.02 });
      t.use('lack', '#d8d2bd').lathe([[0.66, 0], [0.62, 0.22], [0.42, 0.42], [0, 0.52]], 24, { at: [0, 0.66, 3.15], ...along });
      t.use('lack', 'T').cylinder(0.695, 0.695, 0.26, 26, { at: [0, 0.66, 1.72], ...along, bevel: 0 });
      t.use('metall', SOOT).cylinder(0.5, 0.58, 0.18, 18, { at: [0, 0.66, -1.9], ...along, bevel: 0 });
      for (const s of SIDES) t.use('metall', STEEL).box(0.16, 0.34, 3.6, { at: [s * 0.55, 0.0, 0.4], bevel: 0.03 });
    },
  },
  /** Zweistufige grün-weiße Rakete unter zwei Haltebügeln. */
  pakistan: {
    cradle(t) {
      t.use('metall', STEEL).box(0.5, 0.18, 4.7, { at: [0, -0.02, 0.6], bevel: 0.02 });
      for (const z of [-0.5, 1.25]) for (const s of SIDES) t.use('metall', DARK).rod([s * 0.35, 0.05, z], [s * 0.56, 0.7, z], 0.05, 6).rod([s * 0.56, 0.7, z], [s * 0.3, 1.16, z], 0.05, 6).rod([s * 0.3, 1.16, z], [0, 1.24, z], 0.05, 6);
    },
    rocket(r) {
      r.use('lack', '#4f6a48').cylinder(0.42, 0.42, 2.0, 20, { at: [0, 0.68, -1.55], ...along, bevel: 0.02 }).use('lack', '#d8d4c4').cylinder(0.42, 0.32, 0.22, 20, { at: [0, 0.68, 0.45], ...along, bevel: 0 }).cylinder(0.32, 0.32, 1.5, 20, { at: [0, 0.68, 0.67], ...along, bevel: 0 });
      r.use('lack', '#4f6a48').lathe([[0.32, 0], [0.28, 0.45], [0.14, 1.0], [0, 1.3]], 20, { at: [0, 0.68, 2.17], ...along });
      ring(r, 'T', 0.328, 1.85, 0.2); ring(r, '#d8d4c4', 0.426, -0.7, 0.14); fins(r, '#3c5238', -1.25, 0.4, 0.6, 0.75); nozzle(r, 0.42);
    },
  },
  /** Ein langer, kantiger Behälter mit abgeschrägten Ecken. */
  japan: {
    cradle(t) {
      t.use('lack', 'H').cylinder(0.72, 0.72, 4.8, 8, { at: [0, 0.6, -1.65], rot: [PI / 2, PI / 8, 0], bevel: 0.03 });
      for (const z of [-1.3, 0.2, 1.7]) t.use('lack', 'D').cylinder(0.77, 0.77, 0.34, 8, { at: [0, 0.6, z], rot: [PI / 2, PI / 8, 0], bevel: 0.03 });
      t.use('lack', '#b9bdb8').cylinder(0.64, 0.55, 0.12, 8, { at: [0, 0.6, 3.15], rot: [PI / 2, PI / 8, 0], bevel: 0.02 });
      t.use('lack', 'T').cylinder(0.735, 0.735, 0.2, 8, { at: [0, 0.6, 2.5], rot: [PI / 2, PI / 8, 0], bevel: 0 });
      t.use('metall', SOOT).cylinder(0.5, 0.58, 0.16, 12, { at: [0, 0.6, -1.78], ...along, bevel: 0 });
    },
  },
  /** Alte ungelenkte Rakete: dicker Kopf, schlanker Körper, große Flossen. */
  afrika: {
    cradle(t) {
      t.use('metall', '#5a4a38').box(0.34, 0.24, 4.9, { at: [0, 0.0, 0.7], bevel: 0.02 });
      for (const s of SIDES) for (let i = 0; i < 5; i++) t.rod([s * 0.5, 0.1, -1.4 + i], [0, 0.0, -0.9 + i], 0.035, 5);
      for (const s of SIDES) t.rod([s * 0.5, 0.1, -1.4], [s * 0.5, 0.1, 2.6], 0.045, 6);
    },
    rocket(r) {
      r.use('lack', '#8a7a4c').cylinder(0.29, 0.29, 3.2, 18, { at: [0, 0.68, -1.6], ...along, bevel: 0.02 });
      r.use('lack', '#c9c0a4').lathe([[0.29, 0], [0.46, 0.3], [0.48, 0.9], [0.34, 1.5], [0.12, 1.95], [0, 2.02]], 20, { at: [0, 0.68, 1.5], ...along });
      ring(r, 'T', 0.487, 2.25, 0.18); ring(r, '#6b4a32', 0.296, 0.2, 0.5); fins(r, '#8a7a4c', -1.3, 0.28, 0.85, 0.8); nozzle(r, 0.3);
    },
  },
  /** Drei gebündelte Rohre unter Tarnnetz. */
  suedamerika: {
    cradle(t) {
      for (const [x, y] of [[-0.44, 0.42], [0.44, 0.42], [0, 1.16]] as const) {
        t.use('lack', 'H').cylinder(0.42, 0.42, 4.6, 20, { at: [x, y, -1.6], ...along, bevel: 0.03 }).use('lack', '#c8a23a').lathe([[0.39, 0], [0.34, 0.1], [0, 0.18]], 18, { at: [x, y, 3.0], ...along });
        t.use('metall', SOOT).cylinder(0.3, 0.36, 0.16, 14, { at: [x, y, -1.74], ...along, bevel: 0 });
        for (const z of [-1.2, 0.6, 2.4]) t.use('metall', DARK).cylinder(0.45, 0.45, 0.12, 20, { at: [x, y, z], ...along, bevel: 0.01 });
      }
      t.use('lack', 'T').cylinder(0.432, 0.432, 0.24, 20, { at: [0, 1.16, 1.5], ...along, bevel: 0 });
      for (let i = 0; i < 16; i++) t.use('stoff', ['#3f5a2a', '#5a6f33', '#2f4522'][i % 3]!).box(0.5, 0.03, 0.14, { at: [Math.sin(i * 2.4) * 0.45, 1.5 - Math.abs(Math.sin(i * 2.4)) * 0.45, -1.1 + (i % 8) * 0.28], rot: [0.2, i, Math.sin(i * 2.4) * -0.8], bevel: 0 });
    },
  },
};
export const countryLaunch = (look: Look): Launch | undefined => LAUNCHES[look];

/** Rohrpaket der Fernabwehr: liegt flach in Richtung +z, Drehpunkt am Heck, 5,1 lang. */
type Pack = (p: Mesh) => void;
const tubes = (p: Mesh, list: readonly (readonly [number, number])[], r: number, cap: string, o: { sides?: number; bands?: number; tint?: string } = {}): void => {
  list.forEach(([x, y], i) => {
    const n = o.sides ?? 20;
    const rot: P3 = [PI / 2, n < 12 ? PI / n : 0, 0];
    p.use('lack', o.tint ?? 'H', i % 2 ? 1.05 : 0.95).cylinder(r, r, 5.1, n, { at: [x, y, -0.5], rot, bevel: 0.03 });
    for (let k = 0; k < (o.bands ?? 3); k++) p.use('metall', DARK).cylinder(r * 1.06, r * 1.06, 0.11, n, { at: [x, y, 0.1 + (k * 4.1) / ((o.bands ?? 3) - 1)], rot, bevel: 0.01 });
    p.use('lack', cap).lathe([[r * 0.93, 0], [r * 0.84, 0.08], [r * 0.45, 0.15], [0, 0.17]], 16, { at: [x, y, 4.6], ...along });
    p.use('metall', SOOT).cylinder(r * 0.75, r * 0.84, 0.14, 12, { at: [x, y, -0.62], ...along, bevel: 0 });
  });
};
const cells = (p: Mesh, nx: number, ny: number, w: number, h: number, cap: string): void => {
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const [x, y] = [(i - (nx - 1) / 2) * w, 0.1 + j * h];
    p.use('lack', 'H', (i + j) % 2 ? 1.05 : 0.95).box(w - 0.06, h - 0.06, 5.1, { at: [x, y, 2.05], bevel: 0.04 });
    p.use('lack', cap).box(w - 0.2, h - 0.2, 0.05, { at: [x, y + 0.07, 4.62], bevel: 0.01 });
    p.use('metall', SOOT).box(w - 0.24, h - 0.24, 0.1, { at: [x, y + 0.09, -0.54], bevel: 0 });
  }
};
const PACKS: Partial<Record<Look, Pack>> = {
  tuerkei(p) { cells(p, 2, 2, 0.98, 0.92, '#c9c5b6'); for (const z of [0, 1.35, 2.7, 4.05]) p.use('lack', 'D').box(2.06, 1.94, 0.13, { at: [0, 0.03, z], bevel: 0.02 }); },
  europa(p) { cells(p, 4, 2, 0.5, 0.86, '#c8b25a'); p.use('lack', 'D').box(2.14, 0.12, 5.1, { at: [0, 0.86, 2.05], bevel: 0.02 }); for (const z of [-0.35, 4.4]) p.box(2.14, 1.86, 0.16, { at: [0, 0.02, z], bevel: 0.03 }); },
  arabien(p) {
    tubes(p, [[-0.52, 0.5], [0.52, 0.5], [-0.52, 1.5], [0.52, 1.5]], 0.5, '#b8402f', { sides: 8, bands: 4 });
  },
  indien(p) { tubes(p, [[-0.68, 0.45], [0, 0.45], [0.68, 0.45], [-0.68, 1.15], [0, 1.15], [0.68, 1.15]], 0.335, '#d8d2bd'); },
  pakistan(p) { for (const y of [0.42, 1.0, 1.58]) tubes(p, [[-0.75, y], [-0.25, y], [0.25, y], [0.75, y]], 0.25, '#4f6a48', { bands: 2 }); },
  japan(p) { cells(p, 3, 2, 0.66, 0.9, '#b9bdb8'); for (const s of SIDES) p.use('lack', 'D').box(0.1, 1.5, 4.4, { at: [s * 1.02, 0.2, 2.05], top: [1, 0.94], bevel: 0.03 }); },
  afrika(p) {
    for (const [x, y] of [[-0.5, 0.5], [0.5, 0.5], [-0.5, 1.45], [0.5, 1.45]] as const) {
      p.use('lack', '#d2ccb8').cylinder(0.26, 0.26, 4.3, 16, { at: [x, y, -0.4], ...along, bevel: 0.02 }).lathe([[0.26, 0], [0.2, 0.45], [0.08, 0.85], [0, 0.95]], 16, { at: [x, y, 3.9], ...along });
      for (let k = 0; k < 4; k++) p.use('lack', '#8a7a4c').box(0.035, 0.34, 0.6, { at: [x + Math.sin((k * PI) / 2 + PI / 4) * 0.25, y + Math.cos((k * PI) / 2 + PI / 4) * 0.25, 0.1], rot: [0, 0, -((k * PI) / 2 + PI / 4)], top: [1, 0.5], bevel: 0 });
      p.use('metall', '#5a4a38').box(0.16, 0.16, 4.6, { at: [x, y - 0.4, 1.8], bevel: 0.01 });
    }
    for (const z of [0.2, 2.0, 3.6]) { for (const s of SIDES) p.use('metall', '#5a4a38').rod([s * 0.95, 0, z], [s * 0.95, 1.95, z], 0.05, 6); for (const y of [0.05, 1.0, 1.95]) p.rod([-0.95, y, z], [0.95, y, z], 0.05, 6); }
  },
  suedamerika(p) { tubes(p, [[-0.56, 0.42], [0.56, 0.42], [0, 1.0], [-0.56, 1.58], [0.56, 1.58]], 0.4, '#c8a23a'); leaves(p, 14, 2.02, 1.8, 0.8); },
};
export const hasPack = (look: Look): boolean => look in PACKS;
export function countryPack(p: Mesh, look: Look): boolean {
  const draw = PACKS[look];
  draw?.(p);
  return Boolean(draw);
}

/** Radarschüssel mit Rück- und Innenseite, nach vorn und etwas nach oben gerichtet. */
const bowl = (m: Mesh, paint: string, shape: P2[], at: P3, lean: number): void => {
  const o = { at, rot: [PI / 2 - lean, 0, 0] as P3 };
  m.use('lack', paint).lathe(shape, 20, o).lathe([...shape].reverse().map(([r, y]): P2 => [r, y + 0.03]), 20, o);
};

/** Radar auf dem Dach der Kabine: So stößt es nicht ans Rohrpaket, wenn das während der Fahrt flach liegt. Gezeichnet um z = 1,05. */
const RADARS: Partial<Record<Look, (m: Mesh) => void>> = {
  tuerkei(m) { mast(m, 0.75, 1.15, 0.6); m.use('lack', '#c3c7bf').box(1.3, 0.32, 0.12, { at: [0.35, 2.66, 1.15], rot: [-0.15, 0, 0], bevel: 0.03 }); },
  russland(m) { m.use('lack', 'D').box(1.9, 1.3, 0.16, { at: [0, 2.05, 1.25], rot: [-0.3, 0, 0], bevel: 0.03 }); for (let i = 0; i < 6; i++) m.use('metall', '#3c4038').box(1.7, 0.05, 0.04, { at: [0, 2.2 + i * 0.19, 1.34 - i * 0.056], rot: [-0.3, 0, 0], bevel: 0 }); },
  europa(m) { m.use('lack', '#c9ccc4').cylinder(0.5, 0.46, 0.5, 20, { at: [0, 2.12, 1.05], bevel: 0.06 }).use('metall', DARK).cylinder(0.54, 0.54, 0.06, 20, { at: [0, 2.1, 1.05] }); },
  arabien(m) { m.use('lack', '#d8d2c0').lathe([[0.55, 0], [0.62, 0.25], [0.5, 0.62], [0.26, 0.82], [0, 0.88]], 22, { at: [0.3, 2.14, 1.05] }); },
  indien(m) { mast(m, 0, 1.05, 0.45); bowl(m, '#a9ada4', [[0.06, 0], [0.5, 0.12], [0.78, 0.34]], [0, 2.7, 1.0], 0.3); },
  pakistan(m) { mast(m, 0, 1.05, 0.5); for (let i = 0; i < 6; i++) m.use('metall', '#8d9288').rod([-0.75, 2.5 + i * 0.1, 1.1], [0.75, 2.5 + i * 0.1, 1.1], 0.025, 5); for (const x of [-0.75, 0, 0.75]) m.rod([x, 2.45, 1.1], [x, 3.05, 1.1], 0.03, 5); },
  japan(m) { m.use('lack', '#b9bdb8').loft(rect(0, 1.05, 1.2, 0.95), 2.12, rect(0, 1.05, 0.8, 0.55), 2.85, { bevel: 0.03 }); for (const s of SIDES) m.use('lack', '#5b636a').box(0.03, 0.46, 0.5, { at: [s * 0.53, 2.24, 1.05], rot: [0, 0, s * 0.26], bevel: 0 }); },
  afrika(m) { mast(m, 0.5, 1.05, 0.7); bowl(m, '#b6a877', [[0.05, 0], [0.36, 0.1], [0.52, 0.28]], [0.5, 2.86, 1.05], 0.2); mast(m, -0.6, 1.05, 1.2); },
  suedamerika(m) { mast(m, 0, 1.05, 0.35); m.use('lack', '#8e9a86').box(1.7, 0.24, 0.2, { at: [0, 2.48, 1.05], top: [0.9, 0.8], bevel: 0.05 }); },
};
const mast = (m: Mesh, x: number, z: number, h: number): void => { m.use('metall', STEEL).cylinder(0.08, 0.07, h, 10, { at: [x, 2.1, z] }); };
export function countryRadar(m: Mesh, look: Look): boolean {
  const draw = RADARS[look];
  const short = look === 'arabien' || look === 'afrika';
  if (draw) m.group({ at: [0, short ? 0.12 : 0.2, short ? 1.15 : 1.5] }, () => draw(m));
  return Boolean(draw);
}

/** Radarhaube des Hagelfängers: Umriss als Drehkörper oder eigene Form. Unterkante auf 1,5, höchstens 1,3 hoch. */
const DOMES: Partial<Record<Look, (t: Mesh) => void>> = {
  china(t) { t.use('metall', STEEL).cylinder(0.06, 0.05, 0.5, 8, { at: [0, 1.48, -0.3] }); t.use('lack', '#c3c9bd').box(1.3, 0.62, 0.1, { at: [0, 1.95, -0.3], rot: [-0.2, 0, 0], bevel: 0.03 }); for (let i = 0; i < 5; i++) t.use('metall', DARK).box(0.03, 0.5, 0.02, { at: [-0.5 + i * 0.25, 2.0, -0.25], rot: [-0.2, 0, 0], bevel: 0 }); },
  tuerkei(t) { t.use('lack', 'H').loft(rect(0, -0.3, 0.8, 0.8), 1.5, rect(0, -0.3, 0.5, 0.5), 2.2, { bevel: 0.04 }); t.use('lack', '#c3c7bf').box(0.9, 0.16, 0.1, { at: [0, 2.28, -0.3], bevel: 0.02 }); },
  russland(t) { t.use('lack', 'D').cylinder(0.5, 0.5, 0.16, 22, { at: [0, 2.2, -0.35], rot: [PI / 2 - 0.15, 0, 0], bevel: 0.03 }); t.use('metall', STEEL).cylinder(0.1, 0.08, 0.5, 8, { at: [0, 1.48, -0.35] }); t.use('lack', 'H').box(1.0, 0.2, 0.14, { at: [0, 2.72, -0.4], bevel: 0.03 }); },
  europa(t) { t.use('lack', '#cfd2ca').lathe([[0.42, 0], [0.52, 0.2], [0.55, 0.48], [0.46, 0.78], [0.25, 0.96], [0, 1.02]], 24, { at: [0, 1.5, -0.25] }); },
  arabien(t) { t.use('lack', '#dcd3bb').lathe([[0.4, 0], [0.4, 0.5], [0.36, 0.8], [0.2, 1.1], [0, 1.28]], 22, { at: [0, 1.5, -0.25] }); },
  indien(t) { t.use('metall', STEEL).cylinder(0.08, 0.06, 0.5, 8, { at: [0, 1.48, -0.3] }); bowl(t, '#a9ada4', [[0.05, 0], [0.38, 0.1], [0.58, 0.28]], [0, 2.2, -0.35], 0.2); },
  pakistan(t) { t.use('metall', STEEL).cylinder(0.07, 0.05, 0.55, 8, { at: [0, 1.48, -0.3] }); for (let i = 0; i < 5; i++) t.use('metall', '#8d9288').rod([-0.6, 2.0 + i * 0.12, -0.3], [0.6, 2.0 + i * 0.12, -0.3], 0.022, 5); for (const x of [-0.6, 0, 0.6]) t.rod([x, 1.96, -0.3], [x, 2.52, -0.3], 0.028, 5); },
  japan(t) { t.use('lack', '#b9bdb8').cylinder(0.52, 0.4, 1.0, 8, { at: [0, 1.5, -0.25], rot: [0, PI / 8, 0], bevel: 0.05 }); for (let k = 0; k < 4; k++) t.use('lack', '#5b636a').box(0.34, 0.5, 0.03, { at: [Math.sin(k * PI / 2) * 0.47, 1.75, -0.25 + Math.cos(k * PI / 2) * 0.47], rot: [-0.11, k * PI / 2, 0], bevel: 0 }); },
  afrika(t) { t.use('metall', STEEL).cylinder(0.06, 0.05, 0.75, 8, { at: [0.2, 1.48, -0.35] }); t.use('lack', '#b6a877').cylinder(0.34, 0.34, 0.2, 18, { at: [0.2, 2.3, -0.4], ...along, bevel: 0.05 }); t.use('stoff', '#8a7a4a').cylinder(0.16, 0.16, 1.0, 10, { at: [-0.5, 1.56, -0.7], rot: [0, 0, -PI / 2], bevel: 0.04 }); },
  suedamerika(t) { t.use('lack', '#8e9a86').box(1.3, 0.22, 0.24, { at: [0, 1.95, -0.3], top: [0.9, 0.8], bevel: 0.05 }); t.use('metall', STEEL).cylinder(0.08, 0.06, 0.5, 8, { at: [0, 1.48, -0.3] }); leaves(t, 8, 1.55, -0.55, 0.4); },
};

/** Hagelfänger des Landes: gleiche Kanone, eigener Anstrich und eigenes Radar. */
export function countryCatcher(look: Look, livery: Livery, name: string): ModelSource {
  const source = interceptTank(DOMES[look]);
  return { ...source, name, surface: { ...source.surface, livery } };
}
