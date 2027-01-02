/** Zielwahl, Schüsse, Schaden, Zerstörung. */
import { smokeBetween, trenchShare } from './fieldcraft';
import { betray, warnOfShot } from './shelling';
import { SALVO } from '../data/rules';
import { DAMAGE_CONTROL } from '../data/ships';
import { covered, isWall, wallBetween, wholeGate } from './walls';
import { EVENT_RULES } from '../data/variety';
import { isEvent } from './variety';
import { soundSirens } from './warning';
import { clamp, lerp, sq, turnTowards, wrapAngle } from '../core/math';
import { hullGap } from '../core/hull';
import { FLIGHT } from '../data/airfield';
import { WALLS } from '../data/walls';
import { ALERT, CRASH, DAMAGE_STAGES, FACING, FLARES, FOCUS, GARRISON, GUARD, RANKS, RULES, TRANSPORT, WRECKS, MARKING } from '../data/rules';
import { BOMBING } from '../data/bombing';
import { AIR_DEFENCE, CRITICAL, FATAL, EFFECT, isArcing, isHoming, isInstant, PROJECTILE_SPEED, type Armor, type WeaponDef, type WeaponKind } from '../data/weapons';
import { UNITS } from '../data/units';
import { TORPEDO } from '../data/loadouts';
import { SEA_LEVEL } from '../data/map';
import { CELL, cellAt, cellX, cellZ, SEA_CELLS, WORLD } from '../map/terrain';
import { earnCareer } from './career';
import { evacuate, isHouse, leave } from './houses';
import { footprint, freeCellNear, isBlocked } from './pathing';
import type { Building, DamageSource, Entity, Projectile, Team, Unit, World, Wreck } from './types';
import { allied, buildingsChanged, distanceTo, flaresOf, isHuman, isSeen, atPeace, spawnUnit } from './world';
import { earn } from './income';
import { bailCrew, breakOut, ejectPilot, isWounded } from './captives';

/** Geparkte und rollende Jets sind für Bodenwaffen Fahrzeuge. */
export const isGrounded = (u: Unit): boolean => u.flight !== null && u.flight.alt < FLIGHT.groundedBelow;
export const armorOf = (e: Entity): Armor => (e.kind === 'building' ? 'building' : isGrounded(e) ? 'vehicle' : e.def.armor);

/** Wirkung einer Waffenart auf ein Ziel, 0 = wirkungslos. */
export const effectOn = (kind: WeaponKind, target: Entity): number => EFFECT[kind][armorOf(target)];
/** Fliegt das Ziel zu hoch für kurze Waffen vom Boden? */
const tooHigh = (shooter: Entity, kind: WeaponKind, t: Entity): boolean =>
  t.kind === 'unit' && t.flight !== null && t.flight.alt > BOMBING.ceiling && !(shooter.kind === 'unit' && shooter.flight) && BOMBING.shortArms.includes(kind);
const RADAR = new Set<string>(['luftabwehr', 'flak', 'abfang', 'warnturm', 'kuppel', 'stachel']);
/** Dasselbe für eine bestimmte Waffe: Radarraketen finden nur, was selbst Radar hat. */
export const effectWith = (shooter: Entity, weapon: WeaponDef, t: Entity): number =>
  weapon.radar && !(RADAR.has(t.type) || (t.kind === 'building' && t.def.guns?.some((g) => g.weapon.kind === 'sam'))) ? 0 : effectFrom(shooter, weapon.kind, t);
/** Flugzeug mit Bomben, gerufen oder vom Flughafen. */
const isBomber = (t: Entity): boolean => t.kind === 'unit' && t.flight !== null && t.flight.alt > 3 && (t.sortie !== null || t.def.weapon?.kind === 'bomb');
/** Störsender: Fliegen mehrere Bomber zusammen, geht eher eine Rakete daneben. */
function jamming(w: World, t: Entity): number {
  if (!isBomber(t)) return 0;
  const { reach, each, most } = BOMBING.jammer;
  let mates = 0;
  for (const o of w.units) if (o !== t && !o.dead && o.team === t.team && isBomber(o) && Math.hypot(o.x - t.x, o.z - t.z) < reach) mates++;
  return Math.min(most, mates * each);
}
/** Begleitjäger ziehen einen Teil der Flugabwehr auf sich. */
function draws(w: World, shooter: Entity, weapon: WeaponDef, t: Entity): boolean {
  if (t.kind !== 'unit' || !t.flight || isBomber(t) || shooter.id % 2 || (weapon.kind !== 'sam' && weapon.kind !== 'flak')) return false;
  return w.units.some((o) => o !== t && !o.dead && o.team === t.team && isBomber(o) && Math.hypot(o.x - t.x, o.z - t.z) < BOMBING.escort.reach);
}

/** So viel weiter als sonst reicht die Flugabwehr gegen dieses Ziel. */
export function reachFor(weapon: WeaponDef, t: Entity): number {
  const { kinds, factor, most } = BOMBING.radar;
  if (t.kind !== 'unit' || !t.flight || t.flight.alt <= BOMBING.ceiling || !kinds.includes(weapon.kind)) return 1;
  return Math.max(1, Math.min(factor, most / weapon.range));
}
/** Wirkung einschließlich der Flughöhe: 0 = kommt nicht heran. */
export const effectFrom = (shooter: Entity, kind: WeaponKind, t: Entity): number => (tooHigh(shooter, kind, t) ? 0 : effectOn(kind, t));

