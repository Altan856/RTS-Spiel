/**
 * Neun Länder: Baustil, Tarnfarben, Fahrzeuge und je eine eigene Spezialeinheit.
 * Panzer entstehen aus verschiedenen Wannen und Türmen mit eigener Zusatzpanzerung, damit sich keine zwei Länder gleichen.
 */
import type { Look } from '../../src/data/construction.ts';
import { flakTank, interceptor, strikeJet } from './aircraft.ts';
import { antenna, cannon, chassis, DARK, FORWARD, GLASS, grille, hatch, rack, shell, sight, skirts, smoke, station, STEEL } from './armour.ts';
import { CHINA_VEHICLES } from './chinaVehicles.ts';
import { gunship, heavyTank, rocketLauncher } from './generals.ts';
import type { Part } from './glb.ts';
import { buildingSources, type Kit } from './kit.ts';
import { lateSources, type Style } from './late.ts';
import { Mesh, type P2, type P3 } from './mesh.ts';
import type { ModelSource } from './model.ts';
import { type Paint, shipSources, unmannedSources } from './ships.ts';
import { soldier, type Weapon } from './soldier.ts';
import { attackHelicopter, battleTank, heavyFighter, strikeBomber } from './russia.ts';
import { countryScout } from './carriers.ts';
import { DIVE_DRONE, jet, ownShapes } from './shapes.ts';
import { SUPPORT } from './support.ts';
import type { Decal, Livery, SurfaceSpec } from './surface.ts';
import { SIDES, tank, TURRET_AT } from './tank.ts';
import { dressTank } from './tankDress.ts';
import { USA_VEHICLES } from './usaVehicles.ts';
import { countryDozer, countryHarvester } from './workers.ts';
import { bulldozer, harvester, helicopter, howitzer, lamp, number, scoutCar, vehicleSurface, wheel } from './vehicles.ts';

const { PI } = Math;
/** Diese Länder bauen Sprengboote und Kamikaze-Drohnen. */
const UNMANNED: ReadonlySet<string> = new Set(['russland', 'arabien']);
type Line = '' | 'usa' | 'china';
type Dress = 'kacheln' | 'gitter' | 'netz' | 'holz' | 'taschen' | 'keile' | 'laub';

interface Nation {
  kit: Kit;
  ship: Paint;
  /** Wanne und Turm je Panzerart, Baureihe der übrigen Fahrzeuge. */
  bulle: [Line, Line];
  koloss: [Line, Line];
  others: Partial<Record<'fuchs' | 'haubitze' | 'hagel' | 'stachel' | 'falke' | 'adler' | 'sperber' | 'habicht', Line>>;
  dress: Dress[];
  soldiers: { cloth: string };
  special: [name: string, create: (n: Nation) => ModelSource];
  /** Eigene Umrisse statt der gemeinsamen Baureihen. */
  own?: Partial<Record<keyof typeof BASE, (livery: Livery, name: string) => ModelSource>>;
}

/* ---------- Zusatzpanzerung ---------- */

const DRESS: Record<Dress, (hull: Mesh, turret: Mesh | null, big: number) => void> = {
  /** Reaktivpanzerung: Kachelreihen auf Bug, Seiten und Turmwangen. */
  kacheln(m, t, k) {
    for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) m.use('lack', 'H', (i + r) % 2 ? 0.86 : 1.08).box(0.34 * k, 0.1, 0.3 * k, { at: [(-0.9 + i * 0.36) * k, (1.24 - r * 0.15) * k, (1.5 + r * 0.32) * k], rot: [0.42, 0, 0], bevel: 0.02 });
    for (const s of SIDES) {
      for (let i = 0; i < 7; i++) m.use('lack', 'H', i % 2 ? 0.88 : 1.06).box(0.09, 0.34 * k, 0.44 * k, { at: [s * 1.72 * k, 0.78 * k, (-1.5 + i * 0.5) * k], rot: [0, 0, s * 0.05], bevel: 0.02 });
      if (t) for (let i = 0; i < 4; i++) t.use('lack', 'H', i % 2 ? 0.88 : 1.07).box(0.12, 0.3 * k, 0.3 * k, { at: [s * (1.12 - i * 0.09) * k, 0.22 * k, (-0.35 + i * 0.32) * k], rot: [0, s * (0.12 + i * 0.16), s * 0.2], bevel: 0.02 });
    }
  },
  /** Gitter gegen Raketen rund um Wanne und Turmheck. */
  gitter(m, t, k) {
    for (const s of SIDES) {
      const x = s * 1.86 * k;
      for (const y of [0.72, 1.02, 1.32]) m.use('metall', '#4c4a40').rod([x, y * k, -2.1 * k], [x, y * k, 1.8 * k], 0.024, 5);
      for (let i = 0; i <= 20; i++) m.rod([x, 0.72 * k, (-2.1 + i * 0.195) * k], [x, 1.32 * k, (-2.1 + i * 0.195) * k], 0.014, 4);
    }
    if (!t) return;
    for (let i = 0; i < 13; i++) {
      const a = PI * 0.72 + (i / 12) * PI * 0.56;
      t.use('metall', '#4c4a40').rod([Math.sin(a) * 1.35 * k, 0.05, Math.cos(a) * 1.5 * k], [Math.sin(a) * 1.35 * k, 0.6 * k, Math.cos(a) * 1.5 * k], 0.016, 4);
    }
  },
  /** Tarnnetz über dem Turm, an den Rändern ausgefranst. */
  netz(_, t, k) {
    if (!t) return;
    for (let i = 0; i < 26; i++) {
      const [a, r] = [i * 2.4, (0.35 + ((i * 7) % 10) / 14) * k];
      t.use('stoff', ['#6b6a45', '#8b7f55', '#55573a'][i % 3]!, 0.9 + (i % 4) * 0.06).box(0.4 * k, 0.05, 0.3 * k, { at: [Math.sin(a) * r, (0.66 - r * 0.16) * k, Math.cos(a) * r * 0.9 - 0.25], rot: [Math.cos(a) * 0.35, a, Math.sin(a) * 0.35], bevel: 0.015 });
    }
  },
  /** Baumstamm und Zusatztanks am Heck. */
  holz(m, _, k) {
    m.use('holz', '#6b5232').cylinder(0.13, 0.12, 2.2 * k, 10, { at: [-1.1 * k, 0.82 * k, -2.55 * k], rot: [0, 0, -PI / 2] });
    for (const s of SIDES) m.use('lack', 'D').cylinder(0.24, 0.24, 0.95 * k, 16, { at: [s > 0 ? 0.08 : -1.03 * k, 1.24 * k, -2.55 * k], rot: [0, 0, -PI / 2], bevel: 0.03 });
  },
  /** Packtaschen, Kanister und Ersatzkette an den Flanken. */
  taschen(m, t, k) {
    for (const s of SIDES) {
      for (let i = 0; i < 4; i++) m.use('stoff', i % 2 ? '#6d6748' : '#7d7550').box(0.2, 0.26 * k, 0.4 * k, { at: [s * 1.62 * k, 1.12 * k, (-1.7 + i * 0.5) * k], bevel: 0.07 });
      for (let i = 0; i < 2; i++) m.use('lack', '#5a5f45').box(0.14, 0.34, 0.24, { at: [s * 1.6 * k, 1.1 * k, (0.6 + i * 0.28) * k], bevel: 0.03 });
    }
    if (t) for (let i = 0; i < 5; i++) t.use('metall', '#3d3c36').box(0.26, 0.28, 0.07, { at: [(-0.56 + i * 0.28) * k, 0.2, -1.32 * k], bevel: 0.02 });
  },
  /** Keilförmige Vorpanzerung links und rechts der Blende. */
  keile(m, t, k) {
    for (const s of SIDES) {
      m.use('lack', 'H', 1.05).box(0.12, 0.42 * k, 3.4 * k, { at: [s * 1.74 * k, 0.72 * k, -0.2], top: [0.6, 0.96], bevel: 0.03 });
      if (!t) continue;
      const side: P2[] = [[0.3, 1.35], [0.34, 0.5], [1.2, -0.1], [1.26, 0.25]].map(([x, z]): P2 => [s * x! * k, z! * k]);
      const ring = s > 0 ? side : [...side].reverse();
      t.use('lack', 'H', 1.04).loft(ring, 0.08, ring.map(([x, z]): P2 => [x * 0.86, z * 0.86]), 0.58 * k, { bevel: 0.03 });
    }
  },
  /** Zweige und Blattwerk zur Tarnung. */
  laub(m, t, k) {
    for (const [mesh, y, n, z0] of [[m, 1.32, 12, -1.2], [t, 0.62, 10, -0.7]] as const) {
      if (!mesh) continue;
      for (let i = 0; i < n; i++) {
        const [a, r] = [i * 2.4, (0.4 + ((i * 5) % 7) / 9) * k];
        mesh.use('stoff', ['#3f5a2a', '#5a6f33', '#2f4522'][i % 3]!).box(0.5, 0.03, 0.12, { at: [Math.sin(a) * r, y * k + (i % 3) * 0.05, z0 + Math.cos(a) * r], rot: [0.3, a, 0.25], bevel: 0 }).box(0.34, 0.03, 0.1, { at: [Math.sin(a) * r, y * k + 0.05, z0 + Math.cos(a) * r], rot: [-0.3, a + 1, 0.2], bevel: 0 });
      }
    }
  },
};

