/**
 * Alle Eingriffe ins Spiel laufen über Befehle. Mensch und KI benutzen dieselben.
 * Befehle enthalten nur einfache Werte, damit man sie später auch über ein Netz schicken kann.
 */
import { startPatrol } from './patrol';
import { canDig, climbOut, digIn, hasSmoke, throwSmoke } from './fieldcraft';
import { type LoadType, loadsOf } from '../data/loadouts';
import { TRANSPORT } from '../data/rules';
import { BUILDINGS } from '../data/buildings';
import { TEST_TOOLS } from '../data/testTools';
import { buildLayout, type LayoutItem } from './layout';
import { boardPlanes, hubOf, idleNear, isHauler, launchAirlift, recallAirlift, unloadPlane } from './airlift';
import { isWall, manWall, placeWall, planWalls, turnIntoGate } from './walls';
import { garrison, takesFrom } from './garrison';
import { isLandingCraft, landAt, startUnloading } from './landing';
import { walkAs } from './pathing';
import type { Shape } from '../data/rules';
import { SQUAD_PRICE, SQUAD_TYPES, type SquadDef, SQUADS, type SquadType } from '../data/squads';
import { land, orderStrike, recallJets, squadronsOf } from './carrier';
import { type Facing, isFacing } from '../core/facing';
import type { BuildingType } from '../data/buildings';
import { COUNTRIES } from '../data/countries';
import type { SuperweaponType } from '../data/superweapons';
import { hasBuildingType, hasUnit } from '../data/generals';
import { UPGRADES, type UpgradeType } from '../data/upgrades';
import { HOSTILE_POWERS, POWERS, type PowerType } from '../data/powers';
import { RULES, type Stance } from '../data/rules';
import { UNITS, type UnitType } from '../data/units';
import { builderAt, buildersOf, isBuilder, startBuilding } from './builders';
import { learn } from './career';
import { fireRamp } from './missiles';
import { aimRescue } from './rescue';
import { launchSuperweapon } from './superweapons';
import { CELL, cellAt, SEA_CELLS } from '../map/terrain';
import { atShore, canBoard, evacuate, findShelter, freeRoom, isInfantry, letOut, orderEnter, startDrop, whoFits } from './houses';
import { openSlots } from './jets';
import { whyNotHere } from './placement';
import { destroy, effectWith } from './combat';
import { canMarch, formMarch } from './march';
import { isHurt, mendsAt, nearestWorkshop, orderMend } from './mend';
import { formWing, orderAttack, orderGuard, orderMove, orderStop } from './orders';
import { usePower } from './powers';
import type { Building, Team, Unit, World } from './types';
import { allied, atPeace, buildingDefOf, countQueued, countUnits, defOf, findEntity, hasBuilding, spawnBuilding, unitCap } from './world';
import { applyUpgrade } from './buildings';
import { eraseEntity, finishNow, placeBuilding, placeUnits, wakeFoes } from './creative';
import { assignEscorts, breakFleet, callEscorts, canEscort, formFleet, isCarrier, keepGuard, withEscorts } from './escort';

