/**
 * Rechnet die Skelett-Animationen einer GLB-Datei einmal vor und legt sie in eine Textur.
 * Danach bewegt die Grafikkarte beliebig viele Soldaten, ohne dass der Prozessor Knochen anfasst.
 */
import * as THREE from 'three';
import type { Model } from './assets';

export const CLIP_FPS = 60;

export interface BakedClip {
  /** Erste Zeile in der Textur und Anzahl der Bilder. */
  row: number;
  frames: number;
  duration: number;
  loop: boolean;
}

export interface SoldierModel {
  model: Model;
  geometry: THREE.BufferGeometry;
  /** Je Knochen drei Bildpunkte (obere drei Zeilen der Matrix), je Bild eine Zeile. */
  bones: THREE.DataTexture;
  clips: Record<string, BakedClip>;
  /** Weg eines Laufzyklus in Einheiten. */
  stride: number;
  /** Höhe der Hüfte, um die sich der Oberkörper dreht. */
  waist: number;
}

/** Bewegungen, die nach dem Ende stehen bleiben, statt von vorn zu beginnen. */
const ONCE: ReadonlySet<string> = new Set(['feuern', 'knien_feuern', 'liegen_feuern', 'moerser', 'zeichen', 'nachladen', 'ruhen']);

/** Knochen, die sich beim Zielen mit dem Oberkörper drehen. */
const UPPER_BODY = /^(spine|chest|head|upperArm|lowerArm|hand|weapon)/;

/** `shared`: Hat die Datei keine eigenen Animationen, gelten die dieses Soldaten. Alle haben dasselbe Skelett. */
export function bakeSkeleton(model: Model, shared?: SoldierModel): SoldierModel {
  const { gltf } = model;
  const mesh = gltf.scene.getObjectByName('soldier');
  if (!(mesh instanceof THREE.SkinnedMesh)) throw new Error(`Skelettmodell „${model.name}“ fehlt`);
  const { skeleton } = mesh;
  const own = gltf.animations.length > 0 || !shared;
  const { bones, clips } = own ? bakeClips(model, skeleton) : shared;
  const geometry = mesh.geometry as THREE.BufferGeometry;
  const skinIndex = geometry.getAttribute('skinIndex');
  const skinWeight = geometry.getAttribute('skinWeight');
  const upper = skeleton.bones.map((b) => (UPPER_BODY.test(b.name) ? 1 : 0));
  // Vier Zahlen je Eckpunkt: Knochen 1, Knochen 2, Gewicht von Knochen 1, Anteil am Oberkörper
  const bind = new Float32Array(skinIndex.count * 4);
  for (let i = 0; i < skinIndex.count; i++) {
    const [a, b, w] = [skinIndex.getX(i), skinIndex.getY(i), skinWeight.getX(i)];
    bind.set([a, b, w, upper[a]! * w + upper[b]! * (1 - w)], i * 4);
  }
  geometry.setAttribute('_bind', new THREE.BufferAttribute(bind, 4));
  geometry.deleteAttribute('skinIndex');
  geometry.deleteAttribute('skinWeight');
  return { model, geometry, bones, clips, stride: mesh.userData.stride as number, waist: 1.2 };
}

function bakeClips({ gltf }: Model, skeleton: THREE.Skeleton): Pick<SoldierModel, 'bones' | 'clips'> {
  const mixer = new THREE.AnimationMixer(gltf.scene);
  const clips: Record<string, BakedClip> = {};
  let rows = 0;
  for (const clip of gltf.animations) {
    const loop = !clip.name.startsWith('sterben') && !ONCE.has(clip.name);
    const frames = Math.max(1, Math.round(clip.duration * CLIP_FPS) + (loop ? 0 : 1));
    clips[clip.name] = { row: rows, frames, duration: clip.duration, loop };
    rows += frames;
  }
  const width = skeleton.bones.length * 3;
  const data = new Float32Array(width * rows * 4);
  for (const clip of gltf.animations) {
    const { row, frames } = clips[clip.name]!;
    mixer.stopAllAction();
    const action = mixer.clipAction(clip).setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    for (let f = 0; f < frames; f++) {
      action.time = Math.min(clip.duration, f / CLIP_FPS);
      mixer.update(0);
      gltf.scene.updateMatrixWorld(true);
      skeleton.update();
      skeleton.bones.forEach((_, b) => {
        const m = skeleton.boneMatrices!.subarray(b * 16, b * 16 + 16);
        for (let r = 0; r < 3; r++) data.set([m[r]!, m[4 + r]!, m[8 + r]!, m[12 + r]!], ((row + f) * width + b * 3 + r) * 4);
      });
    }
  }
  const bones = new THREE.DataTexture(data, width, rows, THREE.RGBAFormat, THREE.FloatType);
  bones.needsUpdate = true;
  return { bones, clips };
}
