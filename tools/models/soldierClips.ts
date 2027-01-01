/** Bewegungen des Soldaten. Jede Funktion liefert die Haltung zu einem Zeitpunkt. */
import { SOLDIER_MOTION } from '../../src/data/animation.ts';
import type { P3 } from './mesh.ts';
import type { Pose } from './skeleton.ts';

export interface Clip {
  name: string;
  duration: number;
  loop: boolean;
  pose: (t: number) => Pose;
}

/** Weg, den der Soldat in einem Laufzyklus zurücklegt. Muss zum Vortrieb passen, sonst rutschen die Füße. */
export const RUN_STRIDE = 3.3;
const RUN_SECONDS = 0.7;
/** Dasselbe für den ruhigen Schritt in Formation. */
export const WALK_STRIDE = SOLDIER_MOTION.walkStride;
const WALK_SECONDS = 0.95;

const { sin, cos, PI } = Math;
const TAU = PI * 2;
const add = (a: P3, b: P3): P3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (t: number): number => t * t * (3 - 2 * t);
const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));

/** Weiche Kurve durch Stützpunkte (Zeit, Werte...). Bei `loop` geht sie nahtlos wieder von vorn los. */
function curve(keys: number[][], t: number, period = 0): number[] {
  const n = keys.length;
  const key = (i: number): number[] => {
    if (!period) return keys[Math.min(n - 1, Math.max(0, i))]!;
    const k = keys[((i % n) + n) % n]!;
    return [k[0]! + Math.floor(i / n) * period, ...k.slice(1)];
  };
  let i = 0;
  while (i < n - 1 && keys[i + 1]![0]! <= t) i++;
  if (!period && i >= n - 1) return keys[n - 1]!.slice(1);
  const [a, b, c, d] = [key(i - 1), key(i), key(i + 1), key(i + 2)];
  const h = c[0]! - b[0]!;
  const u = clamp01((t - b[0]!) / h);
  return b.slice(1).map((_, j) => {
    const [p0, p1, p2, p3] = [a[j + 1]!, b[j + 1]!, c[j + 1]!, d[j + 1]!];
    // Monotone Steigungen: kein Überschwingen, zum Beispiel unter den Boden.
    const slope = (l: number, m: number, r: number, hl: number, hr: number): number => {
      const [s, q] = [(m - l) / (hl || 1), (r - m) / (hr || 1)];
      return s * q <= 0 ? 0 : (2 * s * q) / (s + q);
    };
    const m1 = b === a ? 0 : slope(p0, p1, p2, b[0]! - a[0]!, h);
    const m2 = d === c ? 0 : slope(p1, p2, p3, h, d[0]! - c[0]!);
    const [u2, u3] = [u * u, u * u * u];
    return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * h * m1 + (3 * u2 - 2 * u3) * p2 + (u3 - u2) * h * m2;
  });
}

const base: Pose = {
  hips: [0, 1.06, 0], hipsRot: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0],
  weapon: [-0.12, -0.12, 0.3], weaponRot: [0.55, 0.75, 0.15], weaponSpace: 'chest',
  holdL: 1, holdR: 1, handL: [0.4, 1, 0.1], handR: [-0.4, 1, 0.1],
  footL: [0.19, 0.12, 0.06], footR: [-0.2, 0.12, -0.08], footPitchL: 0, footPitchR: 0, footYawL: 0.25, footYawR: -0.35,
  knee: [0, 0, 1],
};

/** Stehen: atmen, Gewicht verlagern, sich umsehen. */
function idle(t: number): Pose {
  const breath = sin((t / 2) * TAU);
  const sway = sin((t / 6) * TAU);
  const lookAround = curve([[0, 0], [0.8, 0], [1.6, 0.55], [2.6, 0.5], [3.3, -0.5], [4.6, -0.45], [5.3, 0]], t, 6)[0]!;
  return {
    ...base,
    hips: [sway * 0.035, 1.055 + breath * 0.004, 0],
    hipsRot: [0, 0.12 + sway * 0.03, sway * 0.025],
    spine: [0.05 + breath * 0.012, 0, -sway * 0.02],
    chest: [0.02 - breath * 0.02, lookAround * 0.25, -sway * 0.02],
    head: [0.03, lookAround * 0.75 - 0.12, 0],
    weapon: add(base.weapon, [0, breath * 0.008, 0]),
  };
}

/** Fußbahn beim Laufen: am Boden gleichmäßig nach hinten, dann angehoben nach vorn. */
const STANCE = 0.34;
function runFoot(phase: number): { z: number; y: number; pitch: number } {
  const front = 0.47;
  const back = front - RUN_STRIDE * STANCE;
  if (phase < STANCE) {
    const k = phase / STANCE;
    const push = smooth(clamp01((k - 0.55) / 0.45));
    return { z: mix(front, back, k), y: 0.12 + push * 0.17, pitch: mix(-0.22 * (1 - clamp01(k / 0.2)), 0.85, push) };
  }
  const speed = RUN_STRIDE;
  const [z, y, pitch] = curve(
    [
      [STANCE - 0.02, back + speed * 0.02, 0.27, 0.8], [STANCE, back, 0.29, 0.85], [0.48, -0.74, 0.62, 1.25], [0.62, -0.28, 0.68, 0.95],
      [0.76, 0.34, 0.5, 0.3], [0.88, 0.66, 0.3, -0.2], [1, front, 0.12, -0.22], [1.02, front - speed * 0.02, 0.12, -0.2],
    ],
    phase,
  );
  return { z: z!, y: y!, pitch: pitch! };
}

