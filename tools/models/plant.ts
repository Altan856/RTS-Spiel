/**
 * Kraftwerk mit allen Bauphasen. Das Tor zeigt nach +z.
 * Zusatzwerte je Eckpunkt: a = (Beginn, Ende, Fußhöhe, Fallhöhe), b = (Abbau Beginn, Abbau Ende).
 * Fallhöhe 0 heißt: Das Teil wächst von der Fußhöhe nach oben, sonst schwebt es von oben ein.
 */
import { CRANE, LIFTS, PLANT } from '../../src/data/construction.ts';
import type { ModelSource } from './model.ts';
import { type Kind, Mesh, type P2, type P3 } from './mesh.ts';

const DARK = '#25282b';
const STEEL = '#565c60';
const CONCRETE = '#a39a87';
const TOWER = '#b9b09e';
const SLAB = '#7f7869';
const TIMBER = '#a87c4a';
const YELLOW = '#e3a72f';
const WINDOW = '#ffd58a';
const SIDES = [-1, 1] as const;
const STAYS: [number, number] = [9, 10];

/** Bauzeitraum für die folgenden Formen festlegen. */
const phase = (m: Mesh, from: number, to: number, base = 0.2, drop = 0, leaves: [number, number] = STAYS): Mesh =>
  m.set({ kind: 'lack', a: [from, to, base, drop], b: [...leaves] });

export function plant(): ModelSource {
  const building = new Mesh();
  slab(building);
  towers(building);
  hall(building);
  yard(building);
  const parts: [string, Mesh][] = [
    ['building', building], ['site', buildSite()], ['mast', mast()], ['jib', jib()], ['trolley', trolley()], ['cable', cable()], ['hook', hook()], ['ring', hangingRing()],
  ];
  for (const [, mesh] of parts) for (const v of mesh.v) v.kind = kindOf(v.paint, v.kind);
  return {
    name: 'kraftwerk',
    parts: parts.map(([name, mesh]) => ({ name, mesh })),
    surface: {
      resolution: 1152, style: 'gebaeude', dustHeight: 1.0, dustAmount: 0.75, reach: 0.9,
      density: { site: 0.3, mast: 0.25, jib: 0.3, trolley: 0.4, cable: 0.1, hook: 0.4, ring: 0.5 },
      alone: ['site', 'mast', 'jib', 'trolley', 'cable', 'hook', 'ring'],
      // Ein Bauteil bekommt nur Schatten von Teilen, die beim Bauen dann schon stehen. Sonst entstehen dunkle Flecken.
      buildStart: (v) => v.a[0] ?? 0,
      soot: [
        { part: 'building', at: [1.75, 3.2, 1.1], radius: 0.45, strength: 0.85 }, { part: 'building', at: [1.75, 3.2, 1.9], radius: 0.45, strength: 0.85 },
      ],
    },
  };
}

/** Werkstoff nach Farbe, sofern beim Zeichnen keiner angegeben wurde. */
function kindOf(paint: string, given: Kind): Kind {
  if (given !== 'lack') return given;
  if ([CONCRETE, TOWER, SLAB].includes(paint)) return 'beton';
  if ([DARK, STEEL, '#8b9296', '#a7adb0', '#6d7275', '#7d8a8c'].includes(paint)) return 'metall';
  if (paint === TIMBER) return 'holz';
  if ([WINDOW, '#ff4030', '#fff0c8'].includes(paint)) return 'licht';
  if (['#a5683f', '#6d6655', '#7b7568'].includes(paint)) return paint === '#a5683f' ? 'erde' : 'beton';
  if (paint === '#1b3f4c') return 'glas';
  return 'lack';
}

function slab(m: Mesh): void {
  phase(m, 0, 0.05, -0.12).set({ paint: CONCRETE }).box(5.7, 0.32, 5.7, { at: [0, -0.12, 0], bevel: 0.07 });
  // Fugen der Bodenplatten
  phase(m, 0.03, 0.06, 0.19).set({ paint: SLAB });
  for (const p of [-1.4, 1.4]) m.box(0.04, 0.015, 5.5, { at: [p, 0.2, 0], bevel: 0 }).box(5.5, 0.015, 0.04, { at: [0, 0.2, p * 0.25 + 0.2], bevel: 0 });
  // Warnstreifen vor dem Tor
  for (let i = 0; i < 9; i++) phase(m, 0.86, 0.9, 0.19).set({ paint: i % 2 ? DARK : YELLOW }).box(0.22, 0.02, 0.16, { at: [-0.88 + i * 0.22, 0.2, 2.68], bevel: 0 });
}

