/**
 * Transportflugplatz: Vier große Flugzeuge kommen von der nächsten Kartenkante, landen und stellen sich mit der Rampe nach außen auf.
 * Truppen stehen davor an, laufen und fahren hinein. Auf Befehl starten alle nacheinander, sammeln sich in Formation,
 * setzen ihre Leute an Fallschirmen ab und kommen zum Nachladen zurück. Mensch und Computer benutzen dieselben Befehle.
 */
import { at, facingAngle, unturned } from '../core/facing';
import { clamp, sq, turnTowards, wrapAngle } from '../core/math';
import { AIRLIFT } from '../data/airlift';
import { UNITS } from '../data/units';
import { CELL, cellAt, cellX, cellZ, GRID, heightAt, WORLD } from '../map/terrain';
import { freeRoom, isInfantry, leave, loadOf, orderEnter, placesOf, stepAboard, stopHere } from './houses';
import { runwayDirection } from './jets';
import { orderMove } from './orders';
import { fieldToCell, freeCellNear, isBlocked } from './pathing';
import type { Building, Entity, Flight, Team, Unit, World } from './types';
import { moveTowards } from './units';
import { buildingDefOf, hasBuilding, spawnUnit } from './world';

const A = AIRLIFT;
const P = AIRLIFT.plane;

export const isHauler = (u: Unit): boolean => u.def.hauler === true;
export const isHub = (e: Entity): boolean => e.kind === 'building' && e.def.hub === true;

export const planesOf = (w: World, hub: Building): Unit[] => w.units.filter((u) => !u.dead && u.def.hauler && u.flight!.base === hub.id);
export const hubOf = (w: World, team: Team): Building | undefined => w.buildings.find((b) => b.team === team && b.def.hub && b.done && !b.dead);
const homeOf = (w: World, u: Unit): Building | undefined => w.buildings.find((b) => b.id === u.flight!.base && b.done && !b.dead);
const onPad = (f: Flight): boolean => f.phase === 'parked' || f.phase === 'out' || f.phase === 'in' || f.phase === 'rollout' || (f.phase === 'roll' && f.alt < 0.5);

/** Auf welcher Seite der Bahn ein Stellplatz liegt: −1 links, 1 rechts. */
const sideOf = (slot: number): number => Math.sign(A.slots[slot]![0]);
/** Punkt im oder hinter dem Flugzeug auf einem Stellplatz: `along` ab der Flugzeugmitte zur Nase, `across` quer. */
const spotAt = (hub: Building, slot: number, along: number, across = 0): [number, number] => at(hub, A.slots[slot]![0] - sideOf(slot) * along, A.slots[slot]![1] + across);
const noseHeading = (slot: number): number => -sideOf(slot) * (Math.PI / 2);

/* ---------- Einsteigen ---------- */

const bound = (w: World, hub: Building): Unit[] => w.units.filter((u) => !u.dead && u.houseId === hub.id && u.bay !== undefined && (u.order === 'enter' || u.exit?.into));
/** Plätze, die auf diesem Stellplatz noch keiner hat, Unterwegs-Befindliche eingerechnet. */
function openRoom(slot: number, plane: Unit | undefined, coming: Unit[]): number {
  const load = plane ? loadOf(plane) : 0;
  return A.room - load - coming.filter((u) => u.bay === slot).reduce((n, u) => n + (isInfantry(u) ? 1 : A.vehicles), 0);
}
/** Belegt und insgesamt möglich, für die Anzeige. */
export function hubLoad(w: World, hub: Building): { load: number; planes: number; coming: number } {
  const planes = planesOf(w, hub);
  return { load: planes.reduce((n, p) => n + loadOf(p), 0), planes: planes.length, coming: bound(w, hub).length };
}

const mayBoard = (u: Unit): boolean => !u.def.crew && !u.def.hauler && (u.def.armor === 'infantry' || u.def.armor === 'vehicle');

