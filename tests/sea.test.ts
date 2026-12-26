import { afterAll, describe, expect, it } from 'vitest';
import { cellAt, cellX, cellZ, CELLS, hasSea, landConnected, SEA_CELLS, useMap } from '../src/map/terrain';
import { crewOf } from '../src/sim/carrier';
import { execute } from '../src/sim/commands';
import { whyNotHere } from '../src/sim/placement';
import type { World } from '../src/sim/types';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

const match = (map: 'bucht' | 'inseln' | 'rotfels' = 'bucht'): World => {
  const w = createMatch(1, 3, [], ['panzer', 'luft'], ['usa', 'china'], { map });
  w.money = [90000, 90000];
  w.revealAll = true;
  w.vision.fill(2);
  return w;
};
/** Erster erlaubter Bauplatz für einen Hafen nahe der eigenen Basis. */
function harbourSite(w: World): [number, number] {
  const hq = w.buildings[0]!;
  const spots = Array.from({ length: CELLS }, (_, c) => [cellX(c), cellZ(c)] as [number, number]);
  spots.sort((a, b) => Math.hypot(a[0] - hq.x, a[1] - hq.z) - Math.hypot(b[0] - hq.x, b[1] - hq.z));
  return spots.find(([x, z]) => whyNotHere(w, 0, 'werft', x, z) === '')!;
}
/** Stelle mitten im Meer, möglichst weit weg vom Ufer. */
const openSea = (): [number, number] => [cellX(cellAt(108, 108)), cellZ(cellAt(108, 108))];

afterAll(() => useMap('rotfels'));

describe('Seekrieg', () => {
  it('Häfen stehen nur am Meer', () => {
    const w = match();
    expect(hasSea).toBe(true);
    const site = harbourSite(w);
    expect(site).toBeDefined();
    const hq = w.buildings[0]!;
    expect(whyNotHere(w, 0, 'werft', hq.x + 14, hq.z - 10)).not.toBe('');
    expect(whyNotHere(w, 0, 'kaserne', site[0], site[1])).not.toBe('');
  });

  it('der Hafen baut Schiffe, sie fahren nur auf dem Wasser', () => {
    const w = match();
    const [x, z] = harbourSite(w);
    const harbour = spawnBuilding(w, 'werft', 0, x / 2 - 2.5, z / 2 - 2.5, true);
    spawnBuilding(w, 'kraftwerk', 0, w.buildings[0]!.cellX + 6, w.buildings[0]!.cellZ, true);
    expect(execute(w, 0, { type: 'train', unit: 'zerstoerer', at: harbour.id })).toBe('');
    run(w, 20);
    const ship = w.units.find((u) => u.type === 'zerstoerer')!;
    expect(ship).toBeDefined();
    const [sx, sz] = openSea();
    execute(w, 0, { type: 'move', units: [ship.id], x: sx, z: sz });
    for (let i = 0; i < 40; i++) {
      run(w, 1);
      expect(SEA_CELLS[cellAt(ship.x, ship.z)]).toBe(1);
    }
    expect(Math.hypot(ship.x - sx, ship.z - sz)).toBeLessThan(12);
  });

  it('das Landungsboot bringt Soldaten über das Meer', () => {
    const w = match('inseln');
    expect(landConnected).toBe(false);
    const [x, z] = harbourSite(w);
    const boat = spawnUnit(w, 'landungsboot', 0, x + 9, z);
    // Ans nächste Wasser setzen und Soldaten ans Ufer stellen
    execute(w, 0, { type: 'move', units: [boat.id], x, z });
    run(w, 6);
    const squad = Array.from({ length: 6 }, (_, i) => spawnUnit(w, 'schuetze', 0, w.buildings[0]!.x + 8 + i, w.buildings[0]!.z - 12));
    expect(execute(w, 0, { type: 'garrison', units: squad.map((u) => u.id), house: boat.id })).toBe('');
    run(w, 45);
    expect(boat.occupants.length).toBeGreaterThan(3);
    execute(w, 0, { type: 'move', units: [boat.id], x: 108, z: 108 });
    run(w, 30);
    expect(execute(w, 0, { type: 'evacuate', house: boat.id })).toBe('');
    run(w, 1);
    expect(w.units.filter((u) => u.type === 'schuetze' && Math.hypot(u.x - 108, u.z - 108) < 24).length).toBeGreaterThan(3);
  });

  it('der Flugzeugträger schickt seine Jets los und nimmt sie wieder auf', () => {
    const w = match();
    const ship = spawnUnit(w, 'traeger', 0, ...openSea());
    run(w, 70);
    const jets = w.units.filter((u) => u.type === 'bordjet');
    expect(jets).toHaveLength(4);
    const target = spawnUnit(w, 'koloss', 1, ship.x + 34, ship.z - 34, { stance: 'ruhe' });
    run(w, 14);
    expect(target.hp).toBeLessThan(target.maxHp);
    target.hp = 0.1;
    run(w, 30);
    expect(jets.filter((j) => !j.dead && j.flight!.phase === 'parked').length).toBeGreaterThanOrEqual(3);
  });

  it('der Computer baut Hafen und Flotte', () => {
    const w = createMatch(2, 4, [1], ['panzer', 'panzer'], ['usa', 'china'], { map: 'inseln', money: 40000 });
    run(w, 200);
    expect(w.buildings.some((b) => b.team === 1 && b.type === 'werft')).toBe(true);
    expect(w.units.filter((u) => u.team === 1 && u.def.armor === 'ship').length).toBeGreaterThan(2);
  });
});

it('der Träger schickt seine Jets über die ganze Karte und bleibt dabei liegen', () => {
  const w = createMatch(1, 4, [], ['luft', 'panzer'], ['usa', 'china'], { map: 'bucht', money: 9000 });
  w.units = [];
  w.revealAll = true;
  const cell = SEA_CELLS.findIndex((s, i) => s === 1 && i % 108 > 50 && i > 108 * 50);
  const ship = spawnUnit(w, 'traeger', 0, cellX(cell), cellZ(cell));
  const count = ship.def.squadron!.count;
  run(w, ship.def.squadron!.every * (count + 1));
  expect(crewOf(w, ship)).toHaveLength(count);
  const hq = w.buildings.find((b) => b.team === 1 && b.type === 'hq')!;
  hq.hp = hq.maxHp = 1e6;
  const [x, z] = [ship.x, ship.z];
  expect(execute(w, 0, { type: 'strike', units: [ship.id], x: hq.x, z: hq.z, target: hq.id })).toBe('');
  run(w, 45);
  const damage = hq.maxHp - hq.hp;
  expect(damage).toBeGreaterThan(300);
  // Nach dem Nachladen fliegen sie von selbst wieder los.
  run(w, 45);
  expect(hq.maxHp - hq.hp).toBeGreaterThan(damage * 1.4);
  expect(Math.hypot(ship.x - x, ship.z - z)).toBeLessThan(3);
  execute(w, 0, { type: 'strike', units: [ship.id] });
  run(w, 40);
  expect(crewOf(w, ship).every((j) => j.flight!.phase === 'parked')).toBe(true);
});
