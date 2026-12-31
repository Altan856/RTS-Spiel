/** Weiche dunkle Stellen dort, wo etwas auf dem Boden steht. Sie verbinden Fahrzeuge und Gebäude mit dem Gelände. */
import * as THREE from 'three';
import type { Building, Unit, World } from '../sim/types';
import { heightAt } from '../map/terrain';
import { isSeen } from '../sim/world';
import { InstanceBatch, pose } from './instances';

const SIZE = 64;

/** Rechteck mit weichem Rand. `core`: Anteil der dunklen Mitte. */
function blob(core: number): THREE.DataTexture {
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const [u, v] = [Math.abs((x + 0.5) / SIZE - 0.5) * 2, Math.abs((y + 0.5) / SIZE - 0.5) * 2];
    const d = Math.hypot(Math.max(0, u - core), Math.max(0, v - core)) / (1 - core);
    const a = Math.max(0, 1 - d);
    data.set([0, 0, 0, a * a * (3 - 2 * a) * 255], (y * SIZE + x) * 4);
  }
  const t = new THREE.DataTexture(data, SIZE, SIZE);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export class ContactShadows {
  private readonly units: InstanceBatch;
  private readonly buildings: InstanceBatch;

  constructor(scene: THREE.Scene) {
    const batch = (core: number, opacity: number): InstanceBatch => new InstanceBatch(
      scene, new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: blob(core), transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      { renderOrder: 0.9 }, 64,
    );
    this.units = batch(0.45, 0.6);
    this.buildings = batch(0.72, 0.5);
  }

  draw(w: World, alpha: number, inView: (x: number, z: number) => boolean, absent: (u: Unit) => boolean): void {
    this.units.begin();
    this.buildings.begin();
    for (const u of w.units) if (inView(u.x, u.z) && isSeen(w, u) && !absent(u)) this.unit(u, alpha);
    for (const b of [...w.buildings, ...w.houses]) if (inView(b.x, b.z) && isSeen(w, b)) this.building(b);
    this.units.end();
    this.buildings.end();
  }

  private unit(u: Unit, alpha: number): void {
    if (u.def.armor === 'air' && u.y > 2) return;
    const { width, length } = u.def.body;
    const x = u.prevX + (u.x - u.prevX) * alpha;
    const z = u.prevZ + (u.z - u.prevZ) * alpha;
    const spread = u.def.armor === 'infantry' ? 1.7 : 1.42;
    this.units.push(pose(x, heightAt(x, z) + 0.07, z, width * spread, 1, length * (spread - 0.1), 0, u.heading));
  }

  private building(b: Building): void {
    const s = b.def.size * 2 * 1.3 * Math.min(1, 0.6 + b.progress);
    this.buildings.push(pose(b.x, b.y + 0.06, b.z, s, 1, s));
  }
}
