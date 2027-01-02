/**
 * Handelsgebäude je Land. Was dort steht, passt zum Namen in `src/data/countries.ts`: Basar, Rohstoffbörse, Logistikzentrum,
 * Ölhandel, Technologiepark, Textilhandel, Elektronikwerk, Karawanserei, Kaffeehandel.
 */
import type { Look } from '../../src/data/construction.ts';
import { barrel, cooler, crate, pipe } from './buildings.ts';
import { cap, dome, hip, type Kit, parapet } from './kit.ts';
import type { Kind, Mesh, P2, P3, Paint } from './mesh.ts';

const PI = Math.PI;
const DARK = '#26282a';
const STEEL = '#656b6e';
const WHITE = '#e6e7e2';
const SIDES = [-1, 1] as const;
const FORWARD: P3 = [PI / 2, 0, 0];
const ALONG: P3 = [0, 0, -PI / 2];
const Y = 0.2;

const turn = (i: number, n: number, r: number): P2 => [Math.sin((i / n) * PI * 2) * r, Math.cos((i / n) * PI * 2) * r];

/** Platte mit Umriss in x und y, von `z` aus nach vorn. */
function plate(m: Mesh, shape: P2[], z: number, depth: number): void {
  const flat = shape.map(([x, y]): P2 => [x, -y]);
  m.loft(flat, 0, flat, depth, { at: [0, 0, z], rot: FORWARD, bevel: 0 });
}

/** Offener Ladenbogen: dunkle Öffnung mit Licht, Rahmen und Ware davor. */
function shop(m: Mesh, x: number, z: number, w: number, h: number, frame: Paint, light: string, arch = true): void {
  const top: P2[] = arch ? Array.from({ length: 9 }, (_, i): P2 => [x + Math.cos((i / 8) * PI) * w * 0.5, Y + h * 0.62 + Math.sin((i / 8) * PI) * h * 0.38]) : [[x + w / 2, Y + h], [x - w / 2, Y + h]];
  m.use('glas', '#1d1712');
  plate(m, [[x - w / 2, Y], [x + w / 2, Y], ...top], z, 0.03);
  m.use('licht', light, 1, 0.7).box(w * 0.7, h * 0.3, 0.02, { at: [x, Y + h * 0.34, z + 0.03], bevel: 0 }).set({ glow: 0 });
  m.use('beton', frame);
  for (let i = 1; i < top.length; i++) m.rod([top[i - 1]![0], top[i - 1]![1], z + 0.05], [top[i]![0], top[i]![1], z + 0.05], 0.045, 5);
  for (const d of SIDES) m.rod([x + (d * w) / 2, Y, z + 0.05], [x + (d * w) / 2, arch ? Y + h * 0.62 : Y + h, z + 0.05], 0.045, 5);
}

/** Gestreifte Markise. */
function awning(m: Mesh, x: number, y: number, z: number, w: number, a: Paint, b: Paint, deep = 0.75): void {
  const n = Math.max(4, Math.round(w / 0.24));
  for (let i = 0; i < n; i++) m.use('stoff', i % 2 ? a : b).box(w / n + 0.005, 0.03, deep, { at: [x - w / 2 + ((i + 0.5) * w) / n, y, z + deep / 2], rot: [0.38, 0, 0], bevel: 0 });
  for (const d of SIDES) m.use('holz', '#6e5333').rod([x + (d * w) / 2, Y, z + deep * 0.95], [x + (d * w) / 2, y - 0.12, z + deep * 0.95], 0.03, 5);
}

/** Flache Kiste mit bunter Ware: Obst, Gewürze oder Tücher. */
function goods(m: Mesh, x: number, z: number, w: number, colors: readonly string[]): void {
  m.use('holz', '#8a6a42').box(w, 0.34, 0.44, { at: [x, Y, z], top: [1.06, 1.1], bevel: 0.01 });
  colors.forEach((c, i) => m.use('stoff', c).lathe([[0.15, 0], [0.11, 0.09], [0, 0.2]], 9, { at: [x - w / 2 + ((i + 0.5) * w) / colors.length, Y + 0.33, z], scale: Math.min(1, w / colors.length / 0.28) }));
}

const sack = (m: Mesh, x: number, y: number, z: number, i: number, paint = '#b39a6c'): void => void m.use('stoff', paint, 0.9 + (i % 3) * 0.08).lathe([[0.15, 0], [0.19, 0.1], [0.17, 0.24], [0.07, 0.32], [0.1, 0.36]], 9, { at: [x, y, z], rot: [0, i, 0] });

/** Lastwagen: Fahrerhaus nach +z, Aufbau dahinter. */
function truck(m: Mesh, at: P3, angle: number, cab: Paint, load: (m: Mesh) => void): void {
  m.group({ at, rot: [0, angle, 0] }, () => {
    m.use('metall', DARK).box(0.6, 0.12, 2.1, { at: [0, 0.22, -0.2], bevel: 0.02 });
    m.use('lack', cab).box(0.82, 0.78, 0.66, { at: [0, 0.24, 0.72], top: [0.94, 0.82], bevel: 0.07 });
    m.use('glas', '#15262d').box(0.7, 0.28, 0.03, { at: [0, 0.64, 1.02], rot: [-0.16, 0, 0], bevel: 0 });
    for (const d of SIDES) for (const z of [0.72, -0.45, -0.92]) m.use('gummi', '#1b1a18').cylinder(0.2, 0.2, 0.15, 12, { at: [d * 0.36 - 0.075, 0.2, z], rot: ALONG });
    load(m);
  });
}

