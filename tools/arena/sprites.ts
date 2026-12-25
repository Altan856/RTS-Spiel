/** Läuft im Headless-Browser: rendert Pflanzen genau aus Sicht der Spielkamera und aus Sicht der Sonne. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CAMERA_PITCH, SUN } from '../../src/data/light';

const SIZE = 1024;
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c') as HTMLCanvasElement, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setSize(SIZE, SIZE, false);
renderer.setClearColor(0, 0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
const sun = new THREE.DirectionalLight(SUN.color, SUN.intensity);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.normalBias = 0.02;
sun.shadow.bias = -0.0008;
scene.add(sun, sun.target, new THREE.HemisphereLight(SUN.sky, SUN.ground, SUN.ambient));

export interface PlantOrder {
  url: string;
  /** Ordner mit alpha.jpg, falls die Blätter ausgestanzt sind. */
  alpha: string | null;
  /** Nur Knoten, deren Name so beginnt. */
  node?: string;
  turns: number[];
  /** Kantenlänge des Bildausschnitts im Verhältnis zur größten Ausdehnung. */
}

export interface PlantPicture {
  color: string;
  shadow: string;
  /** Bildkante in Modellhöhe 1 und Lage des Standpunkts im Bild (0 bis 1, von unten). */
  span: number;
  foot: number;
  shadowSpan: number;
  shadowFoot: number;
}

const texture = (url: string): Promise<THREE.Texture> => new THREE.TextureLoader().loadAsync(url);

async function render(o: PlantOrder): Promise<PlantPicture[]> {
  const gltf = await new GLTFLoader().loadAsync(o.url);
  const alphaMap = o.alpha ? await texture(o.alpha) : null;
  if (alphaMap) alphaMap.flipY = false;
  const root = new THREE.Group();
  for (const child of [...gltf.scene.children]) {
    if (o.node && !child.name.startsWith(o.node)) continue;
    child.position.set(0, 0, 0);
    root.add(child);
  }
  root.traverse((m) => {
    if (!(m instanceof THREE.Mesh)) return;
    const material = m.material as THREE.MeshStandardMaterial;
    material.metalness = 0;
    material.side = THREE.DoubleSide;
    if (material.transparent && alphaMap) {
      material.alphaMap = alphaMap;
      material.alphaTest = 0.4;
    }
    material.transparent = false;
    material.depthWrite = true;
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
  });
  const box = new THREE.Box3().setFromObject(root);
  const height = box.max.y;
  root.scale.setScalar(1 / height);
  root.position.set(-(box.min.x + box.max.x) / 2 / height, 0, -(box.min.z + box.max.z) / 2 / height);
  const holder = new THREE.Group().add(root);
  scene.add(holder);
  const radius = Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) / 2 / height;

  const toSun = new THREE.Vector3(...SUN.from).normalize();
  sun.position.copy(toSun).multiplyScalar(8);
  const reach = Math.max(1, radius) + 0.3;
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach + 0.4, bottom: -reach, near: 1, far: 16 });
  sun.shadow.camera.updateProjectionMatrix();

  /** Aufnahme entlang `towards`. Der Standpunkt liegt auf der Bildachse. */
  const shoot = (towards: THREE.Vector3): { span: number; foot: number } => {
    const elevation = Math.asin(towards.y);
    const top = Math.cos(elevation) + radius * Math.sin(elevation) + 0.03;
    const bottom = radius * Math.sin(elevation) + 0.03;
    const span = Math.max(top + bottom, 2 * radius + 0.06);
    const camera = new THREE.OrthographicCamera(-span / 2, span / 2, span - bottom, -bottom, 0.1, 40);
    camera.position.copy(towards).multiplyScalar(20);
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    return { span, foot: bottom / span };
  };
  const out: PlantPicture[] = [];
  for (const turn of o.turns) {
    holder.rotation.y = turn;
    holder.updateMatrixWorld(true);
    const a = shoot(new THREE.Vector3(0, Math.sin(CAMERA_PITCH), Math.cos(CAMERA_PITCH)));
    const color = renderer.domElement.toDataURL('image/png');
    const b = shoot(toSun);
    const shadow = renderer.domElement.toDataURL('image/png');
    out.push({ color, shadow, span: a.span, foot: a.foot, shadowSpan: b.span, shadowFoot: b.foot });
  }
  scene.remove(holder);
  return out;
}

declare global {
  interface Window {
    renderPlant?: typeof render;
  }
}
window.renderPlant = render;
