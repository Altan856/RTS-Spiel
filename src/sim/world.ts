/** Spielwelt anlegen, Einheiten und Gebäude erzeugen, Zustand abfragen. */
import { WALLS } from '../data/walls';
import type { BattleSize } from '../data/battle';
import { drawUp } from './battle';
import { addVariety } from './variety';
import { foundTowns } from './towns';
import {  STYLES, STYLE_TYPES, SEA_STYLES, type StyleType, type VictoryType } from '../data/variety';
import { clamp, lerp } from '../core/math';
import type { Daytime } from '../data/light';
import { newMounts } from './mounts';
import type { Facing } from '../core/facing';
import { Rng } from '../core/rng';
import { AI } from '../data/ai';
import { FLIGHT } from '../data/airfield';
import { cruiseOf } from '../data/bombing';
import type { BuildingDef, BuildingType } from '../data/buildings';
import { DIFFICULTIES, type Difficulty } from '../data/difficulty';
import type { LoadType } from '../data/loadouts';
import { buildingFor, type GeneralType, unitFor } from '../data/generals';
import { AIRDROP, POWER_TYPES, POWERS, type PowerType } from '../data/powers';
import { COUNTRIES, type CountryType } from '../data/countries';
import type { TeamColor } from '../data/teamColors';
import { DEFAULT_COLORS, TRUCE } from '../data/match';
import { FLARES, RULES, TRANSPORT } from '../data/rules';
import { type MapType, SEA_LEVEL } from '../data/map';
import type { UnitDef, UnitType } from '../data/units';
import { CELL, cellAt, CELLS, cellX, cellZ, GRID, heightAt, ORE_SPOTS, useMap, hasSea, landConnected } from '../map/terrain';
import { homesFor } from '../map/homes';
import { newCareer } from './career';
import { placeHouses } from './houses';
import { STRIKE_VIEW } from '../data/powers';
import { type MissileKind, MISSILES } from '../data/missiles';
import { missileAt } from './missiles';
import { footprint, gridChanged } from './pathing';
import { reserveSites } from './reserve';
import type { AiState, Building, Entity, PerTeam, Team, Unit, World } from './types';
import { perTeam } from './types';

/** Fester Zeitschritt der Simulation in Sekunden. */
export const TICK = 1 / 30;
export const AIR_HEIGHT = 7;
/** Fallgeschwindigkeit am Schirm oder am Seil. Am Seil wird kurz vor dem Boden gebremst. */
export const fallRate = (u: Unit): number => (u.onRope ? TRANSPORT.ropeSpeed * clamp(u.fall / TRANSPORT.brakeBelow, 0.35, 1) : AIRDROP.fallSpeed);

const startCooldowns = (): Record<PowerType, number> =>
  Object.fromEntries(POWER_TYPES.map((p) => [p, POWERS[p].firstReady])) as Record<PowerType, number>;

