/** Soldaten mit Skelett. Aussehen nach den Kartenbildern in `src/assets/soldaten`. Höhe rund 2,25 Einheiten, Blick nach +z. */
import * as THREE from 'three';
import type { Rig } from './glb.ts';
import { type Kind, Mesh, type P2, type P3, type Paint } from './mesh.ts';
import type { ModelSource } from './model.ts';
import { type Bone, boneIndex, restOf, rigBones, solve } from './skeleton.ts';
import { CLIPS, RUN_STRIDE } from './soldierClips.ts';
import { CIVILIAN, type Uniform, UNIFORMS } from './uniforms.ts';

const SIDES = [1, -1] as const;
const FPS = 30;
const BLACK = '#26272a';
const GLOVE = '#33322c';
const GOLD = '#d0ab4a';

export type Weapon = 'gewehr' | 'werfer' | 'scharf' | 'rohr' | 'koffer' | 'tasche' | 'schwer' | 'chef' | 'keine';

/** Besonderheiten einer Truppengattung, zusätzlich zur Waffe. */
const ROLES: Partial<Record<Weapon, (m: Mesh, u: Uniform) => void>> = { scharf: ghillie, koffer: medic, tasche: engineer, schwer: commando, chef: officer, rohr: shellPack };
const WEAPONS: Record<Weapon, (m: Mesh) => void> = { gewehr: rifle, werfer: launcher, scharf: sniperRifle, rohr: mortarTube, koffer: medicCase, tasche: breacher, schwer: heavyGun, chef: rifle, keine: hammer };

