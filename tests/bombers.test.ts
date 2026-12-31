import { describe, expect, it } from 'vitest';
import { cruiseOf, FLIGHT } from '../src/data/airfield';
import { BOMBING } from '../src/data/bombing';
import { SHIELDS } from '../src/data/missiles';
import { SORTIES } from '../src/data/sorties';
import { UNITS } from '../src/data/units';
import { execute } from '../src/sim/commands';
import { effectFrom } from '../src/sim/combat';
import { carpet, bomberSeconds, launchSortie } from '../src/sim/sorties';
import type { Building, GameEvent, Unit, World } from '../src/sim/types';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

/** Seite 1 greift an, Seite 0 verteidigt ihre Zentrale. Ohne KI. */
function arena(seed = 7): { w: World; hq: Building; near: (type: Building['type'], dx: number, dz: number) => Building; seen: GameEvent[]; count: (t: GameEvent['type']) => number } {
  const w = createMatch(2, seed, [], ['panzer', 'panzer'], ['usa', 'china'], { map: 'duenen', money: 90000 });
  w.units = [];
  w.revealAll = true;
  const hq = w.buildings.find((b) => b.team === 0 && b.type === 'hq')!;
  hq.hp = hq.maxHp = 1e6;
  const seen: GameEvent[] = [];
  w.emit = (e) => seen.push(e);
  const near = (type: Building['type'], dx: number, dz: number): Building => {
    const b = spawnBuilding(w, type, 0, hq.cellX + dx, hq.cellZ + dz, true);
    if (type === 'abfang') b.charge = SHIELDS.abfang.stock;
    return b;
  };
  return { w, hq, near, seen, count: (t) => seen.filter((e) => e.type === t).length };
}
const power = (near: ReturnType<typeof arena>['near']): void => { for (let i = 0; i < 5; i++) near('kraftwerk', -16 + i * 5, 13); };
const wing = (w: World, hq: Building, n = 4): Unit[] => {
  const away = hq.z > 100 ? -1 : 1;
  const list = Array.from({ length: n }, (_, i) => spawnUnit(w, 'habicht', 1, hq.x - 12 + i * 8, hq.z + away * 120, { heading: away < 0 ? 0 : Math.PI }));
  execute(w, 1, { type: 'attack', units: list.map((u) => u.id), target: hq.id });
  return list;
};
const heavy = (w: World, hq: Building): Unit[] => launchSortie(w, 1, 'bomber', hq.x, hq.z, Array.from({ length: 5 }, () => carpet(w, 8, 26, 12, () => ({ kind: 'bombe', damage: 100, radius: 5 }))), bomberSeconds(w, 1, hq.x, hq.z));

describe('Bomber', () => {
  it('fliegen etwa doppelt so hoch wie Jäger, kurze Waffen reichen nicht hinauf', () => {
    expect(cruiseOf(UNITS.habicht)).toBeGreaterThan(FLIGHT.altitude * 1.7);
    expect(cruiseOf(UNITS.sperber)).toBe(FLIGHT.altitude);
    expect(SORTIES.bomber.height).toBeGreaterThan(BOMBING.ceiling);
    const { w, hq, near } = arena();
    const [u] = wing(w, hq, 1);
    const gun = near('schnellfeuer', 8, 0);
    expect(effectFrom(gun, 'gatling', u!)).toBe(0);
    expect(effectFrom(gun, 'sam', u!)).toBeGreaterThan(0);
    const jet = spawnUnit(w, 'sperber', 0, hq.x, hq.z);
    expect(effectFrom(jet, 'rocket', u!)).toBeGreaterThan(0);
  });

  it('ohne Abwehr trifft jede Bombe, die Bomben fallen sichtbar vom Flugzeug', () => {
    const { w, hq, count } = arena();
    wing(w, hq, 1);
    let falling = 0;
    for (let i = 0; i < 90; i++) {
      run(w, 0.1);
      for (const b of w.bombs) if (b.drop && b.drop.seconds > 1) falling++;
    }
    expect(falling).toBeGreaterThan(20);
    expect(count('bombHit')).toBe(12);
    expect(hq.hp).toBeLessThan(hq.maxHp - 300);
  });

  it('je dichter die Abwehr, desto weniger kommt durch, bei sehr guter fast nichts', () => {
    const through = (build: (near: ReturnType<typeof arena>['near']) => void, attack: typeof wing | typeof heavy): number => {
      let hits = 0;
      for (const seed of [3, 7, 11]) {
        const { w, hq, near, seen } = arena(seed);
        power(near);
        build(near);
        attack(w, hq);
        run(w, 19);
        hits += seen.filter((e) => e.type === 'bombHit').length;
      }
      return hits / 3;
    };
    const one = (near: ReturnType<typeof arena>['near']): void => { near('abfang', 8, 0); };
    const fortress = (near: ReturnType<typeof arena>['near']): void => {
      for (const [x, z] of [[8, 0], [-8, 0], [0, 8]] as const) near('abfang', x, z);
      for (const [x, z] of [[8, 6], [-8, 6], [8, -6], [-8, -6]] as const) near('luftabwehr', x, z);
      for (const [x, z] of [[12, 0], [-12, 0]] as const) near('flak', x, z);
      for (const [x, z] of [[4, -8], [-4, -8]] as const) near('schnellfeuer', x, z);
    };
    for (const attack of [wing, heavy] as const) {
      const [none, some, all] = [through(() => {}, attack), through(one, attack), through(fortress, attack)];
      console.log(attack === wing ? '4 Habichte' : '5 schwere Bomber', none, some, all);
      expect(some).toBeLessThan(none * 0.85);
      expect(some).toBeGreaterThan(none * 0.15);
      expect(all).toBeLessThan(none * (attack === wing ? 0.1 : 0.25));
    }
  });

  it('verlieren schon beim Anflug Leben, auch wenn die Rakete knapp danebengeht', () => {
    const { w, hq, near } = arena();
    power(near);
    for (const x of [-8, 0, 8]) near('luftabwehr', x, 8);
    const list = wing(w, hq, 4);
    const all = list.reduce((n, u) => n + u.maxHp, 0);
    let early = 0;
    for (let i = 0; i < 80 && !w.bombs.length; i++) {
      run(w, 0.1);
      early = 1 - list.reduce((n, u) => n + (u.dead ? 0 : u.hp), 0) / all;
    }
    console.log('Leben weg vor dem Abwurf', early.toFixed(2));
    expect(early).toBeGreaterThan(0.1);
  });

  it('schwer getroffen werfen sie alles ab und drehen um', () => {
    const { w, hq, count } = arena();
    const [u] = wing(w, hq, 1);
    run(w, 1);
    u!.hp = u!.maxHp * 0.3;
    run(w, 0.2);
    expect(count('jettison')).toBe(1);
    expect(w.bombs.length).toBeGreaterThan(0);
    expect(u!.flight!.ammo).toBe(0);
    const planes = heavy(w, hq);
    run(w, 3);
    const p = planes[2]!;
    p.hp = p.maxHp * 0.3;
    run(w, 0.2);
    expect(p.sortie!.broken).toBe(true);
    run(w, 40);
    expect(p.dead).toBe(true);
    expect(w.units.includes(p)).toBe(false);
  });

  it('nahe der Basis heult die Zentrale, auch ohne Warnturm', () => {
    const { w, hq, count } = arena();
    heavy(w, hq);
    for (let i = 0; i < 25 && !count('airAlert'); i++) run(w, 1);
    expect(count('airAlert')).toBeGreaterThan(0);
    expect(hq.alertUntil).toBeGreaterThan(0);
  });
});
