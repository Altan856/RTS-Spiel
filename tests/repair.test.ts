import { describe, expect, it } from 'vitest';
import { RULES } from '../src/data/rules';
import { CELL } from '../src/map/terrain';
import { damageEntity } from '../src/sim/combat';
import { execute } from '../src/sim/commands';
import { loadWorld, saveWorld } from '../src/sim/save';
import type { Building, Unit, World } from '../src/sim/types';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

const arena = (): World => createMatch(1, 5, [], ['panzer', 'panzer'], ['usa', 'china'], { map: 'duenen', money: 9000 });
const near = (w: World, type: Building['type'], dx: number, dz: number): Building => {
  const hq = w.buildings.find((b) => b.team === 0 && b.type === 'hq')!;
  return spawnBuilding(w, type, 0, hq.cellX + dx, hq.cellZ + dz, true);
};

describe('Reparatur', () => {
  it('ein einzelner Schütze kommt gegen eine laufende Reparatur immer voran', () => {
    const w = arena();
    const b = w.buildings.find((o) => o.team === 0)!;
    b.hp = b.maxHp * 0.8;
    execute(w, 0, { type: 'repair', buildings: [b.id], on: true });
    expect(b.repairing).toBe(true);
    const foe = spawnUnit(w, 'schuetze', 1, b.x + (b.def.size * CELL) / 2 + 4, b.z);
    // Die Startsoldaten sollen ihn nicht vorher ausschalten
    w.units = [foe];
    execute(w, 1, { type: 'attack', units: [foe.id], target: b.id });
    const before = b.hp;
    run(w, 8);
    const middle = b.hp;
    run(w, 8);
    expect(middle).toBeLessThan(before);
    expect(b.hp).toBeLessThan(middle);
  });

  it('fängt unter Beschuss nur den festgelegten Teil ab und kostet Geld', () => {
    const w = arena();
    const b = w.buildings.find((o) => o.team === 0)!;
    const source = spawnUnit(w, 'bulle', 1, b.x + 30, b.z);
    const hit = (): number => {
      const before = b.hp;
      damageEntity(w, b, 100, 'cannon', source);
      return before - b.hp;
    };
    const plain = hit();
    b.repairing = true;
    const money = w.money[0];
    expect(hit() / plain).toBeCloseTo(1 - RULES.repairUnderFire, 5);
    expect(w.money[0]).toBeLessThan(money);
    w.money[0] = 0;
    expect(hit()).toBeCloseTo(plain, 5);
  });

  it('läuft weiter, sobald es ruhig ist', () => {
    const w = arena();
    const b = w.buildings.find((o) => o.team === 0)!;
    b.hp = b.maxHp * 0.9;
    b.struckAt = w.time;
    execute(w, 0, { type: 'repair', buildings: [b.id], on: true });
    const before = b.hp;
    run(w, RULES.repairCalm - 1);
    expect(b.hp).toBe(before);
    run(w, 4);
    expect(b.hp).toBeGreaterThan(before);
  });
});

describe('Sammelpunkt im Gebäude', () => {
  const ready = (): { w: World; barracks: Building; bunker: Building } => {
    const w = arena();
    return { w, barracks: near(w, 'kaserne', 9, 0), bunker: near(w, 'bunker', 9, 9) };
  };
  const inside = (b: Building): number => b.occupants.length;

  it('neue Soldaten gehen in den Bunker, bis er voll ist, der Rest wartet davor', () => {
    const { w, barracks, bunker } = ready();
    execute(w, 0, { type: 'rally', buildings: [barracks.id], x: bunker.x, z: bunker.z, into: bunker.id });
    expect(barracks.rallyInto).toBe(bunker.id);
    const room = bunker.def.shelter!;
    const before = new Set<Unit>(w.units);
    for (let i = 0; i < room + 2; i++) barracks.queue.push('schuetze'), barracks.queueSquad.push(0);
    run(w, (room + 2) * 9 + 25);
    expect(inside(bunker)).toBe(room);
    expect(w.units.filter((u) => !before.has(u) && u.team === 0 && u.type === 'schuetze').length).toBe(2);
  });

  it('übersteht das Speichern, und ein Punkt im Gelände hebt ihn auf', () => {
    const { w, barracks, bunker } = ready();
    execute(w, 0, { type: 'rally', buildings: [barracks.id], x: bunker.x, z: bunker.z, into: bunker.id });
    const again = loadWorld(JSON.parse(JSON.stringify(saveWorld(w))))!;
    const target = again.buildings.find((b) => b.id === again.buildings.find((o) => o.type === 'kaserne')!.rallyInto);
    expect(target?.type).toBe('bunker');
    execute(w, 0, { type: 'rally', buildings: [barracks.id], x: 60, z: 60 });
    expect(barracks.rallyInto).toBeNull();
  });

  it('Panzer passen nicht in den Bunker', () => {
    const { w, bunker } = ready();
    const factory = near(w, 'fabrik', -10, 0);
    execute(w, 0, { type: 'rally', buildings: [factory.id], x: bunker.x, z: bunker.z, into: bunker.id });
    expect(factory.rallyInto).toBeNull();
    expect(factory.rally).not.toBeNull();
  });
});
