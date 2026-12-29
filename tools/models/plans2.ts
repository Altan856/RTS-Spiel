/**
 * Eigene Grundrisse je Land: Kaserne, Raffinerie, Labor und Raketenzentrale, dazu die Sockel der Abwehranlagen.
 * Fest bleiben die Lagen, die das Spiel kennt: Kasernentür bei z = -0.52, Entladestation der Raffinerie vorn,
 * Antenne des Labors bei (1.6, 3.85, -1.6), Startschacht bei (0.95, 0.35) und Leitturm bei (-2.35, 4.2, -2.2).
 */
import { cooler, ladder, pipe } from './buildings.ts';
import { block, dome, doorway, type Kit, parapet, roof, window } from './kit.ts';
import type { Mesh, P2, P3 } from './mesh.ts';
import { banner, bastion, chamfered, glazing, lunette, mudTower, ngon, type Plan, prism, rock, scaled, stack, thatch, vault } from './plans.ts';

const { PI, sin, cos } = Math;
const SIDES = [-1, 1] as const;
const STEEL = '#666c6e';
const DARK = '#26292a';
const GLASS = '#17303b';

const bush = (m: Mesh, x: number, z: number, s = 1, paint = '#4f6f33'): Mesh => m.use('stoff', paint).lathe([[0.24 * s, 0], [0.34 * s, 0.16 * s], [0.18 * s, 0.42 * s], [0, 0.5 * s]], 8, { at: [x, 0.2, z] });
const sphere = (r: number): P2[] => Array.from({ length: 11 }, (_, i): P2 => [Math.max(0.01, sin((i / 10) * PI)) * r, -cos((i / 10) * PI) * r]);

/* ---------- Kasernen: Tür in der Mitte bei z = -0.52 ---------- */

const BARRACKS: Record<string, Plan> = {
  /** Türkei: Karawanserei. Vier Flügel um einen Hof, Kuppelreihe hinten, hohes Tor vorn. */
  tuerkei(k, m) {
    block(k, m, 0, -1.6, 5.2, 1.8, 1.6);
    parapet(k, m, 0, 1.78, -1.6, 5.2, 1.8, false);
    for (let i = 0; i < 4; i++) dome(k, m, -1.95 + i * 1.3, 1.78, -1.7, 0.52, { drum: 0.12, ribs: 10 });
    for (const s of SIDES) {
      m.use(k.wallKind, k.wall).box(0.9, 1.2, 2.6, { at: [s * 2.15, 0.2, 0.55], bevel: 0.03 });
      m.use('beton', k.roof).box(1.15, 0.12, 2.75, { at: [s * 2.12, 1.42, 0.55], rot: [0, 0, s * 0.18], bevel: 0.02 });
      for (let i = 0; i < 3; i++) window(k, m, s * 1.69, 0.35, -0.35 + i * 0.85, 0.5, 0.6, -s * PI / 2);
      m.use(k.wallKind, k.wall).box(1.5, 1.0, 0.3, { at: [s * 1.6, 0.2, 1.95], bevel: 0.03 });
      m.use('beton', k.stone); prism(m, ngon(8, 0.42, s * 2.5, 2.0), 0.2, 1.75, 0.85, s * 2.5, 2.0);
      dome(k, m, s * 2.5, 1.72, 2.0, 0.33, { drum: 0.03, ribs: 8 });
      m.use('beton', k.stone, 1.1).box(0.3, 1.9, 0.5, { at: [s * 0.75, 0.2, 1.95], bevel: 0.03 });
    }
    m.use('beton', k.stone, 1.1).box(1.9, 0.4, 0.55, { at: [0, 1.95, 1.95], bevel: 0.04 });
    banner(m, 0, 2.05, 2.24, 1.4, 0.2);
    doorway(k, m, 0, -0.72, 0.85, 1.05);
  },

  /** Russland: langer zweigeschossiger Block mit steilem Dach, vorn Säulenvorbau und Kasernenhof. */
  russland(k, m) {
    m.use('beton', k.stone).box(5.3, 0.36, 2.1, { at: [0, 0.2, -1.65], bevel: 0.04 });
    m.use(k.wallKind, k.brick).box(5.1, 2.1, 1.9, { at: [0, 0.3, -1.65], bevel: 0.03 });
    for (let i = 0; i < 7; i++) m.use('beton', k.wall).box(0.16, 2.1, 0.1, { at: [-2.46 + i * 0.82, 0.3, -0.67], bevel: 0.02 });
    for (let i = 0; i < 6; i++) if (i < 2 || i > 3) for (const y of [0.65, 1.55]) window(k, m, -2.05 + i * 0.82, y, -0.7, 0.42, 0.5);
    for (const x of [-0.41, 0.41]) window(k, m, x, 1.75, -0.7, 0.42, 0.42);
    m.use('beton', k.wall, 1.05).box(5.35, 0.14, 2.15, { at: [0, 2.36, -1.65], bevel: 0.03 });
    roof(k, m, 0, 2.52, -1.65, 5.1, 1.9, 1.25, 0.2);
    for (const x of [-1.6, 1.6]) stack(k, m, x, -2.0, 2.9, 1.1, 0.17);
    for (const s of SIDES) m.use('beton', k.wall, 1.1).cylinder(0.11, 0.1, 1.35, 10, { at: [s * 0.72, 0.3, 0.05] });
    m.use('beton', k.wall, 1.05).loft([[-0.95, 0], [0.95, 0], [0, -0.55]].reverse() as unknown as P2[], 0, [[-0.95, 0], [0.95, 0], [0, -0.55]].reverse() as unknown as P2[], 0.85, { at: [0, 1.66, -0.7], rot: [PI / 2, 0, 0], bevel: 0.01 });
    m.use('beton', k.stone).box(1.8, 0.12, 0.9, { at: [0, 0.2, 0.0], bevel: 0.02 });
    doorway(k, m, 0, -0.72, 0.85, 1.05);
    // Panzersperren am Hof
    for (const x of [-2.3, -1.6, 1.6, 2.3]) for (const r of [[0.35, 0.35], [-0.35, 0.35], [0.35, -0.35]] as const) m.use('metall', '#6b4a3a').rod([x - r[0], 0.2, 2.2 - r[1]], [x + r[0], 0.75, 2.2 + r[1]], 0.05, 4);
    banner(m, 0, 2.38, -0.56, 1.6, 0.12);
  },

  /** Europa: zwei gegenläufige Holzhäuser mit Satteldach, dazwischen ein gläserner Gang. */
  europa(k, m) {
    for (const s of SIDES) {
      m.use('beton', '#b9b8b0').box(1.85, 0.25, 4.1, { at: [s * 1.75, 0.2, -0.65], bevel: 0.02 });
      m.use(s < 0 ? 'holz' : k.wallKind, s < 0 ? '#8d5f3c' : k.wall).box(1.7, 1.5, 3.9, { at: [s * 1.75, 0.4, -0.65], bevel: 0.02 });
      roof({ ...k, cover: 'sattel', wall: s < 0 ? '#8d5f3c' : k.wall, roof: s < 0 ? '#3f474b' : k.roof }, m, s * 1.75, 1.9, -0.65, 1.7, 3.9, 0.85, 0.2);
      glazing(m, s * 1.75, 0.6, 1.33, 1.1, 1.1, 0, true);
      for (const z of [-1.9, -0.7, 0.5]) glazing(m, s * 2.62, 0.95, z, 0.7, 0.55, s * PI / 2, z < 0);
      m.use('glas', '#1b2f57').box(0.05, 0.9, 1.6, { at: [s * 1.75 + s * 0.62, 2.05, -0.9], rot: [0, 0, s * 0.72], bevel: 0 });
    }
    m.use('glas', GLASS).box(1.9, 1.45, 1.6, { at: [0, 0.25, -1.55], bevel: 0 });
    glazing(m, 0, 0.35, -0.74, 1.7, 1.3, 0, true);
    m.use('blech', '#d9dad5').box(2.1, 0.12, 2.6, { at: [0, 1.75, -1.2], bevel: 0.02 });
    m.use('lack', 'T').box(2.12, 0.1, 0.06, { at: [0, 1.76, 0.1], bevel: 0.01 });
    for (const s of SIDES) m.use('metall', '#c9ced0').cylinder(0.05, 0.05, 1.55, 8, { at: [s * 0.8, 0.2, 0.0] });
    m.use('metall', k.door).box(0.85, 1.05, 0.06, { at: [0, 0.2, -0.62], bevel: 0.01 });
    for (const s of SIDES) bush(m, s * 0.75, 0.7, 0.8);
  },

  /** Arabien: rundes Wüstenfort. Der Ring ist vorn offen, hinten steht der Wohnturm mit der Tür. */
  arabien(k, m) {
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * PI * 2;
      if (cos(a) > 0.82) continue;
      m.use(k.wallKind, k.wall).box(1.2, 1.35, 0.42, { at: [sin(a) * 2.3, 0.2, cos(a) * 2.3 - 0.1], rot: [0, a, 0], top: [0.97, 0.75], bevel: 0.03 });
      for (const o of [-0.35, 0.1]) m.share('zinne fort', () => m.use(k.wallKind, k.wall, 1.06).box(0.22, 0.22, 0.2, { at: [sin(a) * 2.28 + cos(a) * o, 1.53, cos(a) * 2.28 - 0.1 - sin(a) * o], rot: [0, a, 0], top: [0.55, 1], bevel: 0.015 }));
    }
    for (const s of SIDES) bastion(k, m, s * 1.35, 1.75, 0.45, 1.75);
    m.use(k.wallKind, k.wall, 1.03).box(2.5, 2.3, 1.5, { at: [0, 0.2, -1.5], top: [0.95, 0.95], bevel: 0.04 });
    parapet(k, m, 0, 2.45, -1.5, 2.35, 1.4, true);
    dome(k, m, 0, 2.45, -1.5, 0.6, { drum: 0.2, paint: k.trim, ribs: 12 });
    for (const x of [-0.85, 0.85]) window(k, m, x, 1.5, -0.75, 0.38, 0.4);
    for (const s of SIDES) banner(m, s * 0.68, 0.6, -0.7, 0.18, 0.9);
    doorway(k, m, 0, -0.72, 0.8, 1.05);
    // Sonnensegel im Hof
    m.use('stoff', '#eadfc6').box(1.5, 0.03, 1.3, { at: [-1.2, 1.35, 0.5], rot: [0.12, 0, 0.1], bevel: 0 });
    m.use('holz', '#6b4a2c').rod([-0.5, 0.2, 1.1], [-0.5, 1.4, 1.1], 0.03, 5).rod([-1.85, 0.2, 1.1], [-1.85, 1.25, 1.1], 0.03, 5);
  },

  /** Indien: zwei Geschosse mit umlaufenden Veranden, Pavillons auf den Ecken, breite Treppe. */
  indien(k, m) {
    m.use('beton', k.stone).box(5.5, 0.3, 3.2, { at: [0, 0.2, -1.2], bevel: 0.04 });
    m.use(k.wallKind, k.wall).box(4.4, 1.35, 1.7, { at: [0, 0.45, -1.6], bevel: 0.03 }).box(3.2, 1.05, 1.5, { at: [0, 1.95, -1.6], bevel: 0.03 });
    m.use('beton', k.stone, 1.08).box(5.4, 0.12, 2.9, { at: [0, 1.8, -1.35], bevel: 0.03 }).box(3.6, 0.1, 1.9, { at: [0, 2.98, -1.6], bevel: 0.03 });
    m.use('lack', 'T').box(5.42, 0.07, 0.05, { at: [0, 1.83, 0.12], bevel: 0 });
    for (let i = 0; i < 8; i++) if (i !== 3 && i !== 4) m.share('pfeiler', () => m.use('beton', k.stone, 1.1).cylinder(0.1, 0.08, 1.35, 8, { at: [-2.5 + i * 0.714, 0.46, 0.0] }));
    for (let i = 0; i < 6; i++) m.share('brueste', () => m.use(k.wallKind, k.wall, 1.06).box(0.7, 0.26, 0.08, { at: [-2.2 + i * 0.88, 1.92, 0.02], bevel: 0.02 }));
    for (const x of [-1.7, -1.0, 1.0, 1.7]) window(k, m, x, 0.8, -0.73, 0.42, 0.55);
    for (const x of [-1.05, 0, 1.05]) window(k, m, x, 2.15, -0.83, 0.42, 0.5);
    for (const s of SIDES) {
      for (const sx of SIDES) for (const sz of SIDES) m.use('beton', k.wall).cylinder(0.06, 0.05, 0.55, 7, { at: [s * 2.25 + sx * 0.28, 1.92, -1.9 + sz * 0.28] });
      m.use('beton', k.stone, 1.08).box(0.85, 0.07, 0.85, { at: [s * 2.25, 2.46, -1.9], bevel: 0.01 });
      dome(k, m, s * 2.25, 2.52, -1.9, 0.33, { drum: 0.03, ribs: 8 });
    }
    dome(k, m, 0, 3.06, -1.6, 0.62, { drum: 0.18, ribs: 12 });
    doorway(k, m, 0, -0.72, 0.85, 1.05);
    for (let i = 0; i < 2; i++) m.use('beton', k.stone, 1.05).box(1.5, 0.14 - i * 0.02, 0.35, { at: [0, 0.2, 0.75 - i * 0.2], bevel: 0.01 });
  },

  /** Pakistan: drei erdbedeckte Bogenbunker nebeneinander, in der Mitte das Schutztor. */
  pakistan(k, m) {
    for (const [x, w, h, z, d] of [[-1.8, 1.7, 1.25, -1.2, 2.5], [0, 2.0, 1.65, -1.75, 2.0], [1.8, 1.7, 1.25, -1.2, 2.5]] as const) {
      vault(m, x, 0.2, z, w, d, h, k.wall, 10, 'beton');
      m.use('beton', k.stone, 1.05); lunette(m, x, 0.2, z + d / 2 - 0.12, w - 0.04, h - 0.02, 0.1, 10);
      // Erde und Bewuchs obenauf
      m.use('erde', '#7f7a4a').loft([[x - w * 0.36, z - d / 2], [x + w * 0.36, z - d / 2], [x + w * 0.36, z + d / 2 - 0.35], [x - w * 0.36, z + d / 2 - 0.35]], 0.2 + h * 0.72, [[x - w * 0.2, z - d / 2 + 0.1], [x + w * 0.2, z - d / 2 + 0.1], [x + w * 0.2, z + d / 2 - 0.5], [x - w * 0.2, z + d / 2 - 0.5]], 0.32 + h, { bevel: 0.08 });
      for (let i = 0; i < 3; i++) m.use('stoff', i % 2 ? '#5b6b35' : '#6c7a3d').lathe([[0.14, 0], [0.2, 0.1], [0, 0.3]], 7, { at: [x - 0.25 + i * 0.25, 0.28 + h, z - 0.6 + i * 0.5] });
      if (x) {
        m.use('metall', k.door).box(0.75, 0.85, 0.06, { at: [x, 0.2, z + d / 2 + 0.02], bevel: 0.02 });
        m.use('metall', '#0d0e0f').box(0.5, 0.09, 0.03, { at: [x, 0.8, z + d / 2 + 0.05], bevel: 0 });
      }
    }
    for (const s of SIDES) {
      rock(m, s * 2.6, -2.35, 0.9, 1.0, 1.1, s > 0 ? 3 : 5);
      m.use('beton', k.wall).box(0.16, 0.8, 1.3, { at: [s * 0.95, 0.2, 0.55], top: [1, 0.7], bevel: 0.03 });
      m.use('metall', '#a9aeac').cylinder(0.1, 0.1, 0.7, 10, { at: [s * 0.5, 1.7, -2.2] }).lathe([[0.18, 0], [0, 0.12]], 10, { at: [s * 0.5, 2.38, -2.2] });
    }
    m.use('beton', k.wall).box(1.5, 0.2, 0.35, { at: [0, 1.3, -0.62], bevel: 0.03 });
    banner(m, 0, 1.34, -0.42, 1.2, 0.12);
    doorway({ ...k, pillars: false }, m, 0, -0.76, 0.85, 1.0);
  },

  /** Japan: niedriger Dojo mit Holzveranda, zwei Seitenflügel, Kiesgarten im Hof. */
  japan(k, m) {
    m.use('holz', '#6e5236').box(5.4, 0.22, 2.7, { at: [0, 0.2, -1.35], bevel: 0.02 });
    m.use(k.wallKind, k.wall).box(4.4, 1.3, 1.6, { at: [0, 0.4, -1.65], bevel: 0.02 });
    for (let i = 0; i < 9; i++) if (Math.abs(i - 4) > 1) m.use('holz', k.trim).box(0.09, 1.3, 0.09, { at: [-2.2 + i * 0.55, 0.4, -0.82], bevel: 0.01 });
    for (const s of SIDES) m.use('licht', k.light, 1, 0.5).box(1.35, 0.75, 0.03, { at: [s * 1.38, 0.6, -0.84], bevel: 0 }).set({ glow: 0 });
    roof(k, m, 0, 1.78, -1.55, 4.9, 2.1, 1.35, 0.3);
    for (const s of SIDES) {
      m.use(k.wallKind, k.wall).box(1.05, 1.0, 1.7, { at: [s * 2.1, 0.2, 0.95], bevel: 0.02 });
      m.use('holz', k.trim).box(1.1, 0.3, 1.75, { at: [s * 2.1, 0.2, 0.95], bevel: 0.01 });
      roof({ ...k, cover: 'walm', roof: k.roof }, m, s * 2.1, 1.26, 0.95, 1.05, 1.7, 0.5, 0.22);
      glazing(m, s * 2.1, 0.6, 1.82, 0.6, 0.42, 0, true);
    }
    // Kiesgarten mit Wellen und Steinen
    m.use('beton', '#cfcabb').box(2.6, 0.04, 1.7, { at: [0, 0.2, 1.35], bevel: 0.01 });
    for (let i = 0; i < 7; i++) m.use('beton', '#b5b0a0').box(2.5, 0.015, 0.05, { at: [0, 0.24, 0.65 + i * 0.23], bevel: 0 });
    for (const [x, z, r] of [[-0.85, 1.5, 0.22], [-0.5, 1.72, 0.14], [0.85, 1.2, 0.18]] as const) m.use('beton', '#76746d').lathe([[r, 0], [r * 0.9, r * 0.6], [r * 0.4, r * 1.1], [0, r * 1.15]], 8, { at: [x, 0.22, z] });
    banner(m, -0.62, 0.5, -0.76, 0.2, 0.95); banner(m, 0.62, 0.5, -0.76, 0.2, 0.95);
    doorway({ ...k, pillars: false }, m, 0, -0.74, 0.85, 1.0);
  },

  /** Afrika: Runddorf. Fünf Lehmhütten im Halbkreis, die mittlere ist das Mannschaftshaus. */
  afrika(k, m) {
    mudTower(k, m, 0, -1.65, 1.15, 1.7);
    mudTower(k, m, -1.95, -1.45, 0.78, 1.25);
    mudTower(k, m, 1.95, -1.45, 0.78, 1.25);
    mudTower(k, m, -2.05, 0.65, 0.68, 1.1);
    mudTower(k, m, 2.05, 0.65, 0.68, 1.1);
    for (const s of SIDES) {
      m.use('beton', k.wall, 0.96).box(0.34, 0.85, 1.2, { at: [s * 2.1, 0.2, -0.4], top: [0.6, 1], bevel: 0.08 });
      m.use('holz', k.door).box(0.4, 0.7, 0.06, { at: [s * 2.05, 0.2, 1.34], bevel: 0.02 });
      for (let i = 0; i < 6; i++) m.use('holz', '#6b4a2c').rod([s * (0.95 + i * 0.28), 0.2, 2.45], [s * (0.95 + i * 0.28), 0.85, 2.45], 0.05, 6);
      m.use('holz', '#6b4a2c').rod([s * 0.9, 0.65, 2.45], [s * 2.45, 0.65, 2.45], 0.04, 5);
    }
    // Vorbau für die Tür
    m.use('beton', k.wall, 1.05).box(1.35, 1.35, 0.55, { at: [0, 0.2, -0.86], top: [0.85, 0.85], bevel: 0.08 });
    m.use('holz', k.door, 0.55).box(0.84, 1.02, 0.05, { at: [0, 0.2, -0.57], bevel: 0.01 });
    m.use('lack', 'T').box(1.0, 0.14, 0.05, { at: [0, 1.3, -0.57], bevel: 0.01 });
    for (let i = 0; i < 14; i++) m.share('raute kaserne', () => m.use('beton', k.trim).box(0.12, 0.12, 0.05, { at: [sin(i * 0.449) * 1.1, 1.35, -1.65 + cos(i * 0.449) * 1.1], rot: [0, i * 0.449, PI / 4], bevel: 0 }));
    // Feuerstelle
    for (let i = 0; i < 8; i++) m.use('beton', '#77705f').box(0.16, 0.12, 0.12, { at: [sin(i * 0.785) * 0.34, 0.2, 1.3 + cos(i * 0.785) * 0.34], rot: [0, i * 0.785, 0], bevel: 0.04 });
    m.use('licht', '#ff9a3e', 1, 1).lathe([[0.16, 0], [0.1, 0.14], [0, 0.3]], 7, { at: [0, 0.22, 1.3] }).set({ glow: 0 });
  },

  /** Südamerika: Hacienda über Eck mit Arkaden und Glockenwand über der Tür. */
  suedamerika(k, m) {
    block(k, m, 0, -1.7, 5.2, 1.7, 1.45);
    roof(k, m, 0, 1.82, -1.7, 5.2, 1.7, 0.95, 0.25);
    block(k, m, -2.0, 0.55, 1.25, 2.7, 1.25);
    roof(k, m, -2.0, 1.6, 0.55, 1.25, 2.7, 0.7, 0.2);
    for (const z of [0, 0.9]) window(k, m, -1.36, 0.75, z, 0.42, 0.5, PI / 2);
    // Arkaden vor dem Haupthaus
    for (let i = 0; i < 4; i++) m.use(k.wallKind, k.wall).cylinder(0.12, 0.1, 1.15, 9, { at: [0.8 + i * 0.6, 0.2, 0.05] });
    m.use(k.wallKind, k.wall).box(2.2, 0.2, 0.22, { at: [1.65, 1.32, 0.05], bevel: 0.02 });
    m.use('beton', k.roof).box(2.4, 0.09, 1.1, { at: [1.65, 1.6, -0.35], rot: [0.28, 0, 0], bevel: 0.01 });
    for (let i = 0; i < 9; i++) m.use('beton', k.roof, 0.85).rod([0.55 + i * 0.27, 1.8, -0.85], [0.55 + i * 0.27, 1.5, 0.22], 0.045, 5);
    for (const x of [1.2, 2.0]) window(k, m, x, 0.7, -0.82, 0.42, 0.5);
    // Glockenwand
    m.use(k.wallKind, k.wall, 1.05).box(1.5, 2.3, 0.35, { at: [0, 0.2, -0.88], bevel: 0.03 });
    m.box(1.15, 0.75, 0.35, { at: [0, 2.48, -0.88], top: [0.6, 1], bevel: 0.03 });
    m.use('metall', '#0f0d0b').box(0.42, 0.5, 0.05, { at: [0, 2.5, -0.7], bevel: 0.02 });
    m.use('metall', k.gold).lathe([[0.16, 0], [0.12, 0.1], [0.08, 0.22], [0.02, 0.26]], 12, { at: [0, 2.58, -0.68] });
    m.use('beton', k.trim).box(1.65, 0.08, 0.42, { at: [0, 2.44, -0.88], bevel: 0.01 });
    banner(m, 0, 1.6, -0.68, 1.1, 0.16);
    doorway({ ...k, pillars: false }, m, 0, -0.74, 0.85, 1.0);
    // Brunnen im Hof
    m.use('beton', k.stone).cylinder(0.42, 0.42, 0.35, 14, { at: [1.6, 0.2, 1.4], bevel: 0.04 });
    m.use('glas', '#2f6d7a').cylinder(0.32, 0.32, 0.03, 14, { at: [1.6, 0.54, 1.4], bevel: 0 });
    for (const s of SIDES) m.use('holz', '#6b4a2c').rod([1.6 + s * 0.4, 0.4, 1.4], [1.6 + s * 0.4, 1.25, 1.4], 0.04, 6);
    m.use('beton', k.roof).box(1.1, 0.08, 0.6, { at: [1.6, 1.25, 1.4], top: [0.9, 0.2], bevel: 0.01 });
    for (const x of [2.45, 0.7]) bush(m, x, 2.3, 0.9, '#5b8238');
  },
};

