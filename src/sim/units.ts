/** Verhalten der Einheiten in einem Zeitschritt: bewegen, kämpfen, sammeln. */
import type { WeaponKind } from '../data/weapons';
import { smokeBetween, stepTrench } from './fieldcraft';
import { salvoReady } from './shelling';
import { findCover, isAirGuard } from './cover';
import { DAMAGE_CONTROL } from '../data/ships';
import { EVENT_RULES, STYLES } from '../data/variety';
import { isEvent } from './variety';
import { laneAhead } from './march';
import { clamp, lerp, sq, turnTowards, wrapAngle } from '../core/math';
import { DIFFICULTIES } from '../data/difficulty';
import { ALERT, BROADSIDE, FLARES, GUARD, HARVEST, HELM, RANKS, RULES, SAILING, SQUEEZE, STEERING, TRANSPORT } from '../data/rules';
import { UPGRADE_FACTORS } from '../data/upgrades';
import { CELL, cellAt, cellX, cellZ, GRID, heightAt, ROAD_CELLS, SEA_ROOM, STREETS, WORLD } from '../map/terrain';
import { aimAt, damageRaw, destroy, findTarget, isDoomed, reachFor, reload, rivalOf, shoot, turnTurret, withinWatch } from './combat';
import { setGoal, standHere } from './orders';
import { SEA_LEVEL } from '../data/map';
import { doorOf, fieldToBuilding, fieldToCell, freeCellNear, gateOnWay, isBlocked, lineIsFree, nextWaypoint, onWater, walkAs } from './pathing';
import { isBuilder, stepBuilder } from './builders';
import { atShore, stepAboard, stepCapture, stepEnter } from './houses';
import { type Facing, turned } from '../core/facing';
import { stepCarrier } from './carrier';
import { keepLine } from './fleet';
import { stepMounts } from './mounts';
import { holdAtBeach, isLandingCraft, openRamp, runIn, tryElsewhere } from './landing';
import { LANDING } from '../data/ships';
import { stepMend } from './mend';
import { stepHauler, stepInto } from './airlift';
import { stepJet } from './jets';
import { steer } from './steering';
import { glide, helm, wayInTurn } from './helm';
import type { Building, Entity, Team, Unit, World } from './types';
import { AIR_HEIGHT, allied, distanceTo, flaresOf, floorAt, isHuman, isSeen, TICK } from './world';
import { earn } from './income';
import { keepStation } from './escort';

const DEFAULT_AIM_RATE = 4.5;
const DEFAULT_ACCELERATION = 5;

/** Fahrzeuge brauchen breitere Wege als Soldaten. */
const isWide = (u: Unit): boolean => u.def.body.width > 2;
export const flies = (u: Unit): boolean => u.def.armor === 'air';
export const swims = (u: Unit): boolean => u.def.armor === 'ship';
/** Wo sich die Einheit bewegt. Einheiten auf verschiedenen Ebenen stehen sich nie im Weg. */
export const layerOf = (u: Unit): Layer => (flies(u) ? 'air' : swims(u) ? 'sea' : 'land');
export type Layer = 'land' | 'sea' | 'air';
export const LAYERS: Layer[] = ['land', 'sea', 'air'];

export function stepUnit(w: World, u: Unit, dt: number): void {
  walkAs(u.team);
  const { x, z, heading, speed } = u;
  onWater(swims(u), () => {
    stepAnyUnit(w, u, dt);
    if (swims(u) && !u.dead) glide(w, u, x, z, heading, speed, dt);
  }, Math.ceil(u.def.body.width / 2 / CELL) + 1);
  walkAs(-1);
}

function stepAnyUnit(w: World, u: Unit, dt: number): void {
  u.squeezeFor = Math.max(0, u.squeezeFor - dt);
  if (u.def.armor === 'air') stepFlares(w, u, dt);
  if (!u.flight) {
    u.cooldown -= dt;
    u.scanIn -= dt;
  }
  if (u.leaks) {
    if (w.time < u.leaksUntil!) damageRaw(w, u, u.maxHp * DAMAGE_CONTROL.leak.perSecond * u.leaks * dt, u.leaksBy ?? u.team);
    else u.leaks = 0;
    if (u.dead) return;
  }
  if (u.stun > 0) {
    u.stun -= dt;
    u.speed = 0;
    return;
  }
  if (u.rank === RANKS.thresholds.length && w.time - u.lastHit > RANKS.selfHealDelay) {
    u.hp = Math.min(u.maxHp, u.hp + u.maxHp * RANKS.selfHealPerSecond * dt);
  }
  if (u.def.mounts) stepMounts(w, u, dt);
  if (u.dug && !stepTrench(w, u)) return;
  if (u.def.hauler) stepHauler(w, u, dt);
  else if (u.flight) stepJet(w, u, dt);
  else if (u.exit) leaveBuilding(w, u, dt);
  else if (u.order === 'enter') stepEnter(w, u, dt);
  else if (u.type === 'sammler') stepHarvester(w, u, dt);
  else if (isBuilder(u)) stepBuilder(w, u, dt);
  else if (u.order === 'capture') stepCapture(w, u, dt);
  else if (u.order === 'mend') stepMend(w, u, dt);
  else if (u.def.weapon) {
    stepFighter(w, u, dt);
    if (u.def.squadron) stepCarrier(w, u, dt);
  }
  else stepUnarmed(w, u, dt);
  if (u.evade > 0 && !u.flight) dodgeSideways(w, u, dt);
}

function stepFlares(w: World, u: Unit, dt: number): void {
  u.evade = Math.max(0, u.evade - dt);
  if (u.flares >= flaresOf(w, u.team)) return;
  u.flareIn -= dt;
  if (u.flareIn > 0) return;
  u.flares++;
  u.flareIn = FLARES.reload;
}

/** Hubschrauber reißen zur Seite aus. */
function dodgeSideways(w: World, u: Unit, dt: number): void {
  const speed = FLARES.evadeSpeed * Math.sin((u.evade / FLARES.evadeSeconds) * Math.PI) * u.steerSide;
  shift(w, u, Math.cos(u.heading) * speed * dt, -Math.sin(u.heading) * speed * dt);
}

