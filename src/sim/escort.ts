/**
 * Geleit: Kriegsschiffe fahren in einem Ring um den Flugzeugträger, er liegt immer in der Mitte.
 * Kommt ein Gegner nah genug, laufen sie ihm entgegen und kehren danach auf ihren Platz zurück.
 */
import { clamp, wrapAngle } from '../core/math';
import { ESCORT } from '../data/rules';
import { cellAt, SEA_ROOM } from '../map/terrain';
import { helm } from './helm';
import { standHere } from './orders';
import { fieldToCell, lineIsFree } from './pathing';
import type { Unit, World } from './types';
import { moveTowards, shift } from './units';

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

/** Verteilt Begleiter auf den Ring. Jeder bekommt den Platz, der ihm am nächsten liegt. */
export function formRing(ship: Unit, escorts: readonly Unit[]): void {
  ship.ring ??= ship.heading;
  const spots = ringSpots(ship, escorts.length).map((s) => ({ ...s, at: placeOf(ship, s) }));
  const pairs = escorts.flatMap((u) => spots.map((s) => ({ u, s, d: Math.hypot(s.at[0] - u.x, s.at[1] - u.z) }))).sort((a, b) => a.d - b.d || a.u.id - b.u.id);
  const placed = new Set<Unit>();
  const taken = new Set<object>();
  for (const { u, s } of pairs) {
    if (placed.has(u) || taken.has(s)) continue;
    placed.add(u);
    taken.add(s);
    u.escort = { ship: ship.id, ahead: s.ahead, aside: s.aside, rank: placed.size };
  }
}

/** Fährt ein Träger los, gehören seine Begleiter dazu, auch wenn sie nicht gewählt waren, und wer untätig in der Nähe liegt, schließt sich an. */
export function withEscorts(w: World, units: Unit[]): Unit[] {
  const ships = units.filter(isCarrier);
  if (!ships.length) return units;
  const more = w.units.filter((u) => canEscort(u) && !units.includes(u) && ships.some((s) => s.team === u.team && (u.escort?.ship === s.id || (u.order === 'idle' && !u.escort && !u.target && u.stance === 'frei' && Math.hypot(u.x - s.x, u.z - s.z) < E.gather))));
  return [...units, ...more];
}

