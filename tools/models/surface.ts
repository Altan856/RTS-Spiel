/**
 * Backt die Oberfläche eines Modells in Texturen: Farbe, Relief, Rauheit, Metall und Verdeckung.
 * Jeder Bildpunkt kennt seine Stelle am Modell. So landen Staub unten, Kratzer an Kanten und Ruß am Auspuff.
 */
import * as THREE from 'three';
import { RayTree } from './rays.ts';
import * as watlas from 'watlas';
import type { Mesh, P3, Vertex } from './mesh.ts';
import { fbm, noise } from './noise.ts';
import { loadScans, type Sample, scan, type ScanName } from './scans.ts';

/** Farben eines Landes. */
export interface Livery {
  /** Tarnfarben: Grundton und zwei Flecken. */
  camo: [string, string, string];
  /** Anstrich von Gebäuden. */
  building: string;
}

/** Tarnmuster einer Uniform: Grundton und drei Fleckenfarben. */
export interface Camo {
  /** `wald`: große weiche Flecken, `fleck`: viele kleine, `pixel`: gerastert, `welle`: liegende Streifen, `punkt`: Tupfen, `glatt`: fast einfarbig. */
  pattern: 'wald' | 'fleck' | 'pixel' | 'welle' | 'punkt' | 'glatt';
  colors: [string, string, string, string];
}

/** Farbe der Uniform an einer Stelle. Die Muster sind gröber als in echt, sonst verschwimmen sie aus der Spielkamera. */
function uniformAt({ pattern, colors }: Camo, p: THREE.Vector3): THREE.Color {
  let { x, y, z } = p;
  if (pattern === 'pixel') [x, y, z] = [x, y, z].map((v) => Math.round(v / 0.026) * 0.026) as [number, number, number];
  const [fx, fy] = { wald: [6, 5], fleck: [11, 11], pixel: [8, 7], welle: [4, 10], punkt: [15, 15], glatt: [5, 5] }[pattern] as [number, number];
  const octaves = pattern === 'pixel' ? 4 : 2;
  const at = (k: number): number => fbm(x * fx + 13.1 * k, y * fy + 5.7 * k, z * fx + 9.2 * k, octaves);
  const blur = pattern === 'glatt' ? 0.2 : pattern === 'pixel' ? 0.001 : 0.015;
  const color = linear(colors[0]);
  const spot = (k: number, over: number): number => step(over - blur, over + blur, at(k));
  color.lerp(linear(colors[3]), spot(1, 0.09));
  color.lerp(linear(colors[2]), spot(2, 0.1));
  color.lerp(linear(colors[1]), spot(3, 0.1));
  return color;
}

/** Syndikat: graues Oliv. */
export const LIVERY: Livery = { camo: ['#5c5b4c', '#33342d', '#7b7560'], building: '#787a6c' };

/**
 * Statt der Teamfarbe wird Magenta gebacken. So eine Farbe kommt sonst nirgends vor,
 * deshalb kann der Shader sie im Spiel durch die gewählte Farbe ersetzen (`TEAM_PAINT` in `src/render/surface.ts`).
 */
const TEAM_KEY = new THREE.Color().setRGB(0.6, 0, 0.6);

export interface Soot {
  part: string;
  at: P3;
  radius: number;
  strength: number;
}

const tones = new Map<string, THREE.Color>();
const toneOf = (hex: string): THREE.Color => tones.get(hex) ?? (tones.set(hex, new THREE.Color(hex)), tones.get(hex)!);

/** Spur auf einer waagrechten Fläche, etwa Gummiabrieb oder eine ausgebesserte Platte. `soft`: Anteil der Breite, über den sie ausläuft. */
export interface Trace {
  part: string;
  y: number;
  from: [x: number, z: number];
  to: [x: number, z: number];
  width: number;
  color: string;
  strength: number;
  soft: number;
  /** Rechteckig statt mit runden, auslaufenden Enden. */
  square?: true;
}

/** Aufgemaltes Zeichen: Mitte, Blickrichtung der Fläche, Oben-Richtung und Größe. */
export interface Decal {
  part: string;
  at: P3;
  normal: P3;
  up: P3;
  size: [number, number];
  shape: 'streifen' | 'winkel' | 'raute' | 'zahl';
  /** Nur für `zahl`. */
  text?: string;
  color: 'team' | string;
}

/** Fuge: Ebene mit Normale und Abstand, begrenzt auf einen Quader. */
export interface Seam {
  part: string;
  normal: P3;
  offset: number;
  min: P3;
  max: P3;
  /** Breite und Dunkelheit im Vergleich zur üblichen Fuge. */
  width?: number;
  dark?: number;
}

export interface SurfaceSpec {
  resolution: number;
  /** Eigene Farben eines Landes, sonst die des Syndikats. */
  livery?: Livery;
  /** Uniform eines Soldaten, geht der Tarnung des Landes vor. */
  uniform?: Camo;
  /** `fahrzeug`: Tarnung und Kampfspuren, `mensch`: feine Tarnung, `gebaeude`: einfarbig mit Witterung. */
  style: 'fahrzeug' | 'mensch' | 'gebaeude';
  /** Bis zu dieser Höhe liegt Staub. */
  dustHeight: number;
  dustAmount?: number;
  soot?: Soot[];
  traces?: Trace[];
  decals?: Decal[];
  seams?: Seam[];
  /** Anteil der Texturschärfe für unwichtige Teile, 1 = voll. */
  density?: Record<string, number>;
  /** Reichweite der Eckenschatten. */
  reach?: number;
  /** Teile, die nicht gemeinsam im Raum stehen und sich nicht gegenseitig verschatten. */
  alone?: string[];
  /** Lage der Teile beim Backen. */
  place?: Record<string, P3>;
  /** Auch Flächen entfernen, die ganz in anderen Teilen stecken. Nicht bei Bauphasen. */
  cullInside?: boolean;
  /** Teile, deren Unterseite nie zu sehen ist. */
  noBottom?: string[];
  /** Wie verrostet, 0 = frisch lackiert, 1 = Schrott. */
  rust?: number;
  /** Gepflegter Lack: glatter, und Zeichen sind sauber aufgemalt. */
  clean?: boolean;
  /** Wie stark Farbe an Kanten abplatzt, 1 ist normal. */
  wear?: number;
  /** Bauabschnitt je Eckpunkt: Später gebaute Teile werfen auf frühere keinen Schatten. */
  buildStart?: (v: Vertex) => number;
}

