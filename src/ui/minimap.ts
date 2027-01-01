import { sideColor } from '../render/overlay';
import { ZONES } from '../data/variety';
import { UNSEEN } from '../data/light';
import type { Session } from '../app/session';
import { TEAM_COLORS } from '../data/teamColors';
import { SUPERWEAPONS } from '../data/superweapons';
import { CLIMATES } from '../data/climate';
import { CELL, cellAt, CELLS, computeHeight, GRID, lakeField, MAP, rockField, STREETS, WORLD } from '../map/terrain';
import type { Stage } from '../render/stage';
import type { Unit } from '../sim/types';
import { allied, isSeen, isVisibleAt } from '../sim/world';
import { MAP_DOTS } from '../data/rules';
import { intrudersOf } from '../app/intruders';
import { isCompact } from './compact';
import { byId } from './dom';
import { HUMAN } from '../core/player';

/** Zeichenfläche: fein genug für scharfe Zeichen, auch auf dichten Bildschirmen. Das Gelände wird gröber gerechnet und weich vergrößert. */
const SIZE = 648;
const GROUND = 324;
const PING_SECONDS = 5;

function cellCanvas(size = GRID): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  return { canvas, ctx: canvas.getContext('2d')! };
}

/** Gelände mit vier Bildpunkten je Zelle, von links oben beleuchtet. */
export function paintGround(ctx: CanvasRenderingContext2D, roads = true): void {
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
  if (roads) paintRoads(ctx);
}

