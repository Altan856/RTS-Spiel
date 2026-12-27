/** Passanten in den Städten. Sie benutzen Skelett und Bewegungen der Soldaten, tragen aber Alltagskleidung. */
import { Mesh, type P2, type Paint } from './mesh.ts';
import type { ModelSource } from './model.ts';
import { bendAt, bone } from './soldier.ts';
import { RUN_STRIDE } from './soldierClips.ts';
import { rigBones } from './skeleton.ts';

const SIDES = [1, -1] as const;

interface Outfit {
  skin: Paint;
  hair: Paint;
  longHair?: boolean;
  top: Paint;
  /** Offene Jacke über dem Hemd. */
  shirt?: Paint;
  legs: Paint;
  shoes: Paint;
  /** Mantel oder Kleid: Höhe des Saums. */
  hem?: number;
  tie?: Paint;
  carry?: 'tasche' | 'koffer' | 'rucksack';
}

function person(name: string, o: Outfit): ModelSource {
  const m = new Mesh();
  const y = 1.84;
  // Rumpf
  m.set({ kind: 'stoff', paint: o.top, shade: 1, skin: bendAt(['hips', 'spine', 'chest'], [1.26, 1.46], 0.09) });
  m.tube([
    [0, 0.98, 0, 0.16, 0.12], [0, 1.06, 0, 0.18, 0.13], [0, 1.2, 0, 0.16, 0.115], [0, 1.34, 0, 0.165, 0.12],
    [0, 1.5, 0, 0.185, 0.128], [0, 1.64, 0, 0.2, 0.125], [0, 1.73, 0, 0.18, 0.105], [0, 1.79, 0, 0.1, 0.08],
  ], 14, { boxy: 2.4 });
  if (o.shirt) {
    bone(m, 'chest', 'stoff', o.shirt).box(0.11, 0.42, 0.02, { at: [0, 1.36, 0.118], top: [1.25, 1], bevel: 0.006 });
    for (const s of SIDES) bone(m, 'chest', 'stoff', o.top, 0.85).box(0.035, 0.34, 0.02, { at: [s * 0.075, 1.42, 0.125], rot: [0, 0, s * -0.16], bevel: 0.006 });
  }
  if (o.tie) bone(m, 'chest', 'stoff', o.tie).box(0.035, 0.3, 0.012, { at: [0, 1.42, 0.134], bevel: 0.004 });
  bone(m, 'hips', 'leder', '#2b2320').tube([[0, 1.03, 0, 0.186, 0.136], [0, 1.065, 0, 0.186, 0.136]], 14, { boxy: 2.4, open: true });
  // Mantelsaum oder Rock schwingt mit der Hüfte
  if (o.hem) bone(m, 'hips', 'stoff', o.top, 0.96).tube([[0, o.hem, 0, 0.245, 0.2], [0, (o.hem + 1.08) / 2, 0, 0.215, 0.165], [0, 1.08, 0, 0.182, 0.134]], 14, { open: true });
  for (const s of SIDES) {
    const side = s > 0 ? 'L' : 'R';
    const leg = s * 0.1;
    m.set({ kind: 'stoff', paint: o.legs, shade: 0.96, skin: bendAt([`shin${side}`, `thigh${side}`], [0.6], 0.09) });
    m.tube([
      [leg, 0.1, 0, 0.066, 0.075], [leg, 0.3, 0, 0.068, 0.078], [leg, 0.53, 0, 0.066, 0.076], [leg, 0.62, 0.004, 0.07, 0.082],
      [leg, 0.82, 0, 0.088, 0.1], [leg, 1.0, 0, 0.1, 0.115], [leg, 1.1, 0, 0.094, 0.11],
    ], 10);
    bone(m, `foot${side}`, 'leder', o.shoes).box(0.1, 0.085, 0.27, { at: [leg, 0.012, 0.045], top: [0.8, 0.66], shift: [0, -0.03], bevel: 0.03 });
    const arm = s * 0.232;
    m.set({ kind: 'stoff', paint: o.top, shade: 1, skin: bendAt([`lowerArm${side}`, `upperArm${side}`], [1.39], 0.07) });
    m.tube([
      [arm, 1.13, 0, 0.038, 0.042], [arm, 1.26, 0, 0.045, 0.05], [arm, 1.38, 0, 0.048, 0.053], [arm, 1.54, 0, 0.056, 0.062],
      [arm, 1.66, 0, 0.064, 0.07], [arm - s * 0.012, 1.73, 0, 0.056, 0.064], [arm - s * 0.045, 1.77, 0, 0.03, 0.04],
    ], 10);
    bone(m, `hand${side}`, 'haut', o.skin).tube([[arm, 0.96, 0.012, 0.024, 0.034], [arm, 1.0, 0.012, 0.034, 0.044], [arm, 1.07, 0.005, 0.034, 0.042], [arm, 1.14, 0, 0.03, 0.034]], 8, { boxy: 3 });
  }
  // Kopf
  bone(m, 'head', 'haut', o.skin).tube([
    [0, y - 0.05, 0.005, 0.052, 0.056], [0, y + 0.02, 0.01, 0.055, 0.06], [0, y + 0.05, 0.028, 0.07, 0.085], [0, y + 0.11, 0.028, 0.084, 0.1], [0, y + 0.18, 0.02, 0.09, 0.105], [0, y + 0.25, 0.012, 0.078, 0.092],
  ], 14);
  m.box(0.026, 0.045, 0.03, { at: [0, y + 0.1, 0.125], top: [0.6, 0.4], shift: [0, -0.008], bevel: 0.006 });
  for (const s of SIDES) {
    bone(m, 'head', 'lack', '#1a1512').box(0.018, 0.012, 0.01, { at: [s * 0.034, y + 0.147, 0.118], bevel: 0 });
    bone(m, 'head', 'haut', o.skin, 0.92).box(0.016, 0.05, 0.034, { at: [s * 0.092, y + 0.12, 0.012], bevel: 0.006 });
  }
  const cap: P2[] = [[0.1, 0], [0.108, 0.05], [0.1, 0.1], [0.07, 0.138], [0, 0.15]];
  bone(m, 'head', 'stoff', o.hair).lathe(cap, 16, { at: [0, y + 0.165, -0.008] });
  bone(m, 'head', 'stoff', o.hair, 0.92).box(0.17, 0.13, 0.06, { at: [0, y + 0.08, -0.075], bevel: 0.028 });
  if (o.longHair) bone(m, 'head', 'stoff', o.hair).tube([[0, y - 0.13, -0.075, 0.075, 0.035], [0, y - 0.02, -0.07, 0.1, 0.055], [0, y + 0.12, -0.04, 0.112, 0.085], [0, y + 0.2, -0.02, 0.108, 0.098]], 12);
  // Was sie dabeihaben
  if (o.carry === 'tasche') {
    bone(m, 'hips', 'leder', '#7a3b2c').box(0.09, 0.2, 0.26, { at: [0.25, 0.92, 0], bevel: 0.03 });
    bone(m, 'chest', 'leder', '#5d2c20').rod([0.24, 1.12, 0.02], [-0.1, 1.76, 0.02], 0.01, 5);
  } else if (o.carry === 'koffer') {
    bone(m, 'handR', 'leder', '#2d2119').box(0.09, 0.26, 0.38, { at: [-0.235, 0.67, 0.02], bevel: 0.02 });
    bone(m, 'handR', 'metall', '#c9b06a').box(0.095, 0.02, 0.05, { at: [-0.235, 0.86, 0.02], bevel: 0.004 });
  } else if (o.carry === 'rucksack') {
    bone(m, 'chest', 'stoff', '#c2702c').box(0.26, 0.38, 0.14, { at: [0, 1.36, -0.19], top: [0.86, 0.8], bevel: 0.05 });
    for (const s of SIDES) bone(m, 'chest', 'stoff', '#8a4c1c').box(0.035, 0.3, 0.012, { at: [s * 0.105, 1.42, 0.13], bevel: 0.004 });
  }
  return {
    name,
    parts: [{ name: 'soldier', mesh: m, extras: { stride: RUN_STRIDE } }],
    rig: { bones: rigBones, clips: [] },
    surface: { resolution: 512, style: 'mensch', dustHeight: 0.3, dustAmount: 0.25, reach: 0.3 },
  };
}

export const CIVILIAN_SOURCES: Record<string, () => ModelSource> = {
  passant: () => person('passant', { skin: '#c49a78', hair: '#3a2a1e', top: '#3f6d8c', shirt: '#e6e2d6', legs: '#39465c', shoes: '#e4e0d8', carry: 'rucksack' }),
  passantin: () => person('passantin', { skin: '#d8ab88', hair: '#6b3f22', longHair: true, top: '#a8343a', legs: '#2c2a30', shoes: '#4a2f24', hem: 0.62, carry: 'tasche' }),
  geschaeftsmann: () => person('geschaeftsmann', { skin: '#a87a58', hair: '#1c1815', top: '#3a3f4a', shirt: '#f0efea', legs: '#343944', shoes: '#1a1614', tie: '#8c2a2a', carry: 'koffer' }),
};
