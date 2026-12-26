/** Spähwagen, Haubitze, Sammler und Hubschrauber. Vorne ist +z, der Boden liegt bei y = 0. */
import type { Decal, SurfaceSpec } from './surface.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import { buildRunningGear, SIDES } from './tank.ts';

const DARK = '#2b2c2c';
const STEEL = '#55544f';
const RUBBER = '#1d1d1c';
const RUST_PIPE = '#4d4038';
const LAMP = '#ffe9b8';
const GLASS = '#101c21';
const FORWARD = [Math.PI / 2, 0, 0] as const;

export const vehicleSurface = (o: Partial<SurfaceSpec>): SurfaceSpec => ({ resolution: 1024, style: 'fahrzeug', dustHeight: 1.1, reach: 0.55, cullInside: true, ...o });

export const number = (part: string, side: 1 | -1, at: P3, text: string): Decal => ({
  part, at, normal: [side, 0, 0], up: [0, 1, 0], size: [0.34, 0.2], shape: 'zahl', text, color: '#d8d3c2',
});

/** Geländereifen mit Stollen und Felge, drehbar über den Zusatzwert a. */
export function wheel(m: Mesh, s: 1 | -1, x: number, y: number, z: number, r: number, width: number): void {
  const side = { rot: [0, 0, (-s * Math.PI) / 2] as const };
  const at = (d: number): P3 => [s * (x + d), y, z];
  m.set({ a: [1, z, y, s], b: [r, 0] });
  m.share(`rad ${s} ${r}`, () => {
    m.use('gummi', RUBBER).cylinder(r * 0.95, r * 0.95, width, 18, { at: at(-width / 2), ...side, bevel: 0.05 });
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2;
      m.box(width * 0.9, 0.05, r * 0.16, { at: [s * x, y + Math.cos(a) * r * 0.95, z + Math.sin(a) * r * 0.95], rot: [a, k % 2 ? 0.25 : -0.25, 0], bevel: 0 });
    }
    m.use('lack', 'D').cylinder(r * 0.58, r * 0.52, 0.05, 14, { at: at(width / 2 - 0.03), ...side, bevel: 0.015 });
    m.use('metall', STEEL).cylinder(r * 0.24, r * 0.18, 0.09, 10, { at: at(width / 2 - 0.01), ...side });
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      m.use('metall', DARK).box(0.03, 0.05, 0.05, { at: [s * (x + width / 2 + 0.03), y + Math.cos(a) * r * 0.4 - 0.025, z + Math.sin(a) * r * 0.4], bevel: 0 });
    }
  });
  m.set({ a: [0, 0, 0, s], b: [0, 0] });
}

export function lamp(m: Mesh, x: number, y: number, z: number, red = false): void {
  m.use('metall', DARK).box(0.22, 0.17, 0.1, { at: [x, y, z - (red ? -0.02 : 0.03)], bevel: 0.03 });
  m.use('licht', red ? '#ff5038' : LAMP, 1, red ? 0.6 : 0.75).box(0.14, 0.09, 0.03, { at: [x, y + 0.04, z + (red ? -0.04 : 0.035)], bevel: 0 });
  m.set({ glow: 0 });
}

/* ---------- Spähwagen „Fuchs“ ---------- */