/** Straßen und Brücken. */
function paintRoads(ctx: CanvasRenderingContext2D): void {
  const k = ctx.canvas.width / GRID;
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
  private readonly relief = cellCanvas(GROUND);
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
    for (let i = 0; i < CELLS; i++) this.fogPixels.data.set([9, 15, 20], i * 4);
    paintGround(this.relief.ctx, false);
    const { ctx } = this.ground;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.relief.canvas, 0, 0, SIZE, SIZE);
    paintRoads(ctx);
    // Etwas gedämpft, damit sich Truppen und Gebäude abheben, zum Rand hin dunkler
    const edge = ctx.createRadialGradient(SIZE / 2, SIZE / 2, SIZE * 0.35, SIZE / 2, SIZE / 2, SIZE * 0.75);
    edge.addColorStop(0, 'rgba(8,14,18,.16)');
    edge.addColorStop(1, 'rgba(8,14,18,.46)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, SIZE, SIZE);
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
    const px = this.perPixel;
    for (const o of w.ore) {
      if (o.amount > 0 && (w.revealAll || w.vision[o.cell])) this.diamond(o.x, o.z, 1.7 * px, '#2fd6bd');
    }
    for (const h of w.houses) {
      if (!w.revealAll && !w.vision[cellAt(h.x, h.z)]) continue;
      const taken = h.occupants.length > 0;
      ctx.globalAlpha = taken ? 1 : 0.5;
      ctx.fillStyle = taken ? colors[h.team]! : h.def.civil!.income ? '#1d1a17' : '#e9e2d3';
      const size = h.def.size * this.perCell;
      ctx.fillRect(h.cellX * this.perCell + size * 0.1, h.cellZ * this.perCell + size * 0.1, size * 0.8, size * 0.8);
    }
    ctx.globalAlpha = 1;
    if (!w.revealAll) {
      for (let i = 0; i < CELLS; i++) this.fogPixels.data[i * 4 + 3] = w.vision[i] === 2 ? 0 : w.vision[i] ? UNSEEN.minimap : 238;
      this.fog.ctx.putImageData(this.fogPixels, 0, 0);
      ctx.drawImage(this.fog.canvas, 0, 0, SIZE, SIZE);
    }
    ctx.lineJoin = 'round';
    for (const b of w.buildings) {
      if (!isSeen(w, b)) continue;
      const size = Math.max(b.def.size * this.perCell, 2.2 * px);
      const [x, z] = [b.x * this.perUnit - size / 2, b.z * this.perUnit - size / 2];
      ctx.fillStyle = colors[b.team]!;
      if (b.type !== 'mauer') {
        ctx.strokeStyle = 'rgba(6,12,16,.85)';
        ctx.lineWidth = 1.5 * px;
        ctx.strokeRect(x, z, size, size);
      }
      ctx.fillRect(x, z, size, size);
    }
    // Hauptquartiere zuletzt, als heller Stern auf einer Scheibe
    for (const b of w.buildings) if (b.type === 'hq' && isSeen(w, b)) this.badge(b.x, b.z, colors[b.team]!);
    const dot = (isCompact() ? MAP_DOTS.compact : MAP_DOTS.unit) * px;
    for (const u of w.units) if (isSeen(w, u)) this.mark(u, dot, this.session.selection.has(u) ? '#ffffff' : colors[u.team]!);
    // Artillerie des Gegners, die gerade geschossen hat, blinkt
    for (const u of w.units) {
      if (u.dead || (u.betrayed ?? 0) < w.time || allied(w, u.team, HUMAN)) continue;
      const beat = (w.time * 1.6) % 1;
      ctx.globalAlpha = 1 - beat;
      ctx.strokeStyle = '#ff5a3c';
      ctx.lineWidth = 1.5 * px;
      ctx.beginPath();
      ctx.arc(u.x * this.perUnit, u.z * this.perUnit, (2.5 + beat * 7) * px, 0, 7);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    for (const s of w.superStrikes) {
      ctx.strokeStyle = Math.sin(w.time * 9) > 0 ? '#fff' : '#ff4a35';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(s.x * this.perUnit, s.z * this.perUnit, SUPERWEAPONS[s.kind].radius * this.perUnit, 0, 7);
      ctx.stroke();
    }
    for (const t of w.towns) {
      // Städte: kleine Flagge in der Farbe des Besitzers, weiß, solange sie frei sind
      const [x, z] = [t.x * this.perUnit, t.z * this.perUnit];
      ctx.beginPath();
      ctx.arc(x, z, 5.5 * px, 0, 7);
      ctx.fillStyle = 'rgba(8,14,18,.78)';
      ctx.fill();
      ctx.strokeStyle = t.team === null ? '#ffffff' : colors[t.team]!;
      ctx.lineWidth = 1.3 * px;
      ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fillRect(x - 2 * px, z - 3 * px, 1 * px, 6 * px);
      ctx.fillRect(x - 1 * px, z - 3 * px, 3.6 * px, 2.8 * px);
    }
    for (const z of w.variety?.zones ?? []) {
      ctx.strokeStyle = ctx.fillStyle = sideColor(w, z.side) ?? '#fff';
      ctx.lineWidth = 1.6 * px;
      ctx.beginPath();
      ctx.arc(z.x * this.perUnit, z.z * this.perUnit, ZONES.radius * this.perUnit, 0, 7);
      ctx.stroke();
      ctx.globalAlpha = 0.18;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.font = `700 ${Math.round(10 * px)}px 'Saira Semi Condensed', sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(z.name, z.x * this.perUnit, z.z * this.perUnit);
    }
    for (const c of w.variety?.crates ?? []) {
      const r = (2.2 + Math.sin(w.time * 6) * 0.6) * px;
      ctx.fillStyle = c.content === 'panzer' ? '#7fd0ff' : '#ffd060';
      ctx.fillRect(c.x * this.perUnit - r, c.z * this.perUnit - r, r * 2, r * 2);
    }
    // Gefangene, die noch keiner hat: weißes Fähnchen, damit man sie findet
    for (const c of w.captives) {
      if (c.jail !== null || c.to !== undefined || w.time < c.lands || (!isVisibleAt(w, c.x, c.z) && !(c.kind === 'pilot' && allied(w, c.team, HUMAN)))) continue;
      const [x, y, r] = [c.x * this.perUnit, c.z * this.perUnit, (2.8 + Math.sin(w.time * 5) * 0.7) * px];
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
    ctx.strokeStyle = 'rgba(255,255,255,.95)';
    ctx.fillStyle = 'rgba(255,255,255,.1)';
    ctx.lineWidth = 1.2 * this.perPixel;
    ctx.beginPath();
    for (const [x, y] of [[0, 0], [stage.width, 0], [stage.width, stage.height], [0, stage.height]] as const) {
      const g = stage.groundAt(x, y);
      ctx.lineTo(g.x * this.perUnit, g.z * this.perUnit);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  private diamond(wx: number, wz: number, r: number, color: string): void {
    const { ctx } = this;
    const [x, z] = [wx * this.perUnit, wz * this.perUnit];
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, z - r);
    ctx.lineTo(x + r, z);
    ctx.lineTo(x, z + r);
    ctx.lineTo(x - r, z);
    ctx.fill();
  }

  /** Hauptquartier: Scheibe mit Stern. */
  private badge(wx: number, wz: number, color: string): void {
    const { ctx, perPixel: px } = this;
    const [x, z, r] = [wx * this.perUnit, wz * this.perUnit, 5 * px];
    ctx.beginPath();
    ctx.arc(x, z, r, 0, 7);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 1.2 * px;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const [a, far] = [(i / 10) * Math.PI * 2 - Math.PI / 2, i % 2 ? r * 0.3 : r * 0.72];
      ctx.lineTo(x + Math.cos(a) * far, z + Math.sin(a) * far);
    }
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }

  /** Soldaten als kleine Punkte, Fahrzeuge als größere, Flugzeuge und Schiffe als Pfeil in Fahrtrichtung. Der dunkle Rand hebt sie vom Gelände ab. */
  private mark(u: Unit, dot: number, color: string): void {
    const { ctx } = this;
    const [x, z] = [u.x * this.perUnit, u.z * this.perUnit];
    const { armor } = u.def;
    ctx.beginPath();
    if (armor === 'air' || armor === 'ship') {
      const [sin, cos] = [Math.sin(u.heading), Math.cos(u.heading)];
      const [long, wide] = armor === 'ship' ? [dot * 1.15, dot * 0.55] : [dot * 1.05, dot * 0.85];
      ctx.moveTo(x + sin * long, z + cos * long);
      ctx.lineTo(x - sin * long * 0.8 + cos * wide, z - cos * long * 0.8 - sin * wide);
      ctx.lineTo(x - sin * long * 0.8 - cos * wide, z - cos * long * 0.8 + sin * wide);
      ctx.closePath();
    } else ctx.arc(x, z, armor === 'infantry' ? dot * 0.36 : dot * 0.56, 0, 7);
    ctx.lineWidth = 1.3 * this.perPixel;
    ctx.strokeStyle = 'rgba(6,12,16,.8)';
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fill();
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
    // Der Rand glüht weich nach innen, statt die Karte mit einem dicken Rahmen zuzudecken
    const deep = 16 * this.perPixel;
    for (const [x0, y0, x1, y1] of [[0, 0, 0, deep], [0, SIZE, 0, SIZE - deep], [0, 0, deep, 0], [SIZE, 0, SIZE - deep, 0]] as const) {
      const glow = ctx.createLinearGradient(x0, y0, x1, y1);
      glow.addColorStop(0, `rgba(255,52,34,${0.25 + beat * 0.5})`);
      glow.addColorStop(1, 'rgba(255,52,34,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, SIZE, SIZE);
    }
  }

  private drawPing(): void {
    const { ping, world } = this.session;
    if (!ping || world.time - ping.time > PING_SECONDS) return;
    const { ctx } = this;
    ctx.strokeStyle = '#ff6b57';
    ctx.lineWidth = 1.6 * this.perPixel;
    for (const late of [0, 0.5]) {
      const k = (world.time - ping.time + late) % 1;
      ctx.globalAlpha = 1 - k;
      ctx.beginPath();
      ctx.arc(ping.x * this.perUnit, ping.z * this.perUnit, (3 + k * 15) * this.perPixel, 0, 7);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}