/** Geradeaus durch das Tor, bis die ganze Einheit draußen ist. */
function leaveBuilding(w: World, u: Unit, dt: number): void {
  const exit = u.exit!;
  if (exit.wait && (exit.wait -= dt) > 0) {
    u.speed = 0;
    return;
  }
  exit.wait = 0;
  // Über die Bugklappe wird gerannt
  const ramp = exit.angle !== undefined;
  u.speed += (u.def.speed * (exit.pace ?? (ramp ? LANDING.storm.pace : 0.7)) - u.speed) * Math.min(1, dt * (ramp ? 9 : 4));
  const way = u.speed * dt;
  if (ramp) u.heading = turnTowards(u.heading, exit.angle!, dt * 9);
  const [dx, dz] = ramp ? [Math.sin(exit.angle!) * way, Math.cos(exit.angle!) * way] : turned(exit.facing, 0, way);
  u.x += dx;
  u.z += dz;
  u.homeX = u.x;
  u.homeZ = u.z;
  exit.left -= way;
  if (exit.left > 0) return;
  u.exit = null;
  if (exit.boards && exit.into) stepInto(w, u, exit.into);
  else if (exit.boards) stepAboard(w, u, exit.building);
}

/** Höhe nach der Bewegung nachführen. */
export function updateHeight(w: World, u: Unit): void {
  if (u.def.hauler) return;
  if (u.flight) {
    // Am Boden folgt der Jet dem Platz oder dem Gelände, in der Luft nicht mehr.
    const { alt, base } = u.flight;
    u.y = alt < 6 ? floorAt(w.buildings.find((b) => b.id === base), u.x, u.z) * (1 - alt / 6) + alt : alt;
    return;
  }
  if (flies(u)) {
    // Über eine hohe Brücke steigen Hubschrauber sanft hinweg
    const ground = heightAt(u.x, u.z);
    // Einwegdrohnen stürzen sich kurz vor dem Ziel hinab
    const near = u.def.oneWay && u.target && !u.target.dead ? Math.hypot(u.target.x - u.x, u.target.z - u.z) : Infinity;
    const wanted = near < 15 ? ground + 0.8 + near * 0.4 : lerp(ground + 0.2, Math.max(AIR_HEIGHT, ground + 4.5), u.hover);
    const most = (near < 15 ? 16 : 9) * TICK;
    u.y = u.hover < 1 ? wanted : clamp(wanted, u.y - most, u.y + most);
    return;
  }
  u.y = swims(u) ? SEA_LEVEL : Math.max(heightAt(u.x, u.z) + Math.max(0, u.fall), u.exit?.angle !== undefined ? SEA_LEVEL + LANDING.deck : -99);
}

/** Landet, solange Soldaten einsteigen wollen, und hebt danach wieder ab. true = steht oder schwebt gerade auf der Stelle. */
function stepLanding(w: World, u: Unit, dt: number): boolean {
  const waiting = w.units.some((o) => !o.dead && o.order === 'enter' && o.houseId === u.id && Math.hypot(o.x - u.x, o.z - u.z) < TRANSPORT.landFor);
  const down = (waiting || w.time < (u.boardedAt ?? -9) + TRANSPORT.liftAfter) && u.order === 'idle' && !u.dropping && !isBlocked(w, cellAt(u.x, u.z));
  u.hover = clamp(u.hover + ((down ? -1 : 1) * dt) / TRANSPORT.landSeconds, 0, 1);
  if (u.hover > 0.6 && !down) return false;
  u.speed = 0;
  return true;
}

/** Sanitäter, Pioniere und Transporthubschrauber: nur fahren oder fliegen. */
function stepUnarmed(w: World, u: Unit, dt: number): void {
  u.target = null;
  if (isLandingCraft(u) && holdAtBeach(w, u, dt)) return;
  if (flies(u) && stepLanding(w, u, dt)) return;
  if (u.march?.group.gathering) {
    const { x, z } = u.march;
    const cell = freeCellNear(w, cellAt(x, z));
    if (moveTowards(w, u, x, z, (wide) => fieldToCell(w, cell, wide), dt, 0.6)) u.speed = 0;
    return;
  }
  if (u.landAt && u.noProgressFor > LANDING.berth.patience && onWater(false, () => tryElsewhere(w, u))) return;
  if (u.order === 'move' || u.order === 'attackMove') {
    if ((!u.dropping || u.jumping) && moveTowards(w, u, u.goalX, u.goalZ, (wide) => fieldToCell(w, u.goalCell, wide), dt)) {
      if (runIn(w, u)) return;
      const { landAt } = u;
      if (landAt && !onWater(false, () => atShore(w, u)) && onWater(false, () => tryElsewhere(w, u))) return;
      if (landAt) openRamp(w, u);
      standHere(u);
      if (u.dropping) u.landAt = landAt;
    }
    return;
  }
  u.speed = 0;
  if (u.def.loiter) circle(w, u, dt);
}

/** Drohnen mit Flügeln können nicht stehen: Ohne Auftrag kreisen sie um ihren Platz. */
function circle(w: World, u: Unit, dt: number): void {
  const { radius, pace } = u.def.loiter!;
  const speed = u.def.speed * pace;
  // Erst auf die Kreisbahn, dann ihr entlang. Die Mitte bleibt der befohlene Ort.
  const [dx, dz] = [u.x - u.homeX, u.z - u.homeZ];
  const d = Math.hypot(dx, dz);
  const around = d > 0.1 ? Math.atan2(dx, dz) + Math.PI / 2 : u.heading;
  const wanted = around + clamp((d - radius) / radius, -1, 1) * 1.1;
  u.heading = turnTowards(u.heading, wanted, u.def.turnRate! * dt);
  u.turret = u.heading;
  u.speed = speed;
  shift(w, u, Math.sin(u.heading) * speed * dt, Math.cos(u.heading) * speed * dt);
}