/* ---------- Raffinerien: Haus links hinten, Entladestation vorn ---------- */

const tank = (m: Mesh, x: number, z: number, r: number, h: number, paint: string, trim: string): void => {
  m.use('lack', paint).cylinder(r, r, h, 26, { at: [x, 0.2, z], bevel: 0.03 }).lathe([[r, 0], [r * 0.5, r * 0.16], [0, r * 0.2]], 26, { at: [x, 0.2 + h, z] });
  m.use('lack', trim).cylinder(r + 0.015, r + 0.015, 0.12, 26, { at: [x, 0.2 + h * 0.72, z], bevel: 0 });
  ladder(m, x + r + 0.02, z, 0.2, 0.1 + h, 0, 0);
};
const ball = (m: Mesh, x: number, z: number, r: number, trim: string): void => {
  m.use('lack', '#d0cdc0').lathe(sphere(r), 24, { at: [x, 0.75 + r, z] });
  m.use('lack', trim).cylinder(r + 0.015, r + 0.015, 0.12, 24, { at: [x, 0.69 + r, z], bevel: 0 });
  for (let i = 0; i < 7; i++) m.use('metall', STEEL).rod([x + sin(i * 0.8976) * r * 0.95, 0.2, z + cos(i * 0.8976) * r * 0.95], [x + sin(i * 0.8976) * r * 0.95, 0.75 + r, z + cos(i * 0.8976) * r * 0.95], 0.05, 5);
};
const column = (m: Mesh, x: number, z: number, r: number, h: number, paint = '#a9aca6'): void => {
  m.use('metall', paint).cylinder(r, r, h, 18, { at: [x, 0.2, z] }).lathe([[r, 0], [r * 0.7, r * 0.45], [0, r * 0.6]], 18, { at: [x, 0.2 + h, z] });
  for (let y = 1.3; y < h; y += 1.1) m.use('metall', STEEL).cylinder(r + 0.24, r + 0.24, 0.05, 14, { at: [x, y, z], bevel: 0 });
};

