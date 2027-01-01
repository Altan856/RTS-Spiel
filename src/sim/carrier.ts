/** Flugzeugträger: hält eigene Jets bereit, zwei kreisen als Schutz, schickt sie auf Ziele in Reichweite und ersetzt verlorene. */
import { DAMAGE_CONTROL, DECK } from '../data/ships';
import { formWing } from './orders';
import { findTarget, isDoomed } from './combat';
import type { Building, Entity, Unit, World } from './types';
import { GUARD } from '../data/rules';
import { FLIGHT } from '../data/airfield';
import { WORLD } from '../map/terrain';
import { UNITS, type UnitType } from '../data/units';
import { distanceTo, findEntity, spawnUnit } from './world';

/** Heimat eines Jets: Flughafen oder Träger. */
export const isCarrier = (home: Building | Unit | undefined): home is Unit => home?.kind === 'unit';

/** Stellplatz an Deck, dreht mit dem Schiff. */
export function deckPosition(ship: Unit, slot: number): [x: number, z: number] {
  const [side, forward] = DECK.slots[slot % DECK.slots.length]!;
  return onShip(ship, side, forward);
}

/** Stelle an Deck in Kartenlage, sie fährt und dreht mit dem Schiff. */
export function onShip(ship: Unit, side: number, forward: number): [x: number, z: number] {
  const [sin, cos] = [Math.sin(ship.heading), Math.cos(ship.heading)];
  return [ship.x + cos * side + sin * forward, ship.z - sin * side + cos * forward];
}
/** Und zurück: Kartenlage in Lage an Deck. */
export function offShip(ship: Unit, x: number, z: number): [side: number, forward: number] {
  const [sin, cos] = [Math.sin(ship.heading), Math.cos(ship.heading)];
  const [dx, dz] = [x - ship.x, z - ship.z];
  return [cos * dx - sin * dz, sin * dx + cos * dz];
}

export const crewOf = (w: World, ship: Unit): Unit[] => w.units.filter((u) => u.flight?.base === ship.id && !u.dead);

export const deckOnFire = (ship: Unit): boolean => ship.hp < ship.maxHp * DAMAGE_CONTROL.deckBurns;

export function stepCarrier(w: World, ship: Unit, dt: number): void {
  const { calm, upTo, perSecond } = DAMAGE_CONTROL.crew;
  if (w.time - ship.lastHit > calm && ship.hp < ship.maxHp * upTo) ship.hp += ship.maxHp * perSecond * dt;
  if (deckOnFire(ship) !== (ship.ablaze ?? false)) {
    ship.ablaze = deckOnFire(ship);
    w.emit({ type: 'deckFire', ship, burns: ship.ablaze });
  }
  const { type, count, range, every, patrol } = ship.def.squadron!;
  const jets = crewOf(w, ship);
  if (jets.length < count) {
    ship.refit -= dt;
    // Ein neuer Träger bringt seine Jets gleich mit: `spawnUnit` setzt die Wartezeit dafür weit ins Minus
    if (ship.refit <= -every) {
      for (let slot = jets.length; slot < count; slot++) {
        const [x, z] = deckPosition(ship, slot);
        jets.push(spawnUnit(w, type, ship.team, x, z, {
          heading: ship.heading + DECK.slots[slot % DECK.slots.length]![2],
          flight: { phase: 'parked', base: ship.id, slot, ammo: UNITS[type].jet!.ammo, alt: DECK.height, prevAlt: DECK.height, reload: 0, away: false, loiter: 0, wing: null },
        }));
      }
      ship.refit = every;
    }
    // Einzelne verlorene kommen mit dem Aufzug aus dem Hangar
    if (ship.refit <= 0 && count - jets.length >= DECK.ferry.from && !UNITS[type].oneWay) {
      ship.refit += every * DECK.ferry.wait;
      ferryIn(w, ship, type, Math.min(DECK.ferry.most, count - jets.length));
    } else if (ship.refit <= 0 && !jets.some((j) => j.flight!.phase === 'hoist' || onLift(j))) {
      ship.refit += every;
      // Der Platz am Aufzug bleibt frei, bis der Jet oben ist
      const slot = LIFT_SLOT;
      const [x, z] = onShip(ship, DECK.hoist.inside, DECK.hoist.z);
      // Ein Ersatzjet übernimmt den Bereich, den die Kameraden gerade sichern
      const post = jets.find((j) => j.flight!.free && j.order === 'guard' && j.guard)?.guard;
      const fresh = spawnUnit(w, type, ship.team, x, z, {
        heading: ship.heading + Math.PI / 2,
        flight: { phase: 'hoist', hoist: 0, deck: [DECK.hoist.inside, DECK.hoist.z], base: ship.id, slot, ammo: UNITS[type].jet!.ammo, alt: DECK.height - DECK.hoist.down, prevAlt: DECK.height - DECK.hoist.down, reload: 0, away: false, loiter: 0, wing: null },
      });
      if (post) [fresh.order, fresh.guard, fresh.flight!.free, fresh.goalX, fresh.goalZ] = ['guard', { ...post }, true, post.x, post.z];
    }
  }
  moveUp(jets);
  // Wer seinen eigenen Auftrag erledigt hat, gehört wieder zur Bereitschaft
  for (const j of jets) if (j.flight!.free && j.flight!.phase === 'parked' && j.order === 'idle') j.flight!.free = false;
  const { strike } = ship;
  const quarry = (strike?.target && findEntity(w, strike.target)) || null;
  if (strike?.target && !quarry) ship.strike = null;
  // Der Schutz kreist über dem Schiff und fährt mit ihm mit
  const guards = ship.strike ? [] : jets.filter((j) => !j.flight!.free && j.order === 'guard' && j.guard && j.flight!.phase !== 'home');
  for (const j of guards) [j.guard!.x, j.guard!.z] = [ship.x, ship.z];
  const ready = jets.filter((j) => j.flight!.phase === 'parked' && j.flight!.ammo >= j.def.jet!.ammo && j.order === 'idle' && !j.flight!.free).sort((a, b) => a.flight!.slot - b.flight!.slot);
  if (!ready.length) return;
  if (ship.strike) {
    sendJets(w, ready, ship.strike, quarry);
    return;
  }
  if (ship.stance === 'ruhe') return;
  const weapon = ready[0]!.def.weapon!;
  // Ein vom Spieler gewähltes Ziel geht vor, sonst das nächste in Reichweite.
  const chosen = ship.target && ship.order === 'attack' && distanceTo(ship, ship.target) < range ? ship.target : null;
  const target: Entity | null = chosen ?? findTarget(w, ship, weapon, range, (t) => !isDoomed(w, t));
  if (!target) {
    if (guards.length < patrol) sendJets(w, ready.slice(0, patrol - guards.length), ship, null);
    return;
  }
  sendJets(w, ready, target, target);
}

