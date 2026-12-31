/**
 * Geleit: Kriegsschiffe fahren in einem Ring um den Flugzeugträger, er liegt immer in der Mitte.
 * Kommt ein Gegner nah genug, laufen sie ihm entgegen und kehren danach auf ihren Platz zurück.
 */
import { clamp, wrapAngle } from '../core/math';
import { ESCORT } from '../data/rules';
import { cellAt, SEA_ROOM, WORLD } from '../map/terrain';
import { standHere } from './orders';
import { fieldToCell, lineIsFree } from './pathing';
import type { Unit, World } from './types';
import { moveTowards } from './units';

const E = ESCORT;
export const isCarrier = (u: Unit): boolean => u.def.squadron !== undefined && !u.dead;
/** Wer Geleit fährt: bewaffnete Schiffe außer Trägern, Landungsbooten und unbemannten Sprengbooten. */
export const canEscort = (u: Unit): boolean => u.def.armor === 'ship' && !u.dead && u.def.weapon !== undefined && !u.def.squadron && !u.def.oneWay && !u.def.carries;

export const escortsOf = (w: World, ship: Unit): Unit[] => w.units.filter((u) => !u.dead && u.escort?.ship === ship.id);

/** Plätze rund um den Träger, der erste genau voraus. Ab dem neunten Schiff gibt es einen zweiten, weiteren Ring. */
export function ringSpots(ship: Unit, count: number): { ahead: number; aside: number }[] {
  const { length, width } = ship.def.body;
  return Array.from({ length: count }, (_, i) => {
    const inner = Math.min(count, E.ring);
    const outer = i >= E.ring;
    const n = outer ? count - E.ring : inner;
    const a = ((outer ? i - E.ring + 0.5 : i) / n) * Math.PI * 2;
    const far = outer ? E.second : 1;
    return { ahead: Math.cos(a) * (length / 2 + E.ahead) * far, aside: Math.sin(a) * (width / 2 + E.aside) * far };
  });
}

const placeOf = (ship: Unit, s: { ahead: number; aside: number }): [number, number] => {
  const h = ship.ring ?? ship.heading;
  const [sin, cos] = [Math.sin(h), Math.cos(h)];
  return [ship.x + sin * s.ahead + cos * s.aside, ship.z + cos * s.ahead - sin * s.aside];
};

/** Verteilt Begleiter auf den Ring, und zwar so, dass sich ihre Wege möglichst nicht kreuzen. Weitere Träger fahren in der Mitte daneben. */
export function formRing(ship: Unit, escorts: readonly Unit[], sisters: readonly Unit[] = []): void {
  ship.ring ??= ship.heading;
  const beam = ship.def.body.width + E.sister;
  sisters.forEach((u, i) => {
    // Abwechselnd links und rechts, auf der Seite, auf der der zweite schon liegt
    const [px, pz] = [u.x - ship.x, u.z - ship.z];
    const side = i ? -Math.sign(sisters[0]!.escort!.aside) : Math.sign(px * Math.cos(ship.ring!) - pz * Math.sin(ship.ring!)) || 1;
    u.escort = { ship: ship.id, ahead: 0, aside: side * beam, rank: 1 };
  });
  // Der Ring umschließt alle Träger
  const middle = sisters.reduce((n, u) => n + u.escort!.aside, 0) / (sisters.length + 1);
  const wide = (sisters.length * beam) / 2;
  const spots = ringSpots(ship, escorts.length).map((p) => ({ ahead: p.ahead, aside: p.aside + middle + (Math.abs(p.aside) > 4 ? Math.sign(p.aside) * wide : 0) }));
  const order = [...escorts].sort((a, b) => a.id - b.id);
  const cost = order.map((u) => spots.map((p) => {
    const [x, z] = placeOf(ship, p);
    return (x - u.x) ** 2 + (z - u.z) ** 2;
  }));
  const pick = order.map((_, k) => k);
  for (let round = 0, better = true; better && round < 20; round++) {
    better = false;
    for (let a = 0; a < pick.length; a++) for (let b = a + 1; b < pick.length; b++) {
      if (cost[a]![pick[b]!]! + cost[b]![pick[a]!]! >= cost[a]![pick[a]!]! + cost[b]![pick[b]!]! - 1) continue;
      [pick[a], pick[b]] = [pick[b]!, pick[a]!];
      better = true;
    }
  }
  order.forEach((u, k) => (u.escort = { ship: ship.id, ...spots[pick[k]!]!, rank: k + 1 }));
}

