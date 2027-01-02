import { focusValue } from '../src/ai/ai';
import { AI } from '../src/data/ai';
import { COUNTRIES } from '../src/data/countries';
import { describe, expect, it } from 'vitest';
import { buildingFor, GENERAL_TYPES, GENERALS, type GeneralType, hasUnit, unitFor } from '../src/data/generals';
import { CAREER, EMP, POWER_TYPES, POWERS } from '../src/data/powers';
import { SUPERWEAPON_CHARGE, SUPERWEAPONS } from '../src/data/superweapons';
import { UNITS } from '../src/data/units';
import { CELL } from '../src/map/terrain';
import { destroy, powerSource } from '../src/sim/combat';
import { execute } from '../src/sim/commands';
import type { World } from '../src/sim/types';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

/** Partie ohne Computergegner, mit offenem Platz in der Kartenmitte links. */
const match = (a: GeneralType, b: GeneralType = 'panzer'): World => {
  const w = createMatch(1, 3, [], [a, b]);
  w.money.fill(50000);
  return w;
};
/** Fertiges Gebäude neben dem eigenen Hauptquartier. */
const add = (w: World, type: Parameters<typeof spawnBuilding>[1], dx: number, dz: number, team: 0 | 1 = 0) => {
  const hq = w.buildings.find((b) => b.team === team && b.type === 'hq')!;
  return spawnBuilding(w, type, team, Math.round(hq.x / CELL) + dx, Math.round(hq.z / CELL) + dz, true);
};

describe('Generäle', () => {
  it('verändern Werte nur bei ihren Einheiten', () => {
    expect(unitFor('panzer', 'bulle').cost).toBeLessThan(UNITS.bulle.cost);
    expect(unitFor('panzer', 'bulle').hp).toBeGreaterThan(UNITS.bulle.hp);
    expect(unitFor('luft', 'falke').requires).toBeUndefined();
    expect(unitFor('artillerie', 'haubitze').weapon!.range).toBeGreaterThan(UNITS.haubitze.weapon!.range);
    expect(buildingFor('artillerie', 'turm').weapon!.range).toBeGreaterThan(buildingFor('luft', 'turm').weapon!.range);
    expect(unitFor('panzer', 'schuetze')).toEqual(UNITS.schuetze);
    expect(unitFor(null, 'bulle')).toBe(UNITS.bulle);
  });

  it('haben jeder genau eine eigene Einheit', () => {
    for (const g of GENERAL_TYPES) {
      const own = (Object.keys(UNITS) as (keyof typeof UNITS)[]).filter((t) => UNITS[t].special && hasUnit(g, t));
      expect(own).toEqual([GENERALS[g].unit]);
    }
    const w = match('panzer');
    add(w, 'fabrik', 6, 0);
    add(w, 'labor', 6, 6);
    expect(execute(w, 0, { type: 'train', unit: 'adler' })).toContain('General');
    expect(execute(w, 0, { type: 'train', unit: 'koloss' })).toBe('');
  });
});

describe('Generalspunkte', () => {
  it('schalten Fähigkeiten in Stufen frei, begrenzt durch Rang und Punkte', () => {
    const w = match('luft');
    const at = { x: w.buildings[0]!.x + 20, z: w.buildings[0]!.z };
    for (const p of POWER_TYPES) w.cooldowns[0][p] = 0;
    expect(execute(w, 0, { type: 'power', power: 'drop', ...at })).toContain('nicht freigeschaltet');
    expect(execute(w, 0, { type: 'learn', power: 'luft' })).toContain('Generalsrang 2');
    expect(execute(w, 0, { type: 'learn', power: 'drop' })).toBe('');
    expect(execute(w, 0, { type: 'learn', power: 'spaeh' })).toContain('Kein Generalspunkt');
    const before = w.units.length;
    expect(execute(w, 0, { type: 'power', power: 'drop', ...at })).toBe('');
    // Ein Transportflugzeug ist unterwegs
    expect(w.units.length).toBe(before + 1);
  });

  it('kommen durch den Wert der Abschüsse', () => {
    const w = match('panzer');
    const ranks: number[] = [];
    w.emit = (e) => e.type === 'generalRank' && ranks.push(e.rank);
    while (w.careers[0].xp < CAREER.thresholds[2]!) destroy(w, spawnUnit(w, 'koloss', 1, 60, 60), powerSource(0));
    expect(ranks).toEqual([2, 3]);
    expect(w.careers[0].points).toBe(CAREER.points[0]! + CAREER.points[1]! + CAREER.points[2]!);
    expect(w.careers[1].xp).toBe(0);
  });

  it('haben für jede Stufe steigende Ränge', () => {
    for (const p of POWER_TYPES) {
      const [a, b, c] = POWERS[p].ranks;
      expect(a <= b && b <= c && c <= CAREER.thresholds.length, p).toBe(true);
    }
  });
});

