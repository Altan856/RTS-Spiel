/** Nebel des Krieges: eine kleine Textur über die ganze Karte, die alle Materialien mitbenutzen. */
import * as THREE from 'three';
import { clamp } from '../core/math';
import { UNSEEN } from '../data/light';
import { CELLS, GRID, WORLD } from '../map/terrain';
import type { World } from '../sim/types';

/** Wert in der Textur für bekanntes, gerade nicht eingesehenes Gelände. */
const KNOWN = 0.45;

let pixels = new Uint8Array(0);
let shown = new Float32Array(0);
let texture = createTexture();

/** Textur in der Größe der geladenen Karte. */
function createTexture(): THREE.DataTexture {
  pixels = new Uint8Array(CELLS).fill(255);
  shown = new Float32Array(CELLS);
  const t = new THREE.DataTexture(pixels, GRID, GRID, THREE.RedFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export const fogUniform: { value: THREE.Texture } = { value: texture };
/** Kantenlänge der Karte in Spieleinheiten. */
const mapSize = { value: WORLD };

const clear = new THREE.DataTexture(new Uint8Array(4).fill(255), 1, 1);
clear.needsUpdate = true;

/** Führt `draw` ohne Nebel aus, zum Beispiel für Vorschaubilder. */
export function withoutFog(draw: () => void): void {
  fogUniform.value = clear;
  draw();
  fogUniform.value = texture;
}

/** Fragment-Code: Was gerade niemand sieht, ist leicht gedämpft. Erwartet `vWorldXZ`. */
export const FOG_FRAGMENT = `
float fogValue = texture2D(fogMap, vWorldXZ / mapSize).r;
float cloud = texture2D(cloudMap, vWorldXZ * .0072 + cloudShift).r * .62 + texture2D(cloudMap, vWorldXZ * .019 - cloudShift * .7).r * .38;
gl_FragColor.rgb *= mix(vec3(1.), vec3(.66, .7, .78), smoothstep(.52, .74, cloud));
gl_FragColor.rgb = mix(
  vec3(.0033, .0168, .0222),
  gl_FragColor.rgb * mix(vec3(${UNSEEN.tint.join(', ')}), vec3(1.), smoothstep(.45, 1., fogValue)),
  smoothstep(.0, .42, fogValue)
);`;
/** Deklarationen zu `FOG_FRAGMENT`. */
export const FOG_PARS = 'uniform sampler2D fogMap;\nuniform float mapSize;\nuniform sampler2D cloudMap;\nuniform vec2 cloudShift;\nvarying vec2 vWorldXZ;\n';

/** Wolkenschatten ziehen langsam über die Karte. */
const cloudMap = { value: cloudTexture() };
const cloudShift = { value: new THREE.Vector2() };
export const fogUniforms = { fogMap: fogUniform, mapSize, cloudMap, cloudShift };

export function driftClouds(dt: number): void {
  cloudShift.value.x += dt * 0.0042;
  cloudShift.value.y += dt * 0.0017;
}

/** Nahtlos wiederholbares Wolkenmuster. */
function cloudTexture(): THREE.DataTexture {
  const n = 128;
  const data = new Uint8Array(n * n * 4);
  const hash = (x: number, y: number, seed: number): number => {
    const v = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const value = (x: number, y: number, period: number, seed: number): number => {
    const [ix, iy] = [Math.floor(x), Math.floor(y)];
    const [fx, fy] = [x - ix, y - iy].map((f) => f * f * (3 - 2 * f)) as [number, number];
    const at = (dx: number, dy: number): number => hash((ix + dx) % period, (iy + dy) % period, seed);
    return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
  };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let v = 0;
    for (const [period, weight] of [[4, 0.52], [8, 0.27], [16, 0.14], [32, 0.07]] as const) v += value((x / n) * period, (y / n) * period, period, period) * weight;
    data.fill(v * 255, (y * n + x) * 4, (y * n + x) * 4 + 4);
  }
  const t = new THREE.DataTexture(data, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Bewegung im Shader: verformt Position `p` und Normale `n` jedes Eckpunkts. */
export interface Deform {
  /** Eindeutiger Name, damit Three.js die Shader nicht verwechselt. */
  key: string;
  uniforms?: Record<string, THREE.IUniform>;
  /** GLSL-Deklarationen und die Funktion `void deform(inout vec3 p, inout vec3 n)`. `glowScale` dimmt leuchtende Flächen. */
  code: string;
}

function applyDeform(shader: { uniforms: Record<string, THREE.IUniform>; vertexShader: string }, deform: Deform, normals: boolean): void {
  Object.assign(shader.uniforms, deform.uniforms);
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nfloat glowScale = 1.;\n${deform.code}`);
  if (normals) {
    shader.vertexShader = shader.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal; vec3 deformed = position; deform(deformed, objectNormal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = deformed;');
  } else {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      'vec3 transformed = position; vec3 unusedNormal = normal; deform(transformed, unusedNormal);',
    );
  }
}

/** Passendes Material für den Schatten eines bewegten Modells. */
export function shadowMaterial(deform: Deform): THREE.MeshDepthMaterial {
  const material = new THREE.MeshDepthMaterial();
  material.onBeforeCompile = (shader) => applyDeform(shader, deform, false);
  material.customProgramCacheKey = () => `schatten-${deform.key}`;
  return material;
}

/** Weitere Änderung am Shader, mit eindeutigem Namen. */
export interface ShaderPatch {
  key: string;
  patch: (shader: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }) => void;
}

/** Erweitert ein Standardmaterial um Nebel, leuchtende Flächen (Attribut `glow`) und auf Wunsch Bewegung. */
export function withFog<T extends THREE.Material>(material: T, deform?: Deform, extra?: ShaderPatch): T {
  material.customProgramCacheKey = () => `nebel-${deform?.key ?? 'starr'}-${extra?.key ?? ''}`;
  material.onBeforeCompile = (shader) => {
    if (deform) applyDeform(shader, deform, true);
    extra?.patch(shader);
    Object.assign(shader.uniforms, fogUniforms);
    shader.vertexShader =
      'varying vec2 vWorldXZ;\nattribute float glow;\nvarying float vGlow;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 fogPosition = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
        fogPosition = instanceMatrix * fogPosition;
        #endif
        vWorldXZ = (modelMatrix * fogPosition).xz;
        vGlow = glow${deform ? ' * glowScale' : ''};`,
      );
    shader.fragmentShader =
      `${FOG_PARS}varying float vGlow;\n` +
      shader.fragmentShader
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vGlow * 3.4;')
        .replace('#include <dithering_fragment>', FOG_FRAGMENT);
  };
  return material;
}

/** Neue Partie: Das Gelände ist bekannt, aber niemand sieht hin. */
export function resetFog(): void {
  if (shown.length !== CELLS) {
    texture.dispose();
    fogUniform.value = texture = createTexture();
    mapSize.value = WORLD;
  }
  shown.fill(KNOWN);
  for (let i = 0; i < CELLS; i++) pixels[i] = KNOWN * 255;
  texture.needsUpdate = true;
}

/** Blendet die Sicht weich zum aktuellen Stand der Simulation. */
export function updateFog(w: World, dt: number): void {
  let changed = false;
  const step = dt * 2.5;
  for (let i = 0; i < CELLS; i++) {
    const goal = w.revealAll || w.vision[i] === 2 ? 1 : w.vision[i] ? KNOWN : 0;
    const now = shown[i]!;
    if (Math.abs(goal - now) < 1e-4) continue;
    shown[i] = now + clamp(goal - now, -step, step);
    pixels[i] = shown[i]! * 255;
    changed = true;
  }
  if (changed) texture.needsUpdate = true;
}
