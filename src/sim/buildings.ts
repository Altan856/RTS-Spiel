/** Gebäude: Baufortschritt, Produktion, Reparatur, Türme. */
import { smokeBetween } from './fieldcraft';
import { AIRLIFT } from '../data/airlift';
import { stepHub } from './airlift';
import { enterRally } from './garrison';
import { formMarch } from './march';
import { SQUAD_BUILD_TIME } from '../data/squads';
import { RULES } from '../data/rules';
import { LAYOUT } from '../data/testTools';
import { clamp, wrapAngle } from '../core/math';
import { findTarget, isDoomed, reachFor, reload, shoot } from './combat';
import { CELL, cellX, cellZ } from '../map/terrain';
import { freeSpot } from './collision';
import { hasteOf, stepGuns } from './guns';
import { launchCell, launchSpot, roadstead } from './placement';
import { orderMove } from './orders';
import { freeSlot, parkedFlight, parkHeading, slotPosition } from './jets';
import { at, facingAngle } from '../core/facing';
import { doorOf, inFront } from './pathing';
import { chargeSuperweapon } from './superweapons';
import type { Building, World, Team } from './types';
import type { UpgradeType } from '../data/upgrades';
import { defOf, distanceTo, isHuman, isSeen, KNOWN_TO_ALL, lowPower, spawnUnit, startHeading, updatePower } from './world';

export function stepBuilding(w: World, b: Building, dt: number): void {
  b.cooldown -= dt;
  b.scanIn -= dt;
  if (!b.done) return;
  if (b.stun > 0) {
    b.stun -= dt;
    return;
  }
  if (b.repairing) repair(w, b, dt);
  if (b.def.weapon && !lowPower(w, b.team)) defend(w, b, dt);
  if (b.def.guns && !lowPower(w, b.team)) stepGuns(w, b, dt);
  if (b.def.hub) stepHub(w, b, dt);
  if (b.queue.length) produce(w, b, dt);
  if (b.type === 'waffe') chargeSuperweapon(w, b, dt);
  if (b.research) study(w, b, dt);
}

function study(w: World, b: Building, dt: number): void {
  const r = b.research!;
  r.left -= dt * (lowPower(w, b.team) ? RULES.lowPowerFactor : 1);
  if (r.left > 0) return;
  b.research = null;
  applyUpgrade(w, b.team, r.upgrade);
}

export function applyUpgrade(w: World, team: Team, upgrade: UpgradeType): void {
  if (w.upgrades[team].includes(upgrade)) return;
  w.upgrades[team] = [...w.upgrades[team], upgrade];
  // Vorhandene Einheiten werden sofort besser, ihr Schaden bleibt anteilig gleich.
  for (const u of w.units) {
    if (u.team !== team) continue;
    const share = u.hp / u.maxHp;
    u.def = defOf(w, u.team, u.type, u.load);
    u.maxHp = u.def.hp;
    u.hp = u.maxHp * share;
  }
  w.emit({ type: 'researched', team, upgrade });
}

/** Baut `dt` Sekunden lang weiter. Ruft ein Bulldozer auf, solange er vor Ort ist. */
export function construct(w: World, b: Building, dt: number): void {
  const part = (dt * (b.plan ? LAYOUT.pace : 1)) / b.def.buildTime;
  b.progress += part;
  b.hp = Math.min(b.maxHp, b.hp + b.maxHp * (1 - RULES.constructionStartHp) * part);
  if (b.progress < 1) return;
  b.done = true;
  b.progress = 1;
  updatePower(w);
  // Eine Superwaffe bleibt keiner Seite verborgen.
  if (b.type === 'waffe') b.known = KNOWN_TO_ALL;
  if (b.def.hub) b.charge = AIRLIFT.every - AIRLIFT.first;
  // Jede Raffinerie bringt einen Sammler mit.
  if (b.type === 'raffinerie') {
    const [x, z] = doorOf(b);
    spawnUnit(w, 'sammler', b.team, x, z, { heading: facingAngle(b.facing) });
  }
  w.emit({ type: 'built', building: b });
}

/** Unter Beschuss ruht die Arbeit, siehe `patchUp` in combat.ts. */
function repair(w: World, b: Building, dt: number): void {
  if (w.time - b.struckAt < RULES.repairCalm) return;
  const cost = Math.min(Math.max(0, w.money[b.team]), RULES.repairCostPerSecond * dt);
  w.money[b.team] -= cost;
  b.hp = Math.min(b.maxHp, b.hp + cost * RULES.repairHpPerMoney);
  if (b.hp >= b.maxHp || cost <= 0) b.repairing = false;
}

function defend(w: World, b: Building, dt: number): void {
  const weapon = b.def.weapon!;
  if (b.target && (b.target.dead || distanceTo(b, b.target) > weapon.range * reachFor(weapon, b.target) || (isHuman(w, b.team) && !isSeen(w, b.target, b.team)))) {
    b.target = null;
  }
  if (b.target && (isDoomed(w, b.target) || (w.smokes.length && smokeBetween(w, b, b.target)))) b.target = null;
  if (!b.target && b.scanIn <= 0) {
    b.scanIn = 0.25;
    b.target = findTarget(w, b, weapon, weapon.range);
  }
  if (!b.target) {
    // Ohne Ziel sucht das Geschütz langsam die Gegend ab.
    const { angle, speed, turnRate } = RULES.towerSweep;
    const home = startHeading(w, b.team);
    turnBarrels(b, home + Math.sin(w.time * speed + b.id) * angle, turnRate, dt);
  } else if (turnBarrels(b, Math.atan2(b.target.x - b.x, b.target.z - b.z), RULES.towerTurnRate, dt) && b.cooldown <= 0) {
    if (weapon.burst) b.burstLeft = (b.burstLeft || weapon.burst.count) - 1;
    reload(b, weapon.burst && b.burstLeft ? weapon.burst.interval : weapon.cooldown / hasteOf(w, b), dt);
    shoot(w, b, b.target, weapon);
  }
}

