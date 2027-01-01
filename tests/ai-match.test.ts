import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../src/data/difficulty';
import { RULES } from '../src/data/rules';
import { createMatch } from '../src/sim/world';
import { fingerprint, playMatch, run } from './helpers';

/** Eine ganze Partie bis zum Sieg, höchstens eine Stunde Spielzeit. Auf einem langsamen Rechner dauert das. */
const LIMIT = 150_000;

describe('KI gegen KI', () => {
  it.each([
    [0, 1], [0, 2], [1, 1], [1, 2],
  ] as [Difficulty, number][])('Schwierigkeit %i, Startwert %i läuft ohne Regelverstoß durch', (difficulty, seed) => {
    const { world, problems, mostUnits } = playMatch(difficulty, seed);
    expect(problems.slice(0, 5)).toEqual([]);
    expect(mostUnits).toBeGreaterThan(15);
    // Die Sammler, die eine Raffinerie mitbringt, dürfen das Truppenlimit überschreiten.
    expect(mostUnits).toBeLessThanOrEqual(2 * RULES.unitCap[2]! + 6);
    expect(world.kills[0] + world.kills[1]).toBeGreaterThan(10);
  }, LIMIT);

  it('ist mit gleichem Startwert exakt wiederholbar', () => {
    const a = createMatch(1, 42, [0, 1]);
    const b = createMatch(1, 42, [0, 1]);
    run(a, 300);
    run(b, 300);
    expect(fingerprint(a)).toBe(fingerprint(b));
  });
});
