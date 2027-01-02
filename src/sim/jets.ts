/** Kampfjets: starten vom Flughafen, fliegen Angriffe im Vorbeiflug und kehren zum Nachladen zurück. */
import { planCarpet } from './carpet';
import { DECK, DAMAGE_CONTROL } from '../data/ships';
import { dropBomb, jettison, stepSortie } from './sorties';
import { allied, defOf, isHuman, isSeen, atPeace } from './world';
import { EFFECT } from '../data/weapons';
import { formWing, orderAttack } from './orders';
import { FLARES, GUARD } from '../data/rules';
import { clamp, turnTowards, wrapAngle } from '../core/math';
import { at, facingAngle, type Facing, unturned } from '../core/facing';
import { TORPEDO, usualLoad } from '../data/loadouts';
import { BOMBING, cruiseOf } from '../data/bombing';
import { AIRFIELD, BOMB_RUN, FLIGHT } from '../data/airfield';
import { CELL, WORLD } from '../map/terrain';
import { armorOf, destroy, findTarget, isDoomed, ram, reload, rivalOf, shoot, withinWatch } from './combat';
import { deckOnFire, offShip, onShip, lastPlace, liftDepth, toFront } from './carrier';
import type { Building, Entity, Flight, Team, Unit, World } from './types';

/** Startrichtung: immer zur Kartenmitte hin. Gelandet wird aus derselben Richtung. */
export const runwayDirection = (b: { x: number; z: number; facing: Facing }): 1 | -1 =>
  (unturned(b.facing, WORLD / 2 - b.x, WORLD / 2 - b.z)[1] < 0 ? -1 : 1);

const airfields = (w: World, team: Team): Building[] =>
  w.buildings.filter((b) => b.team === team && b.type === 'flugfeld' && b.done && !b.dead);

const jetsOf = (w: World, team: Team): Unit[] => w.units.filter((u) => u.team === team && u.flight && !u.def.crew && !u.def.hauler && !u.dead);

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
  phase: 'parked', base: base.id, slot, ammo, alt: 0, prevAlt: 0, reload: 0, away: false, loiter: 0, wing: null,
});
export const slotPosition = (b: Building, slot: number): [number, number] => at(b, AIRFIELD.slots[slot]![0], AIRFIELD.slots[slot]![1]);
/** Geparkt zeigt die Nase zum Rollweg. */
export const parkHeading = (b: Building, slot: number): number => wrapAngle(facingAngle(b.facing) + noseIn(slot));
const noseIn = (slot: number): number => (AIRFIELD.slots[slot]![1] < 0 ? 0 : Math.PI);

const wantsToFly = (u: Unit): boolean =>
  (u.order === 'attack' && u.target !== null && !u.target.dead) || u.order === 'move' || u.order === 'attackMove' || u.order === 'guard';
/** Kehrt er auf dem Heimweg um? Eine Wache mit wenig Munition lädt erst nach. */
const turnsBack = (u: Unit): boolean => wantsToFly(u) && u.flight!.ammo > (u.order === 'guard' ? u.def.jet!.ammo * GUARD.refillBelow : 0);

const mates = (w: World, u: Unit): Unit[] => w.units.filter((o) => o !== u && !o.dead && o.flight?.base === u.flight!.base);
const ON_RUNWAY = new Set(['out', 'final', 'rollout']);
const atGround = (o: Unit): boolean => o.flight!.phase === 'roll' && o.flight!.alt < 1;

/** Freie Bahn zum Starten. Zwei aus derselben Rotte dürfen zugleich hinaus, sonst wartet man, bis der Platz leer ist. null = besetzt. */
function laneToStart(w: World, u: Unit): number | null {
  const wing = u.flight!.wing?.id;
  const busy = mates(w, u).filter((o) => ON_RUNWAY.has(o.flight!.phase) || atGround(o));
  if (busy.some((o) => wing === undefined || o.flight!.wing?.id !== wing || o.flight!.phase === 'final' || o.flight!.phase === 'rollout')) return null;
  const lane = AIRFIELD.runways.findIndex((_, i) => !busy.some((o) => o.flight!.lane === i));
  return lane < 0 ? null : lane;
}

/** Freie Bahn zum Landen, zwei können nebeneinander herunterkommen. */
function laneToLand(w: World, u: Unit): number | null {
  const others = mates(w, u);
  // Der Nächste beginnt den Anflug erst, wenn der Vordermann ein Stück tiefer ist
  if (others.some((o) => o.flight!.phase === 'out' || atGround(o) || (o.flight!.phase === 'final' && o.flight!.alt > AIRFIELD.nextLandsBelow))) return null;
  const lane = AIRFIELD.runways.findIndex((_, i) => !others.some((o) => (o.flight!.phase === 'final' || o.flight!.phase === 'rollout') && o.flight!.lane === i));
  return lane < 0 ? null : lane;
}

/** Am Startpunkt: Rollt der Partner noch dorthin, wird auf ihn gewartet, dann heben beide zugleich ab. */
function partnerReady(w: World, u: Unit, dt: number): boolean {
  const f = u.flight!;
  f.waited = (f.waited ?? 0) + dt;
  if (!f.wing || f.waited > AIRFIELD.waitForPartner) return true;
  return !mates(w, u).some((o) => o.flight!.wing?.id === f.wing!.id && ((o.flight!.phase === 'out' && !o.flight!.waited) || (o.flight!.phase === 'parked' && f.wing!.index < 1 && o.flight!.wing!.index === 1 && wantsToFly(o) && o.flight!.ammo >= o.def.jet!.ammo)));
}

/** Am Boden zu einem Punkt rollen. true = angekommen. */
function taxi(u: Unit, x: number, z: number, dt: number): boolean {
  const distance = Math.hypot(x - u.x, z - u.z);
  if (distance < 0.15) {
    u.speed = 0;
    return true;
  }
  const angle = Math.atan2(x - u.x, z - u.z);
  u.heading = turnTowards(u.heading, angle, 3.2 * dt);
  const aligned = Math.pow(Math.max(0, Math.cos(wrapAngle(angle - u.heading))), 6);
  u.speed += (FLIGHT.taxiSpeed * aligned - u.speed) * Math.min(1, dt * 6);
  const step = Math.min(distance, u.speed * dt);
  u.x += ((x - u.x) / distance) * step;
  u.z += ((z - u.z) / distance) * step;
  return false;
}

