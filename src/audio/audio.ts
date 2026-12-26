/** Alle Töne werden im Browser erzeugt, es gibt keine Tondateien. */
import { loadText, saveText } from '../app/storage';
import type { CountryType } from '../data/countries';
import type { Line } from '../data/voices';
import type { Entity } from '../sim/types';
import { Music } from './music';
import { Voice } from './voice';

export type Sound =
  | 'mg' | 'flame' | 'cannon' | 'tower' | 'rocket' | 'artillery' | 'boom' | 'pop' | 'jet' | 'alarm' | 'done'
  | 'ready' | 'rank' | 'click' | 'order' | 'attack' | 'error' | 'place' | 'salvo' | 'launch' | 'mega' | 'emp' | 'gatling' | 'sam' | 'missile' | 'sniper' | 'mortar' | 'ballistic' | 'beam' | 'nuke';

interface Listener {
  x: number;
  z: number;
  range: number;
}

/** Mindestabstand zwischen zwei gleichen Tönen in Sekunden. */
const MIN_GAP: Partial<Record<Sound, number>> = {
  mg: 0.05, cannon: 0.06, rocket: 0.08, artillery: 0.1, boom: 0.06, pop: 0.06, jet: 1, salvo: 0.08, gatling: 0.07, sam: 0.1, missile: 0.08, mega: 0.5, beam: 0.9, nuke: 2, sniper: 0.08, mortar: 0.1,
};
const LOUDEST = 0.8;
const MUTE_KEY = 'rts-mute';
const VOLUME_KEY = 'rts-volume';
const MUSIC_KEY = 'rts-musik';

export class GameAudio {
  /** Nur während des Spiels gibt es Töne. */
  enabled = false;
  muted = loadText(MUTE_KEY) === '1';
  /** Lautstärke von 0 bis 1. */
  volume = Math.min(1, Math.max(0, Number(loadText(VOLUME_KEY) ?? 0.6) || 0));
  /** Lautstärke der Musik von 0 bis 1. */
  musicVolume = Math.min(1, Math.max(0, Number(loadText(MUSIC_KEY) ?? 0.5) || 0));
  readonly voice = new Voice();
  private music: Music | null = null;
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noiseBuffer!: AudioBuffer;
  private readonly lastPlayed = new Map<Sound, number>();

  constructor(private readonly listener: () => Listener) {}