const REFINERY: Record<string, Plan> = {
  /** Türkei: achteckige Mühle mit Kuppel, drei Rundspeicher in einer Reihe. */
  tuerkei(k, m) {
    const [x, z] = [-2.0, -1.4];
    m.use(k.wallKind, k.wall); prism(m, ngon(8, 1.8, x, z), 0.2, 2.35, 0.97, x, z);
    m.use('beton', k.stone, 1.08); prism(m, ngon(8, 1.92, x, z), 2.32, 2.5, 1, x, z);
    dome({ ...k, cover: 'kuppel', roof: '#7f8d92' }, m, x, 2.5, z, 1.3, { drum: 0.3, ribs: 18 });
    for (const a of [0, PI / 4, -PI / 4]) window(k, m, x + sin(a) * 1.66, 1.0, z + cos(a) * 1.66, 0.55, 0.65, a);
    for (let i = 0; i < 3; i++) {
      const sx = 0.55 + i * 1.3;
      m.use('beton', '#d6d1c4').cylinder(0.6, 0.6, 3.1, 22, { at: [sx, 0.2, -2.7], bevel: 0.02 });
      m.use('blech', '#8d989b').lathe([[0.66, 0], [0.35, 0.3], [0, 0.42]], 22, { at: [sx, 3.3, -2.7] });
      m.use('lack', i === 1 ? 'T' : k.trim).cylinder(0.612, 0.612, 0.2, 22, { at: [sx, 2.6, -2.7], bevel: 0 });
    }
    m.use('metall', STEEL).box(3.4, 0.2, 0.4, { at: [1.85, 3.72, -2.7], bevel: 0.02 });
    pipe(m, [[0.3, 3.8, -2.7], [-0.6, 3.8, -2.7], [-0.6, 2.2, -2.2]], 0.11, '#9ea49c');
    column(m, 2.9, -0.7, 0.34, 3.2);
    stack(k, m, -3.3, -3.2, 0.2, 4.8, 0.32, '#c9c4b6');
  },

  /** Russland: zwei wuchtige Rosttanks, Backsteinhaus, Fackelmast mit Flamme. */
  russland(k, m) {
    block({ ...k, wall: k.brick }, m, -2.0, -1.5, 3.2, 3.3, 2.0);
    roof(k, m, -2.0, 2.3, -1.5, 3.2, 3.3, 1.2, 0.22);
    for (const x of [-2.9, -1.9]) window(k, m, x, 1.0, 0.17, 0.55, 0.7);
    tank(m, 0.95, -2.5, 1.05, 2.3, '#8a5c44', '#c9c2ae');
    tank(m, 2.75, -1.1, 0.95, 1.8, '#8f9389', 'T');
    column(m, 2.8, -3.05, 0.36, 4.4, '#8b8f88');
    // Fackel
    for (const [dx, dz] of [[-0.25, -0.2], [0.25, -0.2], [0, 0.25]] as const) m.use('metall', STEEL).rod([0.0 + dx, 0.2, -0.6 + dz], [0.0, 5.0, -0.6], 0.035, 5);
    m.use('metall', '#7a4a38').cylinder(0.09, 0.07, 5.4, 10, { at: [0.0, 0.2, -0.6] });
    m.use('licht', '#ff9a3e', 1, 1).lathe([[0.1, 0], [0.22, 0.2], [0.12, 0.55], [0, 0.9]], 9, { at: [0.0, 5.6, -0.6] }).set({ glow: 0 });
    pipe(m, [[0.95, 2.6, -1.4], [0.95, 2.6, -0.9], [2.0, 2.2, -0.9]], 0.12, '#8a5c44');
    stack(k, m, -3.1, -3.1, 0.2, 5.6, 0.42);
  },

  /** Europa: vier schlanke weiße Silos, gläserner Verteiler, begrüntes Pultdach. */
  europa(k, m) {
    m.use('blech', '#e6e5df').box(3.3, 2.1, 3.3, { at: [-2.0, 0.2, -1.5], bevel: 0.03 });
    m.use('blech', '#cfd2ce').box(3.6, 0.16, 3.7, { at: [-2.0, 2.45, -1.5], rot: [0.13, 0, 0], bevel: 0.02 });
    m.use('erde', '#5f7a3c').box(3.2, 0.08, 3.3, { at: [-2.0, 2.6, -1.5], rot: [0.13, 0, 0], bevel: 0.02 });
    glazing(m, -2.0, 0.7, 0.17, 2.8, 0.9, 0, true);
    glazing(m, -3.68, 0.9, -1.5, 2.4, 0.7, -PI / 2);
    for (let i = 0; i < 4; i++) {
      const x = 0.35 + i * 0.95;
      m.use('lack', '#ecebe5').cylinder(0.44, 0.44, 3.9 - i * 0.35, 22, { at: [x, 0.2, -2.9], bevel: 0.03 }).lathe([[0.44, 0], [0.3, 0.2], [0, 0.28]], 22, { at: [x, 4.1 - i * 0.35, -2.9] });
      m.use('lack', i % 2 ? k.gold : 'T').cylinder(0.45, 0.45, 0.35, 22, { at: [x, 3.1 - i * 0.35, -2.9], bevel: 0 });
    }
    m.use('glas', '#28505e').box(2.6, 1.3, 1.1, { at: [2.1, 0.9, -1.0], bevel: 0 });
    for (const sx of SIDES) for (const sz of SIDES) m.use('lack', k.gold).box(0.1, 2.1, 0.1, { at: [2.1 + sx * 1.3, 0.2, -1.0 + sz * 0.55], bevel: 0.01 });
    m.use('blech', '#d9dad5').box(2.9, 0.12, 1.4, { at: [2.1, 2.25, -1.0], bevel: 0.02 });
    for (const x of [1.4, 2.8]) pipe(m, [[x, 1.6, -1.5], [x, 1.6, -2.4]], 0.1, '#c9ced0');
    pipe(m, [[0.8, 1.6, -1.0], [-0.35, 1.6, -1.0]], 0.13, '#c9ced0');
  },

  /** Arabien: drei hohe Kolonnen in einer Reihe, Kugeltanks, Lehmhaus mit Windturm. */
  arabien(k, m) {
    m.use(k.wallKind, k.wall).box(3.2, 2.1, 3.2, { at: [-2.05, 0.2, -1.5], top: [0.95, 0.95], bevel: 0.05 });
    parapet({ ...k, cover: 'zinnen' }, m, -2.05, 2.26, -1.5, 3.05, 3.05, true);
    for (const x of [-2.8, -1.8]) window(k, m, x, 1.0, 0.09, 0.5, 0.65);
    m.use(k.wallKind, k.wall).box(0.8, 2.1, 0.8, { at: [-2.95, 2.3, -2.4], bevel: 0.03 });
    for (const i of [-1, 0, 1]) m.use('metall', '#2a2118').box(0.11, 0.9, 0.03, { at: [-2.95 + i * 0.2, 3.2, -1.99], bevel: 0 });
    m.use('beton', k.stone, 1.1).box(0.92, 0.1, 0.92, { at: [-2.95, 4.4, -2.4], bevel: 0.02 });
    for (let i = 0; i < 3; i++) column(m, 0.35 + i * 1.05, -3.0, 0.3 + (i % 2) * 0.08, 4.9 - i * 0.8, '#c2beb0');
    pipe(m, [[0.35, 4.2, -2.75], [0.35, 4.2, -2.3], [2.45, 3.3, -2.3], [2.45, 3.3, -2.75]], 0.08, '#9ea49c');
    ball(m, 1.15, -1.35, 0.72, 'T');
    ball(m, 2.85, -1.15, 0.72, k.trim);
    m.use('licht', '#ff9a3e', 1, 1).lathe([[0.08, 0], [0.18, 0.16], [0, 0.6]], 9, { at: [0.35, 5.35, -3.0] }).set({ glow: 0 });
  },

  /** Indien: drei Bienenkorb-Öfen aus Klinker, Backsteinhaus mit Dachterrasse. */
  indien(k, m) {
    block(k, m, -2.0, -1.5, 3.2, 3.2, 1.9);
    parapet(k, m, -2.0, 2.08, -1.5, 3.2, 3.2, false);
    for (const x of [-2.9, -1.9]) window(k, m, x, 1.0, 0.12, 0.55, 0.65);
    m.use(k.wallKind, k.wall).box(1.3, 0.95, 1.3, { at: [-2.5, 2.1, -2.0], bevel: 0.03 });
    dome({ ...k, cover: 'pavillon', roof: '#e2d8c2' }, m, -2.5, 3.05, -2.0, 0.6, { drum: 0.12, ribs: 10 });
    for (const [x, z, r] of [[0.6, -2.65, 1.0], [2.75, -2.6, 0.95], [1.75, -0.85, 0.85]] as const) {
      m.use('beton', k.brick).lathe([[r, 0], [r * 1.02, r * 0.55], [r * 0.86, r * 1.25], [r * 0.5, r * 1.75], [r * 0.24, r * 1.95], [r * 0.22, r * 2.5], [r * 0.27, r * 2.6]], 22, { at: [x, 0.2, z] });
      for (const f of [0.3, 0.85, 1.35]) m.use('beton', k.stone, 0.95).cylinder(r * (f > 1.2 ? 0.8 : 1.03), r * (f > 1.2 ? 0.78 : 1.0), 0.08, 22, { at: [x, 0.2 + r * f, z], bevel: 0 });
      m.use('metall', '#140d09').box(0.5, 0.6, 0.1, { at: [x, 0.2, z + r * 0.98], bevel: 0.03 });
      m.use('licht', '#ff8a30', 1, 1).box(0.32, 0.28, 0.02, { at: [x, 0.22, z + r * 0.98 + 0.06], bevel: 0 }).set({ glow: 0 });
    }
    m.use('beton', k.brick); prism(m, ngon(8, 0.4, -3.2, -3.2), 0.2, 5.6, 0.62, -3.2, -3.2);
    m.use('lack', 'T'); prism(m, ngon(8, 0.32, -3.2, -3.2), 4.6, 4.85, 0.98, -3.2, -3.2, 0);
  },

  /** Pakistan: Tanks auf Felsterrassen, halb in den Berg gesetzt. */
  pakistan(k, m) {
    rock(m, 1.1, -3.0, 4.6, 1.6, 2.2, 2);
    rock(m, 3.0, -1.7, 1.6, 2.2, 1.3, 5);
    m.use('beton', k.stone).box(3.6, 1.1, 1.9, { at: [1.0, 0.2, -2.1], top: [0.97, 0.9], bevel: 0.05 });
    for (const [x, paint] of [[-0.05, '#e6e2d6'], [1.15, 'T'], [2.2, '#e6e2d6']] as const) {
      m.use('lack', '#dedace').cylinder(0.52, 0.52, 1.5, 22, { at: [x, 1.28, -2.1], bevel: 0.03 }).lathe([[0.52, 0], [0.3, 0.2], [0, 0.26]], 22, { at: [x, 2.78, -2.1] });
      m.use('lack', paint).cylinder(0.53, 0.53, 0.18, 22, { at: [x, 2.3, -2.1], bevel: 0 });
    }
    m.use('beton', k.wall).loft(chamfered(-2.1, -1.5, 3.2, 3.3, 0.5), 0.2, scaled(chamfered(-2.1, -1.5, 3.2, 3.3, 0.5), 0.84, -2.1, -1.5), 2.4, { bevel: 0.05 });
    m.use('beton', k.stone, 1.05).loft(scaled(chamfered(-2.1, -1.5, 3.2, 3.3, 0.5), 0.9, -2.1, -1.5), 2.38, scaled(chamfered(-2.1, -1.5, 3.2, 3.3, 0.5), 0.86, -2.1, -1.5), 2.56, { bevel: 0.03 });
    dome({ ...k, cover: 'kuppel' }, m, -2.1, 2.55, -1.5, 0.85, { drum: 0.15, paint: k.wall, ribs: 0 });
    for (const x of [-2.75, -1.6]) m.use('metall', '#0d0e0f').box(0.6, 0.14, 0.2, { at: [x, 1.35, -0.04], bevel: 0 });
    column(m, 2.95, -0.55, 0.32, 3.4);
    pipe(m, [[2.2, 1.6, -1.55], [2.2, 1.6, -0.9], [2.7, 1.6, -0.6]], 0.09, '#9ea49c');
    stack(k, m, -3.4, -3.3, 0.2, 4.4, 0.28, '#c9c4b6');
  },

  /** Japan: kompakter Anlagenwürfel aus Stahlrahmen und Rohren, daneben ein Haus mit geschwungenem Dach. */
  japan(k, m) {
    m.use(k.wallKind, k.wall).box(3.0, 1.75, 3.0, { at: [-2.1, 0.2, -1.4], bevel: 0.02 });
    m.use('holz', k.trim).box(3.08, 0.5, 3.08, { at: [-2.1, 0.2, -1.4], bevel: 0.01 });
    for (const x of [-2.9, -2.0]) glazing(m, x, 1.0, 0.12, 0.7, 0.55, 0, true);
    roof({ ...k, cover: 'pagode' }, m, -2.1, 2.02, -1.4, 3.0, 3.0, 1.35, 0.28);
    // Rahmenwürfel
    const [x0, x1, z0, z1] = [0.0, 3.4, -3.4, -0.9];
    for (const x of [x0, (x0 + x1) / 2, x1]) for (const z of [z0, z1]) m.use('metall', '#c9ced0').box(0.12, 3.7, 0.12, { at: [x, 0.2, z], bevel: 0.01 });
    for (const y of [1.35, 2.6, 3.85]) {
      for (const z of [z0, z1]) m.use('metall', '#c9ced0').box(x1 - x0, 0.12, 0.12, { at: [(x0 + x1) / 2, y, z], bevel: 0.01 });
      for (const x of [x0, x1]) m.use('metall', '#c9ced0').box(0.12, 0.12, z1 - z0, { at: [x, y, (z0 + z1) / 2], bevel: 0.01 });
      m.use('metall', '#5b6266').box(x1 - x0 - 0.1, 0.04, 1.2, { at: [(x0 + x1) / 2, y + 0.06, z0 + 0.65], bevel: 0 });
    }
    for (const [x, y, z, l] of [[0.95, 0.35, -1.45, 1.3], [2.5, 0.35, -1.45, 1.3], [0.95, 1.6, -1.45, 1.3], [2.5, 1.6, -1.45, 1.3], [0.95, 2.85, -1.45, 1.3], [2.5, 2.85, -1.45, 1.3], [2.4, 4.0, -2.6, 1.6]] as const) m.use('lack', y > 3.9 ? k.trim : '#d8dad6').tube([[0, 0, 0, 0.05, 0.05], [0, 0.12, 0, 0.36, 0.36], [0, l - 0.12, 0, 0.36, 0.36], [0, l, 0, 0.05, 0.05]], 16, { at: [x + l / 2, y + 0.3, z], rot: [0, 0, PI / 2] });
    m.use('lack', 'T').box(3.5, 0.2, 0.05, { at: [(x0 + x1) / 2, 3.82, z1 + 0.08], bevel: 0.01 });
    for (const [x, h] of [[0.75, 5.1], [1.35, 4.6]] as const) m.use('metall', '#a9aca6').cylinder(0.22, 0.22, h - 0.2, 16, { at: [x, 0.2, -2.9] }).lathe([[0.22, 0], [0, 0.14]], 16, { at: [x, h, -2.9] });
    pipe(m, [[2.6, 1.6, -1.2], [2.6, 1.6, -0.6], [0.6, 1.6, -0.6], [0.6, 2.2, -0.6], [0.6, 2.2, -1.3]], 0.08, '#b5794a');
  },

  /** Afrika: Kornspeicher aus Lehm mit Strohhauben auf Pfählen, Wellblechhaus. */
  afrika(k, m) {
    m.use('blech', '#a07a55').box(3.1, 1.9, 3.1, { at: [-2.05, 0.2, -1.5], bevel: 0.03 });
    m.use('blech', '#9a8f7c').box(3.7, 0.07, 3.7, { at: [-2.05, 2.35, -1.5], rot: [0.12, 0, 0.05], bevel: 0 });
    for (let i = 0; i < 15; i++) m.use('blech', i % 6 === 2 ? '#8a5536' : '#a99d89').rod([-3.75 + i * 0.245, 2.36 + i * 0.012, -3.3], [-3.75 + i * 0.245, 2.0 + i * 0.012, 0.32], 0.05, 5);
    for (const x of [-2.9, -1.9]) window(k, m, x, 0.95, 0.07, 0.45, 0.5);
    for (const [x, z, r, h] of [[0.5, -2.7, 0.75, 2.1], [2.55, -2.6, 0.85, 2.5], [1.7, -0.95, 0.65, 1.7]] as const) {
      for (let i = 0; i < 6; i++) m.use('holz', '#5b4028').rod([x + sin(i * 1.047) * r * 0.7, 0.2, z + cos(i * 1.047) * r * 0.7], [x + sin(i * 1.047) * r * 0.7, 0.75, z + cos(i * 1.047) * r * 0.7], 0.07, 6);
      m.use('beton', k.wall).lathe([[r * 0.75, 0], [r * 1.02, h * 0.35], [r * 0.95, h * 0.75], [r * 0.62, h]], 20, { at: [x, 0.7, z] });
      thatch(m, x, 0.62 + h, z, r * 1.05, r * 1.1);
      m.use('beton', k.trim).cylinder(r * 1.0, r * 1.0, 0.1, 20, { at: [x, 0.7 + h * 0.5, z], bevel: 0 });
    }
    m.use('beton', k.wall).lathe([[0.55, 0.2], [0.42, 2.0], [0.28, 4.6], [0.34, 4.75]], 16, { at: [-3.2, 0, -3.25] });
    m.use('lack', 'T').cylinder(0.335, 0.32, 0.25, 16, { at: [-3.2, 3.9, -3.25], bevel: 0 });
    m.use('metall', '#5d6a6c').cylinder(0.4, 0.4, 0.9, 14, { at: [3.2, 0.2, -0.6], bevel: 0.03 });
  },

  /** Südamerika: kupferne Brennblasen mit Schwanenhals, Ziegelhaus, gemauerter Schlot. */
  suedamerika(k, m) {
    block(k, m, -2.0, -1.5, 3.2, 3.2, 1.85);
    roof(k, m, -2.0, 2.2, -1.5, 3.2, 3.2, 1.15, 0.28);
    for (const x of [-2.9, -1.9]) window(k, m, x, 0.95, 0.12, 0.55, 0.65);
    for (const [x, z, r] of [[0.65, -2.55, 0.85], [2.7, -2.55, 0.85], [2.7, -0.75, 0.62]] as const) {
      m.use('beton', k.brick).cylinder(r * 0.95, r * 0.95, 0.7, 20, { at: [x, 0.2, z], bevel: 0.04 });
      m.use('metall', '#b06a3a').lathe([[r * 0.7, 0], [r, r * 0.45], [r * 0.95, r * 0.95], [r * 0.45, r * 1.45], [r * 0.2, r * 1.9], [r * 0.18, r * 2.5]], 24, { at: [x, 0.88, z] });
      m.use('metall', '#8d5230').cylinder(r * 1.01, r * 1.01, 0.07, 24, { at: [x, 0.88 + r * 0.7, z], bevel: 0 });
      const y = 0.88 + r * 2.5;
      pipe(m, [[x, y - 0.1, z], [x, y + 0.25, z], [x - 0.75, y - 0.05, z], [x - 0.95, 1.0, z]], 0.1, '#b06a3a');
    }
    m.use('beton', k.brick).box(0.75, 5.2, 0.75, { at: [-3.2, 0.2, -3.15], top: [0.68, 0.68], bevel: 0.03 });
    m.use('beton', k.stone).box(0.68, 0.14, 0.68, { at: [-3.2, 5.36, -3.15], bevel: 0.02 });
    m.use('lack', 'T').box(0.62, 0.25, 0.62, { at: [-3.2, 4.5, -3.15], bevel: 0 });
    for (let i = 0; i < 4; i++) m.use('holz', '#8a6238').cylinder(0.24, 0.24, 0.5, 14, { at: [0.6 + (i % 2) * 0.55, 0.2 + (i >> 1) * 0.5, -0.75], bevel: 0.03 });
    bush(m, 3.4, 0.4, 0.9, '#5b8238');
  },
};

