import { afterAll, describe, expect, it } from 'vitest';
import { cellAt, CELLS, cellX, cellZ, GRID, hasSea, landConnected, SEA_CELLS, SEA_ROOM, useMap, WORLD, CELL, MAP } from '../src/map/terrain';
import { wrapAngle } from '../src/core/math';
import { crewOf } from '../src/sim/carrier';
import { execute } from '../src/sim/commands';
import { whyNotHere } from '../src/sim/placement';
import type { Unit, World } from '../src/sim/types';
import { destroy } from '../src/sim/combat';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { openWater, run } from './helpers';

const match = (map: 'bucht' | 'inseln' | 'rotfels' = 'bucht'): World => {
  const w = createMatch(1, 3, [], ['panzer', 'luft'], ['usa', 'china'], { map });
  w.money.fill(90000);
  w.revealAll = true;
  w.vision.fill(2);
  return w;
};
/** Erster erlaubter Bauplatz für einen Hafen nahe der eigenen Basis. */
function harbourSite(w: World): [number, number] {
  const hq = w.buildings[0]!;
  const spots = Array.from({ length: CELLS }, (_, c) => [cellX(c), cellZ(c)] as [number, number]);
  spots.sort((a, b) => Math.hypot(a[0] - hq.x, a[1] - hq.z) - Math.hypot(b[0] - hq.x, b[1] - hq.z));
  return spots.find(([x, z]) => whyNotHere(w, 'werft', x, z) === '')!;
}
/** Stelle mitten im Meer, möglichst weit weg vom Ufer. */
const openSea = (): [number, number] => {
  const c = openWater();
  return [cellX(c), cellZ(c)];
};

afterAll(() => useMap('rotfels'));

