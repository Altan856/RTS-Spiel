/**
 * Formation am Boden: Die Gruppe stellt sich auf, marschiert dann im gleichen Tempo und wartet auf Nachzügler,
 * so wie die Jets in der Luft. Starke Fahrzeuge fahren vorn, Artillerie hinten, und alle kommen gleichzeitig in Schussweite.
 */
import { clamp } from '../core/math';
import { MARCH, STEERING } from '../data/rules';
import { CELL, cellAt, GRID, WORLD } from '../map/terrain';
import { fieldToBuilding, fieldToCell, freeCellNear, isBlocked, lineIsFree, onWater } from './pathing';
import type { March, Unit, World } from './types';
import { flies, layerOf, LAYERS, swims } from './units';
import { distanceTo } from './world';

type Place = [x: number, z: number];

/** Wer steht wo? 0 = ganz vorn. */
function rowOf(u: Unit): number {
  const weapon = u.def.weapon!;
  if (weapon.stationary || weapon.minRange) return 3;
  if (u.def.armor === 'infantry') return weapon.kind === 'mg' ? 1 : 2;
  return u.def.hp >= MARCH.heavyFrom ? 0 : 2;
}

/** Wer an einer Formation teilnehmen kann: bewaffnet und kein Jet, die fliegen ihre eigene. */
export const canMarch = (u: Unit): boolean => u.def.weapon !== undefined && !u.flight;

/** Marschiert diese Auswahl gemeinsam? */
export function inFormation(units: Unit[]): boolean {
  const able = units.filter(canMarch);
  return able.length > 1 && able.every((u) => u.formation);
}

const spaceOf = (u: Unit): number => (u.def.turnRate ? Math.max(u.def.body.width, u.def.body.length * 0.72) / 2 + STEERING.parkingRoom : u.def.body.width / 2 + MARCH.infantryGap);

/** Plätze der Gruppe relativ zur Mitte: seitlich und nach hinten. In jeder Reihe bleibt die Reihenfolge, damit sich Wege nicht kreuzen. */
function layout(units: Unit[], angle: number): Map<Unit, { side: number; back: number }> {
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const wide = Math.max(2, Math.ceil(Math.sqrt(units.length * MARCH.wideness)));
  const rows: Unit[][] = [];
  for (const kind of [0, 1, 2, 3]) {
    const list = units.filter((u) => rowOf(u) === kind);
    const count = Math.ceil(list.length / wide);
    // Gleichmäßig verteilt statt einer vollen und einer fast leeren Reihe
    for (let i = 0; i < count; i++) rows.push(list.slice(Math.round((i * list.length) / count), Math.round(((i + 1) * list.length) / count)));
  }
  const places = new Map<Unit, { side: number; back: number }>();
  let depth = 0;
  for (const row of rows) {
    row.sort((a, b) => a.x * cos - a.z * sin - (b.x * cos - b.z * sin));
    const width = row.reduce((sum, u) => sum + spaceOf(u) * 2, 0);
    const room = Math.max(...row.map(spaceOf));
    let side = -width / 2;
    for (const u of row) {
      side += spaceOf(u);
      places.set(u, { side, back: depth + room });
      side += spaceOf(u);
    }
    depth += room * 2;
  }
  for (const p of places.values()) p.back -= depth / 2;
  return places;
}

/** Freier Platz an dieser Stelle oder dicht daneben. */
function settle(w: World, u: Unit, x: number, z: number, cx: number, cz: number): Place {
  const [px, pz] = [clamp(x, 3, WORLD - 3), clamp(z, 3, WORLD - 3)];
  if (flies(u) || (!isBlocked(w, cellAt(px, pz)) && lineIsFree(w, cx, cz, px, pz, 0.3))) return [px, pz];
  // Hinter einem Hindernis: näher an die Mitte rücken, bis es passt
  for (const share of [0.75, 0.5, 0.25]) {
    const [nx, nz] = [cx + (px - cx) * share, cz + (pz - cz) * share];
    if (!isBlocked(w, cellAt(nx, nz)) && lineIsFree(w, cx, cz, nx, nz, 0.3)) return [nx, nz];
  }
  return [cx, cz];
}

/** Bildet aus den Einheiten mit eingeschalteter Formation eine Gruppe. Aufträge und Ziele sind da schon verteilt. */
export function formMarch(w: World, units: Unit[], order: March['order'], x: number, z: number): void {
  for (const layer of LAYERS) {
    const group = units.filter((u) => u.formation && canMarch(u) && layerOf(u) === layer && !u.dead);
    if (group.length > 1) onWater(layer === 'sea', () => formGroup(w, group, order, x, z, layer === 'air'));
  }
}