export function scoutCar(): ModelSource {
  const m = new Mesh();
  const gear = new Mesh();
  for (const s of SIDES) for (const z of [-1.18, 1.22]) wheel(gear, s, 0.98, 0.52, z, 0.52, 0.36);
  for (const z of [-1.18, 1.22]) gear.use('metall', DARK).rod([-0.95, 0.52, z], [0.95, 0.52, z], 0.06, 6);

  // Rahmen, Wanne mit V-Boden, Motorhaube, Kabine
  m.use('metall', DARK).box(1.2, 0.2, 3.7, { at: [0, 0.48, 0], bevel: 0.03 });
  m.use('lack', 'H').loft([[-0.78, -1.75], [0.78, -1.75], [0.78, 1.8], [-0.78, 1.8]], 0.62, [[-0.98, -1.85], [0.98, -1.85], [0.94, 1.9], [-0.94, 1.9]], [1.05, 1.05, 0.98, 0.98], { bevel: 0.03 });
  m.loft([[-0.92, 0.55], [0.92, 0.55], [0.84, 1.88], [-0.84, 1.88]], [1.02, 1.02, 0.97, 0.97], [[-0.8, 0.62], [0.8, 0.62], [0.68, 1.78], [-0.68, 1.78]], [1.36, 1.36, 1.2, 1.2], { bevel: 0.05 });
  m.loft([[-0.96, -1.2], [0.96, -1.2], [0.96, 0.72], [-0.96, 0.72]], 1.04, [[-0.8, -1.05], [0.8, -1.05], [0.76, 0.2], [-0.76, 0.2]], 1.84, { bevel: 0.06 });
  // Ladefläche hinten
  m.box(1.8, 0.36, 0.72, { at: [0, 1.04, -1.52], bevel: 0.04 });
  m.use('stoff', '#5f5a40').box(1.5, 0.22, 0.56, { at: [0, 1.36, -1.52], bevel: 0.1 });
  // Panzerglas
  m.use('glas', GLASS);
  for (const s of SIDES) {
    m.box(0.66, 0.44, 0.04, { at: [s * 0.37, 1.19, 0.63], rot: [-0.577, 0, 0], bevel: 0.01 });
    m.box(0.04, 0.36, 0.56, { at: [s * 0.905, 1.3, 0.1], rot: [0, 0, s * 0.21], bevel: 0.01 }).box(0.04, 0.36, 0.5, { at: [s * 0.905, 1.3, -0.62], rot: [0, 0, s * 0.21], bevel: 0.01 });
  }
  for (const s of SIDES) {
    // Türen, Griffe, Spiegel, Kotflügel, Trittbrett
    m.use('lack', 'H', 0.95).box(0.05, 0.42, 0.74, { at: [s * 0.955, 0.84, 0.1], bevel: 0.02 }).box(0.05, 0.42, 0.66, { at: [s * 0.955, 0.84, -0.62], bevel: 0.02 });
    m.use('metall', DARK).box(0.03, 0.04, 0.14, { at: [s * 0.99, 1.14, -0.12], bevel: 0 }).box(0.03, 0.04, 0.14, { at: [s * 0.99, 1.14, -0.84], bevel: 0 });
    m.rod([s * 0.92, 1.3, 0.62], [s * 1.12, 1.42, 0.68], 0.015, 4).box(0.05, 0.2, 0.13, { at: [s * 1.13, 1.33, 0.68], bevel: 0.015 });
    m.use('lack', 'D');
    for (const z of [-1.18, 1.22]) m.box(0.42, 0.05, 0.86, { at: [s * 0.98, 1.08, z], bevel: 0.02 }).box(0.42, 0.05, 0.3, { at: [s * 0.98, 0.94, z - 0.52], rot: [-0.8, 0, 0], bevel: 0.02 });
    m.use('metall', STEEL).box(0.2, 0.05, 0.9, { at: [s * 0.98, 0.5, 0.0], bevel: 0.015 });
    lamp(m, s * 0.64, 0.82, 1.93);
    lamp(m, s * 0.72, 0.8, -1.9, true);
    // Kanister und Kisten
    m.use('lack', '#55543c').box(0.14, 0.36, 0.28, { at: [s * 1.0, 1.06, -1.62], bevel: 0.03 });
  }
  // Stoßstange mit Winde, Kühlergrill, Ersatzrad, Ansaugrohr, Antennen
  m.use('metall', DARK).box(1.9, 0.2, 0.16, { at: [0, 0.56, 1.98], bevel: 0.04 }).cylinder(0.08, 0.08, 0.4, 8, { at: [-0.2, 0.72, 2.0], rot: [0, 0, -Math.PI / 2] });
  for (let i = 0; i < 6; i++) m.box(0.9, 0.025, 0.03, { at: [0, 0.98 + i * 0.045, 1.86 - i * 0.012], bevel: 0 });
  m.use('gummi', RUBBER).cylinder(0.4, 0.4, 0.24, 16, { at: [0.3, 1.12, -1.88], rot: [-Math.PI / 2, 0, 0], bevel: 0.06 });
  m.use('lack', 'D').cylinder(0.22, 0.2, 0.05, 12, { at: [0.3, 1.12, -2.1], rot: [-Math.PI / 2, 0, 0] });
  m.use('metall', DARK).cylinder(0.05, 0.05, 0.95, 8, { at: [0.86, 1.05, 0.62] }).cylinder(0.08, 0.08, 0.14, 8, { at: [0.86, 1.96, 0.62] });
  m.rod([-0.84, 1.4, -1.2], [-0.92, 2.9, -1.4], 0.01, 4).cylinder(0.06, 0.06, 0.5, 8, { at: [0.6, 0.45, -1.7], rot: [-Math.PI / 2, 0, 0] });

  const turret = new Mesh();
  turret.use('metall', DARK).cylinder(0.46, 0.44, 0.07, 18, { at: [0, -0.02, 0] });
  turret.use('lack', 'H').box(0.62, 0.36, 0.06, { at: [-0.36, 0.1, 0.36], rot: [-0.2, 0.28, 0], bevel: 0.02 }).box(0.62, 0.36, 0.06, { at: [0.36, 0.1, 0.36], rot: [-0.2, -0.28, 0], bevel: 0.02 });
  for (const s of SIDES) turret.box(0.05, 0.3, 0.6, { at: [s * 0.52, 0.08, 0.02], bevel: 0.02 });
  turret.use('metall', DARK);
  for (const x of [-0.1, 0.1]) {
    turret.box(0.09, 0.13, 0.56, { at: [x, 0.17, 0.2], bevel: 0.02 }).cylinder(0.034, 0.03, 0.85, 8, { at: [x, 0.24, 0.48], rot: FORWARD, bevel: 0 }).cylinder(0.045, 0.045, 0.1, 8, { at: [x, 0.24, 1.28], rot: FORWARD, bevel: 0 });
  }
  turret.box(0.18, 0.2, 0.26, { at: [0.29, 0.12, 0.08], bevel: 0.02 }).box(0.3, 0.14, 0.1, { at: [0, 0.02, 0.2], bevel: 0.02 }).box(0.16, 0.06, 0.2, { at: [0, 0.32, 0.05], bevel: 0.015 });
  const at: P3 = [0, 1.85, -0.35];
  return {
    name: 'fuchs',
    parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: turret, at }, { name: 'gear', mesh: gear }],
    surface: vehicleSurface({
      place: { turret: at }, noBottom: ['hull'],
      soot: [{ part: 'turret', at: [0, 2.09, 1.03], radius: 0.4, strength: 0.7 }, { part: 'hull', at: [0.6, 0.45, -2.2], radius: 0.4, strength: 0.8 }],
      decals: [
        { part: 'hull', at: [0, 1.28, 1.2], normal: [0, 1, 0.15], up: [0, 0, -1], size: [1.3, 0.13], shape: 'streifen', color: 'team' },
        { part: 'hull', at: [0.955, 0.98, -0.62], normal: [1, 0, 0], up: [0, 1, 0], size: [0.26, 0.26], shape: 'raute', color: 'team' },
        { part: 'hull', at: [-0.955, 0.98, -0.62], normal: [-1, 0, 0], up: [0, 1, 0], size: [0.26, 0.26], shape: 'raute', color: 'team' },
        number('hull', 1, [0.955, 1.0, 0.15], '41'), number('hull', -1, [-0.955, 1.0, 0.15], '41'),
      ],
      seams: [
        { part: 'hull', normal: [1, 0, 0], offset: 0, min: [-0.1, 1.1, 0.6], max: [0.1, 1.5, 1.8] },
        { part: 'hull', normal: [0, 0, 1], offset: -0.3, min: [-0.8, 1.75, -1.1], max: [0.8, 1.95, 0.2] },
      ],
    }),
  };
}

/* ---------- Panzerhaubitze ---------- */

