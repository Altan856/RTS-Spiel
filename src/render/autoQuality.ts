/** Entscheidet anhand der gemessenen Bildrate, wann die Grafik einfacher werden muss. */
import { AUTO_LADDER, AUTO_QUALITY } from '../data/graphics';

export class AutoQuality {
  private frames = 0;
  private seconds = 0;
  /** Bildrate vor dem letzten Herunterschalten, solange dessen Wirkung noch geprüft wird. */
  private fpsBefore: number | null = null;
  private pause = 0;
  private bad = 0;
  private good = 0;
  /** So viele gute Auswertungen braucht der nächste Versuch nach oben. */
  private needed: number = AUTO_QUALITY.goodWindows;
  /** Gerade hochgeschaltet und noch nicht bewährt. */
  private trying = 0;

  /** Besser als die Startstufe wird es von selbst nicht. */
  private readonly best: number;

  constructor(public step: number) {
    this.best = step;
  }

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
    if (fps >= AUTO_QUALITY.minFps) {
      this.bad = 0;
      this.trying = Math.max(0, this.trying - 1);
      this.good = fps >= AUTO_QUALITY.goodFps ? this.good + 1 : 0;
      if (this.good < this.needed || this.step <= this.best) return false;
      this.good = 0;
      this.trying = 4;
      this.step--;
      return true;
    }
    this.good = 0;
    if (this.step >= AUTO_LADDER.length - 1 || (++this.bad < AUTO_QUALITY.badWindows && !this.trying)) return false;
    this.bad = 0;
    // Der Versuch nach oben war zu viel: zurück, und das nächste Mal länger warten
    if (this.trying) {
      this.trying = 0;
      this.needed *= AUTO_QUALITY.longerAfterFail;
      this.step++;
      return true;
    }
    this.fpsBefore = fps;
    this.step++;
    return true;
  }
}
