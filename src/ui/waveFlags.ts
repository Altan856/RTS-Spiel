/** Wehende Flaggen im Menü. Alle Tücher werden in einer gemeinsamen Schleife gezeichnet, solange sie zu sehen sind. */
import { startFire } from './vsFire';
import type { CountryType } from '../data/countries';
import { flagCanvas } from '../render/flagArt';

const WIDTH = 240;
const HEIGHT = 168;
/** Breite eines Streifens, der gemeinsam auf und ab geht. */
const SLICE = 3;

/** Große Flaggen auf der Bühne wehen kräftig im Wind und sind feiner gezeichnet. */
const STORM = { scale: 2, sway: 2.7, pace: 1.35, shade: 1.5 };

const cloths: { canvas: HTMLCanvasElement; art: HTMLCanvasElement; phase: number; storm: boolean }[] = [];
let running = false;
const still = matchMedia('(prefers-reduced-motion: reduce)');

function paint(canvas: HTMLCanvasElement, art: HTMLCanvasElement, t: number, storm: boolean): void {
  const [sway, shade] = storm ? [STORM.sway, STORM.shade] : [1, 1];
  if (storm) t *= STORM.pace;
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  const height = HEIGHT - 26;
  const slice = storm ? SLICE / 2 : SLICE;
  for (let x = 0; x < WIDTH; x += slice) {
    const u = x / WIDTH;
    const grow = Math.min(1, u * 1.6);
    const a = u * 7.4 - t * 3.4;
    // Im Sturm wogt auch der Mast-Rand mit, und eine zweite, langsame Welle läuft durch das Tuch
    const roll = storm ? Math.sin(u * 3.1 - t * 1.3) * 2.6 : 0;
    const y = 11 + (Math.sin(a) * 7 + Math.sin(a * 1.9 + 1) * 2.4) * (storm ? 0.35 + grow * 0.65 : grow) * sway + roll;
    ctx.drawImage(art, (x / WIDTH) * art.width, 0, (slice / WIDTH) * art.width, art.height, x, y, slice + 0.5, height);
    // Licht und Schatten in den Falten
    const light = Math.cos(a) * grow;
    ctx.fillStyle = light > 0 ? `rgba(255,255,255,${light * 0.16 * shade})` : `rgba(0,0,0,${-light * 0.34 * shade})`;
    ctx.fillRect(x, y, slice + 0.5, height);
  }
}

function loop(ms: number): void {
  let visible = false;
  for (const c of cloths) {
    if (!c.canvas.offsetParent) continue;
    visible = true;
    paint(c.canvas, c.art, ms / 1000 + c.phase, c.storm);
  }
  running = visible && !still.matches;
  if (running) requestAnimationFrame(loop);
}

/** Nach dem Öffnen einer Seite mit Flaggen aufrufen. Die Schleife endet von selbst, wenn keine mehr zu sehen ist. */
export function startFlags(): void {
  if (running) return;
  running = true;
  requestAnimationFrame(loop);
}

/** Macht aus allen `<canvas data-flag="land">` in diesem Bereich wehende Flaggen. */
export function mountFlags(root: HTMLElement): void {
  // Flaggen von inzwischen ersetzten Seiten vergessen
  for (let i = cloths.length; i--; ) if (!cloths[i]!.canvas.isConnected) cloths.splice(i, 1);
  for (const canvas of root.querySelectorAll<HTMLCanvasElement>('canvas[data-flag]')) {
    const storm = 'storm' in canvas.dataset;
    canvas.width = WIDTH * (storm ? STORM.scale : 1);
    canvas.height = HEIGHT * (storm ? STORM.scale : 1);
    cloths.push({ canvas, art: flagCanvas(canvas.dataset.flag as CountryType, WIDTH * 2), phase: cloths.length * 0.7, storm });
  }
  startFire(root);
  startFlags();
}
