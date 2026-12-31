/** Kleinteile an Waffen: ausgeworfene Hülsen und die Deckel der Senkrechtstarter auf Schiffen. Nur Darstellung. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CASINGS as C, HATCH as H } from '../data/animation';
import { SEA_LEVEL } from '../data/map';
import { heightAt } from '../map/terrain';
import type { GameEvent, Unit } from '../sim/types';
import { InstanceBatch, pose } from './instances';
import { box, tinted } from './workshop';

interface Casing { x: number; y: number; z: number; vx: number; vy: number; vz: number; angle: number; spin: number; turn: number; size: number; age: number; floor: number; rests: boolean }
interface Lid { ship: Unit; side: number; ahead: number; up: number; age: number; hinge: number }
const rnd = Math.random;
const mid = (): number => rnd() - 0.5;

export class GunParts {
  private readonly shells: InstanceBatch;
  private readonly lids: InstanceBatch;
  private readonly holes: InstanceBatch;
  private readonly casings: Casing[] = [];
  private open: Lid[] = [];

  constructor(scene: THREE.Scene) {
    this.shells = new InstanceBatch(scene, new THREE.CylinderGeometry(0.5, 0.5, 2.6, 7).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#c99a3c', roughness: 0.35, metalness: 0.75 }), { castShadow: true }, C.most);
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.2 });
    // Scharnier an der Hinterkante, damit die Platte um sie herum aufschwingt
    this.lids = new InstanceBatch(scene, mergeGeometries([box(1, 0.09, 1, 0, 0.045, 0.5, '#8d9599'), box(0.7, 0.05, 0.7, 0, -0.01, 0.5, '#2f3436'), box(0.8, 0.12, 0.1, 0, 0.05, 0, '#3b4144')]), paint, { castShadow: true }, 12);
    this.holes = new InstanceBatch(scene, mergeGeometries([box(1.06, 0.03, 1.06, 0, 0.012, 0, '#0a0b0c'), tinted(new THREE.TorusGeometry(0.3, 0.05, 5, 12).rotateX(Math.PI / 2).translate(0, 0.03, 0), '#a5462e')]), paint, {}, 12);
  }

  begin(): void {
    for (const b of [this.shells, this.lids, this.holes]) b.begin();
  }

  end(): void {
    for (const b of [this.shells, this.lids, this.holes]) b.end();
  }

  shot(e: Extract<GameEvent, { type: 'shot' }>): void {
    const { shooter: s } = e;
    const ship = s.kind === 'unit' && s.def.armor === 'ship';
    const mount = ship && e.mount !== undefined ? s.def.mounts?.[e.mount] : undefined;
    // Startzellen haben kein drehbares Teil, die Rakete kommt senkrecht aus dem Deck
    if (ship && mount && !mount.part && mount.weapon.kind === 'sam') this.lift(s, e);
    const spec = C.kinds[e.weapon as keyof typeof C.kinds];
    if (!spec || ship || (s.kind === 'unit' && s.def.armor === 'air') || rnd() > spec.share) return;
    const [sin, cos] = [Math.sin(e.yaw), Math.cos(e.yaw)];
    // Schwere Hülsen fallen hinten aus dem Turm, leichte seitlich aus dem Verschluss
    const heavy = e.weapon === 'cannon';
    const foot = s.kind === 'unit' && s.def.armor === 'infantry';
    const back = heavy ? 0 : foot ? 0.55 : 1.3;
    const [x, z] = heavy ? [s.x - sin * 1.5 + cos * 0.5, s.z - cos * 1.5 - sin * 0.5] : [e.x - sin * back + cos * 0.15, e.z - cos * back - sin * 0.15];
    if (this.casings.length >= C.most) this.casings.shift();
    const out = heavy ? 1.4 : 2 + rnd() * 1.6;
    this.casings.push({
      x, y: heavy ? s.y + 2.1 : e.y, z, vx: cos * out - sin * (heavy ? 2.2 : 0.4) + mid(), vy: 1.6 + rnd() * 1.4, vz: -sin * out - cos * (heavy ? 2.2 : 0.4) + mid(),
      angle: rnd() * 6, spin: mid() * 26, turn: rnd() * 6, size: spec.size, age: 0, floor: heightAt(x, z) + spec.size * 0.5, rests: false,
    });
  }

  /** Eine Zelle geht auf: Loch im Deck, Deckel nach hinten geklappt. */
  private lift(s: Unit, e: { x: number; y: number; z: number }): void {
    const [sin, cos] = [Math.sin(s.heading), Math.cos(s.heading)];
    const [dx, dz] = [e.x - s.x, e.z - s.z];
    const cell = this.open.length;
    this.open.push({ ship: s, side: dx * cos - dz * sin + ((cell % 3) - 1) * H.pitch, ahead: dx * sin + dz * cos + ((Math.floor(cell / 3) % 2) - 0.5) * H.pitch, up: e.y - SEA_LEVEL, age: 0, hinge: cell % 2 ? 0 : Math.PI });
    if (this.open.length > 12) this.open.shift();
  }

  draw(dt: number, inView: (x: number, z: number) => boolean): void {
    for (let i = this.casings.length; i--; ) {
      const c = this.casings[i]!;
      c.age += dt;
      if (c.age > C.life) {
        this.casings.splice(i, 1);
        continue;
      }
      if (!c.rests) {
        c.vy -= 13 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.z += c.vz * dt;
        c.angle += c.spin * dt;
        if (c.y < c.floor) {
          // Springt zweimal klimpernd auf und bleibt dann liegen
          c.y = c.floor;
          if (c.vy > -1.6) [c.rests, c.angle] = [true, 0];
          [c.vx, c.vy, c.vz, c.spin] = [c.vx * 0.5, -c.vy * 0.36, c.vz * 0.5, c.spin * 0.6];
        }
      }
      const shrink = Math.min(1, (C.life - c.age) * 2);
      if (inView(c.x, c.z)) this.shells.push(pose(c.x, c.y, c.z, c.size * shrink, c.size * shrink, c.size * shrink, c.angle, c.turn));
    }
    this.open = this.open.filter((l) => {
      l.age += dt;
      if (l.age > H.stays || l.ship.dead) return false;
      const { ship: s } = l;
      const [sin, cos] = [Math.sin(s.heading), Math.cos(s.heading)];
      const k = Math.min(1, l.age / H.opens, (H.stays - l.age) / H.closes);
      const [x, z] = [s.x + cos * l.side + sin * l.ahead, s.z - sin * l.side + cos * l.ahead];
      const y = SEA_LEVEL + l.up;
      this.holes.push(pose(x, y, z, H.size, 1, H.size, 0, s.heading));
      const turn = s.heading + l.hinge;
      this.lids.push(pose(x - Math.sin(turn) * H.size * 0.5, y + 0.03, z - Math.cos(turn) * H.size * 0.5, H.size, 1, H.size, -k * k * (3 - 2 * k) * H.angle, turn));
      return true;
    });
  }
}
