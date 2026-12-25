/** Bodenschichten: je eine Farbtextur (Alpha = Höhe) und eine Relieftextur (RG Normale, B Rauheit, A Verdeckung). */
import sharp from 'sharp';
import { GROUND, RAW } from './sources.ts';

const OUT = new URL('../../src/assets/arena/', import.meta.url).pathname;
const SIZE = 1024;

/** Name im Spiel, Zielfarbe (Mittelwert) und wie stark dorthin gefärbt wird. */
const LAYERS: Record<(typeof GROUND)[number], { name: string; tint: [number, number, number]; strength: number }> = {
  sandy_gravel_02: { name: 'sand', tint: [196, 158, 116], strength: 0.85 },
  dry_ground_rocks: { name: 'geroell', tint: [158, 122, 88], strength: 0.75 },
  cliff_side: { name: 'klippe', tint: [160, 104, 72], strength: 0.6 },
  aerial_grass_rock: { name: 'gras', tint: [104, 108, 58], strength: 0.7 },
};

const raw = (file: string): Promise<Buffer> => sharp(file).resize(SIZE, SIZE).removeAlpha().toColourspace('srgb').raw().toBuffer();

export async function buildGround(): Promise<void> {
  await Promise.all(GROUND.map(async (id) => {
    const { name, tint, strength } = LAYERS[id];
    const read = (map: string): Promise<Buffer> => raw(`${RAW}${id}/${map}.jpg`);
    const [diff, nor, rough, ao, disp] = await Promise.all(['diff', 'nor', 'rough', 'ao', 'disp'].map(read)) as [Buffer, Buffer, Buffer, Buffer, Buffer];
    const n = SIZE * SIZE;
    const mean = [0, 0, 0];
    let [low, high] = [255, 0];
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) mean[k]! += diff[i * 3 + k]! / n;
      low = Math.min(low, disp[i * 3]!);
      high = Math.max(high, disp[i * 3]!);
    }
    const color = Buffer.alloc(n * 4);
    const relief = Buffer.alloc(n * 4);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        const v = diff[i * 3 + k]!;
        color[i * 4 + k] = Math.min(255, v * (1 + (tint[k]! / mean[k]! - 1) * strength));
      }
      color[i * 4 + 3] = (255 * (disp[i * 3]! - low)) / Math.max(1, high - low);
      relief.set([nor[i * 3]!, nor[i * 3 + 1]!, rough[i * 3]!, ao[i * 3]!], i * 4);
    }
    const save = async (data: Buffer, file: string, quality: number): Promise<void> => {
      const info = await sharp(data, { raw: { width: SIZE, height: SIZE, channels: 4 } }).webp({ quality, alphaQuality: 60, exact: true, effort: 5 }).toFile(`${OUT}${file}.webp`);
      console.log(`${file}.webp ${(info.size / 1024).toFixed(0)} kB`);
    };
    await Promise.all([save(color, `boden-${name}`, 68), save(relief, `boden-${name}-relief`, 58)]);
  }));
}
