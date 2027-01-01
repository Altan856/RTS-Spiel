/** Mauern: eine Linie von Feld zu Feld bauen und Soldaten dahinter in Deckung schicken. Jedes Stück ist ein Gebäude von einem Feld. */
import { HILLS } from '../data/landscape';
import { WALLS } from '../data/walls';
import { CELL, cellAt, GRID, groundAt, ORE_AT, ROAD_CELLS, ROCK_CELLS } from '../map/terrain';
import { setGoal } from './orders';
import { freeRoom, orderEnter } from './houses';
import { doorOf, isBlocked, isWalled } from './pathing';
import { keepsFree, waysStayOpen } from './placement';
import type { WeaponKind } from '../data/weapons';
import type { Building, Entity, Team, Unit, World } from './types';
import { allied, buildingDefOf, buildingsChanged, newBuilding } from './world';

export const isWall = (b: { type: string }): boolean => b.type === 'mauer';

const middle = (c: number): number => (c + 0.5) * CELL;
const centreOf = (cell: number): [number, number] => [middle(cell % GRID), middle(Math.floor(cell / GRID))];

export interface WallPlan {
  /** Felder der Linie. `free`: Hier entsteht ein Stück, sonst steht dort schon etwas oder eine Straße führt durch. */
  cells: { cell: number; free: boolean }[];
  /** Felder, die ein Tor werden. */
  gate: number[];
  count: number;
  cost: number;
  /** Leer, wenn gebaut werden kann. */
  problem: string;
}

export type WallLine = [x0: number, z0: number, x1: number, z1: number];

/** Zieht den Punkt auf das nächste eigene oder gerade geplante Mauerstück, damit Züge aneinander anschließen. */
function snapped(w: World, team: Team, x: number, z: number, planned: number[]): [number, number] {
  let best: [number, number] = [x, z];
  let nearest: number = WALLS.snap;
  for (const b of w.buildings) {
    if (b.dead || b.team !== team || !isWall(b)) continue;
    const d = Math.hypot(b.x - x, b.z - z);
    if (d < nearest) [nearest, best] = [d, [b.x, b.z]];
  }
  for (const cell of planned) {
    const [px, pz] = centreOf(cell);
    const d = Math.hypot(px - x, pz - z);
    if (d < nearest) [nearest, best] = [d, [px, pz]];
  }
  return best;
}

/** Felder von A nach B, auch schräg. */
function lineOf(x0: number, z0: number, x1: number, z1: number): number[] {
  const at = (v: number): number => Math.min(GRID - 2, Math.max(1, Math.floor(v / CELL)));
  const [ax, az, bx, bz] = [at(x0), at(z0), at(x1), at(z1)];
  const steps = Math.min(WALLS.longest - 1, Math.max(Math.abs(bx - ax), Math.abs(bz - az)));
  const long = Math.max(1, Math.abs(bx - ax), Math.abs(bz - az));
  return Array.from({ length: steps + 1 }, (_, i) => Math.round(az + ((bz - az) * i) / long) * GRID + Math.round(ax + ((bx - ax) * i) / long));
}

/** Drei Felder in gerader Linie mit freiem Boden auf beiden Seiten, die der Stelle am nächsten liegen. */
function gateIn(w: World, cells: number[], x: number, z: number, fits: (cells: number[]) => boolean = () => true): { cells: number[]; axis: 1 | 2 } | null {
  const set = new Set(cells);
  const reach = (WALLS.gate.pieces - 1) / 2;
  const span = Array.from({ length: WALLS.gate.pieces }, (_, i) => i - reach);
  const options = cells.flatMap((c) => ([[1, GRID], [GRID, 1]] as const).map(([along, across], i) => ({ c, along, across, axis: (i + 1) as 1 | 2 })))
    .filter(({ c, along, across }) => span.every((k) => set.has(c + k * along) && [-2, -1, 1, 2].every((o) => !set.has(c + k * along + o * across) && !isWalled(w, c + k * along + o * across))))
    // Lieber etwas weiter weg als mit einem Felsen direkt dahinter
    .map((o) => ({ ...o, d: Math.hypot(centreOf(o.c)[0] - x, centreOf(o.c)[1] - z) + span.reduce((sum, k) => sum + [-6, -5, -4, -3, 3, 4, 5, 6].filter((far) => isWalled(w, o.c + k * o.along + far * o.across)).length, 0) * WALLS.gate.avoid }))
    .sort((a, b) => a.d - b.d);
  // Ein paar Stellen genügen, sonst dauert es bei langen Mauern zu lange
  const tries = options.filter((_, i) => i % 3 === 0).slice(0, 8);
  const found = tries.find(({ c, along }) => fits(span.map((k) => c + k * along)));
  return found ? { cells: span.map((k) => found.c + k * found.along), axis: found.axis } : null;
}

