/**
 * Russland: eigene Umrisse statt umlackierter Baureihen. Flacher Panzer mit rundem Turm und Kachelkeilen, schwere zweistrahlige Jäger
 * mit weit auseinanderstehenden Triebwerken und langem Heckstachel, kantige Kampfhubschrauber. Freie Entwürfe nach allgemeinen Bauformen.
 */
import { landingGear, jetSource } from './aircraft.ts';
import { antenna, cannon, chassis, DARK, FORWARD, grille, hatch, rack, shell, sight, skirts, smoke, station, STEEL } from './armour.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import type { Decal, Livery } from './surface.ts';
import { SIDES, TURRET_AT } from './tank.ts';
import { lamp, number, vehicleSurface } from './vehicles.ts';

const { PI } = Math;
const along = { rot: FORWARD };
const GLASS = '#15211f';
const twice = <T>(f: (s: 1 | -1) => T): T[] => SIDES.map((s) => f(s as 1 | -1));
const top = (part: string, at: P3, size: [number, number]): Decal => ({ part, at, normal: [0, 1, 0], up: [0, 0, 1], size, shape: 'streifen', color: 'team' });
const side = (part: string, s: number, at: P3, size: [number, number]): Decal => ({ part, at, normal: [s, 0, 0], up: [0, 1, 0], size, shape: 'streifen', color: 'team' });
/** Rumpf aus Ringen (Länge, Höhe, halbe Breite, halbe Höhe). */
const tube = (m: Mesh, rings: [number, number, number, number][], segments: number, boxy: number, x = 0): Mesh => m.tube(rings.map(([z, y, rx, ry]) => [x, z, -y, rx, ry]), segments, { ...along, boxy });
const mirror = (points: P2[], s: number): P2[] => (s > 0 ? points : [...points].reverse()).map(([x, z]): P2 => [x * s, z]);

