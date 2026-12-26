/** Zeichnet alle Einheiten, Gebäude, Wracks und Jets. Gleiche Modelle liegen in gemeinsamen Stapeln. */
import type * as THREE from 'three';
import { clamp, lerp, lerpAngle } from '../core/math';
import { RUIN, SOLDIER_MOTION, TANK_WRECK, VEHICLE_MOTION } from '../data/animation';
import type { BuildingType } from '../data/buildings';
import { HARVEST, WRECKS } from '../data/rules';
import type { UnitType } from '../data/units';
import { CELL, heightAt } from '../map/terrain';
import { strikeDirection } from '../sim/powers';
import type { Building, GameEvent, Team, Unit, World, Wreck } from '../sim/types';
import { AIR_HEIGHT, isSeen, isVisibleAt, TICK } from '../sim/world';
import { BuildingRenderer } from './animated/buildings';
import {
  advanceDeath, type ClipName, dieSoldier, fireSoldier, moveSoldier, newSoldierPose, type SoldierPose, SoldierRenderer,
} from './animated/soldiers';
import { SpinningModel } from './animated/structures';
import { TrackMarks } from './animated/trackMarks';
import { fireVehicle, isVehicle, moveVehicle, newVehiclePose, type TurretOffset, type VehiclePose, VehicleRenderer, type VehicleType } from './animated/vehicles';
import { BOMBERS, FALL_SECONDS, SUPERWEAPONS } from '../data/superweapons';
import { type Effects, JET } from './effects';
import { InstanceBatch, pose } from './instances';
import { mapsFor, type ModelAssets, type SoldierName } from './models/assets';
import { surfaceMaterial } from './surface';

type Killed = Extract<GameEvent, { type: 'killed' }>;

const isSoldier = (type: UnitType): type is SoldierName => type === 'schuetze' || type === 'rakete';
const HELICOPTERS = ['falke', 'adler'] as const;
type HelicopterType = (typeof HELICOPTERS)[number];
const isHelicopter = (type: UnitType): type is HelicopterType => (HELICOPTERS as readonly string[]).includes(type);
/** Diese Fahrzeuge hinterlassen Kettenspuren. */
const TRACKED: ReadonlySet<UnitType> = new Set(['bulle', 'koloss', 'haubitze', 'bulldozer']);

interface Fallen {
  type: SoldierName;
  team: Team;
  pose: SoldierPose;
  heading: number;
  y: number;
  age: number;
}

interface Ruin {
  type: BuildingType;
  team: Team;
  x: number;
  y: number;
  z: number;
  height: number;
  progress: number;
  turret: number;
  size: number;
  turn: number;
  lean: number;
  age: number;
}

/** Größter Sprung zwischen zwei Bildern. Mehr heißt: Die Einheit war außer Sicht. */
const MAX_JUMP = 3;
/** Fallzeit eines abgeschossenen Hubschraubers. */
const CRASH_SECONDS = 1.1;

export class EntityRenderer {
  private readonly vehicles: Record<VehicleType, VehicleRenderer>;
  private readonly soldiers: Record<SoldierName, SoldierRenderer>;
  private readonly helicopters: Record<HelicopterType, SpinningModel>;
  private readonly buildings: BuildingRenderer;
  private readonly jets: [InstanceBatch, InstanceBatch];
  private readonly bombers: [InstanceBatch, InstanceBatch];
  private readonly marks: TrackMarks;

  private vehiclePoses = new WeakMap<Unit, VehiclePose>();
  private soldierPoses = new WeakMap<Unit, SoldierPose>();
  private wreckPoses = new WeakMap<Wreck, VehiclePose>();
  private banks = new WeakMap<Unit, { roll: number; pitch: number; heading: number }>();
  private blades = new WeakMap<Unit, number>();
  private landed = new WeakSet<Wreck>();
  private fallen: Fallen[] = [];
  private ruins: Ruin[] = [];
  private time = 0;