/** Verteilt Truppen auf die Flugzeuge: das gewünschte zuerst, der Rest füllt die übrigen auf. Wer keinen Platz findet, bleibt stehen. */
export function boardPlanes(w: World, hub: Building, units: Unit[], first?: Unit): string {
  const troops = units.filter(mayBoard);
  if (!troops.length) return 'Nur Soldaten und Fahrzeuge können einsteigen';
  const planes = planesOf(w, hub);
  const coming = bound(w, hub).filter((u) => !troops.includes(u));
  const mid = { x: troops.reduce((n, u) => n + u.x, 0) / troops.length, z: troops.reduce((n, u) => n + u.z, 0) / troops.length };
  const slots = A.slots.map((_, slot) => {
    const plane = planes.find((p) => p.flight!.slot === slot);
    return { slot, room: openRoom(slot, plane, coming), here: plane?.flight!.phase === 'parked' && !plane.flight!.lift ? 1 : 0, wanted: plane === first && first ? 1 : 0, far: 0 };
  });
  for (const s of slots) {
    const [x, z] = spotAt(hub, s.slot, P.foot - 4);
    s.far = Math.hypot(x - mid.x, z - mid.z);
  }
  // Erst angefangene Flugzeuge voll machen, dann das nächstgelegene
  slots.sort((a, b) => b.wanted - a.wanted || b.here - a.here || Number(b.room < A.room) - Number(a.room < A.room) || a.far - b.far);
  const placed: Unit[] = [];
  // Fahrzeuge zuerst, Soldaten passen danach in jede Lücke
  for (const u of [...troops].sort((a, b) => Number(isInfantry(a)) - Number(isInfantry(b)))) {
    const need = isInfantry(u) ? 1 : A.vehicles;
    const s = slots.find((o) => o.room >= need);
    if (!s) continue;
    s.room -= need;
    placed.push(u);
    u.bay = s.slot;
    u.lined = undefined;
  }
  if (!placed.length) return 'Alle Flugzeuge sind voll';
  orderEnter(placed, hub);
  return '';
}

/** Wer einsteigen will, steht erst in der Schlange vor seiner Rampe. */
export function stepBoarding(w: World, u: Unit, hub: Building, dt: number): void {
  if (hub.team !== u.team || !hub.done || u.bay === undefined) {
    stopHere(u);
    return;
  }
  const field = (wide: boolean): Uint16Array => fieldToCell(w, freeCellNear(w, cellAt(u.goalX, u.goalZ)), wide);
  if (Math.hypot(u.goalX - u.x, u.goalZ - u.z) < 0.35 || moveTowards(w, u, u.goalX, u.goalZ, field, dt, 0.3)) u.speed = 0;
  // Angekommen: Blick zur Rampe
  if (u.speed < 0.3 && u.lined) {
    const [x, z] = spotAt(hub, u.bay, 0);
    u.heading = turnTowards(u.heading, Math.atan2(x - u.x, z - u.z), (u.def.turnRate ?? 6) * dt);
    u.turret = u.heading;
  }
}

/** Flugzeuge nachschicken und die Schlangen vor den Rampen ordnen. */
export function stepHub(w: World, hub: Building, dt: number): void {
  const planes = planesOf(w, hub);
  if (planes.length < A.slots.length && hub.stun <= 0) {
    hub.charge += dt;
    if (hub.charge >= A.every) {
      hub.charge = 0;
      flyIn(w, hub, A.slots.findIndex((_, i) => !planes.some((p) => p.flight!.slot === i)));
    }
  }
  const waiting = w.units.filter((u) => !u.dead && u.order === 'enter' && u.houseId === hub.id && u.bay !== undefined && !u.exit);
  if (!waiting.length) return;
  for (let slot = 0; slot < A.slots.length; slot++) {
    const line = waiting.filter((u) => u.bay === slot);
    if (line.length) order(w, hub, slot, line, planes.find((p) => p.flight!.slot === slot), dt);
  }
}

