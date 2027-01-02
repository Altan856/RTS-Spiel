import { describe, expect, it } from 'vitest';
import { MEDIC } from '../src/data/captives';
import { addCaptive } from '../src/sim/captives';
import { execute } from '../src/sim/commands';
import type { World } from '../src/sim/types';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

const field = (): World => {
  const w = createMatch(1, 3, [], [null, null], ['usa', 'russland'], { map: 'duenen' });
  w.units = [];
  return w;
};
const wounded = (w: World, x: number, z: number): void => {
  addCaptive(w, 'verwundet', 0, x, z, 0);
  w.captives.at(-1)!.soldier = 'scharfschuetze';
};

describe('Rettungskette', () => {
  it('Sanitäter läuft hin, verbindet und geht zurück, der Hubschrauber landet und bringt den Soldaten geheilt zur Kaserne', () => {
    const w = field();
    const hq = w.buildings.find((b) => b.team === 0)!;
    const ward = spawnBuilding(w, 'kaserne', 0, hq.cellX + 12, hq.cellZ, true);
    const medic = spawnUnit(w, 'sanitaeter', 0, 200, 300);
    const heli = spawnUnit(w, 'lastenheli', 0, 170, 330);
    wounded(w, 222, 300);
    const told: string[] = [];
    w.emit = (e) => void (e.type === 'captive' && told.push(e.what));
    run(w, 12);
    expect(told).toContain('versorgt');
    let low = 9;
    for (let i = 0; i < 90 && !told.includes('geheilt'); i++) {
      run(w, 1);
      if (heli.rescue !== undefined || heli.patients?.length) low = Math.min(low, heli.hover);
    }
    expect(told).toEqual(['versorgt', 'eingeladen', 'geheilt']);
    expect(low).toBeLessThan(0.2);
    const man = w.units.find((u) => u.type === 'scharfschuetze')!;
    expect(man.hp).toBe(man.maxHp);
    expect(Math.hypot(man.x - ward.x, man.z - ward.z)).toBeLessThan(18);
    expect(Math.hypot(medic.x - 200, medic.z - 300)).toBeLessThan(5);
  }, 30000);

  it('ohne Hubschrauber steht er nach dem Verbinden vor Ort wieder auf', () => {
    const w = field();
    spawnUnit(w, 'sanitaeter', 0, 200, 300);
    wounded(w, 210, 300);
    run(w, 14);
    const man = w.units.find((u) => u.type === 'scharfschuetze')!;
    // Der Sanitäter steht daneben und heilt gleich weiter
    expect(man.hp).toBeGreaterThan(man.maxHp * MEDIC.revived * 0.99);
    expect(w.captives.length).toBe(0);
  });

  it('läuft nicht in feindliches Feuer, und ein neuer Befehl geht vor', () => {
    const w = field();
    const medic = spawnUnit(w, 'sanitaeter', 0, 200, 300);
    const foe = spawnUnit(w, 'bulle', 1, 236, 300, { stance: 'ruhe' });
    wounded(w, 230, 300);
    run(w, 4);
    expect(medic.aid).toBeUndefined();
    foe.dead = true;
    run(w, 1.5);
    expect(medic.aid).toBeDefined();
    execute(w, 0, { type: 'move', units: [medic.id], x: 180, z: 300 });
    expect(medic.aid).toBeUndefined();
  });
});

describe('Patrouille', () => {
  it('läuft Wegpunkte im Kreis ab, bis ein anderer Befehl kommt', () => {
    const w = field();
    const men = [0, 1, 2].map((i) => spawnUnit(w, 'schuetze', 0, 200 + i * 2, 300));
    const ids = men.map((u) => u.id);
    const route: [number, number][] = [[200, 300], [224, 300], [212, 318]];
    expect(execute(w, 0, { type: 'patrol', units: ids, points: route })).toBe('');
    const seen = new Set<number>();
    for (let i = 0; i < 80; i++) {
      run(w, 1);
      route.forEach(([x, z], n) => Math.hypot(men[1]!.x - x, men[1]!.z - z) < 5 && seen.add(n));
    }
    expect(seen.size).toBe(3);
    expect(w.patrols.length).toBe(1);
    execute(w, 0, { type: 'stop', units: ids });
    run(w, 2);
    expect(w.patrols.length).toBe(0);
  }, 30000);

  it('ein Punkt ergibt einen Rundgang, Gegner unterwegs werden bekämpft', () => {
    const w = field();
    w.revealAll = true;
    const men = [0, 1, 2, 3].map((i) => spawnUnit(w, 'schuetze', 0, 200 + i * 2, 300));
    execute(w, 0, { type: 'patrol', units: men.map((u) => u.id), points: [[206, 300]] });
    expect(w.patrols[0]!.points.length).toBeGreaterThan(4);
    const foe = spawnUnit(w, 'schuetze', 1, 206, 322, { stance: 'ruhe' });
    run(w, 40);
    expect(foe.dead).toBe(true);
    expect(men.every((u) => u.dead || u.patrol !== undefined)).toBe(true);
  }, 30000);
});

it('wird die Mauer unter ihnen gesprengt, reißt es einen Teil der Soldaten mit', () => {
  const w = field();
  const walls = Array.from({ length: 8 }, (_, i) => spawnBuilding(w, 'mauer', 0, 80, 100 + i * 2, true));
  for (const b of walls) for (let i = 0; i < 2; i++) b.occupants.push({ type: 'schuetze', hp: 9999, xp: 0, rank: 0, cooldown: 0 });
  for (const b of walls) b.hp = 1;
  const guns = Array.from({ length: 4 }, (_, i) => spawnUnit(w, 'haubitze', 1, walls[0]!.x + 24, walls[0]!.z + i * 5));
  let thrown = 0;
  let most = 0;
  w.emit = (e) => void (e.type === 'killed' && e.entity.kind === 'unit' && e.entity.team === 0 && thrown++);
  for (const b of walls) {
    if (!b.dead) execute(w, 1, { type: 'attack', units: guns.map((u) => u.id), target: b.id });
    for (let i = 0; i < 5; i++) {
      run(w, 1);
      most = Math.max(most, w.units.filter((u) => u.team === 0 && !u.dead).length);
    }
  }
  expect(walls.filter((b) => b.dead).length).toBeGreaterThan(4);
  expect(thrown).toBeGreaterThan(1);
  expect(most).toBeGreaterThan(0);
}, 30000);