/* ---------- Labore: Antenne auf einem Turm bei (1.6, -1.6) ---------- */

const mast = (k: Kit, m: Mesh, poly: P2[], s = 0.85): void => {
  m.use(k.wallKind, k.wall); prism(m, poly, 0.2, 3.65, s, 1.6, -1.6);
  m.use('beton', k.stone, 1.05).cylinder(0.72, 0.72, 0.2, 18, { at: [1.6, 3.62, -1.6], bevel: 0.03 });
};
const square = (x: number, z: number, w: number, d = w): P2[] => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];

const LAB: Record<string, Plan> = {
  /** Türkei: Sternwarte. Aufgeschobene Kuppel mit Fernrohr auf achteckigem Unterbau. */
  tuerkei(k, m) {
    const [x, z] = [-0.6, -0.45];
    m.use(k.wallKind, k.wall); prism(m, ngon(8, 2.15, x, z), 0.2, 1.55, 0.98, x, z);
    m.use('beton', k.stone, 1.08); prism(m, ngon(8, 2.25, x, z), 1.52, 1.66, 1, x, z);
    m.use(k.wallKind, k.wall).cylinder(1.45, 1.45, 0.55, 28, { at: [x, 1.64, z], bevel: 0.02 });
    m.use('lack', 'T').cylinder(1.46, 1.46, 0.1, 28, { at: [x, 2.0, z], bevel: 0 });
    dome({ ...k, dome: 'flach', roof: '#aeb6b6' }, m, x, 2.18, z, 1.5, { drum: 0.03, ribs: 22 });
    m.group({ at: [x, 2.15, z], rot: [0, 0.35, 0] }, () => {
      m.use('metall', '#12161a').box(0.55, 0.9, 0.1, { at: [0, 0.2, 1.3], rot: [-0.6, 0, 0], bevel: 0.02 });
      m.use('lack', '#d8d6cc').cylinder(0.22, 0.26, 1.5, 16, { at: [0, 0.45, 0.7], rot: [0.85, 0, 0] });
      m.use('metall', DARK).cylinder(0.24, 0.24, 0.1, 16, { at: [0, 1.4, 1.79], rot: [0.85, 0, 0] });
      return m;
    });
    for (const a of [PI / 4, -PI / 4, -PI / 2]) window(k, m, x + sin(a) * 1.98, 0.75, z + cos(a) * 1.98, 0.5, 0.5, a);
    doorway(k, m, x, 1.55, 0.85, 1.0);
    mast(k, m, ngon(8, 0.72, 1.6, -1.6));
  },
  /** Russland: Versuchsanstalt mit scheibenförmigem Saal auf einem Stiel. */
  russland(k, m) {
    block(k, m, -0.2, -1.6, 4.6, 1.9, 1.35);
    roof(k, m, -0.7, 1.74, -1.6, 3.4, 1.9, 0.7, 0.2);
    m.use('beton', k.stone).cylinder(0.75, 0.6, 1.6, 20, { at: [-0.7, 0.2, 0.7], bevel: 0.04 });
    m.use('beton', '#c9c4b6').lathe([[0.6, 0], [1.85, 0.55], [1.95, 0.75], [1.8, 0.95], [0.9, 1.25], [0, 1.35]], 30, { at: [-0.7, 1.55, 0.7] });
    for (let i = 0; i < 18; i++) m.share('bullauge', () => m.use('licht', k.light, 1, 0.6).box(0.3, 0.2, 0.05, { at: [-0.7 + sin(i * 0.349) * 1.9, 2.2, 0.7 + cos(i * 0.349) * 1.9], rot: [0, i * 0.349, 0], bevel: 0 }).set({ glow: 0 }));
    m.use('lack', 'T').cylinder(1.5, 1.42, 0.09, 30, { at: [-0.7, 2.58, 0.7], bevel: 0 });
    m.use('metall', '#c9ced0').cylinder(0.05, 0.02, 1.4, 8, { at: [-0.7, 2.85, 0.7] });
    for (const s of SIDES) m.use('beton', k.stone).rod([-0.7 + s * 0.4, 0.2, 1.3], [-0.7 + s * 1.3, 2.0, 1.3], 0.09, 7);
    doorway(k, m, 1.3, -0.62, 0.8, 1.0);
    mast(k, m, square(1.6, -1.6, 1.3));
  },
  /** Europa: gläserne Pyramide neben einem weißen Messriegel. */
  europa(k, m) {
    const p = square(-0.75, -0.2, 3.5);
    m.use('beton', '#b9b8b0').box(3.8, 0.3, 3.8, { at: [-0.75, 0.2, -0.2], bevel: 0.03 });
    m.use('glas', '#234a58').loft(p, 0.5, scaled(p, 0.03, -0.75, -0.2), 3.35, { bevel: 0 });
    m.use('metall', '#dfe3e2');
    for (const [a, b] of p) m.rod([a, 0.5, b], [-0.75, 3.38, -0.2], 0.05, 6);
    for (const f of [0.25, 0.5, 0.75]) { const q = scaled(p, 1 - f, -0.75, -0.2); for (let i = 0; i < 4; i++) m.rod([q[i]![0], 0.5 + f * 2.85, q[i]![1]], [q[(i + 1) % 4]![0], 0.5 + f * 2.85, q[(i + 1) % 4]![1]], 0.03, 5); }
    for (const t of [-0.5, 0, 0.5]) for (const s of SIDES) m.rod([-0.75 + t * 3.5 * 0.99, 0.5, -0.2 + s * 1.75], [-0.75, 3.36, -0.2], 0.022, 4).rod([-0.75 + s * 1.75, 0.5, -0.2 + t * 3.5 * 0.99], [-0.75, 3.36, -0.2], 0.022, 4);
    m.use('licht', k.gold, 1, 0.7).lathe([[0.3, 0], [0.42, 0.4], [0.2, 0.9], [0, 1.0]], 12, { at: [-0.75, 0.5, -0.2] }).set({ glow: 0 });
    m.use('blech', '#e6e5df').box(1.15, 1.7, 3.6, { at: [2.0, 0.2, -0.1], bevel: 0.03 });
    glazing(m, 2.0, 0.6, 1.72, 0.75, 0.9, 0, true);
    glazing(m, 2.59, 0.9, 0.2, 2.2, 0.6, PI / 2);
    m.use('lack', 'T').box(1.18, 0.1, 3.63, { at: [2.0, 1.74, -0.1], bevel: 0.01 });
    m.use('metall', k.door).box(0.75, 1.0, 0.1, { at: [-0.75, 0.42, 1.62], bevel: 0.02 });
    m.use('beton', k.wall).box(1.0, 3.45, 1.0, { at: [1.6, 0.2, -1.6], bevel: 0.03 });
  },
  /** Arabien: goldene Gitterkugel in einem runden Wasserhof. */
  arabien(k, m) {
    m.use(k.wallKind, k.wall).cylinder(2.35, 2.3, 0.75, 32, { at: [-0.35, 0.2, -0.25], bevel: 0.04 });
    m.use('glas', '#2f6d7a').cylinder(2.08, 2.08, 0.04, 32, { at: [-0.35, 0.93, -0.25], bevel: 0 });
    m.use('glas', '#1f3d48').lathe(sphere(1.35).map(([a, b]): P2 => [a * 0.94, b * 0.94]), 26, { at: [-0.55, 2.05, -0.35] });
    m.use('metall', k.gold);
    for (let i = 0; i < 12; i++) for (let j = 0; j < 6; j++) {
      const p = (u: number, v: number): P3 => [-0.55 + sin(u) * sin(v) * 1.36, 2.05 - cos(v) * 1.36, -0.35 + cos(u) * sin(v) * 1.36];
      const [u, v] = [i * 0.5236, 0.3 + j * 0.42];
      m.rod(p(u, v), p(u + 0.5236, v + 0.42), 0.03, 4).rod(p(u + 0.5236, v), p(u, v + 0.42), 0.03, 4);
    }
    for (let i = 0; i < 10; i++) if (i !== 0) window(k, m, -0.35 + sin(i * 0.628) * 2.33, 0.36, -0.25 + cos(i * 0.628) * 2.33, 0.36, 0.3, i * 0.628);
    m.use('beton', k.stone, 1.05).box(1.0, 1.35, 0.7, { at: [-0.35, 0.2, 2.0], bevel: 0.03 });
    window(k, m, -0.35, 0.24, 2.36, 0.6, 0.75);
    m.use('lack', 'T').box(1.04, 0.12, 0.74, { at: [-0.35, 1.45, 2.0], bevel: 0.01 });
    bastion(k, m, 1.6, -1.6, 0.68, 3.4);
  },
  /** Indien: Freiluft-Observatorium. Riesige Sonnenuhr mit Treppe, Messschale daneben. */
  indien(k, m) {
    m.use('beton', k.stone).box(5.0, 0.4, 4.2, { at: [0, 0.2, -0.4], bevel: 0.04 });
    // Dreieckswand der Sonnenuhr
    for (let i = 0; i < 12; i++) {
      const z = 1.3 - i * 0.28;
      m.use('beton', k.stone, 1.05).box(0.5, 0.14 + i * 0.25, 0.29, { at: [-0.95, 0.55, z], bevel: 0.01 });
      for (const x of [-1.28, -0.62]) m.share('wange', () => m.use(k.wallKind, k.wall).loft(square(x, z, 0.18, 0.285), 0.55, square(x, z, 0.18, 0.285), [0.78 + i * 0.25 + 0.25, 0.78 + i * 0.25 + 0.25, 0.78 + i * 0.25, 0.78 + i * 0.25], { bevel: 0 }));
    }
    m.use(k.wallKind, k.wall).box(0.95, 3.15, 0.75, { at: [-0.95, 0.5, -2.05], bevel: 0.03 });
    m.use('beton', k.stone, 1.08).box(1.1, 0.1, 0.9, { at: [-0.95, 3.6, -2.05], bevel: 0.02 });
    for (const s of SIDES) for (let i = 0; i < 6; i++) {
      const a = i * 0.27;
      m.use('beton', k.stone, 1.08).box(0.36, 0.12, 0.6, { at: [-0.95 + s * (0.45 + sin(a) * 1.15), 0.6 + (1 - cos(a)) * 1.15, -0.5], rot: [0, 0, s * a], bevel: 0.01 });
    }
    dome(k, m, -0.95, 3.68, -2.05, 0.36, { drum: 0.1, ribs: 8 });
    // Messschale
    m.use(k.wallKind, k.wall).cylinder(0.95, 0.9, 0.7, 24, { at: [1.45, 0.55, 0.75], bevel: 0.03 });
    m.use('beton', '#efe8d6').lathe([[0.86, 0.7], [0.6, 0.42], [0.25, 0.28], [0.02, 0.24]], 24, { at: [1.45, 0.57, 0.75] });
    m.use('lack', 'T').cylinder(0.94, 0.94, 0.07, 24, { at: [1.45, 1.02, 0.75], bevel: 0 });
    m.use('metall', k.gold).rod([0.6, 1.3, 0.75], [2.3, 1.3, 0.75], 0.02, 5).rod([1.45, 1.3, -0.1], [1.45, 1.3, 1.6], 0.02, 5);
    m.use(k.wallKind, k.wall).box(1.35, 3.1, 1.35, { at: [1.6, 0.5, -1.6], bevel: 0.04 });
    m.use('beton', k.stone, 1.08).box(1.65, 0.1, 1.65, { at: [1.6, 3.55, -1.6], top: [0.9, 0.9], bevel: 0.02 });
    doorway(k, m, 1.6, -0.9, 0.7, 0.95);
  },
  /** Pakistan: weiße Schalen in Blattform über einem abgesenkten Rundbau. */
  pakistan(k, m) {
    const [x, z] = [-0.65, -0.3];
    m.use('beton', k.stone).cylinder(2.15, 1.95, 0.85, 26, { at: [x, 0.2, z], bevel: 0.06 });
    m.use('glas', '#28505e').cylinder(1.35, 1.2, 0.9, 24, { at: [x, 1.0, z], bevel: 0 });
    for (let i = 0; i < 6; i++) m.group({ at: [x, 0.95, z], rot: [0, (i / 6) * PI * 2, 0] }, () => {
      for (let j = 0; j < 5; j++) {
        const [t, u] = [j / 5, (j + 1) / 5];
        const w = (v: number): number => 0.62 * sin(PI * (0.28 + v * 0.7)) + 0.02;
        const p = (v: number): [number, number] => [1.75 - v * 1.35 + sin(v * PI) * 0.18, 2.35 * sin(v * PI * 0.42)];
        const [q, r] = [p(t), p(u)];
        m.use('beton', '#f0ede4', 1 - j * 0.02).loft([[-w(t), q[0] - 0.08], [w(t), q[0] - 0.08], [w(t), q[0]], [-w(t), q[0]]], q[1], [[-w(u), r[0] - 0.08], [w(u), r[0] - 0.08], [w(u), r[0]], [-w(u), r[0]]], r[1], { bevel: 0 });
      }
      return m;
    });
    m.use('metall', k.gold).lathe([[0.08, 0], [0.16, 0.16], [0.03, 0.4], [0, 0.9]], 10, { at: [x, 3.15, z] });
    m.use('lack', 'T').cylinder(2.06, 2.03, 0.12, 26, { at: [x, 0.8, z], bevel: 0 });
    m.use('beton', k.wall).box(1.1, 1.1, 0.7, { at: [x, 0.2, 1.9], bevel: 0.05 });
    m.use('metall', k.door).box(0.7, 0.85, 0.06, { at: [x, 0.2, 2.27], bevel: 0.02 });
    mast(k, m, ngon(10, 0.75, 1.6, -1.6));
    rock(m, 2.35, 0.4, 0.8, 1.1, 0.7, 4);
  },
  /** Japan: Kapselturm aus versetzten Würfeln mit runden Fenstern. */
  japan(k, m) {
    m.use('beton', '#8f8d86').box(4.9, 0.9, 3.9, { at: [-0.05, 0.2, -0.4], bevel: 0.03 });
    glazing(m, -0.9, 0.4, 1.56, 2.4, 0.5, 0, true);
    for (const [x, y, z, w] of [[-1.35, 1.1, -0.7, 1.45], [0.1, 1.1, -0.2, 1.35], [-0.6, 2.3, -0.9, 1.35], [-1.75, 2.35, -0.3, 1.15], [0.35, 2.25, -1.0, 1.0], [-1.1, 3.45, -0.7, 1.1]] as const) {
      m.use('lack', '#e4e2da').box(w, 1.12, w, { at: [x, y, z], bevel: 0.07 });
      m.use('metall', '#4a5054').cylinder(0.34, 0.34, 0.05, 18, { at: [x, y + 0.56, z + w / 2], rot: [PI / 2, 0, 0], bevel: 0 });
      m.use('licht', k.light, 1, 0.6).cylinder(0.27, 0.27, 0.05, 18, { at: [x, y + 0.56, z + w / 2 + 0.02], rot: [PI / 2, 0, 0], bevel: 0 }).set({ glow: 0 });
      m.use('metall', '#4a5054').cylinder(0.3, 0.3, 0.05, 18, { at: [x - w / 2 - 0.02, y + 0.56, z], rot: [0, 0, PI / 2], bevel: 0 });
    }
    m.use('lack', 'T').box(1.14, 0.12, 1.14, { at: [-1.1, 4.55, -0.7], bevel: 0.01 });
    m.use('holz', k.trim).box(0.9, 1.05, 0.08, { at: [1.55, 0.2, 1.58], bevel: 0.02 });
    m.use('beton', k.wall).box(1.2, 3.45, 1.2, { at: [1.6, 0.2, -1.6], bevel: 0.03 });
    for (let i = 0; i < 9; i++) m.use('holz', k.trim).box(0.06, 2.5, 0.05, { at: [1.1 + i * 0.125, 1.1, -0.98], bevel: 0 });
    cooler(m, 1.6, 1.1, 0.5, 0.9);
  },
  /** Afrika: Kühltürme nach dem Vorbild von Termitenbauten, dazwischen ein runder Saal. */
  afrika(k, m) {
    mudTower(k, m, -0.7, 0.45, 1.35, 1.5);
    for (const [x, z, r, h] of [[-1.9, -1.6, 0.7, 3.4], [-0.65, -1.9, 0.6, 4.1], [0.45, -1.75, 0.55, 2.9], [-2.25, -0.35, 0.45, 2.2]] as const) {
      m.use('beton', k.wall, 0.97).lathe([[r * 1.25, 0], [r, h * 0.25], [r * 0.82, h * 0.6], [r * 0.45, h * 0.92], [r * 0.3, h]], 14, { at: [x, 0.15, z] });
      for (let i = 0; i < 6; i++) m.use('beton', k.wall, 1.06).rod([x + sin(i * 1.047) * r * 1.22, 0.2, z + cos(i * 1.047) * r * 1.22], [x + sin(i * 1.047) * r * 0.4, h, z + cos(i * 1.047) * r * 0.4], 0.1, 6);
      for (let i = 0; i < 5; i++) m.use('metall', '#2a1a10').box(0.13, 0.2, 0.06, { at: [x + sin(i * 1.257) * r * 0.8, h * 0.62, z + cos(i * 1.257) * r * 0.8], rot: [0, i * 1.257, 0], bevel: 0.02 });
    }
    m.use('beton', k.wall, 1.05).box(1.05, 1.2, 0.5, { at: [-0.7, 0.2, 1.75], top: [0.85, 0.85], bevel: 0.08 });
    m.use('holz', k.door).box(0.65, 0.85, 0.06, { at: [-0.7, 0.2, 2.0], bevel: 0.02 });
    m.use('beton', k.wall).lathe([[0.95, 0.2], [0.8, 1.6], [0.66, 3.6], [0.5, 3.66]], 20, { at: [1.6, 0, -1.6] });
    m.use('beton', k.stone, 1.05).cylinder(0.72, 0.72, 0.2, 18, { at: [1.6, 3.62, -1.6], bevel: 0.03 });
    m.use('lack', 'T').cylinder(0.72, 0.7, 0.16, 20, { at: [1.6, 3.1, -1.6], bevel: 0 });
    for (const z of [0.0, 1.0]) m.use('glas', '#122a55').box(1.0, 0.05, 0.75, { at: [1.75, 0.75, z], rot: [0.5, 0, 0], bevel: 0 }).use('metall', STEEL).rod([1.75, 0.2, z], [1.75, 0.75, z], 0.04, 5);
  },
  /** Südamerika: Gewächshauskuppel aus Dreiecken auf Steinterrassen. */
  suedamerika(k, m) {
    for (const [w, d, y] of [[4.9, 4.3, 0.2], [4.2, 3.6, 0.65]] as const) {
      m.use('beton', k.stone, 0.95).box(w, 0.48, d, { at: [-0.05, y, -0.35], top: [0.97, 0.97], bevel: 0.04 });
      for (let i = 0; i < 10; i++) m.use('stoff', i % 2 ? '#4a742f' : '#5f8a3a').lathe([[0.14, 0], [0.2, 0.1], [0, 0.3]], 7, { at: [-w / 2 + 0.25 + (i * (w - 0.5)) / 9, y + 0.46, -0.35 + d / 2 - 0.18] });
    }
    const [x, z, r] = [-0.7, -0.45, 1.6];
    m.use('glas', '#3a6d58').lathe([[r, 0], [r * 0.92, r * 0.4], [r * 0.7, r * 0.72], [r * 0.38, r * 0.93], [0, r]], 12, { at: [x, 1.1, z] });
    m.use('metall', '#dfe3e2');
    const p = (i: number, j: number): P3 => { const v = (j / 4) * PI * 0.5; const u = (i + (j % 2) * 0.5) * (PI / 5); return [x + sin(u) * cos(v) * r * 1.01, 1.1 + sin(v) * r * 1.01, z + cos(u) * cos(v) * r * 1.01]; };
    for (let j = 0; j < 4; j++) for (let i = 0; i < 10; i++) m.rod(p(i, j), p(i + (j % 2 ? 1 : 0), j + 1), 0.03, 4).rod(p(i, j), p(i - (j % 2 ? 0 : 1), j + 1), 0.03, 4).rod(p(i, j), p(i + 1, j), 0.03, 4);
    m.use(k.wallKind, k.wall).box(1.35, 1.5, 1.6, { at: [1.6, 0.2, 0.7], bevel: 0.03 });
    roof(k, m, 1.6, 1.76, 0.7, 1.35, 1.6, 0.65, 0.2);
    doorway({ ...k, pillars: false }, m, 1.6, 1.52, 0.7, 0.95);
    m.use(k.wallKind, k.wall).box(1.2, 3.45, 1.2, { at: [1.6, 0.2, -1.6], bevel: 0.04 });
    for (const y of [2.4]) window(k, m, 1.6, y, -0.98, 0.5, 0.55);
    m.use('lack', 'T').box(1.24, 0.14, 1.24, { at: [1.6, 3.4, -1.6], bevel: 0.01 });
  },
};

