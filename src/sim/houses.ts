/**
 * Alles, worin Soldaten sitzen können: Zivilgebäude, eigene Bunker, Truppentransporter und Transporthubschrauber.
 * Aus Häusern, Bunkern und manchen Fahrzeugen schießen sie weiter. Feindlich besetzte Häuser kann man stürmen.
 */
import { addCaptive } from './captives';
import { WALLS } from '../data/walls';
import { AIRLIFT } from '../data/airlift';
import { UNITS, type UnitType } from '../data/units';
import { TAU } from '../core/math';
import { BUILDINGS, type BuildingType } from '../data/buildings';
import { GARRISON, RANKS, TRANSPORT } from '../data/rules';
import { CELL, cellAt, GRID, MAP, ROAD_CELLS, ROCK_CELLS, STREETS } from '../map/terrain';
import { freeSpot } from './collision';
import { earnCareer } from './career';
import { findTarget, reload, shoot } from './combat';
import { isLandingCraft, stepRamp } from './landing';
import { orderMove, orderStop } from './orders';
import { fieldToBuilding, fieldToCell, footprint, freeCellNear, isBlocked } from './pathing';
import type { Building, Entity, House, Occupant, Team, Unit, World } from './types';
import { moveTowards } from './units';
import { HUB_SEATS, isHauler, isHub, stepBoarding, unloadPlane } from './airlift';
import { AIR_HEIGHT, allied, buildingsChanged, defOf, gridSettled, KNOWN_TO_ALL, newBuilding, spawnUnit } from './world';
import { earn } from './income';

export const isHouse = (e: { kind: string; civil?: true }): e is House => e.civil === true;
/** Wem ein Haus gerade gehört, null = leer. */
export const ownerOf = (h: House): Team | null => (h.occupants.length ? h.team : null);
/** Plätze für Soldaten, 0 = hier kann niemand hinein. */
export const capacityOf = (e: Entity): number => (e.kind === 'building' && e.def.hub ? HUB_SEATS : e.kind === 'unit' ? (e.def.carries?.room ?? 0) : e.gate ? 0 : (e.def.civil?.capacity ?? e.def.shelter ?? 0));
/** Plätze, die jemand an Bord braucht. */
export const placesOf = (e: Entity, type: UnitType): number => (UNITS[type].armor === 'infantry' ? 1 : e.kind === 'unit' ? (e.def.carries?.vehicles ?? Infinity) : e.def.hub ? AIRLIFT.vehicles : Infinity);
export const loadOf = (e: Entity): number => e.occupants.reduce((sum, o) => sum + placesOf(e, o.type), 0);
export const freeRoom = (e: Entity): number => capacityOf(e) - loadOf(e);
/** Darf diese Einheit hier überhaupt hinein? */
export const canBoard = (u: Unit, e: Entity): boolean => !u.def.crew && !u.def.hauler && u !== e && (u.def.armor === 'infantry' || u.def.armor === 'vehicle') && placesOf(e, u.type) <= capacityOf(e);
/** So viele der Reihe nach, wie Platz ist. */
export function whoFits(units: Unit[], e: Entity, room: number): Unit[] {
  return units.filter((u) => {
    const places = placesOf(e, u.type);
    if (places > room) return false;
    room -= places;
    return true;
  });
}

export function addHouse(w: World, type: BuildingType, cx: number, cz: number): House {
  const house: House = { ...newBuilding(w, type, 0, cx, cz, true), civil: true, known: KNOWN_TO_ALL };
  w.houses.push(house);
  gridSettled(w, house);
  return house;
}

/** Einzelne Häuser rücken so weit wie nötig zur Seite, damit die Straße frei bleibt. */
function besideRoad(size: number, x: number, z: number): [number, number] {
  const free = (a: number, b: number): boolean => {
    for (let i = 0; i < size; i++) for (let k = 0; k < size; k++) {
      const c = (b + k) * GRID + a + i;
      if (ROAD_CELLS[c] || ROCK_CELLS[c]) return false;
    }
    return true;
  };
  if (free(x, z)) return [x, z];
  for (let r = 1; r < 10; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
    if (Math.max(Math.abs(a), Math.abs(b)) === r && free(x + a, z + b)) return [x + a, z + b];
  }
  return [x, z];
}

