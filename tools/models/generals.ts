/** Eigene Einheiten der Generäle: Koloss, Adler, Hagel, dazu der Bomber für den Bombenteppich. Vorne ist +z. */
import type { Decal, SurfaceSpec } from './surface.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import { buildRunningGear, SIDES } from './tank.ts';
import { lamp, number, vehicleSurface, wheel } from './vehicles.ts';

const DARK = '#2b2c2c';
const STEEL = '#55544f';
const GLASS = '#101c21';
const FORWARD = [Math.PI / 2, 0, 0] as const;

const stripe = (part: string, at: P3, size: [number, number]): Decal => ({ part, at, normal: [0, 1, 0], up: [0, 0, 1], size, shape: 'streifen', color: 'team' });

/* ---------- Schwerer Doppelrohr-Panzer „Koloss“ ---------- */

export function heavyTank(): ModelSource {
  const wheels: [number, number, number][] = [[2.72, 0.84, 0.36], [2.02, 0.54, 0.45], [1.2, 0.54, 0.45], [0.38, 0.54, 0.45], [-0.44, 0.54, 0.45], [-1.26, 0.54, 0.45], [-2.08, 0.54, 0.45], [-2.76, 0.86, 0.36]];
  const { gear, path, length } = buildRunningGear({ x: 1.6, width: 0.8, links: 50, thickness: 0.09 }, wheels);
  const m = new Mesh();
  m.use('gummi', '#0c0c0c');
  for (const s of SIDES) m.box(0.4, 0.76, 5.1, { at: [s * 1.6, 0.18, 0], bevel: 0 });
  m.use('lack', 'D').loft([[-1.12, -2.6], [1.12, -2.6], [1.12, 2.5], [-1.12, 2.5]], [0.74, 0.74, 0.6, 0.6], [[-1.18, -2.85], [1.18, -2.85], [1.18, 3.0], [-1.18, 3.0]], 1.05);
  // Oberwanne mit zweistufigem Bug
  m.use('lack', 'H').loft([[-2.06, -2.95], [2.06, -2.95], [2.06, 2.3], [1.35, 3.18], [-1.35, 3.18], [-2.06, 2.3]], [1.2, 1.2, 1.2, 1.02, 1.02, 1.2],
    [[-1.92, -2.86], [1.92, -2.86], [1.92, 1.35], [1.25, 1.5], [-1.25, 1.5], [-1.92, 1.35]], [1.62, 1.62, 1.68, 1.68, 1.68, 1.68], { bevel: 0.07 });
  // Aufgesetzte Panzerkacheln auf Bug und Seiten
  for (let r = 0; r < 2; r++) for (let i = 0; i < 5; i++) {
    m.use('lack', 'H', (i + r) % 2 ? 0.93 : 1.04).box(0.46, 0.09, 0.44, { at: [-1.0 + i * 0.5, 1.58 - r * 0.21, 1.86 + r * 0.5], rot: [0.4, 0, 0], bevel: 0.025 });
  }
  for (const s of SIDES) {
    for (let i = 0; i < 7; i++) {
      m.use('lack', 'H', i % 2 ? 0.93 : 1.03).box(0.13, 0.66, 0.74, { at: [s * 2.08, 0.66, -2.36 + i * 0.79], rot: [0, 0, s * 0.05], bevel: 0.04 });
      m.use('metall', STEEL).box(0.05, 0.08, 0.12, { at: [s * 2.17, 1.12, -2.36 + i * 0.79], bevel: 0 });
    }
    m.use('lack', 'D').box(0.86, 0.06, 0.7, { at: [s * 1.62, 1.26, 2.78], rot: [0.34, 0, 0], bevel: 0.02 }).box(0.86, 0.06, 0.4, { at: [s * 1.62, 1.3, -3.02], rot: [-0.4, 0, 0], bevel: 0.02 });
    lamp(m, s * 1.28, 1.36, 2.62);
    lamp(m, s * 1.62, 1.36, -2.95, true);
    m.use('lack', 'H', 0.92).box(0.42, 0.26, 1.5, { at: [s * 1.76, 1.64, -1.3], bevel: 0.05 });
    // Doppelte Auspuffanlage
    for (const x of [0.82, 1.12]) m.use('metall', DARK).cylinder(0.12, 0.12, 0.55, 10, { at: [s * x, 1.42, -2.75], rot: [-Math.PI / 2, 0, 0] });
    m.use('metall', STEEL).box(0.16, 0.18, 0.2, { at: [s * 0.8, 0.86, 3.08], bevel: 0.03 });
  }
  // Motordeck mit drei Lüftern
  m.use('lack', 'D').box(2.7, 0.06, 1.3, { at: [0, 1.61, -2.08], bevel: 0.02 });
  for (const x of [-0.85, 0, 0.85]) {
    m.use('metall', DARK).cylinder(0.36, 0.36, 0.05, 18, { at: [x, 1.66, -2.08], bevel: 0 });
    for (let k = 0; k < 4; k++) m.use('metall', STEEL).box(0.66, 0.025, 0.07, { at: [x, 1.7, -2.08], rot: [0, (k * Math.PI) / 4, 0], bevel: 0 });
  }
  m.use('lack', 'D').cylinder(0.3, 0.28, 0.07, 14, { at: [0.72, 1.66, 1.02] });
  m.use('metall', DARK).box(0.28, 0.09, 0.09, { at: [0.72, 1.68, 1.36], bevel: 0.02 }).cylinder(1.36, 1.3, 0.07, 28, { at: [0, 1.65, -0.15], bevel: 0.01 });
  m.use('metall', STEEL).rod([-1.2, 1.7, 1.2], [-1.66, 1.72, -0.4], 0.035);

  const at: P3 = [0, 1.7, -0.15];
  const turret = new Mesh();
  const base: P2[] = [[-1.42, -1.25], [-0.95, -1.95], [0.95, -1.95], [1.42, -1.25], [1.5, 0.35], [0.85, 1.42], [-0.85, 1.42], [-1.5, 0.35]];
  const roof: P2[] = [[-1.14, -1.18], [-0.8, -1.75], [0.8, -1.75], [1.14, -1.18], [1.14, 0.18], [0.68, 0.86], [-0.68, 0.86], [-1.14, 0.18]];
  turret.use('lack', 'H').loft(base, [0.14, 0.22, 0.22, 0.14, 0.06, 0.1, 0.1, 0.06], roof, 0.84, { bevel: 0.07 });
  for (const s of SIDES) {
    turret.use('lack', 'H', 0.94).box(0.1, 0.46, 1.0, { at: [s * 1.24, 0.18, 0.86], rot: [0, -s * 0.55, s * 0.3], bevel: 0.03 });
    for (let i = 0; i < 3; i++) turret.use('lack', 'H', i % 2 ? 1.03 : 0.93).box(0.1, 0.46, 0.5, { at: [s * 1.46, 0.18, 0.14 - i * 0.54], rot: [0, 0, s * 0.36], bevel: 0.03 });
    // Nebelwerfer und seitliche Raketenrohre
    for (let i = 0; i < 4; i++) turret.use('metall', DARK).cylinder(0.05, 0.055, 0.24, 7, { at: [s * (1.22 + (i % 2) * 0.03), 0.62 + (i >> 1) * 0.12, -0.72 + (i % 2) * 0.16], rot: [0.8, 0, -s * 0.9] });
  }
  turret.use('lack', 'D').box(1.9, 0.42, 0.5, { at: [0, 0.26, -2.06], bevel: 0.06 });
  turret.use('metall', STEEL);
  for (const y of [0.76, 0.9]) turret.rod([-0.9, y, -2.24], [0.9, y, -2.24], 0.018);
  for (const x of [-0.9, -0.3, 0.3, 0.9]) turret.rod([x, 0.66, -2.24], [x, 0.9, -2.24], 0.018);
  // Kuppel mit fernbedientem MG, Luken, Optik, Antennen
  turret.use('lack', 'D').cylinder(0.4, 0.37, 0.18, 18, { at: [-0.52, 0.82, -0.5] }).cylinder(0.3, 0.28, 0.06, 14, { at: [0.52, 0.83, -0.62] });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    turret.use('glas', GLASS).box(0.15, 0.08, 0.04, { at: [-0.52 + Math.sin(a) * 0.36, 0.89, -0.5 + Math.cos(a) * 0.36], rot: [0, a, 0], bevel: 0 });
  }
  turret.use('metall', DARK).cylinder(0.12, 0.1, 0.24, 10, { at: [-0.52, 1.0, -0.5] }).box(0.16, 0.2, 0.6, { at: [-0.52, 1.2, -0.3], bevel: 0.03 }).cylinder(0.03, 0.026, 0.8, 7, { at: [-0.52, 1.31, 0.0], rot: FORWARD }).box(0.18, 0.16, 0.24, { at: [-0.34, 1.2, -0.4], bevel: 0.03 });
  turret.use('lack', 'D').box(0.4, 0.26, 0.36, { at: [0.62, 0.8, 0.16], bevel: 0.05 });
  turret.use('glas', '#12313d', 1, 0.12).box(0.28, 0.14, 0.02, { at: [0.62, 0.87, 0.35], bevel: 0 }).set({ glow: 0 });
  turret.use('metall', DARK).rod([0.86, 0.84, -1.5], [0.92, 2.6, -1.7], 0.014, 4).rod([-0.86, 0.84, -1.5], [-0.9, 2.1, -1.62], 0.014, 4);
  // Breite Blende für beide Rohre
  turret.use('lack', 'D').box(1.5, 0.5, 0.42, { at: [0, 0.2, 1.3], bevel: 0.07 });

  const gun = (s: 1 | -1): Mesh => {
    const b = new Mesh();
    const y = 0.5;
    const x = s * 0.42;
    b.use('lack', 'H').box(0.52, 0.42, 0.42, { at: [x, y - 0.21, 1.6], top: [0.9, 0.86], bevel: 0.05 });
    b.use('lack', 'D').cylinder(0.18, 0.15, 0.36, 14, { at: [x, y, 1.78], rot: FORWARD });
    b.use('lack', 'H').cylinder(0.125, 0.118, 1.2, 12, { at: [x, y, 2.1], rot: FORWARD }).cylinder(0.112, 0.102, 1.15, 12, { at: [x, y, 3.42], rot: FORWARD });
    b.use('lack', 'D').cylinder(0.165, 0.165, 0.5, 14, { at: [x, y, 2.98], rot: FORWARD });
    for (const z of [2.5, 3.95]) b.use('metall', STEEL).cylinder(0.135, 0.135, 0.06, 12, { at: [x, y, z], rot: FORWARD });
    b.use('metall', DARK).cylinder(0.155, 0.155, 0.17, 12, { at: [x, y, 4.55], rot: FORWARD }).cylinder(0.105, 0.105, 0.12, 10, { at: [x, y, 4.7], rot: FORWARD }).cylinder(0.155, 0.15, 0.17, 12, { at: [x, y, 4.8], rot: FORWARD });
    b.use('metall', '#0a0a0a').cylinder(0.075, 0.075, 0.012, 10, { at: [x, y, 4.965], rot: FORWARD, bevel: 0 });
    return b;
  };
  return {
    name: 'koloss',
    parts: [
      { name: 'hull', mesh: m }, { name: 'turret', mesh: turret, at }, { name: 'barrel', mesh: gun(1), at }, { name: 'barrel2', mesh: gun(-1), at },
      { name: 'gear', mesh: gear, extras: { path, length } },
    ],
    surface: vehicleSurface({
      dustHeight: 1.5, reach: 0.65, alone: ['barrel', 'barrel2', 'gear'], place: { turret: at, barrel: at, barrel2: at }, noBottom: ['hull', 'barrel', 'barrel2'],
      soot: [
        { part: 'barrel', at: [0.42, 2.2, 4.7], radius: 0.8, strength: 0.95 }, { part: 'barrel2', at: [-0.42, 2.2, 4.7], radius: 0.8, strength: 0.95 },
        { part: 'hull', at: [0.97, 1.42, -3.3], radius: 0.8, strength: 0.9 }, { part: 'hull', at: [-0.97, 1.42, -3.3], radius: 0.8, strength: 0.9 },
      ],
      decals: [
        stripe('turret', [0, 2.54, -1.42], [1.7, 0.2]),
        { part: 'hull', at: [0.7, 1.55, 1.9], normal: [0, 0.95, 0.35], up: [0, 0.35, -0.95], size: [0.42, 0.42], shape: 'raute', color: 'team' },
        number('turret', 1, [1.42, 2.1, -0.94], '01'), number('turret', -1, [-1.42, 2.1, -0.94], '01'),
      ],
      seams: [
        { part: 'hull', normal: [0, 0, 1], offset: -1.3, min: [-1.9, 1.55, -3], max: [1.9, 1.8, 0] },
        { part: 'turret', normal: [1, 0, 0], offset: 0, min: [-1, 2.4, -1.6], max: [1, 2.7, 0.9] },
        { part: 'turret', normal: [0, 0, 1], offset: -1.1, min: [-1.2, 2.4, -1.9], max: [1.2, 2.7, 0] },
      ],
    }),
  };
}