export type Command =
  | { type: 'move' | 'attackMove'; units: number[]; x: number; z: number }
  | { type: 'attack'; units: number[]; target: number }
  /** Bereich sichern: Gegner darin bekämpfen und immer wieder dorthin zurückkehren. */
  | { type: 'guard'; units: number[]; x: number; z: number }
  | { type: 'stop'; units: number[] }
  /** Soldaten graben sich ein oder klettern heraus. */
  | { type: 'dig'; units: number[]; on: boolean }
  /** Patrouille: ein Punkt ist ein Rundgang, mehrere sind Wegpunkte. */
  | { type: 'patrol'; units: number[]; points: [number, number][] }
  /** Panzer werfen Nebelgranaten. */
  | { type: 'smoke'; units: number[] }
  /** Zur Reparatur in die Basis, ohne `target` ins nächste passende Gebäude. */
  | { type: 'mend'; units: number[]; target?: number }
  /** Formation ein- oder ausschalten. */
  | { type: 'formation'; units: number[]; on: boolean; shape?: Shape }
  | { type: 'stance'; units: number[]; stance: Stance }
  /** Jets umrüsten. Wer gerade fliegt, bekommt die neue Bestückung nach der Landung. */
  | { type: 'arm'; units: number[]; load: LoadType }
  /** Mit `ore`: dort sammeln. Ohne: zur Raffinerie fahren und abladen. */
  | { type: 'harvest'; units: number[]; ore?: number }
  /** `x`, `z`: Mitte des Gebäudes. `units`: Bulldozer, die dafür gewählt sind. Sonst übernimmt der nächste freie. */
  /** Testhilfe: eine gespeicherte Basis auf einmal beauftragen. */
  | { type: 'layout'; items: LayoutItem[] }
  | { type: 'build'; building: BuildingType; x: number; z: number; units?: number[]; facing?: Facing }
  /** Ruft freie Truppen aus der Nähe an Bord. */
  | { type: 'load'; carrier: number }
  /** Eine oder mehrere Mauern ziehen, je Linie x und z von Anfang und Ende. */
  | { type: 'wall'; lines: [number, number, number, number][]; units?: number[]; /** Hier soll ein Tor hinein. Ohne Angabe nur, wenn die Mauer sonst jemanden einschließt. */ gate?: [x: number, z: number] }
  /** Macht aus drei Mauerstücken um dieses herum ein Tor oder mauert es wieder zu. */
  | { type: 'gate'; wall: number }
  /** Soldaten hinter der Mauer in Deckung schicken. */
  | { type: 'man'; units: number[]; wall: number }
  /** Flugzeugträger schickt seine Jets los und bleibt selbst liegen. Ohne Ort: zurückrufen. */
  | { type: 'strike'; units: number[]; x?: number; z?: number; target?: number }
  /** Alle eigenen Kampfschiffe kommen zu diesen Trägern und stellen sich um sie auf. */
  | { type: 'escort'; units: number[] }
  /** Sandbox: Einheiten oder ein Gebäude für eine Seite hinstellen, etwas entfernen, Computergegner wecken. */
  | { type: 'conjure'; team: Team; x: number; z: number; put?: UnitType[]; building?: BuildingType; facing?: Facing }
  | { type: 'erase'; target: number }
  | { type: 'wake'; on: boolean }
  /** Bulldozer an einer begonnenen Baustelle weiterarbeiten lassen. */
  | { type: 'construct'; units: number[]; target: number }
  /** Soldaten besetzen ein Zivilgebäude, oder alle verlassen es wieder. */
  | { type: 'garrison'; units: number[]; house: number }
  | { type: 'evacuate'; house: number; who?: UnitType }
  /** Beladene Transportflugzeuge starten zum Absprung. Ohne `units` alle. */
  | { type: 'airborne'; x: number; z: number; units?: number[] }
  /** Pionier nimmt ein feindliches Gebäude ein. */
  | { type: 'capture'; units: number[]; target: number }
  /** Verbesserung im Techzentrum erforschen. */
  | { type: 'research'; upgrade: UpgradeType }
  /** `at`: in diesem Gebäude, sonst in dem mit der kürzesten Warteschlange. */
  | { type: 'train'; unit: UnitType; at?: number }
  /** Ganzer Trupp, Preis wie die einzelnen Soldaten zusammen. */
  | { type: 'trainSquad'; squad: SquadType; at?: number }
  /** `at`: dieses Gebäude. `squad`: der ganze Trupp mit dieser Nummer. */
  | { type: 'cancelTraining'; unit: UnitType; at?: number; squad?: number }
  /** Dauerproduktion an oder aus: Das Gebäude bildet diese Truppe immer wieder aus. */
  | { type: 'repeat'; what: UnitType | SquadType; on: boolean; at?: number }
  /** `into`: Neue Truppen gehen dort hinein, zum Beispiel in einen Bunker oder an Bord. */
  | { type: 'rally'; buildings: number[]; x: number; z: number; into?: number }
  | { type: 'repair'; buildings: number[]; on: boolean }
  | { type: 'sell'; buildings: number[] }
  | { type: 'power'; power: PowerType; x: number; z: number }
  /** Nächste Stufe einer Fähigkeit mit einem Generalspunkt freischalten. */
  | { type: 'learn'; power: PowerType }
  /** `kind`: Atombombe statt der eigenen Superwaffe. */
  | { type: 'superweapon'; x: number; z: number; kind?: SuperweaponType }
  /** Rakete von der Startrampe. */
  | { type: 'missile'; x: number; z: number };

const OK = '';
/** Bordjets hören ab jetzt auf ihren eigenen Befehl statt auf den Träger. */
/** Formation, die ein Schiffsverband gemeinsam fährt, leer = keine. Ist ein Träger dabei, zählt seine. */
function shapeOf(fleet: readonly Unit[]): Shape | '' {
  if (fleet.length < 2) return '';
  const lead = fleet.find(isCarrier) ?? fleet[0]!;
  return isCarrier(lead) || fleet.every((u) => u.formation) ? (lead.formation as Shape | '') : '';
}

const setFree = (units: Unit[]): void => units.forEach((u) => u.def.crew && u.flight && (u.flight.free = true));
const POOR = 'Nicht genug Vorräte';
/** Gebäude, aus denen Einheiten kommen. */
export const PRODUCERS: ReadonlySet<BuildingType> = new Set(Object.values(UNITS).map((u) => u.builtAt));

