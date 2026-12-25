/** Startbildschirm, Pause und Ergebnis in einem. */
import type { GameAudio } from '../audio/audio';
import type { Difficulty } from '../data/difficulty';
import { BENCHMARK, type BenchmarkPreset, type QualitySetting } from '../data/graphics';
import { byId, setText } from './dom';

interface MenuHooks {
  start(difficulty: Difficulty): void;
  resume(): void;
  startBenchmark(preset: BenchmarkPreset): void;
  startShowcase(): void;
  setQuality(setting: QualitySetting): void;
}

interface MenuPage {
  title: string;
  text: string;
  startLabel: string;
  canResume: boolean;
}

export class Menu {
  private difficulty: Difficulty = 1;

  constructor(audio: GameAudio, hooks: MenuHooks) {
    byId('diff').onclick = (e) => {
      const d = (e.target as HTMLElement).dataset.d;
      if (!d) return;
      this.difficulty = Number(d) as Difficulty;
      press('diff', (b) => b.dataset.d === d);
    };
    byId('go').onclick = () => hooks.start(this.difficulty);
    byId('cont').onclick = () => hooks.resume();
    byId('bench').onclick = () => hooks.startBenchmark(BENCHMARK.presets.gemischt);
    byId('benchTanks').onclick = () => hooks.startBenchmark(BENCHMARK.presets.panzer);
    byId('show').onclick = () => hooks.startShowcase();
    byId('quality').onclick = (e) => {
      const q = (e.target as HTMLElement).dataset.q as QualitySetting | undefined;
      if (q) hooks.setQuality(q);
    };
    const showSound = (): void => setText(byId('snd'), `Ton: ${audio.muted ? 'aus' : 'an'}`);
    byId('snd').onclick = () => {
      audio.setMuted(!audio.muted);
      showSound();
    };
    showSound();
  }

  /** Laden ist abgeschlossen. */
  ready(canResume: boolean): void {
    setText(byId('go'), 'Spiel starten');
    for (const id of ['go', 'bench', 'benchTanks', 'show']) byId<HTMLButtonElement>(id).disabled = false;
    byId('cont').hidden = !canResume;
  }

  showQuality(setting: QualitySetting): void {
    press('quality', (b) => b.dataset.q === setting);
  }

  open(page: MenuPage): void {
    setText(byId('mT'), page.title);
    setText(byId('mP'), page.text);
    setText(byId('go'), page.startLabel);
    byId('cont').hidden = !page.canResume;
    // Mehrzeilige Ergebnisse brauchen einen ruhigen Hintergrund.
    byId('menu').classList.toggle('solid', page.text.includes('\n'));
    byId('menu').hidden = false;
  }

  close(): void {
    byId('menu').hidden = true;
  }
}

function press(rowId: string, active: (b: HTMLElement) => boolean): void {
  for (const b of byId(rowId).children) b.setAttribute('aria-pressed', String(active(b as HTMLElement)));
}
