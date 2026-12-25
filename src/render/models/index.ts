import type * as THREE from 'three';
import type { BuildingType } from '../../data/buildings';
import type { UnitType } from '../../data/units';
import type { Team } from '../../sim/types';
import { type Palette, PALETTES } from './builder';
import { BUILDING_MODELS } from './buildings';
import { UNIT_MODELS } from './units';

/** Wie sich das Oberteil bewegt: Geschützturm, Hubschrauberrotor, drehende Antenne oder wachsende Ladung. */
export type TopMotion = 'turret' | 'rotor' | 'spin' | 'cargo';

export interface ModelParts {
  body: THREE.BufferGeometry;
  top?: THREE.BufferGeometry;
  /** Drehpunkt des Oberteils. */
  pivot?: [number, number, number];
  motion?: TopMotion;
}

export type ModelFactory = (palette: Palette) => ModelParts;
export type EntityType = UnitType | BuildingType;

const SIMPLE_MODELS = { ...UNIT_MODELS, ...BUILDING_MODELS };
/** Einfache Modelle aus dem Prototyp. Die übrigen Typen haben eigene, animierte Darsteller. */
export type SimpleType = keyof typeof SIMPLE_MODELS;

export const isSimple = (type: EntityType): type is SimpleType => type in SIMPLE_MODELS;

const cache = new Map<string, ModelParts>();

export function modelOf(type: SimpleType, team: Team): ModelParts {
  const key = `${type}/${team}`;
  let parts = cache.get(key);
  if (!parts) {
    parts = SIMPLE_MODELS[type](PALETTES[team]);
    cache.set(key, parts);
  }
  return parts;
}