/** Stellt die Zivilgebäude der Karte auf, punktsymmetrisch wie alles andere. */
export function placeHouses(w: World): void {
  for (const [type, x, z] of [...MAP.houses.map(([t, hx, hz]) => [t, ...besideRoad(BUILDINGS[t].size, hx, hz)] as const), ...STREETS.plots.map((p) => [p.type, p.x, p.z] as const)]) {
    const { size } = BUILDINGS[type];
    addHouse(w, type, x, z);
    addHouse(w, type, GRID - x - size, GRID - z - size);
  }
  // Danach darf kein Hof ringsum zugebaut sein. Ein Haus weg kann den nächsten Hof öffnen, darum mehrere Runden
  for (let round = 0; round < 4 && openYards(w); round++);
}

/** Höfe bis zu dieser Größe in Zellen, aus denen kein Weg hinausführt, bekommen eine Lücke. */
const YARD = 160;

/** Wer in einem zugebauten Hof landet, käme nie wieder heraus. Deshalb fällt dort ein Haus weg, samt Spiegelbild. true = etwas geändert. */
function openYards(w: World): boolean {
  if (!w.houses.length) return false;
  const area = new Int32Array(GRID * GRID);
  const sizes = [0];
  for (let start = 0; start < area.length; start++) {
    if (area[start] || isBlocked(w, start)) continue;
    const id = sizes.length;
    const list = [start];
    area[start] = id;
    for (let i = 0; i < list.length; i++) {
      const c = list[i]!;
      const x = c % GRID;
      for (const n of [x > 0 ? c - 1 : -1, x < GRID - 1 ? c + 1 : -1, c - GRID, c + GRID]) {
        if (n < 0 || n >= area.length || area[n] || isBlocked(w, n)) continue;
        area[n] = id;
        list.push(n);
      }
    }
    sizes.push(list.length);
  }
  const gone = new Set<House>();
  const opened = new Set<number>();
  for (const h of [...w.houses].sort((a, b) => a.def.size - b.def.size)) {
    // Welche Flächen berührt das Haus?
    const beside = new Set<number>();
    for (const c of footprint(h)) for (const n of [c - 1, c + 1, c - GRID, c + GRID]) if (area[n]) beside.add(area[n]!);
    const yards = [...beside].filter((id) => sizes[id]! <= YARD && !opened.has(id));
    if (!yards.length || ![...beside].some((id) => sizes[id]! > YARD || opened.has(id))) continue;
    for (const id of yards) opened.add(id);
    gone.add(h);
    const twin = w.houses.find((o) => o !== h && Math.abs(o.x + h.x - GRID * CELL) < 0.1 && Math.abs(o.z + h.z - GRID * CELL) < 0.1);
    if (!twin) continue;
    gone.add(twin);
    for (const c of footprint(twin)) for (const n of [c - 1, c + 1, c - GRID, c + GRID]) if (area[n] && sizes[area[n]!]! <= YARD) opened.add(area[n]!);
  }
  if (!gone.size) return false;
  w.houses = w.houses.filter((h) => !gone.has(h));
  for (const h of gone) for (const c of footprint(h)) w.occupied[c] = 0;
  buildingsChanged(w);
  return true;
}

export const isInfantry = (u: Unit): boolean => u.def.armor === 'infantry';

export function findShelter(w: World, id: number): Entity | undefined {
  return w.houses.find((h) => h.id === id && !h.dead) ?? w.buildings.find((b) => b.id === id && !b.dead) ?? w.units.find((u) => u.id === id && !u.dead);
}

export function orderEnter(units: Unit[], shelter: Entity, order: 'enter' | 'capture' = 'enter'): void {
  for (const u of units) {
    u.order = order;
    u.guard = null;
    u.houseId = shelter.id;
    u.target = null;
    u.waypoint = null;
    u.workLeft = 0;
    u.repathIn = u.stuckFor = 0;
  }
}

export const stopHere = (u: Unit): void => {
  u.order = 'idle';
  [u.homeX, u.homeZ] = [u.x, u.z];
};

/** Geht zum Ziel. true = steht direkt davor. */
function approach(w: World, u: Unit, h: Entity, dt: number): boolean {
  const half = h.kind === 'building' ? (h.def.size * CELL) / 2 : h.radius * 0.6;
  const away = Math.hypot(Math.max(0, Math.abs(u.x - h.x) - half), Math.max(0, Math.abs(u.z - h.z) - half));
  if (away <= (h.kind === 'building' ? GARRISON.reach : h.def.armor === 'ship' ? TRANSPORT.reachShip : TRANSPORT.reach)) return true;
  // Ein Boot, das gerade zum Strand fährt, wird dort erwartet und nicht am Ufer entlang verfolgt
  const [tx, tz] = h.kind === 'unit' && h.def.armor === 'ship' && h.order === 'move' ? [h.goalX, h.goalZ] : [h.x, h.z];
  const field = h.kind === 'building' ? () => fieldToBuilding(w, h) : (wide: boolean) => fieldToCell(w, freeCellNear(w, cellAt(tx, tz)), wide);
  if (moveTowards(w, u, tx, tz, field, dt) && h.kind === 'building') stopHere(u);
  return false;
}

