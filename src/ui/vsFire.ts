/** Feuer hinter dem „VS“: Flammen schlagen in der Mitte zwischen den Bündnissen hoch, darüber fliegen Funken. */
interface Spark { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; kind: 'flame' | 'spark' }

const FLAMES = 95;
const SPARKS = 26;
const still = matchMedia('(prefers-reduced-motion: reduce)');
let sprite: HTMLCanvasElement | null = null;

/** Weicher runder Fleck, der für alle Flammen genügt. Gefärbt wird beim Zeichnen über die Deckkraft mehrerer Töne. */
function blob(color: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, color);
  g.addColorStop(0.45, color.replace(/[\d.]+\)$/, '0.35)'));
  g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return c;
}
let tones: HTMLCanvasElement[] = [];

/** Startet das Feuer in allen Bühnen dieses Bereichs. Es hört von selbst auf, sobald die Bühne nicht mehr zu sehen ist. */
export function startFire(root: HTMLElement): void {
  for (const canvas of root.querySelectorAll<HTMLCanvasElement>('canvas.fire')) burn(canvas);
}

function burn(canvas: HTMLCanvasElement): void {
  if (!sprite) {
    sprite = blob('rgba(255,236,170,1)');
    tones = [sprite, blob('rgba(255,160,48,1)'), blob('rgba(232,74,20,1)'), blob('rgba(110,24,10,1)')];
  }
  const ctx = canvas.getContext('2d')!;
  const list: Spark[] = [];
  const rnd = Math.random;
  const born = (kind: Spark['kind'], w: number, h: number, early = false): Spark => {
    // Breiter Fuß, nach oben läuft das Feuer spitz zu
    const aside = (rnd() + rnd() + rnd() - 1.5) / 1.5;
    const s: Spark = {
      kind, x: w / 2 + aside * w * 0.33, y: h * (1.04 - rnd() * 0.12), vx: -aside * w * 0.1, vy: -h * (kind === 'spark' ? 0.34 + rnd() * 0.3 : 0.36 + rnd() * 0.5),
      age: 0, life: kind === 'spark' ? 1.5 + rnd() * 1.4 : 0.85 + rnd() * 0.95, size: kind === 'spark' ? 1.1 + rnd() * 1.6 : w * (0.15 + rnd() * 0.17),
    };
    if (early) s.age = rnd() * s.life;
    return s;
  };
  let last = 0;
  const frame = (now: number): void => {
    if (!canvas.isConnected) return;
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    // Gerade nicht zu sehen: ein paarmal je Sekunde nachschauen statt in jedem Bild
    if (!w || !canvas.offsetParent) {
      setTimeout(() => requestAnimationFrame(frame), 300);
      return;
    }
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    while (list.length < FLAMES + SPARKS) list.push(born(list.length < FLAMES ? 'flame' : 'spark', w, h, true));
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < list.length; i++) {
      let s = list[i]!;
      s.age += dt;
      if (s.age > s.life) s = list[i] = born(s.kind, w, h);
      const t = s.age / s.life;
      const sway = Math.sin(now / 260 + i * 1.7) * w * 0.05 * t;
      const [x, y] = [s.x + s.vx * s.age + sway, s.y + s.vy * s.age];
      if (s.kind === 'spark') {
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = t < 0.4 ? '#ffe2a0' : '#ff8a30';
        ctx.fillRect(x + Math.sin(now / 190 + i) * w * 0.06, y, s.size, s.size);
        continue;
      }
      const tone = tones[Math.min(3, Math.floor(t * 5 + 0.35))]!;
      const size = s.size * (0.75 + t * 0.9) * (1 - t * 0.45);
      ctx.globalAlpha = Math.min(1, t * 6) * (1 - t) * 0.3;
      ctx.drawImage(tone, x - size, y - size * 1.5, size * 2, size * 3);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (!still.matches) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
