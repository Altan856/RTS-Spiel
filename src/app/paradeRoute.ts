/** Sucht eine gerade, freie Strecke für die Siegesparade: am liebsten eine Stadtstraße, sonst offenes Land in der Nähe. */
import { PARADE } from '../data/parade';
import { CELL, cellAt, heightAt, STREETS, WORLD } from '../map/terrain';
import { isBlocked } from '../sim/pathing';
import type { World } from '../sim/types';

export interface Route { x: number; z: number; dx: number; dz: number; /** So weit von der Mitte stehen die Absperrungen. */ half: number; street: boolean; /** Die Zuschauer stehen auf dem Gehweg. */ kerb: boolean }
const R = PARADE.route;
const EDGE = 14;

/** Ist die Strecke frei, trocken und eben? */
function clear(w: World, x: number, z: number, dx: number, dz: number, wide: number, reach: number = R.reach, slope: number = R.slope): boolean {
  let [low, high] = [Infinity, -Infinity];
  for (let s = -reach; s <= reach; s += 2) for (let a = -wide; a <= wide; a += 2) {
    const [px, pz] = [x + dx * s - dz * a, z + dz * s + dx * a];
    if (px < EDGE || pz < EDGE || px > WORLD - EDGE || pz > WORLD - EDGE || isBlocked(w, cellAt(px, pz))) return false;
    const h = heightAt(px, pz);
    [low, high] = [Math.min(low, h), Math.max(high, h)];
    if (low < 0.05 || high - low > slope) return false;
  }
  return true;
}

/** `tall`: Das Bild ist höher als breit, dann zieht die Kolonne auf den Betrachter zu und die Zuschauer stehen enger. Sonst geht es quer durchs Bild. null = nirgends Platz. */
export function planRoute(w: World, near: { x: number; z: number }, tall: boolean): Route | null {
  let best: Route | null = null;
  let least = Infinity;
  let rules: { reach: number; open: number; slope: number } = R;
  const consider = (r: Route): void => {
    const along = Math.abs(r.dz) > Math.abs(r.dx);
    const score = Math.hypot(r.x - near.x, r.z - near.z) * 0.25 + (along === tall ? 0 : 45);
    if (score >= least || !clear(w, r.x, r.z, r.dx, r.dz, r.street ? R.wide : rules.open, rules.reach, rules.slope)) return;
    [least, best] = [score, r];
  };
  for (const r of STREETS.roads) {
    if (!r.city || r.points.length < 2) continue;
    const [a, b] = [r.points[0]!, r.points[r.points.length - 1]!].map(([x, z]) => [x * CELL, z * CELL] as const) as [readonly [number, number], readonly [number, number]];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let [dx, dz] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    for (let s = R.reach; s <= length - R.reach; s += 6) {
      const [x, z] = [a[0] + ((b[0] - a[0]) * s) / length, a[1] + ((b[1] - a[1]) * s) / length];
      // Immer zum Betrachter hin oder von links nach rechts
      if (dz < -0.5 || (Math.abs(dz) <= 0.5 && dx < 0)) [dx, dz] = [-dx, -dz];
      consider({ x, z, dx, dz, half: tall ? Math.min(R.lane, r.half * CELL) : r.half * CELL, street: true, kerb: !tall || r.half * CELL <= R.lane });
    }
  }
  if (best) return best;
  for (rules of [R, ...PARADE.tight]) {
    const step = rules === R ? 8 : 5;
    for (let x = EDGE; x < WORLD - EDGE; x += step) for (let z = EDGE; z < WORLD - EDGE; z += step) {
      consider({ x, z, dx: 0, dz: 1, half: R.lane, street: false, kerb: false });
      consider({ x, z, dx: 1, dz: 0, half: R.lane, street: false, kerb: false });
    }
    if (best) return best;
  }
  return null;
}
