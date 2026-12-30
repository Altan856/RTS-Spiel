/**
 * Spricht alle Funksprüche und Ansagen aus `src/data/voices.ts` mit der freien Stimme „Thorsten“ (CC0) und legt sie nach `src/assets/stimmen/`.
 * Aufruf: node tools/sounds/voices.ts <python mit piper-tts> <de_DE-thorsten_emotional-medium.onnx> [nur Namen, die so beginnen]
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { ANNOUNCER, type Line, type Speaker, VOICES } from '../../src/data/voices.ts';

const [python, model, only] = process.argv.slice(2);
const OUT = new URL('../../src/assets/stimmen/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const temp = mkdtempSync(`${tmpdir()}/stimmen-`);
/** Gefühle des Modells. */
const [ANGRY, NEUTRAL, SURPRISED, WHISPER] = [1, 4, 6, 7];

/** Funk: schmales Band, gestaucht, leicht übersteuert, mit Knacken davor und danach. */
const RADIO = 'acompressor=threshold=-24dB:ratio=6:attack=3:release=60:makeup=8,acrusher=bits=10:mix=0.08:mode=log';
interface Character {
  /** Tonlagen, reihum je Spruch: So klingt ein Trupp nach mehreren Leuten. */
  pitch: readonly number[];
  pace: number;
  filter: string;
  radio: boolean;
  /** Was man hinter der Stimme hört: Schleife aus `src/assets/ton/`, Pegel in Dezibel, Filter. */
  behind?: [loop: string, level: number, filter: string];
}
const SOUND: Record<Speaker | 'zentrale', Character> = {
  soldat: { pitch: [0.99, 0.91, 1.07], pace: 1.06, filter: `highpass=f=230,lowpass=f=4600,${RADIO}`, radio: true, behind: ['l-front', -25, 'highpass=f=200'] },
  fahrzeug: { pitch: [0.89, 0.95], pace: 1.02, filter: `highpass=f=170,lowpass=f=4100,${RADIO}`, radio: true, behind: ['l-panzer', -21, 'highpass=f=160,lowpass=f=1500'] },
  flieger: { pitch: [1.02, 1.09], pace: 1.09, filter: `highpass=f=380,lowpass=f=3500,${RADIO},tremolo=f=9:d=0.07`, radio: true, behind: ['l-duese', -22, 'highpass=f=500,lowpass=f=3600'] },
  schiff: { pitch: [0.85, 0.9], pace: 0.99, filter: 'highpass=f=110,lowpass=f=5600,acompressor=threshold=-22dB:ratio=4:makeup=6,aecho=0.85:0.5:42|80:0.22|0.12', radio: false, behind: ['l-brandung', -22, 'highpass=f=150'] },
  traeger: { pitch: [0.95], pace: 1.02, filter: 'highpass=f=280,lowpass=f=4200,acompressor=threshold=-24dB:ratio=6:makeup=8,aecho=0.9:0.6:95|210:0.2|0.12', radio: false, behind: ['l-duese', -25, 'highpass=f=250'] },
  arbeiter: { pitch: [1.1, 1.02], pace: 1.12, filter: 'highpass=f=160,acompressor=threshold=-20dB:ratio=3:makeup=4', radio: false, behind: ['l-laster', -23, 'highpass=f=150'] },
  spezial: { pitch: [0.93], pace: 1.02, filter: `highpass=f=200,lowpass=f=5200,${RADIO}`, radio: true },
  zentrale: { pitch: [0.95], pace: 1.06, filter: 'highpass=f=110,acompressor=threshold=-24dB:ratio=5:makeup=7,treble=g=3:f=3800,aecho=0.85:0.55:28|61:0.22|0.13', radio: false },
};

function speak(name: string, text: string, who: keyof typeof SOUND, mood: number, index = 0): number {
  const { pitch: pitches, pace, filter, radio, behind } = SOUND[who];
  const pitch = pitches[index % pitches.length]!;
  const raw = `${temp}/${name}.wav`;
  execFileSync(python!, ['-m', 'piper', '-m', model!, '--speaker', String(mood), '--noise-scale', '0.5', '--noise-w-scale', '0.333', '-f', raw], { input: text, stdio: ['pipe', 'ignore', 'ignore'] });
  const voice = `[0:a]adelay=70,asetrate=22050*${pitch},aresample=44100,atempo=${(pace / pitch).toFixed(3)},${filter},loudnorm=I=-15:TP=-1.5:LRA=7,aresample=44100[s]`;
  // Der Hintergrund läuft genau so lange wie der Spruch und blendet an beiden Enden weich
  const scene = behind ? `${voice};[1:a]${behind[2]},loudnorm=I=-15:TP=-2,volume=${behind[1]}dB,aresample=44100,afade=t=in:d=0.12[b];[s][b]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.9[v]` : `${voice};[s]anull[v]`;
  const click = (n: number, long: number): string => `anoisesrc=d=${long}:c=white:a=0.13:r=44100:seed=${n},highpass=f=900,lowpass=f=3600,afade=t=out:st=${long / 3}:d=${(long * 2) / 3}[k${n}]`;
  const graph = radio ? `${scene};${click(1, 0.05)};${click(2, 0.11)};[k1][v][k2]concat=n=3:v=0:a=1[o]` : `${scene};[v]areverse,afade=t=in:d=0.09,areverse,apad=pad_dur=0.12[o]`;
  const file = `${OUT}${name}.mp3`;
  const second = behind ? ['-ss', String(0.4 + index * 0.9), '-i', new URL(`../../src/assets/ton/${behind[0]}-0.mp3`, import.meta.url).pathname] : [];
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', raw, ...second, '-filter_complex', graph, '-map', '[o]', '-ac', '1', '-ar', '32000', '-c:a', 'libmp3lame', '-b:a', '48k', '-map_metadata', '-1', file]);
  return statSync(file).size;
}

/** Stimmung: im Angriff scharf, unter Beschuss erschrocken, Einzelkämpfer flüstern. */
const mood = (who: Speaker, line: Line): number => (who === 'spezial' ? (line === 'treffer' ? SURPRISED : WHISPER) : line === 'treffer' ? (who === 'soldat' || who === 'arbeiter' ? SURPRISED : ANGRY) : line === 'angriff' && who !== 'arbeiter' ? ANGRY : NEUTRAL);

let total = 0;
let count = 0;
for (const [who, lines] of Object.entries(VOICES) as [Speaker, Record<Line, readonly string[]>][])
  for (const [line, texts] of Object.entries(lines) as [Line, readonly string[]][])
    texts.forEach((text, i) => {
if (!only || `${who}-${line}-${i}`.startsWith(only)) total += speak(`${who}-${line}-${i}`, text, who, mood(who, line), i);
      if (!only || `${who}-${line}-${i}`.startsWith(only)) count++;
    });
for (const [name, text] of Object.entries(ANNOUNCER)) {
  if (!only || `zentrale-${name}`.startsWith(only)) total += speak(`zentrale-${name}`, text, 'zentrale', NEUTRAL);
  if (!only || `zentrale-${name}`.startsWith(only)) count++;
}
rmSync(temp, { recursive: true });
console.log(`${count} Sprüche, ${(total / 1e6).toFixed(2)} MB`);
