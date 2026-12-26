/**
 * Erzeugt Modelle und Texturen: `npm run models` für alle, `npm run models -- bulle fuchs` für einzelne.
 * Mehrere Modelle entstehen gleichzeitig in eigenen Prozessen.
 */
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import sharp from 'sharp';
import { MODELS } from './catalog.ts';
import { writeGlb } from './glb.ts';
import { bakeSurface, LIVERIES } from './surface.ts';

const OUT = new URL('../../src/assets/models/', import.meta.url).pathname;
/** WebP-Qualität. So gewählt, dass der erste Start unter 25 MB bleibt. */
const QUALITY = 70;
const names = process.argv.slice(2);

if (names.length === 1) await buildOne(names[0]!);
else await buildMany(names.length ? names : Object.keys(MODELS));

async function buildOne(name: string): Promise<void> {
  const create = MODELS[name];
  if (!create) throw new Error(`Unbekanntes Modell: ${name}`);
  const { parts, rig, surface } = create();
  const { baked, uv } = await bakeSurface(parts, surface);
  console.log(await writeGlb(`${OUT}${name}.glb`, parts, uv, rig));
  const save = async (data: Uint8Array, file: string, quality: number): Promise<void> => {
    const info = await sharp(data, { raw: { width: baked.width, height: baked.height, channels: 4 } })
      .webp({ quality, alphaQuality: 60, smartSubsample: true, exact: true, effort: 5 })
      .toFile(`${OUT}${file}.webp`);
    console.log(`  ${file}.webp ${(info.size / 1024).toFixed(0)} kB`);
  };
  await Promise.all([
    ...(surface.neutral ? LIVERIES.slice(0, 1) : LIVERIES).map((l, i) => save(baked.color[i]!, `${name}-${l.name}`, QUALITY)),
    save(baked.surface, `${name}-relief`, 63),
  ]);
}

async function buildMany(list: string[]): Promise<void> {
  const queue = [...list];
  const worker = async (): Promise<void> => {
    for (let name = queue.shift(); name; name = queue.shift()) {
      const code = await new Promise((done) => {
        spawn(process.execPath, [new URL(import.meta.url).pathname, name!], { stdio: 'inherit' }).on('exit', done);
      });
      if (code !== 0) throw new Error(`${name} fehlgeschlagen`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, worker));
}
