/** Gabelstapler, die vor Lagern und Werkstätten Kisten hin und her fahren. Nur Darstellung. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FORKLIFT as F } from '../data/animation';
import { at } from '../core/facing';
import { CELL, heightAt } from '../map/terrain';
import type { Building, World } from '../sim/types';
import { InstanceBatch, pose } from './instances';
import { box, tinted } from './workshop';

interface Truck { along: number; way: 1 | -1; rest: number; angle: number; lift: number; loaded: boolean; seen: number }

function body(): THREE.BufferGeometry {
  const parts = [box(0.95, 0.5, 1.35, 0, 0.55, -0.1, '#d9a02a'), box(0.95, 0.42, 0.45, 0, 0.72, -0.62, '#2f3335'), box(0.5, 0.12, 0.5, 0, 0.86, 0, '#1f2324'), box(1, 0.06, 1, 0, 1.92, -0.05, '#33383a')];
  for (const x of [-0.44, 0.44]) {
    for (const z of [-0.5, 0.42]) parts.push(box(0.05, 1.05, 0.05, x, 1.4, z, '#33383a'), tinted(new THREE.CylinderGeometry(0.25, 0.25, 0.18, 12).rotateZ(Math.PI / 2).translate(x, 0.25, z), '#17191a'));
    parts.push(box(0.08, 1.9, 0.1, x * 0.62, 1.1, 0.7, '#4b5154'));
  }
  // Fahrer
  parts.push(box(0.4, 0.5, 0.26, 0, 1.18, -0.12, '#e0762c'), tinted(new THREE.SphereGeometry(0.15, 10, 8).translate(0, 1.57, -0.08), '#e8c23a'));
  return mergeGeometries(parts);
}
const fork = (): THREE.BufferGeometry => mergeGeometries([box(0.75, 0.3, 0.06, 0, 0.18, 0.78, '#4b5154'), box(0.1, 0.05, 0.85, -0.24, 0.04, 1.2, '#2b2f31'), box(0.1, 0.05, 0.85, 0.24, 0.04, 1.2, '#2b2f31')]);
const crate = (): THREE.BufferGeometry => mergeGeometries([box(0.85, 0.6, 0.75, 0, 0.42, 1.22, '#8a6a3f'), box(0.88, 0.07, 0.78, 0, 0.3, 1.22, '#6d5230'), box(0.88, 0.07, 0.78, 0, 0.58, 1.22, '#6d5230'), box(0.9, 0.09, 0.8, 0, 0.08, 1.22, '#5b4a30')]);

export class Forklifts {
  private readonly bodies: InstanceBatch;
  private readonly forks: InstanceBatch;
  private readonly crates: InstanceBatch;
  private readonly trucks = new Map<number, Truck>();
  private round = 0;

  constructor(scene: THREE.Scene) {
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15 });
    const batch = (g: THREE.BufferGeometry): InstanceBatch => new InstanceBatch(scene, g, paint, { castShadow: true, receiveShadow: true }, 4);
    [this.bodies, this.forks, this.crates] = [batch(body()), batch(fork()), batch(crate())];
  }

  draw(w: World, inView: (x: number, z: number) => boolean, distance: number, dt: number): void {
    this.round++;
    for (const b of [this.bodies, this.forks, this.crates]) b.begin();
    if (distance < F.closer) {
      let count = 0;
      for (const b of w.buildings) {
        if (count >= F.most) break;
        if (!b.done || b.dead || b.stun > 0 || !(F.at as readonly string[]).includes(b.type) || !inView(b.x, b.z)) continue;
        this.one(w, b, dt);
        count++;
      }
    }
    for (const b of [this.bodies, this.forks, this.crates]) b.end();
    if (this.round % 240 === 0) for (const [id, t] of this.trucks) if (this.round - t.seen > 240) this.trucks.delete(id);
  }

  private one(w: World, b: Building, dt: number): void {
    let t = this.trucks.get(b.id);
    if (!t) this.trucks.set(b.id, (t = { along: (b.id % 7) / 7, way: b.id % 2 ? 1 : -1, rest: 0, angle: 0, lift: 0, loaded: b.id % 2 === 0, seen: 0 }));
    t.seen = this.round;
    const half = (b.def.size * CELL) / 2;
    const reach = half * 0.8;
    const [x, z] = at(b, (t.along * 2 - 1) * reach, half + F.before);
    // Steht jemand im Weg, wartet er
    const blocked = w.units.some((u) => !u.dead && !u.flight && Math.abs(u.x - x) < F.wait && Math.abs(u.z - z) < F.wait);
    if (t.rest > 0) {
      t.rest -= dt;
      // An den Enden nimmt er die Kiste auf oder setzt sie ab
      const k = 1 - t.rest / F.rest;
      t.lift = Math.sin(Math.min(1, k * 1.6) * Math.PI) * 0.75;
      if (k > 0.45 && t.rest + dt > 0 && k - dt / F.rest <= 0.45) t.loaded = !t.loaded;
    } else if (!blocked) {
      t.along += (t.way * F.pace * dt) / (reach * 2);
      t.lift += (0.12 - t.lift) * Math.min(1, dt * 4);
      if (t.along >= 1 || t.along <= 0) {
        t.along = Math.min(1, Math.max(0, t.along));
        t.way = t.way === 1 ? -1 : 1;
        t.rest = F.rest;
      }
    }
    // Quer zum Gebäude: Richtung aus zwei Punkten der Strecke. Beim Rangieren dreht er weich um
    const [ex, ez] = at(b, (t.along * 2 - 1) * reach + t.way, half + F.before);
    const wanted = Math.atan2(ex - x, ez - z);
    const off = Math.atan2(Math.sin(wanted - t.angle), Math.cos(wanted - t.angle));
    t.angle += Math.min(Math.abs(off), dt * 1.7) * Math.sign(off);
    const y = heightAt(x, z) + 0.02;
    this.bodies.push(pose(x, y, z, 1, 1, 1, 0, t.angle));
    this.forks.push(pose(x, y + t.lift, z, 1, 1, 1, 0, t.angle));
    if (t.loaded) this.crates.push(pose(x, y + t.lift, z, 1, 1, 1, 0, t.angle));
  }
}
