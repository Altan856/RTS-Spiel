import { beforeEach, describe, expect, it } from 'vitest';
import { BUILDINGS } from '../src/data/buildings';
import { POWERS } from '../src/data/powers';
import { RULES } from '../src/data/rules';
import { UNITS } from '../src/data/units';
import { canPlace } from '../src/sim/buildings';
import { damageEntity } from '../src/sim/combat';
import { execute } from '../src/sim/commands';
import type { GameEvent, Team, World } from '../src/sim/types';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { GRID } from '../src/map/terrain';
import { run } from './helpers';

let w: World;
beforeEach(() => {
  w = createMatch(0, 5, []);
});

const own = (type: string, team: Team = 0) => w.units.find((u) => u.type === type && u.team === team)!;
const base = (team: Team = 0) => w.buildings.find((b) => b.team === team && b.type === 'hq')!;

function firstSite(type: 'kraftwerk' | 'raffinerie'): [number, number] {
  for (let z = 0; z < GRID; z++) for (let x = 0; x < GRID; x++) if (canPlace(w, 0, type, x, z)) return [x, z];
  throw new Error('kein Bauplatz');
}

describe('Bewegen und Angreifen', () => {
  it('schickt eine Einheit um Hindernisse herum ans Ziel', () => {
    const fox = own('fuchs');
    // Ziel hinter dem Felsen östlich der Basis.
    execute(w, 0, { type: 'move', units: [fox.id], x: 70, z: 128 });
    run(w, 30);
    expect(Math.hypot(fox.x - 70, fox.z - 128)).toBeLessThan(4);
    expect(fox.order).toBe('idle');
  });

  it('nimmt keine Befehle für fremde Einheiten an', () => {
    const enemy = own('fuchs', 1);
    const { x, z } = enemy;
    execute(w, 0, { type: 'move', units: [enemy.id], x: 20, z: 100 });
    execute(w, 0, { type: 'sell', buildings: [base(1).id] });
    run(w, 3);
    expect(Math.hypot(enemy.x - x, enemy.z - z)).toBeLessThan(2);
    expect(base(1).dead).toBe(false);
  });

  it('zerstört ein angegriffenes Ziel und zählt den Abschuss', () => {
    const tank = spawnUnit(w, 'bulle', 0, 40, 100);
    const victim = spawnUnit(w, 'fuchs', 1, 52, 100);
    execute(w, 0, { type: 'attack', units: [tank.id], target: victim.id });
    run(w, 25);
    expect(victim.dead).toBe(true);
    expect(w.kills[0]).toBeGreaterThanOrEqual(1);
    expect(tank.xp).toBeGreaterThan(0);
  });

  it('greift Flugzeuge nur mit Waffen an, die sie treffen', () => {
    const tank = spawnUnit(w, 'bulle', 0, 40, 100);
    const rocket = spawnUnit(w, 'rakete', 0, 40, 104);
    const hawk = spawnUnit(w, 'falke', 1, 60, 100);
    execute(w, 0, { type: 'attack', units: [tank.id, rocket.id], target: hawk.id });
    expect(rocket.order).toBe('attack');
    expect(tank.order).toBe('attackMove');
  });
});