/** Der letzte Platz liegt halb auf dem Aufzug. */
const LIFT_SLOT = DECK.slots.length - 1;
const onLift = (j: Unit): boolean => {
  const f = j.flight!;
  if (f.phase !== 'parked' && f.phase !== 'in' && f.phase !== 'out') return false;
  return (inQueue(j) && f.slot === LIFT_SLOT) || (f.deck !== undefined && Math.hypot(f.deck[0] - DECK.slots[LIFT_SLOT]![0], f.deck[1] - DECK.slots[LIFT_SLOT]![1]) < DECK.hoist.clear);
};

const inQueue = (j: Unit): boolean => j.flight!.phase === 'parked' || j.flight!.phase === 'in' || j.flight!.phase === 'hoist';

/** Letzter Platz der Schlange: Wer ankommt, stellt sich hinten an. */
export function lastPlace(w: World, ship: Unit, self: Unit | null = null): number {
  const taken = crewOf(w, ship).filter((j) => j !== self && inQueue(j)).map((j) => j.flight!.slot);
  const after = Math.max(-1, ...taken) + 1;
  if (after < DECK.slots.length) return after;
  return Math.max(0, DECK.slots.findIndex((_, i) => !taken.includes(i)));
}

/** Ist der Platz davor frei, rückt der nächste in seiner Reihe auf. Gefahren wird in `jets.ts`. */
function moveUp(jets: Unit[]): void {
  const queue = jets.filter(inQueue).sort((a, b) => a.flight!.slot - b.flight!.slot);
  for (const j of queue) {
    const f = j.flight!;
    if (f.phase !== 'parked' || f.deck) continue;
    // Nach vorn in der eigenen Reihe, sonst ganz hinten hinüber in die Lücke daneben
    const across = f.slot % 2 && !queue.some((o) => o.flight!.slot % 2 === 0 && o.flight!.slot > f.slot) ? f.slot - 1 : -1;
    const free = [f.slot - 2, across].find((s) => s >= 0 && !queue.some((o) => o.flight!.slot === s));
    if (free === undefined) continue;
    const [side, forward] = DECK.slots[f.slot]!;
    f.deck = [side, forward];
    f.slot = free;
  }
}

/**
 * Gestartet wird nur von der Spitze der Reihe. Will einer von weiter hinten los, während der Vorderste wartet oder noch lädt,
 * tauschen die beiden baugleichen Jets den Platz. true = er steht vorn.
 */
export function toFront(w: World, ship: Unit, u: Unit): boolean {
  const own = u.flight!;
  const row = crewOf(w, ship).filter((o) => inQueue(o) && o.flight!.slot % 2 === own.slot % 2);
  const first = row.reduce((a, b) => (b.flight!.slot < a.flight!.slot ? b : a), u);
  if (first === u) return true;
  const f = first.flight!;
  if (f.phase !== 'parked' || f.deck || (first.order !== 'idle' && f.ammo >= first.def.jet!.ammo)) return false;
  [f.slot, own.slot] = [own.slot, f.slot];
  for (const j of [first, u]) [[j.x, j.z], j.prevX, j.prevZ] = [deckPosition(ship, j.flight!.slot), ...deckPosition(ship, j.flight!.slot)];
  return true;
}