/** Auf dem Weg in ein Haus, einen Bunker oder ein Fahrzeug. */
export function stepEnter(w: World, u: Unit, dt: number): void {
  const h = findShelter(w, u.houseId);
  if (h && isHub(h)) {
    stepBoarding(w, u, h as Building, dt);
    return;
  }
  const civil = h?.kind === 'building' && isHouse(h);
  const own = h !== undefined && h.team === u.team && (!civil || h.occupants.length > 0);
  const taken = civil && !own && h.occupants.length > 0 && allied(w, h.team, u.team);
  if (!h || (!own && !civil) || taken || (own && freeRoom(h) < placesOf(h, u.type))) {
    stopHere(u);
    return;
  }
  if (!approach(w, u, h, dt)) return;
  if (h.kind === 'unit' && h.def.armor === 'ship') {
    // Warten, bis das Boot liegt und die Klappe offen ist, dann der Reihe nach hinein
    u.speed = 0;
    if (h.order !== 'idle') return;
    const crossing = w.units.filter((o) => !o.dead && o.exit?.boards && o.exit.building === h.id);
    if (h.dropping || crossing.reduce((sum, o) => sum + placesOf(h, o.type), placesOf(h, u.type)) > freeRoom(h)) return;
    if (crossing.some((o) => Math.hypot(o.x - u.x, o.z - u.z) < (isInfantry(u) && isInfantry(o) ? 1.1 : 5.5))) return;
    const angle = Math.atan2(h.x - u.x, h.z - u.z);
    u.exit = { building: h.id, facing: 0, left: Math.max(0.5, Math.hypot(h.x - u.x, h.z - u.z) - (isInfantry(u) ? 3 : 1)), angle, boards: true };
    return;
  }
  // Am Hubschrauber warten, bis er gelandet ist
  if (h.kind === 'unit' && h.def.armor === 'air' && h.hover > 0.08) {
    u.speed = 0;
    return;
  }
  if (h.occupants.length && !own) {
    u.speed = 0;
    u.heading = u.turret = Math.atan2(h.x - u.x, h.z - u.z);
    if (u.stormAt === undefined) {
      // Die ganze Gruppe wartet an der Tür, dann geht einer nach dem anderen hinein
      const mates = w.units.filter((o) => o !== u && !o.dead && o.houseId === h.id && o.stormAt !== undefined && o.team === u.team);
      u.stormAt = mates.length ? Math.max(...mates.map((o) => o.stormAt!)) + GARRISON.storm.fight : w.time + GARRISON.storm.stack;
      if (!mates.length) w.emit({ type: 'storm', what: 'tuer', house: h, unit: u, won: false });
    }
    if (w.time < u.stormAt) return;
    u.stormAt = undefined;
    if (!storm(w, u, h as House)) return;
  }
  u.stormAt = undefined;
  join(w, u, h);
}

function join(w: World, u: Unit, h: Entity): void {
  h.team = u.team;
  h.occupants.push({ type: u.type, hp: u.hp, xp: u.xp, rank: u.rank, cooldown: 0.4 });
  if (h.kind === 'unit') h.boardedAt = w.time;
  // Kein Verlust, nur nicht mehr auf dem Feld
  u.dead = true;
  w.emit({ type: 'garrison', shelter: h, team: u.team, inside: true, unit: u });
}

/** Über die Klappe im Boot angekommen. Ist das Boot inzwischen weg oder voll, geht es zurück an Land. */
export function stepAboard(w: World, u: Unit, id: number): void {
  const boat = w.units.find((o) => o.id === id && !o.dead);
  if (boat && freeRoom(boat) >= placesOf(boat, u.type)) {
    join(w, u, boat);
    return;
  }
  [u.x, u.z] = freeSpot(w, u.type, u.x, u.z);
  stopHere(u);
}

