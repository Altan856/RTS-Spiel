/**
 * Schiffe und Häfen aller Länder. Die Wasserlinie liegt bei y = 0, der Bug zeigt nach +z.
 * USA: kantig und glatt gegen Radar. China: helles Grau, runde Kuppeln, roter Unterwasseranstrich. Syndikat: graues Oliv, viele Aufbauten.
 * GRF: umgebaute Kutter und Frachter mit Rost, Sandsäcken und aufgeschweißten Werfern.
 */
import { DECK } from '../../src/data/airfield.ts';
import { DARK, FORWARD, GLASS, STEEL } from './armour.ts';
import { barrel, cooler, crate, flag, floodlight, sandbags } from './buildings.ts';
import type { Part } from './glb.ts';
import type { Style } from './late.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import { staged } from './staging.ts';
import type { Decal, SurfaceSpec } from './surface.ts';
import { vehicleSurface } from './vehicles.ts';

const SIDES = [-1, 1] as const;

interface Paint {
  hull: string;
  deck: string;
  house: string;
  /** Unterwasseranstrich. */
  boot: string;
  accent: string;
}
const PAINTS: Record<string, Paint> = {
  '': { hull: '#6f7268', deck: '#4d4f48', house: '#7f8276', boot: '#4a2a22', accent: '#b98d2e' },
  usa: { hull: '#7e878d', deck: '#4a5054', house: '#929ba1', boot: '#5a2a22', accent: '#7fdcff' },
  china: { hull: '#a3abad', deck: '#6a4438', house: '#b9c0c0', boot: '#8c2a20', accent: '#8c2a20' },
  grf: { hull: '#5f6f74', deck: '#7d6244', house: '#a99a72', boot: '#7a3a26', accent: '#93432c' },
};

const nameOf = (s: Style, type: string): string => (s.look ? `${s.look}-${type}` : type);

/** Rumpf aus Querschnitten: scharfer Bug, breites Mittelschiff, flaches Heck. `l`: halbe Länge, `w`: halbe Breite, `d`: Freibord. */
function hull(m: Mesh, p: Paint, l: number, w: number, d: number, o: { sheer?: number; stern?: number; flare?: number } = {}): void {
  const { sheer = 0.5, stern = 0.82, flare = 1 } = o;
  const N = 16;
  const at = (t: number): { z: number; half: number; top: number } => {
    const z = -l + t * 2 * l;
    const bow = Math.max(0, (t - 0.52) / 0.48);
    const aft = Math.max(0, (0.2 - t) / 0.2);
    return { z, half: Math.max(0.03, w * (1 - bow ** 2.1) * (1 - aft * (1 - stern))), top: d + sheer * bow ** 2 };
  };
  for (let i = 0; i < N; i++) {
    const [a, b] = [at(i / N), at((i + 1) / N)];
    const ring = (half0: number, half1: number): P2[] => [[-half0, a.z], [half0, a.z], [half1, b.z], [-half1, b.z]];
    const under = 0.8 / Math.max(1, flare);
    // Unter Wasser, Wasserpass, Bordwand
    m.use('lack', p.boot).loft(ring(a.half * under * 0.8, b.half * under * 0.8), -0.75, ring(a.half * under, b.half * under), 0.05, { bevel: 0 });
    m.use('lack', '#1f2222').loft(ring(a.half * under, b.half * under), 0.05, ring(a.half * under * 1.02, b.half * under * 1.02), 0.16, { bevel: 0 });
    m.use('lack', p.hull, i % 2 ? 0.98 : 1.01).loft(ring(a.half * under * 1.02, b.half * under * 1.02), 0.16, ring(a.half, b.half), [a.top, a.top, b.top, b.top], { bevel: 0 });
    m.use('lack', p.deck, i % 3 ? 1 : 0.94).loft(ring(a.half * 0.97, b.half * 0.97), [a.top - 0.02, a.top - 0.02, b.top - 0.02, b.top - 0.02], ring(a.half * 0.96, b.half * 0.96), [a.top + 0.02, a.top + 0.02, b.top + 0.02, b.top + 0.02], { bevel: 0 });
  }
  // Reling
  m.use('metall', '#8f9797');
  for (let i = 0; i < N - 1; i++) {
    const [a, b] = [at(i / N), at((i + 1) / N)];
    for (const s of SIDES) {
      m.rod([s * a.half * 0.94, a.top, a.z], [s * a.half * 0.94, a.top + 0.34, a.z], 0.014, 4);
      for (const h of [0.18, 0.34]) m.rod([s * a.half * 0.94, a.top + h, a.z], [s * b.half * 0.94, b.top + h, b.z], 0.009, 3);
    }
  }
  // Anker und Klüse
  const bow = at(0.86);
  for (const s of SIDES) m.use('metall', DARK).box(0.1, 0.26, 0.2, { at: [s * (bow.half * 0.96), bow.top - 0.45, bow.z], bevel: 0.02 });
}

/** Aufbau mit umlaufendem Fensterband. */
function house(m: Mesh, p: Paint, z: number, y: number, w: number, d: number, h: number, o: { windows?: boolean; lean?: number } = {}): void {
  const k = o.lean ?? 0.92;
  m.use('lack', p.house).box(w, h, d, { at: [0, y, z], top: [k, k], bevel: 0.05 });
  if (!o.windows) return;
  const y0 = y + h * 0.58;
  m.use('glas', GLASS, 1, 0.1).box(w * (k + 0.03), h * 0.2, d * (k + 0.03), { at: [0, y0, z], bevel: 0 }).set({ glow: 0 });
  const n = Math.max(3, Math.round(w / 0.4));
  for (let i = 0; i <= n; i++) for (const s of SIDES) m.use('lack', p.house).box(0.05, h * 0.21, 0.05, { at: [(-w / 2 + (i * w) / n) * (k + 0.02), y0, z + s * (d / 2) * (k + 0.035)], bevel: 0 });
}