/** Viele Verluste auf einmal: Eine Staffel fliegt vom nächsten Kartenrand ein, landet und stellt sich an. */
function ferryIn(w: World, ship: Unit, type: UnitType, count: number): void {
  const edge = 6;
  const toEdge = [[edge, ship.z], [WORLD - edge, ship.z], [ship.x, edge], [ship.x, WORLD - edge]] as const;
  const [ex, ez] = toEdge.reduce((a, b) => (Math.hypot(b[0] - ship.x, b[1] - ship.z) < Math.hypot(a[0] - ship.x, a[1] - ship.z) ? b : a));
  const heading = Math.atan2(ship.x - ex, ship.z - ez);
  for (let i = 0; i < count; i++) {
    const [aside, back] = [(i % 2 ? 1 : -1) * Math.ceil(i / 2) * 7, Math.ceil(i / 2) * 6];
    const [x, z] = [ex + Math.cos(heading) * aside - Math.sin(heading) * back, ez - Math.sin(heading) * aside - Math.cos(heading) * back];
    spawnUnit(w, type, ship.team, Math.max(3, Math.min(WORLD - 3, x)), Math.max(3, Math.min(WORLD - 3, z)), {
      heading, speed: UNITS[type].speed,
      flight: { phase: 'home', base: ship.id, slot: -1, ammo: UNITS[type].jet!.ammo, alt: FLIGHT.altitude, prevAlt: FLIGHT.altitude, reload: 0, away: false, loiter: 0, wing: null },
    });
  }
  w.emit({ type: 'ferry', ship, count });
}

/** Plattform des Aufzugs: so tief liegt sie gerade unter dem Deck, `t` Sekunden nach dem Losfahren. */
export function liftDepth(t: number): number {
  const [down, out, up] = DECK.hoist.times;
  const ease = (k: number): number => k * k * (3 - 2 * k);
  if (t < down) return DECK.hoist.down * ease(t / down);
  if (t < down + out) return DECK.hoist.down;
  return DECK.hoist.down * (1 - ease(Math.min(1, (t - down - out) / up)));
}

/** Schickt Bordjets zu einem Ziel oder lässt sie einen Bereich überwachen. */
function sendJets(w: World, jets: Unit[], strike: { x: number; z: number }, target: Entity | null): void {
  for (const j of jets) {
    j.flight!.free = false;
    j.order = target ? 'attack' : 'guard';
    j.target = target;
    j.guard = target ? null : { x: strike.x, z: strike.z, r: GUARD.jetRadius };
    [j.goalX, j.goalZ] = [strike.x, strike.z];
  }
  // Immer in Rotten zu zweit
  formWing(w, jets.filter((j) => j.flight!.phase === 'parked'));
}

/** Einsatzbefehl für die Bordjets, egal wie weit weg. Wer schon fliegt und noch Munition hat, dreht sofort um. */
export function orderStrike(w: World, ship: Unit, x: number, z: number, target: Entity | null): void {
  ship.strike = { x, z, target: target?.id ?? 0 };
  const jets = crewOf(w, ship);
  // Wer noch einen alten Auftrag hat und an Deck steht, meldet sich wieder bereit
  for (const j of jets) if (j.flight!.phase === 'parked') [j.order, j.target, j.guard, j.flight!.free] = ['idle', null, null, false];
  sendJets(w, jets.filter((j) => (j.flight!.phase === 'fly' || j.flight!.phase === 'out' || j.flight!.phase === 'roll') && j.flight!.ammo > 0), ship.strike, target);
}

/**
 * Wer die Staffel eines Trägers ganz oder zur Hälfte befehligt, meint die Staffel: Dann bekommt der Träger den Auftrag und hält ihn,
 * auch wenn Jets fallen oder nachladen müssen. Gibt diese Träger zurück und nimmt ihre Jets aus der Liste.
 */
export function squadronsOf(w: World, units: Unit[]): Unit[] {
  const ships = w.units.filter((s) => {
    if (!s.def.squadron || s.dead) return false;
    const chosen = units.filter((u) => u.flight?.base === s.id).length;
    return chosen > 0 && chosen * 2 >= crewOf(w, s).length;
  });
  for (let i = units.length - 1; i >= 0; i--) if (ships.some((s) => units[i]!.flight?.base === s.id)) units.splice(i, 1);
  return ships;
}

export function recallJets(w: World, ship: Unit): void {
  ship.strike = null;
  land(crewOf(w, ship));
}

/** Jets brechen ab, fliegen heim und landen, auf dem Träger wie auf dem Flughafen. */
export function land(jets: Unit[]): void {
  for (const j of jets) {
    j.guard = j.target = null;
    j.order = 'idle';
    j.flight!.free = false;
    j.march = null;
    j.flight!.wing = null;
    if (j.flight!.phase === 'fly' && j.flight!.base) j.flight!.phase = 'home';
  }
}
