import { describe, expect, it } from 'vitest';
import { armyLeft } from '../src/sim/battle';
import { armyNext } from '../src/ai/army';
import { BATTLE } from '../src/data/battle';
import { destroy } from '../src/sim/combat';
import { createMatch, spawnUnit } from '../src/sim/world';
import type { AttackGroup, GameEvent, World } from '../src/sim/types';
import { run } from './helpers';

const field = (map: 'rotfels' | 'ozean', size: 'klein' | 'mittel' | 'gross', difficulty: 0 | 3 | 4 = 4): World =>
  createMatch(difficulty, 7, [1], ['panzer', 'artillerie'], ['usa', 'russland'], { map, battle: size });
const fighters = (w: World, team: number): number => w.units.filter((u) => u.team === team && !u.dead && !u.flight).length;

describe('Feldschlacht', () => {
  it('beide Seiten stehen mit der gewählten Größe bereit, ohne Bulldozer und ohne Geld', () => {
    for (const size of ['klein', 'mittel', 'gross'] as const) {
      const w = field('rotfels', size);
      expect(fighters(w, 0)).toBe(BATTLE.sizes[size].troops);
      expect(fighters(w, 1)).toBe(BATTLE.sizes[size].troops);
      expect(w.units.some((u) => u.type === 'bulldozer')).toBe(false);
      expect(w.money[0]).toBe(0);
      expect(w.units.filter((u) => u.team === 0 && u.flight)).toHaveLength(BATTLE.sizes[size].jets);
    }
    expect(fighters(field('rotfels', 'mittel', 0), 1)).toBeLessThan(BATTLE.sizes.mittel.troops * 0.75);
  });

  it('der Gegner marschiert in Formation auf, hält, feuert und rückt dann vor', () => {
    const w = field('rotfels', 'klein');
    const seen: GameEvent[] = [];
    w.emit = (e) => seen.push(e);
    const stages: AttackGroup['stage'][] = [];
    for (let t = 0; t < 130 && !w.result; t++) {
      run(w, 1);
      const g = w.ai[1]!.groups[0];
      if (g && stages.at(-1) !== g.stage) stages.push(g.stage);
      if (g?.stage === 'aufmarsch') expect(w.units.filter((u) => g.units.includes(u.id) && !u.def.jet).every((u) => u.formation)).toBe(true);
    }
    expect(stages.slice(0, 4)).toEqual(['anmarsch', 'aufmarsch', 'feuer', 'vorruecken']);
    expect(seen.filter((e) => e.type === 'army').length).toBeGreaterThanOrEqual(1);
  });

  it('einmal kommt Verstärkung, danach ist die Armee geschlagen', () => {
    const w = field('rotfels', 'klein');
    const kill = (): void => w.units.filter((u) => u.team === 1 && !u.flight && !u.dead).forEach((u) => destroy(w, u, null));
    kill();
    run(w, 0.2);
    expect(w.result).toBe(0);
    expect(fighters(w, 1)).toBe(Math.round(25 * BATTLE.reserve.share));
    expect(armyLeft(w, true)).toBeGreaterThan(0.1);
    kill();
    run(w, 0.2);
    expect(w.result).toBe(1);
  });

  it('auf Inselkarten kämpfen Flotten, der Träger des Gegners läuft mit Geleit aus', () => {
    const w = field('ozean', 'mittel');
    expect(w.units.every((u) => u.def.armor === 'ship' || u.def.crew)).toBe(true);
    run(w, 50);
    const ship = w.units.find((u) => u.team === 1 && u.def.squadron)!;
    expect(ship.order).toBe('move');
    expect(w.units.filter((u) => u.escort?.ship === ship.id).length).toBeGreaterThanOrEqual(3);
  });
});

describe('Armeen im normalen Gefecht', () => {
  it('die zweite und dann jede dritte Welle ist eine Armee, auf Leicht nie', () => {
    const w = createMatch(3, 7, [1], [null, null], ['usa', 'russland'], { map: 'rotfels' });
    const ai = w.ai[1]!;
    expect([0, 1, 2, 3, 4, 5].map((n) => armyNext(w, { ...ai, waves: n }))).toEqual([false, true, false, false, true, false]);
    w.difficulty = 0;
    expect(armyNext(w, { ...ai, waves: 2 })).toBe(false);
  });

  it('geht es schief, decken gesunde Panzer den Rückzug der anderen', () => {
    const w = field('rotfels', 'klein');
    w.units.filter((u) => u.flight).forEach((u) => destroy(w, u, null));
    while (w.ai[1]!.groups[0]?.stage !== 'aufmarsch' && w.time < 110) run(w, 0.5);
    const g = w.ai[1]!.groups[0]!;
    const mine = w.units.filter((u) => g.units.includes(u.id));
    const at = { x: mine.reduce((s, u) => s + u.x, 0) / mine.length, z: mine.reduce((s, u) => s + u.z, 0) / mine.length };
    for (let i = 0; i < 40; i++) spawnUnit(w, 'koloss', 0, at.x + 14 + (i % 4) * 2, at.z + (i - 20) * 0.9);
    let covered = false;
    for (let t = 0; t < 20 && !covered; t++) {
      run(w, 0.5);
      covered = w.ai[1]!.groups.some((o) => o.stage === 'rueckzug');
    }
    expect(covered).toBe(true);
    expect(w.units.filter((u) => u.team === 1 && !u.dead && u.order === 'move').length).toBeGreaterThan(0);
  });
});
