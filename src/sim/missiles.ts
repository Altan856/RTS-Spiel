/** Raketen mit echter Flugbahn: Start, Bogen, Einschlag, und die Abwehr, die ihnen entgegenfliegt. */
import { clamp, lerp, sq, wrapAngle } from '../core/math';
import { BOMBING } from '../data/bombing';
import { CATCHER, INTERCEPT, type MissileKind, MISSILES, MAGAZINES, RAMP, type ShieldDef, SHIELDS, STOPPABLE } from '../data/missiles';
import { RULES } from '../data/rules';
import { CELL, heightAt, WORLD } from '../map/terrain';
import type { Bomb, Building, Entity, Interceptor, Team, Threat, Unit, World } from './types';
import { findTarget, shoot } from './combat';
import { allied, atPeace, lowPower, startHeading, watchStrike } from './world';

/* ---------- Flug ---------- */

const { min, max, PI } = Math;

export function flightSeconds(kind: MissileKind, distance: number): number {
  const { speed, seconds } = MISSILES[kind];
  return clamp(distance / speed, seconds[0], seconds[1]);
}

/** Ort eines Flugkörpers `t` Sekunden vor dem Einschlag. Er steigt steil auf, zieht einen Bogen und stürzt steil hinab. */
export function missileAt(b: Bomb, t: number): [x: number, y: number, z: number] {
  const p = b.path!;
  const k = clamp(1 - t / p.seconds, 0, 1);
  const ground = heightAt(b.x, b.z);
  if (b.kind === 'drohne') {
    // Drohnen fliegen flach in lockerem Schwarm und stürzen sich am Ende auf das Ziel
    const rise = min(1, k * 5);
    const dive = max(0, (k - 0.82) / 0.18);
    const side = Math.sin(k * PI) * p.aside;
    const [dx, dz] = [b.x - p.x, b.z - p.z];
    const far = Math.sqrt(dx * dx + dz * dz) || 1;
    return [p.x + dx * k - (dz / far) * side, lerp(p.y, p.high, rise * rise * (3 - 2 * rise)) * (1 - dive * dive) + ground * dive * dive, p.z + dz * k + (dx / far) * side];
  }
  // Erst senkrecht hoch, dann schnell über Land, am Ende steil auf das Ziel hinab
  const rest = 1 - k * k * (3 - 2 * k);
  const s = 1 - rest * Math.sqrt(rest);
  return [lerp(p.x, b.x, s), lerp(p.y, ground, k) + 4 * p.high * k * (1 - k), lerp(p.z, b.z, s)];
}

/** Von hier starten die Raketen einer Seite: Waffenzentrale oder Startrampe, sonst aus dem Hinterland jenseits der Karte. */
export function launchSite(w: World, team: Team): { x: number; y: number; z: number } {
  const b = w.buildings.find((o) => o.team === team && o.type === 'waffe' && o.done && !o.dead) ?? w.buildings.find((o) => o.team === team && o.type === 'rampe' && o.done && !o.dead);
  if (b) return { x: b.x, y: b.y + 3, z: b.z };
  const [hx, hz] = [w.homes[team][0] * CELL, w.homes[team][1] * CELL];
  const [dx, dz] = [hx - WORLD / 2, hz - WORLD / 2];
  const far = max(1, Math.sqrt(dx * dx + dz * dz));
  return { x: hx + (dx / far) * 60, y: 4, z: hz + (dz / far) * 60 };
}

/** Setzt einen Flugkörper auf seine Bahn. Er schlägt frühestens nach `t` Sekunden ein, bei weitem Weg später. */
export function launchMissile(w: World, bomb: Omit<Bomb, 'path'> & { kind: MissileKind }, from = launchSite(w, bomb.team)): Bomb {
  const distance = Math.sqrt(sq(bomb.x - from.x) + sq(bomb.z - from.z));
  const seconds = flightSeconds(bomb.kind, distance);
  const { climb } = MISSILES[bomb.kind];
  const flying: Bomb = {
    ...bomb, t: max(bomb.t, seconds),
    path: { x: from.x + w.rng.centered() * 3, y: from.y, z: from.z + w.rng.centered() * 3, seconds, high: min(climb.most, climb.base + distance * climb.each), aside: w.rng.centered() * 26 },
  };
  w.bombs.push(flying);
  return flying;
}