function run(t: number, aiming: boolean): Pose {
  const phase = t / RUN_SECONDS;
  const l = runFoot(phase % 1);
  const r = runFoot((phase + 0.5) % 1);
  const swing = cos((phase - 0.04) * TAU);
  // Zwei Hüpfer je Zyklus: tief beim Aufsetzen, hoch im Flug
  const bob = -cos((phase - STANCE / 2) * 2 * TAU);
  const lean = aiming ? 0.12 : 0.24;
  const pose: Pose = {
    ...base,
    hips: [sin((phase + 0.08) * TAU) * 0.02, 0.98 + bob * 0.045, 0.02],
    hipsRot: [lean * 0.45, -swing * 0.2, sin((phase + 0.1) * TAU) * 0.05],
    spine: [lean * 0.35, swing * 0.16, 0],
    chest: [lean * 0.3, swing * 0.24, 0],
    head: [-lean * 0.8, -swing * 0.2, 0],
    weapon: [-0.1 + swing * 0.05, -0.1 + bob * 0.015, 0.31],
    weaponRot: [0.18 + bob * 0.05, 0.95 + swing * 0.12, 0.35],
    footL: [0.1, l.y, l.z], footR: [-0.1, r.y, r.z], footPitchL: l.pitch, footPitchR: r.pitch, footYawL: 0.05, footYawR: -0.05,
  };
  if (!aiming) return pose;
  return {
    ...pose,
    spine: [lean * 0.3, swing * 0.2 - 0.1, 0],
    chest: [0.05, -0.28, 0],
    head: [-0.08, 0.3, 0.1],
    weapon: [-0.1, 1.61 + bob * 0.025, 0.36], weaponRot: [0.02 + bob * 0.012, swing * 0.02, 0], weaponSpace: 'model',
  };
}

/** Fußbahn beim Gehen: länger am Boden, flach über den Boden nach vorn, Ferse zuerst. */
const TREAD = 0.6;
function walkFoot(phase: number): { z: number; y: number; pitch: number } {
  const front = 0.42;
  const back = front - WALK_STRIDE * TREAD;
  if (phase < TREAD) {
    const k = phase / TREAD;
    const push = smooth(clamp01((k - 0.68) / 0.32));
    return { z: mix(front, back, k), y: 0.12 + push * 0.1, pitch: mix(-0.3 * (1 - clamp01(k / 0.18)), 0.62, push) };
  }
  const [z, y, pitch] = curve(
    [[TREAD - 0.02, back + WALK_STRIDE * 0.02, 0.21, 0.6], [TREAD, back, 0.22, 0.62], [0.72, -0.3, 0.32, 0.7], [0.84, 0.12, 0.24, 0.1], [0.94, 0.4, 0.17, -0.28], [1, front, 0.12, -0.3], [1.02, front - WALK_STRIDE * 0.02, 0.12, -0.26]],
    phase,
  );
  return { z: z!, y: y!, pitch: pitch! };
}

/** Gehen: aufrecht, Gewehr vor der Brust, der Blick wandert. */
function walk(t: number): Pose {
  const phase = t / WALK_SECONDS;
  const [l, r] = [walkFoot(phase % 1), walkFoot((phase + 0.5) % 1)];
  const swing = cos((phase - 0.02) * TAU);
  const bob = -cos((phase - TREAD / 2 + 0.05) * 2 * TAU);
  return {
    ...base,
    hips: [sin((phase + 0.06) * TAU) * 0.03, 0.985 - bob * 0.018, 0],
    hipsRot: [0.05, -swing * 0.12, sin((phase + 0.06) * TAU) * 0.035],
    spine: [0.07, swing * 0.1, 0], chest: [0.04, swing * 0.13, 0], head: [-0.04, -swing * 0.12, 0],
    weapon: [-0.11 + swing * 0.02, -0.13 - bob * 0.008, 0.3], weaponRot: [0.5, 0.78 + swing * 0.06, 0.18],
    footL: [0.11, l.y, l.z], footR: [-0.11, r.y, r.z], footPitchL: l.pitch, footPitchR: r.pitch, footYawL: 0.1, footYawR: -0.1,
  };
}

/** Anschlag im Stehen. `kick` ist der Rückstoß eines Feuerstoßes. */
function aim(kick: number, breath: number): Pose {
  return {
    ...base,
    hips: [0, 0.985, 0.0 - kick * 0.035],
    hipsRot: [0.06, -0.5, 0],
    spine: [0.1 - kick * 0.05, -0.05, 0],
    chest: [0.04 - kick * 0.09, 0.12, 0],
    head: [0.03, 0.4, 0.12],
    weapon: [-0.11, 1.62 + breath * 0.004 + kick * 0.012, 0.3 - kick * 0.09],
    weaponRot: [-kick * 0.07, kick * 0.02, 0],
    weaponSpace: 'model',
    footL: [0.2, 0.12, 0.38], footR: [-0.22, 0.12, -0.34], footYawL: 0.1, footYawR: -0.75,
  };
}

/** Feuerstoß von drei Schuss, danach ruhiger Anschlag. */
const fire = (t: number): Pose => aim(burst(t), sin((t / 2.4) * TAU));

type Key = [time: number, pose: Partial<Pose>];

/** Haltungen zu festen Zeiten, dazwischen weich überblendet. Nicht genannte Werte bleiben wie zuvor. */
function sequence(start: Pose, keys: Key[]): (t: number) => Pose {
  const full: [number, Pose][] = [[0, start]];
  for (const [time, change] of keys) full.push([time, { ...full.at(-1)![1], ...change }]);
  const names = (Object.keys(start) as (keyof Pose)[]).filter((k) => k !== 'weaponSpace');
  return (t) => {
    const out = { ...start } as Record<string, unknown>;
    for (const name of names) {
      const values = curve(full.map(([time, p]) => [time, ...[p[name] as number | P3].flat()]), t);
      out[name] = values.length === 1 ? values[0] : values;
    }
    return out as unknown as Pose;
  };
}

