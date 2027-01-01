/**
 * Formation am Boden: Die Gruppe stellt sich auf, marschiert dann im gleichen Tempo und wartet auf Nachzügler,
 * so wie die Jets in der Luft. Panzer fahren als Schutz vorn, dahinter verteilen sich die Soldaten, Artillerie kommt zuletzt.
 * Alle folgen einer gemeinsamen Linie, jeder auf seiner Spur. In Engstellen wird daraus eine Kolonne.
 */
import { clamp, sq } from '../core/math';
import { FORMATIONS, MARCH, RULES, type Shape, STEERING } from '../data/rules';
import { CELL, cellAt, GRID, STREETS, WORLD } from '../map/terrain';
import { distAt, fieldToBuilding, fieldToCell, freeCellNear, isBlocked, lineIsFree, nextWaypoint, onWater, walkAs } from './pathing';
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

const spaceOf = (u: Unit, loose = 1): number => loose * (u.def.turnRate ? Math.max(u.def.body.width, u.def.body.length * 0.72) / 2 + STEERING.parkingRoom : u.def.body.width / 2 + MARCH.infantryGap);

/** Breite der Gruppe im freien Gelände. */
function naturalWidth(units: Unit[], shape: Shape): number {
  const { wide, most, loose } = FORMATIONS[shape];
  const area = units.reduce((sum, u) => sum + sq(spaceOf(u, loose) * 2), 0);
  return Math.min(most, Math.max(...units.map((u) => spaceOf(u, loose) * 2)) + Math.sqrt(area * wide));
}

/** Karree: Zellen von außen nach innen, die stärksten Fahrzeuge vorn und außen, Artillerie und Sanitäter in der Mitte. Zwei Soldaten teilen sich eine Zelle. */
function square(units: Unit[], sin: number, cos: number, mx: number, mz: number): Map<Unit, { side: number; back: number }> {
  const order = [...units].sort((a, b) => rowOf(a) - rowOf(b));
  const guard = (u: Unit): number => (rowOf(u) === Row.long || u.def.heals ? 2 : u.def.turnRate ? 0 : 1);
  order.sort((a, b) => guard(a) - guard(b));
  const cells: Unit[][] = [];
  for (const u of order) {
    const room = cells.at(-1);
    if (!u.def.turnRate && room?.length === 1 && !room[0]!.def.turnRate) room.push(u);
    else cells.push([u]);
  }
  const size = Math.max(...units.map((u) => (u.def.turnRate ? Math.max(spaceOf(u) * 2, u.def.body.length + STEERING.parkingRoom) : 3)));
  const columns = Math.ceil(Math.sqrt(cells.length));
  const lines = Math.ceil(cells.length / columns);
  const spots = Array.from({ length: columns * lines }, (_, i) => ({ c: i % columns, l: Math.floor(i / columns) }));
  // Außen zuerst, dort die vordere Seite vor den Flanken
  const depth = (p: { c: number; l: number }): number => Math.min(p.c, columns - 1 - p.c, p.l, lines - 1 - p.l);
  spots.sort((a, b) => depth(a) - depth(b) || a.l - b.l);
  const places = new Map<Unit, { side: number; back: number }>();
  const free = spots.slice(0, cells.length).map((p) => ({ side: (p.c - (columns - 1) / 2) * size, back: (p.l - (lines - 1) / 2) * size, ring: depth(p) }));
  for (const cell of cells) {
    // Innerhalb desselben Rings nimmt jeder den nächsten freien Platz
    const u = cell[0]!;
    const [dx, dz] = [u.x - mx, u.z - mz];
    const [side, back] = [dx * cos - dz * sin, -(dx * sin + dz * cos)];
    const ring = free[0]!.ring;
    let best = 0;
    for (let i = 1; i < free.length && free[i]!.ring === ring; i++) if (Math.hypot(free[i]!.side - side, free[i]!.back - back) < Math.hypot(free[best]!.side - side, free[best]!.back - back)) best = i;
    const [spot] = free.splice(best, 1);
    cell.forEach((m, i) => places.set(m, { side: spot!.side + (cell.length > 1 ? (i ? 0.95 : -0.95) : 0), back: spot!.back }));
  }
  return places;
}

