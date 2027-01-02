/** Kampfjets Sperber und Habicht, dazu der Flugabwehrpanzer Stachel. Vorne ist +z. */
import { articulate } from './airframe.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import type { Decal, Livery } from './surface.ts';
import { buildRunningGear, SIDES } from './tank.ts';
import { lamp, number, vehicleSurface } from './vehicles.ts';

const DARK = '#2b2c2c';
const STEEL = '#55544f';
const GLASS = '#101c21';
const FORWARD = [Math.PI / 2, 0, 0] as const;
const along = { rot: FORWARD };
export const mirror = (points: P2[], s: 1 | -1): P2[] => (s > 0 ? points : points.map(([x, z]): P2 => [-x, z]).reverse());

/** Fahrwerk: ein Bugrad, zwei Haupträder. Eigenes Teil, weil es im Flug verschwindet. */
export function landingGear(nose: number, main: number, x: number, drop: number): Mesh {
  const g = new Mesh();
  const leg = (px: number, z: number, r: number): void => {
    g.use('metall', STEEL).rod([px, 0, z], [px, -drop + r, z], 0.035, 6);
    for (const s of [-1, 1]) g.use('gummi', '#1d1d1c').cylinder(r, r, 0.07, 12, { at: [px + s * 0.075 + (s < 0 ? 0 : -0.035) + (s < 0 ? 0.035 : 0), -drop + r, z], rot: [0, 0, (-s * Math.PI) / 2] });
    g.use('lack', 'H').box(0.03, drop * 0.55, 0.3, { at: [px + 0.13, -drop * 0.6, z + 0.05], bevel: 0 });
  };
  leg(0, nose, 0.13);
  for (const s of SIDES) leg(s * x, main, 0.18);
  return g;
}

