/** Zivilgebäude der Karte: Wohnhaus, Wohnblock, Lagerhalle und Ölpumpe. Staubig, bewohnt gewesen, jetzt leer. */
import { cooler, crate, dish, ladder, pipe } from './buildings.ts';
import { Mesh, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import { staged } from './staging.ts';
import type { SurfaceSpec } from './surface.ts';

const PLASTER = '#c9b48c';
const PALE = '#d8c8a6';
const OCHRE = '#b88a55';
const TRIM = '#9a8562';
const DARK = '#26241f';
const WOOD = '#6b4a30';
const TEAL = '#3f6f6a';
const RUST = '#7a4a30';
const STEEL = '#62625c';
const SIDES = [-1, 1] as const;

const surface = (o: Partial<SurfaceSpec> = {}): SurfaceSpec => ({
  resolution: 1024, style: 'gebaeude', dustHeight: 1.6, dustAmount: 1, reach: 0.9, noBottom: ['body'], neutral: true, ...o,
});

function plot(m: Mesh, size: number): void {
  m.use('beton', '#a5967a', 0.9).box(size, 0.26, size, { at: [0, -0.12, 0], bevel: 0.06 });
}

/** Fensteröffnung in einer Wand. `turn`: Blickrichtung um die Hochachse. Manche mit Laden, Vorhang oder Brett. */
function opening(m: Mesh, x: number, y: number, z: number, turn: number, w: number, h: number, kind: number): void {
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  const at = (side: number, up: number, out: number): P3 => [x + cos * side + sin * out, y + up, z - sin * side + cos * out];
  const rot: P3 = [0, turn, 0];
  m.use('beton', TRIM).box(w + 0.16, 0.09, 0.16, { at: at(0, -0.09, 0.03), rot, bevel: 0.02 }).box(w + 0.12, 0.08, 0.1, { at: at(0, h, 0.02), rot, bevel: 0.02 });
  m.use('glas', '#12181a').box(w, h, 0.05, { at: at(0, 0, 0), rot, bevel: 0 });
  m.use('holz', WOOD, 0.9).box(0.04, h, 0.03, { at: at(0, 0, 0.035), rot, bevel: 0 });
  if (kind % 4 === 0) {
    // Offene Läden
    for (const s of SIDES) {
      m.use('holz', TEAL, 0.9).box(w * 0.48, h * 0.96, 0.04, { at: at(s * w * 0.76, h * 0.02, 0.06), rot: [0, turn + s * 0.22, 0], bevel: 0.01 });
      for (let i = 0; i < 4; i++) m.use('holz', TEAL, 0.7).box(w * 0.4, 0.025, 0.02, { at: at(s * w * 0.76, h * (0.16 + i * 0.2), 0.095), rot: [0, turn + s * 0.22, 0], bevel: 0 });
    }
  } else if (kind % 4 === 1) m.use('stoff', '#a8674a').box(w * 0.46, h * 0.9, 0.03, { at: at(-w * 0.24, h * 0.05, 0.04), rot, bevel: 0 });
  else if (kind % 4 === 2) for (const k of [0.25, 0.62]) m.use('holz', '#8a6a44').box(w * 1.15, 0.11, 0.035, { at: at(0, h * k, 0.05), rot: [0, turn, k > 0.5 ? 0.12 : -0.08], bevel: 0 });
}

function balcony(m: Mesh, x: number, y: number, z: number, w: number, cloth: string | null): void {
  m.use('beton', PALE, 0.92).box(w, 0.12, 0.75, { at: [x, y, z + 0.36], bevel: 0.03 });
  m.use('metall', '#4a463e').rod([x - w / 2, y + 0.58, z + 0.7], [x + w / 2, y + 0.58, z + 0.7], 0.022, 5);
  for (const s of SIDES) m.rod([x + (s * w) / 2, y + 0.58, z + 0.7], [x + (s * w) / 2, y + 0.58, z], 0.022, 5);
  const n = Math.round(w / 0.17);
  for (let i = 0; i <= n; i++) m.rod([x - w / 2 + (i / n) * w, y + 0.1, z + 0.7], [x - w / 2 + (i / n) * w, y + 0.58, z + 0.7], 0.011, 4);
  if (cloth) m.use('stoff', cloth).box(w * 0.4, 0.5, 0.03, { at: [x - w * 0.18, y + 0.1, z + 0.74], bevel: 0.01 });
}

function waterTank(m: Mesh, x: number, y: number, z: number): void {
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) m.use('metall', STEEL).rod([x + a * 0.26, y, z + b * 0.26], [x + a * 0.26, y + 0.4, z + b * 0.26], 0.025, 5);
  m.use('lack', '#8d8a7c').cylinder(0.4, 0.4, 0.62, 16, { at: [x, y + 0.4, z], bevel: 0.04 }).cylinder(0.12, 0.12, 0.08, 10, { at: [x, y + 1.02, z], bevel: 0.01 });
}

