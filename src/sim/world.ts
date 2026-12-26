/** Spielwelt anlegen, Einheiten und Gebäude erzeugen, Zustand abfragen. */
import { newMounts } from './mounts';
import type { Facing } from '../core/facing';
import { Rng } from '../core/rng';
import { AI } from '../data/ai';
import { FLIGHT } from '../data/airfield';
import type { BuildingDef, BuildingType } from '../data/buildings';
import { DIFFICULTIES, type Difficulty } from '../data/difficulty';
import { buildingFor, unitFor } from '../data/generals';
import { POWER_TYPES, POWERS, type PowerType } from '../data/powers';
import { COUNTRIES } from '../data/countries';
import { DEFAULT_COLORS } from '../data/match';
import { FLARES, RULES } from '../data/rules';
import { type MapType, SEA_LEVEL } from '../data/map';
import type { UnitDef, UnitType } from '../data/units';
import { CELL, cellAt, CELLS, cellX, cellZ, GRID, heightAt, HOMES, ORE_SPOTS, useMap } from '../map/terrain';
import { newCareer } from './career';
import { placeHouses } from './houses';
import { footprint, gridChanged } from './pathing';
import type { AiState, Building, Entity, Team, Unit, World } from './types';
import { TEAMS } from './types';

/** Fester Zeitschritt der Simulation in Sekunden. */
export const TICK = 1 / 30;
export const AIR_HEIGHT = 7;

const startCooldowns = (): Record<PowerType, number> =>
  Object.fromEntries(POWER_TYPES.map((p) => [p, POWERS[p].firstReady])) as Record<PowerType, number>;

/** Leere Welt ohne Einheiten und Gebäude. */
export function createWorld(difficulty: Difficulty, seed: number, map: MapType = 'rotfels'): World {
  useMap(map);
  return {
    difficulty,
    map,
    generals: [null, null],
    countries: ['syndikat', 'syndikat'],
    colors: [...DEFAULT_COLORS],
    speed: 1,
    careers: [newCareer(), newCareer()],
    rng: new Rng(seed),
    time: 0,
    result: 0,
    sandbox: false,
    mission: null,
    challenge: null,
    units: [],
    buildings: [],
    houses: [],
    wrecks: [],
    projectiles: [],
    strikes: [],
    bombs: [],
    repairFields: [],
    superStrikes: [],
    scans: [],
    hazards: [],
    hazardIn: 0,
    upgrades: [[], []],
    ore: ORE_SPOTS.map((o) => ({ cell: o.cell, x: cellX(o.cell), z: cellZ(o.cell), amount: o.amount, max: o.amount, growing: 0 })),
    money: [RULES.startMoney, RULES.startMoney],
    power: [{ made: 0, used: 0 }, { made: 0, used: 0 }],
    cooldowns: [startCooldowns(), startCooldowns()],
    kills: [0, 0],
    losses: [0, 0],
    ai: [null, null],
    occupied: new Int32Array(CELLS),
    nearBlocked: new Uint8Array(CELLS),
    narrow: new Uint8Array(CELLS),
    nearShore: new Uint8Array(CELLS),
    straits: new Uint8Array(CELLS),
    fields: new Map(),
    incoming: new Map(),
    focus: new Map(),
    vision: new Uint8Array(CELLS),
    revealAll: false,
    marchIn: 0,
    nextId: 1,
    visionIn: 0,
    aiIn: 0,
    lastAlarm: -99,
    emit: () => {},
  };
}

export function createAi(difficulty: Difficulty): AiState {
  const d = DIFFICULTIES[difficulty];
  return {
    nextWave: d.firstWave,
    waveSize: d.waveSize,
    nextAirstrike: d.airstrikeEvery * AI.firstAirstrikeFactor,
    saving: false,
    alarm: null,
    noSite: {},
    nextRaid: d.firstWave * 0.8, nextFleet: 0,
  };
}

/** Einstellungen vor dem Start. Ohne Angabe gelten die Vorgaben. */
export interface MatchSetup {
  money?: number;
  colors?: World['colors'];
  speed?: number;
  map?: MapType;
}

