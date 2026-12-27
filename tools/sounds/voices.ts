/**
 * Spricht alle Funksprüche und Ansagen aus `src/data/voices.ts` mit der freien Stimme „Thorsten“ (CC0) und legt sie nach `src/assets/stimmen/`.
 * Aufruf: node tools/sounds/voices.ts <python mit piper-tts> <de_DE-thorsten_emotional-medium.onnx>
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { ANNOUNCER, type Line, type Speaker, VOICES } from '../../src/data/voices.ts';

const [python, model] = process.argv.slice(2);
const OUT = new URL('../../src/assets/stimmen/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const temp = mkdtempSync(`${tmpdir()}/stimmen-`);
/** Gefühle des Modells. */
const [ANGRY, NEUTRAL] = [1, 4];

/** Tonhöhe, Tempo und Klang je Sprecher. Funk: schmales Band, gestaucht, leicht übersteuert, mit Knacken davor und danach. */
const RADIO = 'acompressor=threshold=-24dB:ratio=6:attack=3:release=60:makeup=8,acrusher=bits=10:mix=0.08:mode=log';
const SOUND: Record<Speaker | 'zentrale', { pitch: number; pace: number; filter: string; radio: boolean }> = {
  soldat: { pitch: 0.99, pace: 1.05, filter: `highpass=f=230,lowpass=f=4600,${RADIO}`, radio: true },
  fahrzeug: { pitch: 0.95, pace: 1.02, filter: `highpass=f=190,lowpass=f=4300,${RADIO}`, radio: true },
  flieger: { pitch: 1.02, pace: 1.05, filter: `highpass=f=330,lowpass=f=4000,${RADIO}`, radio: true },
  schiff: { pitch: 0.92, pace: 1, filter: 'highpass=f=110,lowpass=f=6000,acompressor=threshold=-22dB:ratio=4:makeup=6,aecho=0.85:0.5:42|80:0.2|0.1', radio: false },
  arbeiter: { pitch: 1.07, pace: 1.12, filter: 'highpass=f=160,acompressor=threshold=-20dB:ratio=3:makeup=4', radio: false },
  zentrale: { pitch: 0.95, pace: 1.06, filter: 'highpass=f=110,acompressor=threshold=-24dB:ratio=5:makeup=7,treble=g=3:f=3800,aecho=0.85:0.55:28|61:0.22|0.13', radio: false },
};

function speak(name: string, text: string, who: keyof typeof SOUND, mood: number): number {
  const { pitch, pace, filter, radio } = SOUND[who];
  const raw = `${temp}/${name}.wav`;
  execFileSync(python!, ['-m', 'piper', '-m', model!, '--speaker', String(mood), '--noise-scale', '0.5', '--noise-w-scale', '0.333', '-f', raw], { input: text, stdio: ['pipe', 'ignore', 'ignore'] });
  const voice = `[0:a]adelay=70,asetrate=22050*${pitch},aresample=44100,atempo=${(pace / pitch).toFixed(3)},${filter},loudnorm=I=-15:TP=-1.5:LRA=7,aresample=44100[v]`;
  const click = (n: number, long: number): string => `anoisesrc=d=${long}:c=white:a=0.13:r=44100:seed=${n},highpass=f=900,lowpass=f=3600,afade=t=out:st=${long / 3}:d=${(long * 2) / 3}[k${n}]`;
  const graph = radio ? `${voice};${click(1, 0.05)};${click(2, 0.11)};[k1][v][k2]concat=n=3:v=0:a=1[o]` : `${voice};[v]apad=pad_dur=0.12[o]`;
  const file = `${OUT}${name}.mp3`;
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-filter_complex', graph, '-map', '[o]', '-ac', '1', '-ar', '32000', '-c:a', 'libmp3lame', '-b:a', '40k', '-map_metadata', '-1', file]);
  return statSync(file).size;
}

let total = 0;
let count = 0;
for (const [who, lines] of Object.entries(VOICES) as [Speaker, Record<Line, readonly string[]>][])
  for (const [line, texts] of Object.entries(lines) as [Line, readonly string[]][])
    texts.forEach((text, i) => {
      total += speak(`${who}-${line}-${i}`, text, who, who === 'soldat' && line === 'angriff' ? ANGRY : NEUTRAL);
      count++;
    });
for (const [name, text] of Object.entries(ANNOUNCER)) {
  total += speak(`zentrale-${name}`, text, 'zentrale', NEUTRAL);
  count++;
}
rmSync(temp, { recursive: true });
console.log(`${count} Sprüche, ${(total / 1e6).toFixed(2)} MB`);
