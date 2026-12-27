/** Eigene Trommelauftakte je Land, komplett berechnet. Sie eröffnen jeden Kampf. Aufruf: node tools/sounds/drums.ts, braucht ffmpeg. */
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const RATE = 44100;
const OUT = new URL('../../src/assets/musik/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

/** Fell: Grundton mit fallender Tonhöhe, Obertöne und Anschlagsgeräusch. */
interface Skin { tone: number; drop: number; decay: number; hiss: number; bright: number; overtones?: number }
const SKINS: Record<string, Skin> = {
  gross: { tone: 58, drop: 1.9, decay: 0.62, hiss: 0.25, bright: 900 },
  pauke: { tone: 92, drop: 1.15, decay: 0.95, hiss: 0.18, bright: 1500, overtones: 0.45 },
  taiko: { tone: 74, drop: 1.6, decay: 0.55, hiss: 0.5, bright: 2200, overtones: 0.35 },
  holz: { tone: 520, drop: 1.05, decay: 0.05, hiss: 0.5, bright: 5200, overtones: 0.5 },
  davul: { tone: 66, drop: 1.7, decay: 0.42, hiss: 0.35, bright: 1600 },
  rute: { tone: 310, drop: 1.05, decay: 0.07, hiss: 0.9, bright: 6500 },
  dum: { tone: 104, drop: 1.45, decay: 0.3, hiss: 0.25, bright: 1800, overtones: 0.3 },
  tek: { tone: 430, drop: 1.05, decay: 0.09, hiss: 0.8, bright: 7200, overtones: 0.6 },
  bass: { tone: 122, drop: 1.35, decay: 0.3, hiss: 0.3, bright: 2000, overtones: 0.4 },
  slap: { tone: 610, drop: 1.1, decay: 0.08, hiss: 1, bright: 6000, overtones: 0.5 },
  surdo: { tone: 64, drop: 1.3, decay: 0.7, hiss: 0.15, bright: 800 },
  schelle: { tone: 0, drop: 1, decay: 0.05, hiss: 1.1, bright: 9500 },
  snare: { tone: 205, drop: 1.2, decay: 0.13, hiss: 1.5, bright: 7800, overtones: 0.4 },
  stahl: { tone: 178, drop: 1.0, decay: 0.7, hiss: 0.6, bright: 5000, overtones: 1.2 },
  gong: { tone: 96, drop: 0.98, decay: 3.2, hiss: 0.25, bright: 3000, overtones: 1.3 },
};

let seed = 1;
const noise = (): number => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2147483648 - 1;
};

function hit(out: Float32Array, at: number, skin: Skin, gain: number): void {
  const start = Math.floor(at * RATE);
  const long = Math.floor(Math.min(4, skin.decay * 5) * RATE);
  let [phase, low] = [0, 0];
  const pass = 1 - Math.exp((-2 * Math.PI * skin.bright) / RATE);
  const tune = 0.985 + noise() * 0.012;
  for (let i = 0; i < long && start + i < out.length; i++) {
    const t = i / RATE;
    phase += (2 * Math.PI * skin.tone * tune * (1 + (skin.drop - 1) * Math.exp(-t * 26))) / RATE;
    const body = (0.7 * Math.exp(-t / (skin.decay * 0.22)) + 0.3 * Math.exp(-t / (skin.decay * 0.7))) * (Math.sin(phase + 0.9) + (skin.overtones ?? 0.15) * (Math.sin(phase * 1.593 + 0.4) * Math.exp(-t * 7) + 0.6 * Math.sin(phase * 2.296 + 1.1) * Math.exp(-t * 12)));
    low += (noise() - low) * pass;
    // Schlägel auf Fell: ein kurzer harter Knall, dann das Rauschen des Fells
    const attack = skin.hiss * (low * 1.6 * Math.exp(-t / (skin.decay * 0.2 + 0.012)) + noise() * 0.9 * Math.exp(-t / 0.0035));
    out[start + i]! += (skin.tone ? body : 0) * gain + attack * gain;
  }
}

