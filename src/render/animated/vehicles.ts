/** Fahrzeuge: laufende Ketten und Räder, Federung, Turm, Rohrrücklauf und Ladung. */
import * as THREE from 'three';
import { clamp, lerp } from '../../core/math';
import { ASSEMBLY, BLADE_LIFT, TANK_HIT, VEHICLE_MOTION, type VehicleMotion } from '../../data/animation';
import { heightAt } from '../../map/terrain';
import type { Team } from '../../sim/types';
import type { Deform } from '../fog';
import { InstanceBatch, paintFor } from '../instances';
import { type Model } from '../models/assets';
import { surfaceMaterial } from '../surface';

/** Beweglicher Zustand eines Fahrzeugs, der nur für die Darstellung gebraucht wird. */
export interface VehiclePose {
  motion: VehicleMotion;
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
  /** Startbehälter: 0 = liegen, 1 = stehen senkrecht. */
  raised: number;
  /** Dasselbe für das zweite Rohr, falls vorhanden. */
  sinceShot2: number;
  sinceMark: number;
  /** Leben beim letzten Bild, daran erkennt man einen Treffer. */
  hp?: number;
}

/** Weg der linken und rechten Kette, dazu die gerissene Seite: Vorzeichen und wie weit sie schon am Boden liegt. */
const GEAR_ATTRIBUTES = { iTrack: 3 };
const X = new THREE.Vector3(1, 0, 0);

const euler = new THREE.Euler();
const local = new THREE.Matrix4();
const gearMatrix = new THREE.Matrix4();
const hullMatrix = new THREE.Matrix4();
const turretMatrix = new THREE.Matrix4();
const barrelMatrix = new THREE.Matrix4();

function place(out: THREE.Matrix4, x: number, y: number, z: number, rx: number, ry: number, rz: number): THREE.Matrix4 {
  return out.makeRotationFromEuler(euler.set(rx, ry, rz, 'YXZ')).setPosition(x, y, z);
}

export function newVehiclePose(type: VehicleType, x: number, z: number, heading: number, turret: number): VehiclePose {
  const pose: VehiclePose = {
    motion: VEHICLE_MOTION[type], x, z, heading, turret, left: 0, right: 0, velocity: 0, turnSpeed: 0,
    pitch: 0, pitchSpeed: 0, roll: 0, rollSpeed: 0, groundPitch: 0, groundRoll: 0, ground: 0, raised: 1, sinceShot: 99, sinceShot2: 99, sinceMark: 0,
  };
  followGround(pose, 1);
  return pose;
}

