/**
 * Lädt die Aufnahmen, schneidet einzelne Klänge heraus und schreibt sie als MP3 nach `src/assets/ton/`.
 * Aufruf: node tools/sounds/build.ts <Zwischenspeicher> [Name …]. Braucht ffmpeg.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { CLIPS, type Clip, type Source } from './clips.ts';
import { layered } from './mix.ts';

const OUT = new URL('../../src/assets/ton/', import.meta.url).pathname;
const RATE = 44100;
const [cache = '/tmp/ton', ...only] = process.argv.slice(2);
mkdirSync(cache, { recursive: true });
mkdirSync(OUT, { recursive: true });

const lists = new Map<string, { name: string; size: string }[]>();
async function fetchSource({ item, file }: Source): Promise<string> {
  if (!lists.has(item)) {
    const known = `${cache}/${item}.json`;
    if (!existsSync(known)) writeFileSync(known, Buffer.from(await (await fetch(`https://archive.org/metadata/${item}`)).arrayBuffer()));
    lists.set(item, JSON.parse(readFileSync(known, 'utf8')).files);
  }
  const hits = lists.get(item)!.filter((f) => f.name.includes(file) && /\.(wav|flac)$/i.test(f.name));
  const hit = hits.sort((a, b) => a.name.length - b.name.length)[0];
  if (!hit) throw new Error(`Nicht gefunden: ${item} / ${file}`);
  const path = `${cache}/${hit.name.replace(/[^\w.-]+/g, '_')}`;
  if (!existsSync(path) || readFileSync(path).length !== Number(hit.size)) {
    const url = `https://archive.org/download/${item}/${hit.name.split('/').map(encodeURIComponent).join('/')}`;
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    writeFileSync(path, Buffer.from(await r.arrayBuffer()));
  }
  return path;
}

function decode(path: string, filter = 'anull'): Float32Array {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', path, '-af', filter, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
}

/** Lauteste Einsätze: Stelle in Samples und Stärke. */
function onsets(x: Float32Array, gap: number): { at: number; level: number }[] {
  const hop = Math.round(RATE * 0.004);
  const env = Array.from({ length: Math.floor(x.length / hop) }, (_, i) => {
    let s = 0;
    for (let k = i * hop; k < (i + 1) * hop; k++) s += x[k]! ** 2;
    return Math.sqrt(s / hop);
  });
  const wait = Math.max(1, Math.round((gap * RATE) / hop));
  const order = env.map((level, i) => ({ i, level })).sort((a, b) => b.level - a.level);
  const found: { at: number; level: number }[] = [];
  const used: number[] = [];
  for (const { i, level } of order) {
    if (found.length > 40 || level < order[0]!.level * 0.22) break;
    if (used.some((u) => Math.abs(u - i) < wait)) continue;
    used.push(i);
    // Vom lautesten Punkt zurück bis dahin, wo es noch leise war
    let k = i;
    while (k > 0 && i - k < 20 && env[k - 1]! > level * 0.12) k--;
    found.push({ at: k * hop, level });
  }
  return found;
}

function shape(x: Float32Array, from: number, c: Clip): Float32Array {
  const n = Math.round(c.seconds * RATE);
  const start = Math.max(0, from - Math.round(RATE * (c.lead ?? 0.002)));
  const y = new Float32Array(n);
  let peak = 1e-6;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(x[start + i] ?? 0));
  for (let i = 0; i < n; i++) y[i] = (x[start + i] ?? 0) / peak;
  if (c.thump) {
    const [f0, f1, seconds, gain] = c.thump;
    let phase = 0;
    for (let i = 0; i < Math.min(n, seconds * RATE * 2.2); i++) {
      const t = i / RATE;
      phase += (2 * Math.PI * (f1 + (f0 - f1) * Math.exp((-t / seconds) * 3.2))) / RATE;
      y[i]! += Math.sin(phase) * gain * Math.min(1, t / 0.003) * Math.exp((-t / seconds) * 2.4);
    }
  }
  const drive = c.drive ?? 1;
  let top = 1e-6;
  for (let i = 0; i < n; i++) {
    y[i] = Math.tanh(y[i]! * drive);
    if (c.fadeIn) y[i]! *= Math.min(1, i / (c.fadeIn * RATE)) ** 1.5;
    if (!c.loop) y[i]! *= Math.min(1, ((n - i) / n) * 2.2) ** 1.6;
    top = Math.max(top, Math.abs(y[i]!));
  }
  for (let i = 0; i < n; i++) y[i]! *= ((c.peak ?? 1) * 0.94) / top;
  return y;
}

