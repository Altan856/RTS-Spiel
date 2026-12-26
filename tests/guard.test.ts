import { describe, expect, it } from 'vitest';
import { FLIGHT } from '../src/data/airfield';
import { COUNTRIES } from '../src/data/countries';
import { hasUnit, unitFor } from '../src/data/generals';
import { GUARD } from '../src/data/rules';
import { execute } from '../src/sim/commands';
import { loadWorld, saveWorld } from '../src/sim/save';
import type { Unit, World } from '../src/sim/types';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

function match(): World {
  const w = createMatch(1, 3, [], ['luft', 'luft']);
  w.units.length = 0;
  w.money = [90000, 90000];
  w.revealAll = true;
  return w;
}
/** Flughafen mit fertigen Jets am Stellplatz. */
function withJets(w: World, types: ('sperber' | 'habicht')[]): Unit[] {
  const hq = w.buildings.find((b) => b.team === 0)!;
  spawnBuilding(w, 'kraftwerk', 0, hq.cellX + 7, hq.cellZ + 4, true);
  spawnBuilding(w, 'labor', 0, hq.cellX - 7, hq.cellZ + 4, true);
  spawnBuilding(w, 'flugfeld', 0, hq.cellX + 7, hq.cellZ - 9, true);
  for (const unit of types) expect(execute(w, 0, { type: 'train', unit })).toBe('');
  run(w, 16 * types.length);
  const jets = w.units.filter((u) => u.flight);
  expect(jets).toHaveLength(types.length);
  return jets;
}
const ids = (list: Unit[]): number[] => list.map((u) => u.id);

describe('Bereich sichern', () => {
  it('bekämpft Gegner im Kreis, jagt aber niemandem hinterher und kehrt zurück', () => {
    const w = match();
    const [x, z] = [80, 172];
    const men = Array.from({ length: 4 }, (_, i) => spawnUnit(w, 'bulle', 0, x - 12 + i * 5, z + 9));
    expect(execute(w, 0, { type: 'guard', units: ids(men), x, z })).toBe('');
    run(w, 8);
    const posts = men.map((u) => [u.homeX, u.homeZ]);
    const near = spawnUnit(w, 'fuchs', 1, x + 12, z);
    const far = spawnUnit(w, 'sammler', 1, x + GUARD.radius + 30, z);
    run(w, 6);
    expect(near.dead).toBe(true);
    expect(far.hp).toBe(far.maxHp);
    run(w, 6);
    men.forEach((u, i) => {
      expect(u.order).toBe('guard');
      expect(Math.hypot(u.x - posts[i]![0]!, u.z - posts[i]![1]!)).toBeLessThan(3);
    });
    execute(w, 0, { type: 'stop', units: ids(men) });
    expect(men.every((u) => u.guard === null)).toBe(true);
  });

  it('Jets greifen dort an, laden am Flughafen nach und kommen von selbst zurück', () => {
    const w = match();
    const [jet] = withJets(w, ['sperber']);
    const [x, z] = [120, 150];
    execute(w, 0, { type: 'guard', units: [jet!.id], x, z });
    run(w, 16);
    expect(jet!.flight!.phase).toBe('fly');
    expect(Math.hypot(jet!.x - x, jet!.z - z)).toBeLessThan(GUARD.jetRadius * 1.6);
    const foe = spawnUnit(w, 'sammler', 1, x + 4, z);
    foe.hp = foe.maxHp = 5000;
    const phases = new Set<string>();
    let sorties = 0;
    let before = jet!.flight!.ammo;
    for (let t = 0; t < 100; t++) {
      run(w, 1);
      phases.add(jet!.flight!.phase);
      if (jet!.flight!.ammo > before && jet!.flight!.ammo === jet!.def.jet!.ammo) sorties++;
      before = jet!.flight!.ammo;
    }
    expect(phases.has('parked')).toBe(true);
    expect(sorties).toBeGreaterThanOrEqual(1);
    expect(jet!.order).toBe('guard');
    expect(foe.hp).toBeLessThan(foe.maxHp - 74 * 1.2 * 5);
  });

  it('bleibt im Spielstand erhalten', () => {
    const w = match();
    const tank = spawnUnit(w, 'bulle', 0, 80, 172);
    execute(w, 0, { type: 'guard', units: [tank.id], x: 84, z: 170 });
    const loaded = loadWorld(JSON.parse(JSON.stringify(saveWorld(w))))!;
    expect(loaded.units[0]!.order).toBe('guard');
    expect(loaded.units[0]!.guard).toEqual({ x: 84, z: 170, r: GUARD.radius });
  });
});

describe('Mitdenken', () => {
  it('drei Bomber werfen auf ein schwaches Ziel nicht alle ihre Bomben ab', () => {
    const w = match();
    const jets = withJets(w, ['habicht', 'habicht', 'habicht']);
    const weak = spawnUnit(w, 'fuchs', 1, 150, 140);
    const next = spawnUnit(w, 'sammler', 1, 163, 140);
    next.hp = next.maxHp = 1200;
    execute(w, 0, { type: 'attack', units: ids(jets), target: weak.id });
    let used = 0;
    for (let t = 0; t < 40 && !weak.dead; t++) run(w, 1);
    expect(weak.dead).toBe(true);
    used = jets.reduce((n, u) => n + u.def.jet!.ammo - u.flight!.ammo, 0);
    expect(used).toBeLessThanOrEqual(2);
    // Mit der übrigen Munition geht es auf das Ziel daneben.
    run(w, 12);
    expect(next.hp).toBeLessThan(next.maxHp);
  });

  it('gemeinsam losgeschickte Jets fliegen in Formation an', () => {
    const w = match();
    const jets = withJets(w, ['sperber', 'sperber', 'sperber']);
    const foe = spawnUnit(w, 'koloss', 1, 190, 60);
    execute(w, 0, { type: 'attack', units: ids(jets), target: foe.id });
    let closest = Infinity;
    for (let t = 0; t < 45 * 5; t++) {
      run(w, 0.2);
      if (!jets.every((u) => u.flight!.phase === 'fly' && u.flight!.ammo === u.def.jet!.ammo)) continue;
      const left = Math.min(...jets.map((u) => Math.hypot(u.x - foe.x, u.z - foe.z)));
      if (left < FLIGHT.breakFormation + 4 || left > 80) continue;
      closest = Math.min(closest, Math.max(...jets.flatMap((a) => jets.map((b) => Math.hypot(a.x - b.x, a.z - b.z)))));
    }
    expect(closest).toBeLessThan(17);
  });
});

it('Länder haben eigene Werte und die USA ihre Kampfdrohne', () => {
  expect(hasUnit('panzer', 'drohne', 'usa')).toBe(true);
  expect(hasUnit('panzer', 'drohne', 'syndikat')).toBe(false);
  expect(unitFor('panzer', 'bulle', 'usa').sight).toBeGreaterThan(unitFor('panzer', 'bulle').sight);
  expect(COUNTRIES.usa.generals.luft).not.toBe(COUNTRIES.syndikat.generals.luft);
});