/** Darf hier ein Mauerstück stehen? */
function openFor(w: World): (cell: number) => boolean {
  const half = CELL / 2;
  const near = [...w.buildings, ...w.houses].filter((b) => !b.dead && !isWall(b));
  return (c) => {
    if (ROCK_CELLS[c] || ROAD_CELLS[c] || w.occupied[c] || (ORE_AT[c]! >= 0 && w.ore[ORE_AT[c]!]!.amount > 0)) return false;
    const [x, z] = centreOf(c);
    const heights = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => groundAt(x + a! * half, z + b! * half));
    if (Math.max(...heights) - Math.min(...heights) > HILLS.buildable * 1.6) return false;
    return !near.some((b) => cellAt(...doorOf(b)) === c || keepsFree(b.def, b.x, b.z, b.facing, x, z, half));
  };
}

/** `gateAt`: Wunsch nach einem Tor. `thorough`: auch prüfen, ob alle Wege offen bleiben. Während des Ziehens reicht die schnelle Prüfung. */
export function planWalls(w: World, team: Team, lines: readonly WallLine[], thorough = true, gateAt?: readonly [number, number]): WallPlan {
  const open = openFor(w);
  const planned: number[] = [];
  for (const [x0, z0, x1, z1] of lines) {
    const line = lineOf(...snapped(w, team, x0, z0, planned), ...snapped(w, team, x1, z1, planned));
    for (const c of line) if (!planned.includes(c)) planned.push(c);
  }
  const cells = planned.map((cell) => ({ cell, free: open(cell) }));
  const free = cells.filter((c) => c.free).map((c) => c.cell);
  let gate: number[] = [];
  const [mx, mz] = gateAt ?? (free.length ? centreOf(free[free.length >> 1]!) : [0, 0]);
  if (gateAt) gate = gateIn(w, free, mx, mz)?.cells ?? [];
  let closed = thorough && free.length > 0 && !waysStayOpen(w, free.filter((c) => !gate.includes(c)));
  if (closed) {
    // Ringsum zu: Dann kommt von selbst ein Tor hinein
    const way = gateIn(w, free, mx, mz, (cells) => waysStayOpen(w, free.filter((c) => !cells.includes(c))));
    if (way) [gate, closed] = [way.cells, false];
  }
  const cost = free.length * buildingDefOf(w, team, 'mauer').cost + (gate.length ? WALLS.gate.cost : 0);
  let problem = '';
  if (!free.length) problem = 'Hier ist kein Platz für eine Mauer';
  else if (w.money[team] < cost) problem = 'Nicht genug Vorräte';
  else if (closed) problem = 'So kommt niemand mehr durch, lass eine Lücke';
  return { cells, gate, count: free.length, cost, problem };
}

export const planWall = (w: World, team: Team, ...line: WallLine): WallPlan => planWalls(w, team, [line]);

/** Setzt alle freien Stücke der Linie als Baustellen. */
export function placeWall(w: World, team: Team, plan: WallPlan): Building[] {
  w.money[team] -= plan.cost;
  const sites = plan.cells.filter((c) => c.free).map(({ cell }) => newBuilding(w, 'mauer', team, cell % GRID, Math.floor(cell / GRID), false));
  const across = plan.gate.length > 1 && plan.gate[1]! - plan.gate[0]! === GRID;
  for (const b of sites) {
    if (plan.gate.includes(cellAt(b.x, b.z))) makeGate(b, across ? 2 : 1);
    w.buildings.push(b);
    w.occupied[cellAt(b.x, b.z)] = b.id;
  }
  buildingsChanged(w);
  return sites;
}

