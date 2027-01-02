import { describe, expect, it } from 'vitest';
import { TRENCH, SMOKE } from '../src/data/fieldcraft';
import { execute } from '../src/sim/commands';
import { dugIn, smokeBetween } from '../src/sim/fieldcraft';
import { loadWorld, saveWorld } from '../src/sim/save';
import type { Unit, World } from '../src/sim/types';
import { createMatch, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

const field = (): World => {
  const w = createMatch(1, 3, [], [null, null], ['usa', 'russland'], { map: 'duenen' });
  w.units = [];
  w.revealAll = true;
  return w;
};
const ids = (list: Unit[]): number[] => list.map((u) => u.id);
const line = (w: World, type: 'schuetze' | 'bulle', team: 0 | 1, x: number, count: number, gap = 2.4): Unit[] => Array.from({ length: count }, (_, i) => spawnUnit(w, type, team, x, 300 + i * gap));

describe('Schützengraben', () => {
  const fight = (dug: boolean, behind = false): number => {
    const w = field();
    const men = line(w, 'schuetze', 0, 200, 8);
    for (const u of men) u.stance = 'ruhe';
    // Der Graben zeigt zum gesichteten Gegner. Für den Angriff von hinten wird er danach umgedreht
    const foes = line(w, 'schuetze', 1, 212, 8);
    for (const u of foes) u.stance = 'ruhe';
    if (dug) {
      expect(execute(w, 0, { type: 'dig', units: ids(men), on: true })).toBe('');
      run(w, TRENCH.seconds + 0.2);
      expect(men.every((u) => dugIn(w, u))).toBe(true);
      if (behind) for (const u of men) u.dug!.heading += Math.PI;
    }
    const before = men.reduce((n, u) => n + u.hp, 0);
    for (const u of foes) execute(w, 1, { type: 'attack', units: [u.id], target: men[foes.indexOf(u)]!.id });
    run(w, 3);
    return before - men.reduce((n, u) => n + Math.max(0, u.hp), 0);
  };

  it('schützt von vorn deutlich, von hinten kaum', () => {
    const [open, front, back] = [fight(false), fight(true), fight(true, true)];
    expect(front).toBeLessThan(open * 0.6);
    expect(back).toBeGreaterThan(front * 1.4);
  });

  it('wer gräbt, bleibt stehen, schießt von dort, und ein Marschbefehl holt ihn heraus', () => {
    const w = field();
    const [a] = line(w, 'schuetze', 0, 200, 1);
    execute(w, 0, { type: 'dig', units: [a!.id], on: true });
    run(w, TRENCH.seconds + 0.2);
    const foe = spawnUnit(w, 'schuetze', 1, 208, 300, { stance: 'ruhe' });
    run(w, 2);
    expect(foe.hp).toBeLessThan(foe.maxHp);
    expect(a!.x).toBeCloseTo(200);
    foe.dead = true;
    execute(w, 0, { type: 'move', units: [a!.id], x: 180, z: 300 });
    run(w, TRENCH.leave * 0.6);
    expect(a!.x).toBeCloseTo(200);
    run(w, 4);
    expect(a!.dug).toBeUndefined();
    expect(a!.x).toBeLessThan(195);
  });

  it('eine Grabenlinie versperrt eigenen Panzern nicht den Weg, und niemand wird weggeschoben', () => {
    const w = field();
    const men = line(w, 'schuetze', 0, 200, 20, 1.2);
    execute(w, 0, { type: 'dig', units: ids(men), on: true });
    run(w, 1);
    const tank = spawnUnit(w, 'bulle', 0, 190, 311, { heading: Math.PI / 2 });
    execute(w, 0, { type: 'move', units: [tank.id], x: 212, z: 311 });
    run(w, 7);
    expect(tank.x).toBeGreaterThan(208);
    for (const u of men) expect(u.x).toBeCloseTo(200);
  });

  it('nur Soldaten graben, und der Spielstand merkt sich die Gräben', () => {
    const w = field();
    const [man] = line(w, 'schuetze', 0, 200, 1);
    const tank = spawnUnit(w, 'bulle', 0, 190, 300);
    expect(execute(w, 0, { type: 'dig', units: [tank.id], on: true })).not.toBe('');
    execute(w, 0, { type: 'dig', units: [man!.id], on: true });
    run(w, TRENCH.seconds + 1);
    const again = loadWorld(JSON.parse(JSON.stringify(saveWorld(w))))!;
    const copy = again.units.find((u) => u.type === 'schuetze')!;
    expect(dugIn(again, copy)).toBe(true);
  });
});

describe('Nebelgranaten', () => {
  it('der Gegner verliert das Ziel, danach kann er wieder schießen', () => {
    const shots = (smoke: boolean): number => {
      const w = field();
      const tank = spawnUnit(w, 'bulle', 0, 200, 300, { stance: 'ruhe' });
      tank.turret = tank.heading = Math.PI / 2;
      const foes = line(w, 'bulle', 1, 213, 3, 4);
      if (smoke) expect(execute(w, 0, { type: 'smoke', units: [tank.id] })).toBe('');
      tank.hp = tank.maxHp = 9999;
      run(w, 1);
      const before = tank.hp;
      run(w, 5);
      if (smoke) {
        expect(smokeBetween(w, foes[0]!, tank)).toBe(true);
        // Zweimal hintereinander geht nicht
        expect(execute(w, 0, { type: 'smoke', units: [tank.id] })).not.toBe('');
        const quiet = tank.hp;
        run(w, SMOKE.seconds);
        expect(w.smokes.length).toBe(0);
        expect(tank.hp).toBeLessThan(quiet);
        return before - quiet;
      }
      return before - tank.hp;
    };
    expect(shots(false)).toBeGreaterThan(50);
    expect(shots(true)).toBe(0);
  });

  it('eine Gruppe wirft nicht alles auf denselben Fleck', () => {
    const w = field();
    const tanks = [0, 1, 2, 3, 4, 5].map((i) => spawnUnit(w, 'bulle', 0, 200, 300 + i * 4));
    for (const t of tanks) t.turret = Math.PI / 2;
    execute(w, 0, { type: 'smoke', units: ids(tanks) });
    expect(w.smokes.length).toBeGreaterThan(1);
    expect(w.smokes.length).toBeLessThan(6);
    // Die übrigen haben ihre Ladung noch
    run(w, 1.5);
    expect(execute(w, 0, { type: 'smoke', units: ids(tanks) })).toBe('');
  });
});