/* ---------- Schwerer Kampfhubschrauber „Adler“ ---------- */

export function gunship(): ModelSource {
  const m = new Mesh();
  const along = { rot: FORWARD };
  const hull = (rings: [number, number, number, number][], segments: number, boxy: number, x = 0): Mesh =>
    m.tube(rings.map(([z, y, rx, ry]) => [x, z, -y, rx, ry]), segments, { ...along, boxy });
  // Breiter Rumpf mit Truppenraum, schlanker Ausleger
  m.use('lack', 'H');
  hull([[-5.5, 1.0, 0.12, 0.16], [-4.4, 0.92, 0.19, 0.25], [-3.0, 0.78, 0.32, 0.38], [-1.9, 0.58, 0.68, 0.66], [-0.9, 0.48, 0.86, 0.82], [0.9, 0.46, 0.86, 0.82], [1.8, 0.38, 0.72, 0.7], [2.7, 0.2, 0.52, 0.5], [3.35, 0.06, 0.28, 0.3], [3.6, 0.02, 0.1, 0.12]], 16, 3);
  hull([[-1.7, 1.34, 0.28, 0.14], [-1.2, 1.42, 0.52, 0.3], [0.5, 1.42, 0.5, 0.32], [1.2, 1.3, 0.24, 0.14]], 12, 3);
  // Zwei gestaffelte Kanzeln
  m.use('glas', GLASS).tube([[0, 1.0, -1.06, 0.36, 0.22], [0, 1.4, -1.1, 0.46, 0.4], [0, 1.85, -0.92, 0.42, 0.36], [0, 2.1, -0.72, 0.3, 0.22]], 10, { ...along, boxy: 2.6 });
  m.tube([[0, 2.05, -0.56, 0.32, 0.2], [0, 2.4, -0.55, 0.37, 0.32], [0, 2.85, -0.34, 0.28, 0.25], [0, 3.15, -0.16, 0.12, 0.1]], 10, { ...along, boxy: 2.6 });
  m.use('lack', 'D');
  for (const [z, y, w] of [[1.42, 1.52, 0.8], [2.42, 0.88, 0.66]] as const) m.box(w, 0.035, 0.07, { at: [0, y, z], rot: [0.3, 0, 0], bevel: 0 });
  for (const s of SIDES) {
    // Triebwerke mit Einlass und abgeschirmtem Auspuff
    m.use('lack', 'D').tube([[s * 0.72, -1.7, -1.28, 0.22, 0.24], [s * 0.72, -1.3, -1.28, 0.3, 0.32], [s * 0.72, 0.4, -1.28, 0.3, 0.32], [s * 0.72, 0.8, -1.28, 0.23, 0.25]], 12, along);
    m.use('metall', DARK).cylinder(0.19, 0.19, 0.05, 12, { at: [s * 0.72, 1.28, 0.79], ...along, bevel: 0 });
    m.use('metall', '#3b3531').cylinder(0.22, 0.18, 0.45, 10, { at: [s * 0.82, 1.32, -1.68], rot: [-Math.PI / 2, 0, s * 0.35] });
    // Seitentür mit Fenstern
    m.use('lack', 'H', 0.93).box(0.05, 0.86, 1.0, { at: [s * 0.86, 0.1, 0.15], bevel: 0.03 });
    for (const z of [-0.08, 0.38]) m.use('glas', GLASS).box(0.04, 0.26, 0.3, { at: [s * 0.885, 0.58, z], bevel: 0.01 });
    // Lange Flügel mit je zwei Raketenbehältern und Lenkflugkörpern
    m.use('lack', 'H').box(1.9, 0.13, 0.9, { at: [s * 1.7, 0.56, -0.7], rot: [0, 0, -s * 0.13], top: [0.98, 0.78], bevel: 0.03 });
    m.box(0.12, 0.6, 0.7, { at: [s * 2.62, 0.2, -0.72], bevel: 0.03 });
    for (const x of [1.36, 1.95]) {
      m.use('lack', 'D').cylinder(0.24, 0.24, 1.45, 12, { at: [s * x, 0.14, -1.45], ...along }).box(0.08, 0.24, 0.5, { at: [s * x, 0.3, -0.7], bevel: 0.015 });
      m.use('metall', DARK).cylinder(0.21, 0.21, 0.02, 12, { at: [s * x, 0.14, 0.0], ...along, bevel: 0 });
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        m.use('metall', '#0f0f0f').cylinder(0.042, 0.042, 0.012, 6, { at: [s * x + Math.sin(a) * 0.13, 0.14 + Math.cos(a) * 0.13, 0.018], ...along, bevel: 0 });
      }
    }
    for (const x of [2.5, 2.74]) for (const y of [0.02, 0.24]) m.use('lack', '#6a6c5a').cylinder(0.07, 0.07, 1.2, 8, { at: [s * x, y, -1.3], ...along }).cylinder(0.07, 0.015, 0.18, 8, { at: [s * x, y, -0.1], ...along, bevel: 0 });
    // Fahrwerk, Höhenleitwerk, Lampen
    m.use('metall', DARK).rod([s * 0.6, 0.0, 0.4], [s * 1.05, -0.56, 0.5], 0.06, 6);
    m.use('gummi', '#1d1d1c').cylinder(0.27, 0.27, 0.2, 12, { at: [s * 0.98, -0.58, 0.5], rot: [0, 0, -s * Math.PI / 2] });
    m.use('lack', 'H').box(1.2, 0.06, 0.5, { at: [s * 0.72, 1.02, -4.7], bevel: 0.015 }).box(0.06, 0.55, 0.42, { at: [s * 1.3, 0.8, -4.72], bevel: 0.015 });
    m.use('licht', s > 0 ? '#42e07a' : '#ff4030', 1, 0.9).box(0.07, 0.06, 0.1, { at: [s * 2.7, 0.62, -0.4], bevel: 0 }).set({ glow: 0 });
  }
  // Seitenleitwerk und Heckrotor
  m.use('lack', 'H').box(0.14, 1.6, 0.95, { at: [0, 0.95, -5.25], top: [0.8, 0.6], shift: [0, -0.45], bevel: 0.03 });
  m.use('metall', DARK).cylinder(0.09, 0.09, 0.3, 8, { at: [0.02, 2.1, -5.6], rot: [0, 0, -Math.PI / 2] });
  for (let k = 0; k < 5; k++) m.box(0.035, 1.0, 0.15, { at: [0.3, 2.1, -5.6], rot: [(k * Math.PI * 2) / 5, 0, 0], bevel: 0 });
  // Zwillingskanone im Kinnturm, Sensorkugel
  m.use('metall', DARK).cylinder(0.24, 0.24, 0.2, 12, { at: [0, -0.42, 1.9] }).box(0.36, 0.2, 0.5, { at: [0, -0.52, 2.05], bevel: 0.03 });
  for (const s of SIDES) m.cylinder(0.045, 0.04, 1.05, 8, { at: [s * 0.1, -0.42, 2.25], ...along, bevel: 0 });
  m.use('lack', 'D').lathe([[0, -0.21], [0.16, -0.12], [0.21, 0], [0.16, 0.12], [0, 0.21]], 12, { at: [0, -0.08, 3.45] });
  m.use('glas', '#27424d').cylinder(0.1, 0.1, 0.02, 10, { at: [0.03, -0.08, 3.65], ...along, bevel: 0 });
  m.use('metall', STEEL).cylinder(0.15, 0.19, 0.42, 12, { at: [0, 1.66, 0] });

  const rotor = new Mesh();
  rotor.use('metall', STEEL).cylinder(0.3, 0.26, 0.18, 14, { at: [0, 0.02, 0] }).cylinder(0.13, 0.08, 0.14, 10, { at: [0, 0.2, 0] });
  for (let k = 0; k < 6; k++) {
    rotor.group({ rot: [0, (k * Math.PI) / 3, 0] }, () => {
      rotor.use('metall', STEEL).box(0.15, 0.09, 0.7, { at: [0, 0.06, 0.55], bevel: 0.015 });
      rotor.use('metall', '#2a2b2b').box(0.34, 0.04, 3.4, { at: [0, 0.08, 2.5], rot: [0.02, 0, 0.07], bevel: 0 });
      rotor.use('lack', '#b8a050').box(0.345, 0.045, 0.2, { at: [0, 0.05, 4.05], rot: [0.02, 0, 0.07], bevel: 0 });
    });
  }
  const at: P3 = [0, 2.02, 0];
  return {
    name: 'adler', parts: [{ name: 'hull', mesh: m }, { name: 'rotor', mesh: rotor, at }],
    surface: vehicleSurface({
      dustHeight: 0.05, dustAmount: 0.35, place: { rotor: at }, alone: ['rotor'],
      soot: [{ part: 'hull', at: [0.95, 1.35, -2.3], radius: 1.1, strength: 0.75 }, { part: 'hull', at: [-0.95, 1.35, -2.3], radius: 1.1, strength: 0.75 }],
      decals: [
        stripe('hull', [0, 1.2, -3.4], [1.1, 0.3]),
        ...SIDES.map((s): Decal => ({ part: 'hull', at: [s * 0.36, 0.85, -3.4], normal: [s, 0, 0], up: [0, 1, 0], size: [0.3, 1.1], shape: 'streifen', color: 'team' })),
        ...SIDES.map((s): Decal => ({ part: 'hull', at: [s * 2.68, 0.55, -0.72], normal: [s, 0, 0], up: [0, 1, 0], size: [0.34, 0.34], shape: 'raute', color: 'team' })),
        number('hull', 1, [0.86, 0.6, -1.0], '14'), number('hull', -1, [-0.86, 0.6, -1.0], '14'),
      ],
      seams: [-0.75, 1.1, -2.4].map((z) => ({ part: 'hull', normal: [0, 0, 1] as P3, offset: z, min: [-1, -0.4, -3.5] as P3, max: [1, 1.3, 1.5] as P3 })),
    }),
  };
}