/* ---------- Länder ---------- */

/** Türkei: überdachter Basar mit sechs Kuppeln, Ladenbögen, Markisen, Gewürzen und Teppichen. */
function bazaar(m: Mesh, k: Kit): void {
  m.use('beton', k.wall).box(5.1, 1.75, 2.9, { at: [0, Y, -1.1], bevel: 0.04 });
  m.use('beton', k.stone, 1.08).box(5.3, 0.14, 3.1, { at: [0, Y + 1.72, -1.1], bevel: 0.03 });
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    const [x, z] = [-1.7 + i * 1.7, -1.8 + j * 1.4];
    m.use('beton', k.wall).cylinder(0.68, 0.66, 0.2, 16, { at: [x, Y + 1.84, z], bevel: 0 });
    cap(k, m, x, Y + 2.03, z, 0.64, 20);
  }
  m.use('beton', k.wall).box(1.5, 2.35, 0.34, { at: [0, Y, 0.42], bevel: 0.03 });
  m.use('beton', k.trim).box(1.62, 0.12, 0.42, { at: [0, Y + 2.33, 0.42], bevel: 0.02 });
  shop(m, 0, 0.6, 1.05, 1.75, k.trim, k.light);
  for (const x of [-1.95, 1.95]) for (const d of SIDES) shop(m, x + d * 0.5, 0.36, 0.78, 1.15, k.stone, k.light);
  for (const d of SIDES) for (let i = 0; i < 3; i++) m.group({ at: [d * 2.56, 0, -1.9 + i * 0.85], rot: [0, (d * PI) / 2, 0] }, () => shop(m, 0, 0, 0.6, 1.05, k.stone, k.light));
  awning(m, -1.95, 1.5, 0.45, 1.9, '#b23a2c', '#ead9b4');
  awning(m, 1.95, 1.5, 0.45, 1.9, '#2f6f7a', '#ead9b4');
  goods(m, -1.95, 1.2, 1.5, ['#c8622a', '#d9a52c', '#8f2f22', '#6d7f35', '#b5742c']);
  goods(m, 1.95, 1.2, 1.5, ['#7f9a3c', '#c23a2a', '#e0b23a', '#8a4a6a', '#d07a2c']);
  // Teppiche: aufgerollt und über der Leine
  for (let i = 0; i < 4; i++) m.use('stoff', ['#a3342c', '#2f5470', '#b8862e', '#6a2f45'][i]!).cylinder(0.11, 0.11, 0.9, 10, { at: [-0.1 + (i % 3) * 0.24 - 0.12, Y + 0.11 + Math.floor(i / 3) * 0.2, 1.5], rot: FORWARD });
  m.use('holz', '#6e5333').rod([0.9, Y, 2.2], [0.9, 1.35, 2.2], 0.035, 5).rod([2.4, Y, 2.2], [2.4, 1.35, 2.2], 0.035, 5).rod([0.9, 1.32, 2.2], [2.4, 1.32, 2.2], 0.025, 5);
  for (let i = 0; i < 2; i++) {
    m.use('stoff', i ? '#2f5470' : '#a3342c').box(0.62, 0.95, 0.05, { at: [1.28 + i * 0.74, 0.37, 2.2], bevel: 0 });
    m.use('stoff', '#e2c98f').box(0.44, 0.06, 0.06, { at: [1.28 + i * 0.74, 0.5, 2.2], bevel: 0 }).box(0.44, 0.06, 0.06, { at: [1.28 + i * 0.74, 1.12, 2.2], bevel: 0 }).box(0.24, 0.24, 0.06, { at: [1.28 + i * 0.74, 0.72, 2.2], rot: [0, 0, PI / 4], bevel: 0 });
  }
  for (let i = 0; i < 3; i++) m.use('metall', '#b5763a').lathe([[0.09, 0], [0.15, 0.12], [0.07, 0.28], [0.1, 0.34]], 10, { at: [-1.1 + i * 0.3, Y, 2.1] });
}