/** Bestes Ziel im Umkreis: nah und gut zu treffen. Unbewaffnete Gebäude kommen zuletzt. */
export function findTarget(
  w: World, shooter: Entity, weapon: WeaponDef, radius: number, accept: (t: Entity) => boolean = () => true,
): Entity | null {
  // In der Friedenszeit hat niemand ein Ziel
  if (atPeace(w)) return null;
  let best: Entity | null = null;
  let bestScore = Infinity;
  // Nur Menschen sind durch den Nebel eingeschränkt. Einmal fragen reicht, nicht je Ziel
  const blind = isHuman(w, shooter.team) && !w.revealAll;
  const { x, z } = shooter;
  const consider = (t: Entity): void => {
    // Das meiste ist viel zu weit weg, das lässt sich ohne Wurzel erkennen
    const far = reachFor(weapon, t);
    const reach = radius * far + t.radius;
    if (Math.abs(t.x - x) > reach || Math.abs(t.z - z) > reach) return;
    if (allied(w, t.team, shooter.team) || t.dead || (t.kind === 'building' && isWall(t) && !t.occupants.length)) return;
    let effect = effectWith(shooter, weapon, t);
    // Auf einer besetzten Mauer zählen die Soldaten als Ziel
    if (t.kind === 'building' && isWall(t)) effect = Math.max(effect, EFFECT[weapon.kind].infantry * (WALLS.battlement[weapon.kind] ?? 1));
    if (!effect) return;
    const d = distanceTo(shooter, t);
    if (t.kind === 'unit' && t.def.stealth && d > weapon.range * t.def.stealth) return;
    if (d > radius * far || (weapon.minRange && d < weapon.minRange)) return;
    if (blind && !isSeen(w, t, shooter.team)) return;
    if (isDoomed(w, t) || !accept(t)) return;
    if (w.smokes.length && !FROM_ABOVE.has(weapon.kind) && smokeBetween(w, shooter, t)) return;
    const penalty = t.kind === 'building' ? (t.def.weapon || t.civil ? 2 : 14) : (!t.def.weapon ? 4 : 0) + (weapon.kind === 'bomb' && t.speed > 1 ? BOMBING.moving : 0);
    // Wird es schon von genug anderen beschossen, ist das nächste Ziel oft die bessere Wahl.
    const crowd = Math.min(2, Math.max(0, (w.focus.get(t.id) ?? 0) / t.hp - 1)) * FOCUS.spread;
    const score = (d / effect + penalty + crowd) * (draws(w, shooter, weapon, t) ? BOMBING.escort.pull : 1);
    if (score < bestScore) {
      bestScore = score;
      best = t;
    }
  };
  for (const u of w.units) consider(u);
  for (const b of w.buildings) consider(b);
  for (const h of w.houses) if (h.occupants.length) consider(h);
  return best;
}

/** Schaden, den ein Schuss voraussichtlich anrichtet. */
const promise = (t: Entity, damage: number, kind: WeaponKind): number =>
  damage * effectOn(kind, t) * (t.kind === 'unit' && armorOf(t) === 'air' ? FOCUS.airCertainty : 1);

const add = (map: Map<number, number>, id: number, value: number): void => {
  map.set(id, (map.get(id) ?? 0) + value);
};

/** Zählt vor jedem Schritt, was schon unterwegs ist und wer auf wen zielt. */
export function countFire(w: World): void {
  w.incoming.clear();
  w.focus.clear();
  // Flak schießt in die Gegend und nicht auf ein einzelnes Ziel, sie zählt deshalb nicht als sicherer Treffer
  for (const p of w.projectiles) if (!p.lost && !p.target.dead && p.kind !== 'flak') add(w.incoming, p.target.id, promise(p.target, p.damage, p.kind));
  for (const b of w.bombs) if (b.target) add(w.incoming, b.target, b.damage);
  for (const u of w.units) if (u.target && !u.target.dead && u.def.weapon) add(w.focus, u.target.id, promise(u.target, u.def.weapon.damage * (u.def.weapon.burst?.count ?? 1), u.def.weapon.kind));
}

/** Reicht das, was schon in der Luft ist, um dieses Ziel zu zerstören? Dann lohnt kein weiterer Schuss. */
export const isDoomed = (w: World, t: Entity): boolean => (w.incoming.get(t.id) ?? 0) >= t.hp;

/** Dreht den Turm auf einen Winkel zu. Schwere Türme holen Schwung und bremsen rechtzeitig ab. */
export function turnTurret(u: Unit, angle: number, rate: number, dt: number): void {
  const heavy = u.def.heavyTurret;
  if (!heavy) {
    u.turret = turnTowards(u.turret, angle, rate * dt);
    return;
  }
  const off = wrapAngle(angle - u.turret);
  const wanted = Math.sign(off) * Math.min(rate, Math.sqrt(2 * heavy.acceleration * Math.abs(off)));
  u.turretSpeed += clamp(wanted - u.turretSpeed, -heavy.acceleration * dt, heavy.acceleration * dt);
  const move = u.turretSpeed * dt;
  if (Math.abs(off) < 0.004 || (Math.abs(move) > Math.abs(off) && Math.sign(move) === Math.sign(off))) {
    u.turret = wrapAngle(angle);
    u.turretSpeed = 0;
  } else u.turret = wrapAngle(u.turret + move);
}

/** Dreht die Waffe zum Ziel. true = ausgerichtet. */
/** Mitte des Hauptturms. Bei Schiffen steht er weit vor oder hinter der Schiffsmitte. */
export function turretSpot(e: Entity): [x: number, y: number, z: number] {
  const pivot = e.kind === 'unit' ? e.def.pivot : undefined;
  if (!pivot) return [e.x, e.y, e.z];
  const { heading } = e as Unit;
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  return [e.x + cos * pivot.side + sin * pivot.forward, e.y + pivot.height, e.z - sin * pivot.side + cos * pivot.forward];
}

export function aimAt(e: Entity, target: Entity, dt: number, turnRate: number): boolean {
  const [x, , z] = turretSpot(e);
  const angle = Math.atan2(target.x - x, target.z - z);
  // Durch die eigenen Aufbauten schießt kein Schiff: Der Turm dreht bis zum Anschlag und wartet, bis es sich quer legt
  if (e.kind === 'unit' && e.def.pivot && Math.abs(wrapAngle(angle - e.heading)) > e.def.pivot.arc) {
    turnTurret(e, e.heading + Math.sign(wrapAngle(angle - e.heading)) * e.def.pivot.arc, turnRate, dt);
    return false;
  }
  const off = Math.abs(wrapAngle(angle - e.turret));
  if (e.kind === 'unit') turnTurret(e, angle, turnRate, dt);
  else e.turret = turnTowards(e.turret, angle, turnRate * dt);
  return off < ((e.kind === 'unit' && e.def.heavyTurret?.tolerance) || 0.22);
}

/** Wer flach liegt, den treffen davon weniger Splitter. */
const FROM_ABOVE: ReadonlySet<WeaponKind> = new Set(['salvo', 'ballistic', 'artillery', 'mortar', 'bomb']);

/** Setzt die Nachladezeit und rechnet den Rest des letzten Schritts an, damit die Feuerrate stimmt. */
export function reload(e: Entity, seconds: number, dt: number): void {
  e.cooldown = Math.max(e.cooldown, -dt) + seconds;
}

/** Lage eines einzelnen Geschützes, wenn nicht der Hauptturm schießt. */
export interface Barrel {
  x: number;
  y: number;
  z: number;
  angle: number;
  side: number;
  mount: number;
}

/** Welches Rohr einer Salve ist dran? Ohne Angabe wechseln sich zwei ab. */
export const tubeOf = ({ tubes, burst }: WeaponDef, burstLeft: number): number | undefined => tubes?.[((burst?.count ?? 1) - 1 - burstLeft) % tubes.length];