/** Führt einen Befehl aus. Rückgabe: leer bei Erfolg, sonst der Grund als Text. */
export function execute(w: World, team: Team, c: Command): string {
  // Wege und Plätze gelten für diese Seite: Ihre eigenen Tore sind offen
  walkAs(team);
  if ('units' in c && c.units && c.type !== 'formation' && c.type !== 'stance' && c.type !== 'arm' && c.type !== 'smoke') for (const u of ownUnits(w, team, c.units)) {
    u.raid = false;
    // Jeder neue Befehl beendet Patrouille und Hilfe für Verletzte
    u.patrol = u.aid = u.post = u.stormAt = undefined;
  }
  try {
    return carryOut(w, team, c);
  } finally {
    walkAs(-1);
  }
}

/** Würde dieser Befehl jemandem schaden? In der Friedenszeit geht das nicht. */
function isHostile(w: World, team: Team, c: Command): boolean {
  const foreign = (id: number | undefined): boolean => {
    if (id === undefined) return false;
    const house = w.houses.find((h) => h.id === id);
    if (house) return house.occupants.length > 0 && !allied(w, house.team, team);
    const e = findEntity(w, id);
    return e !== undefined && !allied(w, e.team, team);
  };
  switch (c.type) {
    case 'attack':
    case 'capture':
      return foreign(c.target);
    case 'garrison':
      return foreign(c.house);
    case 'strike':
    case 'airborne':
    case 'missile':
    case 'superweapon':
      return true;
    case 'power':
      return HOSTILE_POWERS.has(c.power);
    default:
      return false;
  }
}

