/** Soldat „Schütze“ mit Skelett. Höhe rund 2,3 Einheiten, Blick nach +z. */
import * as THREE from 'three';
import type { Part, Rig } from './glb.ts';
import { bakeOcclusion, Mesh, type P2 } from './mesh.ts';
import { type Bone, boneIndex, restOf, rigBones, solve } from './skeleton.ts';
import { CLIPS, RUN_STRIDE } from './soldierClips.ts';

const UNIFORM = 'D';
const GEAR = 'H';
const BOOTS = '#2c2621';
const SKIN = '#c99872';
const GLOVE = '#2b2d2e';
const GUN = '#1f2224';
const SIDES = [1, -1] as const;
const FPS = 30;

export function soldier(): { parts: Part[]; rig: Rig } {
  const m = new Mesh();
  body(m);
  for (const s of SIDES) limbs(m, s);
  rifle(m);
  const blockers = new Mesh();
  // Das Gewehr liegt in der Ruhelage im Nichts und wirft dort keinen Schatten.
  blockers.v.push(...m.v.filter((v) => v.joints[0] !== boneIndex('weapon')));
  m.dusty(0, 0.75, 0.55);
  bakeOcclusion([m], [blockers], { reach: 0.4, strength: 0.7 });
  return { parts: [{ name: 'soldier', mesh: m, extras: { stride: RUN_STRIDE } }], rig: { bones: rigBones, clips: bakeClips() } };
}

const bone = (m: Mesh, b: Bone, paint: string, shade = 1): Mesh => m.set({ bone: boneIndex(b), paint, shade, skin: null });

function body(m: Mesh): void {
  // Becken und Koppel
  bone(m, 'hips', UNIFORM).box(0.46, 0.24, 0.3, { at: [0, 1.02, 0], top: [0.94, 1], bevel: 0.05 });
  bone(m, 'hips', GLOVE).box(0.49, 0.07, 0.33, { at: [0, 1.2, 0], bevel: 0.02 });
  for (const s of SIDES) bone(m, 'hips', GEAR, 0.85).box(0.09, 0.16, 0.15, { at: [s * 0.25, 1.05, 0.03], bevel: 0.025 });
  bone(m, 'hips', GEAR, 0.8).box(0.2, 0.13, 0.1, { at: [0, 1.08, -0.19], bevel: 0.03 });
  // Bauch
  bone(m, 'spine', UNIFORM).box(0.42, 0.28, 0.27, { at: [0, 1.22, 0], top: [1.1, 1.05], bevel: 0.05 });
  // Weste in Teamfarbe mit Magazintaschen
  bone(m, 'chest', 'T').box(0.5, 0.44, 0.32, { at: [0, 1.42, 0.01], top: [1.02, 0.86], bevel: 0.07 });
  bone(m, 'chest', GEAR).box(0.4, 0.19, 0.06, { at: [0, 1.45, 0.18], bevel: 0.02 });
  for (const x of [-0.13, 0, 0.13]) bone(m, 'chest', GEAR, 0.88).box(0.11, 0.17, 0.07, { at: [x, 1.44, 0.2], bevel: 0.022 });
  bone(m, 'chest', GEAR, 0.9);
  for (const s of SIDES) {
    m.box(0.09, 0.05, 0.34, { at: [s * 0.16, 1.85, 0], bevel: 0.015 });
    // Schulterstücke in Teamfarbe
    bone(m, `upperArm${s > 0 ? 'L' : 'R'}`, 'T').box(0.2, 0.17, 0.24, { at: [s * 0.37, 1.69, 0], top: [0.8, 0.85], bevel: 0.05 });
    bone(m, 'chest', GEAR, 0.9);
  }
  // Rucksack mit Rolle und Funkgerät
  bone(m, 'chest', GEAR, 0.95).box(0.42, 0.42, 0.2, { at: [0, 1.4, -0.25], top: [0.92, 0.8], bevel: 0.06 });
  bone(m, 'chest', '#7d6f4e').cylinder(0.075, 0.075, 0.46, 8, { at: [0.23, 1.86, -0.24], rot: [0, 0, Math.PI / 2] });
  bone(m, 'chest', GUN).box(0.09, 0.2, 0.08, { at: [-0.18, 1.72, -0.22], bevel: 0.02 }).rod([-0.18, 1.9, -0.22], [-0.2, 2.36, -0.26], 0.009, 4);
  // Hals, Kopf, Helm, Brille
  bone(m, 'head', SKIN).cylinder(0.085, 0.08, 0.12, 8, { at: [0, 1.84, 0.01] });
  m.box(0.25, 0.27, 0.27, { at: [0, 1.92, 0.03], top: [1.02, 1], bevel: 0.07 });
  bone(m, 'head', SKIN, 0.9).box(0.05, 0.07, 0.04, { at: [0, 1.99, 0.17], bevel: 0.015 });
  bone(m, 'head', '#16191b').box(0.25, 0.085, 0.05, { at: [0, 2.035, 0.155], bevel: 0.025 });
  bone(m, 'head', GLOVE).box(0.26, 0.05, 0.12, { at: [0, 1.91, 0.08], bevel: 0.02 });
  const helmet: P2[] = [[0.215, 0], [0.222, 0.05], [0.205, 0.13], [0.15, 0.2], [0.07, 0.235], [0, 0.24]];
  bone(m, 'head', GEAR, 1.05).lathe(helmet, 14, { at: [0, 2.09, 0.0] });
  bone(m, 'head', GEAR, 0.8).lathe([[0.2, 0], [0.24, 0.012], [0.222, 0.05]], 14, { at: [0, 2.075, 0.0] });
  bone(m, 'head', GEAR, 0.72).box(0.3, 0.13, 0.08, { at: [0, 1.99, -0.17], bevel: 0.03 });
  for (const s of SIDES) m.box(0.05, 0.14, 0.14, { at: [s * 0.2, 1.98, -0.02], bevel: 0.02 });
  bone(m, 'head', GUN).box(0.08, 0.06, 0.05, { at: [0, 2.17, 0.2], bevel: 0.015 });
  bone(m, 'head', 'T').lathe([[0.226, 0], [0.219, 0.035]], 14, { at: [0, 2.145, 0] });
}

