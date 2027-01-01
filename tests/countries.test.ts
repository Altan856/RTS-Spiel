import { hasBuildingType } from '../src/data/generals';
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { COUNTRIES, COUNTRY_TYPES } from '../src/data/countries';
import { hasUnit, unitFor } from '../src/data/generals';
import { SPEEDS, START_MONEY } from '../src/data/match';
import { TEAM_COLOR_TYPES } from '../src/data/teamColors';
import { BUILDING_TYPES, type BuildingType } from '../src/data/buildings';
import { ROLES } from '../src/data/names';
import { UNIT_TYPES, UNITS } from '../src/data/units';
import { execute } from '../src/sim/commands';
import { loadWorld, saveWorld } from '../src/sim/save';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

describe('Länder', () => {
  it('bringen alle eigenen Modelle mit', () => {
    for (const c of COUNTRY_TYPES) {
      const { look, special } = COUNTRIES[c];
      if (!look) continue;
      for (const type of [...BUILDING_TYPES, ...UNIT_TYPES]) {
        // Mauer und Abfangpanzer sehen bei allen gleich aus, nur der Streifen hat die Farbe der Seite
        if (type === 'mauer' || type === 'schirm') {
          expect(existsSync(`src/assets/models/${type}.glb`), type).toBe(true);
          continue;
        }
        if (type in UNITS && UNITS[type as keyof typeof UNITS].special && !['koloss', 'adler', 'hagel'].includes(type)) continue;
        if (type in UNITS && UNITS[type as keyof typeof UNITS].crew) continue;
        if (!hasBuildingType(type as BuildingType, c)) continue;
        for (const end of ['.glb', '-farbe.webp', '-relief.webp']) {
          expect(existsSync(`src/assets/models/${look}-${type}${end}`), `${look}-${type}${end}`).toBe(true);
        }
      }
      expect(existsSync(`src/assets/models/${special}.glb`) || existsSync(`src/assets/models/${look}-${special}.glb`)).toBe(true);
    }
  });

  it('jedes Land hat seine Spezialeinheit für sich allein, und sie trifft', () => {
    for (const c of COUNTRY_TYPES) {
      const { special } = COUNTRIES[c];
      if (!special) continue;
      for (const other of COUNTRY_TYPES) if (other !== c) expect(hasUnit('panzer', special, other), `${special} bei ${other}`).toBe(false);
      const w = createMatch(1, 5, [], ['panzer', 'panzer'], [c, 'syndikat']);
      expect(hasUnit('panzer', special, c), special).toBe(true);
      w.units.length = 0;
      w.revealAll = true;
      const hero = spawnUnit(w, special, 0, 84, 160, { heading: 0 });
      const target = spawnUnit(w, 'koloss', 1, 84, 171, { stun: 90 });
      hero.maxHp = hero.hp = 1e6;
      run(w, 14);
      expect(target.hp, special).toBeLessThan(target.maxHp);
    }
  });

  it('Laser- und Railgun-Türme holen auch Flugzeuge vom Himmel', () => {
    for (const c of ['europa', 'japan'] as const) {
      const w = createMatch(1, 5, [], ['panzer', 'panzer'], [c, 'usa']);
      w.units.length = 0;
      w.revealAll = true;
      const hq = w.buildings.find((b) => b.team === 0)!;
      spawnBuilding(w, 'kraftwerk', 0, Math.round(hq.x / 2) - 8, Math.round(hq.z / 2), true);
      const tower = spawnBuilding(w, 'turm', 0, Math.round(hq.x / 2) + 8, Math.round(hq.z / 2), true);
      const heli = spawnUnit(w, 'falke', 1, tower.x + 9, tower.z, { stun: 90 });
      run(w, 12);
      expect(heli.hp, c).toBeLessThan(heli.maxHp);
    }
  });

  it('Fahrzeuge und Flugzeuge heißen in jedem Land anders', () => {
    for (const type of Object.keys(ROLES) as (keyof typeof UNITS)[]) {
      const names = COUNTRY_TYPES.map((c) => unitFor('panzer', type, c).name);
      expect(new Set(names).size, type).toBe(names.length);
      for (const c of COUNTRY_TYPES) if (c !== 'syndikat') expect(unitFor('panzer', type, c).role, `${type} ${c}`).toBeTruthy();
    }
  });

  it('China baut schneller und hat als Einziges die Feuerwalze', () => {
    const [china, base] = [unitFor('luft', 'fuchs', 'china'), unitFor('luft', 'fuchs')];
    expect(china.buildTime).toBeLessThan(base.buildTime);
    expect(hasUnit('panzer', 'walze', 'china')).toBe(true);
    expect(hasUnit('panzer', 'walze', 'usa')).toBe(false);
    expect(hasUnit('panzer', 'drohne', 'china')).toBe(false);
  });

  it('die Feuerwalze verbrennt ganze Trupps, kommt gegen Flugzeuge aber nicht an', () => {
    const w = createMatch(1, 5, [], ['panzer', 'panzer'], ['china', 'usa']);
    w.units.length = 0;
    w.revealAll = true;
    const flame = spawnUnit(w, 'walze', 0, 80, 172);
    const men = [0, 1, 2, 3].map((i) => spawnUnit(w, 'rakete', 1, 86 + (i % 2) * 1.2, 171 + i * 0.8));
    const drone = spawnUnit(w, 'drohne', 1, 84, 176, { stun: 90 });
    run(w, 5);
    expect(men.filter((u) => u.dead).length).toBeGreaterThanOrEqual(3);
    expect(flame.dead).toBe(false);
    expect(drone.hp).toBe(drone.maxHp);
  });
});

describe('Einstellungen vor dem Gefecht', () => {
  it('Startgeld gilt für beide Seiten, Farben und Tempo stehen im Spielstand', () => {
    const w = createMatch(1, 5, [1], ['luft', 'panzer'], ['usa', 'china'], { money: 20000, colors: ['gruen', 'lila'], speed: 1.4 });
    expect(w.money).toEqual([20000, 20000]);
    const loaded = loadWorld(JSON.parse(JSON.stringify(saveWorld(w))))!;
    expect(loaded.colors).toEqual(['gruen', 'lila']);
    expect(loaded.speed).toBe(1.4);
    expect(loaded.countries).toEqual(['usa', 'china']);
  });

  it('der Computer gibt auch viel Startgeld aus', () => {
    const w = createMatch(1, 5, [1], ['luft', 'panzer'], ['usa', 'china'], { money: 50000 });
    run(w, 150);
    expect(w.buildings.filter((b) => b.team === 1).length).toBeGreaterThan(6);
    expect(execute(w, 0, { type: 'train', unit: 'bulldozer' })).toBe('');
  });

  it('die Listen sind brauchbar', () => {
    expect(TEAM_COLOR_TYPES.length).toBeGreaterThanOrEqual(6);
    expect(Math.min(...START_MONEY)).toBeGreaterThan(4000);
    expect(SPEEDS.some((s) => s.factor === 1)).toBe(true);
  });
});