/** Russland: Börse mit Säulen und Giebel, daneben Halden aus Kohle und Erz mit Förderband. */
function exchange(m: Mesh, k: Kit): void {
  for (let i = 0; i < 3; i++) m.use('beton', k.stone, 1.05).box(3.5 - i * 0.2, 0.13, 3.3 - i * 0.24, { at: [-0.85, Y + i * 0.12, -0.9], bevel: 0.01 });
  m.use('beton', k.wall).box(2.9, 2.2, 2.1, { at: [-0.85, 0.5, -1.3], bevel: 0.03 });
  for (let i = 0; i < 6; i++) m.use('beton', WHITE).cylinder(0.14, 0.12, 2.0, 12, { at: [-2.15 + i * 0.52, 0.55, 0.25], bevel: 0.02 }).box(0.36, 0.1, 0.36, { at: [-2.15 + i * 0.52, 2.5, 0.25], bevel: 0.02 });
  m.use('beton', k.stone, 1.1).box(3.2, 0.24, 2.9, { at: [-0.85, 2.6, -0.9], bevel: 0.03 });
  m.use('beton', k.wall);
  plate(m, [[-2.45, 2.84], [0.75, 2.84], [-0.85, 3.6]], 0.2, 0.28);
  m.use('metall', k.gold).cylinder(0.24, 0.24, 0.06, 16, { at: [-0.85, 3.12, 0.48], rot: FORWARD });
  for (const d of SIDES) m.use('blech', k.roof).box(1.95, 0.1, 3.05, { at: [-0.85 + d * 0.83, 3.2, -0.9], rot: [0, 0, -d * 0.443], bevel: 0.01 });
  for (let i = 0; i < 4; i++) m.use('licht', k.light, 1, 0.6).box(0.36, 1.1, 0.03, { at: [-1.9 + i * 0.7, 0.95, -0.24], bevel: 0 }).set({ glow: 0 });
  // Halden in Betonboxen
  for (const [z, paint, high] of [[-1.9, '#1f1f20', 1.0], [-0.35, '#8a4a2c', 0.85], [1.15, '#b59a62', 0.75]] as const) {
    m.use('beton', k.stone).box(1.55, 0.75, 0.12, { at: [1.85, Y, z - 0.72], bevel: 0.02 });
    m.use('erde', paint).lathe([[0.74, 0], [0.55, high * 0.35], [0.22, high * 0.85], [0, high]], 11, { at: [1.85, Y, z] });
    for (let i = 0; i < 7; i++) m.box(0.13, 0.11, 0.12, { at: [1.85 + Math.sin(i * 2.4) * 0.66, Y, z + Math.cos(i * 2.4) * 0.6], rot: [0, i, 0], bevel: 0.03 });
  }
  m.use('beton', k.stone).box(0.12, 0.75, 4.6, { at: [2.62, Y, -0.35], bevel: 0.02 });
  m.group({ at: [1.05, 0, -1.9], rot: [0, 0, 0] }, () => {
    m.use('metall', '#c49a2e').rod([-0.4, 0.45, 1.6], [0.75, 2.1, 0], 0.06, 5).rod([-0.1, 0.45, 1.8], [1.05, 2.1, 0.2], 0.06, 5);
    for (let i = 1; i < 4; i++) m.use('gummi', '#232323').rod([-0.4 + i * 0.075, 0.5, 1.6 + i * 0.05], [0.75 + i * 0.075, 2.15, i * 0.05], 0.055, 5);
    for (let i = 0; i < 5; i++) m.use('erde', '#1f1f20').lathe([[0.1, 0], [0.06, 0.07], [0, 0.1]], 7, { at: [-0.15 + i * 0.22, 0.68 + i * 0.315, 1.55 - i * 0.3] });
    for (const z of [0.1, 1.0]) m.use('metall', STEEL).rod([0.5 - z * 0.5, Y, z], [0.75 - z * 0.7, 2.0 - z * 1.0, z], 0.045, 5);
  });
  for (let i = 0; i < 6; i++) m.use('metall', '#c9a44a').box(0.42, 0.12, 0.2, { at: [-1.9 + (i % 3) * 0.46, Y + Math.floor(i / 3) * 0.13, 1.7], top: [0.85, 0.75], bevel: 0.01 });
  for (let i = 0; i < 4; i++) m.use('metall', '#a9adad').cylinder(0.13, 0.13, 1.1, 10, { at: [-0.3 + i * 0.27, Y + 0.13, 1.5], rot: FORWARD });
}

/** Europa: weißes Hochregallager mit Glasecke, Laderampen und zwei Sattelzügen. */
function logistics(m: Mesh, k: Kit): void {
  m.use('blech', WHITE).box(3.3, 2.9, 2.3, { at: [-0.85, Y, -1.4], bevel: 0.04 });
  for (let i = 0; i < 13; i++) m.use('blech', '#cfd3d1').box(0.04, 2.75, 0.04, { at: [-2.4 + i * 0.26, Y, -0.24], bevel: 0 });
  m.use('lack', 'T').box(3.34, 0.3, 2.34, { at: [-0.85, Y + 2.35, -1.4], bevel: 0.01 });
  m.use('glas', '#356c7c').box(1.75, 2.1, 2.6, { at: [1.65, Y, -1.25], bevel: 0.03 });
  for (let i = 0; i < 4; i++) m.use('metall', WHITE).box(1.8, 0.07, 2.65, { at: [1.65, Y + i * 0.69, -1.25], bevel: 0 });
  for (const [x, z] of [[0.8, 0.06], [1.65, 0.06], [2.5, 0.06], [2.5, -2.53], [2.5, -1.25]] as const) m.rod([x, Y, z], [x, 2.35, z], 0.04, 5);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) m.use('glas', '#1d3c66').box(0.85, 0.05, 0.75, { at: [-1.85 + i * 1.0, 3.2, -1.85 + j * 0.95], rot: [0.28, 0, 0], bevel: 0 });
  for (let i = 0; i < 5; i++) m.use('stoff', '#5d7a3c', 0.9 + (i % 2) * 0.15).lathe([[0.16, 0], [0.24, 0.12], [0.14, 0.3], [0, 0.36]], 8, { at: [1.1 + (i % 3) * 0.5, 2.3, -1.9 + Math.floor(i / 3) * 0.8] });
  for (let i = 0; i < 3; i++) {
    const x = -2.0 + i * 1.1;
    m.use('metall', DARK).box(0.92, 1.1, 0.14, { at: [x, 0.45, -0.22], bevel: 0.02 });
    m.use('blech', '#b9bdbb').box(0.72, 0.9, 0.04, { at: [x, 0.47, -0.13], bevel: 0 });
    m.use('lack', k.gold).box(0.92, 0.1, 0.06, { at: [x, 0.35, -0.12], bevel: 0 });
  }
  const trailer = (paint: Paint) => (t: Mesh): void => {
    t.use('blech', paint).box(0.84, 0.95, 1.6, { at: [0, 0.34, -0.48], bevel: 0.03 });
    t.use('lack', 'T').box(0.86, 0.16, 1.5, { at: [0, 0.78, -0.48], bevel: 0 });
  };
  truck(m, [-2.0, Y, 1.35], 0, '#3a6ea0', trailer(WHITE));
  truck(m, [-0.9, Y, 1.35], 0, '#c9ccc8', trailer('#d9b23a'));
  for (let i = 0; i < 4; i++) crate(m, 0.7 + (i % 2) * 0.6, Y + (i > 2 ? 0.4 : 0), 1.2 + Math.floor(i / 2) * 0.55, 0.4, i * 0.2, '#b08a58');
}