/** Nach dem Fahrbefehl: Schiffe um die mitfahrenden Träger ordnen. */
export function assignEscorts(units: readonly Unit[], x: number, z: number): void {
  const ships = units.filter(isCarrier);
  if (!ships.length) return;
  const groups = new Map(ships.map((s) => [s, [] as Unit[]]));
  // Gleichmäßig verteilen, jeder zum nächsten Träger, der noch Platz hat
  const most = Math.ceil(units.filter(canEscort).length / ships.length);
  for (const u of units.filter(canEscort)) {
    const ship = [...ships].sort((a, b) => Math.hypot(a.x - u.x, a.z - u.z) - Math.hypot(b.x - u.x, b.z - u.z)).find((s) => groups.get(s)!.length < most)!;
    groups.get(ship)!.push(u);
  }
  for (const [ship, list] of groups) {
    // Schon beim Losfahren auf den neuen Kurs ausgerichtet, sonst schwenkt der ganze Ring erst unterwegs
    if (Math.hypot(x - ship.x, z - ship.z) > ship.def.body.length) ship.ring = Math.atan2(x - ship.x, z - ship.z);
    formRing(ship, list);
  }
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

/** Der Ring schwenkt langsam mit, der Träger fährt so, dass alle mitkommen, und wartet auf Nachzügler. */
export function stepEscorts(w: World, dt: number): void {
  for (const ship of w.units) {
    if (!isCarrier(ship)) continue;
    const list = escortsOf(w, ship);
    ship.pace = undefined;
    if (!list.length) {
      ship.ring = undefined;
      continue;
    }
    const before = ship.ring ?? ship.heading;
    if (ship.speed > 0.4) ship.ring = wrapAngle(before + clamp(wrapAngle(ship.heading - before), -E.swing * dt, E.swing * dt));
    const late = list.some((u) => !u.target && Math.hypot(...minus(placeOf(ship, u.escort!), u)) > E.late);
    ship.pace = Math.min(...list.map((u) => u.def.speed)) * E.pace * (late ? E.wait : 1);
  }
}
const minus = ([x, z]: [number, number], u: Unit): [number, number] => [x - u.x, z - u.z];

/** Dem Träger hinterher, um Inseln herum. Das Ziel springt in groben Schritten mit, damit nicht ständig neue Wege berechnet werden. */
function follow(w: World, u: Unit, ship: Unit, dt: number): void {
  const [x, z] = [ship.x, ship.z].map((v) => (Math.floor(v / E.coarse) + 0.5) * E.coarse) as [number, number];
  const goal = cellAt(...(SEA_ROOM[cellAt(x, z)]! >= E.room ? [x, z] as const : [ship.x, ship.z] as const));
  if (Math.hypot(ship.x - u.x, ship.z - u.z) < ship.def.body.length / 2 + u.def.body.length / 2 + 6) {
    u.speed = 0;
    return;
  }
  moveTowards(w, u, ship.x, ship.z, (wide) => fieldToCell(w, goal, wide), dt, E.arrive);
}

/** Hält den Platz im Ring. false = kein Geleit oder gerade im Gefecht, dann gilt die übliche Bewegung. */
export function keepStation(w: World, u: Unit, dt: number): boolean {
  if (!u.escort || (u.order !== 'move' && u.order !== 'attackMove' && u.order !== 'idle')) return false;
  const ship = w.units.find((s) => s.id === u.escort!.ship);
  if (!ship || !isCarrier(ship)) {
    u.escort = null;
    standHere(u);
    return false;
  }
  // Wer dem Träger zu nahe kommt, wird bekämpft, aber niemand jagt über das halbe Meer
  if (u.target && u.order !== 'move') {
    if (Math.hypot(u.target.x - ship.x, u.target.z - ship.z) < E.leash) return false;
    u.target = null;
  }
  u.line = null;
  const under = ship.order === 'move' || ship.order === 'attackMove';
  const h = ship.ring ?? ship.heading;
  let [x, z] = placeOf(ship, u.escort);
  // Kein Platz am Ufer: enger heran, zur Not ins Kielwasser
  for (const k of [0.72, 0.5]) if (SEA_ROOM[cellAt(x, z)]! < E.room) [x, z] = placeOf(ship, { ahead: u.escort.ahead * (k + 0.2), aside: u.escort.aside * k });
  // In engen Fahrwassern folgen sie hintereinander im Kielwasser
  if (SEA_ROOM[cellAt(x, z)]! < E.room) [x, z] = placeOf(ship, { ahead: -(ship.def.body.length / 2 + E.ahead * u.escort.rank), aside: 0 });
  if (SEA_ROOM[cellAt(x, z)]! < E.room) [x, z] = [ship.x, ship.z];
  const [dx, dz] = [x - u.x, z - u.z];
  const far = Math.hypot(dx, dz);
  if (!under && far < E.arrive) {
    u.speed = 0;
    if (u.order !== 'idle') standHere(u);
    [u.homeX, u.homeZ] = [u.x, u.z];
    return true;
  }
  const late = far > E.join;
  if (late) {
    // Weit weg und Land dazwischen: Dann führt der übliche Weg um Inseln und Untiefen herum
    if (!lineIsFree(w, u.x, u.z, x, z, u.def.body.width / 2)) {
      follow(w, u, ship, dt);
      return true;
    }
  }
  // Unterwegs zum Platz darf es sich an den Nachbarn vorbeischieben
  if (far > E.slip) u.squeezeFor = Math.max(u.squeezeFor, 0.5);
  const [sin, cos] = [Math.sin(h), Math.cos(h)];
  const ahead = dx * sin + dz * cos;
  const aside = dx * cos - dz * sin;
  let wanted = under && !late ? h + clamp(aside * E.cut, -1.1, 1.1) : Math.atan2(dx, dz);
  // Nicht quer durch den Träger: Liegt er im Weg, erst Abstand gewinnen
  const mine = { ahead: (u.x - ship.x) * sin + (u.z - ship.z) * cos, aside: (u.x - ship.x) * cos - (u.z - ship.z) * sin };
  if (Math.abs(mine.aside) < ship.def.body.width / 2 + 7 && Math.abs(mine.ahead) < ship.def.body.length / 2 + 9) wanted = h + (mine.aside >= 0 ? 0.4 : -0.4);
  helm(w, u, wanted, dt);
  const aligned = Math.max(0.12, Math.cos(wrapAngle(wanted - u.heading)));
  const pace = late ? u.def.speed : under ? clamp(ship.speed + ahead * E.catchUp + Math.abs(aside) * 0.05, 0.2, u.def.speed) : Math.min(u.def.speed, far * 0.22 + 0.6);
  u.speed += (pace * aligned - u.speed) * Math.min(1, dt * 0.9);
  const [nx, nz] = [u.x + Math.sin(u.heading) * u.speed * dt, u.z + Math.cos(u.heading) * u.speed * dt];
  const bow = u.def.body.length / 2 + 3;
  if (SEA_ROOM[cellAt(nx + Math.sin(u.heading) * bow, nz + Math.cos(u.heading) * bow)]! < 2) {
    u.speed = 0;
    // Vor dem Bug ist Land: Das übernimmt die gewöhnliche Wegsuche
    follow(w, u, ship, dt);
    return true;
  }
  shift(w, u, nx - u.x, nz - u.z);
  return true;
}