/** Haltung zu Beginn eines Sterbens: Gewehr im Modellraum, damit es zu Boden fallen kann. */
const struck: Pose = { ...aim(0, 0), handL: [0.45, 1.5, 0.3], handR: [-0.45, 1.5, 0.3] };

/** Getroffen, knickt ein, fällt auf den Rücken. */
const dieBack = sequence(struck, [
  [0.09, { hips: [0.02, 1.0, -0.12], spine: [-0.18, -0.2, 0], chest: [-0.3, -0.25, 0.08], head: [-0.35, 0.2, 0], weapon: [-0.15, 1.6, 0.2], weaponRot: [-0.4, 0.2, 0] }],
  [0.34, {
    hips: [0.03, 0.82, -0.42], hipsRot: [-0.35, -0.35, 0], spine: [-0.1, -0.1, 0], chest: [-0.1, -0.15, 0.1], head: [0.25, 0.1, 0],
    holdL: 0, holdR: 0.4, handL: [0.72, 1.55, 0.05], handR: [-0.62, 1.45, 0.0], weapon: [-0.4, 1.25, 0.25], weaponRot: [-0.9, 0.5, 0.6],
    footL: [0.2, 0.12, 0.2], footR: [-0.22, 0.2, -0.3], footPitchR: 0.5,
  }],
  [0.62, {
    hips: [0.02, 0.3, -0.72], hipsRot: [-1.15, -0.15, 0], spine: [-0.05, 0, 0], chest: [0.05, 0, 0], head: [0.35, 0, 0],
    holdR: 0, handL: [0.85, 0.75, -1.1], handR: [-0.8, 0.7, -1.0], weapon: [-0.75, 0.4, 0.0], weaponRot: [-0.3, 0.9, 1.3],
    footL: [0.24, 0.16, 0.12], footR: [-0.26, 0.14, 0.0], footPitchL: -0.35, footPitchR: -0.1,
  }],
  [0.76, {
    hips: [0.02, 0.17, -0.8], hipsRot: [-1.6, -0.08, 0], chest: [-0.05, 0, 0], head: [-0.05, 0.15, 0], handL: [0.92, 0.1, -1.35], handR: [-0.86, 0.12, -1.2],
    weapon: [-0.95, 0.07, -0.1], weaponRot: [0, 1.05, 1.5], footL: [0.26, 0.2, 0.08], footR: [-0.28, 0.16, 0.02], footPitchL: -0.6, footPitchR: -0.6,
  }],
  [0.9, { hips: [0.02, 0.2, -0.8], chest: [0.04, 0, 0], footL: [0.28, 0.25, 0.1] }],
  [1.25, {
    hips: [0.02, 0.17, -0.8], chest: [-0.03, 0, 0], head: [-0.05, 0.6, 0], footL: [0.36, 0.13, 0.16], footR: [-0.3, 0.13, 0.12], footPitchL: -1.15, footPitchR: -1.2,
    footYawL: 0.5, footYawR: -0.6,
  }],
]);

/** Sackt auf die Knie und kippt nach vorn. */
const dieFront = sequence(struck, [
  [0.1, { hips: [0, 0.98, 0.05], chest: [0.3, 0.05, 0], head: [0.3, 0.1, 0], weapon: [-0.1, 1.45, 0.32], weaponRot: [0.35, 0.1, 0] }],
  [0.4, {
    hips: [0, 0.6, 0.12], hipsRot: [0.12, -0.15, 0], spine: [0.2, 0, 0], chest: [0.3, 0, 0], head: [0.45, 0, 0], holdL: 0, handL: [0.35, 0.85, 0.5],
    weapon: [-0.4, 0.8, 0.45], weaponRot: [0.7, -0.2, -0.6], footL: [0.2, 0.2, -0.3], footR: [-0.2, 0.2, -0.38], footPitchL: 1.1, footPitchR: 1.1, footYawL: 0, footYawR: 0,
  }],
  [0.68, {
    hips: [0, 0.52, 0.16], hipsRot: [0.35, -0.05, 0.05], spine: [0.35, 0, 0], chest: [0.25, 0, 0], holdR: 0, handR: [-0.45, 0.4, 0.7], handL: [0.4, 0.45, 0.75],
    weapon: [-0.55, 0.1, 0.8], weaponRot: [0, -0.5, -1.4], footL: [0.2, 0.14, -0.36], footR: [-0.2, 0.14, -0.42], footPitchL: 1.45, footPitchR: 1.45,
  }],
  [0.98, {
    hips: [0, 0.2, 0.3], hipsRot: [1.42, 0.05, 0.08], spine: [0.05, 0, 0], chest: [0.02, 0, 0], head: [-0.25, 0.3, 0], handR: [-0.6, 0.1, 1.05], handL: [0.55, 0.1, 1.25],
    footL: [0.2, 0.18, -0.56], footR: [-0.2, 0.16, -0.62], weapon: [-0.62, 0.07, 0.85],
  }],
  [1.1, { hips: [0, 0.22, 0.3], hipsRot: [1.5, 0.05, 0.08], footL: [0.2, 0.26, -0.55] }],
  [1.4, { hips: [0, 0.18, 0.3], hipsRot: [1.55, 0.08, 0.06], head: [-0.1, 0.65, 0], footL: [0.24, 0.12, -0.62], footR: [-0.24, 0.12, -0.64], footYawL: 0.5, footYawR: -0.4 }],
]);