  constructor(
    scene: THREE.Scene,
    private readonly effects: Effects,
    private readonly assets: ModelAssets,
    private readonly inView: (x: number, z: number) => boolean,
  ) {
    const { models, soldiers } = assets;
    const each = <K extends string, V>(names: readonly K[], make: (name: K) => V): Record<K, V> =>
      Object.fromEntries(names.map((name) => [name, make(name)])) as Record<K, V>;
    this.vehicles = each(Object.keys(VEHICLE_MOTION) as VehicleType[], (name) => new VehicleRenderer(scene, models[name]));
    this.soldiers = each(['schuetze', 'rakete'], (name) => new SoldierRenderer(scene, soldiers[name]));
    this.helicopters = each(HELICOPTERS, (name) => new SpinningModel(scene, models[name], 'hull', 'rotor'));
    this.buildings = new BuildingRenderer(scene, models);
    const planes = (name: 'jet' | 'bomber'): [InstanceBatch, InstanceBatch] => {
      const batch = (team: Team): InstanceBatch =>
        new InstanceBatch(scene, models[name].parts.hull!.geometry, surfaceMaterial(mapsFor(models[name], team)), { castShadow: true }, 6);
      return [batch(0), batch(1)];
    };
    this.jets = planes('jet');
    this.bombers = planes('bomber');
    this.marks = new TrackMarks(scene);
  }

  clear(): void {
    this.vehiclePoses = new WeakMap();
    this.soldierPoses = new WeakMap();
    this.wreckPoses = new WeakMap();
    this.banks = new WeakMap();
    this.fallen = [];
    this.ruins = [];
    this.marks.clear();
  }

  handle(e: GameEvent): void {
    if (e.type === 'shot' && e.shooter.kind === 'unit') {
      const vehicle = this.vehiclePoses.get(e.shooter);
      if (vehicle) fireVehicle(vehicle, e.shooter.type === 'koloss' ? e.shooter.side : 1);
      const soldier = this.soldierPoses.get(e.shooter);
      if (soldier) fireSoldier(soldier);
    } else if (e.type === 'killed') this.killed(e);
  }

  update(w: World, dt: number, alpha: number): void {
    this.time += dt;
    const all = [
      ...Object.values(this.vehicles), ...Object.values(this.soldiers), ...Object.values(this.helicopters), this.buildings, ...this.jets, ...this.bombers,
    ];
    for (const r of all) r.begin();
    for (const u of w.units) if (this.inView(u.x, u.z) && isSeen(w, u)) this.drawUnit(u, dt, alpha);
    for (const b of w.buildings) if (this.inView(b.x, b.z) && isSeen(w, b)) this.drawBuilding(b, alpha);
    for (const r of w.wrecks) if (this.inView(r.x, r.z) && isVisibleAt(w, r.x, r.z)) this.drawWreck(r, dt);
    this.drawFallen(w, dt);
    this.drawRuins(w, dt);
    this.drawJets(w, dt, alpha);
    this.drawBombers(w, dt, alpha);
    for (const r of all) r.end();
    this.marks.update(dt);
  }

  /* ---------- Einheiten ---------- */

  private drawUnit(u: Unit, dt: number, alpha: number): void {
    const x = lerp(u.prevX, u.x, alpha);
    const z = lerp(u.prevZ, u.z, alpha);
    const heading = lerpAngle(u.prevHeading, u.heading, alpha);
    const turret = lerpAngle(u.prevTurret, u.turret, alpha);
    if (isVehicle(u.type)) this.drawVehicle(u, u.type, x, z, heading, turret, dt);
    else if (isSoldier(u.type)) {
      let p = this.soldierPoses.get(u);
      if (!p || Math.hypot(x - p.x, z - p.z) > MAX_JUMP) this.soldierPoses.set(u, (p = newSoldierPose(x, z, u.id)));
      moveSoldier(this.assets.soldiers[u.type], p, { x, z, heading, turret, speed: u.speed, engaged: u.target !== null }, dt);
      this.soldiers[u.type].draw(u.team, p, heightAt(x, z) + Math.max(0, u.fall), heading);
    } else if (isHelicopter(u.type)) this.drawHelicopter(u, u.type, x, z, heading, dt);
  }

