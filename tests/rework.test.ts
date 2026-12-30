import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, BUILDINGS, RETIRED_BUILDINGS } from '../src/data/buildings';
import { hasBuildingType, hasUnit } from '../src/data/generals';
import { STRIKE_VIEW } from '../src/data/powers';
import { ATOM_PRICE, SUPERWEAPON_CHARGE } from '../src/data/superweapons';
import { DEFENCES, SOLDIERS, tabOfBuilding, tabOfUnit } from '../src/data/tabs';
import { UNIT_TYPES, UNITS } from '../src/data/units';
import { cellAt } from '../src/map/terrain';
import { execute } from '../src/sim/commands';
import type { World } from '../src/sim/types';
import { createMatch, spawnBuilding } from '../src/sim/world';
import { run } from './helpers';

const match = (): World => createMatch(1, 4, [], ['panzer', 'panzer'], ['usa', 'russland'], { map: 'duenen', money: 50000 });
const home = (w: World, team: 0 | 1) => w.buildings.find((b) => b.team === team && b.type === 'hq')!;

describe('Schlankere Auswahl', () => {
  it('sechs Soldatenarten und sieben Verteidigungsanlagen', () => {
    const soldiers = UNIT_TYPES.filter((t) => UNITS[t].builtAt === 'kaserne' && !UNITS[t].special && hasUnit('panzer', t, 'usa'));
    expect(soldiers.sort()).toEqual(['moerser', 'offizier', 'rakete', 'sanitaeter', 'scharfschuetze', 'schuetze']);
    const guards = BUILDING_TYPES.filter((t) => hasBuildingType(t, 'usa') && (BUILDINGS[t].weapon || BUILDINGS[t].shelter || ['abfang', 'rampe', 'mauer'].includes(t)));
    expect(guards.sort()).toEqual(['abfang', 'bunker', 'flak', 'mauer', 'pak', 'rampe', 'turm']);
  });

  it('Ausgemustertes lässt sich nicht mehr bauen oder ausbilden', () => {
    const w = match();
    const { x, z } = home(w, 0);
    for (const building of RETIRED_BUILDINGS) expect(execute(w, 0, { type: 'build', building, x: x + 20, z })).not.toBe('');
    spawnBuilding(w, 'kaserne', 0, home(w, 0).cellX + 9, home(w, 0).cellZ, true);
    expect(execute(w, 0, { type: 'train', unit: 'pionier' })).toContain('nicht');
    expect(execute(w, 0, { type: 'train', unit: 'schuetze' })).toBe('');
  });
});

describe('Reiter der Leiste', () => {
  it('Soldaten, Fahrzeuge, Flugzeuge und Schiffe stehen getrennt', () => {
    for (const t of SOLDIERS) expect(tabOfUnit(t)).toBe('i');
    expect(tabOfUnit('bulle')).toBe('u');
    expect(tabOfUnit('sperber')).toBe('a');
    expect(tabOfUnit('zerstoerer')).toBe('s');
    for (const t of DEFENCES) expect(tabOfBuilding(t)).toBe('d');
    expect(tabOfBuilding('kaserne')).toBe('b');
  });
});

describe('Waffenzentrale', () => {
  const armed = (): World => {
    const w = match();
    const centre = spawnBuilding(w, 'waffe', 0, home(w, 0).cellX + 10, home(w, 0).cellZ, true);
    centre.charge = SUPERWEAPON_CHARGE;
    return w;
  };
  it('startet die eigene Superwaffe oder statt ihr die Atombombe, aber keine fremde', () => {
    const w = armed();
    expect(execute(w, 0, { type: 'superweapon', x: 50, z: 50, kind: 'giftsturm' })).not.toBe('');
    const before = w.money[0]!;
    expect(execute(w, 0, { type: 'superweapon', x: 50, z: 50, kind: 'atom' })).toBe('');
    expect(w.superStrikes[0]!.kind).toBe('atom');
    expect(before - w.money[0]!).toBe(ATOM_PRICE);
    // Beide teilen sich eine Ladung
    expect(execute(w, 0, { type: 'superweapon', x: 50, z: 50 })).toContain('noch nicht bereit');
  });

  it('ohne genug Vorräte bleibt die Atombombe im Silo und die Ladung erhalten', () => {
    const w = armed();
    w.money[0] = ATOM_PRICE - 1;
    expect(execute(w, 0, { type: 'superweapon', x: 50, z: 50, kind: 'atom' })).toContain('Vorräte');
    expect(execute(w, 0, { type: 'superweapon', x: 50, z: 50 })).toBe('');
  });

  it('zeigt das Ziel kurz vor bis kurz nach dem Einschlag, danach nicht mehr', () => {
    const w = armed();
    const foe = home(w, 1);
    const seen = (): boolean => w.visions[0]![cellAt(foe.x, foe.z)] === 2;
    expect(execute(w, 0, { type: 'superweapon', x: foe.x, z: foe.z, kind: 'atom' })).toBe('');
    run(w, 3);
    expect(seen()).toBe(false);
    // Vorwarnung 8 Sekunden, die Sicht beginnt `before` Sekunden früher
    run(w, 8 - 3 - STRIKE_VIEW.before + 1);
    expect(seen()).toBe(true);
    run(w, STRIKE_VIEW.before + STRIKE_VIEW.after + 2);
    expect(seen()).toBe(false);
  });
});