/** Magazinwechsel: Gewehr kippen, leeres Magazin weg, neues aus der Tasche, einschlagen, durchladen. */
const reload = sequence({ ...aim(0, 0), handL: [0.12, 1.42, 0.5], handR: [-0.3, 1.3, 0.2] }, [
  [0.3, { weapon: [-0.12, 1.38, 0.3], weaponRot: [-0.42, 0.42, -0.35], head: [0.34, 0.05, 0.05], chest: [0.1, 0.05, 0], hips: [0, 0.99, 0] }],
  [0.5, { holdL: 0, handL: [0.0, 1.22, 0.42] }],
  [0.85, { handL: [0.28, 0.98, 0.12], chest: [0.16, 0.16, 0.05], head: [0.42, 0.25, 0] }],
  [1.05, { handL: [0.29, 0.96, 0.1] }],
  [1.45, { handL: [-0.02, 1.16, 0.42], chest: [0.1, 0.02, 0], head: [0.36, 0, 0] }],
  [1.55, { handL: [-0.04, 1.27, 0.42], weapon: [-0.12, 1.41, 0.3] }],
  [1.8, { handL: [-0.1, 1.46, 0.28], weapon: [-0.12, 1.38, 0.3] }],
  [1.95, { handL: [-0.06, 1.46, 0.08], weapon: [-0.12, 1.38, 0.27] }],
  [2.3, { holdL: 1, handL: [0.12, 1.42, 0.5], weaponRot: [0.1, 0.12, 0], weapon: [-0.12, 1.5, 0.3], head: [0.1, 0.25, 0.05], chest: [0.04, 0.1, 0] }],
]);

/** Entspannt: Gewehr hängt, eine Hand am Helm, dann schultert er wieder. */
const relax = sequence({ ...base, handL: [0.36, 1.05, 0.14] }, [
  [0.6, { weaponRot: [0.85, 0.7, 0.15], weapon: [-0.13, -0.22, 0.27], holdL: 0, handL: [0.34, 1.1, 0.16], hips: [0.045, 1.045, 0], hipsRot: [0, 0.1, 0.035] }],
  [1.4, { handL: [0.17, 1.98, 0.14], head: [0.16, 0.1, -0.08], chest: [0.06, -0.08, 0] }],
  [1.9, { handL: [0.19, 2.0, 0.12], head: [0.1, 0.05, 0.06] }],
  [2.7, { handL: [0.35, 1.08, 0.1], head: [0, 0.5, 0], chest: [0, 0.1, 0] }],
  [3.9, { head: [0.02, 0.55, 0] }],
  [4.8, { head: [0.02, -0.4, 0], chest: [0, -0.06, 0], hips: [-0.04, 1.05, 0], hipsRot: [0, 0.05, -0.03] }],
  [5.8, { holdL: 1, handL: [0.36, 1.05, 0.14], weapon: base.weapon, weaponRot: base.weaponRot, head: [0, -0.3, 0] }],
  [7, { head: [0, 0, 0], chest: [0, 0, 0], hips: [0, 1.06, 0], hipsRot: [0, 0, 0] }],
]);

/** Hinter der Mauer: geduckt mit dem Gewehr vor der Brust, ab und zu ein Blick darüber. */
function cover(t: number): Pose {
  const breath = sin((t / 2) * TAU);
  const up = curve([[0, 0], [2.6, 0], [3.2, 1], [4.6, 1], [5.1, 0], [7.9, 0]], t, 8)[0]!;
  const look = curve([[0, -0.3], [1.6, 0.35], [3.2, -0.45], [4.4, 0.45], [5.4, 0.1], [7, -0.35]], t, 8)[0]!;
  return {
    ...base,
    hips: [0, mix(0.7, 0.9, up) + breath * 0.004, -0.06], hipsRot: [0.2, 0.15, 0], spine: [mix(0.34, 0.16, up) + breath * 0.012, 0, 0], chest: [mix(0.2, 0.06, up), look * 0.2, 0],
    head: [mix(-0.32, -0.2, up), look * 0.8, 0],
    weapon: [-0.1, -0.12, 0.27], weaponRot: [-0.95, 0.35, 0.1],
    footL: [0.2, 0.12, 0.3], footR: [-0.2, 0.17, -0.3], footPitchL: 0, footPitchR: 0.5, footYawL: 0.3, footYawR: -0.35,
  };
}