export interface Baked {
  width: number;
  height: number;
  /** RGBA: Farbe (sRGB) und Verdeckung. */
  color: Uint8Array;
  /** RGBA: Relief x, Relief y, Rauheit, Metall. */
  surface: Uint8Array;
}

interface Tri {
  part: string;
  mesh: Mesh;
  v: [Vertex, Vertex, Vertex];
  uv: [number, number][];
  offset: THREE.Vector3;
}

const clamp = (v: number, lo = 0, hi = 1): number => (v < lo ? lo : v > hi ? hi : v);
const step = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const linear = (hex: string): THREE.Color => new THREE.Color(hex);

/** Weist jedem Dreieck einen Platz in der Textur zu. Ergebnis: Texturkoordinaten je Eckpunkt. */
async function unwrap(parts: [string, Mesh][], { resolution, density = {} }: SurfaceSpec): Promise<{ uv: Map<Mesh, Float32Array>; width: number; height: number; density: number }> {
  await watlas.Initialize();
  const own = parts.map(([, m]) => {
    const list: number[] = [];
    for (let i = 0; i < m.v.length; i += 3) if (!m.sameAs.has(i)) list.push(i, i + 1, i + 2);
    return list;
  });
  const atlas = new watlas.Atlas();
  parts.forEach(([name, m], p) => {
    const scale = density[name] ?? 1;
    const position = new Float32Array(own[p]!.flatMap((i) => m.v[i]!.p.toArray().map((x) => x * scale)));
    const normal = new Float32Array(own[p]!.flatMap((i) => m.v[i]!.n.toArray()));
    const n = own[p]!.length;
    atlas.addMesh({
      vertexPositionData: position, vertexPositionStride: 12, vertexNormalData: normal, vertexNormalStride: 12, vertexCount: n,
      indexData: Uint32Array.from({ length: n }, (_, i) => i), indexCount: n,
    });
  });
  atlas.computeCharts({ maxIterations: 2, normalDeviationWeight: 2.5, normalSeamWeight: 1.2, maxCost: 2.6 });
  // Auflösung suchen, bei der alles gerade noch in ein Quadrat passt
  // Die Kantenlänge wächst fast gleichmäßig mit der Dichte, deshalb reichen wenige Versuche
  let lo = 2;
  let hi = 800;
  let next = 24;
  /** Voriger Versuch: Ränder kosten festen Platz, zwei Punkte ergeben die Gerade dazu. */
  let last: [number, number] | null = null;
  for (let i = 0; i < 12 && hi / lo > 1.012; i++) {
    atlas.packCharts({ padding: resolution < 1024 ? 2 : 3, texelsPerUnit: next, bilinear: true, rotateCharts: true });
    const side = Math.max(atlas.width, atlas.height);
    if (atlas.atlasCount === 1 && side <= resolution) lo = next;
    else hi = next;
    const slope = last && last[0] !== next && last[1] !== side ? (side - last[1]) / (next - last[0]) : side / next;
    last = [next, side];
    const guess = next + (resolution - 1 - side) / slope;
    next = guess > lo * 1.004 && guess < hi * 0.996 ? guess : Math.sqrt(lo * Math.min(hi, lo * 4));
  }
  atlas.packCharts({ padding: resolution < 1024 ? 2 : 3, texelsPerUnit: lo, bilinear: true, rotateCharts: true });
  const uv = new Map<Mesh, Float32Array>();
  parts.forEach(([, m], p) => {
    const mesh = atlas.getMesh(p);
    const index = new Uint32Array(mesh.indexCount);
    mesh.getIndexArray(index);
    const out = new Float32Array(m.v.length * 2);
    index.forEach((vertex, k) => out.set(mesh.getVertex(vertex).uv, own[p]![k]! * 2));
    for (const [i, first] of m.sameAs) out.set([out[first * 2]!, out[first * 2 + 1]!], i * 2);
    uv.set(m, out);
  });
  console.log(`  Textur: ${lo.toFixed(0)} Bildpunkte je Einheit, ${atlas.chartCount} Flächen`);
  atlas.delete();
  return { uv, width: resolution, height: resolution, density: lo };
}

/** Kanten, an denen sich zwei Flächen nach außen treffen. Dort platzt Farbe ab. */
class EdgeFinder {
  private readonly cells = new Map<string, [THREE.Vector3, THREE.Vector3][]>();
  private static readonly SIZE = 0.12;

  constructor(tris: Tri[]) {
    const seen = new Map<string, { n: THREE.Vector3; c: THREE.Vector3; a: THREE.Vector3; b: THREE.Vector3 }>();
    const key = (p: THREE.Vector3): string => p.toArray().map((x) => x.toFixed(3)).join();
    for (const t of tris) {
      const p = t.v.map((v) => v.p.clone().add(t.offset));
      const n = new THREE.Vector3().crossVectors(p[1]!.clone().sub(p[0]!), p[2]!.clone().sub(p[0]!)).normalize();
      const c = p[0]!.clone().add(p[1]!).add(p[2]!).divideScalar(3);
      for (let i = 0; i < 3; i++) {
        const [a, b] = [p[i]!, p[(i + 1) % 3]!];
        const id = [key(a), key(b)].sort().join('|');
        const other = seen.get(id);
        if (!other) {
          seen.set(id, { n, c, a, b });
          continue;
        }
        if (other.n.dot(n) < 0.87 && other.n.dot(c.clone().sub(a)) < -1e-4) this.insert(a, b);
      }
    }
  }