/** In der Luft auf einen Winkel zudrehen und vorwärts fliegen. */
function fly(u: Unit, angle: number, pace: number, dt: number): void {
  const { flee, split } = u.flight!;
  if (flee) {
    // Abdrehen und mit Nachbrenner aus der Gefahr
    angle = flee.angle;
    pace = FLARES.fleePace;
    if ((flee.left -= dt) <= 0) u.flight!.flee = null;
  } else if (split) {
    // Vor dem Ziel schert jeder zu seiner Seite aus
    angle += split.angle;
    if ((split.left -= dt) <= 0) u.flight!.split = null;
  }
  // Erst in die Kurve legen, dann drehen, und vor dem Kurs wieder aufrichten
  const f = u.flight!;
  const top = u.def.turnRate!;
  const wanted = clamp(wrapAngle(angle - u.heading) * FLIGHT.ease, -top, top);
  f.yaw = (f.yaw ?? 0) + clamp(wanted - (f.yaw ?? 0), -top * FLIGHT.rollIn * dt, top * FLIGHT.rollIn * dt);
  u.heading = wrapAngle(u.heading + f.yaw * dt);
  u.speed += (u.def.speed * pace - u.speed) * Math.min(1, dt * 1.6);
  u.x += Math.sin(u.heading) * u.speed * dt;
  u.z += Math.cos(u.heading) * u.speed * dt;
}

const climbTo = (f: Flight, alt: number, dt: number): void => {
  f.alt += clamp(alt - f.alt, -FLIGHT.climb * dt, FLIGHT.climb * dt);
};

export function stepJet(w: World, u: Unit, dt: number): void {
  if (u.sortie) {
    stepSortie(w, u, dt);
    return;
  }
  moveJet(w, u, dt);
  if (cruising(u)) keepClear(w, u, dt);
  // An Deck gilt nur das Schiff. Ragt sein Heck über den Kartenrand, käme der Jet sonst nie auf seinen Platz und sperrte das ganze Deck
  if (u.def.crew && u.flight!.phase !== 'fly' && u.flight!.phase !== 'home') return;
  u.x = clamp(u.x, 1, WORLD - 1);
  u.z = clamp(u.z, 1, WORLD - 1);
}

const cruising = (u: Unit): boolean => (u.flight!.phase === 'fly' || u.flight!.phase === 'home') && u.flight!.alt > 3;

/** In der Luft weichen Jets einander seitlich aus, etwa wenn mehrere auf die Landung warten. */
function keepClear(w: World, u: Unit, dt: number): void {
  for (const o of w.units) {
    if (o === u || !o.flight || o.dead || o.sortie || !cruising(o)) continue;
    const [dx, dz] = [u.x - o.x, u.z - o.z];
    const d = Math.hypot(dx, dz);
    if (d >= FLIGHT.clearance) continue;
    // Quer zur eigenen Flugrichtung, bei gleicher Stelle entscheidet die Nummer über die Seite
    const [rx, rz] = [Math.cos(u.heading), -Math.sin(u.heading)];
    const across = dx * rx + dz * rz;
    const side = Math.abs(across) > 0.05 ? Math.sign(across) : u.id > o.id ? 1 : -1;
    const push = side * (FLIGHT.clearance - d) * FLIGHT.clearRate * dt;
    u.x += rx * push;
    u.z += rz * push;
  }
}

function moveJet(w: World, u: Unit, dt: number): void {
  const f = u.flight!;
  f.prevAlt = f.alt;
  u.cooldown -= dt;
  u.scanIn -= dt;
  const ship = u.def.crew ? w.units.find((o) => o.id === f.base && !o.dead) : undefined;
  if (ship) {
    if (f.phase === 'fly') airborne(w, u, dt);
    else onDeck(w, u, ship, dt);
    u.turret = u.heading;
    return;
  }
  if (u.def.crew) {
    stray(w, u, dt);
    return;
  }
  const base = w.buildings.find((b) => b.id === f.base && !b.dead) ?? rebase(w, u);
  if (!base) {
    // Kein Stellplatz mehr: Der Treibstoff geht zur Neige.
    u.hp -= u.maxHp * FLIGHT.strandedLoss * dt;
    if (u.hp <= 0) destroy(w, u, null);
    else airborne(w, u, dt);
  } else if (f.phase === 'fly') airborne(w, u, dt);
  else {
    // Am Flughafen wird gerechnet, als wäre er nicht gedreht: hin- und wieder zurückdrehen.
    if (blockedAhead(w, u)) {
      u.speed = 0;
      u.turret = u.heading;
      return;
    }
    const angle = facingAngle(base.facing);
    const [lx, lz] = unturned(base.facing, u.x - base.x, u.z - base.z);
    [u.x, u.z, u.heading] = [lx, lz, wrapAngle(u.heading - angle)];
    onRoute(w, u, base, dt);
    [u.x, u.z] = at(base, u.x, u.z);
    u.heading = wrapAngle(u.heading + angle);
  }
  u.turret = u.heading;
}

