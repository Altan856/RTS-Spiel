import { describe, expect, it } from 'vitest';
import { type Facing, turned, unturned } from '../src/core/facing';
import { CELL, heightAt } from '../src/map/terrain';
import { execute } from '../src/sim/commands';
import { slotPosition } from '../src/sim/jets';
import { doorOf } from '../src/sim/pathing';
import { canPlace, whyNotHere } from '../src/sim/placement';
import { loadWorld, saveWorld } from '../src/sim/save';
import type { World } from '../src/sim/types';
import { createMatch, floorAt, spawnBuilding, spawnUnit } from '../src/sim/world';
import { findProblems, run } from './helpers';

const SIDES = [0, 1, 2, 3] as const;
/** Freie Fläche zum Bauen, in Zellen. */
function openField(w: World, size: number, facing: Facing): [number, number] {
  for (let z = 30; z < 80; z++) for (let x = 20; x < 85; x++) {
    const [mx, mz] = [(x + size / 2) * CELL, (z + size / 2) * CELL];
    if (canPlace(w, 'flugfeld', mx, mz, 2, facing) && canPlace(w, 'flugfeld', mx, mz, 2, ((facing + 2) % 4) as Facing)) return [x, z];
  }
  throw new Error('kein Platz');
}
function match(): World {
  const w = createMatch(0, 5, [], ['luft', 'panzer'], ['usa', 'china']);
  w.vision.fill(2);
  w.money.fill(90000);
  w.units = [];
  return w;
}

it('Hin- und Zurückdrehen heben sich auf', () => {
  for (const f of SIDES) expect(unturned(f, ...turned(f, 3, -7)).map((v) => Math.round(v))).toEqual([3, -7]);
  expect(turned(1, 0, 1)).toEqual([1, 0]);
  expect(turned(2, 0, 1).map((v) => v + 0)).toEqual([0, -1]);
});