function dwelling(): ModelSource {
  const m = new Mesh();
  plot(m, 5.7);
  // Erdgeschoss, versetztes Obergeschoss, Brüstungen
  m.use('beton', PLASTER).box(4.7, 2.15, 4.1, { at: [0, 0.12, -0.45], bevel: 0.06 });
  m.use('beton', PALE).box(3.2, 1.95, 3.9, { at: [-0.75, 2.27, -0.55], bevel: 0.06 });
  m.use('beton', TRIM).box(4.8, 0.12, 4.2, { at: [0, 2.2, -0.45], bevel: 0.03 }).box(3.32, 0.12, 4.02, { at: [-0.75, 4.16, -0.55], bevel: 0.03 });
  for (const s of SIDES) {
    m.use('beton', PALE, 0.96).box(0.14, 0.4, 4.0, { at: [-0.75 + s * 1.58, 4.26, -0.55], bevel: 0.03 }).box(3.3, 0.4, 0.14, { at: [-0.75, 4.26, -0.55 + s * 1.93], bevel: 0.03 });
  }
  m.use('beton', PLASTER, 0.96).box(1.5, 0.42, 0.13, { at: [1.6, 2.3, 1.54], bevel: 0.03 }).box(0.13, 0.42, 4.1, { at: [2.3, 2.3, -0.45], bevel: 0.03 }).box(1.5, 0.42, 0.13, { at: [1.6, 2.3, -2.42], bevel: 0.03 });
  // Bröckelnder Putz zeigt Ziegel
  for (const [x, y, z, w, h, t] of [[1.5, 0.4, 1.605, 0.8, 0.7, 0], [-1.7, 2.6, 1.41, 0.7, 0.5, 0], [2.355, 0.3, -1.4, 1.0, 0.8, Math.PI / 2]] as const) {
    for (let r = 0; r < Math.round(h / 0.13); r++) for (let c = 0; c < Math.round(w / 0.27); c++) {
      if ((r * 7 + c * 5) % 6 === 0) continue;
      const side = (c - w / 0.54 + 0.5) * 0.27 + (r % 2) * 0.12;
      m.use('beton', '#9a5a3c', 0.85 + ((r * 3 + c) % 4) * 0.08).box(0.24, 0.1, 0.035, { at: [x + Math.cos(t) * side, y + r * 0.13, z - Math.sin(t) * side], rot: [0, t, 0], bevel: 0.01 });
    }
  }
  // Tür mit Vordach, Fenster
  m.use('holz', TEAL).box(0.85, 1.5, 0.08, { at: [0.2, 0.14, 1.62], bevel: 0.02 });
  m.use('beton', TRIM).box(1.1, 0.14, 0.45, { at: [0.2, 0.12, 1.85], bevel: 0.03 });
  m.use('stoff', '#b2593f').box(1.7, 0.05, 0.95, { at: [0.2, 1.85, 2.05], rot: [0.3, 0, 0], bevel: 0.01 });
  for (const s of SIDES) m.use('metall', STEEL).rod([0.2 + s * 0.8, 1.7, 2.48], [0.2 + s * 0.8, 1.95, 1.62], 0.018, 4);
  opening(m, -1.45, 0.85, 1.61, 0, 0.8, 0.75, 0);
  opening(m, 2.36, 0.85, 0.6, Math.PI / 2, 0.75, 0.75, 2);
  opening(m, -2.36, 0.85, -0.9, -Math.PI / 2, 0.75, 0.75, 1);
  opening(m, -1.5, 2.85, 1.41, 0, 0.7, 0.85, 1);
  opening(m, 0.0, 2.55, 1.41, 0, 0.72, 1.2, 3);
  balcony(m, 0.0, 2.38, 1.4, 1.35, '#8f3d2c');
  opening(m, 0.86, 2.85, -1.2, Math.PI / 2, 0.75, 0.8, 0);
  opening(m, -2.36, 2.85, -0.4, -Math.PI / 2, 0.75, 0.8, 2);
  // Dach: Wassertank, Schüsseln, Klimagerät, Wäscheleine
  waterTank(m, -1.7, 4.26, -1.7);
  cooler(m, 0.1, 4.28, -1.9, 0.8);
  m.use('metall', STEEL).cylinder(0.04, 0.03, 0.4, 6, { at: [0.3, 4.28, 0.5] });
  dish(m, { at: [0.3, 4.75, 0.5], rot: [0.8, 0.6, 0] });
  m.use('metall', STEEL).rod([1.05, 2.3, -2.1], [1.05, 3.5, -2.1], 0.025, 5).rod([2.1, 2.3, 1.1], [2.1, 3.5, 1.1], 0.025, 5).rod([1.05, 3.42, -2.1], [2.1, 3.42, 1.1], 0.008, 3);
  for (const [t, c] of [[0.25, '#c9c2b0'], [0.45, '#3f6f8a'], [0.68, '#b2593f']] as const) m.use('stoff', c).box(0.03, 0.55, 0.5, { at: [1.05 + 1.05 * t, 2.88, -2.1 + 3.2 * t], rot: [0, 0.32, 0], bevel: 0 });
  // Hof: Mauer, Krüge, Kisten
  m.use('beton', PLASTER, 0.9).box(0.2, 0.8, 1.9, { at: [-2.55, 0.12, 1.75], bevel: 0.04 }).box(1.5, 0.8, 0.2, { at: [-1.85, 0.12, 2.62], bevel: 0.04 });
  for (const [x, z, r] of [[1.2, 2.1, 0.2], [1.55, 2.3, 0.15]] as const) m.use('beton', OCHRE).lathe([[r * 0.6, 0], [r, r * 0.9], [r * 0.85, r * 1.7], [r * 0.45, r * 2.1], [r * 0.55, r * 2.3]], 12, { at: [x, 0.14, z] });
  crate(m, 2.4, 0.14, 2.3, 0.42, 0.4, '#7a6038');
  ladder(m, 1.0, -1.9, 2.3, 4.5, -0.12, 0);
  return staged({ name: 'wohnhaus', parts: [{ name: 'body', mesh: m }], surface: surface({ soot: [{ part: 'body', at: [-1.45, 1.75, 1.7], radius: 0.7, strength: 0.4 }] }) });
}

