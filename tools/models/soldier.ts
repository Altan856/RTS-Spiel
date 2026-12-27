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

export type Weapon = 'gewehr' | 'werfer' | 'scharf' | 'rohr' | 'koffer' | 'tasche' | 'schwer' | 'chef' | 'keine';

/** Ausrüstung je Land. */
const KITS = { usa: modernKit, china: fieldKit, grf: rebelKit, bau: workKit } satisfies Record<string, (m: Mesh, weapon: Weapon, cloth?: string) => void>;
/** Besonderheiten einer Truppengattung, zusätzlich zur Waffe. */
const ROLES: Partial<Record<Weapon, (m: Mesh, kit?: keyof typeof KITS) => void>> = { scharf: ghillie, koffer: medic, tasche: engineer, schwer: commando, chef: officer, rohr: shellPack };
const WEAPONS: Record<Weapon, (m: Mesh) => void> = { gewehr: rifle, werfer: launcher, scharf: sniperRifle, rohr: mortarTube, koffer: medicCase, tasche: breacher, schwer: heavyGun, chef: rifle, keine: hammer };

/** `country`: Ausrüstung und Farben eines Landes. */
export function soldier(name: string, weapon: Weapon, country?: { kit: keyof typeof KITS; livery: Livery; cloth?: string; wrapped?: boolean }): ModelSource {
  const m = new Mesh();
  torso(m, weapon);
  if (country?.wrapped ?? country?.kit === 'grf') wrappedHead(m, weapon);
  else head(m, weapon);
  for (const s of SIDES) limbs(m, s);
  if (country) KITS[country.kit](m, weapon, country.cloth);
  ROLES[weapon]?.(m, country?.kit);
  WEAPONS[weapon](m);
  return {
    name,
    parts: [{ name: 'soldier', mesh: m, extras: { stride: RUN_STRIDE } }],
    // Nur der Schütze des Syndikats bringt die Animationen mit, alle anderen benutzen dieselben.
    rig: { bones: rigBones, clips: name === 'schuetze' ? bakeClips() : [] },
    surface: { resolution: 512, style: 'mensch', dustHeight: 0.75, dustAmount: 0.8, reach: 0.3, livery: country?.livery },
  };
}

export const bone = (m: Mesh, b: Bone, kind: Kind, paint: Paint, shade = 1): Mesh => m.set({ bone: boneIndex(b), kind, paint, shade, skin: null });

