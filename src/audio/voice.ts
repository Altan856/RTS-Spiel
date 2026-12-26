/** Funkstimmen über die Sprachausgabe des Geräts. Nur Stimmen, die ohne Internet laufen. Fehlt eine deutsche, bleibt es still. */
import { loadText, saveText } from '../app/storage';
import type { CountryType } from '../data/countries';
import type { UnitDef } from '../data/units';
import { type Line, type Speaker, VOICE_GAP, VOICE_STYLE, VOICES } from '../data/voices';

const KEY = 'rts-stimmen';

const speakerOf = (def: UnitDef): Speaker =>
  def.armor === 'ship' ? 'schiff' : def.armor === 'air' ? 'flieger' : !def.weapon && def.armor === 'vehicle' ? 'arbeiter' : def.armor === 'infantry' ? 'soldat' : 'fahrzeug';

export class Voice {
  on = loadText(KEY) !== '0';
  country: CountryType = 'usa';
  private last = -99;
  private previous = '';
  private readonly synth = 'speechSynthesis' in window ? window.speechSynthesis : null;

  get available(): boolean {
    return this.pick() !== null;
  }

  setOn(on: boolean): void {
    this.on = on;
    saveText(KEY, on ? '1' : '0');
    if (!on) this.synth?.cancel();
  }

  answer(def: UnitDef, line: Line, volume: number): void {
    const now = performance.now() / 1000;
    if (now - this.last < VOICE_GAP) return;
    const lines = VOICES[speakerOf(def)][line].filter((l) => l !== this.previous);
    const text = lines[Math.floor(Math.random() * lines.length)];
    if (text && this.say(text, volume)) this.last = now;
  }

  private say(text: string, volume: number): boolean {
    const voice = this.pick();
    if (!this.on || !this.synth || !voice || volume <= 0 || this.synth.speaking) return false;
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.volume = Math.min(1, volume);
    ({ pitch: u.pitch, rate: u.rate } = VOICE_STYLE[this.country]);
    this.synth.speak(u);
    this.previous = text;
    return true;
  }

  private pick(): SpeechSynthesisVoice | null {
    return this.synth?.getVoices().find((v) => v.localService && v.lang.toLowerCase().startsWith('de')) ?? null;
  }
}
