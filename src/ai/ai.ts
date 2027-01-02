/** Computergegner. Er sieht die ganze Karte, spielt aber nur mit denselben Befehlen wie der Mensch. */
import { useFieldcraft } from './fieldcraft';
import { announce, armyNext, armyReady, launchArmy } from './army';
import { loadsOf, type LoadType } from '../data/loadouts';
import { isWall } from '../sim/walls';
import { TOWN_HOLD } from '../data/city';
import { EVENT_RULES, STYLES, ZONES } from '../data/variety';
import type { Entity } from '../sim/types';
import { AI } from '../data/ai';
import { COUNTRIES } from '../data/countries';
import { UNITS } from '../data/units';
import { BUILDINGS, type BuildingType } from '../data/buildings';
import { hasBuildingType, hasUnit } from '../data/generals';
import { UPGRADES } from '../data/upgrades';
import { EMP, FIELD_REPAIR, powerRadius, powersOf, type PowerType } from '../data/powers';
import { TRUCE } from '../data/match';
import { ATOM_PRICE, SUPERWEAPON_CHARGE, SUPERWEAPONS } from '../data/superweapons';
import type { UnitType } from '../data/units';
import { MEND, RULES } from '../data/rules';
import { mendsAt } from '../sim/mend';
import { DIFFICULTIES } from '../data/difficulty';
import { CELL, cellAt, cellX, cellZ, GRID, hasSea, landConnected, SEA_CELLS, WORLD } from '../map/terrain';
import { freeCellNear, onWater } from '../sim/pathing';
import { openSlots } from '../sim/jets';
import { flies, swims } from '../sim/units';
import { buildersOf } from '../sim/builders';
import { onReserve } from '../sim/reserve';
import { canPlace, roughPlaces } from '../sim/placement';
import { execute, whyNotResearch } from '../sim/commands';
import { RAMP, SHIELDS } from '../data/missiles';
import { loadedRamps } from '../sim/missiles';
import { superweaponOf, weaponCentre } from '../sim/superweapons';
import { isInfantry, ownerOf } from '../sim/houses';
import { flyTroops } from './airlift';
import { landingCraft, landTroops } from './landing';
import { fortify } from './fortify';
import { attacks, mayAttack, mayJoin, strikeFilter, watchFront } from './turns';
import { defend, direct, launch, mainFoe, strengthOf, timing, threat } from './tactics';
import type { AiState, Building, House, Team, Unit, World } from '../sim/types';
import { allied, buildingDefOf, countUnits, defOf, hasBuilding, lowPower } from '../sim/world';

const ids = (list: { id: number }[]): number[] => list.map((e) => e.id);

/** Wird einmal pro Sekunde für jede Seite aufgerufen. */
export function think(w: World, team: Team): void {
  const ai = w.ai[team];
  if (!ai) return;
  const own = w.buildings.filter((b) => b.team === team && !isWall(b));
  const enemy = w.buildings.filter((b) => !allied(w, b.team, team) && !isWall(b));
  const base = own.find((b) => b.type === 'hq') ?? own[0];
  if (!base) return;

  watchFront(w, team);
  planEconomy(w, team, ai, own, base);
  for (const b of own) {
    if (b.done && !b.repairing && b.hp < b.maxHp * AI.repairBelow && w.money[team] > AI.repairMinMoney) {
      execute(w, team, { type: 'repair', buildings: [b.id], on: true });
    }
  }
  fortify(w, team, ai, own, base);
  commandArmy(w, team, ai, base, enemy);
  useFieldcraft(w, team, base);
  spendPoints(w, team);
  study(w, team);
  if (!keepsPeace(w)) {
    flyTroops(w, team, ai, enemy);
    landTroops(w, team, ai, base, enemy);
    callAirstrike(w, team, ai, enemy);
    usePowers(w, team);
    fireSuperweapon(w, team, enemy);
    fireMissiles(w, team, enemy);
    sendEngineers(w, team, enemy);
  }
  sendScouts(w, team);
}

/** Friedenszeit und die Schonfrist danach: Der Computer baut nur auf und verteidigt sich. */
const keepsPeace = (w: World): boolean => w.truce > 0 && w.time < w.truce + TRUCE.grace;

/** Die erste Welle ist begrenzt, sonst käme nach langer Aufbauzeit gleich die ganze Armee auf einmal. */
function firstForce(w: World, ai: AiState, home: Unit[]): Unit[] {
  if (ai.struck) return home;
  ai.struck = true;
  return home.slice(0, DIFFICULTIES[w.difficulty].firstMost);
}

/** Verbesserungen erforschen, wenn Geld übrig ist. */
function study(w: World, team: Team): void {
  const next = AI.research.find((u) => !w.upgrades[team].includes(u));
  if (next && w.money[team] > UPGRADES[next].cost + AI.researchReserve && !whyNotResearch(w, team, next)) execute(w, team, { type: 'research', upgrade: next });
}

/** Pioniere laufen los, sobald eine Welle beim Gegner kämpft und die Verteidiger beschäftigt sind. */
function sendEngineers(w: World, team: Team, enemy: Building[]): void {
  const free = w.units.filter((u) => u.team === team && u.def.captures && u.order === 'idle');
  const front = w.units.find((u) => u.team === team && u.inWave && u.target?.kind === 'building');
  if (!free.length || !front) return;
  const target = nearest(enemy.filter((b) => b.done && !b.def.weapon), front.x, front.z);
  if (target) execute(w, team, { type: 'capture', units: ids(free), target: target.id });
}

/** Liegt tiefes Wasser in der Nähe der Basis? */
function seaIsNear(w: World, team: Team): boolean {
  const [hx, hz] = w.homes[team];
  const r = AI.shoreNear;
  for (let z = Math.max(0, hz - r); z < Math.min(GRID, hz + r); z += 2) for (let x = Math.max(0, hx - r); x < Math.min(GRID, hx + r); x += 2) if (SEA_CELLS[z * GRID + x]) return true;
  return false;
}