/** Mast mit Rahen, Radarkuppel und Lichtern. */
function mast(m: Mesh, p: Paint, z: number, y: number, h: number, solid: boolean): void {
  if (solid) m.use('lack', p.house).box(0.7, h, 0.8, { at: [0, y, z], top: [0.3, 0.35], bevel: 0.03 });
  else for (const [x, dz] of [[-0.25, -0.2], [0.25, -0.2], [0, 0.28]] as const) m.use('metall', STEEL).rod([x, y, z + dz], [x * 0.2, y + h, z + dz * 0.2], 0.035, 5);
  m.use('metall', STEEL).rod([-0.75, y + h * 0.72, z], [0.75, y + h * 0.72, z], 0.025, 5).rod([-0.5, y + h * 0.9, z], [0.5, y + h * 0.9, z], 0.02, 5).rod([0, y + h, z], [0, y + h + 0.6, z], 0.016, 4);
  m.use('licht', '#ff4030', 1, 1.4).box(0.07, 0.07, 0.07, { at: [0, y + h + 0.6, z], bevel: 0 }).set({ glow: 0 });
}

const dome = (m: Mesh, x: number, y: number, z: number, r: number): void => {
  m.use('lack', '#d9dbd4').lathe(Array.from({ length: 8 }, (_, i): P2 => [Math.max(0.005, Math.cos((i / 7) * Math.PI * 0.5) * r), Math.sin((i / 7) * Math.PI * 0.5) * r]), 16, { at: [x, y, z] });
};

/** Geschlossene Raketenstartzellen im Deck. */
function cells(m: Mesh, p: Paint, z: number, y: number, nx: number, nz: number): void {
  m.use('lack', p.house, 0.9).box(nx * 0.42 + 0.12, 0.12, nz * 0.42 + 0.12, { at: [0, y, z], bevel: 0.02 });
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) m.use('lack', (i + k) % 2 ? '#5c6266' : '#6d7478').box(0.35, 0.04, 0.35, { at: [(i - (nx - 1) / 2) * 0.42, y + 0.12, z + (k - (nz - 1) / 2) * 0.42], bevel: 0.01 });
}

/** Rettungsinseln, Winden und Kleinkram an Deck. */
function clutter(m: Mesh, x: number, y: number, z0: number, z1: number, n: number): void {
  for (let i = 0; i < n; i++) for (const s of SIDES) m.use('lack', i % 2 ? '#d8d4c6' : '#c4592a').cylinder(0.1, 0.1, 0.34, 9, { at: [s * x, y + 0.1, z0 + ((z1 - z0) * i) / Math.max(1, n - 1)], rot: FORWARD, bevel: 0.02 });
}

function ship(s: Style, type: string, m: Mesh, turret: Mesh | null, at: P3, half: [number, number], freeboard: number, text: string, extra: Partial<SurfaceSpec> = {}): ModelSource {
  const [w, l] = half;
  const parts: Part[] = [{ name: 'hull', mesh: m }];
  if (turret) parts.push({ name: 'turret', mesh: turret, at });
  return {
    name: nameOf(s, type), parts,
    surface: vehicleSurface({
      livery: s.livery, dustHeight: 0.35, dustAmount: s.look === 'grf' ? 0.5 : 0.12, reach: 0.8, noBottom: ['hull'], ...(turret && { place: { turret: at }, alone: ['turret'] }),
      decals: [
        { part: 'hull', at: [0, freeboard + 0.05, -l * 0.86], normal: [0, 1, 0], up: [0, 0, -1], size: [w * 1.3, 0.4], shape: 'streifen', color: 'team' },
        ...SIDES.flatMap((k): Decal[] => [
          { part: 'hull', at: [k * w * 0.95, freeboard * 0.62, l * 0.2], normal: [k, 0, 0], up: [0, 1, 0], size: [0.9, freeboard * 0.5], shape: 'zahl', text, color: '#e8e8e0' },
          { part: 'hull', at: [k * w * 0.95, freeboard * 0.62, -l * 0.3], normal: [k, 0, 0], up: [0, 1, 0], size: [1.7, freeboard * 0.28], shape: 'streifen', color: 'team' },
        ]),
      ],
      ...extra,
    }),
  };
}

