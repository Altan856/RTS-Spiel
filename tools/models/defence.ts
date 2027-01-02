/**
 * Abwehranlagen für alle Länder: Raketenabwehr, Schnellfeuerstellung, Panzerabwehr und Startrampe.
 * Unterbau und Anstrich folgen dem Land, Drehkränze und Mündungen liegen überall gleich.
 */
import { DARK, FORWARD, STEEL } from './armour.ts';
import { armsOf, gatlingTurret, launcher, radarHead } from './countryArms.ts';
import { barrel, cooler, crate, flag, floodlight, sandbags, slab, warningStripes } from './buildings.ts';
import { camoNet, earth, type Style } from './late.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import { staged } from './staging.ts';
import type { Decal, SurfaceSpec } from './surface.ts';
import { controlHouse, pedestal } from './plans2.ts';

const SIDES = [-1, 1] as const;
const { PI, sin, cos } = Math;
const HOLE = '#0b0b0b';
const CONCRETE_DARK = '#4b4d4b';

const nameOf = (s: Style, type: string): string => (s.look ? `${s.look}-${type}` : type);
const surface = (s: Style, o: Partial<SurfaceSpec>): SurfaceSpec => ({ resolution: 1024, style: 'gebaeude', dustHeight: 1, dustAmount: s.look === 'grf' ? 1 : 0.65, reach: 0.95, noBottom: ['body'], livery: s.livery, ...o });
const ground = (m: Mesh, s: Style, size: number): void => (s.look === 'grf' ? earth(m, size) : slab(m, size));
const rect = (x: number, z: number, w: number, d: number): P2[] => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];
const band = (part: string, at: P3, size: [number, number], normal: P3 = [0, 0, 1]): Decal => ({ part, at, normal, up: normal[1] ? [0, 0, 1] : [0, 1, 0], size, shape: 'streifen', color: 'team' });

/** Sockel für ein Geschütz: Sandsäcke bei der GRF, sonst Beton in der Form des Landes. `y`: Oberkante. */
function plinth(m: Mesh, s: Style, y: number, r: number): void {
  if (s.look === 'grf') {
    for (let row = 0; row < 4; row++) for (let k = 0; k < 20; k++) {
      const a = ((k + (row % 2) * 0.5) / 20) * PI * 2;
      if (cos(a) < -0.9) continue;
      m.use('stoff', '#a58a5c', 0.85 + ((k * 3 + row) % 5) * 0.06).box(0.52, 0.2, 0.34, { at: [sin(a) * 1.62, 0.2 + row * 0.175, cos(a) * 1.62], rot: [0, a, 0], bevel: 0.08 });
    }
    m.use('holz', '#6e5333').cylinder(r * 1.1, r, y - 0.2, 10, { at: [0, 0.2, 0], bevel: 0.04 });
    return;
  }
  if (pedestal(m, s, y, r)) {
    m.use('lack', 'T', 0.95).cylinder(r * 1.17, r * 1.13, 0.12, 24, { at: [0, y - 0.16, 0], bevel: 0.02 });
    return;
  }
  if (s.look === 'usa') m.use('beton', s.wall).cylinder(r * 1.45, r * 1.15, y - 0.2, 8, { at: [0, 0.2, 0], rot: [0, PI / 8, 0], bevel: 0.07 });
  else if (s.look === 'china') {
    m.use('beton', s.stone).cylinder(r * 1.5, r * 1.42, (y - 0.2) * 0.45, 24, { at: [0, 0.2, 0], bevel: 0.05 });
    m.use('beton', s.wall).cylinder(r * 1.25, r * 1.08, (y - 0.2) * 0.58, 24, { at: [0, 0.2 + (y - 0.2) * 0.42, 0], bevel: 0.05 });
  } else m.use('beton', s.wall).box(r * 2.7, y - 0.2, r * 2.7, { at: [0, 0.2, 0], top: [0.8, 0.8], bevel: 0.1 });
  m.use('lack', 'T', 0.95).cylinder(r * 1.17, r * 1.13, 0.12, 24, { at: [0, y - 0.16, 0], bevel: 0.02 });
}

/* ---------- Raketenabwehr ---------- */

