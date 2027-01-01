import { afterAll, describe, expect, it } from 'vitest';
import { TOWN_HOLD } from '../src/data/city';
import { MAP_TYPES, MAPS, SEA_LEVEL } from '../src/data/map';
import { BRIDGE_CELLS, CELL, cellAt, deckAt, GRID, heightAt, ROCK_CELLS, SEA_CELLS, SPANS, STREETS, useMap } from '../src/map/terrain';
import { spanPoint } from '../src/map/roads';
import { execute } from '../src/sim/commands';
import { loadWorld, saveWorld } from '../src/sim/save';
import type { GameEvent } from '../src/sim/types';
import { createMatch, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

afterAll(() => useMap('rotfels'));

describe('Städte erobern', () => {
  const match = () => {
    const w = createMatch(1, 3, [], ['panzer', 'panzer'], ['usa', 'china'], { map: 'duenen' });
    w.units = [];
    return { w, town: w.towns[0]! };
  };

  it('wer die Mitte hält, bekommt jede Minute ein Fahrzeug und Vorräte', () => {
    const { w, town } = match();
    const seen: GameEvent['type'][] = [];
    w.emit = (e) => void seen.push(e.type);
    for (let i = 0; i < 3; i++) spawnUnit(w, 'schuetze', 0, town.x + i, town.z);
    run(w, TOWN_HOLD.seconds + 3);
    expect(town.team).toBe(0);
    expect(seen).toContain('townTaken');
    const money = w.money[0];
    run(w, TOWN_HOLD.first + TOWN_HOLD.every + 2);
    const gifts = w.units.filter((u) => u.gift);
    expect(gifts.map((u) => u.type)).toEqual(TOWN_HOLD.gifts.slice(0, 2));
    expect(w.money[0]).toBeGreaterThanOrEqual(money + TOWN_HOLD.money * 2);
    // Der Besitz überlebt das Speichern
    expect(loadWorld(JSON.parse(JSON.stringify(saveWorld(w))))!.towns).toEqual(JSON.parse(JSON.stringify(w.towns)));
  });

  it('umkämpft wechselt sie nicht, danach gehört sie dem Sieger', () => {
    const { w, town } = match();
    w.truce = 1e9;
    const mine = spawnUnit(w, 'bulle', 0, town.x + 2, town.z);
    const foe = spawnUnit(w, 'bulle', 1, town.x - 4, town.z);
    for (const u of [mine, foe]) [u.hp, u.maxHp, u.stance] = [1e6, 1e6, 'ruhe'];
    run(w, 20);
    expect(town.team).toBeNull();
    w.units = [foe];
    run(w, TOWN_HOLD.seconds + 3);
    expect(town.team).toBe(1);
  });
});

describe('Hohe Brücken', () => {
  const bridged = MAP_TYPES.filter((m) => {
    useMap(m);
    return SPANS.length > 0;
  });

  it('gibt es auf mindestens fünf Karten, und unter jeder ist die Fahrrinne frei', () => {
    expect(bridged.length).toBeGreaterThanOrEqual(5);
    for (const m of bridged) {
      useMap(m);
      for (const b of SPANS) {
        const mid = spanPoint(b, (b.wet[0] + b.wet[1]) / 2);
        // Quer zur Straße: vor, unter und hinter der Brücke Wasser für Schiffe
        for (let o = -b.half - 6; o <= b.half + 6; o++) {
          const cell = Math.floor(mid.z - mid.dx * o) * GRID + Math.floor(mid.x + mid.dz * o);
          expect(SEA_CELLS[cell], `${m} ${o}`).toBe(1);
        }
        // Oben Platz für Masten, an beiden Enden ebenerdig
        expect(deckAt(mid.x * CELL, mid.z * CELL) - SEA_LEVEL).toBeGreaterThan(7);
        for (const s of [b.all[0] + 0.5, b.all[1] - 0.5]) {
          const p = spanPoint(b, s);
          expect(heightAt(p.x * CELL, p.z * CELL)).toBeLessThan(1.2);
        }
        // Keine Kreuzung auf der Auffahrt
        for (const j of STREETS.junctions) for (let s = b.all[0] + 1; s < b.all[1] - 1; s += 1) {
          const p = spanPoint(b, s);
          expect(Math.hypot(p.x - j.x, p.z - j.z), `${m}: Kreuzung ${j.x.toFixed(0)}/${j.z.toFixed(0)}`).toBeGreaterThan(b.half);
        }
      }
    }
  });

  it('oben fährt der Panzer, unten zur selben Zeit das Schiff', () => {
    const w = createMatch(1, 3, [], ['panzer', 'panzer'], ['usa', 'china'], { map: 'zweistrom' });
    w.units = [];
    const b = SPANS[0]!;
    const [from, to, mid] = [spanPoint(b, b.all[0] - 3), spanPoint(b, b.all[1] + 3), spanPoint(b, (b.wet[0] + b.wet[1]) / 2)];
    const tank = spawnUnit(w, 'bulle', 0, from.x * CELL, from.z * CELL);
    const side = (o: number): [number, number] => [(mid.x + mid.dz * o) * CELL, (mid.z - mid.dx * o) * CELL];
    const ship = spawnUnit(w, 'schlachtschiff', 0, ...side(-28), { heading: Math.atan2(mid.dz, -mid.dx) });
    execute(w, 0, { type: 'move', units: [tank.id], x: to.x * CELL, z: to.z * CELL });
    const [gx, gz] = side(28);
    execute(w, 0, { type: 'move', units: [ship.id], x: gx, z: gz });
    let [top, under] = [0, 0];
    for (let i = 0; i < 45; i++) {
      run(w, 1);
      if (BRIDGE_CELLS[cellAt(tank.x, tank.z)]) top = Math.max(top, tank.y);
      if (BRIDGE_CELLS[cellAt(ship.x, ship.z)]) under++;
      expect(ship.y).toBeCloseTo(SEA_LEVEL);
    }
    expect(top).toBeGreaterThan(8);
    expect(under).toBeGreaterThan(0);
    expect(Math.hypot(tank.x - to.x * CELL, tank.z - to.z * CELL)).toBeLessThan(6);
    expect(Math.hypot(ship.x - gx, ship.z - gz)).toBeLessThan(26);
  });
});

it('Karten: eine Mischung aus Land, Brücken und Wasser, alle größer als früher, Startplätze gespiegelt', () => {
  const kinds = MAP_TYPES.map((m) => (MAPS[m].naval ? 'beides' : MAPS[m].islands ? 'wasser' : 'land'));
  for (const kind of ['land', 'beides', 'wasser']) expect(kinds.filter((k) => k === kind).length).toBeGreaterThanOrEqual(4);
  for (const m of MAP_TYPES) {
    const { homes, grid } = MAPS[m];
    expect(grid).toBeGreaterThanOrEqual(230);
    for (let i = 0; i < homes.length; i += 2) expect([homes[i]![0] + homes[i + 1]![0], homes[i]![1] + homes[i + 1]![1]], m).toEqual([grid, grid]);
    useMap(m);
    for (const [x, z] of homes) expect(ROCK_CELLS[z * GRID + x]).toBe(0);
  }
});
