import { readFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { MODE_TYPES, MODES } from '../src/data/match';
import { MAP_TYPES, MAPS } from '../src/data/map';
import { homesFor } from '../src/map/homes';
import { BRIDGE_CELLS, CELLS, GRID, landConnected, ROAD_CELLS, ROCK_CELLS, STREETS, useMap } from '../src/map/terrain';
import { execute } from '../src/sim/commands';
import { isBlocked } from '../src/sim/pathing';
import { loadWorld, saveWorld } from '../src/sim/save';
import { step } from '../src/sim/step';
import type { Team, World } from '../src/sim/types';
import { createMatch, isSeen, spawnUnit, unitCap } from '../src/sim/world';
import { findProblems, run } from './helpers';

type Home = readonly [number, number];
afterAll(() => useMap('rotfels'));

const COUNTRIES = ['usa', 'china', 'tuerkei', 'russland', 'europa', 'japan'] as const;
const match = (mode: keyof typeof MODES, map: World['map'], ai: Team[] = [], money = 10000): World => {
  const { sides } = MODES[mode];
  return createMatch(1, 7, ai, sides.map((_, i) => (['panzer', 'luft', 'artillerie'] as const)[i % 3]!), sides.map((_, i) => COUNTRIES[i]!), { map, sides, money });
};

describe('Teams', () => {
  it('Verbündete starten auf derselben Hälfte und sehen dasselbe', () => {
    const w = match('zwei', 'grossstadt');
    expect(w.teams).toEqual([0, 1, 2, 3]);
    const near = (a: Team, b: Team): number => Math.hypot(w.homes[a][0] - w.homes[b][0], w.homes[a][1] - w.homes[b][1]);
    expect(near(0, 2)).toBeLessThan(near(0, 1));
    expect(near(0, 2)).toBeLessThan(near(0, 3));
    run(w, 1);
    expect(w.units.filter((u) => u.team === 2).every((u) => isSeen(w, u))).toBe(true);
    expect(w.units.filter((u) => u.team === 1).some((u) => isSeen(w, u))).toBe(false);
  });

  it('Verbündete schießen nicht aufeinander und lassen sich nicht angreifen, Gegner schon', () => {
    const w = match('zwei', 'grossstadt');
    w.units.length = 0;
    const mine = spawnUnit(w, 'bulle', 0, 40, 200);
    const friend = spawnUnit(w, 'bulle', 2, 46, 200);
    run(w, 6);
    expect(mine.hp).toBe(mine.maxHp);
    expect(friend.hp).toBe(friend.maxHp);
    expect(execute(w, 0, { type: 'attack', units: [mine.id], target: friend.id })).not.toBe('');
    const foe = spawnUnit(w, 'bulle', 1, 48, 204);
    run(w, 6);
    expect(foe.hp).toBeLessThan(foe.maxHp);
  });

  it('gewonnen ist erst, wenn das ganze gegnerische Bündnis gefallen ist', () => {
    const w = match('zwei', 'grossstadt');
    const raze = (team: Team): void => {
      w.buildings = w.buildings.filter((b) => b.team !== team);
    };
    raze(1);
    step(w);
    expect(w.result).toBe(0);
    raze(0);
    step(w);
    expect(w.result, 'der Verbündete kämpft weiter').toBe(0);
    raze(3);
    step(w);
    expect(w.result).toBe(1);
  });

  it.each([['zwei', 'zweistrom'], ['drei', 'dreistaedte'], ['alle', 'grossstadt']] as const)('%s auf %s: alle Computer bauen eine Basis und Truppen', (mode, map) => {
    const w = match(mode, map, MODES[mode].sides.map((_, i) => i as Team));
    run(w, 150);
    for (const team of w.teams) {
      expect(w.buildings.filter((b) => b.team === team && b.done).length, `Seite ${team}`).toBeGreaterThan(4);
      expect(w.units.filter((u) => u.team === team).length, `Seite ${team}`).toBeLessThanOrEqual(unitCap(w, team) + 12);
    }
    expect(findProblems(w)).toEqual([]);
  }, 60_000);

  it('ein Spielstand mit vier Seiten kommt vollständig zurück', () => {
    const w = match('zwei', 'zweistrom', [1, 2, 3]);
    run(w, 20);
    const loaded = loadWorld(JSON.parse(JSON.stringify(saveWorld(w))))!;
    expect(loaded.sides).toEqual(w.sides);
    expect(loaded.homes).toEqual(w.homes);
    expect(loaded.units.length).toBe(w.units.length);
    expect(loaded.money.length).toBe(4);
  });
});

describe('Karten', () => {
  it('jede Karte hat ihr eigenes Vorschaubild', () => {
    const pictures = MAP_TYPES.map((m) => readFileSync(new URL(`../src/assets/vorschau/karte-${m}.webp`, import.meta.url)).toString('base64'));
    expect(new Set(pictures).size).toBe(MAP_TYPES.length);
  });

  it.each(MAP_TYPES)('%s: Startplätze frei und verbunden, Straßen befahrbar', (map) => {
    useMap(map);
    const { homes, islands } = MAPS[map];
    for (const [x, z] of homes) expect(ROCK_CELLS[z * GRID + x]).toBe(0);
    if (!islands) expect(landConnected).toBe(true);
    for (let i = 0; i < CELLS; i++) if (ROAD_CELLS[i] && !BRIDGE_CELLS[i]) expect(ROCK_CELLS[i], `Zelle ${i % GRID}/${Math.floor(i / GRID)}`).toBe(0);
    // Kein Haus steht auf der Straße, jede Kreuzung ist frei
    const w = createMatch(1, 3, [], ['panzer', 'panzer'], ['usa', 'china'], { map });
    for (const j of STREETS.junctions) expect(isBlocked(w, Math.floor(j.z) * GRID + Math.floor(j.x))).toBe(false);
  });

  it('jede Spielart hat eine passende Karte, und niemand teilt sich einen Startplatz', () => {
    for (const mode of MODE_TYPES) {
      const { sides } = MODES[mode];
      const maps = MAP_TYPES.filter((m) => MAPS[m].homes.length >= sides.length);
      expect(maps.length, mode).toBeGreaterThan(0);
      for (const m of maps) expect(new Set(homesFor(m, sides).map(String)).size).toBe(sides.length);
    }
  });
});

describe('Startplätze', () => {
  it('der gewählte Platz gilt, Verbündete stehen näher als Gegner, niemand doppelt', () => {
    for (const map of MAP_TYPES) {
      const { homes } = MAPS[map];
      for (let pick = 0; pick < homes.length; pick++) {
        const duel = homesFor(map, [0, 1], null, [pick]);
        expect(duel[0]).toBe(homes[pick]);
        expect(duel[1]).not.toBe(homes[pick]);
        if (homes.length < 4) continue;
        const [me, foe, friend, foe2] = homesFor(map, [0, 1, 0, 1], null, [pick]) as [Home, Home, Home, Home];
        expect(new Set([me, foe, friend, foe2]).size).toBe(4);
        const d = (a: Home, b: Home): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
        expect(d(me, friend), `${map} ${pick}`).toBeLessThanOrEqual(Math.max(d(me, foe), d(me, foe2)));
      }
    }
  });
});