/** Kampfpanzer: niedrige Wanne, runder Turm, davor zwei Kachelkeile in Pfeilform, Fässer und Baumstamm am Heck. */
export function battleTank(livery: Livery, name: string, heavy = false): ModelSource {
  const m = new Mesh();
  const { gear, extras } = chassis(m, heavy);
  const k = heavy ? 1.24 : 1;
  m.use('lack', 'H');
  shell(m, [[1.58 * k, -2.3 * k], [1.58 * k, 1.45 * k], [0.95 * k, 2.55 * k]], [0.92 * k, 0.92 * k, 0.74 * k], [[1.46 * k, -2.24 * k], [1.46 * k, 0.75 * k], [0.86 * k, 1.12 * k]], [1.2 * k, 1.26 * k, 1.26 * k]);
  // Drei Reihen Kacheln auf der steilen Bugplatte, dazwischen der Wellenbrecher
  for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) m.use('lack', 'H', (i + r) % 2 ? 0.86 : 1.08).box(0.32 * k, 0.1, 0.36 * k, { at: [(-0.8 + i * 0.32) * k, (1.2 - r * 0.15) * k, (1.28 + r * 0.38) * k], rot: [0.36, 0, 0], bevel: 0.025 });
  skirts(m, 1.62 * k, 0.6 * k, 0.5 * k, -2.15 * k, 2.05 * k, 7, { tiles: true });
  grille(m, 0, 1.21 * k, -1.72 * k, 1.9 * k, 0.85 * k, 9);
  // Treibstofffässer und Baumstamm zum Ausgraben
  for (const s of SIDES) m.use('lack', 'D').cylinder(0.25 * k, 0.25 * k, 1.05 * k, 18, { at: [s > 0 ? 0.08 * k : -1.13 * k, 1.12 * k, -2.62 * k], rot: [0, 0, -PI / 2], bevel: 0.03 });
  m.use('holz', '#6b5232').cylinder(0.12 * k, 0.11 * k, 2.4 * k, 10, { at: [-1.2 * k, 0.76 * k, -2.55 * k], rot: [0, 0, -PI / 2] });
  for (const s of SIDES) {
    lamp(m, s * 1.05 * k, 0.98 * k, 2.12 * k);
    lamp(m, s * 1.36 * k, 1.02 * k, -2.32 * k, true);
    m.use('gummi', '#24231f').box(0.62 * k, 0.32 * k, 0.05, { at: [s * 1.26 * k, 0.66 * k, 2.5 * k], rot: [0.15, 0, 0], bevel: 0.01 });
    // Schnorchelrohr und Staukisten auf den Kettenabdeckungen
    m.use('lack', 'H', 0.94).box(0.36 * k, 0.18 * k, 1.0 * k, { at: [s * 1.42 * k, 1.1 * k, -0.9 * k], bevel: 0.03 });
  }
  hatch(m, 0, 1.26 * k, 0.72 * k, 0.26 * k, 3, 0.05);
  m.use('metall', DARK).cylinder(1.12 * k, 1.06 * k, 0.06, 30, { at: [0, TURRET_AT[1] * k - 0.08, TURRET_AT[2] * k], bevel: 0.01 });

  const t = new Mesh();
  // Flache Schildkrötenform
  t.use('lack', 'H').lathe([[1.12 * k, 0.0], [1.2 * k, 0.12 * k], [1.12 * k, 0.32 * k], [0.86 * k, 0.5 * k], [0.45 * k, 0.6 * k], [0, 0.62 * k]], 30);
  for (const s of SIDES) {
    // Zwei Keile aus Kacheln, die neben der Blende spitz zulaufen
    for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) {
      const a = 0.32 + i * 0.27;
      t.use('lack', 'H', (i + r) % 2 ? 0.88 : 1.07).box(0.36 * k, 0.24 * k, 0.3 * k, { at: [s * Math.sin(a) * 1.3 * k, (0.06 + r * 0.24) * k, Math.cos(a) * (1.36 - r * 0.16) * k], rot: [-0.35 - r * 0.3, s * (a + 0.32), 0], bevel: 0.03 });
    }
    // Rote Störaugen links und rechts der Kanone
    t.use('metall', DARK).box(0.34 * k, 0.3 * k, 0.24 * k, { at: [s * 0.5 * k, 0.2 * k, 1.32 * k], bevel: 0.04 });
    t.use('licht', '#ff3a26', 1, 0.85).cylinder(0.1 * k, 0.1 * k, 0.02, 14, { at: [s * 0.5 * k, 0.35 * k, 1.44 * k], ...along, bevel: 0 }).set({ glow: 0 });
    t.use('lack', 'H', 0.92).box(0.28 * k, 0.32 * k, 0.9 * k, { at: [s * 1.08 * k, 0.12 * k, -0.7 * k], rot: [0, s * 0.35, 0], bevel: 0.04 });
  }
  smoke(t, 1.02 * k, 0.42 * k, -0.2 * k, 6, k);
  rack(t, 0.14 * k, -1.32 * k, 1.5 * k, 0.4 * k, '#6b6748');
  hatch(t, 0.42 * k, 0.56 * k, -0.2 * k, 0.3 * k, 6, 0.1);
  hatch(t, -0.42 * k, 0.56 * k, -0.2 * k, 0.26 * k);
  station(t, 0.42 * k, 0.68 * k, -0.12 * k, 1.05 * k);
  sight(t, -0.44 * k, 0.5 * k, 0.32 * k, k);
  antenna(t, 0.7 * k, 0.4 * k, -1.0 * k, 1.7);
  antenna(t, -0.7 * k, 0.4 * k, -1.0 * k, 1.3);
  const at: P3 = [TURRET_AT[0], (TURRET_AT[1] - 0.1) * k, TURRET_AT[2] * k];
  const guns = heavy ? [-0.24, 0.24] : [0];
  const parts = guns.map((x, i) => ({ name: i ? 'barrel2' : 'barrel', mesh: cannon({ x: x * k, y: 0.3 * k, from: 1.0 * k, to: (heavy ? 4.0 : 4.25) * k, r: 0.105 * k, evac: 0.62, bands: 5, mantlet: [0.5 * k, 0.36 * k, 0.4 * k] }), at }));
  return {
    name, parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: t, at }, ...parts, { name: 'gear', mesh: gear, extras }],
    surface: vehicleSurface({
      livery, dustHeight: 1.2 * k, reach: 0.6, noBottom: ['hull', 'barrel', 'barrel2'], alone: ['barrel', 'barrel2', 'gear'].filter((p) => p !== 'barrel2' || heavy), place: { turret: at, barrel: at, ...(heavy && { barrel2: at }) },
      soot: [{ part: 'barrel', at: [0, at[1] + 0.3 * k, 4.0 * k], radius: 0.7, strength: 0.9 }],
      decals: [top('turret', [0, at[1] + 0.62 * k, -0.35 * k], [1.5 * k, 0.2 * k]), ...twice((s) => number('hull', s, [s * 1.74 * k, 0.86 * k, 0.1], '314'))],
    }),
  };
}