  private insert(a: THREE.Vector3, b: THREE.Vector3): void {
    const size = EdgeFinder.SIZE;
    const steps = Math.ceil(a.distanceTo(b) / size) + 1;
    const done = new Set<string>();
    for (let i = 0; i <= steps; i++) {
      const p = a.clone().lerp(b, i / steps);
      const [x, y, z] = [Math.floor(p.x / size), Math.floor(p.y / size), Math.floor(p.z / size)];
      for (let k = 0; k < 27; k++) {
        const id = `${x + (k % 3) - 1},${y + (Math.floor(k / 3) % 3) - 1},${z + Math.floor(k / 9) - 1}`;
        if (done.has(id)) continue;
        done.add(id);
        const list = this.cells.get(id);
        if (list) list.push([a, b]);
        else this.cells.set(id, [[a, b]]);
      }
    }
  }

  distance(p: THREE.Vector3): number {
    const size = EdgeFinder.SIZE;
    const list = this.cells.get(`${Math.floor(p.x / size)},${Math.floor(p.y / size)},${Math.floor(p.z / size)}`);
    if (!list) return size;
    let best = size * size;
    for (const [a, b] of list) {
      const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];
      const [px, py, pz] = [p.x - a.x, p.y - a.y, p.z - a.z];
      const t = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz || 1));
      best = Math.min(best, (px - dx * t) ** 2 + (py - dy * t) ** 2 + (pz - dz * t) ** 2);
    }
    return Math.sqrt(best);
  }
}

const RAYS: THREE.Vector3[] = Array.from({ length: 28 }, (_, i) => {
  const r = Math.sqrt((i + 0.5) / 28);
  const a = i * 2.399963;
  return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(1 - r * r));
});

/** Verdeckung an einer Stelle: weit (Schatten in Ecken) und nah (Fugen, Schmutz). */
function occlusion(tree: RayTree, p: THREE.Vector3, n: THREE.Vector3, reach: number): { far: number; near: number } {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  const o = p.clone().addScaledVector(n, 0.008);
  const dir = new THREE.Vector3();
  let far = 0;
  let near = 0;
  for (const d of RAYS) {
    dir.copy(d).applyQuaternion(q);
    const distance = tree.cast(o.x, o.y, o.z, dir.x, dir.y, dir.z, reach);
    if (distance < 0) continue;
    far += 1 - distance / reach;
    if (distance < 0.14) near += 1 - distance / 0.14;
  }
  return { far: far / RAYS.length, near: near / RAYS.length };
}

interface Texel {
  /** Farbe, linear. */
  color: THREE.Color;
  rough: number;
  metal: number;
  /** Zusätzliche Verdeckung aus Fugen. */
  dark: number;
}

const DUST = linear('#8f6c43');
const SOOT = linear('#0d0c0b');
const RUST = linear('#5b3520');
const BARE = linear('#6f6f6b');
const PRIMER = linear('#5a4a3c');

const FONT: Record<string, string> = {
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001',
  5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111',
};

function decalMask(d: Decal, u: number, v: number): number {
  if (Math.abs(u) > 0.5 || Math.abs(v) > 0.5) return 0;
  if (d.shape === 'streifen') return 1;
  if (d.shape === 'raute') return Math.abs(u) + Math.abs(v) < 0.5 && Math.abs(u) + Math.abs(v) > 0.27 ? 1 : 0;
  if (d.shape === 'winkel') {
    const y = v + Math.abs(u) * 0.9;
    return y < 0.42 && y > 0.12 ? 1 : 0;
  }
  const text = d.text ?? '0';
  const x = (u + 0.5) * text.length;
  const glyph = FONT[text[Math.min(text.length - 1, Math.floor(x))]!]!;
  const gx = ((x % 1) - 0.1) / 0.8;
  if (gx < 0 || gx >= 1) return 0;
  return glyph[Math.floor((0.5 - v) * 4.999) * 3 + Math.floor(gx * 3)] === '1' ? 1 : 0;
}

/** Höhe des Reliefs an einer Stelle, in Einheiten. Die Ableitung ergibt die Normalen. */
function height(kind: Vertex['kind'], p: THREE.Vector3, n: THREE.Vector3): number {
  const { x, y, z } = p;
  switch (kind) {
    case 'lack':
      return fbm(x * 3, y * 3, z * 3, 2) * 0.008;
    case 'metall':
      return noise(x * 26, y * 26, z * 26) * 0.0018 + noise(x * 9, y * 9, z * 9) * 0.003;
    case 'gummi':
      return noise(x * 22, y * 22, z * 22) * 0.003;
    case 'beton':
      return fbm(x * 5, y * 5, z * 5, 4) * 0.012 + Math.max(0, noise(x * 17, y * 17, z * 17) - 0.45) * -0.03;
    case 'erde':
      return fbm(x * 6, y * 6, z * 6, 3) * 0.05;
    case 'holz': {
      const along = Math.abs(n.x) > 0.7 ? y * 40 + z * 3 : z * 40 + x * 3;
      return noise(along, x * 2, y * 2) * 0.004;
    }
    case 'blech': {
      // Trapezblech mit senkrechten Rippen, auf Dächern entlang x
      const across = Math.abs(n.y) > 0.6 ? x : Math.abs(n.x) > Math.abs(n.z) ? z : x;
      const wave = Math.sin(across * 26);
      return clamp(wave * 1.6, -1, 1) * 0.013 + noise(x * 4, y * 4, z * 4) * 0.004;
    }
    case 'stoff': {
      const [a, b] = Math.abs(n.y) > 0.6 ? [x, z] : Math.abs(n.x) > Math.abs(n.z) ? [z, y] : [x, y];
      const folds = fbm(x * 9, y * 5, z * 9, 3) * 0.02;
      return folds + (a + b) * 0;
    }
    case 'leder':
      return noise(x * 40, y * 40, z * 40) * 0.0016 + fbm(x * 10, y * 14, z * 10, 2) * 0.006;
    default:
      return 0;
  }
}