/** Nächstes Gebäude laut Bauplan, dazu die Position im Plan. */
function nextBuilding(w: World, team: Team, ai: AiState, own: Building[]): { type: BuildingType | null; index: number } {
  const sites = own.filter((b) => !b.done).length;
  if (sites && sites >= buildersOf(w, team).length) return { type: null, index: 0 };
  if (!hasBuilding(w, team, 'hq', true)) return { type: 'hq', index: 0 };
  const planned = new Map<BuildingType, number>();
  let index = 0;
  const general = w.generals[team];
  const plan = [...(STYLES[ai.style].plan ?? AI.buildPlan)].filter((t) => hasBuildingType(t, w.countries[team])).filter((t) => t !== 'waffe' || (general && DIFFICULTIES[w.difficulty].superweapon));
  // Am Meer kommt früh ein Hafen dazu, auf Inseln auch ein zweiter Flughafen.
  if (hasSea) plan.splice(plan.indexOf(!landConnected ? 'kaserne' : seaIsNear(w, team) ? 'fabrik' : 'labor') + 1, 0, 'werft');
  // Seemacht: Der zweite Hafen kommt gleich nach dem Labor
  if (hasSea && (STYLES[ai.style].navy ?? 1) > 1.2) plan.splice(plan.indexOf('labor') + 1, 0, 'werft');
  if (!landConnected) plan.splice(plan.indexOf('labor') + 1, 0, 'flugfeld');
  // Transportflugzeuge: auf Inseln der wichtigste Weg zum Gegner, sonst ein zweites Standbein
  if (DIFFICULTIES[w.difficulty].raids || !landConnected) plan.splice(Math.min(plan.length, landConnected ? AI.airlift.after : AI.airlift.afterIsland), 0, 'frachthof');
  if (general) {
    // Was das Fachgebiet braucht, kommt gleich nach der Fabrik, Verstärkung dafür nach dem Labor
    const { early, more } = AI.focus[general];
    for (const type of early) {
      const at = plan.indexOf(type);
      if (at < 0 || at === plan.indexOf('fabrik') + 1) continue;
      plan.splice(at, 1);
      plan.splice(plan.indexOf('fabrik') + 1, 0, type);
    }
    for (const type of more) if (plan.filter((t) => t === type).length < 2) plan.splice(Math.max(plan.indexOf('labor'), plan.indexOf('raffinerie', plan.indexOf('raffinerie') + 1)) + 2, 0, type);
  }
  // Startrampen baut nur, wer auch Superwaffen haben darf
  // Gefängnis: lohnt sich erst, wenn schon gekämpft wurde
  if (plan.length > AI.jailAfter) plan.splice(AI.jailAfter, 0, 'gefaengnis');
  if (DIFFICULTIES[w.difficulty].superweapon) plan.splice(general === 'artillerie' ? Math.min(plan.length, plan.lastIndexOf('labor') + 3) : plan.length, 0, 'rampe');
  for (const type of plan) {
    const count = (planned.get(type) ?? 0) + 1;
    planned.set(type, count);
    if ((ai.noSite[type] ?? 0) > w.time) {
      index++;
      continue;
    }
    if (own.filter((b) => b.type === type).length < count) break;
    index++;
  }
  if (lowPower(w, team) && hasBuilding(w, team, 'kraftwerk')) return { type: 'kraftwerk', index };
  // Gegen feindliche Flugzeuge braucht es Flugabwehr, die übrigen Türme treffen nur am Boden.
  const planes = enemyAircraft(w, team);
  const guns = own.filter((b) => b.type === 'flak').length;
  if (index >= AI.alwaysSaveSteps && guns < Math.min(AI.airDefenceMax, Math.ceil(planes / AI.airDefencePer))) return { type: 'flak', index };
  if (index >= AI.alwaysSaveSteps) for (const type of ['abfang', 'pak'] as const) {
    const { per, most, against } = AI.answers[type];
    const danger = [...w.units, ...w.buildings].filter((e) => !e.dead && !allied(w, e.team, team) && against.includes(e.type)).length;
    if ((ai.noSite[type] ?? 0) <= w.time && own.filter((b) => b.type === type).length < Math.min(most, type === 'abfang' ? Math.ceil(danger / per) : Math.floor(danger / per))) return { type, index };
  }
  return { type: plan[index] ?? null, index };
}

/** Lohnt sich das Fachgebiet gerade? 1 = voll, weniger, je mehr der Gegner genau dagegen aufgestellt hat. */
export function focusValue(w: World, team: Team): number {
  const general = w.generals[team];
  if (!general) return 1;
  const against = AI.counter.against[general];
  let count = 0;
  for (const u of w.units) if (!u.dead && !allied(w, u.team, team) && against.includes(u.type)) count++;
  for (const b of w.buildings) if (b.done && !b.dead && !allied(w, b.team, team) && against.includes(b.type)) count++;
  const foes = Math.max(1, w.teams.filter((t) => !allied(w, t, team)).length);
  return Math.max(AI.counter.least, 1 - (count / foes) * AI.counter.each);
}

/** Eine Flotte ohne Träger spart auf einen. Auf Karten mit Landweg erst, wenn genug Truppen stehen. */
function wantsCarrier(w: World, team: Team): boolean {
  if (!DIFFICULTIES[w.difficulty].tactics || w.battle || !hasBuilding(w, team, 'labor') || !hasUnit(w.generals[team], 'traeger', w.countries[team])) return false;
  return !countUnits(w, team, 'traeger') && w.units.filter((u) => u.team === team && swims(u) && u.def.weapon).length >= AI.carrierGroup.from;
}

/** Spart die Seite gerade für ihr Fachgebiet? Dann das Gebäude, das zuerst bedient wird. */
function savingFor(w: World, team: Team, own: Building[], armed: number): BuildingType | null {
  if (wantsCarrier(w, team) && armed >= AI.carrierGroup.guard && own.some((b) => b.type === 'werft' && b.done && !b.queue.length) && !threat(w, team)?.own) return 'werft';
  const general = w.generals[team];
  if (!general) return null;
  const { producer, units, most, escort, reserve } = AI.focus[general];
  if (armed < escort || w.money[team] > reserve + AI.saveReserve || focusValue(w, team) <= AI.counter.least) return null;
  const have = w.units.filter((u) => u.team === team && !u.dead && units.includes(u.type)).length;
  return have < most && own.some((b) => b.type === producer && b.done && !b.queue.length) ? producer : null;
}

/** Raketenwerfer auf der anderen Seite. */
export const launchersOf = (w: World, team: Team): number => w.units.filter((u) => !u.dead && !allied(w, u.team, team) && (u.def.weapon?.kind === 'salvo' || u.def.weapon?.kind === 'ballistic')).length;
const enemyAircraft = (w: World, team: Team): number => w.units.filter((u) => !allied(w, u.team, team) && u.def.armor === 'air').length;

