/** Lädt Boden, Felsen, Kupfererz und Pflanzenbilder der Arena. */
import * as THREE from 'three';
import plants from '../assets/arena/pflanzen.json';
import { decodeImage, loadTexture, loader } from './models/assets';
import { addDetailLevels } from './models/detail';
import type { SurfaceMaps } from './surface';

const urls = import.meta.glob<string>('../assets/arena/*.{glb,webp}', { query: '?url', import: 'default', eager: true });
const urlOf = (file: string): string => urls[`../assets/arena/${file}`]!;

/** Reihenfolge der Ebenen in den Bodentexturen. */
export const GROUND_LAYERS = ['sand', 'geroell', 'klippe', 'gras'] as const;

export interface PlantSprite {
  kind: 'baum' | 'busch' | 'akazie';
  /** Bildkante für eine Pflanze der Höhe 1 und Lage des Standpunkts im Bild (0 bis 1, von unten). */
  span: number;
  foot: number;
  shadowSpan: number;
  shadowFoot: number;
}

export interface ArenaAssets {
  groundColor: THREE.DataArrayTexture;
  groundRelief: THREE.DataArrayTexture;
  rocks: THREE.BufferGeometry[];
  ore: THREE.BufferGeometry;
  rockMaps: SurfaceMaps;
  plantColor: THREE.Texture;
  plantShadow: THREE.Texture;
  blast: THREE.Texture;
  plants: { columns: number; rows: number; sprites: PlantSprite[] };
}

async function layers(suffix: string, colorSpace: THREE.ColorSpace): Promise<THREE.DataArrayTexture> {
  const images = await Promise.all(GROUND_LAYERS.map((name) => decodeImage(urlOf(`boden-${name}${suffix}.webp`))));
  const { width, height } = images[0]!;
  const data = new Uint8Array(width * height * 4 * images.length);
  const gl = readBack(width, height);
  images.forEach((image, i) => {
    gl.read(image, data.subarray(i * width * height * 4, (i + 1) * width * height * 4));
    image.close();
  });
  gl.dispose();
  const texture = new THREE.DataArrayTexture(data, width, height, images.length);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.colorSpace = colorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** Bildpunkte über WebGL auslesen. Eine 2D-Zeichenfläche würde die Farben mit dem Alphakanal verrechnen und verfälschen. */
function readBack(width: number, height: number): { read(image: ImageBitmap, out: Uint8Array): void; dispose(): void } {
  const canvas = new OffscreenCanvas(1, 1);
  const gl = canvas.getContext('webgl2')!;
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
  return {
    read(image, out) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, out);
    },
    dispose: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  };
}

export async function loadArena(): Promise<ArenaAssets> {
  const [groundColor, groundRelief, gltf, rockColor, rockRelief, plantColor, plantShadow, blast] = await Promise.all([
    layers('', THREE.SRGBColorSpace),
    layers('-relief', THREE.NoColorSpace),
    loader.loadAsync(urlOf('felsen.glb')),
    loadTexture(urlOf('felsen.webp'), THREE.SRGBColorSpace),
    loadTexture(urlOf('felsen-relief.webp'), THREE.NoColorSpace),
    loadTexture(urlOf('pflanzen.webp'), THREE.SRGBColorSpace),
    loadTexture(urlOf('pflanzen-schatten.webp'), THREE.NoColorSpace),
    loadTexture(urlOf('explosion.webp'), THREE.NoColorSpace),
  ]);
  const shapes = new Map<string, THREE.BufferGeometry>();
  gltf.scene.traverse((o) => {
    if (o instanceof THREE.Mesh) shapes.set(o.name, o.geometry as THREE.BufferGeometry);
  });
  await Promise.all([...shapes.values()].map((g) => addDetailLevels(g)));
  return {
    groundColor, groundRelief,
    rocks: [0, 1, 2, 3].map((i) => shapes.get(`fels${i}`)!),
    ore: shapes.get('erz')!,
    rockMaps: { color: rockColor, relief: rockRelief, team: 0 },
    plantColor, plantShadow, blast,
    plants: plants as ArenaAssets['plants'],
  };
}