const engines = (m: Mesh, x: number, y: number, z: number, r: number): void => {
  for (const s of SIDES) {
    m.use('metall', '#4b4640').cylinder(r * 1.05, r * 0.98, 0.4, 20, { at: [s * x, y, z + 0.38], rot: [-PI / 2, 0, 0], bevel: 0 });
    m.use('metall', '#2f2b29').cylinder(r * 0.98, r * 0.74, 0.42, 20, { at: [s * x, y, z], rot: [-PI / 2, 0, 0], bevel: 0 });
    for (let k = 0; k < 12; k++) m.use('metall', '#5e564c').box(0.035, 0.02, 0.4, { at: [s * x + Math.sin(k * 0.524) * r * 0.86, y + Math.cos(k * 0.524) * r * 0.86, z - 0.2], rot: [0.12 * Math.cos(k * 0.524), 0, -k * 0.524], bevel: 0 });
    m.use('licht', '#ff8a3a', 1, 1.4).cylinder(r * 0.6, r * 0.6, 0.02, 14, { at: [s * x, y, z - 0.38], rot: [-PI / 2, 0, 0], bevel: 0 }).set({ glow: 0 });
  }
};
const missile = (m: Mesh, x: number, y: number, z: number, l: number, r = 0.065): void => {
  m.use('lack', '#e2dfd2').cylinder(r, r, l, 10, { at: [x, y, z - l / 2], ...along }).lathe([[r, 0], [r * 0.6, r * 2], [0, r * 3.2]], 10, { at: [x, y, z + l / 2], ...along });
  for (let k = 0; k < 4; k++) m.use('metall', STEEL).box(0.02, r * 3.6, 0.2, { at: [x, y, z - l * 0.42], rot: [0, 0, (k * PI) / 2 + 0.785], bevel: 0 });
};

