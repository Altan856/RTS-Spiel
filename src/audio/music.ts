/**
 * Musik, komplett im Browser erzeugt: Trommeln, Bass, Streicherläufe, Fläche und eine Melodie je Land.
 * Die Stärke folgt dem Gefecht. Ruhe: nur Fläche und einzelne Töne. Kampf: volle Trommeln und Bläser.
 */
import type { CountryType } from '../data/countries';

interface Style {
  /** Schläge pro Minute und Grundton in Hertz. */
  bpm: number;
  root: number;
  /** Tonleiter in Halbtönen und Akkordfolge als Stufen. */
  scale: readonly number[];
  chords: readonly number[];
  /** Klang der Melodie. */
  lead: OscillatorType;
  /** Gezupft statt gehalten. */
  pluck: boolean;
  /** Melodie: Stufen, null = Pause. Ein Eintrag je Achtel. */
  melody: readonly (number | null)[];
  /** Trommelmuster je Sechzehntel, 0 bis 3. */
  drums: string;
}

const STYLES: Record<CountryType, Style> = {
  usa: {
    bpm: 96, root: 73.42, scale: [0, 2, 3, 5, 7, 8, 10], chords: [0, 5, 2, 6], lead: 'sawtooth', pluck: false,
    melody: [0, null, null, 4, null, 3, 2, null, 4, null, null, null, 6, null, 4, null, 5, null, null, 4, null, 2, 3, null, 4, null, null, null, null, null, null, null],
    drums: '3001100120011011',
  },
  china: {
    bpm: 88, root: 82.41, scale: [0, 3, 5, 7, 10], chords: [0, 3, 2, 4], lead: 'triangle', pluck: true,
    melody: [5, null, 4, 3, null, 4, 2, null, 3, null, 2, 0, null, 1, 2, null, 5, 6, 5, 4, null, 3, 4, null, 2, null, null, 3, 2, null, 0, null],
    drums: '3000200030201020',
  },
  grf: {
    bpm: 104, root: 73.42, scale: [0, 1, 4, 5, 7, 8, 10], chords: [0, 1, 0, 6], lead: 'square', pluck: true,
    melody: [0, 1, 2, 1, 0, null, 6, null, 0, null, 2, 3, 2, 1, 0, null, 4, 3, 2, 3, 4, null, 5, 4, 3, 2, 1, null, 0, null, null, null],
    drums: '3012012030120121',
  },
  syndikat: {
    bpm: 92, root: 65.41, scale: [0, 2, 3, 5, 7, 8, 11], chords: [0, 4, 5, 4], lead: 'sawtooth', pluck: false,
    melody: [0, null, null, null, 2, null, 1, null, 0, null, null, null, 6, null, null, null, 0, null, 3, null, 2, null, 1, null, 4, null, null, null, null, null, null, null],
    drums: '3003001030032011',
  },
};

/** So weit im Voraus werden Töne geplant. */
const AHEAD = 0.35;

export class Music {
  private style: Style = STYLES.usa;
  private step = 0;
  private next = 0;
  private playing = false;
  /** 0 = Ruhe, 1 = schweres Gefecht. */
  private heat = 0;
  private wanted = 0;
  private readonly out: GainNode;
  private readonly echo: DelayNode;

  constructor(private readonly ctx: AudioContext, target: AudioNode, private readonly noise: AudioBuffer) {
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(target);
    // Kleiner Hall aus einer gedämpften Rückkopplung
    this.echo = ctx.createDelay(1);
    this.echo.delayTime.value = 0.31;
    const back = ctx.createGain();
    back.gain.value = 0.34;
    const soft = ctx.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = 1500;
    this.echo.connect(soft).connect(back).connect(this.echo);
    back.connect(this.out);
  }

  start(country: CountryType, volume: number): void {
    this.style = STYLES[country];
    if (!this.playing) {
      this.step = 0;
      this.next = this.ctx.currentTime + 0.1;
    }
    this.playing = true;
    this.setVolume(volume);
  }

  stop(): void {
    this.playing = false;
    this.fade(0, 1.2);
  }

  setVolume(volume: number): void {
    if (this.playing) this.fade(volume * 0.34, 0.6);
  }

  private fade(to: number, seconds: number): void {
    const { gain } = this.out;
    gain.cancelScheduledValues(this.ctx.currentTime);
    gain.setTargetAtTime(to, this.ctx.currentTime, seconds / 3);
  }

  /** Wie heftig gerade gekämpft wird. */
  setHeat(heat: number): void {
    this.wanted = heat;
  }

  /** In jedem Bild aufrufen. Plant die nächsten Töne ein. */
  update(dt: number): void {
    if (!this.playing || this.ctx.state !== 'running') return;
    // Schnell hoch, langsam wieder herunter
    this.heat += (this.wanted - this.heat) * Math.min(1, dt * (this.wanted > this.heat ? 0.9 : 0.13));
    // Nach einer Pause nicht alles Versäumte nachholen
    if (this.next < this.ctx.currentTime - 0.5) this.next = this.ctx.currentTime + 0.05;
    const sixteenth = 60 / this.style.bpm / 4;
    while (this.next < this.ctx.currentTime + AHEAD) {
      this.play(this.next, sixteenth);
      this.next += sixteenth;
      this.step++;
    }
  }