/** Neue Partie mit Startaufstellung. `aiTeams`: welche Seiten der Computer steuert. */
export function createMatch(
  difficulty: Difficulty, seed: number, aiTeams: Team[] = [1], generals: World['generals'] = [null, null],
  countries: World['countries'] = ['syndikat', 'syndikat'], { money = RULES.startMoney, colors = DEFAULT_COLORS, speed = 1, map = 'rotfels' }: MatchSetup = {},
): World {
  const w = createWorld(difficulty, seed, map);
  w.generals = [...generals];
  w.countries = [...countries];
  w.money = [money, money];
  w.colors = [...colors];
  w.speed = speed;
  for (const team of TEAMS) {
    const [x, z] = HOMES[team];
    const s = team === 0 ? 1 : -1;
    spawnBuilding(w, 'hq', team, x - 2, z - 2, true);
    for (let i = 0; i < 4; i++) {
      spawnUnit(w, 'schuetze', team, (x + s * (4 + (i % 2) * 1.2)) * CELL, (z - s * (i - 1)) * CELL);
    }
    spawnUnit(w, 'fuchs', team, (x + s * 4) * CELL, (z - s * 4) * CELL);
    spawnUnit(w, 'bulldozer', team, (x - s * 0.5) * CELL, (z - s * 4.2) * CELL);
    if (aiTeams.includes(team)) w.ai[team] = createAi(difficulty);
  }
  placeHouses(w);
  updateVision(w);
  return w;
}

const startHeading = (team: Team): number => (team ? Math.PI * 1.25 : Math.PI * 0.25);

/** Täuschkörper je Flugzeug. */
export const flaresOf = (w: World, team: Team): number => FLARES.count + COUNTRIES[w.countries[team]].flares;

/** Werte einer Einheit dieser Seite, mit General, Land und Forschung. */
export const defOf = (w: World, team: Team, type: UnitType): UnitDef => unitFor(w.generals[team], type, w.countries[team], w.upgrades[team]);
export const buildingDefOf = (w: World, team: Team, type: BuildingType): BuildingDef => buildingFor(w.generals[team], type, w.countries[team]);

export function spawnUnit(w: World, type: UnitType, team: Team, x: number, z: number, init: Partial<Unit> = {}): Unit {
  const def = defOf(w, team, type);
  const heading = init.heading ?? startHeading(team);
  const unit: Unit = {
    kind: 'unit',
    id: w.nextId++,
    type, team, def, x, z,
    y: def.armor === 'air' ? AIR_HEIGHT : def.armor === 'ship' ? SEA_LEVEL : heightAt(x, z),
    prevX: x, prevZ: z,
    heading, prevHeading: heading, turret: heading, prevTurret: heading,
    hp: def.hp, maxHp: def.hp, radius: def.radius, dead: false,
    speed: 0, turretSpeed: 0,
    order: type === 'sammler' ? 'harvest' : 'idle',
    homeX: x, homeZ: z, goalX: x, goalZ: z, goalCell: cellAt(x, z),
    waypoint: null, leg: null, repathIn: 0, stuckFor: 0,
    steerOffset: 0, steerPace: 1, steerSide: 1, steerIn: 0, blockedFor: 0, reverseFor: 0, closest: Infinity, noProgressFor: 0, squeezeFor: 0,
    probeX: x, probeZ: z, probeFor: 0, formation: false, march: null,
    target: null, passingTarget: null, burstLeft: 0, stun: 0,
    cooldown: 0, scanIn: w.rng.next() * 0.3, side: 1,
    lastHit: -99, calledAt: -99, xp: 0, rank: 0,
    cargo: 0, unloading: false, skipOre: -1, oreIndex: -1, buildId: 0, houseId: 0, workSpot: null, workLeft: 0, stayPut: false,
    guard: null, stance: 'frei', inWave: false, exit: null, fall: 0, onRope: false, strike: null, mounts: newMounts(def.mounts), occupants: [], dropping: false, dropIn: 0, healedAt: -99, refit: 0,
    flares: def.armor === 'air' ? flaresOf(w, team) : 0, flareIn: 0, evade: 0,
    flight: def.jet
      ? { phase: 'fly', base: 0, slot: -1, ammo: def.jet.ammo, alt: FLIGHT.altitude, prevAlt: FLIGHT.altitude, reload: 0, away: false, loiter: FLIGHT.loiter, wing: null }
      : null,
    ...init,
  };
  w.units.push(unit);
  return unit;
}

/** Gebäude, das noch nicht auf der Karte steht. */
export function newBuilding(w: World, type: BuildingType, team: Team, cx: number, cz: number, done: boolean, facing: Facing = 0): Building {
  const def = buildingDefOf(w, team, type);
  const x = (cx + def.size / 2) * CELL;
  const z = (cz + def.size / 2) * CELL;
  const turret = startHeading(team);
  return {
    kind: 'building',
    id: w.nextId++,
    type, team, def,
    cellX: cx, cellZ: cz, facing, x, z, y: def.shore ? Math.max(0, heightAt(x, z)) : heightAt(x, z),
    hp: done ? def.hp : def.hp * RULES.constructionStartHp, maxHp: def.hp,
    radius: def.size * CELL * 0.46, dead: false,
    done, progress: done ? 1 : 0,
    queue: [], queueProgress: 0, rally: null, repairing: false, turretSpeed: 0, dock: 0,
    known: team === 0,
    turret, prevTurret: turret, target: null, cooldown: 0, scanIn: 0, side: 1, stun: 0, charge: 0, occupants: [], burstLeft: 0, research: null, captured: false,
  };
}