function patrolBoat(s: Style, p: Paint): ModelSource {
  const m = new Mesh();
  hull(m, p, 3.8, 1.3, 0.75, { sheer: 0.55, stern: 0.95 });
  if (s.look === 'grf') {
    // Fischkutter: Ruderhaus achtern, Netzbaum, Sandsäcke am Bug
    house(m, p, -1.0, 0.75, 1.5, 1.6, 1.3, { windows: true, lean: 0.95 });
    m.use('blech', '#7a4a30').box(1.7, 0.08, 1.9, { at: [0, 2.05, -1.0], bevel: 0.02 });
    m.use('holz', '#6e5333').rod([0, 0.8, -2.4], [0, 3.4, -2.2], 0.06, 6).rod([0, 2.7, -2.2], [0.9, 3.1, -3.3], 0.04, 5).rod([0, 2.7, -2.2], [-0.9, 3.1, -3.3], 0.04, 5);
    m.use('stoff', '#4d6a4a').box(1.4, 0.35, 0.8, { at: [0, 0.77, -2.9], bevel: 0.15 });
    for (let i = 0; i < 9; i++) m.use('stoff', '#a58a5c', 0.9 + (i % 3) * 0.07).box(0.42, 0.2, 0.26, { at: [Math.sin((i / 8 - 0.5) * 2.6) * 0.85, 0.9, 1.5 + Math.cos((i / 8 - 0.5) * 2.6) * 0.75], rot: [0, (i / 8 - 0.5) * 2.6, 0], bevel: 0.08 });
    barrel(m, -0.8, -2.2, '#8f3d2c', 0.77);
    m.use('gummi', '#1b1a18').cylinder(0.3, 0.3, 0.16, 12, { at: [0.9, 0.95, 0.1], rot: [0, 0, -Math.PI / 2] });
  } else {
    house(m, p, -0.75, 0.75, 1.7, 2.1, 1.05, { windows: true });
    m.use('lack', p.house, 0.95).box(1.3, 0.3, 1.2, { at: [0, 1.8, -0.9], top: [0.85, 0.8], bevel: 0.04 });
    mast(m, p, -1.1, 2.1, 1.2, s.look === 'usa');
    if (s.look === 'china') dome(m, 0, 2.1, -0.45, 0.28);
    for (const k of SIDES) m.use('lack', p.hull, 0.9).cylinder(0.13, 0.13, 1.4, 10, { at: [k * 0.95, 0.98, -2.9], rot: FORWARD });
    m.use('metall', DARK).box(1.4, 0.3, 0.5, { at: [0, 0.76, -3.2], bevel: 0.04 });
    clutter(m, 1.0, 0.8, -1.9, -0.2, 3);
  }
  const t = new Mesh();
  t.use('metall', DARK).cylinder(0.42, 0.38, 0.22, 14, { at: [0, 0, 0] });
  t.use('lack', s.look === 'grf' ? '#6b6a48' : p.house).box(0.55, 0.5, 0.7, { at: [0, 0.2, -0.1], top: [0.8, 0.8], bevel: 0.06 });
  t.use('metall', '#2a2c2d').cylinder(0.13, 0.13, 0.3, 12, { at: [0, 0.48, 0.2], rot: FORWARD });
  for (let k = 0; k < 6; k++) t.cylinder(0.032, 0.028, 1.0, 6, { at: [Math.sin(k * 1.047) * 0.075, 0.48 + Math.cos(k * 1.047) * 0.075, 0.45], rot: FORWARD, bevel: 0 });
  return ship(s, 'patrouille', m, t, [0, 1.05, 1.65], [1.3, 3.8], 0.75, '07');
}

function destroyer(s: Style, p: Paint): ModelSource {
  const m = new Mesh();
  const d = 1.15;
  hull(m, p, 6.8, 2.05, d, { sheer: 0.8, stern: 0.85 });
  if (s.look === 'grf') {
    // Kleiner Frachter mit aufgesetztem Haubitzenturm und Schrottpanzerung
    house(m, p, -3.6, d, 2.9, 2.2, 1.5);
    house(m, p, -3.6, d + 1.5, 2.6, 1.9, 1.0, { windows: true, lean: 0.96 });
    m.use('blech', '#7a4a30').cylinder(0.42, 0.36, 1.6, 12, { at: [0, d + 2.4, -4.3] });
    m.use('lack', 'T').cylinder(0.4, 0.39, 0.3, 12, { at: [0, d + 3.4, -4.3], bevel: 0 });
    for (const [x, z, c] of [[-0.8, -0.9, '#8c4a36'], [0.8, -0.8, '#3f5f6e'], [-0.75, 0.5, '#77705a']] as const) m.use('blech', c).box(1.3, 0.85, 1.15, { at: [x, d, z], bevel: 0.02 });
    m.use('stoff', '#8b7a4a').box(1.4, 0.3, 1.2, { at: [0.8, d + 0.05, 0.6], bevel: 0.12 });
    m.use('lack', '#c49a2e').rod([0, d, -2.2], [0, d + 3.2, -2.2], 0.09, 7).rod([0, d + 2.9, -2.2], [0, d + 1.9, 0.7], 0.06, 6);
    for (const k of SIDES) for (let i = 0; i < 6; i++) m.use('blech', ['#7a4a30', '#8a6f56', '#6f6757'][i % 3]!).box(0.05, 0.6, 1.0, { at: [k * 1.93, d - 0.05, -4 + i * 1.05], bevel: 0 });
  } else {
    house(m, p, -0.4, d, 2.9, 3.4, 1.15);
    house(m, p, 0.35, d + 1.15, 2.5, 1.7, 0.95, { windows: true, lean: s.look === 'usa' ? 0.8 : 0.93 });
    mast(m, p, -0.7, d + 1.15, 2.7, s.look === 'usa');
    // Schornstein mit Rußkante, Hangar achtern
    m.use('lack', p.house, 0.92).box(1.3, 1.5, 1.4, { at: [0, d, -2.7], top: [0.75, 0.75], shift: [0, -0.12], bevel: 0.06 });
    m.use('metall', '#1c1b1a').box(0.8, 0.12, 0.9, { at: [0, d + 1.5, -2.82], bevel: 0.02 });
    house(m, p, -4.1, d, 2.6, 1.3, 1.05);
    cells(m, p, 2.35, d + 0.12, 4, 2);
    if (s.look === 'china') {
      dome(m, 0, d + 2.1, 0.75, 0.4);
      dome(m, 0, d + 1.05, -4.1, 0.35);
    }
    if (s.look === 'usa') for (const k of SIDES) m.use('lack', '#aeb6ba').box(0.05, 0.62, 0.62, { at: [k * 1.17, d + 1.25, 0.75], rot: [0, 0, k * 0.12], bevel: 0.01 });
    // Landeplatz am Heck
    m.use('lack', '#e4e2d8').lathe([[0.72, 0], [0.8, 0], [0.8, 0.012], [0.72, 0.012]], 26, { at: [0, d + 0.02, -5.7] });
    m.box(0.12, 0.014, 0.8, { at: [-0.24, d + 0.02, -5.7], bevel: 0 }).box(0.12, 0.014, 0.8, { at: [0.24, d + 0.02, -5.7], bevel: 0 }).box(0.5, 0.014, 0.12, { at: [0, d + 0.02, -5.7], bevel: 0 });
    clutter(m, 1.75, d, -3.4, 0.6, 5);
  }
  const t = new Mesh();
  t.use('metall', DARK).cylinder(0.72, 0.66, 0.1, 20, { at: [0, 0, 0] });
  if (s.look === 'usa') t.use('lack', p.house).box(1.25, 0.72, 1.5, { at: [0, 0.08, -0.05], top: [0.5, 0.6], shift: [0, -0.12], bevel: 0.05 });
  else if (s.look === 'china') t.use('lack', p.house).lathe([[0.75, 0.08], [0.76, 0.35], [0.6, 0.68], [0.3, 0.85], [0, 0.88]], 18);
  else t.use('lack', s.look === 'grf' ? '#6b6a48' : p.house).box(1.35, 0.72, 1.55, { at: [0, 0.08, -0.05], top: [0.82, 0.8], bevel: 0.08 });
  t.use('metall', '#4a4f50').cylinder(0.13, 0.1, 0.5, 12, { at: [0, 0.48, 0.55], rot: FORWARD }).cylinder(0.075, 0.062, 1.9, 12, { at: [0, 0.48, 1.0], rot: FORWARD }).cylinder(0.09, 0.09, 0.16, 12, { at: [0, 0.48, 2.78], rot: FORWARD });
  return ship(s, 'zerstoerer', m, t, [0, d + 0.2, 4.0], [2.05, 6.8], d, '41', { soot: [{ part: 'hull', at: [0, d + (s.look === 'grf' ? 3.9 : 1.6), s.look === 'grf' ? -4.3 : -2.8], radius: 0.8, strength: 0.8 }] });
}

