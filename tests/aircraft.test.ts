import { describe, expect, it } from 'vitest';
import { AIRFIELD } from '../src/data/airfield';
import { DAMAGE_STAGES, FACING, FLARES } from '../src/data/rules';
import { isAircraft, UNIT_TYPES, UNITS } from '../src/data/units';
import { EFFECT, targetsOf } from '../src/data/weapons';
import { CELL, WORLD } from '../src/map/terrain';
import { damageEntity, effectOn } from '../src/sim/combat';
import { execute } from '../src/sim/commands';
import { loadWorld, saveWorld } from '../src/sim/save';
import type { Building, Team, World } from '../src/sim/types';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

const match = (): World => {
  const w = createMatch(1, 3, [], ['luft', 'luft']);
  w.money.fill(50000);
  w.revealAll = true;
  return w;
};
/** Fertiger Flughafen mit Strom. */
function field(w: World, team: Team): Building {
  const hq = w.buildings.find((b) => b.team === team && b.type === 'hq')!;
  const s = team ? -1 : 1;
  spawnBuilding(w, 'kraftwerk', team, hq.cellX + 7 * s, hq.cellZ + 4 * s, true);
  return spawnBuilding(w, 'flugfeld', team, hq.cellX + 12 * s, hq.cellZ - 9 * s, true);
}

describe('Luft und Boden', () => {
  it('sind getrennt: Kanonen, MGs, Artillerie und Wachtürme treffen keine Flugzeuge', () => {
    const w = match();
    const falke = spawnUnit(w, 'falke', 1, 60, 60);
    for (const kind of ['mg', 'cannon', 'tower', 'artillery', 'salvo', 'missile', 'bomb'] as const) expect(effectOn(kind, falke), kind).toBe(0);
    for (const kind of ['rocket', 'gatling', 'sam'] as const) expect(effectOn(kind, falke), kind).toBeGreaterThan(0);
    expect(targetsOf('sam')).toBe('nur Luft');
    expect(targetsOf('cannon')).toBe('nur Boden');
    expect(targetsOf('rocket')).toBe('Boden und Luft');
  });

  it('entstehen in getrennten Gebäuden', () => {
    for (const t of UNIT_TYPES) if (!UNITS[t].crew) expect(UNITS[t].builtAt === 'flugfeld', t).toBe(isAircraft(t));
  });

  it('Flugabwehr schießt auf Hubschrauber, der Wachturm nicht', () => {
    const w = match();
    field(w, 0);
    const [x, z] = [70, 100];
    const sam = spawnBuilding(w, 'luftabwehr', 0, x / CELL, z / CELL, true);
    const tower = spawnBuilding(w, 'turm', 0, x / CELL + 5, z / CELL, true);
    const falke = spawnUnit(w, 'falke', 1, x + 6, z - 10);
    run(w, 1);
    expect(sam.target).toBe(falke);
    expect(tower.target).toBeNull();
    // Täuschkörper retten ihn eine Weile, aber nicht auf Dauer.
    run(w, 25);
    expect(falke.dead).toBe(true);
    expect(EFFECT.sam.vehicle).toBe(0);
  });
});

describe('Täuschkörper', () => {
  it('lenken die meisten Raketen ab, sind aber begrenzt', () => {
    const w = match();
    const events: string[] = [];
    w.emit = (e) => e.type === 'flare' && events.push(e.dodge ? 'manöver' : 'täuschkörper');
    const falke = spawnUnit(w, 'falke', 1, 60, 170);
    falke.hp = falke.maxHp = 1e6;
    const troops = Array.from({ length: 5 }, (_, i) => spawnUnit(w, 'rakete', 0, 52 + i * 2, 178));
    for (const t of troops) t.target = falke;
    run(w, 10);
    expect(events.filter((e) => e === 'täuschkörper').length).toBeGreaterThanOrEqual(FLARES.count);
    expect(events.filter((e) => e === 'täuschkörper').length).toBeLessThanOrEqual(FLARES.count + 1);
    expect(falke.flares).toBeLessThan(FLARES.count);
    expect(falke.hp).toBeLessThan(falke.maxHp);
  });
});