/** `look`: Uniform eines Landes, ohne Angabe die des Syndikats. */
export function soldier(name: string, weapon: Weapon, look = '', wear: keyof typeof CIVILIAN = 'arbeiter'): ModelSource {
  const m = new Mesh();
  const u = weapon === 'keine' ? CIVILIAN[wear] : UNIFORMS[look]!;
  // Der Commander trägt je nach Land statt der Weste einen Rock oder Mantel
  const coat = weapon === 'chef' && u.chief.coat !== 'feld' ? u.chief.cloth! : null;
  body(m, coat ?? 'H');
  if (coat) dress(m, u, coat);
  else if (weapon !== 'keine') vest(m, u, weapon);
  head(m, u, weapon);
  for (const s of SIDES) limbs(m, u, s, coat ?? 'H', weapon);
  if (weapon === 'keine') ({ arbeiter: workKit, pilot: flightKit, haeftling: jailKit, fahrer: tankerKit, decksmann: deckKit })[wear](m);
  ROLES[weapon]?.(m, u);
  if (weapon !== 'keine' || wear === 'arbeiter') WEAPONS[weapon](m);
  return {
    name,
    parts: [{ name: 'soldier', mesh: m, extras: { stride: RUN_STRIDE } }],
    // Nur der Schütze des Syndikats bringt die Animationen mit, alle anderen benutzen dieselben.
    rig: { bones: rigBones, clips: name === 'schuetze' ? bakeClips() : [] },
    surface: { resolution: 512, style: 'mensch', dustHeight: 0.6, dustAmount: 0.5, reach: 0.3, uniform: u.camo },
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

/** Saum, der den Beinen folgt: je tiefer und je weiter außen, desto mehr. Sonst stoßen die Knie beim Laufen durch den Mantel. */
const swing = (p: THREE.Vector3): { joints: P2; weight: number } => ({
  joints: [boneIndex(p.x > 0 ? 'thighL' : 'thighR'), boneIndex('hips')],
  weight: Math.min(0.85, Math.max(0, (1.12 - p.y) * 1.9)) * Math.min(1, 0.25 + Math.abs(p.x) * 5),
});

/** Kampfjacke als ein Stück Stoff, das sich an Hüfte und Brust biegt, mit weitem Saum über der Hose. */
function body(m: Mesh, cloth: Paint): void {
  m.set({ kind: 'stoff', paint: cloth, shade: 1, skin: bendAt(['hips', 'spine', 'chest'], [1.26, 1.46], 0.09) });
  m.tube([
    [0, 1.02, 0, 0.2, 0.15], [0, 1.12, 0, 0.205, 0.15], [0, 1.2, 0, 0.185, 0.14], [0, 1.34, 0, 0.195, 0.14],
    [0, 1.48, 0, 0.215, 0.145], [0, 1.62, 0, 0.24, 0.145], [0, 1.72, 0, 0.225, 0.125], [0, 1.79, 0, 0.14, 0.1], [0, 1.84, 0.005, 0.09, 0.085],
  ], 14, { boxy: 2.4 });
  // Unter Rock und Mantel gibt es keinen zweiten Saum
  if (cloth !== 'H') return;
  bone(m, 'hips', 'stoff', cloth, 0.95).set({ skin: swing }).tube([[0, 0.93, 0, 0.245, 0.185], [0, 1.0, 0, 0.236, 0.176], [0, 1.1, 0, 0.212, 0.158], [0, 1.17, 0, 0.198, 0.148]], 14, { boxy: 2.4 });
  bone(m, 'hips', 'stoff', '#35332a').tube([[0, 1.135, 0, 0.212, 0.16], [0, 1.195, 0, 0.206, 0.157]], 14, { boxy: 2.4, open: true });
  bone(m, 'hips', 'metall', BLACK).box(0.06, 0.05, 0.02, { at: [0, 1.14, 0.158], bevel: 0.006 });
}

/** Weste mit Taschenreihe am Bauch, Schulterriemen, Funkgerät und Rückenpack. */
function vest(m: Mesh, u: Uniform, weapon: Weapon): void {
  const paint = u.vest === 'H' ? 'D' : u.vest;
  bone(m, 'chest', 'stoff', paint, 0.94).tube([
    [0, 1.31, 0, 0.205, 0.165], [0, 1.36, 0, 0.226, 0.186], [0, 1.6, 0, 0.236, 0.19], [0, 1.69, 0, 0.19, 0.17], [0, 1.735, 0, 0.15, 0.145],
  ], 14, { boxy: 3.2 });
  if (weapon !== 'scharf') {
    // Brusttafel mit Schlaufen, darunter vier dicke Taschen mit Klappen
    m.set({ shade: 0.84 }).box(0.24, 0.15, 0.03, { at: [0, 1.53, 0.186], bevel: 0.011 });
    m.set({ shade: 0.66 }).box(0.245, 0.018, 0.034, { at: [0, 1.555, 0.187], bevel: 0 }).box(0.245, 0.018, 0.034, { at: [0, 1.61, 0.187], bevel: 0 });
    for (const [i, x] of [-0.165, -0.056, 0.056, 0.165].entries()) {
      const outer = i % 3 === 0;
      const o = { at: [x, 1.3, outer ? 0.175 : 0.2] as P3, rot: [0, x * 2.6, 0] as P3 };
      m.set({ shade: 0.98 }).box(0.1, 0.17, 0.075, { ...o, bevel: 0.02 });
      m.set({ shade: 0.76 }).box(0.106, 0.055, 0.084, { ...o, at: [x, 1.42, o.at[2]], bevel: 0.011 });
    }
    for (const s of SIDES) m.set({ shade: 0.88 }).box(0.08, 0.17, 0.13, { at: [s * 0.245, 1.27, 0], bevel: 0.024 });
  }
  for (const s of SIDES) m.set({ shade: 0.78 }).box(0.075, 0.035, 0.33, { at: [s * 0.135, 1.75, 0], rot: [0, 0, -s * 0.25], bevel: 0.011 });
  bone(m, 'chest', 'metall', BLACK).box(0.055, 0.13, 0.05, { at: [0.15, 1.56, 0.19], bevel: 0.011 }).rod([0.165, 1.68, 0.19], [0.18, 1.86, 0.17], 0.007, 4);
  if (weapon === 'scharf' || weapon === 'tasche' || weapon === 'schwer') return;
  const big = weapon === 'koffer' || weapon === 'rohr';
  backpack(m, paint, big);
}

/** Rucksack. Der große hat Deckelrolle und Seitentaschen. Das Feld in Teamfarbe ist von oben gut zu sehen. */
function backpack(m: Mesh, paint: Paint, big: boolean): void {
  if (!big) {
    bone(m, 'chest', 'stoff', paint, 0.92).box(0.32, 0.36, 0.14, { at: [0, 1.36, -0.25], top: [0.88, 0.75], bevel: 0.05 });
    m.set({ shade: 0.78 }).box(0.22, 0.15, 0.06, { at: [0, 1.38, -0.335], bevel: 0.025 });
    m.set({ paint: 'T', shade: 1 }).box(0.2, 0.085, 0.012, { at: [0, 1.57, -0.314], rot: [0.12, 0, 0], bevel: 0 });
    return;
  }
  bone(m, 'chest', 'stoff', paint, 0.94).box(0.42, 0.6, 0.24, { at: [0, 1.2, -0.31], top: [0.9, 0.88], bevel: 0.06 });
  m.set({ shade: 0.8 }).box(0.28, 0.24, 0.08, { at: [0, 1.24, -0.45], bevel: 0.03 });
  for (const s of SIDES) m.set({ shade: 0.85 }).box(0.09, 0.27, 0.17, { at: [s * 0.24, 1.25, -0.31], bevel: 0.03 });
  for (const x of [-0.11, 0.11]) m.set({ paint: '#35332a', shade: 1 }).box(0.03, 0.56, 0.012, { at: [x, 1.24, -0.437], bevel: 0 });
  m.set({ paint, shade: 0.86 }).tube([[0, -0.21, 0, 0.085, 0.085], [0, 0.21, 0, 0.085, 0.085]], 10, { at: [0, 1.86, -0.31], rot: [0, 0, Math.PI / 2] });
  m.set({ paint: 'T', shade: 1 }).tube([[0, -0.07, 0, 0.09, 0.09], [0, 0.07, 0, 0.09, 0.09]], 10, { at: [0, 1.86, -0.31], rot: [0, 0, Math.PI / 2], open: true });
}

/** Kopf mit Sturmhaube und Helm, Barett oder Kapuze. Vom Gesicht ist nur der Streifen um die Augen zu sehen. */
function head(m: Mesh, u: Uniform, weapon: Weapon): void {
  const y = 1.84;
  const chief = weapon === 'chef';
  const masked = !chief && weapon !== 'keine';
  bone(m, 'head', 'haut', u.skin).tube([
    [0, y, 0.015, 0.06, 0.065], [0, y + 0.05, 0.03, 0.078, 0.092], [0, y + 0.11, 0.03, 0.095, 0.11], [0, y + 0.19, 0.02, 0.102, 0.116], [0, y + 0.26, 0.01, 0.096, 0.11],
  ], 12);
  if (masked) {
    bone(m, 'head', 'stoff', u.mask).tube([[0, y - 0.04, 0.012, 0.085, 0.086], [0, y + 0.03, 0.03, 0.09, 0.104], [0, y + 0.1, 0.034, 0.103, 0.12], [0, y + 0.138, 0.032, 0.102, 0.12]], 12);
  } else {
    m.box(0.03, 0.05, 0.03, { at: [0, y + 0.115, 0.132], bevel: 0.01 });
    for (const s of SIDES) m.box(0.02, 0.055, 0.035, { at: [s * 0.102, y + 0.12, 0.01], bevel: 0 });
    bone(m, 'head', 'haut', '#3a2a20').tube([[0, y + 0.1, -0.03, 0.09, 0.09], [0, y + 0.17, -0.022, 0.104, 0.108], [0, y + 0.255, -0.014, 0.104, 0.112]], 12, { open: true });
  }
  // Kragen, darüber je nach Land ein dickes Halstuch
  bone(m, 'chest', 'stoff', chief && u.chief.cloth ? u.chief.cloth : 'H', 0.88).tube([[0, 1.75, 0.0, 0.155, 0.135], [0, 1.82, 0.01, 0.13, 0.122], [0, 1.88, 0.012, 0.11, 0.108]], 12);
  if (u.scarf && weapon !== 'scharf' && !(chief && u.chief.coat === 'feld')) {
    bone(m, 'chest', 'stoff', u.scarf).tube([[0, 1.72, 0.02, 0.15, 0.14], [0, 1.77, 0.025, 0.178, 0.17], [0, 1.815, 0.02, 0.165, 0.158], [0, 1.84, 0.02, 0.09, 0.09]], 12, { rot: [0.03, 0, 0.04] });
    m.set({ shade: 0.88 }).tube([[0, 1.8, 0.02, 0.13, 0.125], [0, 1.85, 0.022, 0.15, 0.148], [0, 1.885, 0.02, 0.125, 0.128], [0, 1.9, 0.02, 0.07, 0.07]], 12, { rot: [0.02, 0, -0.04] });
  }
  if (weapon === 'keine') return;
  if (chief) {
    if (u.chief.hat === 'schirm') peakedCap(m, u.chief.color, u.chief.band ?? GOLD);
    else beret(m, u.chief.color);
    if (u.chief.shades) glasses(m);
    return;
  }
  if (weapon === 'rohr' || u.goggles === 'augen') glasses(m);
  else for (const s of SIDES) bone(m, 'head', 'lack', '#1d1a17').box(0.03, 0.014, 0.012, { at: [s * 0.04, y + 0.162, 0.124], bevel: 0 });
  if (weapon === 'scharf') return;
  if (weapon === 'schwer' || (weapon === 'gewehr' && u.beret)) {
    beret(m, weapon === 'schwer' ? 'T' : u.beret!);
    return;
  }
  // Helm mit Tarnbezug, Ohrenschalen, Halterung vorn und schmalem Band in Teamfarbe
  const shell: P2[] = [[0.138, 0], [0.153, 0.02], [0.156, 0.065], [0.143, 0.12], [0.104, 0.168], [0.052, 0.19], [0, 0.195]];
  bone(m, 'head', 'stoff', 'H', 1.04).lathe(shell, 16, { at: [0, y + 0.18, 0] });
  bone(m, 'head', 'stoff', 'D', 0.85).lathe([[0.132, 0.004], [0.158, 0.0], [0.156, 0.022]], 16, { at: [0, y + 0.178, 0] });
  m.box(0.2, 0.1, 0.05, { at: [0, y + 0.1, -0.115], bevel: 0.02 });
  for (const s of SIDES) {
    bone(m, 'head', 'stoff', 'D', 0.9).box(0.035, 0.12, 0.13, { at: [s * 0.134, y + 0.08, -0.01], bevel: 0.015 });
    bone(m, 'head', 'metall', BLACK).box(0.014, 0.03, 0.14, { at: [s * 0.154, y + 0.215, 0], bevel: 0 });
    bone(m, 'head', 'stoff', '#2b2a25').rod([s * 0.12, y + 0.1, 0.05], [s * 0.05, y - 0.005, 0.1], 0.009, 4);
  }
  bone(m, 'head', 'metall', BLACK).box(0.062, 0.075, 0.022, { at: [0, y + 0.232, 0.142], rot: [-0.3, 0, 0], bevel: 0 });
  bone(m, 'head', 'lack', 'T').lathe([[0.159, 0], [0.15, 0.045]], 16, { at: [0, y + 0.238, 0] });
  if (u.goggles === 'helm') {
    bone(m, 'head', 'gummi', '#1b1d1a').box(0.21, 0.075, 0.05, { at: [0, y + 0.225, 0.135], rot: [-0.28, 0, 0], bevel: 0.018 });
    bone(m, 'head', 'glas', '#2c2a28').box(0.175, 0.052, 0.016, { at: [0, y + 0.238, 0.165], rot: [-0.28, 0, 0], bevel: 0 });
  }
}

function glasses(m: Mesh): void {
  bone(m, 'head', 'glas', '#14181a').box(0.19, 0.056, 0.035, { at: [0, 1.973, 0.116], bevel: 0.016 });
  bone(m, 'head', 'gummi', '#1c1c1b').tube([[0, 1.985, 0.01, 0.107, 0.12], [0, 2.01, 0.01, 0.107, 0.12]], 12, { open: true });
}

function limbs(m: Mesh, u: Uniform, s: 1 | -1, cloth: Paint, weapon: Weapon): void {
  const side = s > 0 ? 'L' : 'R';
  const leg = s * 0.12;
  // Weite Hose mit Falten am Knie, über dem Stiefel gerafft
  m.set({ kind: 'stoff', paint: cloth, shade: 0.94, skin: bendAt([`shin${side}`, `thigh${side}`], [0.6], 0.09) });
  m.tube([
    [leg, 0.23, 0, 0.074, 0.08], [leg, 0.27, 0, 0.1, 0.108], [leg, 0.34, -0.006, 0.106, 0.114], [leg, 0.45, -0.006, 0.096, 0.106], [leg, 0.54, 0.002, 0.092, 0.103], [leg, 0.6, 0.006, 0.098, 0.11],
    [leg, 0.68, 0.004, 0.102, 0.116], [leg, 0.82, 0, 0.114, 0.13], [leg, 0.98, 0, 0.118, 0.138], [leg, 1.1, 0, 0.1, 0.12],
  ], 10);
  const plain = weapon === 'keine' || cloth !== 'H';
  const pouch = u.vest === 'H' ? 'D' : u.vest;
  if (!plain) {
    bone(m, `shin${side}`, 'stoff', pouch, 0.78).box(0.14, 0.17, 0.055, { at: [leg, 0.52, 0.088], top: [0.85, 0.7], bevel: 0.026 });
    // Beintasche mit zwei Riemen, rechts ein Holster mit Pistole
    const t = `thigh${side}` as const;
    bone(m, t, 'stoff', pouch, 0.9).box(0.075, 0.21, 0.16, { at: [leg + s * 0.125, 0.74, 0], bevel: 0.024 });
    m.set({ shade: 0.7 }).box(0.082, 0.06, 0.168, { at: [leg + s * 0.126, 0.895, 0], bevel: 0 });
    bone(m, t, 'stoff', '#2f2d26').tube([[leg, 0.79, 0, 0.12, 0.136], [leg, 0.82, 0, 0.121, 0.137]], 10, { open: true });
    if (s < 0) bone(m, t, 'metall', BLACK).box(0.035, 0.09, 0.05, { at: [leg - 0.13, 0.955, -0.02], rot: [0.2, 0, 0], bevel: 0 });
  }
  // Stiefel
  const boot = u.vest === '#a88a60' || u.vest === '#93815c' ? '#8a6c46' : '#2d2722';
  bone(m, `shin${side}`, 'leder', boot).tube([[leg, 0.09, -0.01, 0.072, 0.088], [leg, 0.2, -0.005, 0.074, 0.084], [leg, 0.27, 0, 0.08, 0.088]], 10);
  bone(m, `foot${side}`, 'leder', boot).box(0.142, 0.11, 0.32, { at: [leg, 0.015, 0.058], top: [0.8, 0.72], shift: [0, -0.03], bevel: 0.035 });
  bone(m, `foot${side}`, 'gummi', '#1b1917').box(0.15, 0.03, 0.335, { at: [leg, 0, 0.058], bevel: 0 });
  // Ärmel mit Falten in der Armbeuge
  const arm = s * 0.27;
  m.set({ kind: 'stoff', paint: cloth, shade: 1, skin: bendAt([`lowerArm${side}`, `upperArm${side}`], [1.39], 0.07) });
  m.tube([
    [arm, 1.1, 0, 0.05, 0.054], [arm, 1.14, 0, 0.066, 0.07], [arm, 1.25, 0, 0.074, 0.08], [arm, 1.33, 0, 0.07, 0.077], [arm, 1.39, 0, 0.076, 0.083], [arm, 1.45, 0, 0.075, 0.081],
    [arm, 1.56, 0, 0.083, 0.09], [arm, 1.67, 0, 0.09, 0.097], [arm - s * 0.01, 1.745, 0, 0.08, 0.088], [arm - s * 0.045, 1.795, 0, 0.04, 0.05],
  ], 10);
  if (!plain) {
    bone(m, `lowerArm${side}`, 'stoff', pouch, 0.8).box(0.11, 0.1, 0.05, { at: [arm, 1.32, -0.072], bevel: 0.022 });
    bone(m, `upperArm${side}`, 'stoff', 'D', 0.92).box(0.03, 0.12, 0.11, { at: [arm + s * 0.082, 1.62, 0], bevel: 0.011 });
  }
  // Handschuh mit Daumen
  bone(m, `hand${side}`, 'leder', GLOVE).tube([[arm, 0.93, 0.014, 0.034, 0.044], [arm, 0.98, 0.012, 0.047, 0.058], [arm, 1.05, 0.005, 0.047, 0.055], [arm, 1.13, 0, 0.055, 0.058]], 8, { boxy: 3 });
  m.rod([arm - s * 0.02, 1.05, 0.045], [arm - s * 0.035, 0.98, 0.075], 0.018, 5);
  // Armbinde und Schulterstück in Teamfarbe: Von oben ist vor allem die Schulter zu sehen
  bone(m, `upperArm${side}`, 'stoff', 'T').tube([[arm, 1.485, 0, 0.088, 0.094], [arm, 1.595, 0, 0.095, 0.102]], 10, { open: true });
  if (weapon !== 'keine') m.box(0.1, 0.03, 0.13, { at: [arm - s * 0.005, 1.765, 0], rot: [0, 0, -s * 0.35], bevel: 0 });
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

/** Pilot: weißer Helm mit dunklem Visier und Sauerstoffmaske, Rettungsweste, Gurtzeug, Taschen am Bein. */
function flightKit(m: Mesh): void {
  const y = 1.84;
  bone(m, 'head', 'lack', '#d9dcd8').lathe([[0.14, -0.06], [0.156, 0.0], [0.16, 0.07], [0.146, 0.13], [0.106, 0.175], [0.05, 0.198], [0, 0.203]], 18, { at: [0, y + 0.18, 0] });
  for (const s of SIDES) m.box(0.04, 0.16, 0.16, { at: [s * 0.135, y + 0.05, -0.01], bevel: 0.018 });
  bone(m, 'head', 'lack', 'T').box(0.05, 0.02, 0.3, { at: [0, y + 0.372, 0], bevel: 0 });
  bone(m, 'head', 'glas', '#12181c').box(0.22, 0.1, 0.07, { at: [0, y + 0.13, 0.105], rot: [-0.1, 0, 0], bevel: 0.03 });
  bone(m, 'head', 'gummi', '#23272a').box(0.11, 0.1, 0.09, { at: [0, y + 0.015, 0.12], bevel: 0.03 });
  bone(m, 'chest', 'gummi', '#2a2e30').rod([0, y + 0.02, 0.18], [0.1, 1.5, 0.2], 0.018, 6);
  bone(m, 'chest', 'stoff', '#d9701f').tube([[0, 1.34, 0, 0.208, 0.17], [0, 1.45, 0, 0.226, 0.186], [0, 1.62, 0, 0.24, 0.186], [0, 1.72, 0, 0.18, 0.16]], 14, { boxy: 2.6 });
  for (const s of SIDES) {
    bone(m, 'chest', 'stoff', '#33372f').box(0.05, 0.5, 0.02, { at: [s * 0.11, 1.28, 0.186], bevel: 0 });
    bone(m, s > 0 ? 'thighL' : 'thighR', 'stoff', '#4f5742').box(0.13, 0.2, 0.05, { at: [s * 0.12, 0.72, 0.12], bevel: 0.015 });
  }
  bone(m, 'chest', 'metall', '#b9bec0').box(0.09, 0.09, 0.025, { at: [0, 1.4, 0.19], bevel: 0.01 });
}

/** Decksmann: heller Helm mit Gehörschutz und Brille, Schwimmweste, dunkle Hose. */
function deckKit(m: Mesh): void {
  const y = 1.84;
  bone(m, 'head', 'lack', '#e9e5d6').lathe([[0.142, 0.0], [0.15, 0.05], [0.138, 0.11], [0.1, 0.155], [0.05, 0.178], [0, 0.182]], 16, { at: [0, y + 0.17, -0.005] });
  for (const s of SIDES) {
    m.use('gummi', '#2a2d2f').cylinder(0.062, 0.055, 0.06, 10, { at: [s * 0.12, y + 0.1, 0], rot: [0, 0, -s * Math.PI / 2], bevel: 0.01 });
    // Dunkle Hose über den Beinen der Grunduniform
    bone(m, s > 0 ? 'thighL' : 'thighR', 'stoff', '#2c3440').tube([[s * 0.12, 0.6, 0.002, 0.108, 0.122], [s * 0.12, 0.82, 0, 0.122, 0.138], [s * 0.12, 1.06, 0, 0.125, 0.144]], 10, { open: true });
    bone(m, s > 0 ? 'shinL' : 'shinR', 'stoff', '#2c3440').tube([[s * 0.12, 0.27, 0, 0.106, 0.114], [s * 0.12, 0.42, -0.006, 0.108, 0.117], [s * 0.12, 0.6, 0.002, 0.1, 0.112]], 10, { open: true });
  }
  bone(m, 'head', 'glas', '#1d2a30').box(0.21, 0.07, 0.05, { at: [0, y + 0.14, 0.118], bevel: 0.02 });
  bone(m, 'chest', 'stoff', '#5d5a3a').tube([[0, 1.36, 0, 0.205, 0.168], [0, 1.5, 0, 0.224, 0.184], [0, 1.66, 0, 0.215, 0.175]], 14, { boxy: 2.6 });
  bone(m, 'chest', 'stoff', '#e8dc9a').box(0.42, 0.05, 0.372, { at: [0, 1.46, 0], bevel: 0.01 });
}

/** Panzerfahrer: gepolsterte Haube mit Wülsten und Kopfhörern, Brille auf der Stirn, Kehlkopfmikrofon. */
function tankerKit(m: Mesh): void {
  const y = 1.84;
  bone(m, 'head', 'stoff', '#26282a').lathe([[0.135, -0.04], [0.145, 0.02], [0.142, 0.08], [0.12, 0.13], [0.075, 0.165], [0, 0.18]], 16, { at: [0, y + 0.17, -0.005] });
  for (const x of [-0.07, 0, 0.07]) m.use('stoff', '#34373a').box(0.032, 0.035, 0.24, { at: [x, y + 0.31 - Math.abs(x) * 0.35, -0.01], bevel: 0.012 });
  for (const s of SIDES) m.use('gummi', '#17191a').box(0.05, 0.13, 0.11, { at: [s * 0.135, y + 0.06, -0.01], bevel: 0.02 });
  bone(m, 'head', 'glas', '#1d2a30').box(0.2, 0.06, 0.05, { at: [0, y + 0.225, 0.12], rot: [-0.3, 0, 0], bevel: 0.02 });
  bone(m, 'chest', 'gummi', '#1b1d1e').box(0.13, 0.04, 0.03, { at: [0, y - 0.05, 0.085], bevel: 0.01 });
  bone(m, 'chest', 'lack', 'T').box(0.1, 0.07, 0.012, { at: [0.09, 1.56, 0.148], bevel: 0 });
}

/** Häftling: kurze Haare, Nummer auf Brust und Rücken. */
function jailKit(m: Mesh): void {
  const y = 1.84;
  bone(m, 'head', 'haut', '#33261d').lathe([[0.112, 0], [0.108, 0.05], [0.08, 0.09], [0.03, 0.105], [0, 0.106]], 14, { at: [0, y + 0.215, -0.012] });
  bone(m, 'chest', 'stoff', '#f0ede2').box(0.2, 0.11, 0.012, { at: [0, 1.53, 0.146], bevel: 0 }).box(0.26, 0.15, 0.012, { at: [0, 1.5, -0.146], bevel: 0 });
  bone(m, 'chest', 'stoff', '#23262a');
  for (const [k, w] of [[-0.06, 0.018], [-0.02, 0.03], [0.025, 0.018], [0.06, 0.03]] as const) m.box(w, 0.06, 0.012, { at: [k, 1.555, 0.15], bevel: 0 }).box(w * 1.3, 0.085, 0.012, { at: [k * 1.4, 1.535, -0.15], bevel: 0 });
}

/** Hammer in der rechten Hand. */
function hammer(m: Mesh): void {
  bone(m, 'handR', 'holz', '#8a6238').cylinder(0.016, 0.016, 0.34, 7, { at: [-0.33, 0.98, 0.08], rot: [1.2, 0, 0] });
  bone(m, 'handR', 'metall', '#5b6063').box(0.05, 0.05, 0.13, { at: [-0.33, 1.08, 0.38], rot: [0.4, 0, 0], bevel: 0.01 });
}

/** Sturmgewehr. Der Waffenknochen sitzt am Pistolengriff, der Lauf zeigt nach +z. */
function rifle(m: Mesh): void {
  weaponSpace(m, () => {
    bone(m, 'weapon', 'metall', BLACK).box(0.05, 0.09, 0.34, { at: [0, 0, 0.09], bevel: 0.011 });
    m.box(0.038, 0.12, 0.05, { at: [0, -0.115, 0], rot: [0.3, 0, 0], bevel: 0 }).box(0.034, 0.11, 0.075, { at: [0, -0.1, 0.17], rot: [-0.12, 0, 0], bevel: 0 }).box(0.034, 0.1, 0.075, { at: [0, -0.185, 0.2], rot: [-0.32, 0, 0], bevel: 0 });
    // Schulterstütze
    m.cylinder(0.02, 0.02, 0.2, 7, { at: [0, 0.045, -0.26], ...ALONG }).box(0.044, 0.13, 0.13, { at: [0, -0.045, -0.24], top: [1, 0.8], bevel: 0.012 });
    // Handschutz mit Schienen, Lauf und Mündungsbremse
    bone(m, 'weapon', 'lack', '#34353a').box(0.062, 0.072, 0.31, { at: [0, 0.008, 0.41], bevel: 0.014 });
    bone(m, 'weapon', 'metall', BLACK).box(0.03, 0.016, 0.5, { at: [0, 0.084, 0.28], bevel: 0 }).box(0.034, 0.075, 0.034, { at: [0, -0.065, 0.45], bevel: 0 });
    m.cylinder(0.015, 0.015, 0.24, 6, { at: [0, 0.045, 0.56], ...ALONG }).cylinder(0.025, 0.025, 0.12, 7, { at: [0, 0.045, 0.78], ...ALONG });
    // Zielfernrohr
    m.cylinder(0.026, 0.026, 0.17, 8, { at: [0, 0.135, 0.04], ...ALONG }).cylinder(0.034, 0.034, 0.05, 8, { at: [0, 0.135, 0.19], ...ALONG }).box(0.026, 0.045, 0.08, { at: [0, 0.09, 0.1], bevel: 0 });
    bone(m, 'weapon', 'glas', '#1d3b48').cylinder(0.028, 0.028, 0.006, 8, { at: [0, 0.135, 0.242], ...ALONG });
  });
}

/** Dickes Raketenrohr auf der rechten Schulter, an beiden Enden ein breiter Ring, am selben Griffpunkt wie das Gewehr. */
function launcher(m: Mesh): void {
  const [x, y] = [-0.045, 0.19];
  weaponSpace(m, () => {
    bone(m, 'weapon', 'lack', '#5d643e').cylinder(0.088, 0.088, 1.3, 14, { at: [x, y, -0.68], ...ALONG });
    m.set({ shade: 0.86 }).cylinder(0.099, 0.099, 0.3, 14, { at: [x, y, -0.2], ...ALONG, bevel: 0.008 });
    bone(m, 'weapon', 'lack', '#33352c').cylinder(0.094, 0.094, 0.035, 14, { at: [x, y, 0.36], ...ALONG }).cylinder(0.094, 0.094, 0.035, 14, { at: [x, y, -0.48], ...ALONG });
    // Mündung und Heck: Ringe, dahinter das dunkle Rohr
    m.lathe([[0.088, 0], [0.122, 0.05], [0.124, 0.11], [0.1, 0.115]], 14, { at: [x, y, 0.58], ...ALONG }).lathe([[0.1, 0], [0.124, 0.005], [0.122, 0.07], [0.088, 0.12]], 14, { at: [x, y, -0.76], ...ALONG });
    bone(m, 'weapon', 'gummi', '#0e0e0d').cylinder(0.102, 0.102, 0.008, 14, { at: [x, y, 0.684], ...ALONG }).cylinder(0.102, 0.102, 0.008, 14, { at: [x, y, -0.762], ...ALONG });
    bone(m, 'weapon', 'metall', BLACK).box(0.038, 0.14, 0.05, { at: [0, -0.11, 0], rot: [0.25, 0, 0], bevel: 0 }).box(0.045, 0.07, 0.2, { at: [0, 0.03, 0.03], bevel: 0 }).box(0.038, 0.15, 0.045, { at: [0, -0.05, 0.44], bevel: 0 });
    m.box(0.07, 0.11, 0.15, { at: [0.085, y + 0.02, 0.12], bevel: 0.016 });
    bone(m, 'weapon', 'glas', '#1d3b48').box(0.045, 0.055, 0.008, { at: [0.085, y + 0.05, 0.197], bevel: 0 });
  });
}

/** Barett, zur Seite gezogen, mit schlichtem Punkt als Abzeichen. */
function beret(m: Mesh, color: Paint): void {
  const y = 1.84;
  bone(m, 'head', 'leder', '#221f1c').tube([[0, y + 0.225, 0.002, 0.116, 0.128], [0, y + 0.25, 0.002, 0.117, 0.129]], 14, { open: true });
  bone(m, 'head', 'stoff', color).tube([[0, y + 0.245, 0.0, 0.116, 0.128], [-0.03, y + 0.285, -0.005, 0.166, 0.158], [-0.045, y + 0.31, -0.01, 0.15, 0.142], [-0.04, y + 0.332, -0.01, 0.06, 0.06], [-0.04, y + 0.334, -0.01, 0.01, 0.01]], 14, { rot: [0, 0, 0] });
  bone(m, 'head', 'metall', GOLD).box(0.032, 0.036, 0.012, { at: [0.055, y + 0.262, 0.128], bevel: 0 });
}

/** Schirmmütze mit Band und erfundenem Abzeichen: schlichte Raute. */
function peakedCap(m: Mesh, color: Paint, band: Paint): void {
  const y = 1.84;
  bone(m, 'head', 'stoff', band).tube([[0, y + 0.21, 0, 0.122, 0.132], [0, y + 0.255, 0, 0.124, 0.134]], 16);
  bone(m, 'head', 'metall', GOLD).tube([[0, y + 0.21, 0.004, 0.126, 0.136], [0, y + 0.222, 0.004, 0.126, 0.136]], 16, { open: true });
  bone(m, 'head', 'stoff', color).tube([[0, y + 0.252, 0, 0.126, 0.136], [0, y + 0.312, 0.012, 0.19, 0.196], [0, y + 0.332, 0.008, 0.182, 0.186], [0, y + 0.348, 0, 0.05, 0.05]], 18);
  bone(m, 'head', 'lack', '#191a1c').box(0.21, 0.014, 0.105, { at: [0, y + 0.205, 0.168], rot: [0.35, 0, 0], top: [0.96, 0.9], bevel: 0 });
  bone(m, 'head', 'metall', GOLD).box(0.045, 0.045, 0.012, { at: [0, y + 0.268, 0.158], rot: [0.25, 0, Math.PI / 4], bevel: 0 });
}

/** Rock, kurzer Mantel mit Pelzkragen oder langer offener Mantel des Commanders. */
function dress(m: Mesh, u: Uniform, cloth: Paint): void {
  const { coat } = u.chief;
  const hem = { rock: 0.84, jacke: 0.74, mantel: 0.5, feld: 1 }[coat];
  bone(m, 'chest', 'stoff', cloth, 1.04).tube([[0, 1.3, 0, 0.206, 0.158], [0, 1.45, 0, 0.226, 0.168], [0, 1.62, 0, 0.25, 0.166], [0, 1.735, 0, 0.226, 0.145]], 14, { boxy: 2.4 });
  const at = (k: number): [number, number, number, number, number] => [0, hem + (1.16 - hem) * k, 0, 0.27 + (1 - hem) * 0.06 - k * (0.06 + (1 - hem) * 0.06), 0.215 + (1 - hem) * 0.1 - k * (0.057 + (1 - hem) * 0.1)];
  bone(m, 'hips', 'stoff', cloth, 0.97).set({ skin: swing }).tube([at(0), at(0.25), at(0.5), at(0.75), at(1)], 14, { boxy: 2.3 });
  bone(m, 'hips', 'leder', '#1c1b1a').tube([[0, 1.15, 0, 0.218, 0.168], [0, 1.215, 0, 0.214, 0.164]], 14, { boxy: 2.4 });
  bone(m, 'hips', 'metall', GOLD).box(0.06, 0.055, 0.014, { at: [0, 1.155, 0.166], bevel: 0 });
  if (coat === 'mantel') {
    // Offen getragen: darunter ist die Weste zu sehen
    bone(m, 'chest', 'stoff', u.vest).box(0.17, 0.42, 0.03, { at: [0, 1.29, 0.158], bevel: 0.011 });
    m.set({ shade: 0.75 }).box(0.075, 0.13, 0.045, { at: [-0.043, 1.29, 0.172], bevel: 0 }).box(0.075, 0.13, 0.045, { at: [0.043, 1.29, 0.172], bevel: 0 });
    bone(m, 'hips', 'stoff', '#1d1d1e').set({ skin: swing }).box(0.1, 1.1 - hem, 0.02, { at: [0, hem + 0.01, 0.268], rot: [-0.19, 0, 0], bevel: 0 });
    for (const s of SIDES) bone(m, 'chest', 'stoff', cloth, 0.84).box(0.1, 0.34, 0.03, { at: [s * 0.12, 1.42, 0.168], rot: [-0.06, 0, s * 0.2], bevel: 0.011 });
  } else {
    for (const s of SIDES) {
      bone(m, 'chest', 'stoff', cloth, 0.84).box(0.085, 0.07, 0.02, { at: [s * 0.115, 1.5, 0.168], bevel: 0 });
      bone(m, 'hips', 'stoff', cloth, 0.84).box(0.1, 0.06, 0.02, { at: [s * 0.13, 1.03, 0.18], bevel: 0 });
    }
    for (const h of [1.27, 1.38, 1.49]) bone(m, 'chest', 'metall', GOLD).box(0.02, 0.02, 0.01, { at: [0, h, 0.172], bevel: 0 });
    if (coat === 'rock') {
      // Hemd und Krawatte im Ausschnitt
      bone(m, 'chest', 'stoff', '#cfcbb8').box(0.09, 0.15, 0.02, { at: [0, 1.61, 0.152], rot: [-0.12, 0, 0], top: [1.6, 1], bevel: 0 });
      bone(m, 'chest', 'stoff', '#1f211e').box(0.034, 0.17, 0.02, { at: [0, 1.6, 0.16], rot: [-0.12, 0, 0], bevel: 0 });
    }
  }
  if (coat === 'jacke') bone(m, 'chest', 'stoff', '#6f6c68', 1.1).tube([[0, 1.7, 0.02, 0.2, 0.178], [0, 1.755, 0.02, 0.225, 0.2], [0, 1.82, 0.0, 0.18, 0.17], [0, 1.85, 0, 0.125, 0.125]], 14, { open: true });
}

/** Zottelanzug: Kapuze, Umhang bis über die Knie und mehrere hundert herabhängende Streifen. */
function ghillie(m: Mesh, u: Uniform): void {
  const y = 1.84;
  const tones = u.ghillie;
  bone(m, 'head', 'stoff', tones[1]).tube([[0, y - 0.03, -0.03, 0.15, 0.13], [0, y + 0.1, -0.03, 0.145, 0.135], [0, y + 0.21, -0.005, 0.142, 0.155], [0, y + 0.29, -0.005, 0.115, 0.13], [0, y + 0.34, -0.01, 0.05, 0.06], [0, y + 0.35, -0.01, 0.01, 0.01]], 12);
  // Öffnung der Kapuze: das Gesicht mit der Maske schaut heraus
  bone(m, 'head', 'stoff', u.mask).box(0.17, 0.15, 0.06, { at: [0, y - 0.01, 0.085], bevel: 0.025 });
  bone(m, 'head', 'haut', u.skin, 0.8).box(0.165, 0.05, 0.05, { at: [0, y + 0.14, 0.1], bevel: 0.012 });
  for (const s of SIDES) bone(m, 'head', 'lack', '#14110f').box(0.034, 0.016, 0.01, { at: [s * 0.042, y + 0.157, 0.148], bevel: 0 });
  bone(m, 'chest', 'stoff', tones[1]).tube([[0, 1.2, -0.03, 0.27, 0.215], [0, 1.5, -0.03, 0.29, 0.225], [0, 1.7, -0.02, 0.27, 0.195], [0, 1.82, 0, 0.16, 0.15]], 12, { boxy: 2.6 });
  bone(m, 'hips', 'stoff', tones[1], 0.9).set({ skin: swing }).tube([[0, 0.66, 0, 0.3, 0.25], [0, 0.8, 0, 0.29, 0.237], [0, 0.95, 0, 0.275, 0.22], [0, 1.24, 0, 0.25, 0.2]], 12, { boxy: 2.4 });
  let i = 0;
  const strand = (b: Bone, at: P3, angle: number, flare: number, long: number): void => {
    const kind = i++ % 9;
    bone(m, b, 'stoff', tones[kind % 3]!, 0.86 + (kind % 4) * 0.09).set({ skin: b === 'hips' ? swing : null });
    m.group({ at, rot: [0, angle, 0] }, () => m.share(`zottel${kind}`, () => m.lathe([[0, -long], [0.026 + (kind % 3) * 0.006, 0]], 3, { rot: [-flare, kind * 0.7, (kind % 5) * 0.11 - 0.22] })));
  };
  const ring = (b: Bone, x: number, h: number, z: number, rx: number, rz: number, count: number, flare: number, long: number, skip: (a: number) => boolean = () => false): void => {
    for (let k = 0; k < count; k++) {
      const a = ((k + (h * 7.3) % 1) / count) * Math.PI * 2;
      if (skip(a)) continue;
      strand(b, [x + Math.sin(a) * rx, h + ((k * 0.618) % 1) * 0.05, z + Math.cos(a) * rz], a, flare, long * (0.8 + ((k * 0.37) % 1) * 0.5));
    }
  };
  for (const h of [1.76, 1.64, 1.52, 1.4, 1.28]) ring('chest', 0, h, -0.02, h > 1.7 ? 0.21 : 0.275, h > 1.7 ? 0.17 : 0.21, 20, 0.2, 0.25);
  for (const h of [1.18, 1.04, 0.9, 0.78]) ring('hips', 0, h, 0, 0.275, 0.22, 19, 0.14, 0.26);
  for (const [h, r] of [[0.33, 0.06], [0.27, 0.11], [0.18, 0.143], [0.08, 0.145]] as const) ring('head', 0, y + h, -0.012, r, r * 1.02, h > 0.3 ? 9 : 15, 0.24, 0.17, (a) => Math.cos(a) > 0.62 && h < 0.25);
  for (const s of SIDES) {
    const side = s > 0 ? 'L' : 'R';
    for (const h of [1.72, 1.6, 1.48]) ring(`upperArm${side}`, s * 0.275, h, 0, 0.085, 0.093, 11, 0.24, 0.22);
    for (const h of [1.36, 1.25]) ring(`lowerArm${side}`, s * 0.27, h, 0, 0.073, 0.079, 9, 0.24, 0.18);
    for (const h of [0.62, 0.46]) ring(`shin${side}`, s * 0.12, h, 0, 0.094, 0.102, 8, 0.16, 0.2);
    // Die Armbinde bleibt frei, sonst ist die Seite nicht zu erkennen
    bone(m, `upperArm${side}`, 'stoff', 'T').tube([[s * 0.275, 1.52, 0, 0.115, 0.122], [s * 0.275, 1.62, 0, 0.115, 0.122]], 10, { open: true });
  }
  bone(m, 'chest', 'stoff', 'T').box(0.18, 0.1, 0.012, { at: [0, 1.56, -0.29], bevel: 0 });
}

/** Weißes Kreuz auf grünem Grund: Das rote ist gesetzlich geschützt. */
function cross(m: Mesh, b: Bone, at: P3, angle: number, size: number): void {
  m.group({ at, rot: [0, angle, 0] }, () => {
    bone(m, b, 'stoff', '#1c6b43').box(size, size, 0.012, { at: [0, -size / 2, 0], bevel: 0 });
    bone(m, b, 'lack', '#f2f2ea').box(size * 0.66, size * 0.22, 0.008, { at: [0, -size * 0.11, 0.008], bevel: 0 }).box(size * 0.22, size * 0.66, 0.008, { at: [0, -size * 0.33, 0.008], bevel: 0 });
  });
}

function medic(m: Mesh): void {
  cross(m, 'chest', [0, 1.5, -0.496], Math.PI, 0.25);
  for (const s of SIDES) {
    const b = s > 0 ? 'upperArmL' : 'upperArmR';
    bone(m, b, 'stoff', '#1c6b43').tube([[s * 0.27, 1.6, 0, 0.096, 0.103], [s * 0.27, 1.71, 0, 0.094, 0.102]], 10, { open: true });
    cross(m, b, [s * 0.374, 1.655, 0], (s * Math.PI) / 2, 0.14);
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

/** Commander: Fernglas vor der Brust, Schulterklappen und Funkgerät mit Wimpel in Teamfarbe. */
function officer(m: Mesh, u: Uniform): void {
  const front = u.chief.coat === 'feld' ? 0.29 : 0.24;
  bone(m, 'chest', 'gummi', '#17181a');
  for (const s of SIDES) m.cylinder(0.044, 0.036, 0.13, 10, { at: [s * 0.05, 1.47, front - 0.06], ...ALONG }).rod([s * 0.045, 1.5, front - 0.04], [s * 0.1, 1.78, 0.12], 0.007, 4);
  m.box(0.05, 0.03, 0.07, { at: [0, 1.46, front - 0.03], bevel: 0 });
  bone(m, 'chest', 'lack', '#3a3f35').box(0.24, 0.27, 0.11, { at: [0, 1.36, u.chief.coat === 'feld' ? -0.4 : -0.24], bevel: 0.022 });
  const back = u.chief.coat === 'feld' ? -0.42 : -0.25;
  bone(m, 'chest', 'metall', BLACK).rod([0.09, 1.6, back], [0.13, 2.62, back - 0.06], 0.009, 5);
  bone(m, 'chest', 'stoff', 'T').box(0.16, 0.12, 0.01, { at: [0.045, 2.48, back - 0.055], bevel: 0 });
  for (const s of SIDES) {
    bone(m, 'chest', 'stoff', 'T').box(0.13, 0.024, 0.085, { at: [s * 0.2, 1.768, 0], rot: [0, 0, -s * 0.24], bevel: 0 });
    bone(m, 'chest', 'metall', GOLD).box(0.022, 0.012, 0.06, { at: [s * 0.225, 1.785, 0], rot: [0, 0, -s * 0.24], bevel: 0 });
  }
}

/** Zwei Granaten griffbereit am großen Rucksack. */
function shellPack(m: Mesh): void {
  for (const x of [-0.1, 0.1]) {
    bone(m, 'chest', 'lack', '#59603a').lathe([[0.014, 0], [0.036, 0.02], [0.024, 0.12], [0.054, 0.2], [0.052, 0.3], [0.014, 0.39]], 9, { at: [x, 1.5, -0.5] });
    bone(m, 'chest', 'metall', '#c2a045').cylinder(0.022, 0.009, 0.05, 7, { at: [x, 1.88, -0.5] });
  }
}

const ALONG = { rot: [Math.PI / 2, 0, 0] as const, bevel: 0 };

/** Langes Gewehr mit großem Zielfernrohr, Schalldämpfer, Zweibein und Tarnband. */
function sniperRifle(m: Mesh): void {
  weaponSpace(m, () => {
    bone(m, 'weapon', 'lack', '#5d583e').box(0.056, 0.085, 0.62, { at: [0, -0.005, 0.12], bevel: 0.014 }).box(0.05, 0.14, 0.26, { at: [0, -0.045, -0.28], top: [1, 0.8], bevel: 0.016 });
    bone(m, 'weapon', 'metall', BLACK).box(0.038, 0.12, 0.05, { at: [0, -0.115, 0], rot: [0.3, 0, 0], bevel: 0 }).box(0.034, 0.12, 0.085, { at: [0, -0.12, 0.17], bevel: 0 });
    m.cylinder(0.019, 0.017, 0.7, 8, { at: [0, 0.05, 0.4], ...ALONG }).cylinder(0.034, 0.034, 0.24, 9, { at: [0, 0.05, 1.05], ...ALONG });
    m.cylinder(0.03, 0.03, 0.3, 10, { at: [0, 0.15, -0.02], ...ALONG }).cylinder(0.03, 0.048, 0.1, 10, { at: [0, 0.15, 0.28], ...ALONG }).cylinder(0.04, 0.032, 0.07, 10, { at: [0, 0.15, -0.09], ...ALONG }).box(0.03, 0.04, 0.05, { at: [0, 0.175, 0.1], bevel: 0 });
    for (const z of [0.02, 0.2]) m.box(0.032, 0.06, 0.03, { at: [0, 0.085, z], bevel: 0 });
    bone(m, 'weapon', 'glas', '#1d3b48').cylinder(0.043, 0.043, 0.006, 10, { at: [0, 0.15, 0.382], ...ALONG });
    for (const s of SIDES) bone(m, 'weapon', 'metall', BLACK).rod([s * 0.02, 0.0, 0.5], [s * 0.05, -0.03, 0.82], 0.01, 5);
    for (const z of [0.34, 0.62, 0.8]) bone(m, 'weapon', 'stoff', '#77734a').cylinder(0.029, 0.029, 0.07, 7, { at: [0, 0.05, z], ...ALONG });
  });
}

/** Dickes Mörserrohr mit Dreibein und Bodenplatte, zeigt nach +z. */
function mortarTube(m: Mesh): void {
  weaponSpace(m, () => {
    bone(m, 'weapon', 'metall', '#3b3e3a').cylinder(0.082, 0.078, 1.15, 14, { at: [0, 0.02, -0.38], ...ALONG }).cylinder(0.094, 0.094, 0.06, 14, { at: [0, 0.02, 0.73], ...ALONG }).cylinder(0.092, 0.092, 0.09, 14, { at: [0, 0.02, 0.2], ...ALONG }).cylinder(0.086, 0.086, 0.03, 14, { at: [0, 0.02, 0.5], ...ALONG });
    bone(m, 'weapon', 'gummi', '#0e0e0d').cylinder(0.072, 0.072, 0.008, 14, { at: [0, 0.02, 0.787], ...ALONG });
    bone(m, 'weapon', 'metall', '#4a4d46').cylinder(0.25, 0.25, 0.035, 14, { at: [0, 0.0, -0.42], ...ALONG });
    for (const s of SIDES) m.rod([s * 0.05, 0.0, 0.25], [s * 0.32, -0.62, 0.34], 0.024, 6).cylinder(0.05, 0.05, 0.02, 8, { at: [s * 0.32, -0.63, 0.34] });
    m.rod([-0.17, -0.3, 0.295], [0.17, -0.3, 0.295], 0.014, 5).rod([0, -0.3, 0.295], [0, -0.04, 0.25], 0.02, 6);
    bone(m, 'weapon', 'metall', BLACK).box(0.06, 0.09, 0.07, { at: [0.115, 0.04, 0.24], bevel: 0.011 }).cylinder(0.022, 0.022, 0.12, 8, { at: [0.115, 0.15, 0.2], ...ALONG });
  });
}

/** Offene Arzttasche mit Verbandszeug, mit beiden Händen vor dem Körper getragen. */
function medicCase(m: Mesh): void {
  weaponSpace(m, () => {
    // Quer vor dem Bauch, die offene Seite zeigt nach vorn rechts
    bone(m, 'weapon', 'stoff', '#3d4a35').box(0.17, 0.3, 0.44, { at: [0, -0.33, 0.22], bevel: 0.035 });
    bone(m, 'weapon', 'stoff', '#23291f').box(0.03, 0.03, 0.24, { at: [0, -0.02, 0.22], bevel: 0 });
    for (const s of SIDES) {
      bone(m, 'weapon', 'stoff', '#1c211a').box(0.006, 0.22, 0.36, { at: [s * 0.087, -0.29, 0.22], bevel: 0 });
      for (const [k, z] of [0.09, 0.18, 0.27, 0.35].entries()) {
        bone(m, 'weapon', 'stoff', k % 2 ? '#e9e8e0' : '#cfd8dc').box(0.03, 0.085, 0.066, { at: [s * 0.09, -0.28, z], bevel: 0 });
        bone(m, 'weapon', 'stoff', k % 3 ? '#e9e8e0' : '#5f93a8').box(0.03, 0.075, 0.062, { at: [s * 0.09, -0.17, z], bevel: 0 });
      }
    }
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