/** Leere Welt ohne Einheiten und Gebäude. */
/** `sides`: Bündnis je Seite, die Länge bestimmt, wie viele mitspielen. */
export function createWorld(difficulty: Difficulty, seed: number, map: MapType = 'rotfels', sides: readonly number[] = [0, 1]): World {
  useMap(map);
  const n = sides.length;
  const homes = homesFor(map, sides);
  const each = <T>(make: () => T): PerTeam<T> => perTeam(n, make);
  const w: World = {
    teams: perTeam(n, (t) => t),
    sides: perTeam(n, (t) => sides[t]!),
    homes: perTeam(n, (t) => homes[t]!),
    difficulty,
    map,
    generals: each(() => null),
    countries: each(() => 'syndikat' as const),
    colors: perTeam(n, (t) => DEFAULT_COLORS[t]!),
    speed: 1,
    daytime: 'tag',
    careers: each(newCareer),
    rng: new Rng(seed),
    time: 0,
    result: 0,
    sandbox: false,
    creative: false,
    mission: null,
    challenge: null,
    truce: 0,
    units: [],
    buildings: [],
    houses: [],
    wrecks: [],
    captives: [],
    projectiles: [],
    bombs: [],
    interceptors: [],
    repairFields: [],
    superStrikes: [],
    scans: [],
    variety: null,
    towns: [],
    hazards: [],
    smokes: [],
    patrols: [],
    hazardIn: 0,
    upgrades: each(() => []),
    ore: ORE_SPOTS.map((o) => ({ cell: o.cell, x: cellX(o.cell), z: cellZ(o.cell), amount: o.amount, max: o.amount, growing: 0 })),
    money: each(() => RULES.startMoney),
    power: each(() => ({ made: 0, used: 0 })),
    cooldowns: each(startCooldowns),
    kills: each(() => 0),
    earned: each(() => 0),
    losses: each(() => 0),
    ai: each(() => null),
    occupied: new Int32Array(CELLS),
    solid: new Uint8Array(CELLS),
    solidSea: new Uint8Array(CELLS),
    gateAt: new Uint8Array(CELLS),
    gates: 0,
    nearBlocked: new Uint8Array(CELLS),
    narrow: new Uint8Array(CELLS),
    nearShore: new Uint8Array(CELLS),
    straits: new Uint8Array(CELLS),
    fields: new Map(),
    incoming: new Map(),
    focus: new Map(),
    // Das Gelände ist von Anfang an bekannt, Gegner zeigen sich erst im Sichtfeld
    ...sightFor([0], 0),
    revealAll: false,
    marchIn: 0,
    nextId: 1,
    visionIn: 0,
    lastAlarm: -99,
    emit: () => {},
  };
  // Fels und Wasser stehen schon ohne ein einziges Gebäude im Weg
  gridChanged(w);
  return w;
}

/** Gehören beide zusammen? Man selbst zählt dazu. */
export const allied = (w: World, a: Team, b: Team): boolean => w.sides[a] === w.sides[b];

/** Spielstil ziehen. Was zum Fachgebiet des Generals passt, kommt öfter. */
function drawStyle(w: World, team: Team): StyleType {
  const general = w.generals[team];
  const taste = (general && AI.styleFor[general]) || {};
  // Wo es viel Wasser gibt, kommt die Seemacht besonders oft
  const weight = (s: StyleType): number => (SEA_STYLES.includes(s) ? (hasSea ? (landConnected ? 1.5 : 4) : 0) : (taste[s] ?? 1));
  let r = w.rng.next() * STYLE_TYPES.reduce((sum, s) => sum + weight(s), 0);
  return STYLE_TYPES.find((s) => (r -= weight(s)) < 0) ?? 'ausgewogen';
}

export function createAi(difficulty: Difficulty, style: StyleType = 'ausgewogen'): AiState {
  const d = DIFFICULTIES[difficulty];
  const s = STYLES[style];
  return {
    style,
    tactics: d.tactics,
    groups: [],
    support: null,
    nextWave: d.firstWave * s.first,
    waveSize: Math.max(3, Math.round(d.waveSize * s.size)),
    nextAirstrike: d.airstrikeEvery * AI.firstAirstrikeFactor,
    saving: false,
    alarm: null,
    noSite: {},
    nextRaid: d.firstWave * 0.8 * s.raid, nextFleet: d.oneFront?.fleet ?? 0,
  };
}

/** In der Friedenszeit plant der Computer keine Angriffe, danach lässt er sich noch einen Augenblick Zeit. */
function afterTruce(ai: AiState, truce: number, rank: number): AiState {
  if (!truce) return ai;
  const start = truce + TRUCE.grace + rank * TRUCE.stagger;
  ai.nextWave = Math.max(ai.nextWave, start);
  ai.nextAirstrike = Math.max(ai.nextAirstrike, start);
  ai.nextRaid = Math.max(ai.nextRaid, start);
  ai.nextFleet = Math.max(ai.nextFleet, start);
  return ai;
}