export function shoot(w: World, shooter: Entity, target: Entity, weapon: WeaponDef, barrel?: Barrel): void {
  const away = Math.hypot(target.x - shooter.x, target.z - shooter.z);
  // Flugabwehr füllt den Himmel schon von weitem, trifft aber erst aus der Nähe verlässlich
  const far = reachFor(weapon, target);
  // Eine feindliche Mauer im Weg fängt den Schuss ab
  target = wallBetween(w, shooter, target, weapon.kind) ?? target;
  warnOfShot(w, shooter, target, weapon);
  if (shooter.kind === 'unit') betray(w, shooter, weapon);
  // Die Salve geht dorthin, wohin sie gerichtet wurde, auch wenn das Ziel inzwischen weg ist
  const spot = weapon.kind === 'salvo' && shooter.kind === 'unit' && shooter.salvo ? shooter.salvo : target;
  const sure = weapon.sure === undefined ? undefined : weapon.sure * far;
  const outside = sure === undefined ? 0 : clamp((away - sure) / Math.max(1, weapon.range * far - sure), 0, 1);
  const jam = weapon.kind === 'sam' ? jamming(w, target) : 0;
  const wide = (outside > 0 && w.rng.next() > lerp(1, AIR_DEFENCE.edge, outside)) || (jam > 0 && w.rng.next() < jam);
  const close = sure === undefined ? 1 : 1 + AIR_DEFENCE.close * Math.max(0, 1 - away / sure);
  const damage = weapon.damage * close * (weapon.kind === 'flak' && target.kind === 'unit' && (target.flight?.alt ?? 0) > BOMBING.ceiling ? BOMBING.flakHigh : 1) * (shooter.kind === 'unit' ? RANKS.damage[shooter.rank]! : 1);
  // Größer gebaute Anlagen haben ihre Mündung entsprechend weiter draußen
  const k = shooter.kind === 'building' && !barrel ? (shooter.def.scale ?? 1) : 1;
  const [forward, height, side] = [weapon.muzzle.forward * k, weapon.muzzle.height * k, (weapon.muzzle.side ?? 0) * k];
  if (side && !barrel) shooter.side = shooter.side === 1 ? -1 : 1;
  const [tx, ty, tz] = turretSpot(shooter);
  const from = barrel ?? { x: tx, y: ty, z: tz, angle: shooter.turret, side: tubeOf(weapon, shooter.burstLeft) ?? shooter.side };
  const sideways = side * from.side;
  const sin = Math.sin(from.angle);
  const cos = Math.cos(from.angle);
  const x = from.x + sin * forward + cos * sideways;
  const z = from.z + cos * forward - sin * sideways;
  const y = from.y + height;
  w.emit({ type: 'shot', shooter, weapon: weapon.kind, x, y, z, yaw: from.angle, target, ...(barrel && { mount: barrel.mount }) });
  if (isInstant(weapon.kind) || weapon.kind === 'bomb') {
    // Flammen erfassen alles rund um das Ziel.
    if (weapon.splash) splash(w, target.x, target.z, weapon.splash, damage, weapon.kind, shooter);
    else if (fatal(w, target, weapon.kind, damage, Math.atan2(target.x - x, target.z - z))) annihilate(w, target as Unit, weapon.kind, shooter);
    else damageEntity(w, target, damage, weapon.kind, shooter);
    return;
  }
  if (weapon.kind !== 'flak' && !wide) add(w.incoming, target.id, promise(target, damage, weapon.kind));
  const spread = (weapon.spread ?? 0) * (1 + (AIR_DEFENCE.scatter - 1) * outside);
  // Flak hält vor: dorthin, wo das Flugzeug beim Eintreffen der Granate ist
  const lead = weapon.kind === 'flak' && target.kind === 'unit' ? (Math.hypot(target.x - x, target.z - z) / PROJECTILE_SPEED.flak) * target.speed : 0;
  const [aheadX, aheadZ] = lead ? [Math.sin((target as Unit).heading) * lead, Math.cos((target as Unit).heading) * lead] : [0, 0];
  w.projectiles.push({
    kind: weapon.kind as Projectile['kind'],
    x, y, z, prevX: x, prevY: y, prevZ: z, startY: y,
    target, source: shooter,
    targetX: spot.x + aheadX + w.rng.centered() * spread,
    targetY: aimHeight(target) + (weapon.kind === 'flak' ? w.rng.centered() * 4 : 0),
    targetZ: spot.z + aheadZ + w.rng.centered() * spread,
    damage, splash: weapon.splash ?? 0,
    speed: weapon.speed ?? PROJECTILE_SPEED[weapon.kind as Projectile['kind']],
    distance: Math.max(Math.hypot(target.x - x, target.z - z), 1), travelled: 0,
    pitch: 0, yaw: from.angle, tried: wide, lost: false, ...(wide && { wide }), ...(weapon.seeker !== undefined && { seeker: weapon.seeker }), ...(weapon.jams && { jams: weapon.jams }),
  });
}

export const aimHeight = (t: Entity): number => t.y + (t.kind === 'building' ? 1.8 : 1);

