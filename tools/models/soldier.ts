/** Soldaten mit Skelett: Schütze mit Gewehr, Raketentrupp mit Werfer. Höhe rund 2,25 Einheiten, Blick nach +z. */
import * as THREE from 'three';
import type { Rig } from './glb.ts';
import { type Kind, Mesh, type P2, type Paint } from './mesh.ts';
import type { ModelSource } from './model.ts';
import type { Livery } from './surface.ts';
import { type Bone, boneIndex, restOf, rigBones, solve } from './skeleton.ts';
import { CLIPS, RUN_STRIDE } from './soldierClips.ts';

const SIDES = [1, -1] as const;
const FPS = 30;
const GEAR = '#4a4634';
const BLACK = '#232323';

export type Weapon = 'gewehr' | 'werfer';

/** Ausrüstung je Land. */
const KITS = { usa: modernKit, china: fieldKit };

/** `country`: Ausrüstung und Farben eines Landes. */
export function soldier(name: string, weapon: Weapon, country?: { kit: keyof typeof KITS; livery: Livery }): ModelSource {
  const m = new Mesh();
  torso(m, weapon);
  head(m);
  for (const s of SIDES) limbs(m, s);
  if (country) KITS[country.kit](m);
  if (weapon === 'gewehr') rifle(m);
  else launcher(m);
  return {
    name,
    parts: [{ name: 'soldier', mesh: m, extras: { stride: RUN_STRIDE } }],
    rig: { bones: rigBones, clips: bakeClips() },
    surface: { resolution: 512, style: 'mensch', dustHeight: 0.75, dustAmount: 0.8, reach: 0.3, livery: country?.livery },
  };
}

const bone = (m: Mesh, b: Bone, kind: Kind, paint: Paint, shade = 1): Mesh => m.set({ bone: boneIndex(b), kind, paint, shade, skin: null });

/** Gewichte entlang der Höhe: Unter `joints[0]` gehört alles zum ersten Knochen, dazwischen wird weich übergeblendet. */
const bendAt = (bones: Bone[], joints: number[], soft: number) => (p: THREE.Vector3): { joints: P2; weight: number } => {
  let i = 0;
  while (i < joints.length - 1 && p.y > (joints[i]! + joints[i + 1]!) / 2) i++;
  return {
    joints: [boneIndex(bones[i + 1]!), boneIndex(bones[i]!)],
    weight: Math.min(1, Math.max(0, (p.y - joints[i]! + soft) / (2 * soft))),
  };
};

