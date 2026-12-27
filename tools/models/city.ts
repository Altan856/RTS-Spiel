/** Stadt: Bürohaus, Ladenzeile, Tankstelle und alles, was an der Straße steht. Keine echten Marken, alle Schilder ohne Schrift. */
import { cooler, crate, dish, ladder, pipe } from './buildings.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import { staged } from './staging.ts';
import type { SurfaceSpec } from './surface.ts';

const SIDES = [-1, 1] as const;
const DARK = '#23282b';
const STEEL = '#6b7276';
const FRAME = '#d5d8d6';
const LIT = '#ffd9a0';
const { PI } = Math;
const along = { rot: [PI / 2, 0, 0] as const };

export const surface = (o: Partial<SurfaceSpec> = {}): SurfaceSpec => ({ resolution: 1024, style: 'gebaeude', dustHeight: 1.0, dustAmount: 0.55, reach: 0.9, noBottom: ['body'], ...o });
export const thrifty = (): Mesh => Object.assign(new Mesh(), { thrifty: true });

export const plot = (m: Mesh, size: number): void => {
  m.use('beton', '#a8a59d').box(size, 0.26, size, { at: [0, -0.12, 0], bevel: 0.05 });
};

/** Fensterband mit Rahmen. Einzelne Fenster sind erleuchtet, manche Scheiben fehlen. `turn` dreht um die Hochachse. */
export function windows(m: Mesh, x: number, y: number, z: number, turn: number, w: number, h: number, n: number, seed: number): void {
  m.group({ at: [x, y, z], rot: [0, turn, 0] }, () => {
    m.share(`band ${w.toFixed(2)} ${h.toFixed(2)} ${n}`, () => {
      m.use('metall', '#878d8f').box(w + 0.08, 0.06, 0.12, { at: [0, -0.06, 0.02], bevel: 0.01 }).box(w + 0.08, 0.05, 0.1, { at: [0, h, 0.02], bevel: 0.01 });
      for (let i = 0; i <= n; i++) m.box(0.05, h, 0.08, { at: [-w / 2 + (i * w) / n, 0, 0.02], bevel: 0 });
    });
    for (let i = 0; i < n; i++) {
      const k = (i * 7 + seed * 5) % 11;
      const at: P3 = [-w / 2 + ((i + 0.5) * w) / n, 0.0, 0.0];
      if (k === 3) m.use('licht', LIT, 1, 0.35).box(w / n - 0.05, h, 0.03, { at, bevel: 0 }).set({ glow: 0 });
      else m.use('glas', k === 7 ? '#0b0e10' : ['#31505e', '#3a5c6a', '#2a4552'][k % 3]!).box(w / n - 0.05, h, 0.03, { at, bevel: 0 });
      if (k === 5) m.use('stoff', '#cfc8b6').box((w / n) * 0.9, h * 0.45, 0.015, { at: [at[0], h * 0.55, 0.022], bevel: 0 });
    }
    return m;
  });
}

