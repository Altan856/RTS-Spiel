/** Feldschlacht: stellt beide Armeen fertig in Formation auf und entscheidet, wann eine geschlagen ist. */
import { BATTLE, type BattleSize } from '../data/battle';
import { MARCH } from '../data/rules';
import { COUNTRIES } from '../data/countries';
import { GENERALS, hasUnit } from '../data/generals';
import { UNITS, type UnitType } from '../data/units';
import { CELL, cellAt, cellX, cellZ, landConnected, WORLD } from '../map/terrain';
import { freeSpot } from './collision';
import { formFleet } from './escort';
import { freeSlot, parkedFlight, parkHeading, slotPosition } from './jets';
import { freeCellNear, onWater } from './pathing';
import { whyNotHere } from './placement';
import { perTeam, type Team, type World } from './types';
import { allied, defOf, isHuman, spawnBuilding, spawnUnit } from './world';
import { BUILDINGS, type BuildingType } from '../data/buildings';

type Row = keyof typeof BATTLE.rows;
function rowOf(type: UnitType): Row {
  const { weapon, armor, hp } = UNITS[type];
  if (weapon?.minRange || weapon?.stationary) return 'guns';
  return armor === 'infantry' ? 'foot' : armor === 'vehicle' && hp >= MARCH.heavyFrom ? 'heavy' : 'light';
}

/** Welche Truppen diese Seite bekommt. */
function roster(w: World, team: Team, count: number): UnitType[] {
  const general = w.generals[team];
  const country = w.countries[team];
  const own = [...new Set([...(general ? [GENERALS[general].unit] : []), ...(COUNTRIES[country].special ? [COUNTRIES[country].special!] : []), ...(COUNTRIES[country].extra ?? [])])]
    .filter((t) => UNITS[t].weapon && !UNITS[t].jet && !UNITS[t].oneWay && !UNITS[t].limit && UNITS[t].armor !== 'ship' && hasUnit(general, t, country));
  const mix: [UnitType, number][] = (Object.entries(BATTLE.mix) as [UnitType, number][]).filter(([t]) => hasUnit(general, t, country));
  for (const t of own) mix.push([t, BATTLE.own / own.length]);
  const sum = mix.reduce((n, [, share]) => n + share, 0);
  const list: UnitType[] = [];
  // Anteile aufsummieren und runden, damit die Zahl genau stimmt
  let share = 0;
  for (const [t, part] of mix) {
    share += part;
    while (list.length < Math.round((share / sum) * count)) list.push(t);
  }
  return list;
}

function build(w: World, team: Team, type: BuildingType, hx: number, hz: number): void {
  const { size } = BUILDINGS[type];
  for (let r = 14; r < 60; r += 3) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const [x, z] = [hx + Math.cos(a) * r, hz + Math.sin(a) * r];
      if (x < 12 || z < 12 || x > WORLD - 12 || z > WORLD - 12 || whyNotHere(w, type, x, z, undefined, 0)) continue;
      spawnBuilding(w, type, team, Math.round(x / CELL - size / 2), Math.round(z / CELL - size / 2), true);
      return;
    }
  }
}

export function drawUp(w: World, size: BattleSize): void {
  const { troops, ships, jets } = BATTLE.sizes[size];
  w.units = [];
  for (const team of w.teams) {
    const [cx, cz] = w.homes[team];
    const [hx, hz] = [cx * CELL, cz * CELL];
    const heading = Math.atan2(WORLD / 2 - hx, WORLD / 2 - hz);
    const share = isHuman(w, team) ? 1 : BATTLE.foe[w.difficulty];
    w.money[team] = 0;
    // Erst das Feld für die Armee freihalten, dann dahinter bauen
    if (landConnected) {
      line(w, team, roster(w, team, Math.round(troops * share)), hx, hz, heading);
      for (const type of BATTLE.base) build(w, team, type, hx, hz);
      for (let i = 0; i < jets; i++) {
        const type = BATTLE.jets[i % BATTLE.jets.length]!;
        const parking = freeSlot(w, team);
        if (!parking || !hasUnit(w.generals[team], type, w.countries[team])) continue;
        const [x, z] = slotPosition(parking.base, parking.slot);
        spawnUnit(w, type, team, x, z, { heading: parkHeading(parking.base, parking.slot), flight: parkedFlight(parking.base, parking.slot, defOf(w, team, type).jet!.ammo) });
      }
    } else fleet(w, team, BATTLE.ships.slice(0, Math.round(ships * share)), hx, hz, heading);
    const ai = w.ai[team];
    if (ai) Object.assign(ai, { tactics: true, struck: true, nextWave: BATTLE.calm, nextFleet: BATTLE.calm });
  }
  w.battle = { start: perTeam(w.teams.length, (t) => worth(w, t)), size, reserves: [] };
}

