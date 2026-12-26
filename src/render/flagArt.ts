/** Zeichnet die Flaggen der Länder. Alles entsteht im Code, es werden keine Bilder geladen. */
import type { CountryType } from '../data/countries';

type Ctx = CanvasRenderingContext2D;

function star(ctx: Ctx, x: number, y: number, r: number, turn = 0): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = turn - Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.382 : r;
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.closePath();
  ctx.fill();
}

const FLAGS: Record<CountryType, (ctx: Ctx, w: number, h: number) => void> = {
  // Erfundene Bewegung, deshalb eine erfundene Flagge
  grf(ctx, w, h) {
    ['#24201c', '#c9a25e', '#5b2f7e'].forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(0, (i * h) / 3, w, h / 3 + 1);
    });
    ctx.fillStyle = '#8f2a22';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.42, h / 2);
    ctx.lineTo(0, h);
    ctx.fill();
    ctx.fillStyle = '#f2ead6';
    star(ctx, w * 0.145, h / 2, h * 0.17);
  },
  usa(ctx, w, h) {
    const stripe = h / 13;
    for (let i = 0; i < 13; i++) {
      ctx.fillStyle = i % 2 ? '#f4f3ee' : '#b22234';
      ctx.fillRect(0, i * stripe, w, stripe + 0.5);
    }
    const [cw, ch] = [w * 0.42, stripe * 7];
    ctx.fillStyle = '#33386b';
    ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = '#ffffff';
    for (let row = 0; row < 9; row++) {
      const n = row % 2 ? 5 : 6;
      for (let i = 0; i < n; i++) star(ctx, ((i + (row % 2 ? 1 : 0.5)) * cw) / 6, ((row + 0.9) * ch) / 9.8, h * 0.031);
    }
  },
  china(ctx, w, h) {
    ctx.fillStyle = '#d8201c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffdd1f';
    const u = h / 20;
    const [cx, cy] = [w / 6, h / 4];
    star(ctx, cx, cy, u * 3);
    for (const [x, y] of [[10, 2], [12, 4], [12, 7], [10, 9]] as const) {
      const [sx, sy] = [(x * w) / 30, y * u];
      // Eine Spitze jedes kleinen Sterns zeigt zur Mitte des großen.
      star(ctx, sx, sy, u, Math.atan2(cy - sy, cx - sx) + Math.PI / 2);
    }
  },
  /** Erfundenes Zeichen: dunkles Tuch, Kupferraute und zwei Klingen. */
  syndikat(ctx, w, h) {
    ctx.fillStyle = '#23262a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#8f4a24';
    ctx.fillRect(0, h * 0.8, w, h * 0.08);
    ctx.fillRect(0, h * 0.12, w, h * 0.08);
    ctx.translate(w / 2, h / 2);
    ctx.fillStyle = '#e08a4a';
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.27);
    ctx.lineTo(h * 0.2, 0);
    ctx.lineTo(0, h * 0.27);
    ctx.lineTo(-h * 0.2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#23262a';
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.rotate(s * 0.62);
      ctx.fillRect(-h * 0.014, -h * 0.24, h * 0.028, h * 0.48);
      ctx.restore();
    }
    ctx.fillStyle = '#e08a4a';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * h * 0.3, -h * 0.06);
      ctx.lineTo(s * h * 0.62, 0);
      ctx.lineTo(s * h * 0.3, h * 0.06);
      ctx.closePath();
      ctx.fill();
    }
  },
};

/** Flagge im Seitenverhältnis 3:2. */
export function flagCanvas(country: CountryType, width: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round((width * 2) / 3);
  const ctx = canvas.getContext('2d')!;
  FLAGS[country](ctx, canvas.width, canvas.height);
  return canvas;
}