/** Neigung und Höhe des Bodens unter den Ketten, weich nachgeführt. */
function followGround(p: VehiclePose, share: number): void {
  const [sin, cos] = [Math.sin(p.heading), Math.cos(p.heading)];
  const M = p.motion;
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
export function moveVehicle(p: VehiclePose, x: number, z: number, heading: number, turret: number, dt: number): void {
  const M = p.motion;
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
  // Startbehälter richten sich auf, sobald das Fahrzeug steht
  if (M.raise) p.raised = clamp(p.raised + ((Math.abs(p.velocity) < 0.25 ? 1 : -1.6) * dt) / (M.raiseSeconds ?? 1), 0, 1);
  p.sinceShot2 += dt;

  const smooth = 1 - Math.exp(-dt * 14);
  const oldVelocity = p.velocity;
  p.velocity = lerp(p.velocity, clamp(forward / dt, -20, 20), smooth);
  p.turnSpeed = lerp(p.turnSpeed, clamp(turned / dt, -5, 5), smooth);
  const accel = clamp((p.velocity - oldVelocity) / dt, -26, 26);
  spring(p, -accel * M.pitchPerAccel, p.turnSpeed * p.velocity * M.rollPerTurn, dt);
  followGround(p, 1 - Math.exp(-dt * 12));
}

function spring(p: VehiclePose, pitchTarget: number, rollTarget: number, dt: number): void {
  const M = p.motion;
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
export function fireVehicle(p: VehiclePose, barrel: 1 | -1 = 1): void {
  const M = p.motion;
  const side = p.turret - p.heading;
  if (barrel === 1) p.sinceShot = 0;
  else p.sinceShot2 = 0;
  p.pitchSpeed -= Math.cos(side) * M.shotKick;
  p.rollSpeed += Math.sin(side) * M.shotKick;
}

/** Einschlag: Der Panzer schaukelt in den Federn. `force` von 0 bis 1. */
export function shakeVehicle(p: VehiclePose, force: number): void {
  const a = Math.random() * 6.28;
  p.pitchSpeed += Math.cos(a) * force * TANK_HIT.kick;
  p.rollSpeed += Math.sin(a) * force * TANK_HIT.kick;
}

export function recoilOf(p: VehiclePose, t = p.sinceShot): number {
  const M = p.motion;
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

export type VehicleType = keyof typeof VEHICLE_MOTION;
export const isVehicle = (type: string): type is VehicleType => type in VEHICLE_MOTION;

/** Bruchstelle der Kette: vorn unten, wo sie das vorderste Rad verlässt. Anteil am Umlauf und Lage in Fahrtrichtung. */
function breakOf(path: THREE.Vector2[]): THREE.Vector2 {
  const low = Math.min(...path.map((p) => p.y)) + 0.08;
  let best = 0;
  path.forEach((p, i) => {
    if (p.y <= low && (path[best]!.y > low || p.x > path[best]!.x)) best = i;
  });
  return new THREE.Vector2(best / path.length, path[best]!.x);
}

/** Laufende Ketten und Räder, komplett auf der Grafikkarte berechnet. Reine Räderfahrzeuge haben keine Kette. */
function gearDeform(extras: Record<string, unknown>): Deform {
  const flat = (extras.path as number[] | undefined) ?? [0, 0, 1, 0];
  const path = Array.from({ length: flat.length / 2 }, (_, i) => new THREE.Vector2(flat[i * 2], flat[i * 2 + 1]));
  return {
    key: `laufwerk${path.length}`,
    uniforms: { trackPath: { value: path }, trackLength: { value: (extras.length as number | undefined) ?? 1 }, trackBreak: { value: breakOf(path) } },
    code: `
      attribute vec4 _a;
      attribute vec2 _b;
      attribute vec3 iTrack;
      uniform vec2 trackBreak;
      uniform vec2 trackPath[${path.length}];
      uniform float trackLength;
      void deform(inout vec3 p, inout vec3 n) {
        float way = _a.w > 0. ? iTrack.x : iTrack.y;
        if (_a.x > 1.5) {
          // Kettenglied: auf den Umriss setzen und daran ausrichten
          float s = fract(_a.y - way / trackLength) * ${path.length}.;
          int i = int(s);
          vec2 p0 = trackPath[i];
          vec2 p1 = trackPath[(i + 1) % ${path.length}];
          vec2 along = normalize(p1 - p0);
          vec2 outward = vec2(along.y, -along.x);
          vec2 q = mix(p0, p1, fract(s)) + outward * p.y - along * p.z;
          vec2 m = outward * n.y - along * n.z;
          float torn = iTrack.z * sign(_a.w);
          if (torn > 0.) {
            // Gerissen: läuft über die Räder ab und liegt in einer Schlangenlinie hinter dem Panzer
            float u = fract(_a.y - way / trackLength - trackBreak.x);
            float z = trackBreak.y - trackLength * (1. - u) * .92;
            float bend = clamp((trackBreak.y - 3.2 - z) / 3., 0., 1.);
            vec2 lying = vec2(z, .07) + vec2(0., -1.) * p.y - vec2(1., 0.) * p.z;
            float k = smoothstep(0., 1., clamp(torn * 1.7 - u * .7, 0., 1.));
            q = mix(q, lying, k);
            q.y += sin(k * 3.1416) * .5;
            p.x += k * sign(_a.w) * bend * (.25 + .4 * sin(z * .9));
            m = normalize(mix(m, vec2(0., -1.) * n.y - vec2(1., 0.) * n.z, k));
          }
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

type PartName = 'gear' | 'hull' | 'turret' | 'barrel' | 'barrel2' | 'cargo' | 'blade';
type Batches = Partial<Record<PartName, InstanceBatch>>;

export class VehicleRenderer {
  private readonly batches: Record<string, Batches> = {};

  /** Passt die Kisten auf die Ladefläche dieses Fahrzeugs an. */
  private readonly fit = new THREE.Vector3(1, 1, 1);

  /** `load`: Modell der Ladung, die statt der eingebauten gezeichnet wird. */
  constructor(scene: THREE.Scene, private readonly model: Model, load?: Model) {
    const deform = gearDeform(model.parts.gear!.extras);
    const shadows = { castShadow: true, receiveShadow: true };
    for (const burnt of [false, true]) {
      const body = surfaceMaterial(model.maps, { burnt });
      const gear = surfaceMaterial(model.maps, { burnt, deform });
      const batches: Batches = {};
      for (const name of ['gear', 'hull', 'turret', 'barrel', 'barrel2', 'cargo', 'blade'] as const) {
        const part = model.parts[name];
        if (!part) continue;
        // Das Laufwerk hat zu viele Dreiecke für einen eigenen Schatten, den wirft ein einfacher Klotz in der Wanne.
        const options = name === 'gear' ? { receiveShadow: true, attributes: GEAR_ATTRIBUTES } : shadows;
        if (name === 'cargo' && load) {
          part.geometry.computeBoundingBox();
          part.geometry.boundingBox!.getSize(this.fit);
          batches[name] = new InstanceBatch(scene, load.parts.ladung!.geometry, surfaceMaterial(load.maps, { burnt }), options);
          continue;
        }
        batches[name] = new InstanceBatch(scene, part.geometry, name === 'gear' ? gear : body, options);
      }
      this.batches[`${burnt}`] = batches;
    }
  }

  /** Luke des Kommandanten im Turm: höchste ebene Stelle links hinter dem Rohr. null = kein Turm. */
  private hatch: THREE.Vector3 | null | undefined;

  private findHatch(): THREE.Vector3 | null {
    const g = this.model.parts.turret?.geometry;
    if (!g) return null;
    const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')];
    let best: THREE.Vector3 | null = null;
    let score = -Infinity;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      if (n.getY(i) < 0.9 || Math.abs(x) < 0.12 || Math.abs(x) > 1.1 || z > 0.6 || z < -1.6) continue;
      const s = y - Math.abs(Math.abs(x) - 0.5) * 0.5 - Math.abs(z + 0.4) * 0.25;
      if (s > score) [score, best] = [s, new THREE.Vector3(Math.sign(x) * Math.max(0.35, Math.abs(x)), y, z)];
    }
    return best;
  }

  /** Wo die Luke gerade ist, gleich nach dem Zeichnen dieses Fahrzeugs abzufragen. */
  hatchAt(out: THREE.Vector3): boolean {
    this.hatch ??= this.findHatch();
    if (!this.hatch) return false;
    out.copy(this.hatch).applyMatrix4(turretMatrix);
    return true;
  }

  begin(): void {
    for (const b of Object.values(this.batches)) for (const p of Object.values(b)) p.begin();
  }

  end(): void {
    for (const b of Object.values(this.batches)) for (const p of Object.values(b)) p.end();
  }

  /** Fahrzeug in der Montage, `t` ist der Baufortschritt von 0 bis 1. Gibt die Höhe zurück, an der gerade ein Teil am Kran hängt. */
  assemble(team: Team, p: VehiclePose, t: number): number | null {
    paintFor(team);
    const batch = this.batches.false!;
    const share = ([from, to]: readonly [number, number]): number => {
      const k = clamp((t - from) / (to - from), 0, 1);
      return k * k * (3 - 2 * k);
    };
    const [hull, turret, barrel] = [share(ASSEMBLY.hull), share(ASSEMBLY.turret), share(ASSEMBLY.barrel)];
    place(gearMatrix, p.x, p.ground, p.z, p.groundPitch, p.heading, p.groundRoll);
    batch.gear?.push(gearMatrix, 0, 0, 0);
    let load: number | null = null;
    if (t < ASSEMBLY.hull[0]) return null;
    hullMatrix.multiplyMatrices(gearMatrix, translation(0, (1 - hull) * ASSEMBLY.drop, 0));
    batch.hull?.push(hullMatrix);
    if (batch.blade) batch.blade.push(turretMatrix.copy(hullMatrix).multiply(translation(...this.model.parts.blade!.at.toArray())));
    if (hull < 1) load = (1 - hull) * ASSEMBLY.drop + 2.1;
    if (!batch.turret || t < ASSEMBLY.turret[0]) return load;
    const { at } = this.model.parts.turret!;
    turretMatrix.copy(hullMatrix).multiply(translation(at.x, at.y + (1 - turret) * ASSEMBLY.drop * 0.7, at.z));
    batch.turret.push(turretMatrix);
    if (turret < 1) load = at.y + (1 - turret) * ASSEMBLY.drop * 0.7 + 0.9;
    if (batch.barrel && t >= ASSEMBLY.barrel[0]) {
      barrelMatrix.copy(turretMatrix).multiply(translation(0, 0, (1 - barrel) * 1.8));
      batch.barrel.push(barrelMatrix);
      batch.barrel2?.push(barrelMatrix);
    }
    return load;
  }

  /** `cargo`: Füllstand der Ladefläche oder Höhe des Bulldozer-Schilds, von 0 bis 1. */
  draw(team: Team, p: VehiclePose, cargo = 0, wreck: { sink: number; turret: TurretOffset; torn?: number } | null = null): void {
    paintFor(team);
    const batch = this.batches[`${wreck !== null}`]!;
    place(gearMatrix, p.x, p.ground - (wreck?.sink ?? 0), p.z, p.groundPitch, p.heading, p.groundRoll);
    batch.gear?.push(gearMatrix, p.left, p.right, wreck?.torn ?? 0);

    // Die Wanne wippt um einen Punkt knapp über den Rädern.
    place(local, 0, 0.6, 0, p.pitch, 0, p.roll);
    hullMatrix.multiplyMatrices(gearMatrix, local.multiply(translation(0, -0.6, 0)));
    batch.hull?.push(hullMatrix);

    if (batch.cargo && cargo > 0.05) {
      const { at } = this.model.parts.cargo!;
      turretMatrix.copy(hullMatrix).multiply(translation(at.x, at.y, at.z)).multiply(this.fit.x === 1 ? local.makeScale(1, 0.25 + 0.75 * cargo, 1) : local.makeScale(this.fit.x * 0.95, Math.min(1.5, this.fit.x * 0.8) * (0.35 + 0.65 * cargo), this.fit.z * 0.92));
      batch.cargo.push(turretMatrix);
    }
    if (batch.blade) {
      const { at } = this.model.parts.blade!;
      turretMatrix.copy(hullMatrix).multiply(translation(at.x, at.y, at.z)).multiply(local.makeRotationX(p.motion.ramp ? -p.motion.ramp * (wreck ? 0.7 : cargo) : -BLADE_LIFT * (wreck ? 0 : cargo)));
      batch.blade.push(turretMatrix);
    }
    if (!batch.turret) return;
    const { at } = this.model.parts.turret!;
    const o = wreck?.turret;
    if (o) place(local, at.x + o.x, at.y + o.y, at.z + o.z, o.rx, p.turret - p.heading + o.ry, o.rz);
    else place(local, at.x, at.y, at.z, 0, p.turret - p.heading, 0);
    turretMatrix.multiplyMatrices(hullMatrix, local);
    batch.turret.push(turretMatrix);
    if (!batch.barrel) return;
    const store = p.motion.magazine;
    if (store && !wreck) {
      const k = clamp((p.sinceShot - store.from) / (store.to - store.from), 0, 1);
      if (k > 0) batch.barrel.push(barrelMatrix.multiplyMatrices(turretMatrix, translation(0, -store.depth * (1 - k * k * (3 - 2 * k)), 0)));
      return;
    }
    // Rücklauf entlang des Rohrs, das bei der Haubitze schräg nach oben zeigt
    const tilt = p.motion.barrelTilt;
    const slide = (back: number): THREE.Matrix4 => (wreck ? droop : translation(0, -back * Math.sin(tilt), -back * Math.cos(tilt)));
    batch.barrel2?.push(barrelMatrix.multiplyMatrices(turretMatrix, slide(recoilOf(p, p.sinceShot2))));
    if (p.motion.raise) batch.barrel.push(barrelMatrix.multiplyMatrices(turretMatrix, raised.makeRotationX(-p.motion.raise * p.raised * p.raised * (3 - 2 * p.raised))));
    else batch.barrel.push(barrelMatrix.multiplyMatrices(turretMatrix, slide(recoilOf(p))));
  }
}

const shiftMatrix = new THREE.Matrix4();
const raised = new THREE.Matrix4();
const translation = (x: number, y: number, z: number): THREE.Matrix4 => shiftMatrix.makeTranslation(x, y, z);
/** Bei einem Wrack hängt das Rohr herunter. */
const droop = new THREE.Matrix4().makeRotationAxis(X, 0.1).setPosition(0, 0.06, -0.12);