/* ---------- Raketenwerfer „Hagel“ ---------- */

/** Hebewinkel des Werfers. */
const ELEVATION = 0.62;

export function rocketLauncher(): ModelSource {
  const m = new Mesh();
  const gear = new Mesh();
  const axles = [-2.05, -0.95, 0.95, 2.05];
  for (const s of SIDES) for (const z of axles) wheel(gear, s, 1.24, 0.6, z, 0.6, 0.46);
  for (const z of axles) gear.use('metall', DARK).rod([-1.2, 0.6, z], [1.2, 0.6, z], 0.08, 6);

  m.use('metall', DARK).box(1.4, 0.34, 5.9, { at: [0, 0.68, 0], bevel: 0.04 });
  // Gepanzertes Fahrerhaus vorn
  m.use('lack', 'H').loft([[-1.32, 1.35], [1.32, 1.35], [1.25, 3.12], [-1.25, 3.12]], [1.02, 1.02, 0.95, 0.95], [[-1.18, 1.45], [1.18, 1.45], [1.06, 2.5], [-1.06, 2.5]], 2.2, { bevel: 0.07 });
  m.use('glas', GLASS);
  for (const s of SIDES) {
    m.box(0.9, 0.42, 0.05, { at: [s * 0.52, 1.62, 2.77], rot: [-0.46, 0, 0], bevel: 0.015 });
    m.box(0.05, 0.4, 0.56, { at: [s * 1.24, 1.62, 1.95], rot: [0, 0, s * 0.11], bevel: 0.015 });
  }
  for (const s of SIDES) {
    m.use('lack', 'H', 0.94).box(0.05, 0.5, 0.86, { at: [s * 1.3, 1.08, 1.98], bevel: 0.02 });
    lamp(m, s * 0.95, 1.1, 3.14);
    lamp(m, s * 1.05, 1.08, -2.98, true);
    m.use('lack', 'D').box(0.56, 0.06, 2.5, { at: [s * 1.24, 1.28, -1.5], bevel: 0.02 }).box(0.56, 0.06, 1.2, { at: [s * 1.24, 1.26, 0.72], bevel: 0.02 });
    m.use('metall', DARK).rod([s * 1.2, 1.9, 2.5], [s * 1.5, 1.98, 2.62], 0.018, 4).box(0.06, 0.32, 0.18, { at: [s * 1.51, 1.72, 2.62], bevel: 0.02 });
    // Kisten und Stützen
    m.use('lack', 'H', 0.93).box(0.44, 0.46, 0.95, { at: [s * 1.2, 1.32, 0.72], bevel: 0.05 });
    m.use('metall', STEEL).box(0.2, 0.5, 0.2, { at: [s * 0.86, 0.5, -2.86], bevel: 0.03 }).cylinder(0.2, 0.2, 0.07, 12, { at: [s * 0.86, 0.3, -2.86] });
  }
  m.use('metall', DARK).box(2.4, 0.24, 0.18, { at: [0, 0.68, 3.14], bevel: 0.04 });
  for (let i = 0; i < 5; i++) m.box(1.1, 0.03, 0.04, { at: [0, 1.02 + i * 0.06, 3.12 - i * 0.02], bevel: 0 });
  m.use('lack', 'D').box(2.5, 0.12, 4.1, { at: [0, 1.0, -0.85], bevel: 0.03 }).box(2.2, 0.62, 0.7, { at: [0, 1.12, 0.78], bevel: 0.05 });
  m.use('metall', DARK).cylinder(0.95, 0.9, 0.12, 24, { at: [0, 1.1, -1.25], bevel: 0.01 });

  const at: P3 = [0, 1.24, -1.25];
  const turret = new Mesh();
  turret.use('lack', 'D').box(1.5, 0.3, 1.6, { at: [0, 0, 0], bevel: 0.05 });
  for (const s of SIDES) {
    turret.use('lack', 'H').box(0.16, 0.95, 0.9, { at: [s * 0.88, 0.2, -0.45], top: [1, 0.5], bevel: 0.03 });
    turret.use('metall', STEEL).rod([s * 0.5, 0.3, 0.62], [s * 0.5, 1.25, 0.55], 0.07, 7);
  }
  // Zwei Pakete mit je sechs mal drei Rohren
  turret.group({ at: [0, 0.78, -0.5], rot: [-ELEVATION, 0, 0] }, () => {
    turret.use('lack', 'D').box(1.9, 0.12, 2.6, { at: [0, 0, 0.55], bevel: 0.03 });
    for (const s of SIDES) {
      turret.use('lack', 'H').box(0.98, 0.78, 3.1, { at: [s * 0.52, 0.12, 0.62], bevel: 0.05 });
      for (const z of [-0.5, 0.55, 1.6]) turret.use('metall', DARK).box(1.02, 0.82, 0.08, { at: [s * 0.52, 0.1, z], bevel: 0.015 });
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        const [x, y] = [s * 0.52 + (i - 1) * 0.29, 0.51 + (j - 1) * 0.24];
        turret.use('metall', STEEL).cylinder(0.115, 0.115, 0.05, 10, { at: [x, y, 2.15], ...{ rot: FORWARD }, bevel: 0 });
        turret.use('metall', '#0b0b0b').cylinder(0.092, 0.092, 0.02, 10, { at: [x, y, 2.19], rot: FORWARD, bevel: 0 });
        turret.use('lack', '#8f3d2c').cylinder(0.075, 0.015, 0.1, 8, { at: [x, y, 2.2], rot: FORWARD, bevel: 0 });
        turret.use('metall', '#15130f').cylinder(0.1, 0.1, 0.03, 10, { at: [x, y, -0.95], rot: FORWARD, bevel: 0 });
      }
    }
  });
  return {
    name: 'hagel', parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: turret, at }, { name: 'gear', mesh: gear }],
    surface: vehicleSurface({
      dustHeight: 1.3, place: { turret: at }, noBottom: ['hull'], alone: ['turret'],
      soot: [{ part: 'turret', at: [0, 1.6, -2.7], radius: 1.1, strength: 0.85 }, { part: 'turret', at: [0, 3.6, 0.1], radius: 0.8, strength: 0.5 }],
      decals: [
        { part: 'turret', at: [0, 3.0, -1.6], normal: [0, Math.cos(ELEVATION), -Math.sin(ELEVATION)], up: [0, Math.sin(ELEVATION), Math.cos(ELEVATION)], size: [1.9, 0.26], shape: 'streifen', color: 'team' },
        { part: 'hull', at: [0, 2.2, 1.95], normal: [0, 1, 0], up: [0, 0, 1], size: [0.4, 0.4], shape: 'raute', color: 'team' },
        number('hull', 1, [1.31, 1.35, 1.98], '77'), number('hull', -1, [-1.31, 1.35, 1.98], '77'),
      ],
      seams: [{ part: 'hull', normal: [1, 0, 0], offset: 0, min: [-0.1, 2.1, 1.4], max: [0.1, 2.3, 2.6] }],
    }),
  };
}

