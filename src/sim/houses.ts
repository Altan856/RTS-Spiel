/** Zivilgebäude: Soldaten gehen hinein, schießen aus den Fenstern und können feindliche Besatzungen hinauswerfen. */
import { TAU } from '../core/math';
import { BUILDINGS, type BuildingType } from '../data/buildings';
import { unitFor } from '../data/generals';
import { MAP } from '../data/map';
import { GARRISON, RANKS } from '../data/rules';
import { CELL, GRID } from '../map/terrain';
import { freeSpot } from './collision';
import { earnCareer } from './career';
import { findTarget, reload, shoot } from './combat';
import { orderMove } from './orders';
import { fieldToBuilding } from './pathing';
import type { House, Occupant, Team, Unit, World } from './types';
import { moveTowards } from './units';
import { gridSettled, newBuilding, spawnUnit } from './world';

export const isHouse = (e: { kind: string; civil?: true }): e is House => e.civil === true;
/** Wem ein Haus gerade gehört, null = leer. */
export const ownerOf = (h: House): Team | null => (h.occupants.length ? h.team : null);
export const capacityOf = (h: House): number => h.def.civil!.capacity;

export function addHouse(w: World, type: BuildingType, cx: number, cz: number): House {
  const house: House = { ...newBuilding(w, type, 0, cx, cz, true), civil: true, occupants: [], known: true };
  w.houses.push(house);
  gridSettled(w, house);
  return house;
}

/** Stellt die Zivilgebäude der Karte auf, punktsymmetrisch wie alles andere. */
export function placeHouses(w: World): void {
  for (const [type, x, z] of MAP.houses) {
    const { size } = BUILDINGS[type];
    addHouse(w, type, x, z);
    addHouse(w, type, GRID - x - size, GRID - z - size);
  }
}

export const isInfantry = (u: Unit): boolean => u.def.armor === 'infantry';

export function orderEnter(units: Unit[], house: House): void {
  for (const u of units) {
    u.order = 'enter';
    u.guard = null;
    u.houseId = house.id;
    u.target = null;
    u.waypoint = null;
    u.repathIn = u.stuckFor = 0;
  }
}

const stopHere = (u: Unit): void => {
  u.order = 'idle';
  [u.homeX, u.homeZ] = [u.x, u.z];
};

/** Auf dem Weg ins Haus. */
export function stepEnter(w: World, u: Unit, dt: number): void {
  const h = w.houses.find((o) => o.id === u.houseId && !o.dead);
  const own = h && ownerOf(h) !== null && h.team === u.team;
  if (!h || (own && h.occupants.length >= capacityOf(h))) {
    stopHere(u);
    return;
  }
  const half = (h.def.size * CELL) / 2;
  const away = Math.hypot(Math.max(0, Math.abs(u.x - h.x) - half), Math.max(0, Math.abs(u.z - h.z) - half));
  if (away > GARRISON.reach) {
    if (moveTowards(w, u, h.x, h.z, () => fieldToBuilding(w, h), dt)) stopHere(u);
    return;
  }
  if (h.occupants.length && !own && !storm(w, u, h)) return;
  h.team = u.team;
  h.occupants.push({ type: u.type, hp: u.hp, xp: u.xp, rank: u.rank, cooldown: 0.4 });
  // Kein Verlust, nur nicht mehr auf dem Feld
  u.dead = true;
  w.emit({ type: 'garrison', house: h, team: u.team, inside: true });
}

/** Häuserkampf: Der Stärkere gewinnt öfter. true = Das Haus ist frei. */
function storm(w: World, u: Unit, h: House): boolean {
  const foe = h.occupants[0]!;
  const strength = (hp: number, rank: number): number => hp * RANKS.damage[rank]!;
  const [mine, theirs] = [strength(u.hp, u.rank), strength(foe.hp, foe.rank)];
  if (w.rng.next() * (mine + theirs) < mine) {
    h.occupants.shift();
    w.kills[u.team]++;
    w.losses[h.team]++;
    earnCareer(w, u.team, unitFor(w.generals[h.team], foe.type, w.countries[h.team]).cost);
    u.hp *= 0.75;
    return h.occupants.length === 0;
  }
  foe.hp *= 0.75;
  u.dead = true;
  w.kills[h.team]++;
  w.losses[u.team]++;
  earnCareer(w, h.team, u.def.cost);
  return false;
}

/** Alle verlassen das Haus. `share`: Anteil der Lebenspunkte, der ihnen bleibt. */
export function evacuate(w: World, h: House, share = 1): void {
  const { team } = h;
  const reach = (h.def.size * CELL) / 2 + 1.6;
  h.occupants.forEach((o: Occupant, i) => {
    const a = (i / h.occupants.length) * TAU + 0.6;
    const [x, z] = freeSpot(w, o.type, h.x + Math.cos(a) * reach, h.z + Math.sin(a) * reach);
    const unit = spawnUnit(w, o.type, team, x, z, { heading: Math.PI / 2 - a, xp: o.xp, rank: o.rank });
    unit.hp = Math.max(1, o.hp * share);
    if (share === 1) orderMove(w, [unit], 'move', x + Math.cos(a) * 1.5, z + Math.sin(a) * 1.5);
  });
  if (h.occupants.length) w.emit({ type: 'garrison', house: h, team, inside: false });
  h.occupants = [];
}

export function stepHouses(w: World, dt: number): void {
  for (const h of w.houses) {
    if (h.dead || !h.occupants.length) continue;
    w.money[h.team] += (h.def.civil!.income ?? 0) * dt;
    for (const o of h.occupants) fireFromWindow(w, h, o, dt);
  }
}

function fireFromWindow(w: World, h: House, o: Occupant, dt: number): void {
  o.cooldown -= dt;
  if (o.cooldown > 0) return;
  const { weapon } = unitFor(w.generals[h.team], o.type, w.countries[h.team]);
  if (!weapon) return;
  const range = weapon.range + GARRISON.rangeBonus;
  const target = findTarget(w, h, weapon, range);
  if (!target) {
    o.cooldown = GARRISON.lookEvery;
    return;
  }
  // Aus einem der Fenster auf der Seite des Ziels
  h.turret = Math.atan2(target.x - h.x, target.z - h.z);
  const half = (h.def.size * CELL) / 2;
  const floors = Math.max(1, Math.floor(h.def.height / 2.4));
  const muzzle = { forward: half, height: 1.5 + Math.floor(w.rng.next() * floors) * 2.2, side: w.rng.next() * half * 0.7 };
  shoot(w, h, target, { ...weapon, range, damage: weapon.damage * RANKS.damage[o.rank]!, muzzle });
  h.cooldown = 0;
  reload(h, weapon.cooldown * (0.9 + w.rng.next() * 0.2), 0);
  o.cooldown = h.cooldown;
}
