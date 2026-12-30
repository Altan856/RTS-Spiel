/**
 * Erzeugt Modelle und Texturen: `npm run models` für alle, `npm run models -- bulle fuchs` für einzelne.
 * Mehrere Modelle entstehen gleichzeitig in eigenen Prozessen.
 */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import sharp from 'sharp';
import { MODELS } from './catalog.ts';
import { writeGlb } from './glb.ts';
import { bakeSurface } from './surface.ts';

const OUT = new URL('../../src/assets/models/', import.meta.url).pathname;
/** WebP-Qualität. So gewählt, dass der erste Start unter 25 MB bleibt. */
const QUALITY = 70;
/** `ENTWURF=0.5` backt mit halber Auflösung, nur um Formen schnell zu prüfen. */
const DRAFT = Number(process.env.ENTWURF ?? 1);
const names = process.argv.slice(2);

if (names[0] === '--helfer') help();
else if (names.length === 1) await buildOne(names[0]!);
else await buildMany(names.length ? names : Object.keys(MODELS));

async function buildOne(name: string): Promise<void> {
  const create = MODELS[name];
  if (!create) throw new Error(`Unbekanntes Modell: ${name}`);
  const source = create();
  const { rig } = source;
  // Drehteile werden eigene Teile und für sich allein gebacken, sonst malen sie einen festen Schatten
  const turning = source.parts.flatMap((p) => p.mesh.turning);
  const parts = [...source.parts, ...turning];
  const surface = turning.length
    ? { ...source.surface, place: { ...source.surface.place, ...Object.fromEntries(turning.map((t) => [t.name, t.at])) }, alone: [...(source.surface.alone ?? []), ...turning.map((t) => t.name)] }
    : source.surface;
  const { baked, uv } = await bakeSurface(parts, { ...surface, resolution: Math.round(surface.resolution * DRAFT) });
  console.log(await writeGlb(`${OUT}${name}.glb`, parts, uv, rig));
  const save = async (data: Uint8Array, file: string, quality: number): Promise<void> => {
    const info = await sharp(data, { raw: { width: baked.width, height: baked.height, channels: 4 } })
      .webp({ quality, alphaQuality: 60, smartSubsample: true, exact: true, effort: 5 })
      .toFile(`${OUT}${file}.webp`);
    console.log(`  ${file}.webp ${(info.size / 1024).toFixed(0)} kB`);
  };
  // Modelle ohne Landeskürzel gehören zum ersten Start und müssen kleiner sein
  const basic = !name.includes('-');
  await Promise.all([
    save(baked.color, `${name}-farbe`, basic ? 62 : QUALITY),
    save(baked.surface, `${name}-relief`, basic ? 54 : 63),
  ]);
}

/** Vier Helfer backen nacheinander, was in der Schlange steht. Aufnahmen und warmer Code bleiben so im Speicher. */
async function buildMany(list: string[]): Promise<void> {
  const queue = [...list];
  const worker = (): Promise<void> =>
    new Promise((done, fail) => {
      const child = fork(new URL(import.meta.url).pathname, ['--helfer']);
      const next = (): void => {
        const name = queue.shift();
        if (name) child.send(name);
        else child.disconnect();
      };
      child.on('message', next);
      child.on('exit', (code) => (code ? fail(new Error('Ein Helfer ist abgebrochen')) : done()));
    });
  await Promise.all(Array.from({ length: Math.min(4, availableParallelism(), list.length) }, worker));
}

function help(): void {
  process.on('message', (name: string) => {
    buildOne(name).then(() => process.send!('fertig'), (e) => {
      console.error(name, e);
      process.exit(1);
    });
  });
  process.send!('bereit');
}