/** Umriss eines Kühlturms, unten breit, in der Mitte schmal. */
function towerRadius(y: number): number {
  const t = Math.min(1, Math.max(0, (y - PLANT.rings[0]!) / (PLANT.rings[3]! - PLANT.rings[0]!)));
  return 0.86 + 0.42 * (1 - t) ** 2.2 + 0.1 * Math.max(0, t - 0.7) / 0.3;
}

/** Ein Ring der Turmwand, relativ zur Höhe `origin`. */
function towerRing(m: Mesh, index: number, at: P3, origin: number): void {
  const [from, to] = [PLANT.rings[index]!, PLANT.rings[index + 1]!];
  const outer: P2[] = [];
  const inner: P2[] = [];
  for (let i = 0; i <= 4; i++) {
    const y = from + ((to - from) * i) / 4;
    outer.push([towerRadius(y), y - origin]);
    inner.push([towerRadius(y) - 0.09, y - origin]);
  }
  m.set({ kind: 'lack', paint: TOWER, shade: 1 - index * 0.02 }).lathe(outer, 22, { at });
  m.set({ shade: 0.6 }).lathe(inner.reverse(), 22, { at });
  // Rippe an der Naht
  const r = towerRadius(to);
  m.set({ shade: 0.86 }).lathe([[r, to - origin - 0.07], [r + 0.045, to - origin - 0.05], [r + 0.045, to - origin], [r - 0.09, to - origin]], 22, { at });
  if (index === 2) {
    const y = to - origin;
    m.set({ kind: 'lack', paint: 'T', shade: 1 }).lathe([[towerRadius(to - 0.36) + 0.01, y - 0.36], [towerRadius(to - 0.22) + 0.01, y - 0.22]], 22, { at });
    // Rote Warnlichter am Rand
    m.set({ kind: 'lack', paint: '#ff4030', glow: 1 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4 + 0.125) * Math.PI * 2;
      m.box(0.07, 0.07, 0.07, { at: [at[0] + Math.sin(a) * r, at[1] + y, at[2] + Math.cos(a) * r], bevel: 0 });
    }
    m.set({ glow: 0 });
  }
}

function towers(m: Mesh): void {
  SIDES.forEach((s) => {
    const at: P3 = [s * PLANT.towerX, 0, PLANT.towerZ];
    const early = s < 0 ? 0 : 0.05;
    // Fundament und schräge Stützen, zwischen denen Luft einströmt
    phase(m, 0.05 + early, 0.1 + early).set({ paint: SLAB, shade: 1 }).cylinder(1.42, 1.38, 0.14, 22, { at: [at[0], 0.18, at[2]] });
    phase(m, 0.09 + early, 0.13 + early).set({ paint: DARK }).cylinder(1.12, 1.1, 0.3, 18, { at: [at[0], 0.3, at[2]], bevel: 0 });
    phase(m, 0.11 + early, 0.26 + early, 0.3).set({ paint: TOWER });
    towerRing(m, 0, at, 0);
    phase(m, 0.27 + early * 2, 0.42 + early * 2, PLANT.rings[1]!).set({ paint: TOWER });
    towerRing(m, 1, at, 0);
    const { lands } = LIFTS.find((l) => l.x === at[0])!;
    phase(m, lands, lands, 0);
    towerRing(m, 2, at, 0);
    // Wasserdunkel im Inneren, damit man nicht auf den Boden schaut
    phase(m, 0.26, 0.3, 0.2).set({ paint: '#151b1d', shade: 1 }).cylinder(0.8, 0.8, 0.04, 16, { at: [at[0], 2.6, at[2]], bevel: 0 });
    // Leiter außen
    phase(m, 0.82, 0.88, 0.2).set({ paint: STEEL });
    for (const d of [-0.07, 0.07]) {
      const points = [0.4, 1.3, 2.2, 3.1, 4.0, 4.6].map((y): P3 => [at[0] + s * (towerRadius(y) + 0.06), y, at[2] + d]);
      for (let i = 1; i < points.length; i++) m.rod(points[i - 1]!, points[i]!, 0.014, 4);
    }
  });
}