/** Plätze der Gruppe relativ zur Mitte: seitlich und nach hinten, höchstens `width` breit. In jeder Reihe bleibt die Reihenfolge, damit sich Wege nicht kreuzen. */
function layout(units: Unit[], angle: number, width: number, shape: Shape): Map<Unit, { side: number; back: number }> {
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  if (shape === 'karree' && width >= naturalWidth(units, shape) * 0.9) {
    // Lage relativ zur Mitte, damit jeder den nächsten Platz findet
    const [mx, mz] = [units.reduce((n, u) => n + u.x, 0) / units.length, units.reduce((n, u) => n + u.z, 0) / units.length];
    return square(units, sin, cos, mx, mz);
  }
  const { loose } = FORMATIONS[shape];
  const rows: { units: Unit[]; foot: boolean }[] = [];
  for (const kind of [Row.heavy, Row.rifle, Row.infantry, Row.light, Row.long]) {
    // Wer schon weiter vorn ist, bleibt vorn, sonst müssten sich die Reihen durcheinander drängen
    const list = units.filter((u) => rowOf(u) === kind).sort((a, b) => b.x * sin + b.z * cos - (a.x * sin + a.z * cos));
    if (!list.length) continue;
    const perRow = Math.max(1, Math.floor(width / (list.reduce((sum, u) => sum + spaceOf(u, loose) * 2, 0) / list.length)));
    const count = Math.ceil(list.length / perRow);
    // Gleichmäßig verteilt statt einer vollen und einer fast leeren Reihe
    for (let i = 0; i < count; i++) rows.push({ units: list.slice(Math.round((i * list.length) / count), Math.round(((i + 1) * list.length) / count)), foot: !list[0]!.def.turnRate });
  }
  const widthOf = (row: Unit[]): number => row.reduce((sum, u) => sum + spaceOf(u, loose) * 2, 0);
  const front = Math.max(0, ...rows.filter((r) => !r.foot).map((r) => widthOf(r.units)));
  const places = new Map<Unit, { side: number; back: number }>();
  let depth = 0;
  for (const { units: row, foot } of rows) {
    row.sort((a, b) => a.x * cos - a.z * sin - (b.x * cos - b.z * sin));
    // Soldaten nutzen die ganze Deckung der Fahrzeuge
    const extra = foot ? Math.max(0, Math.min((front - widthOf(row)) / row.length, MARCH.infantrySpread - spaceOf(row[0]!, loose) * 2)) : 0;
    const room = Math.max(...row.map((u) => (u.def.turnRate ? Math.max(spaceOf(u, loose), u.def.body.length / 2 + STEERING.parkingRoom) : spaceOf(u, loose) + 0.25)));
    let side = -(widthOf(row) + extra * row.length) / 2;
    for (const u of row) {
      side += spaceOf(u, loose) + extra / 2;
      places.set(u, { side, back: depth + room });
      side += spaceOf(u, loose) + extra / 2;
    }
    depth += room * 2;
  }
  for (const p of places.values()) p.back -= depth / 2;
  return places;
}

/** Gemeinsame Linie von der Mitte der Gruppe zum Ziel, geglättet, mit dem freien Platz auf beiden Seiten. */
function trace(w: World, m: March, sx: number, sz: number, air: boolean, byRoad: boolean): void {
  const corners: Place[] = [[sx, sz]];
  let [x, z] = [sx, sz];
  for (let i = 0; i < 90; i++) {
    if (air || ((!byRoad || Math.hypot(m.x - x, m.z - z) < RULES.roadsFrom) && lineIsFree(w, x, z, m.x, m.z, 1.4))) break;
    const next = nextWaypoint(w, x, z, fieldToCell(w, m.cell, true), 1.4, byRoad) ?? nextWaypoint(w, x, z, fieldToCell(w, m.cell));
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
    const d = sq(m.path[i * 2]! - u.x) + sq(m.path[i * 2 + 1]! - u.z);
    if (d < bestDist) [bestDist, best] = [d, i];
  }
  return best;
}