/** Bürohaus mit Glasfassade, zurückgesetztem Dachgeschoss und Technik auf dem Dach. */
function office(): ModelSource {
  const m = thrifty();
  plot(m, 7.7);
  const [w, d, floors, rise] = [6.2, 5.8, 8, 1.08];
  // Sockel mit hoher Eingangshalle
  m.use('beton', '#8d8f8d').box(w, 1.5, d, { at: [0, 0.12, -0.3], bevel: 0.04 });
  windows(m, 0, 0.35, d / 2 - 0.28, 0, 5.2, 1.05, 6, 1);
  m.use('metall', FRAME).box(2.0, 0.12, 1.1, { at: [0, 1.42, d / 2 + 0.2], bevel: 0.02 });
  for (const s of SIDES) m.use('metall', STEEL).cylinder(0.05, 0.05, 1.3, 10, { at: [s * 0.9, 0.12, d / 2 + 0.6] });
  m.use('glas', '#1d3038').box(1.3, 1.1, 0.05, { at: [0, 0.14, d / 2 - 0.24], bevel: 0 });
  for (let f = 0; f < floors; f++) {
    const y = 1.62 + f * rise;
    const set = f === floors - 1 ? 0.75 : 0;
    m.use('beton', f % 2 ? '#c9cbc7' : '#d3d4cf').box(w - set * 2, rise, d - set * 2, { at: [0, y, -0.3], bevel: 0.02 });
    m.use('metall', '#9da3a4').box(w - set * 2 + 0.12, 0.1, d - set * 2 + 0.12, { at: [0, y + rise - 0.1, -0.3], bevel: 0.015 });
    for (const s of SIDES) {
      windows(m, 0, y + 0.22, -0.3 + s * (d / 2 - set + 0.01), s > 0 ? 0 : PI, w - set * 2 - 0.5, 0.66, set ? 5 : 7, f * 3 + (s > 0 ? 0 : 4));
      windows(m, s * (w / 2 - set + 0.01), y + 0.22, -0.3, (s * PI) / 2, d - set * 2 - 0.5, 0.66, set ? 4 : 6, f * 5 + (s > 0 ? 1 : 6));
    }
  }
  const top = 1.62 + floors * rise;
  // Senkrechte Lisenen geben dem Turm Tiefe
  for (const x of [-w / 2, -w / 6, w / 6, w / 2]) for (const s of SIDES) m.use('metall', FRAME).box(0.14, (floors - 1) * rise, 0.2, { at: [x, 1.6, -0.3 + s * (d / 2 + 0.05)], bevel: 0.01 });
  for (const s of SIDES) m.use('beton', '#b9bbb6').box(w - 1.4, 0.3, 0.12, { at: [0, top, -0.3 + s * (d / 2 - 0.8)], bevel: 0.02 }).box(0.12, 0.3, d - 1.5, { at: [s * (w / 2 - 0.8), top, -0.3], bevel: 0.02 });
  cooler(m, -1.2, top + 0.02, 0.4, 1.0);
  cooler(m, 0.1, top + 0.02, 0.4, 1.0);
  m.use('beton', '#a7a9a5').box(1.3, 0.9, 1.1, { at: [1.4, top, -1.3], bevel: 0.03 });
  m.use('metall', STEEL).cylinder(0.05, 0.02, 2.6, 8, { at: [-1.6, top, -1.7] }).rod([-1.6, top + 1.2, -1.7], [-0.9, top, -1.2], 0.012, 4).rod([-1.6, top + 1.2, -1.7], [-2.1, top, -1.0], 0.012, 4);
  m.use('licht', '#ff4030', 1, 1.2).cylinder(0.06, 0.05, 0.1, 8, { at: [-1.6, top + 2.6, -1.7], bevel: 0 }).set({ glow: 0 });
  m.use('metall', STEEL).cylinder(0.04, 0.03, 0.4, 7, { at: [1.4, top + 0.88, -1.3] });
  dish(m, { at: [1.4, top + 1.3, -1.3], rot: [0.7, 0.4, 0] });
  // Vorplatz: Pflanzkübel, Poller
  for (const s of SIDES) {
    m.use('beton', '#96958e').box(1.1, 0.42, 0.6, { at: [s * 2.6, 0.12, 3.2], bevel: 0.04 });
    for (let i = 0; i < 4; i++) m.use('stoff', ['#4f6b34', '#61803f'][i % 2]!).lathe([[0, 0], [0.24, 0.1], [0.27, 0.3], [0.13, 0.48], [0, 0.52]], 7, { at: [s * 2.6 - 0.36 + i * 0.24, 0.5, 3.2 + (i % 2) * 0.08] });
  }
  return staged({ name: 'buero', parts: [{ name: 'body', mesh: m }], surface: surface({ dustAmount: 0.35, soot: [{ part: 'body', at: [w / 2, 5.2, 0.6], radius: 1.1, strength: 0.5 }] }) });
}