function carryOut(w: World, team: Team, c: Command): string {
  if (atPeace(w) && isHostile(w, team, c)) {
    const left = Math.ceil(w.truce - w.time);
    return `Noch ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} Friedenszeit`;
  }
  switch (c.type) {
    case 'arm':
      for (const u of ownUnits(w, team, c.units)) if (loadsOf(u.type).includes(c.load)) u.load = c.load;
      return OK;
    case 'move':
    case 'attackMove': {
      const units = c.type === 'move' ? withEscorts(w, ownUnits(w, team, c.units)) : ownUnits(w, team, c.units);
      aimRescue(w, units, c.x, c.z);
      const planes = ownPlanes(w, team, c.units);
      if (planes.length) {
        const problem = launchAirlift(w, team, c.x, c.z, planes);
        if (!units.length) return problem;
      }
      // Nur Träger gewählt: Beim Angriffsmarsch fliegen die Jets, das Schiff bleibt liegen
      if (c.type === 'attackMove') {
        const ships = units.filter((u) => u.def.squadron);
        for (const ship of ships) {
          orderStrike(w, ship, c.x, c.z, null);
          units.splice(units.indexOf(ship), 1);
        }
        // Ein Teil der Schiffe bleibt als Schutz im Ring um den Träger
        for (const u of keepGuard(ships, units)) units.splice(units.indexOf(u), 1);
        if (ships.length && !units.length) return OK;
      }
      setFree(units);
      // Einzeln weggeschickte Schiffe holt sich der Träger nicht von selbst zurück
      const led = units.some(isCarrier);
      for (const u of units) if (canEscort(u)) u.apart = !led;
      // Landungsboote auf Land geschickt: an den Strand davor, Klappe auf, Truppen rücken vor
      if (!SEA_CELLS[cellAt(c.x, c.z)]) {
        const boats = units.filter(isLandingCraft);
        const lost = landAt(w, boats, c.x, c.z);
        for (const boat of boats) if (!lost.includes(boat)) units.splice(units.indexOf(boat), 1);
      }
      const workers = units.filter((u) => !u.def.weapon && !u.def.heals);
      const fighters = units.filter((u) => u.def.weapon || u.def.heals);
      formWing(w, units);
      if (c.type === 'move') orderMove(w, units, 'move', c.x, c.z);
      else {
        orderMove(w, fighters, 'attackMove', c.x, c.z);
        orderMove(w, workers, 'move', c.x, c.z);
      }
      for (const u of workers) u.stayPut = true;
      const fleet = units.filter((u) => canEscort(u) || isCarrier(u));
      const shape = shapeOf(fleet);
      formMarch(w, fighters.filter((u) => !fleet.includes(u)), c.type, c.x, c.z);
      if (shape) formFleet(fleet, shape, { x: c.x, z: c.z });
      else assignEscorts(units, c.x, c.z);
      return OK;
    }
    case 'attack': {
      const target = findEntity(w, c.target);
      if (!target || allied(w, target.team, team)) return 'Kein gültiges Ziel';
      const armed = ownUnits(w, team, c.units).filter((u) => u.def.weapon || u.def.heals);
      // Träger fahren nicht selbst hin, sie schicken ihre Jets.
      for (const ship of [...armed.filter((u) => u.def.squadron), ...squadronsOf(w, armed)]) orderStrike(w, ship, target.x, target.z, target);
      const units = armed.filter((u) => !u.def.squadron);
      const able = units.filter((u) => u.def.weapon && effectWith(u, u.def.weapon, target));
      setFree(able);
      orderAttack(able, target);
      formWing(w, able);
      // Wer das Ziel nicht treffen kann, begleitet die anderen.
      const others = units.filter((u) => !able.includes(u));
      if (others.length) orderMove(w, others, 'attackMove', target.x, target.z);
      formMarch(w, able.filter((u) => !canEscort(u)), 'attack', target.x, target.z);
      return OK;
    }
    case 'strike': {
      const ships = ownUnits(w, team, c.units).filter((u) => u.def.squadron);
      if (!ships.length) return 'Dafür brauchst du einen Flugzeugträger';
      const target = c.target ? findEntity(w, c.target) : null;
      if (target && allied(w, target.team, team)) return 'Kein gültiges Ziel';
      for (const ship of ships) {
        if (target) orderStrike(w, ship, target.x, target.z, target);
        else if (c.x !== undefined && c.z !== undefined) orderStrike(w, ship, c.x, c.z, null);
        else recallJets(w, ship);
      }
      return OK;
    }
    case 'escort': {
      const ships = ownUnits(w, team, c.units).filter(isCarrier);
      if (!ships.length) return 'Dafür brauchst du einen Flugzeugträger';
      return callEscorts(w, ships) ? OK : 'Du hast keine Kampfschiffe, die ihn begleiten könnten';
    }
    case 'conjure':
    case 'erase':
    case 'wake':
      if (!w.creative || !TEST_TOOLS.sandbox) return 'Das gibt es nur in der Sandbox';
      if (c.type === 'erase') return eraseEntity(w, c.target);
      if (c.type === 'wake') {
        wakeFoes(w, c.on);
        return OK;
      }
      if (!w.teams.includes(c.team)) return 'Diese Seite gibt es nicht';
      return c.building ? placeBuilding(w, c.team, c.building, c.x, c.z, c.facing ?? 0) : placeUnits(w, c.team, c.put ?? [], c.x, c.z);
    case 'guard': {
      const armed = ownUnits(w, team, c.units).filter((u) => u.def.weapon);
      if (!armed.length) return 'Dafür brauchst du bewaffnete Truppen';
      // Der Träger selbst bleibt, seine Jets sichern den Bereich
      for (const ship of [...armed.filter((u) => u.def.squadron), ...squadronsOf(w, armed)]) orderStrike(w, ship, c.x, c.z, null);
      const units = armed.filter((u) => !u.def.squadron);
      setFree(units);
      orderGuard(w, units, c.x, c.z);
      formWing(w, units);
      return OK;
    }
    case 'stop': {
      const units = ownUnits(w, team, c.units);
      // Jets können nicht in der Luft stehen bleiben, sie fliegen heim
      orderStop(units.filter((u) => !u.flight));
      land(units.filter((u) => u.flight));
      recallAirlift(ownPlanes(w, team, c.units));
      for (const ship of [...units.filter((u) => u.def.squadron), ...squadronsOf(w, [...units])]) if (ship.strike) recallJets(w, ship);
      for (const u of units) if (isBuilder(u)) u.stayPut = true;
      return OK;
    }
    case 'patrol':
      return Array.isArray(c.points) ? startPatrol(w, team, ownUnits(w, team, c.units), c.points) : 'Hier geht das nicht';
    case 'dig': {
      const men = ownUnits(w, team, c.units).filter(canDig);
      if (!men.length) return 'Nur Soldaten können sich eingraben';
      if (c.on) digIn(w, men);
      else for (const u of men) climbOut(w, u);
      return OK;
    }
    case 'smoke': {
      const tanks = ownUnits(w, team, c.units).filter(hasSmoke);
      if (!tanks.length) return 'Nur Panzer haben Nebelgranaten';
      return throwSmoke(w, tanks) ? OK : 'Die Nebelgranaten laden noch';
    }
    case 'mend': {
      let sent = 0;
      let missing = '';
      for (const u of ownUnits(w, team, c.units)) {
        const type = mendsAt(u);
        if (!type || !isHurt(u)) continue;
        const b = w.buildings.find((o) => o.id === c.target && o.team === team && o.type === type && o.done) ?? nearestWorkshop(w, u);
        if (b) {
          orderMend(u, b);
          sent++;
        } else missing = buildingDefOf(w, team, type).name;
      }
      if (sent) return OK;
      return missing ? `Zur Reparatur fehlt: ${missing}` : 'Hier ist alles heil';
    }
    case 'formation': {
      const all = ownUnits(w, team, c.units).filter(canMarch);
      const units = all.filter((u) => u.def.armor !== 'ship');
      const ships = all.filter((u) => canEscort(u) || isCarrier(u));
      if (c.on && all.length < 2) return 'Für eine Formation brauchst du mindestens zwei bewaffnete Truppen';
      for (const u of all) {
        u.formation = c.on ? (c.shape ?? 'linie') : '';
        if (!c.on) u.march = null;
      }
      // Schiffe ordnen sich sofort, auch mitten in der Fahrt
      if (c.on && ships.length > 1) {
        const under = ships.find((u) => u.order === 'move' || u.order === 'attackMove');
        formFleet(ships, c.shape ?? 'linie', under && { x: under.goalX, z: under.goalZ });
      } else if (!c.on) breakFleet(ships);
      // Wer gerade nichts tut, stellt sich sofort auf.
      if (c.on && units.length > 1 && units.every((u) => u.order === 'idle' && !u.target)) {
        const x = units.reduce((sum, u) => sum + u.x, 0) / units.length;
        const z = units.reduce((sum, u) => sum + u.z, 0) / units.length;
        orderMove(w, units, 'attackMove', x, z);
        formMarch(w, units, 'attackMove', x, z);
      }
      return OK;
    }
    case 'stance':
      for (const u of ownUnits(w, team, c.units)) {
        u.stance = c.stance;
        if (c.stance === 'ruhe' && u.order !== 'attack') u.target = u.passingTarget = null;
      }
      return OK;
    case 'harvest':
      return harvest(w, team, c.units, c.ore);
    case 'layout': {
      if (!TEST_TOOLS.layouts) return 'Das gibt es nur zum Testen';
      if (w.mission) return 'In Missionen geht das nicht';
      if (!buildersOf(w, team).length) return 'Dafür brauchst du einen Bulldozer aus dem Hauptquartier';
      if (!Array.isArray(c.items) || c.items.some((i) => !(i.type in BUILDINGS) || !isFacing(i.facing) || !Number.isFinite(i.x + i.z))) return 'Diese Basis ist beschädigt';
      return buildLayout(w, team, c.items).placed ? OK : 'Die Basis steht schon oder hat hier keinen Platz';
    }
    case 'build':
      return build(w, team, c.building, c.x, c.z, c.units, c.facing);
    case 'wall': {
      const missing = missingForBuilding(w, team, 'mauer');
      if (missing) return missing;
      const plan = planWalls(w, team, c.lines, true, c.gate);
      if (plan.problem) return plan.problem;
      const sites = placeWall(w, team, plan);
      if (w.creative) {
        finishNow(w, sites);
        return OK;
      }
      const free = buildersOf(w, team).filter((u) => u.order !== 'build');
      const chosen = free.filter((u) => c.units?.includes(u.id));
      const away = (u: Unit, b: Building): number => Math.hypot(u.x - b.x, u.z - b.z);
      const ends = [sites[0]!, sites.at(-1)!];
      const builder = (chosen.length ? chosen : free).sort((a, b) => Math.min(...ends.map((e) => away(a, e))) - Math.min(...ends.map((e) => away(b, e))))[0];
      // Er beginnt an dem Ende, das ihm näher ist
      if (builder) startBuilding(builder, ends.sort((a, b) => away(builder, a) - away(builder, b))[0]!);
      w.emit({ type: 'placed', building: sites[0]! });
      return OK;
    }
    case 'gate': {
      const piece = ownBuildings(w, team, [c.wall]).find((b) => isWall(b) && b.done);
      return piece ? turnIntoGate(w, team, piece) : 'Dafür brauchst du eine fertige Mauer';
    }
    case 'man': {
      const wall = ownBuildings(w, team, [c.wall]).find((b) => isWall(b) && b.done);
      const soldiers = ownUnits(w, team, c.units).filter(isInfantry);
      if (!wall || !soldiers.length) return 'Nur Soldaten können auf eine Mauer steigen';
      manWall(w, soldiers, wall);
      return OK;
    }
    case 'construct': {
      const site = ownBuildings(w, team, [c.target])[0];
      const builder = ownUnits(w, team, c.units).find(isBuilder);
      if (!site || site.done || !builder) return 'Hier gibt es nichts zu bauen';
      const before = builderAt(w, site);
      if (before && before !== builder) orderStop([before]);
      startBuilding(builder, site);
      return OK;
    }
    case 'garrison':
      return garrison(w, team, ownUnits(w, team, c.units), c.house);
    case 'load': {
      const hub = hubOf(w, team);
      if (hub && (hub.id === c.carrier || ownPlanes(w, team, [c.carrier]).length)) {
        const near = idleNear(w, hub);
        return near.length ? boardPlanes(w, hub, near, w.units.find((u) => u.id === c.carrier)) : 'Keine freien Truppen in der Nähe';
      }
      const carrier = ownUnits(w, team, [c.carrier])[0];
      if (!carrier?.def.carries) return 'Das hat keine Plätze';
      const near = w.units
        .filter((u) => u.team === team && !u.dead && u.order === 'idle' && u.type !== 'bulldozer' && u.type !== 'sammler' && !u.flight && canBoard(u, carrier) && Math.hypot(u.x - carrier.x, u.z - carrier.z) < (isLandingCraft(carrier) ? TRANSPORT.callToShore : TRANSPORT.callFrom))
        // Soldaten zuerst, dann die nächsten
        .sort((a, b) => Number(isInfantry(b)) - Number(isInfantry(a)) || Math.hypot(a.x - carrier.x, a.z - carrier.z) - Math.hypot(b.x - carrier.x, b.z - carrier.z));
      if (!near.length) return 'Keine freien Truppen in der Nähe';
      const boarding = whoFits(near, carrier, freeRoom(carrier));
      if (!boarding.length) return 'Hier ist kein Platz mehr';
      return execute(w, team, { type: 'garrison', units: boarding.map((u) => u.id), house: carrier.id });
    }
    case 'evacuate': {
      const shelter = findShelter(w, c.house);
      if (shelter?.occupants.length && shelter.team !== team) return 'Das gehört dir nicht';
      if (!shelter?.occupants.length) return 'Hier ist niemand, der aussteigen kann';
      if (c.who) return letOut(w, shelter, c.who);
      // Zu weit draußen: Es fährt von selbst an den nächsten Strand und setzt dort ab
      if (shelter.kind === 'unit' && isLandingCraft(shelter) && !atShore(w, shelter)) return !landAt(w, [shelter], shelter.x, shelter.z, false).length ? OK : 'Hier gibt es keinen Strand';
      if (shelter.kind === 'unit' && isHauler(shelter)) return unloadPlane(shelter);
      if (shelter.kind === 'unit' && shelter.def.armor === 'air') {
        startDrop(shelter);
      } else if (shelter.kind === 'unit' && isLandingCraft(shelter)) {
        orderStop([shelter]);
        startUnloading(shelter);
      } else evacuate(w, shelter);
      return OK;
    }
    case 'capture': {
      const target = w.buildings.find((b) => b.id === c.target && !b.dead);
      const engineers = ownUnits(w, team, c.units).filter((u) => u.def.captures);
      if (target && isWall(target)) return 'Eine Mauer kann man nur zerstören';
      if (!target || allied(w, target.team, team) || !target.done || !engineers.length) return 'Pioniere nehmen nur fertige feindliche Gebäude ein';
      orderEnter(engineers.slice(0, 1), target, 'capture');
      return OK;
    }
    case 'research':
      return research(w, team, c.upgrade);
    case 'train':
      return train(w, team, c.unit, c.at);
    case 'trainSquad':
      return trainSquad(w, team, c.squad, c.at);
    case 'repeat':
      return repeat(w, team, c.what, c.on, c.at);
    case 'cancelTraining':
      return c.squad ? cancelSquad(w, team, c.squad) : cancelTraining(w, team, c.unit, c.at);
    case 'rally':
      for (const b of ownBuildings(w, team, c.buildings)) {
        if (!PRODUCERS.has(b.type)) continue;
        const shelter = c.into === undefined ? undefined : findShelter(w, c.into);
        b.rally = [c.x, c.z];
        b.rallyInto = shelter && takesFrom(b, shelter) ? shelter.id : null;
      }
      return OK;
    case 'repair':
      for (const b of ownBuildings(w, team, c.buildings)) b.repairing = c.on && b.done && b.hp < b.maxHp;
      return OK;
    case 'sell':
      for (const b of ownBuildings(w, team, c.buildings)) sell(w, b);
      return OK;
    case 'learn':
      return learn(w, team, c.power);
    case 'missile':
      return fireRamp(w, team, c.x, c.z);
    case 'superweapon':
      return launchSuperweapon(w, team, c.x, c.z, c.kind);
    case 'airborne':
      return launchAirlift(w, team, c.x, c.z, c.units && ownPlanes(w, team, c.units));
    case 'power':
      if (!w.careers[team].levels[c.power]) return `${POWERS[c.power].name} ist noch nicht freigeschaltet`;
      if (w.cooldowns[team][c.power] > 0) return `${POWERS[c.power].name} ist noch nicht bereit`;
      usePower(w, team, c.power, c.x, c.z);
      return OK;
  }
}