it('Störimpuls legt Fahrzeuge und Gebäude des Gegners lahm, Infanterie nicht', () => {
  const w = match('panzer');
  w.careers[0].levels.emp = 1;
  w.cooldowns[0].emp = 0;
  const hq = w.buildings.find((b) => b.team === 1)!;
  const [x, z] = [hq.x - 12, hq.z];
  const tank = spawnUnit(w, 'bulle', 1, x, z);
  const rifle = spawnUnit(w, 'schuetze', 1, x + 3, z + 3);
  expect(execute(w, 0, { type: 'power', power: 'emp', x, z })).toBe('');
  expect(tank.stun).toBe(EMP.levels[0]!.duration);
  expect(rifle.stun).toBe(0);
  expect(execute(w, 1, { type: 'move', units: [tank.id], x: x - 20, z })).toBe('');
  run(w, 3);
  expect(Math.hypot(tank.x - x, tank.z - z)).toBeLessThan(0.6);
  run(w, EMP.levels[0]!.duration + 2);
  expect(Math.hypot(tank.x - x, tank.z - z)).toBeGreaterThan(3);
});

describe('Superwaffen', () => {
  it.each(GENERAL_TYPES)('%s: lädt mit Strom, warnt und trifft das Ziel', (general) => {
    const w = match(general, 'luft');
    const centre = add(w, 'waffe', 5, -1);
    run(w, 3);
    // Ohne genug Strom steht der Countdown.
    expect(centre.charge).toBe(0);
    add(w, 'kraftwerk', -2, 7);
    run(w, 3);
    expect(centre.charge).toBeGreaterThan(2);
    const target = w.buildings.find((b) => b.team === 1)!;
    const fire = { type: 'superweapon', x: target.x, z: target.z } as const;
    expect(execute(w, 0, fire)).toContain('noch nicht bereit');
    centre.charge = SUPERWEAPON_CHARGE;
    expect(execute(w, 0, fire)).toBe('');
    const { duration, name } = SUPERWEAPONS[COUNTRIES.syndikat.superweapons[general]];
    run(w, -w.superStrikes[0]!.t - 0.3);
    expect(target.hp, `${name} warnt vorher`).toBe(target.maxHp);
    run(w, duration + 2);
    expect(target.hp, name).toBeLessThan(target.maxHp * 0.6);
    expect(centre.hp).toBe(centre.maxHp);
    expect(execute(w, 0, fire)).toContain('noch nicht bereit');
  });

  it('gibt es höchstens eine Waffenzentrale je Seite', () => {
    const w = match('panzer');
    add(w, 'labor', 6, 6);
    add(w, 'waffe', 6, -2);
    expect(execute(w, 0, { type: 'build', building: 'waffe', x: 40, z: 100 })).toContain('Nur eine');
  });
});

// Je General ein eigener Test: Zusammen dauern die Partien auf einem langsamen Rechner länger als eine Minute
it.each(GENERAL_TYPES)('Computer-General „%s“ setzt vor allem auf sein Fachgebiet', (general) => {
  // Nur die Wahl der Einheiten: genug Geld, alle Gebäude stehen
  const share = (seed: number): number => {
    const w = createMatch(1, seed, [1], [null, general], ['usa', 'usa'], { map: 'duenen', money: 60000 });
    const hq = w.buildings.find((b) => b.team === 1)!;
    for (const [type, x, z] of [['kraftwerk', -9, 0], ['kraftwerk', -9, 6], ['kraftwerk', -9, 12], ['kaserne', 8, 8], ['fabrik', 8, -8], ['labor', 0, 12], ['flugfeld', 0, -20]] as const) spawnBuilding(w, type, 1, hq.cellX + x, hq.cellZ + z, true);
    const seen = new Map<number, [string, number]>();
    for (let i = 0; i < 150; i++) {
      run(w, 1);
      for (const u of w.units) if (u.team === 1 && u.def.weapon) seen.set(u.id, [u.type, u.def.cost]);
    }
    const sum = (list: [string, number][]): number => list.reduce((s, [, cost]) => s + cost, 0);
    return sum([...seen.values()].filter(([type]) => (AI.focus[general].units as string[]).includes(type))) / sum([...seen.values()]);
  };
  // Der Zufall mischt mit, deshalb zählt der Schnitt aus drei Partien
  expect([11, 12, 13].reduce((sum, seed) => sum + share(seed), 0) / 3, general).toBeGreaterThan(0.42);
});

it('ist der Gegner genau dagegen gerüstet, zählt das Fachgebiet weniger', () => {
  const w = createMatch(1, 11, [1], [null, 'luft'], ['usa', 'usa'], { map: 'duenen' });
  expect(focusValue(w, 1)).toBe(1);
  const hq = w.buildings.find((b) => b.team === 0)!;
  for (let i = 0; i < 5; i++) spawnUnit(w, 'stachel', 0, hq.x + 12 + i * 4, hq.z + 14);
  expect(focusValue(w, 1)).toBeLessThan(0.75);
  for (let i = 0; i < 12; i++) spawnUnit(w, 'rakete', 0, hq.x + 12 + i * 2, hq.z + 20);
  expect(focusValue(w, 1)).toBe(AI.counter.least);
});