/** Ladenzeile: vier Geschäfte mit Markisen, darüber Wohnungen mit Balkonen. */
function shops(): ModelSource {
  const m = thrifty();
  plot(m, 7.7);
  const front = 2.35;
  const shades = ['#c9b28a', '#b77d5c', '#d6cdb8', '#a9b0a4'];
  const cloth = ['#9b2f27', '#2f6a55', '#c2902c', '#2d5478'];
  for (let i = 0; i < 4; i++) {
    const x = -2.7 + i * 1.8;
    const h = 3.7 + [0.0, 0.5, 0.15, 0.7][i]!;
    m.use('beton', shades[i]!).box(1.8, h, 4.9, { at: [x, 0.12, -0.1], bevel: 0.03 });
    m.use('beton', shades[i]!, 0.8).box(1.86, 0.16, 5.0, { at: [x, 0.12 + h, -0.1], bevel: 0.03 }).box(1.84, 0.1, 0.12, { at: [x, 1.86, front + 0.02], bevel: 0.02 });
    // Schaufenster, Ladentür, Schild ohne Schrift, Markise
    m.use('glas', '#2b434d').box(0.95, 1.15, 0.05, { at: [x - 0.3, 0.42, front], bevel: 0 });
    m.use('licht', LIT, 0.9, 0.3).box(0.8, 0.5, 0.03, { at: [x - 0.3, 0.5, front - 0.0], bevel: 0 }).set({ glow: 0 });
    m.use('metall', DARK).box(1.05, 0.06, 0.1, { at: [x - 0.3, 0.36, front + 0.02], bevel: 0 }).box(0.04, 1.2, 0.08, { at: [x - 0.3, 0.4, front + 0.02], bevel: 0 });
    m.use('holz', ['#5b3a28', '#33503f', '#6a4a2c', '#36454f'][i]!).box(0.52, 1.42, 0.07, { at: [x + 0.52, 0.14, front], bevel: 0.01 });
    m.use('lack', cloth[i]!, 0.9).box(1.6, 0.3, 0.08, { at: [x, 1.98, front + 0.05], bevel: 0.02 });
    m.use('lack', '#efe8d6').box(0.7 + (i % 2) * 0.3, 0.09, 0.02, { at: [x, 2.08, front + 0.1], bevel: 0 });
    for (let k = 0; k < 6; k++) m.use('stoff', k % 2 ? '#e6ddc6' : cloth[i]!).box(0.27, 0.03, 0.95, { at: [x - 0.69 + k * 0.275, 1.72, front + 0.42], rot: [0.32, 0, 0], bevel: 0 });
    // Obergeschoss
    for (const dx of [-0.42, 0.42]) {
      m.use('beton', '#e3dcc8').box(0.62, 0.95, 0.06, { at: [x + dx, 2.5, front + 0.0], bevel: 0.01 });
      m.use((i + (dx > 0 ? 1 : 0)) % 3 ? 'glas' : 'licht', (i + (dx > 0 ? 1 : 0)) % 3 ? '#2c4753' : LIT, 1, (i + (dx > 0 ? 1 : 0)) % 3 ? 0 : 0.3).box(0.48, 0.8, 0.04, { at: [x + dx, 2.57, front + 0.025], bevel: 0 }).set({ glow: 0 });
    }
    if (i % 2) {
      m.use('beton', '#b9b2a2').box(1.5, 0.1, 0.6, { at: [x, 2.38, front + 0.3], bevel: 0.02 });
      for (let k = 0; k <= 9; k++) m.use('metall', DARK).rod([x - 0.72 + k * 0.16, 2.46, front + 0.56], [x - 0.72 + k * 0.16, 2.9, front + 0.56], 0.012, 4);
      m.rod([x - 0.74, 2.9, front + 0.56], [x + 0.74, 2.9, front + 0.56], 0.02, 5);
    }
    // Dach
    if (i === 0) cooler(m, x, 0.28 + h, -0.9, 0.9);
    if (i === 1) m.use('beton', '#8f5a42').box(0.4, 0.8, 0.4, { at: [x + 0.4, 0.2 + h, -1.6], bevel: 0.03 });
    if (i === 2) {
      m.use('metall', STEEL).cylinder(0.04, 0.03, 0.35, 7, { at: [x, 0.26 + h, -0.4] });
      dish(m, { at: [x, 0.62 + h, -0.4], rot: [0.8, 0.5, 0] });
    }
    if (i === 3) for (const dz of [-1.6, -0.6]) m.use('glas', '#122a55').box(1.4, 0.04, 0.8, { at: [x, 0.42 + h, dz], rot: [0.4, 0, 0], bevel: 0 });
  }
  for (const s of SIDES) for (const y of [0.9, 2.6]) for (const z of [-1.4, 0.4]) m.use('glas', '#2c4753').box(0.05, 0.7, 0.6, { at: [s * 3.61, y, z], bevel: 0 });
  pipe(m, [[3.66, 3.6, -1.9], [3.66, 0.2, -1.9]], 0.05, '#8a8f8d');
  ladder(m, -3.64, -1.6, 0.2, 3.8, 0, 0);
  // Gehsteig: Kisten mit Ware, Tisch und Stühle
  for (const [x, z] of [[-3.0, 3.0], [-2.5, 3.1]] as const) crate(m, x, 0.14, z, 0.36, 0.1, '#8a6a40');
  m.use('metall', '#c9ccc9').cylinder(0.3, 0.3, 0.03, 16, { at: [1.0, 0.68, 3.2] }).cylinder(0.03, 0.03, 0.55, 8, { at: [1.0, 0.14, 3.2] });
  for (const s of SIDES) m.use('holz', '#7a5434').box(0.26, 0.05, 0.26, { at: [1.0 + s * 0.52, 0.42, 3.2], bevel: 0.01 }).box(0.04, 0.4, 0.26, { at: [1.0 + s * 0.65, 0.45, 3.2], bevel: 0.01 });
  return staged({ name: 'laden', parts: [{ name: 'body', mesh: m }], surface: surface({ soot: [{ part: 'body', at: [0.9, 2.9, front], radius: 0.7, strength: 0.5 }] }) });
}