export function howitzer(): ModelSource {
  const { gear, path, length } = buildRunningGear();
  const m = new Mesh();
  m.use('gummi', '#0c0c0c');
  for (const s of SIDES) m.box(0.3, 0.62, 3.9, { at: [s * 1.27, 0.14, 0], bevel: 0 });
  m.use('lack', 'D').loft([[-0.92, -2], [0.92, -2], [0.92, 1.95], [-0.92, 1.95]], [0.62, 0.62, 0.5, 0.5], [[-0.95, -2.2], [0.95, -2.2], [0.95, 2.35], [-0.95, 2.35]], 0.86);
  m.use('lack', 'H').loft([[-1.62, -2.3], [1.62, -2.3], [1.62, 2.0], [1.2, 2.42], [-1.2, 2.42], [-1.62, 2.0]], [0.98, 0.98, 0.98, 0.86, 0.86, 0.98],
    [[-1.55, -2.25], [1.55, -2.25], [1.5, 1.2], [1.1, 1.45], [-1.1, 1.45], [-1.5, 1.2]], 1.32, { bevel: 0.05 });
  for (const s of SIDES) {
    for (let i = 0; i < 4; i++) m.use('gummi', '#2c2b27', i % 2 ? 0.92 : 1).box(0.05, 0.36, 1.0, { at: [s * 1.62, 0.72, -1.55 + i * 1.03], rot: [0, 0, s * 0.06], bevel: 0.015 });
    lamp(m, s * 1.1, 1.1, 2.12);
    lamp(m, s * 1.3, 1.08, -2.3, true);
    m.use('lack', 'D').box(0.66, 0.05, 0.5, { at: [s * 1.3, 1.0, 2.2], rot: [0.35, 0, 0], bevel: 0.02 });
    // Erdsporne am Heck
    m.use('metall', STEEL).box(0.7, 0.55, 0.09, { at: [s * 0.6, 0.62, -2.46], rot: [-0.22, 0, 0], bevel: 0.03 }).rod([s * 0.35, 1.0, -2.2], [s * 0.35, 0.9, -2.56], 0.06, 6).rod([s * 0.85, 1.0, -2.2], [s * 0.85, 0.9, -2.56], 0.06, 6);
    m.use('lack', 'H', 0.93).box(0.36, 0.22, 1.1, { at: [s * 1.36, 1.32, 0.75], bevel: 0.04 });
  }
  m.use('metall', DARK).box(1.0, 0.03, 0.8, { at: [-0.45, 1.33, 1.0], bevel: 0 });
  for (let i = 0; i < 6; i++) m.use('metall', STEEL).box(0.96, 0.035, 0.05, { at: [-0.45, 1.345, 0.7 + i * 0.12], rot: [0.5, 0, 0], bevel: 0 });
  m.use('lack', 'D').cylinder(0.27, 0.25, 0.07, 14, { at: [0.75, 1.32, 0.95] });
  m.use('metall', DARK).box(0.24, 0.08, 0.08, { at: [0.75, 1.34, 1.27], bevel: 0.02 }).cylinder(0.1, 0.1, 0.34, 10, { at: [0.95, 1.3, 0.55], rot: [0.3, 0, 0] });
  m.cylinder(1.15, 1.1, 0.06, 26, { at: [0, 1.31, -0.6], bevel: 0.01 });

  const at: P3 = [0, 1.36, -0.6];
  const turret = new Mesh();
  const base: P2[] = [[-1.4, -1.55], [1.4, -1.55], [1.4, 0.62], [0.8, 1.22], [-0.8, 1.22], [-1.4, 0.62]];
  const roof: P2[] = [[-1.12, -1.48], [1.12, -1.48], [1.12, 0.36], [0.62, 0.62], [-0.62, 0.62], [-1.12, 0.36]];
  turret.use('lack', 'H').loft(base, 0.04, roof, 1.32, { bevel: 0.07 });
  // Seitentüren, Staukästen, Leiter, Heckklappe
  for (const s of SIDES) {
    turret.use('lack', 'H', 0.94).box(0.06, 0.78, 0.66, { at: [s * 1.32, 0.3, -0.55], rot: [0, 0, s * 0.21], bevel: 0.025 });
    turret.use('metall', DARK).box(0.04, 0.05, 0.18, { at: [s * 1.33, 0.68, -0.4], bevel: 0 });
    turret.use('lack', 'D').box(0.26, 0.4, 0.8, { at: [s * 1.38, 0.12, 0.2], bevel: 0.04 });
    turret.use('metall', STEEL);
    for (let i = 0; i < 4; i++) turret.box(0.05, 0.03, 0.3, { at: [s * (1.36 - i * 0.055), 0.3 + i * 0.26, -1.2], bevel: 0 });
    for (let i = 0; i < 3; i++) turret.use('metall', DARK).cylinder(0.05, 0.055, 0.22, 7, { at: [s * (1.0 - i * 0.14), 0.98, 0.42 + i * 0.1], rot: [0.9, 0, -s * 0.5] });
  }
  turret.use('lack', 'D').box(1.5, 0.8, 0.1, { at: [0, 0.2, -1.58], bevel: 0.03 }).cylinder(0.32, 0.3, 0.13, 16, { at: [-0.55, 1.3, -0.35] }).cylinder(0.27, 0.25, 0.06, 14, { at: [0.55, 1.3, -0.5] });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    turret.use('glas', GLASS).box(0.13, 0.07, 0.04, { at: [-0.55 + Math.sin(a) * 0.29, 1.35, -0.35 + Math.cos(a) * 0.29], rot: [0, a, 0], bevel: 0 });
  }
  turret.use('metall', DARK).box(0.09, 0.12, 0.42, { at: [-0.55, 1.56, 0.0], bevel: 0.02 }).cylinder(0.022, 0.02, 0.5, 6, { at: [-0.55, 1.63, 0.2], rot: FORWARD }).rod([-0.55, 1.42, -0.05], [-0.55, 1.58, -0.02], 0.03);
  turret.box(0.3, 0.2, 0.3, { at: [0.6, 1.3, 0.12], bevel: 0.04 }).rod([1.0, 1.28, -1.3], [1.05, 2.9, -1.45], 0.012, 4).rod([-1.0, 1.28, -1.3], [-1.04, 2.5, -1.4], 0.012, 4);
  turret.use('stoff', '#5f5a40').tube([[0, 0, 0, 0.14, 0.14], [0, 1.3, 0, 0.14, 0.14]], 9, { at: [-0.65, 1.42, -1.25], rot: [0, 0, -Math.PI / 2] });
  // Rohrwiege
  turret.use('lack', 'D').box(0.8, 0.72, 0.5, { at: [0, 0.38, 0.86], bevel: 0.07 });

  const tilt = 0.42;
  const barrel = new Mesh();
  barrel.group({ at: [0, 0.78, 0.95], rot: [Math.PI / 2 - tilt, 0, 0] }, () => {
    barrel.use('lack', 'D').cylinder(0.3, 0.24, 0.42, 14, { at: [0, 0, 0] });
    barrel.use('lack', 'H').cylinder(0.17, 0.16, 1.5, 14, { at: [0, 0.35, 0] }).cylinder(0.215, 0.215, 0.5, 14, { at: [0, 1.75, 0] }).cylinder(0.135, 0.125, 1.35, 14, { at: [0, 2.2, 0] });
    for (const y of [1.0, 1.5, 2.9]) barrel.use('metall', STEEL).cylinder(0.19, 0.19, 0.05, 14, { at: [0, y, 0], bevel: 0.01 });
    // Rohrbremse über dem Rohr, Mündungsbremse vorn
    barrel.use('metall', STEEL).cylinder(0.07, 0.07, 1.0, 8, { at: [0.12, 0.3, -0.24] }).cylinder(0.07, 0.07, 1.0, 8, { at: [-0.12, 0.3, -0.24] });
    barrel.use('metall', DARK).cylinder(0.2, 0.2, 0.17, 12, { at: [0, 3.5, 0] }).cylinder(0.13, 0.13, 0.12, 10, { at: [0, 3.66, 0], bevel: 0 }).cylinder(0.2, 0.19, 0.17, 12, { at: [0, 3.77, 0] }).cylinder(0.09, 0.09, 0.01, 10, { at: [0, 3.94, 0], bevel: 0 });
  });
  return {
    name: 'haubitze',
    parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: turret, at }, { name: 'barrel', mesh: barrel, at }, { name: 'gear', mesh: gear, extras: { path, length } }],
    surface: vehicleSurface({
      dustHeight: 1.25, alone: ['barrel', 'gear'], place: { turret: at, barrel: at }, noBottom: ['hull'],
      soot: [{ part: 'barrel', at: [0, 3.75, 3.95], radius: 0.8, strength: 0.95 }, { part: 'hull', at: [0.95, 1.6, 0.65], radius: 0.45, strength: 0.8 }],
      decals: [
        { part: 'turret', at: [0, 2.68, -1.55], normal: [0, 1, 0], up: [0, 0, 1], size: [1.7, 0.17], shape: 'streifen', color: 'team' },
        { part: 'hull', at: [0.2, 1.2, 1.95], normal: [0, 0.9, 0.4], up: [0, 0.4, -0.9], size: [0.34, 0.34], shape: 'raute', color: 'team' },
        number('turret', 1, [1.3, 2.2, -0.62], '63'), number('turret', -1, [-1.3, 2.2, -0.62], '63'),
      ],
      seams: [{ part: 'turret', normal: [0, 0, 1], offset: -1.1, min: [-1.2, 2.5, -2], max: [1.2, 2.8, 0] }],
    }),
  };
}