function planEconomy(w: World, team: Team, ai: AiState, own: Building[], base: Building): void {
  const { type: wanted, index } = nextBuilding(w, team, ai, own);
  const wantedCost = wanted ? buildingDefOf(w, team, wanted).cost : 0;
  if (wanted && w.money[team] >= wantedCost) {
    const site = findSite(w, team, wanted, base);
    if (site) execute(w, team, { type: 'build', building: wanted, x: site[0], z: site[1], ...(BUILDINGS[wanted].hub && { facing: w.sites?.[team]?.[2] ?? 0 }) });
    else ai.noSite[wanted] = w.time + AI.siteRetry;
  }
  // Für die Waffenzentrale wird gespart, sobald genug Truppen da sind.
  const armed = w.units.filter((u) => u.team === team && u.def.weapon).length;
  const save = wanted !== null && (index < AI.alwaysSaveSteps || ai.saving || (wanted === 'waffe' && armed >= AI.superweaponArmy));
  if (w.rng.next() < AI.saveToggleChance) ai.saving = !ai.saving;

  // Ohne Bulldozer steht alles still, deshalb geht er vor.
  const builders = buildersOf(w, team).length;
  const wantedBuilders = hasBuilding(w, team, 'fabrik') ? AI.buildersWithFactory : 1;
  const hq = own.find((b) => b.type === 'hq' && b.done);
  if (hq && !hq.queue.length && builders < wantedBuilders) execute(w, team, { type: 'train', unit: 'bulldozer' });
  if (!builders && hq && !hq.queue.length) return;

  const style = STYLES[ai.style];
  const general = w.generals[team] ?? 'keiner';
  const harvesters = countUnits(w, team, 'sammler');
  const refineries = own.filter((b) => b.type === 'raffinerie' && b.done).length;
  const infantry = w.units.filter((u) => u.team === team && u.def.armor === 'infantry').length;
  const vehicles = w.units.filter((u) => u.team === team && u.def.weapon && u.def.armor !== 'infantry').length;
  const first = savingFor(w, team, own, armed);
  const favourite = w.generals[team] && AI.focus[w.generals[team]!].producer;
  for (const b of [...own].sort((p, q) => Number(q.type === favourite) - Number(p.type === favourite))) {
    if (!b.done || b.queue.length) continue;
    if (
      b.type === 'fabrik' &&
      harvesters < refineries * AI.harvestersPerRefinery &&
      !own.some((q) => q.queue.includes('sammler'))
    ) {
      execute(w, team, { type: 'train', unit: 'sammler' });
      continue;
    }
    if (save && w.money[team] < wantedCost + AI.saveReserve) continue;
    if (first && b.type !== first) continue;
    if (b.type === 'kaserne') {
      const limit = !landConnected ? AI.islandGarrison : hasBuilding(w, team, 'fabrik')
        ? (AI.infantryBase + vehicles * AI.infantryPerVehicle) * style.infantry + (ai.tactics && armyNext(w, ai) ? AI.tactics.army.infantry : 0)
        : AI.infantryWithoutFactory;
      // Wer Transportflugzeuge hat, braucht Leute zum Einsteigen
      if (infantry < limit + (hasBuilding(w, team, 'frachthof') ? (landConnected ? AI.airlift.landExtra : AI.airlift.extra) : 0)) {
        const allowed = Object.entries(AI.infantry).filter(([t]) => countUnits(w, team, t as UnitType) < (AI.infantryMost[t as UnitType] ?? Infinity));
        execute(w, team, { type: 'train', unit: pick(w, team, Object.fromEntries(allowed)) });
      }
    }
    if (b.type === 'werft') {
      const ships = w.units.filter((u) => u.team === team && u.def.armor === 'ship').length;
      const extras = (COUNTRIES[w.countries[team]].extra ?? []).filter((t) => UNITS[t].builtAt === 'werft').map((t) => [t, AI.special[t] ?? 20] as const);
      const open = Object.fromEntries([...Object.entries(AI.ships), ...extras].filter(([t]) => countUnits(w, team, t as UnitType) < (defOf(w, team, t as UnitType).limit ?? Infinity)));
      if (first === 'werft') {
        execute(w, team, { type: 'train', unit: 'traeger' });
        continue;
      }
      const boats = landingCraft(w, team).length;
      if (!landConnected && boats < AI.landing.boats && ships - boats >= AI.landing.after * (boats + 1)) execute(w, team, { type: 'train', unit: 'landungsboot' });
      else if (ships - boats < Math.round(AI.fleetMost * (style.navy ?? 1) * DIFFICULTIES[w.difficulty].fleet)) execute(w, team, { type: 'train', unit: pick(w, team, open) });
      continue;
    }
    // Einheit, die nur dieses Land hat
    const { special, extra = [] } = COUNTRIES[w.countries[team]];
    const unique = Object.fromEntries([...(special ? [special] : []), ...extra].filter((t) => UNITS[t].builtAt === b.type).map((t) => [t, AI.special[t] ?? 20]));
    if (b.type === 'fabrik' && !landConnected && vehicles >= AI.islandGarrison + (landingCraft(w, team).length ? AI.landing.extra : 0)) continue;
    if (b.type === 'fabrik') {
      const flak = enemyAircraft(w, team) * AI.flakPerAircraft;
      execute(w, team, { type: 'train', unit: pick(w, team, { ...AI.vehicles[general], ...unique, taifun: AI.taifun, stachel: flak, ...(countUnits(w, team, 'schirm') < AI.catchers.most && { schirm: launchersOf(w, team) * AI.catchers.perLauncher }), ...(countUnits(w, team, 'kuppel') < 2 && { kuppel: flak * AI.farDefenceShare }) }) });
    }
    if (b.type === 'flugfeld' && w.units.filter((u) => u.team === team && u.def.armor === 'air' && !u.def.crew && !u.def.hauler).length < AI.aircraftMax[general] * (landConnected ? 1 : 2) * style.aircraft) {
      const planes = w.units.filter((u) => u.team === team && u.def.armor === 'air' && !u.def.crew && !u.def.hauler).length;
      // Nach den ersten Flugzeugen kommt eine Aufklärungsdrohne dazu
      const scout = planes >= AI.scoutAfter && !countUnits(w, team, 'spaeher');
      execute(w, team, { type: 'train', unit: scout ? 'spaeher' : pick(w, team, Object.fromEntries(Object.entries({ ...AI.aircraft[general], ...unique }).filter(([t]) => !UNITS[t as UnitType].jet || openSlots(w, team, (j) => UNITS[j].jet !== undefined) > 0))) });
    }
  }
}

/** Aufklärungsdrohnen kreisen abwechselnd über dem Vorfeld der Gegner. */
function sendScouts(w: World, team: Team): void {
  for (const u of w.units) {
    if (u.team !== team || u.type !== 'spaeher' || u.dead || u.order !== 'idle' || w.rng.next() > AI.scoutMoves) continue;
    const foes = w.teams.filter((t) => !allied(w, t, team) && w.buildings.some((b) => b.team === t && !b.dead));
    const foe = foes[Math.floor(w.rng.next() * foes.length)];
    if (foe === undefined) return;
    const [from, to] = [w.homes[team], w.homes[foe]];
    const share = AI.scoutReach[0] + w.rng.next() * (AI.scoutReach[1] - AI.scoutReach[0]);
    const aside = w.rng.centered() * AI.scoutAside;
    const [dx, dz] = [(to[0] - from[0]) * CELL, (to[1] - from[1]) * CELL];
    const length = Math.hypot(dx, dz) || 1;
    execute(w, team, { type: 'move', units: [u.id], x: from[0] * CELL + dx * share - (dz / length) * aside, z: from[1] * CELL + dz * share + (dx / length) * aside });
  }
}

/** Zieht eine Einheit nach Gewicht. Was noch nicht gebaut werden kann, fällt heraus. */
function pick(w: World, team: Team, weights: Partial<Record<UnitType, number>>): UnitType {
  const general = w.generals[team];
  const options = (Object.entries(weights) as [UnitType, number][]).filter(([type]) => {
    const { requires } = defOf(w, team, type);
    return hasUnit(general, type, w.countries[team]) && (!requires || hasBuilding(w, team, requires));
  });
  const { weights: taste } = STYLES[w.ai[team]?.style ?? 'ausgewogen'];
  const favour = general ? AI.focus[general].boost * focusValue(w, team) : 1;
  const wish = ([type, weight]: [UnitType, number]): number => weight * (taste[type] ?? 1) * (general && AI.focus[general].units.includes(type) ? favour : 1);
  let r = w.rng.next() * options.reduce((sum, o) => sum + wish(o), 0);
  for (const o of options) if ((r -= wish(o)) < 0) return o[0];
  return options[0]?.[0] ?? 'bulle';
}

/** Nächstes Gebäude der Liste, mit Zuschlag. Bei leerer Liste undefined. */
function nearest(list: Building[], x: number, z: number, extra: (b: Building) => number = () => 0): Building {
  let best = list[0]!;
  let bestScore = Infinity;
  for (const b of list) {
    const score = Math.hypot(b.x - x, b.z - z) + extra(b);
    if (score < bestScore) {
      bestScore = score;
      best = b;
    }
  }
  return best;
}