  private drawVehicle(u: Unit, type: VehicleType, x: number, z: number, heading: number, turret: number, dt: number): void {
    let p = this.vehiclePoses.get(u);
    if (!p || Math.hypot(x - p.x, z - p.z) > MAX_JUMP) this.vehiclePoses.set(u, (p = newVehiclePose(type, x, z, heading, turret)));
    const before = p.velocity;
    moveVehicle(p, x, z, heading, turret, dt);
    if (p.sinceMark > p.motion.markSpacing) {
      p.sinceMark = 0;
      if (TRACKED.has(type)) this.marks.add(p);
    }
    this.effects.vehicleDust(p, dt, p.velocity - before);
    // Der Bulldozer senkt sein Schild nur an der Baustelle.
    const load = type === 'bulldozer' ? this.bladeOf(u, dt) : u.cargo / HARVEST.capacity;
    this.vehicles[type].draw(u.team, p, load);
  }

  private bladeOf(u: Unit, dt: number): number {
    const working = u.order === 'build' && u.workSpot !== null && Math.hypot(u.x - u.workSpot[0], u.z - u.workSpot[1]) < 9;
    const now = this.blades.get(u) ?? 1;
    const next = now + clamp((working ? 0 : 1) - now, -dt * 1.5, dt * 1.5);
    this.blades.set(u, next);
    return next;
  }

  private drawHelicopter(u: Unit, type: HelicopterType, x: number, z: number, heading: number, dt: number): void {
    let b = this.banks.get(u);
    if (!b) this.banks.set(u, (b = { roll: 0, pitch: 0, heading }));
    // Neigt sich beim Beschleunigen nach vorn und legt sich in die Kurve
    const turn = dt > 0 ? clamp(Math.atan2(Math.sin(heading - b.heading), Math.cos(heading - b.heading)) / dt, -3, 3) : 0;
    const share = 1 - Math.exp(-dt * 4);
    b.roll += (-turn * u.speed * 0.012 - b.roll) * share;
    b.pitch += (u.speed * 0.024 - b.pitch) * share;
    b.heading = heading;
    const y = AIR_HEIGHT + Math.sin(this.time * 1.8 + u.id) * 0.25;
    this.helicopters[type].draw(u.team, x, y, z, b.pitch, heading, b.roll, this.time * (type === 'adler' ? 19 : 26) + u.id);
  }

  /* ---------- Gebäude ---------- */

  private drawBuilding(b: Building, alpha: number): void {
    const angle = b.type === 'turm' ? lerpAngle(b.prevTurret, b.turret, alpha) : this.time * 0.7 + b.id;
    this.buildings.draw(b.type, b.team, b.x, b.y + 0.02, b.z, b.progress, angle);
  }