function torso(m: Mesh, weapon: Weapon): void {
  // Körper als ein Stück Stoff, das sich an Hüfte und Brust biegt
  m.set({ kind: 'stoff', paint: 'H', shade: 1, skin: bendAt(['hips', 'spine', 'chest'], [1.26, 1.46], 0.09) });
  m.tube([
    [0, 0.97, 0, 0.13, 0.11], [0, 1.03, 0, 0.19, 0.135], [0, 1.12, 0, 0.195, 0.14], [0, 1.22, 0, 0.17, 0.125], [0, 1.34, 0, 0.175, 0.125],
    [0, 1.48, 0, 0.2, 0.135], [0, 1.62, 0, 0.225, 0.135], [0, 1.72, 0, 0.215, 0.115], [0, 1.79, 0, 0.13, 0.09], [0, 1.83, 0.005, 0.085, 0.08],
  ], 14, { boxy: 2.4 });
  // Koppel mit Taschen
  bone(m, 'hips', 'stoff', GEAR, 0.75).tube([[0, 1.13, 0, 0.205, 0.15], [0, 1.19, 0, 0.2, 0.147]], 14, { boxy: 2.4 });
  for (const s of SIDES) m.box(0.07, 0.14, 0.12, { at: [s * 0.215, 1.04, 0.02], bevel: 0.025 });
  m.box(0.17, 0.12, 0.07, { at: [0, 1.06, -0.165], bevel: 0.025 });
  bone(m, 'hips', 'metall', BLACK).box(0.05, 0.045, 0.02, { at: [0, 1.14, 0.15], bevel: 0.006 });
  // Plattenträger mit Magazintaschen
  bone(m, 'chest', 'stoff', 'D', 0.9).tube([
    [0, 1.33, 0, 0.19, 0.15], [0, 1.37, 0, 0.21, 0.172], [0, 1.6, 0, 0.225, 0.175], [0, 1.69, 0, 0.18, 0.16], [0, 1.72, 0, 0.15, 0.14],
  ], 14, { boxy: 3.4 });
  bone(m, 'chest', 'stoff', GEAR);
  for (const x of [-0.105, 0, 0.105]) {
    m.set({ shade: 0.9 }).box(0.092, 0.15, 0.055, { at: [x, 1.38, 0.185], bevel: 0.018 });
    m.set({ shade: 0.75 }).box(0.096, 0.05, 0.062, { at: [x, 1.49, 0.185], bevel: 0.015 });
  }
  m.set({ shade: 0.85 }).box(0.11, 0.1, 0.05, { at: [0.09, 1.57, 0.178], bevel: 0.018 });
  for (const s of SIDES) m.set({ shade: 0.8 }).box(0.065, 0.035, 0.3, { at: [s * 0.13, 1.735, 0], rot: [0, 0, -s * 0.25], bevel: 0.012 });
  // Funkgerät mit Antenne
  bone(m, 'chest', 'metall', BLACK).box(0.06, 0.13, 0.05, { at: [-0.13, 1.58, 0.17], bevel: 0.012 }).rod([-0.15, 1.7, 0.17], [-0.17, 1.98, 0.13], 0.006, 4);
  if (weapon === 'gewehr') {
    bone(m, 'chest', 'stoff', 'H', 0.88).box(0.3, 0.34, 0.15, { at: [0, 1.36, -0.235], top: [0.9, 0.75], bevel: 0.055 });
    m.set({ paint: GEAR }).box(0.2, 0.13, 0.06, { at: [0, 1.39, -0.33], bevel: 0.028 });
    m.tube([[-0.17, 0, 0, 0.055, 0.055], [-0.17, 0.34, 0, 0.055, 0.055]], 8, { at: [0.17, 1.735, -0.225], rot: [0, 0, Math.PI / 2] });
  } else {
    // Köcher mit drei Raketen
    bone(m, 'chest', 'stoff', GEAR, 0.85).box(0.34, 0.4, 0.13, { at: [0, 1.3, -0.24], bevel: 0.035 });
    for (const x of [-0.105, 0, 0.105]) {
      bone(m, 'chest', 'lack', '#4b4f38').cylinder(0.042, 0.042, 0.5, 8, { at: [x, 1.34, -0.25] });
      bone(m, 'chest', 'lack', '#4b4f38').cylinder(0.055, 0.012, 0.16, 8, { at: [x, 1.84, -0.25] });
      bone(m, 'chest', 'metall', '#8a7a3c').cylinder(0.043, 0.043, 0.025, 8, { at: [x, 1.8, -0.25], bevel: 0 });
    }
  }
}