function commandArmy(w: World, team: Team, ai: AiState, base: Building, enemy: Building[]): void {
  if (!keepsPeace(w)) {
    commandJets(w, team, base);
    commandFleet(w, team, ai, enemy);
  }
  // Angeschlagene Truppen lassen sich zu Hause reparieren, statt halb kaputt wieder loszuziehen.
  const hurt = w.units.filter((u) => u.team === team && !u.inWave && u.order === 'idle' && !u.target && u.hp < u.maxHp * MEND.aiBelow && mendsAt(u));
  if (hurt.length) execute(w, team, { type: 'mend', units: ids(hurt) });
  const army = w.units.filter((u) => u.team === team && u.def.weapon && !u.flight && !swims(u));
  // Ohne Landweg greifen nur Hubschrauber und Drohnen an.
  // Wer eine Stellung bewacht, bleibt dort
  const home = army.filter((u) => !u.inWave && u.order !== 'guard' && u.order !== 'enter' && (landConnected || flies(u)));
  if (w.variety && landConnected && !w.battle) useChances(w, team, base, home);
  if (landConnected && !w.battle && !keepsPeace(w)) holdTowns(w, team, base, home);
  const send = (units: Unit[], x: number, z: number): void => {
    execute(w, team, { type: 'attackMove', units: ids(units), x, z });
  };

  if (ai.tactics) {
    const free = army.filter((u) => !u.inWave && !u.target && (u.order === 'idle' || u.order === 'attackMove') && (landConnected || flies(u)));
    if (free.length) defend(w, team, free);
  } else if (ai.alarm && w.time - ai.alarm.time < AI.alarmMemory) {
    const free = army.filter((u) => (u.order === 'idle' && !u.target) || (!u.inWave && u.order === 'attackMove'));
    if (free.length) send(free, ai.alarm.x, ai.alarm.z);
    ai.alarm = null;
  }
  if (!enemy.length) return;
  if (keepsPeace(w)) {
    if (landConnected) garrison(w, team, base, home);
    return;
  }
  const worth = (b: Building): number => -AI.targetValue[b.type];
  if (ai.tactics && landConnected) {
    // Zieht ein Verbündeter los, geht man mit, auch wenn die eigene Welle noch nicht voll ist
    const mates = mayJoin(w) && w.teams.some((t) => t !== team && allied(w, t, team) && w.ai[t]?.groups.some((g) => g.stage === 'anmarsch' && w.time - g.since < 12));
    const big = armyNext(w, ai);
    const enough = home.length >= ai.waveSize * (mates ? AI.tactics.joinShare : 1);
    const moment = timing(w, team, ai, home);
    if ((big ? armyReady(w, ai, home) && moment >= 0 : (moment > 0 && w.time > DIFFICULTIES[w.difficulty].firstWave * STYLES[ai.style].first || moment === 0 && enough) && (moment > 0 || w.time > ai.nextWave || (mates && w.time > ai.nextWave - DIFFICULTIES[w.difficulty].waveGap * 0.6))) && !ai.groups.some((g) => g.stage === 'anmarsch') && mayAttack(w, team)) {
      attacks(w, team);
      const foe = mainFoe(w, team);
      const theirs = enemy.filter((b) => b.team === foe);
      if (big) launchArmy(w, team, ai, base, theirs.length ? theirs : enemy, home);
      else launch(w, team, ai, base, theirs.length ? theirs : enemy, firstForce(w, ai, home));
      ai.waves = (ai.waves ?? 0) + 1;
      ai.waveSize = Math.min(AI.waveMax, ai.waveSize + AI.waveGrowth * STYLES[ai.style].growth);
      ai.nextWave = w.time + DIFFICULTIES[w.difficulty].waveGap * STYLES[ai.style].gap;
    }
    direct(w, team, ai, base, enemy);
    if (w.battle) return;
    raid(w, team, ai, home.filter((u) => !u.inWave));
    garrison(w, team, base, home.filter((u) => !u.inWave));
    return;
  }
  if (w.time > ai.nextWave && mayAttack(w, team) && home.length >= (landConnected ? ai.waveSize : Math.max(3, ai.waveSize * 0.4))) {
    const target = nearest(enemy, base.x, base.z, (b) => worth(b) + w.rng.next() * 30);
    const force = firstForce(w, ai, home);
    attacks(w, team);
    for (const u of force) u.inWave = true;
    send(force, target.x, target.z);
    ai.waveSize = Math.min(AI.waveMax, ai.waveSize + AI.waveGrowth * STYLES[ai.style].growth);
    ai.nextWave = w.time + DIFFICULTIES[w.difficulty].waveGap * STYLES[ai.style].gap;
  }
  retreat(w, team, ai, base, army);
  // Wer am Ziel angekommen ist, sucht sich das nächste Gebäude.
  for (const u of army) {
    if (!u.inWave || u.order !== 'idle' || u.target) continue;
    const target = nearest(enemy, u.x, u.z, (b) => worth(b) * 0.5);
    send([u], target.x, target.z);
  }
  if (!landConnected) return;
  raid(w, team, ai, home);
  garrison(w, team, base, home);
}

/** Die nächste Stadt besetzen und halten, sie liefert Fahrzeuge. Zieht ein Trupp dorthin, bleibt trotzdem genug für den Angriff übrig. */
function holdTowns(w: World, team: Team, base: Building, home: Unit[]): void {
  const free = home.filter((u) => u.order === 'idle' && !u.target && !flies(u) && !u.def.weapon!.minRange);
  if (free.length < TOWN_HOLD.guards + 2) return;
  const near = [...w.towns].sort((a, b) => Math.hypot(a.x - base.x, a.z - base.z) - Math.hypot(b.x - base.x, b.z - base.z));
  for (const town of near.slice(0, 2)) {
    if (town.team !== null && town.team !== team && allied(w, town.team, team)) continue;
    const guards = w.units.filter((u) => u.team === team && !u.dead && u.guard && Math.hypot(u.guard.x - town.x, u.guard.z - town.z) < 3).length;
    if (guards >= TOWN_HOLD.guards - 1) continue;
    const squad = free.sort((a, b) => Math.hypot(a.x - town.x, a.z - town.z) - Math.hypot(b.x - town.x, b.z - town.z)).slice(0, TOWN_HOLD.guards - guards);
    execute(w, team, { type: 'guard', units: ids(squad), x: town.x, z: town.z });
    return;
  }
}

/** Kisten einsammeln und Stellungen besetzen. */
function useChances(w: World, team: Team, base: Building, home: Unit[]): void {
  const { crates, zones } = w.variety!;
  const free = home.filter((u) => u.order === 'idle' && !u.target && !flies(u) && !u.def.weapon!.minRange);
  const take = (x: number, z: number, count: number): Unit[] => free.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).splice(0, count);
  for (const c of crates) {
    // Nur wenn noch niemand unterwegs ist und der Weg nicht viel weiter ist als für die anderen
    if (w.units.some((u) => u.team === team && Math.hypot(u.goalX - c.x, u.goalZ - c.z) < 6) || Math.hypot(base.x - c.x, base.z - c.z) > WORLD * 0.75) continue;
    const squad = take(c.x, c.z, EVENT_RULES.aiSquad);
    if (squad.length) execute(w, team, { type: 'attackMove', units: ids(squad), x: c.x, z: c.z });
  }
  for (const zone of [...zones].sort((a, b) => Math.hypot(a.x - base.x, a.z - base.z) - Math.hypot(b.x - base.x, b.z - base.z))) {
    const guards = w.units.filter((u) => u.team === team && u.guard && Math.hypot(u.guard.x - zone.x, u.guard.z - zone.z) < 3).length;
    const wanted = ZONES.guards - guards;
    if (wanted <= 0 || (guards && free.length < wanted)) continue;
    const squad = take(zone.x, zone.z, wanted);
    if (squad.length) execute(w, team, { type: 'guard', units: ids(squad), x: zone.x, z: zone.z });
  }
}

