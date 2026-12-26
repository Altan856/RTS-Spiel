import type { Session } from '../app/session';
import { TEAM_COLORS } from '../data/teamColors';
import { SUPERWEAPONS } from '../data/superweapons';
import { cellAt, CELLS, GRID, lakeField, ROCK_CELLS, WORLD } from '../map/terrain';
import type { Stage } from '../render/stage';
import { isSeen } from '../sim/world';
import { byId } from './dom';

const SIZE = 324;
const PER_CELL = SIZE / GRID;
const PER_UNIT = SIZE / WORLD;
const PING_SECONDS = 5;

function cellCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = GRID;
  return { canvas, ctx: canvas.getContext('2d')! };
}

/** Gelände in einem Bildpunkt je Zelle. */
export function paintGround(ctx: CanvasRenderingContext2D): void {
  for (let i = 0; i < CELLS; i++) {
    const x = i % GRID;
    const z = Math.floor(i / GRID);
    ctx.fillStyle = lakeField(x + 0.5, z + 0.5) > -0.02 ? '#2c8d8c' : ROCK_CELLS[i] ? '#8a4a30' : '#d3a067';
    ctx.fillRect(x, z, 1, 1);
  }
}

export class Minimap {
  private readonly canvas = byId<HTMLCanvasElement>('map');
  private readonly ctx = this.canvas.getContext('2d')!;
  private readonly ground = cellCanvas();
  private readonly fog = cellCanvas();
  private readonly fogPixels: ImageData;

  constructor(
    private readonly session: Session,
    private readonly stage: Stage,
    onOrder: (x: number, z: number) => void,
  ) {
    paintGround(this.ground.ctx);
    this.fogPixels = this.fog.ctx.createImageData(GRID, GRID);
    for (let i = 0; i < CELLS; i++) this.fogPixels.data.set([8, 27, 32], i * 4);
    this.listen(onOrder);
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