/** Springt aus dem Haus, rennt ein Stück und bricht verletzt zusammen. Wer ihn findet, nimmt ihn fest oder rettet ihn. */
function flee(w: World, h: House, foe: Occupant): void {
  const a = w.rng.next() * TAU;
  const out = h.radius + 1.2;
  const before = w.captives.length;
  addCaptive(w, 'verwundet', h.team, h.x + Math.sin(a) * out, h.z + Math.cos(a) * out, a);
  const c = w.captives[before];
  if (!c) return;
  c.soldier = foe.type;
  c.flee = [h.x + Math.sin(a) * (out + GARRISON.storm.run), h.z + Math.cos(a) * (out + GARRISON.storm.run)];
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
    earnCareer(w, u.team, defOf(w, h.team, foe.type).cost);
    u.hp *= 0.75;
    const free = h.occupants.length === 0;
    w.emit({ type: 'storm', what: free ? 'frei' : 'kampf', house: h, unit: u, won: true });
    // Der Letzte gibt manchmal auf und rennt verletzt davon
    if (free && w.rng.next() < GARRISON.storm.flees) flee(w, h, foe);
    return free;
  }
  foe.hp *= 0.75;
  u.dead = true;
  w.emit({ type: 'storm', what: 'kampf', house: h, unit: u, won: false });
  w.kills[h.team]++;
  w.losses[u.team]++;
  earnCareer(w, h.team, u.def.cost);
  return false;
}

/** Liegt das Schiff nah genug am Ufer, um Soldaten abzusetzen? */
export function atShore(w: World, ship: Unit): boolean {
  const cell = freeCellNear(w, cellAt(ship.x, ship.z), 6);
  return !isBlocked(w, cell) && Math.hypot(((cell % GRID) + 0.5) * CELL - ship.x, (Math.floor(cell / GRID) + 0.5) * CELL - ship.z) < TRANSPORT.reachShip + 1.5;
}

/** Alle steigen aus. `share`: Anteil der Lebenspunkte, der ihnen bleibt. */
export function evacuate(w: World, h: Entity, share = 1): Unit[] {
  const count = h.occupants.length;
  if (!count) return [];
  const reach = h.kind === 'building' ? (h.def.size * CELL) / 2 + 1.6 : h.radius + 1.4;
  const out = h.occupants.map((o, i) => {
    const a = (i / count) * TAU + 0.6;
    return leave(w, h, o, h.x + Math.cos(a) * reach, h.z + Math.sin(a) * reach, share);
  });
  h.occupants = [];
  w.emit({ type: 'garrison', shelter: h, team: h.team, inside: false });
  return out;
}

export function leave(w: World, h: Entity, o: Occupant, atX: number, atZ: number, share: number, init: Partial<Unit> = {}): Unit {
  const [x, z] = freeSpot(w, o.type, atX, atZ);
  const heading = Math.atan2(x - h.x, z - h.z);
  const unit = spawnUnit(w, o.type, h.team, x, z, { heading, xp: o.xp, rank: o.rank, ...init });
  unit.hp = Math.max(1, Math.min(unit.maxHp, o.hp * share));
  if (init.fall && share === 1) unit.raid = true;
  if (share === 1 && !init.fall) w.emit({ type: 'stepsOut', shelter: h, unit });
  if (share === 1 && !init.fall) orderMove(w, [unit], 'attackMove', x + Math.sin(heading) * 1.5, z + Math.cos(heading) * 1.5);
  return unit;
}

/** Nur einer dieser Art steigt aus. Leer, wenn es geklappt hat. */
export function letOut(w: World, h: Entity, type: UnitType): string {
  const i = h.occupants.findIndex((o) => o.type === type);
  if (i < 0) return 'So jemand ist nicht an Bord';
  if (h.kind === 'unit' && isHauler(h)) {
    const problem = unloadPlane(h, 1);
    if (!problem) h.occupants.unshift(...h.occupants.splice(i, 1));
    return problem;
  }
  if (h.kind === 'unit' && h.def.armor === 'air') {
    // Der Hubschrauber setzt ihn am Seil oder am Schirm ab, dafür kommt er nach vorn
    h.occupants.unshift(...h.occupants.splice(i, 1));
    return startDrop(h, 1);
  }
  if (h.kind === 'unit' && h.def.armor === 'ship' && !atShore(w, h)) return 'Fahr erst näher ans Ufer';
  const [o] = h.occupants.splice(i, 1);
  const cell = freeCellNear(w, cellAt(h.x, h.z), 8);
  const reach = h.kind === 'building' ? (h.def.size * CELL) / 2 + 1.6 : h.radius + 1.4;
  const ship = h.kind === 'unit' && h.def.armor === 'ship';
  const [x, z] = ship ? [((cell % GRID) + 0.5) * CELL, (Math.floor(cell / GRID) + 0.5) * CELL] : [h.x + Math.sin(h.turret) * reach, h.z + Math.cos(h.turret) * reach];
  leave(w, h, o!, x, z, 1);
  w.emit({ type: 'garrison', shelter: h, team: h.team, inside: false });
  return '';
}

