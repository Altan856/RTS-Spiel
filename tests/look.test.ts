import { beforeAll, describe, expect, it } from 'vitest';
import { FIRELIGHT } from '../src/data/light';
import { SEA_LEVEL } from '../src/data/map';
import { SEA } from '../src/data/wakes';
import { groundAt, useMap, WORLD } from '../src/map/terrain';
import { Firelight } from '../src/render/firelight';
import { fireAt } from '../src/render/fog';
import { rideWaves, seaHeight, seaTime } from '../src/render/sea';

describe('Wellen', () => {
  beforeAll(() => useMap('inselstadt'));
  const places: [number, number][] = [];
  for (let x = 20; x < WORLD; x += 23) for (let z = 20; z < WORLD; z += 23) places.push([x, z]);

  it('laufen zum Ufer hin aus und bleiben auf See unter der Summe aller Wellen', () => {
    const most = SEA.waves.reduce((n, w) => n + w.height, 0);
    let [open, shore] = [0, 0];
    for (seaTime.value = 0; seaTime.value < 12; seaTime.value += 0.7) for (const [x, z] of places) {
      const y = Math.abs(seaHeight(x, z));
      const depth = SEA_LEVEL - groundAt(x, z);
      if (depth > SEA.deep) open = Math.max(open, y);
      else if (depth < SEA.shallow) shore = Math.max(shore, y);
    }
    expect(open).toBeGreaterThan(most * 0.6);
    expect(open).toBeLessThanOrEqual(most);
    expect(shore).toBeLessThanOrEqual(most * SEA.atShore + 1e-6);
  });

  it('Schiffe schaukeln, kentern aber nicht, und lange Rümpfe liegen ruhiger', () => {
    const [x, z] = places.find(([a, b]) => groundAt(a, b) < SEA_LEVEL - SEA.deep)!;
    const range = (length: number, width: number): number => {
      let most = 0;
      for (seaTime.value = 0; seaTime.value < 30; seaTime.value += 0.5) {
        const r = rideWaves(x, z, 0.8, length, width);
        expect(Math.max(Math.abs(r.pitch), Math.abs(r.roll))).toBeLessThanOrEqual(SEA.ship.most);
        most = Math.max(most, Math.abs(r.pitch));
      }
      return most;
    };
    const [boat, battleship] = [range(7, 2.4), range(26, 5)];
    expect(boat).toBeGreaterThan(0.01);
    expect(battleship).toBeLessThan(boat);
  });
});

describe('Feuerlicht', () => {
  it('zeigt die stärksten Lichter in der Nähe und verglüht', () => {
    const fire = new Firelight();
    for (let i = 0; i < 12; i++) fire.add(100 + i * 4, 100, 5, 1, 0.3);
    fire.add(110, 100, 25, 1, 1);
    fire.update(0.01, { x: 110, z: 100 });
    expect(fireAt.value[0]!.z).toBe(25);
    expect(fireAt.value.filter((f) => f.w > 0).length).toBe(FIRELIGHT.most);
    fire.update(2, { x: 110, z: 100 });
    expect(fireAt.value.every((f) => f.w === 0)).toBe(true);
  });
});