/** Zwanzig schlanke Abfangraketen in einem hochgestellten Startkasten, daneben Stromerzeuger und ein drehendes Flachradar. */
function interceptorSite(s: Style): ModelSource {
  const m = new Mesh();
  ground(m, s, 3.7);
  plinth(m, s, 0.95, 0.95);
  m.use('metall', DARK).cylinder(0.95, 0.9, 0.14, 26, { at: [0, 0.94, 0] });
  // Generator mit Lüftung, Kabel zum Werfer und Ersatzkästen
  m.use('lack', s.gun, 0.92).box(0.95, 0.7, 0.62, { at: [-1.25, 0.2, -1.4], bevel: 0.04 });
  for (let i = 0; i < 5; i++) m.use('metall', DARK).box(0.05, 0.42, 0.03, { at: [-1.55 + i * 0.15, 0.34, -1.08], bevel: 0 });
  m.use('metall', STEEL).cylinder(0.05, 0.05, 0.4, 8, { at: [-1.55, 0.88, -1.5] });
  m.use('gummi', '#1c1c1c').rod([-0.85, 0.24, -1.25], [-0.6, 0.24, -0.85], 0.04, 6);
  for (let i = 0; i < 3; i++) m.use('lack', '#c9c4ae', 1 - i * 0.05).box(1.25, 0.24, 0.42, { at: [1.1, 0.2 + i * 0.25, -1.45], rot: [0, (i - 1) * 0.05, 0], bevel: 0.03 });
  // Radarmast
  m.use('metall', STEEL).cylinder(0.12, 0.08, 1.5, 10, { at: [1.45, 0.2, 1.35] });
  const arms = armsOf(s.look);
  if (arms) radarHead(m, arms, 1.45, 1.55, 1.38, 1, -0.3);
  else m.use('lack', '#c3c7bf').box(0.82, 0.62, 0.1, { at: [1.45, 1.55, 1.38], rot: [-0.3, 0.5, 0], bevel: 0.03 });
  if (!arms) m.use('lack', s.gun, 0.8).box(0.5, 0.36, 0.2, { at: [1.4, 1.62, 1.26], rot: [-0.3, 0.5, 0], bevel: 0.03 });
  if (!arms) for (let i = 0; i < 4; i++) m.use('metall', DARK).box(0.7, 0.015, 0.02, { at: [1.47, 1.68 + i * 0.13, 1.42 - i * 0.035], rot: [-0.3, 0.5, 0], bevel: 0 });
  if (s.look === 'grf') camoNet(m, -1.15, 1.9, 1.05, 1.3, 1.4, ['#8b7a4a', '#6d6238']);
  else floodlight(m, -1.55, 1.5, 1.9);

  const top = new Mesh();
  top.use('metall', STEEL).cylinder(0.86, 0.82, 0.12, 24);
  top.use('lack', s.gun).box(1.35, 0.34, 1.5, { at: [0, 0.1, -0.1], top: [0.92, 0.9], bevel: 0.05 });
  for (const x of SIDES) {
    top.use('lack', s.gun, 0.95).box(0.18, 1.15, 0.85, { at: [x * 0.98, 0.15, -0.2], top: [1, 0.45], bevel: 0.03 });
    top.use('metall', STEEL).cylinder(0.17, 0.17, 0.1, 16, { at: [x * 1.12, 1.06, -0.2], rot: [0, 0, (-x * PI) / 2] });
    // Hydraulikzylinder, die den Kasten aufstellen
    top.use('metall', '#c7ccce').rod([x * 0.5, 0.42, 0.62], [x * 0.5, 1.25, 0.12], 0.055, 8);
    top.use('metall', DARK).rod([x * 0.5, 0.4, 0.64], [x * 0.5, 0.85, 0.36], 0.085, 8);
  }

  const gun = new Mesh();
  const paint = s.look === 'usa' ? '#cdc6ad' : s.look === 'grf' ? '#8a7a52' : s.gun;
  if (arms) launcher(gun, arms, arms.shield, { y: 0.07, w: 0.86, h: 0.67, z0: -1.4, z1: 1.14, paint: s.look === 'usa' ? '#cdc6ad' : 'H', color: s.gun });
  else plainShield(gun, paint);
  const at: P3 = [0, 1.08, 0];
  const gunAt: P3 = [0, 1.1, -0.2];
  return staged({
    name: nameOf(s, 'abfang'), parts: [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }, { name: 'gun', mesh: gun, at: gunAt }],
    surface: surface(s, {
      place: { top: at, gun: [0, 2.18, -0.2] }, alone: ['gun'], soot: [{ part: 'gun', at: [0, 2.2, -1.7], radius: 1, strength: 0.75 }],
      decals: arms ? [] : [band('gun', [0, 2.92, -0.55], [1.5, 0.2], [0, 1, 0])],
    }),
  }, 'abfang', s.look);
}