/** Mauer einer gespeicherten Basis: jedes Stück an seinen Platz, Tore bleiben Tore. Was nicht frei ist, fehlt. */
export function rebuildWall(w: World, team: Team, pieces: readonly { x: number; z: number; gate?: 1 | 2 }[]): Building[] {
  const open = openFor(w);
  const { cost } = buildingDefOf(w, team, 'mauer');
  const sites: Building[] = [];
  for (const p of pieces) {
    const cell = cellAt(p.x, p.z);
    if (!open(cell)) continue;
    const b = newBuilding(w, 'mauer', team, cell % GRID, Math.floor(cell / GRID), false);
    if (p.gate) makeGate(b, p.gate);
    w.buildings.push(b);
    w.occupied[cell] = b.id;
    w.money[team] -= cost + (p.gate ? WALLS.gate.cost / WALLS.gate.pieces : 0);
    sites.push(b);
  }
  if (sites.length) buildingsChanged(w);
  return sites;
}

function makeGate(b: Building, axis: 1 | 2): void {
  b.gate = axis;
  b.maxHp *= WALLS.gate.tough;
  b.hp *= WALLS.gate.tough;
}

/** Alle Stücke desselben Tors. */
export const wholeGate = (w: World, piece: Building): Building[] => w.buildings.filter((b) => isWall(b) && !b.dead && b.team === piece.team && b.gate === piece.gate && (piece.gate === 1 ? b.cellZ === piece.cellZ : b.cellX === piece.cellX) && Math.hypot(b.x - piece.x, b.z - piece.z) < WALLS.gate.pieces * CELL);

/** Baut an dieser Stelle ein Tor ein oder mauert es wieder zu. */
export function turnIntoGate(w: World, team: Team, piece: Building): string {
  if (piece.gate) {
    const doors = wholeGate(w, piece);
    const cells = doors.map((b) => cellAt(b.x, b.z));
    if (w.units.some((u) => !u.dead && u.y < 3 && doors.some((b) => Math.abs(u.x - b.x) < 2.4 && Math.abs(u.z - b.z) < 2.4))) return 'Im Tor steht noch jemand';
    if (!waysStayOpen(w, cells)) return 'So kommt niemand mehr durch';
    for (const b of doors) {
      b.gate = undefined;
      b.maxHp /= WALLS.gate.tough;
      b.hp /= WALLS.gate.tough;
    }
    buildingsChanged(w);
    return '';
  }
  if (w.money[team] < WALLS.gate.cost) return 'Nicht genug Vorräte';
  const near = wholeWall(w, piece).filter((b) => b.done && !b.gate);
  const at = new Map(near.map((b) => [cellAt(b.x, b.z), b]));
  const found = gateIn(w, [...at.keys()], piece.x, piece.z);
  if (!found) return 'Für ein Tor braucht die Mauer drei gerade Stücke mit freiem Weg davor und dahinter';
  w.money[team] -= WALLS.gate.cost;
  for (const c of found.cells) makeGate(at.get(c)!, found.axis);
  buildingsChanged(w);
  return '';
}

/** Alle Stücke, die mit diesem zusammenhängen. */
export function wholeWall(w: World, start: Building): Building[] {
  const at = new Map(w.buildings.filter((b) => isWall(b) && b.team === start.team && !b.dead).map((b) => [b.cellZ * GRID + b.cellX, b]));
  const found = new Set([start]);
  for (const b of found) {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const next = at.get((b.cellZ + dz) * GRID + b.cellX + dx);
      if (next) found.add(next);
    }
  }
  return [...found];
}

/** Steht der Soldat hinter einer Mauer, von dort aus gesehen, woher der Schuss kommt? */
export function covered(w: World, u: Unit, fromX: number, fromZ: number): boolean {
  const [cx, cz] = [Math.floor(u.x / CELL), Math.floor(u.z / CELL)];
  const away = Math.hypot(fromX - u.x, fromZ - u.z);
  if (away < WALLS.cover.reach) return false;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const id = w.occupied[(cz + dz) * GRID + cx + dx];
    if (!id) continue;
    const [ox, oz] = [middle(cx + dx) - u.x, middle(cz + dz) - u.z];
    const reach = Math.hypot(ox, oz);
    if (reach > WALLS.cover.reach || ox * (fromX - u.x) + oz * (fromZ - u.z) < 0.55 * reach * away) continue;
    if (w.buildings.some((b) => b.id === id && isWall(b) && b.done)) return true;
  }
  return false;
}