/** Herrscht gerade Friedenszeit? */
export const atPeace = (w: World): boolean => w.time < w.truce;

/** Einstellungen vor dem Start. Ohne Angabe gelten die Vorgaben. */
export interface MatchSetup {
  daytime?: Daytime;
  money?: number;
  colors?: readonly TeamColor[];
  /** Bündnis je Seite. Ohne Angabe kämpft jeder für sich. */
  sides?: readonly number[];
  speed?: number;
  map?: MapType;
  /** Jede Runde anders: zufällige Startplätze und Spielstile des Computers. */
  varied?: boolean;
  /** Selbst gewählte Startplätze je Seite, als Nummer auf der Karte. */
  picks?: readonly (number | null)[];
  /** Ereignisse auf der Karte und Siegziel. */
  events?: boolean;
  goal?: VictoryType;
  /** Friedenszeit in Sekunden. */
  truce?: number;
  /** Feldschlacht mit Armeen dieser Größe. */
  battle?: BattleSize;
}

/** Neue Partie mit Startaufstellung. `aiTeams`: welche Seiten der Computer steuert. */
export function createMatch(
  difficulty: Difficulty, seed: number, aiTeams: readonly Team[] = [1], generals: readonly (GeneralType | null)[] = [null, null],
  countries: readonly CountryType[] = ['syndikat', 'syndikat'], { money = RULES.startMoney, colors = DEFAULT_COLORS, speed = 1, map = 'rotfels', daytime = 'tag', sides = countries.map((_, i) => i), varied = false, events = false, goal = 'vernichten', picks = [], truce = 0, battle }: MatchSetup = {},
): World {
  const n = countries.length;
  const w = createWorld(difficulty, seed, map, sides);
  if (varied) w.homes = perTeam(n, ((places) => (t: Team) => places[t]!)(homesFor(map, sides, w.rng, picks)));
  w.generals = perTeam(n, (t) => generals[t] ?? null);
  w.countries = perTeam(n, (t) => countries[t]!);
  w.money = perTeam(n, () => money);
  w.colors = perTeam(n, (t) => colors[t] ?? DEFAULT_COLORS[t]!);
  w.speed = speed;
  w.daytime = daytime;
  w.truce = truce;
  for (const team of w.teams) {
    const [x, z] = w.homes[team];
    const s = homeSide(w, team);
    spawnBuilding(w, 'hq', team, x - 2, z - 2, true);
    for (let i = 0; i < 4; i++) {
      spawnUnit(w, 'schuetze', team, (x + s * (4 + (i % 2) * 1.2)) * CELL, (z - s * (i - 1)) * CELL);
    }
    spawnUnit(w, 'fuchs', team, (x + s * 4) * CELL, (z - s * 4) * CELL);
    spawnUnit(w, 'bulldozer', team, (x - s * 0.5) * CELL, (z - s * 4.2) * CELL);
    if (aiTeams.includes(team)) w.ai[team] = afterTruce(createAi(difficulty, varied ? drawStyle(w, team) : undefined), truce, aiTeams.filter((t) => t < team && w.sides[t] === w.sides[team]).length);
  }
  placeHouses(w);
  reserveSites(w);
  foundTowns(w);
  if (events || goal !== 'vernichten') addVariety(w, events, goal);
  if (battle) drawUp(w, battle);
  updateVision(w);
  return w;
}

/** 1 = startet in der vorderen Hälfte (unten auf der Karte), −1 = hinten. Truppen und Angriffe richten sich danach aus. */
export const homeSide = (w: World, team: Team): 1 | -1 => (w.homes[team][1] * 2 >= GRID ? 1 : -1);
/** Blickrichtung zu Beginn: zur Kartenmitte. */
export const startHeading = (w: World, team: Team): number => Math.atan2(GRID / 2 - w.homes[team][0], GRID / 2 - w.homes[team][1]);

