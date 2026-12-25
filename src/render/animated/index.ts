/** Einheiten und Gebäude in Endqualität: Panzer „Bulle“, „Schütze“ und Kraftwerk, samt ihrer Wracks. */
import type * as THREE from 'three';
import { SOLDIER_MOTION, TANK_MOTION, TANK_WRECK as W } from '../../data/animation';
import { heightAt } from '../../map/terrain';
import type { Building, Entity, GameEvent, Team, Unit, World } from '../../sim/types';
import { isVisibleAt } from '../../sim/world';
import type { Effects } from '../effects';
import type { ModelAssets } from '../models/assets';
import { PlantRenderer } from './plants';
import {
  advanceDeath, type ClipName, dieSoldier, fireSoldier, moveSoldier, newSoldierPose, type SoldierPose, SoldierRenderer,
} from './soldiers';
import { fireTank, moveTank, newTankPose, type TankPose, TankRenderer, type TurretOffset } from './tanks';
import { TrackMarks } from './trackMarks';

type Killed = Extract<GameEvent, { type: 'killed' }>;

interface TankWreck {
  team: Team;
  pose: TankPose;
  age: number;
  turret: TurretOffset;
  /** Flug des abgesprengten Turms, null = bleibt auf der Wanne. */
  flight: { vx: number; vy: number; vz: number; spinX: number; spinY: number; restX: number; restY: number } | null;
}

interface FallenSoldier {
  team: Team;
  pose: SoldierPose;
  heading: number;
  y: number;
  age: number;
}

interface PlantWreck {
  team: Team;
  x: number;
  y: number;
  z: number;
  height: number;
  progress: number;
  age: number;
}

/** Größter Sprung zwischen zwei Bildern. Mehr heißt: Die Einheit war außer Sicht. */
const MAX_JUMP = 3;

export class AnimatedModels {
  private readonly tanks: TankRenderer;
  private readonly soldiers: SoldierRenderer;
  private readonly plants: PlantRenderer;
  private readonly marks: TrackMarks;
  private tankPoses = new WeakMap<Unit, TankPose>();
  private soldierPoses = new WeakMap<Unit, SoldierPose>();
  private tankWrecks: TankWreck[] = [];
  private fallen: FallenSoldier[] = [];
  private plantWrecks: PlantWreck[] = [];

  constructor(scene: THREE.Scene, private readonly models: ModelAssets, private readonly effects: Effects) {
    this.tanks = new TankRenderer(scene, models.tank);
    this.soldiers = new SoldierRenderer(scene, models.soldier);
    this.plants = new PlantRenderer(scene, models.plant);
    this.marks = new TrackMarks(scene);
  }

  clear(): void {
    this.tankPoses = new WeakMap();
    this.soldierPoses = new WeakMap();
    this.tankWrecks = [];
    this.fallen = [];
    this.plantWrecks = [];
    this.marks.clear();
  }

  begin(): void {
    this.tanks.begin();
    this.soldiers.begin();
    this.plants.begin();
  }

  end(dt: number): void {
    this.tanks.end();
    this.soldiers.end();
    this.plants.end();
    this.marks.update(dt);
  }

  shot(shooter: Entity): void {
    if (shooter.kind !== 'unit') return;
    const tank = this.tankPoses.get(shooter);
    if (tank) fireTank(tank);
    const soldier = this.soldierPoses.get(shooter);
    if (soldier) fireSoldier(soldier);
  }

  /** false, wenn diese Einheit noch ein einfaches Modell hat. */
  drawUnit(u: Unit, x: number, z: number, heading: number, turret: number, dt: number): boolean {
    if (u.type === 'bulle') this.drawTank(u, x, z, heading, turret, dt);
    else if (u.type === 'schuetze') this.drawSoldier(u, x, z, heading, turret, dt);
    else return false;
    return true;
  }

  private drawTank(u: Unit, x: number, z: number, heading: number, turret: number, dt: number): void {
    let p = this.tankPoses.get(u);
    if (!p || Math.hypot(x - p.x, z - p.z) > MAX_JUMP) this.tankPoses.set(u, (p = newTankPose(x, z, heading, turret)));
    const before = p.velocity;
    moveTank(p, x, z, heading, turret, dt);
    if (p.sinceMark > TANK_MOTION.markSpacing) {
      p.sinceMark = 0;
      this.marks.add(p);
    }
    this.effects.tankDust(p, dt, p.velocity - before);
    this.tanks.draw(u.team, p);
  }

  private drawSoldier(u: Unit, x: number, z: number, heading: number, turret: number, dt: number): void {
    let p = this.soldierPoses.get(u);
    if (!p || Math.hypot(x - p.x, z - p.z) > MAX_JUMP) this.soldierPoses.set(u, (p = newSoldierPose(x, z, u.id)));
    moveSoldier(this.models.soldier, p, { x, z, heading, turret, speed: u.speed, engaged: u.target !== null }, dt);
    this.soldiers.draw(u.team, p, heightAt(x, z) + Math.max(0, u.fall), heading);
  }

  drawBuilding(b: Building): boolean {
    if (b.type !== 'kraftwerk') return false;
    this.plants.draw(b.team, b.x, b.y + 0.02, b.z, b.progress);
    return true;
  }

