/** Spielstand als einfache Werte, passend für localStorage. Fliegende Geschosse werden nicht gespeichert. */
import { outfit } from './sorties';
import type { Daytime } from '../data/light';
import { MAPS, type MapType } from '../data/map';
import { BUILDINGS, type BuildingType } from '../data/buildings';
import { type Difficulty, LEVELS } from '../data/difficulty';
import { COUNTRIES } from '../data/countries';
import { GENERALS } from '../data/generals';
import type { Stance } from '../data/rules';
import { TEAM_COLORS } from '../data/teamColors';
import { UNITS, type UnitType } from '../data/units';
import { cellAt, CELLS } from '../map/terrain';
import type { Building, Flight, Hazard, Occupant, Scan, Team, Unit, World } from './types';
import { addHouse } from './houses';
import { clearSite } from './reserve';
import { buildingsChanged, createWorld, defOf, spawnBuilding, spawnUnit, updateVision } from './world';

const VERSION = 35;

interface SavedUnit {
  type: UnitType; team: Team; x: number; z: number; heading: number; hp: number;
  xp: number; rank: number; cargo: number; inWave: boolean; stun: number;
  /** Nur bei Jets: Zustand und Nummer des Flughafens in der gespeicherten Liste, -1 = keiner. */
  flight: Flight | null; field: number;
  occupants: Occupant[];
  load?: Unit['load'];
  dug?: Unit['dug'];
  loaded?: Unit['loaded'];
  raid?: boolean;
  leaks?: number;
  leaksUntil?: number;
  leaksBy?: Team;
  /** Gesicherter Bereich und eigener Platz darin. */
  guard: { x: number; z: number; r: number } | null; sortie: Unit['sortie']; stance: Stance; formation: Unit['formation']; squad: number; homeX: number; homeZ: number;
}

interface SavedBuilding {
  type: BuildingType; team: Team; cellX: number; cellZ: number; hp: number; progress: number;
  queue: UnitType[]; queueSquad: number[]; repeat?: Building['repeat']; queueProgress: number; known: number; rally: [number, number] | null; into: [list: 'house' | 'building', index: number] | null;
  charge: number; stun: number; facing: Building['facing']; captured: boolean; occupants: Occupant[]; research: Building['research'];
  /** Nur bei Toren. */
  gate?: Building['gate']; maxHp?: number;
  /** Nur bei Baustellen einer gespeicherten Basis. */
  plan?: number;
}

export interface SaveGame {
  version: number;
  difficulty: Difficulty;
  map: MapType;
  sides: World['sides'];
  generals: World['generals'];
  countries: World['countries'];
  colors: World['colors'];
  speed: number;
  daytime: Daytime;
  careers: World['careers'];
  scans: Scan[];
  variety: World['variety'];
  towns: World['towns'];
  homes: World['homes'];
  hazards: Hazard[];
  mission: World['mission'];
  challenge: World['challenge'];
  truce: number;
  battle?: World['battle'];
  upgrades: World['upgrades'];
  growing: number[];
  time: number;
  rng: number;
  money: World['money'];
  cooldowns: World['cooldowns'];
  sites?: World['sites'];
  kills: World['kills'];
  earned?: World['earned'];
  captives?: World['captives'];
  losses: World['losses'];
  ai: World['ai'];
  units: SavedUnit[];
  buildings: SavedBuilding[];
  houses: { type: BuildingType; cellX: number; cellZ: number; hp: number; team: Team; occupants: Occupant[] }[];
  ore: number[];
  /** Ein Zeichen je Zelle, 1 = erkundet. */
  explored: string;
}

