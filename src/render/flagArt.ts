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

/** Drei waagerechte Streifen. */
function bands(ctx: Ctx, w: number, h: number, colors: readonly string[]): void {
  colors.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(0, (i * h) / colors.length, w, h / colors.length + 1);
  });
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
  tuerkei(ctx, w, h) {
    ctx.fillStyle = '#e30a17';
    ctx.fillRect(0, 0, w, h);
    const disc = (x: number, r: number, c: string): void => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, h / 2, r, 0, Math.PI * 2);
      ctx.fill();
    };
    disc(h * 0.5, h * 0.25, '#ffffff');
    disc(h * 0.5625, h * 0.2, '#e30a17');
    ctx.fillStyle = '#ffffff';
    star(ctx, h * 0.82, h / 2, h * 0.125, -Math.PI / 2);
  },
  russland: (ctx, w, h) => bands(ctx, w, h, ['#f4f4f2', '#1c3f94', '#d52b1e']),
  /** Erfunden: blaues Tuch mit goldenem Ring und Kompassstern. */
  europa(ctx, w, h) {
    ctx.fillStyle = '#17388f';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = ctx.fillStyle = '#f2c230';
    ctx.lineWidth = h * 0.045;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, h * 0.31, 0, Math.PI * 2);
    ctx.stroke();
    for (const [long, short, turn] of [[0.24, 0.05, 0], [0.13, 0.04, Math.PI / 4]] as const) {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = turn + (i * Math.PI) / 4;
        const r = h * (i % 2 ? short : long);
        ctx.lineTo(w / 2 + Math.sin(a) * r, h / 2 - Math.cos(a) * r);
      }
      ctx.fill();
    }
  },
  /** Erfunden: grün und sandfarben mit schwarzem Balken und Falkenschwinge. */
  arabien(ctx, w, h) {
    bands(ctx, w, h, ['#1f6b45', '#e8dcc0', '#1b1b1b']);
    ctx.fillStyle = '#c89a2e';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(w * 0.32, h * (0.62 - i * 0.03));
      ctx.quadraticCurveTo(w * 0.5, h * (0.66 - i * 0.1), w * (0.72 - i * 0.05), h * (0.34 + i * 0.04));
      ctx.quadraticCurveTo(w * 0.52, h * (0.52 - i * 0.05), w * 0.32, h * (0.62 - i * 0.03));
      ctx.fill();
    }
  },
  indien(ctx, w, h) {
    bands(ctx, w, h, ['#ff9a35', '#f6f6f2', '#138a3c']);
    ctx.strokeStyle = ctx.fillStyle = '#1b2f86';
    ctx.lineWidth = h * 0.014;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, h * 0.14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = h * 0.006;
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12;
      ctx.beginPath();
      ctx.moveTo(w / 2, h / 2);
      ctx.lineTo(w / 2 + Math.cos(a) * h * 0.135, h / 2 + Math.sin(a) * h * 0.135);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, h * 0.026, 0, Math.PI * 2);
    ctx.fill();
  },
  pakistan(ctx, w, h) {
    ctx.fillStyle = '#0f4a26';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f6f6f2';
    ctx.fillRect(0, 0, w / 4, h);
    ctx.save();
    ctx.translate(w * 0.625, h / 2);
    ctx.beginPath();
    ctx.arc(0, 0, h * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f4a26';
    ctx.beginPath();
    ctx.arc(h * 0.085, -h * 0.075, h * 0.275, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f6f6f2';
    star(ctx, h * 0.15, -h * 0.13, h * 0.1, 0.84);
    ctx.restore();
  },
  japan(ctx, w, h) {
    ctx.fillStyle = '#f8f8f5';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#bc002d';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, h * 0.3, 0, Math.PI * 2);
    ctx.fill();
  },
  /** Erfunden: panafrikanische Farben mit aufgehender Sonne. */
  afrika(ctx, w, h) {
    bands(ctx, w, h, ['#1d7a3f', '#f0b429', '#a8231f']);
    ctx.fillStyle = '#1a1512';
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.62, h * 0.2, Math.PI, 0);
    ctx.fill();
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i * Math.PI) / 8;
      ctx.beginPath();
      ctx.moveTo(w / 2 + Math.cos(a - 0.07) * h * 0.23, h * 0.62 + Math.sin(a - 0.07) * h * 0.23);
      ctx.lineTo(w / 2 + Math.cos(a) * h * 0.36, h * 0.62 + Math.sin(a) * h * 0.36);
      ctx.lineTo(w / 2 + Math.cos(a + 0.07) * h * 0.23, h * 0.62 + Math.sin(a + 0.07) * h * 0.23);
      ctx.fill();
    }
    ctx.fillRect(w * 0.34, h * 0.62, w * 0.32, h * 0.035);
  },
  /** Erfunden: Himmelblau, Gold und Grün mit dem Kreuz des Südens. */
  suedamerika(ctx, w, h) {
    ctx.fillStyle = '#1f5fa8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1f8a4c';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(w * 0.3, h * 0.58);
    ctx.lineTo(w * 0.45, h * 0.74);
    ctx.lineTo(w * 0.68, h * 0.5);
    ctx.lineTo(w, h * 0.82);
    ctx.lineTo(w, h);
    ctx.fill();
    ctx.fillStyle = '#f5c52c';
    ctx.fillRect(0, h * 0.9, w, h * 0.1);
    ctx.fillStyle = '#ffffff';
    for (const [x, y, r] of [[0.5, 0.12, 0.05], [0.5, 0.44, 0.06], [0.41, 0.26, 0.05], [0.59, 0.23, 0.05], [0.55, 0.34, 0.028]] as const) star(ctx, w * x, h * y, h * r);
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