function ownUnits(w: World, team: Team, ids: number[]): Unit[] {
  const wanted = new Set(ids);
  return w.units.filter((u) => u.team === team && !u.dead && !u.sortie && !u.stray && !u.def.hauler && wanted.has(u.id));
}
/** Transportflugzeuge hören nur auf Start, Rückruf, Ein- und Aussteigen. */
const ownPlanes = (w: World, team: Team, ids: number[]): Unit[] => w.units.filter((u) => u.team === team && !u.dead && u.def.hauler && ids.includes(u.id));

function ownBuildings(w: World, team: Team, ids: number[]): Building[] {
  return w.buildings.filter((b) => b.team === team && !b.dead && ids.includes(b.id));
}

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
  const def = buildingDefOf(w, team, type);
  if (!hasBuildingType(type, w.countries[team])) return `${COUNTRIES[w.countries[team]].name} braucht keinen Strom`;
  if (type === 'waffe' && !w.generals[team]) return 'Dafür brauchst du einen General';
  if (w.creative) return OK;
  if (def.limit && w.buildings.filter((b) => b.team === team && b.type === type && !b.dead).length >= def.limit) {
    return `Nur eine ${def.name} erlaubt`;
  }
  if (!buildersOf(w, team).length) return 'Dafür brauchst du einen Bulldozer aus dem Hauptquartier';
  if (def.requires && !hasBuilding(w, team, def.requires)) return `Dafür brauchst du: ${buildingDefOf(w, team, def.requires).name}`;
  if (w.money[team] < def.cost) return POOR;
  return OK;
}