/* ---------- Raketenzentralen: Kragen um den Schacht, Leitturm und Bunkerhaus ---------- */

const collar: Record<string, (k: Kit) => [P2[], number]> = {
  tuerkei: () => [ngon(8, 2.75, 0.95, 0.35), 0.86], russland: () => [chamfered(0.95, 0.35, 5.0, 5.0, 0.5), 0.84], europa: () => [ngon(6, 2.85, 0.95, 0.35), 0.88],
  arabien: () => [ngon(24, 2.6, 0.95, 0.35), 0.9], indien: () => [ngon(16, 2.7, 0.95, 0.35), 0.86], pakistan: () => [ngon(5, 3.0, 0.95, 0.2, 0), 0.8],
  japan: () => [chamfered(0.95, 0.35, 4.8, 4.8, 1.2), 0.82], afrika: () => [ngon(20, 2.65, 0.95, 0.35), 0.84], suedamerika: () => [chamfered(0.95, 0.35, 5.0, 5.0, 0.12), 0.8],
};

const WEAPON: Record<string, Plan> = Object.fromEntries(Object.entries(collar).map(([look, shape]) => [look, (k: Kit, m: Mesh): void => {
  const [cx, cz] = [0.95, 0.35];
  const [poly, s] = shape(k);
  if (look === 'suedamerika') for (let i = 0; i < 3; i++) m.use('beton', k.stone, 1 + i * 0.06).loft(scaled(poly, 1 - i * 0.12, cx, cz), 0.2 + i * 0.45, scaled(poly, 0.97 - i * 0.12, cx, cz), 0.66 + i * 0.45, { bevel: 0.04 });
  else {
    m.use('beton', k.stone); prism(m, poly, 0.2, 0.75, 0.96, cx, cz, 0.05);
    m.use(k.wallKind, k.wall); prism(m, scaled(poly, 0.94, cx, cz), 0.72, 1.52, s, cx, cz, 0.05);
  }
  m.use('lack', 'T').cylinder(1.85, 1.8, 0.14, 32, { at: [cx, 1.5, cz], bevel: 0.02 });
  m.use('metall', '#0b0c0d').cylinder(1.45, 1.45, 0.03, 30, { at: [cx, 1.66, cz], bevel: 0 });
  // Klappen: geteilt, als Blütenblätter oder seitlich weggeschoben
  const petals = { tuerkei: 4, russland: 2, europa: 6, arabien: 4, indien: 8, pakistan: 5, japan: 2, afrika: 4, suedamerika: 4 }[look]!;
  for (let i = 0; i < petals; i++) {
    const a = ((i + 0.5) / petals) * PI * 2 + (petals === 2 ? 0 : 0);
    const w = petals === 2 ? 2.9 : 2 * 1.55 * Math.tan(PI / petals) * 0.92;
    m.group({ at: [cx + sin(a) * 1.75, 1.55, cz + cos(a) * 1.75], rot: [0, a, 0] }, () => {
      m.use('blech', petals > 4 ? '#a4a99f' : '#8d9186').box(w, petals > 4 ? 1.35 : 1.6, 0.2, { rot: [0.42, 0, 0], top: [petals > 2 ? 0.3 : 0.7, 0.7], bevel: 0.05 });
      m.use('metall', STEEL).rod([0, 0, -0.35], [0, 0.95, 0.35], 0.07, 6);
      return m;
    });
  }
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * PI * 2;
    m.use('licht', k.lamp, 1, 1).box(0.2, 0.07, 0.07, { at: [cx + sin(a) * 1.6, 1.68, cz + cos(a) * 1.6], rot: [0, a, 0], bevel: 0 }).set({ glow: 0 });
  }
  m.use('lack', k.gun).cylinder(0.6, 0.6, 1.0, 20, { at: [cx, 1.66, cz], bevel: 0.02 });
  m.use('lack', '#c9c5b6').lathe([[0.6, 0], [0.52, 0.5], [0.3, 1.1], [0, 1.5]], 20, { at: [cx, 2.66, cz] });
  m.use('lack', 'T').cylinder(0.61, 0.61, 0.18, 20, { at: [cx, 2.3, cz], bevel: 0 });
  // Leitturm und Bunkerhaus
  const [tx, tz] = [-2.35, -2.2];
  const cap = (y = 3.85): Mesh => m.use('metall', STEEL).cylinder(0.6, 0.55, 0.3, 16, { at: [tx, y, tz] });
  switch (look) {
    case 'tuerkei':
      m.use(k.wallKind, k.wall); prism(m, ngon(8, 1.15, tx, tz), 0.2, 3.9, 0.78, tx, tz);
      for (const y of [2.6, 3.3]) { m.use('lack', k.trim); prism(m, ngon(8, 1.02, tx, tz), y, y + 0.12, 1, tx, tz, 0.01); }
      m.use(k.wallKind, k.wall); prism(m, ngon(8, 1.35, -2.45, 0.9), 0.2, 1.5, 0.96, -2.45, 0.9);
      dome({ ...k, cover: 'kuppel' }, m, -2.45, 1.5, 0.9, 1.0, { drum: 0.18, ribs: 14 });
      break;
    case 'russland':
      m.use(k.wallKind, k.wall).box(1.9, 2.2, 1.9, { at: [tx, 0.2, tz], bevel: 0.04 }).box(1.4, 1.5, 1.4, { at: [tx, 2.4, tz], bevel: 0.04 });
      m.use('beton', k.stone, 1.1).box(2.05, 0.14, 2.05, { at: [tx, 2.35, tz], bevel: 0.03 });
      for (const y of [0.9, 2.75]) window(k, m, tx, y, tz + (y > 2 ? 0.71 : 0.96), 0.7, 0.6);
      m.use('beton', k.wall).loft(square(-2.5, 0.8, 1.9, 2.7), 0.2, square(-2.5, 0.8, 1.5, 2.2), 1.6, { bevel: 0.06 });
      for (const z of [0.2, 1.3]) m.use('metall', '#0d0e0f').box(0.2, 0.14, 0.6, { at: [-1.62, 1.1, z], bevel: 0 });
      break;
    case 'europa':
      m.use('beton', k.wall).box(1.3, 3.7, 1.3, { at: [tx, 0.2, tz], bevel: 0.03 });
      m.use('glas', GLASS).box(2.1, 0.8, 2.1, { at: [tx, 2.55, tz], bevel: 0 });
      for (const [a, x, z] of [[0, tx, tz + 1.07], [PI / 2, tx + 1.07, tz], [-PI / 2, tx - 1.07, tz]] as const) glazing(m, x, 2.62, z, 1.9, 0.65, a, true);
      m.use('beton', k.wall).box(2.3, 0.12, 2.3, { at: [tx, 3.35, tz], bevel: 0.02 });
      m.use('blech', '#e6e5df').box(1.7, 1.2, 2.8, { at: [-2.55, 0.2, 0.75], bevel: 0.03 });
      glazing(m, -2.55, 0.45, 2.17, 1.2, 0.7, 0, true);
      break;
    case 'arabien':
      bastion(k, m, tx, tz, 0.95, 3.6);
      m.use(k.wallKind, k.wall).box(1.8, 1.4, 2.7, { at: [-2.5, 0.2, 0.75], top: [0.95, 0.95], bevel: 0.04 });
      parapet(k, m, -2.5, 1.56, 0.75, 1.7, 2.55, true);
      window(k, m, -2.5, 0.35, 2.09, 0.6, 0.75);
      break;
    case 'indien':
      m.use(k.wallKind, k.wall); prism(m, ngon(16, 1.1, tx, tz), 0.2, 3.8, 0.8, tx, tz);
      for (const y of [1.5, 2.7]) m.use('beton', k.stone, 1.08).cylinder(1.12 - y * 0.06, 1.12 - y * 0.06, 0.12, 24, { at: [tx, y, tz], bevel: 0.02 });
      m.use(k.wallKind, k.wall).box(1.7, 1.25, 2.6, { at: [-2.5, 0.2, 0.75], bevel: 0.03 });
      m.use('beton', k.stone, 1.08).box(2.1, 0.1, 3.0, { at: [-2.5, 1.45, 0.75], top: [0.92, 0.94], bevel: 0.02 });
      dome(k, m, -2.5, 1.52, 0.75, 0.72, { drum: 0.18, ribs: 12 });
      window(k, m, -2.5, 0.45, 2.06, 0.6, 0.6);
      break;
    case 'pakistan':
      rock(m, -2.6, -2.7, 2.2, 1.6, 2.2, 3); rock(m, -3.0, 0.2, 1.1, 2.6, 1.2, 5);
      m.use('beton', k.wall).cylinder(1.05, 0.8, 3.7, 10, { at: [tx, 0.2, tz], bevel: 0.05 });
      m.use('lack', k.trim).cylinder(0.88, 0.87, 0.14, 10, { at: [tx, 3.2, tz], bevel: 0.01 });
      vault(m, -2.35, 0.2, 1.1, 1.8, 2.3, 1.3, k.wall, 10, 'beton');
      m.use('beton', k.stone, 1.05); lunette(m, -2.35, 0.2, 2.15, 1.76, 1.28, 0.1, 10);
      m.use('metall', k.door).box(0.75, 0.85, 0.06, { at: [-2.35, 0.2, 2.28], bevel: 0.02 });
      break;
    case 'japan':
      m.use('beton', '#77756f').loft(square(tx, tz, 2.2), 0.2, square(tx, tz, 1.75), 1.2, { bevel: 0.04 });
      m.use(k.wallKind, k.wall).box(1.45, 2.45, 1.45, { at: [tx, 1.2, tz], bevel: 0.02 });
      glazing(m, tx, 2.3, tz + 0.74, 1.0, 0.45, 0, true);
      m.use('beton', k.roof).loft(square(tx, tz, 2.4), 3.42, square(tx, tz, 1.3), 3.72, { bevel: 0.01 });
      m.use(k.wallKind, k.wall).box(1.7, 1.05, 2.6, { at: [-2.5, 0.2, 0.8], bevel: 0.02 });
      m.use('holz', k.trim).box(1.75, 0.3, 2.65, { at: [-2.5, 0.2, 0.8], bevel: 0.01 });
      roof({ ...k, cover: 'pagode' }, m, -2.5, 1.32, 0.8, 1.7, 2.6, 0.8, 0.24);
      break;
    case 'afrika':
      m.use('beton', k.wall).lathe([[1.15, 0.2], [1.0, 1.6], [0.78, 3.8], [0.6, 3.86]], 22, { at: [tx, 0, tz] });
      m.use('holz', '#5b4028');
      for (const y of [1.5, 2.3, 3.1]) for (let i = 0; i < 9; i++) m.rod([tx + sin(i * 0.698) * 0.6, y, tz + cos(i * 0.698) * 0.6], [tx + sin(i * 0.698) * 1.18, y, tz + cos(i * 0.698) * 1.18], 0.03, 5);
      mudTower(k, m, -2.45, 0.6, 1.0, 1.4);
      break;
    default:
      for (const [w, y, h] of [[2.2, 0.2, 1.2], [1.8, 1.4, 1.2], [1.4, 2.6, 1.25]] as const) m.use('beton', k.stone, 1 + y * 0.04).box(w, h, w, { at: [tx, y, tz], top: [0.92, 0.92], bevel: 0.04 });
      window(k, m, tx, 2.9, tz + 0.7, 0.6, 0.55);
      m.use(k.wallKind, k.wall).box(1.6, 1.2, 2.5, { at: [-2.5, 0.2, 0.8], bevel: 0.03 });
      roof(k, m, -2.5, 1.46, 0.8, 1.6, 2.5, 0.7, 0.24);
      window(k, m, -2.5, 0.4, 2.06, 0.6, 0.7);
  }
  cap();
  // Treibstofflager
  for (const x of [0.2, 1.5, 2.8]) m.use('lack', '#cfccbe').tube([[0, 0, 0, 0.05, 0.05], [0, 0.12, 0, 0.4, 0.4], [0, 1.0, 0, 0.4, 0.4], [0, 1.12, 0, 0.05, 0.05]], 16, { at: [x + 0.56, 0.7, -3.0], rot: [0, 0, PI / 2] });
  pipe(m, [[2.8, 1.1, -3.0], [2.8, 1.3, -2.4], [2.1, 1.3, -1.8]], 0.08, '#9ea49c');
}]));

