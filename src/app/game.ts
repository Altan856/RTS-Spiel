/** Verbindet Simulation, Darstellung, Ton, Eingabe und Oberfläche und steuert den Ablauf. */

import { WORLD } from '../map/terrain';
import { PARADE } from '../data/parade';
import type { Parade } from '../render/parade';
import { planRoute } from './paradeRoute';
import { hideEnding, showEnding, showParade } from '../ui/ending';
import { parkedFlight } from '../sim/jets';
import { spawnUnit } from '../sim/world';
import { Recorder } from './recorder';
import { ReplayPage } from '../ui/replay';
import { mountLooks } from '../ui/looks';
import { ArmyCall } from '../ui/armyCall';
import { FINISHES, SHOP } from '../data/shop';
import { ShopPage } from '../ui/shop';
import { earn, worn } from './wardrobe';
import { playAs } from '../core/player';
import { MapRng } from '../core/rng';
import { NET } from '../data/net';
import { TEAM_COLOR_TYPES } from '../data/teamColors';
import { forgetMatch, type Link } from '../net/link';
import { NoNetwork } from '../core/fetching';
import { clamp } from '../core/math';
import { Lockstep } from '../net/lockstep';
import type { FromServer } from '../net/protocol';
import { type NetSetup, Online, teamOf } from '../ui/online';
import { capacityOf, loadOf } from '../sim/houses';
import { isWall } from '../sim/walls';
import { type Announcement } from '../data/voices';
import { STYLES, VICTORY, VICTORY_TYPES } from '../data/variety';
import { TRAINING } from '../data/training';
import { createTraining, Training } from './training';
import { ambience } from '../audio/ambience';
import { GameAudio } from '../audio/audio';
import { COUNTRIES, COUNTRY_TYPES, type CountryType } from '../data/countries';
import type { Look } from '../data/construction';
import { DEFAULT_COLORS, MODES, SPEEDS } from '../data/match';
import type { TeamColor } from '../data/teamColors';
import { GENERAL_TYPES, type GeneralType } from '../data/generals';
import { CAREER, powerRadius, POWERS } from '../data/powers';
import { UPGRADES } from '../data/upgrades';
import { SUPERWEAPONS } from '../data/superweapons';
import { BENCHMARK, type BenchmarkPreset, QUALITY, type QualityLevel, type QualitySetting, PROBE } from '../data/graphics';
import { landConnected, CELL, cellAt, hasSea, SEA_CELLS, useMap, heightAt } from '../map/terrain';
import { Actions } from '../input/actions';
import { KeyBindings } from '../input/keyBindings';
import { KeyboardInput } from '../input/keyboard';
import { PointerInput } from '../input/pointer';
import { AutoQuality } from '../render/autoQuality';
import { UNITS } from '../data/units';
import { MAPS, type MapType } from '../data/map';
import { CAMPAIGNS, CHALLENGE } from '../data/missions';
import { createMission, missionOf } from '../sim/mission';
import { ladder, type Ladder, missionWon, saveLadder } from './progress';
import { freeUnused, loadFleet, hasFleet, hasTown, loadFolk, loadLook, loadTown, type ModelAssets } from '../render/models/assets';
import { Pictures, renderLoads, renderThumbnails } from '../render/thumbnails';
import { setTeamColors } from '../render/surface';
import { GameView } from '../render/view';
import { step } from '../sim/step';
import { type GameEvent, type Team, type Unit, type World } from '../sim/types';
import { CALIBRE } from '../data/sounds';
import { DISTRESS } from '../data/voices';
import { LayoutButtons } from './layouts';
import { allied, createAi, createMatch, homeSide, isSeen, isVisibleAt, seatHumans, TICK, wonBy } from '../sim/world';
import { byId } from '../ui/dom';
import { edgeCursor, initCursors, setCursor } from '../ui/cursors';
import { Hud } from '../ui/hud';
import { KeyEditor } from '../ui/keyEditor';
import { colorsOf, type MatchChoice } from '../ui/lobby';
import { Menu } from '../ui/menu';
import { Minimap } from '../ui/minimap';
import { PerfPanel } from '../ui/perfPanel';
import { Toast } from '../ui/toast';
import { createBackdrop, directBackdrop } from './backdrop';
import { RAMP } from '../data/missiles';
import { BackKey } from './backKey';
import { Benchmark, describeResult } from './benchmark';
import { describeProbe, Probe } from './probe';
import { FrameStats } from './frameStats';
import { Showcase } from './showcase';
import { SHOWCASE } from '../data/showcase';
import { HUMAN, Session } from './session';
import { deleteSavedGame, loadText, restoreGame, saveText, storeGame } from './storage';
import { openSandbox } from '../sim/creative';

/** Längere Pausen zwischen zwei Bildern werden nicht nachgeholt, das Spiel wird dann langsamer. */
const MAX_FRAME = 0.1;
const UI_INTERVAL = 0.15;
const CURSOR_INTERVAL = 0.06;
const SAVE_INTERVAL = 12;
/** Sekunden zwischen Sieg oder Niederlage und dem Ergebnisbildschirm. */
/** Kurze Pause nach der Einführung, sonst läuft nach dem Ende die Schlussszene. */
const END_DELAY = 2.6;
const ENDING = { seconds: 8, glide: 1.1, close: 40, flyby: 1.4, jets: 5, every: 0.55 } as const;
const QUALITY_KEY = 'rts-quality';

/** Nach so vielen Sekunden kommt der Bericht der Aufklärung. */
const SCOUT_AFTER = 22;

/** Bis hierhin füllt sich der Ladebalken durch Dateien, danach durch Vorschaubilder und Kartenaufbau. */
const LOAD_SHARE = { files: 0.9, pictures: 0.96 };
/** Wartet, bis der Bildschirm neu gezeichnet ist. Im Hintergrund zeichnet er nicht, dann geht es nach kurzer Zeit weiter. */
const painted = (): Promise<void> => new Promise((done) => {
  const timer = setTimeout(done, 250);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    clearTimeout(timer);
    done();
  }));
});

/** Blick zu Beginn: Hauptquartier und die Truppen davor, ein Stück zur Kartenmitte. So verdeckt die kleine Karte auf dem Handy niemanden. */
function openingView(w: World, team: Team): [number, number] {
  // Feldschlacht: gleich bei der Armee
  const army = w.battle ? w.units.filter((u) => u.team === team && !u.flight) : [];
  if (army.length) return [army.reduce((n, u) => n + u.x, 0) / army.length, army.reduce((n, u) => n + u.z, 0) / army.length];
  const s = homeSide(w, team);
  return [w.homes[team][0] * CELL + s * 4, w.homes[team][1] * CELL - s * 7 + 2];
}

export class Game {
  readonly session = new Session(createBackdrop());
  readonly view: GameView;
  /** Wann zuletzt ein abgesprungener Pilot gemeldet wurde. */
  private pilotTold = -99;
  private readonly audio: GameAudio;
  private readonly actions: Actions;
  private readonly pointer: PointerInput;
  private readonly keys = new KeyBindings();
  private readonly keyboard: KeyboardInput;
  private readonly hud: Hud;
  private readonly minimap: Minimap;
  private readonly menu: Menu;
  private readonly perf = new PerfPanel();
  private readonly toast = new Toast();
  private readonly stats = new FrameStats(10);
  private readonly gpu: string;

  private quality: QualitySetting = readQuality();
  private auto: AutoQuality;
  private training: Training | null = null;
  private benchmark: Benchmark | null = null;
  private probe: Probe | null = null;
  private showcase: Showcase | null = null;

  private lastTime = 0;
  private accumulator = 0;
  private heat = 0;
  /** Spielzeit des letzten Angriffs auf den Spieler. */
  private lastAlarm = -99;
  private uiIn = 0;
  private cursorIn = 0;
  private saveIn = SAVE_INTERVAL;
  private endIn = END_DELAY;
  private simMs = 0;
  private drawMs = 0;

  /** Vorschaubilder für Karten und Anzeigen. */
  private readonly pictures = new Pictures();
  private online?: Online;
  /** Testhilfe: gespeicherte Basis, siehe `src/data/testTools.ts`. */
  private readonly layouts: LayoutButtons;
  private shop?: ShopPage;
  private link: Link | null = null;
  /** Seit wann vom Server nichts kommt, zugleich Zeitpunkt für den nächsten Hinweis. */
  private waitingSince = 0;
  private pictureColor: TeamColor = DEFAULT_COLORS[HUMAN]!;

