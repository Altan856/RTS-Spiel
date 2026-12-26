/**
 * Formation am Boden: Die Gruppe stellt sich auf, marschiert dann im gleichen Tempo und wartet auf Nachzügler,
 * so wie die Jets in der Luft. Panzer fahren als Schutz vorn, dahinter verteilen sich die Soldaten, Artillerie kommt zuletzt.
 * Alle folgen einer gemeinsamen Linie, jeder auf seiner Spur. In Engstellen wird daraus eine Kolonne.
 */
import { clamp } from '../core/math';
import { MARCH, STEERING } from '../data/rules';
import { CELL, cellAt, GRID, WORLD } from '../map/terrain';
import { fieldToBuilding, fieldToCell, freeCellNear, isBlocked, lineIsFree, nextWaypoint, onWater } from './pathing';
import type { March, Unit, World } from './types';
import { flies, layerOf, LAYERS, swims } from './units';
import { distanceTo } from './world';

type Place = [x: number, z: number];

/** Reihen von vorn nach hinten: Panzer als Schutz, dahinter Soldaten, leichte Fahrzeuge, ganz hinten alles, was weit schießt. */
const enum Row { heavy, rifle, infantry, light, long }
function rowOf(u: Unit): Row {
  const { weapon, armor, hp } = u.def;
  if (weapon && (weapon.stationary || weapon.minRange)) return Row.long;
  if (armor === 'infantry') return weapon?.kind === 'mg' ? Row.rifle : Row.infantry;
  return hp >= MARCH.heavyFrom ? Row.heavy : Row.light;
}

/** Wer an einer Formation teilnehmen kann: bewaffnet oder Sanitäter. Jets fliegen ihre eigene. */
export const canMarch = (u: Unit): boolean => (u.def.weapon !== undefined || u.def.heals !== undefined) && !u.flight;

/** Marschiert diese Auswahl gemeinsam? */
export function inFormation(units: Unit[]): boolean {
  const able = units.filter(canMarch);
  return able.length > 1 && able.every((u) => u.formation);
}

const spaceOf = (u: Unit): number => (u.def.turnRate ? Math.max(u.def.body.width, u.def.body.length * 0.72) / 2 + STEERING.parkingRoom : u.def.body.width / 2 + MARCH.infantryGap);

/** Breite der Gruppe im freien Gelände. */
function naturalWidth(units: Unit[]): number {
  const area = units.reduce((sum, u) => sum + (spaceOf(u) * 2) ** 2, 0);
  return Math.max(...units.map((u) => spaceOf(u) * 2)) + Math.sqrt(area * MARCH.wideness);
}

/** Plätze der Gruppe relativ zur Mitte: seitlich und nach hinten, höchstens `width` breit. In jeder Reihe bleibt die Reihenfolge, damit sich Wege nicht kreuzen. */
function layout(units: Unit[], angle: number, width: number): Map<Unit, { side: number; back: number }> {
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const rows: { units: Unit[]; foot: boolean }[] = [];
  for (const kind of [Row.heavy, Row.rifle, Row.infantry, Row.light, Row.long]) {
    // Wer schon weiter vorn ist, bleibt vorn, sonst müssten sich die Reihen durcheinander drängen
    const list = units.filter((u) => rowOf(u) === kind).sort((a, b) => b.x * sin + b.z * cos - (a.x * sin + a.z * cos));
    if (!list.length) continue;
    const perRow = Math.max(1, Math.floor(width / (list.reduce((sum, u) => sum + spaceOf(u) * 2, 0) / list.length)));
    const count = Math.ceil(list.length / perRow);
    // Gleichmäßig verteilt statt einer vollen und einer fast leeren Reihe
    for (let i = 0; i < count; i++) rows.push({ units: list.slice(Math.round((i * list.length) / count), Math.round(((i + 1) * list.length) / count)), foot: !list[0]!.def.turnRate });
  }
  const widthOf = (row: Unit[]): number => row.reduce((sum, u) => sum + spaceOf(u) * 2, 0);
  const front = Math.max(0, ...rows.filter((r) => !r.foot).map((r) => widthOf(r.units)));
  const places = new Map<Unit, { side: number; back: number }>();
  let depth = 0;
  for (const { units: row, foot } of rows) {
    row.sort((a, b) => a.x * cos - a.z * sin - (b.x * cos - b.z * sin));
    // Soldaten nutzen die ganze Deckung der Fahrzeuge
    const extra = foot ? Math.max(0, Math.min((front - widthOf(row)) / row.length, MARCH.infantrySpread - spaceOf(row[0]!) * 2)) : 0;
    const room = Math.max(...row.map((u) => (u.def.turnRate ? Math.max(spaceOf(u), u.def.body.length / 2 + STEERING.parkingRoom) : spaceOf(u) + 0.25)));
    let side = -(widthOf(row) + extra * row.length) / 2;
    for (const u of row) {
      side += spaceOf(u) + extra / 2;
      places.set(u, { side, back: depth + room });
      side += spaceOf(u) + extra / 2;
    }
    depth += room * 2;
  }
  for (const p of places.values()) p.back -= depth / 2;
  return places;
}

