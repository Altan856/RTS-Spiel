/**
 * Flugabwehr im Verband: Kämpfen die Panzer, fährt sie nicht weiter in den Gegner hinein. Sie bleibt ein Stück dahinter,
 * schießt auf alles in der Luft und rückt erst mit den anderen nach. Alle übrigen Truppen verhalten sich wie immer.
 */
import { COVER } from '../data/rules';
import { EFFECT } from '../data/weapons';
import { cellAt } from '../map/terrain';
import { freeCellNear } from './pathing';
import type { Unit, World } from './types';
import { distanceTo } from './world';

/** Trifft gut in der Luft, aber kaum gegen Panzer. */
export function isAirGuard(u: Unit): boolean {
  const { weapon, armor } = u.def;
  return armor === 'vehicle' && weapon !== undefined && EFFECT[weapon.kind].air > 0 && EFFECT[weapon.kind].vehicle < COVER.weakBelow;
}

/** Kameraden auf demselben Weg, die gerade am Boden kämpfen. */
const fighting = (w: World, u: Unit): Unit[] => w.units.filter((m) => m !== u && m.team === u.team && !m.dead && !m.flight && m.def.armor !== 'air' && m.def.armor !== 'ship' && (m.order === 'attackMove' || m.order === 'attack') && m.target && !isAirGuard(m) &&
  Math.hypot(m.x - u.x, m.z - u.z) < COVER.reach && Math.hypot(m.goalX - u.goalX, m.goalZ - u.goalZ) < COVER.sameGoal && distanceTo(m, m.target) < m.def.weapon!.range + COVER.contact);

/** Wo sie gerade stehen soll, sonst null: freie Fahrt. Einmal je Suchtakt neu berechnet. */
export function findCover(w: World, u: Unit): void {
  const mates = fighting(w, u);
  if (!mates.length) {
    if (u.cover && w.time > u.cover.until) u.cover = null;
    return;
  }
  const middle = (list: { x: number; z: number }[]): [number, number] => [list.reduce((n, e) => n + e.x, 0) / list.length, list.reduce((n, e) => n + e.z, 0) / list.length];
  const [fx, fz] = middle(mates);
  const [ex, ez] = middle(mates.map((m) => m.target!));
  const d = Math.hypot(fx - ex, fz - ez) || 1;
  const [x, z] = [fx + ((fx - ex) / d) * COVER.behind, fz + ((fz - ez) / d) * COVER.behind];
  const until = w.time + COVER.linger;
  // Kleine Verschiebungen der Front lassen sie stehen, sonst zuckt sie hin und her
  if (u.cover && Math.hypot(u.cover.x - x, u.cover.z - z) < COVER.shift) u.cover.until = until;
  else u.cover = { x, z, cell: freeCellNear(w, cellAt(x, z)), until };
}
