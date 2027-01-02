/** Schützengräben: je Soldat eine Mulde mit Erdwall und ein Halbkreis aus Sandsäcken, der beim Graben hochwächst. Verlassene Gräben verschwinden langsam. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp } from '../core/math';
import { TRENCH } from '../data/fieldcraft';
import { heightAt } from '../map/terrain';
import type { Unit, World } from '../sim/types';
import { isVisibleAt } from '../sim/world';
import { InstanceBatch, pose } from './instances';
import { tinted } from './workshop';

const BAGS = ['#a8926a', '#9c865f', '#b39c74', '#92805c'];

/** Blick nach +z. Zwei Reihen Säcke versetzt übereinander, dahinter die dunkle Mulde, außen angeschüttete Erde. */
function dugout(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  let n = 0;
  const row = (count: number, radius: number, y: number, spread: number): void => {
    for (let i = 0; i < count; i++) {
      const a = (i / (count - 1) - 0.5) * spread;
      const bag = new THREE.CapsuleGeometry(0.17, 0.36, 2, 7).rotateZ(Math.PI / 2).scale(1, 0.82, 1.15);
      parts.push(tinted(bag.rotateY(a + ((n * 37) % 10 - 5) * 0.015).translate(Math.sin(a) * radius, y, Math.cos(a) * radius), BAGS[n++ % BAGS.length]!));
    }
  };
  row(6, 1.05, 0.13, 2.5);
  row(5, 1.03, 0.38, 2.0);
  row(4, 1.01, 0.62, 1.5);
  parts.push(tinted(new THREE.CircleGeometry(0.86, 14).rotateX(-Math.PI / 2).translate(0, 0.035, 0.05), '#3d2f20'));
  parts.push(tinted(new THREE.TorusGeometry(1.24, 0.2, 5, 14, Math.PI * 1.15).rotateX(Math.PI / 2).rotateY(Math.PI * 0.075).scale(1, 0.55, 1).translate(0, 0.02, 0.02), '#8f6f45'));
  return mergeGeometries(parts.map((p) => {
    p.deleteAttribute('uv');
    return p;
  }));
}

export class Trenches {
  private readonly batch: InstanceBatch;
  /** Verlassene Gräben: Stelle, Richtung und wann sie leer wurden. */
  private empty: { x: number; z: number; heading: number; height: number; at: number }[] = [];
  private readonly held = new Map<Unit, { x: number; z: number; heading: number; height: number }>();

  constructor(scene: THREE.Scene) {
    this.batch = new InstanceBatch(scene, dugout(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }), { castShadow: true, receiveShadow: true }, 48);
  }

  reset(): void {
    this.empty = [];
    this.held.clear();
  }

  draw(w: World, inView: (x: number, z: number) => boolean): void {
    this.batch.begin();
    const show = (x: number, z: number, heading: number, height: number): void => {
      if (height > 0.02 && inView(x, z) && isVisibleAt(w, x, z)) this.batch.push(pose(x, heightAt(x, z), z, 1, height, 1, 0, heading));
    };
    for (const u of w.units) {
      if (!u.dug || u.dead) continue;
      const height = Math.min(1, (w.time - u.dug.since) / TRENCH.seconds);
      const { x, z, heading } = u.dug;
      this.held.set(u, { x, z, heading, height });
      show(x, z, heading, height);
    }
    for (const [u, t] of this.held) {
      if (u.dug && !u.dead) continue;
      this.held.delete(u);
      this.empty.push({ ...t, at: w.time });
    }
    this.empty = this.empty.filter((t) => w.time - t.at < TRENCH.fade);
    for (const t of this.empty) show(t.x, t.z, t.heading, t.height * lerp(1, 0, (w.time - t.at) / TRENCH.fade));
    this.batch.end();
  }
}
