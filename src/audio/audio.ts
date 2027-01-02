/** Töne: echte Aufnahmen, räumlich verteilt, mit Entfernung, Nachhall und mitlaufenden Motoren. Herkunft und Lizenzen in ASSETS.md. */
import { load } from '../core/fetching';
import { loadText, saveText } from '../app/storage';
import { clamp } from '../core/math';
import type { CountryType } from '../data/countries';
import { type Beep, type Loop, LOOP_LENGTHS, LOOPS, MAX_VOICES, type Sound, type SoundDef, SOUNDS, THUNDER } from '../data/sounds';
import type { Announcement, Line } from '../data/voices';
import type { Entity } from '../sim/types';
import { Music } from './music';
import { Voice } from './voice';

export type { Sound } from '../data/sounds';

const FILES = import.meta.glob<string>('../assets/ton/*.mp3', { query: '?url', import: 'default', eager: true });

interface Listener {
  x: number;
  z: number;
  range: number;
}

const LOUDEST = 0.8;
const MUTE_KEY = 'rts-mute';
const VOLUME_KEY = 'rts-volume';
const MUSIC_KEY = 'rts-musik';
/** Vorlauf der Schleifen-Dateien, siehe `tools/sounds/build.ts`. */
const LOOP_PAD = 0.12;
const LOOP_EXTRA = 0.4;

const stored = (key: string, fallback: number): number => {
  const v = Number(loadText(key) ?? fallback);
  return Number.isFinite(v) ? clamp(v, 0, 1) : fallback;
};

export class GameAudio {
  /** Nur während des Spiels gibt es Töne. */
  enabled = false;
  muted = loadText(MUTE_KEY) === '1';
  /** Lautstärke von 0 bis 1. */
  volume = stored(VOLUME_KEY, 0.7);
  musicVolume = stored(MUSIC_KEY, 0.5);
  readonly voice = new Voice();
  readonly music = new Music();
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private echo!: GainNode;
  /** Alles, was bei einer nahen Druckwelle kurz zurücktritt: kleine Klänge und Motoren, und die Musik. */
  private bed!: GainNode;
  private band!: GainNode;
  /** Aufnahmen nach Namen, jede mit mehreren Varianten. */
  private readonly clips = new Map<string, AudioBuffer[]>();
  private readonly lastPlayed = new Map<Sound, number>();
  private readonly lastTake = new Map<string, number>();
  private readonly loops = new Map<Loop, GainNode>();
  private voices: { until: number; level: number }[] = [];

  constructor(private readonly listener: () => Listener) {}

