/** Betonfundament unter großen Plätzen: Der Platz liegt auf der höchsten Stelle des Geländes, das Fundament reicht ringsum bis zum Boden. */
import * as THREE from 'three';
import type { Look } from '../data/construction';
import { YARD_TONE, YARD_TONES } from '../data/yards';
import { CELL, heightAt } from '../map/terrain';
import type { Building, World } from '../sim/types';
import { isSeen } from '../sim/world';
import { withFog } from './fog';
import { InstanceBatch, pose } from './instances';

/** Kleinere Stufen verschwinden im Rand des Modells. */
const LEAST = 0.12;

export class Foundations {
  private readonly batches = new Map<Look, InstanceBatch>();
  /** Tiefster Punkt am Rand je Gebäude. Es bewegt sich nicht, also genügt einmal rechnen. */
  private readonly lowest = new WeakMap<Building, number>();

  constructor(private readonly scene: THREE.Scene) {}

  draw(w: World, looks: readonly Look[], inView: (x: number, z: number) => boolean): void {
    for (const batch of this.batches.values()) batch.begin();
    for (const b of w.buildings) {
      if (!b.def.flat || b.dead || b.progress < 0.03 || !inView(b.x, b.z) || !isSeen(w, b)) continue;
      const half = (b.def.size * CELL) / 2;
      let low = this.lowest.get(b);
      if (low === undefined) {
        low = b.y;
        for (let i = -6; i <= 6; i++) for (const s of [-1, 1]) low = Math.min(low, heightAt(b.x + (i / 6) * half, b.z + s * half), heightAt(b.x + s * half, b.z + (i / 6) * half));
        this.lowest.set(b, low);
      }
      const deep = b.y - low;
      if (deep < LEAST) continue;
      const look = looks[b.team]!;
      let batch = this.batches.get(look);
      if (!batch) {
        const material = withFog(new THREE.MeshStandardMaterial({ color: new THREE.Color(YARD_TONES[look] ?? YARD_TONE).multiplyScalar(0.62), roughness: 0.95 }));
        this.batches.set(look, (batch = new InstanceBatch(this.scene, new THREE.BoxGeometry(1, 1, 1).translate(0, -0.5, 0), material, { castShadow: true, receiveShadow: true }, 4)));
        batch.begin();
      }
      const wide = half * 2 - 0.5;
      batch.push(pose(b.x, b.y + 0.04, b.z, wide, deep + 0.4, wide));
    }
    for (const batch of this.batches.values()) batch.end();
  }
}
