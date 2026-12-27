export const TAU = Math.PI * 2;

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Winkel in den Bereich -PI bis PI bringen. */
export const wrapAngle = (a: number): number => {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
};

export const lerpAngle = (a: number, b: number, t: number): number => a + wrapAngle(b - a) * t;

/** Dreht `from` um höchstens `maxStep` in Richtung `to`. */
export const turnTowards = (from: number, to: number, maxStep: number): number =>
  wrapAngle(from + clamp(wrapAngle(to - from), -maxStep, maxStep));

/** Quadrat. In Spiellogik und Karten immer so statt mit `**`, das rechnet nicht jeder Browser gleich. */
export const sq = (v: number): number => v * v;