function apartments(): ModelSource {
  const m = new Mesh();
  plot(m, 5.7);
  const floors = 4;
  const step = 2.05;
  m.use('beton', '#b3a489').box(4.6, 0.5, 3.9, { at: [0, 0.12, -0.45], bevel: 0.05 });
  m.use('beton', PALE).box(4.4, floors * step, 3.7, { at: [0, 0.5, -0.45], bevel: 0.06 });
  // Treppenhaus als dunklerer Riegel, Geschossbänder
  m.use('beton', OCHRE, 0.95).box(1.15, floors * step + 0.9, 0.5, { at: [0, 0.5, 1.45], bevel: 0.05 });
  for (let f = 0; f <= floors; f++) m.use('beton', TRIM).box(4.52, 0.12, 3.82, { at: [0, 0.44 + f * step, -0.45], bevel: 0.03 });
  for (let f = 0; f < floors; f++) {
    const y = 0.5 + f * step;
    for (const s of SIDES) {
      opening(m, s * 1.42, y + 0.55, 1.41, 0, 0.95, 1.1, f * 3 + (s > 0 ? 1 : 0));
      if (f) balcony(m, s * 1.42, y + 0.22, 1.4, 1.45, (['#8f3d2c', null, '#3f6f8a', '#c2a35a', null, '#6a7d4a'] as const)[(f * 2 + (s > 0 ? 1 : 0)) % 6]!);
      for (const [i, z] of [-1.5, 0.2].entries()) opening(m, s * 2.21, y + 0.6, z, (s * Math.PI) / 2, 0.75, 0.9, f + i * 2 + (s > 0 ? 1 : 2));
      if ((f + (s > 0 ? 1 : 0)) % 2) m.use('lack', '#a9aaa2').box(0.3, 0.36, 0.55, { at: [s * 2.35, y + 0.2, -0.65], bevel: 0.03 });
    }
    m.use('glas', '#151c1f').box(0.5, 0.9, 0.05, { at: [0, y + 0.65, 1.71], bevel: 0 });
  }
  m.use('holz', '#5b4a35').box(0.8, 1.45, 0.08, { at: [0, 0.14, 1.73], bevel: 0.02 });
  m.use('beton', TRIM).box(1.5, 0.12, 0.8, { at: [0, 1.75, 1.95], bevel: 0.03 }).box(1.3, 0.14, 0.5, { at: [0, 0.1, 1.98], bevel: 0.03 });
  // Dach: Brüstung, Aufbau, Tanks, Antennenwald
  const top = 0.5 + floors * step;
  for (const s of SIDES) m.use('beton', PALE, 0.95).box(0.14, 0.45, 3.7, { at: [s * 2.14, top, -0.45], bevel: 0.03 }).box(4.4, 0.45, 0.14, { at: [0, top, -0.45 + s * 1.78], bevel: 0.03 });
  m.use('beton', OCHRE, 0.9).box(1.5, 1.05, 1.4, { at: [0, top, -1.3], bevel: 0.05 });
  waterTank(m, 1.45, top + 0.05, -1.5);
  waterTank(m, 1.45, top + 0.05, -0.55);
  cooler(m, -1.4, top + 0.05, -1.5, 0.9);
  cooler(m, -1.4, top + 0.05, -0.6, 0.9);
  for (const [x, z, a] of [[-1.7, 0.7, 0.4], [-0.9, 0.9, 1], [1.7, 0.7, -0.5]] as const) {
    m.use('metall', STEEL).cylinder(0.04, 0.03, 0.4, 6, { at: [x, top + 0.05, z] });
    dish(m, { at: [x, top + 0.52, z], rot: [0.8, a, 0] });
  }
  m.use('metall', STEEL).rod([0.4, top + 1, -1.6], [0.4, top + 2.4, -1.6], 0.02, 4).rod([0.05, top + 2.2, -1.6], [0.75, top + 2.2, -1.6], 0.012, 4).rod([0.15, top + 1.95, -1.6], [0.65, top + 1.95, -1.6], 0.012, 4);
  pipe(m, [[-2.28, 0.2, 1.2], [-2.28, top, 1.2]], 0.05, '#7d7462');
  crate(m, 2.3, 0.14, 2.2, 0.45, 0.2, '#6d5c3c');
  for (let i = 0; i < 3; i++) m.use('stoff', '#3a3a36', 0.8 + i * 0.1).box(0.4, 0.3, 0.36, { at: [-2.1 + i * 0.38, 0.14, 2.35], rot: [0, i, 0], bevel: 0.13 });
  return staged({ name: 'hochhaus', parts: [{ name: 'body', mesh: m }], surface: surface({ soot: [{ part: 'body', at: [1.42, 6.2, 1.5], radius: 1.1, strength: 0.7 }, { part: 'body', at: [-2.2, 3.4, 0.2], radius: 0.9, strength: 0.6 }] }) });
}

