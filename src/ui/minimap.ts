import type { Session } from '../app/session';
import { TEAM_COLORS } from '../data/teamColors';
import { SUPERWEAPONS } from '../data/superweapons';
import { CLIMATES } from '../data/climate';
import { CELL, cellAt, CELLS, computeHeight, GRID, lakeField, MAP, rockField, WORLD } from '../map/terrain';
import type { Stage } from '../render/stage';
import { isSeen } from '../sim/world';
import { byId } from './dom';

const SIZE = 324;
const PER_CELL = SIZE / GRID;
const PER_UNIT = SIZE / WORLD;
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
}

const rgb = (hex: string): number[] => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));

export class Minimap {
  private readonly canvas = byId<HTMLCanvasElement>('map');
  private readonly ctx = this.canvas.getContext('2d')!;
  private readonly ground = cellCanvas(SIZE);
  private readonly fog = cellCanvas();
  private readonly fogPixels: ImageData;

  constructor(
    private readonly session: Session,
    private readonly stage: Stage,
    onOrder: (x: number, z: number) => void,
  ) {
    this.repaint();
    this.fogPixels = this.fog.ctx.createImageData(GRID, GRID);
    for (let i = 0; i < CELLS; i++) this.fogPixels.data.set([8, 27, 32], i * 4);
    this.listen(onOrder);
  }

  /** Nach dem Wechsel der Karte. */
  repaint(): void {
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
      if (o.amount > 0 && (w.revealAll || w.vision[o.cell])) ctx.fillRect(o.x * PER_UNIT - 2, o.z * PER_UNIT - 2, 4, 4);
    }
    if (!w.revealAll) {
      for (let i = 0; i < CELLS; i++) this.fogPixels.data[i * 4 + 3] = w.vision[i] === 2 ? 0 : w.vision[i] ? 115 : 245;
      this.fog.ctx.putImageData(this.fogPixels, 0, 0);
      ctx.drawImage(this.fog.canvas, 0, 0, SIZE, SIZE);
    }
    for (const h of w.houses) {
      if (!w.revealAll && !w.vision[cellAt(h.x, h.z)]) continue;
      ctx.fillStyle = h.occupants.length ? colors[h.team]! : h.def.civil!.income ? '#2a2420' : '#efe3c8';
      ctx.fillRect(h.cellX * PER_CELL, h.cellZ * PER_CELL, h.def.size * PER_CELL, h.def.size * PER_CELL);
    }
    for (const b of w.buildings) {
      if (!isSeen(w, b)) continue;
      ctx.fillStyle = colors[b.team]!;
      ctx.fillRect(b.cellX * PER_CELL, b.cellZ * PER_CELL, b.def.size * PER_CELL, b.def.size * PER_CELL);
    }
    for (const u of w.units) {
      if (!isSeen(w, u)) continue;
      ctx.fillStyle = this.session.selection.has(u) ? '#fff' : colors[u.team]!;
      ctx.fillRect(u.x * PER_UNIT - 2, u.z * PER_UNIT - 2, 4.5, 4.5);
    }
    for (const s of w.superStrikes) {
      ctx.strokeStyle = Math.sin(w.time * 9) > 0 ? '#fff' : '#ff4a35';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(s.x * PER_UNIT, s.z * PER_UNIT, SUPERWEAPONS[s.kind].radius * PER_UNIT, 0, 7);
      ctx.stroke();
    }
    this.drawCameraFrame();
    this.drawPing();
  }

  private drawCameraFrame(): void {
    const { ctx, stage } = this;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const [x, y] of [[0, 0], [stage.width, 0], [stage.width, stage.height], [0, stage.height]] as const) {
      const g = stage.groundAt(x, y);
      ctx.lineTo(g.x * PER_UNIT, g.z * PER_UNIT);
    }
    ctx.closePath();
    ctx.stroke();
  }

  private drawPing(): void {
    const { ping, world } = this.session;
    if (!ping || world.time - ping.time > PING_SECONDS) return;
    const { ctx } = this;
    ctx.strokeStyle = '#ff6b57';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(ping.x * PER_UNIT, ping.z * PER_UNIT, 6 + (((world.time - ping.time) * 18) % 22), 0, 7);
    ctx.stroke();
  }
}
