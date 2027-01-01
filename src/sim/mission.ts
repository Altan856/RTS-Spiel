/** Missionen: Ausgangslage, Ziele und Ereignisse. Läuft als Teil der Spiellogik und steht im Spielstand. */
import { CAMPAIGNS, type Goal, type MissionDef } from '../data/missions';
import { CELL, cellAt, cellX, cellZ, WORLD } from '../map/terrain';
import { freeSpot } from './collision';
import { ownerOf } from './houses';
import { orderMove } from './orders';
import { freeCellNear, onWater } from './pathing';
import type { Team, World } from './types';
import { countUnits, createMatch, spawnBuilding, spawnUnit } from './world';
import { UNITS, type UnitType } from '../data/units';
import type { TeamColor } from '../data/teamColors';

/** Stand einer laufenden Mission. */
export interface MissionState {
  campaign: number;
  index: number;
  done: boolean[];
  /** Wie viele Ereignisse schon eingetreten sind. */
  events: number;
  /** Versenkte feindliche Schiffe. */
  sunk?: number;
}

export const missionOf = (m: MissionState): MissionDef => CAMPAIGNS[m.campaign]!.missions[m.index]!;

export function createMission(campaign: number, index: number, colors: readonly TeamColor[], speed: number): World {
  const { country, missions } = CAMPAIGNS[campaign]!;
  const def = missions[index]!;
  const w = createMatch(def.difficulty, 100 + campaign * 10 + index, [1], [def.general, def.foe.general], [country, def.foe.country], { money: def.money, colors, speed, map: def.map });
  w.money[1] = def.foeMoney;
  w.mission = { campaign, index, done: def.goals.map(() => false), events: 0 };
  for (const s of def.start ?? []) spawnBuilding(w, s.building, s.team, w.homes[s.team][0] + s.x, w.homes[s.team][1] + s.z, true);
  for (const t of def.troops ?? []) place(w, t.team, t.list, t.x, t.z);
  return w;
}

/** Eigene Bodentruppen im Zielgebiet. */
export function inZone(w: World, g: Extract<Goal, { type: 'erreichen' }>): number {
  const [x, z] = zoneOf(w, g);
  return w.units.filter((u) => u.team === 0 && !u.dead && u.fall <= 0 && u.def.armor !== 'air' && u.def.armor !== 'ship' && Math.hypot(u.x - x, u.z - z) < g.radius * CELL).length;
}

/** Mitte eines Zielgebiets auf der Karte. */
export const zoneOf = (w: World, g: Extract<Goal, { type: 'erreichen' }>): [x: number, z: number] => (g.at === 'mitte' ? [WORLD / 2, WORLD / 2] : [w.homes[1][0] * CELL, w.homes[1][1] * CELL]);

/** Stellt Einheiten an die nächsten freien Stellen, Schiffe ins Wasser. */
function place(w: World, team: Team, list: UnitType[], x: number, z: number, attack = false): void {
  const [hx, hz] = w.homes[team];
  const units = list.map((type, i) => {
    const ship = UNITS[type].armor === 'ship';
    const cell = onWater(ship, () => freeCellNear(w, cellAt((hx + x + (i % 3) * 1.6) * CELL, (hz + z + Math.floor(i / 3) * 1.8) * CELL), ship ? 70 : 14));
    const [px, pz] = freeSpot(w, type, cellX(cell), cellZ(cell));
    return spawnUnit(w, type, team, px, pz);
  });
  if (!attack) return;
  const [tx, tz] = w.homes[team ? 0 : 1];
  for (const u of units) u.inWave = true;
  orderMove(w, units, 'attackMove', tx * CELL, tz * CELL);
}

function reached(w: World, g: Goal): boolean {
  const own = w.buildings.filter((b) => b.team === 0 && b.done);
  const foe = w.buildings.filter((b) => b.team === 1 && b.type !== 'mauer');
  switch (g.type) {
    case 'vernichten': return foe.length === 0;
    case 'zerstoeren': return !foe.some((b) => b.type === g.building);
    case 'halten': return w.time >= g.seconds;
    case 'einnehmen': return own.some((b) => b.type === g.building && b.captured);
    case 'bauen': return own.filter((b) => b.type === g.building).length >= g.count;
    case 'ausbilden': return countUnits(w, 0, g.unit) >= g.count;
    case 'versenken': return (w.mission!.sunk ?? 0) >= g.count;
    case 'erreichen': {
      return inZone(w, g) >= g.count;
    }
    case 'oelpumpen': return w.houses.filter((h) => h.type === 'oelpumpe' && ownerOf(h) === 0).length >= g.count;
  }
}

/** Einmal je Sekunde: Ziele abhaken, Ereignisse auslösen. Erreichte Ziele bleiben erreicht. */
export function stepMission(w: World): void {
  const m = w.mission;
  if (!m || w.result) return;
  const def = missionOf(m);
  def.goals.forEach((g, i) => {
    if (m.done[i] || !reached(w, g)) return;
    m.done[i] = true;
    w.emit({ type: 'goal', text: g.text, left: m.done.filter((d) => !d).length });
  });
  // Fiel das einzunehmende Gebäude, bevor es dem Spieler gehörte, baut der Gegner es meist wieder auf. Deshalb hier keine Niederlage.
  const events = def.events ?? [];
  while (m.events < events.length && w.time >= events[m.events]!.at) {
    const e = events[m.events++]!;
    if (e.units) place(w, e.units.team, e.units.list, e.units.x, e.units.z, e.units.attack);
    w.emit({ type: 'story', text: e.text });
  }
  if (m.done.every(Boolean)) w.result = 1;
  else if (def.deadline && w.time >= def.deadline.seconds) {
    w.emit({ type: 'story', text: def.deadline.text });
    w.result = -1;
  }
}