function warehouse(): ModelSource {
  const m = new Mesh();
  plot(m, 7.7);
  const [w, d, h] = [6.6, 5.6, 2.9];
  const zc = -0.6;
  m.use('beton', '#a39a85').box(w, 0.75, d, { at: [0, 0.12, zc], bevel: 0.05 });
  // Wellblechwände aus einzelnen Tafeln mit unterschiedlichem Rost
  const panel = (x: number, z: number, turn: number, i: number): void => {
    m.use('blech', ['#8a7a62', '#7a5f4a', '#8f8468', '#6f6a58'][i % 4]!, 0.9 + (i % 3) * 0.06).box(0.94, h - 0.7, 0.08, { at: [x, 0.8, z], rot: [0, turn, 0], bevel: 0.01 });
    for (let k = 0; k < 4; k++) {
      const side = k * 0.23 - 0.35;
      m.use('blech', '#5e5444').box(0.05, h - 0.75, 0.05, { at: [x + Math.cos(turn) * side + Math.sin(turn) * 0.05, 0.82, z - Math.sin(turn) * side + Math.cos(turn) * 0.05], rot: [0, turn, 0], bevel: 0 });
    }
  };
  for (let i = 0; i < 7; i++) {
    const x = -w / 2 + 0.47 + i * 0.943;
    if (i < 2 || i > 4) panel(x, zc + d / 2, 0, i);
    panel(x, zc - d / 2, Math.PI, i + 3);
  }
  for (let i = 0; i < 6; i++) for (const s of SIDES) panel((s * w) / 2, zc - d / 2 + 0.47 + i * 0.93, (s * Math.PI) / 2, i * 2 + (s > 0 ? 1 : 0));
  // Satteldach mit Lichtbändern und Firstlüftern
  for (const s of SIDES) {
    for (let i = 0; i < 6; i++) {
      const z = zc - d / 2 + 0.45 + i * 0.94;
      m.use('blech', i === 2 ? '#a9b6b0' : ['#7c6a52', '#83745a', '#6d5846'][i % 3]!, 0.95).box(3.75, 0.07, 0.96, { at: [s * 1.72, h + 0.72, z], rot: [0, 0, -s * 0.34], bevel: 0.01 });
      for (let k = 0; k < 4; k++) m.use('blech', '#574a3a').box(3.7, 0.05, 0.05, { at: [s * 1.72, h + 0.76, z - 0.36 + k * 0.24], rot: [0, 0, -s * 0.34], bevel: 0 });
    }
  }
  for (const z of [zc - d / 2, zc + d / 2]) m.use('blech', '#7a6c56').loft([[-w / 2, z - 0.04], [w / 2, z - 0.04], [w / 2, z + 0.04], [-w / 2, z + 0.04]], h + 0.08, [[-0.2, z - 0.04], [0.2, z - 0.04], [0.2, z + 0.04], [-0.2, z + 0.04]], h + 1.22, { bevel: 0 });
  for (const z of [-2.2, -0.6, 1.0]) m.use('metall', STEEL).cylinder(0.2, 0.2, 0.3, 12, { at: [0, h + 1.2, z] }).cylinder(0.32, 0.12, 0.16, 12, { at: [0, h + 1.5, z] });
  // Halb offenes Schiebetor, dunkles Inneres, Rampe
  const front = zc + d / 2;
  m.use('metall', '#0d0d0c').box(2.75, 2.3, 0.05, { at: [0, 0.3, front - 0.02], bevel: 0 });
  m.use('blech', TEAL, 0.95).box(1.5, 2.2, 0.1, { at: [-1.35, 0.32, front + 0.1], bevel: 0.02 });
  for (let i = 0; i < 5; i++) m.use('blech', TEAL, 0.7).box(0.05, 2.1, 0.04, { at: [-1.95 + i * 0.3, 0.36, front + 0.16], bevel: 0 });
  m.use('metall', STEEL).box(4.4, 0.1, 0.12, { at: [0, 2.62, front + 0.12], bevel: 0.02 });
  m.use('beton', '#8f8773').box(3.0, 0.2, 1.1, { at: [0, 0.08, front + 0.65], top: [1, 0.8], bevel: 0.03 });
  // Büroanbau, Paletten, Fässer, Container
  opening(m, 2.4, 1.35, front + 0.05, 0, 0.8, 0.7, 2);
  for (const [x, z, t] of [[2.6, 3.0, 0.1], [2.55, 3.05, 0.3]] as const) m.use('holz', '#8a6a44').box(1.1, 0.12, 1.0, { at: [x, 0.14 + (t > 0.2 ? 0.14 : 0), z], rot: [0, t, 0], bevel: 0.01 });
  crate(m, 2.55, 0.42, 3.0, 0.6, 0.3, '#7a6038');
  for (const [x, z, c] of [[-2.7, 2.9, RUST], [-3.15, 3.15, '#3f5f6a'], [-2.9, 3.4, RUST]] as const) m.use('lack', c).cylinder(0.22, 0.22, 0.66, 14, { at: [x, 0.14, z], bevel: 0.02 });
  ladder(m, 3.42, -2.6, 0.2, 3.1, 0.1, 0);
  return staged({ name: 'lagerhalle', parts: [{ name: 'body', mesh: m }], surface: surface({ soot: [{ part: 'body', at: [0.6, 2.5, front], radius: 1.0, strength: 0.5 }] }) });
}

