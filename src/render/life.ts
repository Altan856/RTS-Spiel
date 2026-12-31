/** Leben in den Gebäuden: Kasernentür, Förderband der Raffinerie, Arbeiter. Reine Darstellung, die Spiellogik weiß nichts davon. */
import { scaleOf } from './site';
import * as THREE from 'three';
import type { Look } from '../data/construction';
import { BARRACKS_DOOR, BELT, BELT_MOTION, BUILDERS, DEFAULT_BELT, DEFAULT_DOOR, DOOR, JAIL_YARD, WALKS, WORKER } from '../data/life';
import { facingAngle } from '../core/facing';
import type { Building, World } from '../sim/types';
import { moveSoldier, newSoldierPose, type SoldierPose, SoldierRenderer } from './animated/soldiers';
import { InstanceBatch, pose as matrixOf } from './instances';
import { type ModelAssets } from './models/assets';
import { surfaceMaterial } from './surface';

const base = new THREE.Matrix4();
const grow = new THREE.Vector3();
const local = new THREE.Matrix4();
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

interface Worker {
  pose: SoldierPose;
  x: number;
  z: number;
  heading: number;
  /** Nummer des Ziels und Sekunden, die dort noch gearbeitet wird. */
  goal: number;
  rest: number;
  to?: [number, number];
}

export class BuildingLife {
  private readonly leaf: InstanceBatch;
  private readonly dark: InstanceBatch;
  private readonly frame: InstanceBatch;
  private readonly lump: InstanceBatch;
  private readonly people: SoldierRenderer;
  private readonly inmates: SoldierRenderer;
  private readonly yards = new WeakMap<Building, Worker[]>();
  private readonly doors = new WeakMap<Building, number>();
  private readonly crews = new WeakMap<Building, Worker[]>();

  constructor(scene: THREE.Scene, private readonly assets: ModelAssets) {
    const { leben } = assets.models;
    const material = surfaceMaterial(leben.maps);
    const batch = (part: string, room: number): InstanceBatch => new InstanceBatch(scene, leben.parts[part]!.geometry, material, { castShadow: part !== 'dunkel', receiveShadow: true }, room);
    this.leaf = batch('fluegel', 8);
    this.dark = batch('dunkel', 4);
    this.frame = batch('band', 4);
    const { vorrat } = assets.models;
    this.lump = new InstanceBatch(scene, vorrat.parts.kiste!.geometry, surfaceMaterial(vorrat.maps), { castShadow: true, receiveShadow: true }, 32);
    this.people = new SoldierRenderer(scene, assets.soldiers.arbeiter);
    this.inmates = new SoldierRenderer(scene, assets.soldiers.haeftling);
  }

  private all(): { begin(): void; end(): void }[] {
    return [this.leaf, this.dark, this.frame, this.lump, this.people, this.inmates];
  }

  begin(): void {
    for (const b of this.all()) b.begin();
  }

  end(): void {
    for (const b of this.all()) b.end();
  }

  draw(w: World, b: Building, look: Look, time: number, dt: number): void {
    const s = scaleOf(b);
    base.makeRotationY(facingAngle(b.facing)).scale(grow.setScalar(s)).setPosition(b.x, b.y + 0.02, b.z);
    if (b.done && b.type === 'kaserne') this.door(w, b, look, dt);
    if (b.done && b.type === 'raffinerie') this.belt(w, b, look, time);
    this.workers(b, dt);
    if (b.inmates?.length && b.done) this.inmatesOf(b, dt);
  }

  /** Beide Flügel schwingen auf, wenn ein Soldat fertig ist oder jemand auf der Schwelle steht. */
  private door(w: World, b: Building, look: Look, dt: number): void {
    const door = BARRACKS_DOOR[look] === undefined ? DEFAULT_DOOR : BARRACKS_DOOR[look];
    if (!door) return;
    const step = door.at[2] * scaleOf(b) + 0.8;
    const [sx, sz] = [b.x + Math.sin(facingAngle(b.facing)) * step, b.z + Math.cos(facingAngle(b.facing)) * step];
    const wanted = (b.queue.length > 0 && b.queueProgress > DOOR.opensAt) || w.units.some((u) => u.def.armor === 'infantry' && Math.abs(u.x - sx) < 1.7 && Math.abs(u.z - sz) < 1.7);
    const now = Math.min(1, Math.max(0, (this.doors.get(b) ?? 0) + (wanted ? dt / DOOR.opening : -dt / DOOR.closing)));
    this.doors.set(b, now);
    if (now <= 0) return;
    const [x, y, z] = door.at;
    this.dark.push(matrixOf(x, y, z, door.width, door.height, 1).premultiply(base));
    const angle = now * now * (3 - 2 * now) * DOOR.swing;
    for (const s of [-1, 1] as const) this.leaf.push(matrixOf(x + (s * door.width) / 2, y, z + 0.03, door.width / 2, door.height, 1, 0, s > 0 ? Math.PI + angle : -angle).premultiply(base));
  }