/** Von einer Explosion nach hinten geschleudert. */
const dieBlast = sequence(struck, [
  [0.12, {
    hips: [0, 1.45, -0.5], hipsRot: [-0.5, 0.2, 0.15], spine: [0.25, 0, 0], chest: [0.3, 0, 0], head: [0.5, 0, 0], holdL: 0, holdR: 0,
    handL: [0.7, 1.7, 0.1], handR: [-0.7, 1.6, 0.15], footL: [0.3, 1.0, 0.25], footR: [-0.25, 0.8, 0.15], footPitchL: 0.3, footPitchR: 0.4,
    weapon: [-0.4, 1.9, 0.2], weaponRot: [-1, 0.8, 0.5], footYawL: 0, footYawR: 0,
  }],
  [0.36, {
    hips: [0.05, 1.75, -1.5], hipsRot: [-1.35, 0.4, 0.3], spine: [0.1, 0, 0], chest: [-0.1, 0, 0], head: [0.2, 0, 0], handL: [0.8, 2.0, -1.9], handR: [-0.65, 2.1, -1.9],
    footL: [0.4, 2.0, -0.75], footR: [-0.15, 1.6, -0.65], weapon: [-0.9, 2.2, -0.6], weaponRot: [-2.6, 1.6, 1.2],
  }],
  [0.66, {
    hips: [0.1, 0.55, -2.55], hipsRot: [-1.75, 0.5, 0.25], chest: [-0.15, 0, 0], handL: [0.95, 0.7, -3.1], handR: [-0.55, 0.7, -3.2], footL: [0.45, 0.95, -1.75], footR: [0.0, 0.7, -1.65],
    weapon: [-1.4, 0.6, -1.4], weaponRot: [-4.5, 2.2, 1.5],
  }],
  [0.76, {
    hips: [0.1, 0.18, -2.8], hipsRot: [-1.6, 0.5, 0.05], chest: [0, 0, 0], head: [-0.1, 0, 0], handL: [1.0, 0.1, -3.2], handR: [-0.6, 0.12, -3.45], footL: [0.5, 0.4, -1.98], footR: [0.05, 0.25, -1.9],
    footPitchL: -0.8, footPitchR: -0.8, weapon: [-1.55, 0.07, -1.7], weaponRot: [-6.28, 2.4, 1.5],
  }],
  [0.9, { hips: [0.1, 0.3, -3.0], hipsRot: [-1.5, 0.55, 0], footL: [0.5, 0.3, -2.12], handL: [1.05, 0.25, -3.3] }],
  [1.05, { hips: [0.1, 0.17, -3.12], hipsRot: [-1.58, 0.55, 0], handL: [1.1, 0.08, -3.3], handR: [-0.6, 0.08, -3.6], footL: [0.55, 0.14, -2.2], footR: [0.05, 0.13, -2.16] }],
  [1.4, { head: [-0.05, -0.6, 0], footPitchL: -1.2, footPitchR: -1.2, footYawL: 0.8, footYawR: -0.2 }],
]);

/** Waffe quer vor der Brust, beide Hände frei. */
const slung: Partial<Pose> = { holdL: 0, holdR: 0, weapon: [-0.05, -0.28, 0.24], weaponRot: [0.9, 1.35, 0.3], weaponSpace: 'chest' };

/** Am Fallschirm: Hände an den Gurten, Beine pendeln. */
function hang(t: number): Pose {
  const swing = sin((t / 3) * TAU);
  const kick = sin((t / 3) * TAU + 1.1);
  return {
    ...base, ...slung,
    hips: [swing * 0.06, 1.12, 0], hipsRot: [-0.12 + kick * 0.05, swing * 0.1, swing * 0.07], spine: [0.08, 0, 0], chest: [0.05, 0, -swing * 0.03], head: [0.3, swing * 0.3, 0],
    handL: [0.27 + swing * 0.05, 2.28, 0.05], handR: [-0.27 + swing * 0.05, 2.28, 0.05],
    footL: [0.17, 0.24 + kick * 0.05, 0.2 + kick * 0.1], footR: [-0.17, 0.2 - kick * 0.05, 0.02 - kick * 0.12], footPitchL: 0.45, footPitchR: 0.6, footYawL: 0.15, footYawR: -0.15,
  };
}

/** Am Seil: Hände vor dem Gesicht, Füße klemmen das Seil. */
function rope(t: number): Pose {
  const w = sin((t / 0.8) * TAU);
  return {
    ...base, ...slung,
    hips: [0, 1.1, -0.24], hipsRot: [-0.18, w * 0.06, 0], spine: [0.14, 0, 0], chest: [0.1, 0, 0], head: [0.42, 0.2, 0],
    handL: [0.05, 1.86 + w * 0.03, 0.12], handR: [-0.05, 1.64 - w * 0.03, 0.12],
    footL: [0.08, 0.34, 0.1 + w * 0.02], footR: [-0.08, 0.3, 0.12 - w * 0.02], footPitchL: 0.35, footPitchR: 0.35, footYawL: -0.2, footYawR: 0.2,
  };
}

/** Auf einem Knie. `t`: Phase von 0 bis 1 für die arbeitenden Hände. */
function kneel(t: number, left: P3, right: P3): Pose {
  const w = sin(t * TAU);
  return {
    ...base, ...slung,
    hips: [0, 0.6, -0.08], hipsRot: [0.16, 0.05, 0], spine: [0.26 + w * 0.03, 0, 0], chest: [0.16, w * 0.06, 0], head: [0.2, -w * 0.08, 0],
    handL: add(left, [w * 0.05, cos(t * TAU) * 0.05, w * 0.04]), handR: add(right, [-w * 0.05, sin(t * TAU * 2) * 0.05, cos(t * TAU) * 0.05]),
    footL: [0.17, 0.12, 0.34], footR: [-0.17, 0.2, -0.46], footPitchL: 0, footPitchR: 1.15, footYawL: 0.1, footYawR: -0.1, knee: [0, 0, 1],
  };
}

/** Mörser im Knien: Das Rohr steht vor dem Soldaten. Nach dem Schuss greift er eine neue Granate und lässt sie ins Rohr gleiten. */
const MORTAR: Partial<Pose> = { weapon: [0, 0.36, 0.66], weaponRot: [-1.02, 0, 0], weaponSpace: 'model' };
const mortarRest: Pose = { ...kneel(0, [0.16, 0.95, 0.52], [-0.16, 0.9, 0.5]), ...MORTAR };
const mortar = sequence(mortarRest, [
  [0.05, { weapon: [0, 0.3, 0.64], hips: [0, 0.57, -0.1], head: [0.5, 0, 0], handL: [0.3, 1.45, 0.05], handR: [-0.3, 1.45, 0.05] }],
  [0.4, { weapon: [0, 0.36, 0.66], hips: [0, 0.6, -0.08], head: [0.4, 0, 0] }],
  [1.0, { handL: [0.18, 0.95, 0.52], handR: [-0.42, 0.62, 0.12], chest: [0.3, -0.35, 0], head: [0.3, -0.4, 0] }],
  [1.7, { handL: [0.12, 1.0, 0.72], handR: [-0.12, 1.42, 0.92], chest: [0.12, 0.05, 0], head: [0.1, 0, 0] }],
  [2.2, { handR: [-0.1, 1.38, 0.94] }],
  [2.6, { handL: [0.16, 0.95, 0.52], handR: [-0.16, 0.9, 0.5], chest: [0.16, 0, 0], head: [0.2, 0, 0] }],
]);