function stepFighter(w: World, u: Unit, dt: number): void {
  // Ziel verloren: zerstört oder im Nebel verschwunden.
  if (u.target && (u.target.dead || (isHuman(w, u.team) && u.target.kind === 'unit' && !isSeen(w, u.target, u.team)))) {
    u.target = null;
    if (u.order === 'attack') standHere(u);
  }
  if (u.scanIn <= 0 && u.order !== 'guard') {
    u.scanIn = 0.25 + w.rng.next() * 0.12;
    scan(w, u);
    if (isAirGuard(u)) {
      if (u.order === 'attackMove') findCover(w, u);
      else u.cover = null;
    }
  }

  // Raketen im Anflug: aus dem Kreis laufen oder flach hinwerfen
  if (u.dodge) {
    const { x, z, cell, until } = u.dodge;
    if (w.time < until && !moveTowards(w, u, x, z, (wide) => fieldToCell(w, cell, wide), dt)) {
      relaxTurret(u, dt);
      return;
    }
    u.dodge = null;
  }
  if (u.prone !== undefined && w.time < u.prone) {
    u.speed = 0;
    if (u.target && !u.target.dead && distanceTo(u, u.target) <= u.def.weapon!.range) fight(w, u, u.target, dt, false);
    return;
  }

  if (u.order === 'guard') {
    stepGuard(w, u, dt);
    return;
  }
  if (u.escort && keepStation(w, u, dt)) {
    const foe = u.target ?? u.passingTarget;
    if (foe && !foe.dead) fight(w, u, foe, dt, u.speed > 0.5);
    else relaxTurret(u, dt);
    return;
  }
  if (u.breach && breakThrough(w, u, u.breach, dt)) return;
  // Erst aufstellen, dann gemeinsam los
  if (u.march?.group.gathering && (!u.target || u.order === 'attack')) {
    gather(w, u, dt);
    return;
  }
  if (u.cover && u.order === 'attackMove') {
    const { x, z, cell } = u.cover;
    const moving = Math.hypot(u.x - x, u.z - z) > 2.5 && !moveTowards(w, u, x, z, (wide) => fieldToCell(w, cell, wide), dt);
    if (!moving) u.speed = 0;
    const t = u.target;
    if (t && !t.dead && distanceTo(u, t) <= u.def.weapon!.range * reachFor(u.def.weapon!, t)) fight(w, u, t, dt, moving);
    else relaxTurret(u, dt);
    return;
  }
  if (u.order === 'move' && !((u.escort || u.leads) && u.target && w.time < u.helpUntil)) {
    const moving = !moveTowards(w, u, u.goalX, u.goalZ, (wide) => fieldToCell(w, u.goalCell, wide), dt);
    if (!moving) standHere(u);
    if (u.passingTarget && !u.passingTarget.dead) fight(w, u, u.passingTarget, dt, moving);
    else relaxTurret(u, dt);
  } else if (u.target) {
    // Ein Träger jagt niemandem nach, das ist Sache seiner Jets
    engage(w, u, u.target, dt, u.def.squadron !== undefined || u.dug !== undefined || (u.stance === 'halten' && u.order === 'idle'));
  } else if (u.order === 'attackMove' && u.line && keepLine(w, u, dt)) {
    // Der Gegner ist in Sicht: schon vor dem ersten Schuss in die Linie einschwenken
    relaxTurret(u, dt);
  } else if (u.order === 'attackMove') {
    if (moveTowards(w, u, u.goalX, u.goalZ, (wide) => fieldToCell(w, u.goalCell, wide), dt)) standHere(u);
    relaxTurret(u, dt);
  } else {
    if (u.order === 'idle' && !flies(u) && Math.hypot(u.x - u.homeX, u.z - u.homeZ) > 4) {
      setGoal(w, u, u.homeX, u.homeZ, 'attackMove');
    }
    u.speed = 0;
    relaxTurret(u, dt);
  }
}

/** Ein feindliches Tor versperrt den Weg: davor halten und es aufschießen. Bewaffnete Gegner in Schussweite gehen vor. */
function breakThrough(w: World, u: Unit, gate: Building, dt: number): boolean {
  const { range, minRange = 0 } = u.def.weapon!;
  const near = (t: Entity): boolean => distanceTo(u, t) <= range * 0.95;
  if (gate.dead || !gate.gate || allied(w, gate.team, u.team) || u.order === 'idle') {
    u.breach = null;
    u.repathIn = 0;
    return false;
  }
  if (!near(gate) || distanceTo(u, gate) < minRange || (u.target && !u.target.dead && near(u.target))) return false;
  u.speed = 0;
  u.stuckFor = 0;
  fight(w, u, gate, dt, false);
  return true;
}

/** Auf den eigenen Platz in der Formation und dort warten, bis alle stehen. Wer dabei beschossen werden kann, schießt. */
function gather(w: World, u: Unit, dt: number): void {
  const { x, z } = u.march!;
  const cell = freeCellNear(w, cellAt(x, z));
  if (moveTowards(w, u, x, z, (wide) => fieldToCell(w, cell, wide), dt, 0.6)) u.speed = 0;
  const near = u.order === 'attack' ? u.target : u.passingTarget;
  if (near && !near.dead) fight(w, u, near, dt, u.speed > 0.3);
  else relaxTurret(u, dt);
}

/** Winkel zwischen Bug und Ziel. */
const offBow = (u: Unit, t: Entity): number => wrapAngle(Math.atan2(t.x - u.x, t.z - u.z) - u.heading);
/** Liegt es schon quer genug, dass vordere und hintere Türme schießen können? */
const lying = (u: Unit, t: Entity): boolean => u.def.broadside !== undefined && Math.abs(Math.abs(offBow(u, t)) - Math.PI / 2) < BROADSIDE.window;

