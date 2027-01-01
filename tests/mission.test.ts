import { afterAll, describe, expect, it } from 'vitest';
import { DEFAULT_COLORS } from '../src/data/match';
import { CAMPAIGNS, CHALLENGE } from '../src/data/missions';
import { hasBuildingType, hasUnit } from '../src/data/generals';
import { MAPS } from '../src/data/map';
import { UNITS } from '../src/data/units';
import { CELL, cellAt, CELLS, cellX, cellZ, GRID, hasSea, SEA_CELLS, useMap } from '../src/map/terrain';
import { destroy } from '../src/sim/combat';
import { createMission, missionOf, zoneOf } from '../src/sim/mission';
import { fieldToCell, footprint, freeCellNear, isBlocked, whole } from '../src/sim/pathing';
import { loadWorld, saveWorld } from '../src/sim/save';
import { spawnUnit } from '../src/sim/world';
import { newLadder } from '../src/app/progress';
import { run } from './helpers';

afterAll(() => useMap('rotfels'));
const all = CAMPAIGNS.flatMap((c, i) => c.missions.map((m, k) => [`${c.title}: ${m.title}`, i, k] as const));

describe('Kampagne', () => {
  it.each(all)('%s: lässt sich starten, läuft an und steht auf freiem Grund', (_, campaign, index) => {
    const w = createMission(campaign, index, [...DEFAULT_COLORS], 1);
    // Kein vorbereitetes Gebäude überdeckt ein anderes
    const cells = w.buildings.flatMap((b) => footprint(b));
    expect(new Set(cells).size).toBe(cells.length);
    // Bei 22 Missionen reichen 20 Sekunden je Mission, sonst dauern die Tests zu lange
    run(w, 20);
    expect(w.result).toBe(0);
    expect(w.units.filter((u) => u.def.armor === 'vehicle' && isBlocked(w, cellAt(u.x, u.z))).length).toBeLessThan(2);
    const loaded = loadWorld(JSON.parse(JSON.stringify(saveWorld(w))))!;
    expect(loaded.mission).toEqual(w.mission);
  });

  it.each(all)('%s: jedes Ziel ist mit diesem Land und General erreichbar', (_, campaign, index) => {
    const w = createMission(campaign, index, [...DEFAULT_COLORS], 1);
    const def = missionOf(w.mission!);
    for (const g of def.goals) {
      if (g.type === 'ausbilden') expect(hasUnit(w.generals[0], g.unit, w.countries[0]), g.unit).toBe(true);
      if (g.type === 'bauen') expect(hasBuildingType(g.building, w.countries[0]), g.building).toBe(true);
      if (g.type === 'bauen' && g.building === 'werft') expect(hasSea, 'Meer').toBe(true);
      if (g.type === 'zerstoeren' || g.type === 'einnehmen') expect(def.start?.some((s) => s.team === 1 && s.building === g.building) || g.building === 'werft', g.building).toBe(true);
      if (g.type === 'versenken') expect((def.events ?? []).flatMap((e) => (e.units?.team === 1 ? e.units.list : [])).filter((t) => UNITS[t].armor === 'ship').length).toBeGreaterThanOrEqual(g.count);
      if (g.type !== 'erreichen') continue;
      const [x, z] = zoneOf(w, g);
      let free = 0;
      for (let c = 0; c < CELLS; c++) if (!isBlocked(w, c) && Math.hypot(cellX(c) - x, cellZ(c) - z) < g.radius * CELL) free++;
      expect(free, 'Platz im Zielgebiet').toBeGreaterThan(60);
      if (!MAPS[def.map].islands) expect(whole(w, fieldToCell(w, freeCellNear(w, cellAt(x, z))))[freeCellNear(w, cellAt(w.homes[0][0] * CELL, w.homes[0][1] * CELL))], 'Weg dorthin').toBeLessThan(65535);
    }
    // Schiffe aus Ereignissen landen wirklich im Wasser
    w.time = 9999;
    if (!def.deadline) run(w, 1.2);
    for (const u of w.units) if (u.def.armor === 'ship') expect(SEA_CELLS[cellAt(u.x, u.z)], u.type).toBe(1);
  });

  it('Schiffe zählen, Zielgebiete zählen, und die Frist läuft ab', () => {
    const sea = CAMPAIGNS.findIndex((c) => c.title === 'Falkenauge');
    const w = createMission(sea, 1, [...DEFAULT_COLORS], 1);
    const own = w.units.find((u) => u.team === 0)!;
    for (let i = 0; i < 5; i++) destroy(w, spawnUnit(w, 'patrouille', 1, 100, 100), own);
    expect(w.mission!.sunk).toBe(5);
    const north = CAMPAIGNS.findIndex((c) => c.title === 'Nordlicht');
    const late = createMission(north, 3, [...DEFAULT_COLORS], 1);
    late.time = missionOf(late.mission!).deadline!.seconds + 1;
    run(late, 1.2);
    expect(late.result).toBe(-1);
    const pass = createMission(north, 0, [...DEFAULT_COLORS], 1);
    for (const u of pass.units.filter((q) => q.team === 0).slice(0, 5)) [u.x, u.z] = [(GRID * CELL) / 2 + (u.id % 3) * 2, (GRID * CELL) / 2];
    run(pass, 1.1);
    expect(pass.mission!.done[0]).toBe(true);
  });

  it('gewonnen wird erst, wenn alle Ziele erfüllt sind', () => {
    const w = createMission(1, 0, [...DEFAULT_COLORS], 1);
    const def = missionOf(w.mission!);
    expect(def.goals.map((g) => g.type)).toEqual(['halten', 'vernichten']);
    for (const b of w.buildings) if (b.team === 1) destroy(w, b, null);
    w.units = w.units.filter((u) => u.team === 0);
    run(w, 3);
    expect(w.mission!.done).toEqual([false, true]);
    expect(w.result).toBe(0);
    w.time = 181;
    run(w, 2);
    expect(w.result).toBe(1);
  });
});

it('die Herausforderung bringt neun verschiedene Gegner und nie das eigene Land', () => {
  const l = newLadder('china', 'luft');
  expect(l.foes).toHaveLength(CHALLENGE.steps.length);
  expect(new Set(l.foes.map((f) => f.country + f.general)).size).toBe(9);
  expect(l.foes.some((f) => f.country === 'china')).toBe(false);
});