  /** Zerstörte Gebäude kippen und sacken in sich zusammen, zurück bleibt für eine Weile ein Trümmerhaufen. */
  private drawRuins(w: World, dt: number): void {
    for (const r of this.ruins) {
      r.age += dt;
      if (!this.inView(r.x, r.z) || !isVisibleAt(w, r.x, r.z)) continue;
      const t = Math.min(1, r.age / RUIN.collapse);
      if (t < 1) this.buildings.draw(r.type, r.team, r.x, r.y - t * t * r.height, r.z, r.progress, r.turret, t * t * r.lean || 0.0001);
      const rise = Math.min(1, Math.max(0, (r.age - RUIN.collapse * 0.45) / (RUIN.collapse * 0.5)));
      const sink = Math.max(0, r.age - RUIN.lieFor) * RUIN.sinkSpeed;
      if (rise > 0) this.buildings.drawRubble(r.x, r.y - 0.9 * (1 - rise) - sink, r.z, r.size, r.turn);
      if (dt > 0) this.effects.burningRuin(r.x, r.y, r.z, r.size, r.age, dt);
    }
    this.ruins = this.ruins.filter((r) => r.age < RUIN.lieFor + 1.5 / RUIN.sinkSpeed);
    // Wird an der Stelle neu gebaut, verschwinden die Trümmer sofort.
    for (const b of w.buildings) this.ruins = this.ruins.filter((r) => Math.abs(r.x - b.x) > (r.size + b.def.size * 2) / 2 || Math.abs(r.z - b.z) > (r.size + b.def.size * 2) / 2);
  }

  /* ---------- Gefallene und Wracks ---------- */

  private killed(e: Killed): void {
    const { entity: t } = e;
    if (t.kind === 'building') {
      this.ruins.push({ type: t.type, team: t.team, x: t.x, y: t.y, z: t.z, height: t.def.height, progress: Math.min(t.progress, 0.9999), turret: t.turret, size: t.def.size * CELL, turn: Math.random() * 6.28, lean: (Math.random() - 0.5) * 0.5, age: 0 });
      return;
    }
    if (!isSoldier(t.type)) return;
    const p = this.soldierPoses.get(t) ?? newSoldierPose(t.x, t.z, t.id);
    const fromAngle = Math.atan2(e.fromX - t.x, e.fromZ - t.z);
    const known = e.fromX !== t.x || e.fromZ !== t.z;
    let { heading } = t;
    let clip: ClipName;
    if (e.weapon === 'mg' || e.weapon === null) clip = known && Math.cos(fromAngle - heading) < 0 ? 'sterben_vorn' : 'sterben_hinten';
    else {
      // Von der Explosion weg geschleudert
      clip = 'sterben_explosion';
      heading = known ? fromAngle + (Math.random() - 0.5) * 0.8 : Math.random() * 6.28;
    }
    dieSoldier(p, clip);
    this.fallen.push({ type: t.type, team: t.team, pose: p, heading, y: heightAt(t.x, t.z), age: 0 });
  }

  private drawFallen(w: World, dt: number): void {
    for (const f of this.fallen) {
      f.age += dt;
      advanceDeath(f.pose, dt);
      if (!this.inView(f.pose.x, f.pose.z) || !isVisibleAt(w, f.pose.x, f.pose.z)) continue;
      const sink = Math.max(0, f.age - SOLDIER_MOTION.lieFor) * SOLDIER_MOTION.sinkSpeed;
      this.soldiers[f.type].draw(f.team, f.pose, f.y - sink, f.heading);
    }
    this.fallen = this.fallen.filter((f) => f.age < SOLDIER_MOTION.lieFor + 2);
  }

  private drawWreck(r: Wreck, dt: number): void {
    const sink = Math.max(0, r.age - (WRECKS.life - 2.5)) * TANK_WRECK.sinkSpeed;
    if (isHelicopter(r.type)) {
      this.drawCrash(r, r.type, sink, dt);
      return;
    }
    if (!isVehicle(r.type)) return;
    let p = this.wreckPoses.get(r);
    if (!p) this.wreckPoses.set(r, (p = newVehiclePose(r.type, r.x, r.z, r.heading, r.heading + r.turretAngle)));
    moveVehicle(p, r.x, r.z, r.heading, r.heading + r.turretAngle, dt);
    this.vehicles[r.type].draw(r.team, p, 0, { sink, turret: this.turretOffset(r, p) });
    if (dt > 0) this.effects.burningWreck(r.x, p.ground, r.z, r.age, dt);
  }

