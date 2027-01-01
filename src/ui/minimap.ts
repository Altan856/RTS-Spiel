import { sideColor } from '../render/overlay';
import { ZONES } from '../data/variety';
import { UNSEEN } from '../data/light';
import type { Session } from '../app/session';
import { TEAM_COLORS } from '../data/teamColors';
import { SUPERWEAPONS } from '../data/superweapons';
import { CLIMATES } from '../data/climate';
import { CELL, cellAt, CELLS, computeHeight, GRID, lakeField, MAP, rockField, STREETS, WORLD } from '../map/terrain';
import type { Stage } from '../render/stage';
import { allied, isSeen, isVisibleAt } from '../sim/world';
import { MAP_DOTS } from '../data/rules';
import { intrudersOf } from '../app/intruders';
import { isCompact } from './compact';
import { byId } from './dom';
import { HUMAN } from '../core/player';

const SIZE = 324;
const PING_SECONDS = 5;

function cellCanvas(size = GRID): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  return { canvas, ctx: canvas.getContext('2d')! };
}

/** Gelände mit vier Bildpunkten je Zelle, von links oben beleuchtet. */
export function paintGround(ctx: CanvasRenderingContext2D): void {
  const size = ctx.canvas.width;
  const [land, rock, water] = CLIMATES[MAP.climate].map.map(rgb) as [number[], number[], number[]];
  const image = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const [cx, cz] = [((i % size) + 0.5) * (GRID / size), (Math.floor(i / size) + 0.5) * (GRID / size)];
    const lake = lakeField(cx, cz);
    const cliff = rockField(cx, cz);
    const [x, z] = [cx * CELL, cz * CELL];
    // Gefälle zur Sonne hin
    const light = lake > 0 ? 1 - Math.min(0.45, lake * 0.5) : 1 + Math.max(-0.45, Math.min(0.4, (computeHeight(x, z) - computeHeight(x - 1.4, z - 1.4)) * 0.22));
    const base = lake > 0 ? water : cliff > -0.02 ? rock : land;
    image.data.set([base[0]! * light, base[1]! * light, base[2]! * light, 255], i * 4);
  }
  ctx.putImageData(image, 0, 0);
  // Straßen und Brücken
  const k = size / GRID;
  for (const city of [false, true]) for (const r of STREETS.roads) {
    if (r.city !== city) continue;
    ctx.strokeStyle = city ? '#5d5f62' : '#77716a';
    ctx.lineWidth = r.half * 2 * k * 0.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [x, z] of r.points) ctx.lineTo(x * k, z * k);
    ctx.stroke();
  }
}

const rgb = (hex: string): number[] => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));

export class Minimap {
  private readonly canvas = byId<HTMLCanvasElement>('map');
  private readonly ctx = this.canvas.getContext('2d')!;
  private readonly ground = cellCanvas(SIZE);
  private readonly fog = cellCanvas();
  private fogPixels!: ImageData;
  /** Bildpunkte je Zelle und je Spieleinheit. */
  private perCell = 1;
  private perUnit = 1;
  /** Kartenpunkte je Bildschirmpunkt: Auf dem Handy ist die Karte kleiner, die Punkte bleiben gut sichtbar. */
  private perPixel = 1;

  constructor(
    private readonly session: Session,
    private readonly stage: Stage,
    onOrder: (x: number, z: number) => void,
  ) {
    this.repaint();
    this.listen(onOrder);
    new ResizeObserver(([e]) => {
      if (e!.contentRect.width > 0) this.perPixel = SIZE / e!.contentRect.width;
    }).observe(this.canvas);
  }

  /** Nach dem Wechsel der Karte. */
  repaint(): void {
    this.perCell = SIZE / GRID;
    this.perUnit = SIZE / WORLD;
    this.fog.canvas.width = this.fog.canvas.height = GRID;
    this.fogPixels = this.fog.ctx.createImageData(GRID, GRID);
    for (let i = 0; i < CELLS; i++) this.fogPixels.data.set([8, 27, 32], i * 4);
    paintGround(this.ground.ctx);
  }

