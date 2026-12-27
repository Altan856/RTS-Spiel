import { describe, expect, it } from 'vitest';
import { COUNTRY_TYPES } from '../src/data/countries';
import { GENERAL_TYPES } from '../src/data/generals';
import { AURAS, POWER_TYPES, powersOf, type PowerType, SCAN, SUPPLIES } from '../src/data/powers';
import { execute } from '../src/sim/commands';
import { damageEntity } from '../src/sim/combat';
import type { Building, Unit, World } from '../src/sim/types';
import { createMatch, distanceTo, isSeen, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

const match = (): World => {
  const w = createMatch(1, 3, [], ['panzer', 'panzer'], ['usa', 'china'], { map: 'duenen' });
  w.units.length = 0;
  w.revealAll = true;
  return w;
};
/** Schaltet eine Fähigkeit ohne Umwege frei. */
const arm = (w: World, p: PowerType, level = 1): void => {
  w.careers[0].levels[p] = level;
  w.cooldowns[0][p] = 0;
};
const ids = (list: Unit[]): number[] => list.map((u) => u.id);

describe('Fähigkeiten', () => {
  it('jeder General in jedem Land hat eine eigene Zusammenstellung mit Atomrakete am Ende', () => {
    const sets = COUNTRY_TYPES.flatMap((c) => GENERAL_TYPES.map((g) => powersOf(g, c)));
    expect(new Set(sets.map((s) => [...s].sort().join())).size).toBe(sets.length);
    for (const s of sets) {
      expect(new Set(s).size).toBe(5);
      expect(s.at(-1)).toBe('atomrakete');
    }
    expect(new Set(sets.flat()).size).toBe(POWER_TYPES.length);
  });

  it('fremde Fähigkeiten lassen sich nicht lernen', () => {
    const w = match();
    w.careers[0].points = 5;
    w.careers[0].rank = 5;
    expect(execute(w, 0, { type: 'learn', power: 'gift' })).toContain('nicht');
    expect(execute(w, 0, { type: 'learn', power: 'atomrakete' })).toBe('');
  });

  it.each(['sperrfeuer', 'napalm', 'gift', 'drohnen', 'orbital', 'atomrakete', 'luft'] as const)('%s trifft Gegner im Ziel und verschont weit entfernte', (power) => {
    const w = match();
    const near = Array.from({ length: 5 }, (_, i) => spawnUnit(w, 'koloss', 1, 120 + i * 4, 120, { stance: 'ruhe' }));
    const far = spawnUnit(w, 'koloss', 1, 60, 170, { stance: 'ruhe' });
    arm(w, power, 2);
    expect(execute(w, 0, { type: 'power', power, x: 128, z: 120 })).toBe('');
    run(w, 14);
    expect(near.reduce((n, u) => n + u.maxHp - Math.max(0, u.hp), 0)).toBeGreaterThan(100);
    expect(far.hp).toBe(far.maxHp);
  });

  it('der Schutzschirm halbiert den Schaden und läuft wieder ab', () => {
    const w = match();
    const u = spawnUnit(w, 'bulle', 0, 100, 150);
    const foe = spawnUnit(w, 'schuetze', 1, 200, 60);
    arm(w, 'schild');
    execute(w, 0, { type: 'power', power: 'schild', x: 100, z: 150 });
    damageEntity(w, u, 40, 'gatling', foe);
    const shielded = u.maxHp - u.hp;
    run(w, AURAS.schild.levels[0].seconds + 1);
    u.hp = u.maxHp;
    damageEntity(w, u, 40, 'gatling', foe);
    expect(shielded).toBeCloseTo((u.maxHp - u.hp) * 0.5, 1);
  });

  it('Nachschub bringt Vorräte, die Panzerreserve kommt in Formation', () => {
    const w = match();
    const before = w.money[0]!;
    arm(w, 'nachschub');
    execute(w, 0, { type: 'power', power: 'nachschub', x: 0, z: 0 });
    expect(w.money[0]! - before).toBe(SUPPLIES[0]);
    arm(w, 'reserve', 3);
    execute(w, 0, { type: 'power', power: 'reserve', x: 100, z: 120 });
    run(w, 40);
    const tanks = w.units.filter((u) => u.team === 0 && u.def.armor === 'vehicle');
    expect(tanks).toHaveLength(5);
    for (const t of tanks) expect(Math.hypot(t.x - 100, t.z - 120)).toBeLessThan(20);
  });
});

describe('Gruppe', () => {
  it('kämpft gemeinsam, wenn einer getroffen wird, auch wenn die anderen weiter weg stehen', () => {
    const w = match();
    const team = Array.from({ length: 6 }, (_, i) => spawnUnit(w, 'bulle', 0, 90, 130 + i * 7));
    execute(w, 0, { type: 'formation', units: ids(team), on: true });
    run(w, 6);
    const foe = spawnUnit(w, 'koloss', 1, 118, 128, { stance: 'ruhe' });
    foe.hp = foe.maxHp = 1e6;
    damageEntity(w, team[0]!, 5, 'cannon', foe);
    run(w, 0.5);
    expect(team.every((u) => u.target === foe)).toBe(true);
    // Alle rücken nach, keiner bleibt zurück
    const before = team.map((u) => distanceTo(u, foe));
    run(w, 9);
    team.forEach((u, i) => expect(distanceTo(u, foe)).toBeLessThan(before[i]! - 8));
    expect(foe.maxHp - foe.hp).toBeGreaterThan(300);
  });

  it('wehrt sich auch gegen einen Schützen, der im Nebel steht', () => {
    const w = match();
    w.revealAll = false;
    const tank = spawnUnit(w, 'bulle', 0, 90, 150);
    const gun = spawnUnit(w, 'haubitze', 1, 116, 150, { stance: 'ruhe' });
    run(w, 1);
    tank.target = null;
    damageEntity(w, tank, 5, 'artillery', gun);
    run(w, 0.3);
    expect(tank.target).toBe(gun);
  });
});

describe('Flughafen', () => {
  it('zwei Jäger heben nebeneinander ab, eigene Jäger fangen Eindringlinge ab', () => {
    const w = match();
    w.money.fill(50000);
    const hq = w.buildings.find((b) => b.team === 0)!;
    const field = spawnBuilding(w, 'flugfeld', 0, hq.cellX + 8, hq.cellZ - 14, true);
    for (let i = 0; i < 4; i++) expect(execute(w, 0, { type: 'train', unit: 'sperber' })).toBe('');
    run(w, 90);
    const jets = w.units.filter((u) => u.flight);
    expect(jets).toHaveLength(4);
    const raider = spawnUnit(w, 'falke', 1, field.x + 40, field.z - 10, { stance: 'ruhe' });
    raider.hp = raider.maxHp = 1e5;
    let together = 0;
    for (let t = 0; t < 40; t++) {
      run(w, 0.5);
      if (jets.filter((u) => u.flight!.phase === 'roll').length === 2) together++;
    }
    expect(together).toBeGreaterThan(0);
    expect(raider.hp).toBeLessThan(raider.maxHp);
  });
});

describe('Warnturm', () => {
  const tower = (w: World): Building => {
    const hq = w.buildings.find((b) => b.team === 0)!;
    spawnBuilding(w, 'kraftwerk', 0, hq.cellX + 7, hq.cellZ - 7, true);
    return spawnBuilding(w, 'warnturm', 0, hq.cellX + 12, hq.cellZ - 8, true);
  };

  it('meldet feindliche Flugzeuge im Anflug einmal und macht sie sichtbar', () => {
    const w = match();
    w.revealAll = false;
    const t = tower(w);
    const alerts: number[] = [];
    w.emit = (e) => void (e.type === 'airAlert' && alerts.push(e.count));
    const near = spawnUnit(w, 'falke', 1, t.x + 50, t.z, { stance: 'ruhe' });
    const far = spawnUnit(w, 'falke', 1, t.x + 140, t.z - 60, { stance: 'ruhe' });
    run(w, 5);
    expect(alerts).toEqual([1]);
    expect(isSeen(w, near)).toBe(true);
    expect(isSeen(w, far)).toBe(false);
    expect(t.alertUntil).toBeGreaterThan(0);
  });

  it('heult, wenn die Basis angegriffen wird', () => {
    const w = match();
    const t = tower(w);
    run(w, 20);
    damageEntity(w, w.buildings.find((b) => b.team === 0)!, 20, 'cannon', spawnUnit(w, 'koloss', 1, 200, 60));
    expect(t.alertUntil).toBeGreaterThan(w.time);
  });
});

describe('Sicht', () => {
  it('das Gelände ist von Anfang an bekannt, Gegner bleiben verborgen', () => {
    const w = match();
    w.revealAll = false;
    const foe = spawnUnit(w, 'koloss', 1, 220, 60, { stance: 'ruhe' });
    run(w, 1);
    expect(w.vision.every((v) => v > 0)).toBe(true);
    expect(isSeen(w, foe)).toBe(false);
    expect(w.buildings.filter((b) => b.team === 1).some((b) => isSeen(w, b))).toBe(false);
  });
});

describe('Aufklärung', () => {
  it('zeigt gegnerische Gebäude nur, solange sie läuft', () => {
    const w = match();
    w.revealAll = false;
    const hq = w.buildings.find((b) => b.team === 1)!;
    arm(w, 'spaeh');
    execute(w, 0, { type: 'power', power: 'spaeh', x: hq.x, z: hq.z });
    run(w, 1);
    expect(isSeen(w, hq)).toBe(true);
    run(w, SCAN.levels[0]!.duration + 2);
    expect(isSeen(w, hq)).toBe(false);
  });
});

describe('Jets im Angriff', () => {
  it('ziehen bis zum Abwurf durch, erst danach weichen sie aus', () => {
    const w = match();
    w.money.fill(90000);
    const hq = w.buildings.find((b) => b.team === 0)!;
    const foe = w.buildings.find((b) => b.team === 1)!;
    spawnBuilding(w, 'kraftwerk', 0, hq.cellX, hq.cellZ - 9, true);
    spawnBuilding(w, 'labor', 0, hq.cellX - 7, hq.cellZ - 9, true);
    spawnBuilding(w, 'flugfeld', 0, hq.cellX + 8, hq.cellZ - 14, true);
    spawnBuilding(w, 'kraftwerk', 1, foe.cellX, foe.cellZ + 8, true);
    spawnBuilding(w, 'luftabwehr', 1, foe.cellX - 5, foe.cellZ + 3, true);
    for (let i = 0; i < 4; i++) execute(w, 0, { type: 'train', unit: 'habicht' });
    run(w, 90);
    const jets = w.units.filter((u) => u.flight);
    execute(w, 0, { type: 'attack', units: jets.map((u) => u.id), target: foe.id });
    for (let i = 0; i < 90; i++) {
      run(w, 0.5);
      for (const j of jets) if (!j.dead && j.target && j.flight!.ammo > 0) expect(j.flight!.flee ?? null).toBeNull();
    }
    expect(foe.maxHp - foe.hp).toBeGreaterThan(1000);
  });
});
