/** Wer mit dem Fallschirm oder am Seil gelandet ist, greift von selbst an, bis ringsum nichts mehr steht oder ein anderer Befehl kommt. */
import { AIRLIFT } from '../data/airlift';
import { orderMove } from './orders';
import type { Entity, Unit, World } from './types';
import { isWall } from './walls';
import { allied, isHuman, isSeen } from './world';

/** Einmal je Sekunde: Gelandete ohne Aufgabe bekommen das nächste Ziel, Trupps mit demselben Ziel gehen gemeinsam. */
export function stepRaids(w: World): void {
  const parties = new Map<Entity, Unit[]>();
  for (const u of w.units) {
    if (!u.raid || u.dead || u.fall > 0) continue;
    if (u.order !== 'idle') {
      // Ein anderer Auftrag geht vor
      if (u.order !== 'attackMove') u.raid = false;
      continue;
    }
    if (u.target) continue;
    const next = u.def.weapon ? nearestFoe(w, u) : null;
    if (next) parties.set(next, [...(parties.get(next) ?? []), u]);
    else u.raid = false;
  }
  for (const [foe, units] of parties) orderMove(w, units, 'attackMove', foe.x, foe.z);
}

function nearestFoe(w: World, u: Unit): Entity | null {
  let best: Entity | null = null;
  let near = AIRLIFT.drop.raid;
  const consider = (e: Entity, known: boolean): void => {
    if (e.dead || !known || allied(w, e.team, u.team)) return;
    const d = Math.hypot(e.x - u.x, e.z - u.z);
    if (d < near) [near, best] = [d, e];
  };
  for (const e of w.units) if (!e.sortie && e.def.armor !== 'air') consider(e, !isHuman(w, u.team) || isSeen(w, e, u.team));
  // Gebäude haben sie schon aus der Luft gesehen
  for (const b of w.buildings) if (!isWall(b)) consider(b, true);
  return best;
}