interface Point {
  part: string;
  p: THREE.Vector3;
  n: THREE.Vector3;
  v: Vertex;
  edge: number;
  far: number;
  near: number;
  /** Bildpunkte der Textur je Einheit. */
  density: number;
}

const building = (spec: SurfaceSpec): boolean => spec.style === 'gebaeude';

/** Aufnahme je Material: Name, Kantenlänge einer Kachel in Einheiten und Stärke. */
function materialScan(spec: SurfaceSpec, kind: Vertex['kind'], p: THREE.Vector3, n: THREE.Vector3, density: number): { s: Sample; color: number; relief: number } | null {
  const flat = Math.abs(n.y) > 0.75;
  const pick = (name: ScanName, tile: number, color: number, relief: number): { s: Sample; color: number; relief: number } => ({ s: scan(name, p, n, tile, density), color, relief });
  const house = building(spec);
  switch (kind) {
    case 'lack': return flat && !house ? pick('deck', 2.6, 0.75, 0.55) : pick('lack', house ? 3.6 : 2.7, 0.75, 0.7);
    case 'metall': return pick('stahl', 1.6, 0.75, 0.9);
    case 'blech': return pick('lack', 3.4, 0.6, 0.4);
    case 'beton': return flat ? pick('betonboden', 3.2, 0.9, 0.9) : pick('betonwand', 4.4, 0.95, 0.9);
    case 'stoff': return spec.style === 'mensch' ? pick('stoff', 0.35, 0.5, 0.7) : pick('jute', 0.7, 0.75, 1);
    case 'leder': return pick('leder', 0.6, 0.6, 0.8);
    case 'holz': return pick('holz', 1.8, 0.85, 1);
    case 'erde': return pick('erde', 2.4, 0.9, 1);
    case 'gummi': return pick('gummi', 1, 0.6, 0.8);
    default: return null;
  }
}

