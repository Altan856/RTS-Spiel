import { afterEach, describe, expect, it } from 'vitest';
import { launch } from '../src/ai/tactics';
import { AI, type TacticType } from '../src/data/ai';
import type { UnitType } from '../src/data/units';
import type { AttackGroup, Unit, World } from '../src/sim/types';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

const { plans } = AI.tactics;
const normal = structuredClone(plans);
afterEach(() => void Object.assign(plans, structuredClone(normal)));

/** Computer (Seite 1) mit festem Angriffsplan gegen eine Basis mit Fabrik und Turm. */
function attack(plan: TacticType, army: Partial<Record<UnitType, number>>): { w: World; troops: Unit[]; groups: AttackGroup[] } {
  for (const p of Object.keys(plans) as TacticType[]) plans[p].weight = p === plan ? 1 : 0;
  const w = createMatch(1, 7, [1], ['panzer', 'panzer'], ['usa', 'russland'], { map: 'duenen' });
  w.units = [];
  const [home, base] = [0, 1].map((t) => w.buildings.find((b) => b.team === t)!) as [World['buildings'][0], World['buildings'][0]];
  spawnBuilding(w, 'fabrik', 0, home.cellX + 9, home.cellZ - 3, true);
  spawnBuilding(w, 'turm', 0, home.cellX + 9, home.cellZ + 7, true);
  spawnBuilding(w, 'raffinerie', 0, home.cellX - 10, home.cellZ + 9, true);
  const [dx, dz] = [home.x - base.x, home.z - base.z];
  const troops = Object.entries(army).flatMap(([type, n], row) => Array.from({ length: n }, (_, i) => spawnUnit(w, type as UnitType, 1, base.x + dx * 0.25 + i * 4, base.z + dz * 0.25 + row * 5)));
  const ai = w.ai[1]!;
  ai.nextWave = ai.nextRaid = ai.nextAirstrike = 9999;
  launch(w, 1, ai, base, w.buildings.filter((b) => b.team === 0), troops);
  return { w, troops, groups: ai.groups };
}
const inGroup = (w: World, g: AttackGroup): Unit[] => w.units.filter((u) => g.units.includes(u.id));

describe('Angriffspläne des Computers', () => {
  it('Zange: zwei gleich große Gruppen aus verschiedenen Richtungen auf dasselbe Ziel, sie schlagen zusammen los', () => {
    const { w, groups } = attack('zange', { bulle: 6, schuetze: 6 });
    const [a, b] = groups as [AttackGroup, AttackGroup];
    expect(groups.map((g) => g.role)).toEqual(['haupt', 'zange']);
    expect(Math.abs(a.units.length - b.units.length)).toBeLessThanOrEqual(2);
    expect(a.target).toBe(b.target);
    const t = w.buildings.find((o) => o.id === a.target)!;
    const angle = Math.atan2(a.x - t.x, a.z - t.z) - Math.atan2(b.x - t.x, b.z - t.z);
    expect(Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)))).toBeGreaterThan(1.5);
    const starts: Partial<Record<string, number>> = {};
    for (let i = 0; i < 150; i++) {
      run(w, 1);
      for (const g of w.ai[1]!.groups) if (g.stage === 'angriff') starts[g.role] ??= g.since;
    }
    expect(Math.abs(starts.haupt! - starts.zange!)).toBeLessThan(AI.tactics.waitForOther);
  });

  it('Ablenkung: Der Köder greift woanders an, die Hauptmacht erst danach', () => {
    const { w, groups } = attack('ablenkung', { bulle: 7, fuchs: 4 });
    const [bait, main] = groups as [AttackGroup, AttackGroup];
    expect([bait.role, main.role]).toEqual(['koeder', 'haupt']);
    expect(bait.units).toHaveLength(AI.tactics.bait.size);
    expect(inGroup(w, bait).every((u) => u.type === 'fuchs')).toBe(true);
    expect(bait.target).not.toBe(main.target);
    let [first, second] = [0, 0];
    for (let i = 0; i < 150 && !second; i++) {
      run(w, 1);
      if (bait.stage === 'angriff') first ||= bait.since;
      if (main.stage === 'angriff') second ||= main.since;
    }
    expect(first).toBeGreaterThan(0);
    expect(second).toBeGreaterThan(first);
  });

  it('Belagerung: Geschütze beschießen erst den Turm, die anderen sichern sie', () => {
    const { w, groups } = attack('belagerung', { bulle: 4, haubitze: 3 });
    const [g] = groups as [AttackGroup];
    for (let i = 0; i < 120 && g.stage === 'anmarsch'; i++) run(w, 1);
    expect(g.stage).toBe('belagerung');
    run(w, 6);
    const units = inGroup(w, g);
    expect(units.filter((u) => u.type === 'haubitze').every((u) => u.target?.kind === 'building')).toBe(true);
    expect(units.filter((u) => u.type === 'bulle').some((u) => u.guard)).toBe(true);
  });

  it('Schwarm: Hubschrauber bilden eine eigene Gruppe, der Rest greift am Boden an', () => {
    const { groups, troops } = attack('schwarm', { bulle: 5, falke: 4 });
    expect(groups.map((g) => g.role)).toEqual(['schwarm', 'haupt']);
    expect(groups[0]!.units).toEqual(troops.filter((u) => u.type === 'falke').map((u) => u.id));
  });
});