/** Schiff im Gefecht: breitseits zum Ziel legen und langsam daran vorbeiziehen. Wer nur Wache liegt, dreht sich auf der Stelle. */
function presentSide(w: World, u: Unit, t: Entity, dt: number): void {
  const off = offBow(u, t);
  const side = off < 0 ? -1 : 1;
  // Ganz einschwenken, sonst kommen die hinteren Türme nicht herum. Beim Vorbeiziehen darf das Ziel bis ebenso weit hinter querab wandern
  const want = clamp(Math.abs(off), u.def.broadside!, Math.PI - u.def.broadside!);
  helm(w, u, u.heading + wrapAngle(off - side * want), dt);
  const ahead = u.def.body.length / 2 + BROADSIDE.clear;
  const [sin, cos] = [Math.sin(u.heading), Math.cos(u.heading)];
  const free = u.order !== 'idle' && u.stance !== 'halten' && lineIsFree(w, u.x, u.z, u.x + sin * ahead, u.z + cos * ahead, Math.min(u.def.body.width / 2, RULES.widest))
    && !w.units.some((o) => o !== u && swims(o) && !o.dead && Math.hypot(o.x - u.x - sin * ahead, o.z - u.z - cos * ahead) < o.def.body.length / 2);
  u.speed += ((free ? u.def.speed * BROADSIDE.pace : 0) - u.speed) * Math.min(1, dt * 0.8);
  shift(w, u, sin * u.speed * dt, cos * u.speed * dt);
}

/** Auf Schussweite heranfahren und feuern. */
function engage(w: World, u: Unit, t: Entity, dt: number, hold = false): void {
  const weapon = u.def.weapon!;
  const d = distanceTo(u, t);
  let moving = false;
  if (weapon.minRange && d < weapon.minRange) {
    u.target = null;
  } else if (!hold && u.line && keepLine(w, u, dt)) {
    u.stuckFor = 0;
  } else if (hold) {
    u.speed = 0;
    if (u.def.broadside && d <= weapon.range) presentSide(w, u, t, dt);
    if (d > weapon.range) u.target = null;
  } else if ((d > (u.def.fightAt ?? weapon.range * 0.93) || (w.smokes.length > 0 && u.order === 'attack' && !OVER_SMOKE.has(weapon.kind) && smokeBetween(w, u, t))) && !(lying(u, t) && d < weapon.range * 0.95)) {
    // In Formation bleibt jeder auf seiner Bahn, statt dass alle auf einen Punkt zulaufen.
    const [sx, sz] = u.march && d > weapon.range ? u.march.side : [0, 0];
    moving = !moveTowards(w, u, t.x + sx, t.z + sz, (wide) => fieldToEntity(w, u, t, wide), dt);
    if (!moving && d > weapon.range && u.order === 'idle') u.target = null;
    // Näher kommt es nicht: dann eben von hier aus breitseits
    if (!moving && u.def.broadside && d <= weapon.range) presentSide(w, u, t, dt);
  } else {
    u.stuckFor = 0;
    if (u.def.broadside) presentSide(w, u, t, dt);
    else u.speed = 0;
  }
  fight(w, u, t, dt, moving);
}

/** Bereich sichern: Gegner im Kreis und dicht davor bekämpfen, wer schießt auch weiter draußen, danach zurück auf den eigenen Platz. */
function stepGuard(w: World, u: Unit, dt: number): void {
  const g = u.guard!;
  const weapon = u.def.weapon!;
  // Wer schon in Schussweite steht, wird auch vom Rand aus bekämpft.
  const inside = (t: Entity): boolean => withinWatch(w, u, t, t === u.target) || distanceTo(u, t) < weapon.range * 0.93;
  if (u.target && !inside(u.target)) u.target = null;
  // Wer die Wache beschießt, geht vor, sobald sie gerade nichts in Schussweite hat
  const rival = rivalOf(w, u);
  if (rival && u.stance === 'frei' && u.target !== rival && (!u.target || distanceTo(u, u.target) > weapon.range)) u.target = rival;
  if (u.scanIn <= 0 && u.stance !== 'ruhe') {
    u.scanIn = 0.25 + w.rng.next() * 0.12;
    const found = findTarget(w, u, weapon, Math.hypot(u.x - g.x, u.z - g.z) + g.r + GUARD.ground.rim, inside);
    if (found && (!u.target || distanceTo(u, u.target) > weapon.range)) u.target = found;
  }
  if (u.target) {
    engage(w, u, u.target, dt);
    return;
  }
  const post = u.goalCell;
  if (Math.hypot(u.x - u.homeX, u.z - u.homeZ) > 1.6 && !moveTowards(w, u, u.homeX, u.homeZ, (wide) => fieldToCell(w, post, wide), dt)) {
    relaxTurret(u, dt);
    return;
  }
  u.speed = 0;
  // Auf dem Platz blickt jeder nach außen.
  const out = Math.hypot(u.x - g.x, u.z - g.z) > 1.5 ? Math.atan2(u.x - g.x, u.z - g.z) : u.heading;
  turnTurret(u, out, 1.2, dt);
}

const fieldToEntity = (w: World, u: Unit, t: Entity, wide: boolean): Uint16Array =>
  // Schiffe fahren an die Stelle im Wasser, die dem Ziel am nächsten liegt.
  t.kind === 'building' && !swims(u) ? fieldToBuilding(w, t, wide) : fieldToCell(w, freeCellNear(w, cellAt(t.x, t.z)), wide);

function scan(w: World, u: Unit): void {
  const weapon = u.def.weapon!;
  if (u.stance === 'ruhe') return;
  if (u.order === 'move') {
    u.passingTarget = findTarget(w, u, weapon, weapon.range);
    return;
  }
  if (u.order === 'attack') return;
  const far = weapon.range > ALERT.artilleryFrom ? ALERT.reachArtillery : ALERT.reach;
  const reach = weapon.range + (u.order === 'idle' && u.stance === 'halten' ? 0 : far);
  // Weiter weg zählen nur echte Bedrohungen, wegen eines Kraftwerks rückt niemand von selbst aus.
  const found = findTarget(w, u, weapon, reach, (t) => t.def.weapon !== undefined || (t.kind === 'building' && t.civil) || distanceTo(u, t) < weapon.range + 2);
  if (found && (!u.target || distanceTo(u, u.target) > weapon.range)) u.target = found;
  // Wartende Einheiten lassen sich nicht beliebig weit weglocken.
  const leash = w.time < u.helpUntil ? (swims(u) ? ALERT.ships.leash : ALERT.leashHelp) : w.time - u.lastHit < 6 ? ALERT.leashHit : ALERT.leash;
  if (u.order === 'idle' && u.target && Math.hypot(u.x - u.homeX, u.z - u.homeZ) > leash) u.target = null;
}