/** Die Flotte sammelt sich im Hafen und läuft gemeinsam gegen Ziele aus, die sie vom Wasser aus treffen kann. */
function commandFleet(w: World, team: Team, ai: AiState, enemy: Building[]): void {
  const fleet = w.units.filter((u) => u.team === team && swims(u) && u.def.weapon);
  if (!fleet.length) return;
  // Träger schicken ihre Jets über die ganze Karte, ohne den Hafen zu verlassen
  const allowed = strikeFilter(w, team);
  const reachable = allowed ? enemy.filter(allowed) : [];
  for (const u of fleet) {
    if (u.def.squadron && u.strike && !allowed) execute(w, team, { type: 'strike', units: [u.id] });
    if (!u.def.squadron || u.strike || !reachable.length) continue;
    const target = nearest(reachable, u.x, u.z, (b) => -AI.targetValue[b.type] * 0.8);
    execute(w, team, { type: 'strike', units: [u.id], target: target.id });
  }
  retireCarrier(w, team, fleet);
  const navy = STYLES[ai.style].navy ?? 1;
  const idle = fleet.filter((u) => u.order === 'idle' && !u.target && !u.def.squadron && !u.escort);
  const waiting = idle.filter((u) => !u.inWave);
  if (w.time > ai.nextFleet && mayAttack(w, team) && waiting.length >= Math.max(3, Math.round(AI.fleetFrom * navy * DIFFICULTIES[w.difficulty].fleet))) {
    sendCarrier(w, team, fleet, waiting, enemy);
    for (const u of waiting) u.inWave = true;
    attacks(w, team);
    ai.nextFleet = w.time + AI.fleetEvery;
  }
  const sailing = idle.filter((u) => u.inWave && !u.escort);
  if (!sailing.length) return;
  const [cx, cz] = [sailing.reduce((n, u) => n + u.x, 0) / sailing.length, sailing.reduce((n, u) => n + u.z, 0) / sailing.length];
  const ours = fleet.filter((u) => u.inWave).reduce((n, u) => n + strengthOf(u), 0);
  const hostile = w.units.filter((u) => !u.dead && !allied(w, u.team, team) && swims(u) && u.def.weapon);
  const closest = hostile.reduce<Unit | null>((a, b) => (!a || Math.hypot(b.x - cx, b.z - cz) < Math.hypot(a.x - cx, a.z - cz) ? b : a), null);
  const theirs = hostile.reduce((n, u) => n + strengthOf(u), 0);
  // Erst die feindliche Flotte. Ist sie klar unterlegen und weit weg, geht es gleich vor die Küste
  if (closest && (theirs > ours * AI.fleetIgnores || Math.hypot(closest.x - cx, closest.z - cz) < AI.fleetSees)) {
    execute(w, team, { type: 'attackMove', units: ids(sailing), x: closest.x, z: closest.z });
    return;
  }
  // Wer die See beherrscht, legt sich gemeinsam vor die Basis und beschießt sie
  const coast = enemy.map((b) => ({ b, shore: shoreDistance(w, b) })).filter(({ shore }) => shore < Infinity);
  if (!coast.length) return;
  const near = coast.filter(({ b, shore }) => shore - b.radius < AI.fleetReach);
  if (!near.length) {
    // Nichts in Reichweite: Dann liegt sie vor der nächsten Küste, sperrt die Zufahrt und schießt auf alles, was sich zeigt
    const { b } = coast.reduce((a, c) => (c.shore < a.shore ? c : a));
    const cell = onWater(true, () => freeCellNear(w, cellAt(b.x, b.z)));
    if (Math.hypot(cellX(cell) - cx, cellZ(cell) - cz) > 34) execute(w, team, { type: 'attackMove', units: ids(sailing), x: cellX(cell), z: cellZ(cell) });
    return;
  }
  const goal = near.reduce((a, b) => (Math.hypot(b.b.x - cx, b.b.z - cz) * 0.5 - AI.targetValue[b.b.type] * 0.6 + b.shore < Math.hypot(a.b.x - cx, a.b.z - cz) * 0.5 - AI.targetValue[a.b.type] * 0.6 + a.shore ? b : a));
  const able = sailing.filter((u) => u.def.weapon!.range > goal.shore + 3);
  if (able.length) execute(w, team, { type: 'attack', units: ids(able), target: goal.b.id });
  // Wer nicht so weit schießt, deckt die Großen
  const rest = sailing.filter((u) => !able.includes(u));
  const cell = onWater(true, () => freeCellNear(w, cellAt(goal.b.x, goal.b.z)));
  if (rest.length && Math.hypot(cellX(cell) - cx, cellZ(cell) - cz) > 30) execute(w, team, { type: 'attackMove', units: ids(rest), x: cellX(cell), z: cellZ(cell) });
}

/** Der Träger läuft mit seinen Geleitschiffen in Formation aus. Von dort fliegen die Jets kürzere Wege und kommen öfter. */
function sendCarrier(w: World, team: Team, fleet: Unit[], waiting: Unit[], enemy: Building[]): void {
  const C = AI.carrierGroup;
  const ship = fleet.find((u) => u.def.squadron && !u.inWave && u.hp > u.maxHp * 0.8);
  if (!ship || !DIFFICULTIES[w.difficulty].tactics) return;
  const rank = (u: Unit): number => (u.type === 'kreuzer' ? 0 : u.type === 'zerstoerer' ? 1 : u.type === 'patrouille' ? 2 : 3);
  const escorts = [...waiting].sort((a, b) => rank(a) - rank(b)).slice(0, Math.min(C.escorts, Math.ceil(waiting.length / 2)));
  // Abstand hält er zur Küste und zu feindlichen Schiffen
  const goal = [...enemy, ...w.units.filter((u) => !u.dead && swims(u) && u.def.weapon && !allied(w, u.team, team))].reduce((a, b) => (Math.hypot(b.x - ship.x, b.z - ship.z) < Math.hypot(a.x - ship.x, a.z - ship.z) ? b : a));
  const way = Math.hypot(goal.x - ship.x, goal.z - ship.z);
  const k = Math.min(C.way, Math.max(0, 1 - C.off / way));
  if (k < 0.1 || !escorts.length) return;
  const cell = onWater(true, () => freeCellNear(w, cellAt(ship.x + (goal.x - ship.x) * k, ship.z + (goal.z - ship.z) * k)));
  const group = [ship, ...escorts];
  for (const u of group) u.inWave = true;
  execute(w, team, { type: 'formation', units: ids(group), on: true, shape: C.shape });
  execute(w, team, { type: 'move', units: ids(group), x: cellX(cell), z: cellZ(cell) });
  announce(w, team, 'flotte', ship, group.length);
  for (const u of escorts) waiting.splice(waiting.indexOf(u), 1);
}

