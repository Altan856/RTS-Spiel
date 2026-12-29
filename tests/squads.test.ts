import { describe, expect, it } from 'vitest';
import { SQUADS } from '../src/data/squads';
import { TOWN } from '../src/data/map';

import { CELL } from '../src/map/terrain';
import { execute, squadCost } from '../src/sim/commands';
import { damageEntity } from '../src/sim/combat';
import { loadWorld, saveWorld } from '../src/sim/save';
import type { Unit, World } from '../src/sim/types';
import { createAi, createMatch, spawnBuilding, spawnUnit, unitCap } from '../src/sim/world';
import { run } from './helpers';

const match = (map: World['map'] = 'duenen'): World => {
  const w = createMatch(1, 3, [], ['panzer', 'panzer'], ['usa', 'china'], { map });
  w.units.length = 0;
  w.money.fill(20000);
  return w;
};
const ids = (list: Unit[]): number[] => list.map((u) => u.id);

describe('Trupps', () => {
  it('ein Auftrag bildet alle aus, sie gehören zusammen und kosten so viel wie einzeln', () => {
    const w = match();
    const hq = w.buildings.find((b) => b.team === 0)!;
    spawnBuilding(w, 'kraftwerk', 0, hq.cellX + 9, hq.cellZ, true);
    expect(execute(w, 0, { type: 'trainSquad', squad: 'sturm' })).toContain('Kaserne');
    spawnBuilding(w, 'kaserne', 0, hq.cellX + 9, hq.cellZ + 7, true);
    const before = w.money[0]!;
    const cost = squadCost(w, 0, 'sturm');
    const ready: number[] = [];
    const emit = w.emit;
    w.emit = (e) => { if (e.type === 'squadReady') ready.push(e.squad); emit(e); };
    expect(execute(w, 0, { type: 'trainSquad', squad: 'sturm' })).toBe('');
    expect(before - w.money[0]!).toBeCloseTo(cost, 0);
    run(w, 45);
    const squad = w.units.filter((u) => u.team === 0 && u.squad === ready[0]);
    expect(squad.map((u) => u.type).sort()).toEqual([...SQUADS.sturm.units].sort());
    expect(squad.every((u) => u.formation)).toBe(true);
    const loaded = loadWorld(JSON.parse(JSON.stringify(saveWorld(w))))!;
    expect(loaded.units.filter((u) => u.squad === ready[0])).toHaveLength(SQUADS.sturm.units.length);
  });

  it('der Spezialtrupp braucht das Techzentrum, ohne Platz gibt es keinen halben Trupp', () => {
    const w = match();
    const hq = w.buildings.find((b) => b.team === 0)!;
    spawnBuilding(w, 'kaserne', 0, hq.cellX + 9, hq.cellZ, true);
    expect(execute(w, 0, { type: 'trainSquad', squad: 'spezial' })).not.toBe('');
    // Nur der Computer hat ein Truppenlimit
    expect(unitCap(w, 0)).toBe(Infinity);
    w.ai[0] = createAi(1);
    for (let i = 0; i < unitCap(w, 0) - 5; i++) spawnUnit(w, 'schuetze', 0, 60 + (i % 10) * 2, 100 + Math.floor(i / 10) * 2);
    const money = w.money[0];
    expect(execute(w, 0, { type: 'trainSquad', squad: 'sturm' })).toContain('Truppenlimit');
    expect(w.money[0]).toBe(money);
  });

  it('nahe am Commander nehmen Soldaten weniger Schaden, weit weg nicht', () => {
    const w = match();
    const chief = spawnUnit(w, 'offizier', 0, 80, 140);
    const near = spawnUnit(w, 'schuetze', 0, 84, 140);
    const far = spawnUnit(w, 'schuetze', 0, 120, 140);
    const foe = spawnUnit(w, 'schuetze', 1, 200, 60);
    run(w, 0.2);
    for (const u of [near, far]) damageEntity(w, u, 20, 'mg', foe);
    expect(near.maxHp - near.hp).toBeCloseTo((far.maxHp - far.hp) * chief.def.leads!.armour, 3);
  });
});

