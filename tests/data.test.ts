import { describe, expect, it } from 'vitest';
import { AI } from '../src/data/ai';
import { BUILDING_TYPES, BUILDINGS } from '../src/data/buildings';
import { UNIT_TYPES, UNITS } from '../src/data/units';
import { CELLS, GRID, heightAt, HOMES, ORE_SPOTS, ROCK_CELLS, WORLD } from '../src/map/terrain';

describe('Daten', () => {
  it('hat für alles sinnvolle Werte', () => {
    for (const t of UNIT_TYPES) {
      const u = UNITS[t];
      // Bordjets gehören zum Träger und kosten nichts extra.
      if (!u.crew) expect(u.cost, t).toBeGreaterThan(0);
      expect(u.buildTime, t).toBeGreaterThan(0);
      if (u.weapon?.minRange) expect(u.weapon.minRange, t).toBeLessThan(u.weapon.range);
    }
    for (const t of BUILDING_TYPES) expect(BUILDINGS[t].hp, t).toBeGreaterThan(0);
  });

  it('erlaubt im Bauplan der KI nur Gebäude, deren Voraussetzung vorher kommt', () => {
    AI.buildPlan.forEach((type, i) => {
      const needed = BUILDINGS[type].requires;
      if (needed) expect(AI.buildPlan.slice(0, i), type).toContain(needed);
    });
  });
});

describe('Karte', () => {
  it('ist punktsymmetrisch und damit fair', () => {
    let different = 0;
    for (let i = 0; i < CELLS; i++) if (ROCK_CELLS[i] !== ROCK_CELLS[CELLS - 1 - i]) different++;
    // Rundungsfehler am Rand einzelner Felsen sind erlaubt.
    expect(different).toBeLessThan(CELLS * 0.01);
  });

  it('hat freie Startplätze und erreichbares Kupfer für beide Seiten', () => {
    for (const [x, z] of HOMES) expect(ROCK_CELLS[z * GRID + x]).toBe(0);
    expect(ORE_SPOTS.length).toBeGreaterThan(70);
    for (const o of ORE_SPOTS) expect(ROCK_CELLS[o.cell]).toBe(0);
  });

  it('liefert überall eine Höhe, auch am Rand', () => {
    for (const [x, z] of [[0, 0], [WORLD, WORLD], [-5, 20], [72, 72]] as const) {
      expect(Number.isFinite(heightAt(x, z))).toBe(true);
    }
  });
});
