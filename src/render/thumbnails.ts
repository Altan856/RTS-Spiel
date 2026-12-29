/** Vorschaubilder für die Karten, gerendert aus den echten Modellen. */
import * as THREE from 'three';
import { BUILDING_TYPES, type BuildingType, CIVIL_TYPES } from '../data/buildings';
import { UNIT_TYPES, UNITS, type UnitType } from '../data/units';
import { newSoldierPose, SoldierRenderer } from './animated/soldiers';
import { isVehicle, newVehiclePose, VehicleRenderer } from './animated/vehicles';
import type { Look } from '../data/construction';
import { withoutFog } from './fog';
import { type ModelAssets, type ModelName } from './models/assets';
import { surfaceMaterial } from './surface';

export type EntityType = UnitType | BuildingType;

const WIDTH = 240;
const HEIGHT = 200;

/** Vorschaubilder aller Länder. Gezeigt werden die des eigenen Landes. */
export class Pictures {
  look: Look = '';
  private readonly images = new Map<string, string>();
  private readonly drawn = new Set<Look>();

  has(look: Look): boolean {
    return this.drawn.has(look);
  }

  add(look: Look, images: Map<EntityType, string>): void {
    this.drawn.add(look);
    for (const [type, url] of images) this.images.set(look + type, url);
  }

  get(type: EntityType): string | undefined {
    return this.of(this.look, type);
  }

  /** Bild aus einem bestimmten Land, sonst das allgemeine. */
  of(look: Look, type: EntityType): string | undefined {
    return this.images.get(look + type) ?? this.images.get(type);
  }
}

/** Verändert die Größe des Renderers. Danach muss die Ansicht neu angepasst werden. */
export function renderThumbnails(renderer: THREE.WebGLRenderer, models: ModelAssets, look: Look = ''): Map<EntityType, string> {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1c3d47');
  const light = new THREE.DirectionalLight('#ffe0b8', 3.6);
  light.position.set(3, 5, 4);
  scene.add(light, new THREE.HemisphereLight('#cfe8f2', '#7a5a3a', 1.9));
  const camera = new THREE.PerspectiveCamera(28, WIDTH / HEIGHT, 0.1, 200);
  renderer.setPixelRatio(1);
  renderer.setSize(WIDTH * 2, HEIGHT * 2, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d')!;

  const images = new Map<EntityType, string>();
  const own = models.looks.get(look);
  const all: EntityType[] = [...UNIT_TYPES, ...BUILDING_TYPES, ...CIVIL_TYPES];
  for (const type of all.filter((t) => (own ? own.models.has(t) || own.soldiers.has(t) : t in models.models || t in models.soldiers))) {
    const { model, center, radius } = buildSubject(type, models, look);
    scene.add(model);
    const distance = (radius / Math.sin((14 * Math.PI) / 180)) * 0.92;
    camera.position.set(distance * 0.55, distance * 0.42, distance * 0.72).add(center);
    camera.lookAt(center);
    withoutFog(() => renderer.render(scene, camera));
    ctx.drawImage(renderer.domElement, 0, 0, WIDTH, HEIGHT);
    images.set(type, canvas.toDataURL('image/jpeg', 0.86));
    scene.remove(model);
  }
  renderer.toneMapping = THREE.NoToneMapping;
  return images;
}

interface Subject {
  model: THREE.Object3D;
  center: THREE.Vector3;
  radius: number;
}

function buildSubject(type: EntityType, assets: ModelAssets, look: Look): Subject {
  const own = assets.looks.get(look);
  const model = new THREE.Scene();
  if (type in UNITS && UNITS[type as UnitType].armor === 'infantry') {
    const soldiers = new SoldierRenderer(model, own?.soldiers.get(type) ?? assets.soldiers[type as 'schuetze']);
    soldiers.begin();
    soldiers.draw(0, { ...newSoldierPose(0, 0, 0), clip: type === 'moerser' ? 'moerser' : type === 'sanitaeter' || type === 'pionier' ? 'stehen' : 'feuern', time: 1.5 }, 0, 0.6);
    soldiers.end();
    return { model, center: new THREE.Vector3(0, 1.5, 0.1), radius: 0.7 };
  }
  if (isVehicle(type)) {
    const vehicles = new VehicleRenderer(model, own?.models.get(type) ?? assets.models[type as ModelName], assets.models.vorrat);
    vehicles.begin();
    vehicles.draw(0, { ...newVehiclePose(type, 0, 0, 0, 0.3), ground: 0, groundPitch: 0, groundRoll: 0 }, 1);
    vehicles.end();
    return { model, center: new THREE.Vector3(0, type === 'kuppel' ? 3.1 : type === 'hagel' || type === 'taifun' ? 1.8 : 1.3, type === 'fuchs' || type === 'hagel' ? 0 : 0.4), radius: { fuchs: 2.2, koloss: 3.5, hagel: 3.4, stachel: 2.9, technical: 2.4, transporter: 2.9, taifun: 3.7, kuppel: 4.6, donnerkeil: 4, kampfgespann: 1.9, wuestenjaeger: 2.5, railpanzer: 3.6, jaguar: 3.5, bergpanzer: 3.2, lichtlanze: 3.1, glutwerfer: 3.1 }[type as string] ?? 2.9 };
  }
  if (type in UNITS && UNITS[type as UnitType].crew) return { model, center: new THREE.Vector3(), radius: 1 };
  const source = own?.models.get(type) ?? assets.models[type as ModelName];
  const material = surfaceMaterial(source.maps);
  const { parts } = source;
  if (type === 'mauer') {
    for (const [part, z] of [[parts.stueck!, -1], [parts.stueck!, 1], [parts.pfosten!, -2], [parts.pfosten!, 2]] as const) {
      const mesh = new THREE.Mesh(part.geometry, material);
      mesh.position.z = z;
      model.add(mesh);
    }
    return { model, center: new THREE.Vector3(0, 0.9, 0), radius: 2.1 };
  }
  for (const part of [parts.body ?? parts.building ?? parts.hull!, parts.top ?? parts.rotor ?? parts.turret, parts.gun, parts.gun2, parts.radar, parts.radar2, parts.heck, parts.spin0, parts.spin1, parts.spin2, parts.klappe, parts.rotor2, parts.rotor3, parts.rotor4]) {
    if (!part) continue;
    const mesh = new THREE.Mesh(part.geometry, material);
    mesh.position.copy(part.at);
    // Rohre und Radar sitzen auf dem Oberteil, bei Schiffen steht das Radar am Mast.
    if (parts.top && (part === parts.gun || part === parts.gun2 || part === parts.radar)) mesh.position.add(parts.top.at);
    if (part === parts.gun && (type === 'luftabwehr' || type === 'raketen' || type === 'flak' || type === 'abfang')) mesh.rotation.x = -0.45;
    if (part === parts.rotor && type !== 'spaeher' && type !== 'langdrohne' && type !== 'habicht' && type !== 'frachter') mesh.rotation.y = 0.5;
    model.add(mesh);
  }
  const bounds = new THREE.Box3().setFromObject(model);
  return {
    model,
    center: bounds.getCenter(new THREE.Vector3()),
    radius: bounds.getSize(new THREE.Vector3()).length() * (type === 'falke' || type === 'adler' || type === 'lastenheli' ? 0.33 : type === 'drohne' ? 0.42 : type === 'sperber' || type === 'habicht' ? 0.4 : 0.46),
  };
}
