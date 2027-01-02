/**
 * Transportflugplatz: Startbahn in der Mitte, vier große Stellplätze mit Ladezonen an den Außenkanten, Kontrollturm, Frachthalle, Tanklager und Ladegut.
 * Maße stehen in `src/data/airlift.ts`, das Spiel rollt und lädt danach.
 */
import { AIRLIFT } from '../../src/data/airlift.ts';
import type { Look } from '../../src/data/construction.ts';
import { cornerHouse, countryTower, PAVING } from './airhalls.ts';
import { type AirbaseStyle, controlTower, LIFT, radome, TOWER_X } from './airbase.ts';
import { cooler, crate, flag, floodlight, radarBar } from './buildings.ts';
import type { Kit } from './kit.ts';
import { Mesh, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import { staged } from './staging.ts';

const DARK = '#26282a';
const STEEL = '#656b6e';
const SIDES = [-1, 1] as const;
const HALF = 15.85;
/** Randstreifen für Gebäude oberhalb und unterhalb der Flugzeuge. */
const EDGE = 14.15;
const RUNWAY = 3.4;
const { foot } = AIRLIFT.plane;

export function cargobase(look: Look, given: AirbaseStyle, kit?: Kit): ModelSource {
  const s = { ...given, pad: PAVING[look] ?? given.pad };
  const m = Object.assign(new Mesh(), { thrifty: true });
  ground(m, s);
  const [tx, tz] = [10.7, -EDGE];
  let radarAt = 6.3 + LIFT;
  m.group({ at: [tx - TOWER_X, 0, tz] }, () => void (radarAt = countryTower(m, look, s, kit) ?? (controlTower(m, s), radarAt)));
  m.group({ at: [14.35, 0, -EDGE], rot: [0, 0, 0] }, () => void (cornerHouse(m, look, s, 0, 0) || radome(m, s, 0, 0)));
  office(m, s, 6.7, -EDGE);
  warehouse(m, s, -9.9, -EDGE);
  tanks(m, s, 9.6, EDGE);
  cargo(m, s);
  for (const x of [-14.9, 14.9]) floodlight(m, x, 0, 6.2);
  for (const x of [-4.4, 4.7]) floodlight(m, x, EDGE + 0.6, 5.2);
  windsock(m, -4.5, -EDGE);
  flag(m, 4.5, -EDGE - 0.6, 0.15, 7.2);

  const at: P3 = [tx, radarAt, tz];
  const beaconAt: P3 = look ? [-0.34, 0, 0.26] : [-0.55, 0.05, 0.4];
  const beacon = new Mesh();
  beacon.use('metall', DARK).cylinder(0.12, 0.1, 0.12, 10, { at: [0, 0, 0] });
  for (const k of SIDES) beacon.use('licht', k > 0 ? '#ffffff' : '#4dff9a', 1, 1.6).box(0.16, 0.16, 0.07, { at: [0, 0.12, k * 0.07], bevel: 0 }).set({ glow: 0 });
  return staged({
    name: look ? `${look}-frachthof` : 'frachthof',
    parts: [{ name: 'body', mesh: m }, { name: 'top', mesh: radarBar(1.5), at }, { name: 'radar', mesh: beacon, at: beaconAt }],
    surface: {
      style: 'gebaeude', dustHeight: 0.9, dustAmount: 0.6, reach: 0.95, noBottom: ['body'], resolution: 1536, livery: s.livery,
      place: { top: at, radar: [tx + beaconAt[0], radarAt + beaconAt[1], tz + beaconAt[2]] }, alone: ['top', 'radar'],
      soot: [
        ...SIDES.map((k) => ({ part: 'body', at: [0, 0.2, k * 12] as P3, radius: 2.2, strength: 0.4 })),
        ...AIRLIFT.slots.map(([x, z]) => ({ part: 'body', at: [x - Math.sign(x) * 1.5, 0.2, z] as P3, radius: 1.8, strength: 0.22 })),
      ],
      decals: [
        ...SIDES.map((k) => ({ part: 'body', at: [0, 0.2, k * 12.6] as P3, normal: [0, 1, 0] as P3, up: [0, 0, -k] as P3, size: [2.4, 1.5] as [number, number], shape: 'zahl' as const, text: k > 0 ? '36' : '18', color: '#e4e2d8' })),
        ...AIRLIFT.slots.map(([x, z], i) => ({ part: 'body', at: [Math.sign(x) * 4.6, 0.2, z] as P3, normal: [0, 1, 0] as P3, up: [-Math.sign(x), 0, 0] as P3, size: [1.0, 0.8] as [number, number], shape: 'zahl' as const, text: String(i + 1), color: s.line })),
        { part: 'body', at: [10.2, 0.2, 0], normal: [0, 1, 0], up: [0, 0, -1], size: [1.6, 1.6], shape: 'raute', color: 'team' }, { part: 'body', at: [-10.2, 0.2, 0], normal: [0, 1, 0], up: [0, 0, -1], size: [1.6, 1.6], shape: 'raute', color: 'team' },
      ],
    },
  }, 'frachthof', look);
}

/** Betonplatten, Startbahn mit Markierung und Lichtern, Rollwege, Ladezonen mit Schraffur und Wartelinien. */
function ground(m: Mesh, s: AirbaseStyle): void {
  // Hohes Fundament mit schrägen Flanken, gleicht das Gefälle im Gelände aus
  m.use('beton', s.pad, 0.78).box(HALF * 2 + 1.5, 1.75, HALF * 2 + 1.5, { at: [0, -1.86, 0], top: [0.957, 0.957], bevel: 0.03 });
  m.use('beton', s.pad, 0.95).box(HALF * 2, 0.3, HALF * 2, { at: [0, -0.14, 0], bevel: 0.07 });
  m.use('beton', s.pad, 0.62);
  for (const k of SIDES) {
    for (let i = 0; i <= 4; i++) m.box(0.035, 0.01, HALF * 2 - 0.2, { at: [k * (3.9 + i * 2.95), 0.161, 0], bevel: 0 });
    for (let i = -5; i <= 5; i++) m.box(12, 0.01, 0.035, { at: [k * 9.8, 0.161, i * 2.85], bevel: 0 });
  }
  for (let i = 0; i < 18; i++) m.use('beton', s.pad, i % 2 ? 0.82 : 1.09).box(2.85, 0.008, 2.75, { at: [(i % 2 ? 1 : -1) * (5.38 + ((i * 3) % 4) * 2.95), 0.162, -12.8 + ((i * 7) % 10) * 2.85], bevel: 0 });
  const long = HALF * 2 - 0.1;
  m.use('beton', s.asphalt).box(RUNWAY * 2, 0.05, long, { at: [0, 0.14, 0], bevel: 0.01 });
  m.use('lack', '#e4e2d8');
  for (let i = 0; i < 9; i++) m.box(0.18, 0.012, 1.6, { at: [0, 0.19, -9.6 + i * 2.4], bevel: 0 });
  for (const dx of [-1.5, 1.5]) for (const e of SIDES) for (let i = 0; i < 3; i++) m.use('beton', s.asphalt, 0.62).box(0.34 - i * 0.05, 0.006, 4 - i * 0.6, { at: [dx + i * 0.09, 0.188 + i * 0.001, e * (9.2 - i * 0.9)], bevel: 0 });
  for (const k of SIDES) {
    m.use('lack', '#e4e2d8');
    for (let i = 0; i < 5; i++) for (const e of SIDES) m.box(0.26, 0.012, 1.5, { at: [k * (0.5 + i * 0.52), 0.19, e * 14.7], bevel: 0 });
    m.box(0.09, 0.012, long - 0.5, { at: [k * (RUNWAY - 0.18), 0.19, 0], bevel: 0 });
    for (let i = 0; i < 15; i++) {
      const z = -15.2 + i * 2.17;
      m.use('metall', DARK).cylinder(0.09, 0.07, 0.08, 8, { at: [k * (RUNWAY + 0.16), 0.16, z], bevel: 0 });
      m.use('licht', i === 0 || i === 14 ? '#ff5038' : s.light, 1, 1.5).box(0.12, 0.07, 0.12, { at: [k * (RUNWAY + 0.16), 0.24, z], bevel: 0 }).set({ glow: 0 });
    }
  }
  for (const [x, z] of AIRLIFT.slots) {
    const k = Math.sign(x);
    // Leitlinie vom Stellplatz zur Bahn, Haltebalken für das Bugrad, Umriss des Stellplatzes
    m.use('lack', s.line).box(9.2, 0.012, 0.13, { at: [k * 7.7, 0.17, z], bevel: 0 }).box(0.13, 0.012, 1.7, { at: [k * 5.9, 0.17, z], bevel: 0 });
    for (let i = 0; i < 6; i++) m.box(0.11, 0.012, 0.5, { at: [k * 3.95, 0.17, z - 1.75 + i * 0.7], bevel: 0 });
    for (let i = 0; i < 7; i++) for (const e of SIDES) m.use('licht', s.light, 1, 1).box(0.08, 0.05, 0.08, { at: [k * (4.8 + i * 1.5), 0.16, z + e * 0.9], bevel: 0 }).set({ glow: 0 });
    // Ladezone hinter der Rampe: gelb schraffierter Kasten, zwei Spuren für die Wartenden
    const back = Math.abs(x) - foot;
    m.use('lack', '#e8c23a');
    for (const e of SIDES) m.box(3.4, 0.014, 0.12, { at: [k * (back - 1.4), 0.17, z + e * 1.75], bevel: 0 });
    for (let i = 0; i < 4; i++) for (const e of SIDES) m.box(0.7, 0.014, 0.12, { at: [k * (back - 2.7 + i * 0.85), 0.17, z + e * 2.15], rot: [0, k * e * 0.8, 0], bevel: 0 });
    m.use('lack', '#e4e2d8').box(0.1, 0.012, 2.9, { at: [k * (back - 0.02), 0.172, z], bevel: 0 });
    // Kante der Platte: flache Auffahrt für Fahrzeuge
    m.use('beton', s.asphalt, 1.15).box(0.9, 0.24, 4.4, { at: [k * (HALF + 0.3), -0.1, z], top: [0.5, 0.97], shift: [-k * 0.2, 0], bevel: 0.02 });
    for (const e of SIDES) {
      m.use('lack', '#d8662c').cylinder(0.13, 0.03, 0.42, 9, { at: [k * (back - 0.1), 0.16, z + e * 2.6], bevel: 0 }).use('lack', '#eceae0').cylinder(0.095, 0.075, 0.09, 9, { at: [k * (back - 0.1), 0.32, z + e * 2.6], bevel: 0 });
    }
    // Bodenstrom und Bremsklötze
    m.use('lack', '#b9822c').box(0.9, 0.55, 0.55, { at: [k * 5.4, 0.17, z + 2.4], bevel: 0.05 });
    m.use('metall', DARK).box(0.05, 0.28, 0.36, { at: [k * 4.94, 0.32, z + 2.4], bevel: 0 });
    for (const e of SIDES) m.use('lack', '#d8a92c').box(0.2, 0.16, 0.3, { at: [k * (Math.abs(x) - 1.35), 0.16, z + e * 1.5], bevel: 0.02 });
  }
}

/** Einsatzbüro mit Glasfront zur Bahn. */
function office(m: Mesh, s: AirbaseStyle, x: number, z: number): void {
  m.use('beton', s.wall).box(3.3, 1.9, 2.5, { at: [x, 0.15, z], bevel: 0.07 });
  m.use('blech', s.roof).box(3.6, 0.16, 2.8, { at: [x, 2.03, z + 0.05], bevel: 0.05 });
  for (let i = 0; i < 5; i++) m.use(i % 3 === 1 ? 'licht' : 'glas', i % 3 === 1 ? '#cfeaff' : '#1c3a46', 1, i % 3 === 1 ? 0.6 : 0).box(0.54, 1.05, 0.05, { at: [x - 1.26 + i * 0.63, 0.65, z + 1.26], bevel: 0 }).set({ glow: 0 });
  m.use('lack', 'T').box(3.0, 0.2, 0.06, { at: [x, 1.76, z + 1.28], bevel: 0.01 });
  m.use('metall', STEEL).rod([x + 1.2, 2.15, z - 0.6], [x + 1.2, 4.2, z - 0.6], 0.03, 5).rod([x + 0.8, 3.6, z - 0.6], [x + 1.6, 3.6, z - 0.6], 0.02, 4);
  cooler(m, x - 0.8, 2.2, z - 0.2, 0.8);
  cooler(m, x + 0.2, 2.2, z - 0.4, 0.6);
}

/** Frachthalle mit Tonnendach und drei Rolltoren, eines steht offen. */
function warehouse(m: Mesh, s: AirbaseStyle, x: number, z: number): void {
  const [w, d, h] = [9.4, 3.0, 2.2];
  m.use('beton', s.wall, 0.9).box(w, 0.5, d, { at: [x, 0.15, z], bevel: 0.04 });
  m.use('blech', s.wall);
  for (let i = 0; i < 12; i++) m.use('blech', s.wall, i % 2 ? 0.94 : 1.02).box(w / 12 - 0.03, h - 0.4, d - 0.1, { at: [x - w / 2 + (i + 0.5) * (w / 12), 0.6, z], bevel: 0.015 });
  // Dach aus Bogensegmenten entlang x
  const n = 7;
  for (let k = 0; k < n; k++) {
    const [a, b] = [(k / n) * Math.PI, ((k + 1) / n) * Math.PI];
    const p = (t: number): [number, number] => [-Math.cos(t) * (d / 2 + 0.18), Math.sin(t) * 0.85];
    const [[z0, y0], [z1, y1]] = [p(a), p(b)];
    m.use(k === 3 ? 'glas' : 'blech', k === 3 ? '#2a4a55' : s.roof, k % 2 ? 0.95 : 1.03).box(w + 0.3, 0.08, Math.hypot(z1 - z0, y1 - y0) + 0.03, { at: [x, h + 0.14 + (y0 + y1) / 2, z + (z0 + z1) / 2], rot: [-Math.atan2(y1 - y0, z1 - z0), 0, 0], bevel: 0.01 });
  }
  for (let i = 0; i < 3; i++) {
    const dx = x + (i - 1) * 2.95;
    m.use('metall', s.trim).box(2.3, 1.95, 0.08, { at: [dx, 0.15, z + d / 2], bevel: 0.01 });
    if (i === 1) m.use('metall', '#0e1011').box(2.05, 1.8, 0.1, { at: [dx, 0.15, z + d / 2 + 0.01], bevel: 0 });
    else for (let k = 0; k < 6; k++) m.use('blech', '#8d9496', k % 2 ? 0.92 : 1).box(2.05, 0.28, 0.07, { at: [dx, 0.17 + k * 0.3, z + d / 2 + 0.03], bevel: 0.01 });
    m.use('licht', s.light, 1, 1.2).box(0.5, 0.07, 0.08, { at: [dx, 2.18, z + d / 2 + 0.05], bevel: 0 }).set({ glow: 0 });
  }
  m.use('lack', 'T').box(w - 0.4, 0.18, 0.05, { at: [x, 2.34, z + d / 2 + 0.02], bevel: 0.01 });
  for (const dx of [-3, 0, 3]) cooler(m, x + dx, h + 0.92, z - 0.2, 0.6);
}

/** Zwei stehende Tanks in einer Wanne, Pumpenhaus und Rohrleitung. */
function tanks(m: Mesh, s: AirbaseStyle, x: number, z: number): void {
  m.use('beton', s.wall).box(6.4, 0.45, 3.1, { at: [x, 0.13, z], bevel: 0.05 });
  for (const dx of [-1.6, 1.3]) {
    m.use('lack', '#d9d6c9').cylinder(1.22, 1.22, 1.7, 26, { at: [x + dx, 0.5, z], bevel: 0.03 }).lathe([[1.22, 0], [0.8, 0.16], [0, 0.24]], 26, { at: [x + dx, 2.2, z] });
    m.use('lack', '#a5342a').cylinder(1.235, 1.235, 0.16, 26, { at: [x + dx, 1.5, z], bevel: 0 });
    for (let i = 0; i < 6; i++) m.use('metall', STEEL).rod([x + dx + 1.24, 0.7 + i * 0.27, z - 0.16], [x + dx + 1.24, 0.7 + i * 0.27, z + 0.16], 0.02, 4);
    m.use('metall', '#a9aeae').rod([x + dx, 0.75, z - 1.2], [x + dx, 0.75, z - 1.75], 0.08, 8);
  }
  m.use('metall', '#a9aeae').rod([x - 1.6, 0.75, z - 1.7], [x + 2.9, 0.75, z - 1.7], 0.08, 8);
  m.use('blech', s.roof).box(0.95, 1.0, 1.3, { at: [x + 3.0, 0.5, z - 0.2], bevel: 0.04 });
  m.use('lack', '#d8a92c').box(0.5, 0.36, 0.03, { at: [x + 3.0, 0.85, z - 0.86], bevel: 0 });
  // Tankwagen daneben
  m.set({ late: true });
  const [cx, cz] = [x + 5.0, z - 0.1];
  m.use('metall', DARK).box(0.8, 0.12, 2.7, { at: [cx, 0.42, cz], bevel: 0.02 });
  m.use('lack', '#d9d4c4').box(0.95, 0.8, 0.75, { at: [cx, 0.45, cz - 0.98], top: [0.92, 0.8], bevel: 0.07 });
  m.use('glas', '#13242b').box(0.8, 0.26, 0.04, { at: [cx, 0.88, cz - 1.33], rot: [0.2, 0, 0], bevel: 0 });
  m.use('lack', '#c9c5b6').tube([[0, 0, 0, 0.05, 0.05], [0, 0.08, 0, 0.48, 0.38], [0, 1.6, 0, 0.48, 0.38], [0, 1.68, 0, 0.05, 0.05]], 18, { at: [cx, 0.96, cz - 0.4], rot: [Math.PI / 2, 0, 0] });
  for (const dz of [-1.0, 0.4, 0.95]) for (const k of SIDES) m.use('gummi', '#1b1b1a').cylinder(0.24, 0.24, 0.18, 12, { at: [cx + k * 0.42 - 0.09, 0.4, cz + dz], rot: [0, 0, -Math.PI / 2] });
  m.set({ late: false });
}

/** Paletten unter Netzen, Kisten, Container, Gabelstapler, Löschfahrzeug. */
function cargo(m: Mesh, s: AirbaseStyle): void {
  m.set({ late: true });
  const pallet = (x: number, z: number, h: number, paint: string, turn = 0): void => {
    m.group({ at: [x, 0.16, z], rot: [0, turn, 0] }, () => {
      m.use('holz', '#8a6c42').box(1.15, 0.12, 1.0, { at: [0, 0, 0], bevel: 0.01 });
      m.use('stoff', paint).box(1.02, h, 0.88, { at: [0, 0.12, 0], top: [0.9, 0.9], bevel: 0.08 });
      for (const d of [-0.28, 0, 0.28]) m.use('stoff', '#3a3a30').box(0.05, h + 0.02, 0.9, { at: [d, 0.12, 0], top: [0.9, 0.9], bevel: 0 });
      m.box(1.04, 0.05, 0.9, { at: [0, 0.12 + h * 0.5, 0], bevel: 0 });
    });
  };
  const paints = ['#7a7650', '#6b7a5a', '#8a7a58', '#5f6a55'];
  for (let i = 0; i < 6; i++) pallet(-14.6 + i * 1.45, EDGE - 0.75 + (i % 2) * 0.12, 0.7 + ((i * 5) % 3) * 0.22, paints[i % 4]!, (i % 3 - 1) * 0.06);
  for (let i = 0; i < 4; i++) pallet(-14.3 + i * 1.5, EDGE + 0.62, 0.6 + ((i * 3) % 3) * 0.25, paints[(i + 2) % 4]!, (i % 2) * 0.08);
  // Zwei Container
  for (const [x, paint] of [[-7.0, '#4f6a78'], [-5.6, '#8c4a36']] as const) {
    m.use('blech', paint).box(1.15, 1.2, 2.7, { at: [x, 0.16, EDGE + 0.1], bevel: 0.03 });
    for (let i = 0; i < 7; i++) m.use('blech', paint, 0.8).box(1.19, 1.0, 0.07, { at: [x, 0.26, EDGE - 1.05 + i * 0.38], bevel: 0 });
  }
  // Gabelstapler vor der Halle mit Kiste auf der Gabel
  const [fx, fz] = [-4.9, -12.6];
  m.use('lack', '#d8a92c').box(0.72, 0.5, 1.1, { at: [fx, 0.32, fz], bevel: 0.05 });
  m.use('metall', DARK).rod([fx - 0.3, 0.8, fz - 0.35], [fx - 0.3, 1.55, fz - 0.3], 0.035, 5).rod([fx + 0.3, 0.8, fz - 0.35], [fx + 0.3, 1.55, fz - 0.3], 0.035, 5).rod([fx - 0.3, 0.8, fz + 0.4], [fx - 0.3, 1.55, fz + 0.3], 0.035, 5).rod([fx + 0.3, 0.8, fz + 0.4], [fx + 0.3, 1.55, fz + 0.3], 0.035, 5);
  m.use('lack', '#d8a92c').box(0.74, 0.06, 0.85, { at: [fx, 1.55, fz], bevel: 0.01 });
  for (const k of SIDES) {
    m.use('metall', STEEL).box(0.08, 1.6, 0.08, { at: [fx + k * 0.24, 0.2, fz + 0.66], bevel: 0 }).box(0.09, 0.04, 0.8, { at: [fx + k * 0.2, 0.36, fz + 1.06], bevel: 0 });
    for (const dz of [-0.36, 0.38]) m.use('gummi', '#1b1b1a').cylinder(0.2, 0.2, 0.16, 11, { at: [fx + k * 0.36 - 0.08, 0.36, fz + dz], rot: [0, 0, -Math.PI / 2] });
  }
  crate(m, fx, 0.4, fz + 1.1, 0.62, 0.05, '#7a7258');
  // Löschfahrzeug an der Bahn
  const [rx, rz] = [5.4, EDGE + 0.1];
  m.use('lack', '#b02a1e').box(1.05, 0.95, 2.8, { at: [rx, 0.42, rz], bevel: 0.07 });
  m.use('glas', '#13242b').box(0.9, 0.32, 0.04, { at: [rx, 0.95, rz - 1.4], bevel: 0 });
  m.use('lack', '#e9e4d4').box(1.07, 0.1, 2.82, { at: [rx, 0.76, rz], bevel: 0 });
  for (const k of SIDES) {
    m.use('metall', '#c3c7c6').rod([rx + k * 0.17, 1.45, rz + 1.3], [rx + k * 0.17, 1.52, rz - 0.9], 0.028, 4);
    m.use('licht', '#4aa8ff', 1, 1.4).box(0.16, 0.12, 0.13, { at: [rx + k * 0.32, 1.38, rz - 1.15], bevel: 0.02 }).set({ glow: 0 });
    for (const dz of [-0.85, 0.85]) m.use('gummi', '#1b1b1a').cylinder(0.27, 0.27, 0.2, 12, { at: [rx + k * 0.48 - 0.1, 0.42, rz + dz], rot: [0, 0, -Math.PI / 2] });
  }
  m.set({ late: false });
  void s;
}

function windsock(m: Mesh, x: number, z: number): void {
  m.set({ late: true });
  m.use('metall', STEEL).cylinder(0.05, 0.035, 3.0, 6, { at: [x, 0.15, z] });
  for (let i = 0; i < 5; i++) m.use('stoff', i % 2 ? '#e9e2d2' : '#d9763a').tube([[0, 0, 0, 0.22 - i * 0.028, 0.22 - i * 0.028], [0, 0.25, 0, 0.19 - i * 0.028, 0.19 - i * 0.028]], 9, { at: [x + i * 0.24, 3.0 + i * 0.05, z], rot: [0, 0, -1.35] });
  m.set({ late: false });
}