/* ---------- Sockel für Türme und Abwehranlagen ---------- */

interface Base { look: string; wall: string; stone: string; trim: string }
/** Geschützsockel in der Bauform des Landes. `y`: Oberkante, `r`: Radius des Drehkranzes. false = dieses Land hat hier keine eigene Form. */
export function pedestal(m: Mesh, s: Base, y: number, r: number): boolean {
  const h = y - 0.2;
  const at: P3 = [0, 0.2, 0];
  switch (s.look) {
    case 'tuerkei':
      m.use('beton', s.stone).cylinder(r * 1.55, r * 1.5, h * 0.35, 8, { at, rot: [0, PI / 8, 0], bevel: 0.04 });
      m.use('beton', s.wall).cylinder(r * 1.38, r * 1.12, h * 0.75, 8, { at: [0, 0.2 + h * 0.25, 0], bevel: 0.05 });
      return true;
    case 'russland':
      m.use('beton', s.wall).box(r * 2.9, h, r * 2.9, { at, top: [0.76, 0.76], bevel: 0.08 });
      for (const sx of SIDES) for (const sz of SIDES) m.use('beton', s.stone).lathe([[0.3, 0], [0.16, 0.34], [0, 0.42]], 4, { at: [sx * 1.6, 0.2, sz * 1.6], rot: [0, PI / 4, 0] });
      return true;
    case 'europa':
      m.use('beton', s.wall).cylinder(r * 1.45, r * 1.2, h, 6, { at, rot: [0, PI / 6, 0], bevel: 0.05 });
      // Schüttkörbe
      for (let i = 0; i < 6; i++) if (i % 3) m.share('korb', () => m.use('stoff', '#a08e68').box(0.75, Math.min(0.7, h), 0.42, { at: [sin(i * 1.047) * r * 1.62, 0.2, cos(i * 1.047) * r * 1.62], rot: [0, i * 1.047, 0], bevel: 0.06 }));
      return true;
    case 'arabien':
      m.use('beton', s.stone).cylinder(r * 1.52, r * 1.45, h * 0.3, 24, { at, bevel: 0.05 });
      m.use('beton', s.wall).cylinder(r * 1.38, r * 1.18, h * 0.8, 24, { at: [0, 0.2 + h * 0.2, 0], bevel: 0.03 });
      for (let i = 1; i < 14; i++) m.share('zinne sockel', () => m.use('beton', s.wall, 1.06).box(0.24, 0.2, 0.16, { at: [sin(i * 0.449) * r * 1.42, 0.2 + h * 0.28, cos(i * 0.449) * r * 1.42], rot: [0, i * 0.449, 0], top: [0.6, 1], bevel: 0.015 }));
      return true;
    case 'indien':
      for (let i = 0; i < 3; i++) m.use('beton', i % 2 ? s.wall : s.stone).cylinder(r * (1.55 - i * 0.16), r * (1.5 - i * 0.16), h * 0.36, 16, { at: [0, 0.2 + h * i * 0.32, 0], bevel: 0.04 });
      for (let i = 1; i < 12; i++) m.share('blatt', () => m.use('beton', s.stone, 1.08).box(0.42, Math.min(0.5, h * 0.42), 0.12, { at: [sin(i * 0.5236) * r * 1.42, 0.2 + h * 0.3, cos(i * 0.5236) * r * 1.42], rot: [0.25, i * 0.5236, 0], top: [0.3, 0.6], bevel: 0.03 }));
      return true;
    case 'pakistan':
      // Sternschanze
      for (const t of [0, PI / 4]) m.use('beton', t ? s.stone : s.wall).box(r * 2.45, t ? h * 0.48 : h, r * 2.45, { at, rot: [0, t, 0], top: t ? [0.86, 0.86] : [0.72, 0.72], bevel: 0.05 });
      return true;
    case 'japan':
      m.use('beton', '#77756f').box(r * 2.85, h, r * 2.85, { at, top: [0.78, 0.78], bevel: 0.05 });
      for (let i = 0; i < 4; i++) m.share('stein sockel', () => m.use('beton', '#8a877f').box(r * 1.0, h * 0.3, 0.12, { at: [(i % 2 ? 1 : -1) * r * 0.55, 0.24 + (i >> 1) * h * 0.42, r * 1.33 - (i >> 1) * h * 0.14], rot: [-0.25, 0, 0], bevel: 0.04 }));
      m.use('holz', '#4a3328').box(r * 2.3, 0.09, r * 2.3, { at: [0, y - 0.1, 0], bevel: 0.02 });
      return true;
    case 'afrika':
      m.use('beton', s.wall).lathe([[r * 1.6, 0], [r * 1.5, h * 0.4], [r * 1.22, h * 0.95], [r * 1.1, h]], 22, { at });
      m.use('holz', '#5b4028');
      for (let i = 0; i < 11; i++) m.rod([sin(i * 0.571) * r, 0.2 + h * 0.6, cos(i * 0.571) * r], [sin(i * 0.571) * r * 1.62, 0.2 + h * 0.6, cos(i * 0.571) * r * 1.62], 0.04, 5);
      return true;
    case 'suedamerika':
      for (let i = 0; i < 3; i++) m.use('beton', s.stone, 0.95 + i * 0.07).box(r * (3.0 - i * 0.32), h / 3 + 0.02, r * (3.0 - i * 0.32), { at: [0, 0.2 + (i * h) / 3, 0], top: [0.96, 0.96], bevel: 0.03 });
      return true;
    default:
      return false;
  }
}

