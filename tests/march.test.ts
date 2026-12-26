import { describe, expect, it } from 'vitest';
import { execute } from '../src/sim/commands';
import { SQUEEZE } from '../src/data/rules';
import type { Unit, World } from '../src/sim/types';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

const field = (): World => {
  const w = createMatch(1, 3, [], ['panzer', 'luft'], ['syndikat', 'usa'], { map: 'duenen' });
  w.units.length = 0;
  return w;
};
const ids = (list: Unit[]): number[] => list.map((u) => u.id);
const spread = (list: Unit[], x: number, z: number): number => {
  const d = list.map((u) => Math.hypot(u.x - x, u.z - z));
  return Math.max(...d) - Math.min(...d);
};
/** Gemischte Gruppe: schnelle Späher, Panzer, Soldaten, Artillerie. */
const group = (w: World): Unit[] =>
  (['fuchs', 'bulle', 'schuetze', 'haubitze', 'fuchs', 'schuetze', 'rakete', 'bulle'] as const).map((t, i) => spawnUnit(w, t, 0, 60 + (i % 4) * 5, 140 + Math.floor(i / 4) * 6));

describe('Formation', () => {
  it('kommt gemeinsam an, ohne Formation ist der Schnellste weit voraus', () => {
    const lead = (formation: boolean): number => {
      const w = field();
      const units = group(w);
      if (formation) expect(execute(w, 0, { type: 'formation', units: ids(units), on: true })).toBe('');
      run(w, 4);
      const [x, z] = [150, 150];
      execute(w, 0, { type: 'attackMove', units: ids(units), x, z });
      // Abstand zwischen dem Ersten und dem Letzten, kurz bevor der Erste ankommt
      for (let t = 0; t < 80 && units.every((u) => Math.hypot(u.x - x, u.z - z) > 30); t++) run(w, 0.5);
      return spread(units, x, z);
    };
    const [loose, formed] = [lead(false), lead(true)];
    expect(formed).toBeLessThan(22);
    expect(formed).toBeLessThan(loose * 0.75);
  });

  it('jeder erreicht am Ende seinen Platz, Panzer stehen vor der Artillerie', () => {
    const w = field();
    const units = group(w);
    execute(w, 0, { type: 'formation', units: ids(units), on: true });
    run(w, 3);
    execute(w, 0, { type: 'move', units: ids(units), x: 150, z: 146 });
    run(w, 45);
    for (const u of units) expect(Math.hypot(u.x - 150, u.z - 146), u.type).toBeLessThan(18);
    expect(units.every((u) => u.order === 'idle' && u.march === null)).toBe(true);
    const front = (type: string): number => Math.max(...units.filter((u) => u.type === type).map((u) => u.x));
    expect(front('bulle')).toBeGreaterThan(front('haubitze'));
  });

  it('greift gemeinsam an und lässt sich wieder auflösen', () => {
    const w = field();
    const units = group(w);
    // Ohne Sicht ginge das Ziel im Nebel verloren
    w.revealAll = true;
    const foe = spawnUnit(w, 'koloss', 1, 140, 150, { stance: 'ruhe' });
    execute(w, 0, { type: 'formation', units: ids(units), on: true });
    run(w, 3);
    execute(w, 0, { type: 'attack', units: ids(units), target: foe.id });
    run(w, 45);
    expect(foe.hp <= 0 || foe.dead).toBe(true);
    execute(w, 0, { type: 'formation', units: ids(units), on: false });
    expect(units.every((u) => !u.formation)).toBe(true);
  });
});

describe('Sammler', () => {
  it('zwängen sich an parkenden Panzern vorbei, die eine Gasse zustellen', () => {
    const w = field();
    const truck = spawnUnit(w, 'sammler', 0, 90, 150, { order: 'idle', stayPut: true });
    // Ein dichter Riegel quer über den Weg
    for (let i = 0; i < 12; i++) spawnUnit(w, 'koloss', 0, 108, 118 + i * 5.2, { stance: 'ruhe', heading: 0 });
    execute(w, 0, { type: 'move', units: [truck.id], x: 126, z: 150 });
    run(w, 26);
    expect(truck.x).toBeGreaterThan(116);
    expect(SQUEEZE.units).toBeLessThan(2);
  });
});

describe('Reparatur in der Basis', () => {
  it('Panzer fahren zur Fabrik, Soldaten gehen zur Kaserne, beide werden heil', () => {
    const w = field();
    w.money = [5000, 5000];
    const factory = spawnBuilding(w, 'fabrik', 0, 30, 66, true);
    const barracks = spawnBuilding(w, 'kaserne', 0, 40, 66, true);
    spawnBuilding(w, 'kraftwerk', 0, 46, 60, true);
    const tank = spawnUnit(w, 'bulle', 0, 96, 160);
    const soldier = spawnUnit(w, 'schuetze', 0, 98, 164);
    tank.hp = 100;
    soldier.hp = 10;
    expect(execute(w, 0, { type: 'mend', units: ids([tank, soldier]) })).toBe('');
    run(w, 34);
    expect(tank.hp).toBeCloseTo(tank.maxHp, 0);
    expect(soldier.hp).toBeCloseTo(soldier.maxHp, 0);
    expect(Math.hypot(tank.x - factory.x, tank.z - factory.z)).toBeLessThan(18);
    expect(Math.hypot(soldier.x - barracks.x, soldier.z - barracks.z)).toBeLessThan(18);
    expect(execute(w, 0, { type: 'mend', units: ids([tank]) })).toContain('heil');
  });
});