/** Arabien: Ölhandel mit Tiefpumpe, runden Tanks, Rohren und einem Kontor mit goldener Kuppel. */
function oilTrade(m: Mesh, k: Kit): void {
  m.use('beton', k.wall).box(2.1, 1.75, 1.9, { at: [1.45, Y, -1.55], top: [0.95, 0.95], bevel: 0.04 });
  parapet(k, m, 1.45, Y + 1.7, -1.55, 2.0, 1.8, true);
  dome(k, m, 1.45, Y + 1.78, -1.55, 0.66, { drum: 0.2, paint: k.gold, ribs: 10 });
  shop(m, 1.45, -0.6, 0.7, 1.25, k.trim, k.light);
  awning(m, 1.45, 1.62, -0.58, 1.9, k.trim, '#efe3c6', 0.7);
  for (const [x, z, r, h] of [[-1.75, -1.7, 0.85, 1.7], [-0.15, -1.95, 0.62, 1.35]] as const) {
    m.use('lack', '#dcd6c6').cylinder(r, r, h, 24, { at: [x, Y, z], bevel: 0.04 }).lathe([[r, 0], [r * 0.5, r * 0.18], [0, r * 0.24]], 24, { at: [x, Y + h - 0.02, z] });
    m.use('lack', k.trim).cylinder(r + 0.012, r + 0.012, 0.16, 24, { at: [x, Y + h * 0.72, z], bevel: 0 });
    for (let i = 0; i < 7; i++) m.use('metall', STEEL).box(0.24, 0.025, 0.1, { at: [x + Math.sin(0.3 + i * 0.2) * (r + 0.1), Y + 0.2 + i * (h / 7.5), z + Math.cos(0.3 + i * 0.2) * (r + 0.1)], rot: [0, 0.3 + i * 0.2, 0], bevel: 0 });
  }
  // Tiefpumpe
  m.group({ at: [-1.2, Y, 1.0], rot: [0, 0.35, 0] }, () => {
    m.use('beton', k.stone).box(2.3, 0.14, 0.8, { at: [0, 0, 0], bevel: 0.02 });
    for (const z of SIDES) m.use('lack', '#b5482e').rod([-0.45, 0.14, z * 0.3], [0, 1.45, 0], 0.055, 6).rod([0.45, 0.14, z * 0.3], [0, 1.45, 0], 0.055, 6);
    m.group({ at: [0, 1.5, 0], rot: [0, 0, 0.16] }, () => {
      m.use('lack', '#d8a93a').box(2.0, 0.16, 0.16, { at: [0, -0.06, 0], bevel: 0.02 });
      for (let i = 0; i < 5; i++) m.use('lack', '#b5482e').box(0.14, 0.24, 0.2, { at: [1.02 + Math.cos(-1 + i * 0.5) * 0.14, Math.sin(-1 + i * 0.5) * 0.42 - 0.1, 0], rot: [0, 0, -1 + i * 0.5], bevel: 0.02 });
    });
    m.use('metall', '#c9ccc8').rod([1.14, 0.1, 0], [1.14, 1.35, 0], 0.02, 5);
    m.use('metall', DARK).cylinder(0.14, 0.14, 0.4, 10, { at: [1.14, 0.1, 0] });
    for (const z of SIDES) m.use('metall', '#7a7f80').cylinder(0.3, 0.3, 0.1, 14, { at: [-0.85, 0.42, z * 0.24 - 0.05], rot: FORWARD }).rod([-0.85, 0.42, z * 0.24], [-0.92, 1.28, z * 0.1], 0.03, 5);
  });
  pipe(m, [[-0.15, 0.4, -1.3], [-0.15, 0.4, 0.2], [0.35, 0.4, 0.7], [0.35, 0.4, 2.2]], 0.08, '#c9a24a');
  for (let i = 0; i < 9; i++) barrel(m, 1.1 + (i % 3) * 0.42, 1.25 + Math.floor(i / 3) * 0.42, ['#2f7f78', '#b5482e', '#3a3d3f'][i % 3]!);
  palm(m, 2.35, 0.3, 1.9);
}

function palm(m: Mesh, x: number, z: number, h: number): void {
  m.use('holz', '#8a6d48').rod([x, Y, z], [x + 0.1, Y + h, z], 0.08, 7);
  for (let i = 0; i < 8; i++) {
    const [a, b] = turn(i, 8, 1);
    m.use('stoff', '#5f7f3a', 0.85 + (i % 3) * 0.12).rod([x + 0.1, Y + h, z], [x + 0.1 + a * 0.42, Y + h + 0.12, z + b * 0.42], 0.05, 4).rod([x + 0.1 + a * 0.42, Y + h + 0.12, z + b * 0.42], [x + 0.1 + a * 0.78, Y + h - 0.22, z + b * 0.78], 0.035, 4);
  }
}

