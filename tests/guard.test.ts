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
  w.money.fill(90000);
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
    const [x, z] = [w.buildings[0]!.x + 85, w.buildings[0]!.z - 121];
    execute(w, 0, { type: 'guard', units: [jet!.id], x, z });
    run(w, 16);
    expect(jet!.flight!.phase).toBe('fly');
    expect(Math.hypot(jet!.x - x, jet!.z - z)).toBeLessThan(GUARD.jetRadius * 1.6);
    // Ein liegen gebliebener Sammler dicht am Kreismittelpunkt: Der Jet muss erst Abstand gewinnen, sonst kreist er endlos darum
    const foe = spawnUnit(w, 'sammler', 1, x + 4, z, { stun: 1e9 });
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

  it('wer knapp außerhalb steht, wird angegriffen, wer weit weg ist, nicht', () => {
    const w = match();
    const [x, z] = [80, 172];
    const men = Array.from({ length: 3 }, (_, i) => spawnUnit(w, 'schuetze', 0, x + i * 2, z));
    execute(w, 0, { type: 'guard', units: ids(men), x, z });
    run(w, 5);
    // Harmloser Sammler: Es geht nur um die Entfernung, nicht um Gegenwehr
    const edge = spawnUnit(w, 'sammler', 1, x + GUARD.radius + GUARD.ground.rim - 2, z, { stun: 1e9 });
    const far = spawnUnit(w, 'sammler', 1, x - GUARD.radius - GUARD.ground.chase - 24, z, { stun: 1e9 });
    run(w, 12);
    expect(edge.hp).toBeLessThan(edge.maxHp);
    expect(far.hp).toBe(far.maxHp);
  });

  it('wer die Wache von draußen beschießt, wird bekämpft, danach kehrt sie zurück', () => {
    const w = match();
    const [x, z] = [80, 172];
    const men = Array.from({ length: 4 }, (_, i) => spawnUnit(w, 'bulle', 0, x - 6 + i * 4, z));
    for (const m of men) m.hp = m.maxHp = 5000;
    execute(w, 0, { type: 'guard', units: ids(men), x, z });
    run(w, 6);
    const posts = men.map((u) => [u.homeX, u.homeZ]);
    const gun = spawnUnit(w, 'haubitze', 1, x + GUARD.radius + 14, z, { stance: 'halten' });
    let gone = 0;
    for (; gone < 40 && !gun.dead; gone++) run(w, 1);
    expect(gun.dead).toBe(true);
    run(w, 14);
    men.forEach((u, i) => {
      expect(u.order).toBe('guard');
      expect(Math.hypot(u.x - posts[i]![0]!, u.z - posts[i]![1]!)).toBeLessThan(3);
    });
  });

  it('Jets sichern weiter, und schießt Flugabwehr von außerhalb, greifen sie diese an, statt weiter zu kreisen', () => {
    const w = match();
    const jets = withJets(w, ['habicht', 'habicht', 'habicht']);
    for (const j of jets) j.hp = j.maxHp = 4000;
    const [x, z] = [w.buildings[0]!.x + 85, w.buildings[0]!.z - 121];
    execute(w, 0, { type: 'guard', units: ids(jets), x, z });
    run(w, 16);
    const sam = spawnUnit(w, 'stachel', 1, x + GUARD.jetRadius + GUARD.jets.rim + 8, z, { stance: 'halten' });
    sam.hp = sam.maxHp = 600;
    // Reicht weit genug, um die kreisenden Jets zu treffen
    sam.def = { ...sam.def, sight: 90, weapon: { ...sam.def.weapon!, kind: 'sam', damage: 20, cooldown: 0.6, range: 80 } };
    run(w, 45);
    expect(sam.hp).toBeLessThan(sam.maxHp);
    expect(jets.every((j) => j.order === 'guard')).toBe(true);
    // Ein ungefährlicher Gegner an derselben Stelle bleibt unbehelligt
    const v = match();
    const calm = withJets(v, ['habicht']);
    execute(v, 0, { type: 'guard', units: ids(calm), x, z });
    run(v, 16);
    const idle = spawnUnit(v, 'sammler', 1, x + GUARD.jetRadius + GUARD.jets.rim + 8, z, { stun: 1e9 });
    run(v, 20);
    expect(idle.hp).toBe(idle.maxHp);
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

describe('Wachsamkeit und Haltung', () => {
  it('wartende Truppen greifen Bedrohungen in der Nähe an, lassen harmlose Gebäude weiter weg aber stehen', () => {
    const w = match();
    const tank = spawnUnit(w, 'bulle', 0, 92, 236);
    const foe = spawnUnit(w, 'schuetze', 1, 110, 236);
    foe.def = { ...foe.def, weapon: { ...foe.def.weapon!, range: 1 } };
    run(w, 9);
    expect(foe.dead).toBe(true);
    run(w, 8);
    expect(Math.hypot(tank.x - 92, tank.z - 236)).toBeLessThan(5);
  });

  it('wird einer von weitem beschossen, helfen die Nachbarn', () => {
    const w = match();
    const [a, b] = [spawnUnit(w, 'bulle', 0, 80, 172), spawnUnit(w, 'bulle', 0, 74, 172)];
    const gun = spawnUnit(w, 'haubitze', 1, 105, 172);
    run(w, 8);
    expect(gun.hp).toBeLessThan(gun.maxHp);
    expect(a.x + b.x).toBeGreaterThan(158);
  });

  it('„Stellung halten“ bleibt stehen, „Feuer einstellen“ schießt gar nicht', () => {
    const w = match();
    const [hold, calm] = [spawnUnit(w, 'bulle', 0, 80, 172), spawnUnit(w, 'bulle', 0, 80, 150)];
    execute(w, 0, { type: 'stance', units: [hold.id], stance: 'halten' });
    execute(w, 0, { type: 'stance', units: [calm.id], stance: 'ruhe' });
    const far = spawnUnit(w, 'sammler', 1, 100, 172, { stayPut: true, order: 'idle' });
    const near = spawnUnit(w, 'sammler', 1, 88, 150, { stayPut: true, order: 'idle' });
    run(w, 5);
    expect(Math.hypot(hold.x - 80, hold.z - 172)).toBeLessThan(1.5);
    expect(far.hp).toBe(far.maxHp);
    expect(near.hp).toBe(near.maxHp);
    execute(w, 0, { type: 'attack', units: [calm.id], target: near.id });
    run(w, 4);
    expect(near.hp).toBeLessThan(near.maxHp);
  });
});

describe('Mitdenken', () => {
  it('drei Bomber werfen auf ein schwaches Ziel nicht alle ihre Bomben ab', () => {
    const w = match();
    const jets = withJets(w, ['habicht', 'habicht', 'habicht']);
    const [x, z] = [w.buildings[0]!.x + 100, w.buildings[0]!.z - 121];
    const weak = spawnUnit(w, 'fuchs', 1, x, z);
    const next = spawnUnit(w, 'bulle', 1, x + 13, z, { stance: 'ruhe' });
    next.hp = next.maxHp = 1200;
    execute(w, 0, { type: 'attack', units: ids(jets), target: weak.id });
    let used = 0;
    for (let t = 0; t < 40 && !weak.dead; t++) run(w, 1);
    expect(weak.dead).toBe(true);
    used = jets.reduce((n, u) => n + u.def.jet!.ammo - u.flight!.ammo, 0);
    expect(used).toBeLessThanOrEqual(6);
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