/* ---------- Startrampe ---------- */

export const loadedRamps = (w: World, team: Team): Building[] => w.buildings.filter((b) => b.team === team && b.type === 'rampe' && b.done && !b.dead && b.stun <= 0 && b.charge >= 1);

/** Die Rampe mit dem größten Vorrat schießt. */
export function fireRamp(w: World, team: Team, x: number, z: number): string {
  if (!w.buildings.some((b) => b.team === team && b.type === 'rampe' && b.done && !b.dead)) return 'Dafür brauchst du eine Startrampe';
  const ready = loadedRamps(w, team).sort((a, b) => b.charge - a.charge);
  const b = ready.find((o) => o.cooldown <= 0);
  if (!b) return ready.length ? 'Die nächste Rakete wird gerade ausgerichtet' : 'Die nächste Rakete ist noch nicht fertig';
  b.charge -= 1;
  b.cooldown = RAMP.interval;
  const target = { x: clamp(x, 1, WORLD - 1), z: clamp(z, 1, WORLD - 1) };
  const m = launchMissile(w, { team, kind: 'marsch', ...target, t: 0, damage: RAMP.damage, radius: RAMP.splash }, { x: b.x, y: b.y + RAMP.height, z: b.z });
  watchStrike(w, team, target.x, target.z, RAMP.splash, m.t);
  w.emit({ type: 'missileLaunch', team, x: b.x, y: b.y + RAMP.height, z: b.z, kind: 'marsch', to: target, seconds: m.t });
  return '';
}

/* ---------- Abwehr ---------- */

const teamOf = (t: Threat): Team => (isBomb(t) ? t.team : t.source.team);
const isBomb = (t: Threat): t is Bomb => !('travelled' in t);

/** Ort einer fallenden Bombe `t` Sekunden vor dem Einschlag: Sie nimmt den Schwung des Flugzeugs mit und fällt immer schneller. */
export function bombAt(b: Bomb, t: number): [x: number, y: number, z: number] {
  const d = b.drop!;
  const k = clamp(1 - t / d.seconds, 0, 1);
  const ground = heightAt(b.x, b.z);
  return [lerp(d.x, b.x, k), lerp(b.from ?? 0, ground, k * k), lerp(d.z, b.z, k)];
}
export const isGone = (t: Threat): boolean => t.shotDown === true;

/** Sekunden bis zum Einschlag. */
const secondsLeft = (t: Threat): number => (isBomb(t) ? t.t : (t.distance - t.travelled) / t.speed);
const impactOf = (t: Threat): [number, number] => (isBomb(t) ? [t.x, t.z] : [t.targetX, t.targetZ]);

/** Wo ist die Bedrohung `left` Sekunden vor dem Einschlag? */
export function threatAt(t: Threat, left: number): [number, number, number] {
  if (isBomb(t)) return t.drop ? bombAt(t, left) : missileAt(t, left);
  const k = clamp(1 - (left * t.speed) / t.distance, 0, 1);
  const gone = clamp(t.travelled / t.distance, 0, 1);
  const s = gone >= 1 ? 1 : (k - gone) / (1 - gone);
  if (isFlat(t)) return [lerp(t.x, t.targetX, s), lerp(t.startY, t.targetY, k), lerp(t.z, t.targetZ, s)];
  return [lerp(t.x, t.targetX, s), lerp(t.startY, 0.3, k) + Math.sin(k * PI) * t.distance * 0.36, lerp(t.z, t.targetZ, s)];
}