export function saveWorld(w: World): SaveGame {
  return {
    version: VERSION,
    difficulty: w.difficulty,
    map: w.map,
    sides: w.sides,
    generals: w.generals,
    countries: w.countries,
    colors: w.colors,
    speed: w.speed,
    daytime: w.daytime,
    careers: w.careers,
    scans: w.scans,
    variety: w.variety, towns: w.towns,
    homes: w.homes,
    hazards: w.hazards,
    mission: w.mission,
    challenge: w.challenge,
    truce: w.truce,
    battle: w.battle,
    upgrades: w.upgrades,
    growing: w.ore.map((o) => round(o.growing)),
    time: w.time,
    rng: w.rng.state,
    money: w.money,
    cooldowns: w.cooldowns,
    sites: w.sites,
    kills: w.kills,
    earned: w.earned,
    // Wer gerade abgeführt wird, ist nach dem Laden erst einmal wieder frei: Gebäude bekommen neue Nummern
    captives: w.captives.map((c) => ({ ...c, jail: null })),
    losses: w.losses,
    ai: w.ai,
    // Bordjets stellt der Träger nach dem Laden selbst wieder bereit
    units: w.units.filter((u) => !u.def.crew || u.sortie).map((u) => ({
      type: u.type, team: u.team, x: round(u.x), z: round(u.z), heading: round(u.heading), hp: u.hp,
      xp: u.xp, rank: u.rank, cargo: u.cargo, occupants: u.occupants, inWave: u.inWave, stun: u.stun,
      flight: u.flight && { ...u.flight, base: 0 }, guard: u.guard, sortie: u.sortie, stance: u.stance, load: u.load, loaded: u.loaded, raid: u.raid, ...(u.dug && { dug: u.dug }), leaks: u.leaks, leaksUntil: u.leaksUntil, leaksBy: u.leaksBy, formation: u.formation, squad: u.squad, homeX: round(u.homeX), homeZ: round(u.homeZ),
      field: w.buildings.findIndex((b) => b.id === u.flight?.base),
    })),
    buildings: w.buildings.map((b) => ({
      type: b.type, team: b.team, cellX: b.cellX, cellZ: b.cellZ, hp: b.hp, progress: b.progress,
      queue: b.queue, queueSquad: b.queueSquad, ...(b.repeat?.length && { repeat: b.repeat }), queueProgress: b.queueProgress, known: b.known, rally: b.rally, into: indexOfShelter(w, b.rallyInto),
      charge: b.charge, stun: b.stun, facing: b.facing, captured: b.captured, occupants: b.occupants, research: b.research, ...(b.gate && { gate: b.gate, maxHp: b.maxHp }), ...(b.plan && !b.done && { plan: b.plan }),
    })),
    houses: w.houses.map((h) => ({ type: h.type, cellX: h.cellX, cellZ: h.cellZ, hp: h.hp, team: h.team, occupants: h.occupants })),
    ore: w.ore.map((o) => Math.floor(o.amount)),
    explored: Array.from(w.vision, (v) => (v ? '1' : '0')).join(''),
  };
}

/** Nummern gelten nur für diese Partie, deshalb merkt sich der Spielstand die Stelle in der Liste. Fahrzeuge zählen nicht, sie sind selten noch am selben Ort. */
function indexOfShelter(w: World, id: number | null): ['house' | 'building', number] | null {
  if (id === null) return null;
  const house = w.houses.findIndex((h) => h.id === id);
  if (house >= 0) return ['house', house];
  const building = w.buildings.findIndex((b) => b.id === id);
  return building < 0 ? null : ['building', building];
}

const round = (v: number): number => Math.round(v * 100) / 100;