function plainShield(gun: Mesh, paint: string): void {
  gun.use('lack', paint).box(1.72, 1.34, 2.5, { at: [0, -0.6, -0.15], bevel: 0.05 });
  for (const z of [-1.0, -0.15, 0.7]) gun.use('metall', DARK).box(1.8, 1.42, 0.09, { at: [0, -0.64, z], bevel: 0.015 });
  gun.use('lack', 'T', 0.95).box(1.78, 1.4, 0.16, { at: [0, -0.63, 0.32], bevel: 0.02 });
  for (let i = 0; i < 20; i++) {
    const [x, y] = [((i % 5) - 2) * 0.325, ((i / 5) | 0) * 0.31 - 0.4];
    gun.use('metall', STEEL).box(0.28, 0.27, 0.08, { at: [x, y - 0.135, 1.1], bevel: 0.01 });
    gun.use('metall', HOLE).cylinder(0.105, 0.105, 0.014, 12, { at: [x, y, 1.185], rot: FORWARD, bevel: 0 });
    // Manche Rohre zeigen die helle Spitze der Rakete
    if ((i * 7) % 5 < 3) gun.use('lack', '#e9e6da').lathe([[0.07, 0], [0.05, 0.06], [0, 0.13]], 10, { at: [x, y, 1.17], rot: FORWARD });
    gun.use('metall', '#17150f').cylinder(0.09, 0.11, 0.05, 8, { at: [x, y, -1.44], rot: FORWARD, bevel: 0 });
  }
}

/* ---------- Schnellfeuerstellung ---------- */

/** Gepanzerter Drehturm mit sechs rotierenden Rohren, Munitionstrommeln an beiden Seiten. */
function rotarySite(s: Style): ModelSource {
  const m = new Mesh();
  ground(m, s, 3.7);
  plinth(m, s, 1.35, 0.92);
  m.use('metall', DARK).cylinder(0.94, 0.9, 0.12, 26, { at: [0, 1.34, 0] });
  if (s.look !== 'grf') {
    sandbags(m, -1.55, 1.55, -0.35, 1.72, 3);
    sandbags(m, 0.35, 1.72, 1.55, 1.55, 3);
    // Leiter und Tür
    m.use('metall', '#59625f').box(0.55, 0.85, 0.08, { at: [0, 0.2, -1.22], rot: [0.12, 0, 0], bevel: 0.03 });
  }
  for (const x of SIDES) {
    crate(m, x * 1.4, 0.2, -1.3, 0.42, x * 0.25, '#5f5a3e');
    for (let i = 0; i < 4; i++) m.use('metall', '#b08a3c').box(0.05, 0.05, 0.22, { at: [x * (1.0 + i * 0.09), 0.2 + (i % 2) * 0.05, -1.62], rot: [0, i * 0.5, 0], bevel: 0 });
  }

  const top = new Mesh();
  top.use('metall', STEEL).cylinder(0.88, 0.84, 0.12, 24);
  const arms = armsOf(s.look);
  if (arms) gatlingTurret(top, arms, s.gun);
  else plainTurret(top, s);

  const gun = new Mesh();
  gatling(gun, s.look);
  const at: P3 = [0, 1.46, 0];
  const gunAt: P3 = [0, 0.7, 0.5];
  return staged({
    name: nameOf(s, 'schnellfeuer'), parts: [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }, { name: 'gun', mesh: gun, at: gunAt }],
    surface: surface(s, {
      place: { top: at, gun: [0, 2.16, 0.5] }, alone: ['gun'], soot: [{ part: 'gun', at: [0, 2.16, 2.6], radius: 0.6, strength: 0.85 }],
      decals: [band('top', [0, 2.67, -0.62], [0.85, 0.16], [0, 1, 0])],
    }),
  }, 'schnellfeuer', s.look);
}

