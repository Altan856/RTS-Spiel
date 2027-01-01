/** Der Computer mauert sich ein: quer zum Weg des Gegners, mit einem Tor für die eigenen Truppen, und stellt Schützen dahinter. */
import { AI } from '../data/ai';
import { CELL, cellAt, GRID, landConnected } from '../map/terrain';
import { execute } from '../sim/commands';
import { isInfantry } from '../sim/houses';
import { buildersOf } from '../sim/builders';
import { fieldToCell, freeCellNear, nextWaypoint } from '../sim/pathing';
import type { AiState, Building, Team, World } from '../sim/types';
import { isWall, planWalls, type WallLine } from '../sim/walls';
import { allied, hasBuilding } from '../sim/world';

type Rampart = NonNullable<AiState['walls']>[number];

export function fortify(w: World, team: Team, ai: AiState, own: Building[], base: Building): void {
  const W = AI.walls;
  if (!landConnected) return;
  ai.walls ??= [];
  if (w.time > (ai.nextMan ?? 0)) {
    ai.nextMan = w.time + W.manEvery;
    man(w, team);
  }
  if (w.time < (ai.nextWall ?? 0) || own.filter((b) => b.done).length < W.from || !hasBuilding(w, team, 'kaserne')) return;
  ai.nextWall = w.time + W.every;
  // Nur wenn der Bulldozer gerade nichts Wichtigeres baut
  if (w.buildings.some((b) => b.team === team && !b.done && !b.dead) || !buildersOf(w, team).some((u) => u.order !== 'build')) return;
  const foes = w.teams.filter((t) => !allied(w, t, team) && w.buildings.some((b) => b.team === t && !b.dead));
  const missing = foes.find((t) => !ai.walls!.some((r) => r.foe === t));
  if (missing !== undefined && ai.walls.length < W.sites) {
    const rampart = plan(w, team, ai, own, base, missing);
    if (rampart) ai.walls.push(rampart);
  }
  // Neue Mauern bauen und Lücken in alten schließen
  for (const rampart of ai.walls) {
    const { lines, gate } = rampart;
    const p = planWalls(w, team, lines, false, hasGate(w, team, gate) ? undefined : gate);
    // Inzwischen zugebaut, ehe sie begonnen wurde: neu planen
    if (p.count < AI.walls.half && !hasGate(w, team, gate) && !p.cells.some(({ cell }) => w.buildings.some((b) => b.id === w.occupied[cell] && isWall(b)))) {
      ai.walls = ai.walls.filter((r) => r !== rampart);
      return;
    }
    if (!p.count || w.money[team] < p.cost + W.reserve) continue;
    if (execute(w, team, { type: 'wall', lines, ...(!hasGate(w, team, gate) && { gate }) }) === '') return;
  }
}

const hasGate = (w: World, team: Team, [x, z]: [number, number]): boolean => w.buildings.some((b) => b.gate && b.team === team && !b.dead && Math.hypot(b.x - x, b.z - z) < 14);

/** Sucht auf dem Weg des Gegners die Stelle vor den eigenen Gebäuden, an der eine Mauer steht, ohne jemanden einzusperren. */
function plan(w: World, team: Team, ai: AiState, own: Building[], base: Building, foe: Team): Rampart | null {
  const W = AI.walls;
  const [fx, fz] = w.homes[foe];
  const goal = freeCellNear(w, fz * GRID + fx);
  const field = fieldToCell(w, goal, true);
  const size = W.style[ai.style] ?? 1;
  let [x, z] = [base.x, base.z];
  let best: (Rampart & { count: number }) | null = null;
  for (let i = 0; i < 40; i++) {
    // Zwischen den eigenen Gebäuden ist es oft zu eng für Panzer, dort zählt der Fußweg
    const next = nextWaypoint(w, x, z, field, 1.4) ?? nextWaypoint(w, x, z, fieldToCell(w, goal));
    if (!next) break;
    const length = Math.hypot(next[0] - x, next[1] - z);
    if (length < 0.1) break;
    const step = Math.min(1, (2 * CELL) / length);
    const [dx, dz] = [(next[0] - x) / length, (next[1] - z) / length];
    [x, z] = [x + (next[0] - x) * step, z + (next[1] - z) * step];
    // Abstand zum nächsten eigenen Gebäude, in Zellen
    const gap = Math.min(...own.map((b) => Math.max(Math.abs(b.x - x), Math.abs(b.z - z)) / CELL - b.def.size / 2));
    if (gap < W.ahead[0]!) {
      // Weiter vorn steht noch etwas, die Mauer kommt davor
      best = null;
      continue;
    }
    if (gap > W.ahead[1]!) break;
    // Gerade Mauer quer zur Hauptrichtung, die Flügel zeigen zur Basis
    const alongX = Math.abs(dz) >= Math.abs(dx);
    const [half, wing] = [Math.round(W.half * size) * CELL, W.wing * CELL];
    const at = (side: number, back: number): [number, number] => (alongX ? [x + side, z - Math.sign(dz) * back] : [x - Math.sign(dx) * back, z + side]);
    const [a, b, c, d] = [at(-half - wing * 0.6, wing), at(-half, 0), at(half, 0), at(half + wing * 0.6, wing)];
    const lines: WallLine[] = [[...a, ...b], [...b, ...c], [...c, ...d]];
    if (lines.flat().some((v) => v < 3 * CELL || v > (GRID - 3) * CELL) || w.occupied[cellAt(x, z)]) continue;
    const p = planWalls(w, team, lines, false, [x, z]);
    if (p.gate.length && p.count > (best?.count ?? half / CELL)) best = { lines, gate: [x, z], foe, count: p.count };
  }
  return best && { lines: best.lines, gate: best.gate, foe };
}

/** Ein paar wartende Schützen besetzen die Mauer. */
function man(w: World, team: Team): void {
  const wall = w.buildings.filter((b) => b.team === team && isWall(b) && b.done && !b.gate && !b.dead);
  if (!wall.length) return;
  const gate = w.buildings.find((b) => b.team === team && b.gate && b.done && !b.dead) ?? wall[wall.length >> 1]!;
  const spot = wall.reduce((p, b) => (Math.hypot(b.x - gate.x, b.z - gate.z) < Math.hypot(p.x - gate.x, p.z - gate.z) ? b : p));
  const free = w.units.filter((u) => u.team === team && isInfantry(u) && u.def.weapon && !u.inWave && !u.dead && u.order === 'idle' && !u.target);
  const there = free.filter((u) => Math.hypot(u.x - spot.x, u.z - spot.z) < 12).length + wall.reduce((n, b) => n + b.occupants.length, 0) + w.units.filter((u) => u.team === team && !u.dead && u.order === 'enter' && wall.some((b) => b.id === u.houseId)).length;
  if (there >= AI.walls.men) return;
  const going = free.filter((u) => Math.hypot(u.x - spot.x, u.z - spot.z) >= 12).sort((a, b) => Math.hypot(a.x - spot.x, a.z - spot.z) - Math.hypot(b.x - spot.x, b.z - spot.z)).slice(0, AI.walls.men - there);
  if (going.length) execute(w, team, { type: 'man', units: going.map((u) => u.id), wall: spot.id });
}