function order(w: World, hub: Building, slot: number, line: Unit[], plane: Unit | undefined, dt: number): void {
  const Q = A.queue;
  const edge = (hub.def.size * CELL) / 2 + Q.from;
  const [ex, ez] = spotAt(hub, slot, -(edge - Math.abs(A.slots[slot]![0])));
  // Wer in der Nähe ist, bekommt eine Nummer und bleibt in dieser Reihenfolge
  for (const u of line) if (u.lined === undefined && Math.hypot(u.x - ex, u.z - ez) < 26) u.lined = w.nextId++;
  const far = (u: Unit): number => 1e9 + Math.hypot(u.x - ex, u.z - ez);
  line.sort((a, b) => (a.lined ?? far(a)) - (b.lined ?? far(b)));
  let back = edge - Math.abs(A.slots[slot]![0]);
  let left = true;
  line.forEach((u, i) => {
    const foot = isInfantry(u);
    if (!foot) {
      if (!left) back += Q.row;
      back += u.def.body.length / 2;
    }
    const [x, z] = spotAt(hub, slot, -back, foot ? (left ? -Q.file : Q.file) : 0);
    if (Math.hypot(x - u.goalX, z - u.goalZ) > 0.2) {
      const free = isBlocked(w, cellAt(x, z)) ? freeCellNear(w, cellAt(x, z)) : -1;
      [u.goalX, u.goalZ] = free < 0 ? [x, z] : [cellX(free), cellZ(free)];
      u.repathIn = 0;
    }
    if (!foot) {
      back += u.def.body.length / 2 + Q.car;
      left = true;
    } else {
      if (!left) back += Q.row;
      left = !left;
      // Vor einem Fahrzeug beginnt eine neue Reihe
      if (!left && line[i + 1] && !isInfantry(line[i + 1]!)) {
        back += Q.row;
        left = true;
      }
    }
  });
  if (!plane || plane.flight!.phase !== 'parked' || plane.flight!.lift || plane.dropping || (plane.flight!.door ?? 0) < 1) return;
  const f = plane.flight!;
  f.admit = (f.admit ?? 0) - dt;
  if (f.admit > 0) return;
  const [head] = line as [Unit];
  const ready = (u: Unit): boolean => u.lined !== undefined && Math.hypot(u.goalX - u.x, u.goalZ - u.z) < (isInfantry(u) ? Q.near : Q.nearCar);
  const go: Unit[] = [];
  for (const u of line.slice(0, Q.pick)) {
    if (go.length === 2 || (go.length && (!isInfantry(u) || !isInfantry(go[0]!)))) break;
    if (ready(u)) go.push(u);
    else if (!isInfantry(u) && u === head) break;
  }
  if (!go.length) {
    // Kommt der Erste nicht nach vorn, weil andere im Weg stehen, stellt er sich hinten an
    if (line.some((u) => u !== head && ready(u)) && head.lined !== undefined && f.admit < -A.queue.patience) {
      head.lined = w.nextId++;
      f.admit = 0;
    }
    return;
  }
  const crossing = w.units.filter((o) => !o.dead && o.exit?.into === plane.id).reduce((n, o) => n + placesOf(plane, o.type), 0);
  let room = freeRoom(plane) - crossing;
  for (const [i, u] of go.entries()) {
    const need = placesOf(plane, u.type);
    if (need > room) {
      // Hier ist voll, vielleicht passt es anderswo
      u.bay = undefined;
      u.order = 'idle';
      boardPlanes(w, hub, [u]);
      continue;
    }
    room -= need;
    const foot = isInfantry(u);
    const [x, z] = spotAt(hub, slot, P.inside, foot ? (i ? 1 : -1) * Q.file * 0.8 : 0);
    u.exit = { building: hub.id, into: plane.id, facing: 0, left: Math.hypot(x - u.x, z - u.z), angle: Math.atan2(x - u.x, z - u.z), boards: true, pace: foot ? A.admit.pace : A.admit.carPace };
    f.admit = foot ? A.admit.foot : A.admit.car;
  }
}

/** Oben auf der Rampe angekommen. */
export function stepInto(w: World, u: Unit, id: number): void {
  u.bay = u.lined = undefined;
  stepAboard(w, u, id);
}

/** Höhe unter den Füßen auf dem Platz und auf der Rampe eines Transportflugzeugs. −99 = steht nicht dort. */
export function footing(w: World, u: Unit): { y: number; pitch: number } | null {
  if (!u.exit?.into) return null;
  const hub = w.buildings.find((b) => b.id === u.exit!.building);
  const plane = w.units.find((o) => o.id === u.exit!.into && !o.dead);
  if (!hub || !plane) return null;
  const [lx] = unturned(hub.facing, u.x - hub.x, u.z - hub.z);
  const slot = A.slots[plane.flight!.slot]!;
  const along = Math.abs(slot[0]) - Math.abs(lx);
  const up = clamp((along - P.foot) / (P.hinge - P.foot), 0, 1);
  const slope = Math.atan2(P.deck, P.hinge - P.foot);
  const half = (hub.def.size * CELL) / 2;
  // Über die Auffahrt am Rand auf die Höhe der Betonplatte
  const on = clamp((half + 1.5 - Math.abs(lx)) / 1.5, 0, 1);
  const floor = heightAt(u.x, u.z) * (1 - on) + (hub.y + 0.16) * on;
  return { y: floor + up * (P.deck - 0.16), pitch: up > 0.02 && up < 0.98 ? -slope * Math.sign(u.exit.boards ? 1 : -1) : 0 };
}

/* ---------- Aussteigen am Boden ---------- */

/** Alle oder nur einige verlassen das geparkte Flugzeug wieder über die Rampe. */
export function unloadPlane(plane: Unit, only?: number): string {
  if (plane.flight!.phase !== 'parked') return 'Aussteigen geht erst wieder am Boden';
  plane.flight!.lift = null;
  if (!plane.dropping) plane.dropIn = 0.2;
  plane.dropOnly = only === undefined ? undefined : (plane.dropping ? (plane.dropOnly ?? 0) : 0) + only;
  plane.dropping = true;
  return '';
}

