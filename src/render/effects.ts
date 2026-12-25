/** Kurzlebige Effekte: Mündungsfeuer, Geschosse, Explosionen, Trümmer, Brandflecken, Rauch. */
import * as THREE from 'three';
import { lerp, TAU } from '../core/math';
import { AIRSTRIKE, FIELD_REPAIR } from '../data/powers';
import { heightAt } from '../map/terrain';
import { aimHeight } from '../sim/combat';
import type { Building, Entity, GameEvent, Unit, World } from '../sim/types';
import { isVisibleAt } from '../sim/world';
import { createInstances, HIDDEN, InstanceBatch, pose } from './instances';
import { Particles, type Rgba } from './particles';

const MAX_SCORCH = 90;
const rnd = Math.random;
/** Zufall zwischen -0,5 und 0,5. */
const mid = (): number => Math.random() - 0.5;
/** Trifft im Mittel `perSecond`-mal pro Sekunde zu. */
const chance = (perSecond: number, dt: number): boolean => Math.random() < perSecond * dt;

const DUST: Rgba = [0.85, 0.66, 0.46, 0.3];
const FLASH: Rgba = [1, 0.75, 0.3, 0.9];
const WHITE_SMOKE: Rgba = [0.9, 0.86, 0.8, 0.45];

interface Tracer {
  x: number; y: number; z: number;
  tx: number; ty: number; tz: number;
  life: number;
}

interface Debris {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number;
  angle: number;
}

interface DelayedBlast {
  x: number;
  z: number;
  size: number;
  delay: number;
}

export type ExplosionListener = (x: number, z: number, size: number, small: boolean) => void;

export class Effects {
  /** Stärke des Bildwackelns, das neue Explosionen auslösen. Wird vom Aufrufer abgeholt. */
  shake = 0;

  private readonly smoke: Particles;
  private readonly fire: Particles;
  private readonly tracerBatch: InstanceBatch;
  private readonly projectileBatch: InstanceBatch;
  private readonly debrisBatch: InstanceBatch;
  private readonly scorchMarks: THREE.InstancedMesh;
  private scorchIndex = 0;
  private readonly tracers: Tracer[] = [];
  private readonly debris: Debris[] = [];
  private readonly blasts: DelayedBlast[] = [];

