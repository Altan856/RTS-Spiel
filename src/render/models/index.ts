import type * as THREE from 'three';
import { BUILDINGS } from '../../data/buildings';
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

const cache = new Map<string, ModelParts>();

export function modelOf(type: EntityType, team: Team): ModelParts {
  const key = `${type}/${team}`;
  let parts = cache.get(key);
  if (!parts) {
    const factory = isBuildingType(type) ? BUILDING_MODELS[type] : UNIT_MODELS[type];
    parts = factory(PALETTES[team]);
    cache.set(key, parts);
  }
  return parts;
}

const isBuildingType = (type: EntityType): type is BuildingType => type in BUILDINGS;
