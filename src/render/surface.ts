/** Material für alle Modelle mit gebackenen Texturen: Farbe, Verdeckung, Relief, Rauheit und Metall. */
import * as THREE from 'three';
import { type Deform, withFog } from './fog';

export interface SurfaceMaps {
  /** RGB Farbe, A Verdeckung (Schatten in Ecken). */
  color: THREE.Texture;
  /** RG Relief, B Rauheit, A Metall. */
  relief: THREE.Texture;
}

export interface SurfaceOptions {
  deform?: Deform;
  /** Ausgebranntes Wrack. */
  burnt?: boolean;
}

/** Wird beim Start einmal gesetzt, vor dem ersten Material. */
let environment: THREE.Texture | null = null;
export function setEnvironment(texture: THREE.Texture): void {
  environment = texture;
}

export function surfaceMaterial(maps: SurfaceMaps, o: SurfaceOptions = {}): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    map: maps.color, normalMap: maps.relief, roughness: 1, metalness: 1, envMap: environment, envMapIntensity: 0.55,
    // Verdeckte Unterseiten fehlen im Modell, deshalb müssen für den Schatten beide Seiten zählen.
    shadowSide: THREE.DoubleSide,
  });
  return withFog(material, o.deform, {
    key: o.burnt ? 'oberflaeche-verbrannt' : 'oberflaeche',
    patch: (shader) => {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `vec4 baseSample = texture2D(map, vMapUv);
          vec4 reliefSample = texture2D(normalMap, vNormalMapUv);
          float cavity = baseSample.a;
          ${o.burnt ? BURNT : 'diffuseColor.rgb *= baseSample.rgb;'}`,
        )
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = ${o.burnt ? 'mix(.8, 1., reliefSample.b)' : 'reliefSample.b'};`)
        .replace('#include <metalnessmap_fragment>', `float metalnessFactor = reliefSample.a${o.burnt ? ' * .35' : ''};`)
        .replace(
          '#include <normal_fragment_maps>',
          `vec3 reliefNormal = vec3(reliefSample.xy * 2. - 1., 0.);
          reliefNormal.z = sqrt(max(0., 1. - dot(reliefNormal.xy, reliefNormal.xy)));
          normal = normalize(tbn * reliefNormal);`,
        )
        .replace(
          '#include <aomap_fragment>',
          `reflectedLight.indirectDiffuse *= cavity;
          reflectedLight.indirectSpecular *= cavity * cavity;
          reflectedLight.directDiffuse *= mix(1., cavity, .4);
          reflectedLight.directSpecular *= cavity;`,
        );
    },
  });
}

/** Verrußt, mit hellerer Asche auf manchen Flächen. */
const BURNT = `
  float ash = dot(baseSample.rgb, vec3(.33));
  diffuseColor.rgb *= mix(vec3(.018, .015, .013), vec3(.13, .105, .085), smoothstep(.12, .5, ash) * cavity);`;