/** Indien: Technologiepark mit geschwungenem Glasbau, Dachgarten, Schüsseln und einem roten Torbogen. */
function techPark(m: Mesh, k: Kit): void {
  const N = 14;
  const at = (i: number, r: number): P2 => [Math.sin(-1.15 + (2.3 * i) / N) * r, 0.25 - Math.cos(-1.15 + (2.3 * i) / N) * r];
  for (let i = 0; i < N; i++) {
    const [a, b, c, d] = [at(i, 1.95), at(i + 1, 1.95), at(i + 1, 2.92), at(i, 2.92)];
    for (let f = 0; f < 3; f++) {
      m.use('glas', (i + f) % 4 ? '#2f6f80' : '#4a92a0').loft([a, b, c, d], Y + 0.1 + f * 0.78, [a, b, c, d], Y + 0.7 + f * 0.78, { bevel: 0 });
      const [p, q] = [at(i, 1.86), at(i + 1, 1.86)];
      m.use('beton', WHITE).loft([p, q, c, d], Y + 0.68 + f * 0.78, [p, q, c, d], Y + 0.88 + f * 0.78, { bevel: 0.01 });
    }
    if (i % 3 === 1) m.use('stoff', '#5d7a3c', 0.9 + (i % 2) * 0.16).lathe([[0.2, 0], [0.28, 0.14], [0.16, 0.34], [0, 0.4]], 8, { at: [(a[0] + c[0]) / 2, Y + 2.44, (a[1] + c[1]) / 2] });
    else if (i % 3 === 2) m.use('glas', '#1d3c66').box(0.36, 0.04, 0.55, { at: [(a[0] + c[0]) / 2, Y + 2.58, (a[1] + c[1]) / 2], rot: [0.3, 0, 0], bevel: 0 });
  }
  // Torbogen aus Sandstein mit zwei kleinen Kuppeln
  for (const d of SIDES) {
    m.use('beton', k.wall).box(0.42, 1.9, 0.42, { at: [d * 0.85, Y, 1.9], bevel: 0.03 });
    m.use('blech', k.roof).lathe([[0.26, 0], [0.3, 0.1], [0.18, 0.3], [0, 0.44]], 12, { at: [d * 0.85, Y + 2.1, 1.9] });
  }
  m.use('beton', k.wall).box(2.3, 0.4, 0.46, { at: [0, Y + 1.72, 1.9], bevel: 0.03 });
  m.use('lack', 'T').box(1.1, 0.18, 0.03, { at: [0, Y + 1.83, 2.14], bevel: 0 });
  // Runder Brunnen mit Lichtband
  m.use('beton', k.stone).cylinder(0.72, 0.68, 0.2, 22, { at: [0, Y, 0.35] });
  m.use('glas', '#3f93a8', 1, 0.3).cylinder(0.58, 0.58, 0.04, 22, { at: [0, Y + 0.19, 0.35], bevel: 0 }).set({ glow: 0 });
  m.use('metall', k.gold).lathe([[0.04, 0], [0.14, 0.3], [0.05, 0.5], [0, 0.75]], 10, { at: [0, Y + 0.2, 0.35] });
  for (const d of SIDES) {
    m.use('metall', STEEL).cylinder(0.07, 0.05, 0.8, 8, { at: [d * 2.2, Y, 1.5] });
    m.use('lack', '#dcd9cc').lathe([[0.03, 0], [0.34, 0.07], [0.55, 0.24]], 18, { at: [d * 2.2, Y + 0.85, 1.5], rot: [0.8, d * 0.5, 0] }).lathe([[0.55, 0.25], [0.34, 0.1], [0.03, 0.03]], 18, { at: [d * 2.2, Y + 0.85, 1.5], rot: [0.8, d * 0.5, 0] });
  }
}