describe('Kampfjets', () => {
  it.each([0, 1] as Team[])('Seite %i: starten, greifen an, kehren zurück und laden nach', (team) => {
    const w = match();
    const b = field(w, team);
    for (let i = 0; i < AIRFIELD.slots.length; i++) expect(execute(w, team, { type: 'train', unit: 'sperber' })).toBe('');
    expect(execute(w, team, { type: 'train', unit: 'sperber' })).toContain('Kein freier Stellplatz');
    run(w, 95);
    const jets = w.units.filter((u) => u.flight);
    expect(jets).toHaveLength(AIRFIELD.slots.length);
    expect(new Set(jets.map((u) => u.flight!.slot)).size).toBe(AIRFIELD.slots.length);
    const target = spawnUnit(w, 'koloss', team ? 0 : 1, b.x + (WORLD / 2 - b.x) * 0.6, b.z + (WORLD / 2 - b.z) * 0.6, { stance: 'ruhe' });
    execute(w, team, { type: 'attack', units: [jets[0]!.id], target: target.id });
    run(w, 22);
    expect(target.hp).toBeLessThan(target.maxHp);
    // Ein Auftrag gilt, bis das Ziel zerstört ist. Danach geht es heim.
    damageEntity(w, target, 1e6, 'bomb', { kind: 'power', team });
    run(w, 45);
    const f = jets[0]!.flight!;
    expect(f.phase).toBe('parked');
    expect(f.ammo).toBe(jets[0]!.def.jet!.ammo);
    expect(f.base).toBe(b.id);
  });

  it('bleiben beim Speichern und Laden ihrem Flughafen zugeordnet', () => {
    const w = match();
    field(w, 0);
    execute(w, 0, { type: 'train', unit: 'sperber' });
    run(w, 20);
    const loaded = loadWorld(JSON.parse(JSON.stringify(saveWorld(w))))!;
    const jet = loaded.units.find((u) => u.flight)!;
    expect(loaded.buildings.find((b) => b.id === jet.flight!.base)?.type).toBe('flugfeld');
    run(loaded, 5);
    expect(jet.flight!.phase).toBe('parked');
  });

  it('auf dem Platz gehen mit dem Flughafen verloren und sind für Panzer angreifbar', () => {
    const w = match();
    const b = field(w, 0);
    execute(w, 0, { type: 'train', unit: 'sperber' });
    run(w, 20);
    const jet = w.units.find((u) => u.flight)!;
    expect(effectOn('cannon', jet)).toBeGreaterThan(0);
    damageEntity(w, b, 1e6, 'bomb', { kind: 'power', team: 1 });
    expect(jet.dead).toBe(true);
  });
});

it('Fahrzeuge sind vorn stärker gepanzert als hinten', () => {
  const w = match();
  const loss = (dz: number): number => {
    const t = spawnUnit(w, 'bulle', 1, 60, 100, { heading: 0 });
    damageEntity(w, t, 50, 'cannon', spawnUnit(w, 'bulle', 0, 60, 100 + dz));
    return t.maxHp - t.hp;
  };
  expect(loss(8) / loss(-8)).toBeCloseTo(FACING.front / FACING.rear, 5);
});

it('Gebäude melden jede Schadensstufe genau einmal', () => {
  const w = match();
  const stages: number[] = [];
  w.emit = (e) => e.type === 'damaged' && stages.push(e.stage);
  const b = spawnBuilding(w, 'kaserne', 1, 30, 50, true);
  for (let i = 0; i < 9; i++) damageEntity(w, b, b.maxHp * 0.1 / 1.3, 'bomb', { kind: 'power', team: 0 });
  expect(stages).toEqual([1, 2]);
  expect(DAMAGE_STAGES).toHaveLength(2);
});
