/** Hauptmenü mit Unterseiten, dazu Pause und Ergebnis. Der Aufbau der Seiten steht in index.html. */
import { trainingDone } from '../app/training';
import { TEST_TOOLS } from '../data/testTools';
import type { GameAudio } from '../audio/audio';
import { SPEEDS } from '../data/match';
import { type Track, TRACKS } from '../data/music';
import { BENCHMARK, type BenchmarkPreset, type QualitySetting } from '../data/graphics';
import type { Pictures } from '../render/thumbnails';
import type { Ladder } from '../app/progress';
import { CampaignPages } from './campaign';
import { byId, press, setText } from './dom';
import { MAPS, type MapType } from '../data/map';
import { type Fighter, rolesOf } from './lineup';
import { versusHtml } from './versus';
import { Lobby, type MatchChoice } from './lobby';
import { closePicker, mapPicture } from './setup';
import { mountFlags } from './waveFlags';

/** Füllt den Ladebalken. */
export function showProgress(share: number, text = `Lädt … ${Math.round(share * 100)} %`): void {
  const bar = byId('load');
  bar.style.setProperty('--anteil', `${share * 100}%`);
  setText(bar.querySelector('span')!, text);
}

interface MenuHooks {
  start(choice: MatchChoice): void;
  resume(): void;
  startBenchmark(preset: BenchmarkPreset): void;
  startProbe(): void;
  startShowcase(): void;
  startTraining(): void;
  /** Zurück zum Hauptmenü. */
  home(): void;
  /** Laden abbrechen. */
  cancelLoading(): void;
  setQuality(setting: QualitySetting): void;
  /** Tempo der laufenden Partie. */
  setSpeed(factor: number): void;
  mission(campaign: number, index: number): void;
  challenge(l: Ladder): void;
  /** Seite gewechselt. Wer den Raum verlässt, trennt die Verbindung. */
  moved(page: string): void;
}

/** Seiten, mit denen das Menü beginnen kann. */
type StartPage = 'main' | 'pause' | 'result';

export class Menu {
  private readonly root = byId('menu');
  private readonly pages = [...this.root.querySelectorAll<HTMLElement>('.page')];
  private readonly lobby: Lobby;
  private readonly campaign: CampaignPages;
  /** Weg von der Startseite bis zur gezeigten Seite. */
  private path: string[] = ['main'];
  /** Überschrift und Text der Startseite dieses Menüs. */
  private title = byId('mT').textContent ?? '';
  private text = byId('mP').textContent ?? '';
  private moved: (page: string) => void = () => undefined;
  private readonly mainTitle = this.title;
  private readonly mainText = this.text;

