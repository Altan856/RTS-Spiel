/**
 * Drei Detailstufen je Modell: voll aus der Nähe, vereinfacht aus Spielhöhe, grob für den Schattenwurf.
 * Alle teilen sich die Eckpunkte: Im Index liegen die Stufen hintereinander.
 */
import * as THREE from 'three';
import { type Flags, MeshoptSimplifier } from 'meshoptimizer/simplifier';

/** Anteil der Dreiecke und erlaubte Abweichung in Spieleinheiten. */
const FAR = { share: 0.3, tolerance: 0.045 };
const SHADOW = { share: 0.25, tolerance: 0.05 };
/** Ab dieser Kameraentfernung reicht die vereinfachte Stufe. */
const FAR_FROM = 48;

interface Ranges {
  full: [number, number];
  far: [number, number];
  shadow: [number, number];
}

const view = { far: false };
export function setViewDistance(distance: number): void {
  view.far = distance > FAR_FROM;
}

/** `keepEdges`: offene Ränder bleiben unverändert, damit Nachbarkacheln aneinander passen. */
export async function addDetailLevels(geometry: THREE.BufferGeometry, keepEdges = false): Promise<void> {
  await MeshoptSimplifier.ready;
  const { index } = geometry;
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = geometry.getAttribute('uv');
  if (!index) return;
  const n = position.count;
  const points = new Float32Array(n * 3);
  // Normalen und Texturlage zählen mit, damit sich nichts sichtbar verzieht
  const extra = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) {
    points.set([position.getX(i), position.getY(i), position.getZ(i)], i * 3);
    if (normal) extra.set([normal.getX(i), normal.getY(i), normal.getZ(i)], i * 5);
    if (uv) extra.set([uv.getX(i), uv.getY(i)], i * 5 + 3);
  }
  const flags: Flags[] = keepEdges ? ['ErrorAbsolute', 'LockBorder'] : ['ErrorAbsolute', 'Prune', 'Permissive'];
  const all = Uint32Array.from(index.array);
  const target = (share: number): number => Math.floor((all.length * share) / 3) * 3;
  const [far] = MeshoptSimplifier.simplifyWithAttributes(all, points, 3, extra, 5, [0.12, 0.12, 0.12, 1.2, 1.2], null, target(FAR.share), FAR.tolerance, flags);
  const [low] = MeshoptSimplifier.simplify(all, points, 3, target(SHADOW.share), SHADOW.tolerance, flags);
  const joined = n > 65535 ? new Uint32Array(all.length + far.length + low.length) : new Uint16Array(all.length + far.length + low.length);
  joined.set(all);
  joined.set(far, all.length);
  joined.set(low, all.length + far.length);
  geometry.setIndex(new THREE.BufferAttribute(joined, 1));
  geometry.setDrawRange(0, all.length);
  geometry.userData.ranges = { full: [0, all.length], far: [all.length, far.length], shadow: [all.length + far.length, low.length] } satisfies Ranges;
}

/** Wählt vor jedem Zeichnen die passende Stufe. */
export function useDetailLevels(object: THREE.Object3D, source: THREE.BufferGeometry): void {
  const ranges = source.userData.ranges as Ranges | undefined;
  if (!ranges) return;
  object.onBeforeRender = (_r, _s, _c, geometry) => geometry.setDrawRange(...(view.far ? ranges.far : ranges.full));
  object.onAfterRender = (_r, _s, _c, geometry) => geometry.setDrawRange(...ranges.full);
  object.onBeforeShadow = (_r, _o, _c, _s, geometry) => geometry.setDrawRange(...ranges.shadow);
  object.onAfterShadow = (_r, _o, _c, _s, geometry) => geometry.setDrawRange(...ranges.full);
}
