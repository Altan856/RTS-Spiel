import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, LEVELS } from '../src/data/difficulty';
import { attacks, mayAttack, strikeFilter, watchFront } from '../src/ai/turns';
import { drawPlan } from '../src/ai/tactics';
import { createMatch, spawnUnit } from '../src/sim/world';

const match = (difficulty: 1 | 3) => {
  const w = createMatch(difficulty, 5, [1, 2], [null, 'panzer', 'luft'], ['usa', 'russland', 'china'], { sides: [0, 1, 1], map: 'duenen' });
  w.time = 1000;
  return w;
};

describe('Stufe „Normal“: nur eine Front zur selben Zeit', () => {
  it('es gibt vier Stufen in dieser Reihenfolge', () => {
    expect(LEVELS.map((l) => DIFFICULTIES[l].name)).toEqual(['Leicht', 'Normal', 'Erfahren', 'Hart', 'Sehr schwer']);
    expect(DIFFICULTIES[3].waveSize).toBe(DIFFICULTIES[1].waveSize);
  });

  it('solange ein Angriff läuft und in der Pause danach beginnt keiner einen zweiten, auch kein Verbündeter', () => {
    const w = match(3);
    expect(mayAttack(w, 1)).toBe(true);
    const men = [0, 1, 2].map((i) => spawnUnit(w, 'bulle', 1, 60 + i * 4, 60));
    for (const u of men) u.inWave = true;
    attacks(w, 1);
    for (const t of [1, 2] as const) expect(mayAttack(w, t)).toBe(false);
    w.time += 100;
    watchFront(w, 1);
    expect(mayAttack(w, 2)).toBe(false);
    // Angriff abgewehrt: erst nach der Pause geht es weiter
    for (const u of men) u.dead = true;
    w.time += 30;
    expect(mayAttack(w, 2)).toBe(false);
    w.time += DIFFICULTIES[3].oneFront!.pause;
    expect(mayAttack(w, 2)).toBe(true);
  });

  it('Jets und Luftschläge helfen nur dort, wo die eigenen Truppen kämpfen', () => {
    const w = match(3);
    expect(strikeFilter(w, 1)).toBeNull();
    for (let i = 0; i < 3; i++) spawnUnit(w, 'bulle', 1, 60 + i * 4, 60).inWave = true;
    attacks(w, 1);
    const allowed = strikeFilter(w, 1)!;
    expect(allowed({ x: 70, z: 70 })).toBe(true);
    expect(allowed({ x: 200, z: 200 })).toBe(false);
  });

  it('kommt nicht von zwei Seiten, auf „Hart“ schon', () => {
    const plans = (d: 1 | 3) => {
      const w = match(d);
      const men = Array.from({ length: 12 }, (_, i) => spawnUnit(w, 'bulle', 1, 60 + i * 3, 60));
      return new Set(Array.from({ length: 60 }, () => drawPlan(w, 1, w.ai[1]!, men, w.buildings[0]!)));
    };
    const calm = plans(3);
    for (const p of ['zange', 'ablenkung', 'doppelschlag'] as const) expect(calm.has(p)).toBe(false);
    expect(plans(1).has('zange')).toBe(true);
  });
});
