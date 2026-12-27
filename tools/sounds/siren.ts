/** Eigene Sirenen für den Warnturm, komplett berechnet: Dauersirene (auf- und abschwellend) und Basisalarm (kurze Stöße). Aufruf: node tools/sounds/siren.ts */
import { execFileSync } from 'node:child_process';

const RATE = 44100;
const OUT = new URL('../../src/assets/ton/', import.meta.url).pathname;

/** Motorsirene: zwei leicht verstimmte Lochscheiben, dadurch der typische schwebende Klang. `pitch`: Drehzahl von 0 bis 1 zur Zeit t. */
function siren(name: string, seconds: number, pitch: (t: number) => number, low: number, high: number, lead = 0): void {
  const out = Buffer.alloc(Math.floor(seconds * RATE) * 4);
  const phases = [0, 0, 0];
  const ratios = [1, 1.2, lead ? 0.5 : 0.502];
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
    out.writeFloatLE(Math.tanh(soft * 1.5) * (!lead ? Math.min(1, k * 2.2) * Math.min(1, (seconds - t) * 3) : 1), i * 4);
  }
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-', '-af', `aecho=0.8:0.6:90|170|310:0.35|0.25|0.16,highpass=f=160,alimiter=limit=0.85,atrim=start=${lead}:end=${seconds}`, '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '48k', `${OUT}${name}-0.mp3`], { input: out });
}

/** Weiches Hochlaufen und Auslaufen, wie ein Motor. */
const swell = (t: number, up: number, hold: number, down: number): number => (t < 0 ? 0 : t < up ? Math.sin((t / up) * Math.PI * 0.5) : t < up + hold ? 1 : Math.max(0, Math.cos(((t - up - hold) / down) * Math.PI * 0.5)));
/**
 * Dauertöne je Ländergruppe: ein voller Durchlauf, der nahtlos in sich übergeht. Dafür wird die Tonhöhe so angepasst,
 * dass jede Scheibe in `turn` Sekunden eine ganze Zahl von Schwingungen macht. Eine Sekunde Vorlauf füllt den Nachhall und wird abgeschnitten.
 */
function endless(name: string, turn: number, pitch: (t: number) => number, low: number, high: number): void {
  let mean = 0;
  for (let i = 0; i < 4000; i++) mean += pitch((i / 4000) * turn) / 4000;
  // Vielfaches von 10, weil die Scheiben im Verhältnis 1 : 1,2 : 0,5 laufen
  const cycles = Math.round(((low + (high - low) * mean) * turn) / 10) * 10;
  siren(name, 1 + turn + 0.45, pitch, low, low + (cycles / turn - low) / mean, 1);
}
const wave = (t: number, turn: number): number => 0.5 + 0.5 * Math.sin((t / turn) * 2 * Math.PI);
const ramp = (x: number): number => x * x * (3 - 2 * x);
const part = (t: number, turn: number): number => ((t % turn) + turn) % turn;
// Klassische Motorsirene
endless('l-sirene', 5.2, (t) => 0.24 + 0.76 * wave(t, 5.2), 150, 460);
// Elektronisches Heulen: schnell hoch, langsam herunter
endless('l-sirene2', 3.2, (t) => { const p = part(t, 3.2); return 0.2 + 0.8 * (p < 0.9 ? ramp(p / 0.9) : 1 - ramp((p - 0.9) / 2.3)); }, 260, 760);
// Zweiton, hart umschaltend
endless('l-sirene3', 2.4, (t) => { const p = part(t, 2.4); return p < 1.1 ? 0.95 : p < 1.2 ? 0.95 - 0.45 * ramp((p - 1.1) / 0.1) : p < 2.3 ? 0.5 : 0.5 + 0.45 * ramp((p - 2.3) / 0.1); }, 200, 520);
// Alte Handkurbel: tief, rau und unruhig
endless('l-sirene4', 6, (t) => 0.3 + 0.55 * wave(t, 6) + 0.1 * Math.sin((t / 6) * 2 * Math.PI * 7) * wave(t, 6), 110, 340);
// Kurze, drängende Stöße
endless('l-sirene5', 2.8, (t) => { const p = part(t, 0.7) / 0.7; return 0.35 + 0.65 * (p < 0.7 ? ramp(p / 0.7) : 1 - ramp((p - 0.7) / 0.3)); }, 180, 590);
siren('basisalarm', 3.6, (t) => Math.max(...[0, 1.05, 2.1].map((s) => swell(t - s, 0.16, 0.42, 0.35))), 250, 390);
console.log('fertig');
