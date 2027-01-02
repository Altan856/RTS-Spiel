/** Lädt Modelle (GLB) und ihre gebackenen Texturen. */
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { type GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { load } from '../../core/fetching';
import type { Look } from '../../data/construction';
import type { SurfaceMaps } from '../surface';
import { type ArenaAssets, loadArena } from '../arenaAssets';
import { addDetailLevels } from './detail';
import { smallName } from './smallName';
import { bakeSkeleton, type SoldierModel } from './skeletonBake';

const FILES = import.meta.glob<string>('../../assets/models/*.{glb,webp}', { query: '?url', import: 'default', eager: true });
const urlOf = (file: string): string => {
  const url = FILES[`../../assets/models/${file}`];
  if (!url) throw new Error(`Datei fehlt: ${file}`);
  return url;
};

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
  /** Die Teamfarbe setzt erst der Shader ein. */
  maps: SurfaceMaps;
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/** Handys bekommen halb so große Texturen, das spart drei Viertel des Grafikspeichers. */
const HALF_SIZE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** Bild ohne Farbumrechnung laden, damit Daten im Alphakanal unverfälscht bleiben. */
export async function decodeImage(url: string): Promise<ImageBitmap> {
  const options: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  // Im fertigen Spiel liegt die kleine Fassung schon bereit, nur beim Entwickeln wird hier verkleinert
  if (HALF_SIZE && import.meta.env.PROD && /-(farbe|relief)-[^/]*\.webp$/.test(url)) {
    const small = await load(smallName(url));
    if (small.ok && small.headers.get('content-type')?.startsWith('image/')) return createImageBitmap(await small.blob(), options);
  }
  const response = await load(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const blob = await response.blob();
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

export async function loadGltf(url: string): Promise<GLTF> {
  const response = await load(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return loader.parseAsync(await response.arrayBuffer(), '');
}

export async function loadModel(name: string): Promise<Model> {
  const [gltf, relief, color] = await Promise.all([
    loadGltf(urlOf(`${name}.glb`)),
    loadTexture(urlOf(`${name}-relief.webp`), THREE.NoColorSpace),
    loadTexture(urlOf(`${name}-farbe.webp`), THREE.SRGBColorSpace),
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
  color.name = name;
  return { name, gltf, parts, maps: { color, relief } };
}

/** Ausgebaute Fahrzeuge und Gebäude; Soldaten kommen fertig animiert dazu. */
export const MODEL_NAMES = [
  'bulldozer', 'bulle', 'fuchs', 'haubitze', 'sammler', 'falke', 'koloss', 'adler', 'hagel', 'stachel', 'sperber', 'habicht', 'bomber', 'frachter', 'baustelle', 'leben', 'vorrat', 'hq', 'kraftwerk', 'raffinerie', 'kaserne', 'fabrik', 'turm', 'labor', 'luftabwehr',
  'wohnhaus', 'hochhaus', 'lagerhalle', 'oelpumpe',
] as const;
const BASE_SOLDIERS = ['schuetze', 'rakete'] as const;
/** Bauarbeiter, gehören zu keiner Seite. */
const CIVILIANS = ['arbeiter', 'pilot', 'fahrer', 'haeftling', 'decksmann'] as const;
const PEOPLE = [...BASE_SOLDIERS, ...CIVILIANS];
export type SoldierName = 'schuetze' | 'rakete' | 'scharfschuetze' | 'moerser' | 'sanitaeter' | 'pionier' | 'kommando' | 'offizier';
export type ModelName = (typeof MODEL_NAMES)[number];

/** Modelle eines Landes. Sie werden erst geladen, wenn es mitspielt. */
export interface LookAssets {
  /** Schlüssel ist die Art, also zum Beispiel `hq`, `schuetze` oder `drohne`. */
  models: Map<string, Model>;
  soldiers: Map<string, SoldierModel>;
}

/** Soldaten, die mit dem Land nachgeladen werden. Alle bewegen sich mit den Animationen des Schützen. */
const TROOPS: SoldierName[] = ['scharfschuetze', 'moerser', 'sanitaeter', 'pionier', 'kommando', 'offizier'];
/** Neuere Modelle, die auch das Syndikat erst beim Spielstart lädt. */
const LATE = ['raketen', 'flak', 'abfang', 'schnellfeuer', 'pak', 'rampe', 'bunker', 'warnturm', 'handel', 'gefaengnis', 'transporter', 'taifun', 'kuppel', 'schirm', 'lastenheli', 'spaeher', 'frachter', 'frachthof'];

/** Schiffe und Hafen, geladen nur für Karten mit Meer. */
const NAVAL = ['patrouille', 'zerstoerer', 'kreuzer', 'schlachtschiff', 'landungsboot', 'traeger', 'werft'];

const BUILDINGS = ['hq', 'kraftwerk', 'raffinerie', 'kaserne', 'fabrik', 'turm', 'labor', 'waffe', 'luftabwehr', 'flugfeld'];
const VEHICLES = ['bulldozer', 'bulle', 'fuchs', 'haubitze', 'sammler', 'falke', 'koloss', 'adler', 'hagel', 'stachel', 'sperber', 'habicht'];

/** Voll ausgestattetes Land mit seiner Spezialeinheit. */
const full = (...special: string[]): { own: string[]; shared: string[]; soldiers: SoldierName[] } => ({ own: [...BUILDINGS, ...VEHICLES, ...LATE, 'bomber', ...special], shared: [], soldiers: [...BASE_SOLDIERS, ...TROOPS] });

const LOOK_MODELS: Record<Look, { own: string[]; shared: string[]; soldiers: SoldierName[] }> = {
  '': { own: [...LATE, 'waffe', 'flugfeld'], shared: [], soldiers: TROOPS },
  usa: { own: [...BUILDINGS, ...VEHICLES, ...LATE, 'bomber', 'modul'], shared: ['drohne'], soldiers: [...BASE_SOLDIERS, ...TROOPS] },
  china: { own: [...BUILDINGS, ...VEHICLES, ...LATE, 'bomber'], shared: ['walze'], soldiers: [...BASE_SOLDIERS, ...TROOPS] },
  grf: { own: [...BUILDINGS.filter((b) => b !== 'kraftwerk'), ...VEHICLES, ...LATE, 'bomber', 'technical', 'sprengwagen', 'kamikaze'], shared: [], soldiers: [...BASE_SOLDIERS, ...TROOPS] },
  tuerkei: full('langdrohne'), russland: full('glutwerfer', 'kamikaze'), europa: full('lichtlanze'), arabien: full('wuestenjaeger', 'kamikaze'), indien: full('donnerkeil'),
  pakistan: full('bergpanzer'), japan: full('railpanzer'), afrika: full('kampfgespann'), suedamerika: full('jaguar'),
};

type Progress = (share: number) => void;
/** Was gerade lädt. Wer dasselbe noch einmal will, wartet mit, statt es doppelt zu holen. */
const underway = new Map<string, { result: Promise<unknown>; listeners: Set<Progress> }>();
function shared<T>(key: string, progress: Progress, run: (tell: Progress) => Promise<T>): Promise<T> {
  let entry = underway.get(key);
  if (!entry) {
    const listeners = new Set<Progress>();
    entry = { listeners, result: run((share) => listeners.forEach((l) => l(share))).finally(() => underway.delete(key)) };
    underway.set(key, entry);
  }
  entry.listeners.add(progress);
  return entry.result as Promise<T>;
}

/** Holt eine Liste. `gentle`: immer nur wenige zugleich, damit das laufende Spiel nicht ruckelt. */
async function fetchAll<T, R>(list: readonly T[], gentle: boolean, get: (item: T) => Promise<R>): Promise<R[]> {
  if (!gentle) return Promise.all(list.map(get));
  const results: R[] = [];
  let next = 0;
  await Promise.all([0, 1].map(async () => {
    while (next < list.length) {
      const i = next++;
      results[i] = await get(list[i]!);
      await new Promise((r) => setTimeout(r, 25));
    }
  }));
  return results;
}

/** Lädt das Aussehen eines Landes nach. `progress`: Anteil von 0 bis 1. */
export const loadLook = (assets: ModelAssets, look: Look, progress: Progress, gentle = false): Promise<void> =>
  assets.looks.has(look) ? Promise.resolve() : shared(`land ${look}`, progress, (tell) => fetchLook(assets, look, tell, gentle));

async function fetchLook(assets: ModelAssets, look: Look, progress: Progress, gentle: boolean): Promise<void> {
  const { own, soldiers: troops } = LOOK_MODELS[look];
  const common = [...LOOK_MODELS[look].shared, 'mauer'];
  const total = own.length + common.length + troops.length;
  let done = 0;
  const load = async (type: string, file: string): Promise<[string, Model]> => {
    const model = await loadModel(file);
    progress(++done / total);
    return [type, model];
  };
  const named = (t: string): string => (look ? `${look}-${t}` : t);
  const [models, soldiers] = await Promise.all([
    fetchAll([...own.map((t) => [t, named(t)] as const), ...common.map((t) => [t, t] as const)], gentle, ([t, file]) => load(t, file)),
    fetchAll(troops, gentle, (t) => load(t, named(t))),
  ]);
  const baked = new Map<string, SoldierModel>();
  for (const [t, m] of soldiers) {
    baked.set(t, bakeSkeleton(m, assets.soldiers.schuetze));
    if (gentle) await new Promise((r) => setTimeout(r, 25));
  }
  assets.looks.set(look, { models: new Map(models), soldiers: baked });
}

/** Häuser, die es nur in Städten gibt. Sie laden erst mit einer Karte, die eine Stadt hat. */
const TOWN_HOUSES = ['buero', 'laden', 'tankstelle', 'altbau', 'hotel', 'glasturm', 'markthalle', 'parkhaus'];
/** Passanten, gehören zu keiner Seite. */
const TOWNSFOLK = ['passant', 'passantin', 'geschaeftsmann'];
export const hasTown = (assets: ModelAssets): boolean => TOWN_HOUSES[0]! in assets.models;
/** Liefert, was neu dazukam. null = war schon da. */
export const loadTown = (assets: ModelAssets, progress: Progress): Promise<Map<string, Model> | null> => (hasTown(assets) ? Promise.resolve(null) : shared('stadt', progress, (tell) => fetchTown(assets, tell)));
/** Nur die Leute, für die Siegesparade auf Karten ohne Stadt. */
export const loadFolk = (assets: ModelAssets): Promise<void> => (assets.townsfolk ? Promise.resolve() : shared('leute', () => undefined, async () => {
  const models = await Promise.all(TOWNSFOLK.map((t) => loadModel(t)));
  assets.townsfolk ??= models.map((m) => bakeSkeleton(m, assets.soldiers.schuetze));
}));
async function fetchTown(assets: ModelAssets, progress: Progress): Promise<Map<string, Model>> {
  const all = assets.models as Record<string, Model>;
  let done = 0;
  const load = async (t: string): Promise<[string, Model]> => {
    const model = await loadModel(t);
    progress(++done / (TOWN_HOUSES.length + TOWNSFOLK.length));
    return [t, model];
  };
  const [models, folk] = await Promise.all([Promise.all(TOWN_HOUSES.map(load)), Promise.all(TOWNSFOLK.map(load))]);
  assets.townsfolk = folk.map(([, m]) => bakeSkeleton(m, assets.soldiers.schuetze));
  for (const [t, m] of models) all[t] = m;
  return new Map(models);
}

/** Lädt die Schiffe eines Landes zu einem schon geladenen Aussehen. Liefert, was neu dazukam. */
export const hasFleet = (assets: ModelAssets, look: Look): boolean => assets.looks.get(look)?.models.has('werft') ?? false;
export const loadFleet = (assets: ModelAssets, look: Look, progress: Progress, gentle = false): Promise<Map<string, Model> | null> => {
  const own = assets.looks.get(look);
  return !own || own.models.has('werft') ? Promise.resolve(null) : shared(`flotte ${look}`, progress, (tell) => fetchFleet(own, look, tell, gentle));
};
async function fetchFleet(own: LookAssets, look: Look, progress: Progress, gentle: boolean): Promise<Map<string, Model>> {
  let done = 0;
  // Japans Träger startet Sturzdrohnen statt Jets
  const list = [...NAVAL, ...(look === 'japan' ? ['sturzdrohne'] : []), ...(look === 'grf' || look === 'russland' || look === 'arabien' ? ['sprengboot'] : [])];
  const models = await fetchAll(list, gentle, async (t): Promise<[string, Model]> => {
    const model = await loadModel(look ? `${look}-${t}` : t);
    progress(++done / list.length);
    return [t, model];
  });
  for (const [t, m] of models) own.models.set(t, m);
  return new Map(models);
}

/** Gibt den Grafikspeicher der Länder frei, die nicht mitspielen. Wird ein Modell doch gebraucht, lädt Three.js es von selbst neu hoch. */
export function freeUnused(assets: ModelAssets, used: readonly Look[]): void {
  const idle: Model[] = [];
  for (const [look, own] of assets.looks) if (!used.includes(look)) idle.push(...own.models.values(), ...[...own.soldiers.values()].map((s) => s.model));
  if (!used.includes('')) idle.push(...Object.values(assets.models), ...Object.values(assets.soldiers).map((s) => s.model));
  for (const { maps } of idle) {
    maps.color.dispose();
    maps.relief.dispose();
  }
}

export interface ModelAssets {
  /** Passanten, erst geladen, wenn eine Karte eine Stadt hat. */
  townsfolk?: SoldierModel[];
  /** Nachgeladene Länder. */
  looks: Map<Look, LookAssets>;
  models: Record<ModelName, Model>;
  soldiers: Record<(typeof PEOPLE)[number], SoldierModel>;
  arena: ArenaAssets;
}

/** `progress`: Anteil der geladenen Modelle von 0 bis 1. */
export async function loadModels(progress: (share: number) => void): Promise<ModelAssets> {
  let done = 0;
  const total = MODEL_NAMES.length + PEOPLE.length + 1;
  const load = async (name: string): Promise<Model> => {
    const model = await loadModel(name);
    progress(++done / total);
    return model;
  };
  const [models, soldiers, arena] = await Promise.all([
    Promise.all(MODEL_NAMES.map(load)),
    Promise.all(PEOPLE.map(load)),
    loadArena().then((a) => (progress(++done / total), a)),
  ]);
  const rifleman = bakeSkeleton(soldiers[PEOPLE.indexOf('schuetze')]!);
  return {
    looks: new Map(),
    arena,
    models: Object.fromEntries(MODEL_NAMES.map((name, i) => [name, models[i]!])) as Record<ModelName, Model>,
    soldiers: Object.fromEntries(PEOPLE.map((name, i) => [name, name === 'schuetze' ? rifleman : bakeSkeleton(soldiers[i]!, rifleman)])) as Record<(typeof PEOPLE)[number], SoldierModel>,
  };
}