/** Pakistan: Weberei mit Sägedach, bunte Stoffbahnen auf der Leine und ein bemalter Lastwagen. */
function textiles(m: Mesh, k: Kit): void {
  m.use('beton', k.wall).box(4.9, 1.5, 2.4, { at: [0, Y, -1.35], bevel: 0.03 });
  for (let i = 0; i < 4; i++) {
    const x = -1.84 + i * 1.225;
    m.use('blech', '#8f9a94');
    plate(m, [[x - 0.61, 1.68], [x + 0.61, 1.68], [x - 0.5, 2.5]], -2.55, 2.4);
    m.use('glas', '#4a7886').box(0.03, 0.66, 2.2, { at: [x - 0.58, 1.74, -1.35], bevel: 0 });
  }
  m.use('lack', k.trim).box(4.94, 0.16, 2.44, { at: [0, Y + 1.3, -1.35], bevel: 0 });
  for (let i = 0; i < 5; i++) shop(m, -2.0 + i, -0.14, 0.62, 1.1, WHITE, k.light);
  // Stoffbahnen zum Trocknen
  const colors = ['#c23a5a', '#e0a32c', '#2f8f7a', '#7a3f8f', '#2f5f9a', '#d9662c', '#3f8f3a'];
  for (let r = 0; r < 2; r++) {
    const z = 0.55 + r * 0.75;
    for (const x of [-2.4, 0.5]) m.use('holz', '#6e5333').rod([x, Y, z], [x, 1.55, z], 0.035, 5);
    m.use('stoff', '#cfc4a4').rod([-2.4, 1.5, z], [0.5, 1.5, z], 0.014, 4);
    for (let i = 0; i < 6; i++) m.use('stoff', colors[(i + r * 3) % 7]!).box(0.42, 1.05 - (i % 2) * 0.18, 0.025, { at: [-2.14 + i * 0.47, 0.45 + (i % 2) * 0.18, z], rot: [(i % 3) * 0.05 - 0.05, 0, 0], bevel: 0 });
  }
  for (let i = 0; i < 6; i++) m.use('stoff', colors[i]!).cylinder(0.12, 0.12, 0.85, 10, { at: [-2.1 + (i % 4) * 0.27 + (i > 3 ? 0.13 : 0), Y + 0.12 + (i > 3 ? 0.21 : 0), 2.0], rot: FORWARD });
  // Bemalter Lastwagen mit Krone über dem Fahrerhaus
  truck(m, [1.75, Y, 1.15], 0.12, '#c23a2c', (t) => {
    t.use('lack', '#2f7f5a').box(0.92, 0.85, 1.55, { at: [0, 0.32, -0.46], bevel: 0.02 });
    for (let i = 0; i < 5; i++) for (const d of SIDES) t.use('lack', colors[i]!).box(0.03, 0.26, 0.2, { at: [d * 0.465, 0.6, -1.08 + i * 0.31], rot: [PI / 4, 0, 0], bevel: 0 });
    t.use('lack', '#e0b23a').box(0.96, 0.08, 1.6, { at: [0, 1.15, -0.46], bevel: 0 }).box(0.96, 0.08, 1.6, { at: [0, 0.34, -0.46], bevel: 0 });
    for (let i = 0; i < 5; i++) t.use('lack', colors[(i + 2) % 7]!).box(0.16, 0.42 - Math.abs(i - 2) * 0.1, 0.07, { at: [-0.34 + i * 0.17, 1.02, 0.78], rot: [0.2, 0, 0], bevel: 0.01 });
    for (let i = 0; i < 4; i++) t.use('stoff', colors[i + 1]!).box(0.4, 0.2, 0.4, { at: [(i % 2) * 0.42 - 0.21, 1.2, -0.85 + Math.floor(i / 2) * 0.5], bevel: 0.05 });
  });
}

/** Japan: Elektronikwerk in Schwarz und Glas mit leuchtenden Schildern, Reinraum und kleinem Garten. */
function electronics(m: Mesh, k: Kit): void {
  m.use('blech', '#3a4149').box(3.0, 1.7, 2.4, { at: [-0.9, Y, -1.35], bevel: 0.03 });
  m.use('glas', '#9fd6e0', 1, 0.35).box(2.7, 0.85, 0.05, { at: [-0.9, 0.6, -0.14], bevel: 0 }).set({ glow: 0 });
  for (let i = 0; i < 7; i++) m.use('metall', WHITE).box(0.035, 0.9, 0.05, { at: [-2.25 + i * 0.45, 0.58, -0.11], bevel: 0 });
  hip(k, m, -0.9, Y + 1.78, -1.35, 3.0, 2.4, 0.85, 0.34, 0.34);
  // Schmaler Hochbau mit senkrechten Leuchtschildern
  m.use('beton', '#4b525a').box(1.45, 3.5, 1.9, { at: [1.6, Y, -1.55], bevel: 0.03 });
  for (let f = 0; f < 5; f++) m.use('glas', '#2c5663', 1, 0.15).box(1.2, 0.4, 0.04, { at: [1.6, 0.5 + f * 0.64, -0.59], bevel: 0 }).box(0.04, 0.4, 1.6, { at: [2.33, 0.5 + f * 0.64, -1.55], bevel: 0 }).set({ glow: 0 });
  for (const [x, paint, h, y] of [[0.72, '#ff5a6a', 2.0, 1.4], [2.46, '#4ad8ff', 1.5, 1.9]] as const) {
    m.use('metall', DARK).box(0.26, h + 0.12, 0.34, { at: [x, y - 0.06, -0.45], bevel: 0.02 });
    for (let i = 0; i < 4; i++) m.use('licht', i % 2 ? '#ffffff' : paint, 1, 1.5).box(0.28, h / 4 - 0.1, 0.24, { at: [x, y + 0.04 + (i * h) / 4, -0.45], bevel: 0.02 }).set({ glow: 0 });
  }
  m.use('licht', '#ffd36a', 1, 1.3).box(1.3, 0.08, 0.06, { at: [1.6, 3.62, -0.6], bevel: 0 }).set({ glow: 0 });
  cooler(m, 1.35, 3.7, -1.9, 0.8);
  cooler(m, 1.95, 3.7, -1.2, 0.7);
  for (let i = 0; i < 5; i++) m.use('licht', '#ff7a4a', 1, 0.9).lathe([[0.07, 0], [0.13, 0.08], [0.13, 0.18], [0.07, 0.26]], 10, { at: [-2.1 + i * 0.6, 1.5, 0.12] }).set({ glow: 0 });
  // Garten mit geharktem Kies, Steinen und Kirschbaum
  m.use('erde', '#cfc9b8').box(1.9, 0.06, 1.5, { at: [1.45, Y, 1.35], bevel: 0.02 });
  for (let i = 0; i < 5; i++) m.use('beton', '#b9b3a2').box(1.7, 0.02, 0.05, { at: [1.45, 0.26, 0.8 + i * 0.27], bevel: 0 });
  for (const [x, z, r] of [[1.0, 1.1, 0.2], [1.3, 1.75, 0.14]] as const) m.use('beton', '#6f7270').lathe([[r, 0], [r * 1.1, r * 0.6], [r * 0.5, r * 1.2], [0, r * 1.3]], 7, { at: [x, 0.24, z] });
  m.use('holz', '#4a3328').rod([1.95, 0.2, 1.4], [1.85, 0.95, 1.35], 0.06, 6).rod([1.85, 0.95, 1.35], [1.55, 1.3, 1.25], 0.04, 5).rod([1.85, 0.95, 1.35], [2.15, 1.35, 1.5], 0.04, 5);
  for (const [x, y, z, r] of [[1.5, 1.2, 1.2, 0.34], [2.15, 1.25, 1.5, 0.36], [1.85, 1.45, 1.35, 0.38]] as const) m.use('stoff', '#e3a3b4', 0.9 + r * 0.3).lathe([[r * 0.5, 0], [r, r * 0.5], [r * 0.75, r * 1.1], [0, r * 1.4]], 9, { at: [x, y, z] });
  for (let i = 0; i < 6; i++) m.use('lack', WHITE).box(0.44, 0.3, 0.44, { at: [-2.1 + (i % 3) * 0.5, Y + Math.floor(i / 3) * 0.31, 1.5], bevel: 0.03 }).use('lack', 'T').box(0.46, 0.05, 0.1, { at: [-2.1 + (i % 3) * 0.5, Y + 0.12 + Math.floor(i / 3) * 0.31, 1.7], bevel: 0 });
}