describe('Transporthubschrauber', () => {
  it('landet zum Einsteigen, hebt ab und seilt alle nacheinander ab', () => {
    const w = match();
    const heli = spawnUnit(w, 'lastenheli', 0, 100, 150);
    const men = Array.from({ length: 8 }, (_, i) => spawnUnit(w, 'schuetze', 0, 90 + i * 1.5, 160));
    expect(execute(w, 0, { type: 'garrison', units: ids(men), house: heli.id })).toBe('');
    let lowest = 1;
    for (let t = 0; t < 36; t++) {
      run(w, 0.5);
      lowest = Math.min(lowest, heli.hover);
      // Solange er in der Luft ist, steigt niemand ein
      if (lowest > 0.1) expect(heli.occupants).toHaveLength(0);
    }
    expect(lowest).toBeLessThan(0.1);
    expect(heli.occupants).toHaveLength(8);
    expect(heli.hover).toBe(1);
    execute(w, 0, { type: 'evacuate', house: heli.id });
    run(w, 2);
    expect(w.units.some((u) => u.onRope && u.fall > 0)).toBe(true);
    run(w, 8);
    const down = w.units.filter((u) => u.type === 'schuetze');
    expect(down).toHaveLength(8);
    expect(down.every((u) => u.fall <= 0)).toBe(true);
    expect(Math.max(...down.map((u) => Math.hypot(u.x - heli.x, u.z - heli.z)))).toBeGreaterThan(3);
  });
});

describe('Marschordnung', () => {
  it('im Karree stehen Panzer außen und die Artillerie in der Mitte', () => {
    const w = match();
    const units = (['bulle', 'schuetze', 'bulle', 'haubitze', 'bulle', 'schuetze', 'bulle', 'schuetze', 'bulle', 'schuetze', 'bulle', 'bulle', 'bulle'] as const).map((t, i) => spawnUnit(w, t, 0, 60 + (i % 4) * 5, 84 + Math.floor(i / 4) * 5));
    execute(w, 0, { type: 'formation', units: ids(units), on: true, shape: 'karree' });
    execute(w, 0, { type: 'move', units: ids(units), x: 70, z: 116 });
    run(w, 40);
    const [mx, mz] = [units.reduce((n, u) => n + u.x, 0) / units.length, units.reduce((n, u) => n + u.z, 0) / units.length];
    const away = (type: string): number => {
      const list = units.filter((u) => u.type === type);
      return list.reduce((n, u) => n + Math.hypot(u.x - mx, u.z - mz), 0) / list.length;
    };
    expect(away('haubitze')).toBeLessThan(away('bulle') * 0.7);
    expect(away('schuetze')).toBeLessThan(away('bulle'));
  });

  const crowd = (w: World, x: number, z: number): Unit[] =>
    (['haubitze', 'schuetze', 'bulle', 'schuetze', 'rakete', 'bulle', 'schuetze', 'schuetze', 'bulle', 'sanitaeter'] as const).map((t, i) => spawnUnit(w, t, 0, x + (i % 4) * 4, z + Math.floor(i / 4) * 5));

  it('im freien Gelände Panzer vorn, Soldaten dahinter über die Breite verteilt, Artillerie hinten', () => {
    const w = match();
    const units = crowd(w, 92, 148);
    execute(w, 0, { type: 'formation', units: ids(units), on: true });
    execute(w, 0, { type: 'move', units: ids(units), x: 205, z: 150 });
    run(w, 14);
    const x = (type: string): number[] => units.filter((u) => u.type === type).map((u) => u.x);
    expect(Math.min(...x('bulle'))).toBeGreaterThan(Math.max(...x('schuetze')));
    expect(Math.min(...x('schuetze'))).toBeGreaterThan(Math.max(...x('haubitze')));
    const z = units.filter((u) => u.type === 'schuetze').map((u) => u.z).sort((a, b) => a - b);
    expect(z.at(-1)! - z[0]!).toBeGreaterThan(5);
  });

  it('über eine Brücke geht es in einer Kolonne, und alle kommen an', () => {
    const w = match('zweistrom');
    const units = crowd(w, 166, 301);
    execute(w, 0, { type: 'formation', units: ids(units), on: true });
    execute(w, 0, { type: 'move', units: ids(units), x: 318, z: 175 });
    let narrow = Infinity;
    for (let t = 0; t < 100; t++) {
      run(w, 1);
      for (const u of units) if (u.march) narrow = Math.min(narrow, u.march.group.width);
    }
    // Schmaler als die Brücke breit ist
    expect(narrow).toBeLessThan(TOWN.country * CELL);
    for (const u of units) expect(Math.hypot(u.x - 318, u.z - 175), u.type).toBeLessThan(24);
  });
});