  /** Brocken laufen vom Trichter ins Haus, solange Erz da ist. */
  private belt(w: World, b: Building, look: Look, time: number): void {
    const belt = BELT[look] === undefined ? DEFAULT_BELT : BELT[look];
    if (!belt) return;
    const [ax, ay, az] = belt.from;
    const [dx, dy, dz] = [belt.to[0] - ax, belt.to[1] - ay, belt.to[2] - az];
    const length = Math.hypot(dx, dy, dz);
    const yaw = Math.atan2(dx, dz);
    const pitch = -Math.asin(dy / length);
    if (belt.frame) this.frame.push(local.makeRotationFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')).setPosition(ax, ay, az).multiply(matrixOf(0, 0, 0, 1, 1, length)).premultiply(base));
    const busy = b.stun <= 0 && w.units.some((u) => u.type === 'sammler' && u.team === b.team && (u.x - b.x) ** 2 + (u.z - b.z) ** 2 < 2000);
    if (!busy) return;
    const n = Math.floor(length / BELT_MOTION.spacing);
    for (let i = 0; i < n; i++) {
      const k = (i + ((time * BELT_MOTION.speed) / BELT_MOTION.spacing + b.id * 0.37) % 1) / n;
      const s = BELT_MOTION.lump * (0.75 + ((i * 7 + b.id) % 5) * 0.1);
      this.lump.push(matrixOf(ax + dx * k, ay + dy * k + 0.02, az + dz * k, s, s, s, 0, i % 3 ? 0.1 : 1.6).premultiply(base));
    }
  }

  /** Hofgang: Einige Häftlinge gehen im Hof auf und ab, bleiben stehen und kehren um. */
  private inmatesOf(b: Building, dt: number): void {
    const count = Math.min(JAIL_YARD.most, b.inmates?.length ?? 0);
    if (!count) return;
    const list = this.yards.get(b) ?? [];
    this.yards.set(b, list);
    const spot = (): [number, number] => [(Math.random() * 2 - 1) * JAIL_YARD.x, JAIL_YARD.z[0] + Math.random() * (JAIL_YARD.z[1] - JAIL_YARD.z[0])];
    while (list.length < count) {
      const [x, z] = list.length ? spot() : [0, JAIL_YARD.z[1]];
      list.push({ pose: newSoldierPose(x, z, b.id * 5 + list.length), x, z, heading: Math.PI, goal: 0, rest: Math.random() * 3, to: spot() });
    }
    list.length = count;
    const scale = scaleOf(b);
    const spin = facingAngle(b.facing);
    const [cos, sin] = [Math.cos(spin), Math.sin(spin)];
    for (const c of list) {
      const [gx, gz] = c.to!;
      const way = Math.hypot(gx - c.x, gz - c.z);
      if (c.rest > 0) c.rest -= dt;
      else if (way < 0.05) [c.rest, c.to] = [1 + Math.random() * 5, spot()];
      else {
        const step = Math.min(way, (JAIL_YARD.pace / scale) * dt);
        c.x += ((gx - c.x) / way) * step;
        c.z += ((gz - c.z) / way) * step;
        c.heading += wrap(Math.atan2(gx - c.x, gz - c.z) - c.heading) * Math.min(1, dt * 5);
      }
      const [x, z] = [c.x * scale, c.z * scale];
      moveSoldier(this.assets.soldiers.haeftling, c.pose, { x, z, heading: c.heading, turret: c.heading, speed: 0, engaged: false, doing: c.rest > 0 ? 'frei_stehen' : 'frei_gehen' }, dt);
      this.inmates.draw(b.team, { ...c.pose, x: b.x + x * cos + z * sin, z: b.z + z * cos - x * sin }, b.y + 0.2 * scale + 0.03, c.pose.heading + spin);
    }
  }

  private workers(b: Building, dt: number): void {
    const r = b.radius * 0.82;
    // Auf der Baustelle rund um den Rohbau, später auf festen Wegen
    const sites = b.done ? [] : Array.from({ length: BUILDERS }, (_, i): [number, number, number, number] => [[-r, r, r, -r * 0.2], [r, r * 0.6, -r * 0.3, r], [-r, -r * 0.2, -r * 0.9, r * 0.9]][i] as [number, number, number, number]);
    const walks = b.done ? (WALKS[b.type] ?? []).map((w) => w.map((v) => v * scaleOf(b)) as [number, number, number, number]) : sites;
    if (!walks.length || b.progress < 0.04) return;
    let crew = this.crews.get(b);
    if (!crew || crew.length !== walks.length) {
      crew = walks.map(([x, z], i) => ({ pose: newSoldierPose(x, z, b.id * 3 + i), x, z, heading: i * 2, goal: 1, rest: 1 + i * 1.7 }));
      this.crews.set(b, crew);
    }
    const model = this.assets.soldiers.arbeiter;
    crew.forEach((c, i) => {
      const walk = walks[i]!;
      const [gx, gz] = c.goal ? [walk[2], walk[3]] : [walk[0], walk[1]];
      const [dx, dz] = [gx - c.x, gz - c.z];
      const way = Math.hypot(dx, dz);
      const working = c.rest > 0;
      if (working) c.rest -= dt;
      else if (way < 0.06) {
        c.goal = 1 - c.goal;
        c.rest = WORKER.workSeconds * (0.7 + ((b.id + i) % 4) * 0.2);
      } else {
        const step = Math.min(way, WORKER.pace * dt);
        c.x += (dx / way) * step;
        c.z += (dz / way) * step;
      }
      // Bei der Arbeit schauen sie zum Gebäude
      const look = working ? Math.atan2(-c.x, -c.z) : Math.atan2(dx, dz);
      c.heading += wrap(look - c.heading) * Math.min(1, dt * WORKER.turn);
      moveSoldier(model, c.pose, { x: c.x, z: c.z, heading: c.heading, turret: c.heading, speed: working ? 0 : WORKER.pace, engaged: false, doing: working && (i + b.id) % 3 ? 'arbeiten' : undefined }, dt);
      const spin = facingAngle(b.facing);
      const [cos, sin] = [Math.cos(spin), Math.sin(spin)];
      const pose = { ...c.pose, x: b.x + c.x * cos + c.z * sin, z: b.z + c.z * cos - c.x * sin };
      this.people.draw(0, pose, b.y + (b.done ? 0.2 : 0.06), c.heading + spin);
    });
  }
}
