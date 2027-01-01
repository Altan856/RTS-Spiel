import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cellX, cellZ, useMap } from '../src/map/terrain';
import { execute } from '../src/sim/commands';
import { escortsOf } from '../src/sim/escort';
import { step } from '../src/sim/step';
import type { Unit, World } from '../src/sim/types';
import { createMatch, spawnUnit } from '../src/sim/world';
import { openWater } from './helpers';

const run = (w: World, seconds: number): void => {
  for (let i = 0; i < seconds * 30; i++) step(w);
};

describe('Geleit um den Flugzeugträger', () => {
  beforeAll(() => useMap('ozean'));
  afterAll(() => useMap('rotfels'));

  const fleet = (): { w: World; ship: Unit; escorts: Unit[] } => {
    const w = createMatch(0, 5, [], [null, null], ['usa', 'russland'], { map: 'ozean' });
    w.revealAll = true;
    const c = openWater();
    const [x, z] = [cellX(c), cellZ(c)];
    const ship = spawnUnit(w, 'traeger', 0, x, z, { heading: Math.PI / 2 });
    const escorts = (['kreuzer', 'zerstoerer', 'zerstoerer', 'patrouille'] as const).map((t, i) => spawnUnit(w, t, 0, x - 55 + i * 30, z + (i % 2 ? 48 : -48), { heading: Math.PI / 2 }));
    return { w, ship, escorts };
  };

  it('fährt der Träger los, legen sich die Schiffe rundherum, auch wenn nur er gewählt war', () => {
    const { w, ship, escorts } = fleet();
    execute(w, 0, { type: 'move', units: [ship.id], x: ship.x + 160, z: ship.z });
    expect(escortsOf(w, ship).length).toBe(escorts.length);
    run(w, 40);
    const [mx, mz] = [escorts.reduce((s, u) => s + u.x, 0) / 4, escorts.reduce((s, u) => s + u.z, 0) / 4];
    expect(Math.hypot(mx - ship.x, mz - ship.z)).toBeLessThan(14);
    // Vor, hinter und auf beiden Seiten liegt je eines
    expect(escorts.some((u) => u.x > ship.x + 25)).toBe(true);
    expect(escorts.some((u) => u.x < ship.x - 25)).toBe(true);
    expect(escorts.some((u) => u.z > ship.z + 12)).toBe(true);
    expect(escorts.some((u) => u.z < ship.z - 12)).toBe(true);
  });

  it('ein eigener Befehl löst ein Schiff aus dem Geleit, beim Angriff bleibt ein Teil als Schutz', () => {
    const { w, ship, escorts } = fleet();
    execute(w, 0, { type: 'move', units: [ship.id], x: ship.x + 60, z: ship.z });
    execute(w, 0, { type: 'move', units: [escorts[0]!.id], x: ship.x - 90, z: ship.z });
    expect(escorts[0]!.escort).toBeNull();
    execute(w, 0, { type: 'attackMove', units: [ship, ...escorts].map((u) => u.id), x: ship.x + 200, z: ship.z });
    expect(escortsOf(w, ship).length).toBe(1);
    expect(escorts.filter((u) => u.order === 'attackMove').length).toBe(3);
  });

  it('geht der Träger unter, sind die Begleiter wieder frei', () => {
    const { w, ship, escorts } = fleet();
    execute(w, 0, { type: 'move', units: [ship.id], x: ship.x + 100, z: ship.z });
    run(w, 2);
    ship.dead = true;
    run(w, 1);
    expect(escorts.every((u) => !u.escort)).toBe(true);
  });
});
