/**
 * Vereinfachte Dreiecke für den Schattenwurf. Im Schatten sieht man keine Schrauben,
 * deshalb reicht dort ein Bruchteil der Form. Beide Fassungen teilen sich die Eckpunkte:
 * Vorn im Index liegen alle Dreiecke, dahinter die vereinfachten.
 */
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';

/** Anteil der Dreiecke im Schatten und erlaubte Abweichung in Spieleinheiten. */
const SHARE = 0.25;
const TOLERANCE = 0.05;

export async function addShadowIndex(geometry: THREE.BufferGeometry): Promise<void> {
  await MeshoptSimplifier.ready;
  const { index } = geometry;
  const position = geometry.getAttribute('position');
  if (!index) return;
  const points = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) points.set([position.getX(i), position.getY(i), position.getZ(i)], i * 3);
  const all = Uint32Array.from(index.array);
  const target = Math.floor((all.length * SHARE) / 3) * 3;
  const [low] = MeshoptSimplifier.simplify(all, points, 3, target, TOLERANCE, ['ErrorAbsolute', 'Prune', 'Permissive']);
  const joined = position.count > 65535 ? new Uint32Array(all.length + low.length) : new Uint16Array(all.length + low.length);
  joined.set(all);
  joined.set(low, all.length);
  geometry.setIndex(new THREE.BufferAttribute(joined, 1));
  geometry.setDrawRange(0, all.length);
  geometry.userData.shadowRange = [all.length, low.length];
}

/** Lässt ein Objekt beim Schattenwurf nur die vereinfachten Dreiecke zeichnen. */
export function useShadowIndex(object: THREE.Object3D, source: THREE.BufferGeometry): void {
  const range = source.userData.shadowRange as [number, number] | undefined;
  if (!range) return;
  const { start, count } = source.drawRange;
  object.onBeforeShadow = (_r, _o, _c, _s, geometry) => geometry.setDrawRange(...range);
  object.onAfterShadow = (_r, _o, _c, _s, geometry) => geometry.setDrawRange(start, count);
}