/** Afrika: Karawanserei aus Lehm um einen Hof, mit Ecktürmen, Strohdächern, Zelten und Kamelen. */
function caravanserai(m: Mesh, k: Kit): void {
  const wall: [Kind, Paint] = ['beton', k.wall];
  m.use(...wall).box(5.0, 1.5, 0.9, { at: [0, Y, -2.05], top: [0.98, 0.85], bevel: 0.08 });
  for (const d of SIDES) m.use(...wall).box(0.9, 1.3, 3.0, { at: [d * 2.05, Y, -0.35], top: [0.85, 0.98], bevel: 0.08 });
  for (let i = 0; i < 4; i++) shop(m, -1.2 + i * 0.8, -1.55, 0.5, 0.95, k.stone, k.light);
  for (const d of SIDES) for (let i = 0; i < 2; i++) m.group({ at: [d * 1.58, 0, -0.5 + i * 0.9], rot: [0, (-d * PI) / 2, 0] }, () => shop(m, 0, 0, 0.5, 0.9, k.stone, k.light));
  for (const [x, z, h] of [[-2.15, -2.1, 2.5], [2.15, -2.1, 3.0], [-2.1, 1.25, 1.5], [2.1, 1.25, 1.5]] as const) {
    m.use(...wall).lathe([[0.55, 0], [0.5, h * 0.5], [0.42, h], [0, h + 0.02]], 14, { at: [x, Y, z] });
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) {
      const [a, b] = turn(i + (r % 2) * 0.5, 6, 1);
      m.use('holz', '#5b4028').rod([x + a * 0.4, Y + h * (0.35 + r * 0.22), z + b * 0.4], [x + a * 0.68, Y + h * (0.35 + r * 0.22), z + b * 0.68], 0.028, 5);
    }
    for (let i = 0; i < 2; i++) m.use('stoff', '#b99a57', 0.92 + i * 0.1).lathe([[0.78 - i * 0.3, 0], [0.74 - i * 0.3, 0.07], [0.04, 0.72 - i * 0.18]], 14, { at: [x, Y + h + i * 0.28, z] });
  }
  for (let i = 0; i < 9; i++) m.use(...wall).cylinder(0.11, 0.03, 0.34, 7, { at: [-1.6 + i * 0.4, Y + 1.46, -2.05] });
  m.use('stoff', '#b5482e').tube([[0, 0, 0, 0.95, 0.6], [0, 0.18, 0, 0.55, 0.4], [0, 0.5, 0, 0.04, 0.04]], 18, { at: [-0.5, 1.2, -0.45], boxy: 4 });
  for (const dx of SIDES) for (const dz of SIDES) m.use('holz', '#6e5333').rod([-0.5 + dx * 0.85, Y, -0.45 + dz * 0.5], [-0.5 + dx * 0.85, 1.22, -0.45 + dz * 0.5], 0.03, 5);
  goods(m, -0.5, -0.4, 1.2, ['#c8622a', '#8f2f22', '#d9a52c', '#6d7f35']);
  camel(m, 0.75, 1.15, 0.5);
  camel(m, -0.75, 1.85, -0.35);
  for (let i = 0; i < 5; i++) sack(m, 0.7 + (i % 3) * 0.32, Y, -0.7 + Math.floor(i / 3) * 0.3, i);
  for (let i = 0; i < 3; i++) m.use('beton', '#a2643f').lathe([[0.1, 0], [0.2, 0.18], [0.1, 0.38], [0.13, 0.44]], 11, { at: [1.1 + i * 0.3, Y, 2.3] });
}

