import { CELL, HOMES } from '../map/terrain';
import type { UnitType } from '../data/units';
import { freeSpot } from '../sim/collision';
import type { Team, World } from '../sim/types';
import { execute } from '../sim/commands';
import { createWorld, spawnBuilding, spawnUnit, TICK } from '../sim/world';

/** Kulisse hinter dem Hauptmenü: eine kleine fertige Basis, die laufend angegriffen wird. */
export function createBackdrop(): World {
  const w = createWorld(1, 1);
  w.generals[0] = 'panzer';
  w.generals[1] = 'artillerie';
  w.sandbox = true;
  w.revealAll = true;
  const [x, z] = HOMES[0]!;
  spawnBuilding(w, 'hq', 0, x - 2, z - 2, true);
  spawnBuilding(w, 'kraftwerk', 0, x + 4, z - 6, true);
  spawnBuilding(w, 'fabrik', 0, x + 5, z + 1, true);
  spawnBuilding(w, 'turm', 0, x + 10, z - 7, true);
  spawnBuilding(w, 'raffinerie', 0, x - 6, z - 9, true);
  spawnBuilding(w, 'kraftwerk', 0, x - 5, z + 2, true);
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
  spawnBuilding(w, 'luftabwehr', 0, x + 8, z + 5, true);
  place('koloss', x + 14, z + 1, Math.PI * 0.7);
  return w;
}

const WAVE_SECONDS = 11;
const ATTACKERS: UnitType[] = ['bulle', 'fuchs', 'bulle', 'schuetze', 'rakete', 'schuetze', 'koloss'];
const DEFENDERS: UnitType[] = ['bulle', 'schuetze', 'rakete', 'bulle', 'falke'];

/** Vor jedem Simulationsschritt: schickt Angriffswellen, ersetzt Verluste und hält die Basis am Leben. */
export function directBackdrop(w: World): void {
  for (const b of w.buildings) b.hp = Math.max(b.hp, b.maxHp * 0.62);
  if (Math.floor(w.time / WAVE_SECONDS) === Math.floor((w.time - TICK) / WAVE_SECONDS)) return;
  const [x, z] = HOMES[0]!;
  const send = (types: UnitType[], team: Team, fromX: number, fromZ: number, toX: number, toZ: number): void => {
    const ids = types.map((type, i) => spawnUnit(w, type, team, ...freeSpot(w, type, (fromX + (i % 3) * 3) * CELL, (fromZ + Math.floor(i / 3) * 3) * CELL)).id);
    execute(w, team, { type: 'attackMove', units: ids, x: toX * CELL, z: toZ * CELL });
  };
  const count = (team: Team): number => w.units.filter((u) => u.team === team).length;
  if (count(1) < 16) send(ATTACKERS, 1, x + 27, z - 13, x + 12, z - 3);
  if (count(0) < 16) send(DEFENDERS, 0, x + 2, z + 5, x + 13, z - 4);
}
