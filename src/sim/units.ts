/** Verhalten der Einheiten in einem Zeitschritt: bewegen, kämpfen, sammeln. */
import { clamp, turnTowards, wrapAngle } from '../core/math';
import { DIFFICULTIES } from '../data/difficulty';
import { HARVEST, RANKS } from '../data/rules';
import { cellAt, heightAt, WORLD } from '../map/terrain';
import { aimAt, findTarget, reload, shoot, turnTurret } from './combat';
import { setGoal, standHere } from './orders';
import { doorOf, fieldToBuilding, fieldToCell, freeCellNear, isBlocked, lineIsFree, nextWaypoint } from './pathing';
import type { Entity, Unit, World } from './types';
import { AIR_HEIGHT, distanceTo, isSeen } from './world';

const DEFAULT_AIM_RATE = 4.5;
const DEFAULT_ACCELERATION = 5;

const flies = (u: Unit): boolean => u.def.armor === 'air';

export function stepUnit(w: World, u: Unit, dt: number): void {
  u.cooldown -= dt;
  u.scanIn -= dt;
  if (u.rank === RANKS.thresholds.length && w.time - u.lastHit > RANKS.selfHealDelay) {
    u.hp = Math.min(u.maxHp, u.hp + u.maxHp * RANKS.selfHealPerSecond * dt);
  }
  if (u.type === 'sammler') stepHarvester(w, u, dt);
  else stepFighter(w, u, dt);
}

/** Höhe nach der Bewegung nachführen. */
export function updateHeight(u: Unit): void {
  u.y = flies(u) ? AIR_HEIGHT : heightAt(u.x, u.z) + Math.max(0, u.fall);
}

function stepFighter(w: World, u: Unit, dt: number): void {
  const weapon = u.def.weapon!;
  // Ziel verloren: zerstört oder im Nebel verschwunden.
  if (u.target && (u.target.dead || (u.team === 0 && u.target.kind === 'unit' && !isSeen(w, u.target)))) {
    u.target = null;
    if (u.order === 'attack') standHere(u);
  }
  if (u.scanIn <= 0) {
    u.scanIn = 0.25 + w.rng.next() * 0.12;
    scan(w, u);
  }

  if (u.order === 'move') {
    const moving = !moveTowards(w, u, u.goalX, u.goalZ, () => fieldToCell(w, u.goalCell), dt);
    if (!moving) standHere(u);
    if (u.passingTarget && !u.passingTarget.dead) fight(w, u, u.passingTarget, dt, moving);
    else relaxTurret(u, dt);
  } else if (u.target) {
    const t = u.target;
    const d = distanceTo(u, t);
    let moving = false;
    if (weapon.minRange && d < weapon.minRange) {
      u.target = null;
    } else if (d > weapon.range * 0.93) {
      moving = !moveTowards(w, u, t.x, t.z, () => fieldToEntity(w, t), dt);
      if (!moving && d > weapon.range && u.order === 'idle') u.target = null;
    } else {
      u.speed = 0;
      u.stuckFor = 0;
    }
    fight(w, u, t, dt, moving);
  } else if (u.order === 'attackMove') {
    if (moveTowards(w, u, u.goalX, u.goalZ, () => fieldToCell(w, u.goalCell), dt)) standHere(u);
    relaxTurret(u, dt);
  } else {
    if (u.order === 'idle' && !flies(u) && Math.hypot(u.x - u.homeX, u.z - u.homeZ) > 4) {
      setGoal(w, u, u.homeX, u.homeZ, 'attackMove');
    }
    u.speed = 0;
    relaxTurret(u, dt);
  }
}

const fieldToEntity = (w: World, t: Entity): Uint16Array =>
  t.kind === 'building' ? fieldToBuilding(w, t) : fieldToCell(w, freeCellNear(w, cellAt(t.x, t.z)));

function scan(w: World, u: Unit): void {
  const weapon = u.def.weapon!;
  if (u.order === 'move') {
    u.passingTarget = findTarget(w, u, weapon, weapon.range);
    return;
  }
  if (u.order === 'attack') return;
  const found = findTarget(w, u, weapon, weapon.range + (u.order === 'attackMove' ? 5 : 3));
  if (found && (!u.target || distanceTo(u, u.target) > weapon.range)) u.target = found;
  // Wartende Einheiten lassen sich nicht beliebig weit weglocken.
  if (u.order === 'idle' && u.target && Math.hypot(u.x - u.homeX, u.z - u.homeZ) > 16) u.target = null;
}