function build(w: World, team: Team, type: BuildingType, x: number, z: number, wanted: number[] = [], facing: Facing = 0): string {
  const missing = missingForBuilding(w, team, type);
  if (missing) return missing;
  const problem = isFacing(facing) ? whyNotHere(w, type, x, z, undefined, facing) : 'Unbekannte Ausrichtung';
  if (problem) return problem;
  const { cost, size } = buildingDefOf(w, team, type);
  w.money[team] -= cost;
  const site = spawnBuilding(w, type, team, x / CELL - size / 2, z / CELL - size / 2, false, facing);
  // Sind alle beschäftigt, wartet die Baustelle, bis ein Bulldozer frei wird.
  const free = buildersOf(w, team).filter((u) => u.order !== 'build');
  const chosen = free.filter((u) => wanted.includes(u.id));
  const distance = (u: Unit): number => Math.hypot(u.x - site.x, u.z - site.z);
  const builder = (chosen.length ? chosen : free).sort((a, b) => distance(a) - distance(b))[0];
  if (builder) startBuilding(builder, site);
  w.emit({ type: 'placed', building: site });
  return OK;
}

function train(w: World, team: Team, type: UnitType, at?: number): string {
  if (!hasUnit(w.generals[team], type, w.countries[team])) return 'Diese Einheit hat dein General nicht';
  const def = defOf(w, team, type);
  for (const needed of [def.builtAt, def.requires]) {
    if (needed && !hasBuilding(w, team, needed)) return `Dafür brauchst du: ${buildingDefOf(w, team, needed).name}`;
  }
  if (def.limit && countUnits(w, team, type) + w.buildings.reduce((n, b) => n + (b.team === team ? b.queue.filter((q) => q === type).length : 0), 0) >= def.limit) return def.limit === 1 ? `Nur ein ${def.name} erlaubt` : `Höchstens ${def.limit} Einheiten dieser Art`;
  if (w.money[team] < def.cost) return POOR;
  if (countUnits(w, team) + countQueued(w, team) >= unitCap(w, team)) return `Truppenlimit erreicht (${unitCap(w, team)})`;
  if (def.jet && openSlots(w, team, (t) => defOf(w, team, t).jet !== undefined) <= 0) return 'Kein freier Stellplatz am Flughafen';
  const able = w.buildings.filter((b) => b.team === team && b.done && !b.dead && b.type === def.builtAt);
  const producer = able.find((b) => b.id === at) ?? able.reduce((a, b) => (b.queue.length < a.queue.length ? b : a));
  w.money[team] -= def.cost;
  producer.queue.push(type);
  producer.queueSquad.push(0);
  return OK;
}