/** Diese Waffen brauchen keine Sicht auf das Ziel. */
const OVER_SMOKE: ReadonlySet<WeaponKind> = new Set(['salvo', 'ballistic', 'artillery', 'mortar', 'bomb']);

function fight(w: World, u: Unit, t: Entity, dt: number, moving: boolean): void {
  const weapon = u.def.weapon!;
  if (weapon.stationary && moving) return;
  const aimed = aimAt(u, t, dt, u.def.aimRate ?? DEFAULT_AIM_RATE);
  if (!u.def.turnRate && !moving) u.heading = u.turret;
  if (flies(u) && !moving) u.heading = turnTowards(u.heading, u.turret, 3 * dt);
  if (u.def.oneWay) {
    if (distanceTo(u, t) <= weapon.range) destroy(w, u, null);
    return;
  }
  if (!aimed || u.cooldown > 0) return;
  // Durch eine Nebelwand zielt niemand. Werfer und Artillerie schießen auf die Stelle
  if (!OVER_SMOKE.has(weapon.kind) && smokeBetween(w, u, t)) {
    if (u.order !== 'attack') u.target = null;
    return;
  }
  // Fällt das Ziel schon durch das, was in der Luft ist? Dann Schuss sparen und das nächste suchen.
  if (!salvoReady(w, u, t, weapon)) return;
  if (!u.burstLeft && isDoomed(w, t)) {
    if (u.order !== 'attack') u.target = null;
    return;
  }
  const d = distanceTo(u, t);
  if (d > weapon.range || (weapon.minRange && d < weapon.minRange)) return;
  if (weapon.burst) u.burstLeft = (u.burstLeft || weapon.burst.count) - 1;
  reload(u, weapon.burst && u.burstLeft ? weapon.burst.interval : (weapon.cooldown * (0.92 + w.rng.next() * 0.16)) / (u.led && w.time < u.ledUntil ? u.led.haste : 1), dt);
  // Fächersalve: ab der zweiten Rakete auf Flugzeuge, zu denen noch nichts unterwegs ist
  const other = weapon.fan && u.burstLeft < weapon.burst!.count - 1 ? findTarget(w, u, weapon, weapon.range, (o) => o !== t && !w.incoming.get(o.id)) : null;
  shoot(w, u, other ?? t, weapon);
}

/** Turm ohne Ziel langsam nach vorn drehen. */
function relaxTurret(u: Unit, dt: number): void {
  turnTurret(u, u.heading, Math.min(2.5, u.def.aimRate ?? DEFAULT_AIM_RATE), dt);
}

/** Stehen schon welche aus demselben Auftrag vor der Nase? Nur dann ist der Platz am Ziel vergeben. */
const matesParked = (w: World, u: Unit): boolean =>
  w.units.some((n) => n !== u && n.team === u.team && n.order === 'idle' && !n.dead && n.goalCell === u.goalCell && Math.hypot(n.x - u.x, n.z - u.z) < STEERING.settle.mates);

