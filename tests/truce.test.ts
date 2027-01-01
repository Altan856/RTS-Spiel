import { describe, expect, it } from 'vitest';
import { DIFFICULTIES } from '../src/data/difficulty';
import { TRUCE } from '../src/data/match';
import { CELL } from '../src/map/terrain';
import { damageEntity } from '../src/sim/combat';
import { execute } from '../src/sim/commands';
import { loadWorld, saveWorld } from '../src/sim/save';
import type { World } from '../src/sim/types';
import { createMatch, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

const match = (truce: number, ai: (0 | 1)[] = []): World => createMatch(1, 6, ai, ['panzer', 'artillerie'], ['usa', 'russland'], { map: 'duenen', money: 20000, truce });
/** Kampffähige Gegner in der Nähe der Basis von Seite 0. */
const raiders = (w: World): number => w.units.filter((u) => u.team === 1 && !u.dead && u.def.weapon && Math.hypot(u.x - w.homes[0][0] * CELL, u.z - w.homes[0][1] * CELL) < 60).length;

describe('Friedenszeit', () => {
  it('niemand schießt und niemand nimmt Schaden, danach geht es los', () => {
    const w = match(20);
    w.units = [];
    const [a, b] = [spawnUnit(w, 'bulle', 0, 150, 200), spawnUnit(w, 'bulle', 1, 160, 200)];
    expect(execute(w, 0, { type: 'attack', units: [a.id], target: b.id })).toContain('Friedenszeit');
    damageEntity(w, b, 100, 'cannon', a);
    run(w, 18);
    expect([a.hp, b.hp]).toEqual([a.maxHp, b.maxHp]);
    run(w, 10);
    expect(a.hp + b.hp).toBeLessThan(a.maxHp + b.maxHp);
  });

  it('sperrt Raketen, Superwaffe und Angriffsfähigkeiten, aber nicht den Nachschub', () => {
    const w = match(60);
    expect(execute(w, 0, { type: 'missile', x: 50, z: 50 })).toContain('Friedenszeit');
    expect(execute(w, 0, { type: 'superweapon', x: 50, z: 50 })).toContain('Friedenszeit');
    expect(execute(w, 0, { type: 'power', power: 'sperrfeuer', x: 50, z: 50 })).toContain('Friedenszeit');
    expect(execute(w, 0, { type: 'power', power: 'nachschub', x: 50, z: 50 })).not.toContain('Friedenszeit');
  });

  it('meldet sich vor dem Ende und übersteht das Speichern', () => {
    const w = match(TRUCE.warnAt + 4);
    const seen: number[] = [];
    w.emit = (e) => e.type === 'truce' && seen.push(e.left);
    run(w, 6);
    expect(loadWorld(JSON.parse(JSON.stringify(saveWorld(w))))!.truce).toBe(w.truce);
    run(w, TRUCE.warnAt);
    expect(seen).toEqual([TRUCE.warnAt, 0]);
  });

  it('mehrere Gegner greifen nacheinander an', () => {
    const w = createMatch(1, 6, [1, 2], ['panzer', 'panzer', 'panzer'], ['usa', 'russland', 'china'], { map: 'grossstadt', sides: [0, 1, 1], truce: 300 });
    expect(w.ai[2]!.nextWave - w.ai[1]!.nextWave).toBe(TRUCE.stagger);
  });

  it('der Computer baut in Ruhe auf, seine erste Welle danach ist begrenzt', () => {
    const w = match(300, [1]);
    for (let t = 0; t < 300 + TRUCE.grace - 2; t += 5) {
      run(w, 5);
      expect(raiders(w)).toBe(0);
    }
    expect(w.buildings.filter((b) => b.team === 1).length).toBeGreaterThan(5);
    for (let t = 0; t < 240 && !w.ai[1]!.struck; t++) run(w, 1);
    expect(w.ai[1]!.struck).toBe(true);
    expect(w.units.filter((u) => u.team === 1 && u.inWave && !u.flight && u.def.armor !== 'ship').length).toBeLessThanOrEqual(DIFFICULTIES[1].firstMost + 3);
  });
});