  constructor(
    scene: THREE.Scene,
    private readonly look: { x: number; z: number },
    private readonly onExplosion: ExplosionListener,
  ) {
    this.smoke = new Particles(scene, 900, THREE.NormalBlending);
    this.fire = new Particles(scene, 900, THREE.AdditiveBlending);
    this.tracerBatch = new InstanceBatch(
      scene,
      new THREE.BoxGeometry(0.09, 0.09, 1),
      new THREE.MeshBasicMaterial({
        color: '#ffd27a', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false,
      }),
      {}, 160, 160,
    );
    this.projectileBatch = new InstanceBatch(
      scene,
      new THREE.BoxGeometry(0.24, 0.24, 0.9),
      new THREE.MeshBasicMaterial({ color: '#ffe2a6', toneMapped: false }),
      {}, 160, 160,
    );
    this.debrisBatch = new InstanceBatch(
      scene,
      new THREE.BoxGeometry(0.4, 0.3, 0.5),
      new THREE.MeshStandardMaterial({ color: '#3a332e' }),
      {}, 120, 120,
    );
    this.scorchMarks = createInstances(
      scene,
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: scorchTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3,
      }),
      MAX_SCORCH,
      { renderOrder: 1 },
    );
    this.clear();
  }

  clear(): void {
    this.smoke.clear();
    this.fire.clear();
    this.tracers.length = this.debris.length = this.blasts.length = 0;
    this.shake = 0;
    for (let i = 0; i < MAX_SCORCH; i++) this.scorchMarks.setMatrixAt(i, HIDDEN);
    this.scorchMarks.instanceMatrix.needsUpdate = true;
  }

  /* ---------- Ereignisse der Simulation ---------- */

  handle(w: World, e: GameEvent): void {
    switch (e.type) {
      case 'shot':
        if (isVisibleAt(w, e.shooter.x, e.shooter.z)) this.muzzleFlash(e);
        break;
      case 'impact':
        if (!isVisibleAt(w, e.x, e.z)) break;
        if (e.weapon === 'artillery') {
          this.explode(e.x, e.y, e.z, 1.35);
          this.scorch(e.x, e.z, 4);
        } else this.explode(e.x, e.y, e.z, 0.6, true);
        break;
      case 'bombHit':
        if (isVisibleAt(w, e.x, e.z)) this.blastAt(e.x, e.z, 2);
        break;
      case 'killed':
        if (isVisibleAt(w, e.entity.x, e.entity.z)) this.death(e.entity);
        break;
    }
  }

  private muzzleFlash(e: Extract<GameEvent, { type: 'shot' }>): void {
    const { x, y, z, target: t, shooter } = e;
    if (e.weapon === 'mg') {
      const ty = aimHeight(t);
      if (this.tracers.length < 160) this.tracers.push({ x, y, z, tx: t.x + mid(), ty, tz: t.z + mid(), life: 0.07 });
      this.fire.add(x, y, z, 0, 0, 0, 0.06, 1.1, 0.5, FLASH);
      if (rnd() < 0.4) this.smoke.add(t.x + mid(), ty * 0.5, t.z + mid(), 0, 1, 0, 0.4, 0.4, 1, [0.75, 0.6, 0.45, 0.4]);
      return;
    }
    const sin = Math.sin(shooter.turret);
    const cos = Math.cos(shooter.turret);
    for (let i = 0; i < 4; i++) {
      this.fire.add(x, y, z, sin * 6 * rnd(), rnd(), cos * 6 * rnd(), 0.12, 1.8, 0.6, [1, 0.7, 0.25, 0.9]);
      this.smoke.add(x, y, z, sin * 3 * rnd(), 1 + rnd(), cos * 3 * rnd(), 0.7, 0.7, 2, [0.8, 0.74, 0.66, 0.35]);
    }
  }

  private death(e: Entity): void {
    if (e.kind === 'building') {
      for (let i = 0; i < 7; i++) {
        this.blasts.push({
          x: e.x + mid() * e.radius * 1.6, z: e.z + mid() * e.radius * 1.6, size: 1.7 + rnd(), delay: i * 0.11,
        });
      }
      this.scorch(e.x, e.z, e.radius * 3);
    } else if (e.def.armor === 'infantry') {
      for (let i = 0; i < 4; i++) {
        this.smoke.add(e.x, 0.8, e.z, mid() * 2, 1, mid() * 2, 0.6, 0.6, 1.4, [0.6, 0.45, 0.35, 0.5]);
      }
    } else {
      this.explode(e.x, e.y + 0.8, e.z, 1.5);
      this.scorch(e.x, e.z, 5);
    }
  }

  private blastAt(x: number, z: number, size: number): void {
    this.explode(x, 0.8, z, size);
    this.scorch(x, z, size * 3);
  }

  private explode(x: number, y: number, z: number, s: number, small = false): void {
    this.onExplosion(x, z, s, small);
    const n = small ? 5 : 14;
    for (let i = 0; i < n; i++) {
      const a = rnd() * 7;
      const v = (2 + rnd() * 5) * s;
      this.fire.add(
        x, y, z, Math.cos(a) * v, rnd() * 4 * s, Math.sin(a) * v,
        0.25 + rnd() * 0.3, 1.6 * s, 2.8 * s, [1, 0.45 + rnd() * 0.35, 0.12, 0.85],
      );
    }
    this.fire.add(x, y, z, 0, 0, 0, 0.13, 7 * s, 4 * s, [1, 0.85, 0.55, 0.9]);
    for (let i = 0; i < n * 0.7; i++) {
      const a = rnd() * 7;
      const v = rnd() * 2.4 * s;
      this.smoke.add(
        x, y, z, Math.cos(a) * v, 1.6 + rnd() * 2 * s, Math.sin(a) * v,
        1 + rnd() * 1.3, 1.2 * s, 3.6 * s, [0.2, 0.17, 0.15, 0.6],
      );
    }
    if (small) return;
    for (let i = 0; i < 6 * s && this.debris.length < 120; i++) {
      this.debris.push({ x, y, z, vx: mid() * 12 * s, vy: 5 + rnd() * 7 * s, vz: mid() * 12 * s, life: 1.6, angle: rnd() * 7 });
    }
    this.shake += 0.18 * s * Math.max(0, 1 - Math.hypot(x - this.look.x, z - this.look.z) / 45);
  }

  private scorch(x: number, z: number, size: number): void {
    const i = this.scorchIndex++ % MAX_SCORCH;
    this.scorchMarks.setMatrixAt(i, pose(x, heightAt(x, z) + 0.07, z, size, 1, size, 0, rnd() * 7));
    this.scorchMarks.instanceMatrix.needsUpdate = true;
  }

  /* ---------- Dauereffekte, abgeleitet aus dem Spielzustand ---------- */

  /** `alpha`: Anteil zwischen letztem und aktuellem Simulationsschritt. */
  update(w: World, dt: number, alpha: number, pointScale: number): void {
    if (dt > 0) {
      for (const u of w.units) if (isVisibleAt(w, u.x, u.z)) this.unitTrail(w, u, dt);
      for (const b of w.buildings) if (isVisibleAt(w, b.x, b.z)) this.buildingSmoke(b, dt);
      this.repairSparks(w, dt);
      this.updateBlasts(dt);
    }
    this.drawTracers(dt);
    this.drawProjectiles(w, dt, alpha);
    this.drawDebris(dt);
    this.smoke.update(dt, pointScale);
    this.fire.update(dt, pointScale);
  }

  private unitTrail(w: World, u: Unit, dt: number): void {
    const { x, z } = u;
    if (u.fall > 0) {
      this.fire.add(x, u.y + 3, z, 0, 0, 0, 0.05, 3, 3, [0.9, 0.85, 0.7, 0.35]);
      return;
    }
    if (u.def.armor === 'vehicle' && u.speed > 2 && chance(9.6, dt)) {
      this.smoke.add(
        x - Math.sin(u.heading) * 1.8 + mid(), u.y + 0.3, z - Math.cos(u.heading) * 1.8 + mid(),
        0, 0.7, 0, 1, 0.7, 2.4, DUST,
      );
    }
    if (u.def.armor !== 'infantry' && u.hp < u.maxHp * 0.45 && chance(9, dt)) {
      this.smoke.add(x, u.y + 1.6, z, mid(), 2, mid(), 1.3, 0.6, 2.2, [0.16, 0.14, 0.13, 0.55]);
    }
    if (u.order === 'harvest' && u.oreIndex >= 0 && !u.unloading && u.speed === 0 && chance(6, dt)) {
      const o = w.ore[u.oreIndex]!;
      if (Math.hypot(o.x - x, o.z - z) < 2.8) {
        this.smoke.add(o.x, 0.8, o.z, mid(), 1.4, mid(), 0.7, 0.4, 1.4, [0.4, 0.75, 0.66, 0.5]);
      }
    }
  }

  private buildingSmoke(b: Building, dt: number): void {
    if (!b.done) {
      if (chance(24, dt)) {
        const a = rnd() * 7;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        this.smoke.add(b.x + c * b.radius, 0.4, b.z + s * b.radius, c, 1, s, 1, 1, 2.6, [0.86, 0.7, 0.5, 0.35]);
      }
      return;
    }
    if (b.type === 'kraftwerk' && chance(5, dt)) {
      const side = rnd() < 0.5 ? -1.35 : 1.35;
      this.smoke.add(b.x + side, b.y + 4.6, b.z - 1, 0.5, 1.7, 0, 2.6, 1, 3.4, [0.95, 0.93, 0.9, 0.26]);
    }
    if (b.type === 'raffinerie' && chance(4, dt)) {
      this.smoke.add(b.x - 3, b.y + 6, b.z - 2.8, 0.6, 1.6, 0, 2, 0.5, 2, [0.35, 0.32, 0.3, 0.4]);
    }
    if (b.hp < b.maxHp * 0.55 && chance(12, dt)) {
      const x = b.x + mid() * b.radius;
      const z = b.z + mid() * b.radius;
      this.smoke.add(x, 3, z, 0.3, 2.4, 0, 2, 1, 3.4, [0.15, 0.13, 0.12, 0.6]);
      if (b.hp < b.maxHp * 0.3) this.fire.add(x, 2.8, z, 0, 2, 0, 0.5, 1.6, 0.5, [1, 0.5, 0.12, 0.8]);
    }
  }

  wreckSmoke(x: number, z: number, dt: number): void {
    if (chance(10, dt)) this.smoke.add(x, 1.6, z, 0.3, 2, 0, 1.6, 0.7, 2.6, [0.13, 0.12, 0.11, 0.6]);
  }

  jetExhaust(x: number, y: number, z: number, dt: number): void {
    if (chance(36, dt)) this.fire.add(x, y, z, 0, 0, 0, 0.25, 1.2, 0.3, [1, 0.55, 0.2, 0.7]);
  }

  private repairSparks(w: World, dt: number): void {
    for (const f of w.repairFields) {
      if (!chance(30, dt)) continue;
      const a = rnd() * TAU;
      const r = rnd() * (FIELD_REPAIR.radius - 1);
      this.fire.add(f.x + Math.cos(a) * r, 0.3, f.z + Math.sin(a) * r, 0, 2.5, 0, 1, 0.5, 0.2, [0.4, 1, 0.6, 0.8]);
    }
  }

  private updateBlasts(dt: number): void {
    for (let i = this.blasts.length; i--; ) {
      const b = this.blasts[i]!;
      b.delay -= dt;
      if (b.delay > 0) continue;
      this.blasts.splice(i, 1);
      this.blastAt(b.x, b.z, b.size);
    }
  }

  private drawTracers(dt: number): void {
    this.tracerBatch.begin();
    for (let i = this.tracers.length; i--; ) {
      const t = this.tracers[i]!;
      t.life -= dt;
      if (t.life <= 0) {
        this.tracers.splice(i, 1);
        continue;
      }
      const dx = t.tx - t.x;
      const dy = t.ty - t.y;
      const dz = t.tz - t.z;
      const length = Math.hypot(dx, dy, dz) || 1;
      this.tracerBatch.push(
        pose(t.x + dx / 2, t.y + dy / 2, t.z + dz / 2, 1, 1, length * 0.8, -Math.asin(dy / length), Math.atan2(dx, dz)),
      );
    }
    this.tracerBatch.end();
  }

  private drawProjectiles(w: World, dt: number, alpha: number): void {
    this.projectileBatch.begin();
    for (const p of w.projectiles) {
      const x = lerp(p.prevX, p.x, alpha);
      const y = lerp(p.prevY, p.y, alpha);
      const z = lerp(p.prevZ, p.z, alpha);
      if (!isVisibleAt(w, x, z)) continue;
      const shell = p.kind === 'cannon' || p.kind === 'tower';
      this.projectileBatch.push(pose(x, y, z, 1, 1, shell ? 1.8 : 1, p.pitch, p.yaw));
      if (!shell && chance(45, dt)) this.smoke.add(x, y, z, 0, 0.3, 0, 0.7, 0.35, 1.1, WHITE_SMOKE);
    }
    this.projectileBatch.end();
  }

  private drawDebris(dt: number): void {
    this.debrisBatch.begin();
    for (let i = this.debris.length; i--; ) {
      const d = this.debris[i]!;
      d.life -= dt;
      if (d.life <= 0) {
        this.debris.splice(i, 1);
        continue;
      }
      d.vy -= 22 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      if (d.y < 0.2) {
        d.y = 0.2;
        d.vy *= -0.3;
        d.vx *= 0.6;
        d.vz *= 0.6;
      }
      this.debrisBatch.push(pose(d.x, d.y, d.z, 1, 1, 1, d.angle + d.life * 5, d.angle));
    }
    this.debrisBatch.end();
  }
}

/** Höhe, in der die Jets eines Luftschlags fliegen, und ihre Geschwindigkeit. */
export const JET = { height: 15, speed: 52, spacing: 6, leaderAhead: 5, count: AIRSTRIKE.jets };

function scorchTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 3, 32, 32, 31);
  g.addColorStop(0, 'rgba(20,12,8,.85)');
  g.addColorStop(0.5, 'rgba(30,18,12,.5)');
  g.addColorStop(1, 'rgba(30,18,12,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}
