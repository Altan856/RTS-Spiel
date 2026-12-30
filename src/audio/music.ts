/** Musik: je Land ruhige und harte Stücke. Bei heftigem Gefecht eröffnen die Trommeln des Landes, dann folgt die Kriegsmusik. Jedes Stück läuft einmal, danach kommt ein anderes. */
import type { CountryType } from '../data/countries';
import { type CountryMusic, MENU_TRACK, MUSIC, type TrackName, TRIM } from '../data/music';

const FILES = import.meta.glob<string>('../assets/musik/*.mp3', { query: '?url', import: 'default', eager: true });

/** Ab hier beginnt die Kampfmusik, darunter klingt sie nach dieser Zeit in Sekunden wieder aus. */
const BATTLE = { from: 0.3, until: 0.1, calmAfter: 20 };
const LOUDNESS = { calm: 0.5, battle: 0.8, opening: 0.95 };
/** So viele Sekunden nach dem ersten Trommelschlag setzt die Musik ein. */
const OPENING_LEAD = 3.6;

interface Deck {
  element: HTMLAudioElement;
  gain: GainNode;
  name: TrackName;
}

export class Music {
  private ctx: AudioContext | null = null;
  private target: AudioNode | null = null;
  private volume: () => number = () => 0;
  private readonly decks = new Map<TrackName, Deck>();
  private country: CountryMusic | null = null;
  private fighting = false;
  private current: TrackName | null = null;
  private quietFor = 0;
  /** Zuletzt gespielte Stücke, damit sich so schnell nichts wiederholt. */
  private recent: TrackName[] = [];
  private pending = 0;
  private drum: HTMLAudioElement | null = null;
  /** Die Seite ist verdeckt: Nichts darf spielen. `at` merkt sich, wo das Stück stand. */
  private asleep = false;
  private at = 0;

  attach(ctx: AudioContext, target: AudioNode, volume: () => number): void {
    [this.ctx, this.target, this.volume] = [ctx, target, volume];
  }

  /**
   * Andere App im Vordergrund oder Bildschirm aus. Die Datei wird ganz losgelassen, sonst führt der Browser das Spiel weiter als Musikspieler
   * in den Benachrichtigungen, und man kann es dort versehentlich wieder starten.
   */
  sleep(): void {
    if (this.asleep) return;
    this.asleep = true;
    this.drum?.pause();
    this.drum = null;
    const deck = this.current && this.decks.get(this.current);
    this.at = deck ? deck.element.currentTime : 0;
    for (const d of this.decks.values()) {
      d.element.onended = null;
      d.element.pause();
      d.element.removeAttribute('src');
      d.element.load();
      d.gain.disconnect();
    }
    this.decks.clear();
  }

  /** Wieder im Spiel: Das Stück geht dort weiter, wo es war. */
  wake(): void {
    if (!this.asleep) return;
    this.asleep = false;
    const { current, at } = this;
    this.fadeTo(current, 1.2);
    const element = current && this.decks.get(current)?.element;
    if (element && at > 0) element.addEventListener('loadedmetadata', () => (element.currentTime = at), { once: true });
  }

  play(country: CountryType): void {
    this.country = MUSIC[country];
    this.quietFor = 0;
    this.fighting = false;
    this.recent = [];
    this.fadeTo(this.country.calm[0]!, 1.5);
  }

  playMenu(): void {
    this.country = null;
    this.fadeTo(MENU_TRACK, 2);
  }

  stop(): void {
    this.country = null;
    this.fadeTo(null, 1.2);
  }

  applyVolume(): void {
    this.fadeTo(this.current, 0.1);
  }

  update(heat: number, dt: number): void {
    if (!this.country) return;
    if (!this.fighting) {
      if (heat > BATTLE.from) this.startBattle();
      return;
    }
    this.quietFor = heat < BATTLE.until ? this.quietFor + dt : 0;
    if (this.quietFor > BATTLE.calmAfter) {
      this.quietFor = 0;
      this.fighting = false;
      this.fadeTo(this.next(this.country.calm), 5);
    }
  }

  private startBattle(): void {
    const country = this.country!;
    this.fighting = true;
    this.quietFor = 0;
    this.fadeTo(null, 0.5);
    this.drums(country.opening);
    window.clearTimeout(this.pending);
    // Beim ersten Kampf das Stück des Landes, danach gemischt
    const track = this.recent.some((t) => country.battle.includes(t)) ? this.next(country.battle) : country.battle[0]!;
    this.pending = window.setTimeout(() => this.fighting && this.country === country && this.fadeTo(track, 0.5, true), OPENING_LEAD * 1000);
  }

  private drums(name: string): void {
    const { ctx, target } = this;
    const url = FILES[`../assets/musik/auftakt-${name}.mp3`];
    if (!ctx || !target || !url || this.asleep) return;
    const element = new Audio(url);
    const gain = ctx.createGain();
    gain.gain.value = this.volume() * LOUDNESS.opening;
    ctx.createMediaElementSource(element).connect(gain).connect(target);
    element.onended = () => gain.disconnect();
    this.drum = element;
    void element.play().catch(() => undefined);
  }

  /** Zufälliges Stück, das am längsten nicht lief. */
  private next(list: TrackName[]): TrackName {
    const fresh = list.filter((t) => !this.recent.slice(-(list.length - 1)).includes(t));
    return fresh[Math.floor(Math.random() * fresh.length)] ?? list[0]!;
  }

  /** Blendet auf ein Stück um. `restart`: von vorn, damit der Kampf mit einem Schlag beginnt. */
  private fadeTo(name: TrackName | null, seconds: number, restart = false): void {
    const { ctx } = this;
    if (!ctx) return;
    this.current = name;
    if (name && this.recent.at(-1) !== name) this.recent = [...this.recent, name].slice(-8);
    // Verdeckt nur merken, was laufen soll
    if (this.asleep) return;
    if (name && !this.decks.has(name)) this.add(ctx, name);
    for (const deck of this.decks.values()) {
      const on = deck.name === name;
      const { gain } = deck.gain;
      gain.cancelScheduledValues(ctx.currentTime);
      gain.setTargetAtTime(on ? this.volume() * (this.fighting ? LOUDNESS.battle : LOUDNESS.calm) * (TRIM[deck.name] ?? 1) : 0, ctx.currentTime, seconds / 3);
      if (on) {
        if (restart) deck.element.currentTime = 0;
        void deck.element.play().catch(() => undefined);
      } else window.setTimeout(() => this.current !== deck.name && deck.element.pause(), seconds * 1000 + 300);
    }
  }

  private add(ctx: AudioContext, name: TrackName): void {
    const element = new Audio(FILES[`../assets/musik/${name}.mp3`]);
    // Zu Ende: das nächste Stück, im Hauptmenü wieder von vorn
    element.onended = () => {
      if (this.current !== name) return;
      if (this.country) this.fadeTo(this.next(this.fighting ? this.country.battle : this.country.calm), 0.8, true);
      else {
        element.currentTime = 0;
        void element.play().catch(() => undefined);
      }
    };
    element.preload = 'auto';
    const gain = ctx.createGain();
    gain.gain.value = 0;
    ctx.createMediaElementSource(element).connect(gain).connect(this.target!);
    this.decks.set(name, { element, gain, name });
  }
}
