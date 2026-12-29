/** Landungsboot: sucht sich selbst den passenden Strand, holt Truppen dort ab und setzt sie dort ab. */
import { turnTowards } from '../core/math';
import { TRANSPORT } from '../data/rules';
import { LANDING } from '../data/ships';
import { UNITS } from '../data/units';
import { cellAt, CELLS, cellX, cellZ, GRID, SEA_CELLS } from '../map/terrain';
import { atShore } from './houses';
import { orderMove, setGoal } from './orders';
import { fieldToCell, freeCellNear, isBlocked, onWater, whole } from './pathing';
import type { Unit, World } from './types';
import { spawnUnit } from './world';

const UNREACHED = 65535;
/** So viele Zellen darf das Land vom Boot entfernt sein. */
const GANGWAY = 3;
/** Und so viele muss die Schiffsmitte mindestens entfernt bleiben, damit nur der Bug aufläuft. */
const BOW = 2;

export const isLandingCraft = (u: Unit): boolean => u.def.armor === 'ship' && u.def.carries !== undefined;

/**
 * Bester Strand für Boot und Truppen: beide erreichen ihn, und der Weg ist insgesamt kurz.
 * `patience`: wie viel ein Weg auf dem Wasser gegenüber einem zu Fuß zählt.
 */
export function beachFor(w: World, boat: Unit, x: number, z: number, patience: number): number {
  const sea = whole(w, onWater(true, () => fieldToCell(w, freeCellNear(w, cellAt(boat.x, boat.z)), true)));
  const land = whole(w, fieldToCell(w, freeCellNear(w, cellAt(x, z))));
  let best = -1;
  let least = Infinity;
  for (let c = 0; c < CELLS; c++) {
    if (!SEA_CELLS[c] || !w.nearShore[c] || sea[c] === UNREACHED) continue;
    const [cx, cz] = [c % GRID, Math.floor(c / GRID)];
    let walk = UNREACHED;
    let gap = Infinity;
    for (let dz = -GANGWAY; dz <= GANGWAY; dz++) for (let dx = -GANGWAY; dx <= GANGWAY; dx++) {
      if (dx * dx + dz * dz > GANGWAY * GANGWAY || cx + dx < 0 || cz + dz < 0 || cx + dx >= GRID || cz + dz >= GRID) continue;
      const n = (cz + dz) * GRID + cx + dx;
      if (isBlocked(w, n)) continue;
      gap = Math.min(gap, dx * dx + dz * dz);
      walk = Math.min(walk, land[n]!);
    }
    if (walk === UNREACHED) continue;
    // Nur der Bug soll auf den Sand, nicht der halbe Rumpf
    const score = walk + sea[c]! * patience + (gap < BOW * BOW ? 80 : 0);
    if (score < least) [least, best] = [score, c];
  }
  return best;
}

/** Schickt das Boot an den Strand, der diesem Ort am nächsten liegt. Mit Truppen an Bord steigen sie dort aus und rücken dorthin vor. false = kein Weg. */
export function landAt(w: World, boat: Unit, x: number, z: number, onward = true): boolean {
  const beach = beachFor(w, boat, x, z, TRANSPORT.seaWay.landing);
  if (beach < 0) return false;
  onWater(true, () => setGoal(w, boat, cellX(beach), cellZ(beach), 'move', beach));
  if (boat.occupants.length) boat.landAt = { x, z, onward };
  return true;
}

/** Das Boot kommt den Truppen entgegen. */
export function fetchTroops(w: World, boat: Unit, troops: Unit[]): boolean {
  const [x, z] = [troops.reduce((s, u) => s + u.x, 0) / troops.length, troops.reduce((s, u) => s + u.z, 0) / troops.length];
  const beach = beachFor(w, boat, x, z, TRANSPORT.seaWay.boarding);
  if (beach < 0) return false;
  onWater(true, () => setGoal(w, boat, cellX(beach), cellZ(beach), 'move', beach));
  return true;
}

/** Am Strand angekommen: Klappe auf, alle hinaus. */
export function openRamp(w: World, boat: Unit): void {
  onWater(false, () => {
    if (boat.landAt && boat.occupants.length && atShore(w, boat)) startUnloading(boat);
  });
}