/** Stellt eine Partie wieder her. null, wenn der Stand nicht zu dieser Version passt. */
export function loadWorld(raw: unknown): World | null {
  if (!isSaveGame(raw)) return null;
  // Kopie, damit die geladene Welt den gespeicherten Stand nicht verändert.
  const s = structuredClone(raw);
  const w = createWorld(s.difficulty, s.rng, s.map, s.sides);
  w.generals = s.generals;
  w.countries = s.countries;
  w.colors = s.colors;
  w.speed = s.speed;
  w.careers = s.careers;
  w.scans = s.scans;
  w.variety = s.variety;
  w.towns = s.towns;
  w.homes = s.homes;
  w.hazards = s.hazards;
  w.mission = s.mission;
  w.challenge = s.challenge;
  w.truce = s.truce;
  w.battle = s.battle;
  // Vor den Einheiten, sonst bekämen sie die Grundwerte.
  w.upgrades = s.upgrades;
  w.time = s.time;
  w.money = s.money;
  w.cooldowns = s.cooldowns;
  w.kills = s.kills;
  w.earned = s.earned ?? w.earned;
  w.captives = s.captives ?? [];
  w.losses = s.losses;
  w.ai = s.ai;
  // Geräumte Bauplätze bleiben geräumt
  w.sites = s.sites;
  for (const site of Object.values(w.sites ?? {})) if (site) clearSite(w, site[0], site[1]);
  s.ore.forEach((amount, i) => {
    if (w.ore[i]) Object.assign(w.ore[i], { amount, growing: s.growing[i] ?? 0 });
  });
  for (let i = 0; i < CELLS; i++) w.vision[i] = s.explored[i] === '1' ? 1 : 0;
  for (const b of s.buildings) {
    const { type, team, cellX, cellZ, progress, into: _into, ...rest } = b;
    const building = spawnBuilding(w, type, team, cellX, cellZ, progress >= 1);
    Object.assign(building, rest, { progress });
  }
  // Tore stehen erst jetzt fest
  if (w.buildings.some((b) => b.gate)) buildingsChanged(w);
  for (const { type, cellX, cellZ, ...rest } of s.houses) Object.assign(addHouse(w, type, cellX, cellZ), rest);
  s.buildings.forEach(({ into }, i) => {
    if (into) w.buildings[i]!.rallyInto = (into[0] === 'house' ? w.houses : w.buildings)[into[1]]?.id ?? null;
  });
  for (const u of s.units) {
    const { type, team, x, z, field, ...rest } = u;
    // Gebäude haben beim Laden neue Nummern bekommen.
    if (rest.flight) rest.flight.base = w.buildings[field]?.id ?? 0;
    const unit = spawnUnit(w, type, team, x, z, { ...rest, order: rest.guard ? 'guard' : type === 'sammler' ? 'harvest' : 'idle', goalCell: cellAt(rest.homeX, rest.homeZ) });
    if (unit.loaded) unit.def = defOf(w, team, type, unit.loaded);
    if (unit.sortie) {
      outfit(unit);
      // Kein Ausweichen, das hält JSON nicht fest
      unit.flight!.calmUntil = Infinity;
    }
  }
  updateVision(w);
  // Das Erzeugen der Einheiten hat Zufallszahlen verbraucht.
  w.rng.state = s.rng;
  return w;
}

function isSaveGame(raw: unknown): raw is SaveGame {
  const s = raw as SaveGame | null;
  return (
    typeof s === 'object' && s !== null && s.version === VERSION &&
    s.map in MAPS && LEVELS.includes(s.difficulty) &&
    Array.isArray(s.sides) && Array.isArray(s.generals) && s.generals.every((g) => g === null || g in GENERALS) &&
    Array.isArray(s.countries) && s.countries.every((c) => c in COUNTRIES) &&
    Array.isArray(s.colors) && s.colors.every((c) => c in TEAM_COLORS) && typeof s.speed === 'number' &&
    Array.isArray(s.units) && s.units.every((u) => u.type in UNITS) &&
    Array.isArray(s.buildings) && s.buildings.every((b) => b.type in BUILDINGS) &&
    Array.isArray(s.houses) && s.houses.every((h) => h.type in BUILDINGS) &&
    Array.isArray(s.upgrades) && Array.isArray(s.hazards) && Array.isArray(s.growing) && Array.isArray(s.ore) && typeof s.explored === 'string' && s.explored.length === CELLS
  );
}