export function stepProjectiles(w: World, dt: number): void {
  for (let i = w.projectiles.length; i--; ) {
    const p = w.projectiles[i]!;
    p.prevX = p.x;
    p.prevY = p.y;
    p.prevZ = p.z;
    if (isHoming(p.kind) && !p.target.dead && !p.lost) {
      p.targetX = p.target.x;
      p.targetZ = p.target.z;
      p.targetY = p.target.y + 1;
      if (!p.tried && p.target.kind === 'unit' && armorOf(p.target) === 'air') counter(w, p, p.target);
      else if (!p.tried && p.target.kind === 'unit' && armorOf(p.target) === 'ship' && fendOff(w, p, p.target)) {
        w.projectiles.splice(i, 1);
        continue;
      }
    }
    if (p.wide && !p.lost && p.kind !== 'flak' && Math.hypot(p.targetX - p.x, p.targetZ - p.z) < 9) {
      // Verfehlt knapp und platzt dahinter
      p.lost = true;
      p.targetX += Math.sin(p.yaw) * 6 + (w.rng.next() < 0.5 ? -1 : 1) * Math.cos(p.yaw) * 5;
      p.targetZ += Math.cos(p.yaw) * 6 - (w.rng.next() < 0.5 ? -1 : 1) * Math.sin(p.yaw) * 5;
    }
    const dx = p.targetX - p.x;
    const dz = p.targetZ - p.z;
    const left = Math.hypot(dx, dz);
    const stepLength = p.speed * dt;
    if (left <= stepLength + 0.3) {
      w.projectiles.splice(i, 1);
      w.emit({ type: 'impact', weapon: p.kind, damage: p.damage, x: p.targetX, y: p.targetY, z: p.targetZ });
      if (p.kind === 'flak') {
        airBurst(w, p.targetX, p.targetZ, p.splash, p.damage * (p.wide ? AIR_DEFENCE.splinter : 1), p.source);
        continue;
      }
      // In der Luft gibt es keinen Flächenschaden, dort zählt nur der Treffer
      const flying = p.target.kind === 'unit' && armorOf(p.target) === 'air';
      // Auch knapp daneben kostet: Splitter treffen das Flugzeug
      if (p.lost && flying && !p.target.dead && isHoming(p.kind)) damageEntity(w, p.target, p.damage * (p.wide ? AIR_DEFENCE.splinter : AIR_DEFENCE.lured), p.kind, p.source);
      const struck = strikes(p);
      if (struck && p.jams) p.target.stun = Math.max(p.target.stun, p.jams);
      if (struck && p.kind === 'torpedo') tearOpen(w, p.target as Unit, p.source.team);
      if (struck && fatal(w, p.target, p.kind, p.damage, p.yaw)) annihilate(w, p.target as Unit, p.kind, p.source);
      if (p.splash && !flying) splash(w, p.targetX, p.targetZ, p.splash, p.damage * luck(w, p), p.kind, p.source);
      else if (strikes(p)) {
        damageEntity(w, p.target, p.damage * luck(w, p), p.kind, p.source);
      }
      continue;
    }
    p.x += (dx / left) * stepLength;
    p.z += (dz / left) * stepLength;
    p.travelled += stepLength;
    const k = clamp(p.travelled / p.distance, 0, 1);
    p.y =
      isArcing(p.kind)
        ? lerp(p.startY, 0.3, k) + Math.sin(k * Math.PI) * p.distance * 0.36
        : lerp(p.startY, p.targetY, k);
    if (p.kind === 'torpedo') {
      // Fällt ins Wasser und läuft dann knapp unter der Oberfläche. An Land ist Schluss
      p.y = lerp(p.startY, SEA_LEVEL - 0.1, sq(clamp(p.travelled / TORPEDO.dive, 0, 1)));
      if (p.travelled > TORPEDO.dive + TORPEDO.armed && !SEA_CELLS[cellAt(p.x, p.z)]) {
        w.projectiles.splice(i, 1);
        w.emit({ type: 'impact', weapon: p.kind, damage: p.damage, x: p.x, y: p.y, z: p.z });
        continue;
      }
    }
    p.pitch = -Math.atan2(p.y - p.prevY, stepLength);
    p.yaw = Math.atan2(dx, dz);
  }
}

/** Schiff wehrt sich: Nahbereichsgeschütze holen Raketen herunter, Schleppköder lenken Torpedos ab. true = erledigt. */
function fendOff(w: World, p: Projectile, t: Unit): boolean {
  const { intercept, decoy } = DAMAGE_CONTROL;
  const torpedo = p.kind === 'torpedo';
  if (Math.hypot(t.x - p.x, t.z - p.z) - t.radius > (torpedo ? decoy.distance : intercept.distance)) return false;
  p.tried = true;
  const guns = (t.def.mounts ?? []).filter((m) => m.part === 'nah').length;
  const chance = torpedo ? (t.def.hp > decoy.from ? decoy.chance : 0) : Math.min(intercept.most, guns * intercept.perGun);
  if (!chance || w.rng.next() >= chance) return false;
  add(w.incoming, t.id, -promise(t, p.damage, p.kind));
  w.emit({ type: 'intercepted', x: p.x, y: p.y, z: p.z, ship: t, weapon: p.kind });
  return true;
}

/** Torpedotreffer: Das Schiff läuft langsam voll, bis die Mannschaft das Leck dicht hat. */
function tearOpen(w: World, t: Unit, by: Team): void {
  t.leaksBy = by;
  const { most, seconds } = DAMAGE_CONTROL.leak;
  t.leaks = Math.min(most, (w.time < (t.leaksUntil ?? 0) ? t.leaks ?? 0 : 0) + 1);
  t.leaksUntil = w.time + seconds;
}

/** Volltreffer? Dann ist das Ziel sofort zerstört, egal wie viel es noch ausgehalten hätte. */
function fatal(w: World, t: Entity, kind: WeaponKind, damage: number, yaw: number): boolean {
  if (t.dead || t.kind !== 'unit' || t.sortie || t.def.armor === 'infantry') return false;
  // Große Schiffe überstehen jeden einzelnen Treffer, bis sie schwer angeschlagen sind: Dann kann die Munition hochgehen
  const { magazine } = DAMAGE_CONTROL;
  if (t.def.armor === 'ship' && t.def.hp > FATAL.small && t.hp < t.maxHp * magazine.below && damage >= magazine.from && magazine.kinds.includes(kind)) return w.rng.next() < magazine.chance;
  const share = (FATAL.kinds[kind] ?? 0) * Math.min(1, damage / FATAL.full);
  if (!share || !effectOn(kind, t)) return false;
  const { armor, hp } = t.def;
  let chance: number;
  if (armor === 'air') chance = t.def.hauler ? FATAL.transport : t.def.hp < 160 ? FATAL.drone : isBomber(t) ? FATAL.bomber : t.flight ? FATAL.jet : FATAL.helicopter;
  else if (armor === 'ship') chance = kind !== 'torpedo' ? 0 : hp <= FATAL.small ? FATAL.boat : 0;
  else {
    const from = Math.cos(yaw - t.heading);
    chance = (from > 0.5 ? FATAL.vehicle.rear : from < -0.5 ? FATAL.vehicle.front : FATAL.vehicle.side) / (hp >= FATAL.heavy ? 2 : 1);
  }
  return chance > 0 && w.rng.next() < chance * share;
}

/** Zerstört das Ziel mit einem Treffer und zeigt es an. */
function annihilate(w: World, t: Unit, kind: WeaponKind, source: DamageSource): void {
  w.emit({ type: 'critical', x: t.x, y: t.y + 1.4, z: t.z, damage: t.maxHp, team: t.team, fatal: true });
  t.hp = 0;
  destroy(w, t, source, kind);
}

/** Kritischer Treffer: Faktor auf den Schaden, meistens 1. Nur gegen Fahrzeuge, Flugzeuge und Schiffe. */
function luck(w: World, p: Projectile): number {
  const t = p.target;
  if (!CRITICAL.kinds.includes(p.kind) || t.dead || t.kind !== 'unit' || t.def.armor === 'infantry') return 1;
  const behind = Math.cos(p.yaw - t.heading) > 0.5;
  if (w.rng.next() >= CRITICAL.chance + (behind ? CRITICAL.rear : 0)) return 1;
  if (p.damage >= CRITICAL.shownFrom) w.emit({ type: 'critical', x: t.x, y: t.y + 1.4, z: t.z, damage: p.damage * CRITICAL.factor, team: t.team });
  return CRITICAL.factor;
}