const BASE = { bulle: tank, koloss: heavyTank, fuchs: scoutCar, haubitze: howitzer, hagel: rocketLauncher, stachel: flakTank, falke: helicopter, adler: gunship, sperber: interceptor, habicht: strikeJet };
const get = (line: Line, type: keyof typeof BASE): ModelSource => (line === 'usa' ? USA_VEHICLES[`usa-${type}`]! : line === 'china' ? CHINA_VEHICLES[`china-${type}`]! : BASE[type])();

/** Wanne und Laufwerk vom einen, Turm und Rohre vom anderen Panzer. */
function mix(a: ModelSource, b: ModelSource): ModelSource {
  const low = (name: string): boolean => name === 'hull' || name === 'gear';
  const both = <T extends { part: string }>(x: T[] | undefined, y: T[] | undefined): T[] => [...(x ?? []).filter((d) => low(d.part)), ...(y ?? []).filter((d) => !low(d.part))];
  const [sa, sb] = [a.surface, b.surface];
  return {
    ...a, parts: [...a.parts.filter((p) => low(p.name)), ...b.parts.filter((p) => !low(p.name))],
    surface: { ...sa, decals: both(sa.decals, sb.decals), soot: both(sa.soot, sb.soot), seams: both(sa.seams, sb.seams), place: { ...sa.place, ...sb.place }, alone: [...new Set([...(sa.alone ?? []), ...(sb.alone ?? [])])], noBottom: [...new Set([...(sa.noBottom ?? []), ...(sb.noBottom ?? [])])] },
  };
}

const finish = (n: Nation, type: string, s: ModelSource, more: Partial<SurfaceSpec> = {}): ModelSource => ({ ...s, name: `${n.kit.look}-${type}`, surface: { ...s.surface, livery: n.kit.livery, ...more } });

function vehicle(n: Nation, type: keyof typeof BASE): ModelSource {
  const source = type === 'bulle' || type === 'koloss' ? mix(get(n[type][0], type), get(n[type][1], type)) : get(n.others[type] ?? '', type);
  const part = (name: string): Mesh | null => source.parts.find((p) => p.name === name)?.mesh ?? null;
  const tracked = type === 'bulle' || type === 'koloss' || type === 'haubitze' || type === 'stachel';
  if (tracked) for (const d of n.dress) if (type === 'bulle' || type === 'koloss' || d === 'holz' || d === 'taschen' || d === 'gitter') DRESS[d](part('hull')!, type === 'haubitze' || type === 'stachel' ? null : part('turret'), type === 'koloss' ? 1.24 : 1);
  return finish(n, type, source);
}

/* ---------- Spezialeinheiten ---------- */

const mark = (part: string, at: P3, normal: P3, size: number): Decal => ({ part, at, normal, up: Math.abs(normal[1]) > 0.7 ? [0, 0, -1] : [0, 1, 0], size: [size, size], shape: 'raute', color: 'team' });
const top = (part: string, at: P3, size: [number, number]): Decal => ({ part, at, normal: [0, 1, 0], up: [0, 0, 1], size, shape: 'streifen', color: 'team' });
const along = { rot: FORWARD };

/** Langstreckendrohne: schlanke Flügel, Leitwerk an zwei Auslegern, Propeller hinten, Kamerakugel und vier Lenkbomben. */
function longDrone(n: Nation): ModelSource {
  const m = new Mesh();
  const GREY = '#c9cdca';
  m.use('lack', GREY).tube([[0, -1.55, -0.02, 0.16, 0.16], [0, -0.9, -0.04, 0.3, 0.28], [0, 0.6, -0.04, 0.3, 0.27], [0, 1.4, -0.1, 0.27, 0.27], [0, 1.95, -0.05, 0.16, 0.16], [0, 2.15, 0, 0.03, 0.03]], 18, { ...along, boxy: 2.6 });
  m.use('lack', GREY, 0.94).tube([[0, 1.0, -0.26, 0.1, 0.03], [0, 1.4, -0.36, 0.2, 0.12], [0, 1.85, -0.18, 0.08, 0.04]], 12, along);
  for (const s of SIDES) {
    const wing = (x0: number, z0: number, c0: number, x1: number, z1: number, c1: number, y0: number, y1: number): void => {
      const low: P2[] = [[s * x0, z0 - c0], [s * x0, z0], [s * x1, z1], [s * x1, z1 - c1]];
      const ring = s > 0 ? low : [...low].reverse();
      const y = (a: number, b: number): number[] => ring.map(([x]) => (Math.abs(x) > (x0 + x1) / 2 ? b : a));
      m.use('lack', GREY).loft(ring, y(y0, y1), ring, y(y0 + 0.07, y1 + 0.035), { bevel: 0.01 });
    };
    wing(0.2, 0.55, 0.75, 3.1, 0.25, 0.42, 0.1, 0.24);
    m.use('lack', GREY).box(0.05, 0.3, 0.42, { at: [s * 3.08, 0.2, 0.03], top: [0.6, 0.6], bevel: 0.01 });
    // Ausleger mit umgekehrtem V-Leitwerk
    m.use('lack', GREY, 0.95).cylinder(0.055, 0.045, 2.3, 10, { at: [s * 0.95, 0.12, -2.45], ...along });
    m.use('lack', GREY).box(1.18, 0.05, 0.5, { at: [s * 0.5, 0.44, -2.3], rot: [0, 0, -s * 0.66], bevel: 0.012 });
    for (const x of [1.15, 1.75]) {
      m.use('metall', DARK).box(0.05, 0.1, 0.45, { at: [s * x, 0.02, 0.1], bevel: 0 });
      m.use('lack', '#6c7158').cylinder(0.075, 0.075, 0.85, 10, { at: [s * x, -0.05, -0.35], ...along }).lathe([[0.075, 0], [0.05, 0.1], [0, 0.17]], 10, { at: [s * x, -0.05, 0.5], ...along });
      for (let k = 0; k < 4; k++) m.use('metall', STEEL).box(0.015, 0.2, 0.14, { at: [s * x, -0.05, -0.3], rot: [0, 0, (k * PI) / 2 + 0.78], bevel: 0 });
    }
    m.use('licht', s > 0 ? '#42e07a' : '#ff4030', 1, 1).box(0.05, 0.05, 0.1, { at: [s * 3.1, 0.28, 0.1], bevel: 0 }).set({ glow: 0 });
    m.use('metall', DARK).rod([s * 0.25, -0.25, -0.35], [s * 0.7, -0.62, -0.4], 0.03, 5).cylinder(0.11, 0.11, 0.06, 12, { at: [s * 0.7 - 0.03, -0.62, -0.4], rot: [0, 0, -PI / 2] });
  }
  // Druckpropeller
  m.use('metall', '#33383a').lathe([[0.13, 0], [0.1, 0.12], [0, 0.22]], 12, { at: [0, 0.03, -1.55], rot: [-PI / 2, 0, 0] });
  const prop = new Mesh();
  for (let k = 0; k < 3; k++) prop.use('metall', '#24282a').box(0.1, 0.72, 0.025, { rot: [0, 0, (k * PI * 2) / 3], bevel: 0 }).use('lack', '#d9b23a').box(0.104, 0.07, 0.03, { at: [-Math.sin((k * PI * 2) / 3) * 0.66, Math.cos((k * PI * 2) / 3) * 0.66, 0], rot: [0, 0, (k * PI * 2) / 3], bevel: 0 });
  // Kamerakugel unter dem Bug
  m.use('lack', '#3a3f42').lathe([[0, -0.2], [0.14, -0.14], [0.19, 0], [0.16, 0.12], [0.1, 0.16]], 16, { at: [0, -0.3, 1.15] });
  m.use('glas', '#2f6f8c').cylinder(0.08, 0.08, 0.03, 12, { at: [0, -0.34, 1.315], ...along, bevel: 0 });
  const at: P3 = [0, 0.03, -1.68];
  return finish(n, 'langdrohne', {
    name: '', parts: [{ name: 'hull', mesh: m }, { name: 'rotor', mesh: prop, at }],
    surface: vehicleSurface({ dustHeight: -9, dustAmount: 0.05, place: { rotor: at }, alone: ['rotor'], decals: [...SIDES.flatMap((s): Decal[] => [top('hull', [s * 2.4, 0.26, 0.08], [0.25, 0.4]), mark('hull', [s * 1.7, 0.24, 0.12], [0, 1, 0], 0.3)]), ...SIDES.map((s) => number('hull', s, [s * 0.3, 0.05, 0.2], '09'))] }),
  });
}