/** Tankstelle: Dach auf Stützen, drei Zapfsäulen, Kassenhaus, Preismast ohne Schrift. */
function station(): ModelSource {
  const m = thrifty();
  plot(m, 7.7);
  m.use('beton', '#8a8a86').box(7.2, 0.04, 4.6, { at: [0, 0.13, 1.3], bevel: 0 });
  // Kassenhaus
  m.use('beton', '#d9d8d0').box(5.6, 1.7, 2.1, { at: [-0.4, 0.12, -2.4], bevel: 0.03 });
  m.use('lack', '#b8382c').box(5.7, 0.3, 2.2, { at: [-0.4, 1.8, -2.4], bevel: 0.03 });
  windows(m, -0.9, 0.35, -1.34, 0, 3.6, 1.1, 5, 2);
  m.use('glas', '#1f343d').box(0.9, 1.35, 0.05, { at: [1.5, 0.16, -1.33], bevel: 0 });
  cooler(m, -1.8, 2.1, -2.5, 0.8);
  // Dach über den Säulen
  for (const x of [-2.3, 2.3]) for (const z of [0.6, 2.4]) m.use('metall', FRAME).box(0.2, 2.9, 0.2, { at: [x, 0.14, z], bevel: 0.02 });
  m.use('lack', '#e9e8e2').box(6.8, 0.42, 3.7, { at: [0, 3.0, 1.5], bevel: 0.04 });
  m.use('lack', '#b8382c').box(6.9, 0.16, 3.8, { at: [0, 3.12, 1.5], bevel: 0.01 });
  for (const x of [-1.8, 0, 1.8]) for (const z of [0.7, 2.3]) m.use('licht', '#fff3d6', 1, 1).box(0.7, 0.03, 0.25, { at: [x, 2.98, z], bevel: 0 }).set({ glow: 0 });
  for (const x of [-1.9, 0, 1.9]) {
    m.use('beton', '#b9b8b0').box(0.6, 0.14, 1.7, { at: [x, 0.15, 1.5], bevel: 0.03 });
    m.use('lack', '#d4d6d2').box(0.42, 1.15, 0.6, { at: [x, 0.28, 1.5], bevel: 0.05 });
    m.use('lack', '#b8382c').box(0.44, 0.2, 0.62, { at: [x, 1.36, 1.5], bevel: 0.03 });
    for (const s of SIDES) {
      m.use('glas', '#10181b').box(0.02, 0.26, 0.36, { at: [x + s * 0.215, 0.98, 1.5], bevel: 0 });
      m.use('gummi', '#141414').rod([x + s * 0.23, 0.9, 1.3], [x + s * 0.32, 0.4, 1.38], 0.022, 5).rod([x + s * 0.32, 0.4, 1.38], [x + s * 0.24, 0.86, 1.62], 0.022, 5);
    }
  }
  // Mast
  m.use('metall', FRAME).box(0.14, 4.4, 0.14, { at: [3.3, 0.14, 3.3], bevel: 0.01 }).box(0.14, 4.4, 0.14, { at: [2.5, 0.14, 3.3], bevel: 0.01 });
  m.use('lack', '#b8382c').box(1.1, 0.7, 0.18, { at: [2.9, 3.9, 3.3], bevel: 0.03 });
  for (let i = 0; i < 3; i++) m.use('licht', '#ffe08a', 1, 0.5).box(0.8, 0.22, 0.2, { at: [2.9, 3.4 - i * 0.36, 3.3], bevel: 0 }).set({ glow: 0 });
  // Gastank
  m.use('lack', '#dcdcd6').cylinder(0.42, 0.42, 1.6, 18, { at: [2.4, 0.75, -3.1], ...along, bevel: 0.1 });
  for (const z of [-2.8, -1.9]) m.use('metall', STEEL).box(0.7, 0.35, 0.1, { at: [2.4, 0.14, z], bevel: 0 });
  return staged({ name: 'tankstelle', parts: [{ name: 'body', mesh: m }], surface: surface({ soot: [{ part: 'body', at: [0, 0.2, 1.5], radius: 1.4, strength: 0.4 }] }) });
}