export const squadCost = (w: World, team: Team, squad: SquadType): number => Math.round((SQUADS[squad].units.reduce((sum, t) => sum + defOf(w, team, t).cost, 0) * SQUAD_PRICE) / 10) * 10;

function trainSquad(w: World, team: Team, squad: SquadType, at?: number): string {
  const { units, requires }: SquadDef = SQUADS[squad];
  for (const needed of ['kaserne', requires] as const) if (needed && !hasBuilding(w, team, needed)) return `Dafür brauchst du: ${buildingDefOf(w, team, needed).name}`;
  const cost = squadCost(w, team, squad);
  if (w.money[team] < cost) return POOR;
  if (countUnits(w, team) + countQueued(w, team) + units.length > unitCap(w, team)) return `Kein Platz für den ganzen Trupp, Truppenlimit ${unitCap(w, team)}`;
  const able = w.buildings.filter((b) => b.team === team && b.done && !b.dead && b.type === 'kaserne');
  const producer = able.find((b) => b.id === at) ?? able.reduce((a, b) => (b.queue.length < a.queue.length ? b : a));
  w.money[team] -= cost;
  const id = w.nextId++;
  producer.queue.push(...units);
  producer.queueSquad.push(...units.map(() => id));
  return OK;
}

const isSquad = (what: UnitType | SquadType): what is SquadType => what in SQUADS;