/**
 * Fährt ein Träger los, gehören seine Begleiter dazu, auch wenn sie nicht gewählt waren, und wer untätig in der Nähe liegt, schließt sich an.
 * Schiffe, die der Spieler schon einzeln weggeschickt hat (`apart`), bleiben, wo sie sind.
 */
export function withEscorts(w: World, units: Unit[]): Unit[] {
  const ships = units.filter(isCarrier);
  if (!ships.length) return units;
  const more = w.units.filter((u) => canEscort(u) && !u.apart && !units.includes(u) && ships.some((s) => s.team === u.team && (u.escort?.ship === s.id || (u.order === 'idle' && !u.escort && !u.target && u.stance === 'frei' && Math.hypot(u.x - s.x, u.z - s.z) < E.gather))));
  return [...units, ...more];
}

/** Nach dem Fahrbefehl: Schiffe um die mitfahrenden Träger ordnen. Mehrere Träger bilden einen gemeinsamen Verband. */
export function assignEscorts(units: readonly Unit[], x: number, z: number): void {
  const ships = units.filter(isCarrier);
  if (!ships.length) return;
  // Der in der Mitte führt
  const [mx, mz] = [ships.reduce((n, s) => n + s.x, 0) / ships.length, ships.reduce((n, s) => n + s.z, 0) / ships.length];
  const [lead, ...sisters] = [...ships].sort((a, b) => Math.hypot(a.x - mx, a.z - mz) - Math.hypot(b.x - mx, b.z - mz) || a.id - b.id);
  // Schon beim Losfahren auf den neuen Kurs ausgerichtet, sonst schwenkt der ganze Ring erst unterwegs
  if (Math.hypot(x - lead!.x, z - lead!.z) > lead!.def.body.length) lead!.ring = Math.atan2(x - lead!.x, z - lead!.z);
  formRing(lead!, units.filter(canEscort), sisters);
}

/**
 * Ruft alle eigenen Kampfschiffe zu diesen Trägern, egal wo sie sind und was sie gerade tun. Der Ring bildet sich sofort,
 * auch wenn der Träger liegt. Gibt zurück, wie viele kommen.
 */
export function callEscorts(w: World, carriers: readonly Unit[]): number {
  const [lead, ...sisters] = carriers;
  if (!lead) return 0;
  const ships = w.units.filter((u) => u.team === lead.team && canEscort(u));
  for (const u of ships) {
    standHere(u);
    u.apart = false;
  }
  formRing(lead, ships, sisters);
  return ships.length;
}

/** Beim Angriff bleibt ein Teil der Schiffe als Schutz beim Träger. Gibt zurück, wer bleibt. */
export function keepGuard(ships: readonly Unit[], units: readonly Unit[]): Unit[] {
  const able = units.filter(canEscort);
  const ship = ships[0];
  if (!ship || able.length < E.guardFrom) return [];
  const stay = [...able].sort((a, b) => Math.hypot(a.x - ship.x, a.z - ship.z) - Math.hypot(b.x - ship.x, b.z - ship.z)).slice(0, Math.floor(able.length * E.guardShare));
  for (const u of stay) standHere(u);
  formRing(ship, stay);
  return stay;
}

/** Der Ring schwenkt langsam mit. Der Träger fährt so, dass alle mitkommen, und nimmt etwas Fahrt weg, wenn jemand weit zurückhängt. */
export function stepEscorts(w: World, dt: number): void {
  for (const ship of w.units) {
    if (!isCarrier(ship) || ship.escort) continue;
    const list = escortsOf(w, ship);
    ship.pace = undefined;
    if (!list.length) {
      ship.ring = undefined;
      continue;
    }
    const before = ship.ring ?? ship.heading;
    if (sails(ship)) ship.ring = wrapAngle(before + clamp(wrapAngle(courseOf(ship) - before), -E.swing * dt, E.swing * dt));
    const behind = Math.max(...list.map((u) => (u.target ? 0 : -offset(ship, u).ahead)));
    ship.pace = Math.min(...list.map((u) => u.def.speed)) * E.pace * (behind > E.late ? E.wait : 1);
  }
}

const sails = (ship: Unit): boolean => ship.order === 'move' || ship.order === 'attackMove';
/** Wohin der Träger will, nicht wohin er beim Wenden gerade zeigt. */
const courseOf = (ship: Unit): number => (ship.waypoint && Math.hypot(ship.waypoint[0] - ship.x, ship.waypoint[1] - ship.z) > 8 ? Math.atan2(ship.waypoint[0] - ship.x, ship.waypoint[1] - ship.z) : ship.heading);