function head(m: Mesh): void {
  const y = 1.84;
  bone(m, 'chest', 'stoff', GEAR, 0.8).tube([[0, 1.76, 0.005, 0.12, 0.11], [0, 1.81, 0.01, 0.105, 0.1], [0, 1.86, 0.01, 0.075, 0.075]], 10);
  bone(m, 'head', 'haut', '#b58563').tube([
    [0, y, 0.015, 0.06, 0.065], [0, y + 0.05, 0.03, 0.075, 0.09], [0, y + 0.11, 0.03, 0.092, 0.108], [0, y + 0.19, 0.02, 0.1, 0.115], [0, y + 0.26, 0.01, 0.095, 0.11],
  ], 12);
  m.box(0.03, 0.05, 0.03, { at: [0, y + 0.115, 0.13], bevel: 0.01 });
  for (const s of SIDES) m.box(0.02, 0.055, 0.035, { at: [s * 0.1, y + 0.12, 0.01], bevel: 0.008 });
  // Schutzbrille
  bone(m, 'head', 'glas', '#14181a').box(0.165, 0.055, 0.035, { at: [0, y + 0.155, 0.112], bevel: 0.016 });
  // Kinnriemen
  bone(m, 'head', 'stoff', BLACK).tube([[0, y + 0.035, 0.03, 0.082, 0.098], [0, y + 0.055, 0.03, 0.088, 0.104]], 12);
  // Helm mit Tarnbezug, Nachtsichthalter und schmalem Streifen in Teamfarbe
  const shell: P2[] = [[0.135, 0], [0.148, 0.02], [0.15, 0.06], [0.137, 0.115], [0.1, 0.16], [0.05, 0.182], [0, 0.187]];
  bone(m, 'head', 'stoff', 'H', 1.02).lathe(shell, 16, { at: [0, y + 0.185, 0.0] });
  bone(m, 'head', 'stoff', 'D', 0.8).lathe([[0.13, 0.004], [0.152, 0.002], [0.15, 0.02]], 16, { at: [0, y + 0.18, 0.0] });
  for (const s of SIDES) bone(m, 'head', 'lack', GEAR, 0.8).box(0.03, 0.09, 0.1, { at: [s * 0.13, y + 0.12, -0.02], bevel: 0.014 });
  bone(m, 'head', 'stoff', 'D', 0.8).box(0.18, 0.08, 0.04, { at: [0, y + 0.12, -0.115], bevel: 0.018 });
  bone(m, 'head', 'metall', BLACK).box(0.05, 0.045, 0.025, { at: [0, y + 0.25, 0.142], bevel: 0.008 });
  bone(m, 'head', 'lack', 'T').lathe([[0.1515, 0], [0.1475, 0.024]], 16, { at: [0, y + 0.232, 0] });
}

function limbs(m: Mesh, s: 1 | -1): void {
  const side = s > 0 ? 'L' : 'R';
  const leg = s * 0.12;
  m.set({ kind: 'stoff', paint: 'H', shade: 0.96, skin: bendAt([`shin${side}`, `thigh${side}`], [0.6], 0.09) });
  m.tube([
    [leg, 0.2, 0, 0.066, 0.072], [leg, 0.27, 0, 0.082, 0.088], [leg, 0.4, -0.01, 0.084, 0.094], [leg, 0.53, 0, 0.074, 0.084], [leg, 0.6, 0.005, 0.077, 0.088],
    [leg, 0.67, 0.005, 0.08, 0.092], [leg, 0.82, 0, 0.096, 0.108], [leg, 1.0, 0, 0.108, 0.122], [leg, 1.12, 0, 0.1, 0.115],
  ], 10);
  bone(m, `shin${side}`, 'lack', GEAR, 0.7).box(0.115, 0.15, 0.05, { at: [leg, 0.53, 0.085], top: [0.85, 0.7], bevel: 0.024 });
  bone(m, `thigh${side}`, 'stoff', GEAR, 0.85).box(0.05, 0.17, 0.13, { at: [leg + s * 0.105, 0.76, 0], bevel: 0.02 });
  // Stiefel
  bone(m, `shin${side}`, 'leder', '#3a2e22').tube([[leg, 0.09, -0.01, 0.07, 0.085], [leg, 0.2, -0.005, 0.072, 0.082], [leg, 0.29, 0, 0.078, 0.086]], 10);
  bone(m, `foot${side}`, 'leder', '#3a2e22').box(0.135, 0.105, 0.31, { at: [leg, 0.015, 0.055], top: [0.8, 0.72], shift: [0, -0.03], bevel: 0.035 });
  bone(m, `foot${side}`, 'gummi', '#1b1917').box(0.145, 0.03, 0.325, { at: [leg, 0, 0.055], bevel: 0.01 });
  // Arm
  const arm = s * 0.265;
  m.set({ kind: 'stoff', paint: 'H', shade: 1, skin: bendAt([`lowerArm${side}`, `upperArm${side}`], [1.39], 0.07) });
  m.tube([
    [arm, 1.1, 0, 0.042, 0.045], [arm, 1.15, 0, 0.052, 0.055], [arm, 1.26, 0, 0.06, 0.064], [arm, 1.36, 0, 0.058, 0.063], [arm, 1.42, 0, 0.06, 0.064],
    [arm, 1.54, 0, 0.067, 0.072], [arm, 1.66, 0, 0.076, 0.082], [arm - s * 0.01, 1.74, 0, 0.07, 0.078], [arm - s * 0.04, 1.785, 0, 0.035, 0.045],
  ], 10);
  bone(m, `lowerArm${side}`, 'lack', GEAR, 0.7).box(0.1, 0.085, 0.05, { at: [arm, 1.34, -0.06], bevel: 0.02 });
  bone(m, `hand${side}`, 'leder', '#2f2c26').tube([[arm, 0.94, 0.012, 0.03, 0.04], [arm, 0.98, 0.012, 0.042, 0.052], [arm, 1.05, 0.005, 0.042, 0.05], [arm, 1.12, 0, 0.046, 0.049]], 8, { boxy: 3 });
  // Armbinde in Teamfarbe
  bone(m, `upperArm${side}`, 'stoff', 'T').tube([[arm, 1.555, 0, 0.075, 0.08], [arm, 1.63, 0, 0.08, 0.086]], 10, { open: true });
}