/** Einen Schritt auf das Ziel zu. true = angekommen (oder es geht nicht weiter). */
export function moveTowards(
  w: World, u: Unit, tx: number, tz: number, field: (wide: boolean) => Uint16Array, dt: number, arrive = swims(u) && !u.landAt ? Math.max(1.2, u.def.body.length * RULES.shipArrive) : 0.5,
): boolean {
  const goalDist = Math.hypot(tx - u.x, tz - u.z);
  // Der Punkt vor dem Liegeplatz muss nur ungefähr stimmen, danach geht es ohnehin gerade hinein
  if (goalDist < (u.berth !== undefined ? u.def.body.length * HELM.runUp : arrive)) {
    u.speed = 0;
    [u.probeX, u.probeZ, u.probeFor] = [u.x, u.z, 0];
    return true;
  }
  // Der Platz ist zugeparkt und seit Sekunden kommt es nicht näher: Hier ist es gut genug
  if (!swims(u) && !flies(u) && goalDist < STEERING.settle.within && u.noProgressFor > STEERING.settle.after && (u.order === 'move' || u.order === 'attackMove') && !u.target && matesParked(w, u)) {
    u.speed = 0;
    return true;
  }
  // Querab oder schon vorbei: Ein Schiff kurvt nicht um den letzten Meter herum, sondern gleitet aus
  // Ein Boot, das an den Strand will, darf sich damit nicht zufriedengeben: Sonst erreicht niemand die Klappe
  const beaching = u.def.carries !== undefined && w.nearShore[u.goalCell] === 1;
  const passed = swims(u) && !beaching && arrive > 1 && goalDist < u.def.body.length * HELM.goodEnough && Math.cos(wrapAngle(Math.atan2(tx - u.x, tz - u.z) - u.heading)) < 0.35;
  if (passed && !u.landAt && u.berth === undefined) {
    u.speed = 0;
    return true;
  }
  if (swims(u) && !u.landAt && u.berth === undefined && goalDist < u.def.body.length * (beaching ? HELM.ashore : HELM.crowded) && u.noProgressFor > STEERING.shipPatience) {
    u.speed = 0;
    return true;
  }
  // In Formation gilt das Tempo der Gruppe.
  // Auf der Straße rollt es sich leichter
  const road = u.def.armor === 'vehicle' && ROAD_CELLS[cellAt(u.x, u.z)] ? RULES.roadPace : 1;
  const leaking = u.leaks && w.time < u.leaksUntil! ? Math.pow(DAMAGE_CONTROL.leak.pace, u.leaks) : 1;
  const top = (u.march ? u.march.speed : Math.min(u.def.speed, u.pace ?? Infinity)) * road * leaking;
  if (top < 0.05) {
    u.speed *= Math.max(0, 1 - dt * 6);
    shift(w, u, Math.sin(u.heading) * u.speed * dt, Math.cos(u.heading) * u.speed * dt);
    return false;
  }
  if (swims(u) && !u.landAt && u.berth === undefined && !u.def.carries && refloat(u, dt)) return false;
  if (canSqueeze(u)) probe(u, goalDist, dt);
  const forced = squeezes(u);
  let wx = tx;
  let wz = tz;
  if (!flies(u)) {
    u.repathIn -= dt;
    if (u.repathIn <= 0 || !u.waypoint) {
      u.repathIn = 0.16 + w.rng.next() * 0.06;
      const lane = forced ? null : laneAhead(u);
      const roomy = isWide(u) && !forced;
      const width = roomy ? Math.min(u.def.body.width / 2, swims(u) ? Infinity : RULES.widest) : 0.6;
      let point: [number, number] | null = [tx, tz];
      if (lane && lineIsFree(w, u.x, u.z, lane[0], lane[1], width)) point = lane;
      else if ((roomy && !u.march && goalDist > RULES.roadsFrom && STREETS.roads.length > 0) || !lineIsFree(w, u.x, u.z, tx, tz, width)) {
        point = nextWaypoint(w, u.x, u.z, field(roomy), width, roomy);
        // Steht das Fahrzeug selbst in einer Engstelle, gibt es keinen breiten Weg. Dann den schmalen nehmen.
        if (!point && roomy) point = nextWaypoint(w, u.x, u.z, field(false));
        if (gateOnWay >= 0 && u.def.weapon) u.breach = w.buildings.find((b) => b.id === w.occupied[gateOnWay]) ?? null;
      }
      u.waypoint = point;
    }
    if (!u.waypoint) {
      u.speed = 0;
      return true;
    }
    // Auf See gibt es keine Fahrspuren
    [wx, wz] = u.def.turnRate && !u.march && !swims(u) ? keepRight(w, u, u.waypoint, goalDist) : u.waypoint;
    if (Math.hypot(wx - u.x, wz - u.z) < 0.35) u.repathIn = 0;
  }
  if (u.def.turnRate && u.reverseFor > 0) {
    reverse(w, u, dt);
    return false;
  }
  const dx = wx - u.x;
  const dz = wz - u.z;
  const length = Math.hypot(dx, dz) || 1;
  const way = steer(w, u, Math.atan2(dx, dz), goalDist, dt);
  const turn = wrapAngle(way.angle - u.heading);
  const oldX = u.x;
  const oldZ = u.z;
  if (u.def.turnRate) {
    if (swims(u) && !u.landAt) helm(w, u, way.angle, dt);
    else u.heading = wrapAngle(u.heading + clamp(turn, -u.def.turnRate * dt, u.def.turnRate * dt));
    // Fahrzeuge bremsen in Kurven und vor dem Ziel. Sie fahren dorthin, wohin sie zeigen, nie seitwärts.
    const straight = sq(Math.max(0, Math.cos(turn)));
    // Schiffe drehen in Fahrt, in einem Bogen statt auf der Stelle
    // Liegt das Ziel im eigenen Wendekreis, wird fast auf der Stelle eingedreht. Mit Fahrt käme es nie an, sondern kreiste darum
    const circle = swims(u) ? (top / u.def.turnRate) * SAILING.circle : 0;
    const alignment = swims(u) && goalDist > Math.max(u.def.body.length * 0.7, circle) ? Math.max(SAILING.drift, straight) : straight;
    const near = swims(u) ? u.def.body.length * RULES.shipBrake : 3;
    const braking = goalDist < near ? Math.max(0.35, goalDist / near) : 1;
    const wanted = top * alignment * braking * way.pace * (swims(u) ? wayInTurn(u) : 1);
    // Bremsen geht schneller als Anfahren.
    const rate = (u.def.acceleration ?? DEFAULT_ACCELERATION) * (wanted < u.speed ? 2.2 : 1);
    u.speed += (wanted - u.speed) * Math.min(1, dt * rate);
    shift(w, u, Math.sin(u.heading) * u.speed * dt, Math.cos(u.heading) * u.speed * dt);
  } else {
    u.heading = wrapAngle(u.heading + clamp(turn, -9 * dt, 9 * dt));
    u.speed += (top * way.pace - u.speed) * Math.min(1, dt * DEFAULT_ACCELERATION);
    const stepLength = Math.min(u.speed * dt, length);
    shift(w, u, Math.sin(way.angle) * stepLength, Math.cos(way.angle) * stepLength);
  }

  const moved = Math.hypot(u.x - oldX, u.z - oldZ);
  // Kreist nur noch um einen besetzten Platz herum
  const circling = goalDist < 8 && Math.abs(u.steerOffset) > 0.9;
  if (circling || (moved < top * dt * 0.15 && Math.abs(turn) < 0.8)) u.stuckFor += dt;
  else u.stuckFor = Math.max(0, u.stuckFor - dt * 0.5);
  if (u.stuckFor > 1.2) {
    u.stuckFor = 0;
    // Dicht am Ziel und kein Platz mehr: Hier ist es gut genug.
    if (goalDist < 9) return true;
    u.repathIn = 0;
  }
  return false;
}

/** Mit der Schiffsmitte im Flachen gibt es keinen Weg mehr: erst rückwärts oder seitwärts ins tiefere Wasser gleiten. true = noch dabei. */
function refloat(u: Unit, dt: number): boolean {
  if (SEA_ROOM[cellAt(u.x, u.z)]! >= HELM.afloat) return false;
  const [cx, cz] = [Math.floor(u.x / CELL), Math.floor(u.z / CELL)];
  let [best, least] = [-1, Infinity];
  for (let dz = -HELM.search; dz <= HELM.search; dz++) for (let dx = -HELM.search; dx <= HELM.search; dx++) {
    const [px, pz] = [cx + dx, cz + dz];
    const d = dx * dx + dz * dz;
    if (d >= least || px < 0 || pz < 0 || px >= GRID || pz >= GRID || SEA_ROOM[pz * GRID + px]! < HELM.afloat + 1) continue;
    [best, least] = [pz * GRID + px, d];
  }
  if (best < 0) return false;
  const [dx, dz] = [cellX(best) - u.x, cellZ(best) - u.z];
  const far = Math.hypot(dx, dz) || 1;
  const way = Math.min(far, HELM.slide * dt);
  u.x += (dx / far) * way;
  u.z += (dz / far) * way;
  u.speed = 0;
  u.repathIn = 0;
  return true;
}