function plainTurret(top: Mesh, s: Style): void {
  // Facettierter Turm mit Sehschlitzen
  top.use('lack', s.gun).loft(rect(0, -0.15, 1.75, 1.75), 0.1, rect(0, -0.25, 1.2, 1.15), 1.2, { bevel: 0.08 });
  top.use('metall', DARK).box(0.8, 0.5, 0.1, { at: [0, 0.42, 0.56], rot: [-0.28, 0, 0], bevel: 0.02 });
  for (const x of SIDES) {
    top.use('lack', s.gun, 0.86).cylinder(0.42, 0.42, 0.42, 20, { at: [x * 0.72, 0.62, -0.35], rot: [0, 0, (-x * PI) / 2], bevel: 0.04 });
    top.use('metall', STEEL).cylinder(0.2, 0.2, 0.03, 16, { at: [x * 1.14, 0.62, -0.35], rot: [0, 0, (-x * PI) / 2], bevel: 0 });
    // Nebelwerfer
    for (let i = 0; i < 3; i++) top.use('metall', DARK).cylinder(0.06, 0.06, 0.24, 8, { at: [x * (0.62 + i * 0.13), 0.98 - i * 0.05, 0.12], rot: [0.9, x * 0.3, 0], bevel: 0 });
  }
  top.use('metall', STEEL).cylinder(0.2, 0.17, 0.2, 12, { at: [-0.28, 1.18, -0.35] });
  top.use('glas', '#2f6f8c').box(0.2, 0.12, 0.03, { at: [-0.28, 1.23, -0.16], bevel: 0 });
  top.use('metall', DARK).rod([0.4, 1.15, -0.65], [0.44, 2.2, -0.75], 0.014, 4);
}

/** Rohrbündel: je nach Land vier, sechs oder acht Rohre, manche mit Kühlmantel. */
function gatling(gun: Mesh, look: Style['look']): void {
  const n = ({ europa: 4, japan: 4, afrika: 4, russland: 8, indien: 8, suedamerika: 5, arabien: 5 } as Partial<Record<Style['look'], number>>)[look] ?? 6;
  if (look === 'europa' || look === 'japan' || look === 'indien') gun.use('metall', '#59605f').cylinder(0.3, 0.3, 1.0, look === 'japan' ? 8 : 20, { at: [0, 0, 0.4], rot: FORWARD, bevel: 0.03 });
  gun.use('metall', '#4c5255').cylinder(0.33, 0.33, 0.6, 20, { at: [0, 0, -0.1], rot: FORWARD, bevel: 0.03 });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2;
    gun.use('metall', '#33383b').cylinder(0.065, 0.058, 1.75, 10, { at: [cos(a) * 0.19, sin(a) * 0.19, 0.4], rot: FORWARD, bevel: 0 });
    gun.use('metall', HOLE).cylinder(0.036, 0.036, 0.01, 8, { at: [cos(a) * 0.19, sin(a) * 0.19, 2.15], rot: FORWARD, bevel: 0 });
  }
  for (const z of [0.75, 1.3, 1.92]) gun.use('metall', '#6d7476').cylinder(0.275, 0.275, 0.09, 20, { at: [0, 0, z], rot: FORWARD, bevel: 0.01 });
  gun.use('metall', STEEL).cylinder(0.06, 0.06, 1.6, 8, { at: [0, 0, 0.4], rot: FORWARD });
}

/* ---------- Panzerabwehr ---------- */