/** Zusätzliche Ausrüstung der US-Soldaten: Nachtsichtgerät, Gehörschutz mit Mikrofon, Schulterplatten, Tablet, Knieschoner, Rückenpack mit Antenne. */
function modernKit(m: Mesh): void {
  const y = 1.84;
  const TAN = '#9a8560';
  // Hochgeklapptes Nachtsichtgerät mit vier Röhren
  bone(m, 'head', 'metall', '#1c1f21').box(0.07, 0.05, 0.06, { at: [0, y + 0.3, 0.15], bevel: 0.01 });
  for (const x of [-0.06, -0.022, 0.022, 0.06]) bone(m, 'head', 'metall', '#1c1f21').cylinder(0.019, 0.022, 0.1, 9, { at: [x, y + 0.345, 0.13], rot: [0.9, 0, 0] });
  for (const s of SIDES) {
    bone(m, 'head', 'lack', '#4d4a3c').lathe([[0.052, 0], [0.05, 0.03], [0.03, 0.04]], 12, { at: [s * 0.128, y + 0.13, 0], rot: [0, 0, (-s * Math.PI) / 2] });
    // Schienen am Helm, Schulterplatten mit Landesstreifen
    bone(m, 'head', 'metall', '#1c1f21').box(0.018, 0.03, 0.13, { at: [s * 0.146, y + 0.215, 0], bevel: 0.004 });
    const [side, arm] = [s > 0 ? 'L' : 'R', s * 0.285] as const;
    bone(m, `upperArm${side}`, 'stoff', TAN).box(0.09, 0.17, 0.19, { at: [arm, 1.63, 0], rot: [0, 0, -s * 0.18], bevel: 0.035 });
    bone(m, `upperArm${side}`, 'stoff', 'T').box(0.02, 0.07, 0.11, { at: [arm + s * 0.045, 1.68, 0], rot: [0, 0, -s * 0.18], bevel: 0.006 });
    bone(m, `shin${side}`, 'lack', '#3b3a34').box(0.125, 0.16, 0.06, { at: [s * 0.12, 0.525, 0.092], top: [0.8, 0.65], bevel: 0.03 });
    bone(m, `thigh${side}`, 'stoff', TAN, 0.9).box(0.06, 0.2, 0.16, { at: [s * 0.23, 0.8, 0.01], bevel: 0.025 });
  }
  bone(m, 'head', 'metall', '#1c1f21').rod([-0.13, y + 0.1, 0.03], [-0.05, y + 0.05, 0.135], 0.007, 4);
  // Tablet auf der Brust, Rückenpack mit Trinkschlauch und zwei Antennen
  bone(m, 'chest', 'metall', '#1c1f21').box(0.13, 0.09, 0.02, { at: [-0.02, 1.6, 0.185], rot: [-0.5, 0, 0], bevel: 0.006 });
  bone(m, 'chest', 'licht', '#7fdcff').set({ glow: 0.6 }).box(0.11, 0.07, 0.005, { at: [-0.02, 1.612, 0.197], rot: [-0.5, 0, 0], bevel: 0 }).set({ glow: 0 });
  bone(m, 'chest', 'stoff', TAN, 0.92).box(0.3, 0.42, 0.13, { at: [0, 1.36, -0.26], top: [0.88, 0.8], bevel: 0.045 });
  bone(m, 'chest', 'metall', '#1c1f21').rod([0.1, 1.74, -0.27], [0.13, 2.2, -0.3], 0.007, 4).rod([-0.1, 1.74, -0.27], [-0.12, 1.98, -0.29], 0.007, 4);
}

