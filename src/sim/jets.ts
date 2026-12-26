/** Kampfjets: starten vom Flughafen, fliegen Angriffe im Vorbeiflug und kehren zum Nachladen zurück. */
import { clamp, turnTowards, wrapAngle } from '../core/math';
import { AIRFIELD, FLIGHT } from '../data/airfield';
import { WORLD } from '../map/terrain';
import { destroy, findTarget, reload, shoot } from './combat';
import type { Building, Flight, Team, Unit, World } from './types';

/** Startrichtung: immer zur Kartenmitte hin. Gelandet wird aus derselben Richtung. */
export const runwayDirection = (b: { z: number }): 1 | -1 => (b.z > WORLD / 2 ? -1 : 1);

const airfields = (w: World, team: Team): Building[] =>
  w.buildings.filter((b) => b.team === team && b.type === 'flugfeld' && b.done && !b.dead);

const jetsOf = (w: World, team: Team): Unit[] => w.units.filter((u) => u.team === team && u.flight && !u.dead);

/** Freier Stellplatz auf irgendeinem Flughafen, bevorzugt auf `first`. */
export function freeSlot(w: World, team: Team, first?: Building): { base: Building; slot: number } | null {
  const jets = jetsOf(w, team);
  const fields = airfields(w, team).sort((a, b) => Number(b === first) - Number(a === first));
  for (const base of fields) {
    const slot = AIRFIELD.slots.findIndex((_, i) => !jets.some((u) => u.flight!.base === base.id && u.flight!.slot === i));
    if (slot >= 0) return { base, slot };
  }
  return null;
}

/** Stellplätze, die weder belegt noch für Jets im Bau vorgemerkt sind. */
export function openSlots(w: World, team: Team, isJetType: (type: Unit['type']) => boolean): number {
  const queued = airfields(w, team).reduce((n, b) => n + b.queue.filter(isJetType).length, 0);
  return airfields(w, team).length * AIRFIELD.slots.length - jetsOf(w, team).length - queued;
}

export const parkedFlight = (base: Building, slot: number, ammo: number): Flight => ({
  phase: 'parked', base: base.id, slot, ammo, alt: 0, prevAlt: 0, reload: 0, away: false, loiter: 0,
});
export const slotPosition = (b: Building, slot: number): [number, number] => [b.x + AIRFIELD.slots[slot]![0], b.z + AIRFIELD.slots[slot]![1]];
/** Geparkt zeigt die Nase zum Rollweg. */
export const parkHeading = (slot: number): number => (AIRFIELD.slots[slot]![1] < 0 ? 0 : Math.PI);

const wantsToFly = (u: Unit): boolean =>
  (u.order === 'attack' && u.target !== null && !u.target.dead) || u.order === 'move' || u.order === 'attackMove';

/** Belegt jemand gerade die Bahn? */
const runwayBusy = (w: World, u: Unit): boolean =>
  w.units.some((o) => o !== u && !o.dead && o.flight?.base === u.flight!.base &&
    (['out', 'final', 'rollout'].includes(o.flight.phase) || (o.flight.phase === 'roll' && o.flight.alt < 1)));

/** Am Boden zu einem Punkt rollen. true = angekommen. */
function taxi(u: Unit, x: number, z: number, dt: number): boolean {
  const distance = Math.hypot(x - u.x, z - u.z);
  if (distance < 0.15) {
    u.speed = 0;
    return true;
  }
  const angle = Math.atan2(x - u.x, z - u.z);
  u.heading = turnTowards(u.heading, angle, 3.2 * dt);
  const aligned = Math.max(0, Math.cos(wrapAngle(angle - u.heading))) ** 6;
  u.speed += (FLIGHT.taxiSpeed * aligned - u.speed) * Math.min(1, dt * 6);
  const step = Math.min(distance, u.speed * dt);
  u.x += ((x - u.x) / distance) * step;
  u.z += ((z - u.z) / distance) * step;
  return false;
}

