/** Leben in der Basis: Wachen gehen auf und ab, Soldaten machen Frühsport, Mechaniker schweißen an beschädigten Fahrzeugen, ein Tankwagen versorgt die Jets. Nur Darstellung. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { at, facingAngle } from '../core/facing';
import { BASE_LIFE as L } from '../data/baseLife';
import { CELL, cellAt, heightAt } from '../map/terrain';
import { slotPosition } from '../sim/jets';
import { isBlocked } from '../sim/pathing';
import type { Building, Team, Unit, World } from '../sim/types';
import { floorAt, isVisibleAt } from '../sim/world';
import { type ClipName, moveSoldier, newSoldierPose, type SoldierPose, SoldierRenderer } from './animated/soldiers';
import { InstanceBatch, pose } from './instances';
import type { ModelAssets } from './models/assets';
import type { SoldierModel } from './models/skeletonBake';
import { box, tinted } from './workshop';

interface Walker { pose: SoldierPose; along: number; way: 1 | -1; rest: number; seen: number }
interface Truck { x: number; z: number; angle: number; slot: number; rest: number; seen: number }
type People = (team: Team, type: 'schuetze' | 'offizier') => { renderer: SoldierRenderer; model: SoldierModel };
type Sparks = (x: number, y: number, z: number, dt: number) => void;

function tanker(): THREE.BufferGeometry {
  const parts = [
    box(1.3, 0.16, 4.3, 0, 0.62, -0.1, '#2f3432'), box(1.36, 1.1, 1.05, 0, 1.18, 1.62, '#6b7050'), box(1.2, 0.42, 0.06, 0, 1.44, 2.16, '#1d2a30'), box(1.4, 0.2, 0.2, 0, 0.62, 2.2, '#2f3432'),
    tinted(new THREE.CylinderGeometry(0.68, 0.68, 2.7, 14).rotateX(Math.PI / 2).translate(0, 1.36, -0.55), '#8d9272'), tinted(new THREE.CylinderGeometry(0.69, 0.69, 0.22, 14).rotateX(Math.PI / 2).translate(0, 1.36, -0.2), '#d9a31f'),
    box(0.36, 0.14, 0.36, 0, 2.08, -0.55, '#4b5154'), box(0.9, 0.5, 0.28, 0, 0.95, -2.02, '#b03a24'),
  ];
  for (const x of [-0.62, 0.62]) for (const z of [-1.5, -0.75, 1.5]) parts.push(tinted(new THREE.CylinderGeometry(0.38, 0.38, 0.28, 12).rotateZ(Math.PI / 2).translate(x, 0.38, z), '#17191a'));
  return mergeGeometries(parts);
}

export class BaseLife {
  private readonly workers: SoldierRenderer;
  private readonly trucks: InstanceBatch;
  private readonly hoses: InstanceBatch;
  private readonly walkers = new Map<string, Walker>();
  private readonly tankers = new Map<number, Truck>();
  private round = 0;
  private time = 0;

  constructor(scene: THREE.Scene, private readonly assets: ModelAssets, private readonly people: People, private readonly sparks: Sparks) {
    this.workers = new SoldierRenderer(scene, assets.soldiers.arbeiter);
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2 });
    this.trucks = new InstanceBatch(scene, tanker(), paint, { castShadow: true, receiveShadow: true }, 4);
    this.hoses = new InstanceBatch(scene, tinted(new THREE.CylinderGeometry(0.05, 0.05, 1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.5), '#1b1d1e'), paint, { castShadow: true }, 4);
  }

  /** Vor den Einheiten aufrufen: Wachen und Sportler benutzen dieselben Stapel wie echte Soldaten. */
  draw(w: World, inView: (x: number, z: number) => boolean, distance: number, dt: number): void {
    this.round++;
    this.time += dt;
    for (const b of [this.workers, this.trucks, this.hoses]) b.begin();
    if (distance < L.closer && !w.result) {
      let drills = 0;
      for (const b of w.buildings) {
        if (!b.done || b.dead || b.stun > 0 || b.alertUntil > w.time || !inView(b.x, b.z) || !isVisibleAt(w, b.x, b.z)) continue;
        if (L.guard.at.includes(b.type)) this.guards(w, b, dt);
        if (b.type === 'kaserne' && drills < L.drill.most) {
          drills++;
          this.drill(w, b, dt);
        }
        if (b.type === L.welder.at) this.weld(w, b, dt);
        if (b.type === 'flugfeld') this.fuel(w, b, dt);
      }
    }
    for (const b of [this.workers, this.trucks, this.hoses]) b.end();
    if (this.round % 300 === 0) for (const list of [this.walkers, this.tankers] as Map<string | number, { seen: number }>[]) for (const [k, v] of list) if (this.round - v.seen > 300) list.delete(k);
  }

  private walker(key: string, x: number, z: number): Walker {
    let m = this.walkers.get(key);
    if (!m) this.walkers.set(key, (m = { pose: newSoldierPose(x, z, key.length * 13 + this.walkers.size), along: Math.random(), way: 1, rest: 0, seen: 0 }));
    m.seen = this.round;
    return m;
  }

  /** Ist hier Platz? Echte Truppen gehen vor. */
  private free(w: World, x: number, z: number): boolean {
    return !isBlocked(w, cellAt(x, z)) && !w.units.some((u) => !u.dead && !u.flight && Math.abs(u.x - x) < 1.5 + u.radius && Math.abs(u.z - z) < 1.5 + u.radius);
  }

  /** Zwei Posten vor dem Tor, sie gehen versetzt auf und ab. */
  private guards(w: World, b: Building, dt: number): void {
    const half = (b.def.size * CELL) / 2;
    for (const side of [-1, 1] as const) {
      const m = this.walker(`wache${b.id}${side}`, b.x, b.z);
      const spot = (k: number): [number, number] => at(b, side * (L.guard.from + (L.guard.to - L.guard.from) * k), half + L.guard.before);
      const [x, z] = spot(m.along);
      if (!this.free(w, x, z)) continue;
      const turning = m.rest > 0;
      if (turning) {
        m.rest -= dt;
        if (m.rest <= 0) m.way = m.way === 1 ? -1 : 1;
      } else {
        m.along += (m.way * L.guard.pace * dt) / (L.guard.to - L.guard.from);
        if (m.along <= 0 || m.along >= 1) [m.along, m.rest] = [Math.min(1, Math.max(0, m.along)), L.guard.rest];
      }
      // An den Enden blickt er nach draußen
      const [nx, nz] = spot(m.along + m.way * 0.2);
      const heading = turning && m.rest > 0.5 ? facingAngle(b.facing) : Math.atan2(nx - x, nz - z);
      this.man(b.team, 'schuetze', m.pose, x, z, heading, turning ? 'sichern' : 'gehen', dt);
    }
  }

  private man(team: Team, type: 'schuetze' | 'offizier', p: SoldierPose, x: number, z: number, heading: number, doing: ClipName, dt: number, lift = 0): void {
    const { renderer, model } = this.people(team, type);
    moveSoldier(model, p, { x, z, heading, turret: heading, speed: 0, engaged: false, doing }, dt);
    renderer.draw(team, p, heightAt(x, z) + lift, p.heading);
  }

  /** Im Takt: Hampelmänner, dann Liegestütze, davor zählt der Ausbilder. */
  private drill(w: World, b: Building, dt: number): void {
    const D = L.drill;
    const half = (b.def.size * CELL) / 2;
    // Auf der Seite, auf der Platz ist
    const side = ([1, -1] as const).find((s) => this.free(w, ...at(b, s * (half + D.aside), 0)) && this.free(w, ...at(b, s * (half + D.aside + D.gap * 1.5), -D.gap)) && this.free(w, ...at(b, s * (half + D.aside), D.gap * 1.6)));
    if (!side) return;
    const phase = (this.time + b.id * 3.7) % (D.jacks + D.pushups);
    const down = phase > D.jacks;
    const face = facingAngle(b.facing);
    for (let r = 0; r < D.rows; r++) for (let c = 0; c < D.columns; c++) {
      const [x, z] = at(b, side * (half + D.aside + (c - 1) * D.gap), -r * D.gap - 0.4);
      const m = this.walker(`sport${b.id}-${r}${c}`, x, z);
      const press = down && phase - D.jacks > 1 ? Math.max(0, Math.sin(this.time * Math.PI * 2 * D.beat)) * 0.16 : 0;
      this.man(b.team, 'schuetze', m.pose, x, z, face, down ? 'liegen_feuern' : 'jubeln', dt, press);
    }
    const [x, z] = at(b, side * (half + D.aside), D.gap * 1.6);
    this.man(b.team, 'offizier', this.walker(`ausbilder${b.id}`, x, z).pose, x, z, face + Math.PI, 'zeichen', dt);
  }

  /** Mechaniker an beschädigten Fahrzeugen, die nahe der Fabrik stehen. */
  private weld(w: World, b: Building, dt: number): void {
    const list = w.units.filter((u) => u.team === b.team && !u.dead && u.def.armor === 'vehicle' && u.speed < 0.2 && !u.target && u.hp < u.maxHp * L.welder.below && Math.hypot(u.x - b.x, u.z - b.z) < L.welder.reach);
    for (const u of list.slice(0, L.welder.most)) {
      const side = u.id % 2 ? 1 : -1;
      const out = u.def.body.width / 2 + 0.55;
      const [x, z] = [u.x + Math.cos(u.heading) * out * side, u.z - Math.sin(u.heading) * out * side];
      const p = this.walker(`schweisser${u.id}`, x, z).pose;
      const heading = Math.atan2(u.x - x, u.z - z);
      moveSoldier(this.assets.soldiers.arbeiter, p, { x, z, heading, turret: heading, speed: 0, engaged: false, doing: 'arbeiten' }, dt);
      this.workers.draw(b.team, p, heightAt(x, z), p.heading);
      if (dt > 0 && Math.sin(this.time * 2.3 + u.id) > -0.3) this.sparks(x + (u.x - x) * 0.55, heightAt(x, z) + 0.95, z + (u.z - z) * 0.55, dt);
    }
  }

  /** Fährt der Reihe nach zu den abgestellten Jets, tankt sie auf und kehrt zurück. */
  private fuel(w: World, b: Building, dt: number): void {
    const T = L.tanker;
    const home = at(b, T.home[0], T.home[1]);
    let t = this.tankers.get(b.id);
    if (!t) this.tankers.set(b.id, (t = { x: home[0], z: home[1], angle: facingAngle(b.facing), slot: -1, rest: 2, seen: 0 }));
    t.seen = this.round;
    const parked = w.units.filter((u): u is Unit => u.flight?.base === b.id && !u.dead && u.flight.phase === 'parked').sort((p, q) => p.flight!.slot - q.flight!.slot);
    const jet = parked.find((u) => u.flight!.slot === t.slot);
    let goal = home;
    if (jet) {
      const [jx, jz] = slotPosition(b, t.slot);
      const d = Math.hypot(home[0] - jx, home[1] - jz) || 1;
      goal = [jx + ((home[0] - jx) / d) * T.aside, jz + ((home[1] - jz) / d) * T.aside];
    }
    const [dx, dz] = [goal[0] - t.x, goal[1] - t.z];
    const far = Math.hypot(dx, dz);
    if (far > 0.25) {
      const wanted = Math.atan2(dx, dz);
      const off = Math.atan2(Math.sin(wanted - t.angle), Math.cos(wanted - t.angle));
      t.angle += Math.min(Math.abs(off), T.turn * dt) * Math.sign(off);
      // In engen Kurven langsamer, und vor echten Fahrzeugen wartet er
      const way = Math.min(far, T.pace * dt * Math.max(0.15, 1 - Math.abs(off) * 0.8));
      const [nx, nz] = [t.x + Math.sin(t.angle) * way, t.z + Math.cos(t.angle) * way];
      if (!w.units.some((u) => !u.dead && (!u.flight || u.flight.phase !== 'parked') && Math.hypot(u.x - nx, u.z - nz) < 3.2 && u.y < 3)) {
        // Auf den letzten Metern genau auf den Punkt
        [t.x, t.z] = far < 1.5 ? [t.x + (dx / far) * way, t.z + (dz / far) * way] : [nx, nz];
      }
      t.rest = jet ? T.fuel : 3;
    } else {
      t.rest -= dt;
      if (t.rest <= 0) {
        const next = parked.find((u) => u.flight!.slot > t.slot) ?? (t.slot === -1 ? parked[0] : undefined);
        t.slot = next ? next.flight!.slot : -1;
        t.rest = 3;
      }
      if (jet) {
        // Schlauch zum Flugzeug und ein Tankwart
        const [hx, hz] = [jet.x - t.x, jet.z - t.z];
        const long = Math.hypot(hx, hz);
        this.hoses.push(pose(t.x, floorAt(b, t.x, t.z) + 0.9, t.z, 1, 1, long * 0.8, 0.08, Math.atan2(hx, hz)));
        const [x, z] = [t.x + (hx / long) * 1.5 + (hz / long) * 0.7, t.z + (hz / long) * 1.5 - (hx / long) * 0.7];
        const p = this.walker(`tankwart${b.id}`, x, z).pose;
        moveSoldier(this.assets.soldiers.arbeiter, p, { x, z, heading: Math.atan2(hx, hz), turret: 0, speed: 0, engaged: false, doing: 'arbeiten' }, dt);
        this.workers.draw(b.team, p, floorAt(b, x, z), p.heading);
      }
    }
    this.trucks.push(pose(t.x, floorAt(b, t.x, t.z) + 0.03, t.z, 1, 1, 1, 0, t.angle));
  }
}