function cruiser(s: Style, p: Paint): ModelSource {
  const m = new Mesh();
  const d = 1.3;
  hull(m, p, 7.8, 2.35, d, { sheer: 0.8, stern: 0.88 });
  if (s.look === 'grf') {
    house(m, p, -5.0, d, 3.4, 2.4, 1.7);
    house(m, p, -5.0, d + 1.7, 3.0, 2.0, 1.1, { windows: true, lean: 0.96 });
    m.use('blech', '#7a4a30').cylinder(0.48, 0.4, 1.7, 12, { at: [0, d + 2.7, -5.8] });
    m.use('lack', 'T').cylinder(0.46, 0.45, 0.3, 12, { at: [0, d + 3.8, -5.8], bevel: 0 });
    for (const x of SIDES) for (const z of [-2.6, 3.4]) m.use('blech', z > 0 ? '#8c4a36' : '#4d6a4a').box(1.7, 0.95, 1.5, { at: [x * 1.0, d, z], bevel: 0.02 });
    for (const k of SIDES) for (let i = 0; i < 7; i++) m.use('blech', ['#7a4a30', '#8a6f56', '#6f6757'][(i + (k > 0 ? 1 : 0)) % 3]!).box(0.05, 0.7, 1.0, { at: [k * 2.24, d - 0.05, -4.6 + i * 1.05], bevel: 0 });
    crate(m, 0.6, d, 4.9, 0.5, 0.3, '#8a6a42');
  } else {
    house(m, p, 1.4, d, 3.3, 3.0, 1.35);
    house(m, p, 1.9, d + 1.35, 2.8, 1.7, 1.05, { windows: true, lean: s.look === 'usa' ? 0.8 : 0.93 });
    mast(m, p, 0.7, d + 1.35, 3.0, s.look !== '');
    for (const z of [-2.8, -4.4]) {
      m.use('lack', p.house, 0.92).box(1.5, 1.6, 1.1, { at: [0, d, z], top: [0.7, 0.75], shift: [0, -0.1], bevel: 0.06 });
      m.use('metall', '#1c1b1a').box(0.9, 0.12, 0.7, { at: [0, d + 1.6, z - 0.1], bevel: 0.02 });
    }
    house(m, p, -6.0, d, 3.0, 1.4, 1.1);
    dome(m, 0, d + 1.1, -6.0, 0.42);
    if (s.look === 'china') dome(m, 0, d + 2.4, 2.4, 0.42);
    // Große Startrohre entlang der Bordwand
    for (const k of SIDES) for (let i = 0; i < 4; i++) {
      m.use('lack', p.hull, 0.95).cylinder(0.26, 0.26, 2.0, 14, { at: [k * 1.95, d + 0.35, 0.0 + i * 0.0 + (i - 1.5) * 1.25 - 0.4], rot: [-0.32, k * 0.12, 0] });
      m.use('lack', p.accent).cylinder(0.27, 0.27, 0.05, 14, { at: [k * 1.95, d + 0.62, 0.35 + (i - 1.5) * 1.25], rot: [Math.PI / 2 - 0.32, 0, 0], bevel: 0 });
    }
    cells(m, p, 3.9, d + 0.18, 4, 3);
    clutter(m, 1.9, d, -5.2, -3, 3);
  }
  // Drehbarer Werferblock mittschiffs
  const t = new Mesh();
  t.use('metall', DARK).cylinder(0.92, 0.86, 0.14, 20, { at: [0, 0, 0] });
  t.use('lack', p.house).box(1.2, 0.5, 1.2, { at: [0, 0.12, -0.1], top: [0.85, 0.85], bevel: 0.05 });
  t.group({ at: [0, 1.0, -0.15], rot: [-0.45, 0, 0] }, () => {
    for (const x of SIDES) {
      t.use('lack', s.look === 'usa' ? '#d6d8d2' : s.look === 'grf' ? '#8d8468' : s.gun).box(0.95, 0.9, 2.1, { at: [x * 0.52, -0.3, 0.1], bevel: 0.04 });
      for (const z of [-0.6, 0.2, 0.9]) t.use('metall', STEEL).box(1.0, 0.95, 0.07, { at: [x * 0.52, -0.325, z], bevel: 0.01 });
      for (let i = 0; i < 6; i++) {
        t.use('metall', '#0b0b0b').cylinder(0.12, 0.12, 0.02, 11, { at: [x * 0.52 + ((i % 3) - 1) * 0.29, 0.0 + (i > 2 ? 0.36 : 0), 1.15], rot: FORWARD, bevel: 0 });
        t.use('lack', p.accent).cylinder(0.085, 0.02, 0.12, 9, { at: [x * 0.52 + ((i % 3) - 1) * 0.29, 0.0 + (i > 2 ? 0.36 : 0), 1.14], rot: FORWARD, bevel: 0 });
      }
    }
  });
  return ship(s, 'kreuzer', m, t, [0, d + 0.1, -0.9], [2.35, 7.8], d, '58');
}

