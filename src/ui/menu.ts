/** Hauptmenü mit Unterseiten, dazu Pause und Ergebnis. Der Aufbau der Seiten steht in index.html. */
import type { GameAudio } from '../audio/audio';
import { loadText, saveText } from '../app/storage';
import type { Difficulty } from '../data/difficulty';
import { COMING_COUNTRIES, COUNTRIES, COUNTRY_TYPES, type CountryType } from '../data/countries';
import { GENERAL_TYPES, GENERALS, type GeneralType } from '../data/generals';
import { BENCHMARK, type BenchmarkPreset, type QualitySetting } from '../data/graphics';
import { SUPERWEAPONS } from '../data/superweapons';
import { UNITS } from '../data/units';
import type { Pictures } from '../render/thumbnails';
import { byId, setText } from './dom';
import { GENERAL_ICONS } from './icons';

const GENERAL_KEY = 'rts-general';
const COUNTRY_KEY = 'rts-land';

/** Füllt den Ladebalken. */
export function showProgress(share: number): void {
  const bar = byId('load');
  bar.style.setProperty('--anteil', `${share * 100}%`);
  setText(bar.querySelector('span')!, `Lädt … ${Math.round(share * 100)} %`);
}

/** Was im Menü für ein Gefecht gewählt wurde. null = Zufall. */
export interface MatchChoice {
  difficulty: Difficulty;
  country: CountryType;
  general: GeneralType;
  foeCountry: CountryType | null;
  foe: GeneralType | null;
}

interface MenuHooks {
  start(choice: MatchChoice): void;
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
  private country: CountryType = 'usa';
  private foeCountry: CountryType | null = null;
  /** Weg von der Startseite bis zur gezeigten Seite. */
  private path: string[] = ['main'];
  /** Überschrift und Text der Startseite dieses Menüs. */
  private title = byId('mT').textContent ?? '';
  private text = byId('mP').textContent ?? '';
  private readonly mainTitle = this.title;
  private readonly mainText = this.text;

  constructor(private readonly audio: GameAudio, hooks: MenuHooks, thumbnails: Pictures) {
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
    byId('go').onclick = () => hooks.start({ difficulty: this.difficulty, country: this.country, general: this.general, foeCountry: this.foeCountry, foe: this.foe });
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

  /** Auswahl von Land und General mit Stärken, Schwächen, Einheit und Superwaffe, dazu der Gegner. */
  private showGenerals(thumbnails: Pictures): void {
    const saved = loadText(GENERAL_KEY) as GeneralType | null;
    if (saved && saved in GENERALS) this.general = saved;
    const savedCountry = loadText(COUNTRY_KEY) as CountryType | null;
    if (savedCountry && savedCountry in COUNTRIES) this.country = savedCountry;
    byId('lands').innerHTML =
      COUNTRY_TYPES.map((c) => `<button data-c="${c}">${COUNTRIES[c].name}</button>`).join('') +
      COMING_COUNTRIES.map((name) => `<button data-soon="${name} kommt als eines der nächsten Länder.">${name}</button>`).join('');
    byId('gens').innerHTML = GENERAL_TYPES.map((g) => {
      const { title, strengths, weaknesses, unit, superweapon } = GENERALS[g];
      return `<button data-g="${g}"><img alt="" src="${thumbnails.get(unit) ?? ''}">${GENERAL_ICONS[g]}<b></b><small>${title}</small>` +
        `<span class="plus">${strengths.join(', ')}</span><span class="minus">${weaknesses.join(', ')}</span>` +
        `<span>Einheit: ${UNITS[unit].name}</span><span>Superwaffe: ${SUPERWEAPONS[superweapon].name}</span></button>`;
    }).join('');
    byId('foeLand').innerHTML = ['<button data-c="">Zufall</button>', ...COUNTRY_TYPES.map((c) => `<button data-c="${c}">${COUNTRIES[c].name}</button>`)].join('');
    byId('foe').innerHTML = ['<button data-f="">Zufall</button>', ...GENERAL_TYPES.map((g) => `<button data-f="${g}">${GENERALS[g].title}</button>`)].join('');
    const show = (): void => {
      const { perk, generals } = COUNTRIES[this.country];
      setText(byId('perk'), perk);
      for (const g of GENERAL_TYPES) setText(byId('gens').querySelector(`[data-g="${g}"] b`)!, generals[g]);
      press('lands', (b) => b.dataset.c === this.country);
      press('gens', (b) => b.dataset.g === this.general);
      press('foeLand', (b) => b.dataset.c === (this.foeCountry ?? ''));
      press('foe', (b) => b.dataset.f === (this.foe ?? ''));
    };
    /** Merkt sich die Wahl beim Klick auf einen Knopf der Reihe. */
    const choose = (row: string, key: string, set: (value: string) => void): void => {
      byId(row).onclick = (e) => {
        const value = (e.target as HTMLElement).closest('button')?.dataset[key];
        if (value === undefined) return;
        set(value);
        show();
      };
    };
    choose('lands', 'c', (c) => {
      this.country = c as CountryType;
      saveText(COUNTRY_KEY, c);
    });
    choose('gens', 'g', (g) => {
      this.general = g as GeneralType;
      saveText(GENERAL_KEY, g);
    });
    choose('foeLand', 'c', (c) => (this.foeCountry = c ? (c as CountryType) : null));
    choose('foe', 'f', (f) => (this.foe = f ? (f as GeneralType) : null));
    show();
  }

  /** Ladebalken, während die Modelle eines Landes geholt werden. */
  showLoading(share: number | null): void {
    this.root.classList.toggle('loading', share !== null);
    if (share !== null) showProgress(share);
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
