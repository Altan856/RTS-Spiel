/** Explosion als Bilderfolge: 8 × 8 Bilder in einer Textur. */
import sharp from 'sharp';
import { decode, withBrowser } from './browser.ts';

const OUT = new URL('../../src/assets/arena/', import.meta.url).pathname;
const [COLUMNS, ROWS, CELL] = [8, 8, 192];

export async function buildBlast(): Promise<void> {
  const width = COLUMNS * CELL;
  const atlas = Buffer.alloc(width * ROWS * CELL * 4);
  await withBrowser('blast.html', 'renderBlast', async (open) => {
    const page = await open();
    for (let i = 0; i < COLUMNS * ROWS; i++) {
      // Am Anfang geht alles schnell, deshalb liegen die ersten Bilder dichter beieinander.
      const time = (i / (COLUMNS * ROWS - 1)) ** 1.35;
      const [color, alpha] = await page.evaluate((t: number) => window.renderBlast!(t, 256), time);
      const raw = (url: string): Promise<Buffer> => sharp(decode(url)).resize(CELL, CELL).removeAlpha().raw().toBuffer();
      const [c, a] = await Promise.all([raw(color), raw(alpha)]);
      const [ox, oy] = [(i % COLUMNS) * CELL, Math.floor(i / COLUMNS) * CELL];
      for (let y = 0; y < CELL; y++) {
        for (let x = 0; x < CELL; x++) {
          const s = (y * CELL + x) * 3;
          atlas.set([c[s]!, c[s + 1]!, c[s + 2]!, a[s]!], ((oy + y) * width + ox + x) * 4);
        }
      }
    }
  });
  const info = await sharp(atlas, { raw: { width, height: ROWS * CELL, channels: 4 } }).webp({ quality: 80, alphaQuality: 70, exact: true, effort: 6 }).toFile(`${OUT}explosion.webp`);
  console.log(`explosion.webp ${(info.size / 1024).toFixed(0)} kB`);
}