function shade(spec: SurfaceSpec, c: Point): Texel {
  const { p, n, v } = c;
  const { x, y, z } = p;
  const { kind } = v;
  const tone = 1 + fbm(x * 1.7, y * 1.7, z * 1.7, 3) * 0.1;
  const material = materialScan(spec, kind, p, n, c.density);
  const grain = 1 + noise(x * 31, y * 31, z * 31) * 0.05;
  const person = spec.style === 'mensch';

  const l = spec.livery ?? LIVERY;
  const base = ((): THREE.Color => {
    if (v.paint === 'T') return TEAM_KEY.clone();
    if (v.paint !== 'H' && v.paint !== 'D') return linear(v.paint);
    if (spec.style === 'gebaeude') return linear(l.building).multiplyScalar(v.paint === 'D' ? 0.42 : 1);
    if (spec.uniform) return uniformAt(spec.uniform, p).multiplyScalar(v.paint === 'D' ? 0.8 : 1);
    // Tarnung: weiche Flecken im Raum, beim Soldaten kleiner und mit harten Rändern
    const f = person ? 5.2 : 0.62;
    const a = fbm(x * f + 3.1, y * f * 0.8 + 1.7, z * f + 9.2, person ? 3 : 2);
    const b = fbm(x * f * 1.15 + 21.4, y * f + 8.8, z * f * 1.15 + 2.6, person ? 3 : 2);
    const blur = person ? 0.012 : 0.02;
    const color = linear(l.camo[0]);
    color.lerp(linear(l.camo[2]), step(0.1 - blur, 0.1 + blur, b));
    color.lerp(linear(l.camo[1]), step(0.06 - blur, 0.06 + blur, a));
    return color.multiplyScalar(v.paint === 'D' ? 0.72 : 1);
  })().multiplyScalar(v.shade * tone * grain);

  if (material) {
    const { s, color } = material;
    const k = (v2: number): number => 1 + (clamp(v2, 0.25, 2.4) - 1) * color;
    base.setRGB(base.r * k(s.r * 0.35 + s.light * 0.65), base.g * k(s.g * 0.35 + s.light * 0.65), base.b * k(s.b * 0.35 + s.light * 0.65));
  }

  let rough = (spec.clean ? 0.44 : 0.62) + noise(x * 6, y * 6, z * 6) * 0.06 + (material ? (1 - material.s.light) * 0.22 : 0);
  let metal = 0;
  let dark = 0;
  const all = (f: (color: THREE.Color) => void): void => f(base);

  // Aufgemalte Zeichen, bevor Abnutzung und Schmutz darüberkommen
  for (const d of spec.decals ?? []) {
    if (d.part !== c.part) continue;
    const normal = new THREE.Vector3(...d.normal).normalize();
    if (normal.dot(n) < 0.6) continue;
    const up = new THREE.Vector3(...d.up).addScaledVector(normal, -new THREE.Vector3(...d.up).dot(normal)).normalize();
    const right = new THREE.Vector3().crossVectors(up, normal);
    const r = p.clone().sub(new THREE.Vector3(...d.at));
    if (Math.abs(r.dot(normal)) > 0.2) continue;
    const mask = decalMask(d, r.dot(right) / d.size[0], r.dot(up) / d.size[1]) * (spec.clean ? 1 : step(-0.62, -0.42, noise(x * 13, y * 13, z * 13)));
    if (mask) base.lerp(d.color === 'team' ? TEAM_KEY : linear(d.color), mask * 0.92);
  }

  switch (kind) {
    case 'metall':
      metal = 0.82;
      rough = 0.46 + noise(x * 12, y * 12, z * 12) * 0.16;
      break;
    case 'gummi':
      rough = 0.9;
      break;
    case 'beton': {
      rough = 0.92;
      // Einzelne Risse in Bodenplatten
      if (n.y > 0.7) dark += clamp((0.55 - scan('risse', p, n, 7, c.density).light) * 1.6) * step(0.1, 0.4, noise(x * 0.35 + 9, 0, z * 0.35));
      all((color) => color.multiplyScalar(1 - step(0.1, 0.5, fbm(x * 0.8, y * 0.8 + 7, z * 0.8, 3)) * 0.22));
      break;
    }
    case 'glas':
      rough = 0.09;
      metal = 0.55;
      break;
    case 'stoff':
      rough = 0.96;
      break;
    case 'leder':
      rough = 0.7;
      break;
    case 'haut':
      rough = 0.66;
      break;
    case 'holz':
      rough = 0.85;
      all((color) => color.multiplyScalar(0.86 + 0.28 * Math.abs(noise(z * 22 + x * 2, x * 3, y * 9))));
      break;
    case 'blech':
      metal = 0.25;
      rough = 0.58 + noise(x * 5, y * 5, z * 5) * 0.1;
      break;
    case 'erde':
      rough = 1;
      break;
    case 'licht':
      // Das Leuchten kommt im Spiel dazu, die Farbe selbst bleibt satt
      all((color) => color.multiplyScalar(0.5));
      return { color: base, rough: 0.4, metal: 0, dark: 0 };
  }

  const painted = kind === 'lack' || kind === 'blech';
  if (painted) {
    // Sonne bleicht waagerechte Flächen aus
    all((color) => color.lerp(new THREE.Color(0.55, 0.52, 0.45), 0.09 * Math.max(0, n.y)));
    // Abgeplatzte Farbe: nah an Kanten fast sicher, auf der Fläche nur vereinzelt
    const chips = noise(x * 15, y * 15, z * 15) * 0.6 + noise(x * 41, y * 41, z * 41) * 0.4;
    const reach = spec.style === 'gebaeude' ? 0.018 : 0.034;
    // Nicht jede Kante gleich: grobes Rauschen legt fest, wo viel angestoßen wurde
    const exposed = noise(x * 1.6 + 13, y * 1.6, z * 1.6) * 0.5 - 0.12;
    const worn = step(-0.03, 0.1, chips * 0.8 + (1 - c.edge / reach) * 0.34 - 0.3 + exposed);
    const bare = (c.edge < reach ? worn : step(0.5, 0.56, chips)) * (spec.wear ?? 1);
    // Rund um blanke Stellen ist der Lack heller gerieben
    all((color) => color.lerp(new THREE.Color(0.42, 0.39, 0.33), step(0.07, 0.0, c.edge) * 0.13 * clamp(0.6 + exposed * 2)));
    if (bare > 0) {
      const steel = step(0.0, 0.3, chips + 0.1);
      all((color) => color.lerp(PRIMER.clone().lerp(BARE, steel * 0.8), bare * 0.85));
      metal = Math.max(metal, bare * steel * 0.85);
      rough += (0.42 - rough) * bare * steel;
    }
    // Feine lange Kratzer
    const scratch = step(0.02, 0.004, Math.abs(noise(x * 3 + y * 17, y * 3 + z * 11, z * 2 - x * 7))) * step(0.15, 0.4, noise(x * 1.9 + 40, y * 1.9, z * 1.9));
    all((color) => color.lerp(new THREE.Color(0.4, 0.38, 0.33), scratch * 0.3));
  }

  // Schmutz in Ecken und Fugen. Rost nach echten Aufnahmen: Flächen fressen sich von Ecken her ein, Fahnen laufen nach unten.
  const grime = clamp(c.near * 1.5 + c.far * 0.35);
  if (kind === 'metall' || painted) {
    // Verstaubte Fahrzeuge der GRF rosten, gepflegtes Gerät nur in den Winkeln
    const age = spec.rust ?? ((spec.dustAmount ?? 0) >= 1 && !building(spec) ? 0.42 : building(spec) ? 0.1 : 0.03);
    const patch = scan('rost', p, n, 2.2, c.density).saturation;
    const spread = clamp(age * 0.75 + grime * 0.36 + (c.edge < 0.03 ? 0.05 : 0) + fbm(x * 0.7 + 3, y * 0.7, z * 0.7, 2) * 0.35 * Math.max(0, 0.1 + age));
    const eaten = step(1.02 - spread, 1.14 - spread, patch) * (painted ? 0.9 : 0.75);
    const tint = scan('rostfarbe', p, n, 1.7, c.density);
    const rusty = RUST.clone().multiplyScalar(1.05);
    rusty.setRGB(rusty.r * tint.r, rusty.g * tint.g, rusty.b * tint.b);
    all((color) => color.lerp(rusty, eaten));
    let run = 0;
    if (painted && Math.abs(n.y) < 0.6) {
      const f = scan('rostfahne', p, n, 2.6, c.density, 1);
      run = clamp((f.r / Math.max(0.05, f.g) - 1.25) * 1.6) * Math.max(0, 0.12 + age);
      all((color) => color.lerp(rusty, run * 0.8));
    }
    metal *= 1 - eaten * 0.85;
    rough += (0.95 - rough) * clamp(eaten + run * 0.6);
  }
  all((color) => color.multiplyScalar(1 - grime * 0.42));

  // Laufspuren an senkrechten Flächen
  if (!person && Math.abs(n.y) < 0.5) {
    const side = Math.abs(n.x) > Math.abs(n.z) ? z : x;
    const streak = step(0.12, 0.5, noise(side * 9, y * 0.7, side * 2 + 5));
    all((color) => color.multiplyScalar(1 - streak * (kind === 'beton' ? 0.2 : 0.17)));
    rough += streak * 0.08;
  }

  // Staub: unten viel, auf waagerechten Flächen und in Winkeln ein Hauch
  const low = step(spec.dustHeight, spec.dustHeight * 0.25, y + noise(x * 2.3, y * 2.3, z * 2.3) * spec.dustHeight * 0.35);
  const settled = Math.max(0, n.y) * (0.1 + c.far * 0.7) * (0.7 + noise(x * 4, y * 4, z * 4));
  const dust = clamp((low * 0.72 + settled * 0.55 + (n.y < -0.5 ? 0.2 : 0)) * (spec.dustAmount ?? 1)) * (0.75 + 0.5 * noise(x * 11, y * 11, z * 11) * 0.8);
  if (dust > 0) {
    // Eingetrockneter Schlamm statt gleichmäßigem Schleier
    const mud = scan('erde', p, n, 1.9, c.density, 2);
    const crust = clamp(0.55 + (mud.light - 0.75) * 1.3, 0.25, 1);
    const tint = DUST.clone().multiplyScalar(0.7 + 0.3 * clamp(mud.light, 0.4, 1.8));
    all((color) => color.lerp(tint, clamp(dust) * crust * (kind === 'glas' ? 0.3 : 0.95)));
    rough += (0.97 - rough) * clamp(dust);
    metal *= 1 - clamp(dust) * 0.9;
  }

  if (spec.traces && n.y > 0.7) for (const s of spec.traces) {
    if (s.part !== c.part || Math.abs(y - s.y) > 0.03) continue;
    const reach = s.width / 2;
    if (z < Math.min(s.from[1], s.to[1]) - reach || z > Math.max(s.from[1], s.to[1]) + reach) continue;
    const [dx, dz] = [s.to[0] - s.from[0], s.to[1] - s.from[1]];
    const t = ((x - s.from[0]) * dx + (z - s.from[1]) * dz) / (dx * dx + dz * dz || 1);
    if (s.square && (t < 0 || t > 1)) continue;
    const k = clamp(t);
    const off = Math.hypot(x - s.from[0] - dx * k, z - s.from[1] - dz * k) / reach;
    if (off > 1.4) continue;
    const d = off + (s.square ? 0 : (noise(x * 9, 3, z * 1.6) - 0.5) * 0.7);
    // Reifenspuren setzen ein, werden kräftig und verlieren sich wieder
    const along = s.square ? 1 : Math.sin(clamp(0.06 + k * 0.88) * Math.PI) ** 0.5;
    const amount = step(1, 1 - Math.max(0.02, s.soft), d) * s.strength * along * (0.75 + 0.5 * noise(x * 6, 7, z * 6));
    const tone = toneOf(s.color);
    all((color) => color.lerp(tone, clamp(amount)));
    rough += (0.92 - rough) * clamp(amount) * 0.6;
  }

  for (const s of spec.soot ?? []) {
    if (s.part !== c.part) continue;
    const d = Math.hypot(x - s.at[0], y - s.at[1], z - s.at[2]) / s.radius;
    if (d > 1.2) continue;
    const amount = step(1, 0.1, d + noise(x * 7, y * 7, z * 7) * 0.25) * s.strength;
    all((color) => color.lerp(SOOT, amount));
    rough += (0.95 - rough) * amount;
    metal *= 1 - amount;
  }

  for (const s of spec.seams ?? []) {
    if (s.part !== c.part || x < s.min[0] || y < s.min[1] || z < s.min[2] || x > s.max[0] || y > s.max[1] || z > s.max[2]) continue;
    const d = Math.abs(x * s.normal[0] + y * s.normal[1] + z * s.normal[2] - s.offset);
    const w = s.width ?? 1;
    dark += step(0.018 * w, 0.007 * w, d) * (s.dark ?? 0.7);
  }
  return { color: base, rough: clamp(rough, 0.05, 1), metal: clamp(metal), dark: clamp(dark) };
}