/** Abfangjäger mit Doppelleitwerk und kantigem Rumpf. */
export function interceptor(): ModelSource {
  const m = new Mesh();
  const body = (rings: [number, number, number, number, number][], boxy: number, n = 14): Mesh =>
    m.tube(rings.map(([x, z, y, rx, ry]) => [x, z, -y, rx, ry]), n, { ...along, boxy });
  m.use('lack', 'H');
  body([[0, -2.5, 0.05, 0.5, 0.2], [0, -1.6, 0.06, 0.62, 0.27], [0, -0.2, 0.08, 0.56, 0.31], [0, 0.8, 0.1, 0.36, 0.3], [0, 1.7, 0.08, 0.25, 0.22], [0, 2.5, 0.02, 0.12, 0.11], [0, 2.95, -0.02, 0.02, 0.02]], 3.2);
  // Glaskanzel mit Bügel
  m.use('glas', '#2a2410').tube([[0, 0.55, -0.32, 0.1, 0.05], [0, 0.85, -0.4, 0.2, 0.17], [0, 1.25, -0.36, 0.2, 0.17], [0, 1.75, -0.22, 0.08, 0.06]], 12, { ...along, boxy: 2.1 });
  m.use('metall', DARK).box(0.42, 0.02, 0.04, { at: [0, 0.55, 1.42], rot: [0.5, 0, 0], bevel: 0 });
  for (const s of SIDES) {
    // Lufteinläufe, Flügel mit Klappen, Höhen- und Seitenleitwerke
    m.use('lack', 'D').loft(mirror([[0.3, -1.2], [0.3, 0.72], [0.72, 0.5], [0.74, -1.2]], s), -0.24, mirror([[0.28, -1.2], [0.28, 0.55], [0.64, 0.38], [0.68, -1.2]], s), 0.17, { bevel: 0.03 });
    m.use('metall', '#0c0d0e').box(0.34, 0.27, 0.03, { at: [s * 0.52, -0.18, 0.6], rot: [0, -s * 0.48, 0], bevel: 0 });
    m.use('lack', 'H').loft(mirror([[0.5, -1.75], [0.5, 0.55], [2.2, -1.0], [2.2, -1.55]], s), 0.0, mirror([[0.5, -1.72], [0.5, 0.45], [2.17, -1.03], [2.17, -1.52]], s), 0.09, { bevel: 0.015 });
    m.use('lack', 'D').loft(mirror([[0.8, -1.88], [0.8, -1.6], [1.75, -1.5], [1.75, -1.68]], s), 0.015, mirror([[0.8, -1.88], [0.8, -1.6], [1.75, -1.5], [1.75, -1.68]], s), 0.075, { bevel: 0 });
    m.use('lack', 'H').loft(mirror([[0.45, -2.75], [0.45, -1.95], [1.35, -2.6], [1.35, -2.95]], s), 0.01, mirror([[0.45, -2.72], [0.45, -2.0], [1.32, -2.62], [1.32, -2.92]], s), 0.07, { bevel: 0.01 });
    m.box(0.055, 0.95, 0.85, { at: [s * 0.55, 0.16, -2.0], rot: [0, 0, -s * 0.42], top: [0.7, 0.5], shift: [0, -0.32], bevel: 0.015 });
    m.use('licht', s > 0 ? '#42e07a' : '#ff4030', 1, 1).box(0.05, 0.05, 0.12, { at: [s * 2.2, 0.03, -1.2], bevel: 0 }).set({ glow: 0 });
    // Triebwerksdüsen mit Lamellen
    m.use('metall', '#3a3532').cylinder(0.24, 0.19, 0.5, 16, { at: [s * 0.27, 0.05, -2.35], rot: [-Math.PI / 2, 0, 0] });
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      m.use('metall', STEEL).box(0.05, 0.02, 0.34, { at: [s * 0.27 + Math.sin(a) * 0.215, 0.04 + Math.cos(a) * 0.215, -2.66], rot: [0, 0, -a], bevel: 0 });
    }
    m.use('licht', '#ff8a3a', 1, 1.3).cylinder(0.14, 0.14, 0.02, 12, { at: [s * 0.27, 0.05, -2.82], rot: [-Math.PI / 2, 0, 0], bevel: 0 }).set({ glow: 0 });
    // Je zwei Lenkraketen
    for (const [x, z] of [[1.15, -0.55], [1.7, -0.95]] as const) {
      m.use('metall', DARK).box(0.05, 0.1, 0.5, { at: [s * x, -0.09, z], bevel: 0 });
      m.use('lack', '#c8c2b2').cylinder(0.06, 0.06, 1.05, 9, { at: [s * x, -0.15, z - 0.5], ...along }).lathe([[0.06, 0], [0.035, 0.12], [0, 0.2]], 9, { at: [s * x, -0.15, z + 0.55], ...along });
      for (let k = 0; k < 4; k++) m.use('metall', STEEL).box(0.02, 0.2, 0.16, { at: [s * x, -0.15, z - 0.42], rot: [0, 0, (k * Math.PI) / 2 + 0.785], bevel: 0 });
    }
  }
  m.use('metall', DARK).rod([0, -0.02, 2.9], [0, -0.02, 3.25], 0.012, 5);
  return jetSource('sperber', m, landingGear(1.6, -0.75, 0.62, 0.72), [
    ...SIDES.map((s): Decal => ({ part: 'hull', at: [s * 1.5, 0.09, -0.95], normal: [0, 1, 0], up: [0, 0, 1], size: [0.16, 1.1], shape: 'streifen', color: 'team' })),
    ...SIDES.map((s): Decal => ({ part: 'hull', at: [s * 0.75, 0.65, -2.25], normal: [s, 0.4, 0], up: [0, 1, 0], size: [0.34, 0.24], shape: 'raute', color: 'team' })),
    number('hull', 1, [0.34, 0.1, 1.15], '21'), number('hull', -1, [-0.34, 0.1, 1.15], '21'),
  ], [[0.27, 0.05, -2.7], [-0.27, 0.05, -2.7]]);
}

