import { describe, expect, it } from 'vitest';
import { hullEnds, hullOutline, toLine } from '../src/core/hull';
import { UNITS, type UnitType } from '../src/data/units';
import { splash, stepProjectiles } from '../src/sim/combat';
import { createMatch, spawnUnit } from '../src/sim/world';

const SHIPS = (Object.keys(UNITS) as UnitType[]).filter((t) => UNITS[t].armor === 'ship');

describe('Auswahl von Schiffen', () => {
  it.each(SHIPS)('%s: Bug, Mitte und Heck zählen zum Schiff, daneben nicht', (type) => {
    const w = createMatch(1, 3, [], [null, null], ['usa', 'russland'], { map: 'inseln' });
    const u = spawnUnit(w, type, 0, 100, 100, { heading: 0.7 });
    const { width, length } = u.def.body;
    const [bow, stern] = hullEnds(u);
    const off = (along: number, aside: number): number =>
      toLine(100 + Math.sin(0.7) * along + Math.cos(0.7) * aside, 100 + Math.cos(0.7) * along - Math.sin(0.7) * aside, stern[0], stern[1], bow[0], bow[1]) - width / 2;
    for (const along of [-0.49, -0.25, 0, 0.25, 0.49]) expect(off(along * length, 0)).toBeLessThanOrEqual(0.01);
    expect(off(length * 0.7, 0)).toBeGreaterThan(0);
    expect(off(0, width)).toBeGreaterThan(0);
  });

  it('der Umriss umschließt den ganzen Rumpf', () => {
    const points = hullOutline(6, 30, 0.5);
    expect(Math.max(...points.map(([, z]) => z))).toBeCloseTo(15.5);
    expect(Math.min(...points.map(([, z]) => z))).toBeCloseTo(-15.5);
    expect(Math.max(...points.map(([x]) => x))).toBeCloseTo(3.5);
  });
});

describe('Treffer an Schiffen', () => {
  it.each(SHIPS)('%s: Explosionen an Bug und Heck richten so viel an wie in der Mitte, weit daneben nichts', (type) => {
    const loss = (along: number, aside: number): number => {
      const w = createMatch(1, 3, [], [null, null], ['usa', 'russland'], { map: 'inseln' });
      w.truce = 0;
      const u = spawnUnit(w, type, 1, 100, 100, { heading: 0.7 });
      const shooter = spawnUnit(w, 'taifun', 0, 60, 60);
      splash(w, 100 + Math.sin(0.7) * along + Math.cos(0.7) * aside, 100 + Math.cos(0.7) * along - Math.sin(0.7) * aside, 5, 100, 'ballistic', shooter);
      return u.maxHp - u.hp;
    };
    const { width, length } = UNITS[type].body;
    expect(loss(0, 0)).toBeGreaterThan(0);
    for (const end of [-0.46, 0.46]) expect(loss(end * length, 0)).toBeCloseTo(loss(0, 0));
    expect(loss(0, width / 2 + 6)).toBe(0);
    expect(loss(length / 2 + 6, 0)).toBe(0);
  });

  it('eine Fernrakete, die am Bug eines Schlachtschiffs einschlägt, macht Schaden', () => {
    const w = createMatch(1, 3, [], [null, null], ['usa', 'russland'], { map: 'inseln' });
    w.truce = 0;
    const u = spawnUnit(w, 'schlachtschiff', 1, 100, 100, { heading: 0 });
    const shooter = spawnUnit(w, 'taifun', 0, 60, 60);
    const z = 100 + u.def.body.length * 0.48;
    w.projectiles.push({ kind: 'ballistic', x: 100, y: 1, z, prevX: 100, prevY: 1, prevZ: z, startY: 1, target: u, source: shooter, targetX: 100, targetY: 1, targetZ: z, damage: 330, splash: 6.5, speed: 30, distance: 50, travelled: 50, pitch: 0, yaw: 0, tried: true, lost: false });
    stepProjectiles(w, 0.05);
    expect(u.maxHp - u.hp).toBeGreaterThan(150);
  });
});
