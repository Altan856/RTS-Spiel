/**
 * Fotoscans echter Materialien von Poly Haven (alle CC0). Sie geben Lack, Stahl, Beton und Stoff ihre Struktur:
 * Kratzer, Rostfahnen, Schalungsfugen, Gewebe. Die Farbe bestimmt weiter das Modell.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import type * as THREE from 'three';
import { RAW } from '../arena/sources.ts';

const SCANS = {
  lack: 'blue_metal_plate', rostfahne: 'green_metal_rust', rost: 'rusty_metal_02', rostfarbe: 'rust_coarse_01', stahl: 'metal_plate_02', wellblech: 'rusty_metal_04',
  betonwand: 'concrete_wall_008', betonboden: 'brushed_concrete', risse: 'cracked_concrete', deck: 'hangar_concrete_floor',
  jute: 'hessian_230', stoff: 'denim_fabric_03', leder: 'brown_leather', holz: 'weathered_brown_planks', erde: 'brown_mud_dry', gummi: 'asphalt_02',
} as const;
export type ScanName = keyof typeof SCANS;

interface Level {
  size: number;
  /** Farbe geteilt durch den Mittelwert, linear. */
  ratio: Float32Array;
  /** Sättigung, 0 bis 1. */
  saturation: Float32Array;
  normal: Float32Array;
}
interface Scan {
  levels: Level[];
}

const scans = new Map<ScanName, Scan>();
const FULL = 1024;
const toLinear = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));

async function fetchFile(url: string, path: string): Promise<void> {
  if (existsSync(path)) return;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  writeFileSync(path, new Uint8Array(await r.arrayBuffer()));
}

/** Holt fehlende Aufnahmen und bereitet Verkleinerungen vor. */
export async function loadScans(): Promise<void> {
  if (scans.size) return;
  const dir = `${RAW}material/`;
  mkdirSync(dir, { recursive: true });
  await Promise.all(
    (Object.entries(SCANS) as [ScanName, string][]).map(async ([name, id]) => {
      const [color, normal] = [`${dir}${id}-farbe.jpg`, `${dir}${id}-relief.jpg`];
      if (!existsSync(color) || !existsSync(normal)) {
        const files = (await (await fetch(`https://api.polyhaven.com/files/${id}`)).json()) as Record<string, Record<string, Record<string, { url: string }>>>;
        await fetchFile(files.Diffuse!['1k']!.jpg!.url, color);
        await fetchFile(files.nor_gl!['1k']!.jpg!.url, normal);
      }
      const read = (file: string): Promise<Buffer> => sharp(file).resize(FULL, FULL).removeAlpha().toColourspace('srgb').raw().toBuffer();
      const [c, n] = await Promise.all([read(color), read(normal)]);
      const mean = [0, 0, 0];
      const lin = new Float32Array(FULL * FULL * 3);
      const nor = new Float32Array(FULL * FULL * 2);
      for (let i = 0; i < FULL * FULL; i++) {
        for (let k = 0; k < 3; k++) mean[k]! += (lin[i * 3 + k] = toLinear[c[i * 3 + k]!]!) / (FULL * FULL);
        nor[i * 2] = n[i * 3]! / 127.5 - 1;
        nor[i * 2 + 1] = n[i * 3 + 1]! / 127.5 - 1;
      }
      const saturation = new Float32Array(FULL * FULL);
      for (let i = 0; i < FULL * FULL; i++) {
        const [r, g, b] = [lin[i * 3]!, lin[i * 3 + 1]!, lin[i * 3 + 2]!];
        saturation[i] = 1 - Math.min(r, g, b) / Math.max(r, g, b, 0.004);
        for (let k = 0; k < 3; k++) lin[i * 3 + k]! /= mean[k]!;
      }
      const levels: Level[] = [{ size: FULL, ratio: lin, saturation, normal: nor }];
      while (levels.at(-1)!.size > 16) levels.push(halve(levels.at(-1)!));
      scans.set(name, { levels });
    }),
  );
}

function halve(l: Level): Level {
  const size = l.size / 2;
  const shrink = (from: Float32Array, channels: number): Float32Array => {
    const out = new Float32Array(size * size * channels);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) for (let k = 0; k < channels; k++) {
      const at = (dx: number, dy: number): number => from[((y * 2 + dy) * l.size + x * 2 + dx) * channels + k]!;
      out[(y * size + x) * channels + k] = (at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1)) / 4;
    }
    return out;
  };
  return { size, ratio: shrink(l.ratio, 3), saturation: shrink(l.saturation, 1), normal: shrink(l.normal, 2) };
}

export interface Sample {
  r: number;
  g: number;
  b: number;
  /** Helligkeit gegenüber dem Mittelwert. */
  light: number;
  saturation: number;
  /** Neigung der Oberfläche im Raum. */
  bump: [number, number, number];
}

/**
 * Tastet eine Aufnahme an einer Stelle des Modells ab. Projiziert wird entlang der Achse, zu der die Fläche zeigt,
 * an Wänden läuft die Bildhöhe nach oben, damit Rostfahnen nach unten zeigen.
 * `tile`: Kantenlänge einer Kachel in Einheiten, `density`: Bildpunkte je Einheit der Zieltextur.
 */
export function scan(name: ScanName, p: THREE.Vector3, n: THREE.Vector3, tile: number, density: number, shift = 0): Sample {
  const { levels } = scans.get(name)!;
  const wanted = Math.log2(Math.max(1, FULL / tile / density));
  const l = levels[Math.min(levels.length - 1, Math.round(wanted))]!;
  const [ax, ay, az] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
  let [u, v] = [p.x, -p.z];
  let [U, V]: [[number, number, number], [number, number, number]] = [[1, 0, 0], [0, 0, -1]];
  if (ay < Math.max(ax, az)) {
    V = [0, 1, 0];
    v = p.y;
    if (ax > az) [u, U] = [p.z, [0, 0, 1]];
    else [u, U] = [p.x, [1, 0, 0]];
  }
  const s = l.size;
  const fx = (((u / tile + shift * 0.37) % 1) + 1) % 1 * s - 0.5;
  // Bildzeilen laufen nach unten
  const fy = (((-v / tile + shift * 0.61) % 1) + 1) % 1 * s - 0.5;
  const [x0, y0] = [Math.floor(fx), Math.floor(fy)];
  const [tx, ty] = [fx - x0, fy - y0];
  const id = (x: number, y: number): number => ((y + s) % s) * s + ((x + s) % s);
  const [a, b, c, d] = [id(x0, y0), id(x0 + 1, y0), id(x0, y0 + 1), id(x0 + 1, y0 + 1)];
  const mix = (from: Float32Array, channels: number, k: number): number =>
    (from[a * channels + k]! * (1 - tx) + from[b * channels + k]! * tx) * (1 - ty) + (from[c * channels + k]! * (1 - tx) + from[d * channels + k]! * tx) * ty;
  const [r, g, bl] = [mix(l.ratio, 3, 0), mix(l.ratio, 3, 1), mix(l.ratio, 3, 2)];
  const [nu, nv] = [mix(l.normal, 2, 0), mix(l.normal, 2, 1)];
  return {
    r, g, b: bl, light: r * 0.3 + g * 0.55 + bl * 0.15, saturation: mix(l.saturation, 1, 0),
    bump: [U[0] * nu + V[0] * nv, U[1] * nu + V[1] * nv, U[2] * nu + V[2] * nv],
  };
}