function limbs(m: Mesh, s: 1 | -1): void {
  const side = s > 0 ? 'L' : 'R';
  // Bein: durchgehender Schlauch, am Knie weich gebunden
  tube(m, UNIFORM, [`thigh${side}`, `shin${side}`], 0.6, 0.09, s * 0.16, [
    [1.13, 0.125, 0.14], [1.0, 0.13, 0.145], [0.8, 0.112, 0.125], [0.67, 0.098, 0.112], [0.6, 0.096, 0.112], [0.53, 0.092, 0.105], [0.38, 0.1, 0.112], [0.26, 0.085, 0.095],
  ], 0);
  bone(m, `shin${side}`, GEAR, 0.75).box(0.17, 0.19, 0.08, { at: [s * 0.16, 0.51, 0.095], top: [0.9, 0.8], bevel: 0.03 });
  bone(m, `thigh${side}`, GEAR, 0.85).box(0.08, 0.2, 0.17, { at: [s * 0.29, 0.78, 0], bevel: 0.025 });
  // Stiefel
  bone(m, `shin${side}`, BOOTS).box(0.19, 0.24, 0.22, { at: [s * 0.16, 0.1, -0.005], bevel: 0.05 });
  bone(m, `foot${side}`, BOOTS).box(0.19, 0.13, 0.38, { at: [s * 0.16, 0.0, 0.07], top: [0.9, 0.8], shift: [0, -0.03], bevel: 0.04 });
  bone(m, `foot${side}`, '#151311').box(0.2, 0.04, 0.4, { at: [s * 0.16, 0, 0.07], bevel: 0.01 });
  // Arm
  tube(m, UNIFORM, [`upperArm${side}`, `lowerArm${side}`], 1.43, 0.08, s * 0.35, [
    [1.82, 0.085, 0.09], [1.74, 0.1, 0.105], [1.58, 0.088, 0.092], [1.48, 0.08, 0.085], [1.43, 0.08, 0.085], [1.37, 0.078, 0.082], [1.27, 0.076, 0.08], [1.15, 0.06, 0.064],
  ], 0);
  bone(m, `lowerArm${side}`, GEAR, 0.8).box(0.15, 0.09, 0.15, { at: [s * 0.35, 1.37, -0.05], bevel: 0.035 });
  bone(m, `hand${side}`, GLOVE).box(0.11, 0.15, 0.13, { at: [s * 0.35, 0.99, 0.01], bevel: 0.035 });
}

