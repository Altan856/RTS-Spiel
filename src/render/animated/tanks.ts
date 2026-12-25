/** Kampfpanzer: laufende Ketten, Federung, Turm und Rohrrücklauf. */
import * as THREE from 'three';
import { clamp, lerp } from '../../core/math';
import { TANK_MOTION as M } from '../../data/animation';
import { heightAt } from '../../map/terrain';
import type { Team } from '../../sim/types';
import { type Deform, shadowMaterial, withFog } from '../fog';
import { InstanceBatch } from '../instances';
import { MODEL_MATERIAL, WRECK_MATERIAL } from '../materials';
import { paint, type TankModel } from '../models/assets';
import { PALETTES } from '../models/builder';

/** Beweglicher Zustand eines Panzers, der nur für die Darstellung gebraucht wird. */
export interface TankPose {
  x: number;
  z: number;
  heading: number;
  turret: number;
  /** Gefahrener Weg der linken und rechten Kette. */
  left: number;
  right: number;
  velocity: number;
  turnSpeed: number;
  pitch: number;
  pitchSpeed: number;
  roll: number;
  rollSpeed: number;
  groundPitch: number;
  groundRoll: number;
  ground: number;
  /** Sekunden seit dem letzten Schuss. */
  sinceShot: number;
  sinceMark: number;
}

const GEAR_ATTRIBUTES = { iTrack: 2 };
const X = new THREE.Vector3(1, 0, 0);

const euler = new THREE.Euler();
const local = new THREE.Matrix4();
const gearMatrix = new THREE.Matrix4();
const hullMatrix = new THREE.Matrix4();
const turretMatrix = new THREE.Matrix4();

function place(out: THREE.Matrix4, x: number, y: number, z: number, rx: number, ry: number, rz: number): THREE.Matrix4 {
  return out.makeRotationFromEuler(euler.set(rx, ry, rz, 'YXZ')).setPosition(x, y, z);
}

export function newTankPose(x: number, z: number, heading: number, turret: number): TankPose {
  const pose: TankPose = {
    x, z, heading, turret, left: 0, right: 0, velocity: 0, turnSpeed: 0,
    pitch: 0, pitchSpeed: 0, roll: 0, rollSpeed: 0, groundPitch: 0, groundRoll: 0, ground: 0, sinceShot: 9, sinceMark: 0,
  };
  followGround(pose, 1);
  return pose;
}

/** Neigung und Höhe des Bodens unter den Ketten, weich nachgeführt. */
function followGround(p: TankPose, share: number): void {
  const [sin, cos] = [Math.sin(p.heading), Math.cos(p.heading)];
  const [l, w] = [M.groundLength, M.groundWidth];
  const front = heightAt(p.x + sin * l, p.z + cos * l);
  const back = heightAt(p.x - sin * l, p.z - cos * l);
  const right = heightAt(p.x + cos * w, p.z - sin * w);
  const left = heightAt(p.x - cos * w, p.z + sin * w);
  p.groundPitch = lerp(p.groundPitch, Math.atan2(back - front, 2 * l), share);
  p.groundRoll = lerp(p.groundRoll, Math.atan2(right - left, 2 * w), share);
  p.ground = lerp(p.ground, (front + back + left + right) / 4, share);
}

/** Bewegt Ketten und Federung passend zur neuen Lage. */
export function moveTank(p: TankPose, x: number, z: number, heading: number, turret: number, dt: number): void {
  p.turret = turret;
  if (dt <= 0) return;
  const forward = (x - p.x) * Math.sin(heading) + (z - p.z) * Math.cos(heading);
  const turned = Math.atan2(Math.sin(heading - p.heading), Math.cos(heading - p.heading));
  p.x = x;
  p.z = z;
  p.heading = heading;
  // Bei einer Drehung nach links (+) läuft die rechte Kette (−x) vor und die linke zurück.
  p.left += forward - turned * M.trackHalfWidth;
  p.right += forward + turned * M.trackHalfWidth;
  p.sinceMark += Math.abs(forward) + Math.abs(turned) * M.trackHalfWidth * 0.5;
  p.sinceShot += dt;

  const smooth = 1 - Math.exp(-dt * 14);
  const oldVelocity = p.velocity;
  p.velocity = lerp(p.velocity, clamp(forward / dt, -20, 20), smooth);
  p.turnSpeed = lerp(p.turnSpeed, clamp(turned / dt, -5, 5), smooth);
  const accel = clamp((p.velocity - oldVelocity) / dt, -26, 26);
  spring(p, -accel * M.pitchPerAccel, p.turnSpeed * p.velocity * M.rollPerTurn, dt);
  followGround(p, 1 - Math.exp(-dt * 12));
}

function spring(p: TankPose, pitchTarget: number, rollTarget: number, dt: number): void {
  // Kleine Teilschritte, damit die Feder auch bei niedriger Bildrate stabil bleibt.
  const steps = Math.ceil(dt / 0.012);
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    p.pitchSpeed += ((pitchTarget - p.pitch) * M.stiffness - p.pitchSpeed * M.damping) * h;
    p.rollSpeed += ((rollTarget - p.roll) * M.stiffness - p.rollSpeed * M.damping) * h;
    p.pitch = clamp(p.pitch + p.pitchSpeed * h, -M.maxTilt, M.maxTilt);
    p.roll = clamp(p.roll + p.rollSpeed * h, -M.maxTilt, M.maxTilt);
  }
}

/** Rückstoß: Das Rohr läuft zurück, die Wanne wippt entgegen der Schussrichtung. */
export function fireTank(p: TankPose): void {
  const side = p.turret - p.heading;
  p.sinceShot = 0;
  p.pitchSpeed -= Math.cos(side) * M.shotKick;
  p.rollSpeed += Math.sin(side) * M.shotKick;
}

