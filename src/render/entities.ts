/** Zeichnet Einheiten, Gebäude, Wracks und Jets. Alles Gleiche liegt in einem gemeinsamen Stapel. */
import * as THREE from 'three';
import { lerp, lerpAngle } from '../core/math';
import { HARVEST } from '../data/rules';
import { heightAt } from '../map/terrain';
import { strikeDirection } from '../sim/powers';
import type { Building, GameEvent, Team, Unit, World } from '../sim/types';
import { AIR_HEIGHT, isSeen, isVisibleAt, TICK } from '../sim/world';
import { Effects, JET } from './effects';
import { InstanceBatch, pose } from './instances';
import { MODEL_MATERIAL, WRECK_MATERIAL } from './materials';
import { GLASS, ModelBuilder, PALETTES } from './models/builder';
import { AnimatedModels } from './animated/index';
import type { ModelAssets } from './models/assets';
import { isSimple, modelOf, type SimpleType } from './models/index';

const INFANTRY_SCALE = 1.25;
const SHADOWS = { castShadow: true, receiveShadow: true };

interface Wreck {
  type: SimpleType;
  team: Team;
  x: number;
  y: number;
  z: number;
  heading: number;
  turret: number;
  scale: number;
  cargo: number;
  age: number;
  life: number;
  sinkSpeed: number;
  kind: 'building' | 'infantry' | 'vehicle';
  falling: boolean;
  /** War beim Untergang zu sehen. */
  seen: boolean;
}

/** Lage des Oberteils relativ zum Rumpf. */
interface TopPose {
  angle: number;
  scale?: number;
  tilt?: number;
  lift?: number;
}

const bodyMatrix = new THREE.Matrix4();
const topMatrix = new THREE.Matrix4();