/** Unterbau eines Kettenfahrzeugs. */
function trackedHull(): { m: Mesh; gear: Mesh; extras: { path: number[]; length: number } } {
  const m = new Mesh();
  const { gear, extras } = chassis(m);
  m.use('lack', 'H');
  shell(m, [[1.6, -2.3], [1.6, 1.5], [0.95, 2.45]], [0.97, 0.97, 0.8], [[1.5, -2.22], [1.5, 0.8], [0.9, 1.1]], [1.3, 1.36, 1.36]);
  skirts(m, 1.62, 0.62, 0.48, -2.15, 2.0, 6, {});
  grille(m, -0.5, 1.31, -1.7, 0.95, 0.9);
  grille(m, 0.5, 1.31, -1.7, 0.95, 0.9);
  hatch(m, 0, 1.36, 0.72, 0.27, 3, 0.06);
  for (const s of SIDES) {
    lamp(m, s * 1.12, 1.02, 1.98);
    lamp(m, s * 1.38, 1.1, -2.32, true);
  }
  m.use('metall', DARK).cylinder(0.98, 0.93, 0.05, 26, { at: [0, 1.33, TURRET_AT[2]], bevel: 0.01 });
  return { m, gear, extras };
}
const tracked = (n: Nation, type: string, m: Mesh, t: Mesh, gear: Mesh, extras: { path: number[]; length: number }, barrel: Mesh | null, o: Partial<SurfaceSpec> = {}): ModelSource => {
  const at: P3 = [...TURRET_AT];
  const parts: Part[] = [{ name: 'hull', mesh: m }, { name: 'turret', mesh: t, at }];
  if (barrel) parts.push({ name: 'barrel', mesh: barrel, at });
  parts.push({ name: 'gear', mesh: gear, extras });
  return finish(n, type, {
    name: '', parts,
    surface: vehicleSurface({
      dustHeight: 1.2, reach: 0.6, noBottom: ['hull'], alone: barrel ? ['barrel', 'gear'] : ['gear'], place: barrel ? { turret: at, barrel: at } : { turret: at },
      decals: [top('hull', [0, 1.38, -1.1], [2.4, 0.16]), ...SIDES.map((s) => number('hull', s, [s * 1.66, 0.9, -1.6], '27'))], ...o,
    }),
  });
};

/** Glutwerfer: Kasten mit 24 Rohren auf Panzerfahrgestell. */
function fireRain(n: Nation): ModelSource {
  const { m, gear, extras } = trackedHull();
  DRESS.kacheln(m, null, 1);
  const t = new Mesh();
  t.use('metall', DARK).cylinder(0.9, 0.86, 0.14, 24, {});
  for (const s of SIDES) t.use('lack', 'H').box(0.14, 0.75, 1.2, { at: [s * 1.02, 0.1, -0.35], top: [1, 0.55], bevel: 0.03 });
  t.group({ at: [0, 0.95, -0.35], rot: [-0.3, 0, 0] }, () => {
    t.use('lack', 'H').box(1.86, 0.95, 2.5, { at: [0, -0.42, 0.1], bevel: 0.05 });
    for (const z of [-0.95, 0.1, 1.1]) t.use('lack', 'D').box(1.94, 1.02, 0.09, { at: [0, -0.455, z], bevel: 0.015 });
    for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) {
      const [x, y] = [-0.77 + i * 0.22, -0.24 + r * 0.29];
      t.use('metall', '#0b0b0b').cylinder(0.1, 0.1, 0.02, 12, { at: [x, y, 1.35], ...along, bevel: 0 });
      t.use('lack', '#8a3424').cylinder(0.075, 0.02, 0.1, 10, { at: [x, y, 1.33], ...along, bevel: 0 });
    }
    return t;
  });
  smoke(t, 1.04, 0.3, -0.1, 4);
  antenna(t, -0.9, 0.7, -1.0, 1.5);
  return tracked(n, 'glutwerfer', m, t, gear, extras, null, { soot: [{ part: 'turret', at: [0, 1.9, -1.9], radius: 1.1, strength: 0.8 }] });
}

/** Bergpanzer: flacher Turm mit Ladeautomatik, Lenkraketen an den Seiten. */
function mountainTank(n: Nation): ModelSource {
  const { m, gear, extras } = trackedHull();
  DRESS.taschen(m, null, 1);
  m.use('metall', DARK).box(3.0, 0.42, 0.14, { at: [0, 0.42, 2.62], rot: [-0.25, 0, 0], bevel: 0.03 });
  const t = new Mesh();
  t.use('lack', 'H');
  shell(t, [[0.62, -1.5], [0.98, -0.7], [0.95, 0.3], [0.42, 0.95]], 0.06, [[0.45, -1.35], [0.72, -0.62], [0.68, 0.12], [0.3, 0.55]], [0.46, 0.52, 0.52, 0.48], 0.05);
  for (const s of SIDES) {
    t.use('lack', 'D').box(0.26, 0.28, 1.2, { at: [s * 1.12, 0.22, -0.5], bevel: 0.03 });
    t.use('metall', '#0b0b0b').cylinder(0.09, 0.09, 0.02, 12, { at: [s * 1.12, 0.36, 0.11], ...along, bevel: 0 });
    t.use('lack', '#b98d2e').cylinder(0.065, 0.015, 0.1, 10, { at: [s * 1.12, 0.36, 0.1], ...along, bevel: 0 });
  }
  hatch(t, -0.28, 0.51, -0.35, 0.26, 6, 0.1);
  sight(t, 0.32, 0.5, 0.0, 0.9);
  station(t, 0.2, 0.52, -0.75, 0.9);
  rack(t, 0.14, -1.7, 1.1, 0.36);
  smoke(t, 0.72, 0.3, 0.12, 6);
  antenna(t, 0.5, 0.45, -1.1, 1.7);
  return tracked(n, 'bergpanzer', m, t, gear, extras, cannon({ y: 0.32, from: 0.85, to: 3.7, r: 0.085, evac: 0.6, bands: 3, brake: true, mantlet: [0.5, 0.36, 0.4] }));
}