/** In der Luft auf einen Winkel zudrehen und vorwärts fliegen. */
function fly(u: Unit, angle: number, pace: number, dt: number): void {
  // Ausweichmanöver: hart zur Seite wegziehen
  if (u.evade > 0) angle = u.heading + u.steerSide * 1.4;
  u.heading = wrapAngle(u.heading + clamp(wrapAngle(angle - u.heading), -u.def.turnRate! * dt, u.def.turnRate! * dt));
  u.speed += (u.def.speed * pace - u.speed) * Math.min(1, dt * 1.6);
  u.x = clamp(u.x + Math.sin(u.heading) * u.speed * dt, 1, WORLD - 1);
  u.z = clamp(u.z + Math.cos(u.heading) * u.speed * dt, 1, WORLD - 1);
}

const climbTo = (f: Flight, alt: number, dt: number): void => {
  f.alt += clamp(alt - f.alt, -FLIGHT.climb * dt, FLIGHT.climb * dt);
};

export function stepJet(w: World, u: Unit, dt: number): void {
  const f = u.flight!;
  f.prevAlt = f.alt;
  u.cooldown -= dt;
  u.scanIn -= dt;
  const base = w.buildings.find((b) => b.id === f.base && !b.dead) ?? rebase(w, u);
  if (!base) {
    // Kein Stellplatz mehr: Der Treibstoff geht zur Neige.
    u.hp -= u.maxHp * FLIGHT.strandedLoss * dt;
    if (u.hp <= 0) destroy(w, u, null);
    else airborne(w, u, dt);
  } else if (f.phase === 'fly') airborne(w, u, dt);
  else onRoute(w, u, base, dt);
  u.turret = u.heading;
}

function rebase(w: World, u: Unit): Building | null {
  const f = u.flight!;
  const free = freeSlot(w, u.team);
  if (f.phase !== 'fly') f.phase = 'fly';
  f.base = free?.base.id ?? 0;
  f.slot = free?.slot ?? -1;
  return free?.base ?? null;
}

/** Alles rund um den Flughafen: parken, rollen, starten, landen. */
function onRoute(w: World, u: Unit, b: Building, dt: number): void {
  const f = u.flight!;
  const dir = runwayDirection(b);
  const runway = b.x + AIRFIELD.runwayX;
  const [sx, sz] = slotPosition(b, f.slot);
  const jet = u.def.jet!;
  switch (f.phase) {
    case 'parked':
      [u.x, u.z, u.speed, f.alt] = [sx, sz, 0, 0];
      u.heading = turnTowards(u.heading, parkHeading(f.slot), 1.6 * dt);
      u.hp = Math.min(u.maxHp, u.hp + u.maxHp * FLIGHT.repairRate * dt);
      if (f.ammo < jet.ammo && (f.reload += dt) >= jet.reloadSeconds) {
        f.reload = 0;
        f.ammo++;
      }
      if (wantsToFly(u) && f.ammo >= jet.ammo && b.stun <= 0 && !runwayBusy(w, u)) f.phase = 'out';
      return;
    case 'out':
      // Erst zum Rollweg, dann zur Bahn, dann zum Startpunkt
      if (Math.abs(u.x - sx) < 0.2 && Math.abs(u.z - b.z) > 0.2) {
        taxi(u, sx, b.z, dt);
        return;
      }
      if (Math.abs(u.x - runway) > 0.2 && !taxi(u, runway, b.z, dt)) return;
      if (!taxi(u, runway, b.z - dir * AIRFIELD.start, dt)) return;
      u.heading = turnTowards(u.heading, dir > 0 ? 0 : Math.PI, 2.6 * dt);
      if (Math.abs(wrapAngle(u.heading - (dir > 0 ? 0 : Math.PI))) < 0.02) f.phase = 'roll';
      return;
    case 'roll':
      u.speed = Math.min(u.def.speed, u.speed + FLIGHT.thrust * dt);
      u.z += dir * u.speed * dt;
      if (u.speed > u.def.speed * 0.5) climbTo(f, FLIGHT.altitude, dt);
      if (f.alt > 4) {
        f.phase = 'fly';
        f.loiter = FLIGHT.loiter;
      }
      return;
    case 'home': {
      if (wantsToFly(u) && f.ammo > 0) {
        f.phase = 'fly';
        return;
      }
      climbTo(f, 8, dt);
      const pz = b.z + dir * AIRFIELD.approach;
      fly(u, Math.atan2(runway - u.x, pz - u.z), FLIGHT.approachPace, dt);
      if (Math.hypot(runway - u.x, pz - u.z) < 9 && !runwayBusy(w, u)) f.phase = 'final';
      return;
    }
    case 'final': {
      const touch = b.z + dir * AIRFIELD.touchdown;
      const left = dir * (u.z - touch);
      u.x += (runway - u.x) * Math.min(1, dt * 2);
      fly(u, dir > 0 ? Math.PI : 0, FLIGHT.approachPace, dt);
      u.heading = turnTowards(u.heading, dir > 0 ? Math.PI : 0, 1.4 * dt);
      f.alt = Math.min(f.alt, Math.max(0, (left / (AIRFIELD.approach - AIRFIELD.touchdown)) * 8));
      if (left > 0.5) return;
      f.alt = 0;
      f.phase = 'rollout';
      return;
    }
    case 'rollout': {
      u.x += (runway - u.x) * Math.min(1, dt * 6);
      u.heading = turnTowards(u.heading, dir > 0 ? Math.PI : 0, 3 * dt);
      const left = dir * (u.z - b.z);
      u.speed = Math.max(Math.min(u.speed, 2.5), u.speed - FLIGHT.brake * dt);
      u.z -= dir * Math.min(Math.max(left, 0), u.speed * dt);
      if (left < 0.1) f.phase = 'in';
      return;
    }
    case 'in':
      if (Math.abs(u.x - sx) > 0.2) taxi(u, sx, b.z, dt);
      else if (taxi(u, sx, sz, dt)) {
        f.phase = 'parked';
        if (u.order !== 'attack') u.order = 'idle';
      }
  }
}

