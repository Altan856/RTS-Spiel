/** Vorratslager: Kisten, Fässer, Säcke und kleine Container auf Paletten, in drei Füllständen. Dazu die Ladung des Sammlers. */
import { barrel, crate } from './buildings.ts';
import { Mesh } from './mesh.ts';
import type { ModelSource } from './model.ts';

const WOOD = '#8a6a42';
const GREEN = '#5d6340';
const SIDES = [-1, 1] as const;
const fresh = (): Mesh => Object.assign(new Mesh(), { thrifty: true });

function pallet(m: Mesh, x: number, z: number, w: number, d: number, turn = 0): void {
  m.group({ at: [x, 0, z], rot: [0, turn, 0] }, () => {
    m.use('holz', '#9b7a50');
    for (let i = 0; i < 5; i++) m.box(w, 0.045, d / 6, { at: [0, 0.11, -d / 2 + ((i + 0.5) * d) / 5], bevel: 0.008 });
    for (const s of [-0.42, 0, 0.42]) m.box(0.1, 0.11, d, { at: [s * w, 0, 0], bevel: 0.008 });
    return m;
  });
}

const sack = (m: Mesh, x: number, y: number, z: number, turn: number, paint = '#b39a6a'): void => {
  m.use('stoff', paint).box(0.62, 0.2, 0.38, { at: [x, y, z], rot: [0, turn, 0], top: [0.8, 0.72], bevel: 0.07 });
};

/** Kleiner Frachtbehälter mit Sicken, Tür und Spanngurt. */
function container(m: Mesh, x: number, y: number, z: number, turn: number, paint: string): void {
  m.group({ at: [x, y, z], rot: [0, turn, 0] }, () => {
    m.use('lack', paint).box(1.0, 0.95, 1.7, { at: [0, 0.05, 0], bevel: 0.03 });
    for (const s of SIDES) {
      for (let i = 0; i < 7; i++) m.box(0.045, 0.76, 0.1, { at: [s * 0.51, 0.14, -0.66 + i * 0.22], bevel: 0.01 });
      m.use('metall', '#3b4042').box(0.09, 0.97, 0.09, { at: [s * 0.48, 0.04, 0.83], bevel: 0.01 }).box(0.09, 0.97, 0.09, { at: [s * 0.48, 0.04, -0.83], bevel: 0.01 });
      m.rod([s * 0.2, 0.14, 0.87], [s * 0.2, 0.92, 0.87], 0.018, 5).use('lack', paint);
    }
    m.use('metall', '#3b4042').box(1.02, 0.07, 1.72, { at: [0, 0, 0], bevel: 0.01 });
    return m;
  });
}

/** Plane über einem Stapel, an den Ecken heruntergezogen. */
const tarp = (m: Mesh, x: number, y: number, z: number, w: number, d: number, turn: number): void => {
  m.use('stoff', '#6b6a48').box(w, 0.1, d, { at: [x, y, z], rot: [0, turn, 0], top: [0.94, 0.94], bevel: 0.04 }).box(w * 1.03, 0.42, 0.05, { at: [x, y - 0.38, z + d / 2], rot: [0.1, turn, 0], bevel: 0.015 });
};

type Fill = 'voll' | 'halb' | 'rest';
function crates(fill: Fill): Mesh {
  const m = fresh();
  pallet(m, 0, 0, 1.75, 1.7);
  const low: [number, number, number][] = fill === 'rest' ? [[-0.42, 0.4, 0.05]] : [[-0.45, 0.42, 0.04], [0.45, 0.42, -0.05], [-0.45, -0.38, -0.06], [0.45, -0.38, 0.05]];
  for (const [i, [x, z, t]] of low.entries()) crate(m, x, 0.16, z, 0.6, t, i % 2 ? GREEN : WOOD);
  if (fill === 'voll') {
    crate(m, -0.42, 0.77, 0.36, 0.58, -0.08, WOOD);
    crate(m, 0.46, 0.77, -0.3, 0.58, 0.12, WOOD);
    crate(m, 0.4, 0.77, 0.42, 0.5, 0.3, GREEN);
    tarp(m, -0.42, 1.36, 0.36, 0.86, 0.68, -0.08);
  } else if (fill === 'halb') crate(m, 0.1, 0.77, 0.1, 0.52, 0.4, GREEN);
  else sack(m, 0.4, 0.16, -0.3, 0.5);
  return m;
}