/** Schwerer Abfangjäger: lange, leicht hängende Nase, breite Flügelwurzeln, zwei Seitenleitwerke, Stachel zwischen den Triebwerken. */
export function heavyFighter(livery: Livery, name: string): ModelSource {
  const blue = '#8fa6b3';
  const dark = '#5b6f7d';
  const m = new Mesh();
  m.use('lack', blue);
  tube(m, [[-1.9, 0.14, 0.34, 0.16], [-0.8, 0.16, 0.42, 0.26], [0.4, 0.2, 0.36, 0.33], [1.4, 0.2, 0.29, 0.31], [2.2, 0.1, 0.24, 0.24], [2.9, -0.04, 0.13, 0.13], [3.35, -0.14, 0.02, 0.02]], 16, 2.4);
  m.use('lack', '#d9dcd4').lathe([[0.15, 0], [0.09, 0.28], [0.02, 0.5], [0, 0.52]], 14, { at: [0, -0.02, 2.82], rot: [PI / 2 + 0.12, 0, 0] });
  m.use('glas', '#2b2a18').tube([[0, 0.75, -0.5, 0.12, 0.06], [0, 1.1, -0.6, 0.2, 0.2], [0, 1.6, -0.54, 0.2, 0.19], [0, 2.05, -0.34, 0.08, 0.06]], 14, { ...along, boxy: 2.1 });
  // Buckel hinter der Kanzel und Stachel mit Bremsschirm
  tube(m.use('lack', dark), [[-1.6, 0.36, 0.12, 0.06], [-0.4, 0.46, 0.18, 0.12], [0.85, 0.5, 0.14, 0.12]], 10, 2.3);
  tube(m.use('lack', blue), [[-3.3, 0.12, 0.05, 0.05], [-2.9, 0.12, 0.1, 0.1], [-1.7, 0.14, 0.16, 0.14]], 12, 2);
  for (const s of SIDES) {
    // Triebwerksgondeln hängen getrennt unter dem Tragrumpf
    m.use('lack', dark).loft(mirror([[0.32, -2.2], [0.32, 0.9], [0.78, 0.8], [0.8, -2.2]], s), -0.3, mirror([[0.28, -2.2], [0.28, 0.62], [0.74, 0.55], [0.76, -2.2]], s), 0.16, { bevel: 0.05 });
    m.use('metall', '#0c0d0e').box(0.38, 0.38, 0.03, { at: [s * 0.55, -0.26, 0.82], rot: [-0.45, 0, 0], bevel: 0 });
    // Vorgezogene Flügelwurzel, Flügel, Höhenleitwerk
    m.use('lack', blue).loft(mirror([[0.25, -1.9], [0.22, 1.55], [0.42, 1.15], [0.95, 0.15], [0.95, -1.9]], s), 0.1, mirror([[0.25, -1.9], [0.22, 1.5], [0.4, 1.1], [0.92, 0.12], [0.92, -1.9]], s), 0.21, { bevel: 0.02 });
    m.loft(mirror([[0.85, -1.45], [0.85, 0.28], [2.75, -0.95], [2.75, -1.5]], s), 0.1, mirror([[0.85, -1.43], [0.85, 0.22], [2.7, -0.97], [2.7, -1.48]], s), 0.19, { bevel: 0.015 });
    m.use('lack', dark).loft(mirror([[1.05, -1.72], [1.05, -1.42], [2.6, -1.5], [2.6, -1.7]], s), 0.12, mirror([[1.05, -1.72], [1.05, -1.42], [2.6, -1.5], [2.6, -1.7]], s), 0.18, { bevel: 0 });
    m.use('lack', blue).loft(mirror([[0.85, -2.95], [0.85, -2.05], [1.85, -2.7], [1.85, -3.05]], s), 0.06, mirror([[0.85, -2.93], [0.85, -2.1], [1.82, -2.72], [1.82, -3.03]], s), 0.12, { bevel: 0.01 });
    m.box(0.06, 1.15, 1.0, { at: [s * 0.86, 0.15, -2.05], rot: [0, 0, -s * 0.06], top: [0.7, 0.55], shift: [0, -0.42], bevel: 0.015 });
    m.use('lack', dark).box(0.065, 0.95, 0.24, { at: [s * 0.87, 0.2, -2.62], rot: [0, 0, -s * 0.06], shift: [0, -0.2], bevel: 0 });
    m.use('licht', s > 0 ? '#42e07a' : '#ff4030', 1, 1).box(0.05, 0.05, 0.14, { at: [s * 2.74, 0.14, -1.2], bevel: 0 }).set({ glow: 0 });
    for (const [x, z, l] of [[1.3, -0.45, 1.25], [1.85, -0.75, 1.1], [2.72, -1.05, 0.95]] as const) {
      if (x < 2.5) m.use('metall', DARK).box(0.05, 0.14, 0.5, { at: [s * x, -0.05, z], bevel: 0 });
      missile(m, s * x, x < 2.5 ? -0.12 : 0.14, z, l);
    }
  }
  missile(m, 0, -0.16, 0.1, 1.3, 0.07);
  engines(m, 0.55, -0.06, -2.55, 0.27);
  return jetSource(name, m, landingGear(1.75, -0.7, 0.62, 0.84), [
    ...twice((s) => top('hull', [s * 1.9, 0.19, -0.9], [0.24, 1.0])), ...twice((s) => side('hull', s, [s * 0.92, 0.95, -2.35], [0.62, 0.2])), ...twice((s) => number('hull', s, [s * 0.32, 0.22, 1.35], '07')),
  ], [[0.55, -0.06, -2.9], [-0.55, -0.06, -2.9]], livery);
}