  /** Der abgesprengte Turm fliegt im Bogen zu der Stelle, die die Simulation festgelegt hat. */
  private turretOffset(r: Wreck, p: VehiclePose): TurretOffset {
    if (!r.turret) return { x: 0, y: 0.05, z: 0, rx: 0.06, ry: 0.12, rz: 0.09 };
    const t = Math.min(1, r.age / WRECKS.turretFlight);
    const [dx, dz] = [r.turret.x - r.x, r.turret.z - r.z];
    const [sin, cos] = [Math.sin(r.heading), Math.cos(r.heading)];
    const restY = r.turret.upsideDown ? -0.55 : -1.3;
    const restX = r.turret.upsideDown ? Math.PI - 0.12 : 0.1;
    const ground = heightAt(r.turret.x, r.turret.z) - p.ground;
    if (t >= 1 && !this.landed.has(r)) {
      this.landed.add(r);
      this.effects.thud(r.turret.x, r.turret.z);
    }
    return {
      x: (dx * cos - dz * sin) * t, z: (dx * sin + dz * cos) * t,
      y: lerp(0, restY + ground, t) + 4 * t * (1 - t) * 3.4,
      rx: ((r.turret.upsideDown ? 0 : Math.PI * 2) + restX) * t, ry: 1.4 * t, rz: 0,
    };
  }

  private drawCrash(r: Wreck, type: HelicopterType, sink: number, dt: number): void {
    const t = Math.min(1, r.age / CRASH_SECONDS);
    const ground = heightAt(r.x, r.z) + 0.55;
    const y = lerp(AIR_HEIGHT, ground, t * t) - sink;
    const spin = r.heading + (1 - (1 - t) ** 2) * 2.4;
    this.helicopters[type].draw(r.team, r.x, y, r.z, 0.14 * t, spin, 0.3 * t, r.age < CRASH_SECONDS ? r.age * 14 : 14 * CRASH_SECONDS, true);
    if (t >= 1 && !this.landed.has(r)) {
      this.landed.add(r);
      this.effects.thud(r.x, r.z);
    }
    if (dt > 0) this.effects.burningWreck(r.x, y - 0.6, r.z, r.age, dt);
  }

  /* ---------- Jets ---------- */

  private drawJets(w: World, dt: number, alpha: number): void {
    for (const s of w.strikes) {
      const dir = strikeDirection(s.team);
      const t = s.t - (1 - alpha) * TICK;
      for (let j = 0; j < JET.count; j++) {
        const x = s.x + (j - 1) * JET.spacing;
        const z = s.z + dir * (t * JET.speed - (j === 1 ? 0 : JET.leaderAhead));
        this.jets[s.team].push(pose(x, JET.height, z, 1, 1, 1, 0, s.team ? 0 : Math.PI));
        this.effects.jetExhaust(x, JET.height + 0.1, z - dir * 3.8, dt);
      }
    }
  }

  /** Drei Bomber ziehen über den Streifen, unter ihnen fallen die Bomben. */
  private drawBombers(w: World, dt: number, alpha: number): void {
    const { duration, radius } = SUPERWEAPONS.teppich;
    const speed = (radius * 2) / duration;
    for (const s of w.superStrikes) {
      if (s.kind !== 'teppich') continue;
      const dir = strikeDirection(s.team);
      const t = s.t - (1 - alpha) * TICK + FALL_SECONDS.bombe - duration / 2;
      for (let j = 0; j < BOMBERS.count; j++) {
        const offset = j - (BOMBERS.count - 1) / 2;
        const x = s.x + offset * BOMBERS.spacing;
        const z = s.z + dir * (t * speed - Math.abs(offset) * 5);
        this.bombers[s.team].push(pose(x, BOMBERS.height, z, 1, 1, 1, 0, s.team ? 0 : Math.PI));
        for (const e of [-1.55, 1.55]) this.effects.jetExhaust(x + e, BOMBERS.height + 0.2, z - dir * 2.2, dt);
      }
    }
  }
}