describe('Bauen und Ausbilden', () => {
  it('verlangt Geld, Voraussetzungen und einen gültigen Platz', () => {
    expect(execute(w, 0, { type: 'build', building: 'fabrik', cellX: 20, cellZ: 58 })).toContain('Raffinerie');
    expect(execute(w, 0, { type: 'build', building: 'kraftwerk', cellX: 40, cellZ: 10 })).toContain('Hier geht es nicht');
    w.money[0] = 10;
    expect(execute(w, 0, { type: 'build', building: 'kraftwerk', cellX: 20, cellZ: 58 })).toContain('Kupfer');
    expect(w.money[0]).toBe(10);
  });

  it('baut ein Kraftwerk fertig, das dann Energie liefert', () => {
    const [cellX, cellZ] = firstSite('kraftwerk');
    const before = w.power[0].made;
    expect(execute(w, 0, { type: 'build', building: 'kraftwerk', cellX, cellZ })).toBe('');
    expect(w.power[0].made).toBe(before);
    run(w, BUILDINGS.kraftwerk.buildTime + 0.2);
    expect(w.power[0].made).toBe(before + 10);
  });

  it('bringt mit der Raffinerie einen Sammler, der Kupfer liefert', () => {
    spawnBuilding(w, 'kraftwerk', 0, 18, 50, true);
    const [cellX, cellZ] = firstSite('raffinerie');
    execute(w, 0, { type: 'build', building: 'raffinerie', cellX, cellZ });
    run(w, 11);
    expect(own('sammler')).toBeDefined();
    const money = w.money[0];
    run(w, 60);
    expect(w.money[0] - money).toBeGreaterThan(60 * RULES.hqIncome + 250);
  });

  it('bildet Truppen aus, hält das Limit ein und erstattet Abbrüche', () => {
    spawnBuilding(w, 'kraftwerk', 0, 18, 50, true);
    spawnBuilding(w, 'kaserne', 0, 18, 56, true);
    w.money[0] = 100_000;
    for (let i = 0; i < 80; i++) execute(w, 0, { type: 'train', unit: 'schuetze' });
    expect(execute(w, 0, { type: 'train', unit: 'schuetze' })).toContain('Truppenlimit');
    const queued = w.buildings.reduce((n, b) => n + b.queue.length, 0);
    expect(queued + w.units.filter((u) => u.team === 0).length).toBe(RULES.unitCap);
    const money = w.money[0];
    execute(w, 0, { type: 'cancelTraining', unit: 'schuetze' });
    expect(w.money[0]).toBe(money + UNITS.schuetze.cost);
  });

  it('verkauft Gebäude für die Hälfte, aber nie das Hauptquartier', () => {
    const plant = spawnBuilding(w, 'kraftwerk', 0, 18, 50, true);
    const money = w.money[0];
    execute(w, 0, { type: 'sell', buildings: [plant.id, base().id] });
    expect(w.money[0]).toBe(money + 250);
    expect(plant.dead).toBe(true);
    expect(base().dead).toBe(false);
    expect(w.losses[0]).toBe(0);
  });
});

describe('Fähigkeiten', () => {
  it('sind erst nach der Wartezeit bereit', () => {
    expect(execute(w, 0, { type: 'power', power: 'luft', x: 100, z: 40 })).toContain('nicht bereit');
    run(w, POWERS.luft.firstReady + 1);
    expect(execute(w, 0, { type: 'power', power: 'luft', x: 100, z: 40 })).toBe('');
    expect(execute(w, 0, { type: 'power', power: 'luft', x: 100, z: 40 })).toContain('nicht bereit');
  });

  it('Luftschlag beschädigt nur den Gegner am Boden', () => {
    const enemy = spawnUnit(w, 'bulle', 1, 60, 104);
    const friend = spawnUnit(w, 'bulle', 0, 62, 104);
    w.cooldowns[0].luft = 0;
    execute(w, 0, { type: 'stop', units: [friend.id] });
    execute(w, 0, { type: 'power', power: 'luft', x: 60, z: 104 });
    run(w, 3);
    expect(enemy.dead || enemy.hp < enemy.maxHp * 0.7).toBe(true);
    expect(friend.hp).toBeGreaterThan(friend.maxHp * 0.5);
  });

  it('Luftlandung bringt sechs Soldaten', () => {
    const before = w.units.length;
    w.cooldowns[0].drop = 0;
    execute(w, 0, { type: 'power', power: 'drop', x: 40, z: 100 });
    run(w, 5);
    expect(w.units.length).toBe(before + 6);
    expect(w.units.every((u) => u.fall <= 0)).toBe(true);
  });
});

it('meldet den Sieg, wenn alle Gebäude des Gegners zerstört sind', () => {
  const events: GameEvent[] = [];
  w.emit = (e) => events.push(e);
  damageEntity(w, base(1), 1e6, 'bomb', base(0));
  run(w, 0.1);
  expect(w.result).toBe(1);
  expect(events.some((e) => e.type === 'killed')).toBe(true);
});