function pumpjack(): ModelSource {
  const m = new Mesh();
  plot(m, 5.7);
  m.use('beton', '#8f8773').box(1.7, 0.35, 4.6, { at: [-0.6, 0.1, -0.1], bevel: 0.05 });
  // Bock aus Stahlträgern
  const top: P3 = [-0.6, 3.75, 0.2];
  for (const [x, z] of [[-0.75, -0.75], [0.75, -0.75], [0.75, 1.0], [-0.75, 1.0]] as const) m.use('lack', '#b5762f').rod([-0.6 + x, 0.42, z], [-0.6 + x * 0.12, 3.68, 0.2 + z * 0.1], 0.085, 6);
  for (const y of [1.2, 2.2]) for (const s of SIDES) {
    const k = 1 - (y - 0.42) / 3.7;
    m.use('metall', STEEL).rod([-0.6 - 0.75 * k, y, 0.2 + s * 0.9 * k], [-0.6 + 0.75 * k, y, 0.2 + s * 0.9 * k], 0.045, 5).rod([-0.6 + s * 0.75 * k, y, 0.2 - 0.9 * k], [-0.6 + s * 0.75 * k, y, 0.2 + 0.9 * k], 0.045, 5);
  }
  m.use('metall', DARK).cylinder(0.16, 0.16, 0.7, 12, { at: [-0.95, 3.75, 0.2], rot: [0, 0, -Math.PI / 2] });
  // Antrieb: Getriebe, Motor, Gegengewichte
  m.use('lack', '#4f6a62').box(0.9, 0.95, 1.0, { at: [-0.6, 0.45, -1.65], bevel: 0.08 });
  m.use('metall', STEEL).cylinder(0.3, 0.3, 0.8, 16, { at: [-0.6, 0.75, -2.0], rot: [-Math.PI / 2, 0, 0] });
  for (const s of SIDES) m.use('metall', RUST).cylinder(0.6, 0.6, 0.14, 20, { at: [-0.6 + s * 0.62 - 0.07, 1.15, -1.65], rot: [0, 0, -Math.PI / 2], bevel: 0.03 }).box(0.16, 1.1, 0.34, { at: [-0.6 + s * 0.8, 0.55, -1.45], rot: [0.5, 0, 0], bevel: 0.05 });
  // Bohrlochkopf mit Leitungen und Ventilrad
  m.use('metall', RUST).cylinder(0.24, 0.2, 0.7, 14, { at: [-0.6, 0.1, 2.15] }).cylinder(0.3, 0.3, 0.1, 14, { at: [-0.6, 0.55, 2.15] });
  m.use('lack', '#a8402c').lathe([[0.2, -0.02], [0.24, 0], [0.2, 0.02]], 16, { at: [-0.25, 0.72, 2.15], rot: [0, 0, -Math.PI / 2] });
  pipe(m, [[-0.4, 0.4, 2.15], [1.3, 0.4, 2.15], [1.3, 0.4, 1.2]], 0.075, '#7a6a52');
  // Vorratstanks und Bude
  for (const z of [0.6, -1.0]) {
    m.use('lack', z > 0 ? '#9a8f78' : '#8a6a4a').cylinder(0.72, 0.72, 1.75, 22, { at: [1.75, 0.12, z], bevel: 0.05 });
    m.use('metall', RUST);
    for (const y of [0.55, 1.2]) m.cylinder(0.735, 0.735, 0.05, 22, { at: [1.75, y, z], bevel: 0 });
    m.use('metall', STEEL).cylinder(0.12, 0.12, 0.12, 10, { at: [1.75, 1.87, z] });
  }
  ladder(m, 2.5, 0.6, 0.12, 2.1, -0.02, 0);
  m.use('blech', '#7d8a86').box(1.1, 1.3, 0.9, { at: [1.8, 0.12, -2.25], bevel: 0.04 });
  m.use('metall', DARK).box(0.5, 0.95, 0.05, { at: [1.65, 0.14, -1.78], bevel: 0.01 });
  for (const [x, z] of [[-2.4, 2.2], [-2.1, 2.45], [-2.45, -2.2]] as const) m.use('lack', RUST).cylinder(0.2, 0.2, 0.6, 12, { at: [x, 0.12, z], bevel: 0.02 });

  const mount = new Mesh();
  mount.use('metall', DARK).cylinder(0.2, 0.2, 0.18, 12, { at: [0, -0.05, 0] });
  // Schwinge mit Pferdekopf, nickt um ihren Mittelpunkt
  const beam = new Mesh();
  beam.use('lack', '#c9852f').box(0.3, 0.42, 4.3, { at: [0, -0.1, -0.05], bevel: 0.04 });
  beam.use('lack', '#c9852f').loft([[-0.17, 1.85], [0.17, 1.85], [0.17, 2.25], [-0.17, 2.25]], -0.75, [[-0.17, 1.75], [0.17, 1.75], [0.17, 2.1], [-0.17, 2.1]], 0.75, { bevel: 0.05 });
  beam.use('metall', DARK).box(0.38, 1.3, 0.06, { at: [0, -0.7, 2.22], rot: [-0.08, 0, 0], bevel: 0 });
  for (const s of SIDES) beam.use('metall', STEEL).rod([s * 0.08, -0.6, 2.24], [s * 0.05, -2.9, 2.0], 0.02, 4).rod([s * 0.3, 0, -1.9], [s * 0.42, -2.5, -1.75], 0.055, 6);
  beam.use('metall', RUST).box(0.7, 0.5, 0.45, { at: [0, -0.2, -2.05], bevel: 0.05 });
  return staged({
    name: 'oelpumpe', parts: [{ name: 'body', mesh: m }, { name: 'top', mesh: mount, at: top }, { name: 'gun', mesh: beam, at: [0, 0.2, 0] }],
    surface: surface({ place: { top, gun: [top[0], top[1] + 0.2, top[2]] }, alone: ['gun', 'top'], soot: [{ part: 'body', at: [-0.6, 0.4, 2.2], radius: 1.1, strength: 0.8 }, { part: 'body', at: [-0.6, 0.6, -1.7], radius: 1.0, strength: 0.6 }] }),
  });
}

export const HOUSE_SOURCES: Record<string, () => ModelSource> = { wohnhaus: dwelling, hochhaus: apartments, lagerhalle: warehouse, oelpumpe: pumpjack };