interface Traits { toughness: number; heavy?: true; agile?: number; flat?: number; size?: number }
const traitsOf = (t: Threat): Traits => (!isBomb(t) ? STOPPABLE[t.kind]! : t.drop ? BOMBING.bomb : MISSILES[t.kind as MissileKind]);
const toughnessOf = (t: Threat): number => traitsOf(t).toughness;
const isHeavy = (t: Threat): boolean => traitsOf(t).heavy === true;
/** Anteil der Trefferchance, der übrig bleibt: Hyperschall weicht aus, Bomben sind klein, flache Raketen lassen kaum Vorwarnzeit. */
const easeOf = (t: Threat): number => (traitsOf(t).agile ?? 1) * (traitsOf(t).flat ?? 1);
const isDrop = (t: Threat): boolean => isBomb(t) && t.drop !== undefined;
/** Flache Raketen und Bomben sind schnell da, die Abwehr muss sofort reagieren. */
const isQuick = (t: Threat): boolean => isDrop(t) || traitsOf(t).flat !== undefined;
const isFlat = (t: Threat): boolean => traitsOf(t).flat !== undefined;
const sizeOf = (t: Threat): number => (isBomb(t) ? traitsOf(t).size! : t.kind === 'ballistic' ? 3 : 1);

/** Alles, was gerade in der Luft und abfangbar ist, das Dringendste zuerst. */
function threats(w: World): Threat[] {
  const list: Threat[] = [];
  for (const b of w.bombs) if ((b.path || b.drop) && !b.shotDown && b.t <= (b.drop ? BOMBING.from : INTERCEPT.from) + 2.5) list.push(b);
  for (const p of w.projectiles) if (STOPPABLE[p.kind] && !p.shotDown && !p.lost && p.distance > INTERCEPT.shortest && !(p.target.kind === 'unit' && p.target.def.armor === 'air')) list.push(p);
  // Schwere zuerst, dann das, was am schnellsten einschlägt
  return list.sort((a, b) => Number(isHeavy(b)) - Number(isHeavy(a)) || secondsLeft(a) - secondsLeft(b));
}

/** Träfe sie etwas dieser Seite? Fällt sie ins Leere, spart sich die Abwehr den Schuss, genau wie in echt. */
function menaces(w: World, t: Threat, team: Team): boolean {
  t.menace ??= {};
  const known = t.menace[team];
  if (known !== undefined) return known;
  const [x, z] = impactOf(t);
  const reach = (isBomb(t) ? t.radius : t.splash) + 3;
  const hit = (e: Entity): boolean => !e.dead && allied(w, e.team, team) && Math.abs(e.x - x) < reach + e.radius && Math.abs(e.z - z) < reach + e.radius;
  return (t.menace[team] = w.buildings.some(hit) || w.units.some((u) => u.def.armor !== 'air' && hit(u)));
}

/** Schickt eine Abfangrakete los, wenn sie rechtzeitig ankommt. */
function engage(w: World, from: Entity, def: ShieldDef, t: Threat): boolean {
  const left = secondsLeft(t);
  const start: [number, number, number] = [from.x, from.y + def.height, from.z];
  // Treffpunkt: so früh wie möglich, aber dort, wo die Rakete dann wirklich ist
  const until = isQuick(t) ? INTERCEPT.until * 0.4 : INTERCEPT.until;
  const earliest = isDrop(t) ? BOMBING.from : INTERCEPT.from;
  let meet = min(left - (isQuick(t) ? 0.2 : 0.5), earliest);
  let point = threatAt(t, max(meet, until));
  let seconds = 0;
  for (let i = 0; i < 4; i++) {
    const way = Math.sqrt(sq(point[0] - start[0]) + sq(point[1] - start[1]) + sq(point[2] - start[2]));
    seconds = max(isQuick(t) ? 0.25 : 0.45, (way * 1.12) / def.speed);
    meet = min(left - seconds, earliest);
    if (meet < until) return false;
    point = threatAt(t, meet);
  }
  const lowest = isDrop(t) ? BOMBING.lowest : INTERCEPT.lowestFlat;
  if (point[1] < (isQuick(t) ? heightAt(point[0], point[2]) + lowest : INTERCEPT.lowest)) return false;
  const chance = (isHeavy(t) ? def.heavy : def.light) * easeOf(t);
  const hit = w.rng.next() < chance;
  // Alle fliegen zum selben Augenblick, deshalb startet die Uhr mit der vollen Restzeit bis zum Treffen
  const miss = hit ? 0 : 2.6;
  const shot: Interceptor = {
    team: from.team, x: start[0], y: start[1], z: start[2],
    toX: point[0] + w.rng.centered() * miss, toY: point[1] + miss * 0.7, toZ: point[2] + w.rng.centered() * miss,
    t: left - meet, seconds: left - meet, threat: t, power: hit ? def.power : 0, pledge: isDrop(t) ? 1 / BOMBING.perBomb : chance >= 0.5 ? def.power : def.power * 0.5, size: def.size, lean: w.rng.centered(),
  };
  t.pledged = (t.pledged ?? 0) + shot.pledge;
  w.interceptors.push(shot);
  w.emit({ type: 'interceptorLaunch', x: start[0], y: start[1], z: start[2], size: def.size });
  return true;
}