  /** Browser erlauben Ton erst nach einer Eingabe, deshalb beim Klick auf „Start“ aufrufen. */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    try {
      const ctx = new AudioContext();
      this.master = ctx.createGain();
      this.master.gain.value = this.gain;
      this.master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
      this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.ctx = ctx;
      this.music = new Music(ctx, this.master, this.noiseBuffer);
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx) this.master.gain.value = this.gain;
    saveText(MUTE_KEY, muted ? '1' : '0');
  }

  private get gain(): number {
    return this.muted ? 0 : this.volume * LOUDEST;
  }

  setVolume(volume: number): void {
    this.volume = volume;
    if (this.ctx) this.master.gain.value = this.gain;
    saveText(VOLUME_KEY, String(volume));
  }

  setMusicVolume(volume: number): void {
    this.musicVolume = volume;
    this.music?.setVolume(volume);
    saveText(MUSIC_KEY, String(volume));
  }

  /** Eine der Einheiten antwortet über Funk. */
  answer(units: readonly Entity[], line: Line): void {
    const u = units[Math.floor(Math.random() * units.length)];
    if (this.enabled && !this.muted && u?.kind === 'unit') this.voice.answer(u.def, line, this.volume);
  }

  startMusic(country: CountryType): void {
    this.voice.country = country;
    this.music?.start(country, this.musicVolume);
  }

  stopMusic(): void {
    this.music?.stop();
  }

  /** In jedem Bild: `heat` sagt, wie heftig gerade gekämpft wird, 0 bis 1. */
  updateMusic(heat: number, dt: number): void {
    this.music?.setHeat(heat);
    this.music?.update(dt);
  }

  /** Probeton im Menü, wo sonst Stille ist. */
  preview(): void {
    const before = this.enabled;
    this.enabled = true;
    this.play('done');
    this.enabled = before;
  }

  /** Mit Ort wird der Ton leiser, je weiter er von der Bildmitte entfernt ist. */
  play(sound: Sound, at?: { x: number; z: number }, size = 1): void {
    const ctx = this.ctx;
    if (!ctx || this.muted || !this.enabled) return;
    const now = ctx.currentTime;
    if (now - (this.lastPlayed.get(sound) ?? -9) < (MIN_GAP[sound] ?? 0.03)) return;
    let volume = 1;
    if (at) {
      const l = this.listener();
      volume = Math.max(0, 1 - Math.hypot(at.x - l.x, at.z - l.z) / l.range);
      if (volume < 0.04) return;
    }
    this.lastPlayed.set(sound, now);
    this.synthesize(ctx, sound, volume, size);
  }

  private synthesize(ctx: AudioContext, sound: Sound, volume: number, size: number): void {
    const t = ctx.currentTime;
    const noise = (
      from: number, to: number, length: number, gain: number, q = 0.8, type: BiquadFilterType = 'lowpass',
    ): void => {
      const source = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const amp = ctx.createGain();
      source.buffer = this.noiseBuffer;
      filter.type = type;
      filter.Q.value = q;
      filter.frequency.setValueAtTime(from, t);
      filter.frequency.exponentialRampToValueAtTime(to, t + length);
      amp.gain.setValueAtTime(gain * volume, t);
      amp.gain.exponentialRampToValueAtTime(0.001, t + length);
      source.connect(filter).connect(amp).connect(this.master);
      source.loop = true;
      source.start(t, Math.random() * 0.5);
      source.stop(t + length);
    };
    const tone = (
      from: number, to: number, length: number, gain: number, type: OscillatorType = 'sine', delay = 0,
    ): void => {
      const source = ctx.createOscillator();
      const amp = ctx.createGain();
      const start = t + delay;
      source.type = type;
      source.frequency.setValueAtTime(from, start);
      source.frequency.exponentialRampToValueAtTime(to, start + length);
      amp.gain.setValueAtTime(0.0001, start);
      amp.gain.linearRampToValueAtTime(gain * volume, start + 0.008);
      amp.gain.exponentialRampToValueAtTime(0.001, start + length);
      source.connect(amp).connect(this.master);
      source.start(start);
      source.stop(start + length);
    };
    switch (sound) {
      case 'mg': noise(3800, 900, 0.07, 0.22); break;
      case 'gatling': noise(4600, 700, 0.09, 0.26); tone(210, 90, 0.05, 0.2, 'square'); break;
      case 'flame': noise(700, 320, 0.34, 0.3, 0.7, 'bandpass'); break;
      case 'sam': noise(700, 3600, 0.8, 0.42, 1.6, 'bandpass'); noise(400, 80, 0.3, 0.4); break;
      case 'missile': noise(900, 2800, 0.5, 0.32, 2, 'bandpass'); break;
      case 'sniper': noise(5200, 300, 0.32, 0.55); tone(260, 60, 0.14, 0.4); noise(1400, 200, 0.7, 0.12); break;
      case 'mortar': noise(700, 110, 0.2, 0.55); tone(170, 70, 0.16, 0.6); break;
      case 'ballistic': noise(260, 2200, 2.2, 0.75, 0.9, 'bandpass'); noise(500, 50, 0.9, 0.7); tone(60, 30, 1, 0.5); break;
      case 'beam': tone(95, 130, 1.1, 0.3, 'sawtooth'); noise(3000, 5200, 1.1, 0.22, 4, 'bandpass'); break;
      case 'nuke': noise(2600, 24, 5.5, 1.3); tone(58, 14, 4.5, 1.2); noise(180, 30, 7, 0.9); break;
      case 'cannon': noise(1500, 120, 0.28, 0.7); tone(140, 40, 0.22, 0.6); break;
      case 'tower': noise(1500, 120, 0.2, 0.5); break;
      case 'rocket': noise(900, 2600, 0.45, 0.28, 2, 'bandpass'); break;
      case 'salvo': noise(1400, 3400, 0.5, 0.34, 1.6, 'bandpass'); noise(500, 90, 0.25, 0.3); break;
      case 'launch': noise(300, 1800, 2.6, 0.7, 0.8, 'bandpass'); [0, 0.5, 1].forEach((d) => tone(420, 880, 0.42, 0.22, 'sawtooth', d)); break;
      case 'mega': noise(1600, 30, 3.2, 1.2); tone(70, 18, 2.4, 1.1); noise(260, 40, 4, 0.7); break;
      case 'emp': tone(1800, 60, 0.7, 0.35, 'sawtooth'); noise(5000, 300, 0.5, 0.3, 3, 'bandpass'); break;
      case 'artillery': noise(900, 70, 0.5, 0.9); tone(95, 30, 0.4, 0.8); break;
      case 'boom': noise(1100, 50, 0.6 + 0.4 * size, Math.min(1.1, 0.6 * size)); tone(80, 26, 0.5, 0.7); break;
      case 'pop': noise(1800, 150, 0.22, 0.4); break;
      case 'jet': noise(500, 2400, 1.5, 0.5, 1.2, 'bandpass'); break;
      case 'alarm': tone(620, 610, 0.16, 0.25, 'square'); tone(470, 460, 0.2, 0.25, 'square', 0.2); break;
      case 'done': tone(520, 520, 0.1, 0.2, 'triangle'); tone(780, 780, 0.18, 0.2, 'triangle', 0.1); break;
      case 'ready': tone(660, 660, 0.09, 0.18, 'triangle'); break;
      case 'rank': [520, 660, 880].forEach((f, i) => tone(f, f, 0.12, 0.18, 'triangle', i * 0.09)); break;
      case 'click': tone(900, 700, 0.04, 0.12, 'triangle'); break;
      case 'order': tone(360, 430, 0.06, 0.16, 'triangle'); break;
      case 'attack': tone(300, 210, 0.1, 0.2, 'sawtooth'); break;
      case 'error': tone(180, 150, 0.14, 0.2, 'square'); break;
      case 'place': noise(500, 80, 0.3, 0.6); tone(110, 60, 0.2, 0.5); break;
    }
  }
}