/** Im Angriff mit Waffen an Bord: Er zieht durch bis zum Abwurf, erst danach weicht er aus. */
const committed = (u: Unit): boolean => u.sortie !== null || (u.flight !== null && u.flight.ammo > 0 && u.target !== null);

/** Jet dreht ab: weg vom Schützen, und wenn es passt, in Richtung der eigenen Basis. */
function escape(w: World, u: Unit, from: { x: number; z: number }): void {
  const f = u.flight;
  if (f?.phase !== 'fly' || f.flee || committed(u) || w.time < (f.calmUntil ?? 0)) return;
  const away = Math.atan2(u.x - from.x, u.z - from.z);
  const home = Math.atan2(w.homes[u.team][0] * CELL - u.x, w.homes[u.team][1] * CELL - u.z);
  const turn = Math.atan2(Math.sin(home - away), Math.cos(home - away));
  f.flee = { angle: away + clamp(turn, -0.7, 0.7), left: FLARES.fleeSeconds };
  f.calmUntil = w.time + FLARES.fleeSeconds + FLARES.fleeAgain;
  f.wing = f.split = null;
}

/** Flugzeug bemerkt eine Lenkrakete: Täuschkörper werfen oder sie ausmanövrieren. */
function counter(w: World, p: Projectile, u: Unit): void {
  if (Math.hypot(p.targetX - p.x, p.targetZ - p.z) > FLARES.distance) return;
  p.tried = true;
  const flare = u.flares > 0;
  if (flare) {
    if (u.flares === flaresOf(w, u.team)) u.flareIn = FLARES.reload;
    u.flares--;
  }
  p.lost = w.rng.next() < (flare ? FLARES.success : u.flight ? FLARES.dodge.jet : FLARES.dodge.helicopter) * (p.seeker ?? 1) * (isBomber(u) ? BOMBING.sluggish : 1);
  if (!flare && !p.lost) return;
  // Rolle nur einmal, nicht bei jeder Rakete wieder
  if (u.evade <= 0 && !committed(u) && (!u.flight || w.time >= (u.flight.calmUntil ?? 0))) u.evade = FLARES.evadeSeconds;
  u.steerSide = w.rng.next() < 0.5 ? 1 : -1;
  escape(w, u, p.source);
  if (p.lost) {
    // Die Rakete fliegt dem Täuschkörper nach oder schießt am Flugzeug vorbei.
    const back = flare ? -4 : 9;
    p.targetX = u.x + Math.sin(u.heading) * back + w.rng.centered() * 6;
    p.targetZ = u.z + Math.cos(u.heading) * back + w.rng.centered() * 6;
    p.targetY = u.y - (flare ? 3 : 0);
  }
  w.emit({ type: 'flare', unit: u, dodge: !flare });
}

const isHull = (t: Entity): boolean => t.kind === 'unit' && t.def.armor === 'ship';
/** Liegt der Einschlag am Ziel? */
const strikes = (p: Projectile): boolean => !p.lost && !p.target.dead && (isHull(p.target) ? hullGap(p.target as Unit, p.targetX, p.targetZ) : Math.hypot(p.target.x - p.targetX, p.target.z - p.targetZ) - p.target.radius) < 1.6;

/** Abstand einer Explosion vom Ziel, etwas nach innen gerechnet. Gebäude sind eckig, auch an der Ecke zählt der Weg bis zur Wand. */
function blastDistance(t: Entity, x: number, z: number): number {
  // Ein Schiff ist lang: Ein Einschlag am Bug zählt genauso wie einer in der Mitte
  if (isHull(t)) return hullGap(t as Unit, x, z);
  const inner = t.radius * 0.7;
  if (t.kind === 'building') return Math.hypot(Math.max(0, Math.abs(t.x - x) - inner), Math.max(0, Math.abs(t.z - z) - inner));
  return Math.max(0, Math.hypot(t.x - x, t.z - z) - inner);
}

/** Flächenschaden gegen alles am Boden, das nicht zur eigenen Seite gehört. */
export function splash(
  w: World, x: number, z: number, radius: number, damage: number, kind: WeaponKind, source: DamageSource,
): void {
  const hit = (t: Entity): void => {
    if (t.dead || allied(w, t.team, source.team) || armorOf(t) === 'air') return;
    const d = blastDistance(t, x, z);
    if (d < radius) damageEntity(w, t, damage * (1 - (0.6 * d) / radius), kind, source);
  };
  for (const u of w.units) hit(u);
  for (const b of w.buildings) hit(b);
  // Leere Häuser trifft es immer, besetzte nur, wenn der Gegner drin ist.
  for (const h of w.houses) {
    if (h.dead || (h.occupants.length && allied(w, h.team, source.team))) continue;
    const d = blastDistance(h, x, z);
    if (d < radius) damageEntity(w, h, damage * (1 - (0.6 * d) / radius), kind, source);
  }
}

/** Granate mit Zeitzünder: Splitter treffen jedes feindliche Flugzeug im Umkreis, je näher, desto schlimmer. Täuschkörper helfen dagegen nicht. */
export function airBurst(w: World, x: number, z: number, radius: number, damage: number, source: Entity): void {
  for (const u of w.units) {
    if (u.dead || u.y < 3 || armorOf(u) !== 'air' || allied(w, u.team, source.team)) continue;
    const d = Math.hypot(u.x - x, u.z - z);
    if (d < radius) damageEntity(w, u, damage * (1 - (0.6 * d) / radius), 'flak', source);
  }
}

/** Fahrzeuge sind vorn am stärksten gepanzert. Kanonen und Raketen richten von hinten mehr an. */
function facing(t: Entity, kind: WeaponKind, source: DamageSource): number {
  if (t.kind !== 'unit' || t.def.armor !== 'vehicle' || source.kind === 'power') return 1;
  if (kind !== 'cannon' && kind !== 'rocket' && kind !== 'tower' && kind !== 'missile') return 1;
  const c = Math.cos(Math.atan2(source.x - t.x, source.z - t.z) - t.heading);
  return c > 0.55 ? FACING.front : c < -0.55 ? FACING.rear : FACING.side;
}

