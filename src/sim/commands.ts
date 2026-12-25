/**
 * Alle Eingriffe ins Spiel laufen über Befehle. Mensch und KI benutzen dieselben.
 * Befehle enthalten nur einfache Werte, damit man sie später auch über ein Netz schicken kann.
 */
import { BUILDINGS, type BuildingType } from '../data/buildings';
import { POWERS, type PowerType } from '../data/powers';
import { RULES } from '../data/rules';
import { UNITS, type UnitType } from '../data/units';
import { canPlace } from './buildings';
import { destroy, effectOn } from './combat';
import { orderAttack, orderMove, orderStop } from './orders';
import { usePower } from './powers';
import type { Building, Entity, Team, Unit, World } from './types';
import { countQueued, countUnits, hasBuilding, spawnBuilding } from './world';

export type Command =
  | { type: 'move' | 'attackMove'; units: number[]; x: number; z: number }
  | { type: 'attack'; units: number[]; target: number }
  | { type: 'stop'; units: number[] }
  /** Mit `ore`: dort sammeln. Ohne: zur Raffinerie fahren und abladen. */
  | { type: 'harvest'; units: number[]; ore?: number }
  | { type: 'build'; building: BuildingType; cellX: number; cellZ: number }
  | { type: 'train'; unit: UnitType }
  | { type: 'cancelTraining'; unit: UnitType }
  | { type: 'rally'; buildings: number[]; x: number; z: number }
  | { type: 'repair'; buildings: number[]; on: boolean }
  | { type: 'sell'; buildings: number[] }
  | { type: 'power'; power: PowerType; x: number; z: number };

const OK = '';

/** Führt einen Befehl aus. Rückgabe: leer bei Erfolg, sonst der Grund als Text. */
export function execute(w: World, team: Team, c: Command): string {
  switch (c.type) {
    case 'move':
    case 'attackMove': {
      const units = ownUnits(w, team, c.units);
      const harvesters = units.filter((u) => !u.def.weapon);
      const fighters = units.filter((u) => u.def.weapon);
      if (c.type === 'move') orderMove(w, units, 'move', c.x, c.z);
      else {
        orderMove(w, fighters, 'attackMove', c.x, c.z);
        orderMove(w, harvesters, 'move', c.x, c.z);
      }
      for (const u of harvesters) u.stayPut = true;
      return OK;
    }
    case 'attack': {
      const target = findEntity(w, c.target);
      if (!target || target.team === team) return 'Kein gültiges Ziel';
      const units = ownUnits(w, team, c.units).filter((u) => u.def.weapon);
      const able = units.filter((u) => effectOn(u.def.weapon!.kind, target));
      orderAttack(able, target);
      // Wer das Ziel nicht treffen kann, begleitet die anderen.
      const others = units.filter((u) => !able.includes(u));
      if (others.length) orderMove(w, others, 'attackMove', target.x, target.z);
      return OK;
    }
    case 'stop':
      orderStop(ownUnits(w, team, c.units));
      return OK;
    case 'harvest':
      return harvest(w, team, c.units, c.ore);
    case 'build':
      return build(w, team, c.building, c.cellX, c.cellZ);
    case 'train':
      return train(w, team, c.unit);
    case 'cancelTraining':
      return cancelTraining(w, team, c.unit);
    case 'rally':
      for (const b of ownBuildings(w, team, c.buildings)) {
        if (b.type === 'kaserne' || b.type === 'fabrik') b.rally = [c.x, c.z];
      }
      return OK;
    case 'repair':
      for (const b of ownBuildings(w, team, c.buildings)) b.repairing = c.on && b.done && b.hp < b.maxHp;
      return OK;
    case 'sell':
      for (const b of ownBuildings(w, team, c.buildings)) sell(w, b);
      return OK;
    case 'power':
      if (w.cooldowns[team][c.power] > 0) return `${POWERS[c.power].name} ist noch nicht bereit`;
      usePower(w, team, c.power, c.x, c.z);
      return OK;
  }
}

function ownUnits(w: World, team: Team, ids: number[]): Unit[] {
  const wanted = new Set(ids);
  return w.units.filter((u) => u.team === team && !u.dead && wanted.has(u.id));
}

function ownBuildings(w: World, team: Team, ids: number[]): Building[] {
  return w.buildings.filter((b) => b.team === team && !b.dead && ids.includes(b.id));
}

const findEntity = (w: World, id: number): Entity | undefined =>
  w.units.find((u) => u.id === id && !u.dead) ?? w.buildings.find((b) => b.id === id && !b.dead);

function harvest(w: World, team: Team, ids: number[], ore?: number): string {
  if (ore !== undefined && !w.ore[ore]) return 'Kein gültiges Ziel';
  for (const u of ownUnits(w, team, ids)) {
    if (u.type !== 'sammler') continue;
    u.order = 'harvest';
    u.repathIn = 0;
    if (ore === undefined) u.unloading = u.cargo > 0;
    else {
      u.oreIndex = ore;
      u.unloading = false;
    }
  }
  return OK;
}

/** Fehlende Voraussetzung als Text, sonst leer. */
export function missingForBuilding(w: World, team: Team, type: BuildingType): string {
  const def = BUILDINGS[type];
  if (def.cost === undefined) return 'Das kann nicht gebaut werden';
  if (def.requires && !hasBuilding(w, team, def.requires)) return `Dafür brauchst du: ${BUILDINGS[def.requires].name}`;
  if (w.money[team] < def.cost) return 'Nicht genug Kupfer';
  return OK;
}

function build(w: World, team: Team, type: BuildingType, cx: number, cz: number): string {
  const missing = missingForBuilding(w, team, type);
  if (missing) return missing;
  if (!canPlace(w, team, type, cx, cz)) return 'Hier geht es nicht: zu weit weg oder blockiert';
  w.money[team] -= BUILDINGS[type].cost!;
  w.emit({ type: 'placed', building: spawnBuilding(w, type, team, cx, cz, false) });
  return OK;
}

function train(w: World, team: Team, type: UnitType): string {
  const def = UNITS[type];
  for (const needed of [def.builtAt, def.requires]) {
    if (needed && !hasBuilding(w, team, needed)) return `Dafür brauchst du: ${BUILDINGS[needed].name}`;
  }
  if (w.money[team] < def.cost) return 'Nicht genug Kupfer';
  if (countUnits(w, team) + countQueued(w, team) >= RULES.unitCap) return `Truppenlimit erreicht (${RULES.unitCap})`;
  const producer = w.buildings
    .filter((b) => b.team === team && b.done && !b.dead && b.type === def.builtAt)
    .reduce((a, b) => (b.queue.length < a.queue.length ? b : a));
  w.money[team] -= def.cost;
  producer.queue.push(type);
  return OK;
}

function cancelTraining(w: World, team: Team, type: UnitType): string {
  for (const b of w.buildings) {
    if (b.team !== team) continue;
    const i = b.queue.lastIndexOf(type);
    if (i < 0) continue;
    b.queue.splice(i, 1);
    if (i === 0) b.queueProgress = 0;
    w.money[team] += UNITS[type].cost;
    return OK;
  }
  return 'Kein Auftrag vorhanden';
}

function sell(w: World, b: Building): void {
  if (b.type === 'hq' || !b.done) return;
  w.money[b.team] += (b.def.cost ?? 0) * RULES.sellRefund * (b.hp / b.maxHp);
  for (const type of b.queue) w.money[b.team] += UNITS[type].cost;
  destroy(w, b, null);
}
