import { expect, it } from 'vitest';
import { parkedFlight, slotPosition } from '../src/sim/jets';
import type { Unit, World } from '../src/sim/types';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

/** Computer mit Flughafen, drei Jägern und zwei Bombern. Der Mensch hat Flugabwehr neben seinem Labor. */
function raid(antiAir: boolean, difficulty: 0 | 3 = 3): { w: World; pilots: Unit[]; bombers: Unit[]; sam: ReturnType<typeof spawnBuilding> | null } {
  const w = createMatch(difficulty, 5, [1], ['panzer', 'panzer'], ['usa', 'russland'], { map: 'duenen', money: 9000 });
  const [me, foe] = [0, 1].map((t) => w.buildings.find((b) => b.team === t && b.type === 'hq')!);
  w.units = [];
  for (let i = 0; i < 3; i++) for (const b of [me!, foe!]) spawnBuilding(w, 'kraftwerk', b.team, b.cellX - 10 + i * 5, b.cellZ + 9, true);
  spawnBuilding(w, 'labor', 0, me!.cellX + 8, me!.cellZ, true);
  const sam = antiAir ? spawnBuilding(w, 'luftabwehr', 0, me!.cellX + 8, me!.cellZ + 5, true) : null;
  const field = spawnBuilding(w, 'flugfeld', 1, foe!.cellX - 14, foe!.cellZ, true);
  const park = (type: 'sperber' | 'habicht', slot: number): Unit => {
    const [x, z] = slotPosition(field, slot);
    const u = spawnUnit(w, type, 1, x, z);
    u.flight = parkedFlight(field, slot, u.def.jet!.ammo);
    return u;
  };
  const pilots = [0, 1, 2].map((i) => park('sperber', i));
  const bombers = [3, 4].map((i) => park('habicht', i));
  w.time = 900;
  return { w, pilots, bombers, sam };
}

it('der Computer blendet Flugabwehr mit Radarraketen, bevor seine Bomber kommen', () => {
  const { w, pilots, sam } = raid(true);
  run(w, 3);
  expect(pilots.filter((u) => u.load === 'radarraketen')).toHaveLength(1);
  let blinded = false;
  for (let i = 0; i < 560 && !blinded; i++) {
    run(w, 0.5);
    blinded = sam!.stun > 5;
  }
  expect(blinded).toBe(true);
});

it('ohne Flugabwehr beim Gegner und auf „Leicht“ behalten alle Jäger ihre normalen Raketen', () => {
  for (const { w, pilots } of [raid(false), raid(true, 0)]) {
    run(w, 5);
    expect(pilots.some((u) => u.load === 'radarraketen')).toBe(false);
  }
});