/** Railgun-Panzer: kantiger Turm, lange Schienen mit glimmenden Spulen, Kondensatoren am Heck. */
function railTank(n: Nation): ModelSource {
  const { m, gear, extras } = trackedHull();
  DRESS.keile(m, null, 1);
  const t = new Mesh();
  t.use('lack', 'H');
  shell(t, [[0.85, -1.7], [1.15, -0.8], [1.12, 0.4], [0.55, 1.1]], 0.05, [[0.62, -1.55], [0.8, -0.75], [0.78, 0.15], [0.4, 0.6]], [0.66, 0.72, 0.72, 0.62], 0.035);
  for (const s of SIDES) for (let i = 0; i < 6; i++) t.use('metall', '#7d868a').box(0.3, 0.42, 0.045, { at: [s * 0.98, 0.16, -1.45 + i * 0.13], rot: [0, 0, s * 0.18], bevel: 0 });
  t.use('metall', '#3a4145').box(1.2, 0.5, 0.5, { at: [0, 0.14, -1.85], bevel: 0.04 });
  for (const x of [-0.4, 0, 0.4]) t.use('licht', '#8fdcff', 1, 1.1).box(0.24, 0.05, 0.02, { at: [x, 0.42, -2.105], bevel: 0 }).set({ glow: 0 });
  sight(t, 0.42, 0.7, -0.05, 1);
  hatch(t, -0.35, 0.71, -0.5, 0.27, 6, 0.08);
  t.use('lack', '#d9dbd4').cylinder(0.13, 0.13, 0.16, 14, { at: [0.35, 0.71, -0.95] });
  smoke(t, 0.88, 0.3, 0.02, 6);
  antenna(t, -0.6, 0.65, -1.4, 1.5);
  const b = new Mesh();
  b.use('lack', 'H').box(0.6, 0.46, 0.8, { at: [0, 0.14, 1.0], top: [0.85, 0.85], bevel: 0.04 });
  for (const s of SIDES) b.use('lack', 'H', 1.05).box(0.13, 0.24, 2.95, { at: [s * 0.13, 0.26, 2.7], bevel: 0.03 }).use('metall', '#a9b2b6').box(0.03, 0.05, 2.95, { at: [s * 0.05, 0.35, 2.7], bevel: 0 });
  for (let i = 0; i < 4; i++) {
    b.use('metall', '#50585c').box(0.42, 0.32, 0.12, { at: [0, 0.22, 1.75 + i * 0.6], bevel: 0.025 });
    b.use('licht', '#8fdcff', 1, 1.2).box(0.05, 0.03, 0.4, { at: [0, 0.36, 2.05 + i * 0.6], bevel: 0 }).set({ glow: 0 });
  }
  b.use('metall', '#50575a').box(0.4, 0.3, 0.12, { at: [0, 0.23, 4.12], bevel: 0.02 });
  return tracked(n, 'railpanzer', m, t, gear, extras, b);
}

/** Radfahrgestell mit vier Achsen. */
function eightWheels(z: number[], length: number, cab: boolean): { m: Mesh; gear: Mesh } {
  const [m, gear] = [new Mesh(), new Mesh()];
  for (const s of SIDES) for (const p of z) wheel(gear, s, 1.18, 0.56, p, 0.56, 0.38);
  for (const p of z) gear.use('metall', DARK).rod([-1.15, 0.56, p], [1.15, 0.56, p], 0.075, 6);
  const l = length / 2;
  m.use('metall', DARK).box(1.7, 0.32, length - 0.5, { at: [0, 0.6, 0], bevel: 0.04 });
  m.use('lack', 'H');
  if (cab) {
    m.box(2.6, 0.16, length - 1.9, { at: [0, 1.0, -0.95], bevel: 0.03 });
    m.loft([[-1.25, l - 1.75], [1.25, l - 1.75], [1.25, l - 0.1], [-1.25, l - 0.1]], 0.78, [[-1.18, l - 1.7], [1.18, l - 1.7], [1.1, l - 0.55], [-1.1, l - 0.55]], 2.25, { bevel: 0.06 });
    m.use('glas', GLASS).box(1.9, 0.55, 0.04, { at: [0, 1.55, l - 0.32], rot: [-0.32, 0, 0], bevel: 0 });
    for (const s of SIDES) m.use('glas', GLASS).box(0.04, 0.45, 0.6, { at: [s * 1.215, 1.6, l - 1.05], bevel: 0 });
    m.use('lack', 'D').box(2.5, 0.35, 0.14, { at: [0, 0.75, l - 0.05], bevel: 0.03 });
  } else {
    shell(m, [[1.2, -l], [1.28, l * 0.45], [0.72, l]], [0.78, 0.78, 0.92], [[1.3, -l + 0.1], [1.36, l * 0.35], [0.95, l - 0.75]], [1.72, 1.78, 1.6], 0.05);
    for (const s of SIDES) for (let i = 0; i < 4; i++) m.use('lack', 'H', i % 2 ? 0.92 : 1.05).box(0.1, 0.42, 1.02, { at: [s * 1.36, 1.2, -l + 0.9 + i * 1.1], rot: [0, 0, s * 0.08], bevel: 0.025 });
    grille(m, 0.55, 1.72, l * 0.25, 0.9, 0.8);
    hatch(m, -0.5, 1.72, l * 0.38, 0.27, 3, 0.07);
    m.use('lack', 'D').box(1.5, 0.95, 0.08, { at: [0, 0.75, -l - 0.02], bevel: 0.03 });
  }
  for (const s of SIDES) {
    m.use('lack', 'D').box(0.34, 0.06, length - 0.9, { at: [s * 1.25, 1.12, -0.1], bevel: 0.02 });
    lamp(m, s * 0.92, 1.0, l - (cab ? 0.0 : 0.28));
    lamp(m, s * 1.05, 1.05, -l + 0.02, true);
    const [my, mz] = cab ? [1.85, l - 0.9] : [1.62, l * 0.3];
    m.use('metall', DARK).rod([s * 1.12, my, mz], [s * 1.52, my + 0.14, mz + 0.1], 0.02, 5).box(0.06, 0.26, 0.16, { at: [s * 1.52, my + 0.04, mz + 0.1], bevel: 0.01 });
  }
  m.use('metall', DARK).cylinder(0.08, 0.08, 0.9, 9, { at: [1.32, 1.55, l * 0.05], rot: [-0.2, 0, 0] });
  return { m, gear };
}
const wheeled = (n: Nation, type: string, m: Mesh, t: Mesh, at: P3, gear: Mesh, barrel: Mesh | null, o: Partial<SurfaceSpec> = {}): ModelSource => {
  const parts: Part[] = [{ name: 'hull', mesh: m }, { name: 'turret', mesh: t, at }];
  if (barrel) parts.push({ name: 'barrel', mesh: barrel, at });
  parts.push({ name: 'gear', mesh: gear });
  return finish(n, type, {
    name: '', parts,
    surface: vehicleSurface({ dustHeight: 1.2, noBottom: ['hull'], alone: barrel ? ['barrel', 'gear'] : ['gear'], place: barrel ? { turret: at, barrel: at } : { turret: at }, decals: [top('hull', [0, 1.8, -1.6], [2.0, 0.16]), ...SIDES.map((s) => number('hull', s, [s * 1.38, 1.45, -1.5], '55'))], ...o }),
  });
};