function fight(w: World, u: Unit, t: Entity, dt: number, moving: boolean): void {
  const weapon = u.def.weapon!;
  if (weapon.stationary && moving) return;
  const aimed = aimAt(u, t, dt, u.def.aimRate ?? DEFAULT_AIM_RATE);
  if (!u.def.turnRate && !moving) u.heading = u.turret;
  if (flies(u) && !moving) u.heading = turnTowards(u.heading, u.turret, 3 * dt);
  if (!aimed || u.cooldown > 0) return;
  const d = distanceTo(u, t);
  if (d > weapon.range || (weapon.minRange && d < weapon.minRange)) return;
  reload(u, weapon.cooldown * (0.92 + w.rng.next() * 0.16), dt);
  shoot(w, u, t, weapon);
}

/** Turm ohne Ziel langsam nach vorn drehen. */
function relaxTurret(u: Unit, dt: number): void {
  turnTurret(u, u.heading, Math.min(2.5, u.def.aimRate ?? DEFAULT_AIM_RATE), dt);
}

/** Einen Schritt auf das Ziel zu. true = angekommen (oder es geht nicht weiter). */
function moveTowards(
  w: World, u: Unit, tx: number, tz: number, field: () => Uint16Array, dt: number, arrive = 0.5,
): boolean {
  const goalDist = Math.hypot(tx - u.x, tz - u.z);
  if (goalDist < arrive) {
    u.speed = 0;
    return true;
  }
  let wx = tx;
  let wz = tz;
  if (!flies(u)) {
    u.repathIn -= dt;
    if (u.repathIn <= 0 || !u.waypoint) {
      u.repathIn = 0.16 + w.rng.next() * 0.06;
      u.waypoint = lineIsFree(w, u.x, u.z, tx, tz) ? [tx, tz] : nextWaypoint(w, u.x, u.z, field());
    }
    if (!u.waypoint) {
      u.speed = 0;
      return true;
    }
    [wx, wz] = u.waypoint;
    if (Math.hypot(wx - u.x, wz - u.z) < 0.35) u.repathIn = 0;
  }
  const dx = wx - u.x;
  const dz = wz - u.z;
  const length = Math.hypot(dx, dz) || 1;
  const turn = wrapAngle(Math.atan2(dx, dz) - u.heading);
  const turnRate = u.def.turnRate ?? 9;
  u.heading = wrapAngle(u.heading + clamp(turn, -turnRate * dt, turnRate * dt));
  // Fahrzeuge bremsen in Kurven und vor dem Ziel.
  const alignment = u.def.turnRate ? Math.max(0, Math.cos(turn)) ** 2 : 1;
  const braking = goalDist < 3 && u.def.turnRate ? Math.max(0.35, goalDist / 3) : 1;
  u.speed += (u.def.speed * alignment * braking - u.speed) * Math.min(1, dt * (u.def.acceleration ?? DEFAULT_ACCELERATION));
  const stepLength = Math.min(u.speed * dt, length);
  const oldX = u.x;
  const oldZ = u.z;
  shift(w, u, (dx / length) * stepLength, (dz / length) * stepLength);

  const moved = Math.hypot(u.x - oldX, u.z - oldZ);
  if (moved < u.def.speed * dt * 0.15 && alignment > 0.5) u.stuckFor += dt;
  else u.stuckFor = Math.max(0, u.stuckFor - dt * 0.5);
  if (u.stuckFor > 1) {
    u.stuckFor = 0;
    if (goalDist < 9) return true;
    const a = w.rng.next() * 7;
    shift(w, u, Math.cos(a) * 0.8, Math.sin(a) * 0.8);
    u.repathIn = 0;
  }
  return false;
}

/** Verschieben, ohne in Hindernisse zu geraten. An Wänden wird entlanggeglitten. */
function shift(w: World, u: Unit, dx: number, dz: number): void {
  let x = clamp(u.x + dx, 2, WORLD - 2);
  let z = clamp(u.z + dz, 2, WORLD - 2);
  if (!flies(u) && isBlocked(w, cellAt(x, z)) && !isBlocked(w, cellAt(u.x, u.z))) {
    if (!isBlocked(w, cellAt(x, u.z))) z = u.z;
    else if (!isBlocked(w, cellAt(u.x, z))) x = u.x;
    else return;
  }
  u.x = x;
  u.z = z;
}