/** Rückstoß eines Feuerstoßes von drei Schuss. */
function burst(t: number): number {
  let kick = 0;
  for (const shot of [0, 0.09, 0.18]) {
    const s = t - shot;
    if (s >= 0) kick = Math.max(kick * 0.6, s < 0.025 ? s / 0.025 : Math.exp(-(s - 0.025) * 15));
  }
  return kick;
}

/** Anschlag auf einem Knie: kleineres Ziel, ruhigere Hand. */
function fireKneeling(t: number): Pose {
  const kick = burst(t);
  const breath = sin((t / 2.4) * TAU);
  return {
    ...aim(kick, breath),
    hips: [0, 0.6, -0.1 - kick * 0.03], hipsRot: [0.1, -0.42, 0], spine: [0.14 - kick * 0.05, -0.05, 0], chest: [0.05 - kick * 0.08, 0.1, 0],
    weapon: [-0.11, 1.25 + breath * 0.004 + kick * 0.01, 0.28 - kick * 0.08],
    footL: [0.17, 0.12, 0.36], footR: [-0.2, 0.2, -0.48], footPitchL: 0, footPitchR: 1.15, footYawL: 0.1, footYawR: -0.3,
  };
}

/** Flach auf dem Bauch, das Gewehr auf dem Zweibein. */
function fireProne(t: number): Pose {
  const kick = burst(t) * 0.7;
  const breath = sin((t / 2.4) * TAU);
  return {
    ...base,
    hips: [0, 0.2, -0.62 - kick * 0.02], hipsRot: [1.42, 0, 0], spine: [-0.18, 0, 0], chest: [-0.3 - kick * 0.03, 0, 0], head: [-0.72, 0.08, 0.05],
    weapon: [-0.1, 0.42 + breath * 0.003 + kick * 0.008, 0.5 - kick * 0.06], weaponRot: [-kick * 0.03, 0, 0], weaponSpace: 'model',
    footL: [0.3, 0.12, -1.55], footR: [-0.32, 0.12, -1.5], footPitchL: 1.4, footPitchR: 1.4, footYawL: 0.6, footYawR: -0.6, knee: [0, -1, 0],
  };
}

/** Wache auf einem Knie: Gewehr halb hoch, der Blick wandert. */
function guard(t: number): Pose {
  const breath = sin((t / 2) * TAU);
  const look = curve([[0, 0], [1.1, -0.6], [2.6, -0.55], [3.6, 0.5], [5.2, 0.6], [6.2, 0]], t, 7)[0]!;
  return {
    ...base,
    hips: [0, 0.6 + breath * 0.004, -0.08], hipsRot: [0.1, 0, 0], spine: [0.12 + breath * 0.012, 0, 0], chest: [0.06, look * 0.25, 0], head: [0, look * 0.75, 0],
    weapon: [-0.06, -0.14 + breath * 0.006, 0.32], weaponRot: [0.3, 0.5, 0.1],
    footL: [0.17, 0.12, 0.34], footR: [-0.18, 0.2, -0.46], footPitchL: 0, footPitchR: 1.15, footYawL: 0.1, footYawR: -0.1,
  };
}

/** Handzeichen des Commanders: Arm hoch, zweimal nach vorn weisen. */
const signalRest: Pose = { ...base, holdL: 0, handL: [0.36, 1.05, 0.14] };
const signal = sequence(signalRest, [
  [0.35, { handL: [0.34, 2.25, 0.12], chest: [-0.04, 0.12, 0], head: [-0.05, 0.2, 0] }],
  [0.6, { handL: [0.3, 2.28, 0.1] }],
  [0.85, { handL: [0.24, 1.72, 0.78], chest: [0.1, -0.16, 0], head: [0.02, 0, 0] }],
  [1.15, { handL: [0.32, 2.12, 0.3], chest: [0, 0.05, 0] }],
  [1.4, { handL: [0.24, 1.7, 0.8], chest: [0.1, -0.16, 0] }],
  [1.8, { handL: [0.24, 1.68, 0.78] }],
  [2.3, { handL: [0.36, 1.05, 0.14], chest: [0, 0, 0], head: [0, 0, 0] }],
]);

/** Sieg: Gewehr hoch und auf der Stelle hüpfen. */
function cheer(t: number): Pose {
  const w = Math.abs(sin((t / 1.1) * PI));
  const s = sin((t / 1.1) * TAU);
  return {
    ...base,
    hips: [0, 0.99 + w * 0.12, 0], hipsRot: [0, s * 0.12, 0], spine: [-0.08, 0, 0], chest: [-0.1, s * 0.1, 0], head: [-0.25, 0, 0],
    weapon: [-0.32, 2.12 + w * 0.14, 0.08], weaponRot: [-0.9, 0.35, 0.2], weaponSpace: 'model', holdL: 0,
    handL: [0.4 + s * 0.04, 2.1 + w * 0.12, 0.1], footL: [0.17, 0.12 + w * 0.07, 0.05], footR: [-0.17, 0.12 + w * 0.07, -0.05], footPitchL: w * 0.45, footPitchR: w * 0.45,
  };
}