/** Erdkampfjet mit geraden Flügeln, zwei Triebwerken auf dem Rücken und schwerer Bombenlast. */
export function strikeJet(): ModelSource {
  const m = new Mesh();
  const body = (rings: [number, number, number, number, number][], boxy: number, n = 14): Mesh =>
    m.tube(rings.map(([x, z, y, rx, ry]) => [x, z, -y, rx, ry]), n, { ...along, boxy });
  m.use('lack', 'H');
  body([[0, -2.75, 0.24, 0.1, 0.1], [0, -1.9, 0.14, 0.27, 0.24], [0, -0.5, 0.05, 0.38, 0.36], [0, 0.8, 0.03, 0.38, 0.37], [0, 1.7, 0.0, 0.33, 0.31], [0, 2.4, -0.04, 0.21, 0.2], [0, 2.75, -0.06, 0.09, 0.09]], 2.6);
  m.use('glas', GLASS).tube([[0, 0.9, -0.34, 0.12, 0.06], [0, 1.2, -0.42, 0.21, 0.2], [0, 1.6, -0.38, 0.21, 0.19], [0, 2.05, -0.2, 0.1, 0.08]], 12, { ...along, boxy: 2.2 });
  m.use('metall', DARK).box(0.46, 0.02, 0.04, { at: [0, 0.55, 1.75], rot: [0.5, 0, 0], bevel: 0 });
  for (const s of SIDES) {
    // Gerade Flügel mit Klappen
    m.use('lack', 'H').loft(mirror([[0.3, -0.75], [0.3, 0.55], [2.4, 0.2], [2.4, -0.55]], s), -0.12, mirror([[0.3, -0.72], [0.3, 0.48], [2.37, 0.15], [2.37, -0.52]], s), 0.02, { bevel: 0.02 });
    m.use('lack', 'D').box(1.6, 0.06, 0.24, { at: [s * 1.4, -0.1, -0.7], rot: [0, s * 0.09, 0], bevel: 0.01 });
    m.use('licht', s > 0 ? '#42e07a' : '#ff4030', 1, 1).box(0.05, 0.06, 0.14, { at: [s * 2.4, -0.08, -0.15], bevel: 0 }).set({ glow: 0 });
    // Triebwerksgondel mit Einlass, Schaufeln und Düse
    m.use('lack', 'D').tube([[s * 0.52, -1.95, -0.48, 0.22, 0.22], [s * 0.52, -1.5, -0.5, 0.3, 0.3], [s * 0.52, -0.7, -0.5, 0.33, 0.33], [s * 0.52, -0.4, -0.5, 0.3, 0.3]], 16, along);
    m.use('metall', '#101112').cylinder(0.26, 0.26, 0.03, 16, { at: [s * 0.52, 0.5, -0.42], ...along, bevel: 0 });
    for (let k = 0; k < 8; k++) m.use('metall', STEEL).box(0.03, 0.24, 0.02, { at: [s * 0.52, 0.5, -0.38], rot: [0, 0, (k * Math.PI) / 4], bevel: 0 });
    m.use('metall', '#3a3532').cylinder(0.2, 0.16, 0.3, 14, { at: [s * 0.52, 0.48, -1.9], rot: [-Math.PI / 2, 0, 0] });
    m.use('licht', '#ff8a3a', 1, 1).cylinder(0.13, 0.13, 0.02, 12, { at: [s * 0.52, 0.48, -2.2], rot: [-Math.PI / 2, 0, 0], bevel: 0 }).set({ glow: 0 });
    m.use('lack', 'H').box(0.1, 0.3, 0.7, { at: [s * 0.34, 0.14, -1.15], rot: [0, 0, -s * 0.7], bevel: 0.02 });
    // Leitwerk mit Endscheiben
    m.box(1.2, 0.06, 0.55, { at: [s * 0.6, 0.27, -2.5], bevel: 0.015 }).box(0.06, 0.95, 0.75, { at: [s * 1.2, 0.0, -2.52], top: [0.8, 0.6], shift: [0, -0.1], bevel: 0.015 });
    // Bomben an Trägern
    for (const x of [0.75, 1.25, 1.75]) {
      m.use('metall', DARK).box(0.06, 0.12, 0.6, { at: [s * x, -0.23, 0], bevel: 0 });
      m.use('lack', '#55573f').cylinder(0.11, 0.11, 0.75, 10, { at: [s * x, -0.33, -0.4], ...along }).lathe([[0.11, 0], [0.08, 0.16], [0, 0.28]], 10, { at: [s * x, -0.33, 0.35], ...along });
      m.use('lack', '#b98d2e').cylinder(0.113, 0.113, 0.05, 10, { at: [s * x, -0.33, 0.22], ...along, bevel: 0 });
      for (let k = 0; k < 4; k++) m.use('metall', STEEL).box(0.02, 0.26, 0.18, { at: [s * x, -0.33, -0.42], rot: [0, 0, (k * Math.PI) / 2 + 0.785], bevel: 0 });
    }
  }
  // Bordkanone im Bug
  m.use('metall', DARK).cylinder(0.08, 0.08, 0.5, 10, { at: [0, -0.14, 2.45], ...along });
  for (let k = 0; k < 6; k++) m.use('metall', '#111').cylinder(0.02, 0.02, 0.16, 6, { at: [Math.sin(k * 1.047) * 0.045, -0.14 + Math.cos(k * 1.047) * 0.045, 2.92], ...along, bevel: 0 });
  return jetSource('habicht', m, landingGear(1.5, -0.3, 0.9, 0.78), [
    ...SIDES.map((s): Decal => ({ part: 'hull', at: [s * 1.9, 0.03, -0.15], normal: [0, 1, 0], up: [0, 0, 1], size: [0.2, 0.9], shape: 'streifen', color: 'team' })),
    ...SIDES.map((s): Decal => ({ part: 'hull', at: [s * 1.23, 0.5, -2.5], normal: [s, 0, 0], up: [0, 1, 0], size: [0.32, 0.32], shape: 'raute', color: 'team' })),
    number('hull', 1, [0.38, 0.1, 0.9], '34'), number('hull', -1, [-0.38, 0.1, 0.9], '34'),
  ], [[0.52, 0.48, -2.1], [-0.52, 0.48, -2.1]]);
}

