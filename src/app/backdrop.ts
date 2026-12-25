import { CELL, HOMES } from '../map/terrain';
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
  for (let i = 0; i < 6; i++) {
    const row = Math.floor(i / 3);
    const tx = (x + 11 - row * 2 + (i % 3) * 2.7) * CELL;
    spawnUnit(w, 'bulle', 0, tx, (z - 3.6 + row * 3) * CELL, { heading: Math.PI * 0.7 });
  }
  for (let i = 0; i < 5; i++) spawnUnit(w, 'schuetze', 0, (x + 1 + i) * CELL, (z + 6.3) * CELL);
  spawnUnit(w, 'falke', 0, (x + 9) * CELL, (z - 3) * CELL);
  spawnUnit(w, 'falke', 0, (x + 12) * CELL, (z - 5) * CELL);
  spawnUnit(w, 'haubitze', 0, (x + 3) * CELL, (z - 2) * CELL);
  return w;
}
