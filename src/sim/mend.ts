/** Reparatur in der Basis: Fahrzeuge fahren zur Fabrik, Soldaten gehen zur Kaserne, Hubschrauber zum Flughafen, Schiffe zum Hafen. */
import { MEND } from '../data/rules';
import type { BuildingType } from '../data/buildings';
import { CELL, cellAt } from '../map/terrain';
import { standHere } from './orders';
import { fieldToBuilding, fieldToCell, freeCellNear, inFront } from './pathing';
import type { Building, Unit, World } from './types';
import { moveTowards, swims } from './units';

/** Wo diese Einheit wieder heil wird. Jets erledigen das von selbst auf ihrem Stellplatz. */
export function mendsAt(u: Unit): BuildingType | null {
  if (u.flight || u.def.crew || u.def.hauler) return null;
  const { armor } = u.def;
  return armor === 'infantry' ? 'kaserne' : armor === 'air' ? 'flugfeld' : armor === 'ship' ? 'werft' : 'fabrik';
}

export function nearestWorkshop(w: World, u: Unit): Building | null {
  const type = mendsAt(u);
  let best: Building | null = null;
  let nearest = Infinity;
  for (const b of w.buildings) {
    if (b.team !== u.team || b.type !== type || !b.done || b.dead) continue;
    const d = Math.hypot(b.x - u.x, b.z - u.z);
    if (d < nearest) [nearest, best] = [d, b];
  }
  return best;
}

export const isHurt = (u: Unit): boolean => u.hp < u.maxHp - 0.5;

export function orderMend(u: Unit, b: Building): void {
  u.order = 'mend';
  u.houseId = b.id;
  u.guard = u.target = u.waypoint = u.march = null;
  u.repathIn = u.stuckFor = 0;
}

const distanceToEdge = (u: Unit, b: Building): number => {
  const half = (b.def.size * CELL) / 2;
  return Math.hypot(Math.max(0, Math.abs(u.x - b.x) - half), Math.max(0, Math.abs(u.z - b.z) - half));
};

/** Auf dem Weg zur Werkstatt und davor, bis alles heil ist. Die Reparatur selbst übernimmt `stepWorkshops`. */
export function stepMend(w: World, u: Unit, dt: number): void {
  const b = w.buildings.find((o) => o.id === u.houseId && !o.dead && o.team === u.team && o.done);
  if (!b || !isHurt(u)) {
    standHere(u);
    return;
  }
  if (distanceToEdge(u, b) < MEND.reach * 0.75) {
    u.speed = 0;
    return;
  }
  // Vor dem Tor ist Platz, jeder stellt sich etwas versetzt hin.
  const [x, z] = inFront(b, MEND.reach * 0.55, ((u.id % 5) - 2) * 2.6);
  const cell = freeCellNear(w, cellAt(x, z));
  const field = swims(u) || u.def.armor === 'air' ? (wide: boolean) => fieldToCell(w, cell, wide) : (wide: boolean) => fieldToBuilding(w, b, wide);
  if (moveTowards(w, u, x, z, field, dt) && distanceToEdge(u, b) > MEND.reach) standHere(u);
}

/** Wer verletzt oder beschädigt neben der passenden Werkstatt steht, wird versorgt. Das kostet etwas Kupfer. */
export function stepWorkshops(w: World, dt: number): void {
  for (const u of w.units) {
    if (u.dead || u.speed > 0.6 || !isHurt(u) || w.time - u.lastHit < MEND.calm) continue;
    const type = mendsAt(u);
    if (!type) continue;
    const b = w.buildings.find((o) => o.team === u.team && o.type === type && o.done && !o.dead && o.stun <= 0 && distanceToEdge(u, o) < MEND.reach);
    if (!b) continue;
    const share = Math.min(MEND.perSecond * dt, 1 - u.hp / u.maxHp);
    const price = share * u.def.cost * MEND.price;
    if (w.money[u.team] < price) continue;
    w.money[u.team] -= price;
    u.hp = Math.min(u.maxHp, u.hp + share * u.maxHp);
    u.healedAt = w.time;
  }
}