/** Belegt die Zellen eines neuen Gebäudes. */
export function gridSettled(w: World, b: Building): void {
  for (const c of footprint(b)) w.occupied[c] = b.id;
  buildingsChanged(w);
}

export function spawnBuilding(w: World, type: BuildingType, team: Team, cx: number, cz: number, done: boolean, facing: Facing = 0): Building {
  const b = newBuilding(w, type, team, cx, cz, done, facing);
  w.buildings.push(b);
  gridSettled(w, b);
  return b;
}

/** Nach Bau oder Zerstörung: Wege, Energie und laufende Routen neu bestimmen. */
export function buildingsChanged(w: World): void {
  gridChanged(w);
  updatePower(w);
  for (const u of w.units) u.repathIn = 0;
}

export function updatePower(w: World): void {
  for (const team of TEAMS) {
    let made = 0;
    let used = 0;
    for (const b of w.buildings) {
      if (b.team !== team || !b.done || b.dead) continue;
      if (b.def.power > 0) made += b.def.power;
      else used -= b.def.power;
    }
    w.power[team] = { made, used };
  }
}

export const lowPower = (w: World, team: Team): boolean => w.power[team].used > w.power[team].made;

export const hasBuilding = (w: World, team: Team, type: BuildingType, includeUnfinished = false): boolean =>
  w.buildings.some((b) => b.team === team && b.type === type && !b.dead && (includeUnfinished || b.done));

export function countUnits(w: World, team: Team, type?: UnitType): number {
  let n = 0;
  for (const u of w.units) if (u.team === team && !u.dead && (type ? u.type === type : !u.def.crew)) n++;
  // Wer in einem Haus, Bunker oder Fahrzeug sitzt, zählt weiter mit.
  for (const h of [...w.houses, ...w.buildings, ...w.units]) {
    if (h.team === team && !h.dead && h.occupants.length) n += type ? h.occupants.filter((o) => o.type === type).length : h.occupants.length;
  }
  return n;
}

/** Einheiten in allen Warteschlangen einer Seite. */
export const countQueued = (w: World, team: Team): number =>
  w.buildings.reduce((n, b) => n + (b.team === team ? b.queue.length : 0), 0);

export const isVisibleAt = (w: World, x: number, z: number): boolean => w.revealAll || w.vision[cellAt(x, z)] === 2;

/** Sieht der Mensch dieses Objekt? Entdeckte Gebäude bleiben sichtbar. */
export const isSeen = (w: World, e: Entity): boolean =>
  e.team === 0 || w.revealAll || (e.kind === 'building' ? e.known : w.vision[cellAt(e.x, e.z)] === 2);

/** Abstand bis zum Rand des Ziels. */
export const distanceTo = (from: { x: number; z: number }, to: Entity): number =>
  Math.hypot(from.x - to.x, from.z - to.z) - (to.kind === 'building' ? to.radius : to.radius * 0.5);

/** Sichtfeld des Menschen neu berechnen. */
export function updateVision(w: World): void {
  const v = w.vision;
  for (let i = 0; i < CELLS; i++) if (v[i] === 2) v[i] = 1;
  const reveal = (e: { x: number; z: number }, sight: number): void => {
    const cx = Math.floor(e.x / CELL);
    const cz = Math.floor(e.z / CELL);
    const r = Math.ceil(sight);
    const r2 = (sight + 0.5) ** 2;
    for (let z = Math.max(0, cz - r); z <= Math.min(GRID - 1, cz + r); z++) {
      for (let x = Math.max(0, cx - r); x <= Math.min(GRID - 1, cx + r); x++) {
        if ((x - cx) ** 2 + (z - cz) ** 2 <= r2) v[z * GRID + x] = 2;
      }
    }
  };
  for (const u of w.units) if (u.team === 0) reveal(u, u.def.sight);
  for (const b of w.buildings) if (b.team === 0) reveal(b, b.done ? b.def.sight : RULES.constructionSight);
  for (const h of w.houses) if (h.team === 0 && h.occupants.length) reveal(h, h.def.sight);
  for (const s of w.scans) if (s.team === 0) reveal(s, s.radius / CELL);
  for (const b of w.buildings) if (!b.known && footprint(b).some((c) => v[c] === 2)) b.known = true;
}

export const findEntity = (w: World, id: number): Entity | undefined =>
  w.units.find((u) => u.id === id && !u.dead) ?? [...w.buildings, ...w.houses].find((b) => b.id === id && !b.dead);
