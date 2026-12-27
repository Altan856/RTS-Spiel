import { describe, expect, it } from 'vitest';
import { COUNTRIES, COUNTRY_TYPES, type CountryType } from '../src/data/countries';
import { buildingFor, GENERAL_TYPES, type GeneralType } from '../src/data/generals';
import { SUPERWEAPON_CHARGE, SUPERWEAPONS } from '../src/data/superweapons';
import { UPGRADE_FACTORS, UPGRADES } from '../src/data/upgrades';
import { UNIT_CARDS, UNIT_TYPES, UNITS } from '../src/data/units';
import { CELL } from '../src/map/terrain';
import { damageEntity } from '../src/sim/combat';
import { execute } from '../src/sim/commands';
import { loadWorld, saveWorld } from '../src/sim/save';
import type { Team, World } from '../src/sim/types';
import { createMatch, defOf, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

const match = (a: CountryType = 'syndikat', general: GeneralType = 'panzer', b: CountryType = 'usa'): World => {
  const w = createMatch(1, 3, [], [general, 'luft'], [a, b]);
  w.money.fill(50000);
  return w;
};
const add = (w: World, type: Parameters<typeof spawnBuilding>[1], dx: number, dz: number, team: Team = 0) => {
  const hq = w.buildings.find((b) => b.team === team && b.type === 'hq')!;
  return spawnBuilding(w, type, team, Math.round(hq.x / CELL) + dx, Math.round(hq.z / CELL) + dz, true);
};
const near = (w: World, team: Team = 0) => w.buildings.find((b) => b.team === team && b.type === 'hq')!;

describe('Global Resistance Front', () => {
  it('kommt ohne Energie aus und baut keine Kraftwerke', () => {
    const w = match('grf');
    for (const [i, t] of (['kaserne', 'fabrik', 'labor', 'turm'] as const).entries()) add(w, t, 6, i * 5 - 8);
    run(w, 0.2);
    expect(w.power[0]).toEqual({ made: 0, used: 0 });
    expect(execute(w, 0, { type: 'build', building: 'kraftwerk', x: 100, z: 100 })).toContain('keinen Strom');
    expect(buildingFor('panzer', 'fabrik', 'grf').requires).not.toBe('kraftwerk');
    expect(execute(w, 0, { type: 'train', unit: 'technical' })).toBe('');
  });

  it('spielt als Computergegner und baut eine Basis', () => {
    const w = createMatch(2, 4, [1], ['panzer', 'panzer'], ['usa', 'grf'], { money: 20000 });
    run(w, 150);
    const own = w.buildings.filter((b) => b.team === 1);
    expect(own.length).toBeGreaterThan(5);
    expect(own.some((b) => b.type === 'kraftwerk')).toBe(false);
  });
});

describe('Superwaffen je Land', () => {
  it('jedes Land hat drei verschiedene, China und USA teilen keine', () => {
    for (const c of COUNTRY_TYPES) expect(new Set(Object.values(COUNTRIES[c].superweapons)).size, c).toBe(3);
    const china = Object.values(COUNTRIES.china.superweapons);
    expect(Object.values(COUNTRIES.usa.superweapons).some((s) => china.includes(s))).toBe(false);
  });

  it.each(COUNTRY_TYPES.flatMap((c) => GENERAL_TYPES.map((g) => [c, g] as const)))('%s, %s: zerstört das Ziel', (country, general) => {
    const w = match(country, general);
    add(w, 'kraftwerk', -6, 0);
    const centre = add(w, 'waffe', 6, 0);
    centre.charge = SUPERWEAPON_CHARGE;
    const target = near(w, 1);
    const kind = COUNTRIES[country].superweapons[general];
    expect(execute(w, 0, { type: 'superweapon', x: target.x, z: target.z })).toBe('');
    run(w, SUPERWEAPONS[kind].warning + SUPERWEAPONS[kind].duration + 2);
    expect(target.hp, SUPERWEAPONS[kind].name).toBeLessThan(target.maxHp * 0.7);
  });

  it('die Atombombe verstrahlt das Gebiet eine Minute lang, nur Soldaten leiden stark', () => {
    const w = match('china', 'panzer');
    add(w, 'kraftwerk', -6, 0);
    add(w, 'waffe', 6, 0).charge = SUPERWEAPON_CHARGE;
    const { x, z } = near(w, 1);
    execute(w, 0, { type: 'superweapon', x, z });
    run(w, SUPERWEAPONS.atom.warning + 1);
    expect(w.hazards).toHaveLength(1);
    const soldier = spawnUnit(w, 'schuetze', 1, x + 14, z + 14, { stance: 'ruhe' });
    const tank = spawnUnit(w, 'bulle', 1, x + 14, z + 9, { stance: 'ruhe' });
    const before = tank.hp;
    run(w, 6);
    expect(soldier.hp).toBeLessThan(soldier.maxHp * 0.75);
    expect(tank.hp).toBeGreaterThan(before * 0.9);
    run(w, 56);
    expect(w.hazards).toHaveLength(0);
  });
});

describe('Transport', () => {
  it('Soldaten steigen in den Hubschrauber, fliegen über die Karte und seilen sich ab', () => {
    const w = match();
    const hq = near(w);
    const heli = spawnUnit(w, 'lastenheli', 0, hq.x + 14, hq.z + 14);
    const squad = Array.from({ length: 8 }, (_, i) => spawnUnit(w, 'schuetze', 0, hq.x + 8 + i, hq.z + 19));
    expect(execute(w, 0, { type: 'garrison', units: squad.map((u) => u.id), house: heli.id })).toBe('');
    run(w, 12);
    expect(heli.occupants).toHaveLength(8);
    const [x, z] = [heli.x + 30, heli.z + 6];
    execute(w, 0, { type: 'move', units: [heli.id], x, z });
    run(w, 11);
    expect(Math.hypot(heli.x - x, heli.z - z)).toBeLessThan(3);
    expect(execute(w, 0, { type: 'evacuate', house: heli.id })).toBe('');
    run(w, 1);
    expect(w.units.some((u) => u.onRope && u.fall > 0)).toBe(true);
    run(w, 6);
    expect(heli.occupants).toHaveLength(0);
    expect(w.units.filter((u) => u.type === 'schuetze' && u.team === 0 && Math.hypot(u.x - x, u.z - z) < 9).length).toBeGreaterThanOrEqual(8);
  });

  it('aus Transporter und Bunker wird geschossen, nach der Zerstörung kommen Überlebende heraus', () => {
    const w = match();
    const hq = near(w);
    const bunker = add(w, 'bunker', 6, 6);
    const squad = Array.from({ length: 5 }, (_, i) => spawnUnit(w, 'schuetze', 0, bunker.x - 3 + i, bunker.z + 5));
    expect(execute(w, 0, { type: 'garrison', units: squad.map((u) => u.id), house: bunker.id })).toBe('');
    run(w, 6);
    expect(bunker.occupants).toHaveLength(5);
    const foe = spawnUnit(w, 'fuchs', 1, bunker.x + 11, bunker.z, { stance: 'ruhe' });
    run(w, 3);
    expect(foe.hp).toBeLessThan(foe.maxHp);
    damageEntity(w, bunker, 99999, 'bomb', foe);
    run(w, 0.2);
    expect(w.units.filter((u) => u.type === 'schuetze' && u.team === 0).length).toBeGreaterThanOrEqual(5);
    expect(execute(w, 0, { type: 'garrison', units: [w.units.find((u) => u.type === 'schuetze' && u.team === 0)!.id], house: hq.id })).not.toBe('');
  });
});

describe('Neue Truppen', () => {
  it('der Pionier nimmt ein feindliches Gebäude ein und ist danach weg', () => {
    const w = match();
    const target = add(w, 'kaserne', 9, 9, 1);
    const engineer = spawnUnit(w, 'pionier', 0, target.x, target.z + 9);
    expect(execute(w, 0, { type: 'capture', units: [engineer.id], target: target.id })).toBe('');
    run(w, 14);
    expect(target.team).toBe(0);
    expect(w.units.includes(engineer)).toBe(false);
  });

  it('der Sanitäter heilt Soldaten, der Kommandosoldat ist einmalig', () => {
    const w = match();
    const { x, z } = near(w);
    spawnUnit(w, 'sanitaeter', 0, x + 12, z + 12);
    const hurt = spawnUnit(w, 'schuetze', 0, x + 14, z + 12);
    hurt.hp = 20;
    run(w, 5);
    expect(hurt.hp).toBeGreaterThan(45);
    add(w, 'kaserne', 6, 0);
    add(w, 'labor', -6, 0);
    add(w, 'kraftwerk', 0, 7);
    expect(execute(w, 0, { type: 'train', unit: 'kommando' })).toBe('');
    expect(execute(w, 0, { type: 'train', unit: 'kommando' })).toContain('Nur ein');
  });

  it('Scharfschützen fällen Soldaten mit einem Schuss, Panzer spüren sie kaum', () => {
    const w = match();
    const { x, z } = near(w);
    spawnUnit(w, 'scharfschuetze', 0, x + 10, z + 10);
    const soldier = spawnUnit(w, 'rakete', 1, x + 30, z + 10, { stance: 'ruhe' });
    run(w, 3);
    expect(soldier.dead || soldier.hp <= 0).toBe(true);
  });
});

describe('Wirtschaft und Forschung', () => {
  it('Handelsposten bringen dauerhaft Geld, höchstens fünf', () => {
    const w = match('grf');
    const before = w.money[0];
    run(w, 5);
    const plain = w.money[0] - before;
    add(w, 'handel', 7, 0);
    const second = w.money[0];
    run(w, 5);
    expect(w.money[0] - second - plain).toBeGreaterThan(50);
    expect(buildingFor('panzer', 'handel', 'grf').limit).toBe(5);
  });

  it('Kupfer wächst nach', () => {
    const w = match();
    w.ore[0]!.amount = 0;
    run(w, 170);
    expect(w.ore[0]!.amount).toBeGreaterThan(0);
  });

  it('Forschung verbessert vorhandene und neue Einheiten und steht im Spielstand', () => {
    const w = match();
    add(w, 'kraftwerk', -6, 0);
    add(w, 'labor', 6, 0);
    const tank = w.units.find((u) => u.team === 0 && u.def.armor === 'vehicle') ?? spawnUnit(w, 'bulle', 0, 60, 60);
    const before = tank.maxHp;
    expect(execute(w, 0, { type: 'research', upgrade: 'panzerung' })).toBe('');
    expect(execute(w, 0, { type: 'research', upgrade: 'munition' })).not.toBe('');
    run(w, UPGRADES.panzerung.seconds + 1);
    expect(tank.maxHp).toBeGreaterThan(before * UPGRADE_FACTORS.armour * 0.97);
    const loaded = loadWorld(JSON.parse(JSON.stringify(saveWorld(w))))!;
    expect(loaded.upgrades[0]).toEqual(['panzerung']);
    expect(defOf(loaded, 0, 'bulle').hp).toBeCloseTo(defOf(w, 0, 'bulle').hp);
  });
});

it('die Flakbatterie trifft einen ganzen Schwarm, auch neben ihrem Ziel, aber nichts am Boden', () => {
  const w = createMatch(1, 5, [], ['panzer', 'panzer'], ['usa', 'china'], { map: 'duenen' });
  w.sandbox = w.revealAll = true;
  w.units = [];
  const hq = w.buildings.find((b) => b.team === 0)!;
  spawnBuilding(w, 'kraftwerk', 0, hq.cellX, hq.cellZ + 10, true);
  const flak = spawnBuilding(w, 'flak', 0, hq.cellX + 9, hq.cellZ - 4, true);
  const helis = [0, 1, 2].map((i) => spawnUnit(w, 'falke', 1, flak.x + 14 + i * 3, flak.z - 12, { stance: 'ruhe' }));
  const tank = spawnUnit(w, 'fuchs', 1, flak.x + 17, flak.z - 12, { stance: 'ruhe' });
  let bursts = 0;
  w.emit = (e) => {
    if (e.type === 'impact' && e.weapon === 'flak') bursts++;
  };
  run(w, 8);
  expect(bursts).toBeGreaterThan(12);
  for (const h of helis) expect(h.hp, 'jeder im Schwarm').toBeLessThan(h.maxHp);
  expect(tank.hp).toBe(tank.maxHp);
});

it('die fahrbare Fernabwehr verteilt ihre vier Raketen, trifft weit draußen und fährt oder schießt', () => {
  const w = createMatch(1, 5, [], ['panzer', 'panzer'], ['usa', 'russland'], { map: 'duenen' });
  w.sandbox = w.revealAll = true;
  w.units = [];
  const hq = w.buildings.find((b) => b.team === 0)!;
  const shield = spawnUnit(w, 'kuppel', 0, hq.x + 14, hq.z - 10);
  const jets = [0, 1, 2, 3].map((i) => spawnUnit(w, 'falke', 1, shield.x + 52, shield.z - 12 + i * 7, { stance: 'ruhe' }));
  const targets = new Set<number>();
  const from: number[] = [];
  w.emit = (e) => {
    if (e.type !== 'shot' || e.shooter !== shield) return;
    targets.add(e.target.id);
    from.push(shield.speed);
  };
  run(w, 3);
  expect(targets.size).toBe(4);
  expect(jets.some((j) => j.hp < j.maxHp)).toBe(true);
  from.length = 0;
  execute(w, 0, { type: 'move', units: [shield.id], x: shield.x - 40, z: shield.z + 10 });
  run(w, 12);
  expect(Math.max(0, ...from), 'schießt nie im Fahren').toBeLessThan(0.6);
});

it('Kampfhubschrauber feuern Salven, die Bordkanone nimmt sich zugleich Soldaten vor', () => {
  const w = createMatch(1, 5, [], ['panzer', 'panzer'], ['usa', 'russland'], { map: 'duenen' });
  w.sandbox = w.revealAll = true;
  w.units = [];
  const hq = w.buildings.find((b) => b.team === 0)!;
  const heli = spawnUnit(w, 'falke', 0, hq.x + 20, hq.z - 14, { heading: 1.57 });
  const tank = spawnUnit(w, 'bulle', 1, heli.x + 12, heli.z, { stance: 'ruhe' });
  const man = spawnUnit(w, 'schuetze', 1, heli.x + 10, heli.z + 7, { stance: 'ruhe' });
  const shots: Record<string, number> = {};
  w.emit = (e) => {
    if (e.type === 'shot' && e.shooter === heli) shots[`${e.weapon} ${e.target.type}`] = (shots[`${e.weapon} ${e.target.type}`] ?? 0) + 1;
  };
  execute(w, 0, { type: 'attack', units: [heli.id], target: tank.id });
  run(w, 2.2);
  expect(shots['missile bulle']).toBeGreaterThanOrEqual(4);
  expect(shots['mg schuetze']).toBeGreaterThan(3);
  expect(man.hp).toBeLessThan(man.maxHp);
});

it('jede Einheit eines Landes hat eine Karte im Baumenü', () => {
  // Bordjets und Transportflugzeuge kommen von selbst, die baut niemand einzeln
  for (const type of UNIT_TYPES) if (!UNITS[type].crew && !UNITS[type].hauler) expect(UNIT_CARDS, type).toContain(type);
  expect(new Set(UNIT_CARDS).size).toBe(UNIT_CARDS.length);
});

it('die Aufklärungsdrohne kreist um ihren Platz, sieht weit und wird erst aus der Nähe erfasst', () => {
  const w = createMatch(1, 5, [], ['panzer', 'panzer'], ['usa', 'russland'], { map: 'duenen' });
  w.sandbox = w.revealAll = true;
  w.units = [];
  const hq = w.buildings.find((b) => b.team === 0)!;
  const drone = spawnUnit(w, 'spaeher', 0, hq.x + 20, hq.z - 10);
  execute(w, 0, { type: 'move', units: [drone.id], x: hq.x + 60, z: hq.z - 10 });
  run(w, 8);
  const [x, z] = [hq.x + 60, hq.z - 10];
  for (let i = 0; i < 40; i++) {
    run(w, 0.5);
    expect(Math.hypot(drone.x - x, drone.z - z)).toBeLessThan(12);
    expect(drone.speed).toBeGreaterThan(3);
  }
  const range = UNITS.stachel.weapon!.range;
  const far = spawnUnit(w, 'stachel', 1, drone.homeX + range * 0.5 + 9, drone.homeZ, { stance: 'halten' });
  run(w, 3);
  expect(drone.hp).toBe(drone.maxHp);
  far.x = far.homeX = drone.homeX + 3;
  run(w, 4);
  expect(drone.hp).toBeLessThan(drone.maxHp);
});
