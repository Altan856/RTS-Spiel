/**
 * Taktischer Bombenangriff: Der Pilot sieht, ob sein Ziel Teil einer Gruppe ist, und legt eine ganze Reihe Bomben über sie. Er überlegt einmal beim Ausklinken, wo die Gruppe
 * beim Einschlag sein wird: Wer kämpft oder gleich ankommt, bleibt stehen, wer marschiert, läuft weiter. Danach steht die Stelle fest, die Bomben verfolgen niemanden.
 * Mehrere Bomber teilen sich die Gruppe auf.
 */
import { BOMBING } from '../data/bombing';
import { lerp } from '../core/math';
import type { Entity, Unit, World } from './types';
import { allied, isHuman, isSeen } from './world';

const C = BOMBING.carpet;
type Point = [x: number, z: number];

/** Wo steht dieser Gegner beim Einschlag? So, wie ein Mensch es von oben einschätzt: nach Richtung, Tempo und dem, was er gerade tut. */
export function whereWillItBe(u: Unit, seconds: number): Point {
  if (u.speed < 0.3 || (u.target && !u.target.dead && u.order !== 'move')) return [u.x, u.z];
  // Kurz vor dem Ziel hält er an, sonst läuft er weiter. Auf langen Wegen zählt auch, wohin die Reise geht
  const [gx, gz] = [u.goalX - u.x, u.goalZ - u.z];
  const left = Math.hypot(gx, gz);
  const way = Math.min(u.speed * seconds, left);
  const [hx, hz] = [Math.sin(u.heading), Math.cos(u.heading)];
  const [dx, dz] = left > 1 ? [lerp(hx, gx / left, C.foresee), lerp(hz, gz / left, C.foresee)] : [hx, hz];
  const d = Math.hypot(dx, dz) || 1;
  return [u.x + (dx / d) * way, u.z + (dz / d) * way];
}

export interface Carpet { x: number; z: number; length: number; width: number; bombs: number }

/** Liegt diese Stelle schon unter fallenden Bomben oder in der Reihe, die ein anderer Bomber gerade legt? */
function taken(w: World, u: Unit, [x, z]: Point): boolean {
  if (w.bombs.some((b) => b.drop && b.team === u.team && Math.hypot(b.x - x, b.z - z) < b.radius * 0.8)) return true;
  return w.units.some((o) => {
    const aim = o !== u && !o.dead && o.team === u.team ? o.flight?.aim : undefined;
    if (!aim?.carpet?.left || w.time > aim.until) return false;
    const [dx, dz, sin, cos] = [x - aim.x, z - aim.z, Math.sin(o.heading), Math.cos(o.heading)];
    return Math.abs(dx * sin + dz * cos) < aim.carpet.length / 2 + C.margin && Math.abs(dx * cos - dz * sin) < aim.carpet.width / 2 + C.margin;
  });
}

/** Plan für diesen Anflug, null bei einem einzelnen Ziel, `gedeckt`, wenn die anderen schon alles abdecken. `heading`: Flugrichtung, `bombs`: was noch an Bord ist. */
export function planCarpet(w: World, u: Unit, t: Entity, heading: number, bombs: number, seconds: number): Carpet | 'gedeckt' | null {
  if (t.kind !== 'unit') return null;
  const human = isHuman(w, u.team);
  const spots: Point[] = [];
  for (const o of w.units) {
    if (o.dead || allied(w, o.team, u.team) || o.y > 3 || (o.def.armor !== 'infantry' && o.def.armor !== 'vehicle') || Math.hypot(o.x - t.x, o.z - t.z) > C.reach || (human && !isSeen(w, o, u.team))) continue;
    spots.push(whereWillItBe(o, seconds));
  }
  if (spots.length < C.from) return null;
  // Was schon unter fallenden Bomben liegt, überlässt er den anderen
  const list = spots.filter((p) => !taken(w, u, p));
  if (list.length < C.worth) return 'gedeckt';
  // Mitte der dichtesten Stelle: Jeder zählt umso mehr, je mehr andere um ihn herum sind
  const weight = list.map(([x, z]) => list.filter(([a, b]) => Math.hypot(a - x, b - z) < C.dense).length);
  const sum = weight.reduce((n, v) => n + v, 0);
  const [cx, cz] = [list.reduce((n, p, i) => n + p[0] * weight[i]!, 0) / sum, list.reduce((n, p, i) => n + p[1] * weight[i]!, 0) / sum];
  // Länge und Breite der Gruppe in Flugrichtung, damit die Reihe sie ganz überdeckt
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  const along = Math.sqrt(list.reduce((n, [x, z]) => n + ((x - cx) * sin + (z - cz) * cos) ** 2, 0) / list.length);
  const across = Math.sqrt(list.reduce((n, [x, z]) => n + ((x - cx) * cos - (z - cz) * sin) ** 2, 0) / list.length);
  const count = Math.min(bombs, Math.max(C.least, Math.ceil(list.length * C.each)));
  return { x: cx, z: cz, length: Math.min(C.longest, Math.max(C.shortest, along * 3)), width: Math.min(C.widest, across * 2), bombs: count };
}
