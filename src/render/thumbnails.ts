/** Vorschaubilder für die Karten, gerendert aus den echten Modellen. */
import * as THREE from 'three';
import { BUILDING_TYPES } from '../data/buildings';
import { UNIT_TYPES } from '../data/units';
import { MODEL_MATERIAL } from './materials';
import { newSoldierPose, SoldierRenderer } from './animated/soldiers';
import { newTankPose, TankRenderer } from './animated/tanks';
import { type ModelAssets, paint } from './models/assets';
import { PALETTES } from './models/builder';
import { type EntityType, isSimple, modelOf } from './models/index';

const WIDTH = 176;
const HEIGHT = 132;

/** Verändert die Größe des Renderers. Danach muss die Ansicht neu angepasst werden. */
export function renderThumbnails(renderer: THREE.WebGLRenderer, models: ModelAssets): Map<EntityType, string> {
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
    const { model, center, radius } = buildSubject(type, models);
    scene.add(model);
    const distance = (radius / Math.sin((14 * Math.PI) / 180)) * 0.92;
    camera.position.set(distance * 0.55, distance * 0.42, distance * 0.72).add(center);
    camera.lookAt(center);
    renderer.render(scene, camera);
    ctx.drawImage(renderer.domElement, 0, 0, WIDTH, HEIGHT);
    images.set(type, canvas.toDataURL('image/jpeg', 0.86));
    scene.remove(model);
  }
  return images;
}

interface Subject {
  model: THREE.Object3D;
  center: THREE.Vector3;
  radius: number;
}

function buildSubject(type: EntityType, models: ModelAssets): Subject {
  const model = new THREE.Scene();
  if (type === 'bulle') {
    const tanks = new TankRenderer(model, models.tank);
    const pose = { ...newTankPose(0, 0, 0, 0.35), ground: 0, groundPitch: 0, groundRoll: 0 };
    tanks.begin();
    tanks.draw(0, pose);
    tanks.end();
    return { model, center: new THREE.Vector3(0, 1.1, 0.5), radius: 3.1 };
  }
  if (type === 'schuetze') {
    const soldiers = new SoldierRenderer(model, models.soldier);
    soldiers.begin();
    soldiers.draw(0, { ...newSoldierPose(0, 0, 0), clip: 'feuern', time: 1.5 }, 0, 0.5);
    soldiers.end();
    return { model, center: new THREE.Vector3(0, 1.45, 0.1), radius: 1.05 };
  }
  if (isSimple(type)) {
    const parts = modelOf(type, 0);
    model.add(new THREE.Mesh(parts.body, MODEL_MATERIAL));
    if (parts.top) {
      const top = new THREE.Mesh(parts.top, MODEL_MATERIAL);
      top.position.set(...parts.pivot!);
      if (parts.motion === 'rotor') top.rotation.y = 0.5;
      model.add(top);
    }
  } else model.add(new THREE.Mesh(paint(models.plant.building.geometry, PALETTES[0]), MODEL_MATERIAL));
  const bounds = new THREE.Box3().setFromObject(model);
  return {
    model,
    center: bounds.getCenter(new THREE.Vector3()),
    radius: bounds.getSize(new THREE.Vector3()).length() * (type === 'falke' ? 0.36 : 0.5),
  };
}