/** Unter Beschuss fangen die Reparaturtrupps nur einen Teil des Schadens ab, das kostet wie sonst auch. Liefert die gesparten Lebenspunkte. */
function patchUp(w: World, b: Building, loss: number): number {
  const saved = Math.min(loss * RULES.repairUnderFire, Math.max(0, w.money[b.team]) * RULES.repairHpPerMoney);
  w.money[b.team] -= saved / RULES.repairHpPerMoney;
  return saved;
}

/** Dieses Mauerstück ist leer geschossen: Gewehre nehmen sich das nächste besetzte vor, statt weiter auf Beton zu schießen. */
function nextWatch(w: World, b: Building): void {
  const next = w.buildings.filter((o) => !o.dead && o.team === b.team && isWall(o) && o.occupants.length && Math.hypot(o.x - b.x, o.z - b.z) < WALLS.sweep)
    .sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z))[0] ?? null;
  for (const u of w.units) {
    if (u.target !== b || !u.def.weapon || !WALLS.onlyMen.includes(u.def.weapon.kind)) continue;
    u.target = next;
    if (!next && u.order === 'attack') u.order = 'idle';
  }
}

/** Treffer auf eine besetzte Mauer: Jeder Soldat oben hat sein eigenes Leben. Flächenwaffen treffen beide, alles andere einen. `true`: Die Mauer selbst hat nichts abbekommen. */
function hitWatch(w: World, b: Building, amount: number, kind: WeaponKind, source: DamageSource): boolean {
  const loss = amount * EFFECT[kind].infantry * (WALLS.battlement[kind] ?? 1);
  if (loss > 0) {
    const all = FROM_ABOVE.has(kind) || kind === 'flame';
    for (const o of all ? [...b.occupants] : [b.occupants[Math.floor(w.rng.next() * b.occupants.length)]!]) {
      o.hp -= loss;
      if (o.hp > 0) continue;
      b.occupants.splice(b.occupants.indexOf(o), 1);
      // Er fällt auf der Seite herunter, die vom Schützen abgewandt ist
      const from = 'x' in source ? source : b;
      const d = Math.hypot(b.x - from.x, b.z - from.z) || 1;
      const fallen = spawnUnit(w, o.type, b.team, b.x + ((b.x - from.x) / d) * 1.5, b.z + ((b.z - from.z) / d) * 1.5, { heading: b.turret, xp: o.xp, rank: o.rank });
      destroy(w, fallen, source, kind);
    }
    if (!b.occupants.length) nextWatch(w, b);
  }
  return WALLS.onlyMen.includes(kind);
}

export function damageEntity(w: World, t: Entity, amount: number, kind: WeaponKind, source: DamageSource): void {
  if (t.dead || (atPeace(w) && source.team !== t.team)) return;
  const before = t.hp;
  if (t.kind === 'building' && t.occupants.length && isWall(t) && hitWatch(w, t, amount, kind, source)) return;
  // Eine Mauer zwischen Schütze und Soldat fängt das meiste ab
  if (t.kind === 'unit' && t.def.armor === 'infantry' && source.kind !== 'power' && kind !== 'flame' && covered(w, t, source.x, source.z)) amount *= WALLS.cover.share;
  if (t.kind === 'unit' && t.dug && source.kind !== 'power') amount *= trenchShare(w, t, kind, source, FROM_ABOVE.has(kind));
  if (t.kind === 'unit' && t.prone !== undefined && w.time < t.prone && FROM_ABOVE.has(kind)) amount *= SALVO.prone;
  if (t.kind === 'unit' && t.marked && w.time < t.marked.until && t.marked.side === w.sides[source.team]) amount *= MARKING.bonus;
  let loss = amount * effectOn(kind, t) * (t.kind === 'building' && !t.done ? RULES.constructionDamage : 1) * facing(t, kind, source) * (t.kind === 'unit' && t.led && w.time < t.ledUntil ? t.led.armour : 1);
  if (t.kind === 'building' && t.repairing && loss < t.hp) loss -= patchUp(w, t, loss);
  t.hp -= loss;
  if (t.kind === 'unit' && t.flight?.phase === 'fly' && !t.def.hauler && t.hp > 0) {
    const from = 'x' in source ? source : null;
    // Schwer getroffen: abdrehen. Kurz vor dem Absturz geht es heim zur Reparatur.
    if (committed(t)) {
      // Zieht durch
    } else if (t.hp < t.maxHp * FLARES.homeBelow && t.flight.base) {
      if (from) escape(w, t, from);
      t.order = 'idle';
      t.target = t.guard = null;
      if (!t.flight.flee) t.flight.phase = 'home';
    } else if (t.hp < t.maxHp * FLARES.fleeBelow && before >= t.maxHp * FLARES.fleeBelow && from) escape(w, t, from);
  }
  if (t.kind === 'building' && t.done && t.hp > 0) {
    DAMAGE_STAGES.forEach((share, i) => {
      if (before > t.maxHp * share && t.hp <= t.maxHp * share) w.emit({ type: 'damaged', building: t, stage: (i + 1) as 1 | 2 });
    });
  }
  if (t.kind === 'building' && isHouse(t)) {
    if (t.hp <= 0) destroy(w, t, source, kind);
    return;
  }
  if (t.kind === 'unit') t.lastHit = w.time;
  else t.struckAt = w.time;
  if (isHuman(w, t.team) && (t.kind === 'building' || !t.def.weapon) && w.time - w.lastAlarm > RULES.alarmPause) {
    w.lastAlarm = w.time;
    if (t.kind === 'building') soundSirens(w, t.team);
    w.emit({ type: 'underAttack', target: t });
  }
  const ai = w.ai[t.team];
  if (ai && t.kind === 'building') {
    const from = source.kind === 'power' ? t : source;
    ai.alarm = { x: from.x, z: from.z, time: w.time };
  }
  if (source.kind !== 'power' && !source.dead) {
    alertGuards(w, t, source);
    callForHelp(w, t, source);
  }
  if (t.hp <= 0) destroy(w, t, source, kind);
}

/** Schaden ohne Waffe: Strahlung, Feuer, Gift. Panzerung und Blickrichtung zählen nicht. */
export function damageRaw(w: World, t: Entity, amount: number, team: Team): void {
  if (t.dead) return;
  t.hp -= amount;
  if (t.kind === 'unit') t.lastHit = w.time;
  if (t.hp <= 0) destroy(w, t, team === t.team ? null : powerSource(team), 'flame');
}