/** Freier Flug: Ziel angreifen, zum Ort fliegen oder kreisen. */
function airborne(w: World, u: Unit, dt: number): void {
  const f = u.flight!;
  const weapon = u.def.weapon!;
  climbTo(f, FLIGHT.altitude, dt);
  if (u.target?.dead) {
    u.target = null;
    if (u.order === 'attack') u.order = 'idle';
  }
  if (f.ammo <= 0 && f.base) {
    f.phase = 'home';
    f.away = false;
    if (u.order !== 'attack') u.order = 'idle';
    return;
  }
  if (!u.target && u.scanIn <= 0 && u.order !== 'move') {
    u.scanIn = 0.3;
    u.target = findTarget(w, u, weapon, weapon.range + 8);
  }
  if (u.target && f.ammo > 0) {
    attackRun(w, u, dt);
    return;
  }
  const distance = Math.hypot(u.goalX - u.x, u.goalZ - u.z);
  if ((u.order === 'move' || u.order === 'attackMove') && distance > 7) {
    fly(u, Math.atan2(u.goalX - u.x, u.goalZ - u.z), 1, dt);
    f.loiter = FLIGHT.loiter;
    return;
  }
  u.order = 'idle';
  f.loiter -= dt;
  fly(u, u.heading + 1, 0.8, dt);
  if (f.loiter <= 0 && f.base) f.phase = 'home';
}

/** Anflug, Schuss, Durchflug und Kehre. Jets können nicht stehen bleiben. */
function attackRun(w: World, u: Unit, dt: number): void {
  const f = u.flight!;
  const weapon = u.def.weapon!;
  const t = u.target!;
  const distance = Math.hypot(t.x - u.x, t.z - u.z);
  const angle = Math.atan2(t.x - u.x, t.z - u.z);
  const bombs = weapon.kind === 'bomb';
  if (f.away) {
    if (distance > Math.max(24, weapon.range * 1.3)) f.away = false;
  } else if (distance < (bombs ? 1.5 : 6)) f.away = true;
  // Nahe am Kartenrand wird früher gewendet.
  const edge = Math.min(u.x, u.z, WORLD - u.x, WORLD - u.z) < 5;
  fly(u, f.away && !edge ? u.heading : angle, 1, dt);
  const aimed = Math.abs(wrapAngle(angle - u.heading)) < 0.32;
  if (u.cooldown > 0 || (bombs ? distance > 4.5 : f.away || !aimed || distance > weapon.range)) return;
  reload(u, weapon.cooldown, dt);
  f.ammo--;
  if (!bombs) {
    shoot(w, u, t, weapon);
    return;
  }
  const spread = weapon.spread ?? 0;
  w.bombs.push({
    team: u.team, kind: 'bombe', x: t.x + w.rng.centered() * spread, z: t.z + w.rng.centered() * spread, t: 0.75,
    damage: weapon.damage, radius: weapon.splash ?? 4, from: f.alt,
  });
}