  /** Browser erlauben Ton erst nach einer Eingabe, deshalb beim Klick auf „Start“ aufrufen. */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    try {
      const ctx = new AudioContext();
      const squeeze = ctx.createDynamicsCompressor();
      // Sanft verdichten und den harten Einsatz durchlassen, erst ganz oben fängt der Begrenzer ab
      squeeze.threshold.value = -12;
      squeeze.knee.value = 12;
      squeeze.ratio.value = 3;
      squeeze.attack.value = 0.012;
      squeeze.release.value = 0.16;
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -3;
      limit.knee.value = 2;
      limit.ratio.value = 20;
      limit.attack.value = 0.001;
      limit.release.value = 0.09;
      this.master = ctx.createGain();
      this.master.gain.value = this.gain;
      this.master.connect(squeeze).connect(limit).connect(ctx.destination);
      this.bed = ctx.createGain();
      this.bed.connect(this.master);
      this.band = ctx.createGain();
      this.band.connect(ctx.destination);
      // Nachhall einer offenen Landschaft
      const room = ctx.createConvolver();
      room.buffer = landscape(ctx);
      this.echo = ctx.createGain();
      this.echo.connect(room).connect(this.master);
      this.ctx = ctx;
      this.voice.attach(ctx, this.master, (depth, from, seconds) => {
        this.band.gain.setTargetAtTime(1 - depth, from, 0.08);
        this.band.gain.setTargetAtTime(1, from + seconds, 0.4);
      });
      this.music.attach(ctx, this.band, () => (this.muted ? 0 : this.musicVolume));
      void this.load(ctx);
    } catch {
      this.ctx = null;
    }
  }

  /** Seite verdeckt oder wieder sichtbar: Im Hintergrund ist das Spiel vollkommen still. */
  setAsleep(asleep: boolean): void {
    if (asleep) {
      this.music.sleep();
      void this.ctx?.suspend();
    } else if (this.ctx) {
      void this.ctx.resume();
      this.music.wake();
    }
  }

  private async load(ctx: AudioContext): Promise<void> {
    await Promise.all(
      Object.entries(FILES).map(async ([path, url]) => {
        const name = /([\w-]+)-\d+\.mp3$/.exec(path)![1]!;
        try {
          const buffer = await ctx.decodeAudioData(await (await load(url, true)).arrayBuffer());
          const list = this.clips.get(name);
          if (list) list.push(buffer);
          else this.clips.set(name, [buffer]);
        } catch {
          // Fehlt eine Aufnahme, bleibt nur dieser Klang stumm.
        }
      }),
    );
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolume();
    saveText(MUTE_KEY, muted ? '1' : '0');
  }

  private get gain(): number {
    return this.muted ? 0 : this.volume * LOUDEST;
  }

  private applyVolume(): void {
    if (!this.ctx) return;
    this.master.gain.value = this.gain;
    this.music.applyVolume();
  }

  setVolume(volume: number): void {
    this.volume = volume;
    this.applyVolume();
    saveText(VOLUME_KEY, String(volume));
  }

  setMusicVolume(volume: number): void {
    this.musicVolume = volume;
    this.applyVolume();
    saveText(MUSIC_KEY, String(volume));
  }

  /** Eine der Einheiten antwortet über Funk. */
  answer(units: readonly Entity[], line: Line): void {
    const u = units[Math.floor(Math.random() * units.length)];
    if (this.enabled && !this.muted && u?.kind === 'unit') this.voice.answer(u.def, line, 1);
  }

  /** Ansage der Zentrale. */
  announce(what: Announcement): void {
    if (this.enabled && !this.muted) this.voice.announce(what, 1);
  }

  startMusic(country: CountryType): void {
    this.voice.country = country;
    void this.voice.load();
    this.music.play(country);
  }

  menuMusic(): void {
    this.music.playMenu();
  }

  stopMusic(): void {
    this.music.stop();
    this.setLoops({});
  }

  /** `heat` sagt, wie heftig gerade gekämpft wird, 0 bis 1. */
  updateMusic(heat: number, dt: number): void {
    this.music.update(heat, dt);
  }

  /** Probeton im Menü, wo sonst Stille ist. */
  preview(): void {
    const before = this.enabled;
    this.enabled = true;
    this.play('cannon');
    this.enabled = before;
  }

  /** Motoren und Umgebung: gewünschter Pegel je Schleife, fehlende verstummen. */
  setLoops(levels: Partial<Record<Loop, number>>): void {
    const { ctx } = this;
    if (!ctx) return;
    for (const name of Object.keys(LOOPS) as Loop[]) {
      const wanted = this.muted ? 0 : clamp(levels[name] ?? 0, 0, 1) * LOOPS[name];
      let gain = this.loops.get(name);
      if (!gain) {
        const buffer = this.clips.get(name)?.[0];
        if (!wanted || !buffer) continue;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.loopStart = LOOP_PAD;
        source.loopEnd = LOOP_PAD + (LOOP_LENGTHS[name] ?? buffer.duration - LOOP_EXTRA - 0.05);
        gain = ctx.createGain();
        gain.gain.value = 0;
        source.connect(gain).connect(this.bed);
        source.start(0, LOOP_PAD + Math.random() * 3);
        this.loops.set(name, gain);
      }
      gain.gain.setTargetAtTime(wanted, ctx.currentTime, 0.35);
    }
  }

  /** Mit Ort wird der Ton mit der Entfernung zur Bildmitte leiser und dumpfer und kommt aus der richtigen Richtung. */
  play(sound: Sound, at?: { x: number; z: number }, size = 1): void {
    const { ctx } = this;
    if (!ctx || this.muted || !this.enabled) return;
    if (!(sound in SOUNDS)) {
      this.beep(ctx, sound as Beep);
      return;
    }
    const def: SoundDef = SOUNDS[sound as keyof typeof SOUNDS];
    const now = ctx.currentTime;
    if (now - (this.lastPlayed.get(sound) ?? -9) < (def.gap ?? 0.03)) return;
    let [near, pan] = [1, 0];
    if (at) {
      const l = this.listener();
      const [dx, dz] = [at.x - l.x, at.z - l.z];
      near = 1 - Math.hypot(dx, dz) / (l.range * (def.carry ?? 1));
      if (near < 0.03) return;
      pan = clamp(dx / l.range, -1, 1) * 0.75;
    }
    const level = near ** 1.5 * size ** 0.5;
    this.voices = this.voices.filter((v) => v.until > now);
    if (this.voices.length >= MAX_VOICES && level < 0.35) return;
    this.lastPlayed.set(sound, now);
    const late = at ? (1 - near) * ((def.carry ?? 1) > 1.5 ? THUNDER.far : THUNDER.near) : 0;
    if (def.duck && level > 0.2) this.duck(def.duck * Math.min(1, level), now + late);
    for (const layer of def.layers) {
      const takes = this.clips.get(layer.clip);
      if (!takes) continue;
      // Nie zweimal dieselbe Variante hintereinander
      let k = Math.floor(Math.random() * takes.length);
      if (takes.length > 1 && k === this.lastTake.get(layer.clip)) k = (k + 1) % takes.length;
      this.lastTake.set(layer.clip, k);
      const source = ctx.createBufferSource();
      source.buffer = takes[k]!;
      // Große Sprengungen klingen tiefer
      source.playbackRate.value = (layer.rate ?? 1) * (0.94 + Math.random() * 0.12) * clamp(1.12 - size * 0.12, 0.72, 1.15);
      const air = ctx.createBiquadFilter();
      air.type = 'lowpass';
      air.frequency.value = 900 + 17000 * near ** 1.8;
      const gain = ctx.createGain();
      gain.gain.value = layer.gain * level;
      const side = ctx.createStereoPanner();
      side.pan.value = pan;
      source.connect(air).connect(gain).connect(side).connect(def.duck ? this.master : this.bed);
      if (at) {
        const send = ctx.createGain();
        send.gain.value = 0.1 + 0.3 * (1 - near);
        side.connect(send).connect(this.echo);
      }
      const start = now + (layer.delay ?? 0) + late;
      source.start(start);
      this.voices.push({ until: start + source.buffer.duration, level });
    }
  }

  /** Für einen Augenblick macht alles andere der Explosion Platz. Dadurch wirkt sie groß, ohne lauter zu sein. */
  private duck(depth: number, when: number): void {
    for (const [node, share] of [[this.bed, 1], [this.band, 0.7]] as const) {
      node.gain.cancelScheduledValues(when);
      node.gain.setTargetAtTime(1 - depth * share, when, 0.012);
      node.gain.setTargetAtTime(1, when + 0.14 + depth * 0.35, 0.22 + depth * 0.4);
    }
  }

  /** Leise Bediengeräusche. */
  private beep(ctx: AudioContext, sound: Beep): void {
    const t = ctx.currentTime;
    const tone = (hz: number, at: number, length: number, level: number): void => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = hz;
      g.gain.setValueAtTime(0.0001, t + at);
      g.gain.linearRampToValueAtTime(level, t + at + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0005, t + at + length);
      o.connect(g).connect(this.master);
      o.start(t + at);
      o.stop(t + at + length);
    };
    if (sound === 'click') tone(1900, 0, 0.03, 0.05);
    else if (sound === 'error') [0, 0.09].forEach((d) => tone(210, d, 0.08, 0.16));
    else [392, 523, 659, 784].forEach((f, i) => tone(f, i * 0.1, 0.5, 0.09));
  }
}

/** Kurzer, dumpf ausklingender Hall mit einzelnen Echos wie zwischen Felsen. */
function landscape(ctx: AudioContext): AudioBuffer {
  const seconds = 2.2;
  const n = Math.round(ctx.sampleRate * seconds);
  const out = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = out.getChannelData(c);
    let soft = 0;
    for (let i = 0; i < n; i++) {
      const t = i / ctx.sampleRate;
      const dull = 0.06 + 0.5 * Math.exp(-t * 5);
      soft += (Math.random() * 2 - 1 - soft) * dull;
      d[i] = soft * Math.exp(-t * 3.1) * Math.min(1, t / 0.02);
    }
    for (const [at, level] of [[0.17 + c * 0.03, 0.6], [0.39 - c * 0.05, 0.4], [0.71 + c * 0.04, 0.22]] as const) {
      const k = Math.round(at * ctx.sampleRate);
      for (let i = 0; i < 900 && k + i < n; i++) d[k + i]! += (Math.random() * 2 - 1) * level * Math.exp(-i / 260) * 0.5;
    }
  }
  return out;
}
