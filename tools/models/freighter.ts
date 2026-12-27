/** Schnelles Transportflugzeug: Schulterflügel, vier Propellertriebwerke, hohes T-Leitwerk und offene Heckrampe für die Fallschirmjäger. */
import { DARK, FORWARD, GLASS, STEEL } from './armour.ts';
import type { Part } from './glb.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import type { Decal } from './surface.ts';
import { vehicleSurface } from './vehicles.ts';

const { PI } = Math;
const SIDES = [-1, 1] as const;
const along = { rot: FORWARD };
const PAINT = '#7c8784';
const BELLY = '#98a29e';

export function freighter(): ModelSource {
  const m = new Mesh();
  // Runder Laderaum, stumpfe Nase, hochgezogenes Heck
  m.use('lack', PAINT).tube([[0, -5.6, -1.15, 0.12, 0.18], [0, -4.4, -0.95, 0.42, 0.42], [0, -3.0, -0.6, 0.78, 0.72], [0, -1.8, -0.38, 0.95, 0.92], [0, 2.2, -0.34, 0.95, 0.95], [0, 3.2, -0.3, 0.84, 0.84], [0, 4.0, -0.18, 0.56, 0.56], [0, 4.5, -0.08, 0.16, 0.16]], 22, { ...along, boxy: 2.3 });
  m.use('lack', '#3a4240').lathe([[0.2, 0], [0.15, 0.14], [0, 0.22]], 14, { at: [0, 0.07, 4.42], ...along });
  // Kanzel mit vielen Scheiben
  m.use('glas', GLASS).tube([[0, 2.95, -1.0, 0.62, 0.16], [0, 3.35, -0.86, 0.62, 0.24], [0, 3.85, -0.52, 0.42, 0.24]], 14, { ...along, boxy: 3 });
  for (const x of [-0.42, -0.14, 0.14, 0.42]) m.use('lack', PAINT).rod([x, 1.2, 3.1], [x * 0.8, 0.72, 3.86], 0.028, 5);
  // Rampe unten, dunkler Laderaum dahinter
  m.use('metall', '#0c0e0e').box(1.15, 0.72, 0.08, { at: [0, 0.02, -3.02], rot: [0.5, 0, 0], bevel: 0 });
  m.use('metall', '#5a615e').box(1.2, 0.07, 1.5, { at: [0, -0.5, -3.1], rot: [0.36, 0, 0], bevel: 0.02 });
  for (let i = 0; i < 5; i++) m.use('metall', STEEL).box(1.1, 0.03, 0.05, { at: [0, -0.4 - i * 0.09 + 0.02, -2.72 - i * 0.24], rot: [0.36, 0, 0], bevel: 0 });
  m.use('licht', '#ff4a30', 1, 1).box(0.1, 0.1, 0.05, { at: [0.62, 0.5, -3.0], bevel: 0 }).use('licht', '#46e07a', 1, 1).box(0.1, 0.1, 0.05, { at: [-0.62, 0.5, -3.0], bevel: 0 }).set({ glow: 0 });
  const wing = (s: number, plan: P2[], y0: number, y1: number, h: number): void => {
    const far = Math.max(...plan.map(([x]) => x));
    const ring = (s > 0 ? plan : [...plan].reverse()).map(([x, z]): P2 => [x * s, z]);
    const y = ring.map(([x]) => y0 + (Math.abs(x) / far) * (y1 - y0));
    m.loft(ring, y, ring, y.map((v, i) => v + h * (1 - 0.6 * (Math.abs(ring[i]![0]) / far))), { bevel: 0.015 });
  };
  const engines: P3[] = [];
  for (const s of SIDES) {
    m.use('lack', PAINT);
    wing(s, [[0, -0.75], [0, 1.05], [5.2, 0.55], [5.2, -0.2]], 1.16, 1.3, 0.17);
    m.use('lack', '#5e6966').box(2.1, 0.07, 0.34, { at: [s * 3.9, 1.24, -0.32], rot: [0, s * 0.11, s * 0.025], bevel: 0.01 }).box(1.9, 0.07, 0.42, { at: [s * 1.7, 1.18, -0.68], rot: [0, s * 0.11, s * 0.025], bevel: 0.01 });
    for (const x of [1.75, 3.4]) {
      m.use('lack', PAINT, 0.95).tube([[s * x, -0.55, -1.12, 0.1, 0.12], [s * x, 0.1, -1.06, 0.27, 0.3], [s * x, 1.35, -1.02, 0.27, 0.3], [s * x, 1.65, -1.02, 0.2, 0.22]], 16, along);
      m.use('metall', '#101213').box(0.2, 0.12, 0.05, { at: [s * x, 0.72, 1.6], bevel: 0 });
      m.use('metall', '#4d4038').cylinder(0.075, 0.06, 0.32, 10, { at: [s * (x + 0.2), 0.96, -0.1], rot: [-PI / 2, 0, s * 0.3] });
      engines.push([s * x, 1.02, 1.72]);
    }
    // Fahrwerksgondeln, Fenster, Höhenleitwerk oben auf der Flosse
    m.use('lack', PAINT, 0.96).tube([[s * 0.98, -1.5, 0.3, 0.12, 0.14], [s * 1.02, -0.9, 0.32, 0.28, 0.32], [s * 1.02, 0.7, 0.32, 0.28, 0.32], [s * 0.98, 1.3, 0.3, 0.1, 0.12]], 14, along);
    for (const z of [-1.2, -0.4, 1.7, 2.4]) m.use('glas', GLASS).cylinder(0.1, 0.1, 0.04, 12, { at: [s * 0.93, 0.62, z], rot: [0, 0, (-s * PI) / 2], bevel: 0 });
    m.use('lack', BELLY).box(0.05, 0.86, 0.6, { at: [s * 0.95, 0.0, 2.55], bevel: 0.02 });
    m.use('lack', PAINT);
    const tail: P2[] = [[0, -5.75], [0, -4.75], [1.95, -5.35], [1.95, -5.85]];
    wing(s, tail, 2.95, 2.95, 0.1);
    m.use('licht', s > 0 ? '#42e07a' : '#ff4030', 1, 1).box(0.08, 0.07, 0.14, { at: [s * 5.2, 1.36, 0.2], bevel: 0 }).set({ glow: 0 });
  }
  m.use('lack', PAINT).box(0.14, 1.95, 1.75, { at: [0, 1.05, -4.85], top: [0.75, 0.58], shift: [0, -0.4], bevel: 0.03 });
  m.use('lack', '#5e6966').box(0.15, 1.6, 0.34, { at: [0, 1.2, -5.55], rot: [-0.13, 0, 0], bevel: 0.01 });
  m.use('metall', DARK).rod([0, 1.28, 1.6], [0, 1.6, 1.4], 0.025, 5).box(0.05, 0.22, 0.3, { at: [0, 1.24, 0.0], top: [1, 0.5], bevel: 0 });
  const parts: Part[] = [{ name: 'hull', mesh: m }];
  const place: Record<string, P3> = {};
  engines.forEach((at, i) => {
    const r = new Mesh();
    r.use('metall', '#33383a').lathe([[0.15, 0], [0.12, 0.14], [0, 0.26]], 14, along);
    for (let b = 0; b < 6; b++) r.group({ rot: [0, 0, (b * PI) / 3] }, () => {
      r.use('metall', '#25282a').box(0.15, 0.82, 0.035, { at: [0, 0.06, 0.08], rot: [0, 0.4, 0], top: [0.75, 1], bevel: 0 }).use('lack', '#d9b23a').box(0.115, 0.09, 0.04, { at: [0, 0.8, 0.08], rot: [0, 0.4, 0], bevel: 0 });
    });
    const name = i ? `rotor${i + 1}` : 'rotor';
    parts.push({ name, mesh: r, at });
    place[name] = at;
  });
  return {
    name: 'frachter', parts,
    surface: vehicleSurface({
      resolution: 768, dustHeight: -9, dustAmount: 0.08, place, alone: Object.keys(place),
      soot: engines.map(([x, y]) => ({ part: 'hull', at: [x, y + 0.15, -0.5] as P3, radius: 0.6, strength: 0.6 })),
      decals: [
        ...SIDES.map((s): Decal => ({ part: 'hull', at: [s * 4.55, 1.44, 0.15], normal: [0, 1, 0], up: [0, 0, 1], size: [0.4, 0.75], shape: 'streifen', color: 'team' })),
        ...SIDES.map((s): Decal => ({ part: 'hull', at: [s * 0.08, 2.4, -5.1], normal: [s, 0, 0], up: [0, 1, 0], size: [0.9, 0.34], shape: 'streifen', color: 'team' })),
        ...SIDES.map((s): Decal => ({ part: 'hull', at: [s * 0.95, 0.75, -2.0], normal: [s, 0, 0], up: [0, 1, 0], size: [0.26, 0.9], shape: 'streifen', color: 'team' })),
      ],
      seams: [-2, -0.8, 0.6, 2.0].map((z) => ({ part: 'hull', normal: [0, 0, 1] as P3, offset: z, min: [-1.1, -0.7, -4] as P3, max: [1.1, 1.4, 4] as P3 })),
    }),
  };
}
