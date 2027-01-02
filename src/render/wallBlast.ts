/** Gesprengte Mauern: Betonbrocken, Bewehrungsstahl und Staub fliegen vom Einschlag weg, prallen auf und bleiben eine Weile liegen. Schwere Treffer schlagen vorher schon Stücke heraus. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WALL_BLAST as B } from '../data/animation';
import { heightAt } from '../map/terrain';
import type { Building, World } from '../sim/types';
import { isVisibleAt } from '../sim/world';
import { InstanceBatch, pose } from './instances';
import { box, tinted } from './workshop';

interface Chunk { shape: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; rz: number; sx: number; sy: number; sz: number; size: number; age: number; still: boolean }
type Dust = (x: number, y: number, z: number, dx: number, dz: number, strength: number) => void;

const mid = (): number => Math.random() - 0.5;

/** Kantiger Brocken: ein Würfel mit verschobenen Ecken. */
function rock(seed: number, color: string): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(1, 0.8, 0.9);
  const p = g.getAttribute('position');
  const jitter = (a: number, b: number, c: number): number => Math.sin(a * 12.9 + b * 78.2 + c * 37.7 + seed * 5.1) * 0.16;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    p.setXYZ(i, x + jitter(x, y, z), y + jitter(y, z, x), z + jitter(z, x, y));
  }
  g.computeVertexNormals();
  return tinted(g, color);
}

export class WallBlast {
  private readonly batches: InstanceBatch[];
  private chunks: Chunk[] = [];
  /** Leben jedes Mauerstücks im letzten Bild, daran erkennt man schwere Treffer. */
  private readonly hp = new WeakMap<Building, number>();

  constructor(scene: THREE.Scene, private readonly dust: Dust) {
    const concrete = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
    // Brocken mit herausragendem Bewehrungsstahl
    const bar = mergeGeometries([rock(3, '#948a77'), box(0.05, 0.05, 1.7, 0.2, 0.1, 0.1, '#6d4630'), box(0.05, 0.05, 1.5, -0.2, -0.05, 0.05, '#5f3d2a')].map((g) => {
      g.deleteAttribute('uv');
      return g;
    }));
    this.batches = [rock(1, '#a0957f'), rock(2, '#867b69'), bar].map((g) => new InstanceBatch(scene, g, concrete, { castShadow: true, receiveShadow: true }, 32));
  }

  reset(): void {
    this.chunks = [];
  }

  /** `fromX`, `fromZ`: woher der Treffer kam. */
  blow(b: Building, fromX: number, fromZ: number): void {
    const d = Math.hypot(b.x - fromX, b.z - fromZ);
    const [dx, dz] = d > 0.5 ? [(b.x - fromX) / d, (b.z - fromZ) / d] : [mid() * 2, mid() * 2];
    for (let i = 0; i < B.pieces; i++) this.throwOne(b, dx, dz, B.size[0] + Math.random() * (B.size[1] - B.size[0]), 1);
    this.dust(b.x, b.y, b.z, dx, dz, 1);
  }

  private throwOne(b: Building, dx: number, dz: number, size: number, force: number): void {
    if (this.chunks.length >= B.most) this.chunks.shift();
    const up = Math.random();
    const push = (B.push[0] + Math.random() * (B.push[1] - B.push[0])) * force;
    this.chunks.push({
      shape: Math.floor(Math.random() * 3), x: b.x + mid() * 1.7, y: b.y + 0.4 + up * b.def.height, z: b.z + mid() * 1.7,
      // Oben fliegt es weiter als unten, ein paar Stücke spritzen zur Seite
      vx: dx * push * (0.5 + up) + mid() * B.aside, vy: (B.lift[0] + Math.random() * (B.lift[1] - B.lift[0])) * (0.5 + up * 0.7) * force, vz: dz * push * (0.5 + up) + mid() * B.aside,
      rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6, sx: mid() * 13, sy: mid() * 9, sz: mid() * 13, size, age: 0, still: false,
    });
  }

  draw(w: World, dt: number, inView: (x: number, z: number) => boolean): void {
    for (const b of w.buildings) {
      if (b.type !== 'mauer' || b.dead) continue;
      const before = this.hp.get(b) ?? b.hp;
      this.hp.set(b, b.hp);
      if (dt <= 0 || before - b.hp < b.maxHp * B.chip || !isVisibleAt(w, b.x, b.z)) continue;
      // Auf beiden Seiten platzt Beton ab
      const [dx, dz] = [mid() * 2, mid() * 2];
      for (let i = 0; i < B.chips; i++) this.throwOne(b, i % 2 ? dx : -dx, i % 2 ? dz : -dz, B.size[0] * (0.5 + Math.random() * 0.5), 0.6);
      this.dust(b.x, b.y, b.z, dx, dz, 0.3);
    }
    for (const b of this.batches) b.begin();
    for (const c of this.chunks) {
      c.age += dt;
      if (!c.still && dt > 0) {
        c.vy -= B.gravity * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.z += c.vz * dt;
        c.rx += c.sx * dt;
        c.ry += c.sy * dt;
        c.rz += c.sz * dt;
        const floor = heightAt(c.x, c.z) + c.size * 0.32;
        if (c.y < floor) {
          c.y = floor;
          if (Math.abs(c.vy) < 2.2) c.still = true;
          else {
            c.vy = -c.vy * B.bounce;
            c.vx *= 0.5;
            c.vz *= 0.5;
            c.sx *= 0.45;
            c.sz *= 0.45;
          }
        }
      }
      if (!inView(c.x, c.z) || !isVisibleAt(w, c.x, c.z)) continue;
      const sink = Math.max(0, c.age - B.lie) * 0.35;
      this.batches[c.shape]!.push(pose(c.x, c.y - sink, c.z, c.size, c.size, c.size, c.rx, c.ry, c.rz));
    }
    for (const b of this.batches) b.end();
    this.chunks = this.chunks.filter((c) => c.age < B.lie + 2.5);
  }
}
