/** Gefängnis: Zellenblock mit Gitterfenstern, davor ein Hof mit Stacheldrahtzaun, zwei Wachtürmen und Gittertor. Das Tor zeigt nach +z. */
import { DARK, STEEL } from './armour.ts';
import { cooler, crate, dish, flag, floodlight, pipe, slab, warningStripes } from './buildings.ts';
import { earth, type Style } from './late.ts';
import { Mesh, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import { cellBlock } from './prisons.ts';
import { staged } from './staging.ts';

const SIDES = [-1, 1] as const;
const { PI } = Math;
const HALF = 2.75;
const FRONT = 2.7;

export function prison(s: Style): ModelSource {
  const m = new Mesh();
  m.thrifty = true;
  if (s.look === 'grf') earth(m, 6.1);
  else slab(m, 6.1);
  // Hof: dunkler Belag mit weißer Linie, dazu Bänke und ein Korb
  m.use('beton', '#7d7a72').box(4.7, 0.03, 2.5, { at: [0, 0.2, 1.25], bevel: 0 });
  m.use('beton', '#e8e4d6');
  for (const z of [0.12, 2.36]) m.box(4.3, 0.012, 0.06, { at: [0, 0.232, z], bevel: 0 });
  for (const x of SIDES) m.box(0.06, 0.012, 2.3, { at: [x * 2.13, 0.232, 1.24], bevel: 0 });
  for (const x of SIDES) m.use('holz', '#7a6040').box(0.9, 0.06, 0.24, { at: [x * 1.35, 0.44, 0.38], bevel: 0.01 }).box(0.08, 0.22, 0.2, { at: [x * 1.35 - 0.32, 0.22, 0.38], bevel: 0 }).box(0.08, 0.22, 0.2, { at: [x * 1.35 + 0.32, 0.22, 0.38], bevel: 0 });

  const own = cellBlock(m, s.look, s);
  if (!own) block(m, s);
  fence(m);
  for (const x of SIDES) tower(m, s, x * (HALF - 0.1), FRONT - 0.15, x);
  gate(m, s);
  flag(m, -HALF + 0.15, -HALF + 0.1, 0.2, 5);
  floodlight(m, HALF - 0.2, -0.05, 2.6);
  crate(m, -2.45, 0.2, -0.05, 0.36, 0.3, '#5f5a3e');
  return staged({
    name: s.look ? `${s.look}-gefaengnis` : 'gefaengnis', parts: [{ name: 'body', mesh: m }],
    surface: { resolution: 768, style: 'gebaeude', dustHeight: 1, dustAmount: s.look === 'grf' ? 1 : 0.65, reach: 0.95, noBottom: ['body'], livery: s.livery, decals: own ? [] : [{ part: 'body', at: [0, 2.62, -0.28], normal: [0, 0, 1], up: [0, 1, 0], size: [4.4, 0.16], shape: 'streifen', color: 'team' }] },
  }, 'gefaengnis', s.look);
}

/** Zellenblock: zwei Reihen Gitterfenster, Laufgang im oberen Stock, Dach mit Lüftung. */
function block(m: Mesh, s: Style): void {
  const [z, depth, width, height] = [-1.5, 2.3, 5.2, 2.75];
  const face = z + depth / 2;
  m.use('beton', s.stone).box(width + 0.2, 0.34, depth + 0.2, { at: [0, 0.2, z], bevel: 0.05 });
  m.use('beton', s.wall).box(width, height, depth, { at: [0, 0.3, z], bevel: 0.05 });
  // Pfeiler und Gesims gliedern die Front
  for (let i = 0; i <= 6; i++) m.use('beton', s.stone, 1.03).box(0.16, height + 0.05, 0.12, { at: [-width / 2 + 0.08 + (i * (width - 0.16)) / 6, 0.3, face + 0.03], bevel: 0.02 });
  m.use('beton', s.stone).box(width + 0.18, 0.2, depth + 0.18, { at: [0, 0.3 + height, z], bevel: 0.04 });
  for (const k of SIDES) m.use('beton', s.stone).box(0.18, 0.42, depth + 0.18, { at: [k * (width / 2), 0.4 + height, z], bevel: 0.03 }).box(width + 0.18, 0.42, 0.18, { at: [0, 0.4 + height, z + k * (depth / 2)], bevel: 0.03 });
  m.use(s.look === 'grf' ? 'blech' : 'beton', s.roof).box(width - 0.2, 0.06, depth - 0.2, { at: [0, 0.48 + height, z], bevel: 0 });
  for (const row of [0.95, 2.1]) for (let i = 0; i < 6; i++) {
    const x = -width / 2 + 0.08 + ((i + 0.5) * (width - 0.16)) / 6;
    if (row < 1.5 && (i === 2 || i === 3)) continue;
    m.share('zelle', () => barred(m, [x, row, face], 0));
    m.share('zelle', () => barred(m, [x, row, z - depth / 2], PI));
  }
  for (const k of SIDES) for (const row of [0.95, 2.1]) for (const dz of [-0.55, 0.55]) m.share('zelle', () => barred(m, [k * (width / 2), row, z + dz], (k * PI) / 2));
  // Eingang: schwere Stahltür unter einem Vordach in Teamfarbe
  m.use('metall', '#4c5457').box(0.95, 1.25, 0.1, { at: [0, 0.3, face + 0.03], bevel: 0.02 });
  m.use('metall', DARK).box(0.03, 1.2, 0.03, { at: [0, 0.32, face + 0.09], bevel: 0 }).box(0.5, 0.12, 0.03, { at: [0, 1.18, face + 0.09], bevel: 0 });
  m.use('lack', 'T').box(1.5, 0.09, 0.62, { at: [0, 1.62, face + 0.3], rot: [0.1, 0, 0], bevel: 0.02 });
  m.use('licht', '#ffcf8a', 1, 1.2).box(0.5, 0.05, 0.08, { at: [0, 1.56, face + 0.34], bevel: 0 }).set({ glow: 0 });
  // Dach: Klimageräte, Lüfter, Antenne, Rohr
  cooler(m, -1.5, 0.54 + height, z - 0.2, 0.7);
  for (const x of [0.4, 1.1]) m.use('metall', STEEL).cylinder(0.2, 0.2, 0.3, 12, { at: [x, 0.52 + height, z + 0.3] }).cylinder(0.27, 0.16, 0.13, 12, { at: [x, 0.82 + height, z + 0.3] });
  m.use('metall', STEEL).rod([2, 0.5 + height, z - 0.5], [2, 0.95 + height, z - 0.5], 0.04, 6);
  dish(m, { at: [2, 0.95 + height, z - 0.5], rot: [0.9, 0.5, 0] });
  pipe(m, [[-2.3, 0.6 + height, z - 0.7], [-0.4, 0.6 + height, z - 0.7]], 0.05, '#7d8386');
}

/** Zellenfenster: dunkle Öffnung mit fünf Stäben und Rahmen. */
function barred(m: Mesh, at: P3, turn: number): void {
  m.group({ at, rot: [0, turn, 0] }, () => {
    m.use('beton', '#8d887c').box(0.62, 0.52, 0.07, { at: [0, -0.05, 0], bevel: 0.015 });
    m.use('glas', '#10161a').box(0.5, 0.4, 0.05, { at: [0, 0.01, 0.025], bevel: 0 });
    m.use('metall', '#3a4043');
    for (let i = 0; i < 5; i++) m.box(0.028, 0.4, 0.028, { at: [-0.2 + i * 0.1, 0.01, 0.065], bevel: 0 });
    m.box(0.5, 0.025, 0.03, { at: [0, 0.2, 0.067], bevel: 0 });
  });
}

/** Zaun: Pfosten, Maschendraht aus dünnen Stäben, oben Ausleger mit Drahtrollen. */
function fence(m: Mesh): void {
  const tall = 1.75;
  const runs: [number, number, number, number][] = [[-HALF, -0.3, -HALF, FRONT], [HALF, -0.3, HALF, FRONT], [-HALF, FRONT, -0.75, FRONT], [0.75, FRONT, HALF, FRONT]];
  for (const [x0, z0, x1, z1] of runs) {
    const long = Math.hypot(x1 - x0, z1 - z0);
    const turn = Math.atan2(x1 - x0, z1 - z0);
    m.group({ at: [x0, 0.2, z0], rot: [0, turn, 0] }, () => {
      const posts = Math.round(long / 0.75);
      for (let i = 0; i <= posts; i++) {
        const z = (i / posts) * long;
        m.use('metall', '#6d7476').rod([0, 0, z], [0, tall, z], 0.032, 6).rod([0, tall, z], [0.16, tall + 0.2, z], 0.02, 5).rod([0, tall, z], [-0.16, tall + 0.2, z], 0.02, 5);
      }
      m.use('metall', '#878e90');
      for (const y of [0.06, tall * 0.5, tall]) m.rod([0, y, 0], [0, y, long], 0.018, 4);
      // Maschen als Kreuzgitter: Aus der Spielkamera wirkt es wie Draht
      const cells = Math.round(long / 0.46);
      for (let i = 0; i < cells; i++) {
        const [a, b] = [(i / cells) * long, ((i + 1) / cells) * long];
        for (let r = 0; r < 4; r++) {
          const [lo, hi] = [0.06 + (r * (tall - 0.06)) / 4, 0.06 + ((r + 1) * (tall - 0.06)) / 4];
          m.use('metall', '#7b8284').rod([0, lo, a], [0, hi, b], 0.01, 3).rod([0, hi, a], [0, lo, b], 0.01, 3);
        }
      }
      // Drahtrolle
      m.use('metall', '#a9b0b2');
      const loops = Math.round(long / 0.3);
      for (let i = 0; i < loops; i++) {
        const z = ((i + 0.5) / loops) * long;
        for (let k = 0; k < 5; k++) {
          const [a, b] = [(k / 5) * PI * 2, ((k + 1) / 5) * PI * 2];
          m.rod([Math.cos(a) * 0.15, tall + 0.2 + Math.sin(a) * 0.15, z + (k - 2.5) * 0.05], [Math.cos(b) * 0.15, tall + 0.2 + Math.sin(b) * 0.15, z + (k - 1.5) * 0.05], 0.013, 3);
        }
      }
    });
  }
}

/** Wachturm: vier schräge Beine, Kanzel mit Rundumfenster, Dach in Landesfarbe und Suchscheinwerfer. */
function tower(m: Mesh, s: Style, x: number, z: number, side: 1 | -1): void {
  const floor = 2.55;
  for (const a of SIDES) for (const b of SIDES) m.use(s.look === 'grf' || s.look === 'china' ? 'holz' : 'metall', s.look === 'grf' || s.look === 'china' ? '#6e5333' : '#5d6568').rod([x + a * 0.42, 0.2, z + b * 0.42], [x + a * 0.33, floor, z + b * 0.33], 0.055, 6);
  for (const y of [0.9, 1.7]) for (const a of SIDES) m.use('metall', '#6d7476').rod([x - 0.38, y, z + a * 0.38], [x + 0.38, y + 0.55, z + a * 0.38], 0.022, 5).rod([x + a * 0.38, y, z - 0.38], [x + a * 0.38, y + 0.55, z + 0.38], 0.022, 5);
  m.use('beton', s.stone).box(1.08, 0.12, 1.08, { at: [x, floor, z], bevel: 0.02 });
  m.use('blech', s.wall).box(0.94, 0.45, 0.94, { at: [x, floor + 0.12, z], bevel: 0.02 });
  m.use('glas', '#1c3a46').box(0.86, 0.38, 0.86, { at: [x, floor + 0.56, z], bevel: 0 });
  for (const a of SIDES) for (const b of SIDES) m.use('metall', '#4c5457').box(0.07, 0.42, 0.07, { at: [x + a * 0.43, floor + 0.55, z + b * 0.43], bevel: 0 });
  m.use('blech', s.roof).box(1.25, 0.1, 1.25, { at: [x, floor + 0.95, z], bevel: 0.02 }).box(1.05, 0.26, 1.05, { at: [x, floor + 1.05, z], top: [0.25, 0.25], bevel: 0.02 });
  m.use('lack', 'T').box(0.96, 0.1, 0.96, { at: [x, floor + 0.44, z], bevel: 0 });
  // Leiter auf der Hofseite und Scheinwerfer
  for (const a of SIDES) m.use('metall', '#6d7476').rod([x + a * 0.13, 0.2, z - 0.52], [x + a * 0.13, floor + 0.1, z - 0.45], 0.018, 4);
  for (let i = 0; i < 8; i++) m.rod([x - 0.13, 0.45 + i * 0.28, z - 0.51], [x + 0.13, 0.45 + i * 0.28, z - 0.51], 0.013, 4);
  m.use('metall', DARK).cylinder(0.15, 0.12, 0.2, 10, { at: [x - side * 0.42, floor + 1.2, z - 0.42], rot: [-PI / 2 - 0.5, 0, -side * 0.5] });
  m.use('licht', '#fff3cf', 1, 1.6).cylinder(0.12, 0.12, 0.03, 10, { at: [x - side * 0.5, floor + 1.13, z - 0.56], rot: [-PI / 2 - 0.5, 0, -side * 0.5], bevel: 0 }).set({ glow: 0 });
}

/** Zweiflügeliges Gittertor mit Warnstreifen und Wachhäuschen. */
function gate(m: Mesh, s: Style): void {
  for (const k of SIDES) {
    m.use('beton', s.stone).box(0.26, 2.05, 0.26, { at: [k * 0.82, 0.2, FRONT], bevel: 0.03 });
    m.use('licht', '#ff4030', 1, 1.5).box(0.12, 0.1, 0.12, { at: [k * 0.82, 2.25, FRONT], bevel: 0 }).set({ glow: 0 });
    m.use('metall', '#565e61');
    for (let i = 0; i < 6; i++) m.rod([k * (0.08 + i * 0.12), 0.26, FRONT], [k * (0.08 + i * 0.12), 1.85, FRONT], 0.02, 5);
    for (const y of [0.3, 1.05, 1.82]) m.box(0.68, 0.055, 0.05, { at: [k * 0.38, y, FRONT], bevel: 0 });
  }
  warningStripes(m, 1.6, FRONT + 0.28);
  m.use('beton', s.wall).box(0.75, 1.15, 0.7, { at: [1.5, 0.2, FRONT - 0.62], bevel: 0.03 });
  m.use('glas', '#1c3a46').box(0.5, 0.36, 0.74, { at: [1.5, 0.78, FRONT - 0.62], bevel: 0 });
  m.use('blech', s.roof).box(0.92, 0.08, 0.88, { at: [1.5, 1.35, FRONT - 0.62], bevel: 0.02 });
}
