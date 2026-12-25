/** Leistungstest: zwei Armeen kämpfen, Verluste werden sofort ersetzt. So bleibt die Einheitenzahl gleich. */
import { BENCHMARK } from '../data/graphics';
import { CELL, cellAt, cellX, cellZ } from '../map/terrain';
import { orderMove } from '../sim/orders';
import { freeCellNear } from '../sim/pathing';
import { TEAMS, type Team, type World } from '../sim/types';
import { createWorld, spawnUnit, updateVision } from '../sim/world';
import { averageFps, onePercentLow } from './frameStats';

export interface BenchmarkResult {
  fps: number;
  low: number;
  units: number;
}

export class Benchmark {
  readonly world: World;
  private spawned = 0;
  private elapsed = 0;
  private readonly frames: number[] = [];

  constructor() {
    const w = createWorld(1, 7);
    w.sandbox = true;
    w.revealAll = true;
    this.world = w;
    this.refill();
    updateVision(w);
  }

  /** Vor jedem Simulationsschritt aufrufen. */
  beforeStep(): void {
    if (this.world.units.length < BENCHMARK.units) this.refill();
    for (const u of this.world.units) if (u.order === 'idle' && !u.target) this.attack(u.team, [u]);
  }

  /** Bildzeit aufzeichnen. true = Test ist fertig. */
  frame(seconds: number): boolean {
    this.elapsed += seconds;
    if (this.elapsed > BENCHMARK.warmupSeconds) this.frames.push(seconds);
    return this.elapsed >= BENCHMARK.warmupSeconds + BENCHMARK.seconds;
  }

  get result(): BenchmarkResult {
    return { fps: averageFps(this.frames), low: onePercentLow(this.frames), units: BENCHMARK.units };
  }

  private refill(): void {
    const w = this.world;
    for (const team of TEAMS) {
      let missing = BENCHMARK.units / 2 - w.units.filter((u) => u.team === team).length;
      for (; missing > 0; missing--) {
        const type = BENCHMARK.mix[this.spawned++ % BENCHMARK.mix.length]!;
        const [cx, cz] = BENCHMARK.armies[team];
        const cell = freeCellNear(w, cellAt((cx + w.rng.centered() * 12) * CELL, (cz + w.rng.centered() * 9) * CELL));
        const x = cellX(cell) + w.rng.centered();
        const z = cellZ(cell) + w.rng.centered();
        this.attack(team, [spawnUnit(w, type, team, x, z)]);
      }
    }
  }

  private attack(team: Team, units: Parameters<typeof orderMove>[1]): void {
    const w = this.world;
    const [cx, cz] = BENCHMARK.armies[team === 0 ? 1 : 0];
    orderMove(w, units, 'attackMove', (cx + w.rng.centered() * 10) * CELL, (cz + w.rng.centered() * 8) * CELL);
  }
}

const decimal = (v: number): string => v.toFixed(1).replace('.', ',');

/** Ergebnis als Text für den Startbildschirm. */
export function describeResult(r: BenchmarkResult, setup: string): string {
  const fpsOk = r.fps >= BENCHMARK.targetTolerance;
  const lowOk = r.low >= BENCHMARK.minFps;
  return [
    `Durchschnitt: ${decimal(r.fps)} Bilder/s (Ziel ${BENCHMARK.targetFps}) – ${fpsOk ? 'erreicht' : 'verfehlt'}`,
    `Langsamste 1 %: ${decimal(r.low)} Bilder/s (Ziel mindestens ${BENCHMARK.minFps}) – ${lowOk ? 'erreicht' : 'verfehlt'}`,
    `${r.units} Einheiten, ${setup}`,
  ].join('\n');
}
