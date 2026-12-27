/** Mauern: eine Linie von Feld zu Feld bauen und Soldaten dahinter in Deckung schicken. Jedes Stück ist ein Gebäude von einem Feld. */
import { HILLS } from '../data/landscape';
import { WALLS } from '../data/walls';
import { CELL, cellAt, GRID, groundAt, ORE_AT, ROAD_CELLS, ROCK_CELLS } from '../map/terrain';
import { setGoal } from './orders';
import { doorOf, isBlocked } from './pathing';
import { coversApron, waysStayOpen } from './placement';
import type { Building, Team, Unit, World } from './types';
import { allied, buildingDefOf, buildingsChanged, newBuilding } from './world';

export const isWall = (b: { type: string }): boolean => b.type === 'mauer';

const middle = (c: number): number => (c + 0.5) * CELL;
const centreOf = (cell: number): [number, number] => [middle(cell % GRID), middle(Math.floor(cell / GRID))];

export interface WallPlan {
  /** Felder der Linie. `free`: Hier entsteht ein Stück, sonst steht dort schon etwas oder eine Straße führt durch. */
  cells: { cell: number; free: boolean }[];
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

/** `thorough`: auch prüfen, ob alle Wege offen bleiben. Während des Ziehens reicht die schnelle Prüfung. */
export function planWalls(w: World, team: Team, lines: readonly WallLine[], thorough = true): WallPlan {
  const half = CELL / 2;
  const near = [...w.buildings, ...w.houses].filter((b) => !b.dead && !isWall(b));
  const open = (c: number): boolean => {
    if (ROCK_CELLS[c] || ROAD_CELLS[c] || w.occupied[c] || (ORE_AT[c]! >= 0 && w.ore[ORE_AT[c]!]!.amount > 0)) return false;
    const [x, z] = centreOf(c);
    const heights = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => groundAt(x + a! * half, z + b! * half));
    if (Math.max(...heights) - Math.min(...heights) > HILLS.buildable * 1.6) return false;
    return !near.some((b) => cellAt(...doorOf(b)) === c || coversApron(b.x, b.z, (b.def.size * CELL) / 2, (b.def.apron ?? 0) * CELL, b.facing, x, z, half));
  };
  const planned: number[] = [];
  for (const [x0, z0, x1, z1] of lines) {
    const line = lineOf(...snapped(w, team, x0, z0, planned), ...snapped(w, team, x1, z1, planned));
    for (const c of line) if (!planned.includes(c)) planned.push(c);
  }
  const cells = planned.map((cell) => ({ cell, free: open(cell) }));
  const free = cells.filter((c) => c.free).map((c) => c.cell);
  const cost = free.length * buildingDefOf(w, team, 'mauer').cost;
  let problem = '';
  if (!free.length) problem = 'Hier ist kein Platz für eine Mauer';
  else if (w.money[team] < cost) problem = 'Nicht genug Vorräte';
  else if (thorough && !waysStayOpen(w, free)) problem = 'So kommt niemand mehr durch, lass eine Lücke';
  return { cells, count: free.length, cost, problem };
}

export const planWall = (w: World, team: Team, ...line: WallLine): WallPlan => planWalls(w, team, [line]);

/** Setzt alle freien Stücke der Linie als Baustellen. */
export function placeWall(w: World, team: Team, plan: WallPlan): Building[] {
  w.money[team] -= plan.cost;
  const sites = plan.cells.filter((c) => c.free).map(({ cell }) => newBuilding(w, 'mauer', team, cell % GRID, Math.floor(cell / GRID), false));
  for (const b of sites) {
    w.buildings.push(b);
    w.occupied[cellAt(b.x, b.z)] = b.id;
  }
  buildingsChanged(w);
  return sites;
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

/** Verteilt Soldaten hinter der Mauer, auf der Seite, auf der die meisten schon stehen, vom angetippten Stück aus nach beiden Seiten. */
export function manWall(w: World, units: Unit[], start: Building): void {
  const wall = wholeWall(w, start).filter((b) => b.done).sort((a, b) => Math.hypot(a.x - start.x, a.z - start.z) - Math.hypot(b.x - start.x, b.z - start.z));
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
