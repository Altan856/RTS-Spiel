/** Genaue Analyse: Welcher Teil des Spiels kostet auf diesem Gerät die Zeit? */
import { PROBE, type ProbePhase } from '../data/graphics';
import { averageFps } from './frameStats';

interface Sample { frames: number[]; sim: number[]; draw: number[]; gpu: number[] }
export interface ProbeRow { name: string; fps: number; sim: number; draw: number; gpu: number | null }

/** Mittelwert, denn die Logik rechnet nicht in jedem Bild. */
const mean = (list: number[]): number => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
const middle = (list: number[]): number => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;

export class Probe {
  private readonly samples: Sample[] = PROBE.phases.map(() => ({ frames: [], sim: [], draw: [], gpu: [] }));
  private index = 0;
  private time = 0;

  get phase(): ProbePhase {
    return PROBE.phases[this.index]!;
  }

  get progress(): string {
    return `Analyse ${this.index + 1} von ${PROBE.phases.length}: ${this.phase.name}`;
  }

  /** Dorthin gehören die Messwerte der Grafikkarte, die erst Bilder später ankommen. */
  gpuSink(): (ms: number) => void {
    const { gpu } = this.samples[this.index]!;
    return this.settled ? (ms) => gpu.push(ms) : () => undefined;
  }

  private get settled(): boolean {
    return this.time >= PROBE.settle;
  }

  /** Nach jedem Bild. Sekunden seit dem letzten Bild, Rechenzeit in ms. */
  frame(seconds: number, sim: number, draw: number): 'weiter' | 'wechsel' | 'fertig' {
    if (this.settled) {
      const s = this.samples[this.index]!;
      s.frames.push(seconds);
      s.sim.push(sim);
      s.draw.push(draw);
    }
    this.time += seconds;
    if (this.time < PROBE.settle + PROBE.seconds) return 'weiter';
    if (this.index + 1 >= PROBE.phases.length) return 'fertig';
    this.index++;
    this.time = 0;
    return 'wechsel';
  }

  get rows(): ProbeRow[] {
    return this.samples.map((s, i) => ({ name: PROBE.phases[i]!.name, fps: averageFps(s.frames), sim: mean(s.sim), draw: mean(s.draw), gpu: s.gpu.length ? middle(s.gpu) : null }));
  }
}

const n1 = (v: number): string => v.toFixed(1).replace('.', ',');

/** Ergebnis als Liste zum Abfotografieren: Bilder je Sekunde, dann Millisekunden für Spiellogik, Zeichenbefehle und Grafikkarte. */
export function describeProbe(rows: readonly ProbeRow[], setup: string): string {
  const base = rows[0]!;
  const best = rows.slice(1, -1).filter((r) => r.name !== 'Ohne Grafik').sort((a, b) => b.fps - a.fps)[0]!;
  return [
    setup,
    'Bilder/s | Logik | Zeichnen | Grafikkarte (ms)',
    ...rows.map((r) => `${r.name}: ${n1(r.fps)} | ${n1(r.sim)} | ${n1(r.draw)} | ${r.gpu === null ? '–' : n1(r.gpu)}`),
    `Bringt am meisten: ${best.name} (${n1(base.fps)} → ${n1(best.fps)})`,
  ].join('\n');
}