/** Kleinteile, die jedes Kampfflugzeug hat: Antennen, Staurohr, Täuschkörperwerfer, Abflussröhrchen an den Hinterkanten, Tankstutzen. */
function fittings(m: Mesh): void {
  // Höhe der Haut an einer Stelle: oberster Punkt des Modells in der Nähe
  const skin = (x: number, z: number, up: boolean): number | null => {
    let y: number | null = null;
    for (const v of m.v) if (Math.abs(v.p.x - x) < 0.16 && Math.abs(v.p.z - z) < 0.3 && v.kind === 'lack' && (y === null || (up ? v.p.y > y : v.p.y < y))) y = v.p.y;
    return y;
  };
  const blade = (x: number, z: number, h: number, up = true): void => {
    const y = skin(x, z, up);
    if (y !== null) m.use('lack', '#3a3d3f').box(0.025, h, 0.14, { at: [x, up ? y - 0.02 : y - h + 0.02, z], top: up ? [0.8, 0.45] : [1, 1], shift: up ? [0, -0.04] : [0, 0], bevel: 0 });
  };
  blade(0, -0.35, 0.13);
  blade(0, -1.3, 0.1);
  blade(0, 0.35, 0.12, false);
  for (const s of SIDES) {
    const y = skin(s * 0.2, -1.7, true);
    if (y !== null) for (let i = 0; i < 4; i++) m.use('metall', '#1d2022').box(0.05, 0.02, 0.05, { at: [s * (0.17 + (i % 2) * 0.07), y - 0.012, -1.62 - (i >> 1) * 0.08], bevel: 0 });
    const w = skin(s * 1.9, -1.25, true);
    if (w !== null) for (let i = 0; i < 3; i++) m.use('metall', '#2a2d2f').rod([s * (1.55 + i * 0.22), w - 0.04, -1.45], [s * (1.55 + i * 0.22), w - 0.05, -1.72], 0.007, 3);
  }
  const top = skin(0.12, 0.35, true);
  if (top !== null) m.use('metall', '#54595b').box(0.14, 0.012, 0.22, { at: [0.12, top - 0.004, 0.2], bevel: 0 });
}

export function jetSource(name: string, hull: Mesh, gear: Mesh, decals: Decal[], nozzles: P3[], livery?: Livery): ModelSource {
  fittings(hull);
  console.log(`  beweglich: ${articulate(hull, name.endsWith('habicht'))}`);
  // Blechstöße: am Rumpf rundum, auf den Flügeln schräg zur Vorderkante. Fein und nur wenig dunkler als der Lack
  const fine = { width: 0.4, dark: 0.34 };
  const across = [2.3, 1.75, 1.0, 0.35, -0.25, -0.85, -1.5, -2.1].map((z) => ({ ...fine, part: 'hull', normal: [0, 0, 1] as P3, offset: z, min: [-0.72, -0.7, -3.2] as P3, max: [0.72, 0.62, 2.7] as P3 }));
  const wings = SIDES.flatMap((s) => {
    const lean = 0.42;
    const [c, n] = [Math.cos(lean), Math.sin(lean)];
    const box = { min: [s > 0 ? 0.72 : -3.3, -0.4, -2.2] as P3, max: [s > 0 ? 3.3 : -0.72, 0.5, 0.6] as P3 };
    return [
      ...[-0.05, -0.62].map((o) => ({ ...fine, part: 'hull', normal: [s * n, 0, c] as P3, offset: o, ...box })),
      ...[1.15, 1.95].map((x) => ({ ...fine, part: 'hull', normal: [1, 0, 0] as P3, offset: s * x, ...box })),
    ];
  });
  return {
    name, parts: [{ name: 'hull', mesh: hull }, { name: 'gear', mesh: gear }],
    surface: vehicleSurface({
      livery, dustHeight: -9, dustAmount: 0.12, alone: ['gear'], wear: 0.3, clean: true,
      soot: nozzles.map((at) => ({ part: 'hull', at, radius: 0.6, strength: 0.6 })), decals,
      seams: [...across, ...wings],
    }),
  };
}

