import { describe, expect, it } from 'vitest';
import { execute } from '../src/sim/commands';
import type { GameEvent, Unit, World } from '../src/sim/types';
import { createMatch, isSeen, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

function field(): World {
  const w = createMatch(1, 3, [], [null, 'artillerie'], ['usa', 'russland'], { map: 'duenen' });
  w.units = [];
  w.revealAll = true;
  return w;
}
const AT = { x: 200, z: 300 };
const crowd = (w: World, n: number): Unit[] => Array.from({ length: n }, (_, i) => spawnUnit(w, 'schuetze', 0, AT.x + (i % 8) * 1.3, AT.z + Math.floor(i / 8) * 1.3));
const launchers = (w: World, n: number, target: Unit): Unit[] => {
  const list = Array.from({ length: n }, (_, i) => spawnUnit(w, 'hagel', 1, AT.x + 27, AT.z - 8 + i * 8, { heading: -1.57 }));
  execute(w, 1, { type: 'attack', units: list.map((u) => u.id), target: target.id });
  return list;
};
const lost = (men: Unit[]): number => men.reduce((n, u) => n + (u.dead ? 1 : 1 - Math.max(0, u.hp) / u.maxHp), 0);

describe('Gegen Raketensalven', () => {
  it('ein Kreis warnt rechtzeitig, die Salve geht auf diese Stelle, Soldaten laufen heraus oder liegen flach', () => {
    const w = field();
    const men = crowd(w, 40);
    const seen: GameEvent[] = [];
    w.emit = (e) => seen.push(e);
    launchers(w, 1, men[20]!);
    while (!seen.some((e) => e.type === 'salvoWarning') && w.time < 20) run(w, 0.1);
    const warning = seen.find((e) => e.type === 'salvoWarning') as Extract<GameEvent, { type: 'salvoWarning' }>;
    expect(warning.seconds).toBeGreaterThan(1.5);
    expect(men.some((u) => u.dodge)).toBe(true);
    const start = w.time;
    while (!seen.some((e) => e.type === 'impact' && e.weapon === 'salvo') && w.time < start + 10) run(w, 0.05);
    expect(w.time - start).toBeGreaterThan(1.3);
    const hits = seen.filter((e) => e.type === 'impact' && e.weapon === 'salvo') as Extract<GameEvent, { type: 'impact' }>[];
    for (const h of hits) expect(Math.hypot(h.x - warning.x, h.z - warning.z)).toBeLessThan(warning.radius + 1.5);
  });

  it('aufgelockert trifft eine Salve deutlich weniger als in enger Linie', () => {
    const loss = (shape: 'linie' | 'offen'): number => {
      const w = field();
      const men = crowd(w, 48);
      execute(w, 0, { type: 'formation', units: men.map((u) => u.id), on: true, shape });
      run(w, 14);
      // Verglichen wird nur die Aufstellung, deshalb weicht hier niemand aus
      for (const u of men) u.stance = 'halten';
      launchers(w, 3, men.reduce((a, b) => (Math.hypot(b.x - AT.x - 4, b.z - AT.z - 4) < Math.hypot(a.x - AT.x - 4, a.z - AT.z - 4) ? b : a)));
      for (let t = 0; t < 7; t += 0.5) {
        run(w, 0.5);
        for (const u of w.units) if (u.team === 1) u.hp = u.maxHp;
      }
      return lost(men);
    };
    const [tight, loose] = [loss('linie'), loss('offen')];
    expect(tight).toBeGreaterThan(4);
    expect(loose).toBeLessThan(tight * 0.65);
  });

  it('Abfangpanzer holen einen Teil der Salve herunter, je mehr desto besser, ein leeres Magazin nichts', () => {
    const arrive = (catchers: number, stock?: number): number => {
      const w = field();
      const men = crowd(w, 24);
      for (const u of men) u.stance = 'ruhe';
      for (let i = 0; i < catchers; i++) spawnUnit(w, 'schirm', 0, AT.x - 4, AT.z + 3 + i * 5, { stance: 'ruhe', ...(stock !== undefined && { shield: stock }) });
      let hits = 0;
      w.emit = (e) => void (e.type === 'impact' && e.weapon === 'salvo' && hits++);
      launchers(w, 2, men[10]!);
      run(w, 6.5);
      return hits;
    };
    const [none, one, four, empty] = [arrive(0), arrive(1), arrive(4), arrive(1, 0)];
    expect(none).toBeGreaterThanOrEqual(18);
    // Einer allein hält nie eine ganze Salve auf
    expect(one).toBeLessThan(none * 0.85);
    expect(one).toBeGreaterThan(none * 0.4);
    expect(four).toBeLessThan(none * 0.4);
    expect(empty).toBeGreaterThan(none * 0.6);
  });

  it('wer schießt, wird gesehen, und freie Artillerie antwortet von selbst', () => {
    const w = field();
    w.revealAll = false;
    const men = crowd(w, 10);
    const gun = spawnUnit(w, 'haubitze', 0, AT.x + 2, AT.z + 12);
    const busy = spawnUnit(w, 'haubitze', 0, AT.x + 2, AT.z + 20, { stance: 'halten' });
    const [foe] = launchers(w, 1, men[4]!);
    for (let t = 0; t < 12 && !gun.target; t += 0.2) run(w, 0.2);
    expect(isSeen(w, foe!, 0)).toBe(true);
    expect(gun.target).toBe(foe);
    expect(busy.target === foe && busy.helpUntil > w.time).toBe(false);
    run(w, 15);
    expect(foe!.hp).toBeLessThan(foe!.maxHp);
  });
});