/** Der Träger ist gesunken: Wer an Deck stand, geht mit unter. Wer flog, verschießt alles, was er noch hat, und stürzt sich dann auf ein Ziel oder fliegt davon. */
function stray(w: World, u: Unit, dt: number): void {
  const f = u.flight!;
  if (!u.stray) {
    if (f.phase !== 'fly' && f.phase !== 'home' && f.phase !== 'final') {
      destroy(w, u, null);
      return;
    }
    u.stray = 'jagt';
    Object.assign(f, { phase: 'fly', base: 0, slot: -1, wing: null, away: false, free: false });
    [u.order, u.guard, u.target] = ['idle', null, null];
  }
  u.turret = u.heading;
  climbTo(f, cruiseOf(u.def), dt);
  const S = FLIGHT.stray;
  if (u.target?.dead) u.target = null;
  if (u.stray === 'jagt') {
    u.target ??= nearestFoe(w, u, Infinity);
    if (f.ammo > 0 && u.target) {
      attackRun(w, u, dt);
      return;
    }
    // Leer geschossen, oder es gibt nichts mehr zu tun
    const last = f.ammo <= 0 && w.rng.next() < S.dives ? nearestFoe(w, u, S.reach) : null;
    [u.stray, u.target] = [last ? 'sturz' : 'weg', last];
  }
  if (u.stray === 'sturz' && u.target) {
    const t = u.target;
    const distance = Math.hypot(t.x - u.x, t.z - u.z);
    f.alt = Math.min(f.alt, 1 + distance * 0.5);
    fly(u, Math.atan2(t.x - u.x, t.z - u.z), 1.1, dt);
    if (distance < t.radius * 0.7 + 2) ram(w, u, S.damage, S.splash);
    return;
  }
  u.stray = 'weg';
  // Auf dem kürzesten Weg von der Karte, das zählt nicht als Verlust
  const out = ([[-Math.PI / 2, u.x], [Math.PI / 2, WORLD - u.x], [Math.PI, u.z], [0, WORLD - u.z]] as const).reduce((a, b) => (b[1] < a[1] ? b : a));
  fly(u, out[0], 1, dt);
  if (out[1] < 5) u.dead = true;
}

/** Nächster Gegner, dem seine Waffe etwas anhaben kann. */
function nearestFoe(w: World, u: Unit, reach: number): Entity | null {
  let [best, least]: [Entity | null, number] = [null, reach];
  for (const t of [...w.units, ...w.buildings] as Entity[]) {
    if (t.dead || allied(w, t.team, u.team) || (t.kind === 'unit' && (t.flight || t.stray)) || !(EFFECT[u.def.weapon!.kind][armorOf(t)] > 0.05)) continue;
    const d = Math.hypot(t.x - u.x, t.z - u.z);
    if (d < least) [best, least] = [t, d];
  }
  return best;
}

/** Beim Rollen wird hinter dem Vordermann gewartet, statt ihm ins Heck zu fahren. */
function blockedAhead(w: World, u: Unit): boolean {
  const { phase } = u.flight!;
  if (phase !== 'out' && phase !== 'in') return false;
  // Sieht `a` den anderen dicht vor der eigenen Nase?
  const sees = (a: Unit, o: Unit): boolean => {
    const [dx, dz] = [o.x - a.x, o.z - a.z];
    const d = Math.hypot(dx, dz);
    return d < AIRFIELD.queueGap && dx * Math.sin(a.heading) + dz * Math.cos(a.heading) > d * 0.6;
  };
  // Wer schon am Startpunkt steht, hält niemanden auf. Stehen sich zwei gegenüber, fährt der mit der kleineren Nummer.
  return mates(w, u).some((o) => o.flight!.phase === phase && !o.flight!.waited && sees(u, o) && !(sees(o, u) && u.id < o.id));
}

function rebase(w: World, u: Unit): Building | null {
  const f = u.flight!;
  const free = freeSlot(w, u.team);
  if (f.phase !== 'fly') f.phase = 'fly';
  f.base = free?.base.id ?? 0;
  f.slot = free?.slot ?? -1;
  return free?.base ?? null;
}

/** Beim Zurückrollen Abstand halten: Vor einem Landenden auf der inneren Bahn wird gewartet, ebenso hinter dem, der näher am Wendepunkt ist. */
function mustWait(w: World, u: Unit, ship: Unit): boolean {
  const deck = u.flight!.deck!;
  if (deck[0] > DECK.offStrip) return false;
  const away = (d: readonly number[]): number => Math.hypot(d[0]! - DECK.turn[0], d[1]! - DECK.turn[1]);
  return mates(w, u).some((o) => {
    const f = o.flight!;
    if (u.flight!.strip === 1 && f.strip === 0 && (f.phase === 'rollout' || (f.phase === 'final' && Math.hypot(o.x - ship.x, o.z - ship.z) < DECK.approach))) return true;
    return f.phase === 'in' && f.deck !== undefined && away(f.deck) < away(deck) && Math.hypot(f.deck[0] - deck[0], f.deck[1] - deck[1]) < DECK.apart;
  });
}

/** Freie Landebahn, die äußere zuerst: Von dort rollt man über die innere, also darf dort niemand landen. -1 = noch eine Runde. */
function freeStrip(w: World, u: Unit, ship: Unit): number {
  const others = mates(w, u);
  const busy = (n: number): boolean => others.some((o) => {
    const f = o.flight!;
    if (f.strip !== n) return false;
    // Nach dem Ausrollen dreht er noch auf der Bahn, erst daneben ist sie frei
    if (f.phase === 'in' && f.deck) return f.deck[0] < DECK.strips[n]!.from[0]! + DECK.clearOf;
    return f.phase === 'rollout' || (f.phase === 'final' && Math.hypot(o.x - ship.x, o.z - ship.z) > DECK.spacing);
  });
  const crossing = others.some((o) => o.flight!.phase === 'in' && o.flight!.deck && o.flight!.deck[0] < DECK.offStrip && o.flight!.deck[1] < 0);
  const last = others.filter((o) => o.flight!.phase === 'final');
  // Nicht genau nebeneinander: Der Zweite kommt ein Stück versetzt
  if (last.some((o) => Math.hypot(o.x - u.x, o.z - u.z) < DECK.stagger)) return -1;
  if (!busy(1)) return 1;
  return busy(0) || crossing ? -1 : 0;
}

/** Startet er jetzt? Jede Reihe hat ihre eigene Startbahn. */
function freeStart(w: World, u: Unit): number | null {
  const lane = u.flight!.slot % 2;
  for (const { flight: f } of mates(w, u).map((o) => ({ flight: o.flight! }))) {
    // Abwechselnd: Erst wenn der Nachbar rollt, geht es an die eigene Startlinie
    if (f.phase === 'out' || (f.phase === 'roll' && f.lane === lane && f.alt < DECK.freeAt && (f.run ?? 0) < DECK.gap)) return null;
  }
  return lane;
}

