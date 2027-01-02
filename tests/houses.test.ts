import { MAP_TYPES } from '../src/data/map';
import { describe, expect, it } from 'vitest';
import { CIVIL_TYPES } from '../src/data/buildings';
import { GARRISON } from '../src/data/rules';
import { cellAt, cellX, cellZ, GRID, MAP, ORE_AT, ROAD_CELLS, ROCK_CELLS, STREETS } from '../src/map/terrain';
import { damageEntity } from '../src/sim/combat';
import { execute } from '../src/sim/commands';
import { capacityOf, ownerOf } from '../src/sim/houses';
import { fieldToCell, footprint, freeCellNear, isBlocked, whole } from '../src/sim/pathing';
import { loadWorld, saveWorld } from '../src/sim/save';
import { step } from '../src/sim/step';
import type { House, Team, World } from '../src/sim/types';
import { countUnits, createMatch, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

const match = (): World => createMatch(1, 3, []);
const squad = (w: World, h: House, team: Team, count: number) =>
  Array.from({ length: count }, (_, i) => spawnUnit(w, 'schuetze', team, h.x - 9, h.z + 5 + i * 1.3));
const enter = (w: World, h: House, team: Team, count: number): string =>
  execute(w, team, { type: 'garrison', units: squad(w, h, team, count).map((u) => u.id), house: h.id });
const find = (w: World, type: string): House => w.houses.find((h) => h.type === type)!;

describe('Zivilgebäude', () => {
  it('stehen auf freiem Grund, gespiegelt und in allen Arten', () => {
    const w = createMatch(1, 3, [], ['panzer', 'panzer'], ['usa', 'china'], { map: 'grossstadt' });
    // Für zugebaute Höfe fallen einzelne Häuser weg, immer samt Spiegelbild
    const planned = (MAP.houses.length + STREETS.plots.length) * 2;
    expect(w.houses.length).toBeLessThanOrEqual(planned);
    expect(w.houses.length).toBeGreaterThanOrEqual(planned - 10);
    expect(w.houses.length % 2).toBe(0);
    for (const h of w.houses) for (const c of footprint(h)) expect(ROCK_CELLS[c] || ROAD_CELLS[c] || ORE_AT[c]! >= 0, `${h.type} ${h.cellX}/${h.cellZ}`).toBe(false);
  });

  it('jede Art kommt auf mindestens einer Karte vor', () => {
    const seen = new Set<string>();
    // Jede Karte ganz aufzubauen dauert, deshalb nur so viele wie nötig
    for (const map of MAP_TYPES) {
      if (CIVIL_TYPES.every((t) => seen.has(t))) break;
      for (const h of createMatch(1, 3, [], ['panzer', 'panzer'], ['usa', 'china'], { map }).houses) seen.add(h.type);
    }
    for (const t of CIVIL_TYPES) expect(seen.has(t), t).toBe(true);
  });

  it('in der Großstadt ist kein Hof zugebaut, wer dort landet, kommt wieder heraus', () => {
    const w = createMatch(1, 3, [], ['panzer', 'panzer'], ['usa', 'china'], { map: 'grossstadt' });
    const [hx, hz] = w.homes[0];
    const field = whole(w, fieldToCell(w, freeCellNear(w, hz * GRID + hx)));
    let shut = 0;
    for (const h of w.houses) for (let dz = -3; dz <= h.def.size + 2; dz++) for (let dx = -3; dx <= h.def.size + 2; dx++) {
      const c = (h.cellZ + dz) * GRID + h.cellX + dx;
      if (!isBlocked(w, c) && field[c] === 65535) shut++;
    }
    expect(shut).toBe(0);
  });

  it('zwei Trupps kommen in einer schmalen Gasse aneinander vorbei und in ihre Häuser', () => {
    const w = createMatch(1, 5, [], ['luft', 'panzer'], ['usa', 'russland'], { map: 'canyon' });
    w.sandbox = true;
    w.units = [];
    // Zwei Häuser Wand an Wand mitten in der Stadt
    const a = w.houses.find((h) => h.cellX > 90 && w.houses.some((o) => o.cellX === h.cellX && o.cellZ === h.cellZ + h.def.size))!;
    const b = w.houses.find((o) => o.cellX === a.cellX && o.cellZ === a.cellZ + a.def.size)!;
    for (const h of [a, b]) {
      const c = freeCellNear(w, cellAt(h.x + h.def.size + 9, h.z + h.def.size + 7));
      const men = [0, 1].map((i) => spawnUnit(w, 'schuetze', 0, cellX(c) + i, cellZ(c)));
      expect(execute(w, 0, { type: 'garrison', units: men.map((u) => u.id), house: h.id })).toBe('');
    }
    run(w, 30);
    expect([a.occupants.length, b.occupants.length]).toEqual([2, 2]);
  });

  it('lassen sich mit Soldaten besetzen, bis sie voll sind, und wieder räumen', () => {
    const w = match();
    const h = find(w, 'wohnhaus');
    const before = countUnits(w, 0);
    expect(ownerOf(h)).toBeNull();
    expect(enter(w, h, 0, 8)).toBe('');
    run(w, 12);
    expect(h.occupants).toHaveLength(capacityOf(h));
    expect(ownerOf(h)).toBe(0);
    // Wer drin ist, zählt weiter zum Truppenlimit.
    expect(countUnits(w, 0)).toBe(before + 8);
    expect(enter(w, h, 0, 1)).toContain('kein Platz');
    expect(execute(w, 1, { type: 'evacuate', house: h.id })).toContain('gehört dir nicht');
    expect(execute(w, 0, { type: 'evacuate', house: h.id })).toBe('');
    expect(ownerOf(h)).toBeNull();
    expect(w.units.filter((u) => u.team === 0 && Math.hypot(u.x - h.x, u.z - h.z) < 19).length).toBeGreaterThanOrEqual(8);
  });

  it('nehmen keine Fahrzeuge auf', () => {
    const w = match();
    const tank = spawnUnit(w, 'bulle', 0, 60, 170);
    expect(execute(w, 0, { type: 'garrison', units: [tank.id], house: w.houses[0]!.id })).toContain('Nur Soldaten');
  });

  it('schießen aus den Fenstern, und beim Einsturz kommt die Besatzung verletzt heraus', () => {
    const w = match();
    const h = find(w, 'hochhaus');
    enter(w, h, 0, 4);
    run(w, 10);
    const foe = spawnUnit(w, 'schuetze', 1, h.x + 11, h.z);
    foe.hp = foe.maxHp = 5000;
    run(w, 4);
    expect(foe.hp).toBeLessThan(foe.maxHp);
    const outside = countUnits(w, 0) - h.occupants.length;
    damageEntity(w, h, 1e6, 'bomb', foe);
    expect(h.dead).toBe(true);
    const freed = w.units.filter((u) => u.team === 0);
    expect(freed.length).toBe(outside + 4);
    expect(freed.at(-1)!.hp).toBeCloseTo(freed.at(-1)!.maxHp * GARRISON.survivors, 0);
  });

  it('können gestürmt werden, wenn der Gegner drin ist', () => {
    const w = match();
    const h = find(w, 'lagerhalle');
    enter(w, h, 1, 1);
    run(w, 10);
    expect(ownerOf(h)).toBe(1);
    h.occupants[0]!.hp = 1;
    // Gleich an die Wand, damit unterwegs niemand fällt
    const men = Array.from({ length: 3 }, (_, i) => spawnUnit(w, 'schuetze', 0, h.x - 5.5, h.z - 2 + i * 2));
    execute(w, 0, { type: 'garrison', units: men.map((u) => u.id), house: h.id });
    run(w, 6);
    expect(ownerOf(h)).toBe(0);
  });

  it('Ölpumpen bringen Kupfer, solange sie besetzt sind', () => {
    const w = match();
    const h = find(w, 'oelpumpe');
    enter(w, h, 0, 1);
    run(w, 10);
    expect(ownerOf(h)).toBe(0);
    const [own, other] = w.money;
    run(w, 10);
    expect(w.money[0] - own - (w.money[1] - other)).toBeCloseTo(h.def.civil!.income! * 10, 0);
  });

  it('behalten ihre Besatzung im Spielstand', () => {
    const w = match();
    const h = find(w, 'wohnhaus');
    enter(w, h, 0, 3);
    run(w, 12);
    const loaded = loadWorld(JSON.parse(JSON.stringify(saveWorld(w))))!;
    expect(loaded.houses.map((o) => [o.type, o.occupants.length])).toEqual(w.houses.map((o) => [o.type, o.occupants.length]));
    expect(cellAt(loaded.houses[0]!.x, loaded.houses[0]!.z)).toBe(cellAt(w.houses[0]!.x, w.houses[0]!.z));
  });
});

it('Häuserkampf: Die Gruppe sammelt sich an der Tür und stürmt dann nacheinander hinein', () => {
  const w = createMatch(1, 5, [], [null, null], ['usa', 'russland'], { map: 'duenen' });
  const house = w.houses.find((h) => !h.dead && h.def.civil!.capacity >= 3)!;
  house.team = 1;
  for (let i = 0; i < 2; i++) house.occupants.push({ type: 'schuetze', hp: 30, xp: 0, rank: 0, cooldown: 9999 });
  w.units = [];
  const men = Array.from({ length: 6 }, (_, i) => spawnUnit(w, 'schuetze', 0, house.x - 12 - i, house.z + 3, { rank: 2 }));
  const told: [string, number][] = [];
  w.emit = (e) => void (e.type === 'storm' && told.push([e.what, w.time]));
  execute(w, 0, { type: 'garrison', units: men.map((u) => u.id), house: house.id });
  for (let i = 0; i < 30 * 25 && !told.some(([t]) => t === 'frei'); i++) step(w);
  expect(told[0]![0]).toBe('tuer');
  expect(told.at(-1)![0]).toBe('frei');
  // Zwischen Tür und erstem Kampf vergeht Zeit, man sieht also, was passiert
  expect(told[1]![1] - told[0]![1]).toBeGreaterThan(0.9);
  expect(house.team).toBe(0);
});