/** Turbinenhalle: erst Stahlskelett, dann Wände, Dach und Ausrüstung. */
function hall(m: Mesh): void {
  const [x, z, w, d, h] = [0, 1.55, 4.5, 1.9, 1.7];
  phase(m, 0.06, 0.1).set({ paint: SLAB }).box(w + 0.16, 0.12, d + 0.16, { at: [x, 0.18, z], bevel: 0.03 });
  for (let i = 0; i < 5; i++) {
    phase(m, 0.1 + i * 0.022, 0.15 + i * 0.022, 0.3).set({ paint: '#8c4a36' });
    const px = -w / 2 + 0.1 + (i * (w - 0.2)) / 4;
    for (const s of SIDES) m.box(0.11, h - 0.06, 0.11, { at: [px, 0.28, z + s * (d / 2 - 0.1)], bevel: 0 });
    phase(m, 0.2 + i * 0.015, 0.25 + i * 0.015, 0, 1.6).set({ paint: '#8c4a36' }).box(0.1, 0.12, d - 0.14, { at: [px, 0.22 + h, z], bevel: 0 });
  }
  // Wände als Platten, eine nach der anderen
  for (let i = 0; i < 5; i++) {
    const px = -w / 2 + (i + 0.5) * (w / 5);
    phase(m, 0.3 + i * 0.03, 0.36 + i * 0.03, 0, 1.8).set({ kind: 'blech', paint: 'H', shade: i % 2 ? 0.96 : 1.02 });
    if (i === 2) {
      // Rolltor
      m.box(w / 5, 0.42, 0.1, { at: [px, 0.28 + h - 0.4, z + d / 2], bevel: 0.02 });
      m.set({ kind: 'lack', paint: DARK, shade: 1 }).box(w / 5 - 0.06, h - 0.42, 0.05, { at: [px, 0.28, z + d / 2 - 0.02], bevel: 0 });
      m.set({ kind: 'lack', paint: STEEL });
      for (let k = 0; k < 6; k++) m.box(w / 5 - 0.1, 0.03, 0.03, { at: [px, 0.38 + k * 0.2, z + d / 2 + 0.02], bevel: 0 });
    } else m.box(w / 5 - 0.03, h, 0.1, { at: [px, 0.28, z + d / 2], bevel: 0.025 });
    phase(m, 0.36 + i * 0.03, 0.42 + i * 0.03, 0, 1.8).set({ kind: 'blech', paint: 'H', shade: 0.95 }).box(w / 5 - 0.03, h, 0.1, { at: [px, 0.28, z - d / 2], bevel: 0.025 });
    if (i !== 2) {
      phase(m, 0.6, 0.64, 0.9).set({ paint: DARK, shade: 1 }).box(0.62, 0.42, 0.05, { at: [px, 0.98, z + d / 2 + 0.045], bevel: 0 });
      m.set({ kind: 'lack', paint: WINDOW, glow: 1 }).box(0.25, 0.33, 0.03, { at: [px - 0.145, 1.025, z + d / 2 + 0.062], bevel: 0 }).box(0.25, 0.33, 0.03, { at: [px + 0.145, 1.025, z + d / 2 + 0.062], bevel: 0 });
      m.set({ glow: 0 });
    }
  }
  for (const s of SIDES) phase(m, 0.42, 0.5, 0, 1.8).set({ kind: 'blech', paint: 'H', shade: 0.98 }).box(0.1, h, d, { at: [x + s * w / 2, 0.28, z], bevel: 0.03 });
  // Dach mit Band in Teamfarbe
  phase(m, 0.52, 0.6, 0, 2.2).set({ kind: 'lack', paint: 'D', shade: 1 }).box(w + 0.2, 0.17, d + 0.2, { at: [x, 0.24 + h, z], bevel: 0.04 });
  phase(m, 0.56, 0.64, 0, 2.2).set({ kind: 'blech', paint: '#5d5a52' }).box(w + 0.02, 0.07, d + 0.02, { at: [x, 0.4 + h, z], bevel: 0.02 });
  // Lüfter, Oberlichter, Schornsteine
  for (const px of [-1.55, -0.65]) {
    phase(m, 0.66, 0.71, 0, 1.4).set({ paint: 'H' }).box(0.7, 0.26, 0.7, { at: [px, 0.46 + h, z], bevel: 0.05 });
    m.set({ kind: 'lack', paint: DARK }).cylinder(0.26, 0.26, 0.05, 14, { at: [px, 0.71 + h, z], bevel: 0 });
    m.set({ kind: 'lack', paint: STEEL });
    for (let k = 0; k < 4; k++) m.box(0.46, 0.02, 0.07, { at: [px, 0.755 + h, z], rot: [0, (k * Math.PI) / 4, 0], bevel: 0 });
  }
  phase(m, 0.7, 0.75, 0, 1.4).set({ paint: DARK }).box(1.0, 0.1, 0.9, { at: [0.6, 0.45 + h, z], bevel: 0.02 });
  for (let k = 0; k < 3; k++) m.set({ kind: 'lack', paint: WINDOW, glow: 0.45 }).box(0.26, 0.03, 0.74, { at: [0.28 + k * 0.32, 0.55 + h, z], bevel: 0 });
  m.set({ glow: 0 });
  for (const pz of [z - 0.45, z + 0.35]) {
    phase(m, 0.72, 0.8, 0.4 + h).set({ paint: STEEL }).cylinder(0.13, 0.12, 1.05, 10, { at: [1.75, 0.42 + h, pz] });
    m.set({ kind: 'lack', paint: '#8a3a2c' }).cylinder(0.145, 0.145, 0.12, 10, { at: [1.75, 1.2 + h, pz], bevel: 0 });
  }
}

