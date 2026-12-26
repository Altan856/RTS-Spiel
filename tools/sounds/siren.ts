/** Eigene Sirenen für den Warnturm, komplett berechnet: Luftalarm (auf- und abschwellend) und Basisalarm (kurze Stöße). Aufruf: node tools/sounds/siren.ts */
import { execFileSync } from 'node:child_process';

const RATE = 44100;
const OUT = new URL('../../src/assets/ton/', import.meta.url).pathname;

/** Motorsirene: zwei leicht verstimmte Lochscheiben, dadurch der typische schwebende Klang. `pitch`: Drehzahl von 0 bis 1 zur Zeit t. */
function siren(name: string, seconds: number, pitch: (t: number) => number, low: number, high: number): void {
  const out = Buffer.alloc(Math.floor(seconds * RATE) * 4);
  const phases = [0, 0, 0];
  const ratios = [1, 1.2, 0.502];
  let soft = 0;
  for (let i = 0; i < out.length / 4; i++) {
    const t = i / RATE;
    const k = pitch(t);
    const f = low + (high - low) * k;
    let v = 0;
    ratios.forEach((r, j) => {
      phases[j] = (phases[j]! + (f * r) / RATE) % 1;
      const p = phases[j]!;
      // Angerundete Säge: hell genug, um durchzudringen
      v += (Math.sin(p * 2 * Math.PI) + 0.45 * Math.sin(p * 4 * Math.PI) + 0.28 * Math.sin(p * 6 * Math.PI) + 0.15 * Math.sin(p * 10 * Math.PI)) * [0.5, 0.36, 0.2][j]!;
    });
    v += (Math.random() * 2 - 1) * 0.05 * k;
    soft += (v - soft) * 0.45;
    out.writeFloatLE(Math.tanh(soft * 1.5) * Math.min(1, k * 2.2) * Math.min(1, (seconds - t) * 3), i * 4);
  }
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-', '-af', 'aecho=0.8:0.6:90|170|310:0.35|0.25|0.16,highpass=f=160,alimiter=limit=0.85', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '64k', `${OUT}${name}-0.mp3`], { input: out });
}

/** Weiches Hochlaufen und Auslaufen, wie ein Motor. */
const swell = (t: number, up: number, hold: number, down: number): number => (t < 0 ? 0 : t < up ? Math.sin((t / up) * Math.PI * 0.5) : t < up + hold ? 1 : Math.max(0, Math.cos(((t - up - hold) / down) * Math.PI * 0.5)));
siren('luftalarm', 7.6, (t) => Math.max(swell(t, 1.5, 0.5, 1.9), swell(t - 3.3, 1.3, 0.6, 2.2)), 150, 440);
siren('basisalarm', 3.6, (t) => Math.max(...[0, 1.05, 2.1].map((s) => swell(t - s, 0.16, 0.42, 0.35))), 250, 390);
console.log('fertig');
