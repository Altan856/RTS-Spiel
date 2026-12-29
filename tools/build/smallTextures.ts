/**
 * Legt beim Bauen neben jede Modelltextur eine halb so große Fassung für Handys.
 * Sie laden damit nur gut ein Drittel und müssen nichts mehr selbst verkleinern.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import sharp from 'sharp';
import type { Plugin } from 'vite';
import { smallName } from '../../src/render/models/smallName.ts';

/** Halbiert ein Bild. Der Alphakanal enthält Daten, deshalb darf er die Farben nicht gewichten: beide getrennt verkleinern. */
export async function halve(source: Uint8Array): Promise<Buffer> {
  const image = sharp(source);
  const { width, height, hasAlpha } = await image.metadata();
  const [w, h] = [Math.max(1, width >> 1), Math.max(1, height >> 1)];
  const rgb = await sharp(source).removeAlpha().resize(w, h, { fit: 'fill' }).raw().toBuffer();
  const settings = { quality: 80, smartSubsample: true, exact: true, effort: 3 };
  if (!hasAlpha) return sharp(rgb, { raw: { width: w, height: h, channels: 3 } }).webp(settings).toBuffer();
  const alpha = await sharp(source).extractChannel(3).resize(w, h, { fit: 'fill' }).raw().toBuffer();
  const joined = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgb.copy(joined, i * 4, i * 3, i * 3 + 3);
    joined[i * 4 + 3] = alpha[i]!;
  }
  return sharp(joined, { raw: { width: w, height: h, channels: 4 } }).webp({ ...settings, alphaQuality: 70 }).toBuffer();
}

/** Fertige Bilder vom letzten Bau. Der Dateiname enthält eine Prüfsumme, Altes wird also nie verwechselt. */
const CACHE = new URL('../../node_modules/.cache/kleine-texturen/', import.meta.url).pathname;
async function halveOnce(name: string, source: Uint8Array): Promise<Buffer> {
  const file = CACHE + name.replaceAll('/', '_');
  if (existsSync(file)) return readFileSync(file);
  const small = await halve(source);
  writeFileSync(file, small);
  return small;
}

export const smallTextures = (): Plugin => ({
  name: 'kleine-texturen',
  apply: 'build',
  async generateBundle(_, bundle) {
    const files = Object.values(bundle).filter((f) => f.type === 'asset' && /-(farbe|relief)-[^/]*\.webp$/.test(f.fileName));
    mkdirSync(CACHE, { recursive: true });
    let next = 0;
    await Promise.all(Array.from({ length: availableParallelism() }, async () => {
      while (next < files.length) {
        const file = files[next++]!;
        if (file.type === 'asset') this.emitFile({ type: 'asset', fileName: smallName(file.fileName), source: await halveOnce(file.fileName, file.source as Uint8Array) });
      }
    }));
  },
});