/** Gewichte entlang der Höhe: Unter `joints[0]` gehört alles zum ersten Knochen, dazwischen wird weich übergeblendet. */
export const bendAt = (bones: Bone[], joints: number[], soft: number) => (p: THREE.Vector3): { joints: P2; weight: number } => {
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
  if (weapon !== 'werfer') {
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

function head(m: Mesh, weapon: Weapon): void {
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
  if (weapon === 'schwer') {
    beret(m);
    return;
  }
  if (weapon === 'chef') {
    peakedCap(m);
    return;
  }
  if (weapon === 'scharf') return;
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
function modernKit(m: Mesh, weapon: Weapon, TAN = '#9a8560'): void {
  const y = 1.84;
  const helmet = weapon !== 'schwer' && weapon !== 'scharf' && weapon !== 'chef';
  // Hochgeklapptes Nachtsichtgerät mit vier Röhren
  if (helmet) bone(m, 'head', 'metall', '#1c1f21').box(0.07, 0.05, 0.06, { at: [0, y + 0.3, 0.15], bevel: 0.01 });
  if (helmet) for (const x of [-0.06, -0.022, 0.022, 0.06]) bone(m, 'head', 'metall', '#1c1f21').cylinder(0.019, 0.022, 0.1, 9, { at: [x, y + 0.345, 0.13], rot: [0.9, 0, 0] });
  for (const s of SIDES) {
    bone(m, 'head', 'lack', '#4d4a3c').lathe([[0.052, 0], [0.05, 0.03], [0.03, 0.04]], 12, { at: [s * 0.128, y + 0.13, 0], rot: [0, 0, (-s * Math.PI) / 2] });
    // Schienen am Helm, Schulterplatten mit Landesstreifen
    if (helmet) bone(m, 'head', 'metall', '#1c1f21').box(0.018, 0.03, 0.13, { at: [s * 0.146, y + 0.215, 0], bevel: 0.004 });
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

/** Bauarbeiter: gelber Helm, Warnweste mit Leuchtstreifen, Handschuhe. */
function workKit(m: Mesh): void {
  const y = 1.84;
  bone(m, 'head', 'lack', '#e8b21e').lathe([[0.143, 0], [0.156, 0.02], [0.158, 0.07], [0.144, 0.125], [0.105, 0.172], [0.05, 0.195], [0, 0.2]], 18, { at: [0, y + 0.185, 0] });
  m.box(0.17, 0.02, 0.1, { at: [0, y + 0.19, 0.17], rot: [0.12, 0, 0], bevel: 0.008 }).box(0.035, 0.03, 0.24, { at: [0, y + 0.375, -0.01], bevel: 0.012 });
  bone(m, 'chest', 'stoff', '#e8651a', 1.05).tube([[0, 1.3, 0, 0.206, 0.17], [0, 1.4, 0, 0.222, 0.19], [0, 1.6, 0, 0.238, 0.192], [0, 1.71, 0, 0.2, 0.172], [0, 1.76, 0, 0.14, 0.13]], 16, { boxy: 2.4 });
  for (const h of [1.36, 1.5]) bone(m, 'chest', 'lack', '#e9ecd8').tube([[0, h, 0, 0.23, 0.196], [0, h + 0.045, 0, 0.236, 0.2]], 16, { boxy: 2.4 });
  for (const s of SIDES) bone(m, 'chest', 'lack', '#e9ecd8').box(0.045, 0.22, 0.02, { at: [s * 0.12, 1.55, 0.185], rot: [-0.1, 0, 0], bevel: 0.004 });
}

/** Hammer in der rechten Hand. */
function hammer(m: Mesh): void {
  bone(m, 'handR', 'holz', '#8a6238').cylinder(0.016, 0.016, 0.34, 7, { at: [-0.33, 0.98, 0.08], rot: [1.2, 0, 0] });
  bone(m, 'handR', 'metall', '#5b6063').box(0.05, 0.05, 0.13, { at: [-0.33, 1.08, 0.38], rot: [0.4, 0, 0], bevel: 0.01 });
}

/** Zusätzliche Ausrüstung der chinesischen Soldaten: Schutzbrille auf dem Helm, breite Brusttaschen, Schlafrolle, Feldspaten, Armbinde. */
function fieldKit(m: Mesh, weapon: Weapon, GREEN = '#59633c'): void {
  const y = 1.84;
  if (weapon !== 'schwer' && weapon !== 'scharf' && weapon !== 'chef') {
  bone(m, 'head', 'gummi', '#1b1d1a').box(0.2, 0.06, 0.05, { at: [0, y + 0.24, 0.135], rot: [-0.35, 0, 0], bevel: 0.015 });
  bone(m, 'head', 'glas', '#3a2c14').box(0.17, 0.042, 0.02, { at: [0, y + 0.25, 0.165], rot: [-0.35, 0, 0], bevel: 0.006 });
  // Umlaufender Helmrand mit Tarnband
  bone(m, 'head', 'stoff', GREEN, 0.8).tube([[0, y + 0.165, -0.005, 0.158, 0.178], [0, y + 0.2, -0.005, 0.152, 0.172]], 16, {});
  }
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

/** Barett in Teamfarbe, dazu ein Kopfhörer: Elitekämpfer tragen keinen Helm. */
function beret(m: Mesh): void {
  const y = 1.84;
  bone(m, 'head', 'stoff', '#2c2620').tube([[0, y + 0.17, -0.02, 0.105, 0.115], [0, y + 0.25, -0.02, 0.102, 0.115]], 12);
  bone(m, 'head', 'stoff', 'T').tube([[0, y + 0.235, 0.0, 0.112, 0.124], [0.02, y + 0.275, -0.005, 0.15, 0.15], [0.03, y + 0.3, -0.01, 0.12, 0.12], [0.03, y + 0.315, -0.01, 0.03, 0.03]], 14);
  bone(m, 'head', 'metall', '#c9b25a').box(0.03, 0.035, 0.01, { at: [-0.05, y + 0.27, 0.13], bevel: 0.004 });
  for (const s of SIDES) bone(m, 'head', 'lack', '#26282a').lathe([[0.05, 0], [0.048, 0.03], [0.03, 0.04]], 12, { at: [s * 0.1, y + 0.13, 0], rot: [0, 0, (-s * Math.PI) / 2] });
}

/** Schirmmütze des Commanders in Teamfarbe mit goldenem Rand, dazu Kopfhörer mit Mikrofon. */
function peakedCap(m: Mesh): void {
  const y = 1.84;
  bone(m, 'head', 'stoff', '#2c2620').tube([[0, y + 0.17, -0.02, 0.105, 0.115], [0, y + 0.23, -0.02, 0.102, 0.115]], 12);
  bone(m, 'head', 'leder', BLACK).tube([[0, y + 0.215, 0, 0.122, 0.132], [0, y + 0.255, 0, 0.124, 0.134]], 16);
  bone(m, 'head', 'metall', '#d0ab4a').tube([[0, y + 0.252, 0, 0.127, 0.137], [0, y + 0.264, 0, 0.127, 0.137]], 16);
  bone(m, 'head', 'stoff', 'T').tube([[0, y + 0.262, 0, 0.126, 0.136], [0, y + 0.31, 0.008, 0.176, 0.182], [0, y + 0.328, 0.006, 0.168, 0.174], [0, y + 0.34, 0, 0.05, 0.05]], 18);
  // Schirm und erfundenes Abzeichen: schlichte Raute
  bone(m, 'head', 'lack', BLACK).box(0.2, 0.014, 0.1, { at: [0, y + 0.212, 0.165], rot: [0.35, 0, 0], top: [0.96, 0.9], bevel: 0.005 });
  bone(m, 'head', 'metall', '#d0ab4a').box(0.045, 0.045, 0.012, { at: [0, y + 0.292, 0.168], rot: [0, 0, Math.PI / 4], bevel: 0.004 });
  bone(m, 'head', 'lack', '#26282a').lathe([[0.045, 0], [0.043, 0.03], [0.028, 0.04]], 12, { at: [-0.1, y + 0.13, 0], rot: [0, 0, Math.PI / 2] });
  bone(m, 'head', 'metall', BLACK).rod([-0.12, y + 0.11, 0.02], [-0.045, y + 0.06, 0.15], 0.006, 5);
}

/** Umgewickeltes Kopftuch in Teamfarbe mit Gesichtsschutz und herabhängendem Ende. */
function wrappedHead(m: Mesh, weapon: Weapon): void {
  const y = 1.84;
  bone(m, 'chest', 'stoff', '#b09a72', 0.9).tube([[0, 1.74, 0.01, 0.17, 0.15], [0, 1.8, 0.02, 0.165, 0.15], [0, 1.86, 0.015, 0.12, 0.12], [0, 1.9, 0.01, 0.09, 0.09]], 12);
  bone(m, 'head', 'haut', '#a4744f').tube([
    [0, y, 0.015, 0.06, 0.065], [0, y + 0.05, 0.03, 0.075, 0.09], [0, y + 0.11, 0.03, 0.092, 0.108], [0, y + 0.19, 0.02, 0.1, 0.115], [0, y + 0.26, 0.01, 0.095, 0.11],
  ], 12);
  // Tuch vor Mund und Nase
  bone(m, 'head', 'stoff', '#b09a72').tube([[0, y - 0.01, 0.02, 0.09, 0.09], [0, y + 0.05, 0.035, 0.095, 0.11], [0, y + 0.125, 0.04, 0.105, 0.116]], 12);
  if (weapon === 'schwer') bone(m, 'head', 'glas', '#14181a').box(0.17, 0.055, 0.035, { at: [0, y + 0.165, 0.112], bevel: 0.016 });
  // Drei versetzte Wickel
  for (const [dy, r, tilt, paint] of [[0.18, 0.128, 0.12, 'T'], [0.225, 0.136, -0.1, '#b09a72'], [0.265, 0.124, 0.08, 'T']] as const) {
    bone(m, 'head', 'stoff', paint).tube([[-0.0, -0.028, 0, r - 0.02, r - 0.008], [0, 0, 0, r, r + 0.012], [0, 0.03, 0, r - 0.022, r - 0.01]], 14, { at: [0, y + dy, 0.005], rot: [tilt, 0, tilt * 0.6] });
  }
  bone(m, 'head', 'stoff', 'T').tube([[0, y + 0.27, 0.005, 0.1, 0.11], [0, y + 0.31, 0, 0.05, 0.06], [0, y + 0.318, 0, 0.01, 0.01]], 12);
  bone(m, 'chest', 'stoff', '#b09a72', 0.85).box(0.12, 0.34, 0.03, { at: [0.09, 1.52, -0.2], rot: [-0.12, 0, 0.14], bevel: 0.012 });
}

/** Zusätzliche Ausrüstung der GRF: Patronengurte über Kreuz, hochgekrempelte Ärmel, Decke, Feldflasche. */
function rebelKit(m: Mesh, weapon: Weapon): void {
  const LEATHER = '#5b4028';
  if (weapon !== 'scharf') {
    for (const s of SIDES) {
      for (let i = 0; i < 9; i++) {
        const t = i / 8;
        const [x, y] = [s * (0.17 - t * 0.33), 1.7 - t * 0.42];
        const z = 0.2 - Math.abs(x) * 0.22;
        bone(m, 'chest', 'leder', LEATHER).box(0.05, 0.055, 0.02, { at: [x, y, z], rot: [0, 0, s * 0.65], bevel: 0.006 });
        bone(m, 'chest', 'metall', '#b08a3a').cylinder(0.011, 0.007, 0.075, 6, { at: [x, y - 0.012, z + 0.018], rot: [0, 0, s * 0.65] });
      }
    }
  }
  for (const s of SIDES) {
    const [side, arm] = [s > 0 ? 'L' : 'R', s * 0.265] as const;
    bone(m, `lowerArm${side}`, 'stoff', '#c3ad84').tube([[arm, 1.33, 0, 0.066, 0.07], [arm, 1.38, 0, 0.07, 0.075]], 10, { open: true });
    bone(m, `thigh${side}`, 'stoff', '#8a7450', 0.9).box(0.055, 0.2, 0.15, { at: [s * 0.225, 0.8, 0.01], bevel: 0.025 });
  }
  // Zusammengerollte Decke quer über dem Rücken und Feldflasche
  bone(m, 'chest', 'stoff', '#7b4a38').tube([[0, -0.3, 0, 0.07, 0.07], [0, 0.3, 0, 0.07, 0.07]], 10, { at: [0, 1.5, -0.27], rot: [0, 0, 0.75] });
  bone(m, 'hips', 'metall', '#6b6a55').tube([[0, 0.94, 0, 0.05, 0.03], [0, 1.0, 0, 0.065, 0.035], [0, 1.06, 0, 0.055, 0.03], [0, 1.09, 0, 0.018, 0.018]], 10, { at: [0.2, 0, -0.12] });
}

/** Tarnumhang mit Zotteln für den Scharfschützen. */
function ghillie(m: Mesh, kit?: keyof typeof KITS): void {
  const y = 1.84;
  const tones = kit === 'usa' || kit === 'grf' ? ['#8f7b52', '#75653f', '#a48f63'] : ['#5c6238', '#4a4f2c', '#77753f'];
  if (kit !== 'grf') bone(m, 'head', 'stoff', tones[0]!).tube([[0, y + 0.02, -0.02, 0.125, 0.13], [0, y + 0.16, -0.015, 0.14, 0.15], [0, y + 0.27, -0.01, 0.125, 0.14], [0, y + 0.33, -0.01, 0.06, 0.07], [0, y + 0.34, -0.01, 0.01, 0.01]], 12);
  bone(m, 'chest', 'stoff', tones[1]!).tube([[0, 1.2, -0.05, 0.26, 0.2], [0, 1.5, -0.04, 0.275, 0.21], [0, 1.72, -0.02, 0.26, 0.18], [0, 1.84, 0, 0.13, 0.12]], 14, { boxy: 2.6 });
  for (let i = 0; i < 46; i++) {
    const a = i * 2.399;
    const onHead = i % 4 === 0 && kit !== 'grf';
    const h = onHead ? y + 0.1 + ((i * 0.37) % 1) * 0.2 : 1.2 + ((i * 0.618) % 1) * 0.56;
    const [rx, rz] = onHead ? [0.14, 0.15] : [0.28, 0.21];
    // Vorn bleibt das Gesicht frei
    if (onHead && Math.cos(a) > 0.5) continue;
    bone(m, onHead ? 'head' : 'chest', 'stoff', tones[i % 3]!).box(0.05 + (i % 3) * 0.012, 0.13 + (i % 5) * 0.02, 0.02, { at: [Math.sin(a) * rx, h - 0.05, Math.cos(a) * rz - 0.03], rot: [-Math.cos(a) * 0.4, a, Math.sin(i) * 0.4], top: [0.4, 0.6], bevel: 0.004 });
  }
}

/** Rotes Kreuz ist geschützt, deshalb weißes Kreuz auf grünem Grund. */
function medic(m: Mesh): void {
  const cross = (b: Bone, at: readonly [number, number, number], rot: readonly [number, number, number], s: number): void => {
    bone(m, b, 'stoff', '#1f7a46').box(0.17 * s, 0.17 * s, 0.012, { at: [...at], rot: [...rot], bevel: 0.004 });
    const n = [Math.sin(rot[1]) * 0.012, 0, Math.cos(rot[1]) * 0.012] as const;
    const p = [at[0] + n[0], at[1], at[2] + n[2]] as [number, number, number];
    bone(m, b, 'lack', '#f2f2ea').box(0.12 * s, 0.04 * s, 0.008, { at: [p[0], p[1] + 0.065 * s, p[2]], rot: [...rot], bevel: 0 }).box(0.04 * s, 0.12 * s, 0.008, { at: [p[0], p[1] + 0.025 * s, p[2]], rot: [...rot], bevel: 0 });
  };
  bone(m, 'chest', 'stoff', '#e4e0d2').box(0.36, 0.42, 0.19, { at: [0, 1.32, -0.3], top: [0.94, 0.86], bevel: 0.05 });
  cross('chest', [0, 1.42, -0.402], [0, Math.PI, 0], 1.3);
  for (const s of SIDES) {
    bone(m, s > 0 ? 'upperArmL' : 'upperArmR', 'stoff', '#e9e6da').tube([[s * 0.265, 1.5, 0, 0.082, 0.086], [s * 0.265, 1.6, 0, 0.086, 0.09]], 10, { open: true });
    cross(s > 0 ? 'upperArmL' : 'upperArmR', [s * 0.355, 1.5, 0], [0, (s * Math.PI) / 2, 0], 0.62);
  }
}

function engineer(m: Mesh): void {
  // Werkzeugrucksack mit Kabelrolle, Bolzenschneider und gelber Warnweste
  bone(m, 'chest', 'lack', '#c89a24').box(0.38, 0.46, 0.2, { at: [0, 1.28, -0.3], bevel: 0.03 });
  for (const h of [1.36, 1.6]) bone(m, 'chest', 'lack', '#26241f').box(0.39, 0.05, 0.21, { at: [0, h, -0.3], bevel: 0.006 });
  bone(m, 'chest', 'gummi', '#1b1b1a').lathe(Array.from({ length: 9 }, (_, i): P2 => [0.11 + Math.cos((i / 8) * Math.PI * 2) * 0.035, -Math.sin((i / 8) * Math.PI * 2) * 0.035]), 16, { at: [0, 1.47, -0.43], rot: [Math.PI / 2, 0, 0] });
  bone(m, 'chest', 'metall', '#a03a24').rod([-0.15, 1.3, -0.42], [-0.12, 1.95, -0.33], 0.018, 6).rod([-0.19, 1.3, -0.4], [-0.09, 1.95, -0.33], 0.018, 6);
  for (const s of SIDES) bone(m, 'chest', 'stoff', '#d8b52c').box(0.07, 0.36, 0.02, { at: [s * 0.14, 1.36, 0.2], bevel: 0.006 });
}

function commando(m: Mesh): void {
  // Munitionskasten auf dem Rücken mit Zuführung, Messer und Pistole
  bone(m, 'chest', 'lack', '#2d302c').box(0.36, 0.4, 0.2, { at: [0, 1.3, -0.29], top: [0.94, 0.9], bevel: 0.04 });
  bone(m, 'chest', 'stoff', 'T').box(0.2, 0.09, 0.01, { at: [0, 1.5, -0.4], bevel: 0.003 });
  bone(m, 'thighR', 'leder', BLACK).box(0.05, 0.2, 0.09, { at: [-0.24, 0.76, 0.02], bevel: 0.015 }).box(0.04, 0.09, 0.04, { at: [-0.245, 0.94, -0.01], bevel: 0.01 });
  bone(m, 'chest', 'leder', BLACK).box(0.03, 0.2, 0.03, { at: [0.17, 1.52, 0.18], rot: [0, 0, 0.3], bevel: 0.008 });
  for (const s of SIDES) bone(m, s > 0 ? 'shinL' : 'shinR', 'lack', '#26282a').box(0.13, 0.2, 0.06, { at: [s * 0.12, 0.48, 0.09], top: [0.85, 0.7], bevel: 0.025 });
}

/** Commander: Funkgerät mit langer Antenne, Fernglas, Schulterklappen, Kartentasche und Pistole. */
function officer(m: Mesh): void {
  bone(m, 'chest', 'lack', '#3b4034').box(0.32, 0.4, 0.17, { at: [0, 1.32, -0.29], bevel: 0.025 });
  bone(m, 'chest', 'metall', BLACK).box(0.26, 0.07, 0.12, { at: [0, 1.545, -0.29], bevel: 0.01 }).rod([0.12, 1.5, -0.33], [0.17, 2.75, -0.42], 0.009, 5).rod([-0.11, 1.5, -0.3], [-0.13, 1.92, -0.33], 0.012, 5);
  bone(m, 'chest', 'stoff', 'T').box(0.2, 0.1, 0.01, { at: [0, 1.36, -0.382], bevel: 0.003 }).box(0.05, 0.09, 0.008, { at: [0.173, 2.68, -0.45], bevel: 0 });
  bone(m, 'chest', 'gummi', '#1b1c1b').cylinder(0.034, 0.028, 0.11, 10, { at: [0.045, 1.37, 0.24], ...ALONG }).cylinder(0.034, 0.028, 0.11, 10, { at: [-0.045, 1.37, 0.24], ...ALONG });
  bone(m, 'chest', 'leder', '#4b3524').box(0.17, 0.2, 0.05, { at: [0.24, 1.06, 0.02], rot: [0, Math.PI / 2, 0], bevel: 0.012 });
  for (const s of SIDES) {
    bone(m, 'chest', 'stoff', 'T').box(0.12, 0.02, 0.07, { at: [s * 0.2, 1.735, 0], rot: [0, 0, -s * 0.22], bevel: 0.006 });
    bone(m, 'chest', 'metall', '#d0ab4a').box(0.02, 0.012, 0.05, { at: [s * 0.215, 1.747, 0], rot: [0, 0, -s * 0.22], bevel: 0.002 });
  }
  bone(m, 'thighR', 'leder', BLACK).box(0.05, 0.17, 0.09, { at: [-0.23, 0.8, 0.02], bevel: 0.015 });
}

function shellPack(m: Mesh): void {
  bone(m, 'chest', 'holz', '#6b5a36').box(0.36, 0.34, 0.12, { at: [0, 1.26, -0.26], bevel: 0.015 });
  for (const x of [-0.11, 0, 0.11]) {
    bone(m, 'chest', 'lack', '#4c5230').lathe([[0.012, 0], [0.03, 0.02], [0.02, 0.12], [0.046, 0.2], [0.044, 0.3], [0.012, 0.38]], 9, { at: [x, 1.42, -0.27] });
    bone(m, 'chest', 'metall', '#c2a045').cylinder(0.02, 0.008, 0.05, 7, { at: [x, 1.79, -0.27] });
  }
}

const ALONG = { rot: [Math.PI / 2, 0, 0] as const, bevel: 0 };

/** Langes Gewehr mit großem Zielfernrohr, Zweibein und Tarnband. */
function sniperRifle(m: Mesh): void {
  weaponSpace(m, () => {
    bone(m, 'weapon', 'lack', '#59553c').box(0.05, 0.08, 0.62, { at: [0, -0.005, 0.12], bevel: 0.014 }).box(0.045, 0.13, 0.24, { at: [0, -0.04, -0.28], top: [1, 0.8], bevel: 0.016 });
    bone(m, 'weapon', 'metall', BLACK).box(0.036, 0.11, 0.045, { at: [0, -0.11, 0], rot: [0.3, 0, 0], bevel: 0.01 }).box(0.03, 0.09, 0.08, { at: [0, -0.09, 0.16], bevel: 0.008 });
    m.cylinder(0.017, 0.015, 0.78, 8, { at: [0, 0.05, 0.4], ...ALONG }).cylinder(0.028, 0.028, 0.12, 8, { at: [0, 0.05, 1.16], ...ALONG });
    m.cylinder(0.026, 0.026, 0.3, 10, { at: [0, 0.135, -0.02], ...ALONG }).cylinder(0.026, 0.04, 0.1, 10, { at: [0, 0.135, 0.28], ...ALONG }).cylinder(0.034, 0.028, 0.06, 10, { at: [0, 0.135, -0.08], ...ALONG });
    for (const z of [0.02, 0.2]) m.box(0.03, 0.05, 0.03, { at: [0, 0.085, z], bevel: 0.004 });
    bone(m, 'weapon', 'glas', '#1d3b48').cylinder(0.036, 0.036, 0.006, 10, { at: [0, 0.135, 0.382], ...ALONG });
    for (const s of SIDES) bone(m, 'weapon', 'metall', BLACK).rod([s * 0.02, 0.0, 0.5], [s * 0.05, -0.02, 0.8], 0.009, 5);
    for (const z of [0.34, 0.62, 0.8]) bone(m, 'weapon', 'stoff', '#6d6a42').cylinder(0.026, 0.026, 0.07, 7, { at: [0, 0.05, z], ...ALONG });
  });
}

/** Mörserrohr mit Zweibein und Bodenplatte, zeigt nach +z. */
function mortarTube(m: Mesh): void {
  weaponSpace(m, () => {
    bone(m, 'weapon', 'metall', '#33372c').cylinder(0.062, 0.058, 1.05, 14, { at: [0, 0.02, -0.34], ...ALONG }).cylinder(0.072, 0.072, 0.05, 14, { at: [0, 0.02, 0.66], ...ALONG }).cylinder(0.07, 0.07, 0.08, 14, { at: [0, 0.02, 0.2], ...ALONG });
    bone(m, 'weapon', 'metall', '#111').cylinder(0.05, 0.05, 0.01, 14, { at: [0, 0.02, 0.705], ...ALONG });
    bone(m, 'weapon', 'metall', '#4a4d3e').cylinder(0.24, 0.24, 0.035, 14, { at: [0, 0.0, -0.4], ...ALONG });
    for (const s of SIDES) m.rod([0, 0.02, 0.24], [s * 0.3, -0.62, 0.34], 0.017, 6);
    m.rod([-0.15, -0.3, 0.29], [0.15, -0.3, 0.29], 0.01, 5);
    bone(m, 'weapon', 'metall', BLACK).box(0.05, 0.07, 0.06, { at: [0.1, 0.02, 0.24], bevel: 0.01 });
  });
}

/** Sanitätskoffer, mit beiden Händen vor dem Körper getragen. */
function medicCase(m: Mesh): void {
  weaponSpace(m, () => {
    bone(m, 'weapon', 'lack', '#e8e5da').box(0.14, 0.26, 0.4, { at: [0, -0.3, 0.22], bevel: 0.025 });
    bone(m, 'weapon', 'lack', '#1f7a46').box(0.145, 0.05, 0.405, { at: [0, -0.2, 0.22], bevel: 0.01 });
    bone(m, 'weapon', 'metall', BLACK).box(0.03, 0.025, 0.2, { at: [0, -0.005, 0.22], bevel: 0.008 });
    for (const s of SIDES) bone(m, 'weapon', 'lack', '#1f7a46').box(0.006, 0.13, 0.04, { at: [s * 0.072, -0.28, 0.22], bevel: 0 }).box(0.006, 0.04, 0.13, { at: [s * 0.072, -0.235, 0.22], bevel: 0 });
  });
}

/** Pionier: Trennschleifer mit Blatt vorn. */
function breacher(m: Mesh): void {
  weaponSpace(m, () => {
    bone(m, 'weapon', 'lack', '#c4471f').box(0.15, 0.17, 0.26, { at: [0, -0.06, 0.06], bevel: 0.03 });
    bone(m, 'weapon', 'metall', BLACK).box(0.03, 0.14, 0.05, { at: [0, -0.12, -0.06], bevel: 0.01 }).box(0.05, 0.05, 0.4, { at: [0.05, 0, 0.36], bevel: 0.01 }).rod([-0.09, 0.04, 0.32], [0.1, 0.04, 0.32], 0.014, 6).rod([-0.09, 0.04, 0.32], [-0.09, -0.04, 0.12], 0.014, 6);
    bone(m, 'weapon', 'metall', '#a9adb0').cylinder(0.15, 0.15, 0.014, 20, { at: [0.09, 0.02, 0.62], rot: [0, 0, Math.PI / 2], bevel: 0 });
    bone(m, 'weapon', 'lack', '#2a2a28').cylinder(0.17, 0.17, 0.03, 12, { at: [0.12, 0.05, 0.58], rot: [0, 0, Math.PI / 2], bevel: 0.006 });
  });
}

/** Schweres Gewehr des Kommandosoldaten: dicker Lauf, Trommelmagazin, Granatwerfer darunter. */
function heavyGun(m: Mesh): void {
  weaponSpace(m, () => {
    bone(m, 'weapon', 'metall', '#24272a').box(0.062, 0.1, 0.46, { at: [0, 0, 0.1], bevel: 0.012 }).box(0.036, 0.11, 0.045, { at: [0, -0.11, 0], rot: [0.3, 0, 0], bevel: 0.01 }).box(0.045, 0.14, 0.2, { at: [0, -0.04, -0.26], top: [1, 0.85], bevel: 0.014 });
    m.cylinder(0.085, 0.085, 0.1, 14, { at: [-0.05, -0.09, 0.17], rot: [0, 0, Math.PI / 2] });
    m.cylinder(0.034, 0.034, 0.4, 10, { at: [0, 0.03, 0.34], ...ALONG }).cylinder(0.02, 0.02, 0.32, 8, { at: [0, 0.03, 0.7], ...ALONG }).cylinder(0.034, 0.034, 0.12, 8, { at: [0, 0.03, 0.96], ...ALONG });
    for (let i = 0; i < 5; i++) m.cylinder(0.042, 0.042, 0.018, 10, { at: [0, 0.03, 0.38 + i * 0.07], ...ALONG });
    bone(m, 'weapon', 'lack', '#4a4e3a').cylinder(0.036, 0.036, 0.3, 10, { at: [0, -0.06, 0.36], ...ALONG });
    bone(m, 'weapon', 'metall', BLACK).cylinder(0.026, 0.03, 0.18, 10, { at: [0, 0.125, 0.06], ...ALONG }).box(0.03, 0.04, 0.05, { at: [0, 0.075, 0.14], bevel: 0 });
    bone(m, 'weapon', 'glas', '#7a2218').cylinder(0.026, 0.026, 0.006, 10, { at: [0, 0.125, 0.24], ...ALONG });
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