/** Lagerndes Kamel mit Satteldecke und Packtaschen. */
function camel(m: Mesh, x: number, z: number, angle: number): void {
  m.group({ at: [x, Y, z], rot: [0, angle, 0] }, () => {
    m.use('stoff', '#b98f58');
    m.tube([[0, -0.5, 0, 0.08, 0.1], [0, -0.38, 0.02, 0.2, 0.2], [0, 0, 0.04, 0.24, 0.25], [0, 0.36, 0, 0.18, 0.2], [0, 0.48, 0, 0.06, 0.1]], 12, { at: [0, 0.28, 0], rot: FORWARD });
    m.lathe([[0.17, 0], [0.11, 0.14], [0, 0.22]], 10, { at: [0, 0.44, -0.04] });
    m.rod([0, 0.34, 0.42], [0, 0.42, 0.66], 0.08, 7).rod([0, 0.42, 0.66], [0, 0.8, 0.72], 0.06, 7);
    m.box(0.12, 0.13, 0.3, { at: [0, 0.76, 0.8], top: [0.9, 0.8], bevel: 0.04 });
    for (const d of SIDES) m.rod([d * 0.17, 0.08, 0.3], [d * 0.17, 0.08, 0.62], 0.05, 6).rod([d * 0.19, 0.08, -0.45], [d * 0.19, 0.08, -0.1], 0.06, 6);
    m.use('stoff', '#a3342c').box(0.52, 0.05, 0.42, { at: [0, 0.5, 0.02], bevel: 0.02 });
    for (const d of SIDES) m.use('stoff', '#8a6a42').box(0.14, 0.26, 0.36, { at: [d * 0.28, 0.24, 0.02], bevel: 0.05 });
  });
}

/** Südamerika: Kaffeehandel in einer Hazienda mit Arkaden, Trockenplätzen, Säcken und Kaffeesträuchern. */
function coffee(m: Mesh, k: Kit): void {
  m.use('beton', k.wall).box(4.9, 1.45, 1.7, { at: [0, Y, -1.75], bevel: 0.03 });
  hip(k, m, 0, Y + 1.5, -1.55, 4.9, 2.2, 0.85, 0.22, 0);
  for (let i = 0; i < 7; i++) m.use('beton', WHITE).cylinder(0.09, 0.08, 1.35, 9, { at: [-2.25 + i * 0.75, Y, -0.55], bevel: 0 });
  m.use('beton', k.wall).box(4.75, 0.2, 0.2, { at: [0, Y + 1.3, -0.55], bevel: 0.02 });
  for (let i = 0; i < 6; i++) shop(m, -1.88 + i * 0.75, -0.88, 0.48, 1.05, k.trim, k.light);
  m.use('beton', k.wall).box(0.9, 2.9, 0.9, { at: [1.95, Y, -1.9], bevel: 0.03 });
  for (const d of SIDES) m.use('metall', DARK).box(0.34, 0.5, 0.92, { at: [1.95, 2.35, -1.9], bevel: 0 }).box(0.92, 0.5, 0.34, { at: [1.95, 2.35, -1.9 + d * 0.001], bevel: 0 });
  m.use('metall', k.gold).lathe([[0.17, 0], [0.12, 0.1], [0.08, 0.26], [0, 0.32]], 11, { at: [1.95, 2.42, -1.9] });
  hip(k, m, 1.95, 3.15, -1.9, 0.95, 0.95, 0.55, 0.18, 0);
  // Trockenplätze: Bohnen in drei Farben, mit Rechenspuren
  for (const [x, paint] of [[-1.85, '#8f3a24'], [-0.75, '#a9803f'], [0.35, '#4a3021']] as const) {
    m.use('holz', '#8a6a42').box(1.0, 0.12, 1.7, { at: [x, Y, 0.85], bevel: 0.01 });
    m.use('erde', paint).box(0.88, 0.1, 1.56, { at: [x, Y + 0.06, 0.85], bevel: 0.02 });
    for (let i = 0; i < 4; i++) m.use('erde', paint, 0.72).box(0.05, 0.02, 1.5, { at: [x - 0.3 + i * 0.2, Y + 0.155, 0.85], bevel: 0 });
  }
  for (let i = 0; i < 9; i++) sack(m, 1.25 + (i % 3) * 0.36, Y + (i > 5 ? 0.3 : 0), 0.35 + (Math.floor(i / 3) % 2) * 0.34, i, '#b8a070');
  for (let i = 0; i < 12; i++) {
    const [x, z] = [1.15 + (i % 4) * 0.42, 1.35 + Math.floor(i / 4) * 0.42];
    m.use('stoff', '#3f6b34', 0.85 + (i % 3) * 0.13).lathe([[0.1, 0], [0.18, 0.14], [0.12, 0.34], [0, 0.44]], 8, { at: [x, Y, z] });
    m.use('stoff', '#c2382a').box(0.05, 0.05, 0.05, { at: [x + 0.13, Y + 0.2, z + 0.07], bevel: 0.01 }).box(0.05, 0.05, 0.05, { at: [x - 0.06, Y + 0.27, z + 0.13], bevel: 0.01 });
  }
}

const MARKETS: Partial<Record<Look, (m: Mesh, k: Kit) => void>> = {
  tuerkei: bazaar, russland: exchange, europa: logistics, arabien: oilTrade, indien: techPark, pakistan: textiles, japan: electronics, afrika: caravanserai, suedamerika: coffee,
};

/** Zeichnet das Handelsgebäude des Landes. `false`: Das Land hat keins, dann steht dort der einfache Umschlagplatz. */
export function market(m: Mesh, look: Look, kit?: Kit): boolean {
  const draw = MARKETS[look];
  if (!draw || !kit) return false;
  draw(m, kit);
  return true;
}