const toSrgb = (c: number): number => 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * clamp(c) ** (1 / 2.4) - 0.055);

/**
 * Entfernt Dreiecke, die niemand sehen kann: Unterseiten und alles, was in anderen Teilen steckt.
 * Das spart Zeichenaufwand und lässt mehr Platz in der Textur für das Sichtbare.
 */
function cullHidden(parts: { name: string; mesh: Mesh }[], spec: SurfaceSpec): void {
  for (const { name, mesh } of parts) {
    const inside = spec.cullInside && !mesh.sameAs.size ? insideTest(mesh) : null;
    const keep: number[] = [];
    for (let i = 0; i < mesh.v.length; i += 3) {
      const tri = mesh.v.slice(i, i + 3);
      if (spec.noBottom?.includes(name) && tri.every((v) => v.n.y < -0.93)) continue;
      if (inside) {
        const c = tri.reduce((s, v) => s.add(v.p), new THREE.Vector3()).divideScalar(3);
        const n = tri[0]!.n;
        if ([c, ...tri.map((v) => v.p.clone().lerp(c, 0.12))].every((p) => inside(p.clone().addScaledVector(n, 0.004)))) continue;
      }
      keep.push(i, i + 1, i + 2);
    }
    if (keep.length === mesh.v.length) continue;
    const moved = new Map(keep.map((from, to) => [from, to]));
    const same = [...mesh.sameAs].flatMap(([i, f]) => (moved.has(i) && moved.has(f) ? [[moved.get(i)!, moved.get(f)!] as const] : []));
    mesh.v.splice(0, mesh.v.length, ...keep.map((i) => mesh.v[i]!));
    mesh.sameAs.clear();
    for (const [i, f] of same) mesh.sameAs.set(i, f);
  }
}

/** Liegt ein Punkt im Inneren eines Körpers? Dann treffen fast alle Strahlen zuerst eine Rückseite. */
function insideTest(mesh: Mesh): (p: THREE.Vector3) => boolean {
  const position = new Float32Array(mesh.v.flatMap((v) => v.p.toArray()));
  const tree = new RayTree(position);
  const directions = [[1, 0.21, 0.13], [-1, 0.17, -0.2], [0.12, 1, 0.23], [0.2, -0.14, 1], [-0.11, 0.24, -1], [0.7, 0.8, -0.6]].map((d) =>
    new THREE.Vector3(...d).normalize(),
  );
  return (p) => directions.every((d) => tree.cast(p.x, p.y, p.z, d.x, d.y, d.z) >= 0 && tree.facing > 0);
}