/** Jagdbomber: breite, flache Nase mit zwei Sitzen nebeneinander, Entenflügel, volle Bombenträger. */
export function strikeBomber(livery: Livery, name: string): ModelSource {
  const m = new Mesh();
  m.use('lack', 'H');
  tube(m, [[-2.0, 0.16, 0.4, 0.18], [-0.8, 0.18, 0.5, 0.3], [0.5, 0.2, 0.5, 0.38], [1.3, 0.16, 0.48, 0.34], [2.1, 0.06, 0.42, 0.22], [2.8, -0.02, 0.28, 0.1], [3.2, -0.05, 0.1, 0.03]], 18, 2.7);
  m.use('lack', '#d9dcd4').loft([[-0.27, 2.8], [0.27, 2.8], [0.09, 3.25], [-0.09, 3.25]], -0.12, [[-0.25, 2.8], [0.25, 2.8], [0.08, 3.22], [-0.08, 3.22]], 0.05, { bevel: 0.03 });
  // Zwei Sitze nebeneinander unter einer breiten Haube
  m.use('glas', GLASS).tube([[0, 0.8, -0.48, 0.26, 0.08], [0, 1.1, -0.58, 0.38, 0.22], [0, 1.55, -0.5, 0.38, 0.2], [0, 2.05, -0.26, 0.24, 0.06]], 16, { ...along, boxy: 2.7 });
  m.use('lack', 'D').box(0.04, 0.03, 1.1, { at: [0, 0.74, 1.4], rot: [0.16, 0, 0], bevel: 0 }).box(0.78, 0.03, 0.06, { at: [0, 0.76, 1.3], bevel: 0 });
  tube(m.use('lack', 'D'), [[-1.7, 0.42, 0.16, 0.08], [-0.3, 0.56, 0.3, 0.16], [0.8, 0.58, 0.24, 0.14]], 10, 2.5);
  tube(m.use('lack', 'H'), [[-3.5, 0.2, 0.1, 0.12], [-3.0, 0.2, 0.17, 0.18], [-1.7, 0.18, 0.2, 0.18]], 12, 2);
  for (const s of SIDES) {
    m.use('lack', 'D').loft(mirror([[0.36, -2.3], [0.36, 0.7], [0.88, 0.6], [0.9, -2.3]], s), -0.32, mirror([[0.32, -2.3], [0.32, 0.45], [0.84, 0.38], [0.86, -2.3]], s), 0.16, { bevel: 0.05 });
    m.use('metall', '#0c0d0e').box(0.42, 0.4, 0.03, { at: [s * 0.62, -0.28, 0.62], rot: [-0.4, 0, 0], bevel: 0 });
    m.use('lack', 'H').loft(mirror([[0.4, 0.65], [0.4, 1.35], [1.25, 0.72], [1.22, 0.5]], s), 0.2, mirror([[0.4, 0.67], [0.4, 1.32], [1.22, 0.71], [1.2, 0.52]], s), 0.27, { bevel: 0.01 });
    m.loft(mirror([[0.85, -1.55], [0.85, 0.2], [2.9, -1.0], [2.9, -1.6]], s), 0.1, mirror([[0.85, -1.53], [0.85, 0.14], [2.86, -1.02], [2.86, -1.58]], s), 0.21, { bevel: 0.015 });
    m.loft(mirror([[0.95, -3.05], [0.95, -2.1], [1.95, -2.8], [1.95, -3.15]], s), 0.06, mirror([[0.95, -3.03], [0.95, -2.15], [1.92, -2.82], [1.92, -3.13]], s), 0.13, { bevel: 0.01 });
    m.box(0.07, 1.15, 1.0, { at: [s * 0.94, 0.15, -2.15], top: [0.7, 0.55], shift: [0, -0.42], bevel: 0.015 });
    m.use('licht', s > 0 ? '#42e07a' : '#ff4030', 1, 1).box(0.05, 0.05, 0.14, { at: [s * 2.88, 0.15, -1.25], bevel: 0 }).set({ glow: 0 });
    for (const [x, z] of [[1.15, -0.35], [1.6, -0.6], [2.05, -0.85]] as const) {
      m.use('metall', DARK).box(0.07, 0.18, 0.7, { at: [s * x, -0.08, z], bevel: 0 });
      for (const k of [-1, 1]) {
        m.use('lack', '#5b6048').cylinder(0.115, 0.115, 0.85, 12, { at: [s * x + k * 0.13, -0.2, z - 0.45], ...along }).lathe([[0.115, 0], [0.08, 0.18], [0, 0.32]], 12, { at: [s * x + k * 0.13, -0.2, z + 0.4], ...along });
        m.use('lack', '#c9a23c').cylinder(0.118, 0.118, 0.05, 12, { at: [s * x + k * 0.13, -0.2, z + 0.22], ...along, bevel: 0 });
      }
    }
  }
  engines(m, 0.62, -0.06, -2.65, 0.28);
  return jetSource(name, m, landingGear(1.7, -0.7, 0.68, 0.84), [
    ...twice((s) => top('hull', [s * 2.0, 0.2, -0.95], [0.26, 1.0])), ...twice((s) => side('hull', s, [s * 1.0, 0.95, -2.45], [0.62, 0.2])), ...twice((s) => number('hull', s, [s * 0.5, 0.22, 1.15], '34')),
  ], [[0.62, -0.06, -3.0], [-0.62, -0.06, -3.0]], livery);
}

