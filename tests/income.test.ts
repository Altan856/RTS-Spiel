import { describe, expect, it } from 'vitest';
import { CELL } from '../src/map/terrain';
import { TRADE } from '../src/data/rules';
import { tradeRate } from '../src/sim/income';
import { step } from '../src/sim/step';
import type { World } from '../src/sim/types';
import { createMatch, spawnBuilding } from '../src/sim/world';

const run = (w: World, seconds: number): void => {
  for (let i = 0; i < seconds * 30; i++) step(w);
};

describe('Einnahmen', () => {
  it('der Handel zahlt alle paar Sekunden aus und zählt mit', () => {
    const w = createMatch(0, 3, [], ['panzer', 'panzer'], ['tuerkei', 'usa'], { map: 'duenen' });
    const [cx, cz] = [Math.floor(w.buildings[0]!.x / CELL), Math.floor(w.buildings[0]!.z / CELL)];
    for (let i = 0; i < 2; i++) spawnBuilding(w, 'kraftwerk', 0, cx - 6 + i * 12, cz + 10, true);
    const shop = spawnBuilding(w, 'handel', 0, cx + 12, cz, true);
    const paid: number[] = [];
    w.emit = (e) => {
      if (e.type === 'income') paid.push(e.amount);
    };
    const before = w.earned[0];
    run(w, TRADE.every * 5 + 1);
    expect(paid.length).toBe(5);
    // Auf einen Rechenschritt genau
    expect(Math.abs(paid[0]! - tradeRate(w, shop) * TRADE.every)).toBeLessThan(tradeRate(w, shop) / 20);
    expect(shop.earned).toBeCloseTo(paid.reduce((a, b) => a + b), 3);
    expect(w.earned[0] - before).toBeGreaterThanOrEqual(shop.earned!);
  });
});
