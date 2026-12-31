import { describe, expect, it } from 'vitest';
import { INTERCEPT, MISSILES, RAMP, SHIELDS } from '../src/data/missiles';
import { execute } from '../src/sim/commands';
import { interceptorAt, launchMissile, missileAt } from '../src/sim/missiles';
import type { Building, GameEvent, World } from '../src/sim/types';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

/** Seite 1 greift an, Seite 0 verteidigt. Ohne KI und ohne Truppen. */
function arena(): { w: World; hq: Building; foe: Building; near: (type: Building['type'], dx: number, dz: number, team?: 0 | 1) => Building; seen: GameEvent[] } {
  const w = createMatch(2, 7, [], ['panzer', 'panzer'], ['usa', 'china'], { map: 'duenen', money: 90000 });
  w.units = [];
  const hqOf = (team: 0 | 1): Building => w.buildings.find((b) => b.team === team && b.type === 'hq')!;
  const seen: GameEvent[] = [];
  w.emit = (e) => seen.push(e);
  const near = (type: Building['type'], dx: number, dz: number, team: 0 | 1 = 0): Building => spawnBuilding(w, type, team, hqOf(team).cellX + dx, hqOf(team).cellZ + dz, true);
  for (const team of [0, 1] as const) for (let i = 0; i < 3; i++) near('kraftwerk', -14 + i * 5, 12, team);
  return { w, hq: hqOf(0), foe: hqOf(1), near, seen };
}
const count = (seen: GameEvent[], type: GameEvent['type']): number => seen.filter((e) => e.type === type).length;

describe('Raketenflug', () => {
  it('steigt vom Startpunkt auf und landet genau im Ziel', () => {
    const { w, hq, foe } = arena();
    for (const kind of ['rakete', 'gift', 'marsch', 'taktik', 'atom', 'hyper', 'drohne'] as const) {
      const b = launchMissile(w, { team: 1, kind, x: hq.x, z: hq.z, t: 0, damage: 1, radius: 1 });
      const { seconds, x, z, y, high } = b.path!;
      expect(missileAt(b, seconds)[0]).toBeCloseTo(x, 5);
      expect(missileAt(b, seconds)[1]).toBeCloseTo(y, 5);
      expect(missileAt(b, seconds)[2]).toBeCloseTo(z, 5);
      expect(missileAt(b, 0)[0]).toBeCloseTo(hq.x, 5);
      expect(missileAt(b, 0)[2]).toBeCloseTo(hq.z, 5);
      const top = Math.max(...Array.from({ length: 40 }, (_, i) => missileAt(b, (i / 40) * seconds)[1]));
      expect(top).toBeGreaterThan(high * 0.8);
      expect(seconds).toBeLessThanOrEqual(MISSILES[kind].seconds[1]);
    }
    expect(foe.dead).toBeFalsy();
  });
});

describe('Startrampe', () => {
  it('baut Raketen, schießt sie auf Befehl und trifft', () => {
    const { w, foe, near, seen } = arena();
    const ramp = near('rampe', 9, 0);
    expect(execute(w, 0, { type: 'missile', x: foe.x, z: foe.z })).not.toBe('');
    run(w, RAMP.every + 1);
    expect(Math.floor(ramp.charge)).toBe(1);
    const before = foe.hp;
    expect(execute(w, 0, { type: 'missile', x: foe.x, z: foe.z })).toBe('');
    expect(count(seen, 'missileLaunch')).toBe(1);
    run(w, 9);
    expect(foe.hp).toBeLessThan(before - 300);
    run(w, RAMP.every * RAMP.stock + 5);
    expect(ramp.charge).toBeLessThanOrEqual(RAMP.stock);
  });
});