/** Ort einer Abfangrakete: Sie schießt senkrecht hoch und schwenkt dann in einer Kurve auf den Treffpunkt ein. */
export function interceptorAt(i: Interceptor, t: number): [number, number, number] {
  const k = clamp(1 - t / i.seconds, 0, 1);
  const e = k * (0.6 + 0.4 * k);
  const u = 1 - e;
  const midY = lerp(i.y, i.toY, INTERCEPT.boost) + 3;
  const [midX, midZ] = [i.x + (i.toX - i.x) * 0.06 + i.lean * 3, i.z + (i.toZ - i.z) * 0.06 - i.lean * 3];
  return [u * u * i.x + 2 * u * e * midX + e * e * i.toX, u * u * i.y + 2 * u * e * midY + e * e * i.toY, u * u * i.z + 2 * u * e * midZ + e * e * i.toZ];
}

const working = (w: World, b: Building): boolean => b.done && !b.dead && b.stun <= 0 && !lowPower(w, b.team);
const inPosition = (u: Unit): boolean => u.type === 'kuppel' && !u.dead && u.stun <= 0 && u.speed < 0.2;

/** Ein Bomber, der noch etwas abzuwerfen hat. */
export const carriesBombs = (e: Entity): boolean => e.kind === 'unit' && e.flight !== null && e.flight.alt > 3 && (e.sortie ? e.sortie.drops.slice(e.sortie.next).some((d) => 'bomb' in d) : e.def.weapon?.kind === 'bomb' && e.flight.ammo > 0);

/** Füllt die Magazine und lässt die Abwehr arbeiten. */
export function stepMissiles(w: World, dt: number): void {
  for (const b of w.buildings) {
    const magazine = MAGAZINES[b.type];
    // Angriffsraketen entstehen erst nach der Friedenszeit
    if (magazine && b.charge < magazine.stock && working(w, b) && !(b.type === 'rampe' && atPeace(w))) {
      const before = b.charge;
      b.charge = min(magazine.stock, b.charge + dt / magazine.every);
      if (b.type === 'rampe' && Math.floor(b.charge) > Math.floor(before)) w.emit({ type: 'missileReady', team: b.team, stock: Math.floor(b.charge) });
    }
  }
  for (const i of w.interceptors) {
    i.t -= dt;
    if (i.t > 0) continue;
    const t = i.threat;
    if (isGone(t)) continue;
    if (!i.power) {
      t.pledged = max(0, (t.pledged ?? 0) - i.pledge);
      w.emit({ type: 'interceptorMiss', x: i.toX, y: i.toY, z: i.toZ });
      continue;
    }
    t.hits = (t.hits ?? 0) + i.power;
    const down = t.hits >= toughnessOf(t);
    if (down) t.shotDown = true;
    w.emit({ type: 'missileDown', team: i.team, x: i.toX, y: i.toY, z: i.toZ, kind: t.kind, down, size: sizeOf(t) });
  }
  if (w.interceptors.some((i) => i.t <= 0)) w.interceptors = w.interceptors.filter((i) => i.t > 0);

  const incoming = threats(w);
  if (incoming.length) fireAtFalling(w, incoming);
  for (const u of w.units) {
    if (u.type !== 'schirm' || u.dead || u.stun > 0) continue;
    u.shield = min(CATCHER.stock, (u.shield ?? CATCHER.stock) + dt / CATCHER.every);
    u.shieldIn = max(0, (u.shieldIn ?? 0) - dt);
    if (u.shield >= 1 && u.shieldIn <= 0) catchOne(w, u, incoming);
  }
  const batteries = w.buildings.filter((b) => b.type === 'abfang' && working(w, b));
  const cars = w.units.filter(inPosition);
  if (!batteries.length && !cars.length) return;
  for (const b of batteries) defendSky(w, b, SHIELDS.abfang, incoming, dt);
  for (const u of cars) {
    const def = SHIELDS.kuppel;
    u.shield = min(def.stock, (u.shield ?? def.stock) + dt / def.every);
    u.shieldIn = max(0, (u.shieldIn ?? 0) - dt);
    if (u.shield < 1 || u.shieldIn > 0) continue;
    if (!pickThreats(w, u, def, incoming).some((t) => (isHeavy(t) || u.shield! >= 1 + INTERCEPT.reserve) && engage(w, u, def, t))) continue;
    u.shield -= 1;
    u.shieldIn = def.interval;
  }
}