/* ---------- Sammler ---------- */

export function harvester(): ModelSource {
  const m = new Mesh();
  const gear = new Mesh();
  for (const s of SIDES) for (const z of [-1.75, -0.45, 1.65]) wheel(gear, s, 1.22, 0.64, z, 0.64, 0.46);
  for (const z of [-1.75, -0.45, 1.65]) gear.use('metall', DARK).rod([-1.2, 0.64, z], [1.2, 0.64, z], 0.08, 6);

  m.use('metall', DARK).box(1.3, 0.34, 5.0, { at: [0, 0.62, 0], bevel: 0.04 });
  // Führerhaus
  m.use('lack', 'H').loft([[-1.15, 0.95], [1.15, 0.95], [1.15, 2.45], [-1.15, 2.45]], 1.0, [[-1.1, 1.0], [1.1, 1.0], [1.02, 2.05], [-1.02, 2.05]], 2.35, { bevel: 0.07 });
  m.use('lack', 'D').box(2.2, 0.09, 1.2, { at: [0, 2.34, 1.5], bevel: 0.03 });
  m.use('glas', GLASS).box(1.86, 0.56, 0.05, { at: [0, 1.62, 2.265], rot: [-0.29, 0, 0], bevel: 0.015 });
  for (const s of SIDES) {
    m.use('glas', GLASS).box(0.05, 0.5, 0.66, { at: [s * 1.1, 1.62, 1.55], rot: [0, 0, s * 0.05], bevel: 0.015 });
    m.use('lack', 'H', 0.95).box(0.05, 0.62, 0.8, { at: [s * 1.15, 1.04, 1.52], bevel: 0.02 });
    m.use('metall', DARK).box(0.03, 0.04, 0.16, { at: [s * 1.19, 1.5, 1.25], bevel: 0 }).rod([s * 1.1, 1.95, 2.05], [s * 1.42, 2.05, 2.15], 0.018, 4).box(0.06, 0.36, 0.2, { at: [s * 1.43, 1.78, 2.15], bevel: 0.02 });
    lamp(m, s * 0.82, 0.98, 2.5);
    lamp(m, s * 1.0, 1.05, -2.62, true);
    // Kotflügel, Tritte, Tanks, Auspuffrohre
    m.use('lack', 'D').box(0.54, 0.06, 1.35, { at: [s * 1.22, 1.32, 1.65], bevel: 0.02 }).box(0.54, 0.06, 2.75, { at: [s * 1.22, 1.34, -1.1], bevel: 0.02 });
    m.use('metall', STEEL).box(0.3, 0.05, 0.5, { at: [s * 1.2, 0.6, 0.72], bevel: 0.01 }).box(0.3, 0.05, 0.5, { at: [s * 1.2, 0.9, 0.72], bevel: 0.01 });
    m.use('metall', DARK).cylinder(0.24, 0.24, 0.85, 12, { at: [s * 0.98, 0.66, 0.18], rot: FORWARD });
    m.cylinder(0.085, 0.085, 1.65, 9, { at: [s * 1.0, 1.1, 0.85] }).cylinder(0.12, 0.12, 0.8, 9, { at: [s * 1.0, 1.4, 0.85] });
  }
  // Mulde mit Rippen
  const rim = 2.55;
  m.use('lack', 'H', 0.97);
  for (const s of SIDES) {
    m.box(0.11, 1.28, 3.3, { at: [s * 1.17, 1.28, -1.0], rot: [0, 0, -s * 0.13], bevel: 0.03 });
    for (let i = 0; i < 5; i++) m.use('lack', 'D').box(0.13, 1.26, 0.13, { at: [s * 1.27, 1.28, -2.45 + i * 0.72], rot: [0, 0, -s * 0.13], bevel: 0.02 });
    m.use('lack', 'H', 0.97).box(0.2, 0.1, 3.4, { at: [s * 1.35, rim - 0.05, -1.0], bevel: 0.03 });
  }
  m.box(2.5, 1.32, 0.1, { at: [0, 1.28, 0.68], bevel: 0.03 }).box(2.5, 1.2, 0.1, { at: [0, 1.28, -2.66], rot: [-0.1, 0, 0], bevel: 0.03 });
  m.use('metall', '#4a4038').box(2.3, 0.1, 3.3, { at: [0, 1.28, -1.0], bevel: 0 });
  // Schutzdach über dem Führerhaus, Hydraulik, Rundumleuchte
  m.use('lack', 'D').box(2.5, 0.08, 0.7, { at: [0, 2.6, 0.95], rot: [-0.08, 0, 0], bevel: 0.02 });
  m.use('metall', STEEL).rod([-0.4, 0.9, 0.4], [-0.4, 1.35, -0.6], 0.07, 7).rod([0.4, 0.9, 0.4], [0.4, 1.35, -0.6], 0.07, 7);
  for (const s of SIDES) m.use('licht', '#ff9a2a', 1, 0.8).cylinder(0.07, 0.06, 0.12, 8, { at: [s * 0.85, 2.43, 1.75] });
  m.set({ glow: 0 });
  // Räumschild mit Warnstreifen und Schneidkante
  m.use('lack', '#b8862a').box(2.7, 0.62, 0.1, { at: [0, 0.3, 2.86], rot: [0.12, 0, 0], bevel: 0.03 });
  m.use('metall', STEEL).box(2.72, 0.12, 0.14, { at: [0, 0.2, 2.86], bevel: 0.02 });
  for (const s of SIDES) m.use('metall', DARK).rod([s * 0.6, 0.72, 2.3], [s * 0.6, 0.55, 2.82], 0.07, 6);

  const cargo = new Mesh();
  const heap: [number, number, number, string][] = [
    [0, 0.0, 1.0, '#6a4a36'], [-0.45, 0.62, 0.62, '#8a4c2c'], [0.42, -0.55, 0.66, '#5e4334'], [0.3, 0.75, 0.5, '#3d7468'], [-0.5, -0.5, 0.6, '#7a4a30'], [0, -1.1, 0.5, '#3d7468'], [0.05, 1.15, 0.45, '#6a4a36'],
  ];
  heap.forEach(([x, z, r, color], i) => {
    cargo.use('erde', color).box(r * 1.5, r * 1.0, r * 1.5, { at: [x, -0.15, z], rot: [0.15 * (i % 3), i * 1.3, 0.1 * (i % 2)], top: [0.45, 0.5], bevel: r * 0.2 });
  });
  const at: P3 = [0, 1.75, -1.0];
  return {
    name: 'sammler',
    parts: [{ name: 'hull', mesh: m }, { name: 'cargo', mesh: cargo, at }, { name: 'gear', mesh: gear }],
    surface: vehicleSurface({
      dustHeight: 1.5, alone: ['gear', 'cargo'], place: { cargo: at }, noBottom: ['hull', 'cargo'],
      soot: [{ part: 'hull', at: [1.0, 2.75, 0.85], radius: 0.4, strength: 0.85 }, { part: 'hull', at: [-1.0, 2.75, 0.85], radius: 0.4, strength: 0.85 }],
      decals: [
        { part: 'hull', at: [0, 2.43, 1.35], normal: [0, 1, 0], up: [0, 0, 1], size: [1.9, 0.18], shape: 'streifen', color: 'team' },
        { part: 'hull', at: [1.2, 1.36, 1.55], normal: [1, 0, 0], up: [0, 1, 0], size: [0.34, 0.34], shape: 'raute', color: 'team' },
        { part: 'hull', at: [-1.2, 1.36, 1.55], normal: [-1, 0, 0], up: [0, 1, 0], size: [0.34, 0.34], shape: 'raute', color: 'team' },
        ...[-1.1, -0.66, -0.22, 0.22, 0.66, 1.1].map((x): Decal => ({ part: 'hull', at: [x, 0.62, 2.95], normal: [0, 0, 1], up: [0.6, 1, 0], size: [0.16, 0.9], shape: 'streifen', color: '#1c1b19' })),
      ],
    }),
  };
}