/** Zwei schwere Zwillingswerfer an einem drehbaren Mittelteil mit Zielkamera, davor eine schräge Schutzwand. */
function antiTankSite(s: Style): ModelSource {
  const m = new Mesh();
  ground(m, s, 3.7);
  plinth(m, s, 1.5, 0.85);
  m.use('metall', DARK).cylinder(0.86, 0.82, 0.12, 26, { at: [0, 1.49, 0] });
  // Panzersperren vor der Stellung
  for (const x of [-1.25, 0, 1.25]) m.group({ at: [x, 0.42, 1.52], rot: [0, x * 0.7 + 0.3, 0] }, () => {
    const beam = s.look === 'grf' ? '#6b4a32' : '#5c6468';
    for (const r of [[0.95, 0, 0.6], [-0.95, 0.5, 0.6], [0, 0, -0.95]] as P3[]) m.use('metall', beam).box(0.17, 1.05, 0.17, { at: [0, -0.32, 0], rot: r, bevel: 0.02 });
  });
  for (let i = 0; i < 3; i++) m.use('lack', '#6c6a4c', 0.95 + i * 0.05).cylinder(0.14, 0.14, 1.3, 12, { at: [-1.5, 0.35 + (i === 2 ? 0.25 : 0), -1.55 + (i === 2 ? 0.15 : i * 0.3)], rot: [0, 0, -PI / 2] });
  if (s.look === 'grf') barrel(m, 1.5, -1.4, '#6e3a28');
  else crate(m, 1.4, 0.2, -1.4, 0.5, 0.2, '#5f5a3e');

  const top = new Mesh();
  top.use('metall', STEEL).cylinder(0.8, 0.76, 0.12, 24);
  top.use('lack', s.gun).box(0.72, 1.35, 1.15, { at: [0, 0.1, -0.15], top: [0.8, 0.7], bevel: 0.06 });
  top.use('lack', s.gun, 0.92).box(1.15, 0.3, 1.3, { at: [0, 0.1, -0.15], bevel: 0.05 });
  // Zielkamera oben auf dem Mittelteil
  top.use('metall', '#3a3f42').box(0.46, 0.34, 0.5, { at: [0, 1.5, -0.1], bevel: 0.05 });
  top.use('glas', '#2f6f8c').cylinder(0.11, 0.11, 0.03, 14, { at: [-0.1, 1.67, 0.15], rot: FORWARD, bevel: 0 });
  top.use('licht', '#ff6a4a', 1, 0.9).cylinder(0.05, 0.05, 0.03, 10, { at: [0.12, 1.67, 0.15], rot: FORWARD, bevel: 0 }).set({ glow: 0 });
  top.use('metall', DARK).rod([0.15, 1.8, -0.3], [0.18, 2.6, -0.38], 0.014, 4);

  const gun = new Mesh();
  gun.use('metall', STEEL).cylinder(0.13, 0.13, 1.3, 14, { at: [0.65, 0, 0], rot: [0, 0, PI / 2] });
  const arms = armsOf(s.look);
  arms?.extra?.(top, 2.0, 0.95);
  if (arms) for (const x of SIDES) launcher(gun, arms, arms.tank, { x: x * 0.64, y: 0, w: 'ring' in arms.tank ? 0.5 : arms.tank[0] === arms.tank[1] && arms.tank[0] === 1 ? 0.34 : arms.tank[0] === 2 ? 0.42 : 0.24, h: 'ring' in arms.tank || arms.tank[1] === 2 ? 0.46 : 0.34, z0: -1.05, z1: 1.3, paint: s.look === 'usa' ? '#cdc6ad' : 'H', color: s.gun });
  else for (const x of SIDES) for (const y of [-0.24, 0.24]) {
    const cx = x * 0.62;
    gun.use('lack', s.look === 'usa' ? '#cdc6ad' : s.gun, y > 0 ? 1.06 : 0.96).cylinder(0.215, 0.215, 2.3, 18, { at: [cx, y, -1.0], rot: FORWARD, bevel: 0.02 });
    for (const z of [-0.85, 0.15, 1.1]) gun.use('metall', DARK).cylinder(0.235, 0.235, 0.09, 18, { at: [cx, y, z], rot: FORWARD, bevel: 0.01 });
    gun.use('metall', HOLE).cylinder(0.165, 0.165, 0.014, 16, { at: [cx, y, 1.3], rot: FORWARD, bevel: 0 });
    gun.use('lack', '#d8d3c2').lathe([[0.13, 0], [0.11, 0.09], [0.05, 0.22], [0, 0.26]], 14, { at: [cx, y, 1.22], rot: FORWARD });
    gun.use('metall', '#17150f').cylinder(0.12, 0.17, 0.12, 14, { at: [cx, y, -1.1], rot: FORWARD, bevel: 0 });
  }
  if (!arms) for (const x of SIDES) gun.use('lack', 'T', 0.95).box(0.5, 1.0, 0.14, { at: [x * 0.62, -0.5, 0.55], bevel: 0.03 });
  const at: P3 = [0, 1.61, 0];
  const gunAt: P3 = [0, 1.05, 0.05];
  return staged({
    name: nameOf(s, 'pak'), parts: [{ name: 'body', mesh: m }, { name: 'top', mesh: top, at }, { name: 'gun', mesh: gun, at: gunAt }],
    surface: surface(s, { place: { top: at, gun: [0, 2.66, 0.05] }, alone: ['gun'], soot: [{ part: 'gun', at: [0, 2.7, -1.2], radius: 0.9, strength: 0.8 }], decals: [] }),
  }, 'pak', s.look);
}