/** Was diese Stellung angeht und noch nicht genug Abfangraketen bekommen hat, das Dringendste zuerst. */
function pickThreats(w: World, e: Entity, def: ShieldDef, incoming: Threat[]): Threat[] {
  const list = incoming.filter((t) => {
    if (isGone(t) || (isHeavy(t) ? def.heavy : def.light) <= 0 || allied(w, teamOf(t), e.team)) return false;
    if ((t.pledged ?? 0) >= toughnessOf(t) + (toughnessOf(t) > 1 ? INTERCEPT.spare : 0)) return false;
    const [x, z] = impactOf(t);
    return sq(x - e.x) + sq(z - e.z) < sq(def.covers) && menaces(w, t, e.team);
  });
  // Bei einem Teppich bekommt erst jede Bombe eine Abfangrakete, dann die zweite
  return list.some(isDrop) ? list.sort((a, b) => (isDrop(a) ? a.pledged ?? 0 : 0) - (isDrop(b) ? b.pledged ?? 0 : 0)) : list;
}

/** Schnellfeuer und Flak schießen auf alles Leichte, das im hohen Bogen oder im freien Fall herunterkommt. */
function fireAtFalling(w: World, incoming: Threat[]): void {
  const { chance, every, reach, height, from } = BOMBING.guns;
  const falling = incoming.filter((t) => isBomb(t) && !isHeavy(t) && t.t < from && t.t > 0.12);
  if (!falling.length) return;
  const fire = (e: Entity, skill: number): void => {
    if (e.dead || e.stun > 0 || (e.skyAt ?? 0) > w.time) return;
    for (const t of falling) {
      if (isGone(t) || allied(w, teamOf(t), e.team)) continue;
      const [x, y, z] = threatAt(t, secondsLeft(t));
      if (y - e.y > height || sq(x - e.x) + sq(z - e.z) > sq(reach)) continue;
      e.skyAt = w.time + every * (0.8 + w.rng.next() * 0.4);
      const hit = w.rng.next() < skill;
      w.emit({ type: 'skyFire', x: e.x, y: e.y + (e.kind === 'building' ? 3 : 2.3), z: e.z, to: { x, y, z }, hit });
      if (!hit) return;
      t.hits = (t.hits ?? 0) + 1;
      if (t.hits >= toughnessOf(t)) t.shotDown = true;
      w.emit({ type: 'missileDown', team: e.team, x, y, z, kind: t.kind, down: t.shotDown === true, size: sizeOf(t) });
      return;
    }
  };
  for (const b of w.buildings) {
    if (!b.done || !(b.def.weapon || b.def.guns) || lowPower(w, b.team)) continue;
    const skill = Math.max(chance[b.def.weapon?.kind ?? 'mg'] ?? 0, ...(b.def.guns ?? []).map((g) => chance[g.weapon.kind] ?? 0));
    if (skill) fire(b, skill);
  }
  for (const u of w.units) {
    if (u.flight || u.houseId || !u.def.weapon) continue;
    const skill = Math.max(chance[u.def.weapon.kind] ?? 0, ...(u.def.mounts ?? []).map((m) => chance[m.weapon.kind] ?? 0));
    if (skill) fire(u, skill);
  }
}

