/** Lädt die Musikstücke aus `src/data/music.ts`, gleicht die Lautheit an und legt sie nach `src/assets/musik/`. Aufruf: node tools/sounds/music.ts <Zwischenspeicher>. Stücke von opengameart.org liegen dort schon als `musik-<Name>.mp3`, geladen wird nur, was noch fehlt. */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { type Track, TRACKS } from '../../src/data/music.ts';

const OUT = new URL('../../src/assets/musik/', import.meta.url).pathname;
const [cache = '/tmp/ton'] = process.argv.slice(2);
mkdirSync(cache, { recursive: true });
mkdirSync(OUT, { recursive: true });
const urlOf = (name: string, t: Track): string =>
  name === 'mars' ? 'https://archive.org/download/Holst-ThePlanets/Marte.mp3' : `https://incompetech.com/music/royalty-free/mp3-royaltyfree/${encodeURIComponent(t.title)}.mp3`;

let total = 0;
for (const [name, t] of Object.entries(TRACKS) as [string, Track][]) {
  const raw = `${cache}/musik-${name}.mp3`;
  if (existsSync(`${OUT}${name}.mp3`)) continue;
  if (!existsSync(raw)) {
    if (t.source.includes('opengameart')) {
      console.log(`${name}: bitte von ${t.source} nach ${raw} laden`);
      continue;
    }
    const r = await fetch(urlOf(name, t));
    const data = Buffer.from(await r.arrayBuffer());
    // MP3 beginnt mit „ID3“ oder einem Rahmenkopf
    if (!r.ok || !(data.subarray(0, 3).toString() === 'ID3' || data[0] === 0xff)) {
      console.log(`${name}: FEHLER ${r.status}, keine MP3-Datei`);
      continue;
    }
    writeFileSync(raw, data);
  }
  const length = t.seconds ?? Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', raw]).toString());
  const out = `${OUT}${name}.mp3`;
  if (!existsSync(out)) {
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(t.from ?? 0), '-t', String(length), '-i', raw, '-af', `loudnorm=I=-16:TP=-1.5:LRA=11,afade=t=in:d=0.4,afade=t=out:st=${(length - 3.5).toFixed(1)}:d=3.5`, '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '88k', '-joint_stereo', '1', '-map_metadata', '-1', out]);
  }
  const bytes = readFileSync(out).length;
  total += bytes;
  console.log(`${name}: ${t.title}, ${length.toFixed(0)} s, ${(bytes / 1e6).toFixed(2)} MB`);
}
console.log(`fertig, ${(total / 1e6).toFixed(1)} MB`);
