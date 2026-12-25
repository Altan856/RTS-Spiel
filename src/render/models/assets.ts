/** Lädt die GLB-Modelle und bereitet sie für das gemeinsame Zeichnen vieler Einheiten vor. */
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { type GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import tankUrl from '../../assets/models/bulle.glb?url';
import plantUrl from '../../assets/models/kraftwerk.glb?url';
import soldierUrl from '../../assets/models/schuetze.glb?url';
import { bakeSkeleton, type SoldierModel } from './skeletonBake';
import type { Palette } from './builder';

/** Geometrie, deren Teamfarben noch fehlen. */
export interface RawPart {
  geometry: THREE.BufferGeometry;
  /** Drehpunkt im Modell. */
  at: THREE.Vector3;
}

export interface TankModel {
  hull: RawPart;
  turret: RawPart;
  barrel: RawPart;
  gear: RawPart;
  /** Umriss der Kette als Punkte (z, y) und seine Länge. */
  trackPath: THREE.Vector2[];
  trackLength: number;
}

export interface ModelAssets {
  tank: TankModel;
  soldier: SoldierModel;
  plant: PlantModel;
}

export const PLANT_PARTS = ['building', 'site', 'mast', 'jib', 'trolley', 'cable', 'hook', 'ring'] as const;
export type PlantModel = Record<(typeof PLANT_PARTS)[number], RawPart>;

const DUST = new THREE.Color('#b5854f');

export async function loadModels(): Promise<ModelAssets> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [tank, soldier, plant] = await Promise.all([tankUrl, soldierUrl, plantUrl].map((url) => loader.loadAsync(url)));
  return {
    tank: readTank(tank!),
    soldier: bakeSkeleton(soldier!, 'soldier'),
    plant: Object.fromEntries(PLANT_PARTS.map((name) => [name, part(plant!, name)])) as unknown as PlantModel,
  };
}

function part(gltf: GLTF, name: string): RawPart & { extras: Record<string, unknown> } {
  const mesh = gltf.scene.getObjectByName(name);
  if (!(mesh instanceof THREE.Mesh)) throw new Error(`Modellteil „${name}“ fehlt`);
  return { geometry: mesh.geometry as THREE.BufferGeometry, at: mesh.position.clone(), extras: mesh.userData };
}

function readTank(gltf: GLTF): TankModel {
  const gear = part(gltf, 'gear');
  const flat = gear.extras.path as number[];
  return {
    hull: part(gltf, 'hull'),
    turret: part(gltf, 'turret'),
    barrel: part(gltf, 'barrel'),
    gear,
    trackPath: Array.from({ length: flat.length / 2 }, (_, i) => new THREE.Vector2(flat[i * 2], flat[i * 2 + 1])),
    trackLength: gear.extras.length as number,
  };
}

/**
 * Setzt die Farben einer Seite ein. In der Datei stehen je Eckpunkt ein Farbton (`_tint`, halbe Helligkeit)
 * und in `_mark` der Palettenplatz, das Leuchten und der Staubanteil.
 */
export function paint(source: THREE.BufferGeometry, palette: Palette): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setIndex(source.index);
  for (const [name, attribute] of Object.entries(source.attributes)) {
    if (name !== '_tint' && name !== '_mark') g.setAttribute(name, attribute);
  }
  const tint = source.getAttribute('_tint');
  const mark = source.getAttribute('_mark');
  const slots = [new THREE.Color(1, 1, 1), new THREE.Color(palette.T), new THREE.Color(palette.H), new THREE.Color(palette.D)];
  const colors = new Float32Array(tint.count * 3);
  const glow = new Float32Array(tint.count);
  const c = new THREE.Color();
  for (let i = 0; i < tint.count; i++) {
    c.setRGB(tint.getX(i) * 2, tint.getY(i) * 2, tint.getZ(i) * 2);
    // Verdeckte Stellen bleiben auch unter Staub dunkel.
    const light = Math.min(1, Math.max(c.r, c.g, c.b) * 1.1);
    c.multiply(slots[mark.getX(i)]!);
    const dust = mark.getZ(i) / 255;
    c.lerp(new THREE.Color().copy(DUST).multiplyScalar(light), dust);
    colors.set([c.r, c.g, c.b], i * 3);
    glow[i] = mark.getY(i) / 255;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('glow', new THREE.BufferAttribute(glow, 1));
  return g;
}