/** Achteckiger Schlauch durch die Ringe (Höhe, Radius x, Radius z). Um das Gelenk herum teilen sich zwei Knochen die Punkte. */
function tube(m: Mesh, paint: string, bones: [Bone, Bone], jointY: number, soft: number, x: number, rings: [number, number, number][], z: number): void {
  const joints = [boneIndex(bones[0]), boneIndex(bones[1])] as const;
  m.set({
    paint, shade: 1,
    skin: (p) => ({ joints, weight: Math.min(1, Math.max(0, (p.y - jointY + soft) / (2 * soft))) }),
  });
  const profile = [...rings].reverse().map(([y, rx]) => [rx, y] as P2);
  const start = m.v.length;
  m.lathe(profile, 8, { at: [x, 0, z] });
  m.lathe([[rings[0]![1], rings[0]![0]], [0, rings[0]![0] + 0.03]], 8, { at: [x, 0, z] });
  // Von der Seite etwas dicker als von vorn
  const depth = rings.reduce((a, r) => a + r[2] / r[1], 0) / rings.length;
  for (const v of m.v.slice(start)) v.p.z *= depth;
  m.set({ skin: null });
}

/** Sturmgewehr. Der Waffenknochen sitzt am Pistolengriff, der Lauf zeigt nach +z. */
function rifle(m: Mesh): void {
  const at = restOf('weapon');
  m.group({ at: [at.x, at.y, at.z] }, () => {
    bone(m, 'weapon', GUN).box(0.06, 0.11, 0.42, { at: [0, -0.01, 0.12], bevel: 0.015 });
    m.box(0.05, 0.13, 0.06, { at: [0, -0.13, 0.0], rot: [0.3, 0, 0], bevel: 0.015 });
    m.box(0.045, 0.19, 0.08, { at: [0, -0.18, 0.2], rot: [-0.2, 0, 0], bevel: 0.012 });
    // Schulterstütze
    m.box(0.045, 0.05, 0.2, { at: [0, 0.02, -0.18], bevel: 0.01 }).box(0.055, 0.15, 0.06, { at: [0, -0.06, -0.29], bevel: 0.015 });
    bone(m, 'weapon', '#3a3f3b').box(0.075, 0.085, 0.3, { at: [0, 0.005, 0.48], bevel: 0.02 });
    bone(m, 'weapon', GUN).cylinder(0.018, 0.018, 0.3, 6, { at: [0, 0.05, 0.62], rot: [Math.PI / 2, 0, 0], bevel: 0 });
    m.cylinder(0.03, 0.03, 0.09, 6, { at: [0, 0.05, 0.9], rot: [Math.PI / 2, 0, 0], bevel: 0 });
    // Zielfernrohr
    m.cylinder(0.032, 0.032, 0.2, 7, { at: [0, 0.15, 0.04], rot: [Math.PI / 2, 0, 0], bevel: 0 }).box(0.03, 0.05, 0.08, { at: [0, 0.09, 0.14], bevel: 0 });
    bone(m, 'weapon', '#2d6f8a').cylinder(0.025, 0.025, 0.01, 7, { at: [0, 0.15, 0.24], rot: [Math.PI / 2, 0, 0], bevel: 0 });
  });
}

function bakeClips(): Rig['clips'] {
  return CLIPS.map((clip) => {
    const count = Math.round(clip.duration * FPS) + 1;
    const frames = Array.from({ length: count }, (_, i) => solve(clip.pose(Math.min(clip.duration, i / FPS))));
    // Drehungen ohne Vorzeichensprung, sonst dreht sich beim Überblenden ein Gelenk falsch herum
    for (let i = 1; i < count; i++) {
      frames[i]!.rotations.forEach((q, b) => {
        if (q.dot(frames[i - 1]!.rotations[b]!) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      });
    }
    return {
      name: clip.name, extras: { loop: clip.loop, duration: clip.duration },
      times: frames.map((_, i) => i / FPS), rotations: frames.map((f) => f.rotations), positions: frames.map((f) => f.positions),
    };
  });
}

/** Prüft, dass kein Körperteil im Boden steckt. Liefert den tiefsten Punkt je Bewegung. */
export function lowestPoints(m: Mesh): string {
  const rest = rigBones.map((b) => b.position);
  return CLIPS.map((clip) => {
    let low = Infinity;
    let when = 0;
    for (let i = 0; i <= clip.duration * FPS; i++) {
      const { world } = solve(clip.pose(i / FPS));
      for (const v of m.v) {
        const p = new THREE.Vector3();
        v.joints.forEach((j, k) => {
          const w = k ? 1 - v.weight : v.weight;
          if (w) p.addScaledVector(v.p.clone().sub(rest[j]!).applyMatrix4(world[j]!), w);
        });
        if (p.y < low) [low, when] = [p.y, i / FPS];
      }
    }
    return `${clip.name} ${low.toFixed(2)} bei ${when.toFixed(2)} s`;
  }).join(', ');
}