/* ---------- Straße ---------- */

const tyre = (m: Mesh, x: number, z: number, r: number, w: number): void => {
  const s = Math.sign(x) as 1 | -1;
  m.share(`reifen ${r}`, () => {
    m.use('gummi', '#1a1a1a').cylinder(r, r, w, 16, { at: [x - (s * w) / 2, r, z], rot: [0, 0, (-s * PI) / 2], bevel: 0.03 });
    m.use('metall', '#a5aaac').cylinder(r * 0.62, r * 0.55, 0.03, 12, { at: [x + (s * w) / 2 - s * 0.01, r, z], rot: [0, 0, (-s * PI) / 2], bevel: 0.01 });
  });
};

/** Personenwagen in einer Farbe. Vorn ist +z. */
function car(paint: string, tall = 1): Mesh {
  const m = new Mesh();
  const side = (points: P2[], half: number, inset: number): void => {
    // Seitenansicht als Umriss, quer zur Fahrtrichtung aufgezogen
    m.loft(points, -half, points, half, { rot: [0, 0, -PI / 2], bevel: inset });
  };
  // Umriss in (x = Höhe nach links, z = Länge): Körper liegt nach der Drehung richtig
  m.use('lack', paint);
  side([[-0.24, -1.45], [-0.24, 1.42], [-0.5, 1.5], [-0.62, 1.38], [-0.74, 0.72], [-0.78, -1.3], [-0.66, -1.5]].map(([x, z]): P2 => [x!, z!]), 0.66, 0.05);
  m.use('glas', '#16232a');
  side([[-0.74, 0.62], [-1.1 * tall, 0.16], [-1.12 * tall, -0.75], [-0.76, -1.24]].map(([x, z]): P2 => [x!, z!]), 0.57, 0.03);
  m.use('lack', paint).box(1.0, 0.05, 0.94, { at: [0, 1.1 * tall, -0.3], bevel: 0.03 });
  for (const s of SIDES) {
    for (const z of [0.18, -0.32, -0.8]) m.use('lack', paint).rod([s * 0.57, 0.76, z + (z > 0 ? 0.4 : z < -0.6 ? -0.36 : 0)], [s * 0.5, 1.1 * tall, z], 0.026, 5);
    m.use('licht', '#fff4dc', 1, 0.35).box(0.26, 0.11, 0.04, { at: [s * 0.44, 0.5, 1.47], bevel: 0 }).set({ glow: 0 });
    m.use('licht', '#c4281c', 1, 0.3).box(0.24, 0.1, 0.04, { at: [s * 0.45, 0.6, -1.49], bevel: 0 }).set({ glow: 0 });
    m.use('lack', paint).box(0.08, 0.09, 0.13, { at: [s * 0.72, 0.8, 0.42], bevel: 0.02 });
    tyre(m, s * 0.6, 0.92, 0.27, 0.18);
    tyre(m, s * 0.6, -0.9, 0.27, 0.18);
  }
  m.use('gummi', '#1d1f20').box(1.24, 0.13, 0.1, { at: [0, 0.27, 1.49], bevel: 0.02 }).box(1.24, 0.13, 0.1, { at: [0, 0.3, -1.52], bevel: 0.02 });
  m.use('lack', '#e8e6da').box(0.36, 0.09, 0.02, { at: [0, 0.36, 1.545], bevel: 0 }).box(0.36, 0.09, 0.02, { at: [0, 0.42, -1.575], bevel: 0 });
  return m;
}