function repeat(w: World, team: Team, what: UnitType | SquadType, on: boolean, at?: number): string {
  const makers = w.buildings.filter((b) => b.team === team && b.repeat?.includes(what));
  if (!on) {
    for (const b of makers) b.repeat = b.repeat!.filter((t) => t !== what);
    return makers.length ? OK : 'Keine Dauerproduktion';
  }
  if (!isSquad(what) && !hasUnit(w.generals[team], what, w.countries[team])) return 'Diese Einheit hat dein General nicht';
  const { builtAt, requires } = isSquad(what) ? { builtAt: 'kaserne' as const, requires: (SQUADS[what] as SquadDef).requires } : defOf(w, team, what);
  for (const needed of [builtAt, requires]) if (needed && !hasBuilding(w, team, needed)) return `Dafür brauchst du: ${buildingDefOf(w, team, needed).name}`;
  const able = w.buildings.filter((b) => b.team === team && b.done && !b.dead && b.type === builtAt);
  const load = (b: Building): number => (b.repeat?.length ?? 0) * 5 + b.queue.length;
  const producer = able.find((b) => b.id === at) ?? able.reduce((a, b) => (load(b) < load(a) ? b : a));
  producer.repeat = [...(producer.repeat ?? []).filter((t) => t !== what), what];
  return OK;
}

/** Ist die Warteschlange leer, kommt die nächste Truppe der Dauerproduktion an die Reihe. */
export function stepRepeat(w: World): void {
  for (const b of w.buildings) {
    if (!b.repeat?.length || b.queue.length || !b.done || b.dead) continue;
    const next = b.repeat[0]!;
    const problem = isSquad(next) ? trainSquad(w, b.team, next, b.id) : train(w, b.team, next, b.id);
    // Der Reihe nach, auch wenn eine gerade nicht geht, etwa weil der Flughafen voll ist. Auf Geld wird gewartet
    if (problem !== POOR) b.repeat = [...b.repeat.slice(1), next];
  }
}

function cancelSquad(w: World, team: Team, squad: number): string {
  const b = w.buildings.find((o) => o.team === team && o.queueSquad.includes(squad));
  if (!b) return 'Kein Auftrag vorhanden';
  const members = b.queue.filter((_, i) => b.queueSquad[i] === squad).sort().join();
  const type = SQUAD_TYPES.find((s) => [...SQUADS[s].units].sort().join() === members);
  if (b.queueSquad[0] === squad) b.queueProgress = 0;
  b.queue = b.queue.filter((_, i) => b.queueSquad[i] !== squad);
  b.queueSquad = b.queueSquad.filter((id) => id !== squad);
  if (!type) return OK;
  w.money[team] += squadCost(w, team, type);
  repeat(w, team, type, false);
  return OK;
}

function cancelTraining(w: World, team: Team, type: UnitType, at?: number): string {
  // Abbrechen beendet auch die Dauerproduktion
  const looped = repeat(w, team, type, false) === OK;
  for (const b of w.buildings) {
    if (b.team !== team || (at !== undefined && b.id !== at)) continue;
    // Mitglieder eines Trupps bleiben zusammen
    let i = b.queue.length - 1;
    while (i >= 0 && (b.queue[i] !== type || b.queueSquad[i])) i--;
    if (i < 0) continue;
    b.queue.splice(i, 1);
    b.queueSquad.splice(i, 1);
    if (i === 0) b.queueProgress = 0;
    w.money[team] += defOf(w, team, type).cost;
    return OK;
  }
  return looped ? OK : 'Kein Auftrag vorhanden';
}

/** Warum diese Forschung gerade nicht geht, sonst leer. */
export function whyNotResearch(w: World, team: Team, upgrade: UpgradeType): string {
  if (w.upgrades[team].includes(upgrade)) return 'Schon erforscht';
  if (w.creative) return OK;
  const labs = w.buildings.filter((b) => b.team === team && b.type === 'labor' && b.done && !b.dead);
  if (!labs.length) return `Dafür brauchst du: ${buildingDefOf(w, team, 'labor').name}`;
  if (labs.some((b) => b.research?.upgrade === upgrade)) return 'Wird schon erforscht';
  if (labs.every((b) => b.research)) return 'Es läuft schon eine Forschung';
  return w.money[team] < UPGRADES[upgrade].cost ? 'Nicht genug Vorräte' : OK;
}

function research(w: World, team: Team, upgrade: UpgradeType): string {
  const problem = whyNotResearch(w, team, upgrade);
  if (problem) return problem;
  if (w.creative) {
    applyUpgrade(w, team, upgrade);
    return OK;
  }
  w.money[team] -= UPGRADES[upgrade].cost;
  w.buildings.find((b) => b.team === team && b.type === 'labor' && b.done && !b.dead && !b.research)!.research = { upgrade, left: UPGRADES[upgrade].seconds };
  return OK;
}

function sell(w: World, b: Building): void {
  if (b.type === 'hq' && b.done) return;
  // Eine Baustelle abbrechen kostet nur, was schon verbaut ist.
  const share = b.done ? RULES.sellRefund * (b.hp / b.maxHp) : RULES.cancelRefund * (1 - b.progress);
  w.money[b.team] += b.def.cost * share;
  for (const type of b.queue) w.money[b.team] += defOf(w, b.team, type).cost;
  destroy(w, b, null);
}
