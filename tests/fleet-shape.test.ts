import { describe, expect, it } from 'vitest';
import type { Shape } from '../src/data/rules';
import { execute } from '../src/sim/commands';
import { destroy } from '../src/sim/combat';
import type { Unit, World } from '../src/sim/types';
import { createMatch, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const ids = (list: Unit[]): number[] => list.map((u) => u.id);

function fleet(shape: Shape): { w: World; ships: Unit[]; lead: Unit } {
  const w = createMatch(1, 3, [], ['luft', 'panzer'], ['tuerkei', 'china'], { map: 'ozean' });
  w.units = [];
  w.revealAll = true;
  const ships = (['schlachtschiff', 'zerstoerer', 'zerstoerer', 'kreuzer', 'kreuzer'] as const).map((t, i) => spawnUnit(w, t, 0, 240 + (i % 3) * 42, 220 - Math.floor(i / 3) * 44, { heading: i * 0.9 }));
  expect(execute(w, 0, { type: 'formation', units: ids(ships), on: true, shape })).toBe('');
  return { w, ships, lead: ships[0]! };
}
/** Lage zum Führungsschiff: quer und voraus. */
const seen = (lead: Unit, u: Unit): { aside: number; ahead: number } => {
  const h = lead.ring ?? lead.heading;
  const [dx, dz] = [u.x - lead.x, u.z - lead.z];
  return { aside: dx * Math.cos(h) - dz * Math.sin(h), ahead: dx * Math.sin(h) + dz * Math.cos(h) };
};

describe('Schiffe in Formation', () => {
  it('ordnen sich und fahren gemeinsam, ohne im Kreis zu drehen', () => {
    for (const shape of ['linie', 'kolonne', 'karree'] as const) {
      const { w, ships, lead } = fleet(shape);
      run(w, 45);
      const turned = ships.map(() => 0);
      const last = ships.map((u) => u.heading);
      execute(w, 0, { type: 'move', units: ids(ships), x: 400, z: 430 });
      for (let t = 0; t < 170; t++) {
        run(w, 0.5);
        ships.forEach((u, i) => {
          turned[i]! += Math.abs(wrap(u.heading - last[i]!));
          last[i] = u.heading;
        });
      }
      // Früher drehte das Schlachtschiff hier fünf volle Kreise
      for (const t of turned) expect(t, shape).toBeLessThan(Math.PI * 2.6);
      expect(Math.hypot(lead.x - 400, lead.z - 430), shape).toBeLessThan(30);
    }
  });

  it('Linie heißt nebeneinander, Kolonne hintereinander', () => {
    const line = fleet('linie');
    run(line.w, 50);
    for (const u of line.ships.slice(1)) expect(Math.abs(seen(line.lead, u).ahead)).toBeLessThan(26);
    const column = fleet('kolonne');
    run(column.w, 60);
    for (const u of column.ships.slice(1)) {
      expect(Math.abs(seen(column.lead, u).aside)).toBeLessThan(20);
      expect(seen(column.lead, u).ahead).toBeLessThan(-20);
    }
  });

  it('sinkt das Führungsschiff, übernimmt ein anderes, und Auflösen löst wirklich auf', () => {
    const { w, ships, lead } = fleet('linie');
    run(w, 5);
    destroy(w, lead, null);
    run(w, 1);
    const rest = ships.slice(1);
    expect(rest.filter((u) => u.leads)).toHaveLength(1);
    expect(rest.filter((u) => u.escort)).toHaveLength(3);
    execute(w, 0, { type: 'formation', units: ids(rest), on: false });
    expect(rest.every((u) => !u.escort && !u.leads && !u.formation)).toBe(true);
  });
});

describe('Verteidigung auf See', () => {
  const attack = (w: World, victim: Unit): Unit[] => {
    const foes = [0, 1, 2].map((i) => spawnUnit(w, 'zerstoerer', 1, victim.x + 62, victim.z - 20 + i * 26, { heading: -1.57 }));
    execute(w, 1, { type: 'attack', units: ids(foes), target: victim.id });
    return foes;
  };
  const fighting = (w: World, seconds: number): number => {
    const fired = new Set<number>();
    w.emit = (e) => void (e.type === 'shot' && e.shooter.team === 0 && fired.add(e.shooter.id));
    run(w, seconds);
    return fired.size;
  };

  it('wird ein Partner angegriffen, kämpfen die anderen mit und kehren danach zurück', () => {
    const { w, ships } = fleet('linie');
    run(w, 35);
    const victim = [...ships].sort((a, b) => b.x - a.x)[0]!;
    const foes = attack(w, victim);
    expect(fighting(w, 30)).toBeGreaterThanOrEqual(4);
    for (const f of foes) if (!f.dead) destroy(w, f, null);
    run(w, 45);
    const left = ships.filter((u) => !u.dead);
    expect(left.every((u) => !u.target)).toBe(true);
    expect(left.filter((u) => u.escort || u.leads).length).toBe(left.length);
  });

  it('auch während der Fahrt und ohne Formation', () => {
    const moving = fleet('linie');
    run(moving.w, 35);
    execute(moving.w, 0, { type: 'move', units: ids(moving.ships), x: 260, z: 520 });
    run(moving.w, 6);
    const foes = attack(moving.w, [...moving.ships].sort((a, b) => b.x - a.x)[0]!);
    const helped = new Set<number>();
    for (let t = 0; t < 90; t++) {
      run(moving.w, 0.5);
      for (const u of moving.ships) if (u.target) helped.add(u.id);
    }
    expect(helped.size).toBeGreaterThanOrEqual(4);
    expect(foes.filter((f) => f.dead).length).toBeGreaterThanOrEqual(2);
    // Danach geht die Fahrt weiter
    expect(moving.ships.filter((u) => !u.dead).every((u) => u.order === 'move')).toBe(true);
    const loose = fleet('linie');
    execute(loose.w, 0, { type: 'formation', units: ids(loose.ships), on: false });
    attack(loose.w, [...loose.ships].sort((a, b) => b.x - a.x)[0]!);
    expect(fighting(loose.w, 45)).toBeGreaterThanOrEqual(2);
  });
});