/* ---------- Kampfhubschrauber „Falke“ ---------- */

export function helicopter(): ModelSource {
  const m = new Mesh();
  // Rumpf als Schlauch entlang z: Ringe (0, Länge, Höhe, halbe Breite, halbe Höhe)
  const along = { rot: [Math.PI / 2, 0, 0] as const };
  const hull = (rings: [number, number, number, number][], segments: number, boxy: number): Mesh =>
    m.tube(rings.map(([z, y, rx, ry]) => [0, z, -y, rx, ry]), segments, { ...along, boxy });
  m.use('lack', 'H');
  hull([[-4.55, 0.72, 0.09, 0.12], [-3.6, 0.68, 0.14, 0.18], [-2.4, 0.62, 0.22, 0.27], [-1.5, 0.52, 0.42, 0.46], [-0.7, 0.45, 0.58, 0.6], [0.5, 0.42, 0.58, 0.6], [1.3, 0.34, 0.5, 0.52], [2.1, 0.2, 0.36, 0.38], [2.65, 0.08, 0.2, 0.22], [2.85, 0.05, 0.08, 0.1]], 14, 2.6);
  // Triebwerke und Getriebebuckel
  hull([[-1.2, 1.05, 0.2, 0.12], [-0.9, 1.08, 0.36, 0.24], [0.2, 1.08, 0.36, 0.26], [0.75, 1.02, 0.18, 0.12]], 12, 3);
  for (const s of SIDES) {
    m.use('lack', 'D').tube([[s * 0.5, -1.2, -0.98, 0.16, 0.18], [s * 0.5, -0.9, -0.98, 0.21, 0.23], [s * 0.5, 0.2, -0.98, 0.21, 0.23], [s * 0.5, 0.45, -0.98, 0.17, 0.19]], 12, along);
    m.use('metall', DARK).cylinder(0.14, 0.14, 0.05, 12, { at: [s * 0.5, 0.98, 0.43], ...along, bevel: 0 });
    m.use('metall', '#3b3531').cylinder(0.15, 0.13, 0.3, 10, { at: [s * 0.58, 1.02, -1.2], rot: [-Math.PI / 2, 0, s * 0.3] });
  }
  // Kanzel für zwei hintereinander
  m.use('glas', GLASS).tube([[0, 0.35, -0.86, 0.3, 0.2], [0, 0.75, -0.86, 0.4, 0.34], [0, 1.25, -0.7, 0.37, 0.34], [0, 1.8, -0.47, 0.28, 0.27], [0, 2.2, -0.26, 0.14, 0.13]], 10, { ...along, boxy: 2.8 });
  m.use('lack', 'D');
  for (const [z, y] of [[0.78, 1.2], [1.3, 1.03]] as const) m.box(0.74, 0.03, 0.06, { at: [0, y, z], rot: [0.3, 0, 0], bevel: 0 });
  m.box(0.045, 0.03, 1.7, { at: [0, 1.0, 1.3], rot: [0.42, 0, 0], bevel: 0 });
  // Stummelflügel mit Raketenbehältern
  for (const s of SIDES) {
    m.use('lack', 'H').box(1.35, 0.1, 0.66, { at: [s * 1.1, 0.42, -0.1], rot: [0, 0, -s * 0.09], top: [0.98, 0.8], bevel: 0.03 });
    m.use('lack', 'D').cylinder(0.2, 0.2, 1.15, 12, { at: [s * 1.42, 0.14, -0.7], ...along }).box(0.07, 0.2, 0.4, { at: [s * 1.42, 0.24, -0.1], bevel: 0.015 });
    m.use('metall', DARK).cylinder(0.17, 0.17, 0.02, 12, { at: [s * 1.42, 0.14, 0.45], ...along, bevel: 0 });
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      m.use('metall', '#0f0f0f').cylinder(0.038, 0.038, 0.012, 6, { at: [s * 1.42 + Math.sin(a) * 0.105, 0.14 + Math.cos(a) * 0.105, 0.465], ...along, bevel: 0 });
    }
    // Lenkflugkörper innen
    for (const x of [0.88, 1.06]) {
      m.use('lack', '#6a6c5a').cylinder(0.055, 0.055, 0.95, 8, { at: [s * x, 0.2, -0.55], ...along }).cylinder(0.055, 0.015, 0.14, 8, { at: [s * x, 0.2, 0.4], ...along, bevel: 0 });
    }
    // Fahrwerk
    m.use('metall', DARK).rod([s * 0.45, 0.1, 0.35], [s * 0.8, -0.42, 0.5], 0.045, 6);
    m.use('gummi', RUBBER).cylinder(0.2, 0.2, 0.14, 12, { at: [s * 0.76, -0.46, 0.5], rot: [0, 0, -s * Math.PI / 2] });
    // Höhenleitwerk, Lampen
    m.use('lack', 'H').box(0.85, 0.05, 0.36, { at: [s * 0.5, 0.75, -3.75], bevel: 0.015 });
    m.use('licht', s > 0 ? '#42e07a' : '#ff4030', 1, 0.9).box(0.06, 0.05, 0.08, { at: [s * 1.78, 0.42, -0.1], bevel: 0 });
    m.set({ glow: 0 });
  }
  // Seitenleitwerk mit Heckrotor
  m.use('lack', 'H').box(0.1, 1.25, 0.72, { at: [0, 0.68, -4.35], top: [0.8, 0.6], shift: [0, -0.35], bevel: 0.03 }).box(0.08, 0.4, 0.4, { at: [0, 0.28, -4.2], top: [1, 1.3], bevel: 0.02 });
  m.use('metall', DARK).cylinder(0.07, 0.07, 0.24, 8, { at: [0.02, 1.55, -4.62], rot: [0, 0, -Math.PI / 2] });
  for (let k = 0; k < 4; k++) m.box(0.03, 0.85, 0.12, { at: [0.24, 1.55, -4.62], rot: [(k * Math.PI) / 2, 0, 0], bevel: 0 });
  m.use('gummi', RUBBER).cylinder(0.12, 0.12, 0.08, 10, { at: [-0.04, 0.1, -3.9], rot: [0, 0, -Math.PI / 2] });
  // Kinnkanone und Sensorkugel
  m.use('metall', DARK).cylinder(0.17, 0.17, 0.16, 10, { at: [0, -0.28, 1.35] }).box(0.13, 0.13, 0.4, { at: [0, -0.34, 1.45], bevel: 0.02 }).cylinder(0.035, 0.03, 0.75, 7, { at: [0, -0.27, 1.6], ...along, bevel: 0 });
  m.use('lack', 'D').lathe([[0, -0.17], [0.13, -0.1], [0.17, 0], [0.13, 0.1], [0, 0.17]], 12, { at: [0, -0.02, 2.72] });
  m.use('glas', '#27424d').cylinder(0.075, 0.075, 0.02, 10, { at: [0.03, -0.02, 2.88], ...along, bevel: 0 });
  m.use('metall', STEEL).cylinder(0.1, 0.13, 0.35, 10, { at: [0, 1.25, 0] });

  const rotor = new Mesh();
  rotor.use('metall', STEEL).cylinder(0.2, 0.17, 0.14, 12, { at: [0, 0.02, 0] }).cylinder(0.09, 0.06, 0.1, 10, { at: [0, 0.15, 0] });
  for (let k = 0; k < 4; k++) {
    rotor.group({ rot: [0, (k * Math.PI) / 2, 0] }, () => {
      rotor.use('metall', STEEL).box(0.12, 0.07, 0.55, { at: [0, 0.05, 0.42], bevel: 0.015 });
      rotor.use('metall', '#2a2b2b').box(0.27, 0.035, 2.95, { at: [0, 0.07, 2.1], rot: [0.015, 0, 0.07], bevel: 0 });
      rotor.use('lack', '#b8a050').box(0.275, 0.04, 0.16, { at: [0, 0.065, 3.45], rot: [0.015, 0, 0.07], bevel: 0 });
    });
  }
  const at: P3 = [0, 1.5, 0];
  return {
    name: 'falke',
    parts: [{ name: 'hull', mesh: m }, { name: 'rotor', mesh: rotor, at }],
    surface: vehicleSurface({
      dustHeight: 0.05, dustAmount: 0.35, place: { rotor: at }, alone: ['rotor'],
      soot: [{ part: 'hull', at: [0.62, 1.05, -1.7], radius: 0.95, strength: 0.75 }, { part: 'hull', at: [-0.62, 1.05, -1.7], radius: 0.95, strength: 0.75 }, { part: 'hull', at: [0, -0.27, 2.3], radius: 0.4, strength: 0.6 }],
      decals: [
        { part: 'hull', at: [0, 0.9, -2.75], normal: [0, 1, 0], up: [0, 0, 1], size: [1, 0.24], shape: 'streifen', color: 'team' },
        { part: 'hull', at: [0.25, 0.65, -2.75], normal: [1, 0, 0], up: [0, 1, 0], size: [0.24, 1], shape: 'streifen', color: 'team' },
        { part: 'hull', at: [-0.25, 0.65, -2.75], normal: [-1, 0, 0], up: [0, 1, 0], size: [0.24, 1], shape: 'streifen', color: 'team' },
        number('hull', 1, [0.55, 0.42, -0.95], '08'), number('hull', -1, [-0.55, 0.42, -0.95], '08'),
      ],
      seams: [-0.55, 0.3, -1.9].map((z) => ({ part: 'hull', normal: [0, 0, 1] as P3, offset: z, min: [-0.7, -0.3, -3] as P3, max: [0.7, 1.0, 1] as P3 })),
    }),
  };
}

