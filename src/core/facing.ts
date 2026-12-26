/** Ausrichtung von Gebäuden in Vierteldrehungen. 0 = Tor nach vorn zur Kamera (+z), 1 = nach rechts, 2 = nach hinten, 3 = nach links. */
export type Facing = 0 | 1 | 2 | 3;

const COS = [1, 0, -1, 0] as const;
const SIN = [0, 1, 0, -1] as const;

export const isFacing = (v: unknown): v is Facing => v === 0 || v === 1 || v === 2 || v === 3;
export const nextFacing = (f: Facing): Facing => ((f + 1) % 4) as Facing;
/** Drehung um die Hochachse, zugleich Fahrtrichtung aus dem Tor. */
export const facingAngle = (f: Facing): number => (f * Math.PI) / 2;

/** Lage im Gebäude (x zur Seite, z zum Tor) als Abstand auf der Karte. */
export const turned = (f: Facing, x: number, z: number): [number, number] => [x * COS[f] + z * SIN[f], z * COS[f] - x * SIN[f]];
/** Umkehrung: Abstand auf der Karte als Lage im Gebäude. */
export const unturned = (f: Facing, x: number, z: number): [number, number] => [x * COS[f] - z * SIN[f], x * SIN[f] + z * COS[f]];

/** Punkt auf der Karte zu einer Lage im Gebäude. */
export const at = (b: { x: number; z: number; facing: Facing }, x: number, z: number): [number, number] => {
  const [dx, dz] = turned(b.facing, x, z);
  return [b.x + dx, b.z + dz];
};
