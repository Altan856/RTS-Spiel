/**
 * Rettung abgesprungener Piloten: Ein Transporthubschrauber zieht sie am Seil hoch, auch aus dem Wasser, und bringt sie zum Flughafen oder Träger.
 * Dort steigen sie aus, gehen zu einem Flugzeug und geben ihm mit ihrer Erfahrung einen Rang. Freie Hubschrauber fliegen von selbst los,
 * wenn beim Piloten keine feindliche Flugabwehr steht.
 */
import { CAPTIVES, MEDIC } from '../data/captives';
import { RANKS } from '../data/rules';
import { EFFECT } from '../data/weapons';
import { earn } from './income';
import { setGoal } from './orders';
import type { Building, Captive, Entity, Team, Unit, World } from './types';
import { freeSpot } from './collision';
import { allied, spawnUnit } from './world';

const R = CAPTIVES.rescue;
export const canRescue = (u: Unit): boolean => u.type === 'lastenheli' && !u.dead;
const far = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);
const waiting = (w: World, c: Captive, team: Team): boolean => (c.kind === 'pilot' || (c.kind === 'verwundet' && c.stable !== undefined)) && allied(w, c.team, team) && c.jail === null && !c.gone && c.to === undefined && w.time >= c.lands;

/** Steht beim Piloten feindliche Flugabwehr, die den Hubschrauber erreicht? */
function guarded(w: World, at: Captive, team: Team): boolean {
  const reaches = (e: Entity): boolean => {
    if (e.dead || allied(w, e.team, team) || (e.kind === 'building' && !e.done)) return false;
    const guns = [e.def.weapon, ...(e.kind === 'building' ? e.def.guns ?? [] : e.def.mounts ?? []).map((g) => g.weapon)];
    return guns.some((g) => g && EFFECT[g.kind].air > 0 && far(e, at) < g.range + R.shy);
  };
  return w.units.some((u) => !u.flight && reaches(u)) || w.buildings.some(reaches);
}

const fetched = (w: World, c: Captive, by: Unit): boolean => w.units.some((u) => u !== by && !u.dead && u.rescue === c.id);

/** Flughafen oder Träger, zu dem die Piloten kommen. Gibt es beides nicht, tut es die Zentrale. */
function havenFor(w: World, u: Unit): Entity | null {
  const list: Entity[] = [...w.buildings.filter((b) => b.team === u.team && b.type === 'flugfeld' && b.done && !b.dead), ...w.units.filter((s) => s.team === u.team && s.def.squadron && !s.dead)];
  if (!list.length) list.push(...w.buildings.filter((b) => b.team === u.team && b.type === 'hq' && !b.dead));
  return list.sort((a, b) => far(a, u) - far(b, u))[0] ?? null;
}

function flyTo(w: World, u: Unit, x: number, z: number): void {
  setGoal(w, u, x, z, 'move');
}

/** Der Spieler schickt Hubschrauber: Liegt dort ein eigener Pilot, holen sie ihn. Jeder andere Befehl bricht die Rettung ab. */
export function aimRescue(w: World, units: readonly Unit[], x: number, z: number): void {
  for (const u of units) {
    if (!canRescue(u)) continue;
    u.rescue = u.bringTo = undefined;
    const c = w.captives.filter((o) => waiting(w, o, u.team) && Math.hypot(o.x - x, o.z - z) < R.near).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).find((o) => !fetched(w, o, u));
    if (c) u.rescue = c.id;
  }
}

export function stepRescue(w: World, dt: number): void {
  const think = Math.floor(w.time) !== Math.floor(w.time - dt);
  for (const u of w.units) {
    if (!canRescue(u)) continue;
    if (u.rescue !== undefined) pickUp(w, u, dt);
    else if (u.pilots || u.patients?.length) deliver(w, u, dt);
    else if (think) lookAround(w, u);
  }
}

/** Ohne Auftrag: Wer in der Nähe liegt, wird geholt, auch gleich nach einem Flugbefehl dorthin. Sonst der nächste, wenn es dort sicher ist. */
function lookAround(w: World, u: Unit): void {
  if (u.order !== 'idle' || u.dropping || !w.captives.length) return;
  const list = w.captives.filter((c) => waiting(w, c, u.team) && !fetched(w, c, u)).sort((a, b) => far(a, u) - far(b, u));
  const c = list.find((o) => far(o, u) < R.near) ?? (u.occupants.length || u.stance === 'halten' || w.time - u.lastHit < 8 ? undefined : list.find((o) => far(o, u) < R.auto && !guarded(w, o, u.team)));
  if (!c) return;
  u.rescue = c.id;
  flyTo(w, u, c.x, c.z);
}