export function recoilOf(p: TankPose): number {
  const t = p.sinceShot;
  if (t < M.recoilBack) return (t / M.recoilBack) * M.recoil;
  const k = clamp((t - M.recoilBack) / M.recoilReturn, 0, 1);
  return M.recoil * (1 - k * k * (3 - 2 * k));
}

/** Losgerissener Turm eines Wracks, relativ zu seinem Platz auf der Wanne. */
export interface TurretOffset {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
}

/** Laufende Ketten und Räder, komplett auf der Grafikkarte berechnet. */
function gearDeform(model: TankModel): Deform {
  return {
    key: 'laufwerk',
    uniforms: { trackPath: { value: model.trackPath }, trackLength: { value: model.trackLength } },
    code: `
      attribute vec4 _a;
      attribute vec2 _b;
      attribute vec2 iTrack;
      uniform vec2 trackPath[${model.trackPath.length}];
      uniform float trackLength;
      void deform(inout vec3 p, inout vec3 n) {
        float way = _a.w > 0. ? iTrack.x : iTrack.y;
        if (_a.x > 1.5) {
          // Kettenglied: auf den Umriss setzen und daran ausrichten
          float s = fract(_a.y - way / trackLength) * ${model.trackPath.length}.;
          int i = int(s);
          vec2 p0 = trackPath[i];
          vec2 p1 = trackPath[(i + 1) % ${model.trackPath.length}];
          vec2 along = normalize(p1 - p0);
          vec2 outward = vec2(along.y, -along.x);
          vec2 q = mix(p0, p1, fract(s)) + outward * p.y - along * p.z;
          vec2 m = outward * n.y - along * n.z;
          p = vec3(p.x, q.y, q.x);
          n = vec3(n.x, m.y, m.x);
        } else if (_a.x > .5) {
          // Rad: um die eigene Achse drehen
          float a = way / _b.x;
          mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a));
          vec2 c = vec2(_a.z, _a.y);
          p.yz = r * (p.yz - c) + c;
          n.yz = r * n.yz;
        }
      }`,
  };
}

type Batches = Record<'gear' | 'hull' | 'turret' | 'barrel', InstanceBatch>;

export class TankRenderer {
  private readonly batches: Record<string, Batches> = {};

  constructor(scene: THREE.Scene, private readonly model: TankModel) {
    const deform = gearDeform(model);
    const depthMaterial = shadowMaterial(deform);
    const gearMaterial = withFog(MODEL_MATERIAL.clone(), deform);
    const gearWreck = withFog(WRECK_MATERIAL.clone(), deform);
    const shadows = { castShadow: true, receiveShadow: true };
    for (const team of [0, 1] as const) {
      const geometry = (part: keyof Batches): THREE.BufferGeometry => paint(model[part].geometry, PALETTES[team]);
      const parts = { gear: geometry('gear'), hull: geometry('hull'), turret: geometry('turret'), barrel: geometry('barrel') };
      for (const wreck of [false, true]) {
        const body = wreck ? WRECK_MATERIAL : MODEL_MATERIAL;
        this.batches[`${team}/${wreck}`] = {
          gear: new InstanceBatch(scene, parts.gear, wreck ? gearWreck : gearMaterial, { ...shadows, depthMaterial, attributes: GEAR_ATTRIBUTES }),
          hull: new InstanceBatch(scene, parts.hull, body, shadows),
          turret: new InstanceBatch(scene, parts.turret, body, shadows),
          barrel: new InstanceBatch(scene, parts.barrel, body, shadows),
        };
      }
    }
  }

  begin(): void {
    for (const b of Object.values(this.batches)) for (const p of Object.values(b)) p.begin();
  }

  end(): void {
    for (const b of Object.values(this.batches)) for (const p of Object.values(b)) p.end();
  }

  /** `sink`: So tief ist ein Wrack schon eingesunken. */
  draw(team: Team, p: TankPose, wreck: { sink: number; turret: TurretOffset } | null = null): void {
    const batch = this.batches[`${team}/${wreck !== null}`]!;
    place(gearMatrix, p.x, p.ground - (wreck?.sink ?? 0), p.z, p.groundPitch, p.heading, p.groundRoll);
    batch.gear.push(gearMatrix, p.left, p.right);

    // Die Wanne wippt um einen Punkt knapp über den Rädern.
    place(local, 0, 0.6, 0, p.pitch, 0, p.roll);
    hullMatrix.multiplyMatrices(gearMatrix, local.multiply(translation(0, -0.6, 0)));
    batch.hull.push(hullMatrix);

    const { at } = this.model.turret;
    const o = wreck?.turret;
    if (o) place(local, at.x + o.x, at.y + o.y, at.z + o.z, o.rx, p.turret - p.heading + o.ry, o.rz);
    else place(local, at.x, at.y, at.z, 0, p.turret - p.heading, 0);
    turretMatrix.multiplyMatrices(hullMatrix, local);
    batch.turret.push(turretMatrix);
    batch.barrel.push(turretMatrix.multiply(wreck ? droop : translation(0, 0, -recoilOf(p))));
  }
}

const shiftMatrix = new THREE.Matrix4();
const translation = (x: number, y: number, z: number): THREE.Matrix4 => shiftMatrix.makeTranslation(x, y, z);
/** Bei einem Wrack hängt das Rohr herunter. */
const droop = new THREE.Matrix4().makeRotationAxis(X, 0.1).setPosition(0, 0.06, -0.12);