/** Entfernung zum Hauptquartier des Gegners in Metern. */
function toFoe(w: World, team: Team): number {
  const [x, z] = w.homes[team];
  const [fx, fz] = w.homes[w.teams.find((t) => !allied(w, t, team))!];
  return Math.hypot(fx - x, fz - z) * CELL;
}

function line(w: World, team: Team, types: UnitType[], hx: number, hz: number, heading: number, ahead: number = Math.max(BATTLE.ahead, BATTLE.landShare * toFoe(w, team))): void {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  const [ax, az] = [hx + sin * ahead, hz + cos * ahead];
  for (const row of Object.keys(BATTLE.rows) as Row[]) {
    const { z, gap, most } = BATTLE.rows[row];
    const list = types.filter((t) => rowOf(t) === row);
    const lines = Math.ceil(list.length / most);
    const squad = w.nextId++;
    for (let l = 0, i = 0; l < lines; l++) {
      const count = Math.ceil((list.length - i) / (lines - l));
      for (let k = 0; k < count; k++, i++) {
        const [side, ahead] = [(k - (count - 1) / 2) * gap, z - l * BATTLE.rowDepth[row]];
        const [x, y] = freeSpot(w, list[i]!, ax + cos * side + sin * ahead, az - sin * side + cos * ahead, heading);
        spawnUnit(w, list[i]!, team, x, y, { heading, formation: 'linie', squad });
      }
    }
  }
}

function fleet(w: World, team: Team, types: readonly UnitType[], hx: number, hz: number, heading: number): void {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  const ahead = Math.max(BATTLE.seaAhead, BATTLE.seaShare * toFoe(w, team));
  const cell = onWater(true, () => freeCellNear(w, cellAt(hx + sin * ahead, hz + cos * ahead)));
  const [ax, az] = [cellX(cell), cellZ(cell)];
  const own = types.filter((t) => hasUnit(w.generals[team], t, w.countries[team])).map((type, i) => {
    const [side, back] = [((i % 4) - 1.5) * BATTLE.shipGap, Math.floor(i / 4) * BATTLE.shipGap];
    const [x, z] = freeSpot(w, type, ax + cos * side - sin * back, az - sin * side - cos * back, heading);
    return spawnUnit(w, type, team, x, z, { heading });
  });
  if (!isHuman(w, team) || own.length < 2) return;
  for (const u of own) u.formation = 'karree';
  formFleet(own, 'karree');
}

/** Wert aller Truppen am Boden und auf dem Wasser. Jets allein halten kein Feld. */
const worth = (w: World, team: Team): number => w.units.reduce((sum, u) => (u.team === team && !u.dead && u.def.weapon && !u.flight ? sum + u.def.cost : sum), 0);

/** Einmal je Seite rückt Verstärkung vom Hauptquartier nach, sobald die halbe Armee gefallen ist. */
export function stepBattle(w: World): void {
  const b = w.battle!;
  for (const team of w.teams) {
    if (b.reserves.includes(team) || worth(w, team) > b.start[team] * BATTLE.reserve.at) continue;
    b.reserves.push(team);
    const [hx, hz] = [w.homes[team][0] * CELL, w.homes[team][1] * CELL];
    const heading = Math.atan2(WORLD / 2 - hx, WORLD / 2 - hz);
    const share = (isHuman(w, team) ? 1 : BATTLE.foe[w.difficulty]) * BATTLE.reserve.share;
    const { troops, ships } = BATTLE.sizes[b.size];
    const before = w.units.length;
    if (landConnected) line(w, team, roster(w, team, Math.round(troops * share)), hx, hz, heading, BATTLE.ahead * 0.6);
    else fleet(w, team, BATTLE.ships.slice(1, 1 + Math.round(ships * share)), hx, hz, heading);
    const fresh = w.units.slice(before);
    if (fresh[0]) w.emit({ type: 'reserve', team, x: fresh[0].x, z: fresh[0].z, count: fresh.length });
  }
}

/** Wie viel von der Armee dieser Seite noch steht, 0 bis 1. */
export function armyLeft(w: World, theirs: boolean): number {
  const teams: Team[] = w.teams.filter((t) => allied(w, t, 0) !== theirs);
  const start = teams.reduce<number>((sum, t) => sum + w.battle!.start[t], 0);
  return start ? Math.min(1, teams.reduce<number>((sum, t) => sum + worth(w, t), 0) / start) : 0;
}

/** Hat eine Seite die Schlacht verloren? */
export const beaten = (w: World, theirs: boolean): boolean => armyLeft(w, theirs) < BATTLE.broken;