/** Wer einen Bereich sichert, merkt sich, wer ihn, einen Kameraden derselben Wache oder etwas Eigenes im Kreis beschießt. */
function alertGuards(w: World, t: Entity, source: Entity): void {
  if (t.kind === 'unit' && w.time - (t.alertedAt ?? -9) < 0.5) return;
  if (t.kind === 'unit') t.alertedAt = w.time;
  for (const u of w.units) {
    const g = u.guard;
    if (!g || u.order !== 'guard' || u.dead || u.stance === 'ruhe' || !u.def.weapon || !allied(w, u.team, t.team)) continue;
    const mate = t.kind === 'unit' && t.guard && t.guard.x === g.x && t.guard.z === g.z;
    if (u !== t && !mate && Math.hypot(t.x - g.x, t.z - g.z) > g.r) continue;
    if (!effectFrom(u, u.def.weapon.kind, source)) continue;
    // Der erste Angreifer bleibt es, bis er erledigt ist, sonst springt die Wache hin und her
    if (u.rival && !u.rival.by.dead && u.rival.by !== source && w.time < u.rival.until) continue;
    u.rival = { by: source, until: w.time + GUARD.remember };
  }
}

/** Angreifer, den die Wache noch verfolgen darf und den sie sieht. */
export function rivalOf(w: World, u: Unit): Entity | null {
  const { rival } = u;
  if (!rival) return null;
  if (rival.by.dead || w.time > rival.until) {
    u.rival = null;
    return null;
  }
  return withinWatch(w, u, rival.by, false) && !isDoomed(w, rival.by) && (!isHuman(w, u.team) || w.revealAll || isSeen(w, rival.by, u.team)) ? rival.by : null;
}

/** Darf eine Wache dieses Ziel angreifen? `keeps`: Sie bekämpft es schon und darf ihm ein Stück nach. */
export function withinWatch(w: World, u: Unit, t: Entity, keeps: boolean): boolean {
  const g = u.guard!;
  const { rim, chase, answer } = u.flight ? GUARD.jets : GUARD.ground;
  const out = Math.hypot(t.x - g.x, t.z - g.z) - g.r;
  if (out < (keeps ? chase : rim)) return true;
  return u.rival?.by === t && w.time < u.rival.until && out < answer;
}

/** Nummer des Führungsschiffs, daran erkennt sich ein Verband. Wer allein fährt, ist sein eigener. */
const fleetOf = (u: Unit): number => u.escort?.ship ?? u.id;

/** Getroffene Einheiten wehren sich, und die ganze Gruppe kämpft mit: Nachbarn, der eigene Trupp und alle aus derselben Formation. */
function callForHelp(w: World, t: Entity, source: Entity): void {
  // Wer schießt, verrät sich: Auch aus dem Nebel heraus ist der Schütze kurz zu sehen
  if (source.kind === 'unit') source.spotted = w.time + ALERT.spottedFor;
  // Bei Dauerfeuer reicht es, ab und zu zu rufen.
  if (t.kind === 'unit' && w.time - t.calledAt < 0.8) return;
  if (t.kind === 'unit') t.calledAt = w.time;
  for (const u of w.units) {
    // Wer schon zu Hilfe eilt, bleibt dran, solange geschossen wird
    if (u.target && w.time < u.helpUntil && u.def.armor === 'ship' && allied(w, u.team, t.team)) u.helpUntil = w.time + ALERT.helpFor;
    if (!allied(w, u.team, t.team) || u.dead || u.target || u.flight || u.stance !== 'frei' || !u.def.weapon) continue;
    // Wer nur fahren soll, fährt weiter. Wartende und kämpfend Vorrückende greifen ein
    // Geleitschiffe greifen auch mitten in der Fahrt ein und kehren danach auf ihren Platz zurück
    const sails = t.kind === 'unit' && t.def.armor === 'ship' && u.def.armor === 'ship';
    const fleet = sails && t.kind === 'unit' && u.team === t.team && fleetOf(u) === fleetOf(t);
    if (u.order !== 'idle' && u.order !== 'attackMove' && !(fleet && (u.escort || (u.leads && !u.def.squadron)) && u.order === 'move')) continue;
    const away = Math.hypot(u.x - t.x, u.z - t.z);
    const mate = t.kind === 'unit' && u.team === t.team && ((u.squad !== 0 && u.squad === t.squad) || (u.formation !== '' && t.formation !== ''));
    if (u !== t && away > (fleet ? ALERT.ships.fleet : sails ? ALERT.ships.near : mate ? ALERT.helpMates : ALERT.help)) continue;
    u.helpUntil = w.time + ALERT.helpFor;
    if (effectFrom(u, u.def.weapon.kind, source)) u.target = source;
    // Kann er den Angreifer nicht treffen, sucht er sich sofort ein anderes Ziel in der Nähe
    else u.scanIn = 0;
  }
}

/** Entfernt ein Objekt aus dem Spiel. Ohne Verursacher zählt es nicht als Abschuss. */
export function destroy(w: World, t: Entity, source: DamageSource | null, weapon: WeaponKind | null = null): void {
  t.dead = true;
  if (t.kind === 'building' && isHouse(t)) {
    w.emit({ type: 'killed', entity: t, weapon, fromX: t.x, fromZ: t.z });
    freeCells(w, t);
    evacuate(w, t, GARRISON.survivors);
    return;
  }
  if (source) {
    w.kills[source.team]++;
    w.losses[t.team]++;
    earnCareer(w, source.team, t.def.cost);
    if (w.mission && source.team === 0 && t.kind === 'unit' && t.def.armor === 'ship') w.mission.sunk = (w.mission.sunk ?? 0) + 1;
    if (isEvent(w, 'kopfgeld')) earn(w, source.team, t.def.cost * EVENT_RULES.bounty);
    if (source.kind === 'unit' && !source.dead) earnXp(w, source, t.def.cost);
  }
  // Aus einem getroffenen Transportflugzeug springen noch ein paar ab
  if (t.kind === 'unit' && t.def.hauler && t.y > 7) bailOut(w, t);
  // Die Mauer wird unter ihnen weggesprengt: Ein Teil überlebt den Sturz nicht
  if (t.kind === 'building' && isWall(t) && t.occupants.length && source && weapon) throwOff(w, t, source, weapon);
  // Wer im Bunker oder Fahrzeug saß, kommt angeschlagen heraus. In der Luft überlebt niemand.
  if (t.occupants.length) {
    if (t.kind === 'unit' && (t.y > 3 || t.def.armor === 'ship')) t.occupants = [];
    else evacuate(w, t, TRANSPORT.survivors);
  }
  const from = source && source.kind !== 'power' ? source : t;
  const wounded = t.kind === 'unit' && source !== null && (weapon === 'mg' || weapon === 'sniper' || weapon === 'gatling') && isWounded(w, t);
  w.emit({ type: 'killed', entity: t, weapon, fromX: from.x, fromZ: from.z, ...(wounded && { wounded }) });
  if (t.kind === 'building') {
    // Mit dem Flughafen gehen auch die Jets auf dem Platz verloren.
    if (t.type === 'flugfeld' || t.def.hub) for (const u of w.units) if (!u.dead && u.flight?.base === t.id && isGrounded(u)) destroy(w, u, source, weapon);
    // Fällt ein Flügel, bricht das ganze Tor zusammen
    if (t.inmates) breakOut(w, t);
    if (t.gate) for (const b of wholeGate(w, t)) if (b !== t && !b.dead) destroy(w, b, null, weapon);
    freeCells(w, t);
  }
  else {
    // Mit dem Träger gehen auch die Jets an Deck unter.
    if (t.def.squadron) for (const u of w.units) if (!u.dead && u.flight?.base === t.id && u.flight.phase === 'parked') destroy(w, u, source, weapon);
    if (t.def.oneWay) detonate(w, t, source !== null);
    else leaveWreck(w, t);
  }
}

