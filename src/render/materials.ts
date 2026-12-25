import * as THREE from 'three';
import { withFog } from './fog';

/** Gemeinsame Materialien. Farben stecken in den Eckpunkten, deshalb reicht eins für alle Modelle. */
export const MODEL_MATERIAL = withFog(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.12 }),
);
/** Ausgebranntes Metall: Formen und Farben bleiben erkennbar. */
export const BURNT_MATERIAL = withFog(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, color: '#76665a' }),
);
export const WRECK_MATERIAL = withFog(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, color: '#3a332e' }),
);