  private pitch(degree: number, octave: number): number {
    const { scale, root } = this.style;
    const n = scale.length;
    const up = Math.floor(degree / n);
    return root * 2 ** (octave + up + scale[((degree % n) + n) % n]! / 12);
  }

  private play(t: number, unit: number): void {
    const { chords, drums, melody, pluck, lead } = this.style;
    const s = this.step;
    const bar = Math.floor(s / 16);
    const chord = chords[Math.floor(bar / 2) % chords.length]!;
    const h = this.heat;
    // Fläche: ein Akkord über zwei Takte
    if (s % 32 === 0) for (const d of [0, 2, 4]) this.pad(this.pitch(chord + d, 1), t, unit * 32, 0.05 + 0.02 * (1 - h));
    // Bass
    if (s % 8 === 0 || (h > 0.45 && s % 4 === 0)) this.tone('triangle', this.pitch(chord, 0), t, unit * 3.4, 0.3, 300);
    // Streicherlauf, wird mit dem Gefecht dichter
    if (h > 0.2 && (s % 2 === 0 || h > 0.75)) {
      const run = [0, 2, 4, 2, 5, 4, 2, 4][Math.floor(s / 2) % 8]!;
      this.tone('sawtooth', this.pitch(chord + run, 2), t, unit * 1.3, 0.035 + h * 0.05, 900 + h * 1700);
    }
    // Trommeln
    const hit = Number(drums[s % 16]);
    if (hit && (h > 0.12 || (s % 32 === 0 && bar % 4 === 0))) this.drum(t, hit, 0.16 + h * 0.5);
    if (h > 0.55 && s % 4 === 2) this.shaker(t, 0.05 + h * 0.05);
    // Melodie: acht Takte an, acht Takte Pause, damit sie nicht ermüdet
    if (s % 2 === 0 && Math.floor(bar / 8) % 2 === 1) {
      const note = melody[Math.floor(s / 2) % melody.length];
      if (note !== null && note !== undefined) this.lead(lead, this.pitch(note, 2), t, unit * (pluck ? 3 : 6), 0.06 + h * 0.06, pluck);
    }
  }

  private envelope(t: number, attack: number, length: number, peak: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0004, t + length);
    return g;
  }

  private tone(type: OscillatorType, hz: number, t: number, length: number, peak: number, cut: number): void {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = hz;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cut;
    o.connect(f).connect(this.envelope(t, 0.012, length, peak)).connect(this.out);
    o.start(t);
    o.stop(t + length + 0.05);
  }

  private pad(hz: number, t: number, length: number, peak: number): void {
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(320, t);
    f.frequency.linearRampToValueAtTime(900, t + length * 0.5);
    f.frequency.linearRampToValueAtTime(320, t + length);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + length * 0.3);
    g.gain.linearRampToValueAtTime(0.0001, t + length * 1.12);
    f.connect(g).connect(this.out);
    for (const detune of [-7, 6]) {
      const o = this.ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz;
      o.detune.value = detune;
      o.connect(f);
      o.start(t);
      o.stop(t + length * 1.15);
    }
  }

  private lead(type: OscillatorType, hz: number, t: number, length: number, peak: number, pluck: boolean): void {
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = pluck ? 3 : 1;
    f.frequency.setValueAtTime(pluck ? 3200 : 700, t);
    f.frequency.exponentialRampToValueAtTime(pluck ? 500 : 1900, t + length * (pluck ? 0.6 : 0.3));
    const g = this.envelope(t, pluck ? 0.004 : 0.06, length, peak);
    f.connect(g);
    g.connect(this.out);
    g.connect(this.echo);
    for (const detune of pluck ? [0] : [-6, 5]) {
      const o = this.ctx.createOscillator();
      o.type = type;
      o.frequency.value = hz;
      o.detune.value = detune;
      o.connect(f);
      o.start(t);
      o.stop(t + length + 0.05);
    }
  }

  /** 1 = Rand, 2 = Mitte, 3 = große Trommel. */
  private drum(t: number, kind: number, peak: number): void {
    const o = this.ctx.createOscillator();
    const from = kind === 3 ? 118 : kind === 2 ? 170 : 240;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(from * 0.36, t + 0.16);
    o.connect(this.envelope(t, 0.003, kind === 3 ? 0.5 : 0.24, peak * (kind === 3 ? 1 : 0.5))).connect(this.out);
    o.start(t);
    o.stop(t + 0.55);
    this.burst(t, kind === 3 ? 700 : 1700, 0.07, peak * 0.3);
  }

  private shaker(t: number, peak: number): void {
    this.burst(t, 6500, 0.05, peak);
  }

  private burst(t: number, hz: number, length: number, peak: number): void {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = hz;
    source.connect(f).connect(this.envelope(t, 0.002, length, peak)).connect(this.out);
    source.start(t, Math.random() * 0.5);
    source.stop(t + length + 0.02);
  }
}