/** Zusätzliche Ausrüstung der chinesischen Soldaten: Schutzbrille auf dem Helm, breite Brusttaschen, Schlafrolle, Feldspaten, Armbinde. */
function fieldKit(m: Mesh): void {
  const y = 1.84;
  const GREEN = '#59633c';
  bone(m, 'head', 'gummi', '#1b1d1a').box(0.2, 0.06, 0.05, { at: [0, y + 0.24, 0.135], rot: [-0.35, 0, 0], bevel: 0.015 });
  bone(m, 'head', 'glas', '#3a2c14').box(0.17, 0.042, 0.02, { at: [0, y + 0.25, 0.165], rot: [-0.35, 0, 0], bevel: 0.006 });
  // Umlaufender Helmrand mit Tarnband
  bone(m, 'head', 'stoff', GREEN, 0.8).tube([[0, y + 0.165, -0.005, 0.158, 0.178], [0, y + 0.2, -0.005, 0.152, 0.172]], 16, {});
  for (const s of SIDES) {
    const [side, arm] = [s > 0 ? 'L' : 'R', s * 0.285] as const;
    bone(m, `upperArm${side}`, 'stoff', 'T').box(0.135, 0.08, 0.15, { at: [arm - s * 0.012, 1.55, 0], rot: [0, 0, -s * 0.18], bevel: 0.03 });
    bone(m, `shin${side}`, 'stoff', GREEN, 0.85).box(0.13, 0.17, 0.05, { at: [s * 0.12, 0.525, 0.09], top: [0.85, 0.7], bevel: 0.025 });
    bone(m, 'chest', 'stoff', GREEN, 0.92).box(0.1, 0.17, 0.08, { at: [s * 0.13, 1.38, 0.2], bevel: 0.025 });
    bone(m, `thigh${side}`, 'stoff', GREEN, 0.8).box(0.06, 0.18, 0.15, { at: [s * 0.23, 0.8, 0.01], bevel: 0.025 });
  }
  bone(m, 'chest', 'stoff', '#6d6a47').tube([[-0.25, 0, 0, 0.075, 0.075], [0.25, 0, 0, 0.075, 0.075]], 10, { at: [0.0, 1.76, -0.27], rot: [0, 0, 0] });
  bone(m, 'chest', 'stoff', GREEN, 0.95).box(0.34, 0.36, 0.17, { at: [0, 1.36, -0.27], top: [0.9, 0.82], bevel: 0.05 });
  bone(m, 'chest', 'holz', '#6b5232').box(0.035, 0.34, 0.035, { at: [0.2, 1.34, -0.3], bevel: 0.008 });
  bone(m, 'chest', 'metall', '#2c2f2c').box(0.12, 0.15, 0.02, { at: [0.2, 1.22, -0.31], bevel: 0.01 });
}

