import { expect, it } from 'vitest';
import { playMatch } from './helpers';

// Eigene Datei, damit die langen Partien parallel zu den übrigen Tests laufen.
it('Partien zwischen zwei Computergegnern enden meistens mit einem Sieger, zweite Hälfte', () => {
  let decided = 0;
  for (let seed = 13; seed < 16; seed++) if (playMatch(0, seed).world.result) decided++;
  expect(decided).toBeGreaterThanOrEqual(2);
}, 180_000);