/** Erstes feindliches Mauerstück zwischen Schütze und Ziel. Flugzeuge, hohe Gebäude und wer selbst oben steht, schießen und stehen darüber. */
export function wallBetween(w: World, from: Entity, to: Entity, kind: WeaponKind): Building | null {
  if (!WALLS.stops.includes(kind)) return null;
  const high = (e: Entity): boolean => (e.kind === 'unit' ? e.y - groundAt(e.x, e.z) > 2.5 || e.def.armor === 'ship' : isWall(e) || e.def.height > WALLS.over);
  if (high(to) || (from.kind === 'unit' ? high(from) : from.def.height >= 3)) return null;
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const far = Math.hypot(dx, dz);
  let last = -1;
  for (let d = 1; d < far - 0.8; d += CELL / 2) {
    const cell = cellAt(from.x + (dx * d) / far, from.z + (dz * d) / far);
    if (cell === last) continue;
    last = cell;
    const id = w.occupied[cell];
    if (!id || id === to.id || id === from.id) continue;
    const b = w.buildings.find((o) => o.id === id);
    if (b && isWall(b) && b.done && !b.dead && !allied(w, b.team, from.team)) return b;
  }
  return null;
}

/** Verteilt Soldaten auf die Mauer, vom angetippten Stück aus nach beiden Seiten. Wer oben keinen Platz findet, geht dahinter in Deckung, auf der Seite, auf der die meisten schon stehen. */
export function manWall(w: World, all: Unit[], start: Building): void {
  const wall = wholeWall(w, start).filter((b) => b.done).sort((a, b) => Math.hypot(a.x - start.x, a.z - start.z) - Math.hypot(b.x - start.x, b.z - start.z));
  let units = [...all];
  // Wer schon zu einem Stück unterwegs ist, hält dort seinen Platz
  const room = (b: Building): number => freeRoom(b) - w.units.filter((u) => !u.dead && u.order === 'enter' && u.houseId === b.id && !all.includes(u)).length;
  for (const b of wall) {
    if (!units.length) return;
    const near = units.sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z));
    const up = near.slice(0, Math.max(0, room(b)));
    if (up.length) orderEnter(up, b);
    units = near.slice(up.length);
  }
  if (!units.length) return;
  const [mx, mz] = [units.reduce((s, u) => s + u.x, 0) / units.length, units.reduce((s, u) => s + u.z, 0) / units.length];
  const spots: [number, number][] = [];
  for (const b of wall) {
    if (spots.length >= units.length) break;
    // Verlauf der Mauer an dieser Stelle aus den Nachbarn
    const next = wall.filter((o) => o !== b && Math.abs(o.cellX - b.cellX) <= 1 && Math.abs(o.cellZ - b.cellZ) <= 1);
    const [p, q] = [next[0] ?? b, next[1] ?? b];
    let [tx, tz] = [q.x - p.x, q.z - p.z];
    const length = Math.hypot(tx, tz);
    [tx, tz] = length > 0.1 ? [tx / length, tz / length] : Math.abs(mx - b.x) > Math.abs(mz - b.z) ? [0, 1] : [1, 0];
    const side = -tz * (mx - b.x) + tx * (mz - b.z) >= 0 ? 1 : -1;
    for (const k of [-1, 1]) {
      const [x, z] = [b.x - tz * side * WALLS.stand + tx * k * WALLS.side, b.z + tx * side * WALLS.stand + tz * k * WALLS.side];
      if (!isBlocked(w, cellAt(x, z)) && !spots.some(([sx, sz]) => Math.hypot(sx - x, sz - z) < 0.85)) spots.push([x, z]);
    }
  }
  const left = [...units];
  for (const [x, z] of spots) {
    const u = left.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).shift();
    if (!u) return;
    setGoal(w, u, x, z, 'move', cellAt(x, z));
  }
  // Wer keinen Platz an der Mauer findet, sammelt sich dahinter
  for (const u of left) if (spots[0]) setGoal(w, u, spots[0][0] + (mx - start.x) * 0.2, spots[0][1] + (mz - start.z) * 0.2, 'move');
}

/** Hat eine Seite noch etwas anderes als Mauern? */
export const standing = (w: World, theirs: boolean): boolean => w.buildings.some((b) => !isWall(b) && allied(w, b.team, 0) !== theirs);
