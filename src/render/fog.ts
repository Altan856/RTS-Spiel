/** Nebel des Krieges: eine kleine Textur über die ganze Karte, die alle Materialien mitbenutzen. */
import * as THREE from 'three';
import { clamp } from '../core/math';
import { CELLS, GRID, WORLD } from '../map/terrain';
import type { World } from '../sim/types';

const pixels = new Uint8Array(CELLS * 4).fill(255);
const shown = new Float32Array(CELLS);
const texture = new THREE.DataTexture(pixels, GRID, GRID);
texture.magFilter = texture.minFilter = THREE.LinearFilter;
texture.needsUpdate = true;

export const fogUniform = { value: texture };

/** Fragment-Code: Unbekanntes wird dunkel, nur Erkundetes gedämpft. Erwartet `vWorldXZ`. */
export const FOG_FRAGMENT = `
float fogValue = texture2D(fogMap, vWorldXZ / ${WORLD.toFixed(1)}).r;
gl_FragColor.rgb = mix(
  vec3(.043, .137, .16),
  gl_FragColor.rgb * mix(vec3(.42, .5, .56), vec3(1.), smoothstep(.45, 1., fogValue)),
  smoothstep(.0, .42, fogValue)
);`;

/** Erweitert ein Standardmaterial um Nebel und um leuchtende Flächen (Attribut `glow`). */
export function withFog<T extends THREE.Material>(material: T): T {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.fogMap = fogUniform;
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
        vGlow = glow;`,
      );
    shader.fragmentShader =
      'uniform sampler2D fogMap;\nvarying vec2 vWorldXZ;\nvarying float vGlow;\n' +
      shader.fragmentShader
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vGlow * 1.6;')
        .replace('#include <dithering_fragment>', FOG_FRAGMENT);
  };
  return material;
}

/** Neue Partie: alles beginnt unerkundet. */
export function resetFog(): void {
  shown.fill(0);
  for (let i = 0; i < CELLS; i++) pixels[i * 4] = 0;
  texture.needsUpdate = true;
}

/** Blendet die Sicht weich zum aktuellen Stand der Simulation. */
export function updateFog(w: World, dt: number): void {
  let changed = false;
  const step = dt * 2.5;
  for (let i = 0; i < CELLS; i++) {
    const goal = w.revealAll || w.vision[i] === 2 ? 1 : w.vision[i] ? 0.45 : 0;
    const now = shown[i]!;
    if (Math.abs(goal - now) < 1e-4) continue;
    shown[i] = now + clamp(goal - now, -step, step);
    pixels[i * 4] = shown[i]! * 255;
    changed = true;
  }
  if (changed) texture.needsUpdate = true;
}