/* ---------- Kampfjet für den Luftschlag ---------- */

export function jet(): ModelSource {
  const m = new Mesh();
  const along = { rot: [Math.PI / 2, 0, 0] as const };
  const body = (rings: [number, number, number, number, number][], boxy: number): Mesh =>
    m.tube(rings.map(([x, z, y, rx, ry]) => [x, z, -y, rx, ry]), 12, { ...along, boxy });
  m.use('lack', 'H');
  body([[0, -3.1, 0.1, 0.5, 0.3], [0, -1.5, 0.12, 0.62, 0.36], [0, 0.4, 0.12, 0.55, 0.38], [0, 1.6, 0.12, 0.36, 0.34], [0, 2.7, 0.05, 0.2, 0.2], [0, 3.6, -0.02, 0.05, 0.05]], 3);
  m.use('glas', GLASS);
  body([[0, 0.7, 0.36, 0.1, 0.08], [0, 1.1, 0.44, 0.22, 0.18], [0, 1.6, 0.4, 0.21, 0.17], [0, 2.15, 0.26, 0.08, 0.06]], 2);
  for (const s of SIDES) {
    // Lufteinläufe, Tragflächen, Leitwerke, Triebwerke, Bomben
    m.use('lack', 'D').box(0.36, 0.5, 1.9, { at: [s * 0.62, -0.22, 0.1], top: [0.9, 0.92], bevel: 0.05 });
    m.use('metall', '#0d0e0f').box(0.28, 0.36, 0.03, { at: [s * 0.62, -0.15, 1.05], bevel: 0 });
    m.use('lack', 'H').loft([[s * 0.5, -1.9], [s * 0.5, 0.9], [s * 3.3, -1.1], [s * 3.3, -1.75]], 0.02, [[s * 0.5, -1.85], [s * 0.5, 0.8], [s * 3.25, -1.15], [s * 3.25, -1.72]], 0.12, { bevel: 0.02 });
    m.loft([[s * 0.45, -3.4], [s * 0.45, -2.3], [s * 1.75, -3.1], [s * 1.75, -3.55]], 0.04, [[s * 0.45, -3.38], [s * 0.45, -2.35], [s * 1.72, -3.12], [s * 1.72, -3.52]], 0.1, { bevel: 0.01 });
    m.box(0.07, 1.25, 1.0, { at: [s * 0.55, 0.32, -2.6], rot: [0, 0, -s * 0.22], top: [0.8, 0.5], shift: [0, -0.45], bevel: 0.02 });
    m.use('metall', '#3a3532').cylinder(0.27, 0.22, 0.6, 14, { at: [s * 0.27, 0.1, -2.95], rot: [-Math.PI / 2, 0, 0] });
    m.use('licht', '#ff9a4a', 1, 1.6).cylinder(0.18, 0.18, 0.02, 12, { at: [s * 0.27, 0.1, -3.55], rot: [-Math.PI / 2, 0, 0], bevel: 0 }).set({ glow: 0 });
    for (const x of [1.4, 2.2]) m.use('lack', '#55573f').cylinder(0.1, 0.1, 0.9, 9, { at: [s * x, -0.1, -1.2], ...along }).cylinder(0.1, 0.02, 0.25, 9, { at: [s * x, -0.1, -0.3], ...along, bevel: 0 });
    m.use('lack', '#6a6c5a').cylinder(0.05, 0.05, 1.2, 7, { at: [s * 3.32, 0.07, -1.9], ...along });
  }
  return {
    name: 'jet', parts: [{ name: 'hull', mesh: m }],
    surface: vehicleSurface({
      resolution: 512, dustHeight: -9, dustAmount: 0.1,
      soot: [{ part: 'hull', at: [0.27, 0.1, -3.5], radius: 0.7, strength: 0.7 }, { part: 'hull', at: [-0.27, 0.1, -3.5], radius: 0.7, strength: 0.7 }],
      decals: ([1, -1] as const).map((s): Decal => ({ part: 'hull', at: [s * 2.3, 0.12, -1.0], normal: [0, 1, 0], up: [0, 0, 1], size: [0.22, 2.2], shape: 'streifen', color: 'team' })),
    }),
  };
}

