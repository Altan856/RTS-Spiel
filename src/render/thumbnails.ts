/** Vorschaubilder für die Karten, gerendert aus den echten Modellen. */
import * as THREE from 'three';
import { BUILDING_TYPES } from '../data/buildings';
import { UNIT_TYPES } from '../data/units';
import { MODEL_MATERIAL } from './materials';
import { type EntityType, modelOf } from './models/index';

const WIDTH = 176;
const HEIGHT = 132;

/** Verändert die Größe des Renderers. Danach muss die Ansicht neu angepasst werden. */
export function renderThumbnails(renderer: THREE.WebGLRenderer): Map<EntityType, string> {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#2a5f69');
  const light = new THREE.DirectionalLight('#ffe0b8', 3.6);
  light.position.set(3, 5, 4);
  scene.add(light, new THREE.HemisphereLight('#cfe8f2', '#7a5a3a', 1.9));
  const camera = new THREE.PerspectiveCamera(28, WIDTH / HEIGHT, 0.1, 200);
  renderer.setPixelRatio(1);
  renderer.setSize(WIDTH, HEIGHT, false);
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d')!;

  const images = new Map<EntityType, string>();
  for (const type of [...UNIT_TYPES, ...BUILDING_TYPES]) {
    const parts = modelOf(type, 0);
    const helicopter = parts.motion === 'rotor';
    const model = new THREE.Group().add(new THREE.Mesh(parts.body, MODEL_MATERIAL));
    if (parts.top) {
      const top = new THREE.Mesh(parts.top, MODEL_MATERIAL);
      top.position.set(...parts.pivot!);
      if (helicopter) top.rotation.y = 0.5;
      model.add(top);
    }
    scene.add(model);
    const bounds = new THREE.Box3().setFromObject(model);
    const radius = bounds.getSize(new THREE.Vector3()).length() * (helicopter ? 0.36 : 0.5);
    model.position.sub(bounds.getCenter(new THREE.Vector3()));
    const distance = (radius / Math.sin((14 * Math.PI) / 180)) * 0.92;
    camera.position.set(distance * 0.55, distance * 0.42, distance * 0.72);
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    ctx.drawImage(renderer.domElement, 0, 0, WIDTH, HEIGHT);
    images.set(type, canvas.toDataURL('image/jpeg', 0.86));
    scene.remove(model);
  }
  return images;
}
