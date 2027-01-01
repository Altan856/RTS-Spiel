/** Landungsboot: sucht sich selbst den passenden Strand, holt Truppen dort ab und setzt sie dort ab. */
import { turnTowards } from '../core/math';
import { TRANSPORT } from '../data/rules';
import { LANDING } from '../data/ships';
import { UNITS } from '../data/units';
import { cellAt, CELLS, cellX, cellZ, GRID, SEA_CELLS } from '../map/terrain';
import { atShore } from './houses';
import { orderMove, setGoal } from './orders';
import { fieldToCell, freeCellNear, isBlocked, lineIsFree, onWater, whole } from './pathing';
import type { Unit, World } from './types';
import { isHuman, spawnUnit } from './world';

const UNREACHED = 65535;
/** So viele Zellen darf das Land vom Boot entfernt sein. */
const GANGWAY = 3;
/** Und so viele muss die Schiffsmitte mindestens entfernt bleiben, damit nur der Bug aufläuft. */
const BOW = 2;

export const isLandingCraft = (u: Unit): boolean => u.def.armor === 'ship' && u.def.carries !== undefined;

interface Berth {
  cell: number;
  x: number;
  z: number;
  /** Freie Stelle davor, von der das Boot gerade einläuft. null = dort ist kein Platz. */
  from: [x: number, z: number] | null;
}

type Place = Pick<Berth, 'x' | 'z' | 'from'>;

/** Plätze am Ufer, die andere Boote schon haben oder gerade ansteuern, mit dem Raum hinter ihrem Heck. */
function takenBerths(w: World, group: readonly Unit[]): Place[] {
  const { runIn } = LANDING.berth;
  return w.units.filter((u) => !u.dead && isLandingCraft(u) && !group.includes(u)).map((u) => {
    const cell = u.berth ?? (u.order === 'move' && w.nearShore[u.goalCell] ? u.goalCell : -1);
    if (cell < 0) return { x: u.x, z: u.z, from: [u.x - Math.sin(u.heading) * runIn, u.z - Math.cos(u.heading) * runIn] };
    const [dx, dz] = inland(cell);
    return { x: cellX(cell), z: cellZ(cell), from: [cellX(cell) - dx * runIn, cellZ(cell) - dz * runIn] };
  });
}

/** In engen Buchten passt Bug neben Bug, aber die Hecks stoßen aneinander. Deshalb zählt auch der Platz dahinter. */
const tooClose = (a: Place, b: Place): boolean => {
  const { apart } = LANDING.berth;
  return Math.hypot(a.x - b.x, a.z - b.z) < apart || (a.from !== null && b.from !== null && Math.hypot(a.from[0] - b.from[0], a.from[1] - b.from[1]) < apart * 0.9);
};

/** Richtung vom Wasser zum Land, gemittelt über die Umgebung, damit das Boot quer zur Küste einläuft. */
function inland(c: number): [number, number] {
  const [cx, cz] = [c % GRID, Math.floor(c / GRID)];
  let [dx, dz] = [0, 0];
  for (let z = -5; z <= 5; z++) for (let x = -5; x <= 5; x++) {
    if (cx + x < 0 || cz + z < 0 || cx + x >= GRID || cz + z >= GRID || SEA_CELLS[(cz + z) * GRID + cx + x]) continue;
    const near = 1 / (x * x + z * z || 1);
    dx += x * near;
    dz += z * near;
  }
  const length = Math.hypot(dx, dz) || 1;
  return [dx / length, dz / length];
}

/** Nächstes begehbares Land, auch vom offenen Meer aus. */
function landNear(w: World, x: number, z: number): number {
  const near = freeCellNear(w, cellAt(x, z));
  if (!isBlocked(w, near)) return near;
  let [best, least] = [near, Infinity];
  for (let c = 0; c < CELLS; c++) {
    if (SEA_CELLS[c]) continue;
    const d = (cellX(c) - x) ** 2 + (cellZ(c) - z) ** 2;
    if (d < least && !isBlocked(w, c)) [best, least] = [c, d];
  }
  return best;
}

/**
 * Die besten Liegeplätze nebeneinander, einer je Boot: Boote und Truppen erreichen sie, und der Weg ist insgesamt kurz.
 * `patience`: wie viel ein Weg auf dem Wasser gegenüber einem zu Fuß zählt.
 */