function bus(): Mesh {
  const m = new Mesh();
  m.use('lack', '#d8c23a').box(1.7, 1.75, 6.2, { at: [0, 0.32, 0], bevel: 0.1 });
  m.use('lack', '#e9e7dd').box(1.72, 0.32, 6.22, { at: [0, 1.72, 0], bevel: 0.08 });
  m.use('glas', '#17252c').box(1.5, 0.95, 0.04, { at: [0, 0.95, 3.1], bevel: 0 }).box(1.3, 0.6, 0.04, { at: [0, 1.15, -3.1], bevel: 0 });
  for (const s of SIDES) {
    for (let i = 0; i < 6; i++) m.use('glas', '#1c2d35').box(0.04, 0.62, 0.82, { at: [s * 0.855, 1.05, -2.35 + i * 0.94], bevel: 0 });
    m.use('licht', '#fff4dc', 1, 0.35).box(0.26, 0.14, 0.04, { at: [s * 0.58, 0.52, 3.11], bevel: 0 }).set({ glow: 0 });
    m.use('licht', '#c4281c', 1, 0.3).box(0.16, 0.24, 0.04, { at: [s * 0.7, 0.6, -3.11], bevel: 0 }).set({ glow: 0 });
    tyre(m, s * 0.76, 1.95, 0.34, 0.22);
    tyre(m, s * 0.76, -1.9, 0.34, 0.22);
  }
  m.use('glas', '#10181c').box(0.05, 1.35, 0.75, { at: [0.855, 0.42, 2.4], bevel: 0 });
  m.use('beton', '#c9c8c0').box(1.1, 0.16, 1.4, { at: [0, 2.0, -1.2], bevel: 0.04 });
  return m;
}

function van(): Mesh {
  const m = new Mesh();
  m.use('lack', '#e6e6e0').box(1.42, 1.35, 2.5, { at: [0, 0.32, -0.55], bevel: 0.07 });
  m.loft([[-0.7, 0.6], [0.7, 0.6], [0.68, 1.72], [-0.68, 1.72]], 0.32, [[-0.68, 0.6], [0.68, 0.6], [0.64, 1.05], [-0.64, 1.05]], [1.62, 1.62, 1.5, 1.5], { bevel: 0.05 });
  m.use('glas', '#16232a').box(1.16, 0.62, 0.04, { at: [0, 0.92, 1.38], rot: [-0.5, 0, 0], bevel: 0 });
  for (const s of SIDES) {
    m.use('glas', '#16232a').box(0.03, 0.42, 0.42, { at: [s * 0.69, 1.02, 0.86], bevel: 0 });
    m.use('licht', '#fff4dc', 1, 0.35).box(0.24, 0.12, 0.04, { at: [s * 0.46, 0.55, 1.73], bevel: 0 }).set({ glow: 0 });
    m.use('licht', '#c4281c', 1, 0.3).box(0.1, 0.3, 0.04, { at: [s * 0.6, 0.7, -1.81], bevel: 0 }).set({ glow: 0 });
    tyre(m, s * 0.63, 1.1, 0.28, 0.2);
    tyre(m, s * 0.63, -1.15, 0.28, 0.2);
  }
  m.use('gummi', '#1d1f20').box(1.38, 0.14, 0.1, { at: [0, 0.3, 1.74], bevel: 0.02 });
  return m;
}