/** Hubschrauber: im Flug springen sie mit Fallschirmen, im Schweben kommen sie am Seil herunter. `only`: nur so viele. */
export function startDrop(u: Unit, only?: number): string {
  const flying = (u.order === 'move' || u.order === 'attackMove') && u.speed > TRANSPORT.jumpFrom;
  if (!u.dropping) u.dropIn = flying ? 0.1 : TRANSPORT.ropesFirst;
  u.dropOnly = only === undefined ? undefined : (u.dropping ? (u.dropOnly ?? 0) : 0) + only;
  u.dropping = true;
  u.jumping = flying;
  if (!flying) orderStop([u]);
  return '';
}

/** Aus dem Hubschrauber seilt sich einer nach dem anderen ab. */
export function stepUnload(w: World, u: Unit, dt: number): void {
  if (!u.dropping) return;
  u.dropIn -= dt;
  if (u.dropIn > 0) return;
  const o = u.dropOnly === 0 ? undefined : u.occupants.shift();
  if (!o) {
    u.dropping = u.jumping = false;
    u.dropOnly = undefined;
    return;
  }
  if (u.dropOnly) u.dropOnly--;
  if (u.jumping) {
    // Hinten heraus, abwechselnd links und rechts, unten sammeln sie sich in Flugrichtung
    u.dropIn = TRANSPORT.jumpEvery;
    const out = u.occupants.length % 2 ? 1.1 : -1.1;
    const cell = freeCellNear(w, cellAt(u.x - Math.sin(u.heading) * 2 + Math.cos(u.heading) * out, u.z - Math.cos(u.heading) * 2 - Math.sin(u.heading) * out));
    leave(w, u, o, ((cell % GRID) + 0.5) * CELL, (Math.floor(cell / GRID) + 0.5) * CELL, 1, { fall: AIR_HEIGHT - 0.6, heading: u.heading });
    if (!u.occupants.length) w.emit({ type: 'garrison', shelter: u, team: u.team, inside: false });
    return;
  }
  u.dropIn = TRANSPORT.every;
  const side = u.occupants.length % 2 ? TRANSPORT.ropeSide : -TRANSPORT.ropeSide;
  const [sin, cos] = [Math.sin(u.heading), Math.cos(u.heading)];
  const cell = freeCellNear(w, cellAt(u.x, u.z));
  const free = cell === cellAt(u.x, u.z);
  const [x, z] = free ? [u.x + cos * side, u.z - sin * side] : [((cell % GRID) + 0.5) * CELL, (Math.floor(cell / GRID) + 0.5) * CELL];
  const unit = leave(w, u, o, x, z, 1, { fall: AIR_HEIGHT - 0.6, onRope: true, heading: u.heading });
  if (free) [unit.x, unit.z, unit.prevX, unit.prevZ] = [x, z, x, z];
  // Unten laufen sie auseinander und sichern rundum
  const a = u.heading + (side > 0 ? Math.PI / 2 : -Math.PI / 2) + ((u.occupants.length >> 1) % 4) * 0.55 - 0.8;
  orderMove(w, [unit], 'attackMove', x + Math.sin(a) * TRANSPORT.ringAt, z + Math.cos(a) * TRANSPORT.ringAt);
  if (!u.occupants.length) w.emit({ type: 'garrison', shelter: u, team: u.team, inside: false });
}

export function stepHouses(w: World, dt: number): void {
  for (const h of w.houses) {
    if (h.dead || !h.occupants.length) continue;
    earn(w, h.team, (h.def.civil!.income ?? 0) * dt);
    fireOut(w, h, dt);
  }
  for (const b of w.buildings) if (!b.dead && b.done && b.stun <= 0 && b.occupants.length) fireOut(w, b, dt);
  for (const u of w.units) {
    if (u.dead) continue;
    if (u.def.carries?.fire && u.occupants.length && u.stun <= 0 && u.stance !== 'ruhe') fireOut(w, u, dt);
    if (u.dropping && !isHauler(u)) {
      if (isLandingCraft(u)) stepRamp(w, u, dt);
      else stepUnload(w, u, dt);
    }
    if (u.def.heals) heal(w, u, dt);
    if (u.def.leads) lead(w, u);
  }
}

