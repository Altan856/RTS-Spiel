/** Feinde in der eigenen Basis: Solange sie da sind, bleiben sie im Bild und auf der Karte rot markiert. */
import { HUMAN } from '../core/player';
import { INTRUDERS } from '../data/rules';
import type { Unit, World } from '../sim/types';
import { allied, isSeen } from '../sim/world';

let [last, checked, from]: [Unit[], number, World | null] = [[], -1, null];

/** Sichtbare Feinde nah an eigenen Gebäuden, ein paar Mal je Sekunde neu bestimmt. */
export function intrudersOf(w: World): Unit[] {
  if (w === from && w.time >= checked && w.time < checked + INTRUDERS.every) return last.length ? last.filter((u) => !u.dead) : last;
  [checked, from] = [w.time, w];
  const own = w.buildings.filter((b) => b.team === HUMAN && b.type !== 'mauer');
  last = w.units.filter((u) => !u.dead && !allied(w, u.team, HUMAN) && !u.def.oneWay && isSeen(w, u) && own.some((b) => Math.hypot(b.x - u.x, b.z - u.z) < INTRUDERS.near + b.radius));
  return last;
}