function stepOut(w: World, u: Unit, hub: Building, dt: number): void {
  u.dropIn -= dt;
  if (u.dropIn > 0 || (u.flight!.door ?? 0) < 1) return;
  const o = u.dropOnly === 0 ? undefined : u.occupants.shift();
  if (!o) {
    u.dropping = false;
    u.dropOnly = undefined;
    return;
  }
  if (u.dropOnly) u.dropOnly--;
  const foot = UNITS[o.type].armor === 'infantry';
  const { slot } = u.flight!;
  const n = u.occupants.length;
  const [x, z] = spotAt(hub, slot, P.inside, foot ? (n % 2 ? 1 : -1) * A.queue.file * 0.8 : 0);
  const angle = wrapAngle(facingAngle(hub.facing) + noseHeading(slot) + Math.PI);
  const man = spawnUnit(w, o.type, u.team, x, z, { heading: angle, xp: o.xp, rank: o.rank });
  man.hp = Math.min(man.maxHp, o.hp);
  const out = (hub.def.size * CELL) / 2 - Math.abs(A.slots[slot]![0]) + P.inside + (foot ? 2 : 4);
  const a = angle + (((n * 7) % 5) / 4 - 0.5) * 1.7;
  const r = 7 + (n % 4) * (foot ? 1.6 : 4);
  const [ox, oz] = [x + Math.sin(angle) * out, z + Math.cos(angle) * out];
  orderMove(w, [man], 'move', ox + Math.sin(a) * r, oz + Math.cos(a) * r);
  man.exit = { building: hub.id, into: u.id, facing: 0, left: out, angle, pace: foot ? A.admit.pace : A.admit.carPace };
  u.dropIn = foot ? A.admit.foot * 0.6 : A.admit.car;
  if (!u.occupants.length) w.emit({ type: 'garrison', shelter: u, team: u.team, inside: false });
}

/* ---------- Einsatz ---------- */

/** Was für einen Absprung noch fehlt, sonst leer. */
export function missingForAirborne(w: World, team: Team): string {
  if (!hasBuilding(w, team, 'frachthof')) return `Dafür brauchst du: ${buildingDefOf(w, team, 'frachthof').name}`;
  const hub = hubOf(w, team)!;
  const planes = planesOf(w, hub);
  if (!planes.length) return 'Die Transportflugzeuge sind noch im Anflug';
  if (planes.some((p) => p.occupants.length && !p.flight!.lift)) return '';
  return planes.some((p) => p.flight!.lift) ? 'Die Staffel ist schon unterwegs' : 'Schick erst Truppen zum Transportflugplatz, sie steigen dort ein';
}

/** Alle beladenen Flugzeuge (oder nur die gewählten) fliegen in Formation zum Absprungort. */
export function launchAirlift(w: World, team: Team, x: number, z: number, chosen?: Unit[]): string {
  const hub = hubOf(w, team);
  const all = (chosen ?? (hub ? planesOf(w, hub) : [])).filter((u) => isHauler(u) && u.team === team && !u.dead);
  const planes = all.filter((u) => u.occupants.length && u.flight!.phase !== 'final' && u.flight!.phase !== 'rollout');
  if (!planes.length) return chosen ? 'Hier ist noch niemand eingestiegen' : missingForAirborne(w, team) || 'Hier ist noch niemand eingestiegen';
  if (isBlocked(w, freeCellNear(w, cellAt(x, z)))) return 'Dort ist kein Land für den Absprung';
  const from = hub ?? planes[0]!;
  const angle = Math.atan2(x - from.x, z - from.z);
  const id = w.nextId++;
  // Innen im Keil fliegt, wer zuerst startet
  planes.sort((a, b) => a.flight!.slot - b.flight!.slot).forEach((u, index) => {
    u.flight!.lift = { id, x, z, angle, index, count: planes.length, stage: 'gather', waited: 0, next: NaN };
    u.dropping = false;
    u.order = 'move';
    [u.goalX, u.goalZ] = [x, z];
    if (u.flight!.phase === 'home') u.flight!.phase = 'fly';
  });
  return '';
}

/** Abbrechen: wieder landen, wer noch steht, bleibt stehen. Die Leute bleiben an Bord. */
export function recallAirlift(units: Unit[]): void {
  for (const u of units) {
    if (!isHauler(u)) continue;
    u.flight!.lift = null;
    u.order = 'idle';
    if (u.flight!.phase === 'fly') u.flight!.phase = 'home';
  }
}

