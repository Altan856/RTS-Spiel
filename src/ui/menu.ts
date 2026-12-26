/** Hauptmenü mit Unterseiten, dazu Pause und Ergebnis. Der Aufbau der Seiten steht in index.html. */
import type { GameAudio } from '../audio/audio';
import { loadText, saveText } from '../app/storage';
import type { Difficulty } from '../data/difficulty';
import { GENERAL_TYPES, GENERALS, type GeneralType } from '../data/generals';
import { BENCHMARK, type BenchmarkPreset, type QualitySetting } from '../data/graphics';
import { SUPERWEAPONS } from '../data/superweapons';
import { UNITS } from '../data/units';
import type { EntityType } from '../render/thumbnails';
import { byId, setText } from './dom';
import { GENERAL_ICONS } from './icons';

const GENERAL_KEY = 'rts-general';

interface MenuHooks {
  /** `foe`: General des Gegners, null = Zufall. */
  start(difficulty: Difficulty, general: GeneralType, foe: GeneralType | null): void;
  resume(): void;
  startBenchmark(preset: BenchmarkPreset): void;
  startShowcase(): void;
  /** Zurück zum Hauptmenü. */
  home(): void;
  setQuality(setting: QualitySetting): void;
}

/** Seiten, mit denen das Menü beginnen kann. */
type StartPage = 'main' | 'pause' | 'result';

export class Menu {
  private readonly root = byId('menu');
  private readonly pages = [...this.root.querySelectorAll<HTMLElement>('.page')];
  private difficulty: Difficulty = 1;
  private general: GeneralType = 'panzer';
  private foe: GeneralType | null = null;
  /** Weg von der Startseite bis zur gezeigten Seite. */
  private path: string[] = ['main'];
  /** Überschrift und Text der Startseite dieses Menüs. */
  private title = byId('mT').textContent ?? '';
  private text = byId('mP').textContent ?? '';
  private readonly mainTitle = this.title;
  private readonly mainText = this.text;