  constructor(private readonly models: ModelAssets) {
    this.view = new GameView(byId<HTMLCanvasElement>('gl'), byId<HTMLCanvasElement>('ov'), models, (x, z, size, small) => this.hearBlast(x, z, size, small));
    const { stage } = this.view;
    this.audio = new GameAudio(() => ({ ...stage.look, range: stage.distance * 1.1 + 20 }));
    this.gpu = stage.gpuName;
    this.auto = AutoQuality.forGpu(this.gpu);
    this.actions = new Actions(this.session, stage, this.audio, {
      toast: (text, info) => this.showToast(text, info),
      refresh: () => this.hud.update(),
      sideChanged: () => this.changeSide(),
    });
    this.pictures.add('', renderThumbnails(stage.renderer, models));
    this.pictures.loads = renderLoads(stage.renderer);
    this.hud = new Hud(this.session, this.actions, this.audio, this.pictures, this.keys, (text) => this.showToast(text, false, 5));
    this.minimap = new Minimap(this.session, stage, (x, z) => this.actions.moveSelectionTo(x, z));
    this.pointer = new PointerInput(byId<HTMLCanvasElement>('gl'), this.session, stage, this.actions, () => this.hud.update());
    this.keyboard = new KeyboardInput(this.session, this.actions, this.keys, {
      showTab: (tab) => this.hud.openTab(tab),
      pressCard: (index, cancel) => this.hud.pressCard(index, cancel),
      togglePause: () => (this.session.paused ? this.resume() : this.pause()),
      togglePerfPanel: () => this.perf.toggle(),
    });
    // Erst nach einer Berührung darf es klingen, dann spielt im Menü Musik.
    window.addEventListener('pointerdown', () => {
      this.audio.unlock();
      if (this.session.mode === 'menu') this.audio.menuMusic();
    }, { once: true });
    mountLooks();
    this.menu = new Menu(this.audio, {
      start: (choice) => this.start(choice),
      resume: () => this.resume(),
      startBenchmark: (preset) => this.startBenchmark(preset),
      startProbe: () => this.startProbe(),
      startShowcase: () => this.startShowcase(),
      startTraining: () => this.startTraining(),
      home: () => this.home(),
      setQuality: (setting) => this.setQuality(setting),
      mission: (campaign, index) => this.startMission(campaign, index),
      challenge: (l) => this.startChallenge(l),
      cancelLoading: () => this.cancelLoading(),
      moved: (page) => this.pageMoved(page),
      setSpeed: (factor) => {
        if (this.session.lock) return;
        this.session.world.speed = factor;
        if (!this.training) storeGame(this.session.world);
      },
    }, this.pictures);
    this.layouts = new LayoutButtons(() => this.session.world, () => !this.session.lock && !this.training && !this.session.world.mission, (c) => this.actions.command(c), (text) => {
      this.resume();
      if (text) this.showToast(text, true, 5);
    });
    this.online = new Online({
      begin: (setup, link) => this.startNet(setup, link),
      message: (m) => this.netMessage(m),
      photo: (data) => void this.session.lock?.adopt(data),
      again: () => {
        this.showToast('Verbindung steht wieder', true);
        this.session.lock?.arrive();
      },
      joined: () => this.showToast('Mitspieler ist wieder verbunden', true),
      left: () => this.showToast('Dein Mitspieler hat gerade keine Verbindung. Die Partie läuft weiter.', true, 4),
      shaky: () => this.showToast('Dein Internet ist kurz weg, es verbindet sich von selbst wieder …'),
      failed: (text) => this.netOver(text),
    }, (page) => this.menu.goTo(page), this.pictures);
    this.shop = new ShopPage(() => this.applyStyle());
    new KeyEditor(this.keys);
    new BackKey(() => this.stepBack());
    initCursors();
    byId('bPause').onclick = () => this.pause();
    byId('bFull').onclick = () => this.toggleFullscreen();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && !this.session.lock) this.pause();
      this.audio.setAsleep(document.hidden);
    });
    window.addEventListener('pagehide', () => this.audio.setAsleep(true));
    window.addEventListener('pageshow', () => !document.hidden && this.audio.setAsleep(false));
    new ResizeObserver(() => this.resize()).observe(byId('view'));

    this.enterWorld(this.session.world);
    this.menu.showQuality(this.quality);
    this.applyQuality();
    this.resize();
    this.menu.ready(restoreGame() !== null);
    const code = this.online.invited();
    this.online.showReturn();
    if (code) {
      this.menu.goTo('multi');
      this.online.joinInvited(code);
    }
  }

  run(): void {
    const loop = (t: number): void => {
      requestAnimationFrame(loop);
      this.frame(t);
    };
    requestAnimationFrame(loop);
  }

  /** Spult die Simulation ohne Darstellung vor. Nur für die automatischen Browsertests. */
  fastForward(seconds: number): void {
    const steps = Math.round(seconds / TICK);
    for (let i = 0; i < steps && !this.session.world.result; i++) step(this.session.world);
  }

  /* ---------- Ablauf ---------- */

  start(choice: MatchChoice): void {
    // Wer in der Sandbox zuletzt den Gegner gesteuert hat, spielt jetzt wieder auf der eigenen Seite
    if (!this.link) playAs(0);
    if (choice.sandbox && choice.mode === 'feld') choice = { ...choice, mode: 'duell' };
    this.audio.unlock();
    const { difficulty, country, general, foeCountry, foe, money, speed, map, mode, slots } = choice;
    const any = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
    const { sides } = MODES[mode];
    const generals = [general, foe, ...slots.map((s) => s.general)].map((g) => g ?? any(GENERAL_TYPES));
    // Zufällige Länder möglichst verschieden, damit jeder anders aussieht
    const countries: CountryType[] = [country];
    for (const c of [foeCountry, ...slots.map((s) => s.country)]) countries.push(c ?? any(COUNTRY_TYPES.filter((t) => !countries.includes(t))));
    const colors = colorsOf(choice);
    void this.whenLoaded(countries, colors, map, () => {
      const goal = choice.victory ?? any(VICTORY_TYPES);
      const field = mode === 'feld';
      const setup = { varied: true, picks: [choice.start], events: choice.happenings && !field, goal: field ? 'vernichten' as const : goal, colors, money, speed: SPEEDS[speed]!.factor, map, sides, daytime: choice.daytime, truce: field ? 0 : (choice.truce ?? 0) * 60, ...(field && { battle: choice.army }) };
      const computers = sides.map((_, i) => i as Team).filter((t) => t !== HUMAN);
      this.enterWorld(createMatch(difficulty, Date.now() | 0, computers, generals, countries, setup));
      if (choice.sandbox) {
        openSandbox(this.session.world);
        const { look } = this.view.stage;
        [look.x, look.z] = openingView(this.session.world, HUMAN);
        this.play();
        this.showToast('Sandbox: Unten ein Bild wählen und auf das Feld tippen. Alles ist kostenlos und sofort da. Mit „Seite wechseln“ steuerst du den Gegner.', true, 8);
        return;
      }
      this.showStart(countries[1]!, generals[1]!);
      if (sides.length > 2) this.showToast(this.lineUp(), true, 7);
      const chosen = this.session.world.variety?.goal ?? 'vernichten';
      if (chosen !== 'vernichten') this.showToast(`Siegziel ${VICTORY[chosen].name}: ${VICTORY[chosen].text}`, true, 9);
      if (field) {
        // Panzer, Soldaten, leichte Fahrzeuge und Geschütze bekommen je einen Gruppenknopf
        for (const squad of new Set(this.session.world.units.filter((u) => u.team === HUMAN && u.squad).map((u) => u.squad))) this.actions.groupSquad(squad);
        this.showToast('Feldschlacht: Besiege die feindliche Armee. Gebaut wird nichts', true, 8);
      } else if (choice.truce) this.showToast(`Friedenszeit: ${choice.truce} Minuten kann niemand angreifen`, true, 6);
      if (!field) this.scoutAt = SCOUT_AFTER;
    }, HUMAN, { sides, generals });
  }

  /** Kurz nach dem Start meldet die Aufklärung, wie der Gegner spielt. */
  private scoutReport(): void {
    const w = this.session.world;
    if (this.scoutAt === null || w.time < this.scoutAt) return;
    this.scoutAt = null;
    const foe = w.teams.find((t) => !allied(w, t, HUMAN));
    const ai = foe === undefined ? null : w.ai[foe];
    if (ai) this.showToast(`Aufklärung: ${STYLES[ai.style].hint}`, true, 7);
  }

  /** Wer mit wem? Für die Meldung zu Beginn. */
  private lineUp(): string {
    const w = this.session.world;
    const names = (friends: boolean): string =>
      w.teams.filter((t) => t !== HUMAN && allied(w, t, HUMAN) === friends).map((t) => `${COUNTRIES[w.countries[t]].generals[w.generals[t]!]} (${COUNTRIES[w.countries[t]].name})`).join(', ');
    const friends = names(true);
    return `${friends ? `An deiner Seite: ${friends}. ` : ''}Gegen dich: ${names(false)}.`;
  }

  private startMission(campaign: number, index: number): void {
    this.audio.unlock();
    const { country, missions } = CAMPAIGNS[campaign]!;
    const { foe, map, briefing } = missions[index]!;
    void this.whenLoaded([country, foe.country], DEFAULT_COLORS, map, () => {
      this.enterWorld(createMission(campaign, index, DEFAULT_COLORS, 1));
      this.showStart(foe.country, foe.general);
      this.showToast(briefing, true, 9);
    }, HUMAN, { generals: [null, foe.general] });
  }

  private startChallenge(l: Ladder): void {
    this.audio.unlock();
    saveLadder(l);
    const foe = l.foes[l.step]!;
    const { difficulty, foeMoney, map } = CHALLENGE.steps[l.step]!;
    void this.whenLoaded([l.country, foe.country], DEFAULT_COLORS, map, () => {
      const w = createMatch(difficulty, Date.now() | 0, [1], [l.general, foe.general], [l.country, foe.country], { money: CHALLENGE.money, map });
      w.money[1] = foeMoney;
      w.challenge = l.step;
      this.enterWorld(w);
      this.showStart(foe.country, foe.general);
      const lines = CHALLENGE.taunts[foe.general];
      this.showToast(`${COUNTRIES[foe.country].generals[foe.general]}: „${lines[l.step % lines.length]}“`, true, 6);
    }, HUMAN, { generals: [l.general, foe.general] });
  }

  /** Zählt Ladevorgänge. Ein neuer oder ein Abbruch macht den alten ungültig. */
  private loading = 0;

  /**
   * Holt, was für den Start nötig ist: das eigene Land, dazu Stadt und eigene Flotte, wenn die Karte sie braucht.
   * Dann geht es los. Die Modelle der anderen Länder kommen im Hintergrund nach, bis dahin springen eigene ein.
   */
  private async whenLoaded(countries: CountryType[], colors: readonly TeamColor[], map: MapType, then: () => void, me: Team = 0, line: { sides?: readonly number[]; generals?: readonly (GeneralType | null)[] } = {}): Promise<void> {
    const job = ++this.loading;
    const { models, view, menu } = this;
    const { look } = COUNTRIES[countries[me]!];
    const others = [...new Set(countries.map((c) => COUNTRIES[c].look))].filter((l) => l !== look);
    const { towns, houses, islands, naval } = MAPS[map];
    const [town, sea] = [Boolean(towns) || houses.some(([t]) => t === 'tankstelle'), Boolean(islands || naval)];
    // Anteile am Balken, grob nach Datenmenge. Er läuft nur einmal von vorn nach hinten durch
    const steps: { size: number; run: (tell: (share: number) => void) => Promise<unknown> }[] = [];
    if (!models.looks.has(look)) steps.push({ size: 10, run: (tell) => loadLook(models, look, tell).then(() => view.addLook(look)) });
    if (town && !hasTown(models)) steps.push({ size: 3, run: (tell) => loadTown(models, tell).then((t) => t && view.addFleet('', t)) });
    if (sea && !hasFleet(models, look)) steps.push({ size: 3, run: (tell) => loadFleet(models, look, tell).then((f) => f && view.addFleet(look, f)) });
    const total = steps.reduce((n, s) => n + s.size, 0) / LOAD_SHARE.files;
    let done = 0;
    const sides = line.sides ?? countries.map((_, i) => i);
    menu.showMatch(countries.map((country, i) => ({ country, general: line.generals?.[i] ?? null, color: colors[i]!, side: sides[i]!, you: i === me })), map);
    try {
      menu.showLoading(0);
      for (const { size, run } of steps) {
        await run((share) => job === this.loading && menu.showLoading((done + share * size) / total));
        done += size;
        if (job !== this.loading) return;
      }
      menu.showLoading(LOAD_SHARE.files, 'Karte wird aufgebaut …');
      await painted();
      if (job !== this.loading) return;
      // Neue Modelle oder eine andere eigene Farbe: Vorschaubilder passend zu den Truppen zeichnen
      const repaint = colors[me] !== this.pictureColor;
      setTeamColors(colors);
      this.pictureColor = colors[me]!;
      if (repaint || steps.length) this.drawPictures('');
      if (repaint || steps.length || !this.pictures.has(look)) this.drawPictures(look);
      menu.showLoading(LOAD_SHARE.pictures, 'Karte wird aufgebaut …');
      await painted();
      if (job !== this.loading) return;
    } catch (error) {
      if (job !== this.loading) return;
      menu.showLoading(null);
      menu.showMatch(null);
      const online = this.link !== null;
      const offline = error instanceof NoNetwork;
      menu.open('result', restoreGame() !== null, 'Laden fehlgeschlagen', offline ? 'Dein Internet ist gerade zu schwach. Was schon geladen ist, bleibt da.' : `Grund: ${error instanceof Error ? error.message.slice(0, 160) : 'unbekannt'}`);
      menu.offerNext('Nochmal versuchen', () => {
        menu.offerNext(null);
        // Im Mehrspieler läuft die Partie auf dem Server weiter, da geht es mitten hinein
        if (online) this.online?.back();
        else void this.whenLoaded(countries, colors, map, then, me, line);
      });
      console.error(error);
      return;
    }
    this.pictures.look = look;
    view.setStock(look);
    menu.showLoading(null);
    menu.showMatch(null);
    then();
    void this.loadOthers(job, others, sea);
  }

  /** Modelle der übrigen Länder, eines nach dem anderen und so sachte, dass das Spiel flüssig bleibt. */
  private async loadOthers(job: number, looks: Look[], sea: boolean): Promise<void> {
    for (const look of looks) {
      // Bei Funkloch noch ein paar Mal versuchen, bis dahin bleiben die Ersatzmodelle
      for (let attempt = 0; attempt < 5; attempt++) {
        if (job !== this.loading) return;
        try {
          await loadLook(this.models, look, () => undefined, true);
          this.view.addLook(look);
          const fleet = sea ? await loadFleet(this.models, look, () => undefined, true) : null;
          if (fleet) this.view.addFleet(look, fleet);
          break;
        } catch {
          await new Promise((r) => setTimeout(r, 4000));
        }
      }
    }
    if (job === this.loading) freeUnused(this.models, [this.pictures.look, ...looks]);
  }

  /** Zurück während des Ladens: Was schon geholt ist, bleibt liegen und ist beim nächsten Mal sofort da. */
  private cancelLoading(): void {
    this.loading++;
    this.menu.showLoading(null);
    this.menu.showMatch(null);
    if (!this.link) return;
    this.endNet();
    this.menu.goTo('multi');
  }

  /** Zurück-Taste des Geräts. false = nichts mehr offen, die Seite darf zugehen. */
  private stepBack(): boolean {
    if (this.session.mode === 'play' && !this.session.paused && !this.session.world.result) {
      if (!this.hud.closeBoard() && !this.actions.cancel()) this.pause();
      return true;
    }
    return this.menu.stepBack();
  }

  /** Sandbox: Bilder, Namen und Karten der Seite zeigen, die jetzt gesteuert wird. */
  private changeSide(): void {
    const { look } = COUNTRIES[this.session.world.countries[HUMAN]];
    if (!this.pictures.has(look) && this.models.looks.has(look)) this.drawPictures(look);
    this.pictures.look = look;
    this.minimap.repaint();
    this.hud.reset();
    this.hud.showTab('b');
  }

  /** Eine Menüseite wurde geöffnet. */
  private pageMoved(page: string): void {
    if (page === 'replay') this.replay.open();
    else this.replay.close();
    if (page === 'shop') this.shop?.show();
    else if (page !== 'raum' && page !== 'pause' && !this.session.lock) this.online?.leave();
  }

  /** Aufzeichnung der laufenden Partie für den Zeitraffer am Ende. */
  private readonly tape = new Recorder();
  private readonly replay = new ReplayPage(this.tape);

  private drawPictures(look: Look): void {
    this.pictures.add(look, renderThumbnails(this.view.stage.renderer, this.models, look));
    this.resize();
  }

  /** Spielzeit, zu der die Aufklärung meldet, null = nichts zu melden. */
  private scoutAt: number | null = null;

  private showStart(rivalCountry: CountryType, rival: GeneralType): void {
    const { look } = this.view.stage;
    [look.x, look.z] = openingView(this.session.world, HUMAN);
    this.play();
    this.showToast(`Dein Gegner: ${COUNTRIES[rivalCountry].generals[rival]}, ${COUNTRIES[rivalCountry].name}`, true);
    // Kurz warten, bis die Aufnahmen da sind
    setTimeout(() => this.audio.announce('start'), 2500);
  }

  /* ---------- Mehrspieler ---------- */

  /** Beide bauen aus denselben Angaben dieselbe Partie. Los geht es, wenn beide geladen haben. */
  private startNet(setup: NetSetup, link: Link): void {
    this.audio.unlock();
    const { rules, players, seat, seed } = setup;
    const me = teamOf(rules, seat);
    const humans = [teamOf(rules, 0), teamOf(rules, 1)];
    // Die Computer im gemeinsamen Spiel lost der Startwert aus, damit sie auf beiden Geräten gleich sind
    const dice = new MapRng(seed);
    const any = <T>(list: readonly T[]): T => list[Math.floor(dice.next() * list.length)]!;
    const { sides } = MODES[rules.form === 'gegen' ? 'duell' : 'zwei'];
    const seats = sides.map((_, t) => players[humans.indexOf(t as Team)] ?? null);
    const countries: CountryType[] = players.map((p) => p.country);
    const chosen = seats.map((p) => {
      if (p) return p.country;
      const c = any(COUNTRY_TYPES.filter((o) => !countries.includes(o)));
      countries.push(c);
      return c;
    });
    const generals = seats.map((p) => p?.general ?? any(GENERAL_TYPES));
    const taken = players.map((p) => p.color);
    const spare = TEAM_COLOR_TYPES.filter((c) => !taken.includes(c));
    const colors = seats.map((p) => p?.color ?? spare.shift()!);
    const computers = sides.map((_, t) => t as Team).filter((t) => !humans.includes(t));
    this.link = link;
    void this.whenLoaded(chosen, colors, rules.map, () => {
      const w = createMatch(rules.difficulty, seed, computers, generals, chosen, {
        varied: true, goal: 'vernichten', colors, money: rules.money, speed: SPEEDS[rules.speed]!.factor, map: rules.map, sides, daytime: rules.daytime, truce: (rules.truce ?? 0) * 60, picks: seats.map((p) => p?.start ?? null),
      });
      seatHumans(w, humans, me);
      // Erst jetzt die Seite wechseln: Bis hierher läuft im Hintergrund noch das Menü-Gefecht mit seinen zwei Seiten
      playAs(me);
      this.enterWorld(w);
      const lock = new Lockstep(w, [humans[0]!, humans[1]!], seat, { send: (m) => link.send(m), sendPhoto: (p) => link.sendPhoto(p) }, {
        refused: (problem) => {
          this.showToast(problem);
          this.audio.play('error');
        },
        replaced: (world) => this.replaceWorld(world),
        standIn: (who, on) => who !== seat && this.showToast(on ? 'Der Computer spielt für deinen Mitspieler weiter, bis er zurückkommt.' : 'Dein Mitspieler ist zurück und spielt wieder selbst.', true, 5),
      });
      this.session.lock = lock;
      this.menu.setOnline(true);
      this.waitingSince = 0;
      this.cushion = NET.buffer;
      const { look } = this.view.stage;
      [look.x, look.z] = openingView(w, me);
      this.play();
      this.showToast(rules.form === 'gegen' ? `Dein Gegner: ${COUNTRIES[players[seat ? 0 : 1]!.country].name}` : `Ihr kämpft zusammen: ${COUNTRIES[players[seat ? 0 : 1]!.country].name} an deiner Seite`, true);
      // Ab jetzt schickt der Server die Partie, auch wenn sie längst läuft
      lock.arrive();
    }, me, { sides, generals });
  }

  private netMessage(m: { t: string }): void {
    if (m.t === 'zuege' || m.t === 'foto') this.session.lock?.receive(m as FromServer);
  }

  /** Anderer Stand nach dem Aufholen oder Angleichen: Die Ansicht zeigt ab jetzt die neue Welt, die Kamera bleibt. */
  private replaceWorld(w: World): void {
    const chosen = new Set([...this.session.selection].map((e) => e.id));
    this.session.setWorld(w);
    this.view.reset();
    for (const e of [...w.units, ...w.buildings]) if (chosen.has(e.id)) this.session.selection.add(e);
  }

  /** Die Partie gibt es auf dem Server nicht mehr, oder jemand anderes sitzt auf dem Platz. Auf diesem Gerät geht sie gegen den Computer weiter. */
  private netOver(text: string): void {
    const { lock, world } = this.session;
    this.link = null;
    if (!lock) {
      if (this.session.mode !== 'play') this.cancelLoading();
      return;
    }
    lock.stop();
    this.session.lock = null;
    this.menu.setOnline(false);
    const other = world.humans.find((t) => t !== lock.me);
    if (other !== undefined) world.ai[other] ??= createAi(world.difficulty);
    this.showToast(`${text} Du spielst gegen den Computer weiter.`, false, 6);
  }

  /** Mehrspieler verlassen. Bis die Partie entschieden ist, kann man zurück, so lange spielt der Computer. */
  private endNet(): void {
    if (!this.session.lock && !this.link) return;
    const over = this.session.world.result !== 0;
    this.link?.send({ t: over ? 'fertig' : 'ende' });
    if (over) forgetMatch();
    this.session.lock?.stop();
    this.session.lock = this.link = null;
    this.online?.leave();
    this.menu.setOnline(false);
    playAs(0);
  }

  /** So viele Züge bleiben als Vorrat liegen. Hakt die Leitung, werden es mehr, läuft sie ruhig, wieder weniger. */
  private cushion: number = NET.buffer;

  /** Rechnet, was der Server schon freigegeben hat. Auf den Mitspieler wartet hier niemand. */
  private stepNet(lock: Lockstep, dt: number): void {
    const now = performance.now();
    if (lock.lag > NET.rush) lock.hush();
    if (lock.hurrying) {
      // Schnelldurchlauf: so viel, wie in ein Bild passt
      this.accumulator = 0;
      while (lock.hurrying && lock.ready && performance.now() - now < NET.rushMs) lock.advance();
      if (now > this.waitingSince && lock.lag > NET.rush) {
        this.waitingSince = now + 1000;
        this.showToast(`Hole auf, noch ${Math.ceil(lock.lag * NET.turn * TICK)} Sekunden Spielzeit …`, true);
      }
      return;
    }
    // Ein wenig schneller oder langsamer, bis der Vorrat stimmt. Das merkt man nicht
    this.accumulator += dt * this.session.world.speed * clamp((lock.lag - this.cushion) * 0.04, -0.12, 0.6);
    while (this.accumulator >= TICK) {
      if (!lock.ready) {
        this.accumulator = Math.min(this.accumulator, TICK);
        break;
      }
      this.accumulator -= TICK;
      lock.advance();
      this.waitingSince = 0;
    }
    if (lock.ready) {
      this.cushion = Math.max(NET.buffer, this.cushion - dt * 0.03);
      return;
    }
    if (!this.waitingSince) {
      this.waitingSince = now;
      if (lock.begun) this.cushion = Math.min(NET.mostBuffer, this.cushion + 0.6);
    }
    if (now - this.waitingSince > NET.waitNote * 1000) {
      this.showToast(lock.begun ? 'Dein Internet hakt. Gleich geht es weiter …' : `Mitspieler lädt noch. Spätestens nach ${NET.startWait} Sekunden geht es los.`, true);
      this.waitingSince = now + 2500;
    }
  }

  resume(): void {
    this.audio.unlock();
    if (this.session.mode === 'play' && this.session.paused) {
      this.session.paused = false;
      this.menu.close();
      return;
    }
    const w = restoreGame();
    if (!w) {
      this.menu.open('result', false, 'Spielstand defekt', 'Der gespeicherte Stand lässt sich nicht laden.');
      return;
    }
    void this.whenLoaded(w.countries, w.colors, w.map, () => {
      this.enterWorld(w);
      this.actions.showBase();
      this.play();
    }, HUMAN, { sides: w.sides, generals: w.generals });
  }

  startBenchmark(preset: BenchmarkPreset): void {
    // Eine pausierte Partie bleibt gespeichert und kann danach fortgesetzt werden.
    this.audio.unlock();
    const benchmark = new Benchmark(preset);
    this.enterWorld(benchmark.world);
    this.benchmark = benchmark;
    this.session.sandboxHint = 'Leistungstest läuft. <b>Pause</b> bricht ihn ab.';
    this.applyQuality();
    const { stage } = this.view;
    stage.look.x = BENCHMARK.camera.x * CELL;
    stage.look.z = BENCHMARK.camera.z * CELL;
    this.play();
    stage.distance = BENCHMARK.camera.distance;
    this.perf.setVisible(true);
  }

  /** Genaue Analyse: das Gefecht des Leistungstests, dabei wird reihum ein Teil abgeschaltet. */
  startProbe(): void {
    this.startBenchmark(BENCHMARK.presets.gemischt);
    for (let i = 0; i < PROBE.ahead / TICK; i++) {
      this.benchmark!.beforeStep();
      step(this.session.world);
    }
    this.probe = new Probe();
    this.applyQuality();
    // Die Leistungsanzeige würde mitgemessen
    this.perf.setVisible(false);
    this.view.stage.onGpuTime = () => this.probe!.gpuSink();
    this.showProbe();
  }

  private showProbe(): void {
    this.view.stage.setProbe(this.probe!.phase);
    this.session.sandboxHint = this.probe!.progress;
  }

  private endProbe(): void {
    if (!this.probe) return;
    this.probe = null;
    this.view.stage.onGpuTime = null;
    this.view.stage.setProbe(null);
    this.applyQuality();
  }

  /** Einführung: kleine Übung mit Anleitung. */
  startTraining(): void {
    this.audio.unlock();
    void this.whenLoaded([TRAINING.country, 'syndikat'], DEFAULT_COLORS, TRAINING.map, () => {
      this.enterWorld(createTraining());
      this.actions.showBase();
      this.play();
      this.training = new Training(this.session, () => this.audio.play('done'));
      byId('coachEnd').onclick = () => {
        this.training?.end();
        this.home();
      };
    });
  }

  startShowcase(): void {
    this.audio.unlock();
    const showcase = new Showcase();
    this.enterWorld(showcase.world);
    this.showcase = showcase;
    this.session.sandboxHint = SHOWCASE.hint;
    const { stage } = this.view;
    stage.look.x = SHOWCASE.camera.x * CELL;
    stage.look.z = SHOWCASE.camera.z * CELL;
    this.play();
    stage.distance = SHOWCASE.camera.distance;
  }

  pause(): void {
    if (this.session.mode !== 'play' || this.session.paused || this.session.world.result) return;
    if (this.benchmark) {
      this.showResult('Leistungstest', 'Der Leistungstest wurde abgebrochen.');
      return;
    }
    if (this.showcase) {
      this.showResult('Animationsprobe', 'Beendet. Du kannst sie jederzeit neu starten.');
      return;
    }
    this.session.paused = true;
    this.pointer.reset();
    this.layouts.refresh();
    if (this.session.lock) {
      // Der andere spielt weiter, also läuft auch hier alles weiter
      this.menu.open('pause', true, 'Menü', 'Im Mehrspieler gibt es keine Pause, die Partie läuft weiter.');
      return;
    }
    if (!this.training) storeGame(this.session.world);
    this.menu.showSpeed(this.session.world.speed);
    this.audio.setLoops({});
    this.menu.open('pause', true, 'Pause', this.training ? 'Die Einführung geht danach weiter.' : 'Dein Spielstand ist auf diesem Gerät gespeichert.');
  }

  /** Hauptmenü mit laufendem Gefecht im Hintergrund. */
  private home(): void {
    this.endNet();
    playAs(0);
    this.session.mode = 'menu';
    this.session.paused = false;
    this.audio.enabled = false;
    this.audio.stopMusic();
    this.audio.menuMusic();
    this.toast.hide();
    this.hud.setVisible(false);
    this.perf.setPlaying(false);
    this.enterWorld(createBackdrop());
    this.menu.open('main', restoreGame() !== null);
    this.resize();
  }

  private play(): void {
    this.session.mode = 'play';
    this.session.paused = false;
    this.audio.startMusic(this.session.world.countries[HUMAN]);
    this.audio.enabled = true;
    this.menu.close();
    this.hud.reset();
    this.hud.setVisible(true);
    this.perf.setPlaying(true);
    this.resize();
    const { stage } = this.view;
    stage.distance = stage.width < stage.height ? 58 : 50;
    this.hud.showTab('b');
  }

  /** Schlussszene: wohin die Kamera gleitet, wie lange sie läuft und was noch kommt. */
  private ending: { x: number; z: number; won: boolean; age: number; next: number; flown: boolean; /** undefined = kommt noch, null = dafür ist kein Platz. */ parade?: { show: Parade; session: Session; since: number } | null } | null = null;

  /** Gewonnen: zu den eigenen Truppen. Verloren: zurück zur brennenden Basis. */
  private beginEnding(): void {
    const w = this.session.world;
    const won = wonBy(w, HUMAN);
    const own = w.units.filter((u) => u.team === HUMAN && !u.dead && !u.flight && u.def.weapon);
    const [hx, hz] = [w.homes[HUMAN][0] * CELL, w.homes[HUMAN][1] * CELL];
    // Der dichteste Haufen, nicht die Mitte zwischen zwei weit entfernten Gruppen
    const near = (u: { x: number; z: number }): number => own.filter((o) => Math.hypot(o.x - u.x, o.z - u.z) < 22).length;
    const heart = won ? own.reduce<Unit | null>((best, u) => (!best || near(u) > near(best) ? u : best), null) : null;
    this.ending = { x: heart?.x ?? hx, z: heart?.z ?? hz, won, age: 0, next: 0.8, flown: false };
    this.endIn = ENDING.seconds;
    if (this.session.lock) {
      this.link?.send({ t: 'fertig' });
      forgetMatch();
    }
    // Die Bewohner sind auf Karten ohne Stadt noch nicht geladen
    if (won) void loadFolk(this.models).catch(() => undefined);
    this.session.selection.clear();
    this.actions.cancel();
    this.toast.hide();
    // Ohne Leiste gehört das ganze Bild der Szene
    this.hud.setVisible(false);
    showEnding(won, w.countries[HUMAN], won ? 'Die Schlacht ist gewonnen' : 'Die Basis ist gefallen', () => (this.endIn = Math.min(this.endIn, 0)));
    this.resize();
  }

  /** Schnitt vom Schlachtfeld zur Siegesparade. */
  private beginParade(e: NonNullable<Game['ending']>): void {
    const { stage } = this.view;
    const w = this.session.world;
    const route = planRoute(w, e, stage.height > stage.width);
    e.parade = null;
    if (!route) return;
    const country = w.countries[HUMAN];
    const show = this.view.startParade(w, route, country);
    // Gezeichnet wird eine eigene kleine Welt, die echte bleibt, wie sie ist. Auch im Mehrspieler gefahrlos
    e.parade = { show, session: Object.assign(Object.create(this.session) as Session, { world: show.world }), since: 0 };
    [stage.look.x, stage.look.z, stage.distance] = [route.x - route.dx * PARADE.camera.upstream, route.z - route.dz * PARADE.camera.upstream, PARADE.camera.from];
    stage.shake = 0;
    this.endIn = PARADE.seconds;
    showParade(country);
    this.audio.startMusic(country);
    this.audio.play('cheer');
    this.audio.announce('sieg');
  }

  private playEnding(e: NonNullable<Game['ending']>, dt: number): void {
    const { stage } = this.view;
    if (e.won && e.parade === undefined && e.age > PARADE.after) this.beginParade(e);
    if (e.parade) {
      const p = e.parade;
      p.since += dt;
      p.show.move(dt);
      const C = PARADE.camera;
      stage.distance = C.from + (C.to - C.from) * Math.min(1, p.since / PARADE.seconds);
      // Hochkant braucht es mehr Abstand, sonst fehlen die Zuschauer am Rand
      if (stage.height > stage.width) stage.distance *= C.tall;
      if (p.since > e.next) {
        e.next = p.since + 1.1 + Math.random();
        this.view.salute(stage.look.x, stage.look.z - 10);
      }
      return;
    }
    const share = 1 - Math.exp(-dt * ENDING.glide);
    stage.look.x += (e.x - stage.look.x) * share;
    stage.look.z += (e.z - stage.look.z) * share;
    stage.distance += (ENDING.close - stage.distance) * share;
    e.age += dt;
    if (e.age > e.next) {
      e.next = e.age + ENDING.every * (0.6 + Math.random() * 0.8);
      if (e.won) this.view.salute(e.x, e.z);
      else this.view.doom(e.x, e.z);
    }
    // Der Sieger schickt eine Staffel im Tiefflug darüber. Im Mehrspieler nicht, dort rechnen beide Geräte dieselbe Welt
    if (e.won && e.parade === undefined) return;
    if (e.flown || e.age < ENDING.flyby || this.session.lock) return;
    e.flown = true;
    const w = this.session.world;
    const team = e.won ? HUMAN : w.teams.find((t) => !allied(w, t, HUMAN));
    const field = w.buildings[0];
    if (team === undefined || !field) return;
    // Sie fliegen zum nächsten Kartenrand hinaus, kommen also von der anderen Seite
    const [dx, dz] = ([[-1, 0, e.x], [1, 0, WORLD - e.x], [0, 1, WORLD - e.z], [0, -1, e.z]] as const).reduce((a, b) => (b[2] < a[2] ? b : a));
    for (let i = 0; i < ENDING.jets; i++) {
      const [row, side] = [Math.ceil(i / 2), i % 2 ? 1 : -1];
      const jet = spawnUnit(w, 'sperber', team, e.x - dx * (58 + row * 5) + dz * side * row * 5, e.z - dz * (58 + row * 5) + dx * side * row * 5, { heading: Math.atan2(dx, dz), flight: parkedFlight(field, 0, 6) });
      Object.assign(jet.flight!, { phase: 'fly', base: 0, alt: 13, prevAlt: 13 });
      jet.stray = 'weg';
      jet.speed = jet.def.speed;
    }
  }

  /** Der Sieg ist schon angesagt. */
  private paraded = false;

  private finish(): void {
    this.paraded = Boolean(this.ending?.parade);
    this.view.endParade();
    this.ending = null;
    hideEnding();
    if (this.training) {
      this.training.end();
      this.training = null;
      this.menu.offerNext(null);
      this.menu.learned();
      this.showResult(TRAINING.name, TRAINING.praise);
      return;
    }
    if (!this.session.lock) deleteSavedGame();
    const w = this.session.world;
    const won = wonBy(w, HUMAN);
    const minutes = Math.floor(w.time / 60);
    const seconds = String(Math.floor(w.time % 60)).padStart(2, '0');
    const outcome = won ? w.teams.length > 2 ? 'Alle Gegner sind besiegt.' : 'Der Gegner ist besiegt.' : w.teams.length > 2 && w.teams.some((t) => t !== HUMAN && allied(w, t, HUMAN)) ? 'Euer Bündnis ist gefallen.' : 'Deine Basis ist gefallen.';
    const orders = earn(w.time / 60, won, w.mission !== null);
    this.replay.load({ map: w.map, colors: w.colors, names: w.teams.map((t) => `${t === HUMAN ? 'Du' : allied(w, t, HUMAN) ? 'Verbündeter' : 'Gegner'}, ${COUNTRIES[w.countries[t]].name}`), end: w.time });
    this.offerNext(w);
    const story = w.mission && won ? missionOf(w.mission).outcome : outcome;
    this.showResult(
      won ? 'Sieg' : 'Niederlage',
      `${story} Spielzeit ${minutes}:${seconds}, ${w.kills[HUMAN]} Abschüsse, ${w.losses[HUMAN]} Verluste.${orders ? ` Dafür gibt es ${orders} Orden.` : ''}`,
    );
  }

  /** Fortschritt merken und den passenden nächsten Schritt anbieten. */
  private offerNext(w: World): void {
    const won = w.result > 0;
    if (w.mission) {
      const { campaign, index } = w.mission;
      if (won) missionWon(campaign, index);
      const next = won ? index + 1 : index;
      if (next < CAMPAIGNS[campaign]!.missions.length) this.menu.offerNext(won ? 'Nächste Mission' : 'Mission wiederholen', () => this.startMission(campaign, next));
      else this.menu.offerNext(null);
      return;
    }
    const l = ladder();
    if (w.challenge === null || !l) {
      this.menu.offerNext(null);
      return;
    }
    if (won) l.step = w.challenge + 1;
    const finished = l.step >= l.foes.length;
    saveLadder(finished ? null : l);
    if (finished) {
      this.showToast('Alle Generäle besiegt!', true);
      this.menu.offerNext(null);
    } else this.menu.offerNext(won ? 'Nächster Gegner' : 'Noch einmal versuchen', () => this.startChallenge(l));
  }

  private showResult(title: string, text: string): void {
    this.endProbe();
    this.session.mode = 'end';
    if (this.session.world.result && !this.paraded) this.audio.announce(wonBy(this.session.world, HUMAN) ? 'sieg' : 'niederlage');
    this.session.world.revealAll = true;
    this.session.selection.clear();
    this.audio.enabled = false;
    this.audio.stopMusic();
    this.toast.hide();
    this.pointer.reset();
    this.hud.setVisible(false);
    this.perf.setPlaying(false);
    byId('reOpen').hidden = !this.session.world.result || !this.replay.worthIt;
    this.menu.open('result', restoreGame() !== null, title, text);
    this.endProbe();
    this.benchmark = null;
    this.showcase = null;
    this.training?.end();
    this.training = null;
    this.session.sandboxHint = '';
    this.applyQuality();
    this.resize();
  }

  private enterWorld(w: World): void {
    // Allein sitzt man immer auf Seite 0, auch wenn in der Sandbox zuletzt der Gegner gesteuert wurde
    if (!this.link) playAs(0);
    this.armyCall.hide();
    useMap(w.map);
    if (this.view.setMap()) this.minimap.repaint();
    this.view.setDaytime(w.daytime);
    this.benchmark = null;
    this.showcase = null;
    this.session.sandboxHint = '';
    this.session.setWorld(w);
    this.lastAlarm = -99;
    setTeamColors(w.colors);
    w.emit = (e) => this.handle(e);
    this.paraded = false;
    this.view.reset();
    this.tape.reset();
    this.ending = null;
    hideEnding();
    this.actions.reset();
    this.pointer.reset();
    this.stats.reset();
    this.accumulator = 0;
    this.saveIn = SAVE_INTERVAL;
    this.endIn = END_DELAY;
    this.applyQuality();
    this.applyStyle();
    this.view.prepare(this.session);
  }

  /** Lackierung, Raketenspur und Fallschirm aus der Ausrüstungskammer anziehen. */
  private applyStyle(): void {
    const canopy = worn('schirm');
    this.view.setStyle(FINISHES.indexOf(worn('lack') as (typeof FINISHES)[number]), SHOP[worn('spur')]!.look[0], canopy === 'schirm-team' ? null : SHOP[canopy]!.look[0]);
  }

  private toggleFullscreen(): void {
    const change = document.fullscreenElement
      ? document.exitFullscreen()
      : (document.documentElement.requestFullscreen?.() ?? Promise.reject(new Error('nicht unterstützt')));
    change.catch(() => this.showToast('Vollbild geht hier nicht', true));
  }

  /* ---------- Grafik ---------- */

  private setQuality(setting: QualitySetting): void {
    this.quality = setting;
    saveText(QUALITY_KEY, setting);
    this.menu.showQuality(setting);
    this.applyQuality();
  }

  /** Feste Stufe, oder null bei automatischer Wahl. Der Leistungstest misst immer eine feste Stufe. */
  private get fixedLevel(): QualityLevel | null {
    if (this.probe) return 'mittel';
    if (this.quality !== 'auto') return this.quality;
    return this.benchmark ? 'mittel' : null;
  }

  private applyQuality(): void {
    const { level, scale } = this.fixedLevel ? { level: this.fixedLevel, scale: 1 } : this.auto.current;
    this.view.stage.setQuality(level, scale);
  }

  private get qualityLabel(): string {
    if (this.fixedLevel) return QUALITY[this.fixedLevel].name;
    const { level, scale } = this.auto.current;
    return `${QUALITY[level].name}${scale < 1 ? ` ${scale * 100} %` : ''} (automatisch)`;
  }

  private resize(): void {
    const e = byId('view');
    this.view.resize(e.clientWidth, e.clientHeight);
  }

  /** Abschuss: Große Kaliber klingen tiefer und schwerer, Schiffsgeschütze haben ihren eigenen Donner. */
  private hearShot(e: Extract<GameEvent, { type: 'shot' }>): void {
    if (e.weapon === 'bomb') return;
    const { def } = e.shooter;
    const weapon = (e.mount !== undefined && 'mounts' in def ? def.mounts?.[e.mount]?.weapon : undefined) ?? def.weapon;
    const damage = weapon?.damage ?? 0;
    const usual = CALIBRE.reference[e.weapon];
    const size = usual && damage ? Math.min(CALIBRE.most, Math.max(CALIBRE.least, Math.sqrt(damage / usual))) : 1;
    if (e.shooter.kind === 'unit' && e.shooter.def.armor === 'ship' && (e.weapon === 'cannon' || e.weapon === 'artillery')) this.audio.play('naval', e, size);
    else this.audio.play(e.weapon === 'cannon' && damage >= CALIBRE.heavyFrom ? 'cannonHeavy' : e.weapon, e, size);
  }

  /** Granate trifft Panzerstahl: heller Schlag über der Explosion. */
  private hearHit(e: Extract<GameEvent, { type: 'impact' }>): void {
    if (e.weapon !== 'cannon' && e.weapon !== 'tower' && e.weapon !== 'railgun' && e.weapon !== 'gatling') return;
    if (e.weapon === 'gatling' && Math.random() > 0.15) return;
    const w = this.session.world;
    if (w.units.some((u) => !u.dead && (u.def.armor === 'vehicle' || u.def.armor === 'ship') && Math.hypot(u.x - e.x, u.z - e.z) < u.radius + 1.2 && isSeen(w, u))) this.audio.play('clang', e, e.weapon === 'gatling' ? 0.4 : 1);
  }

  /** Explosion: klein, normal oder gewaltig, über Wasser mit Fontäne. */
  private hearBlast(x: number, z: number, size: number, small: boolean): void {
    const at = { x, z };
    this.audio.play(small ? 'pop' : size > 1.9 ? 'bigboom' : 'boom', at, small ? size : Math.max(0.6, size));
    if (hasSea && SEA_CELLS[cellAt(x, z)]) this.audio.play('splash', at, size);
  }

  /* ---------- Ein Bild ---------- */

  private frame(t: number): void {
    const elapsed = (t - this.lastTime) / 1000 || 0.016;
    this.lastTime = t;
    const dt = Math.min(elapsed, MAX_FRAME);
    if (this.session.playing || (this.session.lock && this.session.mode === 'play')) this.playFrame(elapsed, dt);
    else if (this.session.mode === 'play') this.view.draw(this.session, 0, 1);
    else this.backdropFrame(t, dt);
  }

  /** Wie heftig der Spieler gerade kämpft, 0 bis 1. Danach richtet sich die Musik. */
  private battleHeat(): number {
    const w = this.session.world;
    let n = 0;
    for (const u of w.units) if (u.team === HUMAN && (w.time - u.lastHit < 6 || u.target)) n++;
    if (w.time - this.lastAlarm < 8) n += 6;
    return Math.min(1, n / 14);
  }

  private readonly cried = new WeakSet<Unit>();
  private nextCry = 0;
  /** Schwer beschädigte eigene Truppen im Bild melden sich über Funk, jede nur einmal. */
  private hearDistress(): void {
    const w = this.session.world;
    if (w.time < this.nextCry) return;
    const hurt = w.units.find((u) => u.team === HUMAN && !u.dead && u.hp < u.maxHp * DISTRESS.below && w.time - u.lastHit < 2 && !u.def.oneWay && !u.def.crew && !this.cried.has(u) && isVisibleAt(w, u.x, u.z));
    if (!hurt) return;
    this.cried.add(hurt);
    this.nextCry = w.time + DISTRESS.every;
    this.audio.answer([hurt], 'treffer');
  }

  /** Nieten und Hämmern auf Baustellen in der Nähe. */
  private hearBuilders(): void {
    const w = this.session.world;
    const site = w.buildings.find((b) => !b.done && !b.dead && b.progress > 0 && isVisibleAt(w, b.x, b.z) && Math.random() < 0.12);
    if (site) this.audio.play('build', site);
  }

  private playFrame(elapsed: number, dt: number): void {
    this.stats.add(elapsed);
    if (!this.fixedLevel && this.auto.frame(elapsed)) this.applyQuality();
    this.scroll(dt);

    const started = performance.now();
    this.accumulator += dt * this.session.world.speed;
    if (this.session.lock) this.stepNet(this.session.lock, dt);
    while (!this.session.lock && this.accumulator >= TICK) {
      this.accumulator -= TICK;
      // Während der Parade ruht das Schlachtfeld
      if (this.probe?.phase.frozen || this.ending?.parade) continue;
      this.benchmark?.beforeStep();
      this.showcase?.beforeStep();
      step(this.session.world);
    }
    const simulated = performance.now();
    this.scoutReport();
    this.training?.update(this.view.stage.look, this.view.stage.distance, dt);

    this.uiIn -= dt;
    if (this.uiIn <= 0) {
      this.uiIn = UI_INTERVAL;
      this.hud.update();
      this.minimap.draw();
      this.heat = this.battleHeat();
      const { look, distance } = this.view.stage;
      this.audio.setLoops(this.ending?.parade ? { 'l-panzer': 0.75, 'l-duese': 0.25 } : ambience(this.session.world, { ...look, range: distance * 1.1 + 20 }, this.heat));
      this.hearBuilders();
      this.hearDistress();
      if (this.perf.visible) this.updatePerfPanel();
    }
    this.audio.updateMusic(this.heat, dt);
    // Bewegungen und Effekte laufen im selben Tempo wie die Simulation.
    if (!this.probe?.phase.blank) this.view.draw(this.ending?.parade?.session ?? this.session, dt * this.session.world.speed, this.accumulator / TICK);
    if (this.probe) {
      const now = this.probe.frame(elapsed, simulated - started, performance.now() - simulated);
      if (now === 'wechsel') this.showProbe();
      if (now === 'fertig') {
        const { rows } = this.probe;
        this.endProbe();
        const { width, height } = this.view.stage.renderer.domElement;
        this.showResult('Analyse', describeProbe(rows, `${this.gpu}, ${width} × ${height}, Stufe Mittel`));
      }
      return;
    }
    this.simMs += (simulated - started - this.simMs) * 0.05;
    this.drawMs += (performance.now() - simulated - this.drawMs) * 0.05;

    if (this.benchmark?.frame(elapsed)) {
      const { width, height } = this.view.stage.renderer.domElement;
      this.showResult(
        'Leistungstest',
        describeResult(this.benchmark.result, `Stufe ${this.qualityLabel}, ${width} × ${height} Bildpunkte\n${this.gpu}`),
      );
      return;
    }
    this.tape.track(this.session.world);
    if (this.session.world.result) {
      if (!this.ending && !this.training) this.beginEnding();
      this.endIn -= dt;
      if (this.ending) this.playEnding(this.ending, dt);
      if (this.endIn <= 0) this.finish();
      return;
    }
    this.saveIn -= dt;
    if (this.saveIn <= 0) {
      this.saveIn = SAVE_INTERVAL;
      if (!this.session.sandboxHint && !this.training && !this.session.lock && this.session.world.humans.length < 2) storeGame(this.session.world);
    }
  }

  /** Langsame Kamerafahrt über das Gefecht hinter Hauptmenü und Ergebnis. */
  private backdropFrame(t: number, dt: number): void {
    const { stage } = this.view;
    if (this.session.mode === 'menu') {
      this.accumulator += dt;
      while (this.accumulator >= TICK) {
        this.accumulator -= TICK;
        directBackdrop(this.session.world);
        step(this.session.world);
      }
    }
    const [x, z] = this.session.world.homes[HUMAN];
    stage.look.x = (x + 9 + Math.sin(t * 0.00006) * 7) * CELL;
    stage.look.z = (z - 2 + Math.cos(t * 0.00005) * 4) * CELL;
    stage.distance = stage.width < stage.height ? 66 : 54;
    this.view.draw(this.session, dt, this.session.mode === 'menu' ? this.accumulator / TICK : 1);
  }

  private scroll(dt: number): void {
    const { stage } = this.view;
    const [kx, kz] = this.keyboard.scroll();
    const [mx, mz] = this.pointer.edgeScroll();
    const speed = stage.distance * 0.9 * dt;
    stage.look.x += Math.sign(kx + mx) * speed;
    stage.look.z += Math.sign(kz + mz) * speed;
    this.actions.stepCamera(dt);
    this.updateCursor(dt, mx, mz);
  }

  /** Mauszeiger passend zu dem, was ein Klick bewirken würde. */
  private updateCursor(dt: number, edgeX: number, edgeZ: number): void {
    this.cursorIn -= dt;
    if (this.cursorIn > 0) return;
    this.cursorIn = CURSOR_INTERVAL;
    const { pointer } = this.session;
    if (!pointer) this.session.hovered = null;
    setCursor(edgeCursor(edgeX, edgeZ) ?? (pointer && this.session.playing ? this.actions.hover(pointer.x, pointer.y) : 'normal'));
  }

  private updatePerfPanel(): void {
    const { renderer } = this.view.stage;
    this.perf.update({
      fps: this.stats.fps,
      low: this.stats.low,
      units: this.session.world.units.length,
      simMs: this.simMs,
      drawMs: this.drawMs,
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      width: renderer.domElement.width,
      height: renderer.domElement.height,
      quality: this.qualityLabel,
      gpu: this.gpu,
    });
  }

  private readonly armyCall = new ArmyCall();
  private showToast(text: string, info = false, seconds = 0): void {
    if (this.session.mode === 'play') this.toast.show(text, info, seconds);
  }

  /* ---------- Meldungen der Simulation ---------- */

  private handle(e: GameEvent): void {
    this.view.handle(this.session, e);
    const w = this.session.world;
    switch (e.type) {
      case 'shot':
        if (e.weapon === 'bomb' || !isVisibleAt(w, e.shooter.x, e.shooter.z)) break;
        // Schiffsgeschütze sind eine Nummer größer.
        this.hearShot(e);
        if ((e.weapon === 'mg' || e.weapon === 'gatling') && Math.random() < 0.1) this.audio.play('ricochet', e.target);
        break;
      case 'impact':
        this.hearHit(e);
        break;
      case 'income':
        if (e.building.team === HUMAN && e.amount >= 1) this.session.notes.push({ x: e.building.x, y: e.building.y + e.building.def.height, z: e.building.z, text: `+${Math.round(e.amount)}`, color: '#ffd35a', age: 0, calm: true });
        break;
      case 'captive': {
        const who = { pilot: 'Pilot', besatzung: 'Panzerfahrer', verwundet: 'Verletzter' }[e.kind];
        const note = (text: string, color: string): void => void this.session.notes.push({ x: e.x, y: heightAt(e.x, e.z) + 2, z: e.z, text, color, age: 0, calm: true });
        if (e.what === 'ausbruch') {
          if (e.team === HUMAN) this.alarm({ x: e.x, z: e.z }, `Ausbruch! ${e.amount} Gefangene sind frei`);
          else if (e.amount) this.showToast('Das feindliche Gefängnis ist gefallen, eure Leute sind frei!', true);
          break;
        }
        if (e.team !== HUMAN) break;
        if (e.what === 'wartet') {
          if (w.time - this.pilotTold > 25) {
            this.pilotTold = w.time;
            this.session.ping = { x: e.x, z: e.z, time: w.time };
            this.showToast('Dein Pilot ist abgesprungen! Ein Transporthubschrauber kann ihn holen', true, 5);
          }
        } else if (e.what === 'geborgen') note('GEBORGEN', '#7fd0ff');
        else if (e.what === 'versorgt') note('VERBUNDEN', '#8df0bd');
        else if (e.what === 'eingeladen') note('AN BORD', '#8df0bd');
        else if (e.what === 'geheilt') note('GEHEILT', '#8df0bd');
        else if (e.what === 'eingestiegen') {
          this.showToast('Geretteter Pilot übernimmt ein Flugzeug: +1 Rang', true);
          this.audio.play('rank');
        } else if (e.what === 'verhaftet') note('FESTGENOMMEN', '#ffd35a');
        else if (e.what === 'eingeliefert') {
          note(`+${e.amount}`, '#ffd35a');
          this.showToast(`${who} eingeliefert: +${e.amount}`, true);
          this.audio.play('ready');
        } else if (e.what === 'ausgetauscht') this.showToast(`${who} gegen Geld ausgetauscht: +${e.amount}`, true);
        else if (e.what === 'gerettet') this.showToast(e.amount ? `Eigener ${who} gerettet: +${e.amount}` : 'Verletzter gerettet, er kämpft weiter', true);
        else this.showToast(`${who} gestellt. Bau ein Gefängnis, dann bringt er Geld`);
        break;
      }
      case 'critical':
        if (!isVisibleAt(w, e.x, e.z)) break;
        this.session.notes.push({ x: e.x, y: e.y, z: e.z, text: e.fatal ? 'VOLLTREFFER!' : 'KRITISCH!', color: allied(w, e.team, HUMAN) ? '#ff7a5c' : '#ffd35a', age: 0 });
        this.audio.play('boom', e, 1.1);
        break;
      case 'killed':
        this.tape.fell(e.entity, w.time);
        if (e.entity.kind === 'unit' && e.entity.def.squadron && e.entity.team === HUMAN) this.showToast('Träger gesunken! Seine fliegenden Jets verschießen noch alles, was sie haben');
        this.session.selection.delete(e.entity);
        if (e.entity.kind === 'unit' && e.entity.sortie) this.showToast(e.entity.team === HUMAN ? 'Eines deiner Einsatzflugzeuge wurde abgeschossen' : 'Feindliches Einsatzflugzeug abgeschossen!', e.entity.team !== HUMAN);
        break;
      case 'placed':
        if (e.building.team === HUMAN) this.audio.play('place', e.building);
        break;
      case 'built':
        if (e.building.type === 'waffe' && e.building.team !== HUMAN) this.alarm(e.building, 'Der Gegner hat eine Waffenzentrale!');
        if (e.building.team !== HUMAN || this.showcase) break;
        // Bei einer Mauer erst melden, wenn das letzte Stück steht
        if (isWall(e.building) && w.buildings.some((b) => b.team === HUMAN && isWall(b) && !b.done)) break;
        this.showToast(`${e.building.def.name} fertig`, true);
        this.audio.play('done');
        this.audio.announce('gebaut');
        break;
      case 'trained':
        if (e.unit.team === HUMAN) {
          this.audio.play('ready');
          this.audio.announce('einheit');
        }
        break;
      case 'squadReady':
        if (e.team === HUMAN) this.actions.groupSquad(e.squad);
        break;
      case 'promoted':
        if (e.unit.team === HUMAN) this.audio.play('rank', e.unit);
        break;
      case 'underAttack':
        if (this.session.sandboxHint) break;
        this.alarm(
          e.target, e.target.kind === 'building' ? 'Basis wird angegriffen!' : `${e.target.def.name} wird angegriffen!`,
          e.target.kind === 'building' && w.buildings.some((b) => b.team === HUMAN && b.def.warns && b.done) ? 'basisalarm' : 'alarm',
          e.target.kind === 'building' ? 'angriff' : 'truppen',
        );
        break;
      case 'airstrike':
        this.audio.play('jet', e);
        this.session.warnings.push({ x: e.x, z: e.z, radius: powerRadius(e.power, 1), from: w.time, until: w.time + e.seconds });
        if (e.team === HUMAN) this.showToast(`${POWERS[e.power].name} im Anflug, in ${Math.ceil(e.seconds)} Sekunden am Ziel`, true);
        else if (!allied(w, e.team, HUMAN)) this.alarm(e, `Feindliche Flugzeuge: ${POWERS[e.power].name}!`);
        break;
      case 'emp':
        this.audio.play('emp', e);
        if (e.team !== HUMAN) this.alarm(e, 'Feindlicher Störimpuls!');
        break;
      case 'generalRank':
        if (e.team !== HUMAN) break;
        this.showToast(`Generalsrang ${e.rank}! ${CAREER.points[e.rank - 1]} neue Punkte im Reiter „General“`, true);
        this.audio.announce('rang');
        this.audio.play('rank');
        break;
      case 'superReady':
        if (e.team === HUMAN) {
          this.showToast('Superwaffe bereit!', true);
          this.audio.announce('super');
        }
        else this.showToast('Die feindliche Superwaffe ist bereit!');
        this.audio.play(e.team === HUMAN ? 'done' : 'alarm');
        break;
      case 'army': {
        const friend = allied(w, e.team, HUMAN);
        if (e.team === HUMAN) break;
        const fleet = e.what === 'flotte';
        this.armyCall.show(`${friend ? `${fleet ? 'Trägerverband' : 'Armee'} deines Verbündeten` : fleet ? 'Feindlicher Trägerverband' : 'Feindliche Armee'}: ${e.count} ${fleet ? 'Schiffe' : 'Kämpfer'}`, friend, () => this.actions.visit(e.x, e.z));
        if (!friend) {
          this.session.ping = { x: e.x, z: e.z, time: w.time };
          this.audio.play('alarm');
        }
        break;
      }
      case 'reserve':
        this.armyCall.show(`${e.team === HUMAN ? 'Deine Verstärkung ist da' : 'Der Gegner bekommt Verstärkung'}: ${e.count} ${landConnected ? 'Kämpfer' : 'Schiffe'}`, e.team === HUMAN, () => this.actions.visit(e.x, e.z));
        if (e.team === HUMAN) for (const squad of new Set(w.units.slice(-e.count).map((u) => u.squad).filter(Boolean))) this.actions.groupSquad(squad);
        break;
      case 'salvoWarning': {
        // Gezeigt wird, was eigene Leute betrifft oder gerade im Blick ist
        const near = (o: { x: number; z: number; team: Team }): boolean => allied(w, o.team, HUMAN) && Math.hypot(o.x - e.x, o.z - e.z) < e.radius + 8;
        const ours = !allied(w, e.team, HUMAN) && (w.units.some((u) => !u.dead && near(u)) || w.buildings.some(near));
        if (ours || isVisibleAt(w, e.x, e.z)) this.session.warnings.push({ x: e.x, z: e.z, radius: e.radius, from: w.time, until: w.time + e.seconds });
        break;
      }
      case 'truce':
        if (e.left) this.showToast(`Noch ${e.left} Sekunden Frieden`, true, 5);
        else {
          this.showToast('Die Friedenszeit ist vorbei!');
          this.audio.play('alarm');
        }
        break;
      case 'missileLaunch':
        if (isVisibleAt(w, e.x, e.z)) this.audio.play('missileStart', e);
        this.session.warnings.push({ ...e.to, radius: RAMP.splash, from: w.time, until: w.time + e.seconds });
        if (!allied(w, e.team, HUMAN)) this.alarm(e.to, 'Raketenalarm! Feindliche Rakete im Anflug');
        break;
      case 'missileReady':
        if (e.team === HUMAN && e.stock === 1) this.showToast('Startrampe: Rakete bereit', true);
        break;
      case 'skyFire':
        if (isVisibleAt(w, e.x, e.z)) this.audio.play('gatling', e);
        break;
      case 'interceptorLaunch':
        this.audio.play('interceptor', e);
        break;
      case 'superLaunch':
        this.audio.play('launch');
        if (e.team === HUMAN) this.showToast(`${SUPERWEAPONS[e.kind].name} ausgelöst`, true);
        else {
          this.alarm(e, `${SUPERWEAPONS[e.kind].name}! Bring deine Truppen weg!`);
          this.audio.announce('superfeind');
        }
        break;
      case 'goal':
        this.showToast(e.left ? `Ziel erreicht: ${e.text}` : 'Alle Ziele erreicht!', true);
        this.audio.play('rank');
        break;
      case 'story':
        this.showToast(e.text, true, 6);
        this.audio.play('ready');
        break;
      case 'deckFire':
        if (e.ship.team === HUMAN) {
          if (e.burns) this.alarm(e.ship, 'Dein Träger brennt! Starts dauern jetzt länger. Zieh ihn zurück oder repariere ihn am Hafen');
          else this.showToast('Das Feuer auf deinem Träger ist gelöscht', true);
        }
        break;
      case 'captured':
        if (e.team === HUMAN) {
          this.showToast(`${e.building.def.name} eingenommen!`, true);
          this.audio.play('rank');
        } else this.alarm(e.building, `${e.building.def.name} wurde eingenommen!`);
        this.session.selection.delete(e.building);
        break;
      case 'researched':
        if (e.team !== HUMAN) break;
        this.showToast(`${UPGRADES[e.upgrade].name} erforscht: ${UPGRADES[e.upgrade].text}`, true);
        this.audio.announce('forschung');
        this.audio.play('done');
        break;
      case 'storm':
        if (isVisibleAt(w, e.house.x, e.house.z)) this.audio.play(e.what === 'tuer' ? 'clang' : 'gatling', e.house);
        if (e.what === 'frei' && (e.unit.team === HUMAN || e.house.team === HUMAN)) this.session.notes.push({ x: e.house.x, y: e.house.y + 4, z: e.house.z, text: 'GESTÜRMT', color: e.unit.team === HUMAN ? '#8df0bd' : '#ff7a5c', age: 0, calm: true });
        break;
      case 'garrison':
        // Am Flugzeug nicht bei jedem Einzelnen, erst wenn es voll ist
        if (e.team === HUMAN && !(e.shelter.kind === 'unit' && e.shelter.def.hauler && e.inside && loadOf(e.shelter) < capacityOf(e.shelter))) this.audio.play(e.inside ? 'ready' : 'order');
        break;
      case 'flare':
        if (isVisibleAt(w, e.unit.x, e.unit.z)) this.audio.play('pop', e.unit);
        break;
      case 'bombHit':
        if (e.kind === 'einschlag' || e.kind === 'hyper') this.audio.play('mega', e);
        if (e.kind === 'atom' || e.kind === 'taktik') this.audio.play('nuke');
        if (e.kind === 'strahl' || e.kind === 'orbital') this.audio.play('beam', e);
        break;
      case 'barrage':
        // Beide Seiten sehen, wo es gleich einschlägt
        if (e.team === HUMAN || isVisibleAt(w, e.x, e.z)) this.session.warnings.push({ x: e.x, z: e.z, radius: e.radius, from: w.time, until: w.time + e.seconds });
        if (!allied(w, e.team, HUMAN)) this.alarm(e, `${POWERS[e.power].name}! Bring deine Truppen weg!`);
        break;
      case 'airAlert':
        if (allied(w, e.team, HUMAN)) this.alarm(e, e.count > 1 ? `Luftalarm! ${e.count} feindliche Flugzeuge im Anflug` : 'Luftalarm! Feindliches Flugzeug im Anflug', null, 'luft');
        break;
      case 'event':
        this.showToast(`${e.name}! ${e.text}`, true, 7);
        if (e.at) this.session.ping = { ...e.at, time: w.time };
        this.audio.play(e.kind === 'kopfgeld' || e.kind === 'boom' ? 'rank' : 'done');
        break;
      case 'crateTaken':
        if (e.team === HUMAN) {
          this.showToast(e.content === 'vorrat' ? `Kiste gesichert: +${e.amount} Vorräte` : `${e.amount} Panzer übernommen!`, true);
          this.audio.play('rank');
        } else if (!allied(w, e.team, HUMAN)) this.showToast('Der Gegner hat eine Kiste erreicht', true);
        break;
      case 'ferry':
        if (e.ship.team === HUMAN) this.showToast(`Ersatzstaffel im Anflug: ${e.count} Jets für deinen Träger`, true);
        break;
      case 'jointAttack':
        if (!allied(w, e.team, HUMAN)) {
          this.showToast('Achtung: Deine Gegner greifen jetzt gemeinsam an!');
          this.audio.play('alarm');
        }
        break;
      case 'townTaken':
        if (e.team === HUMAN) {
          this.showToast(`${e.name} erobert! Jede Minute kommt von dort ein Fahrzeug, solange du sie hältst`, true);
          this.audio.play('rank');
        } else if (allied(w, e.team, HUMAN)) this.showToast(`Dein Verbündeter hat ${e.name} erobert`, true);
        else this.alarm(e, `Der Gegner hat ${e.name} eingenommen`);
        break;
      case 'townGift':
        if (e.team === HUMAN) {
          this.showToast(`${e.name}: ${e.unit ? `${UNITS[e.unit].name} und ` : ''}${e.money} Vorräte`, true);
          this.audio.play('done');
        }
        break;
      case 'zoneTaken': {
        const ours = e.side === w.sides[HUMAN];
        if (ours) {
          this.showToast(`Stellung ${e.name} eingenommen!`, true);
          this.audio.announce('stellung');
          this.audio.play('rank');
        } else this.alarm(e, `Stellung ${e.name} ist verloren!`);
        break;
      }
      case 'supplies':
        if (e.team === HUMAN) {
          this.showToast(`Nachschub eingetroffen: +${e.amount.toLocaleString('de-DE')} Vorräte`, true);
          this.audio.play('done');
        }
        break;
      case 'boost':
        if (isVisibleAt(w, e.x, e.z)) this.audio.play('order', e);
        break;
      case 'takeoff':
        if (isVisibleAt(w, e.unit.x, e.unit.z)) this.audio.play('burner', e.unit);
        break;
      case 'airdrop':
        this.audio.play('jet', e);
        break;
    }
  }

  private alarm(at: { x: number; z: number }, text: string, sound: 'alarm' | 'basisalarm' | null = 'alarm', say?: Announcement): void {
    this.session.ping = { x: at.x, z: at.z, time: this.session.world.time };
    this.showToast(text, false, say === 'angriff' ? 4.5 : 0);
    this.lastAlarm = this.session.world.time;
    // Beim Luftalarm heult schon die Sirene
    if (sound) this.audio.play(sound);
    if (say) this.audio.announce(say);
  }
}

function readQuality(): QualitySetting {
  const saved = loadText(QUALITY_KEY);
  return saved !== null && saved in QUALITY ? (saved as QualityLevel) : 'auto';
}
