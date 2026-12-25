/** Vier Arten von Explosionen als Bilderfolgen: je 6 × 6 Bilder, zusammen in einer Textur. */
import sharp from 'sharp';
import { decode, withBrowser } from './browser.ts';

const OUT = new URL('../../src/assets/arena/', import.meta.url).pathname;
const [GRID, CELL] = [6, 192];
const FRAMES = GRID * GRID;

type V3 = [number, number, number];

export interface BlastLook {
  /** Ausdehnung: schlagartiger Anteil, dessen Tempo, langsamer Anteil. */
  grow: V3;
  /** Wie hoch die Wolke steigt. */
  rise: number;
  /** Dicke des Stiels zum Boden, macht aus dem Ball einen Pilz. */
  stem: number;
  /** Strahlen aus Erde und Splittern. */
  spikes: number;
  /** Hitze am Anfang, Abkühlung, Leuchtkraft. */
  heat: V3;
  /** Rauchfarbe zu Beginn und am Ende. */
  dark: V3;
  pale: V3;
  seed: number;
  fadeFrom: number;
}

/** Reihenfolge wie `BLAST_KINDS` in src/render/blasts.ts. */
const LOOKS: BlastLook[] = [
  // Feuerball: Treibstoff, viel Glut in den Falten
  { grow: [0.3, 9, 0.1], rise: 0.42, stem: 0.55, spikes: 0, heat: [0.98, 2.05, 2], dark: [0.05, 0.043, 0.038], pale: [0.19, 0.165, 0.14], seed: 0, fadeFrom: 0.55 },
  // Granate: kurzer Blitz, Erdstrahlen, brauner Staub
  { grow: [0.1, 16, 0.07], rise: 0.14, stem: 0.8, spikes: 2.1, heat: [0.7, 5.2, 2.2], dark: [0.11, 0.08, 0.055], pale: [0.4, 0.31, 0.22], seed: 13, fadeFrom: 0.35 },
  // Pilz: große Ladung, steigt hoch und rollt sich ein
  { grow: [0.26, 6, 0.12], rise: 0.72, stem: 0.95, spikes: 0.5, heat: [1.05, 1.75, 2.1], dark: [0.055, 0.045, 0.038], pale: [0.24, 0.205, 0.17], seed: 29, fadeFrom: 0.6 },
  // Ölbrand: rote Flammen, dicker schwarzer Qualm
  { grow: [0.24, 7, 0.17], rise: 0.52, stem: 0.6, spikes: 0.25, heat: [0.66, 1.55, 1.5], dark: [0.014, 0.012, 0.011], pale: [0.06, 0.053, 0.048], seed: 47, fadeFrom: 0.6 },
];

export async function buildBlast(): Promise<void> {
  const side = GRID * CELL;
  const width = side * 2;
  const atlas = Buffer.alloc(width * width * 4);
  await withBrowser('blast.html', 'renderBlast', async (open) => {
    const page = await open();
    for (const [kind, look] of LOOKS.entries()) {
      for (let i = 0; i < FRAMES; i++) {
        // Am Anfang geht alles schnell, deshalb liegen die ersten Bilder dichter beieinander.
        const time = (i / (FRAMES - 1)) ** 1.35;
        const [color, alpha] = await page.evaluate(([t, l]: [number, BlastLook]) => window.renderBlast!(t, 224, l), [time, look]);
        const raw = (url: string): Promise<Buffer> => sharp(decode(url)).resize(CELL, CELL).removeAlpha().raw().toBuffer();
        const [c, a] = await Promise.all([raw(color), raw(alpha)]);
        const ox = (kind % 2) * side + (i % GRID) * CELL;
        const oy = Math.floor(kind / 2) * side + Math.floor(i / GRID) * CELL;
        for (let y = 0; y < CELL; y++) {
          for (let x = 0; x < CELL; x++) {
            const s = (y * CELL + x) * 3;
            atlas.set([c[s]!, c[s + 1]!, c[s + 2]!, a[s]!], ((oy + y) * width + ox + x) * 4);
          }
        }
      }
      console.log(`Explosion ${kind + 1} von ${LOOKS.length}`);
    }
  });
  const info = await sharp(atlas, { raw: { width, height: width, channels: 4 } }).webp({ quality: 78, alphaQuality: 65, exact: true, effort: 6 }).toFile(`${OUT}explosion.webp`);
  console.log(`explosion.webp ${(info.size / 1024).toFixed(0)} kB`);
}
