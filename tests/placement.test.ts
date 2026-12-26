import { expect, it } from 'vitest';
import { BUILDING_TYPES, BUILDINGS } from '../src/data/buildings';
import { CELL, cellAt, HOMES, ORE_SPOTS, WORLD } from '../src/map/terrain';
import { Rng } from '../src/core/rng';
import { execute } from '../src/sim/commands';
import { doorOf, fieldToCell, footprint } from '../src/sim/pathing';
import { canPlace, whyNotHere } from '../src/sim/placement';
import type { World } from '../src/sim/types';
import { createMatch, spawnBuilding } from '../src/sim/world';

const UNREACHED = 65535;

function match(): World {
  const w = createMatch(1, 4, []);
  w.vision.fill(2);
  w.money[0] = 1e6;
  return w;
}

const put = (w: World, type: (typeof BUILDING_TYPES)[number], x: number, z: number): void => {
  const { size } = BUILDINGS[type];
  spawnBuilding(w, type, 0, x / CELL - size / 2, z / CELL - size / 2, true);
};

it('baut an jeder Stelle, nicht nur auf ganzen Feldern', () => {
  const w = match();
  const hq = w.buildings.find((b) => b.team === 0)!;
  // Krumme Positionen rund um das Hauptquartier, die erste erlaubte zählt
  const spot = Array.from({ length: 40 }, (_, i) => ({ x: hq.x + Math.cos(i) * (13 + i * 0.37), z: hq.z + Math.sin(i) * (13 + i * 0.37) }))
    .find((s) => canPlace(w, 0, 'kraftwerk', s.x, s.z))!;
  expect(spot).toBeDefined();
  expect(execute(w, 0, { type: 'build', building: 'kraftwerk', ...spot })).toBe('');
  const b = w.buildings.at(-1)!;
  expect(b.x).toBeCloseTo(spot.x, 6);
  expect(b.z).toBeCloseTo(spot.z, 6);
  // Für die Wegfindung sind trotzdem ganze Felder belegt.
  expect(footprint(b).length).toBeGreaterThanOrEqual(9);
  expect(whyNotHere(w, 0, 'kraftwerk', spot.x + 0.4, spot.z)).toContain('Zu dicht');
});

it('nennt den Grund, wenn ein Platz nicht geht', () => {
  const w = match();
  const ore = w.ore[0]!;
  expect(whyNotHere(w, 0, 'turm', ore.x, ore.z)).toContain('Vorräte');
  expect(whyNotHere(w, 0, 'turm', 1, 60)).not.toBe('');
  w.vision.fill(0);
  expect(whyNotHere(w, 0, 'turm', 41, 121)).toContain('erkundet');
});

it('egal wie viel gebaut wird, alle Orte bleiben für Fahrzeuge erreichbar', () => {
  const w = match();
  const rng = new Rng(9);
  let refused = 0;
  for (let i = 0; i < 6000; i++) {
    const type = BUILDING_TYPES[Math.floor(rng.next() * BUILDING_TYPES.length)]!;
    const [x, z] = [rng.next() * WORLD, rng.next() * WORLD];
    const problem = whyNotHere(w, 0, type, x, z);
    if (problem.includes('Weg')) refused++;
    if (canPlace(w, 0, type, x, z)) put(w, type, x, z);
  }
  // Die Karte ist voll, und es gab Plätze, die einen Weg versperrt hätten.
  expect(w.buildings.length).toBeGreaterThan(60);
  expect(refused).toBeGreaterThan(0);
  const [hx, hz] = HOMES[0];
  const field = fieldToCell(w, cellAt((hx + 4) * CELL, (hz + 4) * CELL), true);
  const doors = w.buildings.filter((b) => BUILDINGS[b.type].apron).map((b) => cellAt(...doorOf(b)));
  const unreachable = [...doors, ...ORE_SPOTS.filter((o) => !w.narrow[o.cell]).map((o) => o.cell)].filter((c) => field[c] === UNREACHED);
  expect(unreachable.length).toBe(0);
});