/** Einheiten auf Abstand halten. */
export function separateUnits(w: World, dt: number): void {
  // Pro Sechzigstelsekunde werden 40 % der Überlappung aufgelöst, unabhängig vom Zeitschritt.
  const share = 1 - 0.6 ** (dt * 60);
  const units = w.units;
  for (let i = 0; i < units.length; i++) {
    const a = units[i]!;
    if (a.dead) continue;
    for (let j = i + 1; j < units.length; j++) {
      const b = units[j]!;
      if (b.dead || flies(a) !== flies(b)) continue;
      const bothHarvest = a.type === 'sammler' && b.type === 'sammler';
      const reach = (a.radius + b.radius) * (bothHarvest ? 0.35 : flies(a) ? 1.6 : 0.95);
      let dx = b.x - a.x;
      let dz = b.z - a.z;
      if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
      let d = Math.hypot(dx, dz);
      if (d >= reach) continue;
      if (d < 0.01) {
        dx = w.rng.centered();
        dz = w.rng.centered();
        d = Math.hypot(dx, dz) || 1;
      }
      const push = (reach - d) * share;
      // Schwere Einheiten weichen weniger aus.
      const shareA = b.radius / (a.radius + b.radius);
      shift(w, a, (-dx / d) * push * shareA, (-dz / d) * push * shareA);
      shift(w, b, (dx / d) * push * (1 - shareA), (dz / d) * push * (1 - shareA));
    }
  }
}

/* ---------- Sammler ---------- */

function stepHarvester(w: World, u: Unit, dt: number): void {
  if (u.order === 'move') {
    if (moveTowards(w, u, u.goalX, u.goalZ, () => fieldToCell(w, u.goalCell), dt)) {
      u.order = u.stayPut ? 'idle' : 'harvest';
      u.stayPut = false;
    }
    return;
  }
  if (u.order !== 'harvest') {
    u.speed = 0;
    return;
  }
  if (u.cargo >= HARVEST.capacity || (u.cargo > 0 && u.unloading)) unload(w, u, dt);
  else mine(w, u, dt);
}

function unload(w: World, u: Unit, dt: number): void {
  let refinery = null;
  let best = Infinity;
  for (const b of w.buildings) {
    if (b.team !== u.team || b.type !== 'raffinerie' || !b.done || b.dead) continue;
    const d = Math.hypot(b.x - u.x, b.z - u.z);
    if (d < best) {
      best = d;
      refinery = b;
    }
  }
  if (!refinery) {
    u.speed = 0;
    return;
  }
  const [x, z] = doorOf(refinery);
  const atDoor = (): number => Math.hypot(u.x - x, u.z - z);
  const cell = cellAt(x, z);
  const arrived =
    atDoor() < 2.4 || (moveTowards(w, u, x, z, () => fieldToCell(w, freeCellNear(w, cell)), dt, 2.4) && atDoor() < 5);
  if (!arrived) return;
  u.speed = 0;
  u.heading = turnTowards(u.heading, 0, 3 * dt);
  const amount = Math.min(u.cargo, HARVEST.unloadPerSecond * dt);
  u.cargo -= amount;
  w.money[u.team] += amount * incomeFactor(w, u.team);
  u.unloading = u.cargo > 0;
}

/** Der Computergegner bekommt je nach Schwierigkeit mehr oder weniger. */
export const incomeFactor = (w: World, team: 0 | 1): number => (team === 1 ? DIFFICULTIES[w.difficulty].income : 1);

function mine(w: World, u: Unit, dt: number): void {
  if (u.oreIndex < 0 || w.ore[u.oreIndex]!.amount <= 0) {
    u.oreIndex = chooseOre(w, u);
    u.repathIn = 0;
    if (u.oreIndex < 0) {
      u.speed = 0;
      if (u.cargo) u.unloading = true;
      return;
    }
  }
  const ore = w.ore[u.oreIndex]!;
  if (Math.hypot(u.x - ore.x, u.z - ore.z) < 2.6) {
    u.speed = 0;
    const amount = Math.min(HARVEST.minePerSecond * dt, ore.amount, HARVEST.capacity - u.cargo);
    const before = Math.floor(ore.amount / 90);
    u.cargo += amount;
    ore.amount -= amount;
    if (Math.floor(ore.amount / 90) !== before || ore.amount <= 0) w.emit({ type: 'oreChanged' });
  } else if (
    moveTowards(w, u, ore.x, ore.z, () => fieldToCell(w, ore.cell), dt, 2.5) &&
    Math.hypot(u.x - ore.x, u.z - ore.z) > 4
  ) {
    u.oreIndex = -1;
  }
}

/** Nahes Vorkommen, möglichst bei der Raffinerie und nicht von anderen belegt. */
function chooseOre(w: World, u: Unit): number {
  const base = w.buildings.find((b) => b.team === u.team && b.type === 'raffinerie' && !b.dead) ?? u;
  let best = -1;
  let bestScore = Infinity;
  w.ore.forEach((o, i) => {
    if (o.amount <= 0) return;
    let score = Math.hypot(o.x - u.x, o.z - u.z) + Math.hypot(o.x - base.x, o.z - base.z) * 0.8;
    for (const other of w.units) if (other !== u && !other.dead && other.oreIndex === i) score += 4;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}
