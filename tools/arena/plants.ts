/** Pflanzen als Bilder: Farbe mit Alpha und Schattenriss, viele Pflanzen in je einer Textur. */
import { createServer } from 'vite';
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { PlantOrder, PlantPicture } from './sprites.ts';
import { PLANTS, RAW } from './sources.ts';

const OUT = new URL('../../src/assets/arena/', import.meta.url).pathname;
const ROOT = new URL('../../', import.meta.url).pathname;
const CELL = 512;
const COLUMNS = 4;
const SHADOW_CELL = 192;
/** Durchscheinendes Licht in den Blättern fehlt beim Rendern, deshalb werden die Bilder aufgehellt. */
const BRIGHTEN: Record<(typeof PLANTS)[number], [number, number, number]> = {
  quiver_tree_01: [1.35, 1.3, 1.15], quiver_tree_02: [1.35, 1.3, 1.15], jacaranda_tree: [1.18, 1.12, 0.75],
  searsia_lucida: [1.25, 1.12, 0.8], searsia_burchellii: [1.7, 1.6, 1.3], wild_rooibos_bush: [1.6, 1.5, 1.2],
};

/** Art im Spiel, Quelle und Drehungen. */
const ORDERS: { kind: 'baum' | 'busch' | 'akazie'; id: (typeof PLANTS)[number]; node?: string; alpha: boolean; turns: number[] }[] = [
  { kind: 'baum', id: 'quiver_tree_02', alpha: false, turns: [0, 1.4, 3.1] },
  { kind: 'baum', id: 'quiver_tree_01', alpha: false, turns: [0.4, 2.5] },
  { kind: 'akazie', id: 'jacaranda_tree', alpha: true, turns: [0, 2.2, 4.1] },
  { kind: 'busch', id: 'searsia_lucida', node: 'searsia_lucida_a', alpha: true, turns: [0, 2] },
  { kind: 'busch', id: 'searsia_lucida', node: 'searsia_lucida_c', alpha: true, turns: [1] },
  { kind: 'busch', id: 'searsia_burchellii', node: 'searsia_burchellii_medium', alpha: true, turns: [0, 2.6] },
  { kind: 'busch', id: 'wild_rooibos_bush', node: 'wild_rooibos_bush_a', alpha: true, turns: [0, 2.4] },
];

export async function buildPlants(): Promise<void> {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const server = await createServer({ root: ROOT, server: { port: 5290, fs: { allow: [ROOT, RAW] } }, logLevel: 'error' });
  await server.listen();
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pictures: { kind: string; id: (typeof PLANTS)[number]; p: PlantPicture }[] = [];
  try {
    for (const o of ORDERS) {
      const page = await browser.newPage();
      page.on('pageerror', (e: Error) => console.error(e.message));
      await page.goto('http://localhost:5290/tools/arena/sprites.html');
      await page.waitForFunction(() => 'renderPlant' in window);
      const base = `/@fs${RAW}${o.id}/`;
      const order: PlantOrder = { url: `${base}${o.id}.gltf`, alpha: o.alpha ? `${base}alpha.jpg` : null, turns: o.turns, ...(o.node && { node: o.node }) };
      const list = (await page.evaluate((x: PlantOrder) => window.renderPlant!(x), order)) as PlantPicture[];
      for (const p of list) pictures.push({ kind: o.kind, id: o.id, p });
      console.log(`${o.id} ${o.node ?? ''}: ${list.length} Bilder`);
      await page.close();
    }
  } finally {
    await browser.close();
    await server.close();
  }
  const rows = Math.ceil(pictures.length / COLUMNS);
  const [width, height] = [COLUMNS * CELL, rows * CELL];
  const atlas = Buffer.alloc(width * height * 4);
  const shadows = Buffer.alloc(COLUMNS * SHADOW_CELL * rows * SHADOW_CELL);
  const decode = (url: string): Buffer => Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  for (const [i, { id, p }] of pictures.entries()) {
    const [cx, cy] = [i % COLUMNS, Math.floor(i / COLUMNS)];
    const cell = spread(await sharp(decode(p.color)).linear([...BRIGHTEN[id], 1], [4, 4, 0, 0]).resize(CELL, CELL, { kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer(), CELL);
    for (let y = 0; y < CELL; y++) cell.copy(atlas, ((cy * CELL + y) * width + cx * CELL) * 4, y * CELL * 4, (y + 1) * CELL * 4);
    const alpha = await sharp(decode(p.shadow)).ensureAlpha().extractChannel(3).resize(SHADOW_CELL, SHADOW_CELL).raw().toBuffer();
    for (let y = 0; y < SHADOW_CELL; y++) alpha.copy(shadows, (cy * SHADOW_CELL + y) * COLUMNS * SHADOW_CELL + cx * SHADOW_CELL, y * SHADOW_CELL, (y + 1) * SHADOW_CELL);
  }
  const a = await sharp(atlas, { raw: { width, height, channels: 4 } }).webp({ quality: 80, alphaQuality: 80, exact: true, effort: 5 }).toFile(`${OUT}pflanzen.webp`);
  const b = await sharp(shadows, { raw: { width: COLUMNS * SHADOW_CELL, height: rows * SHADOW_CELL, channels: 1 } }).webp({ quality: 70 }).toFile(`${OUT}pflanzen-schatten.webp`);
  const round = (v: number): number => Math.round(v * 1e4) / 1e4;
  writeFileSync(`${OUT}pflanzen.json`, `${JSON.stringify({
    columns: COLUMNS, rows,
    sprites: pictures.map(({ kind, p }) => ({ kind, span: round(p.span), foot: round(p.foot), shadowSpan: round(p.shadowSpan), shadowFoot: round(p.shadowFoot) })),
  }, null, 1)}\n`);
  console.log(`pflanzen.webp ${(a.size / 1024).toFixed(0)} kB, Schatten ${(b.size / 1024).toFixed(0)} kB`);
}

/** Farbe über den Rand hinaus ausbreiten, damit beim Verkleinern keine dunklen Säume entstehen. */
function spread(data: Buffer, size: number): Buffer {
  let known = new Uint8Array(size * size);
  for (let i = 0; i < size * size; i++) known[i] = data[i * 4 + 3]! > 100 ? 1 : 0;
  for (let pass = 0; pass < 14; pass++) {
    const next = known.slice();
    for (let i = 0; i < size * size; i++) {
      if (known[i]) continue;
      let [r, g, b, n] = [0, 0, 0, 0];
      const x = i % size;
      for (const [dx, d] of [[-1, -1], [1, 1], [0, -size], [0, size]] as const) {
        const j = i + d;
        if (j < 0 || j >= size * size || x + dx < 0 || x + dx >= size || !known[j]) continue;
        r += data[j * 4]!;
        g += data[j * 4 + 1]!;
        b += data[j * 4 + 2]!;
        n++;
      }
      if (!n) continue;
      data.set([r / n, g / n, b / n], i * 4);
      next[i] = 1;
    }
    known = next;
  }
  return data;
}