export async function bakeSurface(parts: { name: string; mesh: Mesh }[], spec: SurfaceSpec): Promise<{ baked: Baked; uv: Map<Mesh, Float32Array> }> {
  // Flugzeuge und Hubschrauber sind gepflegt, da rostet nichts.
  if (spec.rust === undefined && (spec.dustHeight < 0 || parts.some((q) => /rotor/i.test(q.name)))) spec = { ...spec, rust: -1 };
  const before = parts.reduce((n, p) => n + p.mesh.v.length / 3, 0);
  cullHidden(parts, spec);
  console.log(`  ${before - parts.reduce((n, p) => n + p.mesh.v.length / 3, 0)} von ${before} Dreiecken waren unsichtbar`);
  await loadScans();
  const { uv, width, height: rows, density } = await unwrap(parts.map((p) => [p.name, p.mesh]), spec);
  const place = (name: string): THREE.Vector3 => new THREE.Vector3(...(spec.place?.[name] ?? [0, 0, 0]));
  const tris: Tri[] = [];
  const everything: Tri[] = [];
  for (const { name, mesh } of parts) {
    const coords = uv.get(mesh)!;
    for (let i = 0; i < mesh.v.length; i += 3) {
      const tri: Tri = {
        part: name, mesh, offset: place(name), v: [mesh.v[i]!, mesh.v[i + 1]!, mesh.v[i + 2]!],
        uv: [0, 1, 2].map((k): [number, number] => [coords[(i + k) * 2]!, coords[(i + k) * 2 + 1]!]),
      };
      everything.push(tri);
      if (!mesh.sameAs.has(i)) tris.push(tri);
    }
  }
  const edges = new EdgeFinder(tris);

  // Je Gruppe ein Suchbaum: einzeln stehende Teile und Bauabschnitte
  const trees = new Map<string, RayTree>();
  const stages = [0.1, 0.28, 0.5, 0.55, 0.65, 99];
  const stageOf = (t: Tri): number => (spec.buildStart ? stages.findIndex((s) => spec.buildStart!(t.v[0]) <= s) : 0);
  const treeFor = (t: Tri): RayTree => {
    const alone = spec.alone?.includes(t.part) ? t.part : '';
    const stage = stageOf(t);
    const id = `${alone}/${stage}`;
    let tree = trees.get(id);
    if (!tree) {
      const list = everything.filter((o) => (alone ? o.part === alone : !spec.alone?.includes(o.part)) && stageOf(o) <= stage);
      const position = list.flatMap((o) => o.v.flatMap((v) => v.p.clone().add(o.offset).toArray()));
      tree = new RayTree(position);
      trees.set(id, tree);
    }
    return tree;
  };

  const size = width * rows;
  const color = new Uint8Array(size * 4);
  const surface = new Uint8Array(size * 4);
  const filled = new Uint8Array(size);
  const reach = spec.reach ?? 0.7;
  const cache = new Map<number, { far: number; near: number }>();

  for (const t of tris) {
    const [a, b, c] = t.uv as [[number, number], [number, number], [number, number]];
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(area) < 1e-9) continue;
    const [pa, pb, pc] = t.v.map((v) => v.p.clone().add(t.offset)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    // Richtungen, in denen die Texturkoordinaten am Modell wachsen
    const e1 = pb.clone().sub(pa);
    const e2 = pc.clone().sub(pa);
    const tangentRaw = e1.clone().multiplyScalar(c[1] - a[1]).addScaledVector(e2, -(b[1] - a[1])).multiplyScalar(1 / area);
    const bitangentRaw = e2.clone().multiplyScalar(b[0] - a[0]).addScaledVector(e1, -(c[0] - a[0])).multiplyScalar(1 / area);
    const [x0, x1] = [Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]) - 1)), Math.min(width - 1, Math.ceil(Math.max(a[0], b[0], c[0]) + 1))];
    const [y0, y1] = [Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]) - 1)), Math.min(rows - 1, Math.ceil(Math.max(a[1], b[1], c[1]) + 1))];
    const tree = treeFor(t);
    cache.clear();
    // Höhen über den drei Kanten in Bildpunkten: Damit lassen sich weit entfernte Punkte sofort überspringen
    const [ha, hb, hc] = [Math.hypot(c[0] - b[0], c[1] - b[1]), Math.hypot(c[0] - a[0], c[1] - a[1]), Math.hypot(b[0] - a[0], b[1] - a[1])].map((l) => Math.abs(area) / Math.max(l, 1e-6)) as [number, number, number];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        let wb = ((x + 0.5 - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y + 0.5 - a[1])) / area;
        let wc = ((b[0] - a[0]) * (y + 0.5 - a[1]) - (x + 0.5 - a[0]) * (b[1] - a[1])) / area;
        let wa = 1 - wb - wc;
        if (wa * ha < -1.4 || wb * hb < -1.4 || wc * hc < -1.4) continue;
        const inside = wa >= -1e-4 && wb >= -1e-4 && wc >= -1e-4;
        const i = y * width + x;
        if (!inside) {
          // Randpunkte großzügig mitfüllen, aber nie einen echten Treffer überschreiben
          if (filled[i]) continue;
          [wa, wb, wc] = [Math.max(0, wa), Math.max(0, wb), Math.max(0, wc)];
          const sum = wa + wb + wc;
          [wa, wb, wc] = [wa / sum, wb / sum, wc / sum];
          const [u, v] = [a[0] * wa + b[0] * wb + c[0] * wc, a[1] * wa + b[1] * wb + c[1] * wc];
          if ((u - x - 0.5) ** 2 + (v - y - 0.5) ** 2 > 1.6) continue;
        }
        const p = pa.clone().multiplyScalar(wa).addScaledVector(pb, wb).addScaledVector(pc, wc);
        const n = t.v[0].n.clone().multiplyScalar(wa).addScaledVector(t.v[1].n, wb).addScaledVector(t.v[2].n, wc).normalize();
        // Verdeckung nur an jedem vierten Punkt messen und dazwischen mitteln
        const G = 4;
        const [gx, gy] = [(x + 0.5) / G, (y + 0.5) / G];
        const sample = (cx: number, cy: number): { far: number; near: number } => {
          const id = cy * 65536 + cx;
          let s = cache.get(id);
          if (!s) {
            let sb = ((cx * G - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (cy * G - a[1])) / area;
            let sc = ((b[0] - a[0]) * (cy * G - a[1]) - (cx * G - a[0]) * (b[1] - a[1])) / area;
            let sa = Math.max(0, 1 - sb - sc);
            [sb, sc] = [Math.max(0, sb), Math.max(0, sc)];
            const sum = sa + sb + sc;
            [sa, sb, sc] = [sa / sum, sb / sum, sc / sum];
            const q = pa.clone().multiplyScalar(sa).addScaledVector(pb, sb).addScaledVector(pc, sc);
            s = occlusion(tree, q, n, reach);
            cache.set(id, s);
          }
          return s;
        };
        const [ix, iy] = [Math.floor(gx), Math.floor(gy)];
        const [fx, fy] = [gx - ix, gy - iy];
        const corners = [sample(ix, iy), sample(ix + 1, iy), sample(ix, iy + 1), sample(ix + 1, iy + 1)] as const;
        const weights = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];
        const far = corners.reduce((s, o, k) => s + o.far * weights[k]!, 0);
        const near = corners.reduce((s, o, k) => s + o.near * weights[k]!, 0);

        const texel = shade(spec, { part: t.part, p: p.clone(), n, v: t.v[0], edge: edges.distance(p), far, near, density });
        const ao = clamp((1 - far * 0.95) * (1 - texel.dark * 0.7));
        const q = texel.color.clone().multiplyScalar(1 - texel.dark * 0.75);
        color.set([toSrgb(q.r), toSrgb(q.g), toSrgb(q.b), Math.max(8, ao * 255)], i * 4);

        const { kind } = t.v[0];
        const h = 0.006;
        const at = (dx: number, dy: number, dz: number): number => height(kind, new THREE.Vector3(p.x + dx, p.y + dy, p.z + dz), n);
        const h0 = at(0, 0, 0);
        const gradient = new THREE.Vector3(at(h, 0, 0) - h0, at(0, h, 0) - h0, at(0, 0, h) - h0).divideScalar(h);
        const bent = n.clone().addScaledVector(gradient.addScaledVector(n, -gradient.dot(n)), -1.6);
        const material = materialScan(spec, kind, p, n, density);
        if (material) {
          const bump = new THREE.Vector3(...material.s.bump);
          bent.addScaledVector(bump.addScaledVector(n, -bump.dot(n)), material.relief);
        }
        bent.normalize();
        const T = tangentRaw.clone().addScaledVector(n, -tangentRaw.dot(n)).normalize();
        const B = bitangentRaw.clone().addScaledVector(n, -bitangentRaw.dot(n)).normalize();
        surface.set([127.5 + 127.5 * clamp(bent.dot(T), -1, 1), 127.5 + 127.5 * clamp(bent.dot(B), -1, 1), texel.rough * 255, texel.metal * 255], i * 4);
        filled[i] = inside ? 2 : 1;
      }
    }
  }
  for (const image of [color, surface]) spread(image, filled, width, rows);
  for (const coords of uv.values()) for (let i = 0; i < coords.length; i++) coords[i]! /= i % 2 ? rows : width;
  return { baked: { width, height: rows, color, surface }, uv };
}