/** Abstand der Vorderseite von der Mitte, unten und oben, als Vielfaches von `r`, und die Seiten, auf denen Scharten Platz haben. */
const FACES: Record<string, [number, number, number]> = {
  tuerkei: [1.28, 1.04, 4], russland: [1.45, 1.1, 4], europa: [1.26, 1.04, 6], arabien: [1.38, 1.18, 4], indien: [1.4, 1.2, 4], pakistan: [1.225, 0.88, 4], japan: [1.425, 1.11, 4], afrika: [1.58, 1.2, 4], suedamerika: [1.5, 1.18, 4],
};
/** Schießscharten und Stahltür an einem hohen Sockel. */
export function embrasures(m: Mesh, s: Base & { door?: string }, y: number, r: number): void {
  const [foot, top, sides] = FACES[s.look]!;
  const h = y - 0.2;
  const lean = Math.atan2((foot - top) * r, h);
  const at = (v: number): number => (foot + (top - foot) * ((v - 0.2) / h)) * r;
  for (let i = 0; i < sides; i++) m.group({ rot: [0, (i / sides) * PI * 2, 0] }, () => {
    m.use('beton', s.stone, 1.06).box(0.95, 0.42, 0.2, { at: [0, 1.6, at(1.8)], rot: [-lean, 0, 0], bevel: 0.04 });
    m.use('metall', '#0b0c0d').box(0.7, 0.13, 0.06, { at: [0, 1.74, at(1.8) + 0.1], rot: [-lean, 0, 0], bevel: 0 });
    return m;
  });
  if (s.look === 'pakistan') return;
  // Wo ein breiter Sockelring vorsteht, sitzt die Tür in ihm
  const out = ({ tuerkei: 1.43, arabien: 1.49, indien: 1.52 } as Record<string, number>)[s.look];
  const [z, tilt] = out ? [out * r, 0] : [at(0.6), -lean];
  m.use('beton', s.stone, 1.06).box(0.85, 1.12, 0.22, { at: [0, 0.2, z], rot: [tilt, 0, 0], bevel: 0.03 });
  m.use('metall', s.door ?? '#4a4f4c').box(0.6, 0.95, 0.08, { at: [0, 0.2, z + 0.11], rot: [tilt, 0, 0], bevel: 0.02 });
}

/** Ringwall um eine Flakstellung, links und rechts geschlossen, vorn und hinten offen. */
export function ringWall(m: Mesh, s: Base): boolean {
  if (!FACES[s.look]) return false;
  if (s.look === 'pakistan') {
    for (const x of SIDES) for (let i = 0; i < 4; i++) rock(m, x * (1.62 - (i % 2) * 0.08), -1.15 + i * 0.75, 0.75, 0.85, 0.75 + ((i * 3) % 4) * 0.12, i + (x > 0 ? 4 : 0));
    for (const x of SIDES) m.use('lack', 'T').box(0.05, 0.22, 1.3, { at: [x * 1.24, 0.5, 0], bevel: 0.01 });
    return true;
  }
  if (s.look === 'russland' || s.look === 'suedamerika') {
    // Gerade Winkelwände
    const steps = s.look === 'suedamerika' ? 3 : 1;
    for (const x of SIDES) for (let i = 0; i < steps; i++) {
      m.use('beton', steps > 1 ? s.stone : s.wall, 1 + i * 0.05).box(0.5 - i * 0.12, 0.95 / steps + 0.02, 3.1 - i * 0.3, { at: [x * 1.58, 0.2 + (i * 0.95) / steps, 0], ...(steps === 1 && { top: [0.55, 0.97] as P2 }), bevel: 0.04 });
      for (const z of SIDES) m.box(0.7, 0.95 / steps + 0.02, 0.5 - i * 0.12, { at: [x * 1.25, 0.2 + (i * 0.95) / steps, z * 1.45], ...(steps === 1 && { top: [0.97, 0.55] as P2 }), bevel: 0.04 });
    }
    for (const x of SIDES) m.use('lack', 'T').box(0.05, 0.12, 2.4, { at: [x * 1.86, 0.55, 0], bevel: 0.01 });
    return true;
  }
  const n = s.look === 'tuerkei' ? 8 : s.look === 'europa' ? 12 : 14;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * PI * 2;
    if (Math.abs(sin(a)) < 0.35) continue;
    const w = 2 * 1.62 * Math.tan(PI / n) + 0.06;
    const at = (y: number, d = 1.6): P3 => [sin(a) * d, y, cos(a) * d];
    const rot: P3 = [0, a, 0];
    switch (s.look) {
      case 'europa':
        m.share('korb wall', () => m.use('stoff', '#a08e68').box(w * 0.94, 0.85, 0.5, { at: at(0.2), rot, bevel: 0.07 }));
        m.use('metall', '#c9ced0').box(w, 0.04, 0.54, { at: at(1.0), rot, bevel: 0 });
        break;
      case 'japan':
        m.use('beton', '#77756f').box(w, 0.8, 0.44, { at: at(0.2), rot, top: [0.94, 0.65], bevel: 0.05 });
        m.use('holz', '#4a3328').box(w, 0.1, 0.42, { at: at(0.98), rot, bevel: 0.02 });
        break;
      case 'afrika':
        m.use('beton', s.wall).box(w, 0.85, 0.46, { at: at(0.2), rot, top: [0.92, 0.5], bevel: 0.1 });
        m.use('beton', s.wall, 1.06).cylinder(0.12, 0.03, 0.4, 8, { at: at(0.98) });
        break;
      case 'arabien':
        m.use('beton', s.wall).box(w, 0.85, 0.36, { at: at(0.2), rot, top: [0.96, 0.75], bevel: 0.03 });
        for (const o of SIDES) m.share('zinne wall', () => m.use('beton', s.wall, 1.06).box(0.2, 0.22, 0.2, { at: [sin(a) * 1.6 + cos(a) * o * w * 0.25, 1.04, cos(a) * 1.6 - sin(a) * o * w * 0.25], rot, top: [0.6, 1], bevel: 0.015 }));
        break;
      case 'indien':
        m.use('beton', s.wall).box(w, 0.7, 0.3, { at: at(0.2), rot, bevel: 0.02 });
        m.use('beton', s.stone, 1.08).box(w * 1.05, 0.12, 0.42, { at: at(0.9), rot, bevel: 0.02 });
        m.use('beton', s.stone).cylinder(0.09, 0.08, 0.95, 8, { at: at(0.2, 1.8) });
        break;
      default:
        m.use('beton', s.wall).box(w, 0.95, 0.38, { at: at(0.2), rot, top: [0.95, 0.65], bevel: 0.05 });
        m.use('beton', s.stone).box(w * 1.02, 0.3, 0.5, { at: at(0.2), rot, bevel: 0.03 });
    }
    m.use('lack', 'T').box(w * 0.8, 0.1, 0.04, { at: at(0.62, s.look === 'europa' ? 1.88 : 1.83), rot, bevel: 0 });
  }
  return true;
}

