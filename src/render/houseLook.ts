/** Aussehen eines Stadthauses: Fassade zur nächsten Straße, eigene Wandfarbe und Höhe. Hängt nur vom Ort ab und ist deshalb immer gleich. */
import * as THREE from 'three';
import { type Facing, turned } from '../core/facing';
import type { CivilType } from '../data/buildings';
import { HOUSE_HEIGHT, WALL_COLORS, WALL_TINT } from '../data/city';
import { CELL, GRID, MAP, ROAD_CELLS } from '../map/terrain';
import type { House } from '../sim/types';

export interface HouseLook {
  facing: Facing;
  tall: number;
  wall: [number, number, number, number];
}

const color = new THREE.Color();
const chanceAt = (x: number, z: number, salt: number): number => {
  const v = Math.sin(x * 12.9898 + z * 78.233 + salt * 37.719) * 43758.5453;
  return v - Math.floor(v);
};

export function houseLook(h: House): HouseLook {
  const type = h.type as CivilType;
  const palette = WALL_COLORS[MAP.climate];
  color.set(palette[Math.floor(chanceAt(h.cellX, h.cellZ, 1) * palette.length)]!);
  // Jede Farbe noch etwas heller oder dunkler, sonst wiederholt sie sich sichtbar
  color.multiplyScalar(0.9 + chanceAt(h.cellX, h.cellZ, 2) * 0.22);
  const [low, high] = HOUSE_HEIGHT[type] ?? [1, 1];
  return { facing: towardsStreet(h), tall: low + (high - low) * chanceAt(h.cellX, h.cellZ, 3), wall: [color.r, color.g, color.b, WALL_TINT[type]] };
}

/** Seite, an der die Straße am nächsten liegt. Ohne Straße eine zufällige. */
function towardsStreet(h: House): Facing {
  const half = h.def.size / 2;
  let best = Math.floor(chanceAt(h.cellX, h.cellZ, 4) * 4) as Facing;
  let near = Infinity;
  for (const f of [0, 1, 3, 2] as Facing[]) {
    for (let d = 0.5; d < 6; d++) {
      const [dx, dz] = turned(f, 0, half + d);
      const c = Math.floor(h.z / CELL + dz) * GRID + Math.floor(h.x / CELL + dx);
      if (!ROAD_CELLS[c]) continue;
      // Bei gleich weiten Straßen entscheidet der Zufall, so haben Eckhäuser nicht alle dieselbe Seite
      const score = d + chanceAt(h.cellX, h.cellZ, 5 + f) * 0.6;
      if (score < near) [near, best] = [score, f];
      break;
    }
  }
  return best;
}
