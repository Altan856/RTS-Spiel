/** Bauphasen für Gebäude: teilt ein fertiges Modell in Abschnitte und stellt Gerüst und Material dazu. */
import { type Look, type Scaffold, type SiteDef, siteOf } from '../../src/data/construction.ts';
import type { BuildingType } from '../../src/data/buildings.ts';
import { Mesh, type P3, type Vertex } from './mesh.ts';
import type { ModelSource } from './model.ts';

const STAYS = [9, 10];
/** In diesem Zeitraum entstehen Wände, Dächer und Technik, danach kommt der Kleinkram. */
const BUILD: [number, number] = [0.08, 0.8];
const SMALL_THINGS: [number, number] = [0.86, 0.94];

const quantize = (t: number): number => Math.round(t * 25) / 25;

/** Setzt je Eckpunkt a = (Beginn, Ende, Fußhöhe, Fallhöhe) und b = (Abbau Beginn, Abbau Ende). */
function addPhases(m: Mesh): void {
  const pieces = new Map<number, Vertex[]>();
  for (const v of m.v) pieces.set(v.piece, [...(pieces.get(v.piece) ?? []), v]);
  const height = Math.max(...m.v.filter((v) => !v.late).map((v) => v.p.y));
  const size = Math.max(...m.v.map((v) => Math.abs(v.p.x)));
  for (const list of pieces.values()) {
    const range = (f: (v: Vertex) => number): [number, number] => [Math.min(...list.map(f)), Math.max(...list.map(f))];
    const [x0, x1] = range((v) => v.p.x);
    const [y0, y1] = range((v) => v.p.y);
    const [z0, z1] = range((v) => v.p.z);
    const [w, h, d] = [x1 - x0, y1 - y0, z1 - z0];
    // Von links nach rechts versetzt, damit nicht alles gleichzeitig erscheint
    const wave = ((x0 + x1) / 2 / size + 1) / 2;
    let a: number[];
    if (list[0]!.late) {
      const t = SMALL_THINGS[0] + wave * 0.05;
      a = [quantize(t), quantize(t) + 0.03, y0, h > 1 ? 0 : 0.8];
    } else if (y1 < 0.25) {
      a = y0 < 0 ? [0, 0.05, -0.12, 0] : [0.04, 0.07, 0.19, 0];
    } else {
      // Fenster, Türen und Leisten erst, wenn die Wand dahinter steht
      const attached = Math.min(w, h, d) < 0.14 && Math.max(w, h, d) < 2.8 && h < 1.6;
      const level = attached ? y1 : y0;
      const t = quantize(Math.min(BUILD[1], BUILD[0] + (BUILD[1] - BUILD[0]) * (0.82 * Math.max(0, level) / height + 0.14 * wave) + (attached ? 0.05 : 0)));
      const flat = h < 0.6 || h < Math.max(w, d) * 0.3;
      const lifted = y0 > 1.2 && flat;
      a = [t, t + 0.07 + (h > 2 ? 0.05 : 0), y0, lifted ? 1.6 : 0];
    }
    for (const v of list) {
      v.a = a;
      v.b = STAYS;
    }
  }
}

/** Stangengerüst mit Brettern. `bamboo`: Bambusrohre und grüne Netze, wie in China üblich. */
function scaffold(m: Mesh, s: Scaffold, bamboo: boolean): void {
  const [pole, brace, material] = bamboo ? (['#c2a25a', '#a98a48', 'holz'] as const) : (['#8b9296', '#a7adb0', 'metall'] as const);
  const gap = 0.32;
  const levels = Math.max(1, Math.round((s.to - s.from) / 1.45));
  const step = (s.to - s.from) / levels;
  const [hw, hd] = [s.width / 2 + gap, s.depth / 2 + gap];
  const corners: [number, number][] = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
  // Pfosten rundum, höchstens 1,5 Einheiten auseinander
  const posts: [number, number][] = [];
  corners.forEach(([x, z], i) => {
    const [nx, nz] = corners[(i + 1) % 4]!;
    const n = Math.max(1, Math.round(Math.hypot(nx - x, nz - z) / 1.5));
    for (let k = 0; k < n; k++) posts.push([s.x + x + ((nx - x) * k) / n, s.z + z + ((nz - z) * k) / n]);
  });
  for (let level = 0; level < levels; level++) {
    const y = s.from + level * step;
    const start = 0.07 + 0.55 * ((y - 0.2) / 5);
    const leaves = 0.93 - level * 0.05 - (s.from > 1 ? 0.06 : 0);
    m.set({ a: [quantize(start), quantize(start) + 0.07, y, 0], b: [leaves, leaves + 0.03] });
    posts.forEach(([x, z], i) => {
      const [nx, nz] = posts[(i + 1) % posts.length]!;
      const at = (px: number, dy: number, pz: number): P3 => [px, y + dy, pz];
      m.use(material, pole).rod(at(x, 0, z), at(x, step, z), bamboo ? 0.04 : 0.028, 4);
      m.rod(at(x, step, z), at(nx, step, nz), 0.02, 4).rod(at(x, step * 0.55, z), at(nx, step * 0.55, nz), 0.016, 4);
      if (bamboo || i % 3 === level % 3) m.use(material, brace).rod(at(x, 0, z), at(nx, step, nz), 0.016, 4);
      const length = Math.hypot(nx - x, nz - z);
      m.use('holz', '#a87c4a', 0.88 + ((i * 7) % 5) * 0.05)
        .box(length, 0.035, 0.26, { at: at((x + nx) / 2, step - 0.04, (z + nz) / 2), rot: [0, -Math.atan2(nz - z, nx - x), 0], bevel: 0 });
      if ((i * 5 + level) % (bamboo ? 3 : 7) === 0) {
        m.use('stoff', '#4d6a4a', 0.9).box(length * 0.9, step * 0.8, 0.02, { at: at((x + nx) / 2, 0.12, (z + nz) / 2), rot: [0, -Math.atan2(nz - z, nx - x), 0], bevel: 0 });
      }
    });
  }
}