  constructor(private readonly audio: GameAudio, private readonly hooks: MenuHooks, thumbnails: Pictures) {
    this.lobby = new Lobby(thumbnails, (choice) => hooks.start(choice));
    this.campaign = new CampaignPages(hooks);
    this.moved = (page) => hooks.moved(page);
    this.root.addEventListener('click', (e) => this.click(e, hooks));
    byId('back').onclick = () => this.stepBack();
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && !this.root.hidden && (this.loadingNow || this.path.length > 1)) {
        e.stopImmediatePropagation();
        this.stepBack();
      }
    }, true);
    byId('speedNow').innerHTML = SPEEDS.map((x, i) => `<button data-v="${i}">${x.name}</button>`).join('');
    byId('speedNow').onclick = (e) => {
      const v = (e.target as HTMLElement).dataset.v;
      if (v === undefined) return;
      hooks.setSpeed(SPEEDS[Number(v)]!.factor);
      this.showSpeed(SPEEDS[Number(v)]!.factor);
    };
    for (const id of ['cont', 'load1', 'resume']) byId(id).onclick = () => hooks.resume();
    byId('bench').onclick = () => hooks.startBenchmark(BENCHMARK.presets.gemischt);
    byId('probe').onclick = () => hooks.startProbe();
    byId('benchTanks').onclick = () => hooks.startBenchmark(BENCHMARK.presets.panzer);
    byId('show').onclick = () => hooks.startShowcase();
    for (const id of ['learn', 'learnAgain']) byId(id).onclick = () => hooks.startTraining();
    byId('learn').hidden = trainingDone();
    byId('sandbox').hidden = !TEST_TOOLS.sandbox;
    byId('quality').onclick = (e) => {
      const q = (e.target as HTMLElement).dataset.q as QualitySetting | undefined;
      if (q) hooks.setQuality(q);
    };
    this.bindSound();
    this.showCredits();
  }

  /** Namensnennung der Musik, verlangt die Lizenz. */
  private showCredits(): void {
    const list = Object.values(TRACKS) as Track[];
    const byArtist = new Map<string, Track[]>();
    for (const t of list) byArtist.set(t.artist, [...(byArtist.get(t.artist) ?? []), t]);
    byId('credits').innerHTML = `<h2>Musik und Klänge</h2>${[...byArtist].map(([artist, tracks]) => `<p><b>${artist}</b>: ${tracks.map((t) => `„${t.title}“`).join(', ')}. ${tracks[0]!.license}. Gekürzt und in der Lautstärke angepasst.</p>`).join('')}<p><b>Klänge</b>: USC Optical Sound Effects Library und Sunset Editorial, Internet Archive, CC0 1.0. Geschnitten und bearbeitet.</p>`;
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
    const showVoices = (): void => setText(byId('voices'), `Funkstimmen: ${audio.voice.on ? 'an' : 'aus'}`);
    byId('voices').onclick = () => {
      audio.voice.setOn(!audio.voice.on);
      showVoices();
    };
    showVoices();
    const music = byId<HTMLInputElement>('volMusic');
    const showMusic = (): void => {
      music.value = String(Math.round(audio.musicVolume * 100));
      setText(byId('musicVolume').querySelector('output')!, `${music.value} %`);
    };
    music.oninput = () => {
      audio.unlock();
      audio.setMusicVolume(Number(music.value) / 100);
      showMusic();
    };
    showMusic();
    show();
  }

  /** Einführung geschafft: Der Knopf auf der Startseite wird nicht mehr gebraucht. */
  learned(): void {
    byId('learn').hidden = trainingDone();
  }

  private click(e: MouseEvent, hooks: MenuHooks): void {
    const button = (e.target as HTMLElement).closest('button');
    if (!button) return;
    const { go, soon } = button.dataset;
    setText(byId('soon'), soon ?? '');
    if (go === 'skirmish') this.lobby.setSandbox('sandbox' in button.dataset);
    if (go) this.show([...this.path, go]);
    else if ('home' in button.dataset) hooks.home();
  }

  private get loadingNow(): boolean {
    return this.root.classList.contains('loading');
  }

  /** Einen Schritt zurück: Laden abbrechen, eine Seite zurück, weiterspielen oder zum Hauptmenü. false = schon ganz am Anfang. */
  stepBack(): boolean {
    if (closePicker()) return true;
    if (this.root.hidden) return false;
    if (this.loadingNow) {
      if (!this.started) return false;
      this.hooks.cancelLoading();
    } else if (this.path.length > 1) this.show(this.path.slice(0, -1));
    else if (this.path[0] === 'pause') this.hooks.resume();
    else if (this.path[0] === 'result') this.hooks.home();
    else return false;
    return true;
  }

  private show(path: string[]): void {
    closePicker();
    this.path = path;
    const name = path.at(-1)!;
    setText(byId('soon'), '');
    for (const p of this.pages) p.hidden = p.dataset.page !== name;
    const page = this.pages.find((p) => !p.hidden)!;
    const start = path.length === 1;
    this.root.dataset.page = name;
    this.root.classList.toggle('sub', !start);
    this.root.classList.toggle('brand', name === 'main');
    setText(byId('mT'), start ? this.title : page.dataset.title!);
    setText(byId('mP'), start ? this.text : '');
    byId('back').hidden = start;
    this.root.scrollTop = 0;
    this.moved(name);
    if (name === 'skirmish') this.lobby.open();
    if (name === 'campaign') this.campaign.showCampaign();
    if (name === 'challenge') this.campaign.showChallenge();
  }

  /** Ladebalken, während die Modelle eines Landes geholt werden. */
  showLoading(share: number | null, text?: string): void {
    this.root.classList.toggle('loading', share !== null);
    // Beim Fortsetzen vom Hauptmenü aus gibt es sonst keinen Knopf zum Abbrechen
    byId('back').hidden = share === null && this.path.length === 1;
    if (share !== null) showProgress(share, text);
  }
  /** Wer gegen wen auf welcher Karte: steht beim Laden unter dem Balken. null = nichts zeigen. */
  showMatch(list: readonly Fighter[] | null, map?: MapType): void {
    const box = byId('loadMatch');
    box.hidden = !list;
    if (!list || !map) {
      box.textContent = '';
      return;
    }
    box.innerHTML = `${versusHtml(list.map((f, i) => ({ ...f, role: rolesOf(list)[i]!, status: '', start: null, open: [] })))}<figure><img alt="" src="${mapPicture(map)}"><figcaption><b>${MAPS[map].name}</b>${MAPS[map].text}</figcaption></figure>`;
    mountFlags(box);
  }

  /** Erstes Laden der Seite ist vorbei. */
  private started = false;

  /** Laden ist abgeschlossen. */
  ready(canResume: boolean): void {
    this.started = true;
    this.root.classList.remove('loading');
    this.showSaved(canResume);
  }

  private showSaved(canResume: boolean): void {
    byId('cont').hidden = byId('load1').hidden = !canResume;
  }

  showSpeed(factor: number): void {
    press('speedNow', (b) => SPEEDS[Number(b.dataset.v)]!.factor === factor);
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

  /** Großer Knopf nach einer Mission oder Runde: nächste oder noch einmal. */
  offerNext(label: string | null, act: () => void = () => undefined): void {
    const b = byId('nextOne');
    b.hidden = label === null;
    setText(b.querySelector('b')!, label ?? '');
    b.onclick = act;
  }

  close(): void {
    this.root.hidden = true;
  }

  /** Direkt zu einer Unterseite, mit richtigem Weg zurück. */
  goTo(page: string): void {
    this.title = this.mainTitle;
    this.text = this.mainText;
    this.show(page === 'multi' ? ['main', 'multi'] : ['main', 'multi', page]);
    this.root.hidden = false;
  }

  /** Im Mehrspieler gelten andere Regeln: kein Tempo und kein Spielstand. */
  setOnline(on: boolean): void {
    this.root.classList.toggle('online', on);
  }
}