/* ---------- Startrampe ---------- */

/** Langstreckenrakete mit Stufen, Flossen und Nutzlastspitze, zeigt nach oben. */
function missile(m: Mesh, x: number, y: number, z: number, s: Style): void {
  const skin = s.look === 'grf' ? '#8a7a52' : s.look === 'china' ? '#dedbd0' : '#d9d6c8';
  m.use('lack', skin).cylinder(0.3, 0.3, 2.7, 22, { at: [x, y, z], bevel: 0.01 });
  m.use('lack', s.look === 'grf' ? '#93432c' : '#3b4144').cylinder(0.308, 0.308, 0.12, 22, { at: [x, y + 1.05, z], bevel: 0 }).cylinder(0.308, 0.308, 0.08, 22, { at: [x, y + 2.0, z], bevel: 0 });
  m.use('lack', 'T', 0.95).cylinder(0.31, 0.31, 0.24, 22, { at: [x, y + 2.42, z], bevel: 0 });
  m.use('lack', s.look === 'grf' ? '#5f5a3e' : '#a5462e').lathe([[0.3, 0], [0.285, 0.25], [0.2, 0.65], [0.08, 0.98], [0, 1.08]], 22, { at: [x, y + 2.7, z] });
  m.use('metall', '#2a2724').cylinder(0.2, 0.27, 0.2, 18, { at: [x, y - 0.2, z], bevel: 0 });
  for (let k = 0; k < 4; k++) m.use('blech', '#8d9392').box(0.03, 0.55, 0.34, { at: [x + sin((k * PI) / 2 + PI / 4) * 0.42, y + 0.02, z + cos((k * PI) / 2 + PI / 4) * 0.42], rot: [0, (k * PI) / 2 + PI / 4, 0], top: [1, 0.5], bevel: 0 });
}