/** Rohre zwischen Türmen und Halle, Trafos, Geländer. */
function yard(m: Mesh): void {
  phase(m, 0.88, 0.92).set({ kind: 'metall', paint: '#a9adad' }).cylinder(0.06, 0.035, 3.5, 7, { at: [-2.6, 0.2, 2.5] });
  m.flag = [-2.6, 3.7, 2.5];
  for (const s of SIDES) {
    phase(m, 0.72, 0.8, 0.3).set({ paint: '#7d8a8c', shade: 1 });
    m.rod([s * 1.0, 0.72, 0.2], [s * 1.0, 0.72, 0.72], 0.15, 10).rod([s * 1.55, 0.5, 0.15], [s * 1.55, 0.5, 0.72], 0.1, 8);
    m.set({ kind: 'lack', paint: STEEL }).box(0.36, 0.4, 0.09, { at: [s * 1.0, 0.2, 0.4], bevel: 0 });
    m.set({ kind: 'lack', paint: DARK }).cylinder(0.19, 0.19, 0.06, 10, { at: [s * 1.0, 0.72, 0.5], rot: [Math.PI / 2, 0, 0], bevel: 0 });
    // Trafos zwischen den Türmen und an den Seiten
    phase(m, 0.76, 0.83, 0, 1.2).set({ paint: 'D' }).box(0.42, 0.46, 0.4, { at: [s * 2.5, 0.2, 0.55], bevel: 0.04 });
    m.set({ kind: 'lack', paint: DARK });
    for (let k = 0; k < 4; k++) m.box(0.05, 0.34, 0.48, { at: [s * 2.5 - 0.15 + k * 0.1, 0.25, 0.55], bevel: 0 });
    for (const k of [-0.12, 0, 0.12]) m.set({ kind: 'lack', paint: '#8c4a36' }).cylinder(0.035, 0.03, 0.22, 6, { at: [s * 2.5 + k, 0.65, 0.55], bevel: 0 });
    // Lampen an den Ecken
    phase(m, 0.82, 0.88, 0.2).set({ paint: DARK }).rod([s * 2.62, 0.2, 2.62], [s * 2.62, 1.25, 2.62], 0.03, 5);
    m.set({ kind: 'lack', paint: '#fff0c8', glow: 1 }).box(0.16, 0.07, 0.16, { at: [s * 2.62, 1.25, 2.62], bevel: 0 }).set({ glow: 0 });
  }
  phase(m, 0.8, 0.86, 0.2).set({ paint: '#6d6655' }).box(0.7, 0.36, 0.34, { at: [1.75, 0.2, 2.6 - 0.02], bevel: 0.05 });
}