/** Gemeinsame Linie von der Mitte der Gruppe zum Ziel, geglättet, mit dem freien Platz auf beiden Seiten. */
function trace(w: World, m: March, sx: number, sz: number, air: boolean): void {
  const corners: Place[] = [[sx, sz]];
  let [x, z] = [sx, sz];
  for (let i = 0; i < 90; i++) {
    if (air || lineIsFree(w, x, z, m.x, m.z, 1.4)) break;
    const next = nextWaypoint(w, x, z, fieldToCell(w, m.cell, true), 1.4) ?? nextWaypoint(w, x, z, fieldToCell(w, m.cell));
    if (!next || Math.hypot(next[0] - x, next[1] - z) < 0.3) break;
    corners.push(next);
    [x, z] = next;
  }
  corners.push([m.x, m.z]);
  const points: Place[] = [];
  let carry = 0;
  for (let i = 1; i < corners.length; i++) {
    const [[ax, az], [bx, bz]] = [corners[i - 1]!, corners[i]!];
    const length = Math.hypot(bx - ax, bz - az);
    for (; carry < length; carry += MARCH.stride) points.push([ax + ((bx - ax) * carry) / length, az + ((bz - az) * carry) / length]);
    carry -= length;
  }
  points.push([m.x, m.z]);
  // Ecken abrunden, solange die Linie frei bleibt
  for (let pass = 0; pass < 6 && !air; pass++) {
    for (let i = 1; i < points.length - 1; i++) {
      const [a, b, c] = [points[i - 1]!, points[i]!, points[i + 1]!];
      const n: Place = [(a[0] + b[0] * 2 + c[0]) / 4, (a[1] + b[1] * 2 + c[1]) / 4];
      if (lineIsFree(w, a[0], a[1], n[0], n[1], 1.4) && lineIsFree(w, n[0], n[1], c[0], c[1], 1.4)) points[i] = n;
    }
  }
  m.path = points.flat();
  m.free = points.flatMap(([px, pz], i) => {
    if (air) return [99, 99];
    const angle = heading(m, i);
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    return [-1, 1].map((side) => {
      let d = 1;
      while (d < MARCH.corridor) {
        const [ox, oz] = [px + cos * side * d, pz - sin * side * d];
        if (ox < 1 || oz < 1 || ox > WORLD - 1 || oz > WORLD - 1 || isBlocked(w, cellAt(ox, oz))) break;
        d++;
      }
      return d - 0.5;
    });
  });
}

const last = (m: March): number => m.path.length / 2 - 1;

/** Fahrtrichtung der Linie an diesem Punkt. */
function heading(m: March, i: number): number {
  const a = clamp(i - 1, 0, last(m)) * 2;
  const b = clamp(i + 1, 0, last(m)) * 2;
  return Math.atan2(m.path[b]! - m.path[a]!, m.path[b + 1]! - m.path[a + 1]!);
}