function berthsFor(w: World, boats: readonly Unit[], x: number, z: number, patience: number, avoid: Place[] = []): Berth[] {
  const lead = boats[0]!;
  const sea = whole(w, onWater(true, () => fieldToCell(w, freeCellNear(w, cellAt(lead.x, lead.z)), true)));
  const land = whole(w, fieldToCell(w, landNear(w, x, z)));
  const spots: [score: number, cell: number][] = [];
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
    // Nur der Bug soll auf den Sand, nicht der halbe Rumpf
    if (walk !== UNREACHED) spots.push([walk + sea[c]! * patience + (gap < BOW * BOW ? 80 : 0), c]);
  }
  spots.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const taken = [...takenBerths(w, boats), ...avoid];
  const found: Berth[] = [];
  const { runIn } = LANDING.berth;
  // Erst nur Plätze mit gerader Einfahrt, dann auch die übrigen
  for (const strict of [true, false]) for (const [, cell] of spots) {
    if (found.length === boats.length) return found;
    const [px, pz] = [cellX(cell), cellZ(cell)];
    const [dx, dz] = inland(cell);
    const [fx, fz] = [px - dx * runIn, pz - dz * runIn];
    const place: Place = { x: px, z: pz, from: [fx, fz] };
    if ([...taken, ...found].some((t) => tooClose(t, place))) continue;
    const open = onWater(true, () => !isBlocked(w, cellAt(fx, fz)) && lineIsFree(w, px, pz, fx, fz, lead.def.body.width / 2 - 0.6));
    if (open || !strict) found.push({ cell, x: px, z: pz, from: open ? [fx, fz] : null });
  }
  return found;
}

/** Verteilt die Plätze so, dass sich die Wege der Boote nicht kreuzen: der Reihe nach entlang der Küste. */
function assign(boats: readonly Unit[], berths: Berth[]): [Unit, Berth][] {
  if (berths.length < 2) return berths.map((b, i) => [boats[i]!, b]);
  let [ax, az, far] = [0, 0, 0];
  for (const p of berths) for (const q of berths) {
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d > far) [ax, az, far] = [q.x - p.x, q.z - p.z, d];
  }
  const along = (e: { x: number; z: number }): number => e.x * ax + e.z * az;
  const row = [...berths].sort((p, q) => along(p) - along(q));
  return [...boats].sort((p, q) => along(p) - along(q) || p.id - q.id).flatMap((b, i) => (row[i] ? [[b, row[i]!] as [Unit, Berth]] : []));
}

/** Erst vor den Liegeplatz, dann gerade hinein. Wer schon davor liegt oder keinen Anlauf hat, fährt gleich hin. */
function approach(w: World, boat: Unit, berth: Berth): void {
  onWater(true, () => {
    const { from } = berth;
    if (!from || Math.hypot(boat.x - berth.x, boat.z - berth.z) < LANDING.berth.runIn) setGoal(w, boat, berth.x, berth.z, 'move', berth.cell);
    else {
      setGoal(w, boat, from[0], from[1], 'move', cellAt(from[0], from[1]));
      boat.berth = berth.cell;
    }
  });
}

/** Vor dem Liegeplatz angekommen: jetzt gerade einlaufen. true = es geht noch weiter. */
export function runIn(w: World, boat: Unit): boolean {
  const { berth, landAt: to } = boat;
  if (berth === undefined) return false;
  onWater(true, () => setGoal(w, boat, cellX(berth), cellZ(berth), 'move', berth));
  boat.landAt = to;
  return true;
}

/**
 * Schickt Boote an den Strand, der diesem Ort am nächsten liegt, jedes an seinen eigenen Platz. Mit Truppen an Bord steigen sie dort aus
 * und rücken nebeneinander dorthin vor. Zurück kommen die Boote, für die es keinen Weg gibt.
 */
export function landAt(w: World, boats: readonly Unit[], x: number, z: number, onward = true, avoid: Place[] = []): Unit[] {
  if (!boats.length) return [];
  const pairs = assign(boats, berthsFor(w, boats, x, z, TRANSPORT.seaWay.landing, avoid));
  const middle = [pairs.reduce((s, [, b]) => s + b.x, 0) / pairs.length, pairs.reduce((s, [, b]) => s + b.z, 0) / pairs.length] as const;
  for (const [boat, berth] of pairs) {
    approach(w, boat, berth);
    const { share } = LANDING.berth;
    if (boat.occupants.length) boat.landAt = { x: x + (berth.x - middle[0]) * share, z: z + (berth.z - middle[1]) * share, onward };
  }
  return boats.filter((b) => !pairs.some(([o]) => o === b));
}

/** Der Liegeplatz ist versperrt: einen anderen suchen, statt mit vollen Bänken davor zu warten. true = es geht dorthin. */
export function tryElsewhere(w: World, boat: Unit): boolean {
  const { landAt: to } = boat;
  if (!to || !boat.occupants.length) return false;
  const old = boat.berth ?? boat.goalCell;
  return !landAt(w, [boat], to.x, to.z, to.onward, [{ x: cellX(old), z: cellZ(old), from: null }]).length;
}

/** Das Boot kommt den Truppen entgegen. */
export function fetchTroops(w: World, boat: Unit, troops: Unit[]): boolean {
  const [x, z] = [troops.reduce((s, u) => s + u.x, 0) / troops.length, troops.reduce((s, u) => s + u.z, 0) / troops.length];
  const [berth] = berthsFor(w, [boat], x, z, TRANSPORT.seaWay.boarding);
  if (!berth) return false;
  approach(w, boat, berth);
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
  // Truppen des Computers suchen sich an Land selbst das nächste Ziel
  if (!isHuman(w, boat.team)) unit.raid = true;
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