/** Leere Stellen mit den Nachbarfarben füllen, damit beim Verkleinern keine Ränder entstehen. */
function spread(image: Uint8Array, filled: Uint8Array, width: number, rows: number): void {
  // `known` merkt sich, in welchem Durchgang ein Punkt gefüllt wurde: 1 = von Anfang an. Weiter geht es nur vom jeweils letzten Rand aus
  const known = Uint8Array.from(filled, (f) => (f ? 1 : 0));
  let rim: number[] = [];
  for (let i = 0; i < known.length; i++) if (known[i]) rim.push(i);
  for (let pass = 2; pass < 26 && rim.length; pass++) {
    const fresh: number[] = [];
    const visit = (i: number, x: number, y: number): void => {
      if (known[i]) return;
      let [r, g, b, a, count] = [0, 0, 0, 0, 0];
      const add = (o: number): void => {
        if (!known[o] || known[o]! >= pass) return;
        r += image[o * 4]!;
        g += image[o * 4 + 1]!;
        b += image[o * 4 + 2]!;
        a += image[o * 4 + 3]!;
        count++;
      };
      if (x + 1 < width) add(i + 1);
      if (x > 0) add(i - 1);
      if (y + 1 < rows) add(i + width);
      if (y > 0) add(i - width);
      if (!count) return;
      image[i * 4] = r / count;
      image[i * 4 + 1] = g / count;
      image[i * 4 + 2] = b / count;
      image[i * 4 + 3] = a / count;
      known[i] = pass;
      fresh.push(i);
    };
    for (const i of rim) {
      const [x, y] = [i % width, Math.floor(i / width)];
      if (x + 1 < width) visit(i + 1, x + 1, y);
      if (x > 0) visit(i - 1, x - 1, y);
      if (y + 1 < rows) visit(i + width, x, y + 1);
      if (y > 0) visit(i - width, x, y - 1);
    }
    rim = fresh;
  }
}