  constructor(private readonly audio: GameAudio, hooks: MenuHooks, thumbnails: Map<EntityType, string>) {
    this.showGenerals(thumbnails);
    this.root.addEventListener('click', (e) => this.click(e, hooks));
    byId('back').onclick = () => this.back();
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && !this.root.hidden && this.path.length > 1) {
        e.stopImmediatePropagation();
        this.back();
      }
    }, true);
    byId('diff').onclick = (e) => {
      const d = (e.target as HTMLElement).dataset.d;
      if (!d) return;
      this.difficulty = Number(d) as Difficulty;
      press('diff', (b) => b.dataset.d === d);
    };
    byId('go').onclick = () => hooks.start(this.difficulty, this.general, this.foe);
    for (const id of ['cont', 'load1', 'resume']) byId(id).onclick = () => hooks.resume();
    byId('bench').onclick = () => hooks.startBenchmark(BENCHMARK.presets.gemischt);
    byId('benchTanks').onclick = () => hooks.startBenchmark(BENCHMARK.presets.panzer);
    byId('show').onclick = () => hooks.startShowcase();
    byId('quality').onclick = (e) => {
      const q = (e.target as HTMLElement).dataset.q as QualitySetting | undefined;
      if (q) hooks.setQuality(q);
    };
    this.bindSound();
  }

  private bindSound(): void {
    const { audio } = this;
    const slider = byId<HTMLInputElement>('vol');
    const show = (): void => {
      setText(byId('snd'), `Ton: ${audio.muted ? 'aus' : 'an'}`);
      slider.value = String(Math.round(audio.volume * 100));
      setText(byId('volume').querySelector('output')!, `${slider.value} %`);
    };
    byId('snd').onclick = () => {
      audio.unlock();
      audio.setMuted(!audio.muted);
      show();
    };
    slider.oninput = () => {
      audio.unlock();
      audio.setVolume(Number(slider.value) / 100);
      show();
    };
    slider.onchange = () => audio.preview();
    show();
  }

  private click(e: MouseEvent, hooks: MenuHooks): void {
    const button = (e.target as HTMLElement).closest('button');
    if (!button) return;
    const { go, soon } = button.dataset;
    setText(byId('soon'), soon ?? '');
    if (go) this.show([...this.path, go]);
    else if ('home' in button.dataset) hooks.home();
  }

  private back(): void {
    this.show(this.path.slice(0, -1));
  }

  private show(path: string[]): void {
    this.path = path;
    const name = path.at(-1)!;
    setText(byId('soon'), '');
    for (const p of this.pages) p.hidden = p.dataset.page !== name;
    const page = this.pages.find((p) => !p.hidden)!;
    const start = path.length === 1;
    this.root.dataset.page = name;
    this.root.classList.toggle('sub', !start);
    setText(byId('mT'), start ? this.title : page.dataset.title!);
    setText(byId('mP'), start ? this.text : '');
    byId('back').hidden = start;
    this.root.scrollTop = 0;
  }

  /** Auswahl des eigenen Generals mit Stärken, Schwächen, Einheit und Superwaffe, dazu der des Gegners. */
  private showGenerals(thumbnails: Map<EntityType, string>): void {
    const saved = loadText(GENERAL_KEY) as GeneralType | null;
    if (saved && saved in GENERALS) this.general = saved;
    byId('gens').innerHTML = GENERAL_TYPES.map((g) => {
      const { name, title, strengths, weaknesses, unit, superweapon } = GENERALS[g];
      return `<button data-g="${g}"><img alt="" src="${thumbnails.get(unit) ?? ''}">${GENERAL_ICONS[g]}<b>${name}</b><small>${title}</small>` +
        `<span class="plus">${strengths.join(', ')}</span><span class="minus">${weaknesses.join(', ')}</span>` +
        `<span>Einheit: ${UNITS[unit].name}</span><span>Superwaffe: ${SUPERWEAPONS[superweapon].name}</span></button>`;
    }).join('');
    byId('foe').innerHTML = ['<button data-f="">Zufall</button>', ...GENERAL_TYPES.map((g) => `<button data-f="${g}">${GENERALS[g].title}</button>`)].join('');
    const show = (): void => {
      press('gens', (b) => b.dataset.g === this.general);
      press('foe', (b) => b.dataset.f === (this.foe ?? ''));
    };
    byId('gens').onclick = (e) => {
      const g = (e.target as HTMLElement).closest<HTMLElement>('[data-g]')?.dataset.g as GeneralType | undefined;
      if (!g) return;
      this.general = g;
      saveText(GENERAL_KEY, g);
      show();
    };
    byId('foe').onclick = (e) => {
      const f = (e.target as HTMLElement).dataset.f;
      if (f === undefined) return;
      this.foe = f ? (f as GeneralType) : null;
      show();
    };
    show();
  }

  /** Laden ist abgeschlossen. */
  ready(canResume: boolean): void {
    this.root.classList.remove('loading');
    this.showSaved(canResume);
  }

  private showSaved(canResume: boolean): void {
    byId('cont').hidden = byId('load1').hidden = !canResume;
  }

  showQuality(setting: QualitySetting): void {
    press('quality', (b) => b.dataset.q === setting);
  }

  open(page: 'main', canResume: boolean): void;
  open(page: 'pause' | 'result', canResume: boolean, title: string, text: string): void;
  open(page: StartPage, canResume: boolean, title = this.mainTitle, text = this.mainText): void {
    this.title = title;
    this.text = text;
    this.showSaved(canResume);
    // Mehrzeilige Ergebnisse brauchen einen ruhigen Hintergrund.
    this.root.classList.toggle('solid', text.includes('\n'));
    this.show([page]);
    this.root.hidden = false;
  }

  close(): void {
    this.root.hidden = true;
  }
}

function press(rowId: string, active: (b: HTMLElement) => boolean): void {
  for (const b of byId(rowId).querySelectorAll('button')) b.setAttribute('aria-pressed', String(active(b as HTMLElement)));
}