/** Drei Raketen über Flammenschächten, dazwischen Versorgungstürme, dahinter Leitbunker und Tanks. */
function launchPad(s: Style): ModelSource {
  const m = new Mesh();
  ground(m, s, 7.7);
  const steel = s.look === 'grf' ? '#6b4a32' : '#8b9296';
  // Startplattform mit Flammenschächten
  m.use('beton', s.stone).box(6.6, 0.55, 3.0, { at: [0, 0.2, 0.9], top: [0.97, 0.94], bevel: 0.08 });
  for (const x of [-2.1, 0, 2.1]) {
    m.use('beton', CONCRETE_DARK).cylinder(0.82, 0.82, 0.05, 28, { at: [x, 0.74, 0.9], bevel: 0 });
    m.use('metall', '#141414').cylinder(0.52, 0.52, 0.03, 24, { at: [x, 0.78, 0.9], bevel: 0 });
    m.use('metall', '#141414').box(0.8, 0.34, 0.06, { at: [x, 0.28, 2.38], rot: [-0.06, 0, 0], bevel: 0 });
    for (let k = 0; k < 4; k++) m.use('metall', steel).box(0.14, 0.34, 0.14, { at: [x + sin((k * PI) / 2) * 0.46, 0.76, 0.9 + cos((k * PI) / 2) * 0.46], bevel: 0.02 });
    missile(m, x, 1.18, 0.9, s);
    // Versorgungsturm mit Streben und Armen
    const [tx, tz] = [x - 0.95, 0.35];
    for (const a of SIDES) for (const b of SIDES) m.use('metall', steel).rod([tx + a * 0.17, 0.75, tz + b * 0.17], [tx + a * 0.17, 4.6, tz + b * 0.17], 0.035, 5);
    for (let i = 0; i < 6; i++) for (const a of SIDES) {
      m.use('metall', steel).rod([tx - 0.17 * a, 0.85 + i * 0.62, tz + 0.17 * a], [tx + 0.17 * a, 1.45 + i * 0.62, tz + 0.17 * a], 0.022, 4);
      m.rod([tx + 0.17 * a, 0.85 + i * 0.62, tz - 0.17 * a], [tx + 0.17 * a, 1.45 + i * 0.62, tz + 0.17 * a], 0.022, 4);
    }
    for (const y of [2.1, 3.4]) m.use('lack', s.trim).box(0.6, 0.09, 0.14, { at: [tx + 0.42, y, tz + 0.2], rot: [0, -0.5, 0], bevel: 0.01 });
    m.use('licht', '#ff4a3a', 1, 1.2).cylinder(0.06, 0.06, 0.1, 8, { at: [tx, 4.62, tz], bevel: 0 }).set({ glow: 0 });
  }
  warningStripes(m, 6.6, 2.75);
  // Leitbunker hinten
  if (s.look === 'grf') {
    m.use('beton', s.wall).box(3.4, 1.35, 1.7, { at: [-1.5, 0.2, -2.35], top: [0.94, 0.9], bevel: 0.1 });
    m.use('holz', '#6e5333').box(3.7, 0.14, 2.0, { at: [-1.5, 1.55, -2.35], bevel: 0.03 });
    camoNet(m, 2.2, 2.0, -2.3, 2.3, 2.0, ['#8b7a4a', '#6d6238']);
  } else if (!controlHouse(m, s)) {
    m.use('beton', s.wall).box(3.6, 1.35, 1.8, { at: [-1.5, 0.2, -2.35], top: [0.92, 0.86], bevel: 0.1 });
    m.use('beton', s.roof).box(3.5, 0.18, 1.75, { at: [-1.5, 1.55, -2.35], bevel: 0.05 });
    m.use('glas', '#2f6f8c').box(1.9, 0.26, 0.05, { at: [-1.8, 1.05, -1.5], rot: [-0.1, 0, 0], bevel: 0 });
    cooler(m, -2.4, 1.73, -2.4, 0.9);
  }
  m.use('metall', '#59625f').box(0.62, 0.95, 0.06, { at: [-0.35, 0.2, -1.47], rot: [-0.08, 0, 0], bevel: 0.02 });
  // Treibstofftanks mit Leitungen
  const spheres = ['russland', 'arabien', 'suedamerika'].includes(s.look);
  for (const x of [1.35, 2.75]) if (spheres) {
    m.use('lack', '#d3d5cf').lathe(Array.from({ length: 11 }, (_, i): P2 => [Math.max(0.01, sin((i / 10) * PI)) * 0.62, -cos((i / 10) * PI) * 0.62]), 22, { at: [x, 1.12, -2.45] });
    m.use('lack', s.trim).cylinder(0.635, 0.635, 0.1, 22, { at: [x, 1.07, -2.45], bevel: 0 });
    for (let i = 0; i < 6; i++) m.use('metall', STEEL).rod([x + sin(i * 1.047) * 0.58, 0.2, -2.45 + cos(i * 1.047) * 0.58], [x + sin(i * 1.047) * 0.58, 1.12, -2.45 + cos(i * 1.047) * 0.58], 0.04, 5);
    m.rod([x, 0.42, -1.95], [x, 0.42, -0.6], 0.06, 7);
  } else {
    m.use('blech', '#d3d5cf').cylinder(0.52, 0.52, 1.5, 22, { at: [x, 0.35, -2.45], bevel: 0.05 }).lathe([[0.52, 0], [0.4, 0.17], [0, 0.26]], 22, { at: [x, 1.83, -2.45] });
    m.use('lack', s.trim).cylinder(0.53, 0.53, 0.16, 22, { at: [x, 1.15, -2.45], bevel: 0 });
    m.use('metall', STEEL).rod([x, 0.42, -1.95], [x, 0.42, -0.6], 0.06, 7);
  }
  flag(m, -3.35, -3.35, 0.2, 4);
  return staged({ name: nameOf(s, 'rampe'), parts: [{ name: 'body', mesh: m }], surface: surface(s, { decals: [...(['', 'usa', 'china', 'grf'].includes(s.look) ? [band('body', [-1.5, 1.42, -1.48], [2.6, 0.16])] : [])], soot: [0, 1, 2].map((i) => ({ part: 'body', at: [-2.1 + i * 2.1, 0.8, 1.5] as P3, radius: 1.2, strength: 0.7 })) }) }, 'rampe', s.look);
}

export const defenceSources = (s: Style): Record<string, () => ModelSource> => ({
  [nameOf(s, 'abfang')]: () => interceptorSite(s), [nameOf(s, 'schnellfeuer')]: () => rotarySite(s), [nameOf(s, 'pak')]: () => antiTankSite(s), [nameOf(s, 'rampe')]: () => launchPad(s),
});