/** An Deck zu einem Punkt rollen, das Schiff fährt dabei weiter. true = angekommen. */
function deckTaxi(u: Unit, ship: Unit, tx: number, tz: number, dt: number): boolean {
  const deck = u.flight!.deck!;
  const [dx, dz] = [tx - deck[0], tz - deck[1]];
  const left = Math.hypot(dx, dz);
  if (left < 0.12) {
    u.speed = 0;
    return true;
  }
  const wanted = ship.heading + Math.atan2(dx, dz);
  u.heading = turnTowards(u.heading, wanted, 2.6 * dt);
  const aligned = Math.pow(Math.max(0, Math.cos(wrapAngle(wanted - u.heading))), 4);
  u.speed += (DECK.taxi * aligned * Math.min(1, 0.35 + left / 5) - u.speed) * Math.min(1, dt * 5);
  const step = Math.min(left, u.speed * dt);
  deck[0] += (dx / left) * step;
  deck[1] += (dz / left) * step;
  return false;
}

/** Alles an Bord eines Trägers: mitfahren, vom Katapult über den Bug starten, schräg von achtern landen und ins Fangseil laufen. */
function onDeck(w: World, u: Unit, ship: Unit, dt: number): void {
  const f = u.flight!;
  const [side, forward, turn] = DECK.slots[Math.max(0, f.slot) % DECK.slots.length]!;
  const { from, to } = DECK.strips[f.strip ?? 0]!;
  const strip = (t: number): [number, number] => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
  const along = Math.atan2(to[0] - from[0], to[1] - from[1]);
  const ride = (): void => {
    [u.x, u.z] = onShip(ship, f.deck![0]!, f.deck![1]!);
    f.alt = DECK.height;
  };
  switch (f.phase) {
    case 'hoist': {
      // Unten aus dem Hangar auf die Plattform, mit ihr nach oben, dann hinten anstellen
      const { x, z, inside, down, times } = DECK.hoist;
      f.hoist = (f.hoist ?? 0) + dt;
      const out = clamp((f.hoist - times[0]) / times[1], 0, 1);
      f.deck = [inside + (x - inside) * out, z];
      u.heading = wrapAngle(ship.heading + Math.PI / 2);
      [u.x, u.z] = onShip(ship, f.deck[0], f.deck[1]);
      f.alt = DECK.height - (out < 1 ? down : liftDepth(f.hoist));
      if (f.hoist < times[0] + times[1] + times[2]) return;
      delete f.hoist;
      f.slot = lastPlace(w, ship, u);
      f.phase = 'in';
      return;
    }
    case 'parked': {
      u.hp = Math.min(u.maxHp, u.hp + u.maxHp * FLIGHT.repairRate * dt);
      if (f.ammo < u.def.jet!.ammo && (f.reload += dt) >= u.def.jet!.reloadSeconds) {
        f.reload = 0;
        f.ammo++;
      }
      if (u.target?.dead) [u.target, u.order] = [null, 'idle'];
      if (f.deck) {
        // Aufrücken: vor auf den freien Platz, dann wieder schräg hinstellen
        const there = deckTaxi(u, ship, side, forward, dt);
        if (there) u.heading = turnTowards(u.heading, wrapAngle(ship.heading + turn), 2 * dt);
        ride();
        if (there && Math.abs(wrapAngle(ship.heading + turn - u.heading)) < 0.05) delete f.deck;
        return;
      }
      [u.speed, f.alt, u.heading] = [0, DECK.height, wrapAngle(ship.heading + turn)];
      [u.x, u.z] = onShip(ship, side, forward);
      if (wantsToFly(u) && f.ammo >= u.def.jet!.ammo && toFront(w, ship, u)) {
        const lane = freeStart(w, u);
        if (lane === null) return;
        Object.assign(f, { lane, waited: 0, phase: 'out', deck: [...DECK.slots[f.slot]!.slice(0, 2)], slot: -1 });
      }
      return;
    }
    case 'out': {
      // Von der Spitze der Reihe geradewegs aufs Katapult
      const { x: cx, z: cz, angle } = DECK.starts[f.lane ?? 0]!;
      const track = wrapAngle(ship.heading + angle);
      if (deckTaxi(u, ship, cx, cz, dt)) {
        u.heading = turnTowards(u.heading, track, 1.8 * dt);
        if (Math.abs(wrapAngle(track - u.heading)) < 0.02) {
          // Triebwerk hochfahren, dann gibt der Einweiser frei
          f.spool = (f.spool ?? 0) + dt;
          // Auf brennendem Deck braucht die Mannschaft für jeden Start länger
          if (f.spool > DECK.spool * (deckOnFire(ship) ? DAMAGE_CONTROL.deckSlow : 1)) {
            f.phase = 'roll';
            f.run = 0;
            u.heading = track;
            delete f.spool;
            w.emit({ type: 'takeoff', unit: u });
          }
        }
      }
      ride();
      return;
    }
    case 'roll': {
      f.run = (f.run ?? 0) + dt;
      u.speed = Math.min(u.def.speed * 1.1, u.speed + DECK.thrust * dt);
      u.x += Math.sin(u.heading) * u.speed * dt;
      u.z += Math.cos(u.heading) * u.speed * dt;
      // Erst am Bug geht es hinauf, auf der Sprungschanze schon ein Stück davor
      if (offShip(ship, u.x, u.z)[1] > DECK.lift) climbTo(f, cruiseOf(u.def), dt);
      if (f.alt > DECK.freeAt) {
        f.phase = 'fly';
        f.loiter = FLIGHT.loiter;
      }
      return;
    }
    case 'home': {
      if (f.free && turnsBack(u)) {
        f.phase = 'fly';
        return;
      }
      climbTo(f, DECK.approachAlt, dt);
      // Erst hinter das Heck in die Verlängerung der Landebahn. Liegt das Heck am Kartenrand, beginnt der Anflug noch auf der Karte
      const inside = (v: number): number => clamp(v, DECK.edge, WORLD - DECK.edge);
      const [sx, sz] = onShip(ship, from[0] - Math.sin(along) * DECK.approach, from[1] - Math.cos(along) * DECK.approach);
      const [ax, az] = [inside(sx), inside(sz)];
      const away = Math.hypot(ax - u.x, az - u.z);
      fly(u, Math.atan2(ax - u.x, az - u.z), away > 45 ? 1 : 0.7, dt);
      const strip = away < 14 ? freeStrip(w, u, ship) : -1;
      if (strip >= 0) [f.phase, f.strip] = ['final', strip];
      return;
    }
    case 'final': {
      const [tx, tz] = onShip(ship, ...strip(DECK.touchdown));
      const left = Math.hypot(tx - u.x, tz - u.z);
      u.heading = turnTowards(u.heading, left > 6 ? Math.atan2(tx - u.x, tz - u.z) : wrapAngle(ship.heading + along), 2.2 * dt);
      u.speed += (u.def.speed * 0.62 + ship.speed * 0.6 - u.speed) * Math.min(1, dt * 2);
      const step = Math.min(left, u.speed * dt);
      if (left > 0.01) {
        u.x += ((tx - u.x) / left) * step;
        u.z += ((tz - u.z) / left) * step;
      }
      // Gleitpfad bis aufs Deck
      f.alt = Math.min(f.alt, Math.max(DECK.height + left * ((DECK.approachAlt - DECK.height) / DECK.approach), f.prevAlt - FLIGHT.climb * 2 * dt));
      if (left > 0.4) return;
      f.deck = [...offShip(ship, u.x, u.z)];
      f.phase = 'rollout';
      return;
    }
    case 'rollout': {
      // Der Haken fasst das Seil: in einer guten Sekunde von voller Fahrt auf null
      const [hx, hz] = strip(DECK.hooked);
      const deck = f.deck!;
      const left = Math.hypot(hx - deck[0]!, hz - deck[1]!);
      u.heading = turnTowards(u.heading, wrapAngle(ship.heading + along), 4 * dt);
      const step = Math.min(left, Math.max(1.2, left * 2.6) * dt);
      if (left > 0.05) [deck[0], deck[1]] = [deck[0]! + ((hx - deck[0]!) / left) * step, deck[1]! + ((hz - deck[1]!) / left) * step];
      u.speed = step / dt;
      ride();
      if (left < 0.3) {
        f.slot = lastPlace(w, ship, u);
        f.phase = 'in';
      }
      return;
    }
    default: {
      // Neben der Landebahn zurück, hinten herum und ans Ende der Schlange
      const deck = f.deck ?? (f.deck = [...offShip(ship, u.x, u.z)]);
      const [tx, tz] = DECK.turn;
      if (mustWait(w, u, ship)) {
        u.speed = 0;
        ride();
        return;
      }
      const beside = side - deck[0]!;
      if (beside > DECK.swingIn && deck[1]! > tz + 0.6 && deck[0]! < tx * 0.45) deckTaxi(u, ship, tx, tz, dt);
      else if (beside > DECK.swingIn) deckTaxi(u, ship, side - DECK.swingIn * 0.9, tz, dt);
      else if (deckTaxi(u, ship, side, forward, dt)) {
        u.heading = turnTowards(u.heading, wrapAngle(ship.heading + turn), 2 * dt);
        if (Math.abs(wrapAngle(ship.heading + turn - u.heading)) < 0.05) {
          ride();
          settle(u);
          return;
        }
      }
      ride();
    }
  }
}

