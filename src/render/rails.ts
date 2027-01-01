/** Raketen unter den Flügeln der Jäger: für jeden Schuss im Magazin eine. Sie verschwinden einzeln beim Abfeuern und hängen nach dem Nachladen wieder da. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RAILS } from '../data/animation';
import { InstanceBatch, pose } from './instances';
import { box, tinted } from './workshop';

export type Rail = readonly [x: number, y: number, z: number];

/** Plätze von außen nach innen, abwechselnd links und rechts. Hat das Modell weniger Aufhängungen, kommen dazwischen oder innen welche dazu. */
export function railsOf(hull: THREE.BufferGeometry): Rail[] {
  const [a, b] = [hull.getAttribute('_a'), hull.getAttribute('_b')];
  const found = new Map<string, Rail>();
  // Art 6 ist abwerfbare Last, siehe `tools/models/airframe.ts`. Nur die rechte Seite, links liegt sie gespiegelt
  if (a && b) for (let i = 0; i < a.count; i++) if (a.getX(i) > 5.5 && b.getX(i) > 0.2) found.set(a.getY(i).toFixed(3), [b.getX(i), b.getY(i), a.getZ(i)]);
  const pairs = [...found.values()].sort((p, q) => q[0] - p[0]).slice(0, RAILS.pairs);
  const mix = (p: Rail, q: Rail, k: number): Rail => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
  if (pairs.length < 2) pairs.splice(0, pairs.length, ...RAILS.standard);
  else if (pairs.length === 2) {
    const [outer, inner] = pairs as [Rail, Rail];
    if (outer[0] - inner[0] > RAILS.gap) pairs.splice(1, 0, mix(outer, inner, 0.5));
    else pairs.push([Math.max(RAILS.innermost, 2 * inner[0] - outer[0]), inner[1], 2 * inner[2] - outer[2]]);
  }
  return pairs.flatMap(([x, y, z]): Rail[] => [[-x, y, z], [x, y, z]]);
}

/** Lenkrakete mit Suchkopf, Farbring und zwei Flossenkreuzen, darüber die Schiene. */
function missile(): THREE.BufferGeometry {
  const { radius: r, length: l } = RAILS;
  const tube = (from: number, to: number, front: number, back: number, paint: string): THREE.BufferGeometry => tinted(new THREE.CylinderGeometry(front, back, from - to, 8).rotateX(Math.PI / 2).translate(0, 0, (from + to) / 2), paint);
  const fins = (z: number, span: number, deep: number): THREE.BufferGeometry[] => [Math.PI / 4, -Math.PI / 4].map((turn) => box(span, 0.02, deep, 0, 0, 0, '#c9c7bd').rotateZ(turn).translate(0, 0, z));
  return mergeGeometries([
    tube(l / 2, l / 2 - 0.2, 0.015, r * 0.9, '#2b3034'), tube(l / 2 - 0.2, -l / 2, r, r, '#eceae0'), tube(l / 2 - 0.42, l / 2 - 0.5, r * 1.04, r * 1.04, '#d8912c'), tube(-l / 2, -l / 2 - 0.03, r * 0.7, r * 0.7, '#2b2622'),
    ...fins(-l / 2 + 0.14, r * 5.2, 0.24), ...fins(l / 2 - 0.62, r * 4.2, 0.16), box(0.05, 0.09, l * 0.5, 0, r + 0.05, -0.05, '#7d858a'),
  ]);
}

const at = new THREE.Matrix4();
export class Rails {
  private readonly batch: InstanceBatch;
  constructor(scene: THREE.Scene) {
    this.batch = new InstanceBatch(scene, missile(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.15 }), { castShadow: true }, 48);
  }
  begin(): void {
    this.batch.begin();
  }
  end(): void {
    this.batch.end();
  }
  /** `left`: Raketen im Magazin. Die äußeren gehen zuerst weg. */
  add(places: readonly Rail[], left: number, x: number, y: number, z: number, pitch: number, heading: number, roll: number, scale: number): void {
    pose(x, y, z, scale, scale, scale, pitch, heading, roll, at);
    for (let i = places.length - left; i < places.length; i++) {
      const p = places[i];
      if (p) this.batch.push(pose(p[0], p[1], p[2], 1, 1, 1).premultiply(at));
    }
  }
}
