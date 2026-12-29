/**
 * Rechnet die Detailstufen eines Modells aus. Kennt weder Three.js noch die Seite, damit es in einem eigenen Thread laufen kann.
 */
import { type Flags, MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { DETAIL, SUN } from '../../data/light';

export type Range = [start: number, count: number];

export interface SimplifyJob {
  index: Uint32Array;
  points: Float32Array;
  /** Normale und Texturlage je Eckpunkt, zusammen fünf Werte. */
  extra: Float32Array;
  keepEdges: boolean;
  ground: boolean;
}

export interface SimplifyResult {
  /** Alle Stufen hintereinander. */
  index: Uint32Array | Uint16Array;
  ranges: Range[];
}

export async function simplify({ index: all, points, extra, keepEdges, ground }: SimplifyJob): Promise<SimplifyResult> {
  await MeshoptSimplifier.ready;
  const flags: Flags[] = keepEdges ? ['ErrorAbsolute', 'LockBorder'] : ['ErrorAbsolute', 'Prune', 'Permissive'];
  const target = (share: number): number => Math.floor((all.length * share) / 3) * 3;
  // Jede gröbere Stufe entsteht aus der vorigen, das geht viel schneller als jedes Mal vom vollen Modell aus
  const look = (from: Uint32Array, l: { share: number; tolerance: number }): Uint32Array =>
    MeshoptSimplifier.simplifyWithAttributes(from, points, 3, extra, 5, [0.12, 0.12, 0.12, 1.2, 1.2], null, target(l.share), l.tolerance, flags)[0];
  const shape = (from: Uint32Array, l: { share: number; tolerance: number }): Uint32Array =>
    MeshoptSimplifier.simplify(from, points, 3, target(l.share), l.tolerance, flags)[0];
  const far = look(all, DETAIL.far);
  const tiny = look(far, DETAIL.tiny);
  let shadow = shape(all, DETAIL.shadow);
  if (ground) shadow = facingAway(shadow, points);
  const tinyShadow = ground ? shadow : shape(shadow, DETAIL.tinyShadow);
  const levels = ground ? [all, far, tiny, shadow] : [all, far, tiny, shadow, tinyShadow];
  const total = levels.reduce((sum, l) => sum + l.length, 0);
  const index = points.length / 3 > 65535 ? new Uint32Array(total) : new Uint16Array(total);
  const ranges: Range[] = [];
  let at = 0;
  for (const l of levels) {
    index.set(l, at);
    ranges.push([at, l.length]);
    at += l.length;
  }
  return { index, ranges };
}

/** Dreiecke, deren Rückseite die Sonne sieht. Nur sie landen bei geschlossenem Boden im Schattenbild. */
function facingAway(index: Uint32Array, p: Float32Array): Uint32Array {
  const [sx, sy, sz] = SUN.from;
  const kept: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3];
    const [ux, uy, uz] = [p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!];
    const [vx, vy, vz] = [p[c]! - p[a]!, p[c + 1]! - p[a + 1]!, p[c + 2]! - p[a + 2]!];
    if ((uy * vz - uz * vy) * sx + (uz * vx - ux * vz) * sy + (ux * vy - uy * vx) * sz < 0) kept.push(index[i]!, index[i + 1]!, index[i + 2]!);
  }
  return Uint32Array.from(kept);
}
