/** Entscheidet anhand der gemessenen Bildrate, wann die Grafik einfacher werden muss. */
import { AUTO_LADDER, AUTO_QUALITY } from '../data/graphics';

export class AutoQuality {
  private frames = 0;
  private seconds = 0;
  /** Bildrate vor dem letzten Herunterschalten, solange dessen Wirkung noch geprüft wird. */
  private fpsBefore: number | null = null;
  private pause = 0;

  constructor(public step: number) {}

  /** Beste Startstufe für eine Grafikkarte. */
  static forGpu(gpuName: string): AutoQuality {
    return new AutoQuality(AUTO_QUALITY.strongGpu.test(gpuName) ? 0 : 1);
  }

  get current(): (typeof AUTO_LADDER)[number] {
    return AUTO_LADDER[this.step]!;
  }

  /** Nach jedem Bild aufrufen. true, wenn sich die Stufe geändert hat. */
  frame(seconds: number): boolean {
    // Lange Pausen stammen vom Laden oder vom Wechsel des Browser-Tabs.
    if (seconds > 1) return false;
    this.frames++;
    this.seconds += seconds;
    if (this.frames < AUTO_QUALITY.windowFrames && this.seconds < AUTO_QUALITY.windowSeconds) return false;
    const fps = this.frames / this.seconds;
    this.frames = this.seconds = 0;
    return this.evaluate(fps);
  }

  private evaluate(fps: number): boolean {
    if (this.fpsBefore !== null) {
      const helped = fps >= this.fpsBefore * AUTO_QUALITY.minGain;
      this.fpsBefore = null;
      if (!helped) {
        // Die Bildrate hängt nicht an der Grafik (zum Beispiel Stromsparmodus mit 30 Bildern).
        this.step--;
        this.pause = AUTO_QUALITY.retryAfterWindows;
        return true;
      }
    }
    if (this.pause > 0) {
      this.pause--;
      return false;
    }
    if (fps >= AUTO_QUALITY.minFps || this.step >= AUTO_LADDER.length - 1) return false;
    this.fpsBefore = fps;
    this.step++;
    return true;
  }
}