/** Punkt auf der eigenen Spur ein Stück voraus. null: Der Weg geht direkt zum eigenen Platz. */
export function laneAhead(u: Unit): Place | null {
  const own = u.march;
  if (!own || u.cover || u.dodge || own.group.gathering || !own.group.path.length || (u.target && u.order !== 'attack')) return null;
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
  return room < MARCH.fileBelow ? MARCH.fileWidth : Math.min(m.natural, room - 1);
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
  const angle = heading(m, to);
  for (const [u, { side, back }] of layout(units, angle, wanted, m.shape)) [u.march!.lane, u.march!.back] = [side, back];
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
  const shape = group[0]!.formation || 'linie';
  const natural = naturalWidth(group, shape);
  // Die Kolonne ist zum Marschieren da, am Ziel fächert sie zur Front auf
  const arrival = shape === 'kolonne' && way > MARCH.gatherFrom ? 'linie' : shape;
  const final = layout(group, angle, naturalWidth(group, arrival), arrival);
  const pace = Math.min(...group.map((u) => u.def.speed));
  const start = air ? cellAt(mx, mz) : freeCellNear(w, cellAt(mx, mz));
  const [sx, sz]: Place = isBlocked(w, cellAt(mx, mz)) && !air ? [((start % GRID) + 0.5) * CELL, (Math.floor(start / GRID) + 0.5) * CELL] : [mx, mz];
  const goal = air ? cellAt(x, z) : freeCellNear(w, cellAt(x, z));
  const [gx, gz]: Place = isBlocked(w, cellAt(x, z)) && !air ? [((goal % GRID) + 0.5) * CELL, (Math.floor(goal / GRID) + 0.5) * CELL] : [x, z];
  const march: March = { order, shape, x: gx, z: gz, cell: goal, pace, gathering: way > MARCH.gatherFrom, time: 0, limit: 0, path: [], free: [], natural, width: natural, changed: -99 };
  if (way > MARCH.gatherFrom) trace(w, march, sx, sz, air, STREETS.roads.length > 0 && group.some((u) => u.def.armor === 'vehicle'));
  // Aufgestellt wird schon in der Breite, die der erste Teil des Weges erlaubt
  if (march.path.length) march.width = roomFor(march, 0, 0);
  const start0 = march.path.length ? heading(march, Math.min(2, last(march))) : angle;
  const places = layout(group, start0, march.width, shape);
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
  march.limit = Math.min(MARCH.gatherMost, farthest / pace);
}

/** Weg, den diese Einheit noch vor sich hat, bis die Formation am Ziel oder in Schussweite ist. */
function remaining(w: World, u: Unit, m: March, straight: boolean, along: boolean): number {
  if (along) return (last(m) - u.march!.at) * MARCH.stride - u.march!.back;
  if (m.order === 'attack' && u.target) {
    const range = u.def.weapon!.range * 0.93;
    if (straight || flies(u)) return distanceTo(u, u.target) - range;
    const field = u.target.kind === 'building' && !swims(u) ? fieldToBuilding(w, u.target) : fieldToCell(w, freeCellNear(w, cellAt(u.target.x, u.target.z)));
    return (distAt(w, field, cellAt(u.x, u.z)) * CELL) / 10 - range;
  }
  if (straight || flies(u)) return Math.hypot(u.goalX - u.x, u.goalZ - u.z);
  return (distAt(w, fieldToCell(w, m.cell), cellAt(u.x, u.z)) * CELL) / 10 - u.march!.back;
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
    walkAs(units[0]!.team);
    m.time += MARCH.every;
    if (units.length < 2) {
      for (const u of units) u.march = null;
      continue;
    }
    if (m.gathering) {
      const ready = units.every((u) => u.target || Math.hypot(u.x - u.march!.x, u.z - u.march!.z) < MARCH.inPlace);
      if (ready || m.time > m.limit) m.gathering = false;
      // Beim Aufstellen darf jeder so schnell laufen, wie er kann.
      for (const u of units) u.march!.speed = u.def.speed * MARCH.haste;
      continue;
    }
    onWater(layerOf(units[0]!) === 'sea', () => march(w, m, units));
  }
  walkAs(-1);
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
  m.pace = Math.min(...units.map((u) => u.def.speed)) * MARCH.pace;
  const fighting = units.some((u) => u.target && m.order !== 'attack');
  // Auf dem letzten Stück sucht jeder nur noch seinen Platz.
  if (!fighting && rear < MARCH.releaseAt) {
    for (const u of units) u.march!.speed = u.def.speed * MARCH.pace;
    return;
  }
  // Gemessen wird an der Mitte der Gruppe, nicht am Letzten. So hält ein Nachzügler nicht alle auf, er läuft einfach schneller.
  const middle = [...left].sort((a, b) => a - b)[units.length >> 1]!;
  const file = m.width <= MARCH.fileWidth;
  units.forEach((u, i) => {
    const ahead = middle - left[i]!;
    // In einer Engstelle fährt jeder zügig hinter dem Vordermann her
    const share = file ? 1.1 : clamp(1 - ahead / MARCH.stretch / 2, MARCH.slowest, 2);
    u.march!.speed = Math.min(m.pace * share, u.def.speed * MARCH.haste);
  });
}