function rotorBlades(count: number, length: number, k: number): Mesh {
  const r = new Mesh();
  r.use('metall', STEEL).cylinder(0.22 * k, 0.18 * k, 0.16 * k, 14);
  for (let i = 0; i < count; i++) r.group({ rot: [0, (i * PI * 2) / count, 0] }, () => {
    r.use('metall', STEEL).box(0.12 * k, 0.07, 0.6 * k, { at: [0, 0.04, 0.45 * k], bevel: 0.015 });
    r.use('metall', '#24261f').box(0.27 * k, 0.035, length, { at: [0, 0.06, 0.62 * k + length / 2], rot: [0.015, 0, 0.07], bevel: 0 });
    r.use('lack', '#d8b23a').box(0.275 * k, 0.04, 0.16, { at: [0, 0.045, 0.52 * k + length], rot: [0.015, 0, 0.07], bevel: 0 });
    return r;
  });
  return r;
}

/** Kampfhubschrauber: zwei gestufte, kantige Kanzeln, Radarkugel über dem Rotor, Stummelflügel voller Raketen. */
export function attackHelicopter(livery: Livery, name: string): ModelSource {
  const m = new Mesh();
  m.use('lack', 'H');
  tube(m, [[-4.6, 0.95, 0.1, 0.14], [-3.2, 0.82, 0.18, 0.24], [-2.0, 0.66, 0.32, 0.4], [-1.0, 0.52, 0.5, 0.58], [0.6, 0.44, 0.52, 0.64], [1.7, 0.28, 0.42, 0.5], [2.6, 0.08, 0.3, 0.34], [3.05, 0.0, 0.16, 0.18]], 14, 3.2);
  // Ebene Scheiben mit kräftigen Rahmen
  m.use('glas', GLASS).loft([[-0.33, 0.25], [0.33, 0.25], [0.31, 1.25], [-0.31, 1.25]], 0.98, [[-0.22, 0.35], [0.22, 0.35], [0.2, 0.92], [-0.2, 0.92]], 1.5, { bevel: 0.02 });
  m.loft([[-0.31, 1.3], [0.31, 1.3], [0.24, 2.35], [-0.24, 2.35]], [0.72, 0.72, 0.42, 0.42], [[-0.2, 1.36], [0.2, 1.36], [0.17, 1.92], [-0.17, 1.92]], [1.18, 1.18, 0.98, 0.98], { bevel: 0.02 });
  for (const s of SIDES) {
    m.use('lack', 'D').rod([s * 0.32, 0.98, 0.25], [s * 0.21, 1.5, 0.35], 0.025, 5).rod([s * 0.31, 0.98, 1.25], [s * 0.2, 1.5, 0.92], 0.03, 5).rod([s * 0.3, 0.72, 1.3], [s * 0.2, 1.18, 1.36], 0.025, 5).rod([s * 0.24, 0.42, 2.35], [s * 0.17, 0.98, 1.92], 0.03, 5);
    tube(m.use('lack', 'D'), [[-1.7, 1.12, 0.16, 0.18], [-1.2, 1.14, 0.25, 0.27], [0.0, 1.14, 0.25, 0.27], [0.4, 1.12, 0.18, 0.2]], 12, 2.3, s * 0.52);
    m.use('metall', '#0f1110').lathe([[0.17, 0], [0.1, 0.12], [0, 0.17]], 14, { at: [s * 0.52, 1.13, 0.38], ...along });
    m.use('metall', '#4d4038').box(0.22, 0.26, 0.42, { at: [s * 0.72, 1.02, -1.35], rot: [0, s * 0.5, 0], bevel: 0.04 });
    // Flügel mit vier Raketenbehältern je Seite und Köchern an den Spitzen
    m.use('lack', 'H').box(1.75, 0.12, 0.75, { at: [s * 1.3, 0.42, -0.35], rot: [0, 0, -s * 0.07], top: [0.98, 0.76], bevel: 0.03 });
    m.use('metall', DARK).box(0.09, 0.26, 0.5, { at: [s * 1.0, 0.16, -0.35], bevel: 0 }).box(0.09, 0.26, 0.5, { at: [s * 1.62, 0.12, -0.35], bevel: 0 });
    m.use('lack', '#59614a').cylinder(0.25, 0.25, 1.35, 16, { at: [s * 1.0, 0.0, -1.0], ...along });
    m.use('metall', DARK).cylinder(0.22, 0.22, 0.02, 16, { at: [s * 1.0, 0.0, 0.35], ...along, bevel: 0 });
    for (let k = 0; k < 7; k++) m.use('metall', '#0e0e0e').cylinder(0.045, 0.045, 0.012, 7, { at: [s * 1.0 + (k ? Math.sin(k * 1.047) * 0.14 : 0), k ? Math.cos(k * 1.047) * 0.14 : 0, 0.37], ...along, bevel: 0 });
    for (const x of [-0.12, 0.12]) for (const y of [-0.08, 0.14]) m.use('lack', '#6e7658').cylinder(0.095, 0.095, 1.45, 10, { at: [s * 1.62 + x, y - 0.04, -1.05], ...along, bevel: 0.01 }).use('lack', '#c9402e').cylinder(0.08, 0.08, 0.02, 10, { at: [s * 1.62 + x, y - 0.04, 0.4], ...along, bevel: 0 });
    m.use('lack', 'D').box(0.14, 0.3, 0.8, { at: [s * 2.18, 0.3, -0.35], bevel: 0.03 });
    m.use('metall', DARK).rod([s * 0.42, 0.0, 0.75], [s * 0.85, -0.52, 0.95], 0.055, 6);
    m.use('gummi', '#1d1d1c').cylinder(0.24, 0.24, 0.17, 14, { at: [s * 0.8, -0.56, 0.95], rot: [0, 0, (-s * PI) / 2] });
    m.use('lack', 'H').box(0.85, 0.06, 0.42, { at: [s * 0.45, 1.0, -4.1], bevel: 0.015 });
    m.use('licht', s > 0 ? '#42e07a' : '#ff4030', 1, 0.9).box(0.06, 0.05, 0.08, { at: [s * 2.27, 0.45, -0.3], bevel: 0 }).set({ glow: 0 });
  }
  m.use('lack', 'H').box(0.12, 1.3, 0.8, { at: [0, 0.85, -4.45], top: [0.8, 0.62], shift: [0, -0.42], bevel: 0.03 });
  for (let k = 0; k < 4; k++) m.use('metall', DARK).box(0.03, 0.95, 0.13, { at: [0.2, 1.75, -4.75], rot: [0.35 + (k > 1 ? 1.1 : 0) + ((k % 2) * PI), 0, 0], bevel: 0 });
  // Drehbare Kanone rechts unter der Nase, Sichtgeräte, breite Nase
  m.use('metall', DARK).cylinder(0.2, 0.2, 0.18, 14, { at: [0, -0.36, 1.85] }).box(0.22, 0.18, 0.55, { at: [0, -0.42, 1.9], bevel: 0.03 }).cylinder(0.05, 0.042, 1.15, 9, { at: [0, -0.33, 2.15], ...along, bevel: 0 });
  m.use('lack', '#6d7a80').lathe([[0, -0.2], [0.15, -0.13], [0.2, 0], [0.15, 0.13], [0, 0.2]], 14, { at: [0, -0.24, 2.75] });
  m.use('glas', '#a03020', 1, 0.4).cylinder(0.09, 0.09, 0.02, 12, { at: [0, -0.24, 2.94], ...along, bevel: 0 }).set({ glow: 0 });
  m.use('metall', STEEL).cylinder(0.15, 0.18, 0.4, 12, { at: [0, 1.36, -0.1] });
  const at: P3 = [0, 1.72, -0.1];
  const rotor = rotorBlades(5, 3.1, 1.1);
  rotor.use('metall', STEEL).cylinder(0.09, 0.09, 0.22, 10, { at: [0, 0.14, 0] });
  rotor.use('lack', '#c9ccc4').lathe([[0, 0], [0.24, 0.05], [0.33, 0.2], [0.24, 0.36], [0, 0.42]], 18, { at: [0, 0.34, 0] });
  return {
    name, parts: [{ name: 'hull', mesh: m }, { name: 'rotor', mesh: rotor, at }],
    surface: vehicleSurface({
      livery, dustHeight: 0.05, dustAmount: 0.3, place: { rotor: at }, alone: ['rotor'], soot: SIDES.map((s) => ({ part: 'hull', at: [s * 0.8, 1.1, -1.7] as P3, radius: 0.8, strength: 0.75 })),
      decals: [top('hull', [0, 1.06, -2.9], [0.6, 0.3]), ...twice((s) => side('hull', s, [s * 0.24, 0.85, -2.9], [1.0, 0.24])), ...twice((s) => number('hull', s, [s * 0.52, 0.5, -0.9], '52'))],
    }),
  };
}