/** Lichtlanze: Radpanzer mit Laserkuppel. */
function laserCarrier(n: Nation): ModelSource {
  const { m, gear } = eightWheels([2.05, 0.95, -0.85, -1.95], 6, false);
  const t = new Mesh();
  t.use('metall', DARK).cylinder(0.72, 0.68, 0.12, 22, {});
  for (const s of SIDES) t.use('lack', 'H').box(0.22, 0.95, 0.85, { at: [s * 0.56, 0.08, -0.05], top: [0.9, 0.55], bevel: 0.04 });
  t.use('lack', '#d8dcda').lathe(Array.from({ length: 12 }, (_, i): P2 => [Math.max(0.01, Math.sin((i / 11) * PI)) * 0.46, 0.75 - Math.cos((i / 11) * PI) * 0.46]), 24, { at: [0, 0.05, 0] });
  t.use('metall', '#2a3033').cylinder(0.3, 0.3, 0.42, 22, { at: [0, 0.82, 0.2], ...along, bevel: 0.02 });
  t.use('glas', '#0d3a24').cylinder(0.25, 0.25, 0.03, 22, { at: [0, 0.82, 0.63], ...along, bevel: 0 });
  t.use('licht', '#7dffae', 1, 1.6).cylinder(0.1, 0.1, 0.03, 16, { at: [0, 0.82, 0.65], ...along, bevel: 0 }).set({ glow: 0 });
  for (const s of SIDES) t.use('metall', DARK).cylinder(0.08, 0.08, 0.34, 10, { at: [s * 0.3, 1.18, 0.05], ...along });
  t.use('metall', STEEL).cylinder(0.05, 0.04, 0.5, 8, { at: [0, 1.2, -0.25] }).box(0.8, 0.22, 0.08, { at: [0, 1.7, -0.25], bevel: 0.02 });
  // Kühler und Energiespeicher auf dem Heck
  for (let i = 0; i < 6; i++) m.use('metall', '#7d868a').box(1.5, 0.32, 0.05, { at: [0, 1.74, -2.5 + i * 0.17], bevel: 0 });
  m.use('licht', '#7dffae', 1, 1).box(0.9, 0.05, 0.03, { at: [0, 1.55, -3.05], bevel: 0 }).set({ glow: 0 });
  antenna(m, 0.9, 1.75, -1.5, 1.3);
  return wheeled(n, 'lichtlanze', m, t, [0, 1.75, -0.35], gear, null);
}

/** Jaguar: Jagdpanzer auf acht Rädern mit langer Kanone. */
function wheelTank(n: Nation): ModelSource {
  const { m, gear } = eightWheels([2.05, 0.95, -0.85, -1.95], 6, false);
  for (let i = 0; i < 7; i++) m.use('stoff', i % 2 ? '#3f5a2a' : '#5a6f33').box(0.5, 0.05, 0.2, { at: [-0.9 + (i % 4) * 0.6, 1.78, -2.3 + (i >> 2) * 0.5], rot: [0.2, i, 0.2], bevel: 0 });
  const t = new Mesh();
  t.use('lack', 'H');
  shell(t, [[0.72, -1.25], [1.02, -0.55], [0.95, 0.35], [0.42, 0.95]], 0.05, [[0.52, -1.1], [0.74, -0.5], [0.68, 0.1], [0.3, 0.5]], [0.56, 0.62, 0.62, 0.55], 0.05);
  hatch(t, -0.32, 0.61, -0.4, 0.27, 8, 0.1);
  hatch(t, 0.34, 0.61, -0.42, 0.24);
  station(t, 0.34, 0.66, -0.3, 0.85);
  sight(t, 0.3, 0.6, 0.12, 0.9);
  rack(t, 0.18, -1.48, 1.3, 0.4);
  smoke(t, 0.76, 0.3, 0.02, 6);
  antenna(t, -0.55, 0.55, -0.95, 1.6);
  return wheeled(n, 'jaguar', m, t, [0, 1.76, -0.4], gear, cannon({ y: 0.36, from: 0.85, to: 4.0, r: 0.095, evac: 0.5, bands: 3, brake: true, mantlet: [0.55, 0.4, 0.45] }));
}

/** Donnerkeil: Lastwagen mit zwei Startrohren für Überschallraketen. */
function thunderTruck(n: Nation): ModelSource {
  const { m, gear } = eightWheels([2.5, 1.35, -1.25, -2.35], 7, true);
  for (const s of SIDES) m.use('metall', DARK).box(0.3, 0.5, 0.9, { at: [s * 1.1, 0.55, 0.1], bevel: 0.04 }).rod([s * 1.2, 1.0, -3.2], [s * 1.55, 0.15, -3.2], 0.07, 7);
  const t = new Mesh();
  t.use('metall', DARK).cylinder(0.7, 0.66, 0.14, 20, {}).box(1.1, 0.5, 1.3, { at: [0, 0.1, 0.0], bevel: 0.05 });
  t.group({ at: [0, 0.95, -0.3], rot: [-0.32, 0, 0] }, () => {
    for (const s of SIDES) {
      t.use('lack', 'H').cylinder(0.44, 0.44, 4.2, 24, { at: [s * 0.5, 0.15, -1.9], ...along, bevel: 0.03 });
      for (const z of [-1.7, -0.6, 0.6, 1.7]) t.use('lack', 'D').cylinder(0.475, 0.475, 0.12, 24, { at: [s * 0.5, 0.15, z], ...along, bevel: 0.01 });
      t.use('metall', '#101112').cylinder(0.38, 0.38, 0.02, 20, { at: [s * 0.5, 0.15, 2.3], ...along, bevel: 0 });
      t.use('lack', '#e8e2d2').lathe([[0.3, 0], [0.24, 0.2], [0.1, 0.42], [0, 0.5]], 18, { at: [s * 0.5, 0.15, 2.2], ...along });
      t.use('lack', '#c23a2a').cylinder(0.305, 0.3, 0.05, 18, { at: [s * 0.5, 0.15, 2.22], ...along, bevel: 0 });
    }
    for (const z of [-1.1, 1.1]) t.use('metall', STEEL).box(2.0, 0.12, 0.16, { at: [0, -0.36, z], bevel: 0.02 });
    return t;
  });
  return wheeled(n, 'donnerkeil', m, t, [0, 1.14, -1.1], gear, null, { soot: [{ part: 'turret', at: [0, 1.7, -3.8], radius: 1.1, strength: 0.7 }] });
}