/** Von der Kartenkante, die der Basis am nächsten ist, schwebt ein neues Flugzeug ein. */
function flyIn(w: World, hub: Building, slot: number): void {
  const gaps = [hub.x, WORLD - hub.x, hub.z, WORLD - hub.z];
  const edge = gaps.indexOf(Math.min(...gaps));
  // Etwas versetzt, damit nicht jedes auf derselben Linie kommt
  const aside = (slot - 1.5) * 14;
  const [x, z] = edge === 0 ? [-A.outside, hub.z + aside] : edge === 1 ? [WORLD + A.outside, hub.z + aside] : edge === 2 ? [hub.x + aside, -A.outside] : [hub.x + aside, WORLD + A.outside];
  const u = spawnUnit(w, 'frachter', hub.team, x, z, {
    heading: Math.atan2(hub.x - x, hub.z - z),
    flight: { phase: 'home', base: hub.id, slot, ammo: 0, alt: A.altitude + slot * A.stacked, prevAlt: A.altitude + slot * A.stacked, reload: 0, away: false, loiter: 0, wing: null, calmUntil: Infinity, door: 0, admit: 0, lift: null },
  });
  u.speed = u.def.speed;
  u.flares = 0;
}

/* ---------- Fliegen ---------- */

export function stepHauler(w: World, u: Unit, dt: number): void {
  const f = u.flight!;
  f.prevAlt = f.alt;
  const hub = homeOf(w, u);
  if (!hub) stranded(w, u, dt);
  else if (f.phase === 'fly') sortie(w, u, hub, dt);
  else {
    // Am Platz wird gerechnet, als wäre er nicht gedreht
    const turn = facingAngle(hub.facing);
    const [lx, lz] = unturned(hub.facing, u.x - hub.x, u.z - hub.z);
    [u.x, u.z, u.heading] = [lx, lz, wrapAngle(u.heading - turn)];
    onRoute(w, u, hub, dt);
    [u.x, u.z] = at(hub, u.x, u.z);
    u.heading = wrapAngle(u.heading + turn);
    if (f.phase === 'parked' && u.dropping) stepOut(w, u, hub, dt);
  }
  if (f.alt > 6 && (f.phase === 'home' || (f.phase === 'fly' && f.lift?.stage !== 'run'))) keepApart(w, u, dt);
  // Klappe: am Stellplatz offen, solange kein Startbefehl da ist, in der Luft nur über dem Ziel
  const open = f.phase === 'parked' ? !f.lift || crossing(w, u) : f.lift !== undefined && f.lift !== null && f.lift.stage === 'run' && f.lift.waited < 0;
  f.door = clamp((f.door ?? 0) + ((open ? 1 : -1) * dt) / A.door.seconds, 0, 1);
  u.turret = u.heading;
  // Am Boden steht es auf der Betonplatte, nicht auf dem Gelände darunter
  u.y = (hub && onPad(f) ? hub.y : (hub?.y ?? 0) * Math.max(0, 1 - f.alt / 8)) + f.alt;
}

/** Jeder Stellplatz hat seine eigene Flughöhe, damit sich niemand in die Quere kommt. */
const cruise = (f: Flight): number => A.altitude + f.slot * A.stacked;

/** In der Luft halten die großen Flugzeuge seitlich Abstand voneinander. */
function keepApart(w: World, u: Unit, dt: number): void {
  for (const o of w.units) {
    if (o === u || o.dead || !o.def.hauler || o.flight!.alt < 6) continue;
    const [dx, dz] = [u.x - o.x, u.z - o.z];
    const d = Math.hypot(dx, dz);
    if (d >= A.apart) continue;
    const [rx, rz] = [Math.cos(u.heading), -Math.sin(u.heading)];
    const across = dx * rx + dz * rz;
    const push = (Math.abs(across) > 0.1 ? Math.sign(across) : u.id > o.id ? 1 : -1) * (A.apart - d) * 2.2 * dt;
    u.x += rx * push;
    u.z += rz * push;
    // Dicht hintereinander: Der Hintere nimmt Tempo weg
    if (dx * Math.sin(u.heading) + dz * Math.cos(u.heading) < 0) u.speed = Math.max(u.def.speed * 0.6, u.speed - 9 * dt);
  }
}

const crossing = (w: World, u: Unit): boolean => w.units.some((o) => !o.dead && o.exit?.into === u.id);

function steer(u: Unit, angle: number, pace: number, dt: number): void {
  u.heading = wrapAngle(u.heading + clamp(wrapAngle(angle - u.heading), -u.def.turnRate! * dt, u.def.turnRate! * dt));
  u.speed += (u.def.speed * pace - u.speed) * Math.min(1, dt * 1.2);
  u.x += Math.sin(u.heading) * u.speed * dt;
  u.z += Math.cos(u.heading) * u.speed * dt;
}
const climbTo = (f: Flight, alt: number, dt: number, rate = A.climb): void => {
  f.alt += clamp(alt - f.alt, -rate * dt, rate * dt);
};

