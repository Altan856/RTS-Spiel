/** Die Schlacht im Zeitraffer: Karte mit allen Truppen, darunter die Stärke beider Seiten, daneben die größten Gefechte zum Anspringen. */
import { type Clash, KINDS, PER_UNIT, Recorder } from '../app/recorder';
import { REPLAY } from '../data/replay';
import { TEAM_COLORS } from '../data/teamColors';
import type { MapType } from '../data/map';
import { WORLD } from '../map/terrain';
import { clamp, lerp } from '../core/math';
import type { Team } from '../sim/types';
import { byId, setText } from './dom';
import { mapPicture } from './setup';

export interface ReplayInfo { map: MapType; colors: readonly (keyof typeof TEAM_COLORS)[]; names: readonly string[]; end: number }

const clock = (t: number): string => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export class ReplayPage {
  private info: ReplayInfo | null = null;
  private time = 0;
  private playing = false;
  private last = 0;
  private clashes: Clash[] = [];
  private readonly picture = new Image();
  /** Spielsekunden je echter Sekunde. */
  private pace = 1;

  constructor(private readonly tape: Recorder) {
    byId('rePlay').onclick = () => (this.playing ? this.pause() : this.play());
    const seek = byId<HTMLInputElement>('reSeek');
    seek.oninput = () => {
      this.pause();
      this.time = Number(seek.value);
      this.draw();
    };
    byId('reClashes').onclick = (e) => {
      const i = (e.target as HTMLElement).closest<HTMLElement>('[data-i]')?.dataset.i;
      if (i === undefined) return;
      this.time = Math.max(0, this.clashes[Number(i)]!.time - REPLAY.clash.lead);
      this.play();
    };
    const graph = byId<HTMLCanvasElement>('reGraph');
    graph.onclick = (e) => {
      const box = graph.getBoundingClientRect();
      this.time = ((e.clientX - box.left) / box.width) * (this.info?.end ?? 0);
      this.draw();
    };
    this.picture.onload = () => this.draw();
  }

  /** Gibt es genug aufgezeichnet, um etwas zu zeigen? */
  get worthIt(): boolean {
    return this.tape.frames.length > 8;
  }

  load(info: ReplayInfo): void {
    this.info = info;
    this.clashes = this.tape.clashes(info.names.length);
    this.pace = Math.max(REPLAY.slowest, info.end / REPLAY.seconds);
  }

  open(): void {
    if (!this.info) return;
    const { info } = this;
    this.picture.src = mapPicture(info.map);
    const seek = byId<HTMLInputElement>('reSeek');
    seek.max = String(Math.ceil(info.end));
    const color = (t: number): string => TEAM_COLORS[info.colors[t]!].ui;
    const lost = info.names.map((_, t) => this.tape.falls.filter((f) => f.team === t && !f.building).length);
    byId('reSides').innerHTML = info.names.map((n, t) => `<p style="--farbe:${color(t)}"><b>${n}</b><span>${lost[t]} verloren</span></p>`).join('');
    byId('reClashes').innerHTML = this.clashes.length
      ? this.clashes.map((c, i) => `<button data-i="${i}"><i>${i + 1}</i><b>${clock(c.time)}</b><span>${c.losses.map((n, t) => (n ? `<em style="color:${color(t)}">${n}</em>` : '')).filter(Boolean).join(' und ')} Verluste</span></button>`).join('')
      : '<p>Keine großen Gefechte in dieser Partie.</p>';
    this.time = 0;
    this.play();
  }

  close(): void {
    this.pause();
  }

  private play(): void {
    if (this.info && this.time >= this.info.end - 0.5) this.time = 0;
    const idle = !this.playing;
    this.playing = true;
    this.last = performance.now();
    setText(byId('rePlay'), 'Pause');
    if (idle) requestAnimationFrame(this.loop);
  }

  private pause(): void {
    this.playing = false;
    setText(byId('rePlay'), 'Abspielen');
  }

  private readonly loop = (now: number): void => {
    if (!this.playing || !this.info) return;
    this.time = Math.min(this.info.end, this.time + Math.min(0.1, (now - this.last) / 1000) * this.pace);
    this.last = now;
    this.draw();
    if (this.time >= this.info.end) this.pause();
    else requestAnimationFrame(this.loop);
  };

  /** Bild, das zu dieser Zeit gilt, per Halbierung gesucht. */
  private frameAt(time: number): number {
    const { frames } = this.tape;
    let [lo, hi] = [0, frames.length - 1];
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (frames[mid]!.time <= time) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  private draw(): void {
    const { info, time } = this;
    if (!info || !this.tape.frames.length) return;
    setText(byId('reTime'), `${clock(time)} von ${clock(info.end)}`);
    byId<HTMLInputElement>('reSeek').value = String(time);
    this.drawMap(info, time);
    this.drawGraph(info, time);
  }

  private drawMap(info: ReplayInfo, time: number): void {
    const canvas = byId<HTMLCanvasElement>('reMap');
    const ctx = canvas.getContext('2d')!;
    const size = canvas.width;
    const k = size / WORLD;
    const paint = (t: Team): string => TEAM_COLORS[info.colors[t]!].ui;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#10201f';
    ctx.fillRect(0, 0, size, size);
    if (this.picture.complete && this.picture.naturalWidth) ctx.drawImage(this.picture, 0, 0, size, size);
    ctx.fillStyle = 'rgba(4,12,15,.42)';
    ctx.fillRect(0, 0, size, size);
    for (const s of this.tape.sites.values()) {
      if (s.from > time + 2 || s.to < time) continue;
      const r = Math.max(5, s.size * k);
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = paint(s.team);
      ctx.fillRect(s.x * k - r / 2, s.z * k - r / 2, r, r);
      if (!s.main) continue;
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.strokeRect(s.x * k - r / 2 - 2, s.z * k - r / 2 - 2, r + 4, r + 4);
    }
    // Was gefallen ist, hinterlässt einen dunklen Fleck, frische Verluste blitzen auf
    for (const f of this.tape.falls) {
      if (f.time > time) break;
      const age = time - f.time;
      const [x, z, r] = [f.x * k, f.z * k, f.building ? 9 : f.worth > 500 ? 5 : 3];
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = '#0a0705';
      ctx.beginPath();
      ctx.arc(x, z, r * 0.9, 0, 7);
      ctx.fill();
      if (age > REPLAY.shown) continue;
      const t = age / REPLAY.shown;
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = t < 0.3 ? '#fff3c4' : '#ff8a3c';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, z, r + t * r * 3.2, 0, 7);
      ctx.stroke();
    }
    const at = this.frameAt(time);
    const a = this.tape.frames[at]!;
    const b = this.tape.frames[at + 1];
    const share = b ? clamp((time - a.time) / (b.time - a.time), 0, 1) : 0;
    const later = new Map<number, number>();
    if (b) for (let i = 0; i < b.units.length; i += PER_UNIT) later.set(b.units[i]!, i);
    ctx.globalAlpha = 1;
    for (let i = 0; i < a.units.length; i += PER_UNIT) {
      let [x, z] = Recorder.place(a.units, i);
      const next = later.get(a.units[i]!);
      if (b && next !== undefined) {
        const [nx, nz] = Recorder.place(b.units, next);
        [x, z] = [lerp(x, nx, share), lerp(z, nz, share)];
      }
      const tag = a.units[i + 3]!;
      const kind = KINDS[tag % 8]!;
      ctx.fillStyle = paint((tag >> 3) as Team);
      ctx.beginPath();
      if (kind === 'infantry') ctx.arc(x * k, z * k, 3.4, 0, 7);
      else if (kind === 'air') {
        ctx.moveTo(x * k, z * k - 9);
        ctx.lineTo(x * k + 7, z * k + 6);
        ctx.lineTo(x * k - 7, z * k + 6);
      } else if (kind === 'ship') ctx.ellipse(x * k, z * k, 9, 5, 0, 0, 7);
      else ctx.rect(x * k - 5, z * k - 5, 10, 10);
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(0,0,0,.65)';
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 20px "Saira Semi Condensed", sans-serif';
    this.clashes.forEach((c, i) => {
      if (time < c.time - 6 || time > c.time + REPLAY.clash.seconds) return;
      ctx.strokeStyle = '#ffb469';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(c.x * k, c.z * k, 46, 0, 7);
      ctx.stroke();
      ctx.fillStyle = '#ea7c2c';
      ctx.fillRect(c.x * k - 13, c.z * k - 62, 26, 26);
      ctx.fillStyle = '#1d0d04';
      ctx.fillText(String(i + 1), c.x * k, c.z * k - 48);
    });
  }

  /** Wert der Truppen je Seite über die ganze Partie. */
  private drawGraph(info: ReplayInfo, time: number): void {
    const canvas = byId<HTMLCanvasElement>('reGraph');
    const ctx = canvas.getContext('2d')!;
    const { width, height } = canvas;
    ctx.clearRect(0, 0, width, height);
    const { frames } = this.tape;
    const top = Math.max(1, ...frames.map((f) => Math.max(...f.worth)));
    const px = (t: number): number => (t / info.end) * width;
    this.clashes.forEach((c) => {
      ctx.fillStyle = 'rgba(234,124,44,.28)';
      ctx.fillRect(px(c.time), 0, Math.max(4, px(REPLAY.clash.seconds)), height);
    });
    info.names.forEach((_, t) => {
      ctx.strokeStyle = TEAM_COLORS[info.colors[t]!].ui;
      ctx.lineWidth = 3;
      ctx.beginPath();
      frames.forEach((f, i) => {
        const y = height - 4 - (f.worth[t]! / top) * (height - 12);
        if (i) ctx.lineTo(px(f.time), y);
        else ctx.moveTo(px(f.time), y);
      });
      ctx.stroke();
    });
    ctx.fillStyle = '#fff';
    ctx.fillRect(px(time) - 1.5, 0, 3, height);
  }
}