/* ---------- Bomber für den Bombenteppich ---------- */

export function bomber(): ModelSource {
  const m = new Mesh();
  // Nurflügler: gezackte Hinterkante, sanft gewölbte Mitte
  const half: P2[] = [[0, 3.6], [6.6, -1.9], [5.7, -2.7], [3.4, -1.35], [1.75, -2.8], [0, -1.7]];
  const outline: P2[] = [...half.slice(1, -1).map(([x, z]): P2 => [-x, z]).reverse(), half[0]!, ...half.slice(1)];
  const inner = outline.map(([x, z]): P2 => [x * 0.93, z * 0.9 + 0.02]);
  m.use('lack', 'D').loft(outline, 0.0, inner, 0.22, { bevel: 0.03 });
  const along = { rot: FORWARD };
  m.use('lack', 'H').tube([[0, -1.6, -0.2, 0.7, 0.12], [0, -0.6, -0.24, 0.95, 0.36], [0, 1.0, -0.26, 0.8, 0.42], [0, 2.2, -0.2, 0.42, 0.26], [0, 3.2, -0.12, 0.08, 0.06]], 14, { ...along, boxy: 2.4 });
  m.use('glas', GLASS).tube([[0, 1.45, -0.5, 0.36, 0.1], [0, 1.85, -0.44, 0.36, 0.17], [0, 2.3, -0.3, 0.2, 0.1]], 10, { ...along, boxy: 2.4 });
  for (const s of SIDES) {
    m.use('lack', 'H').tube([[s * 1.55, -1.5, -0.2, 0.42, 0.1], [s * 1.55, -0.6, -0.24, 0.5, 0.26], [s * 1.55, 0.6, -0.24, 0.4, 0.24]], 12, { ...along, boxy: 3 });
    m.use('metall', '#0d0e0f').box(0.62, 0.2, 0.04, { at: [s * 1.55, 0.2, 0.6], bevel: 0 });
    m.use('metall', '#3a3532').box(0.66, 0.05, 0.5, { at: [s * 1.55, 0.24, -1.65], bevel: 0.01 });
    m.use('licht', '#ff9a4a', 1, 1.2).box(0.5, 0.03, 0.1, { at: [s * 1.55, 0.26, -1.95], bevel: 0 }).set({ glow: 0 });
  }
  const surface: SurfaceSpec = vehicleSurface({
    resolution: 512, dustHeight: -9, dustAmount: 0.1,
    soot: [1, -1].map((s) => ({ part: 'hull', at: [s * 1.55, 0.25, -1.9] as P3, radius: 0.7, strength: 0.7 })),
    decals: [1, -1].map((s): Decal => ({ part: 'hull', at: [s * 4.4, 0.22, -1.1], normal: [0, 1, 0], up: [0, 0, 1], size: [0.34, 1.6], shape: 'streifen', color: 'team' })),
  });
  return { name: 'bomber', parts: [{ name: 'hull', mesh: m }], surface };
}
