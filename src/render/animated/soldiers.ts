/** Soldaten mit Skelett: Zustand je Soldat auf dem Prozessor, Verformung auf der Grafikkarte. */
import * as THREE from 'three';
import { clamp, wrapAngle } from '../../core/math';
import { SOLDIER_MOTION as M } from '../../data/animation';
import type { Team } from '../../sim/types';
import { type Deform, shadowMaterial } from '../fog';
import { InstanceBatch, paintFor, pose as matrixOf } from '../instances';
import { surfaceMaterial } from '../surface';
import { CLIP_FPS, type SoldierModel } from '../models/skeletonBake';

export type ClipName = 'stehen' | 'laufen' | 'laufen_zielen' | 'feuern' | 'sterben_hinten' | 'sterben_vorn' | 'sterben_explosion' | 'schirm' | 'seil' | 'heilen' | 'arbeiten' | 'moerser' | 'knien_feuern' | 'liegen_feuern' | 'sichern' | 'zeichen' | 'jubeln';
/** Bewegungen, die mit jedem Schuss von vorn beginnen. */
const FIRING: ReadonlySet<ClipName> = new Set(['feuern', 'moerser', 'knien_feuern', 'liegen_feuern']);

export interface SoldierPose {
  x: number;
  z: number;
  clip: ClipName;
  time: number;
  /** So lange steht er schon still. */
  still: number;
  /** Vorherige Bewegung, aus der gerade übergeblendet wird. */
  from: ClipName;
  fromTime: number;
  /** 0 = noch die alte Bewegung, 1 = ganz die neue. */
  blend: number;
  sinceShot: number;
  twist: number;
}

export function newSoldierPose(x: number, z: number, seed: number): SoldierPose {
  // Verschobener Start, damit nicht alle im Gleichtakt atmen.
  const time = (seed * 1.37) % 6;
  return { x, z, still: 0, clip: 'stehen', time, from: 'stehen', fromTime: time, blend: 1, sinceShot: 99, twist: 0 };
}

export const fireSoldier = (p: SoldierPose): void => {
  p.sinceShot = 0;
};

function change(p: SoldierPose, clip: ClipName, time: number): void {
  if (p.clip === clip) return;
  p.from = p.clip;
  p.fromTime = p.time;
  p.clip = clip;
  p.time = time;
  p.blend = 0;
}

export interface SoldierInput {
  x: number;
  z: number;
  heading: number;
  turret: number;
  speed: number;
  /** Hat ein Ziel und ist kampfbereit. */
  engaged: boolean;
  /** Besondere Tätigkeit statt Stehen, Laufen und Schießen. */
  doing?: ClipName;
  /** Bewegung beim Schießen im Stehen. */
  shooting?: ClipName;
}

export function moveSoldier(model: SoldierModel, p: SoldierPose, u: SoldierInput, dt: number): void {
  const way = Math.hypot(u.x - p.x, u.z - p.z);
  p.x = u.x;
  p.z = u.z;
  p.sinceShot += dt;
  const running = u.speed > M.runFrom;
  p.still = running || u.engaged ? 0 : p.still + dt;
  const aiming = p.sinceShot < M.aimHold || (u.engaged && !running);
  const special = u.doing ?? (aiming && !running ? u.shooting : undefined);
  const wanted: ClipName = special && model.clips[special] ? special : running ? (aiming ? 'laufen_zielen' : 'laufen') : aiming ? 'feuern' : 'stehen';

  // Erst eine Überblendung beenden, dann die nächste beginnen.
  if (p.blend >= 1 && wanted !== p.clip) {
    const bothRun = wanted.startsWith('laufen') && p.clip.startsWith('laufen');
    change(p, wanted, bothRun ? p.time : 0);
  }
  p.blend = Math.min(1, p.blend + dt / M.blend);

  const advance = (clip: ClipName, time: number): number => {
    // Laufen richtet sich nach dem Weg, damit die Füße nicht rutschen.
    if (clip.startsWith('laufen')) return time + (way / model.stride) * model.clips[clip]!.duration;
    if (FIRING.has(clip)) return p.sinceShot < 90 ? p.sinceShot : 1.5;
    return time + dt;
  };
  p.time = advance(p.clip, p.time);
  p.fromTime = advance(p.from, p.fromTime);
  const twist = running && aiming ? clamp(wrapAngle(u.turret - u.heading), -M.maxTwist, M.maxTwist) : 0;
  p.twist += (twist - p.twist) * (1 - Math.exp(-dt * 14));
}