/** Auf dem Stellplatz: Auftrag erledigt. */
function settle(u: Unit): void {
  const f = u.flight!;
  f.phase = 'parked';
  delete f.deck;
  f.wing = null;
  u.target = null;
  // Mit eigenem Bereich geht es nach dem Laden dorthin zurück
  if (f.free && u.guard) return;
  u.order = 'idle';
  u.guard = null;
}

/** Andere Bestückung gewünscht: Am Boden wird die alte abgenommen, die neue kommt Stück für Stück. */
function rearm(w: World, u: Unit): void {
  if (u.flight!.phase !== 'parked' || (u.load ?? usualLoad(u.type)) === (u.loaded ?? usualLoad(u.type))) return;
  u.loaded = u.load;
  const share = u.hp / u.maxHp;
  u.def = defOf(w, u.team, u.type, u.load);
  u.maxHp = u.def.hp;
  u.hp = u.maxHp * share;
  u.target = null;
  [u.flight!.ammo, u.flight!.reload] = [0, 0];
}

/** Alles rund um den Flughafen: parken, rollen, starten, landen. `u` steht hier in Lagen ab der Mitte des Flughafens. */
function onRoute(w: World, u: Unit, b: Building, dt: number): void {
  const f = u.flight!;
  const dir = runwayDirection(b);
  const runway = AIRFIELD.runways[f.lane ?? 0]!;
  const [sx, sz] = AIRFIELD.slots[f.slot]!;
  rearm(w, u);
  const jet = u.def.jet!;
  switch (f.phase) {
    case 'parked':
      [u.x, u.z, u.speed, f.alt] = [sx, sz, 0, 0];
      u.heading = turnTowards(u.heading, noseIn(f.slot), 1.6 * dt);
      u.hp = Math.min(u.maxHp, u.hp + u.maxHp * FLIGHT.repairRate * dt);
      if (f.ammo < jet.ammo && (f.reload += dt) >= jet.reloadSeconds) {
        f.reload = 0;
        f.ammo++;
      }
      if (wantsToFly(u) && f.ammo >= jet.ammo && b.stun <= 0) {
        const lane = laneToStart(w, u);
        if (lane === null) return;
        f.lane = lane;
        f.waited = 0;
        f.phase = 'out';
      }
      return;
    case 'out':
      // Erst zum Rollweg, dann zur Bahn, dann zum Startpunkt
      if (Math.abs(u.x - sx) < 0.2 && Math.abs(u.z) > 0.2) {
        taxi(u, sx, 0, dt);
        return;
      }
      if (Math.abs(u.x - runway) > 0.2 && !taxi(u, runway, 0, dt)) return;
      // Zu zweit wird versetzt gestartet, sonst berühren sich die Flügel
      if (!taxi(u, runway, -dir * (AIRFIELD.start - (f.lane ? AIRFIELD.stagger : 0)), dt)) return;
      u.heading = turnTowards(u.heading, dir > 0 ? 0 : Math.PI, 2.6 * dt);
      if (Math.abs(wrapAngle(u.heading - (dir > 0 ? 0 : Math.PI))) < 0.02 && partnerReady(w, u, dt)) {
        f.phase = 'roll';
        w.emit({ type: 'takeoff', unit: u });
      }
      return;
    case 'roll':
      u.speed = Math.min(u.def.speed, u.speed + FLIGHT.thrust * dt);
      u.z += dir * u.speed * dt;
      if (u.speed > u.def.speed * 0.5) climbTo(f, cruiseOf(u.def), dt);
      if (f.alt > 4) {
        f.phase = 'fly';
        f.loiter = FLIGHT.loiter;
      }
      return;
    case 'home': {
      if (turnsBack(u)) {
        f.phase = 'fly';
        return;
      }
      const pz = dir * AIRFIELD.approach;
      const away = Math.hypot(runway - u.x, pz - u.z);
      // Auf Reiseflughöhe nach Hause, erst vor dem Platz geht es hinunter
      climbTo(f, away > FLIGHT.descend ? cruiseOf(u.def) + (u.id % 3) * FLIGHT.stagger : 8, dt);
      // Weit draußen fliegen Heimkehrer nebeneinander, zum Anflug reihen sie sich ein
      const list = w.units.filter((o) => !o.dead && o.flight?.base === f.base && o.flight.phase === 'home').sort((a, c) => a.id - c.id);
      const rank = list.indexOf(u);
      const wide = (rank % 2 ? 1 : -1) * Math.ceil(rank / 2) * FLIGHT.abreast * clamp((away - 45) / 40, 0, 1);
      const course = Math.atan2(runway - u.x, pz - u.z);
      const lead = Math.min(away, 60);
      const [ax, az] = [u.x + Math.sin(course) * lead, u.z + Math.cos(course) * lead];
      // Quer versetzt zum gemeinsamen Weg: gemessen an dem, der zuerst losflog
      const first = list[0]!;
      const [cx, cz] = [Math.cos(course), -Math.sin(course)];
      const off = rank ? wide - ((u.x - first.x) * cx + (u.z - first.z) * cz) : 0;
      const shift = Math.hypot(first.x - u.x, first.z - u.z) < 90 ? clamp(off, -14, 14) * clamp((away - 45) / 40, 0, 1) : 0;
      // Weit weg vom Platz mit vollem Tempo, erst zum Anflug wird gedrosselt
      const far = away > 45;
      fly(u, Math.atan2(ax + cx * shift - u.x, az + cz * shift - u.z), far ? 1.15 : FLIGHT.approachPace, dt);
      if (Math.hypot(runway - u.x, pz - u.z) < 9) {
        const lane = laneToLand(w, u);
        if (lane !== null) [f.lane, f.phase] = [lane, 'final'];
      }
      return;
    }
    case 'final': {
      const touch = dir * AIRFIELD.touchdown;
      const left = dir * (u.z - touch);
      u.x += (runway - u.x) * Math.min(1, dt * 2);
      fly(u, dir > 0 ? Math.PI : 0, FLIGHT.approachPace, dt);
      u.heading = turnTowards(u.heading, dir > 0 ? Math.PI : 0, 1.4 * dt);
      f.alt = Math.min(f.alt, Math.max(0, (left / (AIRFIELD.approach - AIRFIELD.touchdown)) * 8, f.prevAlt - FLIGHT.climb * 2 * dt));
      if (left > 0.5) return;
      f.alt = 0;
      f.phase = 'rollout';
      return;
    }
    case 'rollout': {
      u.x += (runway - u.x) * Math.min(1, dt * 6);
      u.heading = turnTowards(u.heading, dir > 0 ? Math.PI : 0, 3 * dt);
      const left = dir * u.z;
      u.speed = Math.max(Math.min(u.speed, 2.5), u.speed - FLIGHT.brake * dt);
      u.z -= dir * Math.min(Math.max(left, 0), u.speed * dt);
      if (left < 0.1) f.phase = 'in';
      return;
    }
    case 'in':
      if (Math.abs(u.x - sx) > 0.2) taxi(u, sx, 0, dt);
      else if (taxi(u, sx, sz, dt)) {
        f.phase = 'parked';
        f.wing = null;
        if (u.order !== 'attack' && u.order !== 'guard') u.order = 'idle';
      }
  }
}

