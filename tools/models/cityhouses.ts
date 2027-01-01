/** Weitere Stadthäuser: Altbau mit Ziegeldach, Hotel mit Pool, Glasturm, Markthalle, Parkhaus. Keine echten Marken, alle Schilder ohne Schrift. */
import { cooler, crate, dish, ladder, pipe } from './buildings.ts';
import { plot, surface, thrifty, windows } from './city.ts';
import type { Mesh, P2 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import { staged } from './staging.ts';

const SIDES = [-1, 1] as const;
const DARK = '#23282b';
const STEEL = '#6b7276';
const LIT = '#ffd9a0';
const { PI } = Math;

const shrub = (m: Mesh, x: number, y: number, z: number, r: number, i: number): void => {
  m.use('stoff', ['#4f6b34', '#61803f', '#57743a'][i % 3]!).lathe([[0, 0], [r * 0.9, r * 0.4], [r, r * 1.1], [r * 0.5, r * 1.8], [0, r * 1.95]], 7, { at: [x, y, z] });
};

/** Altes Stadthaus: Laden im Erdgeschoss, drei Etagen mit Sprossenfenstern, steiles Ziegeldach mit Gauben. */
function oldHouse(): ModelSource {
  const m = thrifty();
  plot(m, 5.8);
  const [w, d, h] = [5.0, 4.5, 4.9];
  const z0 = -0.25;
  const front = z0 + d / 2;
  m.use('beton', '#8c867a').box(w + 0.12, 0.6, d + 0.12, { at: [0, 0.1, z0], bevel: 0.04 });
  m.use('beton', '#d8cdb6').box(w, h, d, { at: [0, 0.12, z0], bevel: 0.02 });
  // Gesimse und Eckquader
  for (const y of [1.72, h + 0.02]) m.use('beton', '#ece6d6').box(w + 0.26, 0.14, d + 0.26, { at: [0, y, z0], bevel: 0.03 });
  for (const sx of SIDES) for (const sz of SIDES) for (let i = 0; i < 7; i++) m.use('beton', '#e6dfcd').box(i % 2 ? 0.34 : 0.24, 0.3, i % 2 ? 0.24 : 0.34, { at: [sx * (w / 2 - 0.08), 1.95 + i * 0.42, z0 + sz * (d / 2 - 0.08)], bevel: 0.015 });
  // Laden
  m.use('glas', '#22363f').box(1.5, 1.05, 0.06, { at: [-1.35, 0.42, front], bevel: 0 }).box(1.1, 1.05, 0.06, { at: [1.55, 0.42, front], bevel: 0 });
  m.use('licht', LIT, 0.9, 0.3).box(1.2, 0.45, 0.04, { at: [-1.35, 0.52, front + 0.005], bevel: 0 }).set({ glow: 0 });
  m.use('holz', '#4a2f22').box(0.72, 1.35, 0.08, { at: [0.25, 0.14, front + 0.01], bevel: 0.015 });
  m.use('lack', '#27503f', 0.9).box(3.0, 0.26, 0.1, { at: [-0.65, 1.46, front + 0.05], bevel: 0.02 });
  for (let k = 0; k < 7; k++) m.use('stoff', k % 2 ? '#ebe3cd' : '#27503f').box(0.24, 0.03, 0.7, { at: [-2.05 + k * 0.24, 1.38, front + 0.34], rot: [0.34, 0, 0], bevel: 0 });
  // Fenster mit Rahmen und Verdachung
  const pane = (x: number, y: number, z: number, turn: number, k: number): void => {
    m.group({ at: [x, y, z], rot: [0, turn, 0] }, () => {
      m.use('beton', '#efe9da').box(0.66, 1.06, 0.07, { at: [0, -0.06, 0], bevel: 0.01 }).box(0.8, 0.09, 0.16, { at: [0, 1.0, 0.04], bevel: 0.02 }).box(0.76, 0.07, 0.15, { at: [0, -0.1, 0.04], bevel: 0.015 });
      const lit = k % 5 === 2;
      m.use(lit ? 'licht' : 'glas', lit ? LIT : ['#26404b', '#2e4a55'][k % 2]!, 1, lit ? 0.3 : 0).box(0.48, 0.88, 0.04, { at: [0, 0.02, 0.03], bevel: 0 }).set({ glow: 0 });
      m.use('holz', '#efe9da').box(0.03, 0.88, 0.03, { at: [0, 0.02, 0.05], bevel: 0 }).box(0.48, 0.03, 0.03, { at: [0, 0.56, 0.05], bevel: 0 });
      if (k % 4 === 1) {
        m.use('holz', '#6b4a30').box(0.62, 0.14, 0.16, { at: [0, -0.12, 0.14], bevel: 0.02 });
        for (let i = 0; i < 4; i++) shrub(m, -0.22 + i * 0.15, 0.0, 0.15, 0.085, i);
      }
    });
  };
  for (let f = 0; f < 2; f++) {
    const y = 2.1 + f * 1.45;
    for (let i = 0; i < 4; i++) pane(-1.8 + i * 1.2, y, front, 0, i + f * 3);
    for (let i = 0; i < 4; i++) pane(-1.8 + i * 1.2, y, z0 - d / 2, PI, i + f * 5 + 1);
    for (const s of SIDES) for (let i = 0; i < 3; i++) pane((s * w) / 2, y, z0 - 1.35 + i * 1.35, (s * PI) / 2, i + f * 2 + (s > 0 ? 0 : 4));
  }
  // Steiles Dach, First längs
  const [e, r] = [h + 0.14, 1.95];
  const half: P2[] = [[-w / 2 - 0.22, -d / 2 - 0.3], [w / 2 + 0.22, -d / 2 - 0.3], [w / 2 + 0.22, d / 2 + 0.3], [-w / 2 - 0.22, d / 2 + 0.3]];
  const ridge: P2[] = [[-w / 2 + 0.55, -0.06], [w / 2 - 0.55, -0.06], [w / 2 - 0.55, 0.06], [-w / 2 + 0.55, 0.06]];
  m.group({ at: [0, 0, z0] }, () => {
    m.use('beton', '#a14a30').loft(half, e, ridge, e + r, { bevel: 0.02 });
    // Ziegelreihen
    for (const s of SIDES) for (let i = 1; i < 9; i++) {
      const t = i / 9;
      m.use('beton', i % 2 ? '#8f3f29' : '#b05537').box((w + 0.44) * (1 - t) + (w - 1.1) * t, 0.05, 0.1, { at: [0, e + r * t, s * ((d / 2 + 0.3) * (1 - t) + 0.06 * t)], rot: [s * 0.75, 0, 0], bevel: 0 });
    }
    m.use('beton', '#7c3524').box(w - 1.0, 0.12, 0.2, { at: [0, e + r - 0.04, 0], bevel: 0.03 });
    // Gauben
    for (const s of SIDES) for (const x of [-1.15, 1.15]) {
      m.use('beton', '#d8cdb6').box(0.86, 0.75, 0.9, { at: [x, e + 0.42, s * 1.35], bevel: 0.02 });
      m.use('beton', '#8f3f29').box(1.06, 0.09, 1.1, { at: [x, e + 1.17, s * 1.35], rot: [s * 0.12, 0, 0], bevel: 0.02 });
      m.use('glas', '#26404b').box(0.52, 0.5, 0.04, { at: [x, e + 0.55, s * 1.81], bevel: 0 });
    }
    for (const x of [-1.9, 1.6]) m.use('beton', '#8a5a45').box(0.42, 1.2, 0.42, { at: [x, e + 1.0, -0.35], bevel: 0.02 }).box(0.5, 0.1, 0.5, { at: [x, e + 2.2, -0.35], bevel: 0.02 });
  });
  pipe(m, [[w / 2 + 0.05, h, front + 0.02], [w / 2 + 0.05, 0.2, front + 0.02]], 0.05, '#7d8583');
  for (const [x, z] of [[-2.2, 2.55], [2.3, 2.5]] as const) {
    m.use('beton', '#96958e').cylinder(0.26, 0.2, 0.36, 10, { at: [x, 0.13, z], bevel: 0.02 });
    shrub(m, x, 0.46, z, 0.26, x > 0 ? 0 : 1);
  }
  return staged({ name: 'altbau', parts: [{ name: 'body', mesh: m }], surface: surface({ dustAmount: 0.45, soot: [{ part: 'body', at: [1.2, 3.6, front], radius: 0.7, strength: 0.45 }] }) });
}

/** Hotel: breiter Riegel mit Balkonen auf jeder Etage, Vorfahrt mit Dach, Pool auf dem Flachbau. */
function hotel(): ModelSource {
  const m = thrifty();
  plot(m, 7.7);
  const [w, d, floors, rise] = [6.8, 3.0, 6, 1.12];
  const z0 = -1.7;
  // Flachbau mit Empfang
  m.use('beton', '#cfc6b4').box(7.0, 1.55, 6.4, { at: [0, 0.12, -0.2], bevel: 0.04 });
  windows(m, 0, 0.4, 3.02, 0, 5.8, 0.95, 8, 3);
  m.use('lack', '#9a7b3c').box(2.4, 0.14, 1.1, { at: [0, 1.4, 3.35], bevel: 0.03 });
  for (const s of SIDES) m.use('metall', '#b99a55').cylinder(0.06, 0.06, 1.28, 10, { at: [s * 1.05, 0.12, 3.75] });
  m.use('stoff', '#8c2a2a').box(0.9, 0.02, 0.9, { at: [0, 0.14, 3.35], bevel: 0 });
  // Zimmerriegel
  for (let f = 0; f < floors; f++) {
    const y = 1.67 + f * rise;
    m.use('beton', f % 2 ? '#e4ddcd' : '#dad2c0').box(w, rise, d, { at: [0, y, z0], bevel: 0.02 });
    m.use('beton', '#f0ebdf').box(w + 0.2, 0.1, d + 0.95, { at: [0, y - 0.02, z0 + 0.36], bevel: 0.02 });
    windows(m, 0, y + 0.14, z0 + d / 2 + 0.01, 0, w - 0.3, 0.84, 9, f * 4);
    windows(m, 0, y + 0.26, z0 - d / 2 - 0.01, PI, w - 0.5, 0.58, 9, f * 3 + 1);
    for (let i = 0; i <= 5; i++) m.use('beton', '#e9e3d5').box(0.07, rise - 0.1, 0.82, { at: [-w / 2 + 0.04 + (i * (w - 0.08)) / 5, y + 0.08, z0 + d / 2 + 0.42], bevel: 0 });
    m.use('glas', '#5b7f8a').box(w - 0.1, 0.36, 0.03, { at: [0, y + 0.1, z0 + d / 2 + 0.8], bevel: 0 });
    m.use('metall', '#c9ccca').box(w, 0.04, 0.05, { at: [0, y + 0.46, z0 + d / 2 + 0.8], bevel: 0 });
    if (f % 2) m.use('stoff', ['#c2702c', '#2f6f86', '#b8402f'][f % 3]!).box(0.5, 0.42, 0.03, { at: [-2 + f, y + 0.16, z0 + d / 2 + 0.83], bevel: 0 });
  }
  const top = 1.67 + floors * rise;
  m.use('beton', '#f0ebdf').box(w + 0.2, 0.3, d + 0.2, { at: [0, top, z0], bevel: 0.03 });
  m.use('beton', '#b9b2a4').box(1.6, 0.8, 1.4, { at: [-1.9, top + 0.28, z0], bevel: 0.03 });
  cooler(m, 0.4, top + 0.3, z0 - 0.2, 0.95);
  cooler(m, 1.7, top + 0.3, z0 - 0.2, 0.95);
  // Leuchtstreifen als Schild
  m.use('lack', '#7a1f2a').box(0.24, 3.0, 0.7, { at: [w / 2 + 0.2, top - 3.3, z0 + 0.6], bevel: 0.03 });
  m.use('licht', '#ffb45a', 1, 0.9).box(0.06, 2.7, 0.34, { at: [w / 2 + 0.34, top - 3.15, z0 + 0.6], bevel: 0 }).set({ glow: 0 });
  // Pool und Liegen auf dem Flachbau
  m.use('beton', '#d9cfb8').box(5.4, 0.1, 2.3, { at: [0, 1.66, 1.5], bevel: 0.02 });
  m.use('glas', '#2fa3b8').box(3.0, 0.04, 1.2, { at: [-0.7, 1.75, 1.55], bevel: 0 });
  for (let i = 0; i < 4; i++) m.use('stoff', '#f2efe6').box(0.24, 0.07, 0.7, { at: [1.35 + i * 0.36, 1.8, 1.35], bevel: 0.01 });
  for (const x of [1.5, 2.4]) {
    m.use('holz', '#8a6a44').cylinder(0.02, 0.02, 0.75, 6, { at: [x, 1.76, 2.15] });
    m.use('stoff', '#d06a3a').lathe([[0.5, 0], [0.26, 0.14], [0, 0.2]], 8, { at: [x, 2.45, 2.15] });
  }
  for (const s of SIDES) for (let i = 0; i < 3; i++) shrub(m, s * (2.0 + i * 0.55), 0.12, 3.5, 0.24, i);
  return staged({ name: 'hotel', parts: [{ name: 'body', mesh: m }], surface: surface({ dustAmount: 0.3, soot: [{ part: 'body', at: [-1.6, 5.4, z0 + d / 2], radius: 1, strength: 0.5 }] }) });
}

/** Hoher Glasturm, nach oben in drei Stufen schmaler, mit Lichtkante und Hubschrauberplatz. */
function tower(): ModelSource {
  const m = thrifty();
  plot(m, 7.7);
  m.use('beton', '#6f7374').box(6.8, 0.9, 6.8, { at: [0, 0.12, 0], bevel: 0.05 });
  windows(m, 0, 0.22, 3.41, 0, 5.6, 0.7, 8, 2);
  const stages = [[5.6, 5], [4.8, 4], [3.8, 4]] as const;
  let y = 1.02;
  stages.forEach(([w, floors], s) => {
    const h = floors * 1.05;
    m.use('glas', ['#274653', '#2d5361', '#335c6b'][s]!).box(w, h, w, { at: [0, y, 0], bevel: 0.06 });
    // Geschossdecken und Pfosten
    for (let f = 0; f <= floors; f++) m.use('metall', '#aab2b4').box(w + 0.08, 0.07, w + 0.08, { at: [0, y + f * 1.05 - 0.03, 0], bevel: 0.01 });
    const n = Math.round(w / 0.8);
    for (let i = 0; i <= n; i++) for (const q of SIDES) {
      const at = -w / 2 + (i * w) / n;
      m.use('metall', '#8f989b').box(0.05, h, 0.07, { at: [at, y, (q * w) / 2 + q * 0.02], bevel: 0 }).box(0.07, h, 0.05, { at: [(q * w) / 2 + q * 0.02, y, at], bevel: 0 });
    }
    for (let i = 0; i < 9; i++) {
      const [col, row] = [(i * 5 + s * 3) % n, (i * 3 + s) % floors];
      const [q, side] = [i % 2 ? 1 : -1, i % 3 === 0];
      const at = -w / 2 + ((col + 0.5) * w) / n;
      m.use('licht', LIT, 1, 0.35).box(side ? 0.03 : w / n - 0.08, 0.86, side ? w / n - 0.08 : 0.03, { at: side ? [(q * w) / 2 + q * 0.012, y + row * 1.05 + 0.08, at] : [at, y + row * 1.05 + 0.08, (q * w) / 2 + q * 0.012], bevel: 0 }).set({ glow: 0 });
    }
    y += h;
    m.use('beton', '#b8bdbd').box(w + 0.16, 0.18, w + 0.16, { at: [0, y, 0], bevel: 0.03 });
    y += 0.16;
  });
  // Landeplatz auf dem Dach
  m.use('metall', '#5d6567').cylinder(1.5, 1.7, 0.22, 24, { at: [0, y, 0], bevel: 0.03 });
  m.use('lack', '#e8e4d6').box(0.16, 0.02, 1.1, { at: [-0.36, y + 0.22, 0], bevel: 0 }).box(0.16, 0.02, 1.1, { at: [0.36, y + 0.22, 0], bevel: 0 }).box(0.6, 0.02, 0.16, { at: [0, y + 0.22, 0], bevel: 0 });
  for (let i = 0; i < 8; i++) m.use('licht', '#6fd0ff', 1, 0.9).cylinder(0.05, 0.04, 0.07, 6, { at: [Math.cos((i * PI) / 4) * 1.42, y + 0.21, Math.sin((i * PI) / 4) * 1.42], bevel: 0 }).set({ glow: 0 });
  m.use('metall', STEEL).cylinder(0.05, 0.02, 2.4, 8, { at: [1.6, y, -1.6] });
  m.use('licht', '#ff4030', 1, 1.2).cylinder(0.06, 0.05, 0.1, 8, { at: [1.6, y + 2.4, -1.6], bevel: 0 }).set({ glow: 0 });
  // Vorplatz
  for (const s of SIDES) for (const q of SIDES) {
    m.use('beton', '#96958e').box(0.8, 0.36, 0.8, { at: [s * 3.3, 0.12, q * 3.3], bevel: 0.04 });
    shrub(m, s * 3.3, 0.46, q * 3.3, 0.3, s + q + 2);
  }
  return staged({ name: 'glasturm', parts: [{ name: 'body', mesh: m }], surface: surface({ dustAmount: 0.18, soot: [{ part: 'body', at: [2.4, 7.4, 1], radius: 1, strength: 0.4 }] }) });
}

/** Markthalle: gewölbtes Glasdach über Ziegelwänden, davor Stände mit bunten Planen. */
function market(): ModelSource {
  const m = thrifty();
  plot(m, 7.7);
  const [w, d, h] = [6.6, 4.8, 2.1];
  const z0 = -0.9;
  m.use('beton', '#a8674c').box(w, h, d, { at: [0, 0.12, z0], bevel: 0.03 });
  for (let i = 0; i <= 6; i++) for (const s of SIDES) m.use('beton', '#d9cbb0').box(0.22, h + 0.1, 0.16, { at: [-w / 2 + (i * w) / 6, 0.12, z0 + (s * d) / 2], bevel: 0.02 });
  for (let i = 0; i < 6; i++) for (const s of SIDES) if (!(s > 0 && (i === 2 || i === 3))) m.use('glas', '#28424c').box(0.68, 1.1, 0.05, { at: [-w / 2 + ((i + 0.5) * w) / 6, 0.75, z0 + s * (d / 2 + 0.01)], bevel: 0 });
  m.use('holz', '#4d3524').box(1.9, 1.65, 0.1, { at: [0, 0.13, z0 + d / 2 + 0.01], bevel: 0.02 });
  m.use('beton', '#d9cbb0').box(w + 0.2, 0.16, d + 0.2, { at: [0, h + 0.1, z0], bevel: 0.03 });
  // Tonnendach aus Glas mit Stahlbögen
  const [r, n] = [d / 2, 10];
  for (let i = 0; i < n; i++) {
    const a = PI * ((i + 0.5) / n);
    m.use('glas', i % 3 === 1 ? '#5f8c96' : '#456f7a').box(w - 0.1, 0.05, (PI * r * 0.72) / n + 0.12, { at: [0, h + 0.22 + Math.sin(a) * r * 0.62, z0 + Math.cos(a) * r * 0.97], rot: [Math.atan2(Math.cos(a) * 0.62, Math.sin(a)) , 0, 0], bevel: 0 });
  }
  for (let k = 0; k <= 5; k++) for (let i = 0; i < n; i++) {
    const [a, b] = [PI * (i / n), PI * ((i + 1) / n)];
    const x = -w / 2 + 0.06 + (k * (w - 0.12)) / 5;
    m.use('metall', '#3d4a4d').rod([x, h + 0.28 + Math.sin(a) * r * 0.62, z0 + Math.cos(a) * r * 0.97], [x, h + 0.28 + Math.sin(b) * r * 0.62, z0 + Math.cos(b) * r * 0.97], 0.045, 5);
  }
  for (const s of SIDES) m.use('beton', '#a8674c').box(0.14, 1.0, d * 0.72, { at: [s * (w / 2 - 0.1), h + 0.2, z0], bevel: 0.02 });
  // Stände
  const cloth = ['#b8402f', '#2f6f86', '#c2902c', '#3b7a4a'];
  for (let i = 0; i < 4; i++) {
    const x = -2.85 + i * 1.9;
    if (i === 1 || i === 2) continue;
    stall(m, x, 2.75, cloth[i]!, i);
  }
  stall(m, -1.0, 3.1, cloth[1]!, 1);
  stall(m, 1.0, 3.1, cloth[2]!, 2);
  return staged({ name: 'markthalle', parts: [{ name: 'body', mesh: m }], surface: surface({ dustAmount: 0.6, soot: [{ part: 'body', at: [2.2, 1.6, z0 + d / 2], radius: 0.8, strength: 0.4 }] }) });
}

function stall(m: Mesh, x: number, z: number, cloth: string, i: number): void {
  for (const s of SIDES) for (const q of SIDES) m.use('holz', '#6b5236').rod([x + s * 0.6, 0.13, z + q * 0.36], [x + s * 0.6, q > 0 ? 1.12 : 1.36, z + q * 0.36], 0.025, 5);
  for (let k = 0; k < 6; k++) m.use('stoff', k % 2 ? '#efe7d2' : cloth).box(0.235, 0.03, 1.0, { at: [x - 0.59 + k * 0.236, 1.24, z + 0.04], rot: [0.28, 0, 0], bevel: 0 });
  m.use('holz', '#8a6a44').box(1.2, 0.08, 0.6, { at: [x, 0.58, z], bevel: 0.01 });
  for (let k = 0; k < 5; k++) m.use('stoff', ['#c2402f', '#d9a32c', '#5f8a3a', '#c9702c', '#8a3a5a'][(k + i) % 5]!).box(0.2, 0.13, 0.5, { at: [x - 0.46 + k * 0.23, 0.66, z], bevel: 0.03 });
  crate(m, x + (i % 2 ? -0.35 : 0.3), 0.14, z + 0.62, 0.3, 0.2, '#8a6a40');
}

/** Parkhaus: offene Decks mit Brüstung, geparkte Autos auf dem Dach, Treppenturm. */
function garage(): ModelSource {
  const m = thrifty();
  plot(m, 7.7);
  const [w, d, levels, rise] = [7.0, 6.2, 4, 1.05];
  const z0 = -0.35;
  m.use('beton', '#4a4d4c').box(w - 0.5, levels * rise, d - 0.5, { at: [0, 0.12, z0], bevel: 0 });
  for (let f = 0; f <= levels; f++) {
    const y = 0.12 + f * rise;
    m.use('beton', '#b7b5ac').box(w, 0.16, d, { at: [0, y, z0], bevel: 0.02 });
    if (f === 0) continue;
    for (const s of SIDES) {
      m.use('beton', f % 2 ? '#c7c4b9' : '#bdbab0').box(w, 0.42, 0.12, { at: [0, y + 0.1, z0 + s * (d / 2 - 0.06)], bevel: 0.02 }).box(0.12, 0.42, d, { at: [s * (w / 2 - 0.06), y + 0.1, z0], bevel: 0.02 });
      m.use('lack', '#d09a2c').box(w, 0.07, 0.02, { at: [0, y + 0.36, z0 + s * (d / 2 + 0.01)], bevel: 0 });
    }
  }
  for (let i = 0; i <= 4; i++) for (const s of SIDES) m.use('beton', '#a3a199').box(0.24, levels * rise, 0.24, { at: [-w / 2 + 0.14 + (i * (w - 0.28)) / 4, 0.12, z0 + s * (d / 2 - 0.16)], bevel: 0.02 });
  // Einfahrt mit Schranken
  m.use('beton', '#1c1f20').box(2.4, 0.84, 0.3, { at: [-1.6, 0.13, z0 + d / 2 - 0.1], bevel: 0 });
  m.use('lack', '#c23a2c').box(1.1, 0.07, 0.06, { at: [-2.1, 0.62, z0 + d / 2 + 0.35], rot: [0, 0, 0.05], bevel: 0 });
  m.use('metall', STEEL).box(0.2, 0.66, 0.2, { at: [-1.45, 0.13, z0 + d / 2 + 0.35], bevel: 0.02 });
  m.use('lack', '#2a5fa8').box(0.62, 0.62, 0.08, { at: [0.6, 1.5, z0 + d / 2 + 0.08], bevel: 0.04 });
  m.use('lack', '#f0f0ea').box(0.1, 0.4, 0.02, { at: [0.5, 1.61, z0 + d / 2 + 0.13], bevel: 0 }).box(0.2, 0.09, 0.02, { at: [0.6, 1.92, z0 + d / 2 + 0.13], bevel: 0 }).box(0.2, 0.09, 0.02, { at: [0.6, 1.76, z0 + d / 2 + 0.13], bevel: 0 });
  // Dachdeck mit Stellplätzen und Autos
  const top = 0.28 + levels * rise;
  for (let i = 0; i <= 5; i++) m.use('lack', '#e4e1d6').box(0.05, 0.015, 1.5, { at: [-2.6 + i * 0.95, top, z0 - 1.9], bevel: 0 }).box(0.05, 0.015, 1.5, { at: [-2.6 + i * 0.95, top, z0 + 1.7], bevel: 0 });
  for (const [x, z, c] of [[-2.12, -1.9, '#8e2f28'], [-0.22, -1.9, '#d8d9d5'], [0.73, -1.9, '#2f4a63'], [-1.17, 1.7, '#3b3f42'], [1.68, 1.7, '#b08a3a']] as const) {
    m.use('lack', c).box(0.66, 0.24, 1.36, { at: [x, top + 0.09, z0 + z], bevel: 0.07 });
    m.use('glas', '#1b2a31').box(0.58, 0.2, 0.74, { at: [x, top + 0.31, z0 + z - 0.06], bevel: 0.06, top: [0.82, 0.7] });
    for (const s of SIDES) for (const q of SIDES) m.use('gummi', DARK).cylinder(0.12, 0.12, 0.09, 8, { at: [x + s * 0.3, top + 0.12, z0 + z + q * 0.42], rot: [0, 0, PI / 2] });
  }
  // Treppenturm
  m.use('beton', '#a8674c').box(1.3, levels * rise + 1.3, 1.5, { at: [w / 2 - 0.5, 0.12, z0 - d / 2 + 0.6], bevel: 0.03 });
  m.use('glas', '#2b4853').box(0.05, levels * rise, 0.7, { at: [w / 2 + 0.16, 0.6, z0 - d / 2 + 0.6], bevel: 0 });
  for (const x of [-2.4, 2.4]) {
    m.use('metall', STEEL).cylinder(0.035, 0.03, 1.3, 6, { at: [x, top, z0] });
    m.use('licht', LIT, 1, 0.6).box(0.42, 0.06, 0.14, { at: [x, top + 1.3, z0], bevel: 0 }).set({ glow: 0 });
  }
  ladder(m, -w / 2 - 0.06, z0 - 1.8, 0.2, levels * rise, 0, 0);
  dish(m, { at: [w / 2 - 0.5, levels * rise + 1.6, z0 - d / 2 + 0.6], rot: [0.7, 0.4, 0] });
  return staged({ name: 'parkhaus', parts: [{ name: 'body', mesh: m }], surface: surface({ dustAmount: 0.5, soot: [{ part: 'body', at: [-1.6, 1.0, z0 + d / 2], radius: 0.9, strength: 0.5 }] }) });
}

export const CITY_HOUSE_SOURCES: Record<string, () => ModelSource> = { altbau: oldHouse, hotel, glasturm: tower, markthalle: market, parkhaus: garage };