/** Abgeführt: ruhiger Schritt, Hände am Hinterkopf. Die Waffe liegt unsichtbar weit weg. */
const NOWHERE: Partial<Pose> = { weapon: [0, -6, 0], weaponRot: [0, 0, 0], weaponSpace: 'model', holdL: 0, holdR: 0 };
function led(t: number): Pose {
  const w = walk(t);
  const swing = cos((t / WALK_SECONDS) * TAU);
  return { ...w, ...NOWHERE, head: [0.22, w.head[1] * 0.5, 0], handL: [0.15 + swing * 0.01, 1.93, 0.02], handR: [-0.15 + swing * 0.01, 1.93, 0.02] };
}

/** Rennt ohne Waffe um sein Leben: Die Arme schwingen gegen die Beine. */
function flee(t: number): Pose {
  const s = cos((t / RUN_SECONDS - 0.04) * TAU);
  return { ...run(t, false), ...NOWHERE, handL: [0.28, 1.28 - s * 0.16, 0.08 - s * 0.36], handR: [-0.28, 1.28 + s * 0.16, 0.08 + s * 0.36] };
}

/** Startzeichen am Katapult: im Ausfallschritt tief in die Knie, ein Arm weist zum Bug, der andere hinten hoch. */
const launchSign = sequence({ ...base, ...NOWHERE, handL: [0.32, 1.1, 0.1], handR: [-0.32, 1.1, 0.1] }, [
  [0.3, { handR: [-0.3, 2.25, 0.1], handL: [0.3, 1.2, 0.2], hips: [0, 1.0, 0] }],
  [0.6, { handR: [-0.24, 2.3, 0.14] }],
  [0.95, { hips: [0, 0.62, 0.06], hipsRot: [0.45, 0, 0], spine: [0.25, 0, 0], chest: [0.1, -0.15, 0], head: [-0.5, 0, 0], footL: [0.16, 0.12, 0.62], footR: [-0.2, 0.2, -0.62], footPitchR: 1.0, handL: [0.3, 0.78, 1.18], handR: [-0.42, 1.25, -0.62] }],
  [2.2, { hips: [0, 0.6, 0.08] }],
  [2.8, { hips: [0, 1.04, 0], hipsRot: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], footL: [0.19, 0.12, 0.06], footR: [-0.2, 0.12, -0.08], footPitchR: 0, handL: [0.32, 1.1, 0.1], handR: [-0.32, 1.1, 0.1] }],
]);

/** Einweiser: Beide Arme schwingen über dem Kopf auf und zu. */
function waveIn(t: number): Pose {
  const s = 0.5 - 0.5 * cos((t / 1.4) * TAU);
  return { ...idle(0), ...NOWHERE, head: [-0.12, 0, 0], handL: [mix(0.72, 0.16, s), mix(1.75, 2.42, s), 0.14], handR: [mix(-0.72, -0.16, s), mix(1.75, 2.42, s), 0.14] };
}

/** Geht oder steht mit freien Händen. */
function empty(p: Pose, swing = 0): Pose {
  return { ...p, ...NOWHERE, handL: [0.31, 1.02 + Math.abs(swing) * 0.05, 0.04 - swing * 0.26], handR: [-0.31, 1.02 + Math.abs(swing) * 0.05, 0.04 + swing * 0.26] };
}

/** Trägt eine Rakete vor der Brust. */
const carry = (t: number): Pose => ({ ...walk(t), ...NOWHERE, handL: [0.26, 1.28, 0.36], handR: [-0.26, 1.28, 0.36] });

/** Ergibt sich: steht mit erhobenen Händen da und schaut sich um. */
function surrender(t: number): Pose {
  const i = idle(t);
  const s = sin((t / 3) * TAU) * 0.02;
  return { ...i, ...NOWHERE, handL: [0.42 + s, 2.12 + s, 0.12], handR: [-0.42 + s, 2.1 - s, 0.12] };
}

/** Schwer verletzt am Boden, auf einen Ellbogen gestützt, eine Hand am Bauch, ab und zu ein Winken. */
function wounded(t: number): Pose {
  const breath = sin((t / 2) * TAU);
  const wave = curve([[0, 0], [2.6, 0], [3.1, 1], [3.5, 0.75], [3.9, 1], [4.5, 0]], t, 6)[0]!;
  return {
    ...base, ...NOWHERE,
    hips: [0, 0.17, 0], hipsRot: [-1.12, 0.25, 0.18], spine: [0.3 + breath * 0.02, 0, 0], chest: [0.28, 0.1, 0], head: [0.3 - wave * 0.15, wave * 0.4, 0.1],
    handL: [mix(0.06, 0.42, wave), mix(0.5, 1.12, wave), mix(-0.14, -0.32, wave)], handR: [-0.42, 0.1, -0.72],
    footL: [0.2, 0.12, 0.86], footR: [-0.16, 0.12, 0.58], footPitchL: -0.6, footPitchR: -0.1, footYawL: 0.6, footYawR: -0.4, knee: [0, 1, 0.3],
  };
}