/** Freier Flug: Ziel angreifen, zum Ort fliegen oder kreisen. */
function airborne(w: World, u: Unit, dt: number): void {
  const f = u.flight!;
  const weapon = u.def.weapon!;
  // Jäger steigen dem Bomber hinterher
  const prey = u.target?.kind === 'unit' && !u.target.dead ? u.target.flight : null;
  climbTo(f, Math.max(cruiseOf(u.def) + (u.id % 3) * FLIGHT.stagger, prey ? prey.alt - 1.5 : 0), dt);
  if (weapon.kind === 'bomb' && f.ammo > 0 && f.alt > BOMBING.ceiling && u.hp < u.maxHp * BOMBING.jettison.below) {
    const one = { kind: 'jet' as const, damage: weapon.damage, radius: weapon.splash ?? 4 };
    jettison(w, u, Array.from({ length: Math.ceil(f.ammo / 2) }, () => one));
    f.ammo = 0;
  }
  if (u.target?.dead) {
    // Ziel zerstört, aber noch Munition: In der Nähe nach dem nächsten suchen.
    if (u.order === 'attack') {
      u.order = 'idle';
      f.loiter = FLIGHT.afterKill;
    }
    u.target = null;
    u.scanIn = 0;
  }
  if (f.ammo <= 0 && f.base) {
    f.phase = 'home';
    f.away = false;
    if (u.order !== 'attack' && u.order !== 'guard') u.order = 'idle';
    return;
  }
  const g = u.guard;
  const inside = (t: Entity): boolean => !g || withinWatch(w, u, t, t === u.target);
  if (u.target && g && !inside(u.target)) u.target = null;
  if (!u.target && u.scanIn <= 0 && u.order !== 'move' && u.stance !== 'ruhe') {
    u.scanIn = 0.3;
    u.target = findTarget(w, u, weapon, g ? Math.hypot(u.x - g.x, u.z - g.z) + g.r + GUARD.jets.rim : weapon.range + 8 + (weapon.kind === 'bomb' ? BOMBING.glide.lead : 0), inside);
  }
  // Beschossen: nicht weiter im Kreis fliegen, sondern den Schützen angreifen
  const rival = g && u.stance !== 'ruhe' && !f.away ? rivalOf(w, u) : null;
  if (rival && u.target !== rival && (!u.target || !u.target.def.weapon)) u.target = rival;
  if (f.wing && inFormation(w, u, dt)) return;
  if (u.target && f.ammo > 0) {
    attackRun(w, u, dt);
    return;
  }
  if (g) {
    if (f.base && !u.def.oneWay && f.ammo <= u.def.jet!.ammo * GUARD.refillBelow) {
      f.phase = 'home';
      f.away = false;
      return;
    }
    // Über dem Bereich kreisen, bis ein Gegner auftaucht oder die Munition ausgeht
    const away = Math.hypot(g.x - u.x, g.z - u.z);
    const angle = Math.atan2(g.x - u.x, g.z - u.z);
    fly(u, away > g.r * 0.62 ? angle : angle + Math.PI / 2, away > g.r * 1.5 ? 1 : 0.75, dt);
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

/**
 * Formation: Die Ersten kreisen am Flughafen, bis alle oben sind. Dann fliegt die Gruppe als Keil zum Ziel.
 * Kurz davor greift jeder für sich an. false = nicht (mehr) in Formation.
 */
function inFormation(w: World, u: Unit, dt: number): boolean {
  const f = u.flight!;
  const wing = f.wing!;
  const [tx, tz] = u.target ? [u.target.x, u.target.z] : u.guard ? [u.guard.x, u.guard.z] : [u.goalX, u.goalZ];
  const left = Math.hypot(tx - u.x, tz - u.z);
  if (f.ammo < u.def.jet!.ammo || left < FLIGHT.breakFormation || u.order === 'idle') {
    if (left < FLIGHT.breakFormation && wing.index > 0) f.split = { angle: (wing.index % 2 ? 1 : -1) * Math.min(1.5, Math.ceil(wing.index / 2) * FLIGHT.splitAngle), left: FLIGHT.splitSeconds };
    f.wing = null;
    return false;
  }
  const mates = w.units.filter((o) => !o.dead && o.flight?.wing?.id === wing.id);
  const coming = mates.some((o) => o.flight!.phase === 'out' || o.flight!.phase === 'roll' || (o.flight!.phase === 'parked' && wantsToFly(o) && o.flight!.ammo >= o.def.jet!.ammo));
  const base = w.buildings.find((b) => b.id === f.base);
  if (coming && base && wing.waited < FLIGHT.assembleSeconds) {
    wing.waited += dt;
    const [ax, az] = at(base, 0, runwayDirection(base) * 26);
    const angle = Math.atan2(ax - u.x, az - u.z);
    fly(u, Math.hypot(ax - u.x, az - u.z) > 13 ? angle : angle + Math.PI / 2, 0.7, dt);
    return true;
  }
  const flying = mates.filter((o) => o.flight!.phase === 'fly').sort((a, b) => a.flight!.wing!.index - b.flight!.wing!.index);
  const place = flying.indexOf(u);
  const leader = flying[0]!;
  if (place <= 0 || Math.hypot(leader.x - u.x, leader.z - u.z) > 70) {
    // Der Anführer fliegt etwas langsamer, damit alle mitkommen.
    fly(u, Math.atan2(tx - u.x, tz - u.z), flying.length > 1 ? 0.88 : 1, dt);
    return true;
  }
  const row = Math.ceil(place / 2);
  const side = (place % 2 ? 1 : -1) * row * FLIGHT.wingSide;
  const back = row * FLIGHT.wingBack;
  const [sin, cos] = [Math.sin(leader.heading), Math.cos(leader.heading)];
  const [px, pz] = [leader.x - sin * back + cos * side, leader.z - cos * back - sin * side];
  const behind = (px - u.x) * sin + (pz - u.z) * cos;
  // Einen Punkt vor dem eigenen Platz anpeilen, sonst pendelt der Jet
  fly(u, Math.atan2(px + sin * 14 - u.x, pz + cos * 14 - u.z), clamp(0.88 + behind * 0.045, 0.62, 1.3), dt);
  return true;
}

/** Kommt der Jet auch mit vollem Einschlag nicht mit der Nase auf das Ziel? */
function insideTurn(u: Unit, t: Entity): boolean {
  const radius = Math.max(u.speed, u.def.speed * 0.8) / u.def.turnRate!;
  const side = Math.sign(wrapAngle(Math.atan2(t.x - u.x, t.z - u.z) - u.heading)) || 1;
  return Math.hypot(t.x - u.x - Math.cos(u.heading) * side * radius, t.z - u.z + Math.sin(u.heading) * side * radius) < radius * 0.97;
}

/** Anflug, Schuss, Durchflug und Kehre. Jets können nicht stehen bleiben. */
function attackRun(w: World, u: Unit, dt: number): void {
  const f = u.flight!;
  const weapon = u.def.weapon!;
  const t = u.target!;
  const distance = Math.hypot(t.x - u.x, t.z - u.z);
  const angle = Math.atan2(t.x - u.x, t.z - u.z);
  const bombs = weapon.kind === 'bomb';
  // Gleitbomben segeln weit, aus großer Höhe wird also früh ausgeklinkt
  const lead = bombs ? BOMBING.glide.lead : 0;
  const window = BOMB_RUN.window + lead;
  if (f.away) {
    if (distance > Math.max(24, weapon.range * 1.3, bombs ? window + 20 : 0)) f.away = false;
  } else if (bombs ? f.ammo <= 0 || (distance > BOMB_RUN.window - 1 && distance < BOMB_RUN.window && Math.abs(wrapAngle(angle - u.heading)) > 1.6) : distance < 6) {
    f.away = true;
    // Waffen sind weg: abdrehen und mit Vollgas aus der Gefahr, möglichst in Richtung Heimat
    const home = Math.atan2(w.homes[u.team][0] * CELL - u.x, w.homes[u.team][1] * CELL - u.z);
    f.flee = { angle: u.heading + clamp(wrapAngle(home - u.heading), -1.5, 1.5), left: FLARES.breakAway };
  }
  // Liegt das Ziel innerhalb des eigenen Wendekreises, kreiste er endlos darum herum: erst Abstand gewinnen, dann neu anfliegen
  if (!f.away && !u.def.oneWay && (!bombs || (distance > BOMB_RUN.window && distance < window)) && insideTurn(u, t)) f.away = true;
  if (u.def.oneWay) {
    // Sturzflug: Die Höhe nimmt mit der Entfernung ab, am Ziel ist Schluss
    f.alt = Math.min(f.alt, 1 + distance * 0.5);
    fly(u, f.away ? u.heading : angle, 1, dt);
    if (distance < t.radius * 0.7 + 1.6) destroy(w, u, null);
    return;
  }
  // Mit Torpedos geht es im Tiefflug hinein
  if (weapon.kind === 'torpedo' && !f.away && !f.flee && distance < TORPEDO.lowFrom) f.alt = Math.max(TORPEDO.low, f.prevAlt - FLIGHT.climb * dt);
  // Nahe am Kartenrand wird früher gewendet.
  const edge = Math.min(u.x, u.z, WORLD - u.x, WORLD - u.z) < 5;
  // Beim Abwurf geradeaus über das Ziel hinweg
  fly(u, (f.away && !edge) || (bombs && distance < BOMB_RUN.window) ? u.heading : angle, 1, dt);
  const off = Math.abs(wrapAngle(angle - u.heading));
  const aimed = off < 0.32;
  if (u.cooldown > 0 || f.flee || (bombs ? distance > BOMB_RUN.window && (distance > window || off > BOMBING.aim) : f.away || !aimed || distance > weapon.range)) return;
  // Gezielt wird einmal je Anflug. Auf Gruppen legt er einen Teppich dorthin, wo sie beim Einschlag sein dürften, sonst auf die Stelle, an der das Ziel gerade ist
  if (bombs && (!f.aim || f.aim.target !== t.id || w.time > f.aim.until)) {
    const plan = planCarpet(w, u, t, u.heading, f.ammo, BOMBING.glide.seconds + CARPET_RELEASE);
    if (plan === 'gedeckt') {
      // Die anderen erledigen das schon: durchziehen, Bomben sparen, noch einmal anfliegen
      f.away = true;
      return;
    }
    f.aim = { target: t.id, x: plan?.x ?? t.x, z: plan?.z ?? t.z, until: w.time + 3, ...(plan && { carpet: { length: plan.length, width: plan.width, all: plan.bombs, left: plan.bombs } }) };
  }
  const carpet = bombs ? f.aim?.carpet : undefined;
  if (carpet && !carpet.left) {
    // Die Reihe ist gefallen, mit dem Rest sucht er sich das nächste Ziel
    if (u.order !== 'attack') u.target = null;
    return;
  }
  // Was schon unterwegs ist, reicht: Munition sparen und neues Ziel suchen, außer es wurde ausdrücklich markiert.
  if (!carpet && isDoomed(w, t)) {
    // Raketen: Die übrigen gehen im selben Überflug auf die Nachbarn
    const next = bombs ? null : findTarget(w, u, weapon, weapon.range * 1.1, (o) => o !== t && Math.hypot(o.x - t.x, o.z - t.z) < FLIGHT.shareRadius);
    if (next) {
      reload(u, weapon.cooldown, dt);
      f.ammo--;
      shoot(w, u, next, weapon);
    } else if (u.order !== 'attack') u.target = null;
    return;
  }
  reload(u, weapon.cooldown, dt);
  f.ammo--;
  if (!bombs) {
    shoot(w, u, t, weapon);
    return;
  }
  // Die Bomben fallen in einer Reihe längs der Flugrichtung
  const aim = f.aim!;
  const all = carpet?.all ?? u.def.jet!.ammo;
  const nth = carpet ? all - carpet.left : all - f.ammo - 1;
  if (carpet) carpet.left--;
  const along = ((nth + 0.5) / all - 0.5) * (carpet?.length ?? BOMB_RUN.length);
  // Auf breite Gruppen fallen sie abwechselnd links und rechts der Linie
  const aside = carpet ? (nth % 2 ? 0.25 : -0.25) * carpet.width : 0;
  const spread = weapon.spread ?? 0;
  dropBomb(w, u, { kind: 'jet', damage: weapon.damage, radius: weapon.splash ?? 4, target: t.id },
    clamp(aim.x + Math.sin(u.heading) * along + Math.cos(u.heading) * aside + w.rng.centered() * spread, 1, WORLD - 1),
    clamp(aim.z + Math.cos(u.heading) * along - Math.sin(u.heading) * aside + w.rng.centered() * spread, 1, WORLD - 1), BOMBING.glide.seconds);
  w.incoming.set(t.id, (w.incoming.get(t.id) ?? 0) + weapon.damage);
}

/** Halbe Dauer, in der eine Reihe ausgeklinkt wird. */
const CARPET_RELEASE = 0.3;

/** Eigene Jäger steigen von selbst auf und fangen feindliche Flugzeuge ab, die sich der Basis nähern. Einmal je Sekunde. */
export function stepIntercept(w: World): void {
  if (atPeace(w)) return;
  for (const team of w.teams) {
    const fields = airfields(w, team);
    if (!fields.length) continue;
    const ready = jetsOf(w, team).filter((u) => u.flight!.phase === 'parked' && u.order === 'idle' && u.stance === 'frei' && u.flight!.ammo >= u.def.jet!.ammo && EFFECT[u.def.weapon!.kind].air > 0);
    if (ready.length < 1) continue;
    const raiders = w.units.filter((e) => !e.dead && !allied(w, e.team, team) && e.def.armor === 'air' && (e.flight ? e.flight.alt > 4 : e.hover > 0.5) && (!isHuman(w, team) || isSeen(w, e, team)) &&
      fields.some((b) => Math.hypot(b.x - e.x, b.z - e.z) < AIRFIELD.interceptRange));
    for (const e of raiders) {
      // Eine Rotte je Eindringling, wenn noch niemand hinter ihm her ist
      if (w.units.some((u) => u.team === team && u.flight && u.target === e)) continue;
      const pair = ready.splice(0, AIRFIELD.pair);
      if (!pair.length) return;
      orderAttack(pair, e);
      formWing(w, pair);
    }
  }
}
