/**
 * Jubel der Bewohner bei der Siegesparade: viele Rufe der freien Stimme „Thorsten“ (CC0) in verschiedenen Tonlagen übereinander, dazu berechneter Applaus und Pfiffe.
 * Aufruf: node tools/sounds/crowd.ts <python mit piper-tts> <de_DE-thorsten_emotional-medium.onnx>, braucht ffmpeg.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const [python, model] = process.argv.slice(2);
const RATE = 44100;
const SECONDS = 15;
const OUT = new URL('../../src/assets/ton/jubel-0.mp3', import.meta.url).pathname;
const temp = mkdtempSync(`${tmpdir()}/jubel-`);
const SHOUTS = ['Hurra!', 'Jaaaa!', 'Juhuuu!', 'Bravo!', 'Sieg!', 'Wir haben gewonnen!', 'Jawohl!', 'Woooo!', 'Endlich Frieden!', 'Hoch! Hoch! Hoch!'];

let seed = 7;
const rnd = (): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const decode = (file: string, pitch: number): Float32Array => {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-af', `asetrate=${Math.round(22050 * pitch)},aresample=${RATE},silenceremove=start_periods=1:start_threshold=-45dB`, '-f', 'f32le', '-ac', '1', '-'], { maxBuffer: 1 << 28 });
  return new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
};

// Jeder Ruf in zwei Stimmungen, daraus viele Leute mit eigener Tonlage
const takes: Float32Array[] = [];
SHOUTS.forEach((text, i) => {
  for (const mood of [1, 6]) {
    const wav = `${temp}/${i}-${mood}.wav`;
    execFileSync(python!, ['-m', 'piper', '-m', model!, '--speaker', String(mood), '--noise-scale', '0.9', '--noise-w-scale', '0.9', '--length-scale', '1.15', '-f', wav], { input: text, stdio: ['pipe', 'ignore', 'ignore'] });
    for (const pitch of [0.86, 1, 1.22, 1.45, 1.62]) takes.push(decode(wav, pitch));
  }
});

const mix = new Float32Array(RATE * SECONDS);
/** Wie laut die Menge ist: schwillt an, bleibt und klingt aus. */
const swell = (t: number): number => Math.min(1, 0.25 + t / 1.6) * Math.min(1, (SECONDS - t) / 3) * (0.82 + 0.18 * Math.sin(t * 1.7));
for (let n = 0; n < 420; n++) {
  const take = takes[Math.floor(rnd() * takes.length)]!;
  const start = Math.floor(rnd() * (SECONDS - 1) * RATE);
  const near = rnd() < 0.12 ? 0.34 : 0.05 + rnd() * 0.11;
  // Weiter weg heißt dumpfer
  let low = 0;
  const pass = near > 0.3 ? 0.9 : 0.16 + near * 1.5;
  for (let i = 0; i < take.length && start + i < mix.length; i++) {
    low += (take[i]! - low) * pass;
    mix[start + i]! += low * near * swell((start + i) / RATE);
  }
}
// Applaus: viele kurze Klatscher
for (let n = 0; n < 5200; n++) {
  const start = Math.floor(rnd() * (SECONDS - 0.2) * RATE);
  const [gain, tone, fall] = [(0.012 + rnd() * 0.045) * swell(start / RATE), 0.25 + rnd() * 0.4, 0.004 + rnd() * 0.006];
  let low = 0;
  for (let i = 0; i < RATE * 0.04 && start + i < mix.length; i++) {
    low += (rnd() * 2 - 1 - low) * tone;
    mix[start + i]! += low * gain * Math.exp(-i / RATE / fall);
  }
}
// Ein paar Pfiffe
for (let n = 0; n < 7; n++) {
  const start = Math.floor((0.8 + rnd() * (SECONDS - 4)) * RATE);
  const [base, long, gain] = [1900 + rnd() * 900, 0.35 + rnd() * 0.3, 0.02 + rnd() * 0.02];
  let phase = 0;
  for (let i = 0; i < long * RATE; i++) {
    const t = i / RATE / long;
    phase += (2 * Math.PI * (base + 700 * Math.sin(t * Math.PI) + 40 * Math.sin(i / 300))) / RATE;
    mix[start + i]! += Math.sin(phase) * gain * Math.sin(t * Math.PI);
  }
}
writeFileSync(`${temp}/mix.raw`, Buffer.from(mix.buffer));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', `${temp}/mix.raw`, '-af', 'highpass=f=120,aecho=0.8:0.5:45|110:0.25|0.14,loudnorm=I=-17:TP=-2:LRA=9,afade=t=in:d=0.25,afade=t=out:st=13:d=2', '-ar', '32000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '64k', '-map_metadata', '-1', OUT]);
rmSync(temp, { recursive: true, force: true });
console.log(OUT, readFileSync(OUT).length);