/** Beginnt eine Sterbeanimation. */
export function dieSoldier(p: SoldierPose, clip: ClipName): void {
  change(p, clip, 0);
}

export function advanceDeath(p: SoldierPose, dt: number): void {
  p.time += dt;
  p.blend = Math.min(1, p.blend + dt / 0.07);
  p.twist *= Math.exp(-dt * 10);
}

function soldierDeform(model: SoldierModel): Deform {
  return {
    key: 'skelett',
    uniforms: { boneMap: { value: model.bones } },
    code: `
      attribute vec4 _bind;
      attribute vec4 iAnim; // Zeile neu, Zeile alt, Überblendung, Drehung des Oberkörpers
      uniform highp sampler2D boneMap;
      mat4 boneAt(float bone, float row) {
        ivec2 at = ivec2(int(bone + .5) * 3, int(row + .5));
        vec4 a = texelFetch(boneMap, at, 0);
        vec4 b = texelFetch(boneMap, at + ivec2(1, 0), 0);
        vec4 c = texelFetch(boneMap, at + ivec2(2, 0), 0);
        return mat4(a.x, b.x, c.x, 0., a.y, b.y, c.y, 0., a.z, b.z, c.z, 0., a.w, b.w, c.w, 1.);
      }
      mat4 skinAt(float row) {
        mat4 m = boneAt(_bind.x, row);
        return _bind.z > .999 ? m : m * _bind.z + boneAt(_bind.y, row) * (1. - _bind.z);
      }
      void deform(inout vec3 p, inout vec3 n) {
        mat4 m = skinAt(iAnim.x);
        if (iAnim.z < .999) m = skinAt(iAnim.y) * (1. - iAnim.z) + m * iAnim.z;
        p = (m * vec4(p, 1.)).xyz;
        n = normalize(mat3(m) * n);
        float a = iAnim.w * _bind.w;
        if (abs(a) > .001) {
          mat2 r = mat2(cos(a), -sin(a), sin(a), cos(a));
          p.xz = r * p.xz;
          n.xz = r * n.xz;
        }
      }`,
  };
}

export class SoldierRenderer {
  private readonly batch: InstanceBatch;

  constructor(scene: THREE.Scene, private readonly model: SoldierModel) {
    const deform = soldierDeform(model);
    const depthMaterial = shadowMaterial(deform);
    this.batch = new InstanceBatch(scene, model.geometry, surfaceMaterial(model.model.maps, { deform }), {
      castShadow: true, receiveShadow: true, depthMaterial, attributes: { iAnim: 4 },
    });
  }

  begin(): void {
    this.batch.begin();
  }

  end(): void {
    this.batch.end();
  }

  draw(team: Team, p: SoldierPose, y: number, heading: number): void {
    paintFor(team);
    this.batch.push(
      matrixOf(p.x, y, p.z, 1, 1, 1, 0, heading), this.row(p.clip, p.time), this.row(p.from, p.fromTime), p.blend, p.twist,
    );
  }

  private row(clip: ClipName, time: number): number {
    const c = this.model.clips[clip]!;
    const frame = Math.floor(time * CLIP_FPS);
    return c.row + (c.loop ? ((frame % c.frames) + c.frames) % c.frames : clamp(frame, 0, c.frames - 1));
  }
}
