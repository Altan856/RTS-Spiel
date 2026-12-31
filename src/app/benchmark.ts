/** Leistungstest: zwei Armeen kämpfen, Verluste werden sofort ersetzt. So bleibt die Einheitenzahl gleich. */
import { BENCHMARK, type BenchmarkPreset } from '../data/graphics';
import { CELL, cellAt, cellX, cellZ } from '../map/terrain';
import { orderMove } from '../sim/orders';
import { freeSpot } from '../sim/collision';
import { freeCellNear } from '../sim/pathing';
import type { Team, World } from '../sim/types';
import { createWorld, spawnUnit, updateVision } from '../sim/world';
import { averageFps, onePercentLow } from './frameStats';

export interface BenchmarkResult {
  fps: number;
  low: number;
  units: string;
}

export class Benchmark {
  readonly world: World;
  private spawned = 0;
  private elapsed = 0;
  private readonly frames: number[] = [];

  constructor(private readonly preset: BenchmarkPreset = BENCHMARK.presets.gemischt) {
    const w = createWorld(1, 7);
    w.sandbox = true;
    w.revealAll = true;
    this.world = w;
    this.refill();
    updateVision(w);
  }

  /** Vor jedem Simulationsschritt aufrufen. */
  beforeStep(): void {
    // Gerettete Verletzte wären zusätzliche Einheiten, die Messung braucht immer gleich viele
    this.world.captives.length = 0;
    if (this.world.units.length < this.preset.units) this.refill();
    for (const u of this.world.units) if (u.order === 'idle' && !u.target) this.attack(u.team, [u]);
  }

  /** Bildzeit aufzeichnen. true = Test ist fertig. */
  frame(seconds: number): boolean {
    this.elapsed += seconds;
    if (this.elapsed > BENCHMARK.warmupSeconds) this.frames.push(seconds);
    return this.elapsed >= BENCHMARK.warmupSeconds + BENCHMARK.seconds;
  }

  get result(): BenchmarkResult {
    return { fps: averageFps(this.frames), low: onePercentLow(this.frames), units: this.preset.name };
  }

  private refill(): void {
    const w = this.world;
    for (const team of [0, 1] as const) {
      let missing = this.preset.units / 2 - w.units.filter((u) => u.team === team).length;
      for (; missing > 0; missing--) {
        const type = this.preset.mix[this.spawned++ % this.preset.mix.length]!;
        const [cx, cz] = BENCHMARK.armies[team as 0 | 1];
        const cell = freeCellNear(w, cellAt((cx + w.rng.centered() * 14) * CELL, (cz + w.rng.centered() * 16) * CELL));
        const [x, z] = freeSpot(w, type, cellX(cell), cellZ(cell));
        this.attack(team, [spawnUnit(w, type, team, x, z)]);
      }
    }
  }

  private attack(team: Team, units: Parameters<typeof orderMove>[1]): void {
    const w = this.world;
    const [cx, cz] = BENCHMARK.armies[team === 0 ? 1 : 0];
    orderMove(w, units, 'attackMove', (cx + w.rng.centered() * 12) * CELL, (cz + w.rng.centered() * 16) * CELL);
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
    `${r.units}, ${setup}`,
  ].join('\n');
}
