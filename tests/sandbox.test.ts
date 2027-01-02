import { describe, expect, it } from 'vitest';
import { TEST_TOOLS } from '../src/data/testTools';
import { CELLS, cellX, cellZ } from '../src/map/terrain';
import { execute } from '../src/sim/commands';
import { openSandbox } from '../src/sim/creative';
import { escortsOf } from '../src/sim/escort';
import { whyNotHere } from '../src/sim/placement';
import { step } from '../src/sim/step';
import type { World } from '../src/sim/types';
import { createMatch, spawnUnit } from '../src/sim/world';
import { openWater } from './helpers';

const run = (w: World, seconds: number): void => {
  for (let i = 0; i < seconds * 30; i++) step(w);
};
const sandbox = (map: 'duenen' | 'ozean' = 'duenen'): World => {
  const w = createMatch(1, 7, [1], ['panzer', 'panzer'], ['tuerkei', 'usa'], { map, money: 100 });
  openSandbox(w);
  run(w, 0.1);
  return w;
};

describe('Sandbox', () => {
  it('stellt Einheiten und Gebäude sofort und kostenlos hin, auch für den Gegner', () => {
    const w = sandbox();
    const hq = w.buildings.find((b) => b.team === 0)!;
    const before = w.units.length;
    expect(execute(w, 0, { type: 'conjure', team: 0, put: ['koloss'], x: hq.x + 30, z: hq.z + 30 })).toBe('');
    expect(execute(w, 0, { type: 'conjure', team: 1, put: ['schuetze', 'schuetze'], x: hq.x + 60, z: hq.z + 60 })).toBe('');
    expect(w.units.length).toBe(before + 3);
    expect(w.units.at(-1)!.team).toBe(1);
    expect(execute(w, 0, { type: 'conjure', team: 0, put: ['sperber'], x: hq.x, z: hq.z })).toContain('Flughafen');
    const [px, pz] = Array.from({ length: CELLS }, (_, c) => [cellX(c), cellZ(c)] as const).sort((a, b) => Math.hypot(a[0] - hq.x, a[1] - hq.z) - Math.hypot(b[0] - hq.x, b[1] - hq.z)).find(([a, b]) => whyNotHere(w, 'flugfeld', a, b) === '')!;
    expect(execute(w, 0, { type: 'conjure', team: 0, building: 'flugfeld', x: px, z: pz })).toBe('');
    expect(w.buildings.at(-1)!.done).toBe(true);
    expect(execute(w, 0, { type: 'conjure', team: 0, put: ['sperber'], x: hq.x, z: hq.z })).toBe('');
    expect(w.money[0]).toBeGreaterThan(900000);
  });

  it('Forschung und Fähigkeiten sind sofort da, der Computer lässt sich wecken, etwas lässt sich entfernen', () => {
    const w = sandbox();
    expect(w.ai[1]).toBeNull();
    execute(w, 0, { type: 'wake', on: true });
    expect(w.ai[1]).not.toBeNull();
    execute(w, 0, { type: 'wake', on: false });
    expect(execute(w, 0, { type: 'research', upgrade: 'nachschub' })).toBe('');
    expect(w.upgrades[0]).toContain('nachschub');
    const foe = w.buildings.find((b) => b.team === 1)!;
    expect(execute(w, 0, { type: 'erase', target: foe.id })).toBe('');
    run(w, 1);
    // Kein Sieg, die Sandbox läuft weiter
    expect(w.result).toBe(0);
  });

  it('auch der Gegner lässt sich von Hand steuern: bewegen, angreifen, bauen', () => {
    const w = sandbox();
    const hq = w.buildings.find((b) => b.team === 1)!;
    execute(w, 0, { type: 'conjure', team: 1, put: ['koloss'], x: hq.x - 30, z: hq.z - 30 });
    const tank = w.units.at(-1)!;
    const [x, z] = [tank.x, tank.z];
    expect(execute(w, 1, { type: 'move', units: [tank.id], x: x - 25, z: z - 25 })).toBe('');
    run(w, 3);
    expect(Math.hypot(tank.x - x, tank.z - z)).toBeGreaterThan(5);
    expect(w.money[1]).toBeGreaterThan(900000);
    // Geweckt spielt der Computer mit normaler Kasse weiter
    execute(w, 0, { type: 'wake', on: true });
    w.money[1] = 500;
    run(w, 0.2);
    expect(w.money[1]).toBeLessThan(5000);
  });

  it('in einer normalen Partie gibt es davon nichts', () => {
    const w = createMatch(1, 7, [1], ['panzer', 'panzer'], ['tuerkei', 'usa'], { map: 'duenen' });
    expect(execute(w, 0, { type: 'conjure', team: 0, put: ['koloss'], x: 100, z: 100 })).not.toBe('');
    expect(execute(w, 0, { type: 'erase', target: w.buildings[0]!.id })).not.toBe('');
    expect(TEST_TOOLS.sandbox).toBeTypeOf('boolean');
  });
});

describe('Geleit rufen', () => {
  it('holt alle Kampfschiffe, auch weit entfernte und einzeln weggeschickte', () => {
    const w = sandbox('ozean');
    const c = openWater();
    const [x, z] = [cellX(c), cellZ(c)];
    const ship = spawnUnit(w, 'traeger', 0, x, z);
    const far = [spawnUnit(w, 'zerstoerer', 0, x + 95, z + 60), spawnUnit(w, 'patrouille', 0, x - 60, z + 90), spawnUnit(w, 'kreuzer', 0, x + 40, z - 45)];
    const boat = spawnUnit(w, 'landungsboot', 0, x, z + 50);
    execute(w, 0, { type: 'move', units: far.map((u) => u.id), x: x + 110, z: z + 80 });
    run(w, 5);
    expect(escortsOf(w, ship).length).toBe(0);
    expect(execute(w, 0, { type: 'escort', units: [ship.id] })).toBe('');
    expect(escortsOf(w, ship).length).toBe(3);
    expect(boat.escort).toBeFalsy();
    run(w, 60);
    for (const u of far) expect(Math.hypot(u.x - ship.x, u.z - ship.z)).toBeLessThan(75);
    expect(execute(w, 0, { type: 'escort', units: [far[0]!.id] })).toContain('Flugzeugträger');
  }, 40000);
});