function formGroup(w: World, group: Unit[], order: March['order'], x: number, z: number, air: boolean): void {
  const mx = group.reduce((sum, u) => sum + u.x, 0) / group.length;
  const mz = group.reduce((sum, u) => sum + u.z, 0) / group.length;
  const way = Math.hypot(x - mx, z - mz);
  const angle = way > 3 ? Math.atan2(x - mx, z - mz) : group[0]!.heading;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const places = layout(group, angle);
  const pace = Math.min(...group.map((u) => u.def.speed));
  const start = air ? cellAt(mx, mz) : freeCellNear(w, cellAt(mx, mz));
  const [sx, sz]: Place = isBlocked(w, cellAt(mx, mz)) && !air ? [((start % GRID) + 0.5) * CELL, (Math.floor(start / GRID) + 0.5) * CELL] : [mx, mz];
  const goal = air ? cellAt(x, z) : freeCellNear(w, cellAt(x, z));
  const [gx, gz]: Place = isBlocked(w, cellAt(x, z)) && !air ? [((goal % GRID) + 0.5) * CELL, (Math.floor(goal / GRID) + 0.5) * CELL] : [x, z];
  const march: March = { order, x: gx, z: gz, cell: goal, pace, gathering: way > MARCH.gatherFrom, time: 0, limit: 0, waited: 0 };
  let farthest = 0;
  for (const u of group) {
    const { side, back } = places.get(u)!;
    const at = (cx: number, cz: number): Place => settle(w, u, cx + cos * side - sin * back, cz - sin * side - cos * back, cx, cz);
    const [ax, az] = at(sx, sz);
    farthest = Math.max(farthest, Math.hypot(ax - u.x, az - u.z));
    u.march = { group: march, x: ax, z: az, back, side: [cos * side, -sin * side], speed: pace };
    if (order !== 'attack') [u.goalX, u.goalZ] = at(gx, gz);
  }
  march.limit = Math.min(MARCH.gatherMost, farthest / pace + MARCH.gatherSpare);
}

/** Weg, den diese Einheit noch vor sich hat, bis die Formation am Ziel oder in Schussweite ist. */
function remaining(w: World, u: Unit, m: March, straight: boolean): number {
  if (m.order === 'attack' && u.target) {
    const range = u.def.weapon!.range * 0.93;
    if (straight || flies(u)) return distanceTo(u, u.target) - range;
    const field = u.target.kind === 'building' && !swims(u) ? fieldToBuilding(w, u.target) : fieldToCell(w, freeCellNear(w, cellAt(u.target.x, u.target.z)));
    return (field[cellAt(u.x, u.z)]! * CELL) / 10 - range;
  }
  if (straight || flies(u)) return Math.hypot(u.goalX - u.x, u.goalZ - u.z);
  return (fieldToCell(w, m.cell)[cellAt(u.x, u.z)]! * CELL) / 10 - u.march!.back;
}

/** Bestimmt mehrmals pro Sekunde, wie schnell jeder in seiner Formation gehen darf. */
export function stepMarches(w: World, dt: number): void {
  w.marchIn -= dt;
  if (w.marchIn > 0) return;
  w.marchIn = MARCH.every;
  const groups = new Map<March, Unit[]>();
  for (const u of w.units) {
    if (!u.march) continue;
    // Angekommen, umkommandiert oder Ziel zerstört: raus aus der Marschordnung.
    if (u.dead || u.order !== u.march.group.order) u.march = null;
    else groups.set(u.march.group, [...(groups.get(u.march.group) ?? []), u]);
  }
  for (const [m, units] of groups) {
    m.time += MARCH.every;
    if (units.length < 2) {
      for (const u of units) u.march = null;
      continue;
    }
    if (m.gathering) {
      const ready = units.every((u) => u.target || Math.hypot(u.x - u.march!.x, u.z - u.march!.z) < MARCH.inPlace);
      if (ready || m.time > m.limit) m.gathering = false;
      // Beim Aufstellen darf jeder so schnell laufen, wie er kann.
      for (const u of units) u.march!.speed = u.def.speed;
      continue;
    }
    onWater(layerOf(units[0]!) === 'sea', () => march(w, m, units));
  }
}

function march(w: World, m: March, units: Unit[]): void {
  const mx = units.reduce((sum, u) => sum + u.x, 0) / units.length;
  const mz = units.reduce((sum, u) => sum + u.z, 0) / units.length;
  const straight = lineIsFree(w, mx, mz, m.x, m.z, 1);
  const left = units.map((u) => remaining(w, u, m, straight));
  const last = Math.max(...left);
  m.pace = Math.min(...units.map((u) => u.def.speed));
  const fighting = units.some((u) => u.target && m.order !== 'attack');
  // Auf dem letzten Stück sucht jeder nur noch seinen Platz.
  if (!fighting && last < MARCH.releaseAt) {
    for (const u of units) u.march!.speed = m.order === 'attack' ? u.def.speed : m.pace;
    return;
  }
  const waiting = last - Math.min(...left) > MARCH.spread;
  m.waited = waiting && !fighting ? m.waited + MARCH.every : Math.max(0, m.waited - MARCH.every);
  units.forEach((u, i) => {
    const ahead = last - left[i]!;
    if (m.waited > MARCH.patience && ahead < 1) {
      // Kommt einfach nicht nach: Die anderen gehen weiter, er folgt allein.
      u.march = null;
      m.waited = 0;
      return;
    }
    // Der Letzte gibt Gas, die Vorderen werden langsamer. Ganz stehen bleibt nur, wer weit voraus ist, sonst verstellt er den anderen den Weg.
    const share = 1.3 - (ahead / MARCH.spread) * 0.75;
    u.march!.speed = ahead > MARCH.spread * 2.5 ? 0 : clamp(m.pace * share, m.pace * 0.35, u.def.speed);
  });
}