/* ---------- Bulldozer ---------- */

export function bulldozer(): ModelSource {
  const { gear, path, length } = buildRunningGear();
  const m = new Mesh();
  m.use('gummi', '#0c0c0c');
  for (const s of SIDES) m.box(0.3, 0.62, 3.9, { at: [s * 1.27, 0.14, 0], bevel: 0 });
  m.use('lack', 'D').box(1.9, 0.6, 4.2, { at: [0, 0.4, 0], bevel: 0.06 });
  // Motorhaube mit Lamellen, Kühlergitter, Auspuff
  m.use('lack', 'H').loft([[-0.78, 0.1], [0.78, 0.1], [0.72, 2.3], [-0.72, 2.3]], 0.95, [[-0.7, 0.12], [0.7, 0.12], [0.62, 2.22], [-0.62, 2.22]], [2.0, 2.0, 1.78, 1.78], { bevel: 0.07 });
  for (const s of SIDES) {
    for (let i = 0; i < 6; i++) m.use('metall', DARK).box(0.03, 0.42, 0.1, { at: [s * 0.765, 1.2, 0.5 + i * 0.24], rot: [0, 0, s * 0.09], bevel: 0 });
    m.use('lack', 'H', 0.95).box(0.72, 0.1, 4.3, { at: [s * 1.27, 1.02, -0.05], bevel: 0.03 });
    m.use('lack', 'D').box(0.5, 0.34, 1.0, { at: [s * 1.3, 1.12, -1.35], bevel: 0.05 }).box(0.46, 0.26, 0.7, { at: [s * 1.3, 1.12, 0.9], bevel: 0.04 });
    m.use('metall', STEEL);
    for (let i = 0; i < 3; i++) m.box(0.08, 0.04, 0.34, { at: [s * 1.66, 0.55 + i * 0.22, -0.3], bevel: 0 });
    lamp(m, s * 0.55, 2.62, 0.02);
    lamp(m, s * 1.35, 1.25, -2.12, true);
    // Hydraulik der Schaufel
    m.use('metall', DARK).rod([s * 0.62, 1.7, 1.9], [s * 0.62, 1.45, 2.35], 0.09, 8);
  }
  for (let i = 0; i < 8; i++) m.use('metall', DARK).box(1.1, 0.035, 0.04, { at: [0, 1.05 + i * 0.085, 2.3 - i * 0.01], bevel: 0 });
  m.use('metall', RUST_PIPE).cylinder(0.08, 0.08, 0.95, 10, { at: [0.42, 1.85, 1.2] }).cylinder(0.12, 0.12, 0.42, 10, { at: [0.42, 2.05, 1.2] });
  m.cylinder(0.1, 0.1, 0.35, 9, { at: [-0.4, 1.88, 1.35] }).cylinder(0.15, 0.15, 0.12, 10, { at: [-0.4, 2.2, 1.35] });
  // Gepanzerte Kabine mit Gittern
  m.use('lack', 'H').loft([[-0.95, -1.35], [0.95, -1.35], [0.95, 0.12], [-0.95, 0.12]], 1.05, [[-0.88, -1.28], [0.88, -1.28], [0.86, 0.0], [-0.86, 0.0]], 2.62, { bevel: 0.07 });
  m.use('lack', 'D').box(2.0, 0.1, 1.6, { at: [0, 2.6, -0.64], bevel: 0.03 });
  m.use('glas', GLASS).box(1.42, 0.68, 0.05, { at: [0, 1.76, 0.065], rot: [-0.07, 0, 0], bevel: 0.015 }).box(1.3, 0.55, 0.05, { at: [0, 1.85, -1.31], bevel: 0.015 });
  for (const s of SIDES) {
    m.use('glas', GLASS).box(0.05, 0.68, 0.9, { at: [s * 0.905, 1.76, -0.62], rot: [0, 0, s * 0.045], bevel: 0.015 });
    m.use('metall', DARK);
    for (let i = 0; i < 4; i++) m.rod([s * 0.95, 1.72, -1.0 + i * 0.26], [s * 0.92, 2.48, -1.0 + i * 0.26], 0.014, 4);
    m.box(0.04, 0.05, 0.16, { at: [s * 0.97, 1.5, -0.2], bevel: 0 });
  }
  for (let i = 0; i < 6; i++) m.rod([-0.6 + i * 0.24, 1.74, 0.13], [-0.6 + i * 0.24, 2.48, 0.07], 0.014, 4);
  m.use('licht', '#ff9a2a', 1, 0.9).cylinder(0.09, 0.08, 0.15, 10, { at: [-0.6, 2.7, -1.1] }).set({ glow: 0 });
  // Aufreißer am Heck
  m.use('metall', STEEL).box(1.5, 0.3, 0.35, { at: [0, 0.72, -2.25], bevel: 0.05 });
  for (const x of [-0.5, 0, 0.5]) m.box(0.13, 0.95, 0.2, { at: [x, 0.12, -2.48], top: [1, 1.2], shift: [0, 0.12], bevel: 0.03 });

  // Schaufel: gewölbtes Schild, das sich heben lässt. Drehpunkt an den Ketten.
  const at: P3 = [0, 0.62, 0.6];
  const blade = new Mesh();
  const curve: [number, number, number][] = [[-0.5, 2.02, 0.35], [-0.18, 1.86, 0.1], [0.16, 1.82, -0.12], [0.48, 1.92, -0.38]];
  for (const [y, z, tilt] of curve) blade.use('metall', '#6b6862').box(3.5, 0.47, 0.1, { at: [0, y - 0.04, z], rot: [tilt, 0, 0], bevel: 0.02 });
  blade.use('metall', '#8a8780').box(3.56, 0.16, 0.12, { at: [0, -0.6, 2.12], rot: [0.5, 0, 0], bevel: 0.02 });
  for (const s of SIDES) {
    blade.use('metall', '#5d5a54').box(0.09, 1.35, 0.5, { at: [s * 1.76, -0.52, 1.95], bevel: 0.03 });
    blade.use('lack', 'D').box(0.2, 0.26, 2.1, { at: [s * 1.62, -0.28, 0.85], bevel: 0.04 });
    blade.use('metall', DARK).rod([s * 0.62, 0.55, 1.62], [s * 0.62, 0.3, 1.8], 0.055, 7);
    for (const x of [0.5, 1.1]) blade.use('metall', '#5d5a54').box(0.09, 1.1, 0.16, { at: [s * x, -0.4, 1.74], bevel: 0.02 });
  }
  for (let i = 0; i < 8; i++) blade.use('lack', i % 2 ? '#26282a' : '#b98d2e').box(0.44, 0.12, 0.03, { at: [-1.54 + i * 0.44, 0.7, 1.94], rot: [-0.38, 0, 0], bevel: 0 });
  return {
    name: 'bulldozer',
    parts: [{ name: 'hull', mesh: m }, { name: 'blade', mesh: blade, at }, { name: 'gear', mesh: gear, extras: { path, length } }],
    surface: vehicleSurface({
      dustHeight: 1.5, dustAmount: 1, alone: ['blade', 'gear'], place: { blade: at }, noBottom: ['hull'],
      soot: [{ part: 'hull', at: [0.42, 2.85, 1.2], radius: 0.5, strength: 0.9 }],
      decals: [
        { part: 'hull', at: [0, 2.7, -0.4], normal: [0, 1, 0], up: [0, 0, 1], size: [1.6, 0.18], shape: 'streifen', color: 'team' },
        number('hull', 1, [0.95, 1.38, -0.75], '08'), number('hull', -1, [-0.95, 1.38, -0.75], '08'),
      ],
      seams: [{ part: 'hull', normal: [0, 0, 1], offset: 1.2, min: [-0.8, 1.6, 0.1], max: [0.8, 2.1, 2.2] }],
    }),
  };
}