/** Baustelle: Gerüst um die Türme, Erdhaufen, Materialstapel. Verschwindet zum Schluss. */
function buildSite(): Mesh {
  const m = new Mesh();
  for (const s of SIDES) {
    const [cx, cz] = [s * PLANT.towerX, PLANT.towerZ];
    const r = 1.52;
    const height = 1.45;
    const n = 8;
    const start = s < 0 ? 0.08 : 0.12;
    for (let level = 0; level < 3; level++) {
      const y = 0.2 + level * height;
      const leaves: [number, number] = [0.95 - level * 0.05 - (s < 0 ? 0.01 : 0), 0.98 - level * 0.05];
      phase(m, start + level * 0.09, start + 0.07 + level * 0.09, y, 0, leaves);
      const post = (i: number, dy = 0): P3 => {
        const a = ((i + 0.5) / n) * Math.PI * 2;
        return [cx + Math.sin(a) * r, y + dy, cz + Math.cos(a) * r];
      };
      for (let i = 0; i < n; i++) {
        m.set({ kind: 'lack', paint: '#8b9296', shade: 1 }).rod(post(i), post(i, height), 0.028, 4);
        m.rod(post(i, height), post(i + 1, height), 0.02, 4).rod(post(i, height * 0.55), post(i + 1, height * 0.55), 0.016, 4);
        if (i % 2 === level % 2) m.set({ kind: 'lack', paint: '#a7adb0' }).rod(post(i), post(i + 1, height), 0.016, 4);
        // Laufbohlen
        const a = ((i + 1) / n) * Math.PI * 2;
        m.set({ kind: 'lack', paint: TIMBER, shade: 0.9 + ((i * 7) % 5) * 0.05 })
          .box(1.14, 0.035, 0.26, { at: [cx + Math.sin(a) * (r * 0.93), y + height - 0.04, cz + Math.cos(a) * (r * 0.93)], rot: [0, a, 0], bevel: 0 });
      }
      if (level === 1) {
        // Bauplane an einer Seite
        m.set({ kind: 'stoff', paint: '#4d6a4a', shade: 0.9 }).box(1.05, height * 0.8, 0.02, { at: [cx + s * r * 0.96, y + 0.15, cz], rot: [0, Math.PI / 2, 0], bevel: 0 });
      }
    }
  }
  // Erdhaufen, Rohre, Bretter, Steine
  phase(m, 0, 0.04, 0.1, 0, [0.84, 0.92]).set({ paint: '#a5683f', shade: 1 }).cylinder(0.5, 0.1, 0.3, 10, { at: [2.35, 0.18, 1.1], bevel: 0 });
  phase(m, 0.02, 0.06, 0.2, 0, [0.7, 0.76]).set({ paint: TIMBER });
  for (let i = 0; i < 6; i++) m.set({ shade: 0.85 + (i % 3) * 0.1 }).box(1.1, 0.06, 0.18, { at: [-2.2, 0.2 + Math.floor(i / 2) * 0.065, 2.15 + (i % 2) * 0.2], rot: [0, 0.1 * (i % 3), 0], bevel: 0 });
  phase(m, 0.02, 0.06, 0.2, 0, [0.6, 0.66]).set({ paint: '#8c4a36', shade: 1 });
  for (let i = 0; i < 3; i++) m.rod([-2.6 + i * 0.13, 0.27, 0.3], [-2.6 + i * 0.13, 0.27, 1.5], 0.055, 6);
  return m;
}

/** Oberster Turmring als hängende Last, Ursprung an der Unterkante. */
function hangingRing(): Mesh {
  const m = new Mesh();
  const index = 2;
  towerRing(m, index, [0, 0, 0], PLANT.rings[index]!);
  m.set({ kind: 'lack', paint: DARK, shade: 1 });
  const top = PLANT.rings[index + 1]! - PLANT.rings[index]!;
  const r = towerRadius(PLANT.rings[index + 1]!);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    m.rod([Math.sin(a) * r, top, Math.cos(a) * r], [0, CRANE.sling, 0], 0.014, 4);
  }
  return m;
}

