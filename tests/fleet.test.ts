import { afterAll, describe, expect, it } from 'vitest';
import { angleBetween } from './helpers';
import { hasUnit } from '../src/data/generals';
import { cellX, cellZ, SEA_CELLS, SEA_ROOM, useMap, WORLD } from '../src/map/terrain';
import { execute } from '../src/sim/commands';
import type { Team, Unit, World } from '../src/sim/types';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

afterAll(() => useMap('rotfels'));

const sea = (): World => {
  const w = createMatch(1, 3, [], ['panzer', 'panzer'], ['grf', 'russland'], { map: 'inseln' });
  w.sandbox = w.revealAll = true;
  w.units = [];
  return w;
};

describe('Seeschlacht', () => {
  it('zwei Flotten reihen sich zu Kolonnen auf und fahren mit gleichem Kurs', () => {
    const w = sea();
    const c = WORLD / 2;
    const fleet = (team: Team, side: number): Unit[] => (['zerstoerer', 'kreuzer', 'schlachtschiff', 'zerstoerer', 'kreuzer'] as const).map((t, i) => {
      const u = spawnUnit(w, t, team, c + side * 70 + (i % 2) * 14, c - 60 + i * 30, { heading: (-side * Math.PI) / 2 });
      u.hp = u.maxHp = 1e6;
      return u;
    });
    const [a, b] = [fleet(0, -1), fleet(1, 1)];
    execute(w, 0, { type: 'attackMove', units: a.map((u) => u.id), x: c + 60, z: c });
    execute(w, 1, { type: 'attackMove', units: b.map((u) => u.id), x: c - 60, z: c });
    // Hintereinander auf einem Kurs statt im Haufen, bei beiden Flotten
    const inColumn = (own: Unit[]): boolean => {
      if (!own.every((u) => u.line)) return false;
      const course = own[0]!.line!.heading;
      const [sin, cos] = [Math.sin(course), Math.cos(course)];
      const along = own.map((u) => u.x * sin + u.z * cos);
      const across = own.map((u) => u.x * cos - u.z * sin);
      return own.filter((u) => angleBetween(u.heading, course) < 0.6).length >= 4 && Math.max(...along) - Math.min(...along) > (Math.max(...across) - Math.min(...across)) * 2;
    };
    const seen = [0, 0];
    for (let i = 0; i < 40; i++) {
      run(w, 1);
      [a, b].forEach((own, k) => inColumn(own) && seen[k]!++);
    }
    for (const n of seen) expect(n).toBeGreaterThan(6);
    let shots = 0;
    w.emit = (e) => void (e.type === 'shot' && shots++);
    run(w, 25);
    expect(shots).toBeGreaterThan(40);
  });

  it('wer die See beherrscht, beschießt den Hafen des Gegners', () => {
    const w = createMatch(1, 11, [1], ['panzer', 'panzer'], ['usa', 'russland'], { map: 'ozean', money: 15000 });
    const hq = w.buildings.find((b) => b.team === 0)!;
    let best = 0;
    for (let i = 0; i < SEA_CELLS.length; i++) if (SEA_CELLS[i] && SEA_ROOM[i]! === 4 && Math.hypot(cellX(i) - hq.x, cellZ(i) - hq.z) < Math.hypot(cellX(best) - hq.x, cellZ(best) - hq.z)) best = i;
    const port = spawnBuilding(w, 'werft', 0, cellX(best) / 2 - 2.5, cellZ(best) / 2 - 2.5, true);
    for (const b of [hq, port]) b.hp = b.maxHp = 1e6;
    let hits = 0;
    w.emit = (e) => void (e.type === 'shot' && e.shooter.team === 1 && e.shooter.kind === 'unit' && e.shooter.def.armor === 'ship' && e.target === port && hits++);
    for (let i = 0; i < 600 && hits < 5; i++) run(w, 1);
    expect(hits).toBeGreaterThanOrEqual(5);
  });
});

describe('Unbemannte Waffen', () => {
  it('Sprengboote und Kamikaze-Drohnen gibt es nur für GRF, Russland und die Arabische Union', () => {
    for (const type of ['sprengboot', 'kamikaze'] as const) {
      for (const c of ['grf', 'russland', 'arabien'] as const) expect(hasUnit('panzer', type, c)).toBe(true);
      for (const c of ['usa', 'china', 'europa', 'japan'] as const) expect(hasUnit('panzer', type, c)).toBe(false);
    }
  });

  it('das Sprengboot fährt ins Schiff und geht hoch, abgeschossen wirkt es kaum', () => {
    const w = sea();
    const c = WORLD / 2;
    const ship = spawnUnit(w, 'zerstoerer', 1, c, c + 40, { stance: 'ruhe' });
    ship.mounts.length = 0;
    ship.def = { ...ship.def, mounts: undefined };
    const boat = spawnUnit(w, 'sprengboot', 0, c, c);
    execute(w, 0, { type: 'attack', units: [boat.id], target: ship.id });
    run(w, 8);
    expect(w.units).not.toContain(boat);
    expect(ship.hp).toBeLessThan(ship.maxHp * 0.72);
  });

  it('die Kamikaze-Drohne stürzt sich aus der Höhe auf ihr Ziel', () => {
    const w = createMatch(1, 3, [], ['panzer', 'panzer'], ['russland', 'usa'], { map: 'duenen' });
    w.sandbox = w.revealAll = true;
    w.units = [];
    const tank = spawnUnit(w, 'bulle', 1, WORLD / 2, WORLD / 2 + 90, { stance: 'ruhe' });
    const drone = spawnUnit(w, 'kamikaze', 0, WORLD / 2, WORLD / 2 + 50);
    execute(w, 0, { type: 'attack', units: [drone.id], target: tank.id });
    let [high, low] = [0, 99];
    for (let i = 0; i < 60 && !drone.dead; i++) {
      run(w, 0.1);
      [high, low] = [Math.max(high, drone.y), Math.min(low, drone.y)];
    }
    expect(drone.dead).toBe(true);
    expect(high).toBeGreaterThan(6);
    expect(low).toBeLessThan(4);
    expect(tank.hp).toBeLessThan(tank.maxHp * 0.6);
  });
});
