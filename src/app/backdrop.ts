import { CELL, HOMES } from '../map/terrain';
import type { UnitType } from '../data/units';
import { freeSpot } from '../sim/collision';
import type { World } from '../sim/types';
import { createWorld, spawnBuilding, spawnUnit } from '../sim/world';

/** Kulisse hinter dem Startbildschirm: eine kleine fertige Basis. */
export function createBackdrop(): World {
  const w = createWorld(1, 1);
  w.sandbox = true;
  w.revealAll = true;
  const [x, z] = HOMES[0];
  spawnBuilding(w, 'hq', 0, x - 2, z - 2, true);
  spawnBuilding(w, 'kraftwerk', 0, x + 4, z - 6, true);
  spawnBuilding(w, 'fabrik', 0, x + 5, z + 1, true);
  spawnBuilding(w, 'turm', 0, x + 10, z - 7, true);
  spawnBuilding(w, 'raffinerie', 0, x - 6, z - 9, true);
  /** Stellt eine Einheit an die nächste freie Stelle, nie in Fels oder Gebäude. */
  const place = (type: UnitType, cx: number, cz: number, heading = Math.PI * 0.25): void => {
    spawnUnit(w, type, 0, ...freeSpot(w, type, cx * CELL, cz * CELL, heading), { heading });
  };
  for (let i = 0; i < 6; i++) {
    const row = Math.floor(i / 3);
    place('bulle', x + 11 - row * 2 + (i % 3) * 2.7, z - 3.6 + row * 3, Math.PI * 0.7);
  }
  for (let i = 0; i < 5; i++) place('schuetze', x + 1 + i, z + 6.3);
  place('falke', x + 9, z - 3);
  place('falke', x + 12, z - 5);
  place('haubitze', x + 3, z - 2);
  return w;
}