export function startUnloading(boat: Unit): void {
  if (!boat.dropping) boat.dropIn = LANDING.storm.first;
  boat.dropping = true;
}

/** Nächstes Stück Land vor dem Boot. */
const landBy = (w: World, boat: Unit): [number, number] => {
  const c = onWater(false, () => freeCellNear(w, cellAt(boat.x, boat.z), 8));
  return [cellX(c), cellZ(c)];
};

/** Läuft gerade jemand über die Klappe dieses Boots, oder kommt gleich jemand? */
export const rampInUse = (w: World, boat: Unit): boolean =>
  boat.dropping || w.units.some((u) => !u.dead && ((u.exit?.angle !== undefined && u.exit.building === boat.id) || (u.order === 'enter' && u.houseId === boat.id && Math.hypot(u.x - boat.x, u.z - boat.z) < 22)));

/** Am Strand dreht das Boot den Bug zum Land und bleibt liegen, solange die Klappe gebraucht wird. true = es liegt fest. */
export function holdAtBeach(w: World, boat: Unit, dt: number): boolean {
  const crossing = w.units.some((u) => !u.dead && u.exit?.angle !== undefined && u.exit.building === boat.id);
  if (!boat.dropping && !crossing && (boat.order !== 'idle' || !rampInUse(w, boat))) return false;
  boat.speed = 0;
  const [x, z] = landBy(w, boat);
  boat.heading = turnTowards(boat.heading, Math.atan2(x - boat.x, z - boat.z), boat.def.turnRate! * dt);
  return true;
}

/** Einer nach dem anderen stürmt hinaus: erst schnurgerade über die Klappe, an Land fächern sie sich auf. */
export function stepRamp(w: World, boat: Unit, dt: number): void {
  boat.dropIn -= dt;
  if (boat.dropIn > 0) return;
  const o = boat.occupants.shift();
  if (!o) {
    boat.dropping = false;
    boat.landAt = null;
    return;
  }
  const foot = UNITS[o.type].armor === 'infantry';
  boat.dropIn = foot ? LANDING.storm.every : LANDING.storm.vehicle;
  const n = boat.occupants.length;
  const [bx, bz] = landBy(w, boat);
  const [sin, cos] = [Math.sin(boat.heading), Math.cos(boat.heading)];
  const { side, first } = LANDING.rows;
  const [across, ahead] = foot ? [(n % 2 ? 1 : -1) * side, first] : [0, LANDING.vehicles[0]];
  const [x, z] = [boat.x + sin * ahead + cos * across, boat.z + cos * ahead - sin * across];
  const angle = Math.atan2(bx - boat.x, bz - boat.z);
  const unit = spawnUnit(w, o.type, boat.team, x, z, { heading: boat.heading, xp: o.xp, rank: o.rank });
  unit.hp = Math.min(unit.maxHp, o.hp);
  // Bis hinter die Wasserlinie, die Hinteren laufen nicht so weit
  let left = 2;
  while (left < 18 && onWater(false, () => isBlocked(w, cellAt(x + Math.sin(angle) * left, z + Math.cos(angle) * left)))) left += 0.5;
  left += foot ? 0.8 + (n % 3) * 0.7 : 2.6;
  const { fan } = LANDING;
  const goal = boat.landAt?.onward ? boat.landAt : null;
  let to: [number, number];
  if (goal) {
    // Rund um den angetippten Ort verteilt
    const [a, r] = [n * 2.4, fan.gap * Math.sqrt(n) * (foot ? 1 : 3)];
    to = [goal.x + Math.sin(a) * r, goal.z + Math.cos(a) * r];
  } else {
    const a = angle + ((n % 5) / 4 - 0.5) * fan.angle;
    const r = fan.ahead + (n % 2) * 2;
    to = [bx + Math.sin(a) * r, bz + Math.cos(a) * r];
  }
  onWater(false, () => orderMove(w, [unit], 'attackMove', ...to));
  unit.exit = { building: boat.id, facing: 0, left, angle };
  if (!boat.occupants.length) w.emit({ type: 'garrison', shelter: boat, team: boat.team, inside: false });
}
