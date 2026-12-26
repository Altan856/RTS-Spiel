/** Vogelschwärme, die über die Karte ziehen. Reine Kulisse. */
import * as THREE from 'three';
import { TAU } from '../core/math';
import { BIRDS as B } from '../data/life';
import { WORLD } from '../map/terrain';
import { withFog } from './fog';
import { InstanceBatch, pose } from './instances';

interface Flock { x: number; z: number; heading: number; turn: number; seed: number }

export class Birds {
  private readonly wings: InstanceBatch;
  private readonly flocks: Flock[];
  private time = 0;

  constructor(scene: THREE.Scene) {
    // Ein Flügel, der andere ist gespiegelt
    const wing = new THREE.BufferGeometry();
    wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.32, 0, 0, -0.3, 0.42, 0, 0.12, 0.42, 0, 0.12, 0, 0, -0.3, 0.44, 0, -0.14, 0.42, 0, 0.12, 0.44, 0, -0.14, 0.92, 0, -0.22], 3));
    wing.computeVertexNormals();
    this.wings = new InstanceBatch(scene, wing, withFog(new THREE.MeshStandardMaterial({ color: '#33312e', roughness: 1, side: THREE.DoubleSide })), { castShadow: true }, 64);
    this.flocks = Array.from({ length: B.flocks }, (_, i) => ({ x: Math.random() * WORLD, z: Math.random() * WORLD, heading: Math.random() * TAU, turn: 0, seed: i * 37 }));
  }

  draw(dt: number, inView: (x: number, z: number) => boolean): void {
    this.time += dt;
    this.wings.begin();
    for (const f of this.flocks) {
      f.turn += (Math.random() - 0.5) * dt * 1.2 - f.turn * dt * 0.6;
      // Am Rand kehren sie zur Mitte zurück
      const out = Math.max(-f.x, -f.z, f.x - WORLD, f.z - WORLD);
      const home = Math.atan2(WORLD / 2 - f.x, WORLD / 2 - f.z);
      f.heading += (f.turn + (out > 0 ? Math.sin(home - f.heading) * 0.6 : 0)) * dt;
      f.x += Math.sin(f.heading) * B.speed * dt;
      f.z += Math.cos(f.heading) * B.speed * dt;
      if (!inView(f.x, f.z)) continue;
      const [sin, cos] = [Math.sin(f.heading), Math.cos(f.heading)];
      for (let i = 0; i < B.size; i++) {
        // Lockerer Keil: jeder etwas versetzt und mit eigenem Flügelschlag
        const row = Math.ceil(i / 2);
        const side = (i % 2 ? 1 : -1) * row * (1.15 + 0.15 * Math.sin(this.time * 0.7 + i));
        const back = row * 1.05 + 0.3 * Math.sin(this.time * 0.5 + i * 2.1);
        const [x, z] = [f.x + cos * side - sin * back, f.z - sin * side - cos * back];
        const y = B.height + Math.sin(this.time * 0.9 + i * 1.3 + f.seed) * 0.35;
        // Einige Schläge, dann gleiten
        const glide = Math.sin(this.time * 0.8 + i * 0.6 + f.seed) > 0.35;
        const flap = glide ? 0.12 : Math.sin(this.time * B.flap + i * 1.9) * 0.62 + 0.1;
        this.wings.push(pose(x, y, z, 1, 1, 1, 0, f.heading, flap));
        this.wings.push(pose(x, y, z, -1, 1, 1, 0, f.heading, -flap));
      }
    }
    this.wings.end();
  }
}
