import { describe, expect, it } from 'vitest';
import { execute } from '../src/sim/commands';
import { parkedFlight } from '../src/sim/jets';
import type { Unit, World } from '../src/sim/types';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

const field = (): World => {
  const w = createMatch(1, 3, [], [null, null], ['usa', 'russland'], { map: 'duenen' });
  w.units = [];
  w.revealAll = true;
  return w;
};
const bombers = (w: World, count: number): Unit[] => {
  const hq = w.buildings[0]!;
  for (let i = 0; i < 3; i++) spawnBuilding(w, 'kraftwerk', 0, hq.cellX - 10 + i * 5, hq.cellZ + 9, true);
  const base = spawnBuilding(w, 'flugfeld', 0, hq.cellX + 10, hq.cellZ - 13, true);
  return Array.from({ length: count }, (_, i) => {
    const u = spawnUnit(w, 'habicht', 0, 130 + i * 8, 300, { heading: Math.PI / 2 });
    u.flight = parkedFlight(base, i, 12);
    u.flight.phase = 'fly';
    u.flight.alt = u.flight.prevAlt = 23;
    return u;
  });
};
/** 40 Schützen, eng beieinander. */
const crowd = (w: World): Unit[] => Array.from({ length: 40 }, (_, i) => spawnUnit(w, 'schuetze', 1, 200 + (i % 8) * 1.3, 300 + Math.floor(i / 8) * 1.3, { stance: 'ruhe' }));
const fallen = (list: Unit[]): number => list.filter((u) => u.dead).length;

describe('Bombenteppich', () => {
  const raid = (turns: boolean): number => {
    const w = field();
    const men = crowd(w);
    const planes = bombers(w, 1);
    execute(w, 1, { type: 'move', units: men.map((u) => u.id), x: 204, z: 380 });
    execute(w, 0, { type: 'attack', units: planes.map((u) => u.id), target: men[20]!.id });
    for (let i = 0; i < 90 && !w.bombs.some((b) => b.drop); i++) run(w, 0.1);
    expect(w.bombs.some((b) => b.drop)).toBe(true);
    if (turns) execute(w, 1, { type: 'move', units: men.map((u) => u.id), x: 90, z: 300 });
    run(w, 6);
    return fallen(men);
  };

  it('der Pilot hält vor und trifft eine marschierende Gruppe', () => expect(raid(false)).toBeGreaterThan(20));
  it('wer nach dem Abwurf abbiegt, entkommt: Die Bomben verfolgen niemanden', () => expect(raid(true)).toBeLessThan(10));

  it('mehrere Bomber werfen nicht alle auf dieselbe Stelle', () => {
    const w = field();
    const men = crowd(w);
    const planes = bombers(w, 3);
    let hits = 0;
    w.emit = (e) => void (e.type === 'bombHit' && hits++);
    execute(w, 0, { type: 'attack', units: planes.map((u) => u.id), target: men[20]!.id });
    run(w, 9);
    expect(fallen(men)).toBeGreaterThan(25);
    expect(hits).toBeLessThan(30);
  });
});

describe('Besatzung auf der Mauer', () => {
  const siege = (type: 'scharfschuetze' | 'haubitze', count: number): { men: () => number; hp: () => number; start: number; w: World } => {
    const w = field();
    const walls = Array.from({ length: 4 }, (_, i) => spawnBuilding(w, 'mauer', 0, 80, 100 + i * 2, true));
    for (const b of walls) for (let i = 0; i < 2; i++) b.occupants.push({ type: 'schuetze', hp: 100, xp: 0, rank: 0, cooldown: 0 });
    const hp = (): number => walls.reduce((n, b) => n + Math.max(0, b.hp), 0);
    const start = hp();
    const men = Array.from({ length: count }, (_, i) => spawnUnit(w, type, 1, walls[0]!.x + 24, walls[0]!.z - 4 + i * 2));
    execute(w, 1, { type: 'attack', units: men.map((u) => u.id), target: walls[1]!.id });
    return { men: () => walls.reduce((n, b) => n + b.occupants.length, 0), hp, start, w };
  };

  it('Scharfschützen räumen ein Stück nach dem anderen, die Mauer bleibt stehen', () => {
    const s = siege('scharfschuetze', 6);
    run(s.w, 30);
    expect(s.men()).toBeLessThan(4);
    expect(s.hp()).toBeGreaterThan(s.start * 0.85);
  });

  it('Artillerie trifft Soldaten und Mauer', () => {
    const s = siege('haubitze', 4);
    run(s.w, 20);
    expect(s.men()).toBeLessThan(5);
    expect(s.hp()).toBeLessThan(s.start * 0.7);
  });
});