/** Ohne Platz: Truppen noch absetzen, dann über die nächste Kante davon. */
function stranded(w: World, u: Unit, dt: number): void {
  const f = u.flight!;
  f.phase = 'fly';
  climbTo(f, cruise(f), dt);
  const other = hubOf(w, u.team);
  if (other) {
    const slot = A.slots.findIndex((_, i) => !planesOf(w, other).some((p) => p.flight!.slot === i));
    if (slot >= 0) {
      Object.assign(f, { base: other.id, slot, phase: f.lift ? 'fly' : 'home' });
      return;
    }
  }
  if (f.lift) {
    sortie(w, u, null, dt);
    return;
  }
  const gaps = [u.x, WORLD - u.x, u.z, WORLD - u.z];
  const edge = gaps.indexOf(Math.min(...gaps));
  steer(u, [-Math.PI / 2, Math.PI / 2, Math.PI, 0][edge]!, 1, dt);
  if (u.x < -A.outside || u.z < -A.outside || u.x > WORLD + A.outside || u.z > WORLD + A.outside) u.dead = true;
}

const wingOf = (w: World, u: Unit): Unit[] => w.units.filter((o) => !o.dead && o.def.hauler && o.flight!.lift?.id === u.flight!.lift!.id);

/** Sammeln, in Formation anfliegen, absetzen, heim. */
function sortie(w: World, u: Unit, hub: Building | null, dt: number): void {
  const f = u.flight!;
  const l = f.lift;
  if (!l) {
    f.phase = 'home';
    return;
  }
  climbTo(f, cruise(f), dt);
  const F = A.formation;
  const wing = wingOf(w, u);
  if (l.stage === 'gather') {
    l.waited += dt;
    if (!hub || wing.every((o) => o.flight!.phase === 'fly' && o.flight!.alt > cruise(f) * 0.6) || l.waited > A.gather.longest) {
      for (const o of wing) if (o.flight!.phase === 'fly') Object.assign(o.flight!.lift!, { stage: 'entry', waited: 0 });
      // Erst jetzt sieht der Gegner, wohin es geht
      w.emit({ type: 'airstrike', team: u.team, x: l.x, z: l.z, power: 'drop', seconds: 4 + Math.hypot(l.x - u.x, l.z - u.z) / u.def.speed });
      w.emit({ type: 'airdrop', team: u.team, x: u.x, z: u.z });
    } else {
      // Weiter Kreis vor der Bahn, jeder an seiner Stelle
      const [gx, gz] = at(hub, 0, runwayDirection(hub) * A.gather.ahead);
      const [dx, dz] = [u.x - gx, u.z - gz];
      const d = Math.hypot(dx, dz);
      steer(u, Math.atan2(dx, dz) + Math.PI / 2 + clamp((d - A.gather.radius) / A.gather.radius, -1, 1) * 1.15, 0.72, dt);
      return;
    }
  }
  const [sin, cos] = [Math.sin(l.angle), Math.cos(l.angle)];
  const side = (l.index - (l.count - 1) / 2) * F.side;
  const behind = Math.abs(side) * F.back;
  const [cx, cz] = [l.x + cos * side, l.z - sin * side];
  const along = (u.x - cx) * sin + (u.z - cz) * cos + behind;
  const across = (u.x - cx) * cos - (u.z - cz) * sin;
  if (l.stage === 'entry') {
    if (along > -F.runIn + 4) {
      // Zu nah: erst ein Stück weg, dann sauber von vorn
      const [ex, ez] = [cx - sin * (F.runIn + 14), cz - cos * (F.runIn + 14)];
      steer(u, Math.atan2(ex - u.x, ez - u.z), 1, dt);
      return;
    }
    l.stage = 'run';
  }
  if (along > -F.align && along < 0 && Math.abs(across) > 9 && Number.isNaN(l.next)) {
    l.stage = 'entry';
    return;
  }
  // Auf der eigenen Linie bleiben und auf gleicher Höhe mit den anderen
  const others = wing.filter((o) => o !== u && o.flight!.lift!.stage === 'run');
  const progress = (o: Unit): number => {
    const s = (o.flight!.lift!.index - (l.count - 1) / 2) * F.side;
    return (o.x - l.x - cos * s) * sin + (o.z - l.z + sin * s) * cos + Math.abs(s) * F.back;
  };
  const mean = others.length ? others.reduce((n, o) => n + progress(o), 0) / others.length : along;
  steer(u, l.angle - clamp(across * 0.045, -1.15, 1.15), clamp(1 + (mean - along) * 0.025, 0.72, 1.25), dt);
  // `waited` unter 0: Klappe auf
  if (along > A.drop.doorAt && u.occupants.length) l.waited = -1;
  const D = A.drop;
  if (Number.isNaN(l.next)) {
    const men = u.occupants.filter((o) => UNITS[o.type].armor === 'infantry').length;
    l.next = -(Math.ceil(men / 2) * D.pair + (u.occupants.length - men) * D.car) / 2;
  }
  while (u.occupants.length && along >= l.next) {
    const first = u.occupants[0]!;
    const foot = UNITS[first.type].armor === 'infantry';
    for (const s of foot ? [-1, 1] : [0]) {
      const o = u.occupants[0];
      if (!o || (UNITS[o.type].armor === 'infantry') !== foot) break;
      const [x, z] = [u.x - sin * 5 + cos * s * D.aside, u.z - cos * 5 - sin * s * D.aside];
      if (x < 4 || z < 4 || x > WORLD - 4 || z > WORLD - 4) break;
      const cell = freeCellNear(w, cellAt(x, z));
      // Nur Wasser unter ihnen: Sie bleiben sitzen
      if (isBlocked(w, cell)) break;
      u.occupants.shift();
      const [px, pz] = cell === cellAt(x, z) ? [x, z] : [((cell % GRID) + 0.5) * CELL, (Math.floor(cell / GRID) + 0.5) * CELL];
      leave(w, u, o, px, pz, 1, { fall: D.height, heading: l.angle });
    }
    l.next += foot ? D.pair : D.car;
    if (!u.occupants.length) w.emit({ type: 'garrison', shelter: u, team: u.team, inside: false });
  }
  if (!u.occupants.length) l.waited = Math.min(0, l.waited + dt * 0.7);
  if (along < D.leave || (u.occupants.length && l.next < along + 60 && along < 60)) return;
  f.lift = null;
  u.order = 'idle';
  f.phase = 'home';
}

