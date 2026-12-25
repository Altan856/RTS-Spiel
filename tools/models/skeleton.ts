/** Skelett des Soldaten und Umrechnung von Körperhaltungen in Knochendrehungen. */
import * as THREE from 'three';
import type { P3 } from './mesh.ts';

export const BONES = [
  'root', 'hips', 'spine', 'chest', 'head',
  'upperArmL', 'lowerArmL', 'handL', 'upperArmR', 'lowerArmR', 'handR',
  'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'weapon',
] as const;
export type Bone = (typeof BONES)[number];
export const boneIndex = (b: Bone): number => BONES.indexOf(b);

/** Ruhelage im Raum: aufrecht, Arme hängen. Blick nach +z, links ist +x. */
const REST: Record<Bone, P3> = {
  root: [0, 0, 0], hips: [0, 1.12, 0], spine: [0, 1.26, 0], chest: [0, 1.48, 0], head: [0, 1.86, 0.01],
  upperArmL: [0.265, 1.74, 0], lowerArmL: [0.265, 1.39, 0], handL: [0.265, 1.06, 0],
  upperArmR: [-0.265, 1.74, 0], lowerArmR: [-0.265, 1.39, 0], handR: [-0.265, 1.06, 0],
  thighL: [0.12, 1.1, 0], shinL: [0.12, 0.6, 0], footL: [0.12, 0.12, 0],
  thighR: [-0.12, 1.1, 0], shinR: [-0.12, 0.6, 0], footR: [-0.12, 0.12, 0],
  weapon: [0, 1.3, 0.4],
};
const PARENT: Record<Bone, Bone | null> = {
  root: null, hips: 'root', spine: 'hips', chest: 'spine', head: 'chest',
  upperArmL: 'chest', lowerArmL: 'upperArmL', handL: 'lowerArmL', upperArmR: 'chest', lowerArmR: 'upperArmR', handR: 'lowerArmR',
  thighL: 'hips', shinL: 'thighL', footL: 'shinL', thighR: 'hips', shinR: 'thighR', footR: 'shinR', weapon: 'root',
};
export const restOf = (b: Bone): THREE.Vector3 => new THREE.Vector3(...REST[b]);
export const rigBones = BONES.map((name) => ({ name, parent: PARENT[name] ? boneIndex(PARENT[name]) : -1, position: restOf(name) }));

const THIGH = 0.5;
const SHIN = 0.48;
const UPPER_ARM = 0.35;
const LOWER_ARM = 0.33;

/** Griffe am Gewehr, relativ zum Waffenknochen (Lauf zeigt nach +z). */
export const GRIP_RIGHT: P3 = [0, -0.05, 0.0];
export const GRIP_LEFT: P3 = [0, -0.02, 0.46];

/** Körperhaltung. Alle Winkel in Bogenmaß, Lagen in Einheiten. */
export interface Pose {
  hips: P3;
  hipsRot: P3;
  spine: P3;
  chest: P3;
  head: P3;
  /** Waffe: Lage und Drehung im Raum des Brustkorbs oder im Modellraum. */
  weapon: P3;
  weaponRot: P3;
  weaponSpace: 'chest' | 'model';
  /** 1 = Hand am Gewehr, 0 = Hand an `hand…` (Modellraum). */
  holdL: number;
  holdR: number;
  handL: P3;
  handR: P3;
  /** Knöchel und Neigung der Füße (positiv = Spitze nach unten). */
  footL: P3;
  footR: P3;
  footPitchL: number;
  footPitchR: number;
  footYawL: number;
  footYawR: number;
  /** Richtung, in die die Knie zeigen. */
  knee: P3;
}

const v = (p: P3): THREE.Vector3 => new THREE.Vector3(...p);
const qe = (r: P3): THREE.Quaternion => new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2], 'YXZ'));

export interface Solved {
  rotations: THREE.Quaternion[];
  positions: THREE.Vector3[];
  world: THREE.Matrix4[];
}

/** Gliedmaße aus zwei Knochen, die ein Ziel erreichen soll. `bend`: Richtung, in die das Gelenk ausweicht. */
function twoBone(
  start: THREE.Vector3, target: THREE.Vector3, a: number, b: number, bend: THREE.Vector3, flip: boolean,
): { upper: THREE.Quaternion; lower: THREE.Quaternion; joint: THREE.Vector3; end: THREE.Vector3 } {
  const dir = target.clone().sub(start);
  const d = Math.min(Math.max(dir.length(), Math.abs(a - b) + 0.01), a + b - 0.004);
  dir.normalize();
  const side = bend.clone().addScaledVector(dir, -bend.dot(dir));
  if (side.lengthSq() < 1e-6) side.set(0, 0, 1).addScaledVector(dir, -dir.z);
  side.normalize();
  const along = (a * a - b * b + d * d) / (2 * d);
  const out = Math.sqrt(Math.max(0, a * a - along * along));
  const joint = start.clone().addScaledVector(dir, along).addScaledVector(side, out);
  const end = start.clone().addScaledVector(dir, d);
  const hinge = flip ? new THREE.Vector3().crossVectors(dir, side) : new THREE.Vector3().crossVectors(side, dir);
  const basis = (from: THREE.Vector3, to: THREE.Vector3): THREE.Quaternion => {
    const y = from.clone().sub(to).normalize();
    const x = hinge.clone().addScaledVector(y, -hinge.dot(y)).normalize();
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
  };
  return { upper: basis(start, joint), lower: basis(joint, end), joint, end };
}