function landingCraft(s: Style, p: Paint): ModelSource {
  const m = new Mesh();
  // Kastenform mit offener Ladefläche und Bugklappe
  m.use('lack', p.boot).loft([[-1.6, -4.2], [1.6, -4.2], [1.6, 3.2], [-1.6, 3.2]], -0.6, [[-1.9, -4.35], [1.9, -4.35], [1.9, 3.9], [-1.9, 3.9]], 0.1, { bevel: 0.04 });
  m.use('lack', p.deck).box(3.0, 0.12, 6.8, { at: [0, 0.28, 0.1], bevel: 0 });
  for (const k of SIDES) {
    m.use('lack', p.hull).box(0.42, 1.25, 8.1, { at: [k * 1.76, 0.08, -0.25], top: [0.8, 1], bevel: 0.05 });
    m.use('lack', p.deck).box(0.34, 0.03, 7.9, { at: [k * 1.76, 1.33, -0.25], bevel: 0 });
    for (let i = 0; i < 8; i++) m.use('lack', p.hull, 0.9).box(0.07, 1.0, 0.1, { at: [k * 1.52, 0.3, -3 + i * 0.9], bevel: 0 });
    m.use('gummi', '#1b1a18');
    for (let i = 0; i < 4; i++) m.cylinder(0.3, 0.3, 0.14, 12, { at: [k * 2.02 - 0.07, 0.72, -2.8 + i * 1.7], rot: [0, 0, -Math.PI / 2] });
    // Bänke
    m.use('holz', '#7a6040').box(0.3, 0.32, 4.6, { at: [k * 1.25, 0.36, 0.4], bevel: 0.02 });
  }
  m.use('lack', p.hull).box(3.5, 1.35, 0.14, { at: [0, 0.18, 3.95], rot: [0.32, 0, 0], bevel: 0.03 });
  for (let i = 0; i < 5; i++) m.use('metall', STEEL).box(3.2, 0.05, 0.05, { at: [0, 0.4 + i * 0.22, 3.98 + i * 0.075], rot: [0.32, 0, 0], bevel: 0 });
  house(m, p, -3.3, 0.35, 3.0, 1.5, 1.5);
  house(m, p, -3.35, 1.85, 1.9, 1.2, 0.95, { windows: true, lean: 0.95 });
  if (s.look === 'grf') {
    m.use('stoff', '#8b7a4a').box(2.7, 0.05, 2.4, { at: [0, 1.95, -1.3], rot: [0.06, 0, 0], bevel: 0 });
    sandbags(m, -1.2, 2.9, 1.2, 2.9, 2);
  } else {
    m.use('metall', STEEL).rod([0.7, 2.75, -3.6], [0.7, 4.2, -3.7], 0.02, 4).rod([-0.7, 2.75, -3.6], [-0.7, 3.8, -3.7], 0.02, 4);
    for (const k of SIDES) m.use('lack', '#c4592a').cylinder(0.12, 0.12, 0.42, 9, { at: [k * 1.15, 1.98, -2.75], rot: FORWARD, bevel: 0.03 });
  }
  return ship(s, 'landungsboot', m, null, [0, 0, 0], [1.98, 4.3], 1.1, '23');
}