/** Schwer getroffen: Der Verband kehrt zum Hafen zurück. */
function retireCarrier(w: World, team: Team, fleet: Unit[]): void {
  for (const ship of fleet) {
    if (!ship.def.squadron || !ship.inWave || ship.hp > ship.maxHp * AI.carrierGroup.home) continue;
    ship.inWave = false;
    const port = w.buildings.find((b) => b.team === team && b.type === 'werft' && !b.dead) ?? w.buildings.find((b) => b.team === team && b.type === 'hq' && !b.dead);
    if (!port || execute(w, team, { type: 'mend', units: [ship.id] }) === '') continue;
    const cell = onWater(true, () => freeCellNear(w, cellAt(port.x, port.z)));
    execute(w, team, { type: 'move', units: [ship.id], x: cellX(cell), z: cellZ(cell) });
  }
}

/** Entfernung eines Gebäudes zum nächsten tiefen Wasser. */
function shoreDistance(w: World, b: Building): number {
  const cell = onWater(true, () => freeCellNear(w, cellAt(b.x, b.z)));
  return SEA_CELLS[cell] ? Math.hypot(cellX(cell) - b.x, cellZ(cell) - b.z) : Infinity;
}

/** Jets wehren Flugzeuge über der Basis ab, sonst fliegen sie zu mehreren gegen lohnende Ziele. */
function commandJets(w: World, team: Team, base: Building): void {
  const parked = w.units.filter((u) => u.team === team && !u.def.crew && !u.def.hauler && u.flight?.phase === 'parked' && u.order === 'idle');
  // Hat der Gegner eine Flotte, bekommt ein Teil der Jets Torpedos
  const fleet = w.units.filter((u) => !allied(w, u.team, team) && u.def.armor === 'ship');
  const divers = Math.min(AI.torpedo.most, Math.floor(fleet.length / AI.torpedo.perShips));
  const bombers = parked.filter((u) => u.type === 'habicht').sort((a, b) => a.id - b.id);
  bombers.forEach((u, i) => {
    const load: LoadType = i < divers ? 'torpedos' : 'bomben';
    if ((u.load ?? 'bomben') !== load) execute(w, team, { type: 'arm', units: [u.id], load });
  });
  // Hat der Gegner Flugabwehr, tragen ein bis zwei Jäger Radarraketen. Sie fliegen vor den Bombern her
  const radars = w.buildings.filter((b) => !allied(w, b.team, team) && b.done && !b.dead && (b.type === 'luftabwehr' || b.type === 'flak' || b.type === 'abfang'));
  const pilots = w.units.filter((u) => u.team === team && u.type === 'sperber' && u.flight && !u.def.crew).sort((a, b) => a.id - b.id);
  const R = AI.radarHunters;
  const raiders = w.units.some((u) => u.team === team && u.type === 'habicht' && !u.def.crew && !u.dead);
  const wanted = DIFFICULTIES[w.difficulty].tactics && raiders ? Math.max(0, Math.min(R.most, radars.length, pilots.length - R.keep)) : 0;
  pilots.forEach((u, i) => {
    const load: LoadType = i < wanted ? 'radarraketen' : 'raketen';
    if (parked.includes(u) && (u.load ?? 'raketen') !== load) execute(w, team, { type: 'arm', units: [u.id], load });
  });
  // Wer gerade umrüstet, bleibt am Boden
  const full = parked.filter((u) => u.flight!.ammo >= u.def.jet!.ammo && (u.load === undefined || u.load === u.loaded || (!u.loaded && u.load === loadsOf(u.type)[0])));
  const armed = full.filter((u) => u.def.weapon!.kind === 'torpedo');
  if (armed.length && fleet.length) execute(w, team, { type: 'attack', units: ids(armed), target: fleet.reduce((a, b) => (b.def.cost > a.def.cost ? b : a)).id });
  const hunters = full.filter((u) => u.def.weapon!.radar);
  const ready = full.filter((u) => u.def.weapon!.kind !== 'torpedo' && !u.def.weapon!.radar);
  if (!ready.length) return;
  const intruder = w.units.find((u) => !allied(w, u.team, team) && u.def.armor === 'air' && u.y > 3 && Math.hypot(u.x - base.x, u.z - base.z) < 45);
  const fighters = ready.filter((u) => u.def.weapon!.kind === 'rocket');
  if (intruder && fighters.length) {
    execute(w, team, { type: 'attack', units: ids(fighters.slice(0, 2)), target: intruder.id });
    return;
  }
  if (ready.length < AI.jetsPerRaid[w.generals[team] ?? 'keiner'] && ready.length + hunters.length < w.units.filter((u) => u.team === team && u.flight && !u.def.crew && !u.def.hauler).length) return;
  // Mit nur einer Front helfen sie den eigenen Truppen. Herrscht Ruhe, fliegen sie auch mal einen Angriff für sich
  const ai = w.ai[team]!;
  let allowed = strikeFilter(w, team);
  if (!allowed) {
    if (!mayAttack(w, team) || w.time < Math.max(ai.attacked ?? 0, DIFFICULTIES[w.difficulty].firstWave) + AI.soloAirAfter || w.time > ai.nextWave - 25) return;
    allowed = () => true;
    attacks(w, team);
  }
  const guards = [
    ...w.buildings.filter((b) => !allied(w, b.team, team) && (b.type === 'luftabwehr' || b.type === 'flak') && b.done),
    ...w.units.filter((u) => !allied(w, u.team, team) && (u.type === 'stachel' || u.type === 'rakete')),
  ];
  const danger = (at: { x: number; z: number }): number => guards.filter((g) => Math.hypot(g.x - at.x, g.z - at.z) < 20).length;
  const targets = [
    ...w.units.filter((u) => !allied(w, u.team, team) && u.def.armor === 'vehicle'),
    ...w.buildings.filter((b) => !allied(w, b.team, team) && b.type !== 'hq' && !isWall(b)),
  ].filter(allowed);
  // Läuft gerade ein Sturm, geht die Hilfe dort vor: Flugabwehr und Türme zuerst
  const { support } = ai;
  const { radius, bonus, defences } = AI.tactics.support;
  const helps = (t: Unit | Building): number => (!support || support.until < w.time || Math.hypot(t.x - support.x, t.z - support.z) > radius ? 0 : bonus + (t.kind === 'building' && t.def.weapon ? defences : 0));
  const score = (t: Unit | Building): number => t.def.cost * (t.kind === 'unit' && !t.def.weapon ? 1.6 : 1) * (0.6 + w.rng.next() * 0.8) - danger(t) * (hunters.length ? 225 : 450) + helps(t);
  const best = targets.map((t) => ({ t, s: score(t) })).filter((e) => e.s > 200).sort((a, b) => b.s - a.s);
  // Erst die Flugabwehr rund um das Ziel blenden, die Bomber folgen dahinter
  if (best[0] && hunters.length) {
    const at = best[0].t;
    const away = (b: Building): number => Math.hypot(b.x - at.x, b.z - at.z);
    const prey = radars.filter((b) => away(b) < R.near).sort((a, b) => away(a) - away(b));
    if (prey.length) hunters.forEach((u, i) => execute(w, team, { type: 'attack', units: [u.id], target: prey[i % prey.length]!.id }));
  }
  // Große Verbände teilen sich auf mehrere Ziele auf
  for (let i = 0; i * AI.jetsPerTarget < ready.length && best[i]; i++) execute(w, team, { type: 'attack', units: ids(ready.slice(i * AI.jetsPerTarget, (i + 1) * AI.jetsPerTarget)), target: best[i]!.t.id });
}