/** Kampfdrohne der USA: flacher Deltakörper, in der Mitte ein ummantelter Hubrotor, darunter vier Lenkraketen. */
export function combatDrone(): ModelSource {
  const m = new Mesh();
  const outline: P2[] = [[0, 2.1], [0.55, 1.15], [2.0, -0.7], [1.85, -1.25], [0.85, -1.0], [0.4, -1.55], [-0.4, -1.55], [-0.85, -1.0], [-1.85, -1.25], [-2.0, -0.7], [-0.55, 1.15]];
  const clockwise = [...outline].reverse();
  m.use('lack', '#8f9395').loft(clockwise, -0.04, clockwise.map(([x, z]): P2 => [x * 0.9, z * 0.9]), 0.2, { bevel: 0.04 });
  m.use('lack', '#6f7477').loft(clockwise.map(([x, z]): P2 => [x * 0.55, z * 0.7]), -0.2, clockwise.map(([x, z]): P2 => [x * 0.8, z * 0.85]), -0.02, { bevel: 0.03 });
  // Ringkanal für den Rotor
  m.use('metall', DARK).cylinder(0.92, 0.92, 0.34, 28, { at: [0, -0.06, -0.15], bevel: 0.03 });
  m.use('metall', '#0c0e0f').cylinder(0.78, 0.78, 0.02, 28, { at: [0, 0.285, -0.15], bevel: 0 });
  for (let k = 0; k < 3; k++) m.use('metall', STEEL).box(1.55, 0.03, 0.06, { at: [0, 0.3, -0.15], rot: [0, (k * Math.PI) / 3, 0], bevel: 0 });
  // Sensorkugel, Antennenbuckel, Positionslichter
  m.use('lack', '#33383b').lathe([[0, -0.17], [0.13, -0.1], [0.17, 0], [0.13, 0.1], [0, 0.17]], 14, { at: [0, -0.16, 1.45] });
  m.use('glas', '#2a7f9c', 1, 0.5).cylinder(0.08, 0.08, 0.02, 12, { at: [0, -0.16, 1.61], ...along, bevel: 0 }).set({ glow: 0 });
  m.use('lack', '#d9dad2').tube([[0, 0.95, -0.2, 0.08, 0.04], [0, 1.2, -0.24, 0.17, 0.12], [0, 1.5, -0.2, 0.12, 0.08], [0, 1.75, -0.14, 0.04, 0.03]], 12, along);
  for (const s of SIDES) {
    m.use('lack', '#8f9395').box(0.05, 0.5, 0.5, { at: [s * 0.75, 0.12, -1.15], rot: [0, 0, -s * 0.4], top: [0.8, 0.6], shift: [0, -0.12], bevel: 0.015 });
    m.use('licht', s > 0 ? '#42e07a' : '#ff4030', 1, 1.1).box(0.05, 0.05, 0.12, { at: [s * 1.9, 0.08, -0.95], bevel: 0 }).set({ glow: 0 });
    for (const x of [0.75, 1.1]) {
      m.use('metall', DARK).box(0.05, 0.1, 0.4, { at: [s * x, -0.18, -0.25], bevel: 0 });
      m.use('lack', '#b9b7ab').cylinder(0.055, 0.055, 0.85, 9, { at: [s * x, -0.25, -0.7], ...along }).lathe([[0.055, 0], [0.035, 0.1], [0, 0.16]], 9, { at: [s * x, -0.25, 0.15], ...along });
    }
    m.use('metall', STEEL).rod([s * 0.5, -0.1, 0.5], [s * 0.6, -0.5, 0.55], 0.025, 5);
  }
  const rotor = new Mesh();
  rotor.use('metall', STEEL).cylinder(0.11, 0.09, 0.08, 12, { at: [0, 0, 0] });
  for (let k = 0; k < 5; k++) rotor.group({ rot: [0, (k * Math.PI * 2) / 5, 0] }, () => rotor.use('metall', '#33383b').box(0.17, 0.025, 0.66, { at: [0, 0.02, 0.42], rot: [0.02, 0, 0.25], bevel: 0 }));
  const at: P3 = [0, 0.24, -0.15];
  return {
    name: 'drohne', parts: [{ name: 'hull', mesh: m }, { name: 'rotor', mesh: rotor, at }],
    surface: vehicleSurface({
      resolution: 512, dustHeight: -9, dustAmount: 0.1, place: { rotor: at }, alone: ['rotor'], soot: [],
      decals: SIDES.map((s): Decal => ({ part: 'hull', at: [s * 1.35, 0.2, -0.65], normal: [0, 1, 0], up: [0, 0, 1], size: [0.22, 0.7], shape: 'streifen', color: 'team' })),
    }),
  };
}