/** Nächster Punkt der Linie. Gesucht wird nur in der Nähe des letzten, damit Schleifen nicht verwirren. */
function locate(u: Unit, m: March, back = 2, ahead = 8): number {
  let best = u.march!.at;
  let bestDist = Infinity;
  for (let i = Math.max(0, u.march!.at - back); i <= Math.min(last(m), u.march!.at + ahead); i++) {
    const d = (m.path[i * 2]! - u.x) ** 2 + (m.path[i * 2 + 1]! - u.z) ** 2;
    if (d < bestDist) [bestDist, best] = [d, i];
  }
  return best;
}

/** Punkt auf der eigenen Spur ein Stück voraus. null: Der Weg geht direkt zum eigenen Platz. */
export function laneAhead(u: Unit): Place | null {
  const own = u.march;
  if (!own || own.group.gathering || !own.group.path.length || (u.target && u.order !== 'attack')) return null;
  const m = own.group;
  own.at = locate(u, m, 1, 4);
  const i = own.at + Math.max(2, Math.ceil((3 + u.def.speed * 0.6) / MARCH.stride));
  if (i > last(m) - (m.order === 'attack' ? MARCH.attackFrom : MARCH.releaseAt) / MARCH.stride) return null;
  const angle = heading(m, i);
  let [left, right] = [Infinity, Infinity];
  for (let k = Math.max(0, i - 2); k <= Math.min(last(m), i + 2); k++) [left, right] = [Math.min(left, m.free[k * 2]!), Math.min(right, m.free[k * 2 + 1]!)];
  // Ist auf einer Seite kein Platz, rückt die ganze Gruppe hinüber
  const half = m.width / 2;
  const shift = left + right < m.width ? (right - left) / 2 : clamp(0, half - left, right - half);
  const room = spaceOf(u);
  const lane = left + right < room * 2 ? (right - left) / 2 : clamp(own.lane + shift, room - left, right - room);
  return [m.path[i * 2]! + Math.cos(angle) * lane, m.path[i * 2 + 1]! - Math.sin(angle) * lane];
}

/** Breite, die zwischen diesen Punkten und ein Stück voraus möglich ist. */
function roomFor(m: March, from: number, to: number): number {
  let room = Infinity;
  for (let i = from; i <= Math.min(last(m), to + MARCH.lookAhead / MARCH.stride); i++) room = Math.min(room, m.free[i * 2]! + m.free[i * 2 + 1]!);
  return room < MARCH.fileBelow ? 1 : Math.min(m.natural, room - 1);
}