export class EntityRenderer {
  private readonly batches = new Map<string, InstanceBatch>();
  private readonly jets: [InstanceBatch, InstanceBatch];
  private wrecks: Wreck[] = [];
  private time = 0;
  private readonly animated: AnimatedModels;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly effects: Effects,
    models: ModelAssets,
    private readonly inView: (x: number, z: number) => boolean,
  ) {
    this.animated = new AnimatedModels(scene, models, effects);
    const jets = (team: Team): InstanceBatch =>
      new InstanceBatch(scene, jetModel(team), MODEL_MATERIAL, { castShadow: true }, 6);
    this.jets = [jets(0), jets(1)];
  }

  clear(): void {
    this.animated.clear();
    this.wrecks = [];
  }

  handle(w: World, event: GameEvent): void {
    if (event.type === 'shot') this.animated.shot(event.shooter);
    else if (event.type === 'killed' && !this.animated.addWreck(event)) this.addWreck(w, event.entity);
  }

  private addWreck(w: World, e: Unit | Building): void {
    if (!isSimple(e.type)) return;
    const base = {
      type: e.type, team: e.team, x: e.x, y: e.y, z: e.z, turret: e.turret, scale: 1, cargo: 0, age: 0, falling: false,
      seen: isSeen(w, e),
    };
    if (e.kind === 'building') {
      const y = e.y + 0.12 - (1 - e.progress) * e.def.height;
      this.wrecks.push({ ...base, y, heading: 0, life: 2.2, sinkSpeed: e.def.height, kind: 'building' });
    } else if (e.def.armor === 'infantry') {
      this.wrecks.push({
        ...base, heading: e.heading, scale: INFANTRY_SCALE, life: 4, sinkSpeed: 0.8, kind: 'infantry',
      });
    } else {
      this.wrecks.push({
        ...base, heading: e.heading, life: 9, sinkSpeed: 1.12, kind: 'vehicle', cargo: e.cargo,
        falling: e.def.armor === 'air',
      });
    }
  }

  update(w: World, dt: number, alpha: number): void {
    this.time += dt;
    for (const b of this.batches.values()) b.begin();
    for (const b of this.jets) b.begin();
    this.animated.begin();
    for (const u of w.units) if (this.inView(u.x, u.z) && isSeen(w, u)) this.drawUnit(u, dt, alpha);
    for (const b of w.buildings) if (this.inView(b.x, b.z) && isSeen(w, b)) this.drawBuilding(b, alpha);
    this.drawWrecks(w, dt);
    this.animated.updateWrecks(w, dt);
    this.animated.end(dt);
    this.drawJets(w, dt, alpha);
    for (const b of this.batches.values()) b.end();
    for (const b of this.jets) b.end();
  }

  private batch(type: SimpleType, team: Team, part: 'body' | 'top', wreck: boolean): InstanceBatch {
    const key = `${type}/${team}/${part}/${wreck}`;
    let batch = this.batches.get(key);
    if (!batch) {
      const options = part === 'body' ? SHADOWS : { castShadow: true };
      const material = wreck ? WRECK_MATERIAL : MODEL_MATERIAL;
      batch = new InstanceBatch(this.scene, modelOf(type, team)[part]!, material, options);
      batch.begin();
      this.batches.set(key, batch);
    }
    return batch;
  }

  private draw(type: SimpleType, team: Team, wreck: boolean, top: TopPose | null): void {
    this.batch(type, team, 'body', wreck).push(bodyMatrix);
    const pivot = modelOf(type, team).pivot;
    if (!pivot || !top) return;
    const s = top.scale ?? 1;
    pose(pivot[0], pivot[1] + (top.lift ?? 0), pivot[2], s, s, s, top.tilt ?? 0, top.angle, 0, topMatrix);
    this.batch(type, team, 'top', wreck).push(topMatrix.premultiply(bodyMatrix));
  }

  private drawUnit(u: Unit, dt: number, alpha: number): void {
    const x = lerp(u.prevX, u.x, alpha);
    const z = lerp(u.prevZ, u.z, alpha);
    const heading = lerpAngle(u.prevHeading, u.heading, alpha);
    const turret = lerpAngle(u.prevTurret, u.turret, alpha);
    if (this.animated.drawUnit(u, x, z, heading, turret, dt) || !isSimple(u.type)) return;
    const infantry = u.def.armor === 'infantry';
    const air = u.def.armor === 'air';
    const walking = infantry && u.speed > 0.5;
    const stride = this.time * 11 + u.id;
    const y = air
      ? AIR_HEIGHT + Math.sin(this.time * 1.8 + u.id) * 0.25
      : heightAt(x, z) + Math.max(0, u.fall) + (walking ? Math.abs(Math.sin(stride)) * 0.16 : 0);
    const s = infantry ? INFANTRY_SCALE : 1;
    pose(x, y, z, s, s, s, air ? u.speed * 0.022 : 0, heading, walking ? Math.sin(stride) * 0.06 : 0, bodyMatrix);
    this.draw(u.type, u.team, false, this.topPose(u.type, u.team, u.id, turret - heading, u.cargo));
  }

  private topPose(type: SimpleType, team: Team, id: number, turretAngle: number, cargo: number): TopPose | null {
    switch (modelOf(type, team).motion) {
      case 'turret':
        return { angle: turretAngle };
      case 'rotor':
        return { angle: this.time * 26 + id };
      case 'spin':
        return { angle: this.time * 0.7 + id };
      case 'cargo':
        return cargo > 20 ? { angle: 0, scale: 0.35 + (0.65 * cargo) / HARVEST.capacity } : null;
      default:
        return null;
    }
  }

  private drawBuilding(b: Building, alpha: number): void {
    if (this.animated.drawBuilding(b) || !isSimple(b.type)) return;
    // Baustellen wachsen aus dem Boden.
    pose(b.x, b.y + 0.12 - (1 - b.progress) * b.def.height, b.z, 1, 1, 1, 0, 0, 0, bodyMatrix);
    const turret = lerpAngle(b.prevTurret, b.turret, alpha);
    this.draw(b.type, b.team, false, this.topPose(b.type, b.team, b.id, turret, 0));
  }

  private drawWrecks(w: World, dt: number): void {
    for (const r of this.wrecks) {
      r.age += dt;
      if (r.falling) r.y = Math.max(0.4, r.y - dt * (4 + r.age * 14));
      if (r.kind === 'building' || r.age > r.life - 1.6) r.y -= dt * r.sinkSpeed;
      const visible = isVisibleAt(w, r.x, r.z);
      if (r.kind === 'vehicle' && r.age < 6 && visible && dt > 0) this.effects.wreckSmoke(r.x, r.z, dt);
      if (!visible && !(r.kind === 'building' && r.seen)) continue;
      const tilt = r.kind === 'infantry' ? -Math.min(1.5, r.age * 6) : 0;
      pose(r.x, r.y, r.z, r.scale, r.scale, r.scale, tilt, r.heading, 0, bodyMatrix);
      const top = this.topPose(r.type, r.team, 0, r.turret - r.heading, r.cargo);
      if (r.kind === 'vehicle') {
        // Der Rotor eines abgestürzten Hubschraubers dreht sich nicht mehr.
        const angle = modelOf(r.type, r.team).motion === 'rotor' ? 0.5 : (top?.angle ?? 0);
        this.draw(r.type, r.team, true, top && { ...top, angle, tilt: 0.15, lift: 0.1 });
      } else this.draw(r.type, r.team, false, top);
    }
    this.wrecks = this.wrecks.filter((r) => r.age <= r.life);
  }

  private drawJets(w: World, dt: number, alpha: number): void {
    for (const s of w.strikes) {
      const dir = strikeDirection(s.team);
      const t = s.t - (1 - alpha) * TICK;
      for (let j = 0; j < JET.count; j++) {
        const x = s.x + (j - 1) * JET.spacing;
        const z = s.z + dir * (t * JET.speed - (j === 1 ? 0 : JET.leaderAhead));
        this.jets[s.team].push(pose(x, JET.height, z, 1, 1, 1, 0, s.team ? 0 : Math.PI));
        this.effects.jetExhaust(x, JET.height + 0.4, z - dir * 3.2, dt);
      }
    }
  }
}

function jetModel(team: Team): THREE.BufferGeometry {
  return new ModelBuilder(PALETTES[team])
    .box(0.9, 0.8, 6, 0, 0, 0, 'H', { tx: 0.6, tz: 0.8 })
    .box(6, 0.12, 2, 0, 0.3, -0.8, 'H', { tz: 0.5, sz: -0.6 })
    .box(6.05, 0.13, 0.4, 0, 0.32, -1.5, 'T')
    .box(0.1, 1.4, 1.3, -0.5, 0.5, -2.6, 'T', { tz: 0.5, sz: -0.4 })
    .box(0.1, 1.4, 1.3, 0.5, 0.5, -2.6, 'T', { tz: 0.5, sz: -0.4 })
    .box(0.5, 0.4, 1.4, 0, 0.6, 1.5, GLASS, { tx: 0.5, tz: 0.5 })
    .cylinder(0.35, 0.35, 0.5, 0, 0.4, -3.1, '*#ff9a4a', { rx: Math.PI / 2 })
    .build();
}