/** Am Boden zu einem Punkt rollen, mit weiten Bögen. true = dort. */
function taxi(u: Unit, x: number, z: number, within: number, dt: number): boolean {
  const T = A.taxi;
  const distance = Math.hypot(x - u.x, z - u.z);
  if (distance < within) return true;
  const angle = Math.atan2(x - u.x, z - u.z);
  u.heading = turnTowards(u.heading, angle, T.turn * dt);
  const aligned = sq(Math.max(0.12, Math.cos(wrapAngle(angle - u.heading))));
  u.speed += (T.speed * aligned * clamp(distance / 5, 0.35, 1) - u.speed) * Math.min(1, dt * 3);
  u.x += Math.sin(u.heading) * u.speed * dt;
  u.z += Math.cos(u.heading) * u.speed * dt;
  return false;
}

/** Ist die Bahn für diesen Schritt frei? Lagen aller Flugzeuge gerechnet ab der Mitte des Platzes. */
function runwayFree(w: World, u: Unit, hub: Building, landing: boolean): boolean {
  const dir = runwayDirection(hub);
  return !planesOf(w, hub).some((o) => {
    if (o === u) return false;
    const { phase, slot, alt } = o.flight!;
    if (phase === 'final' || phase === 'rollout' || phase === 'out') return true;
    // Wer schon rückwärts einparkt, ist weg, bis der Nächste aufsetzt
    if (landing && phase === 'in') return false;
    const [lx, lz] = unturned(hub.facing, o.x - hub.x, o.z - hub.z);
    if (phase === 'in') return Math.abs(lx) < Math.abs(A.slots[slot]![0]) - 1.5;
    if (phase !== 'roll') return false;
    return landing ? alt < 7 : dir * (lz - A.slots[u.flight!.slot]![1]) < 9;
  });
}