/** Sammler und Bulldozer dürfen sich an engen Stellen durchzwängen. */
const canSqueeze = (u: Unit): boolean => !u.def.weapon && u.def.turnRate !== undefined && layerOf(u) === 'land';
export const squeezes = (u: Unit): boolean => u.squeezeFor > 0 && canSqueeze(u);

/** Kommt das Fahrzeug trotz Auftrag kaum vom Fleck, macht es sich für kurze Zeit schmal. */
function probe(u: Unit, left: number, dt: number): void {
  if (left < SQUEEZE.notBefore) {
    [u.probeX, u.probeZ, u.probeFor] = [u.x, u.z, 0];
    return;
  }
  const before = u.probeFor;
  u.probeFor += dt;
  const moved = Math.hypot(u.x - u.probeX, u.z - u.probeZ);
  // Steht fast still, oder rangiert schon länger hin und her
  const still = before < SQUEEZE.every && u.probeFor >= SQUEEZE.every && moved < SQUEEZE.least;
  const shuffling = u.probeFor >= SQUEEZE.every * 2.5 && moved < SQUEEZE.leastLong;
  if (still || shuffling) {
    u.squeezeFor = SQUEEZE.seconds;
    u.reverseFor = u.stuckFor = u.repathIn = 0;
  } else if (u.probeFor < SQUEEZE.every * 2.5) return;
  [u.probeX, u.probeZ, u.probeFor] = [u.x, u.z, 0];
}

/**
 * Fahrzeuge halten sich rechts der direkten Linie. So fahren Hin- und Rückweg nebeneinander her,
 * statt sich auf derselben Spur zu begegnen. Vor dem Ziel und in engen Gassen gilt der gerade Weg.
 */
function keepRight(w: World, u: Unit, [wx, wz]: [number, number], goalDist: number): [number, number] {
  if (!u.leg || Math.hypot(u.leg[2] - wx, u.leg[3] - wz) > 2.5) u.leg = [u.x, u.z, wx, wz];
  const [sx, sz] = u.leg;
  const length = Math.hypot(wx - sx, wz - sz);
  const left = Math.hypot(wx - u.x, wz - u.z);
  if (left < 4 || goalDist < STEERING.laneFrom || length < 5) return [wx, wz];
  const [dx, dz] = [(wx - sx) / length, (wz - sz) / length];
  const along = (u.x - sx) * dx + (u.z - sz) * dz;
  // Sanft auf die eigene Spur und vor dem Ziel wieder zurück
  const offset = STEERING.laneOffset * Math.min(1, 0.4 + Math.max(0, along) / 8, (goalDist - STEERING.laneFrom) / 6);
  const ahead = Math.min(length, along + STEERING.laneLook);
  // Rechts aus Sicht des Fahrers
  const [x, z] = [sx + dx * ahead - dz * offset, sz + dz * ahead + dx * offset];
  if (x < 3 || z < 3 || x > WORLD - 3 || z > WORLD - 3) return [wx, wz];
  return lineIsFree(w, u.x, u.z, x, z, u.def.body.width / 2) ? [x, z] : [wx, wz];
}

/** Ein Stück zurücksetzen, dabei leicht einlenken. */
function reverse(w: World, u: Unit, dt: number): void {
  u.reverseFor -= dt;
  u.speed += (-u.def.speed * 0.4 - u.speed) * Math.min(1, dt * 4);
  u.heading = wrapAngle(u.heading + u.steerSide * u.def.turnRate! * 0.35 * dt);
  shift(w, u, Math.sin(u.heading) * u.speed * dt, Math.cos(u.heading) * u.speed * dt);
  if (u.reverseFor > 0) return;
  u.speed = 0;
  u.repathIn = u.steerIn = 0;
}

/** Verschieben, ohne in Hindernisse zu geraten. An Wänden wird entlanggeglitten. */
export function shift(w: World, u: Unit, dx: number, dz: number): void {
  let x = clamp(u.x + dx, 2, WORLD - 2);
  let z = clamp(u.z + dz, 2, WORLD - 2);
  const stuck = !flies(u) && onWater(swims(u), () => {
    if (!isBlocked(w, cellAt(x, z)) || isBlocked(w, cellAt(u.x, u.z))) return false;
    if (!isBlocked(w, cellAt(x, u.z))) z = u.z;
    else if (!isBlocked(w, cellAt(u.x, z))) x = u.x;
    else return true;
    return false;
  });
  if (stuck) return;
  u.x = x;
  u.z = z;
}

/* ---------- Sammler ---------- */

function stepHarvester(w: World, u: Unit, dt: number): void {
  if (u.order === 'move') {
    if (moveTowards(w, u, u.goalX, u.goalZ, (wide) => fieldToCell(w, u.goalCell, wide), dt)) {
      u.order = u.stayPut ? 'idle' : 'harvest';
      u.stayPut = false;
    }
    return;
  }
  if (u.order !== 'harvest') {
    u.speed = 0;
    return;
  }
  if (u.cargo >= harvestRoom(w, u)) u.unloading = true;
  if (u.unloading && u.cargo > 0) unload(w, u, dt);
  else mine(w, u, dt);
}

/** Mögliche Warteplätze um die Abladestelle, die besten zuerst: seitlich davor, dann weiter weg. */
const WAIT_SPOTS: [number, number][] = [[7.5, 3.5], [-7.5, 3.5], [4, 9.5], [-4, 9.5], [11, 8], [-11, 8], [0, 14], [13, 1], [-13, 1]];