/** Soldaten auf einer gesprengten Mauer: Etwa jeder zweite stirbt, die anderen kommen angeschlagen unten an. */
function throwOff(w: World, b: Building, source: DamageSource, weapon: WeaponKind): void {
  const from = 'x' in source ? source : b;
  const d = Math.hypot(b.x - from.x, b.z - from.z) || 1;
  b.occupants = b.occupants.filter((o) => {
    if (w.rng.next() >= WALLS.thrown) return true;
    const man = spawnUnit(w, o.type, b.team, b.x + ((b.x - from.x) / d) * 1.2, b.z + ((b.z - from.z) / d) * 1.2, { heading: b.turret, xp: o.xp, rank: o.rank });
    destroy(w, man, source, weapon);
    return false;
  });
}

/** Wer nah an der Rampe sitzt, kommt noch hinaus und schwebt angeschlagen zu Boden. */
function bailOut(w: World, u: Unit): void {
  const lucky = u.occupants.filter((o, i) => UNITS[o.type].armor === 'infantry' && i % CRASH.escapes === 0);
  lucky.forEach((o, i) => {
    const back = 3 + i * 2.4;
    const [x, z] = [u.x - Math.sin(u.heading) * back + w.rng.centered() * 5, u.z - Math.cos(u.heading) * back + w.rng.centered() * 5];
    if (x < 4 || z < 4 || x > WORLD - 4 || z > WORLD - 4) return;
    const cell = freeCellNear(w, cellAt(x, z));
    if (!isBlocked(w, cell)) leave(w, u, o, cellX(cell), cellZ(cell), TRANSPORT.survivors, { fall: Math.max(6, u.y - 2), heading: u.heading });
  });
  u.occupants = [];
}

/** Unbemannte Sprengladung geht hoch. `shot`: vorher abgeschossen, dann wirkt sie schwächer oder gar nicht. */
function detonate(w: World, u: Unit, shot: boolean): void {
  const { damage, splash: radius, shot: share } = u.def.oneWay!;
  const force = damage * (shot ? share : 1);
  w.emit({ type: 'impact', weapon: 'ballistic', damage: Math.max(force, 60), x: u.x, y: u.y + 0.6, z: u.z });
  if (force > 0) splash(w, u.x, u.z, radius, force, 'ballistic', u);
}

/** Ein Flugzeug stürzt sich auf sein Ziel. */
export function ram(w: World, u: Unit, damage: number, radius: number): void {
  w.emit({ type: 'impact', weapon: 'ballistic', damage, x: u.x, y: u.y + 0.6, z: u.z });
  splash(w, u.x, u.z, radius, damage, 'ballistic', u);
  destroy(w, u, null);
}

/** Fahrzeuge hinterlassen ein Wrack. Über Gebäuden abgeschossene Hubschrauber zerbersten in der Luft. */
function leaveWreck(w: World, u: Unit): void {
  if (u.def.armor === 'infantry') return;
  if (u.def.crew && u.flight?.phase === 'parked') return;
  if (u.flight && !isGrounded(u)) {
    // Stürzt in Flugrichtung ab, große Flugzeuge gleiten weit und schlagen dann auf
    const big = u.def.hauler || u.sortie?.type === 'transport' ? 'frachter' : u.sortie?.type === 'bomber' ? 'bomber' : undefined;
    const far = Math.max(8, u.speed * (big ? CRASH.giant : CRASH.jet) * CRASH.glide);
    const [x, z] = [clamp(u.x + Math.sin(u.heading) * far, 5, WORLD - 5), clamp(u.z + Math.cos(u.heading) * far, 5, WORLD - 5)];
    w.wrecks.push({ id: w.nextId++, type: big === 'frachter' ? 'frachter' : u.type, team: u.team, x, z, heading: u.heading, turretAngle: 0, age: 0, turret: null, crash: { x: u.x, y: u.y, z: u.z }, ...(big && { big }) });
    if (!big && !u.def.crew) ejectPilot(w, u, w.nextId - 1, { x, z });
    return;
  }
  if (w.occupied[cellAt(u.x, u.z)]) return;
  let turret: Wreck['turret'] = null;
  if (u.def.heavyTurret && w.rng.next() < WRECKS.turretFlies) {
    const angle = w.rng.next() * Math.PI * 2;
    const [near, far] = WRECKS.turretReach;
    const reach = near + w.rng.next() * (far - near);
    const [x, z] = [u.x + Math.sin(angle) * reach, u.z + Math.cos(angle) * reach];
    if (!w.occupied[cellAt(x, z)]) turret = { x, z, upsideDown: w.rng.next() < 0.35 };
  }
  w.wrecks.push({
    id: w.nextId++, type: u.type, team: u.team, x: u.x, z: u.z, heading: u.heading, turretAngle: u.turret - u.heading, age: 0, turret,
  });
  if (u.def.heavyTurret && !turret) bailCrew(w, u);
}

function freeCells(w: World, b: Building): void {
  for (const c of footprint(b)) w.occupied[c] = 0;
  // Fallen viele Mauerstücke auf einmal, wird das Wegenetz nur einmal neu berechnet, siehe `step`
  if (!isWall(b)) buildingsChanged(w);
}

function earnXp(w: World, u: Unit, value: number): void {
  u.xp += value;
  let rank = 0;
  for (const factor of RANKS.thresholds) if (u.xp >= u.def.cost * factor) rank++;
  if (rank <= u.rank) return;
  u.rank = rank;
  u.hp = Math.min(u.maxHp, u.hp + u.maxHp * RANKS.healOnPromotion);
  w.emit({ type: 'promoted', unit: u });
}

export const powerSource = (team: Team): DamageSource => ({ kind: 'power', team });