/** Passt die Breite der Gruppe dem Platz an: Kolonne in Engstellen, danach wieder auffächern. */
function adapt(w: World, m: March, units: Unit[]): void {
  let [from, to] = [Infinity, 0];
  for (const u of units) {
    u.march!.at = locate(u, m);
    [from, to] = [Math.min(from, u.march!.at), Math.max(to, u.march!.at)];
  }
  const wanted = roomFor(m, from, to);
  if (wanted >= m.width * 0.92 && !(wanted > m.width * 1.25 && w.time - m.changed > MARCH.fanOutAfter)) return;
  m.width = wanted;
  m.changed = w.time;
  m.waited = 0;
  const angle = heading(m, to);
  for (const [u, { side, back }] of layout(units, angle, wanted)) [u.march!.lane, u.march!.back] = [side, back];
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
  const natural = naturalWidth(group);
  const final = layout(group, angle, natural);
  const pace = Math.min(...group.map((u) => u.def.speed));
  const start = air ? cellAt(mx, mz) : freeCellNear(w, cellAt(mx, mz));
  const [sx, sz]: Place = isBlocked(w, cellAt(mx, mz)) && !air ? [((start % GRID) + 0.5) * CELL, (Math.floor(start / GRID) + 0.5) * CELL] : [mx, mz];
  const goal = air ? cellAt(x, z) : freeCellNear(w, cellAt(x, z));
  const [gx, gz]: Place = isBlocked(w, cellAt(x, z)) && !air ? [((goal % GRID) + 0.5) * CELL, (Math.floor(goal / GRID) + 0.5) * CELL] : [x, z];
  const march: March = { order, x: gx, z: gz, cell: goal, pace, gathering: way > MARCH.gatherFrom, time: 0, limit: 0, waited: 0, path: [], free: [], natural, width: natural, changed: -99 };
  if (way > MARCH.gatherFrom) trace(w, march, sx, sz, air);
  // Aufgestellt wird schon in der Breite, die der erste Teil des Weges erlaubt
  if (march.path.length) march.width = roomFor(march, 0, 0);
  const start0 = march.path.length ? heading(march, Math.min(2, last(march))) : angle;
  const places = layout(group, start0, march.width);
  const [sin0, cos0] = [Math.sin(start0), Math.cos(start0)];
  let farthest = 0;
  for (const u of group) {
    const { side, back } = places.get(u)!;
    const [ax, az] = settle(w, u, sx + cos0 * side - sin0 * back, sz - sin0 * side - cos0 * back, sx, sz);
    farthest = Math.max(farthest, Math.hypot(ax - u.x, az - u.z));
    const end = final.get(u)!;
    u.march = { group: march, x: ax, z: az, back, side: [cos * end.side, -sin * end.side], speed: pace, lane: side, at: 0 };
    if (order !== 'attack') [u.goalX, u.goalZ] = settle(w, u, gx + cos * end.side - sin * end.back, gz - sin * end.side - cos * end.back, gx, gz);
  }
  march.limit = Math.min(MARCH.gatherMost, farthest / pace + MARCH.gatherSpare);
}

/** Weg, den diese Einheit noch vor sich hat, bis die Formation am Ziel oder in Schussweite ist. */
function remaining(w: World, u: Unit, m: March, straight: boolean, along: boolean): number {
  if (along) return (last(m) - u.march!.at) * MARCH.stride - u.march!.back;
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
  if (m.path.length) adapt(w, m, units);
  // Beim Angriff zählt auf dem letzten Stück nur noch, wer wann in Schussweite kommt
  const along = m.path.length > 0 && (m.order !== 'attack' || units.every((u) => (last(m) - u.march!.at) * MARCH.stride > MARCH.attackFrom));
  const left = units.map((u) => remaining(w, u, m, straight, along));
  const rear = Math.max(...left);
  m.pace = Math.min(...units.map((u) => u.def.speed));
  const fighting = units.some((u) => u.target && m.order !== 'attack');
  // Auf dem letzten Stück sucht jeder nur noch seinen Platz.
  if (!fighting && rear < MARCH.releaseAt) {
    for (const u of units) u.march!.speed = m.order === 'attack' ? u.def.speed : m.pace;
    return;
  }
  const waiting = rear - Math.min(...left) > MARCH.spread;
  // Solange sich die Gruppe umordnet, ist Warten normal
  const folding = w.time - m.changed < (MARCH.stride * 6 + units.length * 5) / m.pace;
  m.waited = folding ? 0 : waiting && !fighting ? m.waited + MARCH.every : Math.max(0, m.waited - MARCH.every);
  units.forEach((u, i) => {
    const ahead = rear - left[i]!;
    if (m.waited > MARCH.patience && ahead < 1) {
      // Kommt einfach nicht nach: Die anderen gehen weiter, er folgt allein.
      u.march = null;
      m.waited = 0;
      return;
    }
    // Der Letzte gibt Gas, die Vorderen werden langsamer. Ganz stehen bleibt nur, wer weit voraus ist, und nie beim Umordnen, sonst verstellt er den anderen den Weg.
    const share = 1.3 - (ahead / MARCH.spread) * 0.75;
    u.march!.speed = ahead > MARCH.spread * 2.5 && !folding ? 0 : clamp(m.pace * share, m.pace * (folding ? 0.2 : 0.35), u.def.speed);
  });
}