/** Lage zum eigenen Platz im Ring: vor ihm oder dahinter, und seitlich. */
function offset(ship: Unit, u: Unit): { ahead: number; aside: number } {
  const [x, z] = placeOf(ship, u.escort!);
  const h = ship.ring ?? ship.heading;
  const [dx, dz] = [u.x - x, u.z - z];
  return { ahead: dx * Math.sin(h) + dz * Math.cos(h), aside: dx * Math.cos(h) - dz * Math.sin(h) };
}

/**
 * Hält den Platz im Ring. false = kein Geleit oder gerade im Gefecht, dann gilt die übliche Bewegung.
 * Unterwegs steuert jeder einen Punkt weit VOR seinem Platz an. So dreht niemand um: Wer zurückhängt, holt auf, wer zu weit vorn ist, wird nur langsamer.
 */
export function keepStation(w: World, u: Unit, dt: number): boolean {
  if (!u.escort || (u.order !== 'move' && u.order !== 'attackMove' && u.order !== 'idle')) return false;
  const ship = w.units.find((s) => s.id === u.escort!.ship);
  if (!ship || !isCarrier(ship)) {
    u.escort = null;
    u.pace = undefined;
    standHere(u);
    return false;
  }
  // Wer dem Träger zu nahe kommt, wird bekämpft, aber niemand jagt über das halbe Meer
  if (u.target && u.order !== 'move') {
    if (Math.hypot(u.target.x - ship.x, u.target.z - ship.z) < E.leash) {
      u.pace = undefined;
      return false;
    }
    u.target = null;
  }
  u.line = null;
  const h = ship.ring ?? ship.heading;
  const [sin, cos] = [Math.sin(h), Math.cos(h)];
  const toGoal = Math.hypot(ship.goalX - ship.x, ship.goalZ - ship.z);
  if (sails(ship) && toGoal > E.lead * 0.5) {
    const { ahead } = offset(ship, u);
    const top = u.def.speed;
    u.pace = clamp(Math.max(ship.speed, ship.def.speed * 0.4) - ahead * E.catchUp, top * E.slowest, top);
    // Solange er unterwegs ist, gilt keine Regel fürs Festhängen am Ziel
    u.noProgressFor = 0;
    const [sx, sz] = placeOf(ship, u.escort);
    const reach = Math.min(E.lead, toGoal) + Math.max(0, ahead);
    const [x, z] = [sx + sin * reach, sz + cos * reach];
    // Führt der Weg durch enges Wasser oder um eine Insel, folgt jeder demselben Weg wie der Träger
    if (inside(x, z) && SEA_ROOM[cellAt(x, z)]! >= E.room && lineIsFree(w, u.x, u.z, x, z, u.def.body.width / 2)) moveTowards(w, u, x, z, () => fieldToCell(w, ship.goalCell, true), dt, 0.5);
    else moveTowards(w, u, ship.goalX, ship.goalZ, (wide) => fieldToCell(w, ship.goalCell, wide), dt, 0.5);
    return true;
  }
  // Der Träger liegt oder ist gleich da: auf den endgültigen Platz
  u.pace = undefined;
  const at = sails(ship) ? { x: ship.goalX, z: ship.goalZ } : ship;
  const spot = (k: number): [number, number] => [at.x + (sin * u.escort!.ahead + cos * u.escort!.aside) * k, at.z + (cos * u.escort!.ahead - sin * u.escort!.aside) * k];
  // Kein Platz am Ufer: enger heran, sonst bleibt es, wo es ist
  const free = [1, 0.8, 0.62].map(spot).find(([x, z]) => inside(x, z) && SEA_ROOM[cellAt(x, z)]! >= E.room);
  const close = Math.max(E.arrive, u.def.body.length * E.near);
  if (!free || Math.hypot(free[0] - u.x, free[1] - u.z) < close || moveTowards(w, u, free[0], free[1], (wide) => fieldToCell(w, cellAt(...free), wide), dt)) {
    u.speed = 0;
    if (u.order !== 'idle' && !sails(ship)) standHere(u);
    [u.homeX, u.homeZ] = [u.x, u.z];
  }
  return true;
}
const inside = (x: number, z: number): boolean => x > 4 && z > 4 && x < WORLD - 4 && z < WORLD - 4;
