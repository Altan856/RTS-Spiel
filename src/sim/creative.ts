/** Sandbox: Alles kostet nichts, ist sofort fertig und lässt sich für beide Seiten frei auf die Karte stellen. Der Schalter steht in `src/data/testTools.ts`. */
import type { Facing } from '../core/facing';
import { AIRLIFT } from '../data/airlift';
import { BUILDINGS, type BuildingType } from '../data/buildings';
import { COUNTRIES } from '../data/countries';
import { hasBuildingType, hasUnit } from '../data/generals';
import { MAGAZINES } from '../data/missiles';
import { CAREER, POWER_TYPES } from '../data/powers';
import { SUPERWEAPON_CHARGE } from '../data/superweapons';
import { SANDBOX } from '../data/testTools';
import { UNITS, type UnitType } from '../data/units';
import { CELL, cellAt, SEA_CELLS } from '../map/terrain';
import { construct } from './buildings';
import { freeSpot } from './collision';
import { destroy } from './combat';
import { freeSlot, parkedFlight, parkHeading, slotPosition } from './jets';
import { inOpenSea, whyNotHere } from './placement';
import type { Building, Team, World } from './types';
import { allied, createAi, defOf, findEntity, isHuman, seatHumans, spawnBuilding, spawnUnit } from './world';

/** Macht aus einer frischen Partie eine Sandbox: aufgedeckt, ohne Sieger, alle Ränge offen, der Gegner schläft. */
export function openSandbox(w: World): void {
  w.creative = w.sandbox = w.revealAll = true;
  w.truce = 0;
  // Beide Seiten lassen sich von Hand steuern
  seatHumans(w, [...w.teams], 0);
  for (const team of w.teams) {
    w.ai[team] = null;
    if (!isHuman(w, team)) continue;
    w.careers[team].rank = CAREER.thresholds.length;
    w.careers[team].points = SANDBOX.points;
  }
}

/** Weckt oder beruhigt die Computergegner. */
export function wakeFoes(w: World, on: boolean): void {
  for (const team of w.teams) if (!allied(w, team, 0)) w.ai[team] = on ? createAi(w.difficulty) : null;
}

/** Baustellen gleich fertigstellen. */
export const finishNow = (w: World, sites: readonly Building[]): void => sites.forEach((b) => !b.done && construct(w, b, b.def.buildTime * 1.01));

/** Stellt Einheiten an diese Stelle, für welche Seite auch immer. Leer, wenn es geklappt hat. */
export function placeUnits(w: World, team: Team, types: readonly UnitType[], x: number, z: number): string {
  for (const type of types) {
    if (!(type in UNITS) || !hasUnit(w.generals[team], type, w.countries[team])) return `${COUNTRIES[w.countries[team]].name} hat diese Einheit nicht`;
    const def = defOf(w, team, type);
    if (def.hauler) return 'Transportflugzeuge kommen mit dem Transportflugplatz';
    if (def.jet) {
      const parking = freeSlot(w, team);
      if (!parking) return 'Stell zuerst einen Flughafen hin, oder der vorhandene ist voll';
      const [px, pz] = slotPosition(parking.base, parking.slot);
      spawnUnit(w, type, team, px, pz, { heading: parkHeading(parking.base, parking.slot), flight: parkedFlight(parking.base, parking.slot, def.jet.ammo) });
      continue;
    }
    const water = SEA_CELLS[cellAt(x, z)] === 1;
    if (def.armor === 'ship' ? !inOpenSea(cellAt(x, z)) : def.armor !== 'air' && water) return def.armor === 'ship' ? 'Schiffe brauchen tiefes Wasser' : 'Hier ist Wasser';
    spawnUnit(w, type, team, ...freeSpot(w, type, x, z));
  }
  return '';
}

/** Stellt ein fertiges Gebäude hin. `x`, `z`: seine Mitte. */
export function placeBuilding(w: World, team: Team, type: BuildingType, x: number, z: number, facing: Facing): string {
  if (!(type in BUILDINGS) || !hasBuildingType(type, w.countries[team])) return `${COUNTRIES[w.countries[team]].name} hat dieses Gebäude nicht`;
  const problem = whyNotHere(w, type, x, z, undefined, facing);
  if (problem) return problem;
  const { size } = BUILDINGS[type];
  const site = spawnBuilding(w, type, team, x / CELL - size / 2, z / CELL - size / 2, false, facing);
  w.emit({ type: 'placed', building: site });
  finishNow(w, [site]);
  return '';
}

export function eraseEntity(w: World, id: number): string {
  const e = findEntity(w, id);
  if (!e) return 'Hier ist nichts zum Entfernen';
  destroy(w, e, null);
  return '';
}

/** Jeden Schritt: Kasse voll, Aufträge fertig, Fähigkeiten und Raketen bereit. Gilt für Seiten, die von Hand gesteuert werden, nicht für geweckte Computergegner. */
export function stepCreative(w: World): void {
  if (!w.creative) return;
  for (const team of w.teams) {
    if (!isHuman(w, team) || w.ai[team]) continue;
    w.money[team] = SANDBOX.money;
    for (const p of POWER_TYPES) w.cooldowns[team][p] = 0;
  }
  for (const b of w.buildings) {
    if (b.dead || !isHuman(w, b.team) || w.ai[b.team]) continue;
    if (!b.done) {
      finishNow(w, [b]);
      continue;
    }
    if (b.queue.length) b.queueProgress = 1;
    if (b.research) b.research.left = 0;
    if (b.type === 'waffe') b.charge = SUPERWEAPON_CHARGE;
    else if (MAGAZINES[b.type]) b.charge = MAGAZINES[b.type]!.stock;
    else if (b.def.hub) b.charge = Math.max(b.charge, AIRLIFT.every - 1);
  }
}