/** Wüstenjäger: offener Rohrrahmen-Buggy mit Doppelstarter. */
function dune(n: Nation): ModelSource {
  const [m, gear] = [new Mesh(), new Mesh()];
  for (const s of SIDES) for (const z of [-1.35, 1.45]) {
    wheel(gear, s, 1.02, 0.52, z, 0.52, 0.36);
    m.use('metall', STEEL).rod([s * 0.45, 0.75, z], [s * 0.95, 0.52, z], 0.05, 6).rod([s * 0.5, 1.05, z * 0.92], [s * 0.88, 0.62, z], 0.045, 7);
  }
  m.use('lack', 'H').loft([[-0.62, -1.7], [0.62, -1.7], [0.62, 1.1], [-0.62, 1.1]], 0.45, [[-0.72, -1.7], [0.72, -1.7], [0.7, 1.2], [-0.7, 1.2]], 0.72, { bevel: 0.05 }).loft([[-0.6, 1.0], [0.6, 1.0], [0.42, 2.15], [-0.42, 2.15]], 0.52, [[-0.58, 1.0], [0.58, 1.0], [0.36, 2.0], [-0.36, 2.0]], [1.02, 1.02, 0.76, 0.76], { bevel: 0.05 });
  // Überrollkäfig
  const cage = (a: P3, b: P3): void => { m.use('metall', '#33322c').rod(a, b, 0.04, 7); };
  for (const s of SIDES) {
    cage([s * 0.68, 0.7, 0.85], [s * 0.6, 1.62, 0.25]);
    cage([s * 0.6, 1.62, 0.25], [s * 0.6, 1.62, -0.8]);
    cage([s * 0.6, 1.62, -0.8], [s * 0.7, 0.72, -1.6]);
    cage([s * 0.7, 0.72, 0.85], [s * 0.74, 0.72, -1.6]);
    cage([s * 0.68, 1.12, 0.6], [s * 0.72, 1.12, -1.15]);
    m.use('leder', '#2c2a26').box(0.42, 0.12, 0.45, { at: [s * 0.3, 0.72, -0.1], bevel: 0.04 }).box(0.42, 0.6, 0.12, { at: [s * 0.3, 0.76, -0.36], rot: [-0.2, 0, 0], bevel: 0.04 });
    lamp(m, s * 0.28, 0.82, 2.06);
    m.use('stoff', '#7a6a48').box(0.3, 0.3, 0.7, { at: [s * 0.86, 0.75, -0.55], bevel: 0.08 });
  }
  cage([-0.6, 1.62, 0.25], [0.6, 1.62, 0.25]);
  cage([-0.6, 1.62, -0.8], [0.6, 1.62, -0.8]);
  cage([-0.68, 0.72, 2.0], [0.68, 0.72, 2.0]);
  for (const x of [-0.35, 0, 0.35]) m.use('licht', '#fff0c8', 1, 0.9).cylinder(0.08, 0.08, 0.05, 12, { at: [x, 1.72, 0.25], ...along, bevel: 0 }).set({ glow: 0 });
  m.use('metall', '#4a4640').box(0.95, 0.55, 0.75, { at: [0, 0.7, -1.45], bevel: 0.05 });
  for (const s of SIDES) m.use('metall', '#5b3a28').cylinder(0.055, 0.055, 0.8, 8, { at: [s * 0.3, 1.0, -1.6], rot: [-1.2, 0, 0] });
  m.use('gummi', '#1b1a18').cylinder(0.42, 0.42, 0.28, 16, { at: [0, 1.28, -1.55], rot: [-0.3, 0, 0] });
  const t = new Mesh();
  t.use('metall', STEEL).cylinder(0.24, 0.2, 0.12, 14, {}).cylinder(0.07, 0.06, 0.4, 9, { at: [0, 0.1, 0] });
  for (const s of SIDES) {
    t.use('lack', 'D').cylinder(0.15, 0.15, 1.5, 16, { at: [s * 0.45, 0.55, -0.75], ...along, bevel: 0.02 });
    for (const z of [-0.68, 0.7]) t.use('metall', DARK).cylinder(0.175, 0.175, 0.1, 16, { at: [s * 0.45, 0.55, z], ...along, bevel: 0.01 });
    t.use('lack', '#b98d2e').cylinder(0.1, 0.02, 0.14, 12, { at: [s * 0.45, 0.55, 0.78], ...along, bevel: 0 });
  }
  t.use('metall', DARK).box(1.0, 0.08, 0.16, { at: [0, 0.48, 0], bevel: 0.01 }).box(0.26, 0.26, 0.4, { at: [0, 0.55, 0.05], bevel: 0.04 });
  t.use('glas', '#2a6f8c').cylinder(0.08, 0.08, 0.02, 12, { at: [0, 0.68, 0.26], ...along, bevel: 0 });
  return wheeled(n, 'wuestenjaeger', m, t, [0, 1.62, -0.35], gear, null, { decals: [top('hull', [0, 0.95, 1.5], [0.7, 0.3]), ...SIDES.map((s) => number('hull', s, [s * 0.72, 0.62, 0.3], '18'))] });
}

/** Kampfgespann: schweres Motorrad mit Beiwagen und MG. */
function sidecar(n: Nation): ModelSource {
  const [m, gear] = [new Mesh(), new Mesh()];
  const bx = -0.42;
  for (const z of [-0.85, 0.9]) wheel(gear, 1, bx, 0.42, z, 0.42, 0.17);
  wheel(gear, 1, 0.92, 0.38, -0.35, 0.38, 0.17);
  // Motorrad: Rahmen, Tank, Motor, Gabel, Lenker
  m.use('lack', 'H').tube([[bx, -0.3, -0.98, 0.1, 0.08], [bx, 0.05, -1.02, 0.19, 0.16], [bx, 0.42, -0.98, 0.14, 0.12]], 14, along);
  m.use('leder', '#2a2420').box(0.3, 0.12, 0.62, { at: [bx, 0.88, -0.5], bevel: 0.05 });
  m.use('metall', '#6d7274').box(0.42, 0.4, 0.5, { at: [bx, 0.38, 0.02], bevel: 0.06 });
  for (const s of SIDES) for (let i = 0; i < 4; i++) m.use('metall', '#8a9092').box(0.16, 0.03, 0.3, { at: [bx + s * 0.24, 0.45 + i * 0.07, 0.06], bevel: 0 });
  for (const s of SIDES) {
    m.use('metall', STEEL).rod([bx + s * 0.13, 0.42, 0.9], [bx + s * 0.11, 1.12, 0.52], 0.03, 6).rod([bx + s * 0.08, 0.42, -0.85], [bx + s * 0.1, 0.85, -0.25], 0.03, 6);
    m.use('gummi', '#1b1a18').rod([bx + s * 0.12, 1.16, 0.48], [bx + s * 0.42, 1.2, 0.3], 0.024, 6);
  }
  m.use('metall', '#5b3a28').cylinder(0.05, 0.05, 1.0, 9, { at: [bx - 0.26, 0.32, -1.1], ...along });
  m.use('licht', '#fff0c8', 1, 0.9).cylinder(0.12, 0.12, 0.05, 14, { at: [bx, 1.0, 0.62], ...along, bevel: 0 }).set({ glow: 0 });
  m.use('lack', 'D').box(0.22, 0.04, 0.6, { at: [bx, 0.86, 0.92], bevel: 0.015 }).box(0.22, 0.04, 0.6, { at: [bx, 0.86, -0.9], bevel: 0.015 });
  // Fahrer mit Helm und Tuch
  m.use('stoff', n.soldiers.cloth).box(0.42, 0.55, 0.3, { at: [bx, 0.98, -0.42], rot: [0.2, 0, 0], top: [0.9, 0.85], bevel: 0.1 });
  for (const s of SIDES) m.rod([bx + s * 0.22, 1.42, -0.32], [bx + s * 0.36, 1.2, 0.28], 0.06, 8).rod([bx + s * 0.13, 0.98, -0.4], [bx + s * 0.24, 0.72, 0.1], 0.085, 8).rod([bx + s * 0.24, 0.72, 0.1], [bx + s * 0.26, 0.36, -0.02], 0.06, 8);
  m.use('haut', '#6b4630').lathe([[0.08, 0], [0.11, 0.1], [0.08, 0.2]], 12, { at: [bx, 1.52, -0.28] });
  m.use('stoff', 'T').lathe([[0.13, 0], [0.15, 0.07], [0.12, 0.15], [0, 0.19]], 14, { at: [bx, 1.62, -0.28] });
  // Beiwagen
  m.use('lack', 'H').tube([[0.42, -0.95, -0.52, 0.16, 0.14], [0.42, -0.45, -0.56, 0.32, 0.28], [0.42, 0.35, -0.56, 0.3, 0.26], [0.42, 0.95, -0.55, 0.1, 0.1]], 16, { ...along, boxy: 2.6 });
  m.use('metall', STEEL).rod([bx + 0.1, 0.42, 0.35], [0.42, 0.42, 0.35], 0.035, 6).rod([bx + 0.1, 0.42, -0.4], [0.9, 0.38, -0.35], 0.035, 6);
  m.use('stoff', '#7b4a38').cylinder(0.11, 0.11, 0.5, 9, { at: [0.17, 0.9, -0.92], rot: [0, 0, -PI / 2] });
  const t = new Mesh();
  t.use('stoff', n.soldiers.cloth).box(0.4, 0.5, 0.28, { at: [0, 0, -0.3], top: [0.9, 0.85], bevel: 0.1 });
  t.use('haut', '#6b4630').lathe([[0.08, 0], [0.11, 0.1], [0.08, 0.2]], 12, { at: [0, 0.5, -0.26] });
  t.use('lack', 'D').lathe([[0.17, 0], [0.16, 0.09], [0.1, 0.17], [0, 0.2]], 14, { at: [0, 0.62, -0.26] });
  for (const s of SIDES) t.use('stoff', n.soldiers.cloth).rod([s * 0.2, 0.4, -0.25], [s * 0.09, 0.42, 0.12], 0.055, 8);
  t.use('metall', '#1f2223').cylinder(0.05, 0.04, 0.42, 8, { at: [0, 0, 0.3] }).box(0.1, 0.13, 0.55, { at: [0, 0.38, 0.15], bevel: 0.02 }).cylinder(0.026, 0.02, 0.62, 8, { at: [0, 0.45, 0.42], ...along, bevel: 0 }).box(0.13, 0.15, 0.2, { at: [0.13, 0.34, 0.15], bevel: 0.02 });
  t.use('lack', 'H').box(0.55, 0.4, 0.03, { at: [0, 0.22, 0.42], rot: [-0.12, 0, 0], bevel: 0.01 });
  const at: P3 = [0.42, 0.82, 0];
  return finish(n, 'kampfgespann', {
    name: '', parts: [{ name: 'hull', mesh: m }, { name: 'turret', mesh: t, at }, { name: 'gear', mesh: gear }],
    surface: vehicleSurface({ resolution: 768, dustHeight: 0.9, noBottom: ['hull'], alone: ['gear'], place: { turret: at }, decals: [top('hull', [0.42, 0.84, 0.5], [0.3, 0.2])] }),
  });
}

