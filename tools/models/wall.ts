/** Mauer: ein Wandstück von Feld zu Feld (entlang der z-Achse) und der Pfosten, der die Stücke verbindet. Dahinter können Soldaten in Deckung gehen. */
import { Mesh } from './mesh.ts';
import type { ModelSource } from './model.ts';

const CONCRETE = '#b1a893';
const DARK = '#8c8472';
const SIDES = [-1, 1] as const;

function panel(): Mesh {
  const m = new Mesh();
  // Breiter Fuß, schräg zulaufend wie bei einer Fertigwand
  m.use('beton', DARK).box(0.96, 0.24, 2.02, { at: [0, -0.1, 0], top: [0.86, 1], bevel: 0.03 });
  for (const k of SIDES) {
    m.use('beton', CONCRETE, k > 0 ? 1 : 0.95).box(0.74, 0.42, 0.98, { at: [0, 0.12, k * 0.5], top: [0.6, 1], bevel: 0.025 });
    m.box(0.42, 0.98, 0.98, { at: [0, 0.52, k * 0.5], top: [0.86, 1], bevel: 0.025 });
    // Zinnen mit Schießscharte dazwischen
    m.box(0.4, 0.44, 0.52, { at: [0, 1.48, k * 0.72], top: [0.88, 0.96], bevel: 0.03 });
    // Hebeösen und Schalungsanker
    m.use('metall', '#6a4a34');
    for (const s of SIDES) for (const y of [0.78, 1.24]) m.cylinder(0.035, 0.035, 0.03, 8, { at: [s * 0.2, y, k * 0.5 + 0.28], rot: [0, 0, (-s * Math.PI) / 2], bevel: 0 }).cylinder(0.035, 0.035, 0.03, 8, { at: [s * 0.2, y, k * 0.5 - 0.28], rot: [0, 0, (-s * Math.PI) / 2], bevel: 0 });
    m.use('metall', '#4a4d4c').box(0.44, 0.05, 0.96, { at: [0, 1.46, k * 0.5], bevel: 0.01 });
  }
  // Streifen in der Farbe der Seite, auf beiden Seiten
  // Sandsäcke in der Scharte und am Fuß
  const sack = (x: number, y: number, z: number, turn: number, tone = 1): void => {
    m.use('stoff', '#a89163', tone).box(0.3, 0.16, 0.46, { at: [x, y, z], rot: [0, turn, 0], top: [0.8, 0.86], bevel: 0.07 });
  };
  sack(0.02, 1.5, 0.21, 0.08);
  sack(-0.03, 1.5, -0.2, -0.1, 0.92);
  for (const s of SIDES) for (let i = 0; i < 3; i++) sack(s * 0.5, 0.05, -0.55 + i * 0.5 + s * 0.12, s * 0.06 + i * 0.05, 0.86 + ((i * 3 + (s > 0 ? 1 : 0)) % 4) * 0.06);
  sack(0.52, 0.2, -0.2, 0.05, 0.95);
  sack(-0.5, 0.2, 0.25, -0.08, 0.9);
  return m;
}

function post(): Mesh {
  const m = new Mesh();
  m.use('beton', DARK).box(1.08, 0.3, 1.08, { at: [0, -0.12, 0], top: [0.88, 0.88], bevel: 0.04 });
  m.use('beton', CONCRETE).box(0.78, 1.86, 0.78, { at: [0, 0.16, 0], top: [0.82, 0.82], bevel: 0.05 });
  m.use('beton', DARK).box(0.82, 0.14, 0.82, { at: [0, 2.0, 0], top: [0.8, 0.8], bevel: 0.03 });
  for (const s of SIDES) for (const k of SIDES) m.use('metall', '#4a4d4c').box(0.07, 1.5, 0.07, { at: [s * 0.35, 0.2, k * 0.35], bevel: 0.01 });
  return m;
}

export function wall(): ModelSource {
  return {
    name: 'mauer',
    parts: [{ name: 'stueck', mesh: panel() }, { name: 'pfosten', mesh: post() }],
    surface: {
      resolution: 512, style: 'gebaeude', dustHeight: 0.7, dustAmount: 0.9, reach: 0.8, alone: ['pfosten'], place: { pfosten: [0, 0, 6] },
      decals: [
        ...SIDES.map((s) => ({ part: 'stueck', at: [s * 0.21, 1.12, 0] as [number, number, number], normal: [s, 0.06, 0] as [number, number, number], up: [0, 1, 0] as [number, number, number], size: [1.9, 0.16] as [number, number], shape: 'streifen' as const, color: 'team' as const })),
        ...([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([x, z]) => ({ part: 'pfosten', at: [x * 0.35, 1.72, z * 0.35] as [number, number, number], normal: [x, 0.05, z] as [number, number, number], up: [0, 1, 0] as [number, number, number], size: [0.5, 0.2] as [number, number], shape: 'streifen' as const, color: 'team' as const })),
      ],
    },
  };
}
