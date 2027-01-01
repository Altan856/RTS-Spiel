/** Vorschaubilder für die Karten, gerendert aus den echten Modellen. */
import * as THREE from 'three';
import { BUILDING_TYPES, BUILDINGS, type BuildingType, CIVIL_TYPES } from '../data/buildings';
import { UNIT_TYPES, UNITS, type UnitType } from '../data/units';
import type { LoadType } from '../data/loadouts';
import { isSeaLoad, LOAD_SCENES, loadModelOf } from './ordnance';
import { type ClipName, newSoldierPose, SoldierRenderer } from './animated/soldiers';
import { isVehicle, newVehiclePose, VehicleRenderer } from './animated/vehicles';
import type { Look } from '../data/construction';
import { withoutFog } from './fog';
import { type ModelAssets, type ModelName } from './models/assets';
import { surfaceMaterial } from './surface';

export type EntityType = UnitType | BuildingType;
type Backdrop = 'land' | 'himmel' | 'meer' | 'hof';
/** Himmel, Horizont und Boden der Hintergründe, von oben nach unten. */
const BACKDROPS: Record<Backdrop, { sky: [string, string]; far: string; ground: [string, string]; horizon: number }> = {
  land: { sky: ['#5f93ad', '#f1d3a2'], far: '#8d7f6c', ground: ['#b08d5e', '#4f3b26'], horizon: 0.52 },
  himmel: { sky: ['#2f6f9f', '#cfe6ee'], far: '#a9c3cf', ground: ['#cfe6ee', '#cfe6ee'], horizon: 1 },
  meer: { sky: ['#4d86a6', '#e9d9b8'], far: '#6f8d98', ground: ['#2f7f96', '#0c3444'], horizon: 0.46 },
  hof: { sky: ['#2c5866', '#5d8790'], far: '#3c6570', ground: ['#56645f', '#202c2e'], horizon: 0.5 },
};

const WIDTH = 240;
const HEIGHT = 200;

/** Gemalte Bilder der Soldaten je Land. Sie gehen vor, wo keins ist, bleibt das Bild aus dem Modell. */
const PORTRAITS = import.meta.glob<string>('../assets/soldaten/*.webp', { query: '?url', import: 'default', eager: true });
const portraitOf = (look: Look, type: EntityType): string | undefined => PORTRAITS[`../assets/soldaten/${look || 'syndikat'}-${type}.webp`];

/** Vorschaubilder aller Länder. Gezeigt werden die des eigenen Landes. */
export class Pictures {
  look: Look = '';
  private readonly images = new Map<string, string>();
  private readonly drawn = new Set<Look>();

  has(look: Look): boolean {
    return this.drawn.has(look);
  }

  /** Bilder der Jet-Bestückung. */
  loads = new Map<LoadType, string>();

  add(look: Look, images: Map<EntityType, string>): void {
    this.drawn.add(look);
    for (const [type, url] of images) this.images.set(look + type, url);
  }

  get(type: EntityType): string | undefined {
    return this.of(this.look, type);
  }

  /** Bild aus einem bestimmten Land, sonst das allgemeine. */
  of(look: Look, type: EntityType): string | undefined {
    return portraitOf(look, type) ?? this.images.get(look + type) ?? this.images.get(type);
  }
}

