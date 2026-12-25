/** Auswertung von Bildzeiten. */

/** Durchschnittliche Bildrate, nicht der Durchschnitt der Einzelwerte. */
export function averageFps(frames: readonly number[]): number {
  const total = frames.reduce((a, b) => a + b, 0);
  return total > 0 ? frames.length / total : 0;
}

/** 1-%-Tief: Bildrate während der langsamsten 1 % aller Bilder (mindestens eins). */
export function onePercentLow(frames: readonly number[]): number {
  if (!frames.length) return 0;
  const slowest = [...frames].sort((a, b) => b - a).slice(0, Math.max(1, Math.round(frames.length / 100)));
  return averageFps(slowest);
}

/** Merkt sich die Bildzeiten der letzten Sekunden. */
export class FrameStats {
  private frames: number[] = [];
  private total = 0;

  constructor(private readonly keepSeconds: number) {}

  add(seconds: number): void {
    this.frames.push(seconds);
    this.total += seconds;
    while (this.frames.length > 1 && this.total - this.frames[0]! >= this.keepSeconds) this.total -= this.frames.shift()!;
  }

  reset(): void {
    this.frames = [];
    this.total = 0;
  }

  /** Bildrate der letzten Sekunde. */
  get fps(): number {
    let seconds = 0;
    let count = 0;
    for (let i = this.frames.length; i-- && seconds < 1; count++) seconds += this.frames[i]!;
    return seconds > 0 ? count / seconds : 0;
  }

  get low(): number {
    return onePercentLow(this.frames);
  }
}
