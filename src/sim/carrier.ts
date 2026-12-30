/** Flugzeugträger: hält eigene Jets bereit, zwei kreisen als Schutz, schickt sie auf Ziele in Reichweite und ersetzt verlorene. */
import { DAMAGE_CONTROL, DECK } from '../data/ships';
import { formWing } from './orders';
import { findTarget, isDoomed } from './combat';
import type { Building, Entity, Unit, World } from './types';
import { GUARD } from '../data/rules';
import { UNITS } from '../data/units';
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
    while (ship.refit <= 0 && crewOf(w, ship).length < count) {
      // Ein neuer Träger bringt seine Jets gleich mit, siehe `spawnUnit`. Verlorene kommen einer nach dem anderen
      ship.refit += every;
      const slot = Array.from({ length: count }, (_, i) => i).find((i) => !crewOf(w, ship).some((j) => j.flight!.slot === i))!;
      const [x, z] = deckPosition(ship, slot);
      // Ein Ersatzjet übernimmt den Bereich, den die Kameraden gerade sichern
      const post = jets.find((j) => j.flight!.free && j.order === 'guard' && j.guard)?.guard;
      const fresh = spawnUnit(w, type, ship.team, x, z, {
        heading: ship.heading + DECK.slots[slot % DECK.slots.length]![2],
        flight: { phase: 'parked', base: ship.id, slot, ammo: UNITS[type].jet!.ammo, alt: DECK.height, prevAlt: DECK.height, reload: 0, away: false, loiter: 0, wing: null },
      });
      if (post) [fresh.order, fresh.guard, fresh.flight!.free, fresh.goalX, fresh.goalZ] = ['guard', { ...post }, true, post.x, post.z];
    }
  }
  // Wer seinen eigenen Auftrag erledigt hat, gehört wieder zur Bereitschaft
  for (const j of jets) if (j.flight!.free && j.flight!.phase === 'parked' && j.order === 'idle') j.flight!.free = false;
  const { strike } = ship;
  const quarry = (strike?.target && findEntity(w, strike.target)) || null;
  if (strike?.target && !quarry) ship.strike = null;
  // Der Schutz kreist über dem Schiff und fährt mit ihm mit
  const guards = ship.strike ? [] : jets.filter((j) => !j.flight!.free && j.order === 'guard' && j.guard && j.flight!.phase !== 'home');
  for (const j of guards) [j.guard!.x, j.guard!.z] = [ship.x, ship.z];
  const ready = jets.filter((j) => j.flight!.phase === 'parked' && j.flight!.ammo >= j.def.jet!.ammo && j.order === 'idle' && !j.flight!.free);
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
