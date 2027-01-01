import { describe, expect, it } from 'vitest';
import { CAPTIVES } from '../src/data/captives';
import { CELL } from '../src/map/terrain';
import { addCaptive } from '../src/sim/captives';
import { destroy } from '../src/sim/combat';
import { saveWorld, loadWorld } from '../src/sim/save';
import { step } from '../src/sim/step';
import type { World } from '../src/sim/types';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';

const run = (w: World, seconds: number): void => {
  for (let i = 0; i < seconds * 30; i++) step(w);
};
const setup = (jail = true) => {
  const w = createMatch(0, 3, [], ['panzer', 'panzer'], ['tuerkei', 'usa'], { map: 'duenen' });
  const hq = w.buildings[0]!;
  const [cx, cz] = [Math.floor(hq.x / CELL), Math.floor(hq.z / CELL)];
  const prison = jail ? spawnBuilding(w, 'gefaengnis', 0, cx + 14, cz, true) : null;
  return { w, prison, at: [hq.x + 62, hq.z + 14] as const };
};

describe('Gefangene', () => {
  it('ein Soldat nimmt einen Piloten fest, er läuft ins Gefängnis und bringt Geld', () => {
    const { w, prison, at } = setup();
    addCaptive(w, 'pilot', 1, at[0], at[1], 0);
    // Steht frei in der Nähe und geht von selbst hin
    spawnUnit(w, 'schuetze', 0, at[0] + 9, at[1]);
    const what: string[] = [];
    w.emit = (e) => {
      if (e.type === 'captive') what.push(e.what);
    };
    run(w, 7);
    expect(w.captives[0]!.jail).toBe(prison!.id);
    const before = w.earned[0];
    run(w, 40);
    expect(what).toEqual(['wartet', 'verhaftet', 'eingeliefert']);
    expect(prison!.inmates).toEqual([{ kind: 'pilot', team: 1 }]);
    expect(w.earned[0] - before).toBeGreaterThan(CAPTIVES.reward.pilot);
    expect(w.captives.length).toBe(0);
  });

  it('eigene Leute retten ihn, ohne Gefängnis bleibt er stehen und verschwindet irgendwann', () => {
    const { w, at } = setup(false);
    addCaptive(w, 'pilot', 0, at[0], at[1], 0);
    addCaptive(w, 'verwundet', 1, at[0] + 40, at[1], 0);
    spawnUnit(w, 'schuetze', 0, at[0] + 1, at[1]);
    const before = w.money[0];
    run(w, 2);
    expect(w.captives.length).toBe(1);
    expect(w.money[0]).toBeGreaterThanOrEqual(before + CAPTIVES.rescued.pilot);
    run(w, CAPTIVES.lieFor + 1);
    expect(w.captives.length).toBe(0);
  });

  it('fällt das Gefängnis, brechen sie aus', () => {
    const { w, prison } = setup();
    prison!.inmates = [{ kind: 'pilot', team: 1 }, { kind: 'verwundet', team: 1 }];
    const before = w.units.filter((u) => u.team === 1).length;
    destroy(w, prison!, null);
    expect(w.units.filter((u) => u.team === 1).length).toBe(before + 2);
  });

  it('ein abgeschossener Jet setzt den Piloten ab, und der Spielstand merkt sich Gefangene', () => {
    const { w, at } = setup();
    for (let i = 0; i < 4; i++) {
      const jet = spawnUnit(w, 'sperber', 1, at[0], at[1] + i * 8, { heading: 0.5 });
      jet.y = 12;
      jet.speed = 20;
      destroy(w, jet, null);
    }
    expect(w.captives.length).toBe(3);
    expect(w.captives.every((c) => c.kind === 'pilot' && c.lands > w.time + 3)).toBe(true);
    expect(loadWorld(JSON.parse(JSON.stringify(saveWorld(w))))!.captives.length).toBe(3);
  });

  it('aus manchem Panzer kommt noch jemand heraus, rennt weg und lässt sich dann festnehmen', () => {
    const { w, at } = setup();
    let out = 0;
    for (let i = 0; i < 12; i++) destroy(w, spawnUnit(w, 'bulle', 1, at[0] + (i % 4) * 7, at[1] + Math.floor(i / 4) * 7), null);
    out = w.captives.length;
    expect(out).toBeGreaterThan(0);
    expect(out).toBeLessThan(12);
    expect(w.captives.every((c) => c.kind === 'besatzung' && c.flee)).toBe(true);
    run(w, 5);
    expect(w.captives.every((c) => !c.flee)).toBe(true);
  });

  it('ein Kamerad zieht den Verletzten erst weg vom Gegner und hilft ihm dann auf', () => {
    const { w, at } = setup(false);
    addCaptive(w, 'verwundet', 0, at[0], at[1], 0);
    const mate = spawnUnit(w, 'schuetze', 0, at[0] + 1, at[1], { stance: 'ruhe' });
    const foe = spawnUnit(w, 'schuetze', 1, at[0] + 34, at[1], { stance: 'ruhe' });
    const count = w.units.length;
    run(w, 2.5);
    expect(w.captives[0]!.puller).toBe(mate.id);
    run(w, 3);
    expect(w.captives.length).toBe(0);
    expect(w.units.length).toBe(count + 1);
    expect(Math.hypot(mate.x - foe.x, mate.z - foe.z)).toBeGreaterThan(34);
  });
});