/** Parken, rollen, starten, landen. `u` steht hier in Lagen ab der Mitte des Platzes. */
function onRoute(w: World, u: Unit, hub: Building, dt: number): void {
  const f = u.flight!;
  const dir = runwayDirection(hub);
  const [sx, sz] = A.slots[f.slot]!;
  const nose = noseHeading(f.slot);
  switch (f.phase) {
    case 'parked':
      [u.x, u.z, u.speed, f.alt, u.heading] = [sx, sz, 0, 0, nose];
      u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.03 * dt);
      if (f.lift && (f.door ?? 0) <= 0 && hub.stun <= 0 && runwayFree(w, u, hub, false)) f.phase = 'out';
      return;
    case 'out': {
      // Erst zur Bahn, dann im Bogen zum Startpunkt, dort wenden
      const goal = -dir * A.start;
      if (Math.abs(u.x) > A.taxi.corner) {
        taxi(u, 0, sz, 0.1, dt);
        return;
      }
      if (dir * (u.z - goal) > 1.2) {
        taxi(u, 0, goal, 0.6, dt);
        return;
      }
      const ahead = dir > 0 ? 0 : Math.PI;
      u.heading = turnTowards(u.heading, ahead, A.taxi.turn * dt);
      u.speed = Math.max(0, u.speed - 8 * dt);
      u.x += (0 - u.x) * Math.min(1, dt * 2.5);
      if (Math.abs(wrapAngle(u.heading - ahead)) < 0.02) f.phase = 'roll';
      return;
    }
    case 'roll':
      u.heading = dir > 0 ? 0 : Math.PI;
      u.x += (0 - u.x) * Math.min(1, dt * 3);
      u.speed = Math.min(u.def.speed, u.speed + A.thrust * dt);
      u.z += dir * u.speed * dt;
      if (u.speed > u.def.speed * 0.68) climbTo(f, cruise(f), dt);
      if (f.alt > 5) f.phase = 'fly';
      return;
    case 'home': {
      climbTo(f, cruise(f) * 0.8, dt);
      const pz = dir * A.approach;
      const left = Math.hypot(u.x, pz - u.z);
      const free = runwayFree(w, u, hub, true);
      // Ist die Bahn besetzt, wird um den Anflugpunkt gekreist, sonst direkt hin
      const around = left < A.hold * 1.6 && !free;
      steer(u, around ? Math.atan2(u.x, u.z - pz) + Math.PI / 2 + clamp((left - A.hold) / A.hold, -1, 1) * 1.1 : Math.atan2(-u.x, pz - u.z), left > 60 ? 1 : 0.72, dt);
      if (left < A.hold * 1.3 && free) f.phase = 'final';
      return;
    }
    case 'final': {
      // Auf die verlängerte Bahn eindrehen und sinken
      const left = dir * u.z - A.touchdown;
      const aim = Math.min(24, Math.max(8, left * 0.6));
      const before = u.def.turnRate!;
      const wanted = Math.atan2(-u.x, -dir * aim);
      u.heading = wrapAngle(u.heading + clamp(wrapAngle(wanted - u.heading), -before * 1.7 * dt, before * 1.7 * dt));
      u.speed += (u.def.speed * 0.66 - u.speed) * Math.min(1, dt * 1.4);
      u.x += Math.sin(u.heading) * u.speed * dt;
      u.z += Math.cos(u.heading) * u.speed * dt;
      if (left < 22) u.x += -u.x * Math.min(1, dt * 1.6);
      f.alt = Math.min(f.alt, Math.max(0, left * 0.24));
      if (left > 0.4) return;
      f.alt = 0;
      f.phase = 'rollout';
      return;
    }
    case 'rollout': {
      const ahead = dir > 0 ? Math.PI : 0;
      u.x += -u.x * Math.min(1, dt * 5);
      u.heading = turnTowards(u.heading, ahead, 2 * dt);
      const left = dir * (u.z - sz);
      u.speed = Math.max(Math.min(u.speed, clamp(left, 1.2, A.taxi.speed)), u.speed - A.brake * dt * (left < 14 ? 2.4 : 1));
      u.z -= dir * Math.min(Math.max(left, 0), u.speed * dt);
      if (left < 0.15) f.phase = 'in';
      return;
    }
    case 'in':
      // Nase zur Bahn drehen und rückwärts auf den Stellplatz
      if (Math.abs(u.x) < 0.6 && Math.abs(wrapAngle(u.heading - nose)) > 0.02) {
        u.speed = 0;
        u.x += -u.x * Math.min(1, dt * 3);
        u.heading = turnTowards(u.heading, nose, A.taxi.turn * 0.9 * dt);
        return;
      }
      u.heading = nose;
      u.z += (sz - u.z) * Math.min(1, dt * 3);
      u.speed += (-A.taxi.back * clamp(Math.abs(sx - u.x) / 3, 0.25, 1) - u.speed) * Math.min(1, dt * 2.5);
      u.x += Math.sign(sx) * Math.min(-u.speed * dt, Math.abs(sx - u.x));
      if (Math.abs(sx - u.x) > 0.06) return;
      f.phase = 'parked';
      f.admit = 0;
      if (!f.lift) u.order = 'idle';
  }
}

/** Freie Truppen rund um den Platz, die auf Knopfdruck einsteigen. */
export const idleNear = (w: World, hub: Building): Unit[] => w.units.filter((u) => u.team === hub.team && !u.dead && u.order === 'idle' && u.type !== 'bulldozer' && u.type !== 'sammler' && mayBoard(u) && !u.flight && Math.hypot(u.x - hub.x, u.z - hub.z) < A.callFrom)
  .sort((a, b) => Math.hypot(a.x - hub.x, a.z - hub.z) - Math.hypot(b.x - hub.x, b.z - hub.z));

export const HUB_SEATS = A.slots.length * A.room;