/** Eine zusammengeschmolzene Welle zieht sich zurück und sammelt sich, statt einzeln zu fallen. */
function retreat(w: World, team: Team, ai: AiState, base: Building, army: Unit[]): void {
  const wave = army.filter((u) => u.inWave);
  if (!wave.length) return;
  const x = wave.reduce((sum, u) => sum + u.x, 0) / wave.length;
  const z = wave.reduce((sum, u) => sum + u.z, 0) / wave.length;
  // Nahe der eigenen Basis wird gekämpft, nicht geflohen.
  if (Math.hypot(x - base.x, z - base.z) < AI.retreatRadius * 1.5) return;
  const near = (e: { x: number; z: number }): boolean => Math.hypot(e.x - x, e.z - z) < AI.retreatRadius;
  const own = wave.filter(near).reduce((sum, u) => sum + strengthOf(u), 0);
  let against = 0;
  for (const u of w.units) if (!allied(w, u.team, team) && u.def.weapon && near(u)) against += strengthOf(u);
  for (const b of w.buildings) if (!allied(w, b.team, team) && b.def.weapon && b.done && near(b)) against += b.def.cost * (b.hp / b.maxHp);
  if (!against || own >= against * AI.retreatBelow) return;
  execute(w, team, { type: 'move', units: ids(wave), x: base.x + 6, z: base.z + 10 });
  for (const u of wave) u.inWave = false;
  ai.nextWave = Math.max(ai.nextWave, w.time + AI.regroupSeconds);
}

/** Freie Soldaten besetzen Häuser in der Nähe, Ölpumpen zuerst. */
function garrison(w: World, team: Team, base: Building, home: Unit[]): void {
  const inside = w.houses.reduce((n, h) => n + (ownerOf(h) === team ? h.occupants.length : 0), 0);
  const onTheWay = w.units.filter((u) => u.team === team && u.order === 'enter').length;
  if (inside + onTheWay >= AI.garrison.most) return;
  const free = home.filter((u) => isInfantry(u) && u.order === 'idle' && !u.target);
  if (free.length < AI.garrison.squad + 1) return;
  const score = (h: House): number => Math.hypot(h.x - base.x, h.z - base.z) - (h.def.civil!.income ? 45 : 0);
  const house = w.houses
    .filter((h) => (ownerOf(h) === null || !allied(w, h.team, team)) && Math.hypot(h.x - base.x, h.z - base.z) < AI.garrison.reach && !w.units.some((u) => u.houseId === h.id && u.order === 'enter' && u.team === team))
    .sort((a, b) => score(a) - score(b))[0];
  if (house) execute(w, team, { type: 'garrison', units: ids(free.slice(0, AI.garrison.squad)), house: house.id });
}

/** Schnelle Spähwagen jagen Sammler und Bulldozer abseits der Türme. */
function raid(w: World, team: Team, ai: AiState, home: Unit[]): void {
  if (!DIFFICULTIES[w.difficulty].raids || w.time < ai.nextRaid || !mayAttack(w, team)) return;
  const scouts = home.filter((u) => u.type === 'fuchs' && !u.target).slice(0, AI.raidSize);
  if (scouts.length < AI.raidSize) return;
  const towers = w.buildings.filter((b) => !allied(w, b.team, team) && b.def.weapon && b.done);
  const victims = w.units.filter(
    (u) => !allied(w, u.team, team) && !u.def.weapon && towers.every((t) => Math.hypot(t.x - u.x, t.z - u.z) > t.def.weapon!.range + 3),
  );
  if (!victims.length) return;
  const victim = victims[Math.floor(w.rng.next() * victims.length)]!;
  execute(w, team, { type: 'attack', units: ids(scouts), target: victim.id });
  for (const u of scouts) u.inWave = true;
  ai.nextRaid = w.time + AI.raidEvery * STYLES[ai.style].raid;
}

/** Angriffsfähigkeiten auf die lohnendste Stelle: Gebäude und Truppen dicht beieinander, starke Türme zuerst. */
function callAirstrike(w: World, team: Team, ai: AiState, enemy: Building[]): void {
  const every = DIFFICULTIES[w.difficulty].airstrikeEvery;
  if (!every || w.time <= ai.nextAirstrike || !enemy.length) return;
  const { levels } = w.careers[team];
  const allowed = strikeFilter(w, team);
  if (!allowed) return;
  const ready = ATTACK_POWERS.filter((p) => levels[p] > 0 && w.cooldowns[team][p] <= 0);
  if (!ready.length) return;
  const power = ready[Math.floor(w.rng.next() * ready.length)]!;
  const radius = powerRadius(power, levels[power]);
  const targets = [...enemy, ...w.units.filter((u) => !allied(w, u.team, team) && u.def.armor !== 'air')].filter(allowed);
  if (!targets.length) return;
  // Etwas Zufall, damit nicht immer dasselbe Gebäude getroffen wird
  const picks = Array.from({ length: Math.min(8, targets.length) }, () => targets[Math.floor(w.rng.next() * targets.length)]!);
  const value = (at: Entity): number => targets.reduce((sum, t) => sum + (Math.hypot(t.x - at.x, t.z - at.z) < radius ? t.def.cost : 0), 0);
  const target = picks.map((t) => ({ t, v: value(t) })).sort((a, b) => b.v - a.v)[0]!.t;
  if (execute(w, team, { type: 'power', power, x: target.x, z: target.z }) === '') ai.nextAirstrike = w.time + every;
}
const ATTACK_POWERS: PowerType[] = ['luft', 'sperrfeuer', 'napalm', 'gift', 'drohnen', 'orbital'];

/** Gibt Generalspunkte reihum für die Fähigkeiten seines Generals aus. */
function spendPoints(w: World, team: Team): void {
  if (!w.careers[team].points) return;
  const { levels } = w.careers[team];
  const own = powersOf(w.generals[team], w.countries[team]);
  for (const power of [...own].sort((a, b) => levels[a] - levels[b])) if (execute(w, team, { type: 'learn', power }) === '') return;
}

const centreOf = (list: { x: number; z: number }[]): { x: number; z: number } => ({
  x: list.reduce((s, e) => s + e.x, 0) / list.length, z: list.reduce((s, e) => s + e.z, 0) / list.length,
});

