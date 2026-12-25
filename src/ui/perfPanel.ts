/** Einblendbare Anzeige für Bildrate, Einheitenzahl und Grafikaufwand. */
import { loadText, saveText } from '../app/storage';
import { BENCHMARK } from '../data/graphics';
import { byId } from './dom';

const KEY = 'rts-perf';

export interface PerfValues {
  fps: number;
  low: number;
  units: number;
  /** Rechenzeit je Bild in Millisekunden. */
  simMs: number;
  drawMs: number;
  drawCalls: number;
  triangles: number;
  width: number;
  height: number;
  quality: string;
  gpu: string;
}

export class PerfPanel {
  visible = false;
  private playing = false;
  private readonly element = byId('perf');
  private readonly button = byId('bPerf');
  private readonly fps = document.createElement('b');
  private readonly details = document.createElement('span');

  constructor() {
    this.element.append(this.fps, this.details);
    this.button.onclick = () => this.toggle();
    this.setVisible(loadText(KEY) === '1');
  }

  toggle(): void {
    this.setVisible(!this.visible);
    saveText(KEY, this.visible ? '1' : '0');
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.element.hidden = !(visible && this.playing);
    this.button.setAttribute('aria-pressed', String(visible));
  }

  /** Außerhalb einer Partie ist die Anzeige ausgeblendet. */
  setPlaying(playing: boolean): void {
    this.playing = playing;
    this.setVisible(this.visible);
  }

  update(v: PerfValues): void {
    this.fps.textContent = `${Math.round(v.fps)} Bilder/s · ${v.units} Einheiten`;
    this.fps.className = v.fps < BENCHMARK.minFps ? 'bad' : v.fps >= BENCHMARK.targetTolerance ? 'good' : '';
    this.details.textContent = [
      `1-%-Tief: ${Math.round(v.low)} Bilder/s`,
      `Logik ${v.simMs.toFixed(1)} ms · Bild ${v.drawMs.toFixed(1)} ms`,
      `${v.width} × ${v.height} · ${v.quality}`,
      `${v.drawCalls} Zeichenaufrufe · ${Math.round(v.triangles / 1000)}k Dreiecke`,
      v.gpu,
    ].join('\n');
  }
}
