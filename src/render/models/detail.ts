/**
 * Fünf Detailstufen je Modell: voll aus der Nähe, vereinfacht aus Spielhöhe, grob von weit oben, dazu zwei für den Schattenwurf.
 * Alle teilen sich die Eckpunkte: Im Index liegen die Stufen hintereinander.
 */
import * as THREE from 'three';
import { type Flags, MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { DETAIL, SUN } from '../../data/light';

type Range = [start: number, count: number];
interface Ranges {
  full: Range;
  far: Range;
  tiny: Range;
  shadow: Range;
  tinyShadow: Range;
}

const view = { far: false, tiny: false };
/** `pixels`: Bildpunkte je Spieleinheit in der Bildmitte. */
export function setViewDistance(distance: number, pixels: number): void {
  view.far = distance > DETAIL.farFrom;
  view.tiny = view.far && pixels < DETAIL.tinyBelow;
}

export interface DetailOptions {
  /** Offene Ränder bleiben unverändert, damit Nachbarkacheln aneinander passen. */
  keepEdges?: boolean;
  /** Fester, geschlossener Boden: Nur Hänge, die von der Sonne weg zeigen, werfen Schatten. Alles andere entfällt dort. */
  ground?: boolean;
}

export async function addDetailLevels(geometry: THREE.BufferGeometry, { keepEdges = false, ground = false }: DetailOptions = {}): Promise<void> {
  await MeshoptSimplifier.ready;
  const { index } = geometry;
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = geometry.getAttribute('uv');
  const gear = geometry.getAttribute('_a') as THREE.BufferAttribute | undefined;
  if (!index) return;
  const n = position.count;
  const points = new Float32Array(n * 3);
  // Normalen und Texturlage zählen mit, damit sich nichts sichtbar verzieht
  const extra = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) {
    points.set([position.getX(i), position.getY(i), position.getZ(i)], i * 3);
    // Alle Kettenglieder liegen im Modell übereinander, erst der Shader verteilt sie. Zum Vereinfachen werden sie ausgerollt, sonst verkeilen sie sich.
    if (gear && gear.getX(i) > 1.5) points[i * 3 + 2]! += gear.getY(i) * DETAIL.unroll;
    if (normal) extra.set([normal.getX(i), normal.getY(i), normal.getZ(i)], i * 5);
    if (uv) extra.set([uv.getX(i), uv.getY(i)], i * 5 + 3);
  }
  const flags: Flags[] = keepEdges ? ['ErrorAbsolute', 'LockBorder'] : ['ErrorAbsolute', 'Prune', 'Permissive'];
  const all = Uint32Array.from(index.array);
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
  const joined = n > 65535 ? new Uint32Array(total) : new Uint16Array(total);
  const starts: Range[] = [];
  let at = 0;
  for (const l of levels) {
    joined.set(l, at);
    starts.push([at, l.length]);
    at += l.length;
  }
  geometry.setIndex(new THREE.BufferAttribute(joined, 1));
  geometry.setDrawRange(0, all.length);
  geometry.userData.ranges = { full: starts[0]!, far: starts[1]!, tiny: starts[2]!, shadow: starts[3]!, tinyShadow: starts[4] ?? starts[3]! } satisfies Ranges;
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

/** Hat das Modell in der Schattenstufe überhaupt etwas zu zeichnen? */
export const throwsShadow = (g: THREE.BufferGeometry): boolean => ((g.userData.ranges as Ranges | undefined)?.shadow[1] ?? 1) > 0;

/** Wählt vor jedem Zeichnen die passende Stufe. */
export function useDetailLevels(object: THREE.Object3D, source: THREE.BufferGeometry): void {
  const ranges = source.userData.ranges as Ranges | undefined;
  if (!ranges) return;
  object.onBeforeRender = (_r, _s, _c, geometry) => geometry.setDrawRange(...(view.tiny ? ranges.tiny : view.far ? ranges.far : ranges.full));
  object.onAfterRender = (_r, _s, _c, geometry) => geometry.setDrawRange(...ranges.full);
  object.onBeforeShadow = (_r, _o, _c, _s, geometry) => geometry.setDrawRange(...(view.tiny ? ranges.tinyShadow : ranges.shadow));
  object.onAfterShadow = (_r, _o, _c, _s, geometry) => geometry.setDrawRange(...ranges.full);
}