/** Abfangpanzer: auf dem Fahrwerk des Flugabwehrpanzers ein Drehkranz mit sechsläufiger Kanone, Trommelmagazin und weißer Radarhaube. Schießt Raketen aus der Luft. */
export function interceptTank(dome?: (turret: Mesh) => void): ModelSource {
  const base = flakTank();
  const keep = base.parts.filter((p) => p.name === 'hull' || p.name === 'gear');
  const at: P3 = [0, 1.34, -0.2];
  const turret = new Mesh();
  turret.use('metall', DARK).cylinder(0.86, 0.8, 0.16, 28, { at: [0, 0, 0], bevel: 0.03 });
  turret.use('lack', 'H').loft([[-0.5, -0.95], [0.5, -0.95], [0.62, -0.5], [0.62, 0.35], [-0.62, 0.35], [-0.62, -0.5]], 0.14, [[-0.4, -0.85], [0.4, -0.85], [0.5, -0.45], [0.46, 0.15], [-0.46, 0.15], [-0.5, -0.45]], 0.72, { bevel: 0.05 });
  // Gabel, in der die Kanone hängt
  for (const s of SIDES) {
    turret.use('lack', 'D').box(0.14, 0.95, 0.62, { at: [s * 0.52, 0.5, 0.12], top: [0.9, 0.7], bevel: 0.03 });
    turret.use('metall', STEEL).cylinder(0.17, 0.17, 0.1, 14, { at: [s * 0.6 - (s < 0 ? 0.1 : 0), 1.16, 0.14], rot: [0, 0, -Math.PI / 2], bevel: 0.01 });
    turret.use('metall', DARK).box(0.1, 0.3, 0.4, { at: [s * 0.66, 0.3, -0.45], bevel: 0.02 });
  }
  // Radarhaube: hoher weißer Zylinder mit Kuppel
  if (dome) dome(turret);
  else turret.use('lack', '#d9dad3').lathe([[0.42, 0], [0.45, 0.08], [0.45, 0.78], [0.41, 0.98], [0.28, 1.14], [0, 1.21]], 26, { at: [0, 1.5, -0.22] });
  turret.use('metall', DARK).cylinder(0.47, 0.47, 0.07, 26, { at: [0, 1.45, -0.22], bevel: 0.01 }).cylinder(0.3, 0.42, 0.72, 18, { at: [0, 0.76, -0.22], bevel: 0.02 });
  if (!dome) turret.use('metall', STEEL).cylinder(0.462, 0.462, 0.03, 26, { at: [0, 1.98, -0.22], bevel: 0 });
  // Wärmebildkamera und Antenne
  turret.use('lack', 'D').box(0.24, 0.24, 0.3, { at: [0.55, 1.42, -0.1], bevel: 0.03 });
  turret.use('glas', '#1c4a5c', 1, 0.2).box(0.16, 0.14, 0.03, { at: [0.55, 1.47, 0.06], bevel: 0 }).set({ glow: 0 });
  turret.use('metall', STEEL).rod([-0.42, 0.72, -0.75], [-0.5, 2.5, -0.85], 0.014, 5);

  const barrel = new Mesh();
  const lift = 0.62;
  barrel.group({ at: [0, 1.16, 0.14], rot: [-lift, 0, 0] }, () => {
    barrel.use('metall', DARK).cylinder(0.25, 0.25, 0.62, 18, { at: [0, 0, -0.32], rot: FORWARD, bevel: 0.03 });
    barrel.use('lack', 'D').cylinder(0.3, 0.3, 0.66, 20, { at: [0, -0.46, -0.34], rot: FORWARD, bevel: 0.04 });
    barrel.use('metall', STEEL).cylinder(0.2, 0.2, 0.06, 18, { at: [0, 0, 0.32], rot: FORWARD, bevel: 0.01 });
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      barrel.use('metall', DARK).cylinder(0.034, 0.032, 1.72, 8, { at: [Math.cos(a) * 0.115, Math.sin(a) * 0.115, 0.34], rot: FORWARD, bevel: 0 });
    }
    for (const z of [0.9, 1.45, 1.98]) barrel.use('metall', STEEL).cylinder(0.165, 0.165, 0.05, 16, { at: [0, 0, z], rot: FORWARD, bevel: 0.01 });
  });
  return {
    name: 'schirm',
    parts: [...keep, { name: 'turret', mesh: turret, at }, { name: 'barrel', mesh: barrel, at }],
    surface: vehicleSurface({
      dustHeight: 1.2, alone: ['barrel', 'gear'], place: { turret: at, barrel: at }, noBottom: ['hull'],
      soot: [{ part: 'barrel', at: [0, 3.9, 1.7], radius: 0.5, strength: 0.9 }],
      decals: [
        { part: 'turret', at: [0, 3.2, 0.26], normal: [0, 0, 1], up: [0, 1, 0], size: [0.5, 0.13], shape: 'streifen', color: 'team' },
        { part: 'hull', at: [0.5, 1.15, 1.5], normal: [0, 0.97, 0.3], up: [0, 0.3, -0.97], size: [0.32, 0.32], shape: 'raute', color: 'team' },
        number('hull', 1, [1.6, 1.12, -0.2], '31'), number('hull', -1, [-1.6, 1.12, -0.2], '31'),
      ],
      seams: [{ part: 'hull', normal: [0, 0, 1], offset: 0.7, min: [-1.4, 1.2, 0], max: [1.4, 1.4, 1] }],
    }),
  };
}

