import { expect, it } from 'vitest';
import { loadWorld, saveWorld } from '../src/sim/save';
import { createMatch } from '../src/sim/world';
import { findProblems, run } from './helpers';

it('stellt eine laufende Partie wieder her und spielt sie weiter', () => {
  const w = createMatch(1, 9, [0, 1]);
  run(w, 240);
  const text = JSON.stringify(saveWorld(w));
  const loaded = loadWorld(JSON.parse(text))!;
  expect(JSON.parse(JSON.stringify(saveWorld(loaded)))).toEqual(JSON.parse(text));
  expect(loaded.units.map((u) => u.type)).toEqual(w.units.map((u) => u.type));
  expect(loaded.power).toEqual(w.power);
  run(loaded, 60);
  expect(findProblems(loaded)).toEqual([]);
  // Die Kopie darf den gespeicherten Stand nicht verändern.
  expect(JSON.stringify(saveWorld(w))).toBe(text);
});

it('lehnt fremde und beschädigte Spielstände ab', () => {
  const good = saveWorld(createMatch(1, 1));
  expect(loadWorld(null)).toBeNull();
  expect(loadWorld({ v: 1 })).toBeNull();
  expect(loadWorld({ ...good, version: 99 })).toBeNull();
  expect(loadWorld({ ...good, explored: '1' })).toBeNull();
  expect(loadWorld({ ...good, units: [{ type: 'ufo' }] })).toBeNull();
});
