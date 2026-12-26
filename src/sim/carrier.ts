/** Flugzeugträger: hält vier eigene Jets bereit, schickt sie auf Ziele in Reichweite und ersetzt verlorene. */
import { DECK } from '../data/airfield';
import { findTarget, isDoomed } from './combat';
import type { Building, Entity, Unit, World } from './types';
import { UNITS } from '../data/units';
import { distanceTo, spawnUnit } from './world';

/** Heimat eines Jets: Flughafen oder Träger. */
export const isCarrier = (home: Building | Unit | undefined): home is Unit => home?.kind === 'unit';

/** Stellplatz an Deck, dreht mit dem Schiff. */
export function deckPosition(ship: Unit, slot: number): [x: number, z: number] {
  const [side, forward] = DECK.slots[slot % DECK.slots.length]!;
  const [sin, cos] = [Math.sin(ship.heading), Math.cos(ship.heading)];
  return [ship.x + cos * side + sin * forward, ship.z - sin * side + cos * forward];
}

export const crewOf = (w: World, ship: Unit): Unit[] => w.units.filter((u) => u.flight?.base === ship.id && !u.dead);

export function stepCarrier(w: World, ship: Unit, dt: number): void {
  const { type, count, range, every } = ship.def.squadron!;
  const jets = crewOf(w, ship);
  if (jets.length < count) {
    ship.refit -= dt;
    if (ship.refit <= 0) {
      ship.refit = every;
      const slot = Array.from({ length: count }, (_, i) => i).find((i) => !jets.some((j) => j.flight!.slot === i))!;
      const [x, z] = deckPosition(ship, slot);
      spawnUnit(w, type, ship.team, x, z, {
        heading: ship.heading,
        flight: { phase: 'parked', base: ship.id, slot, ammo: UNITS[type].jet!.ammo, alt: DECK.height, prevAlt: DECK.height, reload: 0, away: false, loiter: 0, wing: null },
      });
    }
  }
  const ready = jets.filter((j) => j.flight!.phase === 'parked' && j.flight!.ammo >= j.def.jet!.ammo && j.order === 'idle');
  if (!ready.length || ship.stance === 'ruhe') return;
  const weapon = ready[0]!.def.weapon!;
  // Ein vom Spieler gewähltes Ziel geht vor, sonst das nächste in Reichweite.
  const chosen = ship.target && ship.order === 'attack' && distanceTo(ship, ship.target) < range ? ship.target : null;
  const target: Entity | null = chosen ?? findTarget(w, ship, weapon, range, (t) => !isDoomed(w, t));
  if (!target) return;
  for (const j of ready) {
    j.order = 'attack';
    j.target = target;
  }
}