  /** false, wenn das Wrack vom einfachen Modell stammt. */
  addWreck(e: Killed): boolean {
    const { entity } = e;
    if (entity.kind === 'building') {
      if (entity.type !== 'kraftwerk') return false;
      const { team, x, y, z, progress } = entity;
      this.plantWrecks.push({ team, x, y, z, progress: Math.min(progress, 0.9999), height: entity.def.height, age: 0 });
      return true;
    }
    if (entity.type === 'bulle') {
      const pose = this.tankPoses.get(entity) ?? newTankPose(entity.x, entity.z, entity.heading, entity.turret);
      this.tankWrecks.push({ team: entity.team, pose, age: 0, ...burstTurret() });
      return true;
    }
    if (entity.type !== 'schuetze') return false;
    const pose = this.soldierPoses.get(entity) ?? newSoldierPose(entity.x, entity.z, entity.id);
    const fromAngle = Math.atan2(e.fromX - entity.x, e.fromZ - entity.z);
    const known = e.fromX !== entity.x || e.fromZ !== entity.z;
    let { heading } = entity;
    let clip: ClipName;
    if (e.weapon === 'mg' || e.weapon === null) {
      clip = known && Math.cos(fromAngle - heading) < 0 ? 'sterben_vorn' : 'sterben_hinten';
    } else {
      // Von der Explosion weg geschleudert
      clip = 'sterben_explosion';
      heading = known ? fromAngle + (Math.random() - 0.5) * 0.8 : Math.random() * 6.28;
    }
    dieSoldier(pose, clip);
    this.fallen.push({ team: entity.team, pose, heading, y: heightAt(entity.x, entity.z), age: 0 });
    return true;
  }

  updateWrecks(w: World, dt: number): void {
    for (const t of this.tankWrecks) this.updateTankWreck(w, t, dt);
    this.tankWrecks = this.tankWrecks.filter((t) => t.age < W.life);
    for (const f of this.fallen) {
      f.age += dt;
      advanceDeath(f.pose, dt);
      if (!isVisibleAt(w, f.pose.x, f.pose.z)) continue;
      const sink = Math.max(0, f.age - SOLDIER_MOTION.lieFor) * SOLDIER_MOTION.sinkSpeed;
      this.soldiers.draw(f.team, f.pose, f.y - sink, f.heading);
    }
    this.fallen = this.fallen.filter((f) => f.age < SOLDIER_MOTION.lieFor + 2);
    for (const p of this.plantWrecks) {
      p.age += dt;
      this.plants.draw(p.team, p.x, p.y - p.age * p.age * p.height * 0.35, p.z, p.progress);
    }
    this.plantWrecks = this.plantWrecks.filter((p) => p.age < 2);
  }

  private updateTankWreck(w: World, t: TankWreck, dt: number): void {
    const p = t.pose;
    t.age += dt;
    // Der getroffene Panzer rollt noch kurz aus.
    const roll = p.velocity * Math.max(0, 1 - t.age * 1.6) * dt;
    moveTank(p, p.x + Math.sin(p.heading) * roll, p.z + Math.cos(p.heading) * roll, p.heading, p.turret, dt);
    const { flight, turret } = t;
    if (flight && flight.vy > -90) {
      flight.vy -= W.gravity * dt;
      turret.x += flight.vx * dt;
      turret.y += flight.vy * dt;
      turret.z += flight.vz * dt;
      turret.rx += flight.spinX * dt;
      turret.ry += flight.spinY * dt;
      if (flight.vy < 0 && turret.y <= flight.restY) {
        turret.y = flight.restY;
        turret.rx = flight.restX;
        flight.vy = -99;
        const [sin, cos] = [Math.sin(p.heading), Math.cos(p.heading)];
        this.effects.thud(p.x + cos * turret.x + sin * turret.z, p.z - sin * turret.x + cos * turret.z);
      }
    }
    if (!isVisibleAt(w, p.x, p.z)) return;
    if (dt > 0) this.effects.burningWreck(p.x, p.ground, p.z, t.age, dt);
    this.tanks.draw(t.team, p, { sink: Math.max(0, t.age - (W.life - 2.5)) * W.sinkSpeed, turret });
  }
}

/** Der Turm fliegt meistens weg und landet neben dem Panzer, manchmal kopfüber. */
function burstTurret(): Pick<TankWreck, 'turret' | 'flight'> {
  const turret: TurretOffset = { x: 0, y: 0.02, z: 0, rx: 0, ry: 0, rz: 0 };
  if (Math.random() > W.turretFlies) {
    return { turret: { ...turret, y: 0.05, rx: 0.06, ry: 0.35 * (Math.random() - 0.5), rz: 0.09 }, flight: null };
  }
  const upsideDown = Math.random() < 0.35;
  const restY = upsideDown ? -0.55 : -1.3;
  const vy = 8 + Math.random() * 2.5;
  const seconds = (vy + Math.sqrt(vy * vy - 2 * W.gravity * restY)) / W.gravity;
  const angle = Math.random() * Math.PI * 2;
  const reach = 3.1 + Math.random();
  const restX = upsideDown ? Math.PI - 0.12 : 0.1;
  return {
    turret,
    flight: {
      vx: (Math.sin(angle) * reach) / seconds, vz: (Math.cos(angle) * reach) / seconds, vy,
      spinX: ((upsideDown ? 0 : Math.PI * 2) + restX) / seconds, spinY: (Math.random() - 0.5) * 3, restX, restY,
    },
  };
}