/** Mannschaftsbunker in der Bauform des Landes. `slit` setzt eine Scharte. Liefert die Dachhöhe für die Luke, 0 = keine eigene Form. */
export function pillbox(m: Mesh, k: Base & { roof: string }, slit: (x: number, y: number, z: number, w: number, turn?: number) => void): number {
  const around = (d: number, w: number, y = 1.15, n = 4): void => { for (let i = 0; i < n; i++) slit(sin((i / n) * PI * 2) * d, y, cos((i / n) * PI * 2) * d, w, (i / n) * PI * 2); };
  const at: P3 = [0, 0.2, 0];
  switch (k.look) {
    case 'tuerkei':
      m.use('beton', k.wall); prism(m, ngon(8, 1.75), 0.2, 1.6, 0.93, 0, 0, 0.06);
      m.use('beton', k.stone); prism(m, ngon(8, 1.78), 1.56, 1.76, 0.97, 0, 0);
      m.use('blech', k.roof).lathe([[1.3, 0], [1.1, 0.28], [0.65, 0.5], [0, 0.6]], 24, { at: [0, 1.76, 0] });
      around(1.54, 0.95);
      m.use('lack', 'T').cylinder(1.32, 1.32, 0.09, 24, { at: [0, 1.76, 0], bevel: 0 });
      return 2.32;
    case 'russland':
      m.use('beton', k.wall).box(3.35, 1.7, 3.2, { at, top: [0.6, 0.6], bevel: 0.1 });
      m.use('metall', '#4e5653').lathe([[0.75, 0], [0.72, 0.28], [0.5, 0.5], [0, 0.6]], 18, { at: [0, 1.88, 0] });
      for (let i = 0; i < 4; i++) m.use('metall', '#0b0c0d').box(0.3, 0.07, 0.06, { at: [sin(i * 1.571) * 0.72, 2.05, cos(i * 1.571) * 0.72], rot: [0, i * 1.571, 0], bevel: 0 });
      around(1.32, 1.3, 1.05);
      m.use('lack', 'T').box(1.3, 0.12, 0.06, { at: [0, 1.5, 1.14], rot: [-0.36, 0, 0], bevel: 0 });
      return 2.45;
    case 'europa':
      m.use('beton', k.wall); prism(m, ngon(6, 1.75, 0, 0, 0 + PI / 6), 0.2, 1.65, 0.96, 0, 0, 0.05);
      m.use('beton', k.stone); prism(m, ngon(6, 1.85, 0, 0, PI / 6), 1.62, 1.82, 0.98, 0, 0);
      m.use('erde', '#5f7a3c'); prism(m, ngon(6, 1.55, 0, 0, PI / 6), 1.8, 1.94, 0.94, 0, 0, 0.03);
      around(1.5, 1.15, 1.15, 6);
      m.use('lack', 'T'); prism(m, ngon(6, 1.87, 0, 0, PI / 6), 1.68, 1.76, 1, 0, 0, 0);
      return 1.94;
    case 'arabien':
      m.use('beton', k.stone).cylinder(1.75, 1.65, 0.4, 26, { at, bevel: 0.05 });
      m.use('beton', k.wall).cylinder(1.6, 1.4, 1.35, 26, { at: [0, 0.5, 0], bevel: 0.03 });
      for (let i = 0; i < 16; i++) m.share('zinne bunker', () => m.use('beton', k.wall, 1.06).box(0.28, 0.28, 0.2, { at: [sin(i * 0.3927) * 1.36, 1.84, cos(i * 0.3927) * 1.36], rot: [0, i * 0.3927, 0], top: [0.6, 1], bevel: 0.02 }));
      around(1.47, 0.85);
      m.use('lack', 'T').cylinder(1.48, 1.47, 0.12, 26, { at: [0, 1.52, 0], bevel: 0 });
      return 1.86;
    case 'indien':
      m.use('beton', k.stone).cylinder(1.78, 1.72, 0.35, 16, { at, bevel: 0.04 });
      m.use('beton', k.wall).cylinder(1.5, 1.45, 1.1, 16, { at: [0, 0.5, 0], bevel: 0.03 });
      m.use('beton', k.stone, 1.08).cylinder(1.85, 1.7, 0.2, 16, { at: [0, 1.6, 0], bevel: 0.04 });
      m.use('beton', k.wall).cylinder(0.95, 0.9, 0.4, 16, { at: [0, 1.8, 0], bevel: 0.03 });
      around(1.46, 0.85, 1.1);
      m.use('lack', 'T').cylinder(1.79, 1.76, 0.07, 16, { at: [0, 1.67, 0], bevel: 0 });
      return 2.2;
    case 'pakistan':
      vault(m, 0, 0.2, 0, 3.3, 2.7, 1.65, k.wall, 12, 'beton');
      m.use('beton', k.stone, 1.05);
      for (const z of SIDES) lunette(m, 0, 0.2, z * 1.3 - 0.05, 3.2, 1.6, 0.1, 12);
      m.use('erde', '#7f7a4a').loft(square(0, 0, 2.3, 2.5), 1.45, square(0, 0, 1.2, 2.2), 2.02, { bevel: 0.1 });
      rock(m, 1.5, -1.2, 0.8, 0.9, 1.0, 3); rock(m, -1.55, 1.0, 0.7, 0.8, 0.7, 5);
      slit(0, 1.05, 1.36, 1.6); slit(0, 1.05, -1.36, 1.6, PI);
      for (const x of SIDES) slit(x * 1.5, 0.85, 0, 1.2, (x * PI) / 2);
      m.use('lack', 'T').box(1.5, 0.12, 0.05, { at: [0, 1.42, 1.37], bevel: 0 });
      return 2.02;
    case 'japan':
      m.use('beton', '#77756f').box(3.2, 1.3, 3.0, { at, top: [0.86, 0.86], bevel: 0.06 });
      m.use('beton', k.wall).box(2.4, 0.4, 2.3, { at: [0, 1.45, 0], bevel: 0.02 });
      m.use('beton', k.roof).loft(square(0, 0, 3.3, 3.1), 1.78, square(0, 0, 2.1, 1.9), 2.02, { bevel: 0.01 }).loft(square(0, 0, 2.1, 1.9), 2.02, square(0, 0, 0.9, 0.12), 2.5, { bevel: 0.01 });
      for (let i = 0; i < 13; i++) for (const z of SIDES) m.use('beton', k.roof, 0.82).rod([-1.55 + i * 0.258, 1.83, z * 1.53], [(-1.55 + i * 0.258) * 0.62, 2.06, z * 0.92], 0.035, 4);
      for (const z of SIDES) slit(0, 1.0, z * 1.42, 1.5, z > 0 ? 0 : PI);
      for (const x of SIDES) slit(x * 1.5, 1.0, 0, 1.3, (x * PI) / 2);
      m.use('lack', 'T').box(2.44, 0.1, 2.34, { at: [0, 1.6, 0], bevel: 0 });
      return 0.01;
    case 'afrika':
      m.use('beton', k.wall).lathe([[1.75, 0], [1.7, 0.5], [1.5, 1.05], [1.1, 1.55], [0.55, 1.88], [0, 1.98]], 24, { at });
      m.use('holz', '#5b4028');
      for (const [y, d] of [[1.5, 1.25], [1.9, 0.75]] as const) for (let i = 0; i < 10; i++) m.rod([sin(i * 0.628) * d * 0.7, y - 0.1, cos(i * 0.628) * d * 0.7], [sin(i * 0.628) * (d + 0.22), y, cos(i * 0.628) * (d + 0.22)], 0.04, 5);
      around(1.62, 0.8, 0.95);
      m.use('beton', k.wall, 1.05).cylinder(0.22, 0.08, 0.5, 9, { at: [0, 2.1, 0] });
      for (let i = 0; i < 18; i++) m.share('raute bunker', () => m.use('lack', 'T').box(0.14, 0.14, 0.05, { at: [sin(i * 0.349) * 1.42, 1.42, cos(i * 0.349) * 1.42], rot: [-0.7, i * 0.349, 0], bevel: 0 }));
      return 0.01;
    case 'suedamerika':
      for (const [w, y, h] of [[3.3, 0.2, 0.7], [2.8, 0.88, 0.75], [2.1, 1.6, 0.45]] as const) m.use('beton', k.stone, 0.95 + y * 0.06).box(w, h, w * 0.95, { at: [0, y, 0], top: [0.95, 0.95], bevel: 0.04 });
      for (const z of SIDES) slit(0, 1.2, z * 1.3, 1.5, z > 0 ? 0 : PI);
      for (const x of SIDES) slit(x * 1.38, 1.2, 0, 1.3, (x * PI) / 2);
      m.use('lack', 'T').box(2.14, 0.12, 2.04, { at: [0, 1.82, 0], bevel: 0 });
      for (const x of SIDES) for (const z of SIDES) bush(m, x * 1.45, z * 1.35, 0.55, '#5b8238');
      return 2.05;
    default:
      return 0;
  }
}

/** Leitstand hinter der Startrampe, Mitte bei (-1.5, -2.35), Vorderwand bei z = -1.5. Kennt nur Farben, keinen Baukasten. */
export function controlHouse(m: Mesh, k: Base & { roof: string }): boolean {
  const [x, z] = [-1.5, -2.35];
  const pane = (px: number, py: number, w: number, pz = -1.46): void => glazing(m, px, py, pz, w, 0.32, 0, true);
  const box = (h: number, w = 3.6, d = 1.75, top: P2 = [1, 1]): Mesh => m.use('beton', k.wall).box(w, h, d, { at: [x, 0.2, z], top, bevel: 0.05 });
  switch (k.look) {
    case 'tuerkei':
      for (const dx of [-0.9, 0.9]) { m.use('beton', k.wall); prism(m, ngon(8, 0.98, x + dx, z), 0.2, 1.5, 0.95, x + dx, z); m.use('blech', k.roof).lathe([[0.9, 0], [0.72, 0.3], [0.4, 0.5], [0, 0.58]], 20, { at: [x + dx, 1.5, z] }); }
      pane(x - 0.9, 0.85, 0.7); break;
    case 'russland':
      box(1.4, 3.7, 1.8, [0.88, 0.72]);
      m.use('metall', '#4e5653').lathe([[0.5, 0], [0.48, 0.2], [0.3, 0.38], [0, 0.45]], 16, { at: [x - 0.8, 1.58, z] });
      for (let i = 0; i < 3; i++) m.use('metall', '#0b0c0d').box(0.6, 0.12, 0.08, { at: [x - 1.1 + i * 0.75, 1.0, -1.58], rot: [-0.18, 0, 0], bevel: 0 });
      break;
    case 'europa':
      box(1.2); m.use('beton', k.stone).box(3.9, 0.14, 2.1, { at: [x, 1.4, z], bevel: 0.02 }); m.use('erde', '#5f7a3c').box(3.6, 0.08, 1.8, { at: [x, 1.53, z], bevel: 0.02 });
      pane(x - 0.5, 0.75, 2.2); break;
    case 'arabien':
      box(1.35, 3.5, 1.7, [0.97, 0.92]);
      for (let i = 0; i < 9; i++) for (const d of SIDES) m.share('zinne leit', () => m.use('beton', k.wall, 1.06).box(0.2, 0.22, 0.14, { at: [x - 1.6 + i * 0.4, 1.53, z + d * 0.74], top: [0.6, 1], bevel: 0.015 }));
      m.use('beton', k.wall).cylinder(0.5, 0.42, 2.0, 16, { at: [x - 1.4, 0.2, z], bevel: 0.03 }); pane(x, 0.85, 1.2); break;
    case 'indien':
      box(1.15); m.use('beton', k.stone, 1.08).box(4.0, 0.1, 2.15, { at: [x, 1.35, z], top: [0.94, 0.9], bevel: 0.02 });
      for (const dx of [-1.2, 0, 1.2]) { m.use('beton', k.wall).cylinder(0.36, 0.36, 0.12, 14, { at: [x + dx, 1.44, z], bevel: 0.01 }); m.use('blech', k.roof).lathe([[0.36, 0], [0.42, 0.14], [0.3, 0.38], [0.06, 0.5], [0, 0.62]], 16, { at: [x + dx, 1.55, z] }); }
      pane(x - 0.5, 0.75, 1.6); break;
    case 'pakistan':
      vault(m, x, 0.2, z, 3.5, 1.8, 1.45, k.wall, 12, 'beton'); m.use('beton', k.stone, 1.05); lunette(m, x, 0.2, -1.5, 3.4, 1.4, 0.08, 12);
      m.use('erde', '#7f7a4a').loft(square(x, z, 2.4, 1.6), 1.25, square(x, z, 1.2, 1.4), 1.76, { bevel: 0.08 });
      m.use('metall', '#0b0c0d').box(1.2, 0.13, 0.05, { at: [x - 0.4, 0.95, -1.4], bevel: 0 }); break;
    case 'japan':
      m.use('beton', '#77756f').box(3.7, 0.5, 1.9, { at: [x, 0.2, z], top: [0.95, 0.9], bevel: 0.04 }); m.use('beton', k.wall).box(3.3, 0.8, 1.6, { at: [x, 0.68, z], bevel: 0.02 });
      m.use('beton', k.roof).loft(square(x, z, 4.1, 2.3), 1.46, square(x, z, 3.0, 1.2), 1.72, { bevel: 0.01 }).loft(square(x, z, 3.0, 1.2), 1.72, square(x, z, 2.2, 0.1), 2.1, { bevel: 0.01 });
      for (let i = 0; i < 14; i++) for (const d of SIDES) m.use('beton', k.roof, 0.82).rod([x - 1.95 + i * 0.3, 1.5, z + d * 1.13], [x + (-1.95 + i * 0.3) * 0.74, 1.76, z + d * 0.6], 0.035, 4);
      pane(x - 0.4, 0.88, 1.8, -1.53); break;
    case 'afrika':
      for (const [dx, r, h] of [[-0.95, 0.88, 1.15], [0.85, 0.8, 1.0]] as const) { m.use('beton', k.wall).lathe([[r, 0], [r * 0.96, h * 0.5], [r * 0.86, h]], 20, { at: [x + dx, 0.2, z] }); thatch(m, x + dx, 0.15 + h, z, r * 1.2, r * 1.0); }
      m.use('metall', '#0b0c0d').box(0.5, 0.2, 0.08, { at: [x - 0.95, 0.85, -1.53], bevel: 0 }); break;
    case 'suedamerika':
      for (let i = 0; i < 3; i++) m.use('beton', k.stone, 0.95 + i * 0.06).box(3.7 - i * 0.5, 0.5, 1.9 - i * 0.3, { at: [x, 0.2 + i * 0.48, z], top: [0.97, 0.95], bevel: 0.03 });
      pane(x - 0.3, 0.76, 1.6, -1.52);
      for (let i = 0; i < 5; i++) bush(m, x - 1.75 + i * 0.35, -3.35, 0.6, i % 2 ? '#5b8238' : '#4a742f'); break;
    default: return false;
  }
  m.use('lack', 'T').box(1.6, 0.1, 0.05, { at: [x - 0.3, k.look === 'suedamerika' ? 1.3 : 1.22, k.look === 'pakistan' ? -1.4 : -1.44], bevel: 0 });
  return true;
}

export const MORE_PLANS = { kaserne: BARRACKS, raffinerie: REFINERY, labor: LAB, waffe: WEAPON };