/** Schleife: Ende in den Anfang überblenden, außen etwas Vorlauf und Nachlauf, weil MP3 den Anfang verschiebt. */
function looped(x: Float32Array, c: Clip): Float32Array {
  const n = Math.round(c.seconds * RATE);
  const cross = Math.round(RATE * 0.8);
  const from = Math.round((c.start?.[0] ?? 0) * RATE);
  const raw = shape(x, from, { ...c, seconds: c.seconds + 0.8 });
  const body = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const k = Math.min(1, i / cross);
    body[i] = raw[i]! * Math.sqrt(k) + (i < cross ? raw[n + i]! * Math.sqrt(1 - k) : 0);
  }
  const pad = Math.round(RATE * 0.2);
  return Float32Array.from({ length: n + 2 * pad }, (_, i) => body[(i - pad + n) % n]!);
}

/** Aufnahme ab dem Einsatz, mit den Schichten aus `mix.ts`. Mono, solange nicht `stereo` verlangt ist. */
function mixed(x: Float32Array, from: number, c: Clip, take: number): { x: Float32Array; channels: 1 | 2 } {
  const n = Math.round(c.seconds * RATE);
  const cut = Float32Array.from({ length: n }, (_, i) => x[from + i] ?? 0);
  const [l, r] = layered(cut, c.mix!, take * 31 + c.name.length * 7 + c.name.charCodeAt(0));
  const peak = c.peak ?? 1;
  if (c.stereo) return { x: Float32Array.from({ length: n * 2 }, (_, i) => (i % 2 ? r : l)[i >> 1]! * peak), channels: 2 };
  return { x: l.map((v, i) => ((v + r[i]!) / 2) * peak), channels: 1 };
}

function write(name: string, x: Float32Array, rate: string, channels = 1): number {
  const path = `${OUT}${name}.mp3`;
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', String(channels), '-i', '-', '-c:a', 'libmp3lame', '-b:a', rate, '-map_metadata', '-1', path], { input: Buffer.from(x.buffer) });
  return readFileSync(path).length;
}

let total = 0;
for (const c of CLIPS) {
  if (only.length && !only.includes(c.name)) continue;
  try {
    const takes: { x: Float32Array; at: number; level: number }[] = [];
    const paths = await Promise.all(c.from.map(fetchSource));
    for (const [i, path] of paths.entries()) {
      const skip = c.start ? 0 : Math.round((c.from[i]!.skip ?? 0) * RATE);
      const x = decode(path, c.filter).subarray(skip);
      if (c.start) takes.push(...c.start.map((s) => ({ x, at: s * RATE, level: 1 })));
      else {
        // Jede Aufnahme trägt etwa gleich viele Varianten bei
        const share = Math.ceil(c.takes / paths.length);
        takes.push(...onsets(x, c.gap ?? 1).filter((o) => o.at + c.seconds * RATE * 0.5 < x.length).slice(0, share).map((o) => ({ x, ...o })));
      }
    }
    for (const f of readdirSync(OUT)) if (f.startsWith(`${c.name}-`) && /-\d\.mp3$/.test(f)) rmSync(OUT + f);
    let bytes = 0;
    if (c.mix) takes.slice(0, c.takes).forEach((t, i) => {
      const { x, channels } = mixed(t.x, t.at, c, i);
      bytes += write(`${c.name}-${i}`, x, channels === 2 ? '112k' : '80k', channels);
    });
    else takes.slice(0, c.takes).forEach((t, i) => (bytes += write(`${c.name}-${i}`, c.loop ? looped(t.x, c) : shape(t.x, t.at, c), c.loop ? '56k' : '80k')));
    total += bytes;
    console.log(`${c.name}: ${Math.min(takes.length, c.takes)} × ${c.seconds} s, ${(bytes / 1000).toFixed(0)} kB, bei ${takes.slice(0, c.takes).map((t) => (t.at / RATE).toFixed(2)).join(' ')}`);
  } catch (e) {
    console.log(`${c.name}: FEHLER ${(e as Error).message}`);
  }
}
console.log(`fertig, ${(total / 1e6).toFixed(2)} MB`);