/** Flugzeugträger. Die Stellplätze stehen in `airfield.ts`. */
function carrier(s: Style, p: Paint): ModelSource {
  const m = new Mesh();
  const y = DECK.height - 0.9;
  hull(m, p, 12.4, 3.2, y - 0.35, { sheer: 0.35, stern: 0.9, flare: 1.1 });
  // Flugdeck mit schräger Landebahn links
  const plan: P2[] = [[-2.9, -12.4], [3.9, -12.4], [4.2, -9], [4.2, 5.2], [3.2, 7.5], [2.4, 12.3], [-2.0, 12.3], [-3.3, 7], [-4.3, 3], [-4.3, -7.5]];
  const inner = plan.map(([x, z]): P2 => [x * 0.86, z * 0.97]);
  m.use('lack', p.hull, 0.94).loft(inner, y - 1.0, plan, y - 0.28, { bevel: 0 });
  m.use('lack', s.look === 'grf' ? '#6d6350' : '#3f4447').loft(plan, y - 0.28, plan, y, { bevel: 0.03 });
  const line = (x0: number, z0: number, x1: number, z1: number, w: number, c = '#e4e2d8'): void => {
    m.use('lack', c).box(w, 0.012, Math.hypot(x1 - x0, z1 - z0), { at: [(x0 + x1) / 2, y, (z0 + z1) / 2], rot: [0, Math.atan2(x1 - x0, z1 - z0), 0], bevel: 0 });
  };
  line(1.0, -12.1, -3.2, 6.2, 0.12);
  line(-1.7, -12.1, -4.15, -1.5, 0.12);
  for (let i = 0; i < 9; i++) line(-0.35 - i * 0.36, -11.6 + i * 1.85, -0.55 - i * 0.36, -10.7 + i * 1.85, 0.12, '#e9d36a');
  line(0.75, 4, 0.75, 12, 0.08);
  line(-1.1, 5.5, -1.1, 12, 0.08);
  // Fangseile, Katapulte, Aufzüge
  for (let i = 0; i < 4; i++) m.use('metall', DARK).rod([-3.6, y + 0.03, -8.6 + i * 1.1], [0.6, y + 0.03, -7.7 + i * 1.1], 0.018, 4);
  for (const x of [-0.2, 1.7]) m.use('metall', '#22272a').box(0.1, 0.02, 6.5, { at: [x, y, 8.6], bevel: 0 });
  for (const z of [2.6, -6.2]) m.use('lack', '#4d5356').box(2.0, 0.02, 2.6, { at: [3.1, y, z], bevel: 0 });
  for (const [sx, sz] of DECK.slots) m.use('lack', '#e9d36a').lathe([[0.34, 0], [0.4, 0], [0.4, 0.012], [0.34, 0.012]], 16, { at: [sx, y, sz] });
  // Insel rechts
  const ix = 3.35;
  if (s.look === 'grf') {
    m.use('lack', p.house).box(1.5, 1.7, 2.6, { at: [ix, y, 6.0], bevel: 0.05 });
    m.use('glas', GLASS).box(1.55, 0.3, 2.65, { at: [ix, y + 1.05, 6.0], bevel: 0 });
    m.use('blech', '#7a4a30').cylinder(0.4, 0.34, 1.9, 11, { at: [ix, y + 1.6, 5.2] });
    m.use('stoff', '#8b7a4a').box(2.0, 0.05, 2.0, { at: [ix, y + 1.95, 6.7], rot: [0.1, 0, 0.05], bevel: 0 });
    for (const [x, z, c] of [[3.4, -11.2, '#8c4a36'], [3.4, -9.9, '#4d6a4a'], [-3.4, 2.4, '#3f5f6e']] as const) m.use('blech', c).box(1.1, 0.8, 1.2, { at: [x, y, z], bevel: 0.02 });
  } else {
    m.use('lack', p.house).box(1.7, 1.9, 4.4, { at: [ix, y, 5.6], top: [0.85, 0.94], bevel: 0.06 });
    m.use('lack', p.house).box(1.5, 1.0, 2.7, { at: [ix, y + 1.9, 6.0], top: [0.9, 0.9], bevel: 0.05 });
    for (const [h, l] of [[1.2, 4.3], [2.35, 2.6]] as const) m.use('glas', GLASS, 1, 0.12).box(h > 2 ? 1.47 : 1.62, 0.26, l, { at: [ix, y + h, h > 2 ? 6.0 : 5.6], bevel: 0 }).set({ glow: 0 });
    m.use('lack', p.house, 0.92).box(1.0, 1.4, 1.2, { at: [ix, y + 1.9, 4.3], top: [0.8, 0.8], bevel: 0.05 });
    m.use('metall', '#1c1b1a').box(0.66, 0.1, 0.8, { at: [ix, y + 3.3, 4.3], bevel: 0 });
    m.group({ at: [ix, 0, 0] }, () => { mast(m, p, 6.2, y + 2.9, 2.4, s.look === 'usa'); return m; });
    dome(m, ix, y + 2.9, 7.1, 0.36);
    if (s.look === 'china') {
      // Sprungschanze am Bug
      m.use('lack', '#3f4447').loft([[-1.9, 9.2], [2.4, 9.2], [2.2, 12.3], [-1.8, 12.3]], y - 0.02, [[-1.9, 9.2], [2.4, 9.2], [2.2, 12.3], [-1.8, 12.3]], [y + 0.02, y + 0.02, y + 0.85, y + 0.85], { bevel: 0 });
      line(0.2, 9.4, 0.2, 9.6, 0.1);
    }
  }
  // Deckschlepper, Netze an der Kante
  for (const [x, z] of [[1.0, -5.6], [1.4, 3.6]] as const) {
    m.use('lack', '#d8b52c').box(0.42, 0.26, 0.7, { at: [x, y + 0.08, z], bevel: 0.04 });
    for (const k of SIDES) for (const e of SIDES) m.use('gummi', '#1b1b1a').cylinder(0.09, 0.09, 0.07, 9, { at: [x + k * 0.2 - 0.035, y + 0.09, z + e * 0.22], rot: [0, 0, -Math.PI / 2] });
  }
  for (let i = 0; i < 14; i++) m.use('metall', '#59605f').box(0.5, 0.02, 0.9, { at: [-4.5, y - 0.18, -7 + i * 0.72], rot: [0, 0, 0.35], bevel: 0 });
  const t = new Mesh();
  t.use('metall', DARK).cylinder(0.42, 0.38, 0.24, 14, { at: [0, 0, 0] });
  t.use('lack', '#d9dbd4').cylinder(0.26, 0.26, 0.55, 14, { at: [0, 0.62, -0.1] }).lathe([[0.26, 0], [0.18, 0.18], [0, 0.26]], 14, { at: [0, 1.17, -0.1] });
  t.use('lack', p.house).box(0.5, 0.42, 0.5, { at: [0, 0.22, -0.05], bevel: 0.05 });
  for (let k = 0; k < 6; k++) t.use('metall', '#2a2c2d').cylinder(0.034, 0.03, 0.95, 6, { at: [Math.sin(k * 1.047) * 0.08, 0.46 + Math.cos(k * 1.047) * 0.08, 0.2], rot: FORWARD, bevel: 0 });
  return ship(s, 'traeger', m, t, [2.0, y, 10.4], [3.2, 12.4], y - 0.4, '71', {
    resolution: 1536,
    decals: [
      { part: 'hull', at: [-0.6, y, 10.2], normal: [0, 1, 0], up: [0, 0, 1], size: [1.6, 1.3], shape: 'zahl', text: '71', color: '#e4e2d8' },
      { part: 'hull', at: [0.3, y, -11.7], normal: [0, 1, 0], up: [0, 0, 1], size: [5.2, 0.5], shape: 'streifen', color: 'team' },
      ...SIDES.map((k): Decal => ({ part: 'hull', at: [k * 3.0, 1.2, -4], normal: [k, 0, 0], up: [0, 1, 0], size: [4.5, 0.5], shape: 'streifen', color: 'team' })),
    ],
  });
}