/** Täuschkörper je Flugzeug. */
export const flaresOf = (w: World, team: Team): number => FLARES.count + COUNTRIES[w.countries[team]].flares;

/** Werte einer Einheit dieser Seite, mit General, Land und Forschung. */
export const defOf = (w: World, team: Team, type: UnitType, load?: LoadType): UnitDef => unitFor(w.generals[team], type, w.countries[team], w.upgrades[team], load);
export const buildingDefOf = (w: World, team: Team, type: BuildingType): BuildingDef => buildingFor(w.generals[team], type, w.countries[team]);

export function spawnUnit(w: World, type: UnitType, team: Team, x: number, z: number, init: Partial<Unit> = {}): Unit {
  const def = defOf(w, team, type);
  const heading = init.heading ?? startHeading(w, team);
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
    probeX: x, probeZ: z, probeFor: 0, formation: '', march: null,
    target: null, passingTarget: null, burstLeft: 0, stun: 0,
    cooldown: 0, scanIn: w.rng.next() * 0.3, side: 1,
    lastHit: -99, calledAt: -99, xp: 0, rank: 0,
    cargo: 0, unloading: false, skipOre: -1, oreIndex: -1, buildId: 0, houseId: 0, workSpot: null, workLeft: 0, stayPut: false,
    guard: null, stance: 'frei', inWave: false, exit: null, hover: 1, fall: 0, onRope: false, strike: null, sortie: null, mounts: newMounts(def.mounts), occupants: [], dropping: false, dropIn: 0, landAt: null, ledUntil: 0, led: null, boost: '', helpUntil: 0, spotted: 0, squad: 0, healedAt: -99, refit: def.squadron ? -def.squadron.every * (def.squadron.count - 1) : 0,
    flares: def.armor === 'air' ? flaresOf(w, team) : 0, flareIn: 0, evade: 0,
    flight: def.jet
      ? { phase: 'fly', base: 0, slot: -1, ammo: def.jet.ammo, alt: cruiseOf(def), prevAlt: cruiseOf(def), reload: 0, away: false, loiter: FLIGHT.loiter, wing: null }
      : null,
    ...init,
  };
  w.units.push(unit);
  return unit;
}

/** Höchster Punkt des Geländes unter einem Quadrat. */
function topUnder(x: number, z: number, half: number): number {
  let top = -Infinity;
  for (let i = -4; i <= 4; i++) for (let k = -4; k <= 4; k++) top = Math.max(top, heightAt(x + (i / 4) * half, z + (k / 4) * half));
  return top;
}

/** Höhe, auf der jemand am Platz `b` steht: auf der ebenen Platte, daneben geht es sanft auf das Gelände über. */
export function floorAt(b: Building | undefined, x: number, z: number): number {
  const ground = heightAt(x, z);
  if (!b?.def.flat) return ground;
  const out = Math.max(Math.abs(x - b.x), Math.abs(z - b.z)) - (b.def.size * CELL) / 2;
  return out >= 6 ? ground : lerp(b.y, ground, Math.max(0, out) / 6);
}

