/** Modellstudio: zeigt einzelne Modelle groß, nur zum Prüfen während der Entwicklung (nicht im fertigen Spiel). */
import * as THREE from 'three';
import { fireTank, moveTank, newTankPose, TankRenderer } from '../src/render/animated/tanks';
import { moveSoldier, newSoldierPose, SoldierRenderer } from '../src/render/animated/soldiers';
import { PlantRenderer } from '../src/render/animated/plants';
import { loadModels } from '../src/render/models/assets';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.setSize(innerWidth, innerHeight);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#c79a68');
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 200);
const sun = new THREE.DirectionalLight('#ffd2a0', 3.5);
sun.position.set(-9, 13, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 });
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target, new THREE.HemisphereLight('#a9d3e6', '#a8683c', 1.35));
const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#c98f58', roughness: 1 }));
ground.receiveShadow = true;
scene.add(ground);

const models = await loadModels();
const tanks = new TankRenderer(scene, models.tank);
const soldiers = new SoldierRenderer(scene, models.soldier);
const plants = new PlantRenderer(scene, models.plant);

/** Blickrichtung um die Mitte `target`, Winkel in Grad. */
function look(target: [number, number, number], yaw: number, pitch: number, distance: number): void {
  const [y, p] = [(yaw * Math.PI) / 180, (pitch * Math.PI) / 180];
  camera.position.set(target[0] + Math.sin(y) * Math.cos(p) * distance, target[1] + Math.sin(p) * distance, target[2] + Math.cos(y) * Math.cos(p) * distance);
  camera.lookAt(...target);
}
const render = (): void => renderer.render(scene, camera);

const studio = { THREE, scene, camera, look, render, tanks, newTankPose, moveTank, fireTank, soldiers, newSoldierPose, moveSoldier, plants, models, renderer };
declare global {
  interface Window {
    studio?: typeof studio;
  }
}
window.studio = studio;