/** Hafen: Kai mit Halle auf Pfählen, zwei offene Seiten zum Wasser, Portalkran und Slipanlage. */
function harbour(s: Style): ModelSource {
  const m = new Mesh();
  const wood = s.look === 'grf';
  const half = 4.85;
  // Pfähle reichen bis auf den Grund
  for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) if (i % 4 === 0 || k % 4 === 0) m.use(wood ? 'holz' : 'beton', wood ? '#5b452b' : '#7d7a70').cylinder(0.22, 0.2, 2.6, 9, { at: [-4.5 + i * 2.25, -2.55, -4.5 + k * 2.25] });
  if (wood) for (let i = 0; i < 20; i++) m.use('holz', '#8f7046', 0.86 + ((i * 7) % 5) * 0.06).box(half * 2 / 20 - 0.03, 0.16, half * 2, { at: [-half + (i + 0.5) * (half / 10), 0.04, 0], bevel: 0 });
  else {
    m.use('beton', s.stone).box(half * 2, 0.42, half * 2, { at: [0, -0.22, 0], bevel: 0.06 });
    for (let i = -2; i <= 2; i++) m.use('beton', s.stone, 0.62).box(0.03, 0.01, half * 2 - 0.2, { at: [i * 1.9, 0.2, 0], bevel: 0 });
  }
  // Reifen als Fender, Poller, Leitern
  for (let i = 0; i < 5; i++) for (const k of SIDES) {
    m.use('gummi', '#1b1a18').cylinder(0.32, 0.32, 0.2, 12, { at: [-3.8 + i * 1.9, -0.35, k * (half + 0.1) - 0.1], rot: FORWARD }).cylinder(0.32, 0.32, 0.2, 12, { at: [k * (half + 0.1) - 0.1, -0.35, -3.8 + i * 1.9], rot: [0, 0, -Math.PI / 2] });
    if (i % 2) m.use('metall', DARK).cylinder(0.11, 0.14, 0.3, 9, { at: [-3.8 + i * 1.9, 0.2, k * 4.5] });
  }
  // Werfthalle mit Tor
  const [hx, hz, w, d, h] = [-2.3, -1.4, 4.2, 5.8, 3.2];
  if (wood) {
    for (const k of SIDES) for (let i = 0; i < 8; i++) m.use('blech', ['#8a6f56', '#7a4a30', '#93826c', '#6f6757'][(i + (k > 0 ? 2 : 0)) % 4]!).box(0.06, h - (i % 2) * 0.12, d / 8 + 0.02, { at: [hx + (k * w) / 2, 0.2, hz - d / 2 + (i + 0.5) * (d / 8)], bevel: 0 });
    for (let i = 0; i < 6; i++) m.use('blech', ['#8a6f56', '#93826c', '#7a4a30'][i % 3]!).box(w / 6 + 0.02, h, 0.06, { at: [hx - w / 2 + (i + 0.5) * (w / 6), 0.2, hz - d / 2], bevel: 0 });
    for (const k of SIDES) for (let i = 0; i < 6; i++) m.use(i === 2 && k > 0 ? 'stoff' : 'blech', i === 2 && k > 0 ? '#5b6a4a' : ['#93826c', '#8a6f56', '#7a4a30'][i % 3]!).box(w / 2 + 0.4, 0.06, d / 6 + 0.03, { at: [hx + k * (w / 4 + 0.05), h + 0.55, hz - d / 2 + (i + 0.5) * (d / 6)], rot: [0, 0, -k * 0.3], bevel: 0 });
  } else {
    for (const k of SIDES) {
      m.use('blech', s.wall).box(0.16, h, d, { at: [hx + (k * w) / 2, 0.2, hz], bevel: 0.03 });
      for (let i = 0; i < 5; i++) m.use('metall', STEEL).box(0.26, h, 0.16, { at: [hx + (k * w) / 2, 0.2, hz - d / 2 + 0.1 + i * 1.4], bevel: 0.02 });
      for (let i = 0; i < 3; i++) m.use('licht', '#ffe2a8', 1, 0.6).box(0.03, 0.45, 0.8, { at: [hx + k * (w / 2 + 0.09), 1.9, hz - 1.8 + i * 1.7], bevel: 0 }).set({ glow: 0 });
    }
    m.use('blech', s.wall).box(w, h, 0.16, { at: [hx, 0.2, hz - d / 2], bevel: 0.03 });
    // Bogendach aus Bahnen
    for (let i = 0; i < 8; i++) {
      const [a0, a1] = [(i / 8) * Math.PI, ((i + 1) / 8) * Math.PI];
      const [x0, y0, x1, y1] = [-Math.cos(a0) * (w / 2 + 0.15), Math.sin(a0) * 1.25, -Math.cos(a1) * (w / 2 + 0.15), Math.sin(a1) * 1.25];
      for (let k = 0; k < 4; k++) m.use(k === 1 && (i === 3 || i === 4) ? 'glas' : 'blech', k === 1 && (i === 3 || i === 4) ? '#2a4a55' : s.roof, 0.94 + ((i + k) % 2) * 0.09).box(Math.hypot(x1 - x0, y1 - y0) + 0.03, 0.09, d / 4 - 0.02, { at: [hx + (x0 + x1) / 2, h + 0.2 + (y0 + y1) / 2, hz - d / 2 + (k + 0.5) * (d / 4)], rot: [0, 0, Math.atan2(y1 - y0, x1 - x0)], bevel: 0.01 });
    }
    m.use('lack', s.trim).box(w + 0.3, 0.3, 0.22, { at: [hx, h + 0.05, hz + d / 2], bevel: 0.03 });
  }
  // Rohbau eines Boots in der Halle
  m.use('metall', '#7a4a30').box(1.5, 0.5, 3.6, { at: [hx, 0.7, hz + 0.3], top: [1.2, 1.05], bevel: 0.06 });
  for (const z of [-1.2, 0.4, 1.8]) m.use('holz', '#6e5333').box(2.0, 0.45, 0.2, { at: [hx, 0.2, hz + z], bevel: 0 });
  m.use('licht', '#cfeaff', 1, 1.6).box(0.1, 0.1, 0.1, { at: [hx + 0.8, 1.2, hz + 1.7], bevel: 0 }).set({ glow: 0 });
  // Portalkran über dem freien Kai
  const crane = wood ? '#8a6a42' : '#c49a2e';
  for (const x of [1.0, 4.3]) {
    for (const z of [-3.4, -1.4]) m.use(wood ? 'holz' : 'lack', crane).box(0.2, 4.6, 0.2, { at: [x, 0.2, z], bevel: 0.02 });
    m.rod([x, 0.6, -3.4], [x, 4.5, -1.4], 0.05, 5).box(0.22, 0.22, 2.4, { at: [x, 4.75, -2.4], bevel: 0.02 });
  }
  for (const z of [-3.3, -1.5]) m.use(wood ? 'holz' : 'lack', crane).box(3.8, 0.24, 0.2, { at: [2.65, 4.95, z], bevel: 0.02 });
  m.use('lack', crane).box(0.34, 0.34, 7.2, { at: [2.65, 5.15, 0.2], bevel: 0.03 });
  m.use('metall', DARK).box(0.6, 0.35, 0.7, { at: [2.65, 4.85, 2.6], bevel: 0.03 }).rod([2.65, 4.85, 2.6], [2.65, 2.0, 2.6], 0.025, 4).box(0.24, 0.3, 0.16, { at: [2.65, 1.75, 2.6], bevel: 0.03 });
  // Stapel und Leuchtfeuer
  for (const [x, z, c] of [[1.6, 1.2, '#8c4a36'], [1.6, 2.2, '#3f5f6e'], [3.9, 1.6, '#a9822e']] as const) m.use('blech', c).box(1.0, 0.8, 0.9, { at: [x, 0.2, z], bevel: 0.02 });
  barrel(m, 4.3, 3.4, '#8f3d2c');
  barrel(m, 4.0, 3.7, '#4f6a4a');
  crate(m, -4.2, 0.2, 3.6, 0.5, 0.3, '#8a6a42');
  m.use('beton', '#d6d2c4').cylinder(0.42, 0.28, 2.6, 14, { at: [4.35, 0.2, 4.35], bevel: 0.03 });
  for (const y of [0.8, 1.8]) m.use('lack', '#a5342a').cylinder(0.4 - y * 0.05, 0.38 - y * 0.05, 0.36, 14, { at: [4.35, 0.2 + y, 4.35], bevel: 0 });
  m.use('licht', '#ffe08a', 1, 1.8).cylinder(0.2, 0.2, 0.32, 12, { at: [4.35, 2.85, 4.35], bevel: 0 }).set({ glow: 0 });
  m.use('lack', '#a5342a').lathe([[0.34, 0], [0.2, 0.18], [0, 0.32]], 12, { at: [4.35, 3.17, 4.35] });
  if (!wood) {
    floodlight(m, -4.5, 4.4, 3.4);
    cooler(m, hx, h + 1.4, hz - 1.4, 0.9);
  }
  flag(m, -4.5, 2.4, 0.2, 5.4);
  return staged({ name: nameOf(s, 'werft'), parts: [{ name: 'body', mesh: m }], surface: { resolution: 1024, style: 'gebaeude', dustHeight: 0.6, dustAmount: 0.5, reach: 0.95, noBottom: ['body'], livery: s.livery, decals: [{ part: 'body', at: [hx, h + 0.2, hz + d / 2 + 0.12], normal: [0, 0, 1], up: [0, 1, 0], size: [w - 0.4, 0.2], shape: 'streifen', color: 'team' }] } }, 'werft', s.look);
}

export function shipSources(s: Style): Record<string, () => ModelSource> {
  const p = PAINTS[s.look]!;
  return {
    [nameOf(s, 'patrouille')]: () => patrolBoat(s, p), [nameOf(s, 'zerstoerer')]: () => destroyer(s, p), [nameOf(s, 'kreuzer')]: () => cruiser(s, p),
    [nameOf(s, 'landungsboot')]: () => landingCraft(s, p), [nameOf(s, 'traeger')]: () => carrier(s, p), [nameOf(s, 'werft')]: () => harbour(s),
  };
}