describe.each(SIDES)('Ausrichtung %i', (facing) => {
  it('Panzer fahren durch das Tor hinaus', () => {
    const w = match();
    const [x, z] = openField(w, 8, facing);
    spawnBuilding(w, 'kraftwerk', 0, 4, 4, true);
    const b = spawnBuilding(w, 'fabrik', 0, x + 2, z + 2, true, facing);
    b.queue.push('bulle');
    b.queueProgress = 0.999;
    let unit = null as World['units'][number] | null;
    for (let i = 0; i < 400 && !(unit && !unit.exit); i++) {
      run(w, 1 / 30);
      unit = w.units[0] ?? null;
    }
    expect(unit).not.toBeNull();
    const [side, ahead] = unturned(facing, unit!.x - b.x, unit!.z - b.z);
    expect(Math.abs(side)).toBeLessThan(1);
    expect(ahead).toBeGreaterThan((b.def.size * CELL) / 2 + 1);
  });

  it('Sammler laden am Tor ab', () => {
    const w = match();
    const [x, z] = openField(w, 8, facing);
    const b = spawnBuilding(w, 'raffinerie', 0, x + 2, z + 2, true, facing);
    const [dx, dz] = turned(facing, 5, 14);
    const u = spawnUnit(w, 'sammler', 0, b.x + dx, b.z + dz);
    u.cargo = 100;
    u.unloading = true;
    const before = w.money[0];
    run(w, 14);
    expect(w.money[0]).toBeGreaterThan(before + 90);
    expect(Math.hypot(...([doorOf(b)[0] - b.x, doorOf(b)[1] - b.z] as [number, number]))).toBeGreaterThan(5);
  });

  it('Jets starten, greifen an und kehren auf ihren Platz zurück', () => {
    const w = match();
    const [x, z] = openField(w, 8, facing);
    const b = spawnBuilding(w, 'flugfeld', 0, x, z, true, facing);
    b.queue.push('habicht');
    b.queueProgress = 0.999;
    run(w, 0.5);
    const jet = w.units.find((u) => u.flight)!;
    const home = slotPosition(b, jet.flight!.slot);
    expect(Math.hypot(jet.x - home[0], jet.z - home[1])).toBeLessThan(0.1);
    const target = spawnUnit(w, 'koloss', 1, 108, 108);
    target.hp = target.maxHp = 1e6;
    expect(execute(w, 0, { type: 'attack', units: [jet.id], target: target.id })).toBe('');
    const phases = new Set<string>();
    let jump = 0;
    for (let i = 0; i < 30 * 75; i++) {
      const [px, pz] = [jet.x, jet.z];
      run(w, 1 / 30);
      jump = Math.max(jump, Math.hypot(jet.x - px, jet.z - pz));
      phases.add(jet.flight!.phase);
      if (jet.flight!.phase === 'fly' && target.hp < target.maxHp) execute(w, 0, { type: 'stop', units: [jet.id] });
    }
    expect([...phases]).toEqual(expect.arrayContaining(['out', 'roll', 'fly', 'home', 'final', 'rollout', 'in', 'parked']));
    expect(target.hp).toBeLessThan(target.maxHp);
    // Nirgends ein Sprung über die Karte
    expect(jump).toBeLessThan(1.5);
    expect(Math.hypot(jet.x - home[0], jet.z - home[1])).toBeLessThan(0.3);
    expect(findProblems(w)).toEqual([]);
  });

  it('der Vorplatz bleibt auf der richtigen Seite frei', () => {
    const w = match();
    // Ein Platz, um den herum auch ohne Fabrik überall ein Turm stehen dürfte
    const free = (mx: number, mz: number): boolean => SIDES.every((f) => [0, 6, 13].every((d) => canPlace(w, 'turm', mx + turned(f, 0, d)[0], mz + turned(f, 0, d)[1])));
    let [x, z] = [20, 30];
    while (!free((x + 3) * CELL, (z + 3) * CELL)) if (++x > 85) [x, z] = [20, z + 1];
    const b = spawnBuilding(w, 'fabrik', 0, x, z, true, facing);
    const near = (b.def.size * CELL) / 2 + 2 + 3.4;
    const ask = (side: number, ahead: number): string => {
      const [dx, dz] = turned(facing, side, ahead);
      return whyNotHere(w, 'turm', b.x + dx, b.z + dz, undefined, facing);
    };
    expect(ask(0, near)).toBe('Eine Ausfahrt muss frei bleiben');
    expect(ask(0, -near)).toBe('');
  });

  it('bleibt beim Bauen und Speichern erhalten', () => {
    const w = match();
    const [x, z] = openField(w, 8, facing);
    spawnUnit(w, 'bulldozer', 0, x * CELL - 6, z * CELL - 6);
    expect(execute(w, 0, { type: 'build', building: 'kraftwerk', x: (x + 4) * CELL, z: (z + 4) * CELL, facing })).toBe('');
    expect(w.buildings.at(-1)!.facing).toBe(facing);
    expect(loadWorld(JSON.parse(JSON.stringify(saveWorld(w))))!.buildings.at(-1)!.facing).toBe(facing);
  });
});

it('unbekannte Ausrichtungen werden abgelehnt', () => {
  const w = match();
  const [x, z] = openField(w, 8, 0);
  expect(execute(w, 0, { type: 'build', building: 'kraftwerk', x: (x + 4) * CELL, z: (z + 4) * CELL, facing: 7 as Facing })).not.toBe('');
});

describe('Ebene Plätze', () => {
  it('kein Hügel schaut durch einen Flughafen, und Jets stehen auf der Platte', () => {
    const w = createMatch(1, 3, [], [null, null], ['usa', 'russland'], { map: 'duenen' });
    let steepest = 0;
    for (let cx = 20; cx < 90; cx += 14) for (let cz = 20; cz < 90; cz += 14) {
      const b = spawnBuilding(w, 'flugfeld', 0, cx, cz, true);
      const half = (b.def.size * CELL) / 2;
      for (let i = -4; i <= 4; i++) for (let k = -4; k <= 4; k++) {
        const [x, z] = [b.x + (i / 4) * half, b.z + (k / 4) * half];
        expect(heightAt(x, z)).toBeLessThanOrEqual(b.y + 1e-6);
        expect(floorAt(b, x, z)).toBeCloseTo(b.y);
        steepest = Math.max(steepest, b.y - heightAt(x, z));
      }
      expect(floorAt(b, b.x + half + 9, b.z)).toBe(heightAt(b.x + half + 9, b.z));
    }
    // Sonst prüft der Test nur flaches Land
    expect(steepest).toBeGreaterThan(0.3);
  });
});
