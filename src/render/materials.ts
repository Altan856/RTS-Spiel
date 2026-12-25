import * as THREE from 'three';
import { withFog } from './fog';

/** Gemeinsame Materialien. Für die Landschaft: Farben stecken in den Eckpunkten. */
export const MODEL_MATERIAL = withFog(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.12 }),
);