const backdrops = new Map<Backdrop, THREE.Texture>();
/** Gemalter Hintergrund: Himmel mit Wolken oder Dunst, Hügelkette, Boden. */
function backdropOf(kind: Backdrop): THREE.Texture {
  const known = backdrops.get(kind);
  if (known) return known;
  const { sky, far, ground, horizon } = BACKDROPS[kind];
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [WIDTH * 2, HEIGHT * 2];
  const [w, h] = [canvas.width, canvas.height];
  const ctx = canvas.getContext('2d')!;
  const fill = (from: number, to: number, [a, b]: readonly [string, string]): void => {
    const g = ctx.createLinearGradient(0, from, 0, to);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    ctx.fillStyle = g;
    ctx.fillRect(0, from, w, to - from);
  };
  const line = h * horizon;
  fill(0, line, sky);
  // Weiche Wolken aus überlagerten Kreisen
  if (kind !== 'hof') for (let i = 0; i < 26; i++) {
    const [x, y, r] = [((i * 137) % 100) / 100 * w, line * (0.12 + ((i * 61) % 100) / 100 * (kind === 'himmel' ? 0.8 : 0.5)), w * (0.05 + ((i * 29) % 100) / 1400)];
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.6);
    g.addColorStop(0, 'rgba(255,250,240,.3)');
    g.addColorStop(1, 'rgba(255,250,240,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r * 2, y - r, r * 4, r * 2);
  }
  fill(line, h, ground);
  if (kind === 'land' || kind === 'meer') for (const [k, tone] of [[1, 0.55], [0.55, 1]] as const) {
    ctx.fillStyle = far;
    ctx.globalAlpha = tone * 0.7;
    ctx.beginPath();
    ctx.moveTo(0, line + 1);
    for (let i = 0; i <= 40; i++) ctx.lineTo((i / 40) * w, line - h * k * (0.05 + 0.045 * Math.sin(i * 0.5 + k * 9) + 0.02 * Math.sin(i * 1.7 + k)));
    ctx.lineTo(w, line + 1);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (kind === 'meer') for (let i = 0; i < 46; i++) {
    const t = ((i * 53) % 100) / 100;
    ctx.fillStyle = `rgba(214,240,246,${0.08 + t * 0.14})`;
    ctx.fillRect(((i * 97) % 100) / 100 * w, line + t * t * (h - line), w * (0.03 + t * 0.12), 1 + t * 2.5);
  }
  // Ränder etwas dunkler, das hebt die Figur hervor
  const edge = ctx.createRadialGradient(w / 2, h * 0.45, h * 0.3, w / 2, h * 0.5, w * 0.72);
  edge.addColorStop(0, 'rgba(0,0,0,0)');
  edge.addColorStop(1, 'rgba(0,10,14,.55)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  backdrops.set(kind, texture);
  return texture;
}

const backdropFor = (type: EntityType): Backdrop => {
  if (!(type in UNITS)) return 'hof';
  const { armor } = UNITS[type as UnitType];
  return armor === 'air' ? 'himmel' : armor === 'ship' ? 'meer' : 'land';
};

/** Haltung, in der man die Waffe am besten sieht: Bewegung, Zeitpunkt und Drehung. */
const POSES: Partial<Record<EntityType, { clip: ClipName; time: number; turn: number }>> = {
  schuetze: { clip: 'feuern', time: 1.5, turn: 0.15 }, rakete: { clip: 'feuern', time: 1.5, turn: 0.1 }, scharfschuetze: { clip: 'feuern', time: 1.5, turn: 0.1 }, moerser: { clip: 'moerser', time: 0.8, turn: 0.5 },
  sanitaeter: { clip: 'stehen', time: 1, turn: 0.55 }, pionier: { clip: 'stehen', time: 1, turn: 0.55 }, kommando: { clip: 'feuern', time: 1.5, turn: 0.1 }, offizier: { clip: 'zeichen', time: 0.9, turn: 0.5 },
};

/** Bilder der Bestückung, einmal je Spielstart. */
export function renderLoads(renderer: THREE.WebGLRenderer): Map<LoadType, string> {
  const images = new Map<LoadType, string>();
  withStudio(renderer, (scene, camera, shoot) => {
    for (const type of LOAD_SCENES) {
      const model = loadModelOf(type);
      model.rotation.set(-0.12, 0.95, 0.12);
      scene.add(model);
      scene.background = backdropOf(isSeaLoad(type) ? 'meer' : 'himmel');
      camera.position.set(0, 1.3, 6.9);
      camera.lookAt(0, 0, 0);
      images.set(type, shoot());
      scene.remove(model);
    }
  });
  return images;
}

/** Bühne mit Licht und Kamera. `shoot` liefert das aktuelle Bild. */
function withStudio(renderer: THREE.WebGLRenderer, run: (scene: THREE.Scene, camera: THREE.PerspectiveCamera, shoot: () => string) => void): void {
  const scene = new THREE.Scene();
  const light = new THREE.DirectionalLight('#ffe0b8', 3.8);
  light.position.set(3, 5, 4);
  // Gegenlicht: ein heller Saum trennt die Figur vom Hintergrund
  const rim = new THREE.DirectionalLight('#bfe4ff', 2.4);
  rim.position.set(-4, 3.5, -4);
  scene.add(light, rim, new THREE.HemisphereLight('#cfe8f2', '#7a5a3a', 1.7));
  const camera = new THREE.PerspectiveCamera(28, WIDTH / HEIGHT, 0.1, 200);
  renderer.setPixelRatio(1);
  renderer.setSize(WIDTH * 2, HEIGHT * 2, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d')!;
  run(scene, camera, () => {
    withoutFog(() => renderer.render(scene, camera));
    ctx.drawImage(renderer.domElement, 0, 0, WIDTH, HEIGHT);
    return canvas.toDataURL('image/jpeg', 0.86);
  });
  renderer.toneMapping = THREE.NoToneMapping;
}

/** Verändert die Größe des Renderers. Danach muss die Ansicht neu angepasst werden. */
export function renderThumbnails(renderer: THREE.WebGLRenderer, models: ModelAssets, look: Look = ''): Map<EntityType, string> {
  const images = new Map<EntityType, string>();
  const own = models.looks.get(look);
  const all: EntityType[] = [...UNIT_TYPES, ...BUILDING_TYPES, ...CIVIL_TYPES];
  withStudio(renderer, (scene, camera, shoot) => {
    for (const type of all.filter((t) => (own ? own.models.has(t) || own.soldiers.has(t) : t in models.models || t in models.soldiers))) {
      const { model, center, radius } = buildSubject(type, models, look);
      scene.add(model);
      scene.background = backdropOf(backdropFor(type));
      const foot = type in UNITS && UNITS[type as UnitType].armor === 'infantry';
      const distance = (radius / Math.sin((14 * Math.PI) / 180)) * (foot ? 0.92 : 1);
      // Soldaten auf Augenhöhe, alles andere schräg von oben
      if (type in UNITS && UNITS[type as UnitType].armor === 'infantry') camera.position.set(distance * 0.62, distance * 0.12, distance * 0.78).add(center);
      else camera.position.set(distance * 0.55, distance * 0.42, distance * 0.72).add(center);
      camera.lookAt(center);
      images.set(type, shoot());
      scene.remove(model);
    }
  });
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
const { clip, time, turn } = POSES[type] ?? { clip: 'stehen' as const, time: 1, turn: 0.4 };
    soldiers.draw(0, { ...newSoldierPose(0, 0, 0), clip, time }, 0, turn);
    soldiers.end();
    return { model, center: new THREE.Vector3(0, type === 'moerser' ? 1.02 : 1.52, type === 'moerser' ? 0.2 : clip === 'feuern' ? 0.36 : 0.05), radius: 0.74 };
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
    if (part === parts.rotor && type !== 'spaeher' && type !== 'langdrohne' && type !== 'kamikaze' && type !== 'habicht' && type !== 'frachter') mesh.rotation.y = 0.5;
    model.add(mesh);
  }
  // Abwehranlagen: die kleinen Stellungen davor gehören mit aufs Bild
  const def = type in BUILDINGS ? BUILDINGS[type as BuildingType] : undefined;
  for (const g of def?.guns ?? []) {
    // Beim allerersten Laden fehlen sie noch, dann zeigt das Bild nur den Turm
    const small = own?.models.get(g.as) ?? (assets.models as Partial<ModelAssets['models']>)[g.as as ModelName];
    if (!small) continue;
    const paint = surfaceMaterial(small.maps);
    const group = new THREE.Group();
    for (const part of [small.parts.body ?? small.parts.building!, small.parts.top, small.parts.gun, small.parts.gun2]) {
      if (!part) continue;
      const mesh = new THREE.Mesh(part.geometry, paint);
      mesh.position.copy(part.at);
      if (small.parts.top && part !== small.parts.top && part !== small.parts.body) mesh.position.add(small.parts.top.at);
      group.add(mesh);
    }
    group.scale.setScalar(g.scale / (def!.scale ?? 1));
    group.position.set(g.at[0] / (def!.scale ?? 1), 0.04, g.at[1] / (def!.scale ?? 1));
    model.add(group);
  }
  const bounds = new THREE.Box3().setFromObject(model);
  return {
    model,
    center: bounds.getCenter(new THREE.Vector3()),
    radius: bounds.getSize(new THREE.Vector3()).length() * (type === 'falke' || type === 'adler' || type === 'lastenheli' ? 0.27 : type === 'drohne' ? 0.4 : type === 'sperber' || type === 'habicht' ? 0.37 : type === 'spaeher' || type === 'langdrohne' ? 0.36 : 0.46),
  };
}
