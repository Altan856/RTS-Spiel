/** Musik: je Land ein ruhiges und ein Kampfstück. Bei heftigem Gefecht wird weich hinübergeblendet. */
import type { CountryType } from '../data/countries';
import { FALLBACK_MUSIC, MENU_TRACK, MUSIC, type TrackName } from '../data/music';

const FILES = import.meta.glob<string>('../assets/musik/*.mp3', { query: '?url', import: 'default', eager: true });

/** Ab hier beginnt die Kampfmusik, darunter klingt sie nach dieser Zeit in Sekunden wieder aus. */
const BATTLE = { from: 0.42, until: 0.12, calmAfter: 14 };
const LOUDNESS = 0.55;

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
  private pair: { calm: TrackName; battle: TrackName } | null = null;
  private current: TrackName | null = null;
  private quietFor = 0;

  attach(ctx: AudioContext, target: AudioNode, volume: () => number): void {
    [this.ctx, this.target, this.volume] = [ctx, target, volume];
  }

  play(country: CountryType): void {
    this.pair = MUSIC[country] ?? FALLBACK_MUSIC;
    this.quietFor = 0;
    this.fadeTo(this.pair.calm, 1.5);
  }

  playMenu(): void {
    this.pair = null;
    this.fadeTo(MENU_TRACK, 2);
  }

  stop(): void {
    this.pair = null;
    this.fadeTo(null, 1.2);
  }

  applyVolume(): void {
    this.fadeTo(this.current, 0.1);
  }

  update(heat: number, dt: number): void {
    if (!this.pair) return;
    const { calm, battle } = this.pair;
    if (this.current === calm) {
      if (heat > BATTLE.from) this.fadeTo(battle, 1.2, true);
      return;
    }
    this.quietFor = heat < BATTLE.until ? this.quietFor + dt : 0;
    if (this.quietFor > BATTLE.calmAfter) {
      this.quietFor = 0;
      this.fadeTo(calm, 5);
    }
  }

  /** Blendet auf ein Stück um. `restart`: von vorn, damit der Kampf mit einem Schlag beginnt. */
  private fadeTo(name: TrackName | null, seconds: number, restart = false): void {
    const { ctx } = this;
    if (!ctx) return;
    this.current = name;
    if (name && !this.decks.has(name)) this.add(ctx, name);
    for (const deck of this.decks.values()) {
      const on = deck.name === name;
      const { gain } = deck.gain;
      gain.cancelScheduledValues(ctx.currentTime);
      gain.setTargetAtTime(on ? this.volume() * LOUDNESS : 0, ctx.currentTime, seconds / 3);
      if (on) {
        if (restart) deck.element.currentTime = 0;
        void deck.element.play().catch(() => undefined);
      } else window.setTimeout(() => this.current !== deck.name && deck.element.pause(), seconds * 1000 + 300);
    }
  }

  private add(ctx: AudioContext, name: TrackName): void {
    const element = new Audio(FILES[`../assets/musik/${name}.mp3`]);
    element.loop = true;
    element.preload = 'auto';
    const gain = ctx.createGain();
    gain.gain.value = 0;
    ctx.createMediaElementSource(element).connect(gain).connect(this.target!);
    this.decks.set(name, { element, gain, name });
  }
}
