/** Lädt Modelle (GLB) und ihre gebackenen Texturen. */
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { type GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Team } from '../../sim/types';
import type { SurfaceMaps } from '../surface';
import { type ArenaAssets, loadArena } from '../arenaAssets';
import { addDetailLevels } from './detail';
import { bakeSkeleton, type SoldierModel } from './skeletonBake';

const FILES = import.meta.glob<string>('../../assets/models/*.{glb,webp}', { query: '?url', import: 'default', eager: true });
const urlOf = (file: string): string => {
  const url = FILES[`../../assets/models/${file}`];
  if (!url) throw new Error(`Datei fehlt: ${file}`);
  return url;
};

/** Farbvariante je Seite, wie sie `tools/models/surface.ts` erzeugt. */
const LIVERIES = ['oliv', 'wueste'] as const;

export interface ModelPart {
  geometry: THREE.BufferGeometry;
  /** Drehpunkt im Modell. */
  at: THREE.Vector3;
  extras: Record<string, unknown>;
}

export interface Model {
  name: string;
  gltf: GLTF;
  parts: Record<string, ModelPart>;
  maps: [SurfaceMaps, SurfaceMaps];
}

export const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/** Handys bekommen halb so große Texturen, das spart drei Viertel des Grafikspeichers. */
const HALF_SIZE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** Bild ohne Farbumrechnung laden, damit Daten im Alphakanal unverfälscht bleiben. */
export async function decodeImage(url: string): Promise<ImageBitmap> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const blob = await response.blob();
  const options: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  const image = await createImageBitmap(blob, options);
  if (!HALF_SIZE) return image;
  const small = await createImageBitmap(blob, { ...options, resizeWidth: image.width / 2, resizeHeight: image.height / 2, resizeQuality: 'high' });
  image.close();
  return small;
}

export async function loadTexture(url: string, colorSpace: THREE.ColorSpace): Promise<THREE.Texture> {
  const texture = new THREE.Texture(await decodeImage(url));
  texture.flipY = false;
  texture.colorSpace = colorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export async function loadModel(name: string): Promise<Model> {
  const [gltf, relief, ...colors] = await Promise.all([
    loader.loadAsync(urlOf(`${name}.glb`)),
    loadTexture(urlOf(`${name}-relief.webp`), THREE.NoColorSpace),
    // Zivilgebäude haben nur eine Farbtextur.
    ...LIVERIES.filter((l) => FILES[`../../assets/models/${name}-${l}.webp`]).map((l) => loadTexture(urlOf(`${name}-${l}.webp`), THREE.SRGBColorSpace)),
  ]);
  const parts: Record<string, ModelPart> = {};
  gltf.scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const geometry = o.geometry as THREE.BufferGeometry;
    const glow = geometry.getAttribute('_glow');
    if (glow) geometry.setAttribute('glow', glow);
    geometry.deleteAttribute('_glow');
    parts[o.name] = { geometry, at: o.position.clone(), extras: o.userData };
  });
  await Promise.all(Object.values(parts).map((p) => addDetailLevels(p.geometry)));
  return { name, gltf, parts, maps: [{ color: colors[0]!, relief }, { color: colors[1] ?? colors[0]!, relief }] };
}

/** Ausgebaute Fahrzeuge und Gebäude; Soldaten kommen fertig animiert dazu. */
export const MODEL_NAMES = [
  'bulldozer', 'bulle', 'fuchs', 'haubitze', 'sammler', 'falke', 'koloss', 'adler', 'hagel', 'stachel', 'sperber', 'habicht', 'bomber', 'baustelle', 'hq', 'kraftwerk', 'raffinerie', 'kaserne', 'fabrik', 'turm', 'labor', 'waffe', 'flugfeld', 'luftabwehr',
  'wohnhaus', 'hochhaus', 'lagerhalle', 'oelpumpe',
] as const;
export const SOLDIER_NAMES = ['schuetze', 'rakete'] as const;
export type ModelName = (typeof MODEL_NAMES)[number];
export type SoldierName = (typeof SOLDIER_NAMES)[number];

export interface ModelAssets {
  models: Record<ModelName, Model>;
  soldiers: Record<SoldierName, SoldierModel>;
  arena: ArenaAssets;
}

/** `progress`: Anteil der geladenen Modelle von 0 bis 1. */
export async function loadModels(progress: (share: number) => void): Promise<ModelAssets> {
  let done = 0;
  const total = MODEL_NAMES.length + SOLDIER_NAMES.length + 1;
  const load = async (name: string): Promise<Model> => {
    const model = await loadModel(name);
    progress(++done / total);
    return model;
  };
  const [models, soldiers, arena] = await Promise.all([
    Promise.all(MODEL_NAMES.map(load)),
    Promise.all(SOLDIER_NAMES.map(load)),
    loadArena().then((a) => (progress(++done / total), a)),
  ]);
  return {
    arena,
    models: Object.fromEntries(MODEL_NAMES.map((name, i) => [name, models[i]!])) as Record<ModelName, Model>,
    soldiers: Object.fromEntries(SOLDIER_NAMES.map((name, i) => [name, bakeSkeleton(soldiers[i]!)])) as Record<SoldierName, SoldierModel>,
  };
}

export const mapsFor = (model: Model, team: Team): SurfaceMaps => model.maps[team];