/** Gittermast des Krans, Ursprung am Boden. Wächst über die Bauzeit wie ein Bauteil. */
function mast(): Mesh {
  const m = new Mesh();
  phase(m, CRANE.rises[0], CRANE.rises[1], 0.1, 0, [...CRANE.leaves]);
  m.set({ kind: 'lack', paint: '#6d7275' }).box(0.8, 0.22, 0.44, { at: [0, 0.1, 0], bevel: 0.04 });
  lattice(m, (y, sx, sz) => [sx * 0.16, y, sz * 0.16], 0.3, CRANE.height - 0.2, 13);
  return m;
}

/** Vier Holme mit Zickzack-Streben. `at` liefert die Ecke für eine Stelle entlang des Trägers. */
function lattice(m: Mesh, at: (t: number, a: number, b: number) => P3, from: number, to: number, fields: number): void {
  m.set({ kind: 'lack', paint: YELLOW, shade: 1 });
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  corners.forEach(([a, b], i) => {
    m.rod(at(from, a, b), at(to, a, b), 0.03, 4);
    const [c, d] = corners[(i + 1) % 4]!;
    for (let k = 0; k < fields; k++) {
      const t0 = from + ((to - from) * k) / fields;
      const t1 = from + ((to - from) * (k + 1)) / fields;
      if (k % 2) m.rod(at(t0, a, b), at(t1, c, d), 0.016, 3);
      else m.rod(at(t0, c, d), at(t1, a, b), 0.016, 3);
    }
  });
}

/** Drehbarer Ausleger, zeigt nach +z. Ursprung in der Mastachse auf Auslegerhöhe. */
function jib(): Mesh {
  const m = new Mesh();
  phase(m, 0, 0);
  lattice(m, (t, a, b) => [a * 0.13, b * 0.13 + 0.05, t], -1.3, 4.6, 14);
  // Spitze mit Abspannung, Gegengewicht, Kabine
  m.rod([-0.12, 0.15, 0], [0, 0.95, 0], 0.03, 4).rod([0.12, 0.15, 0], [0, 0.95, 0], 0.03, 4);
  m.set({ kind: 'lack', paint: DARK }).rod([0, 0.95, 0], [0, 0.2, 3.4], 0.012, 3).rod([0, 0.95, 0], [0, 0.2, -1.2], 0.012, 3);
  m.set({ kind: 'lack', paint: '#7b7568' }).box(0.42, 0.55, 0.4, { at: [0, -0.5, -1.15], bevel: 0.05 });
  m.set({ kind: 'lack', paint: YELLOW }).box(0.32, 0.4, 0.36, { at: [0.3, -0.38, 0.14], bevel: 0.05 });
  m.set({ kind: 'lack', paint: '#1b3f4c', glow: 0.1 }).box(0.26, 0.24, 0.02, { at: [0.3, -0.27, 0.33], bevel: 0 }).box(0.02, 0.24, 0.26, { at: [0.465, -0.27, 0.14], bevel: 0 }).set({ glow: 0 });
  m.set({ kind: 'lack', paint: DARK }).cylinder(0.24, 0.24, 0.12, 10, { at: [0, -0.2, 0] });
  return m;
}

function trolley(): Mesh {
  return phase(new Mesh(), 0, 0).set({ paint: DARK }).box(0.36, 0.1, 0.32, { at: [0, -0.18, 0], bevel: 0.02 });
}

/** Seil mit Länge 1, wird im Spiel gestreckt. Hängt nach unten. */
function cable(): Mesh {
  return phase(new Mesh(), 0, 0).set({ paint: DARK }).rod([-0.05, -1, 0], [-0.05, 0, 0], 0.012, 3).rod([0.05, -1, 0], [0.05, 0, 0], 0.012, 3);
}

function hook(): Mesh {
  return phase(new Mesh(), 0, 0).set({ paint: YELLOW }).box(0.2, 0.2, 0.14, { at: [0, 0, 0], bevel: 0.03 }).set({ paint: DARK }).box(0.05, 0.16, 0.05, { at: [0, -0.14, 0], bevel: 0 });
}