function pickUp(w: World, u: Unit, dt: number): void {
  const c = w.captives.find((o) => o.id === u.rescue);
  if (!c || c.gone || c.jail !== null || (c.hoist && c.hoist.by !== u.id)) {
    u.rescue = undefined;
    return;
  }
  if (far(u, c) > R.reach) {
    c.hoist = undefined;
    if (u.order === 'idle') flyTo(w, u, c.x, c.z);
    return;
  }
  if (c.kind === 'verwundet') return loadWounded(w, u, c, dt);
  // Darüber stehen bleiben, Seil hinunter, Pilot herauf
  if (u.order !== 'idle') {
    [u.order, u.homeX, u.homeZ] = ['idle', u.x, u.z];
    u.speed = 0;
  }
  const h = (c.hoist ??= { by: u.id, k: 0 });
  h.k += dt / R.seconds;
  if (h.k < 1) return;
  c.gone = true;
  u.pilots = (u.pilots ?? 0) + 1;
  u.rescue = undefined;
  w.emit({ type: 'captive', what: 'geborgen', kind: 'pilot', team: u.team, x: u.x, z: u.z, amount: 0 });
  // Liegt noch einer in der Nähe, kommt er gleich mit
  if (u.pilots < R.seats) goOn(w, u, c);
}

/** Liegt noch einer in der Nähe, kommt er gleich mit. */
function goOn(w: World, u: Unit, c: Captive): void {
  const next = w.captives.filter((o) => o !== c && waiting(w, o, u.team) && !fetched(w, o, u) && far(o, u) < 60 && !guarded(w, o, u.team)).sort((a, b) => far(a, u) - far(b, u))[0];
  if (!next) return;
  u.rescue = next.id;
  flyTo(w, u, next.x, next.z);
}

/** Für Verletzte landet er, dann werden sie auf der Trage hineingeschoben. */
function loadWounded(w: World, u: Unit, c: Captive, dt: number): void {
  if (u.order !== 'idle') {
    [u.order, u.homeX, u.homeZ] = ['idle', u.x, u.z];
    u.speed = 0;
  }
  u.boardedAt = w.time;
  c.until = Math.max(c.until, w.time + 12);
  c.stable = Math.max(c.stable ?? 0, w.time - MEDIC.wait + 12);
  if (u.hover > 0.12) return;
  const l = (c.load ??= { by: u.id, k: 0 });
  l.k += dt / MEDIC.load;
  const way = Math.min(1, dt / Math.max(0.05, (1 - l.k) * MEDIC.load + 0.05));
  c.heading = Math.atan2(u.x - c.x, u.z - c.z);
  c.x += (u.x - c.x) * way;
  c.z += (u.z - c.z) * way;
  if (l.k < 1) return;
  c.gone = true;
  (u.patients ??= []).push(c.soldier ?? 'schuetze');
  u.rescue = undefined;
  w.emit({ type: 'captive', what: 'eingeladen', kind: 'verwundet', team: u.team, x: u.x, z: u.z, amount: 0 });
  if (u.patients.length < MEDIC.seats) goOn(w, u, c);
}

/** Kaserne für Verletzte, sonst die Zentrale. */
function wardFor(w: World, u: Unit): Entity | null {
  const of = (type: string): Entity[] => w.buildings.filter((b) => b.team === u.team && b.type === type && b.done && !b.dead).sort((a, b) => far(a, u) - far(b, u));
  return of('kaserne')[0] ?? of('hq')[0] ?? null;
}

function deliver(w: World, u: Unit, dt: number): void {
  const haven = [...w.buildings, ...w.units].find((e) => e.id === u.bringTo && !e.dead) ?? null;
  if (!haven) {
    const to = u.patients?.length ? wardFor(w, u) : havenFor(w, u);
    if (!to) return;
    u.bringTo = to.id;
    flyTo(w, u, ...beside(to));
    return;
  }
  const [x, z] = beside(haven);
  if (Math.hypot(u.x - x, u.z - z) > R.home) {
    if (u.order === 'idle') flyTo(w, u, x, z);
    return;
  }
  if (u.order !== 'idle') return;
  // Am Boden steigt alle paar Zehntel einer aus
  u.boardedAt = w.time;
  u.unloadIn = (u.unloadIn ?? 1.2) - dt;
  if (u.unloadIn > 0) return;
  u.unloadIn = R.unload;
  if (u.patients?.length) {
    const type = u.patients.shift()!;
    const man = spawnUnit(w, type, u.team, ...freeSpot(w, type, u.x + 2.4, u.z + 1.2));
    man.hp = man.maxHp * MEDIC.healed;
    w.emit({ type: 'captive', what: 'geheilt', kind: 'verwundet', team: u.team, x: man.x, z: man.z, amount: 0 });
    // Sind auch Piloten an Bord, geht es danach zum Flughafen weiter
    if (!u.patients.length) u.bringTo = u.unloadIn = undefined;
    return;
  }
  u.pilots!--;
  if (!u.pilots) u.bringTo = u.unloadIn = undefined;
  stepOff(w, u, haven);
}