/** Dreht das Geschütz mit Schwung und bremst rechtzeitig ab. true = zeigt aufs Ziel. */
function turnBarrels(b: Building, angle: number, rate: number, dt: number): boolean {
  const off = wrapAngle(angle - b.turret);
  const wanted = Math.sign(off) * Math.min(rate, Math.sqrt(2 * RULES.towerAcceleration * Math.abs(off)));
  b.turretSpeed += clamp(wanted - b.turretSpeed, -RULES.towerAcceleration * dt, RULES.towerAcceleration * dt);
  const move = b.turretSpeed * dt;
  b.turret = wrapAngle(b.turret + (Math.abs(move) > Math.abs(off) && Math.sign(move) === Math.sign(off) ? off : move));
  return Math.abs(off) < 0.12;
}

/** Ein Trupp ist ein einziger Auftrag: Alle werden zugleich fertig, marschieren zu zweit aus dem Tor und stellen sich davor auf. */
function produceSquad(w: World, b: Building, squad: number, dt: number): void {
  const members = b.queue.filter((_, i) => b.queueSquad[i] === squad);
  const time = members.reduce((sum, t) => sum + defOf(w, b.team, t).buildTime, 0) * SQUAD_BUILD_TIME;
  b.queueProgress += (dt / time) * (lowPower(w, b.team) ? RULES.lowPowerFactor : 1);
  if (b.queueProgress < 1) return;
  b.queueProgress = 0;
  b.queue = b.queue.filter((_, i) => b.queueSquad[i] !== squad);
  b.queueSquad = b.queueSquad.filter((id) => id !== squad);
  const half = (b.def.size * CELL) / 2;
  const units = members.map((type, i) => {
    const row = Math.floor(i / 2);
    const deep = Math.min(row, 3) * 1.15;
    const exit = { building: b.id, facing: b.facing, left: deep + half + 1.4, wait: Math.max(0, row - 3) * 0.3 };
    const unit = spawnUnit(w, type, b.team, ...at(b, i % 2 ? 0.55 : -0.55, -deep), { heading: facingAngle(b.facing), exit });
    unit.squad = squad;
    unit.formation = 'linie';
    return unit;
  });
  const [gx, gz] = b.rally ?? inFront(b, 11);
  orderMove(w, units, 'attackMove', gx, gz);
  formMarch(w, units, 'attackMove', gx, gz);
  enterRally(w, b, units);
  for (const unit of units) w.emit({ type: 'trained', unit });
  w.emit({ type: 'squadReady', squad, team: b.team });
}

function produce(w: World, b: Building, dt: number): void {
  if (b.queueSquad[0]) return produceSquad(w, b, b.queueSquad[0], dt);
  const type = b.queue[0]!;
  const { buildTime, body, armor, jet } = defOf(w, b.team, type);
  b.queueProgress += (dt / buildTime) * (lowPower(w, b.team) ? RULES.lowPowerFactor : 1);
  if (b.queueProgress < 1) return;
  const parking = jet ? freeSlot(w, b.team, b) : null;
  // Kein Stellplatz frei: Der fertige Jet wartet im Hangar.
  if (jet && !parking) {
    b.queueProgress = 1;
    return;
  }
  b.queueProgress = 0;
  b.queue.shift();
  b.queueSquad.shift();
  if (jet && parking) {
    const [x, z] = slotPosition(parking.base, parking.slot);
    const unit = spawnUnit(w, type, b.team, x, z, { heading: parkHeading(parking.base, parking.slot), flight: parkedFlight(parking.base, parking.slot, jet.ammo) });
    w.emit({ type: 'trained', unit });
    return;
  }
  if (armor === 'ship') {
    // Stapellauf: Das Schiff liegt gleich im tiefen Wasser neben dem Hafen.
    const cell = launchCell(w, b.x, b.z, (b.def.size * CELL) / 2);
    const [sx, sz] = launchSpot(w, type, b) ?? freeSpot(w, type, cellX(cell), cellZ(cell));
    const unit = spawnUnit(w, type, b.team, sx, sz, { heading: Math.atan2(sx - b.x, sz - b.z) });
    const road = b.rally ?? roadstead(w, type, b);
    // Ohne Sammelpunkt räumt es den Kai und ankert auf der Reede
    if (road) orderMove(w, [unit], b.rally && unit.def.weapon ? 'attackMove' : 'move', ...road);
    w.emit({ type: 'trained', unit });
    return;
  }
  // Bodeneinheiten entstehen im Gebäude und kommen durch das Tor heraus.
  const { length } = body;
  const air = armor === 'air';
  const inset = air ? 0 : 0.6;
  const exit = air ? null : { building: b.id, facing: b.facing, left: inset + (b.def.size * CELL) / 2 + length / 2 + 0.4 };
  const unit = spawnUnit(w, type, b.team, ...at(b, 0, -inset), { heading: facingAngle(b.facing), exit });
  if (type !== 'sammler') {
    const side = w.rng.centered() * 12;
    const [gx, gz] = b.rally ?? inFront(b, 6 + w.rng.next() * 6, side);
    orderMove(w, [unit], unit.def.weapon ? 'attackMove' : 'move', gx, gz);
    enterRally(w, b, [unit]);
  }
  w.emit({ type: 'trained', unit });
}