/** Freier Warteplatz Nummer `place`, der weder in Fels noch hinter einer Wand liegt. */
function waitingSpot(w: World, u: Unit, facing: Facing, x: number, z: number, place: number): [number, number] {
  const spot = (sx: number, sz: number): [number, number] => {
    const [dx, dz] = turned(facing, sx, sz);
    return [x + dx, z + dz];
  };
  const free = WAIT_SPOTS.map(([sx, sz]) => spot(sx, sz)).filter(
    ([px, pz]) => px > 4 && pz > 4 && px < WORLD - 4 && pz < WORLD - 4 && lineIsFree(w, x, z, px, pz, u.def.body.width / 2),
  );
  return free[Math.min(place, free.length - 1)] ?? spot(0, 8);
}

function unload(w: World, u: Unit, dt: number): void {
  const refinery = chooseRefinery(w, u);
  if (!refinery) {
    u.speed = 0;
    return;
  }
  const [x, z] = doorOf(refinery);
  if (refinery.dock !== u.id) {
    const holder = w.units.find((o) => o.id === refinery.dock && !o.dead);
    const busy = holder && holder.order === 'harvest' && holder.cargo > 0;
    if (busy) {
      // Hinten anstellen: Platz nach der Reihenfolge der Nummern
      const place = w.units.filter((o) => o !== holder && o.team === u.team && o.unloading && o.id < u.id).length;
      const [qx, qz] = waitingSpot(w, u, refinery.facing, x, z, place);
      moveTowards(w, u, qx, qz, (wide) => fieldToCell(w, freeCellNear(w, cellAt(qx, qz)), wide), dt, 1.5);
      return;
    }
    refinery.dock = u.id;
  }
  const cell = cellAt(x, z);
  const reach = HARVEST.unloadReach;
  const away = (): number => Math.hypot(u.x - x, u.z - z);
  if (away() > reach && !moveTowards(w, u, x, z, (wide) => fieldToCell(w, freeCellNear(w, cell), wide), dt, reach)) return;
  if (away() > reach + 2) return;
  u.speed = 0;
  const amount = Math.min(u.cargo, HARVEST.unloadPerSecond * dt);
  u.cargo -= amount;
  const gain = amount * incomeFactor(w, u.team) * (isEvent(w, 'boom') ? EVENT_RULES.harvest : 1);
  earn(w, u.team, gain, refinery);
  refinery.till = (refinery.till ?? 0) + gain;
  if (u.cargo > 0) return;
  w.emit({ type: 'income', building: refinery, amount: refinery.till });
  refinery.till = 0;
  u.unloading = false;
  refinery.dock = 0;
}

/** Nahe Raffinerie, eine freie wird bevorzugt. */
function chooseRefinery(w: World, u: Unit): Building | null {
  let refinery: Building | null = null;
  let best = Infinity;
  for (const b of w.buildings) {
    if (b.team !== u.team || b.type !== 'raffinerie' || !b.done || b.dead) continue;
    if (b.dock === u.id) return b;
    const d = Math.hypot(b.x - u.x, b.z - u.z) + (b.dock ? 14 : 0);
    if (d < best) [best, refinery] = [d, b];
  }
  return refinery;
}

/** Der Computergegner bekommt je nach Schwierigkeit mehr oder weniger. */
/** Der Schwierigkeitsgrad verändert nur das Einkommen der Gegner, nicht das von Verbündeten. */
/** Tritt der Computer mit mehr Generälen an als die Gegenseite? Dann verdient jeder etwas weniger. */
const outnumbers = (w: World, team: Team): boolean => {
  const own = w.sides.filter((s) => s === w.sides[team]).length;
  return w.ai[team] !== null && !allied(w, team, 0) && own > w.sides.filter((s) => s === w.sides[0]).length;
};
export const incomeFactor = (w: World, team: Team): number => (allied(w, team, 0) ? 1 : DIFFICULTIES[w.difficulty].income * (outnumbers(w, team) ? DIFFICULTIES[w.difficulty].crowd : 1)) * STYLES[w.ai[team]?.style ?? 'ausgewogen'].income;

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
  if (Math.hypot(u.x - ore.x, u.z - ore.z) < HARVEST.reach) {
    u.speed = 0;
    u.skipOre = -1;
    const amount = Math.min(HARVEST.minePerSecond * dt, ore.amount, harvestRoom(w, u) - u.cargo);
    const before = Math.floor(ore.amount / 90);
    u.cargo += amount;
    ore.amount -= amount;
    if (Math.floor(ore.amount / 90) !== before || ore.amount <= 0) w.emit({ type: 'oreChanged' });
  } else if (
    moveTowards(w, u, ore.x, ore.z, (wide) => fieldToCell(w, ore.cell, wide), dt, HARVEST.reach - 0.2)
  ) {
    // Andere stehen davor: nächstes Vorkommen nehmen
    u.skipOre = u.oreIndex;
    u.oreIndex = -1;
  }
}

/** Ladung eines Sammlers. */
export const harvestRoom = (w: World, u: Unit): number => HARVEST.capacity * (w.upgrades[u.team].includes('nachschub') ? UPGRADE_FACTORS.cargo : 1);

/** Nahes Vorkommen, möglichst bei der Raffinerie und nicht von anderen belegt. */
function chooseOre(w: World, u: Unit): number {
  const base = w.buildings.find((b) => b.team === u.team && b.type === 'raffinerie' && !b.dead) ?? u;
  let best = -1;
  let bestScore = Infinity;
  w.ore.forEach((o, i) => {
    if (o.amount <= 0) return;
    // Was schon in Reichweite liegt, geht immer vor
    if (Math.hypot(o.x - u.x, o.z - u.z) < HARVEST.reach && best !== i) {
      best = i;
      bestScore = -1;
      return;
    }
    let score = Math.hypot(o.x - u.x, o.z - u.z) + Math.hypot(o.x - base.x, o.z - base.z) * 0.8;
    // Abstand zu Vorkommen halten, an denen schon jemand arbeitet, sonst stehen sich die Fahrzeuge im Weg
    for (const other of w.units) {
      if (other === u || other.dead || other.oreIndex < 0) continue;
      const taken = w.ore[other.oreIndex]!;
      if (Math.hypot(taken.x - o.x, taken.z - o.z) < 6) score += 9;
    }
    if (i === u.skipOre) score += 30;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}