/** Landeplatz: neben dem Flughafen, beim Träger direkt darüber. */
function beside(e: Entity): [number, number] {
  return e.kind === 'unit' ? [e.x, e.z] : [e.x, e.z + e.radius + 5];
}

/** Flugzeuge, denen ein weiterer Pilot noch etwas bringt: die mit dem niedrigsten Rang zuerst, geparkte vor fliegenden. */
function jetFor(w: World, team: Team, near: { x: number; z: number }): Unit | null {
  const taken = new Set(w.captives.map((c) => c.to));
  return w.units.filter((u) => u.team === team && u.def.jet && !u.def.hauler && !u.dead && !u.sortie && u.rank < RANKS.thresholds.length && !taken.has(u.id))
    .sort((a, b) => a.rank - b.rank || Number(b.flight!.phase === 'parked') - Number(a.flight!.phase === 'parked') || far(a, near) - far(b, near))[0] ?? null;
}

function stepOff(w: World, u: Unit, haven: Entity): void {
  const jet = jetFor(w, u.team, haven);
  if (!jet) return pay(w, u.team, u.x, u.z);
  // An Deck sind die Wege kurz, da steigt er gleich um
  if (haven.kind === 'unit' || haven.type === 'hq') return board(w, jet);
  w.captives.push({ id: w.nextId++, kind: 'pilot', team: u.team, x: u.x + 1.6, z: u.z, prevX: u.x + 1.6, prevZ: u.z, heading: u.heading, lands: w.time, until: w.time + 120, jail: null, by: null, grip: 0, waypoint: null, repathIn: 0, to: jet.id, waits: true });
}

function pay(w: World, team: Team, x: number, z: number): void {
  const amount = CAPTIVES.rescued.pilot;
  earn(w, team, amount);
  w.emit({ type: 'captive', what: 'gerettet', kind: 'pilot', team, x, z, amount });
}

/** Der erfahrene Pilot übernimmt: ein Rang mehr, dazu ein Teil Leben, wie bei jeder Beförderung. */
function board(w: World, jet: Unit): void {
  jet.rank++;
  jet.xp = Math.max(jet.xp, jet.def.cost * RANKS.thresholds[jet.rank - 1]!);
  jet.hp = Math.min(jet.maxHp, jet.hp + jet.maxHp * RANKS.healOnPromotion);
  w.emit({ type: 'promoted', unit: jet });
  w.emit({ type: 'captive', what: 'eingestiegen', kind: 'pilot', team: jet.team, x: jet.x, z: jet.z, amount: jet.rank });
}

/** Zu Fuß zum Flugzeug. Fliegt es gerade, wartet er am Platz. Ist es verloren, nimmt er ein anderes. */
export function toJet(w: World, c: Captive, dt: number): void {
  let jet = w.units.find((u) => u.id === c.to && !u.dead);
  if (!jet) {
    const other = jetFor(w, c.team, c);
    if (!other || w.time > c.until) {
      c.gone = true;
      return pay(w, c.team, c.x, c.z);
    }
    jet = other;
    c.to = jet.id;
  }
  const base = w.buildings.find((b: Building) => b.id === jet.flight!.base && !b.dead);
  const parked = jet.flight!.phase === 'parked';
  const [x, z] = parked || !base ? [jet.x, jet.z] : [base.x, base.z + 3];
  const d = Math.hypot(x - c.x, z - c.z);
  if (d < 2.2) {
    if (!parked && w.time < c.until) return;
    c.gone = true;
    if (parked) board(w, jet);
    else pay(w, c.team, c.x, c.z);
    return;
  }
  const way = Math.min(d, R.walk * dt);
  c.heading = Math.atan2(x - c.x, z - c.z);
  c.x += ((x - c.x) / d) * way;
  c.z += ((z - c.z) / d) * way;
}