/** Flugabwehrpanzer mit Vierlingskanone und Suchradar. */
export function flakTank(): ModelSource {
  const { gear, path, length } = buildRunningGear();
  const m = new Mesh();
  m.use('gummi', '#0c0c0c');
  for (const s of SIDES) m.box(0.3, 0.62, 3.9, { at: [s * 1.27, 0.14, 0], bevel: 0 });
  m.use('lack', 'D').loft([[-0.92, -2], [0.92, -2], [0.92, 1.95], [-0.92, 1.95]], [0.62, 0.62, 0.5, 0.5], [[-0.95, -2.2], [0.95, -2.2], [0.95, 2.3], [-0.95, 2.3]], 0.86);
  m.use('lack', 'H').loft([[-1.58, -2.28], [1.58, -2.28], [1.58, 1.8], [1.0, 2.42], [-1.0, 2.42], [-1.58, 1.8]], [0.98, 0.98, 0.98, 0.82, 0.82, 0.98],
    [[-1.46, -2.2], [1.46, -2.2], [1.46, 1.05], [0.92, 1.2], [-0.92, 1.2], [-1.46, 1.05]], 1.28, { bevel: 0.05 });
  for (const s of SIDES) {
    for (let i = 0; i < 5; i++) m.use('lack', 'H', i % 2 ? 0.94 : 1.02).box(0.07, 0.4, 0.8, { at: [s * 1.6, 0.68, -1.7 + i * 0.85], rot: [0, 0, s * 0.05], bevel: 0.025 });
    lamp(m, s * 1.02, 1.06, 2.02);
    lamp(m, s * 1.3, 1.06, -2.27, true);
    m.use('lack', 'D').box(0.64, 0.05, 0.5, { at: [s * 1.28, 1.0, 2.12], rot: [0.34, 0, 0], bevel: 0.02 });
    m.use('lack', 'H', 0.92).box(0.36, 0.24, 1.2, { at: [s * 1.3, 1.28, -1.2], bevel: 0.04 });
  }
  m.use('metall', DARK).box(1.5, 0.03, 0.8, { at: [0, 1.3, -1.7], bevel: 0 });
  for (let i = 0; i < 6; i++) m.use('metall', STEEL).box(1.46, 0.035, 0.05, { at: [0, 1.315, -2.0 + i * 0.12], rot: [0.5, 0, 0], bevel: 0 });
  m.use('lack', 'D').cylinder(0.26, 0.24, 0.06, 14, { at: [0.5, 1.28, 0.9] });
  m.use('metall', DARK).box(0.24, 0.08, 0.08, { at: [0.5, 1.29, 1.2], bevel: 0.02 }).cylinder(1.0, 0.95, 0.07, 24, { at: [0, 1.28, -0.2], bevel: 0.01 });

  const at: P3 = [0, 1.34, -0.2];
  const turret = new Mesh();
  turret.use('lack', 'H').loft([[-0.72, -1.15], [0.72, -1.15], [0.78, 0.5], [0.45, 0.95], [-0.45, 0.95], [-0.78, 0.5]], 0.04, [[-0.55, -1.02], [0.55, -1.02], [0.55, 0.25], [0.32, 0.5], [-0.32, 0.5], [-0.55, 0.25]], 0.95, { bevel: 0.06 });
  turret.use('lack', 'D').cylinder(0.27, 0.25, 0.1, 14, { at: [0, 0.95, -0.2] });
  turret.use('metall', DARK).box(0.34, 0.24, 0.28, { at: [0, 0.72, 0.52], bevel: 0.04 });
  turret.use('glas', '#1c4a5c', 1, 0.2).box(0.22, 0.12, 0.03, { at: [0, 0.79, 0.67], bevel: 0 }).set({ glow: 0 });
  // Radarschüssel vorn, Suchbalken hinten
  turret.use('metall', STEEL).cylinder(0.08, 0.06, 0.5, 10, { at: [0, 0.94, -0.85] });
  turret.use('lack', '#a7a599').box(1.5, 0.34, 0.1, { at: [0, 1.4, -0.85], rot: [-0.18, 0, 0], bevel: 0.03 });
  turret.use('metall', DARK).box(1.4, 0.22, 0.02, { at: [0, 1.46, -0.79], rot: [-0.18, 0, 0], bevel: 0 });
  for (const s of SIDES) turret.use('metall', DARK).cylinder(0.2, 0.2, 0.16, 14, { at: [s * 0.72 - (s < 0 ? 0.16 : 0), 0.55, 0.1], rot: [0, 0, -Math.PI / 2] });

  const barrel = new Mesh();
  const lift = 0.5;
  for (const s of SIDES) barrel.group({ at: [0, 0.55, 0.1], rot: [-lift, 0, 0] }, () => {
    barrel.use('lack', 'H').box(0.34, 0.5, 1.1, { at: [s * 1.02, -0.25, -0.1], bevel: 0.05 });
    barrel.use('lack', 'D').box(0.3, 0.36, 0.5, { at: [s * 1.3, -0.2, -0.25], bevel: 0.04 });
    for (const y of [-0.11, 0.12]) {
      barrel.use('metall', DARK).cylinder(0.075, 0.065, 0.4, 10, { at: [s * 1.02, y, 0.42], rot: FORWARD }).cylinder(0.042, 0.038, 1.5, 9, { at: [s * 1.02, y, 0.78], rot: FORWARD }).cylinder(0.068, 0.08, 0.2, 10, { at: [s * 1.02, y, 2.24], rot: FORWARD });
      for (let i = 0; i < 4; i++) barrel.use('metall', STEEL).cylinder(0.058, 0.058, 0.03, 9, { at: [s * 1.02, y, 0.9 + i * 0.13], rot: FORWARD, bevel: 0 });
    }
  });
  return {
    name: 'stachel',
    parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: turret, at }, { name: 'barrel', mesh: barrel, at }, { name: 'gear', mesh: gear, extras: { path, length } }],
    surface: vehicleSurface({
      dustHeight: 1.2, alone: ['barrel', 'gear'], place: { turret: at, barrel: at }, noBottom: ['hull'],
      soot: [{ part: 'barrel', at: [1.02, 3.0, 2.1], radius: 0.6, strength: 0.9 }, { part: 'barrel', at: [-1.02, 3.0, 2.1], radius: 0.6, strength: 0.9 }],
      decals: [
        { part: 'turret', at: [0, 2.3, -0.65], normal: [0, 1, 0], up: [0, 0, 1], size: [0.9, 0.15], shape: 'streifen', color: 'team' },
        { part: 'hull', at: [0.5, 1.15, 1.5], normal: [0, 0.97, 0.3], up: [0, 0.3, -0.97], size: [0.32, 0.32], shape: 'raute', color: 'team' },
        number('hull', 1, [1.6, 1.12, -0.2], '58'), number('hull', -1, [-1.6, 1.12, -0.2], '58'),
      ],
      seams: [{ part: 'hull', normal: [0, 0, 1], offset: 0.7, min: [-1.4, 1.2, 0], max: [1.4, 1.4, 1] }],
    }),
  };
}
