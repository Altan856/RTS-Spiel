/** Fotoscans von Poly Haven (https://polyhaven.com), alle CC0. Rohdaten liegen nicht im Projekt, `download` holt sie. */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const GROUND = ['sandy_gravel_02', 'dry_ground_rocks', 'cliff_side', 'aerial_grass_rock'] as const;
/** Beläge für Straßen und Gehwege. Laden nur auf Karten mit Straßen. */
export const PAVING = ['asphalt_01', 'concrete_pavement_02'] as const;
export const BOULDERS = ['namaqualand_boulder_02', 'namaqualand_boulder_03', 'namaqualand_boulder_04', 'namaqualand_boulder_06'] as const;
export const PLANTS = ['quiver_tree_01', 'quiver_tree_02', 'jacaranda_tree', 'searsia_lucida', 'searsia_burchellii', 'wild_rooibos_bush'] as const;

/** Ordner für die Rohdaten, nicht im Repository. */
export const RAW = process.env.ARENA_RAW ?? new URL('../../.arena-raw/', import.meta.url).pathname;

const api = async (id: string): Promise<Record<string, never>> => (await fetch(`https://api.polyhaven.com/files/${id}`)).json() as never;

async function save(url: string, path: string): Promise<void> {
  if (existsSync(path)) return;
  mkdirSync(dirname(path), { recursive: true });
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  writeFileSync(path, new Uint8Array(await response.arrayBuffer()));
}

export async function download(): Promise<void> {
  const jobs: Promise<void>[] = [];
  for (const id of [...GROUND, ...PAVING]) {
    const files = (await api(id)) as Record<string, Record<string, Record<string, { url: string }>>>;
    for (const [key, name] of [['Diffuse', 'diff'], ['nor_gl', 'nor'], ['Rough', 'rough'], ['AO', 'ao'], ['Displacement', 'disp']] as const) {
      jobs.push(save(files[key]!['1k']!.jpg!.url, `${RAW}${id}/${name}.jpg`));
    }
  }
  for (const id of [...BOULDERS, ...PLANTS]) {
    const files = (await api(id)) as Record<string, any>;
    const { gltf } = files.gltf['1k'];
    jobs.push(save(gltf.url, `${RAW}${id}/${id}.gltf`));
    for (const [path, file] of Object.entries(gltf.include as Record<string, { url: string }>)) jobs.push(save(file.url, `${RAW}${id}/${path}`));
    const alpha = files.leaves_alpha ?? files.Alpha;
    if (alpha) jobs.push(save(alpha['1k'].jpg.url, `${RAW}${id}/alpha.jpg`));
  }
  await Promise.all(jobs);
}