/* ---------- Länder ---------- */

const tunnel = (h: number, power = 0.9): P2[] => Array.from({ length: 9 }, (_, i): P2 => [-Math.cos((i / 8) * PI), Math.sin((i / 8) * PI) ** power * h]);
const base = (o: Pick<Kit, 'look' | 'livery' | 'wall' | 'stone' | 'roof' | 'trim' | 'gold' | 'cover' | 'arch' | 'crown' | 'power'> & Partial<Kit> & { hangar?: P2[]; mast?: 'eckig' | 'schlank' | 'rund' }): Kit => {
  const { hangar = tunnel(3), mast = 'eckig', ...k } = o;
  return {
    brick: '#94614c', door: '#4a3a33', light: '#ffcb82', lamp: '#ffb45e', gun: k.livery.camo[0], gunDark: k.livery.camo[1], wallKind: 'beton', dome: 'flach', pillars: false, tower: 'zwilling',
    airbase: { pad: '#a29d8e', asphalt: '#393b39', wall: k.wall, roof: k.roof, trim: k.trim, light: '#ffb45e', line: '#d8b04a', arch: hangar, tower: mast, livery: k.livery },
    ...k,
  };
};
const grey = (hull: string, deck: string, house: string, accent: string, o: Partial<Paint> = {}): Paint => ({ hull, deck, house, boot: '#6a2a22', accent, form: 'klassisch', rust: 0.12, ...o });

