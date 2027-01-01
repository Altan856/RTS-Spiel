import { describe, expect, it } from 'vitest';
import { execute } from '../src/sim/commands';
import { destroy } from '../src/sim/combat';
import type { Building, Unit, World } from '../src/sim/types';
import type { UnitType } from '../src/data/units';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

const world = (): World => {
  const w = createMatch(1, 3, [], [null, null], ['usa', 'russland'], { map: 'duenen' });
  w.units = [];
  w.revealAll = true;
  return w;
};

describe('Flugabwehr im Verband', () => {
  for (const type of ['stachel', 'kuppel'] as UnitType[])
    for (const formation of [true, false])
      it(`${type} ${formation ? 'in Formation' : 'ohne Formation'} bleibt hinter den kämpfenden Panzern und rückt danach nach`, () => {
        const w = world();
        const at = { x: 150, z: 300 };
        const tanks = [0, 1, 2, 3].map((i) => spawnUnit(w, 'bulle', 0, at.x, at.z + i * 6));
        const guards = [0, 1].map((i) => spawnUnit(w, type, 0, at.x + 2, at.z + 4 + i * 9));
        const foes = [0, 1, 2].map((i) => spawnUnit(w, 'koloss', 1, at.x + 55, at.z + 2 + i * 8, { heading: -1.57 }));
        for (const f of foes) f.stance = 'halten';
        const all = [...tanks, ...guards].map((u) => u.id);
        if (formation) execute(w, 0, { type: 'formation', units: all, on: true });
        execute(w, 0, { type: 'attackMove', units: all, x: at.x + 110, z: at.z + 8 });
        let fights = 0;
        let ahead = 0;
        for (let t = 0; t < 30; t += 0.5) {
          run(w, 0.5);
          const busy = tanks.filter((u) => !u.dead && u.target);
          if (busy.length < 2) continue;
          fights++;
          for (const g of guards) if (!g.dead && g.x > Math.max(...busy.map((u) => u.x)) - 2) ahead++;
          // Damit der Kampf lange genug dauert
          for (const u of [...tanks, ...foes]) u.hp = Math.max(u.hp, u.maxHp * 0.6);
        }
        expect(fights).toBeGreaterThan(15);
        expect(ahead / (fights * 2)).toBeLessThan(0.12);
        for (const f of foes) destroy(w, f, null);
        run(w, 25);
        for (const g of guards) expect(g.x).toBeGreaterThan(at.x + 85);
      });
});

describe('Waffen gegen Soldaten', () => {
  const loss = (type: UnitType, distance: number): number => {
    const w = world();
    const men = [0, 1, 2, 3].map((i) => spawnUnit(w, 'schuetze', 1, 200, 300 + i * 2));
    const u: Unit = spawnUnit(w, type, 0, 200 - distance, 303, { heading: 1.57 });
    for (const m of men) [m.stance, m.hp, m.maxHp] = ['ruhe', 1e5, 1e5];
    execute(w, 0, { type: 'attack', units: [u.id], target: men[1]!.id });
    run(w, 12);
    return men.reduce((n, m) => n + 1e5 - m.hp, 0) / 12;
  };
  it('der Spähwagen mit MG tötet sie schneller als ein Kampfpanzer, aus der Ferne hilft die Kanone kaum', () => {
    const [scout, tank, far] = [loss('fuchs', 7), loss('bulle', 7), loss('bulle', 12)];
    expect(scout).toBeGreaterThan(tank * 1.8);
    expect(tank).toBeGreaterThan(far * 1.3);
  });
});

describe('Dauerproduktion', () => {
  it('läuft bis zum Abbruch, wartet auf Geld und wechselt zwischen mehreren Truppen', () => {
    const w = world();
    const hq = w.buildings.find((b) => b.team === 0)!;
    for (let i = 0; i < 2; i++) spawnBuilding(w, 'kraftwerk', 0, hq.cellX - 8 + i * 5, hq.cellZ + 9, true);
    const camp = spawnBuilding(w, 'kaserne', 0, hq.cellX + 9, hq.cellZ, true);
    w.money[0] = 1000;
    expect(execute(w, 0, { type: 'repeat', what: 'schuetze', on: true })).toBe('');
    expect(execute(w, 0, { type: 'repeat', what: 'rakete', on: true })).toBe('');
    run(w, 30);
    const made = (t: UnitType): number => w.units.filter((u) => u.type === t).length;
    expect(made('schuetze')).toBeGreaterThanOrEqual(2);
    expect(made('rakete')).toBeGreaterThanOrEqual(2);
    w.money[0] = 0;
    camp.queue = [];
    camp.queueSquad = [];
    const before = w.units.length;
    run(w, 10);
    expect(w.units.length).toBe(before);
    w.money[0] = 5000;
    run(w, 10);
    expect(w.units.length).toBeGreaterThan(before);
    for (const unit of ['schuetze', 'rakete'] as const) expect(execute(w, 0, { type: 'cancelTraining', unit })).toBe('');
    expect(camp.repeat).toEqual([]);
    expect(execute(w, 0, { type: 'repeat', what: 'bulle', on: true })).toContain('Dafür brauchst du');
  });

  it('aus der Warteschlange lässt sich ein einzelner Auftrag oder ein ganzer Trupp abbrechen, das Geld kommt zurück', () => {
    const w = world();
    const hq = w.buildings.find((b) => b.team === 0)!;
    for (let i = 0; i < 2; i++) spawnBuilding(w, 'kraftwerk', 0, hq.cellX - 8 + i * 5, hq.cellZ + 9, true);
    spawnBuilding(w, 'labor', 0, hq.cellX - 12, hq.cellZ, true);
    const [a, b] = [0, 8].map((z) => spawnBuilding(w, 'kaserne', 0, hq.cellX + 9, hq.cellZ + z, true)) as [Building, Building];
    const before = (w.money[0] = 20000);
    for (const at of [a.id, b.id]) execute(w, 0, { type: 'train', unit: 'schuetze', at });
    execute(w, 0, { type: 'trainSquad', squad: 'sturm', at: b.id });
    execute(w, 0, { type: 'train', unit: 'schuetze', at: b.id });
    const squad = b.queueSquad.find((n) => n)!;
    const members = b.queue.length;
    expect(execute(w, 0, { type: 'cancelTraining', unit: 'schuetze', at: b.id })).toBe('');
    // Der einzelne hinten fällt weg, der Trupp bleibt vollständig
    expect(b.queue).toHaveLength(members - 1);
    expect(a.queue).toHaveLength(1);
    expect(execute(w, 0, { type: 'cancelTraining', unit: b.queue[1]!, at: b.id, squad })).toBe('');
    expect(b.queue).toEqual(['schuetze']);
    for (const at of [a.id, b.id]) execute(w, 0, { type: 'cancelTraining', unit: 'schuetze', at });
    expect(w.money[0]).toBe(before);
    expect(execute(w, 0, { type: 'cancelTraining', unit: 'schuetze' })).not.toBe('');
  });
});
