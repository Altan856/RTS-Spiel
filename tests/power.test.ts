import { describe, expect, it } from 'vitest';
import { outage } from '../src/sim/power';
import { step } from '../src/sim/step';
import { createMatch, lowPower, spawnBuilding } from '../src/sim/world';

describe('Strommangel', () => {
  it('Abwehr und Radar stehen still, sobald der Strom fehlt, und laufen mit dem nächsten Kraftwerk wieder', () => {
    const w = createMatch(1, 3, [], [null, null], ['usa', 'russland'], { map: 'duenen' });
    const hq = w.buildings.find((b) => b.team === 0 && b.type === 'hq')!;
    const at = (type: Parameters<typeof spawnBuilding>[1], x: number, z: number) => spawnBuilding(w, type, 0, hq.cellX + x, hq.cellZ + z, true);
    const guns = [at('turm', 14, 0), at('luftabwehr', 14, 5), at('abfang', 14, 10), at('warnturm', 14, -5), at('pak', 19, 0), at('flak', 19, 5)];
    const trade = at('handel', 20, -10);
    for (let i = 0; i < 40; i++) step(w);
    expect(lowPower(w, 0)).toBe(true);
    expect(guns.map((b) => outage(w, b))).toEqual(guns.map(() => 'aus'));
    expect(outage(w, trade)).toBe('halb');
    expect(outage(w, hq)).toBeNull();
    for (let i = 0; i < 8; i++) at('kraftwerk', -12 - (i % 2) * 6, -12 + (i >> 1) * 6);
    for (let i = 0; i < 40; i++) step(w);
    expect(lowPower(w, 0)).toBe(false);
    expect([...guns, trade].map((b) => outage(w, b))).toEqual([...guns, trade].map(() => null));
  });
});