const NATIONS: Nation[] = [
  {
    kit: base({ look: 'tuerkei', tower: 'raketen', works: { fabrik: { cover: 'saege', roof: '#8f979b', wall: '#cfc8b8' }, raffinerie: { cover: 'ziegel', roof: '#b2623f' }, kaserne: { cover: 'ziegel', roof: '#b2623f' }, kraftwerk: { cover: 'flach' }, waffe: { cover: 'flach' } }, livery: { camo: ['#7a7350', '#4b4a34', '#9b9169'], building: '#cfc4ad' }, wall: '#d3c8b1', stone: '#a79b84', roof: '#7f8d92', trim: '#a5382c', gold: '#c49a3c', cover: 'kuppel', arch: 'spitz', dome: 'flach', crown: 'kuppel', power: 'erdwaerme', mast: 'rund', brick: '#a8705a' }),
    ship: grey('#8b949a', '#565e63', '#a3abb0', '#c9402e', { form: 'kantig' }), bulle: ['usa', ''], koloss: ['china', 'usa'], others: { fuchs: 'usa', hagel: 'usa', falke: 'usa', adler: '', sperber: 'usa', habicht: '', stachel: 'usa' },
    dress: ['kacheln', 'taschen'], soldiers: { cloth: '#7d7550' }, special: ['langdrohne', longDrone],
  },
  {
    kit: base({ look: 'russland', livery: { camo: ['#4f5a3a', '#2f3626', '#6f7550'], building: '#b9a88c' }, wall: '#c4b498', stone: '#8f8a7e', roof: '#3f6a55', trim: '#8f3b2e', gold: '#c9a23c', cover: 'walm', arch: 'rund', dome: 'bauchig', crown: 'zwiebel', power: 'gas', pillars: false, brick: '#8d4f3c', hangar: [[-1, 0], [-1, 1.9], [-0.55, 2.9], [0.55, 2.9], [1, 1.9], [1, 0]] }),
    ship: grey('#767f80', '#7a4336', '#8f9899', '#a8231f', { domes: true, rust: 0.24, ramp: true }), bulle: ['china', 'china'], koloss: ['', 'china'], others: { fuchs: 'china', haubitze: 'china', hagel: 'china', stachel: 'china', falke: 'china', adler: 'china', sperber: 'china', habicht: 'china' },
    dress: ['kacheln', 'holz'], soldiers: { cloth: '#4d5638' }, special: ['glutwerfer', fireRain],
    own: { bulle: battleTank, koloss: (livery, name) => battleTank(livery, name, true), sperber: heavyFighter, habicht: strikeBomber, falke: attackHelicopter },
  },
  {
    kit: base({ look: 'europa', works: { fabrik: { cover: 'saege', roof: '#7f888c' } }, livery: { camo: ['#59603f', '#33382a', '#6a5a42'], building: '#d9d5c8' }, wall: '#ddd8ca', stone: '#a7a498', roof: '#8c4a36', trim: '#5b6a72', gold: '#d9b23a', cover: 'sattel', arch: 'eckig', crown: 'glas', power: 'wind', tower: 'licht', light: '#ffe2b0', lamp: '#dff1ff', mast: 'schlank', brick: '#a2604a', hangar: [[-1, 0], [-1, 2.0], [0, 3.1], [1, 2.0], [1, 0]] }),
    ship: grey('#8d979c', '#4d565b', '#a9b2b6', '#d9b23a', { form: 'kantig', rust: 0.06 }), bulle: ['', 'usa'], koloss: ['usa', ''], others: { fuchs: '', haubitze: 'usa', hagel: '', stachel: '', falke: '', adler: 'usa', sperber: '', habicht: 'usa' },
    dress: ['keile'], soldiers: { cloth: '#5b6344' }, special: ['lichtlanze', laserCarrier],
  },
  {
    kit: base({ look: 'arabien', works: { fabrik: { cover: 'tonne', roof: '#b9b2a0' }, raffinerie: { cover: 'flach' } }, livery: { camo: ['#c2a26c', '#a07f4c', '#d9c08c'], building: '#d8bd8a' }, wall: '#dcc08c', stone: '#b89a68', roof: '#c9a24a', trim: '#2f7f78', gold: '#d8a93a', cover: 'zinnen', arch: 'kiel', dome: 'spitz', crown: 'windturm', power: 'solarturm', door: '#6b4a2c', mast: 'eckig', brick: '#c79c66' }),
    ship: grey('#a9a99b', '#6d6654', '#c4c0ac', '#2f7f78', { form: 'kantig' }), bulle: ['usa', 'usa'], koloss: ['usa', 'china'], others: { fuchs: 'usa', haubitze: '', hagel: 'usa', stachel: 'usa', falke: 'usa', adler: 'usa', sperber: 'usa', habicht: '' },
    dress: ['netz', 'taschen'], soldiers: { cloth: '#b99f6c' }, special: ['wuestenjaeger', dune],
  },
  {
    kit: base({ look: 'indien', works: { fabrik: { cover: 'saege', roof: '#8d9492' }, raffinerie: { cover: 'flach' }, kraftwerk: { cover: 'flach' } }, livery: { camo: ['#7f7a4c', '#5a4a30', '#a39a63'], building: '#b5694a' }, wall: '#b9704f', stone: '#d8c9a8', roof: '#e2d8c2', trim: '#8f3f2a', gold: '#d9a93a', cover: 'pavillon', arch: 'kiel', dome: 'bauchig', crown: 'kiosk', power: 'solarpark', brick: '#a85a3e', mast: 'rund', pillars: false }),
    ship: grey('#8f999d', '#5e6a5c', '#a8b1b3', '#e08a2e', { domes: true, ramp: true }), bulle: ['china', ''], koloss: ['china', 'china'], others: { fuchs: '', haubitze: 'china', hagel: 'china', stachel: '', falke: '', adler: 'china', sperber: 'china', habicht: '' },
    dress: ['kacheln', 'gitter'], soldiers: { cloth: '#7a7448' }, special: ['donnerkeil', thunderTruck],
  },
  {
    kit: base({ look: 'pakistan', tower: 'raketen', works: { fabrik: { cover: 'saege', roof: '#939a96' }, raffinerie: { cover: 'flach' }, kaserne: { cover: 'flach' }, kraftwerk: { cover: 'flach' }, waffe: { cover: 'flach' } }, livery: { camo: ['#8a7f58', '#5c5236', '#b0a577'], building: '#e0dccf' }, wall: '#e2ddd0', stone: '#b7ae9c', roof: '#dfe3dd', trim: '#1f6b45', gold: '#c9a640', cover: 'kuppel', arch: 'spitz', dome: 'spitz', crown: 'weiss', power: 'damm', brick: '#a4674c', mast: 'schlank', door: '#5b3f2a' }),
    ship: grey('#979f9b', '#55604f', '#b2b9b3', '#1f8a55'), bulle: ['', 'china'], koloss: ['usa', 'usa'], others: { fuchs: 'china', haubitze: 'usa', hagel: '', stachel: 'china', falke: 'china', adler: 'china', sperber: '', habicht: 'china' },
    dress: ['keile', 'taschen'], soldiers: { cloth: '#8c7f58' }, special: ['bergpanzer', mountainTank],
  },
  {
    kit: base({ look: 'japan', works: { fabrik: { cover: 'saege', roof: '#56606a' }, raffinerie: { cover: 'walm' } }, livery: { camo: ['#5d6654', '#3a4038', '#7b7a66'], building: '#e4e0d4' }, wall: '#e6e2d6', stone: '#8b8a84', roof: '#3a4149', trim: '#4a3328', gold: '#b99a4a', cover: 'pagode', arch: 'eckig', crown: 'pagode', power: 'fusion', pillars: true, tower: 'rail', light: '#ffe0a6', lamp: '#ffd08a', mast: 'schlank', brick: '#6d6a64', door: '#3a2a22', hangar: [[-1, 0], [-1, 2.2], [-1.12, 2.15], [-0.6, 2.6], [0, 3.3], [0.6, 2.6], [1.12, 2.15], [1, 2.2], [1, 0]] }),
    ship: grey('#7f898e', '#6a3f36', '#97a1a5', '#d8403a', { form: 'kantig', rust: 0.04 }), bulle: ['usa', 'china'], koloss: ['usa', 'usa'], others: { fuchs: 'usa', haubitze: 'usa', hagel: 'usa', stachel: 'usa', falke: 'usa', adler: 'usa', sperber: 'usa', habicht: 'usa' },
    dress: ['keile'], soldiers: { cloth: '#5f6853' }, special: ['railpanzer', railTank],
  },
  {
    kit: base({ look: 'afrika', livery: { camo: ['#9a7b4a', '#5f5a34', '#b89a63'], building: '#b9794e' }, wall: '#bd7f54', stone: '#8f5c3a', roof: '#a86c46', trim: '#c9913a', gold: '#d8a93a', cover: 'lehm', arch: 'rund', crown: 'lehm', power: 'lehmsolar', brick: '#a2643f', door: '#5b3b22', mast: 'eckig' }),
    ship: grey('#7f8a7c', '#76684a', '#9aa08a', '#d8a93a', { rust: 0.42 }), bulle: ['china', 'usa'], koloss: ['', ''], others: { fuchs: '', haubitze: '', hagel: 'china', stachel: '', falke: '', adler: '', sperber: '', habicht: 'china' },
    dress: ['gitter', 'netz'], soldiers: { cloth: '#7d6f45' }, special: ['kampfgespann', sidecar],
  },
  {
    kit: base({ look: 'suedamerika', livery: { camo: ['#4f6a3a', '#2c3f26', '#7d7a45'], building: '#e6cf9b' }, wall: '#e8cd92', stone: '#c4b79a', roof: '#b0593a', trim: '#b5482e', gold: '#c9a23c', cover: 'ziegel', arch: 'rund', crown: 'glockengiebel', power: 'biogas', brick: '#c98a5a', door: '#4f3a24', mast: 'eckig' }),
    ship: grey('#8a9690', '#4f6552', '#a7b0a8', '#e0b030', { rust: 0.2 }), bulle: ['usa', ''], koloss: ['', 'usa'], others: { fuchs: 'china', haubitze: '', hagel: '', stachel: 'china', falke: '', adler: 'china', sperber: '', habicht: '' },
    dress: ['laub'], soldiers: { cloth: '#46603a' }, special: ['jaguar', wheelTank],
  },
];

const TROOPS: Record<string, Weapon> = { schuetze: 'gewehr', rakete: 'werfer', scharfschuetze: 'scharf', moerser: 'rohr', sanitaeter: 'koffer', pionier: 'tasche', kommando: 'schwer', offizier: 'chef' };

function sources(n: Nation): Record<string, () => ModelSource> {
  const { look, livery } = n.kit;
  const style: Style = { look, wall: n.kit.wall, stone: n.kit.stone, roof: n.kit.roof, trim: n.kit.trim, gun: livery.camo[0], livery, ship: n.ship, kit: n.kit };
  const own: NonNullable<Nation['own']> = { ...(n.own ?? ownShapes(look)), ...SUPPORT[look] };
  const list: Record<string, () => ModelSource> = { ...buildingSources(n.kit), ...lateSources(style), ...shipSources(style), ...(UNMANNED.has(style.look) && unmannedSources(style)) };
  for (const type of Object.keys(BASE) as (keyof typeof BASE)[]) list[`${look}-${type}`] = () => {
    const source = own[type]?.(livery, `${look}-${type}`) ?? vehicle(n, type);
    return type === 'bulle' || type === 'koloss' ? dressTank(look, source, type === 'koloss') : source;
  };
  list[`${look}-fuchs`] = () => countryScout(look, livery, `${look}-fuchs`) ?? vehicle(n, 'fuchs');
  list[`${look}-sammler`] = () => countryHarvester(look, livery, `${look}-sammler`) ?? finish(n, 'sammler', harvester());
  list[`${look}-bulldozer`] = () => countryDozer(look, livery, `${look}-bulldozer`) ?? finish(n, 'bulldozer', bulldozer());
  if (look === 'japan') list['japan-sturzdrohne'] = () => jet(DIVE_DRONE)(livery, 'japan-sturzdrohne');
  list[`${look}-${n.special[0]}`] = () => n.special[1](n);
  for (const [type, weapon] of Object.entries(TROOPS)) list[`${look}-${type}`] = () => soldier(`${look}-${type}`, weapon, look);
  return list;
}

export const NATION_LOOKS: Look[] = NATIONS.map((n) => n.kit.look);
export const NATION_SOURCES: Record<string, () => ModelSource> = Object.assign({}, ...NATIONS.map(sources));