/** Muster: Schlagfolge in Achteln oder Sechzehnteln. Großbuchstabe = Akzent, Punkt = Pause. */
interface Beat { bpm: number; steps: number; lines: Record<string, string>; roll?: [string, number] }
const BEATS: Record<string, Beat> = {
  marsch: { bpm: 126, steps: 4, lines: { gross: 'X...x...X...x...X...x...X...X.X.X', snare: 'XxxxXxxxXxxxXxXxXxxxXxxxXxXxXXXXX', pauke: 'X.......X.......X.......X...X...X' } },
  pauken: { bpm: 112, steps: 4, lines: { gross: 'X..xX...X..xX...X..xX...X.X.X.X.X', pauke: 'X..xX.x.X..xX.x.X..xX.x.XxXxXxXxX', stahl: '....X.......X.......X.......X...X' } },
  taiko: { bpm: 118, steps: 4, lines: { taiko: 'X..x..X.X..x..X.X..x..X.XxXxXXXXX', holz: 'x.xxx.xxx.xxx.xxx.xxx.xxx.x.x.x.X', gross: 'X.......X.......X.......X...X...X' } },
  gong: { bpm: 122, steps: 4, lines: { gong: 'X...............X...............X', taiko: 'XxxXxxXxXxxXxxXxXxxXxxXxXXXXXXXXX', holz: '..x...x...x...x...x...x.x.x.x.x.X' } },
  davul: { bpm: 132, steps: 4, lines: { davul: 'X..X..X.X.X.X..X..X.X.X.X..XX.XXX', rute: '.xx.xx.x.x.x.xx.xx.x.x.x.xx..x.xX', schelle: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.X' } },
  darbuka: { bpm: 124, steps: 4, lines: { dum: 'XX..X...XX..X...XX..X...X.X.X.X.X', tek: '..xxx.xx..xxx.xx..xxx.xxxxxxxxxxX', gross: 'X...X...X...X...X...X...X...X...X' } },
  dhol: { bpm: 138, steps: 4, lines: { bass: 'X..X.X..X..X.X..X..X.X..X.XXX.XXX', tek: 'xxXxxxXxxxXxxxXxxxXxxxXxXxXxXxXxX', gross: 'X.......X.......X.......X...X...X' } },
  djembe: { bpm: 128, steps: 4, lines: { bass: 'X...X.x.X...X.x.X...X.x.X.X.X.X.X', slap: '..Xx..Xx..Xx..Xx..Xx..XxxXxXxXxXX', gross: 'X.....X.X.....X.X.....X.X...X...X' } },
  samba: { bpm: 130, steps: 4, lines: { surdo: 'x...X...x...X...x...X...X.X.X.X.X', snare: 'XxxXxxXxxXxxXxXxXxxXxxXxxXXxXXxXX', schelle: 'XxXxXxXxXxXxXxXxXxXxXxXxXxXxXxXxX', tek: 'X.X..X.X.X.XX.X.X.X..X.X.X.XX.X.X' } },
  industrie: { bpm: 116, steps: 4, lines: { gross: 'X..X..X.X..X..X.X..X..X.XXXXXXXXX', stahl: '....X.......X.......X...X...X...X', snare: '....X.......X.......X.....XxXxXxX' } },
};

for (const [name, { bpm, steps, lines }] of Object.entries(BEATS)) {
  seed = name.length * 7919 + bpm;
  const step = 60 / bpm / steps;
  const out = new Float32Array(Math.ceil((33 * step + 2.2) * RATE));
  for (const [skin, line] of Object.entries(lines)) [...line].forEach((c, i) => {
    if (c === '.') return;
    // Menschlich: kleine Abweichungen, zum Ende hin lauter
    hit(out, Math.max(0, i * step + noise() * 0.004), SKINS[skin]!, (c === 'X' ? 1 : 0.45) * (0.7 + (i / 33) * 0.4) * (0.94 + noise() * 0.06));
  });
  const data = Buffer.alloc(out.length * 4);
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  out.forEach((v, i) => data.writeFloatLE(Math.tanh((v / peak) * 1.7) * 0.85, i * 4));
  // Ein wenig Raum, damit es nach Schlachtfeld klingt und nicht nach Studio
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-', '-af', 'aecho=0.8:0.5:43|71|113:0.28|0.2|0.13,bass=g=4:f=80,acompressor=threshold=-20dB:ratio=3:attack=12:release=90:makeup=3,alimiter=limit=0.9,afade=t=out:st=' + (out.length / RATE - 0.6).toFixed(2) + ':d=0.6', '-ar', String(RATE), '-c:a', 'libmp3lame', '-b:a', '96k', `${OUT}auftakt-${name}.mp3`], { input: data });
  console.log(name, (out.length / RATE).toFixed(1), 's');
}
