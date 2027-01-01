import { GRID, SEA_ROOM } from '../src/map/terrain';
import { harvestRoom } from '../src/sim/units';
import { cellAt, WORLD } from '../src/map/terrain';
import { isBlocked } from '../src/sim/pathing';
import { step } from '../src/sim/step';
import type { World } from '../src/sim/types';
import type { Difficulty } from '../src/data/difficulty';
import { GENERAL_TYPES } from '../src/data/generals';
import { createMatch, TICK } from '../src/sim/world';

/** Rechnet die Welt um die angegebene Spielzeit weiter. */
export function run(w: World, seconds: number): void {
  const steps = Math.round(seconds / TICK);
  for (let i = 0; i < steps; i++) step(w);
}

/** Regeln, die zu jedem Zeitpunkt einer Partie gelten müssen. */
export function findProblems(w: World): string[] {
  const problems: string[] = [];
  for (const u of w.units) {
    const name = `${u.type} ${u.id} bei t=${w.time.toFixed(1)}`;
    if (![u.x, u.y, u.z, u.heading, u.turret, u.hp, u.speed].every(Number.isFinite)) problems.push(`${name}: keine Zahl`);
    // Flugzeuge der Generalsfähigkeiten und Transportflugzeuge kommen von draußen, letztere dürfen sich aber nicht entfernen
    const out = u.def.hauler ? 110 : 0;
    if (!u.sortie && (u.x < -out || u.z < -out || u.x > WORLD + out || u.z > WORLD + out)) problems.push(`${name}: außerhalb der Karte`);
    if (u.hp > u.maxHp + 0.001) problems.push(`${name}: zu viele Lebenspunkte`);
    if (u.cargo < 0 || u.cargo > harvestRoom(w, u) + 0.001) problems.push(`${name}: Ladung ${u.cargo}`);
  }
  for (const team of w.teams) {
    if (!(w.money[team] >= -0.001)) problems.push(`Seite ${team}: Kupfer ${w.money[team]}`);
  }
  for (const o of w.ore) if (o.amount < -0.001) problems.push('Kupfervorkommen unter null');
  return problems;
}

export const unitsInsideWalls = (w: World): number =>
  w.units.filter((u) => u.def.armor !== 'air' && isBlocked(w, cellAt(u.x, u.z))).length;

/** Kurzfassung des Zustands zum Vergleichen zweier Partien. */
export const fingerprint = (w: World): string =>
  JSON.stringify([
    w.time, w.rng.state, w.money, w.kills,
    w.units.map((u) => [u.id, u.type, u.x, u.z, u.hp]),
    w.buildings.map((b) => [b.id, b.type, b.hp, b.queue]),
  ]);

const MAX_SECONDS = 3600;

/** Lässt zwei Computergegner gegeneinander spielen, bis einer gewinnt oder die Zeit um ist. */
export function playMatch(difficulty: Difficulty, seed: number): { world: World; problems: string[]; mostUnits: number } {
  // Alle Paarungen der Generäle kommen reihum vor.
  const world = createMatch(difficulty, seed, [0, 1], [GENERAL_TYPES[seed % 3]!, GENERAL_TYPES[(seed * 2 + 1) % 3]!]);
  const problems: string[] = [];
  let mostUnits = 0;
  for (let i = 0; !world.result && world.time < MAX_SECONDS; i++) {
    step(world);
    if (i % 30) continue;
    problems.push(...findProblems(world));
    // Kurzzeitig steht jemand im Weg, wenn ein Gebäude auf ihm entsteht. Dauerhaft darf das nicht sein.
    if (unitsInsideWalls(world) > 12) problems.push(`Viele Einheiten in Hindernissen bei t=${world.time.toFixed(0)}`);
    mostUnits = Math.max(mostUnits, world.units.length);
  }
  return { world, problems, mostUnits };
}

/** Kleinster Winkel zwischen zwei Richtungen. */
export const angleBetween = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** Zelle mitten auf dem freien Wasser: rundum möglichst viel Platz, möglichst nah an der Kartenmitte. */
export function openWater(): number {
  let [best, most] = [0, -1];
  for (let i = 0; i < SEA_ROOM.length; i++) {
    const score = SEA_ROOM[i]! * 1000 - Math.hypot((i % GRID) - GRID / 2, Math.floor(i / GRID) - GRID / 2);
    if (score > most) [best, most] = [i, score];
  }
  return best;
}