/** Feldreparatur für angeschlagene Truppen, Störimpuls und Luftlandung zur Unterstützung einer Welle. */
function usePowers(w: World, team: Team): void {
  const ready = (p: PowerType): boolean => w.careers[team].levels[p] > 0 && w.cooldowns[team][p] <= 0;
  const army = w.units.filter((u) => u.team === team && u.def.weapon);
  const around = <T extends { x: number; z: number }>(list: T[], at: { x: number; z: number }, radius: number): T[] =>
    list.filter((e) => Math.hypot(e.x - at.x, e.z - at.z) < radius);
  if (ready('rep')) {
    const { radius } = FIELD_REPAIR.levels[w.careers[team].levels.rep - 1]!;
    const hurt = army.filter((u) => u.hp < u.maxHp * 0.6);
    const group = hurt.map((u) => around(hurt, u, radius)).sort((a, b) => b.length - a.length)[0];
    if (group && group.length >= AI.repairFrom) execute(w, team, { type: 'power', power: 'rep', ...centreOf(group) });
  }
  if (ready('nachschub')) execute(w, team, { type: 'power', power: 'nachschub', x: 0, z: 0 });
  // Auf „Leicht“ bleibt es dabei.
  const wave = army.filter((u) => u.inWave && u.target);
  if (!w.difficulty || wave.length < AI.empFrom) return;
  const front = centreOf(wave);
  if (ready('emp')) {
    const { radius } = EMP.levels[w.careers[team].levels.emp - 1]!;
    const threats = [
      ...w.units.filter((u) => !allied(w, u.team, team) && u.def.weapon && u.def.armor === 'vehicle'),
      ...w.buildings.filter((b) => !allied(w, b.team, team) && b.def.weapon && b.done),
    ].filter((e) => Math.hypot(e.x - front.x, e.z - front.z) < AI.retreatRadius);
    const group = threats.map((e) => around(threats, e, radius)).sort((a, b) => b.length - a.length)[0];
    if (group && group.length >= AI.empFrom) execute(w, team, { type: 'power', power: 'emp', ...centreOf(group) });
  }
  for (const power of ['schild', 'sturm', 'reserve'] as const) if (ready(power)) execute(w, team, { type: 'power', power, ...front });
  if (ready('drop')) execute(w, team, { type: 'power', power: 'drop', ...front });
}

/** Superwaffe auf die Stelle, an der am meisten Wert steht. */
function fireSuperweapon(w: World, team: Team, enemy: Building[]): void {
  const own = superweaponOf(w, team);
  if (!own || (weaponCentre(w, team)?.charge ?? 0) < SUPERWEAPON_CHARGE || !enemy.length) return;
  const kind = w.money[team] > ATOM_PRICE && w.rng.next() < AI.atomShare ? 'atom' : own;
  const { radius } = SUPERWEAPONS[kind];
  const targets = [...enemy, ...w.units.filter((u) => !allied(w, u.team, team) && u.def.armor !== 'air')];
  const valueAt = (at: Building): number =>
    targets.reduce((sum, t) => sum + t.def.cost * Math.max(0, 1 - Math.hypot(t.x - at.x, t.z - at.z) / radius), 0);
  const best = enemy.map((b) => ({ b, value: valueAt(b) })).sort((a, b) => b.value - a.value)[0]!.b;
  execute(w, team, { type: 'superweapon', x: best.x, z: best.z, kind });
}

/** Raketen der Startrampen gehen gemeinsam auf das wertvollste Ziel. Wo der Gegner Raketenabwehr stehen hat, lohnt es sich weniger. */
function fireMissiles(w: World, team: Team, enemy: Building[]): void {
  const ready = loadedRamps(w, team).reduce((n, b) => n + Math.floor(b.charge), 0);
  if (!enemy.length || (ready < AI.missiles.salvo && !w.bombs.some((b) => b.team === team && b.kind === 'marsch'))) return;
  const shields = enemy.filter((b) => b.type === 'abfang' && b.done);
  const valueOf = (b: Building): number => {
    const near = enemy.reduce((sum, o) => (Math.hypot(o.x - b.x, o.z - b.z) < RAMP.splash + o.radius * 0.5 ? sum + o.def.cost : sum), 0);
    return shields.some((s) => Math.hypot(s.x - b.x, s.z - b.z) < SHIELDS.abfang.covers) ? near * AI.missiles.shieldCost : near;
  };
  const best = enemy.filter((b) => !isWall(b)).map((b) => ({ b, value: valueOf(b) })).sort((a, b) => b.value - a.value)[0]?.b;
  if (best) execute(w, team, { type: 'missile', x: best.x, z: best.z });
}

/** Bester Bauplatz: Raffinerie ans Kupfer, Türme Richtung Gegner, der Rest nah am Hauptquartier. */
/** Grenzt der Bauplatz an tiefes Wasser? Schnelle Vorauswahl, geprüft wird danach mit `canPlace`. */
function atShore(x: number, z: number, size: number): boolean {
  for (const [dx, dz] of [[-5, size >> 1], [size + 5, size >> 1], [size >> 1, -5], [size >> 1, size + 5], [-3, -3], [size + 3, size + 3], [-3, size + 3], [size + 3, -3]] as const) {
    const [cx, cz] = [x + dx, z + dz];
    if (cx >= 0 && cz >= 0 && cx < GRID && cz < GRID && SEA_CELLS[cz * GRID + cx]) return true;
  }
  return false;
}

function findSite(w: World, team: Team, type: BuildingType, base: Building): [number, number] | null {
  const kept = BUILDINGS[type].hub && w.sites?.[team];
  if (kept && canPlace(w, type, kept[0], kept[1], RULES.buildGap, kept[2])) return [kept[0], kept[1]];
  const size = BUILDINGS[type].size;
  const foes = w.teams.filter((t) => !allied(w, t, team));
  const enemyHome = w.homes[foes.sort((a, b) => Math.hypot(w.homes[a][0] * CELL - base.x, w.homes[a][1] * CELL - base.z) - Math.hypot(w.homes[b][0] * CELL - base.x, w.homes[b][1] * CELL - base.z))[0] ?? team];
  const hx = Math.round(base.x / CELL);
  const hz = Math.round(base.z / CELL);
  const towardsX = enemyHome[0] - hx;
  const towardsZ = enemyHome[1] - hz;
  const length = Math.hypot(towardsX, towardsZ);
  const ore = w.ore.filter((o) => o.amount > 0);
  const sites: { x: number; z: number; score: number }[] = [];
  const gap = BUILDINGS[type].hub ? RULES.buildGap : RULES.aiBuildGap;
  const reach = type === 'frachthof' ? AI.airlift.search : type === 'flugfeld' ? AI.airfieldSearch : BUILDINGS[type].shore ? AI.shoreSearch : AI.buildSearch;
  const possible = roughPlaces(w, type, base.x, base.z, reach * CELL, gap);
  for (let z = hz - reach; z < hz + reach; z++) {
    for (let x = hx - reach; x < hx + reach; x++) {
      // Ein Hafen kommt nur an der Küste infrage: Am Rand muss es Wasser geben
      if (BUILDINGS[type].shore && !atShore(x, z, size)) continue;
      const mx = x + size / 2;
      const mz = z + size / 2;
      let score = Math.hypot(mx - hx, mz - hz) + w.rng.next() * 2;
      if (type === 'raffinerie') {
        let oreDist = Infinity;
        for (const o of ore) oreDist = Math.min(oreDist, Math.hypot(o.x / CELL - mx, o.z / CELL - mz));
        if (ore.length) score = score * 0.4 + oreDist * 1.4;
      } else if (type === 'turm' || type === 'flak' || type === 'abfang' || type === 'pak') {
        const forward = ((mx - hx) * towardsX + (mz - hz) * towardsZ) / length;
        score = Math.abs(forward - (type === 'turm' || type === 'pak' ? AI.towerDistance : type === 'abfang' ? 1 : AI.towerDistance / 2)) + w.rng.next() * 5;
      }
      if (possible(mx * CELL, mz * CELL)) sites.push({ x: mx * CELL, z: mz * CELL, score });
    }
  }
  // Vom besten Platz abwärts, bis einer erlaubt ist
  sites.sort((a, b) => a.score - b.score);
  const best = sites.find((s) => !onReserve(w, team, s.x, s.z, size * CELL * 0.5) && canPlace(w, type, s.x, s.z, gap));
  return best ? [best.x, best.z] : null;
}