/** Gebäude, das noch nicht auf der Karte steht. */
export function newBuilding(w: World, type: BuildingType, team: Team, cx: number, cz: number, done: boolean, facing: Facing = 0): Building {
  const def = buildingDefOf(w, team, type);
  const x = (cx + def.size / 2) * CELL;
  const z = (cz + def.size / 2) * CELL;
  const turret = startHeading(w, team);
  return {
    kind: 'building',
    id: w.nextId++,
    type, team, def,
    cellX: cx, cellZ: cz, facing, x, z, y: def.shore ? Math.max(0, heightAt(x, z)) : def.flat ? topUnder(x, z, (def.size * CELL) / 2) : heightAt(x, z),
    hp: done ? def.hp : def.hp * RULES.constructionStartHp, maxHp: def.hp,
    radius: def.size * CELL * 0.46, dead: false,
    done, progress: done ? 1 : 0,
    struckAt: -99, alertUntil: 0, alertFrom: 0, alerted: -99, queue: [], queueSquad: [], queueProgress: 0, rally: null, rallyInto: null, repairing: false, turretSpeed: 0, dock: 0,
    known: friendBits(w, team),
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
  for (const team of w.teams) {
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

/** Truppenlimit: nur der Computer hat eins. */
export const unitCap = (w: World, team: Team): number => (w.ai[team] ? RULES.unitCap[w.teams.length]! : Infinity);

export const lowPower = (w: World, team: Team): boolean => !w.creative && w.power[team].used > w.power[team].made;

export const hasBuilding = (w: World, team: Team, type: BuildingType, includeUnfinished = false): boolean =>
  w.buildings.some((b) => b.team === team && b.type === type && !b.dead && (includeUnfinished || b.done));

export function countUnits(w: World, team: Team, type?: UnitType): number {
  let n = 0;
  for (const u of w.units) if (u.team === team && !u.dead && (type ? u.type === type : !u.def.crew && !u.def.hauler)) n++;
  // Wer in einem Haus, Bunker oder Fahrzeug sitzt, zählt weiter mit.
  for (const h of [...w.houses, ...w.buildings, ...w.units]) {
    if (h.team === team && !h.dead && h.occupants.length) n += type ? h.occupants.filter((o) => o.type === type).length : h.occupants.length;
  }
  return n;
}

/** Einheiten in allen Warteschlangen einer Seite. */
export const countQueued = (w: World, team: Team): number =>
  w.buildings.reduce((n, b) => n + (b.team === team ? b.queue.length : 0), 0);

/** Sichtfelder für diese Menschen. Anfangs ist alles erkundet, aber nichts zu sehen. */
function sightFor(humans: Team[], viewer: Team): Pick<World, 'humans' | 'visions' | 'vision' | 'viewer'> {
  const visions = humans.map(() => new Uint8Array(CELLS).fill(1));
  return { humans, visions, viewer, vision: visions[Math.max(0, humans.indexOf(viewer))]! };
}

/** Legt fest, wer von Menschen gespielt wird und welche Seite an diesem Gerät sitzt. */
export function seatHumans(w: World, humans: Team[], viewer: Team): void {
  Object.assign(w, sightFor(humans, viewer));
  for (const b of w.buildings) b.known = friendBits(w, b.team);
  updateVision(w);
}

/** Hat diese Seite gewonnen? `result` ist aus Sicht des ersten Bündnisses gezählt. */
export const wonBy = (w: World, team: Team): boolean => (w.result > 0) === (w.sides[team] === w.sides[0]) && w.result !== 0;

export const isHuman = (w: World, team: Team): boolean => w.humans.includes(team);
/** Seiten der Menschen, die dieses Gebäude von Anfang an kennen, ein Bit je Seite. */
const friendBits = (w: World, team: Team): number => w.humans.reduce<number>((bits, h) => bits | (allied(w, team, h) ? 1 << h : 0), 0);
/** Kennt jeder: neutrale Häuser und Superwaffen. */
export const KNOWN_TO_ALL = 0xffff;
const visionOf = (w: World, team: Team): Uint8Array => w.visions[w.humans.indexOf(team)] ?? w.vision;

export const isVisibleAt = (w: World, x: number, z: number): boolean => w.revealAll || w.vision[cellAt(x, z)] === 2;

/** Sieht dieser Mensch das Objekt? Ohne Angabe der an diesem Gerät. Entdeckte Gebäude bleiben sichtbar. */
export function isSeen(w: World, e: Entity, team: Team = w.viewer): boolean {
  if (w.revealAll || allied(w, e.team, team)) return true;
  const v = visionOf(w, team);
  return e.kind === 'building' ? (e.known & (1 << team)) !== 0 || footprint(e).some((c) => v[c] === 2) : v[cellAt(e.x, e.z)] === 2 || e.spotted > w.time;
}

/** Abstand bis zum Rand des Ziels. */
export const distanceTo = (from: { x: number; z: number }, to: Entity): number =>
  to.kind === 'building'
    // Gebäude sind eckig: Es zählt der Weg bis zur Wand, auch schräg über die Ecke
    ? Math.hypot(Math.max(0, Math.abs(from.x - to.x) - to.radius), Math.max(0, Math.abs(from.z - to.z) - to.radius))
    : Math.hypot(from.x - to.x, from.z - to.z) - to.radius * 0.5;

/** Wer zuschlägt, sieht das Ziel kurz vor bis kurz nach dem Einschlag. `seconds`: bis zum ersten Treffer, `lasts`: bis zum letzten. */
export function watchStrike(w: World, team: Team, x: number, z: number, radius: number, seconds: number, lasts = 0): void {
  const wait = Math.max(0, seconds - STRIKE_VIEW.before);
  w.scans.push({ team, x, z, radius: radius + STRIKE_VIEW.margin, wait, t: seconds - wait + lasts + STRIKE_VIEW.after, strike: true });
}

/** Sichtfelder der Menschen neu berechnen. */
export function updateVision(w: World): void {
  w.humans.forEach((team, i) => look(w, team, w.visions[i]!));
}

function look(w: World, team: Team, v: Uint8Array): void {
  for (let i = 0; i < CELLS; i++) if (v[i] === 2) v[i] = 1;
  const reveal = (e: { x: number; z: number }, sight: number): void => {
    const cx = Math.floor(e.x / CELL);
    const cz = Math.floor(e.z / CELL);
    const r = Math.ceil(sight);
    const r2 = (sight + 0.5) * (sight + 0.5);
    for (let z = Math.max(0, cz - r); z <= Math.min(GRID - 1, cz + r); z++) {
      // Für jede Zeile gleich ausrechnen, wie weit der Kreis dort reicht, statt jede Zelle zu prüfen
      const half = Math.floor(Math.sqrt(Math.max(0, r2 - (z - cz) * (z - cz))));
      if ((z - cz) * (z - cz) > r2) continue;
      v.fill(2, z * GRID + Math.max(0, cx - half), z * GRID + Math.min(GRID - 1, cx + half) + 1);
    }
  };
  for (const u of w.units) if (allied(w, u.team, team)) reveal(u, u.def.sight);
  for (const b of w.buildings) if (allied(w, b.team, team)) reveal(b, b.done ? (b.type === 'mauer' && b.occupants.length ? WALLS.sight : b.def.sight) : RULES.constructionSight);
  for (const h of w.houses) if (allied(w, h.team, team) && h.occupants.length) reveal(h, h.def.sight);
  for (const b of w.buildings) if (!(b.known & (1 << team)) && footprint(b).some((c) => v[c] === 2)) b.known |= 1 << team;
  // Satellit und Aufklärung zeigen nur für kurze Zeit, gemerkt wird davon nichts
  for (const s of w.scans) if (!s.wait && allied(w, s.team, team)) reveal(s, s.radius / CELL);
  // Unter schweren eigenen Raketen sieht man die Strecke
  for (const b of w.bombs) {
    if (!b.path || b.t > b.path.seconds || MISSILES[b.kind as MissileKind].size < 2.4 || !allied(w, b.team, team)) continue;
    const [x, , z] = missileAt(b, b.t);
    reveal({ x, z }, STRIKE_VIEW.rider / CELL);
  }
}

export const findEntity = (w: World, id: number): Entity | undefined =>
  w.units.find((u) => u.id === id && !u.dead) ?? [...w.buildings, ...w.houses].find((b) => b.id === id && !b.dead);
