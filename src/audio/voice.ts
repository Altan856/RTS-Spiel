/** Funksprüche der Truppen und Ansagen der Zentrale: kurze Aufnahmen, geladen beim ersten Gefecht. Immer nur eine Stimme gleichzeitig. */
import { load } from '../core/fetching';
import { loadText, saveText } from '../app/storage';
import type { CountryType } from '../data/countries';
import type { UnitDef } from '../data/units';
import { ANNOUNCE, type Announcement, type Line, type Speaker, VOICE_DUCK, VOICE_GAP, VOICE_STYLE } from '../data/voices';

const KEY = 'rts-funk';
const FILES = import.meta.glob<string>('../assets/stimmen/*.mp3', { query: '?url', import: 'default', eager: true });

const speakerOf = (def: UnitDef): Speaker =>
  def.squadron ? 'traeger' : def.secret ? 'spezial' : def.armor === 'ship' ? 'schiff' : def.armor === 'air' ? 'flieger' : !def.weapon && def.armor === 'vehicle' ? 'arbeiter' : def.armor === 'infantry' ? 'soldat' : 'fahrzeug';

export class Voice {
  on = loadText(KEY) !== '0';
  country: CountryType = 'usa';
  private ctx: AudioContext | null = null;
  private target: AudioNode | null = null;
  private readonly clips = new Map<string, AudioBuffer>();
  private loading = false;
  private last = -99;
  private previous = '';
  private busyUntil = 0;
  private duck: (depth: number, from: number, seconds: number) => void = () => undefined;
  private readonly announced = new Map<Announcement, number>();

  /** `duck`: Musik leiser, solange die Zentrale spricht. */
  attach(ctx: AudioContext, target: AudioNode, duck: (depth: number, from: number, seconds: number) => void): void {
    [this.ctx, this.target, this.duck] = [ctx, target, duck];
  }

  /** Holt die Aufnahmen, sobald ein Gefecht beginnt. */
  async load(): Promise<void> {
    if (this.loading || !this.ctx || !this.on) return;
    this.loading = true;
    const { ctx } = this;
    await Promise.all(Object.entries(FILES).map(async ([path, url]) => {
      try {
        this.clips.set(/([\w-]+)\.mp3$/.exec(path)![1]!, await ctx.decodeAudioData(await (await load(url, true)).arrayBuffer()));
      } catch {
        // Fehlt eine Aufnahme, bleibt nur dieser Spruch stumm.
      }
    }));
  }

  setOn(on: boolean): void {
    this.on = on;
    saveText(KEY, on ? '1' : '0');
    if (on) void this.load();
  }

  answer(def: UnitDef, line: Line, volume: number): void {
    const now = performance.now() / 1000;
    if (now - this.last < VOICE_GAP || now < this.busyUntil) return;
    const start = `${speakerOf(def)}-${line}-`;
    const names = [...this.clips.keys()].filter((n) => n.startsWith(start) && n !== this.previous);
    const name = names[Math.floor(Math.random() * names.length)];
    if (!name || !this.say(name, volume * 0.8, VOICE_STYLE[this.country])) return;
    [this.last, this.previous] = [now, name];
  }

  /** Ansagen gehen vor und warten höchstens kurz auf das Ende einer anderen. */
  announce(what: Announcement, volume: number): void {
    const now = performance.now() / 1000;
    if (now - (this.announced.get(what) ?? -999) < (ANNOUNCE.again[what] ?? 4) || this.busyUntil - now > 1.2) return;
    if (this.say(`zentrale-${what}`, volume, 1, Math.max(0, this.busyUntil - now))) this.announced.set(what, now);
  }

  private say(name: string, volume: number, rate: number, delay = 0): boolean {
    const clip = this.clips.get(name);
    if (!this.on || !this.ctx || !this.target || !clip || volume <= 0) return false;
    const source = this.ctx.createBufferSource();
    source.buffer = clip;
    source.playbackRate.value = rate;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(this.target);
    source.start(this.ctx.currentTime + delay);
    if (name.startsWith('zentrale')) this.duck(VOICE_DUCK, this.ctx.currentTime + delay, clip.duration / rate);
    this.busyUntil = performance.now() / 1000 + delay + clip.duration / rate + (name.startsWith('zentrale') ? ANNOUNCE.pause * 0.3 : 0);
    return true;
  }
}