describe('Seekrieg', () => {
  it('Häfen stehen nur am Meer', () => {
    const w = match();
    expect(hasSea).toBe(true);
    const site = harbourSite(w);
    expect(site).toBeDefined();
    const hq = w.buildings[0]!;
    expect(whyNotHere(w, 'werft', hq.x + 14, hq.z - 10)).not.toBe('');
    expect(whyNotHere(w, 'kaserne', site[0], site[1])).not.toBe('');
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
    for (let i = 0; i < 75; i++) {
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
    run(w, 60);
    expect(boat.occupants.length).toBeGreaterThan(3);
    // Hinüber zur kleinen Ölinsel
    const [ix, iz] = MAP.islands![1]!.map((v) => v * CELL) as [number, number];
    execute(w, 0, { type: 'move', units: [boat.id], x: ix, z: iz });
    run(w, 100);
    expect(w.units.filter((u) => u.type === 'schuetze' && Math.hypot(u.x - ix, u.z - iz) < 36).length).toBeGreaterThan(3);
  });

  it('der Flugzeugträger schickt seine Jets los und nimmt sie wieder auf', () => {
    const w = match();
    const ship = spawnUnit(w, 'traeger', 0, ...openSea());
    run(w, 105);
    const jets = w.units.filter((u) => u.type === 'bordjet');
    expect(jets).toHaveLength(ship.def.squadron!.count);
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
  run(w, count * 5);
  // Bis auf die beiden, die als Schutz kreisen, sind alle wieder an Deck
  const up = crewOf(w, ship).filter((j) => j.flight!.phase !== 'parked');
  expect(up.length).toBeLessThanOrEqual(ship.def.squadron!.patrol);
  for (const j of up) expect(Math.hypot(j.x - ship.x, j.z - ship.z)).toBeLessThan(60);
});

describe('Schiffsgeschütze', () => {
  const arena = (): { w: World; x: number; z: number } => {
    const w = match();
    w.units = [];
    const [x, z] = openSea();
    return { w, x, z };
  };
  it('zielen unabhängig voneinander: Flugabwehr auf den Jet, Kanonen auf das Schiff', () => {
    const { w, x, z } = arena();
    const ship = spawnUnit(w, 'schlachtschiff', 0, x, z, { heading: 0 });
    const foe = spawnUnit(w, 'zerstoerer', 1, x + 11, z + 13, { heading: 0 });
    foe.hp = foe.maxHp = 1e6;
    const heli = spawnUnit(w, 'falke', 1, x - 8, z + 9);
    heli.hp = heli.maxHp = 1e6;
    const seen = new Set<string>();
    w.emit = (e) => e.type === 'shot' && e.shooter === ship && seen.add(`${e.weapon}/${e.target.type}`);
    run(w, 12);
    expect([...seen]).toEqual(expect.arrayContaining(['artillery/zerstoerer', 'cannon/zerstoerer', 'sam/falke']));
    expect([...seen].some((s) => s === 'gatling/falke' || s === 'railgun/falke')).toBe(true);
    expect(foe.hp).toBeLessThan(foe.maxHp);
    expect(heli.hp).toBeLessThan(heli.maxHp);
  });

  it('große Schiffe legen sich im Gefecht breitseits, dann feuern alle schweren Türme', () => {
    const { w, x, z } = arena();
    const ship = spawnUnit(w, 'schlachtschiff', 0, x, z, { heading: 0 });
    const foe = spawnUnit(w, 'zerstoerer', 1, x, z + 26, { heading: 0 });
    foe.stance = 'halten';
    foe.hp = foe.maxHp = 1e6;
    const turrets = new Set<number>();
    w.emit = (e) => e.type === 'shot' && e.shooter === ship && e.weapon === 'artillery' && turrets.add(e.mount ?? -1);
    execute(w, 0, { type: 'attack', units: [ship.id], target: foe.id });
    run(w, 25);
    const off = Math.abs(wrapAngle(Math.atan2(foe.x - ship.x, foe.z - ship.z) - ship.heading));
    expect(off).toBeGreaterThan(0.9);
    expect(off).toBeLessThan(2.25);
    expect(turrets.size).toBe(2);
  });

  it('kein Hauptturm schießt über seinen Schwenkbereich hinaus durch die eigenen Aufbauten', () => {
    const { w, x, z } = arena();
    const ship = spawnUnit(w, 'schlachtschiff', 0, x, z, { heading: 0 });
    ship.stance = 'halten';
    const foe = spawnUnit(w, 'zerstoerer', 1, x, z - 26, { heading: 0 });
    foe.stance = 'halten';
    foe.hp = foe.maxHp = 1e6;
    let worst = 0;
    w.emit = (e) => { if (e.type === 'shot' && e.shooter === ship && e.mount === undefined) worst = Math.max(worst, Math.abs(wrapAngle(e.yaw - ship.heading))); };
    run(w, 25);
    expect(worst).toBeLessThan(ship.def.pivot!.arc + 0.25);
  });

  it('der Heckturm schießt nicht durch die eigenen Aufbauten nach vorn', () => {
    const { w, x, z } = arena();
    const ship = spawnUnit(w, 'zerstoerer', 0, x, z, { heading: 0 });
    ship.stance = 'halten';
    const foe = spawnUnit(w, 'patrouille', 1, x, z + 18);
    foe.hp = foe.maxHp = 1e6;
    run(w, 4);
    const aft = ship.def.mounts!.findIndex((m) => m.part === 'geschuetz');
    expect(ship.mounts[aft]!.target).toBeNull();
    expect(ship.target ?? foe).toBe(foe);
  });
});

it('ohne Auftrag kreisen zwei Jets als Schutz über dem Träger, mit Auftrag fliegen alle los', () => {
  const w = createMatch(1, 3, [], ['panzer', 'panzer'], ['usa', 'china'], { map: 'inseln' });
  const cell = SEA_CELLS.findIndex((s, i) => s === 1 && SEA_CELLS[i + 4] === 1 && SEA_CELLS[i + GRID * 4] === 1 && SEA_CELLS[i - 4] === 1);
  const ship = spawnUnit(w, 'traeger', 0, cellX(cell), cellZ(cell));
  run(w, 120);
  const jets = w.units.filter((u) => u.flight?.base === ship.id);
  const flying = (): number => jets.filter((u) => u.flight!.phase !== 'parked').length;
  expect(jets).toHaveLength(ship.def.squadron!.count);
  expect(flying()).toBe(2);
  for (const j of jets.filter((u) => u.flight!.phase === 'fly')) expect(Math.hypot(j.x - ship.x, j.z - ship.z)).toBeLessThan(45);
  expect(execute(w, 0, { type: 'strike', units: [ship.id], x: 100, z: 100 })).toBe('');
  // Paarweise vom Katapult, das dauert knapp eine Minute
  run(w, 50);
  expect(flying()).toBe(ship.def.squadron!.count);
});

it('das Landungsboot holt Soldaten selbst ab, setzt sie am getippten Ufer ab, und sie rücken vor', () => {
  const w = match('inseln');
  const [x, z] = harbourSite(w);
  // Nur die eigenen Testtruppen zählen
  w.units = [];
  const boat = spawnUnit(w, 'landungsboot', 0, x + 9, z);
  const hq = w.buildings[0]!;
  // Weit weg vom Wasser, niemand schiebt das Boot vorher ans Ufer
  const squad = Array.from({ length: 6 }, (_, i) => spawnUnit(w, 'schuetze', 0, hq.x + 8 + i, hq.z - 12));
  expect(execute(w, 0, { type: 'garrison', units: squad.map((u) => u.id), house: boat.id })).toBe('');
  run(w, 60);
  expect(boat.occupants).toHaveLength(6);
  // Gegenüberliegende Insel: dort steht der Gegner
  const foe = w.buildings.find((b) => b.team === 1)!;
  w.sandbox = true;
  expect(execute(w, 0, { type: 'move', units: [boat.id], x: foe.x + 9, z: foe.z + 9 })).toBe('');
  let landed = 0;
  for (let i = 0; i < 140 && landed < 6; i++) {
    run(w, 1);
    landed = w.units.filter((u) => u.type === 'schuetze' && u.team === 0).length;
  }
  expect(landed).toBe(6);
  const men = w.units.filter((u) => u.type === 'schuetze' && u.team === 0);
  expect(men.every((u) => u.order === 'attackMove')).toBe(true);
});

it('das Landungsboot nimmt zwei Fahrzeuge mit, aber kein drittes', () => {
  const w = match('inseln');
  const [x, z] = harbourSite(w);
  // Nur die eigenen Testtruppen zählen
  w.units = [];
  const boat = spawnUnit(w, 'landungsboot', 0, x + 9, z);
  const hq = w.buildings[0]!;
  const tanks = [0, 1, 2].map((i) => spawnUnit(w, 'fuchs', 0, hq.x + 10 + i * 4, hq.z - 14));
  expect(execute(w, 0, { type: 'garrison', units: tanks.map((u) => u.id), house: boat.id })).toBe('');
  run(w, 45);
  expect(boat.occupants).toHaveLength(2);
  expect(execute(w, 0, { type: 'load', carrier: boat.id })).not.toBe('');
  // Mitten auf dem Meer auf „Aussteigen“ getippt: Es fährt von selbst an einen Strand
  execute(w, 0, { type: 'move', units: [boat.id], x: WORLD / 2 + 20, z: WORLD / 2 });
  run(w, 14);
  expect(execute(w, 0, { type: 'evacuate', house: boat.id })).toBe('');
  run(w, 80);
  expect(w.units.filter((u) => u.type === 'fuchs')).toHaveLength(3);
});

it('der Computer findet auch eine weiter entfernte Küste für seinen Hafen', () => {
  for (const map of ['fjord', 'zweistrom'] as const) {
    const w = createMatch(1, 3, [1], [null, 'panzer'], ['usa', 'russland'], { map, money: 60000 });
    const hq = w.buildings.find((b) => b.team === 1)!;
    for (const [type, x, z] of [['kraftwerk', -9, 0], ['kraftwerk', -9, 6], ['raffinerie', -9, 13], ['raffinerie', 0, 14], ['kaserne', 9, 8], ['fabrik', 9, -8], ['labor', 0, -12]] as const) spawnBuilding(w, type, 1, hq.cellX + x, hq.cellZ + z, true);
    let i = 0;
    while (i++ < 120 && !w.buildings.some((b) => b.team === 1 && b.type === 'werft')) run(w, 1);
    expect(w.buildings.some((b) => b.team === 1 && b.type === 'werft'), map).toBe(true);
  }
});

describe('Boote und Träger im Verband', () => {
  const seaCell = (reach: number, from: { x: number; z: number }): [number, number] => {
    let best = -1;
    let least = Infinity;
    for (let c = 0; c < CELLS; c++) {
      const [cx, cz] = [c % GRID, Math.floor(c / GRID)];
      if (cx < reach || cz < reach || cx >= GRID - reach || cz >= GRID - reach) continue;
      const d = Math.hypot(cellX(c) - from.x, cellZ(c) - from.z);
      if (d >= least) continue;
      let open = true;
      for (let z = -reach; z <= reach && open; z++) for (let x = -reach; x <= reach && open; x++) open = SEA_CELLS[c + z * GRID + x] !== 0;
      if (open) [best, least] = [c, d];
    }
    return [cellX(best), cellZ(best)];
  };

  it('mehrere Landungsboote bekommen jedes einen eigenen Platz und setzen alle ab', () => {
    const w = createMatch(1, 7, [], ['panzer', 'panzer'], ['usa', 'russland'], { map: 'bucht', money: 9000 });
    const hq = w.buildings.find((b) => b.team === 0)!;
    const [x, z] = seaCell(7, hq);
    const boats = [0, 1, 2, 3, 4].map((i) => spawnUnit(w, 'landungsboot', 0, x + (i % 3) * 9 - 9, z + Math.floor(i / 3) * 14));
    for (const b of boats) b.occupants = Array.from({ length: 8 }, () => ({ type: 'schuetze', hp: 60, xp: 0, rank: 0 }) as Unit['occupants'][number]);
    expect(execute(w, 0, { type: 'move', units: boats.map((b) => b.id), x: hq.x + 14, z: hq.z + 14 })).toBe('');
    run(w, 40);
    for (const b of boats) expect(b.occupants.length).toBe(0);
    for (const a of boats) for (const b of boats) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(6);
  });

  it('am Kartenrand landen und starten die Bordjets weiter, und ein neuer Träger hat alle an Bord', () => {
    const w = createMatch(1, 7, [], ['panzer', 'panzer'], ['usa', 'russland'], { map: 'inseln', money: 9000, truce: 0 });
    const foe = w.buildings.find((b) => b.team === 1)!;
    foe.hp = foe.maxHp = 1e6;
    const ship = spawnUnit(w, 'traeger', 0, 15, 15, { heading: 0 });
    run(w, 1);
    const jets = (): Unit[] => w.units.filter((u) => u.flight?.base === ship.id && !u.dead);
    expect(jets().length).toBe(ship.def.squadron!.count);
    const strike = (): void => void expect(execute(w, 0, { type: 'strike', units: [ship.id], target: foe.id })).toBe('');
    strike();
    run(w, 75);
    // Nach dem ersten Angriff sind sie heimgekehrt, laden und fliegen wieder los
    expect(execute(w, 0, { type: 'strike', units: [ship.id] })).toBe('');
    run(w, 40);
    expect(jets().filter((j) => j.flight!.phase === 'final' || j.flight!.phase === 'home').length).toBe(0);
    strike();
    const flew = new Set<number>();
    for (let i = 0; i < 55; i++) {
      run(w, 1);
      for (const j of jets()) if (j.flight!.phase === 'fly') flew.add(j.id);
    }
    expect(flew.size).toBe(ship.def.squadron!.count);
  });

  it('„Bereich sichern“ über „Jets steuern“ hält auch nach Verlusten, der Träger bleibt liegen', () => {
    const w = createMatch(1, 7, [], ['panzer', 'panzer'], ['usa', 'russland'], { map: 'bucht', money: 9000, truce: 0 });
    const [x, z] = seaCell(9, w.buildings.find((b) => b.team === 0)!);
    const ship = spawnUnit(w, 'traeger', 0, x, z);
    run(w, 1);
    const jets = (): Unit[] => crewOf(w, ship);
    const spot = { x: WORLD - x, z: WORLD - z };
    expect(execute(w, 0, { type: 'guard', units: jets().map((j) => j.id), ...spot })).toBe('');
    run(w, 60);
    // Die Hälfte der Staffel fällt, Ersatz kommt an Deck und fliegt von selbst dorthin
    for (const j of jets().slice(0, 4)) destroy(w, j, null);
    run(w, 150);
    expect(jets().length).toBe(ship.def.squadron!.count);
    const there = jets().filter((j) => Math.hypot(j.x - spot.x, j.z - spot.z) < 45).length;
    expect(there).toBeGreaterThanOrEqual(ship.def.squadron!.count - 2);
    expect(Math.hypot(ship.x - x, ship.z - z)).toBeLessThan(3);
    // Stopp ruft alle heim, und sie bleiben auch da
    execute(w, 0, { type: 'stop', units: jets().map((j) => j.id) });
    run(w, ship.def.squadron!.count * 7);
    expect(ship.strike).toBeNull();
    for (const j of jets()) expect(Math.hypot(j.x - ship.x, j.z - ship.z)).toBeLessThan(45);
    expect(jets().filter((j) => j.flight!.phase === 'parked').length).toBeGreaterThanOrEqual(ship.def.squadron!.count - ship.def.squadron!.patrol);
  });

  it('ein Träger jagt niemandem nach, seine Jets erledigen das', () => {
    const w = createMatch(1, 7, [], ['panzer', 'panzer'], ['usa', 'russland'], { map: 'bucht', money: 9000, truce: 0 });
    const [x, z] = seaCell(9, w.buildings.find((b) => b.team === 0)!);
    const ship = spawnUnit(w, 'traeger', 0, x, z);
    const foe = spawnUnit(w, 'patrouille', 1, x + 22, z);
    foe.hp = foe.maxHp = 1e6;
    foe.stance = 'ruhe';
    run(w, 25);
    expect(Math.hypot(ship.x - x, ship.z - z)).toBeLessThan(3);
    expect(foe.hp).toBeLessThan(foe.maxHp);
  });

  it('auch mit brennendem Deck starten alle Jets, nur langsamer, und der Brand wird gemeldet', () => {
    const w = createMatch(1, 7, [], ['panzer', 'panzer'], ['usa', 'russland'], { map: 'bucht', money: 9000, truce: 0 });
    const foe = w.buildings.find((b) => b.team === 1)!;
    foe.hp = foe.maxHp = 1e6;
    const [x, z] = seaCell(9, w.buildings.find((b) => b.team === 0)!);
    const ship = spawnUnit(w, 'traeger', 0, x, z);
    run(w, 1);
    const seen: boolean[] = [];
    w.emit = (e) => void (e.type === 'deckFire' && seen.push(e.burns));
    ship.hp = ship.maxHp * 0.2;
    ship.lastHit = w.time;
    expect(execute(w, 0, { type: 'strike', units: [ship.id], target: foe.id })).toBe('');
    const flew = new Set<number>();
    for (let i = 0; i < 85; i++) {
      run(w, 1);
      for (const u of w.units) if (u.flight?.base === ship.id && u.flight.phase === 'fly') flew.add(u.id);
    }
    expect(flew.size).toBe(ship.def.squadron!.count);
    expect(seen[0]).toBe(true);
    // Die Besatzung löscht und flickt, sobald es ruhig ist
    run(w, 60);
    expect(ship.hp).toBeGreaterThan(ship.maxHp * 0.35);
    expect(seen.at(-1)).toBe(false);
  });

  it('große Schiffe halten Abstand zum Strand, auch wenn man direkt ans Ufer tippt', () => {
    const w = createMatch(1, 7, [], ['panzer', 'panzer'], ['usa', 'russland'], { map: 'bucht', money: 9000 });
    const [x, z] = seaCell(9, w.buildings.find((b) => b.team === 0)!);
    const ship = spawnUnit(w, 'traeger', 0, x, z);
    const shore = Array.from({ length: CELLS }, (_, c) => c).filter((c) => SEA_ROOM[c] === 1).sort((a, b) => Math.hypot(cellX(a) - x, cellZ(a) - z) - Math.hypot(cellX(b) - x, cellZ(b) - z))[0]!;
    execute(w, 0, { type: 'move', units: [ship.id], x: cellX(shore), z: cellZ(shore) });
    expect(SEA_ROOM[cellAt(ship.goalX, ship.goalZ)]).toBeGreaterThanOrEqual(4);
  });
});

it('auf Inseln setzt der Computer Panzer mit Landungsbooten über, und die Boote kommen leer zurück', () => {
  const w = createMatch(1, 3, [1], ['panzer', 'panzer'], ['usa', 'russland'], { map: 'inseln', money: 15000, truce: 0 });
  for (const b of w.buildings) if (b.team === 0) b.hp = b.maxHp = 1e6;
  const [mine, theirs] = [w.buildings.find((b) => b.team === 0)!, w.buildings.find((b) => b.team === 1)!];
  const near = (u: Unit, b: { x: number; z: number }): boolean => Math.hypot(u.x - b.x, u.z - b.z) < 120;
  const landed = new Set<number>();
  let back = false;
  for (let i = 0; i < 420 && !(landed.size && back); i++) {
    run(w, 1);
    for (const u of w.units) if (u.team === 1 && u.def.armor === 'vehicle' && near(u, mine)) landed.add(u.id);
    back ||= landed.size > 0 && w.units.some((u) => u.type === 'landungsboot' && u.team === 1 && !u.occupants.length && near(u, theirs));
  }
  expect(landed.size).toBeGreaterThan(0);
  expect(back).toBe(true);
});