export function solve(p: Pose): Solved {
  const pos = new Map<Bone, THREE.Vector3>();
  const rot = new Map<Bone, THREE.Quaternion>();
  const child = (bone: Bone, parent: Bone, local: THREE.Quaternion): void => {
    pos.set(bone, restOf(bone).sub(restOf(parent)).applyQuaternion(rot.get(parent)!).add(pos.get(parent)!));
    rot.set(bone, rot.get(parent)!.clone().multiply(local));
  };
  pos.set('root', new THREE.Vector3());
  rot.set('root', new THREE.Quaternion());
  pos.set('hips', v(p.hips));
  rot.set('hips', qe(p.hipsRot));
  child('spine', 'hips', qe(p.spine));
  child('chest', 'spine', qe(p.chest));
  child('head', 'chest', qe(p.head));

  const chest = rot.get('chest')!;
  if (p.weaponSpace === 'chest') {
    pos.set('weapon', v(p.weapon).applyQuaternion(chest).add(pos.get('chest')!));
    rot.set('weapon', chest.clone().multiply(qe(p.weaponRot)));
  } else {
    pos.set('weapon', v(p.weapon));
    rot.set('weapon', qe(p.weaponRot));
  }

  const upAxis = new THREE.Vector3(0, 1, 0);
  for (const s of ['L', 'R'] as const) {
    const sign = s === 'L' ? 1 : -1;
    // Arm
    const shoulder = restOf(`upperArm${s}`).sub(restOf('chest')).applyQuaternion(chest).add(pos.get('chest')!);
    const grip = v(s === 'L' ? GRIP_LEFT : GRIP_RIGHT).applyQuaternion(rot.get('weapon')!).add(pos.get('weapon')!);
    const hand = v(p[`hand${s}`]).lerp(grip, p[`hold${s}`]);
    const elbow = new THREE.Vector3(sign * 0.55, -0.75, -0.35).applyQuaternion(chest);
    const arm = twoBone(shoulder, hand, UPPER_ARM, LOWER_ARM, elbow, true);
    pos.set(`upperArm${s}`, shoulder);
    rot.set(`upperArm${s}`, arm.upper);
    pos.set(`lowerArm${s}`, arm.joint);
    rot.set(`lowerArm${s}`, arm.lower);
    pos.set(`hand${s}`, arm.end);
    rot.set(`hand${s}`, arm.lower.clone().slerp(rot.get('weapon')!.clone().multiply(qe([-1.2, 0, 0])), 0.35 * p[`hold${s}`]));
    // Bein
    const hip = restOf(`thigh${s}`).sub(restOf('hips')).applyQuaternion(rot.get('hips')!).add(pos.get('hips')!);
    const knee = v(p.knee).applyQuaternion(rot.get('hips')!).add(new THREE.Vector3(sign * 0.12, 0, 0));
    const leg = twoBone(hip, v(p[`foot${s}`]), THIGH, SHIN, knee, false);
    pos.set(`thigh${s}`, hip);
    rot.set(`thigh${s}`, leg.upper);
    pos.set(`shin${s}`, leg.joint);
    rot.set(`shin${s}`, leg.lower);
    pos.set(`foot${s}`, leg.end);
    rot.set(`foot${s}`, new THREE.Quaternion().setFromAxisAngle(upAxis, p[`footYaw${s}`]).multiply(qe([p[`footPitch${s}`], 0, 0])));
  }

  const rotations: THREE.Quaternion[] = [];
  const positions: THREE.Vector3[] = [];
  const world: THREE.Matrix4[] = [];
  for (const bone of BONES) {
    const parent = PARENT[bone];
    const q = rot.get(bone)!;
    const at = pos.get(bone)!;
    world.push(new THREE.Matrix4().compose(at, q, new THREE.Vector3(1, 1, 1)));
    if (!parent) {
      rotations.push(q.clone());
      positions.push(at.clone());
      continue;
    }
    const inverse = rot.get(parent)!.clone().invert();
    rotations.push(inverse.clone().multiply(q).normalize());
    positions.push(at.clone().sub(pos.get(parent)!).applyQuaternion(inverse));
  }
  return { rotations, positions, world };
}