function drums(fill: Fill): Mesh {
  const m = fresh();
  pallet(m, 0, 0, 1.7, 1.7);
  const paints = ['#4d6b7d', '#a8662f', '#6a7046'];
  const spots = [[-0.55, -0.55], [0, -0.55], [0.55, -0.55], [-0.55, 0], [0, 0], [0.55, 0], [-0.55, 0.55], [0, 0.55]];
  spots.slice(0, fill === 'rest' ? 2 : 8).forEach(([x, z], i) => barrel(m, x! * 0.8, z! * 0.8, paints[(i * 5) % 3]!, 0.16));
  if (fill === 'voll') {
    m.use('holz', '#9b7a50').box(1.5, 0.05, 1.45, { at: [0, 0.65, 0], bevel: 0.01 });
    spots.slice(0, 5).forEach(([x, z], i) => barrel(m, x! * 0.8, z! * 0.8, paints[(i * 7 + 1) % 3]!, 0.7));
    sack(m, 0.35, 0.7, 0.48, 0.1);
    sack(m, 0.35, 0.9, 0.46, 0.25);
  } else if (fill === 'rest') sack(m, 0.35, 0.16, 0.4, 0.9);
  else for (let i = 0; i < 3; i++) sack(m, 0.45, 0.16 + i * 0.19, 0.45, 0.1 + i * 0.15);
  return m;
}

function cargo(fill: Fill): Mesh {
  const m = fresh();
  if (fill !== 'rest') container(m, -0.32, 0, 0, 0.06, '#8d4a2c');
  else pallet(m, -0.2, 0, 1.2, 1.3, 0.1);
  if (fill === 'voll') {
    crate(m, -0.35, 1.02, -0.32, 0.5, 0.2, GREEN);
    crate(m, 0.62, 0, 0.45, 0.6, 1.5, WOOD);
    crate(m, 0.62, 0.6, 0.4, 0.5, 1.7, GREEN);
  }
  if (fill !== 'rest') {
    barrel(m, 0.6, -0.5, '#4d6b7d', 0);
    sack(m, 0.58, 0, -0.02, 1.4);
  } else crate(m, -0.2, 0.16, 0.1, 0.5, 0.2, WOOD);
  return m;
}

/** Ladung auf der Pritsche: Würfel mit Kantenlänge 1, wird auf jede Ladefläche angepasst. */
function load(): Mesh {
  const m = fresh();
  for (const [x, y, z, s, t, p] of [[-0.24, 0, 0.3, 0.38, 1.57, WOOD], [0.24, 0, 0.28, 0.38, 1.5, GREEN], [-0.24, 0, -0.24, 0.38, 1.6, GREEN], [0.24, 0, -0.26, 0.38, 1.55, WOOD], [-0.2, 0.39, 0.2, 0.36, 1.4, GREEN], [0.22, 0.39, -0.1, 0.36, 1.7, WOOD]] as const) crate(m, x, y, z, s, t, p);
  m.use('stoff', '#b39a6a').box(0.36, 0.16, 0.26, { at: [-0.2, 0.39, -0.3], top: [0.8, 0.72], bevel: 0.05 });
  return m;
}

function box(): Mesh {
  const m = fresh();
  crate(m, 0, 0, 0, 1, 0, WOOD);
  return m;
}

export const SUPPLY_SOURCES: Record<string, () => ModelSource> = {
  vorrat: () => {
    const parts: Record<string, Mesh> = { ladung: load(), kiste: box() };
    for (const fill of ['voll', 'halb', 'rest'] as const) Object.assign(parts, { [`${fill}0`]: crates(fill), [`${fill}1`]: drums(fill), [`${fill}2`]: cargo(fill) });
    return {
      name: 'vorrat', parts: Object.entries(parts).map(([name, mesh]) => ({ name, mesh })),
      surface: { resolution: 512, style: 'gebaeude', dustHeight: 0.35, dustAmount: 0.6, reach: 0.4, rust: 0.12, alone: Object.keys(parts) },
    };
  },
};