/** Abfangpanzer: ein Feuerstoß auf die Rakete, die als Nächstes einschlägt. */
function catchOne(w: World, u: Unit, incoming: Threat[]): void {
  const { reach, interval, skill, from, until } = CATCHER;
  for (const t of incoming) {
    const left = secondsLeft(t);
    if (isGone(t) || isHeavy(t) || left > from || left < until || allied(w, teamOf(t), u.team)) continue;
    const [ix, iz] = impactOf(t);
    if (sq(ix - u.x) + sq(iz - u.z) > sq(reach) || !menaces(w, t, u.team)) continue;
    const [x, y, z] = threatAt(t, left);
    u.shield! -= 1;
    u.shieldIn = interval;
    u.turret = Math.atan2(x - u.x, z - u.z);
    const hit = w.rng.next() < skill * easeOf(t);
    w.emit({ type: 'skyFire', x: u.x + Math.sin(u.turret) * 1.4, y: u.y + 3.2, z: u.z + Math.cos(u.turret) * 1.4, to: { x, y, z }, hit });
    if (!hit) return;
    t.hits = (t.hits ?? 0) + 1;
    if (t.hits >= (sizeOf(t) >= 3 ? Math.max(CATCHER.tough, toughnessOf(t)) : toughnessOf(t))) t.shotDown = true;
    w.emit({ type: 'missileDown', team: u.team, x, y, z, kind: t.kind, down: t.shotDown === true, size: sizeOf(t) });
    return;
  }
}

/** Werfer schwenkt der Gefahr entgegen und feuert in schneller Folge. Ohne Gefahr sucht er langsam den Himmel ab. */
function defendSky(w: World, b: Building, def: ShieldDef, incoming: Threat[], dt: number): void {
  const list = pickThreats(w, b, def, incoming);
  const t = list[0];
  const { angle, speed, turnRate } = RULES.towerSweep;
  let wanted = startHeading(w, b.team) + Math.sin(w.time * speed + b.id) * angle;
  if (t) {
    const [x, , z] = threatAt(t, max(INTERCEPT.until, secondsLeft(t) - 1));
    wanted = Math.atan2(x - b.x, z - b.z);
  }
  const off = wrapAngle(wanted - b.turret);
  const step = (t ? RULES.towerTurnRate * 1.6 : turnRate) * dt;
  b.turret = wrapAngle(b.turret + clamp(off, -step, step));
  if (!t && (b.skyAt ?? 0) <= w.time && b.charge >= BOMBING.hunter.keep) {
    // Nichts fällt: dann auf den Bomber selbst, bevor er abwirft
    const { weapon } = BOMBING.hunter;
    const bomber = findTarget(w, b, weapon, weapon.range, carriesBombs);
    b.skyAt = w.time + (bomber ? weapon.cooldown : 0.3);
    if (bomber) {
      b.turret = Math.atan2(bomber.x - b.x, bomber.z - b.z);
      shoot(w, b, bomber, weapon);
      b.charge -= 1;
      return;
    }
  }
  if (!t || b.charge < 1 || b.cooldown > 0) return;
  // Kommt sie bei der dringendsten zu spät, nimmt sie die nächste
  const taken = list.find((o) => engage(w, b, def, o));
  if (!taken) return;
  b.charge -= 1;
  b.cooldown = def.interval / (isDrop(taken) ? BOMBING.haste : 1);
  b.side = b.side === 1 ? -1 : 1;
}

/** Trifft etwas Abgeschossenes nicht mehr: vor dem Einschlag aussortieren. */
export function clearShotDown(w: World): void {
  if (w.bombs.some(isGone)) w.bombs = w.bombs.filter((b) => !b.shotDown);
  if (w.projectiles.some(isGone)) w.projectiles = w.projectiles.filter((p) => !p.shotDown);
}