/** Material vor dem Bau: Erdhaufen, Bretter, Stahl, Zementsäcke. */
function supplies(m: Mesh, half: number): void {
  m.set({ a: [0, 0.04, 0.1, 0], b: [0.82, 0.9] });
  m.use('erde', '#a5683f').lathe([[0.75, 0], [0.55, 0.22], [0.25, 0.42], [0, 0.48]], 12, { at: [half - 0.9, 0.18, half - 0.8] });
  m.set({ a: [0.02, 0.06, 0.2, 0], b: [0.68, 0.74] });
  for (let i = 0; i < 6; i++) m.use('holz', '#a87c4a', 0.85 + (i % 3) * 0.1).box(1.2, 0.06, 0.18, { at: [-half + 1.0, 0.2 + Math.floor(i / 2) * 0.065, half - 0.7 + (i % 2) * 0.2], rot: [0, 0.1 * (i % 3), 0], bevel: 0 });
  m.set({ b: [0.55, 0.62] });
  for (let i = 0; i < 3; i++) m.use('metall', '#8c4a36').rod([-half + 0.4 + i * 0.13, 0.27, half - 2.6], [-half + 0.4 + i * 0.13, 0.27, half - 1.3], 0.055, 6);
  for (let i = 0; i < 4; i++) m.use('stoff', '#b8b0a0').box(0.36, 0.13, 0.24, { at: [half - 2.1 + (i % 2) * 0.38, 0.2 + Math.floor(i / 2) * 0.13, half - 0.5], bevel: 0.05 });
}

/** Ergänzt ein Gebäude um Bauphasen und Baustelle. */
export function staged(source: ModelSource, type = source.name, look: Look = ''): ModelSource {
  const site: SiteDef = siteOf(type as BuildingType, look);
  const body = source.parts.find((p) => p.name === 'body')!.mesh;
  addPhases(body);
  const extra = new Mesh();
  for (const s of site.scaffolds) scaffold(extra, s, look === 'china' || look === 'grf');
  supplies(extra, Math.max(...body.v.filter((v) => v.p.y < 0.2).map((v) => v.p.x)));
  return {
    ...source,
    parts: [...source.parts, { name: 'site', mesh: extra }],
    surface: {
      ...source.surface,
      alone: [...(source.surface.alone ?? []), 'site'],
      density: { site: 0.25 },
      buildStart: (v) => v.a[0] ?? 0,
    },
  };
}