  private listen(onOrder: (x: number, z: number) => void): void {
    const locate = (e: PointerEvent): [number, number] => {
      const r = this.canvas.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * WORLD, ((e.clientY - r.top) / r.height) * WORLD];
    };
    const look = (e: PointerEvent): void => {
      [this.stage.look.x, this.stage.look.z] = locate(e);
    };
    let dragging = false;
    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.session.playing) return;
      if (e.button === 2) {
        onOrder(...locate(e));
        return;
      }
      dragging = true;
      this.canvas.setPointerCapture(e.pointerId);
      look(e);
    });
    this.canvas.addEventListener('pointermove', (e) => dragging && look(e));
    this.canvas.addEventListener('pointerup', () => (dragging = false));
    this.canvas.addEventListener('pointercancel', () => (dragging = false));
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  draw(): void {
    const { ctx } = this;
    const w = this.session.world;
    const colors = w.colors.map((c) => TEAM_COLORS[c].ui);
    ctx.drawImage(this.ground.canvas, 0, 0, SIZE, SIZE);
    ctx.fillStyle = '#1fd0b4';
    for (const o of w.ore) {
      if (o.amount > 0 && (w.revealAll || w.vision[o.cell])) ctx.fillRect(o.x * this.perUnit - 2, o.z * this.perUnit - 2, 4, 4);
    }
    if (!w.revealAll) {
      for (let i = 0; i < CELLS; i++) this.fogPixels.data[i * 4 + 3] = w.vision[i] === 2 ? 0 : w.vision[i] ? UNSEEN.minimap : 245;
      this.fog.ctx.putImageData(this.fogPixels, 0, 0);
      ctx.drawImage(this.fog.canvas, 0, 0, SIZE, SIZE);
    }
    for (const h of w.houses) {
      if (!w.revealAll && !w.vision[cellAt(h.x, h.z)]) continue;
      ctx.fillStyle = h.occupants.length ? colors[h.team]! : h.def.civil!.income ? '#2a2420' : '#efe3c8';
      ctx.fillRect(h.cellX * this.perCell, h.cellZ * this.perCell, h.def.size * this.perCell, h.def.size * this.perCell);
    }
    for (const b of w.buildings) {
      if (!isSeen(w, b)) continue;
      ctx.fillStyle = colors[b.team]!;
      ctx.fillRect(b.cellX * this.perCell, b.cellZ * this.perCell, b.def.size * this.perCell, b.def.size * this.perCell);
    }
    const [dot, edge] = [(isCompact() ? MAP_DOTS.compact : MAP_DOTS.unit) * this.perPixel, 0.6 * this.perPixel];
    for (const u of w.units) {
      if (!isSeen(w, u)) continue;
      const chosen = this.session.selection.has(u);
      // Dunkler Rand, damit der Punkt sich von Gelände und Gebäuden abhebt
      ctx.fillStyle = 'rgba(4,14,18,.8)';
      ctx.fillRect(u.x * this.perUnit - dot / 2 - edge, u.z * this.perUnit - dot / 2 - edge, dot + edge * 2, dot + edge * 2);
      ctx.fillStyle = chosen ? '#fff' : colors[u.team]!;
      ctx.fillRect(u.x * this.perUnit - dot / 2, u.z * this.perUnit - dot / 2, dot, dot);
    }
    for (const s of w.superStrikes) {
      ctx.strokeStyle = Math.sin(w.time * 9) > 0 ? '#fff' : '#ff4a35';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(s.x * this.perUnit, s.z * this.perUnit, SUPERWEAPONS[s.kind].radius * this.perUnit, 0, 7);
      ctx.stroke();
    }
    for (const t of w.towns) {
      const [x, z] = [t.x * this.perUnit, t.z * this.perUnit];
      ctx.strokeStyle = t.team === null ? '#fff' : colors[t.team]!;
      ctx.fillStyle = t.team === null ? 'rgba(8,22,26,.7)' : colors[t.team]!;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.rect(x - 6, z - 6, 12, 12);
      ctx.fill();
      ctx.stroke();
    }
    for (const z of w.variety?.zones ?? []) {
      ctx.strokeStyle = ctx.fillStyle = sideColor(w, z.side) ?? '#fff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(z.x * this.perUnit, z.z * this.perUnit, ZONES.radius * this.perUnit, 0, 7);
      ctx.stroke();
      ctx.font = '700 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(z.name, z.x * this.perUnit, z.z * this.perUnit);
    }
    for (const c of w.variety?.crates ?? []) {
      const r = 6 + Math.sin(w.time * 6) * 2;
      ctx.fillStyle = c.content === 'panzer' ? '#7fd0ff' : '#ffd060';
      ctx.fillRect(c.x * this.perUnit - r, c.z * this.perUnit - r, r * 2, r * 2);
    }
    // Gefangene, die noch keiner hat: weißes Fähnchen, damit man sie findet
    for (const c of w.captives) {
      if (c.jail !== null || c.to !== undefined || w.time < c.lands || (!isVisibleAt(w, c.x, c.z) && !(c.kind === 'pilot' && allied(w, c.team, HUMAN)))) continue;
      const [x, y, r] = [c.x * this.perUnit, c.z * this.perUnit, 7 + Math.sin(w.time * 5) * 2];
      ctx.fillStyle = allied(w, c.team, HUMAN) ? '#7fd0ff' : '#ffffff';
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y + r);
      ctx.lineTo(x - r, y + r);
      ctx.fill();
    }
    this.drawCameraFrame();
    this.drawIntruders(dot);
    this.drawPing();
  }

  private drawCameraFrame(): void {
    const { ctx, stage } = this;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const [x, y] of [[0, 0], [stage.width, 0], [stage.width, stage.height], [0, stage.height]] as const) {
      const g = stage.groundAt(x, y);
      ctx.lineTo(g.x * this.perUnit, g.z * this.perUnit);
    }
    ctx.closePath();
    ctx.stroke();
  }

  /** Feinde in der Basis pulsieren rot, solange sie da sind, und der Kartenrand leuchtet mit. */
  private drawIntruders(dot: number): void {
    const { ctx } = this;
    const list = intrudersOf(this.session.world);
    if (!list.length) return;
    const beat = 0.5 + Math.sin(performance.now() / 130) * 0.5;
    const r = dot * MAP_DOTS.intruder * (0.62 + beat * 0.25);
    ctx.lineWidth = 1.2 * this.perPixel;
    for (const u of list) {
      ctx.fillStyle = beat > 0.5 ? '#ff2a1a' : '#ff8a70';
      ctx.strokeStyle = '#fff';
      ctx.beginPath();
      ctx.arc(u.x * this.perUnit, u.z * this.perUnit, r, 0, 7);
      ctx.fill();
      ctx.stroke();
    }
    ctx.strokeStyle = `rgba(255,42,26,${0.35 + beat * 0.6})`;
    ctx.lineWidth = 5 * this.perPixel;
    ctx.strokeRect(0, 0, SIZE, SIZE);
  }

  private drawPing(): void {
    const { ping, world } = this.session;
    if (!ping || world.time - ping.time > PING_SECONDS) return;
    const { ctx } = this;
    ctx.strokeStyle = '#ff6b57';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(ping.x * this.perUnit, ping.z * this.perUnit, 6 + (((world.time - ping.time) * 18) % 22), 0, 7);
    ctx.stroke();
  }
}