/** Einschlag in der Nähe: hinwerfen und den Kopf schützen. Bleibt am Ende liegen. */
const dive = sequence(struck, [
  [0.22, { hips: [0, 0.72, 0.12], hipsRot: [0.55, 0, 0], spine: [0.25, 0, 0], chest: [0.15, 0, 0], head: [-0.3, 0, 0], weapon: [-0.3, 0.8, 0.5], weaponRot: [0.2, 0.2, 0], weaponSpace: 'model', holdL: 0, handL: [0.35, 0.5, 0.62] }],
  [0.46, { hips: [0, 0.24, -0.3], hipsRot: [1.4, 0, 0], spine: [0.02, 0, 0], chest: [0.02, 0, 0], head: [-0.25, 0, 0], weapon: [-0.42, 0.12, 0.35], weaponRot: [0, 0.25, 1.4], handL: [0.3, 0.12, 0.55], footL: [0.24, 0.16, -1.25], footR: [-0.24, 0.16, -1.2], footPitchL: 1.4, footPitchR: 1.4 }],
  [0.8, { hips: [0, 0.17, -0.34], head: [0.15, 0, 0], holdR: 0, handL: [0.14, 0.42, 0.52], handR: [-0.14, 0.42, 0.52] }],
  [1.1, { hips: [0, 0.165, -0.34] }],
]);

/** Streifschuss: Ein Ruck zur Seite, zwei Schritte, dann fängt er sich wieder. */
const stagger = sequence(struck, [
  [0.12, { hips: [-0.06, 0.96, -0.1], hipsRot: [-0.16, 0.35, 0.16], spine: [-0.18, 0.2, 0.1], chest: [-0.2, 0.35, 0], head: [-0.2, 0.3, 0.1], footR: [-0.26, 0.14, -0.34] }],
  [0.36, { hips: [-0.12, 0.9, -0.16], hipsRot: [0.22, 0.2, 0.1], spine: [0.3, 0.1, 0], chest: [0.24, 0.1, 0], head: [0.2, 0, 0], footL: [0.12, 0.12, 0.2] }],
  [0.62, { hips: [-0.04, 0.96, -0.06], hipsRot: [0.12, 0.05, 0], spine: [0.12, 0, 0], chest: [0.08, 0, 0], head: [0, 0, 0] }],
  [0.95, { hips: [0, 1.04, 0], hipsRot: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], footR: [-0.2, 0.12, -0.08], footL: [0.19, 0.12, 0.06] }],
]);

/** Zieht einen Verletzten hinter sich her: gebückt, Hände tief nach hinten. */
function drag(t: number): Pose {
  const w = walk(t);
  const pull = sin((t / WALK_SECONDS) * 2 * TAU) * 0.03;
  return { ...w, ...NOWHERE, hips: [w.hips[0], 0.86, 0], hipsRot: [0.42, w.hipsRot[1], w.hipsRot[2]], spine: [0.32, 0, 0], chest: [0.2, 0, 0], head: [-0.6, 0, 0], handL: [0.2, 0.78, -0.42 + pull], handR: [-0.2, 0.78, -0.42 + pull] };
}

export const CLIPS: Clip[] = [
  { name: 'abgefuehrt', duration: WALK_SECONDS, loop: true, pose: led },
  { name: 'fliehen', duration: RUN_SECONDS, loop: true, pose: flee },
  { name: 'startzeichen', duration: 2.8, loop: false, pose: launchSign },
  { name: 'einwinken', duration: 1.4, loop: true, pose: waveIn },
  { name: 'frei_gehen', duration: WALK_SECONDS, loop: true, pose: (t) => empty(walk(t), cos((t / WALK_SECONDS) * TAU)) },
  { name: 'frei_stehen', duration: 6, loop: true, pose: (t) => empty(idle(t)) },
  { name: 'tragen', duration: WALK_SECONDS, loop: true, pose: carry },
  { name: 'ergeben', duration: 6, loop: true, pose: surrender },
  { name: 'verwundet', duration: 6, loop: true, pose: wounded },
  { name: 'hinwerfen', duration: 1.1, loop: false, pose: dive },
  { name: 'taumeln', duration: 0.95, loop: false, pose: stagger },
  { name: 'ziehen', duration: WALK_SECONDS, loop: true, pose: drag },
  { name: 'knien_feuern', duration: 2.4, loop: false, pose: fireKneeling },
  { name: 'liegen_feuern', duration: 2.4, loop: false, pose: fireProne },
  { name: 'sichern', duration: 7, loop: true, pose: guard },
  { name: 'zeichen', duration: 2.3, loop: false, pose: signal },
  { name: 'jubeln', duration: 1.1, loop: true, pose: cheer },
  { name: 'schirm', duration: 3, loop: true, pose: hang },
  { name: 'seil', duration: 0.8, loop: true, pose: rope },
  { name: 'heilen', duration: 1.6, loop: true, pose: (t) => kneel(t / 1.6, [0.12, 0.62, 0.5], [-0.12, 0.6, 0.5]) },
  { name: 'arbeiten', duration: 1, loop: true, pose: (t) => ({ ...kneel(t, [0.14, 1.0, 0.52], [-0.14, 0.92, 0.55]), hips: [0, 0.66, -0.08] }) },
  { name: 'moerser', duration: 2.8, loop: false, pose: mortar },
  { name: 'stehen', duration: 6, loop: true, pose: idle },
  { name: 'gehen', duration: WALK_SECONDS, loop: true, pose: walk },
  { name: 'nachladen', duration: 2.6, loop: false, pose: reload },
  { name: 'ruhen', duration: 7, loop: false, pose: relax },
  { name: 'deckung', duration: 8, loop: true, pose: cover },
  { name: 'laufen', duration: RUN_SECONDS, loop: true, pose: (t) => run(t, false) },
  { name: 'laufen_zielen', duration: RUN_SECONDS, loop: true, pose: (t) => run(t, true) },
  { name: 'feuern', duration: 2.4, loop: false, pose: fire },
  { name: 'sterben_hinten', duration: 1.3, loop: false, pose: dieBack },
  { name: 'sterben_vorn', duration: 1.45, loop: false, pose: dieFront },
  { name: 'sterben_explosion', duration: 1.45, loop: false, pose: dieBlast },
];