/** Sanitäter versorgen Soldaten in der Nähe. */
function heal(w: World, medic: Unit, dt: number): void {
  const { radius, perSecond } = medic.def.heals!;
  for (const u of w.units) {
    if (u === medic || u.dead || u.team !== medic.team || !isInfantry(u) || u.hp >= u.maxHp) continue;
    if (Math.hypot(u.x - medic.x, u.z - medic.z) > radius) continue;
    u.hp = Math.min(u.maxHp, u.hp + perSecond * dt);
    u.healedAt = w.time;
  }
}

/** Commander: Seine Leute halten mehr aus und schießen schneller. */
function lead(w: World, chief: Unit): void {
  const leads = chief.def.leads!;
  for (const u of w.units) {
    if (u === chief || u.dead || u.team !== chief.team || !isInfantry(u) || Math.hypot(u.x - chief.x, u.z - chief.z) > leads.radius) continue;
    // Schutzschirm und Sturmbefehl gehen vor
    if (u.boost && w.time < u.ledUntil) continue;
    [u.led, u.ledUntil, u.boost] = [leads, w.time + 0.2, ''];
  }
}

/** Alle Insassen suchen sich selbst Ziele. */
function fireOut(w: World, h: Entity, dt: number): void {
  for (const o of h.occupants) {
    o.cooldown -= dt;
    if (o.cooldown > 0) continue;
    const { weapon } = defOf(w, h.team, o.type);
    if (!weapon) continue;
    const range = weapon.range + (h.kind === 'building' ? GARRISON.rangeBonus : 0);
    const target = findTarget(w, h, weapon, range);
    if (!target) {
      o.cooldown = GARRISON.lookEvery;
      continue;
    }
    // Aus einem der Fenster auf der Seite des Ziels
    const before = [h.turret, h.cooldown] as const;
    h.turret = Math.atan2(target.x - h.x, target.z - h.z);
    const half = h.kind === 'building' ? (h.def.size * CELL) / 2 : 1.3;
    const floors = h.kind === 'building' ? Math.max(1, Math.floor(h.def.height / 2.4)) : 1;
    const muzzle = { forward: half, height: h.type === 'mauer' ? WALLS.walk + 1.3 : 1.5 + Math.floor(w.rng.next() * floors) * 2.2, side: w.rng.next() * half * 0.7 };
    shoot(w, h, target, { ...weapon, range, damage: weapon.damage * RANKS.damage[o.rank]!, muzzle });
    h.cooldown = 0;
    reload(h, weapon.cooldown * (0.9 + w.rng.next() * 0.2), 0);
    o.cooldown = h.cooldown;
    // Fahrzeuge haben einen eigenen Turm mit eigener Nachladezeit.
    if (h.kind === 'unit') [h.turret, h.cooldown] = before;
  }
}

/* ---------- Gebäude einnehmen ---------- */

/** Pionier: geht zum feindlichen Gebäude und übernimmt es nach einigen Sekunden. */
export function stepCapture(w: World, u: Unit, dt: number): void {
  const b = w.buildings.find((o) => o.id === u.houseId && !o.dead);
  if (!b || allied(w, b.team, u.team) || !b.done) {
    stopHere(u);
    return;
  }
  if (!approach(w, u, b, dt)) return;
  u.speed = 0;
  u.heading = u.turret = Math.atan2(b.x - u.x, b.z - u.z);
  u.workLeft += dt;
  if (u.workLeft < u.def.captures!) return;
  takeOver(w, b, u.team);
  u.dead = true;
}

/** Das Gebäude wechselt die Seite. Es bekommt die Werte des neuen Besitzers, der Schaden bleibt. */
function takeOver(w: World, b: Building, team: Team): void {
  const share = b.hp / b.maxHp;
  const from = b.team;
  evacuate(w, b, 1);
  const fresh = newBuilding(w, b.type, team, b.cellX, b.cellZ, true);
  Object.assign(b, { team, def: fresh.def, maxHp: fresh.maxHp, hp: fresh.maxHp * share, queue: [], queueSquad: [], queueProgress: 0, rally: null, rallyInto: null, target: null, repairing: false, charge: 0, research: null, known: true, captured: true });
  // Jets ohne Flughafen suchen sich einen neuen.
  for (const o of w.units) if (o.flight?.base === b.id && o.team === from) o.flight.base = 0;
  gridSettled(w, b);
  w.emit({ type: 'captured', building: b, team });
}