describe('Raketenabwehr', () => {
  const volley = (w: World, target: Building, n: number): void => {
    for (let i = 0; i < n; i++) launchMissile(w, { team: 1, kind: 'rakete', x: target.x + (i % 4) - 2, z: target.z + (i % 3) - 1, t: 5 + i * 0.25, damage: 100, radius: 4 });
  };

  it('holt eine kleine Salve fast ganz vom Himmel, hoch über dem Boden', () => {
    const { w, hq, near, seen } = arena();
    near('abfang', 8, 0).charge = SHIELDS.abfang.stock;
    volley(w, hq, 10);
    run(w, 12);
    expect(count(seen, 'missileDown')).toBeGreaterThanOrEqual(8);
    expect(count(seen, 'bombHit')).toBeLessThanOrEqual(2);
    for (const e of seen) if (e.type === 'missileDown') expect(e.y).toBeGreaterThan(INTERCEPT.lowest - 0.5);
  });

  it('eine große Salve übersättigt sie: ein Teil kommt durch', () => {
    const { w, hq, near, seen } = arena();
    near('abfang', 8, 0).charge = SHIELDS.abfang.stock;
    volley(w, hq, 60);
    run(w, 24);
    expect(count(seen, 'missileDown')).toBeGreaterThan(2);
    expect(count(seen, 'bombHit')).toBeGreaterThan(20);
  });

  it('ohne Strom, ohne Vorrat oder gegen eigene Raketen passiert nichts', () => {
    const { w, hq, near, seen } = arena();
    const site = near('abfang', 8, 0);
    site.charge = 0;
    volley(w, hq, 3);
    run(w, 1);
    site.charge = 0;
    w.buildings = w.buildings.filter((b) => b.type !== 'kraftwerk');
    for (let i = 0; i < 3; i++) near('labor', 12 + i * 5, 14);
    run(w, 9);
    expect(count(seen, 'interceptorLaunch')).toBe(0);
  });

  it('spart sich den Schuss, wenn die Rakete ins Leere fällt', () => {
    const { w, hq, near, seen } = arena();
    near('abfang', 8, 0).charge = SHIELDS.abfang.stock;
    launchMissile(w, { team: 1, kind: 'rakete', x: hq.x + 34, z: hq.z - 30, t: 5, damage: 100, radius: 3 });
    run(w, 9);
    expect(count(seen, 'interceptorLaunch')).toBe(0);
  });

  it('die Fernabwehr stoppt eine Atomrakete meistens, die Raketenabwehr allein selten', () => {
    let far = 0;
    let small = 0;
    for (let i = 0; i < 12; i++) for (const mode of ['fern', 'klein'] as const) {
      const { w, hq, near, seen } = arena();
      w.rng.state = 1000 + i * 77;
      if (mode === 'fern') for (const dx of [-10, 10]) spawnUnit(w, 'kuppel', 0, hq.x + dx, hq.z + 14);
      else near('abfang', 8, 0).charge = SHIELDS.abfang.stock;
      launchMissile(w, { team: 1, kind: 'taktik', x: hq.x, z: hq.z, t: 7, damage: 100, radius: 12 });
      run(w, 10);
      const stopped = count(seen, 'bombHit') === 0;
      if (mode === 'fern') far += Number(stopped);
      else small += Number(stopped);
    }
    expect(far).toBeGreaterThanOrEqual(9);
    expect(small).toBeLessThan(far);
  });

  it('fängt auch Salven von Raketenwerfern ab', () => {
    const { w, hq, near, seen } = arena();
    near('abfang', 8, 0).charge = SHIELDS.abfang.stock;
    const launcher = spawnUnit(w, 'hagel', 1, hq.x, hq.z - 22);
    launcher.hp = launcher.maxHp = 1e6;
    execute(w, 1, { type: 'attack', units: [launcher.id], target: hq.id });
    run(w, 14);
    expect(count(seen, 'missileDown')).toBeGreaterThan(3);
  });

  it('fängt auch Raketen von Soldaten und Werfern ab, aber keine Granaten', () => {
    for (const [type, stops] of [['rakete', true], ['hagel', true], ['bulle', false]] as const) {
      const { w, hq, near, seen } = arena();
      near('abfang', 4, 6).charge = SHIELDS.abfang.stock;
      hq.hp = hq.maxHp = 1e6;
      for (let i = 0; i < 4; i++) {
        const u = spawnUnit(w, type, 1, hq.x - 9 + i * 6, hq.z - 21);
        u.hp = u.maxHp = 1e6;
        execute(w, 1, { type: 'attack', units: [u.id], target: hq.id });
      }
      run(w, 15);
      const down = count(seen, 'missileDown');
      if (stops) expect(down, type).toBeGreaterThan(5);
      else expect(down, type).toBe(0);
    }
  });

  it('Abfangraketen treffen am berechneten Punkt ein', () => {
    const { w, hq, near } = arena();
    near('abfang', 8, 0).charge = SHIELDS.abfang.stock;
    volley(w, hq, 2);
    for (let i = 0; i < 400 && !w.interceptors.length; i++) run(w, 1 / 30);
    const i = w.interceptors[0]!;
    const end = interceptorAt(i, 0);
    expect(Math.hypot(end[0] - i.toX, end[1] - i.toY, end[2] - i.toZ)).toBeLessThan(0.001);
  });
});