/** Sturmgewehr. Der Waffenknochen sitzt am Pistolengriff, der Lauf zeigt nach +z. */
function rifle(m: Mesh): void {
  const along = { rot: [Math.PI / 2, 0, 0] as const, bevel: 0 };
  weaponSpace(m, () => {
    bone(m, 'weapon', 'metall', BLACK).box(0.045, 0.085, 0.36, { at: [0, 0, 0.1], bevel: 0.01 });
    m.box(0.036, 0.11, 0.045, { at: [0, -0.11, 0], rot: [0.3, 0, 0], bevel: 0.01 }).box(0.032, 0.16, 0.06, { at: [0, -0.15, 0.16], rot: [-0.22, 0, 0], bevel: 0.008 });
    m.cylinder(0.018, 0.018, 0.17, 7, { at: [0, 0.045, -0.22], ...along }).box(0.04, 0.12, 0.05, { at: [0, -0.03, -0.25], bevel: 0.012 });
    bone(m, 'weapon', 'lack', '#45443a').box(0.056, 0.066, 0.27, { at: [0, 0.01, 0.42], bevel: 0.016 });
    bone(m, 'weapon', 'metall', BLACK).cylinder(0.013, 0.013, 0.3, 6, { at: [0, 0.045, 0.55], ...along }).cylinder(0.021, 0.021, 0.08, 7, { at: [0, 0.045, 0.83], ...along });
    m.box(0.03, 0.014, 0.5, { at: [0, 0.084, 0.24], bevel: 0 }).cylinder(0.024, 0.024, 0.15, 8, { at: [0, 0.125, 0.05], ...along }).box(0.022, 0.04, 0.06, { at: [0, 0.09, 0.12], bevel: 0 });
    bone(m, 'weapon', 'glas', '#1d3b48').cylinder(0.02, 0.02, 0.006, 8, { at: [0, 0.125, 0.2], ...along });
  });
}

/** Raketenwerfer auf der rechten Schulter, am selben Griffpunkt wie das Gewehr. */
function launcher(m: Mesh): void {
  const along = { rot: [Math.PI / 2, 0, 0] as const, bevel: 0 };
  const y = 0.17;
  weaponSpace(m, () => {
    bone(m, 'weapon', 'lack', '#4a4e36').cylinder(0.062, 0.062, 1.15, 12, { at: [-0.03, y, -0.6], ...along });
    bone(m, 'weapon', 'metall', BLACK).cylinder(0.1, 0.066, 0.17, 12, { at: [-0.03, y, -0.76], ...along }).cylinder(0.072, 0.072, 0.05, 12, { at: [-0.03, y, 0.5], ...along });
    m.cylinder(0.068, 0.068, 0.04, 12, { at: [-0.03, y, -0.1], ...along }).cylinder(0.055, 0.055, 0.01, 12, { at: [-0.03, y, -0.77], ...along });
    m.box(0.036, 0.13, 0.05, { at: [0, -0.1, 0], rot: [0.25, 0, 0], bevel: 0.01 }).box(0.04, 0.05, 0.16, { at: [0, 0.05, 0.02], bevel: 0.01 }).box(0.036, 0.15, 0.045, { at: [0, -0.04, 0.44], bevel: 0.01 });
    m.box(0.06, 0.1, 0.13, { at: [0.06, y + 0.01, 0.12], bevel: 0.016 });
    bone(m, 'weapon', 'glas', '#1d3b48').box(0.04, 0.05, 0.008, { at: [0.06, y + 0.035, 0.19], bevel: 0 });
    // Rakete im Rohr
    bone(m, 'weapon', 'lack', '#5a5b3c').cylinder(0.082, 0.02, 0.24, 10, { at: [-0.03, y, 0.6], ...along }).cylinder(0.04, 0.082, 0.07, 10, { at: [-0.03, y, 0.53], ...along });
  });
}

function weaponSpace(m: Mesh, draw: () => void): void {
  const at = restOf('weapon');
  m.group({ at: [at.x, at.y, at.z] }, draw);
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