/** Alle Teile stehen im Ursprung. Sie teilen sich eine Textur und werden nur auf Karten mit Straßen geladen. */
function street(): ModelSource {
  const lampPost = new Mesh();
  lampPost.use('beton', '#8b8c88').cylinder(0.16, 0.13, 0.3, 10, {});
  lampPost.use('metall', '#565d60').cylinder(0.075, 0.05, 4.4, 9, { at: [0, 0.2, 0] }).rod([0, 4.5, 0], [0, 4.85, 0.95], 0.04, 6);
  lampPost.use('metall', '#40474a').box(0.24, 0.1, 0.62, { at: [0, 4.8, 1.15], bevel: 0.03 });
  lampPost.use('licht', '#ffe6b0', 1, 1.3).box(0.18, 0.02, 0.46, { at: [0, 4.79, 1.15], bevel: 0 }).set({ glow: 0 });
  const signal = new Mesh();
  signal.use('metall', '#3f4649').cylinder(0.08, 0.06, 3.2, 9, {}).box(0.3, 0.86, 0.22, { at: [0, 2.6, 0.12], bevel: 0.03 });
  for (const [y, c, g] of [[3.2, '#ff3a28', 1.4], [2.94, '#4a3a10', 0], [2.68, '#123a1c', 0]] as const) signal.use(g ? 'licht' : 'glas', c, 1, g).cylinder(0.085, 0.085, 0.03, 12, { at: [0, y, 0.23], ...along, bevel: 0 }).set({ glow: 0 });
  const bench = new Mesh();
  for (let i = 0; i < 4; i++) bench.use('holz', '#7a5434').box(1.5, 0.05, 0.11, { at: [0, 0.44, -0.18 + i * 0.13], bevel: 0.01 });
  for (let i = 0; i < 3; i++) bench.box(1.5, 0.1, 0.04, { at: [0, 0.6 + i * 0.13, -0.27 - i * 0.03], bevel: 0.01 });
  for (const s of SIDES) bench.use('metall', DARK).box(0.06, 0.44, 0.45, { at: [s * 0.6, 0, 0], bevel: 0.01 }).box(0.05, 0.5, 0.05, { at: [s * 0.6, 0.44, -0.3], rot: [-0.2, 0, 0], bevel: 0 });
  const pole = new Mesh();
  pole.use('holz', '#6d5136').cylinder(0.13, 0.09, 6.2, 9, {}).box(1.9, 0.12, 0.12, { at: [0, 5.5, 0], bevel: 0.02 }).box(1.4, 0.1, 0.1, { at: [0, 4.9, 0], bevel: 0.02 });
  for (const x of [-0.85, -0.3, 0.3, 0.85]) pole.use('beton', '#cfd3cf').cylinder(0.05, 0.04, 0.16, 8, { at: [x, 5.62, 0], bevel: 0.01 });
  const bin = new Mesh();
  bin.use('lack', '#3f5a48').box(1.5, 0.95, 0.85, { at: [0, 0.14, 0], top: [1.08, 1.12], bevel: 0.03 });
  for (const s of SIDES) bin.use('gummi', '#24302a').box(0.72, 0.06, 0.95, { at: [s * 0.38, 1.1, 0.02], rot: [0.08, 0, 0], bevel: 0.02 });
  for (const x of [-0.6, 0.6]) for (const z of [-0.3, 0.3]) bin.use('gummi', '#161616').cylinder(0.08, 0.08, 0.06, 8, { at: [x - 0.03, 0.08, z], rot: [0, 0, -PI / 2] });
  const parts = {
    auto0: car('#d9dad6'), auto1: car('#7c2620'), auto2: car('#3f5468', 1.12), auto3: car('#33363a'), bus: bus(), lieferwagen: van(),
    laterne: lampPost, ampel: signal, bank: bench, mast: pole, muell: bin,
  };
  return {
    name: 'strasse', parts: Object.entries(parts).map(([name, mesh]) => ({ name, mesh })),
    surface: { resolution: 1024, style: 'fahrzeug', dustHeight: 0.7, dustAmount: 0.5, reach: 0.4, rust: 0.1, alone: Object.keys(parts), density: { bus: 0.7, mast: 0.6, laterne: 0.7 } },
  };
}

export const CITY_SOURCES: Record<string, () => ModelSource> = { buero: office, laden: shops, tankstelle: station, strasse: street };
