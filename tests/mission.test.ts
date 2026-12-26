import { afterAll, describe, expect, it } from 'vitest';
import { DEFAULT_COLORS } from '../src/data/match';
import { CAMPAIGNS, CHALLENGE } from '../src/data/missions';
import { useMap } from '../src/map/terrain';
import { destroy } from '../src/sim/combat';
import { createMission, missionOf } from '../src/sim/mission';
import { isBlocked } from '../src/sim/pathing';
import { footprint } from '../src/sim/pathing';
import { loadWorld, saveWorld } from '../src/sim/save';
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
    run(w, 50);
    expect(w.result).toBe(0);
    expect(w.units.filter((u) => u.def.armor === 'vehicle' && isBlocked(w, Math.floor(u.z / 2) * 108 + Math.floor(u.x / 2))).length).toBeLessThan(2);
    const loaded = loadWorld(JSON.parse(JSON.stringify(saveWorld(w))))!;
    expect(loaded.mission).toEqual(w.mission);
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