/** Teile für jede Baustelle: Trägerbündel am Kranhaken und Trümmer zerstörter Gebäude (für Kantenlänge 6). */
export function rubbleAndBeams(): ModelSource {
  const beams = new Mesh();
  for (const [x, y] of [[-0.2, 0], [0.2, 0], [0, 0.24]] as const) {
    beams.use('metall', '#8c4a36').box(0.2, 0.03, 2.4, { at: [x, y, 0], bevel: 0 }).box(0.2, 0.03, 2.4, { at: [x, y + 0.19, 0], bevel: 0 }).box(0.03, 0.18, 2.4, { at: [x, y + 0.02, 0], bevel: 0 });
  }
  beams.use('metall', '#25282b');
  for (const z of [-0.8, 0.8]) beams.rod([-0.3, 0.1, z], [0, 1.9, 0], 0.014, 4).rod([0.3, 0.1, z], [0, 1.9, 0], 0.014, 4);

  const rubble = new Mesh();
  let seed = 7;
  const rnd = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  rubble.use('erde', '#6f6455').lathe([[3, -0.1], [2.5, 0.14], [1.7, 0.38], [0.8, 0.52], [0, 0.56]], 20);
  for (let i = 0; i < 95; i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * 2.75;
    const s = 0.16 + rnd() ** 2 * 0.95 * (1 - r / 5);
    const y = 0.5 * (1 - (r / 3) ** 2) - s * 0.15;
    rubble.use('beton', ['#a39a87', '#8f8776', '#b1a894'][i % 3]!, 0.7 + rnd() * 0.35)
      .box(s * (0.8 + rnd()), s * (0.35 + rnd() * 0.4), s * (0.7 + rnd() * 0.7), { at: [Math.sin(a) * r, y, Math.cos(a) * r], rot: [mid(rnd) * 0.9, rnd() * 6.28, mid(rnd) * 0.9], top: [0.7 + rnd() * 0.3, 0.7 + rnd() * 0.3], bevel: s * 0.06 });
  }
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2;
    const r = rnd() * 2.2;
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
    const l = 0.7 + rnd() * 1.3;
    const lean = 0.35 + rnd() * 1.1;
    const b = rnd() * 6.28;
    rubble.use('metall', i % 3 ? '#5b4a3e' : '#3b3835').rod([x, 0.1, z], [x + Math.sin(b) * Math.sin(lean) * l, 0.2 + Math.cos(lean) * l, z + Math.cos(b) * Math.sin(lean) * l], i % 3 ? 0.022 : 0.06, i % 3 ? 4 : 5);
  }
  for (let i = 0; i < 7; i++) {
    const a = rnd() * Math.PI * 2;
    rubble.use('blech', '#6a665c', 0.8).box(1.1 + rnd() * 0.6, 0.035, 0.7 + rnd() * 0.5, { at: [Math.sin(a) * 1.7, 0.42, Math.cos(a) * 1.7], rot: [mid(rnd), rnd() * 6, mid(rnd)], bevel: 0 });
  }
  return {
    name: 'baustelle',
    parts: [{ name: 'traeger', mesh: beams }, { name: 'schutt', mesh: rubble }],
    surface: {
      resolution: 1024, style: 'gebaeude', dustHeight: 0.6, dustAmount: 0.6, reach: 0.7, alone: ['traeger'], density: { traeger: 0.4 }, noBottom: ['schutt'],
      soot: [{ part: 'schutt', at: [0.4, 0.5, 0.3], radius: 1.8, strength: 0.75 }, { part: 'schutt', at: [-1.4, 0.4, -1], radius: 1.1, strength: 0.6 }],
    },
  };
}

/** Bewegliche Kleinteile: Türflügel, dunkler Eingang, ein Meter Förderband, Erzbrocken. */
export function livingParts(): ModelSource {
  const [leaf, dark, belt, lump] = [new Mesh(), new Mesh(), new Mesh(), new Mesh()];
  leaf.use('lack', '#5a5f58').box(0.98, 0.98, 0.05, { at: [0.49, 0, 0], bevel: 0.02 });
  for (const y of [0.08, 0.52]) leaf.use('lack', '#474c46').box(0.78, 0.36, 0.02, { at: [0.49, y, 0.026], bevel: 0.01 }).box(0.78, 0.36, 0.02, { at: [0.49, y, -0.026], bevel: 0.01 });
  leaf.use('metall', '#a5a08c').box(0.05, 0.14, 0.05, { at: [0.88, 0.44, 0.035], bevel: 0.01 });
  dark.use('gummi', '#0a0a0a').box(0.98, 0.98, 0.02, { bevel: 0 });
  belt.use('metall', '#4b5154').box(0.09, 0.14, 1, { at: [0.26, -0.1, 0.5], bevel: 0.01 }).box(0.09, 0.14, 1, { at: [-0.26, -0.1, 0.5], bevel: 0.01 });
  belt.use('gummi', '#1c1b1a').box(0.44, 0.04, 1, { at: [0, 0, 0.5], bevel: 0 });
  for (let i = 0; i < 6; i++) belt.use('metall', '#6f7678').cylinder(0.045, 0.045, 0.5, 8, { at: [0.25, -0.05, 0.08 + i * 0.17], rot: [0, 0, Math.PI / 2] });
  lump.use('erde', '#7a4a32').lathe([[0, -0.5], [0.42, -0.34], [0.55, 0.02], [0.36, 0.38], [0, 0.5]], 6, { rot: [0.3, 0.2, 0.4] });
  return {
    name: 'leben', parts: [{ name: 'fluegel', mesh: leaf }, { name: 'dunkel', mesh: dark }, { name: 'band', mesh: belt }, { name: 'brocken', mesh: lump }],
    surface: { resolution: 256, style: 'gebaeude', dustHeight: 0.3, dustAmount: 0.4, reach: 0.3, alone: ['fluegel', 'dunkel', 'band', 'brocken'] },
  };
}

const mid = (rnd: () => number): number => rnd() - 0.5;
