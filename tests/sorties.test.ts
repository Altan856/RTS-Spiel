import { describe, expect, it } from 'vitest';
import { SORTIE_RULES, SORTIES } from '../src/data/sorties';
import { UNITS } from '../src/data/units';
import { WORLD } from '../src/map/terrain';
import { execute } from '../src/sim/commands';
import { cornerOf } from '../src/sim/sorties';
import type { PowerType } from '../src/data/powers';
import type { World } from '../src/sim/types';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

const match = (): World => {
  const w = createMatch(1, 3, [], ['luft', 'panzer'], ['usa', 'china'], { map: 'duenen' });
  w.units.length = 0;
  w.revealAll = true;
  return w;
};
const call = (w: World, power: PowerType, x: number, z: number, level = 1): void => {
  w.careers[0].levels[power] = level;
  w.cooldowns[0][power] = 0;
  expect(execute(w, 0, { type: 'power', power, x, z })).toBe('');
};
const planes = (w: World) => w.units.filter((u) => u.sortie);

describe('Flugzeuge der Generalsfähigkeiten', () => {
  it('kommen von der eigenen Kartenecke, werfen über dem Ziel ab und verschwinden', () => {
    const w = match();
    const [cx, cz] = cornerOf(w, 0);
    const [x, z] = [WORLD * 0.6, WORLD * 0.45];
    const foe = spawnUnit(w, 'koloss', 1, x, z, { stance: 'ruhe' });
    call(w, 'luft', x, z, 2);
    expect(planes(w)).toHaveLength(SORTIE_RULES.jets);
    for (const p of planes(w)) expect(Math.hypot(p.x - cx, p.z - cz)).toBeLessThan(12);
    run(w, 1);
    expect(foe.hp).toBe(foe.maxHp);
    run(w, Math.hypot(x - cx, z - cz) / SORTIES.jet.speed + 1.5);
    expect(foe.hp).toBeLessThan(foe.maxHp);
    run(w, 12);
    expect(planes(w)).toHaveLength(0);
    expect(w.kills[1]).toBe(0);
    expect(w.losses[0]).toBe(0);
  });

  it('Flugabwehr kann sie abschießen, dann fällt nichts', () => {
    // Ein abgeschossenes Flugzeug kann auf das Ziel stürzen. Das darf vorkommen, aber nicht die Regel sein, deshalb vier Läufe
    let alive = 0;
    for (let seed = 0; seed < 4; seed++) {
      const w = match();
      for (let i = 0; i < seed; i++) w.rng.next();
      const [x, z] = [WORLD * 0.62, WORLD * 0.42];
      const hq = w.buildings.find((b) => b.team === 1)!;
      spawnBuilding(w, 'kraftwerk', 1, hq.cellX - 8, hq.cellZ, true);
      const target = spawnUnit(w, 'koloss', 1, x, z, { stance: 'ruhe' });
      for (let i = 0; i < 6; i++) spawnUnit(w, 'stachel', 1, x - 26 + i * 4, z + 14, { stance: 'frei' });
      call(w, 'drop', x, z, 3);
      run(w, 25);
      expect(w.losses[0]).toBeGreaterThan(0);
      expect(w.units.filter((u) => u.team === 0 && u.def.armor === 'infantry').length).toBeLessThan(11);
      if (!target.dead) alive++;
    }
    expect(alive).toBeGreaterThanOrEqual(3);
  });

  it('der Transporter setzt Fallschirmjäger ab, die danach kämpfen können', () => {
    const w = match();
    call(w, 'drop', WORLD / 2, WORLD / 2, 1);
    run(w, 1);
    expect(w.units.filter((u) => u.def.armor === 'infantry')).toHaveLength(0);
    run(w, 22);
    const landed = w.units.filter((u) => u.team === 0 && u.def.armor === 'infantry');
    expect(landed).toHaveLength(4);
    for (const u of landed) {
      expect(u.fall).toBeLessThanOrEqual(0);
      expect(Math.hypot(u.x - WORLD / 2, u.z - WORLD / 2)).toBeLessThan(14);
    }
  });

  it('hören auf keine Befehle', () => {
    const w = match();
    call(w, 'luft', WORLD / 2, WORLD / 2);
    const [p] = planes(w);
    execute(w, 0, { type: 'move', units: [p!.id], x: 20, z: 20 });
    execute(w, 0, { type: 'stop', units: [p!.id] });
    run(w, 0.5);
    expect(p!.flight!.phase).toBe('fly');
    expect(p!.sortie).not.toBeNull();
  });
});

describe('Schiffsgeschütze', () => {
  it('jedes Rohr einer Salve feuert von seiner eigenen Stelle', () => {
    for (const type of ['zerstoerer', 'schlachtschiff', 'kreuzer'] as const) {
      const { mounts, weapon, fightAt } = UNITS[type];
      for (const { weapon: g } of [...(mounts ?? []), { weapon: weapon! }]) if (g.tubes) expect(new Set(g.tubes).size).toBe(g.burst!.count);
      // Sie fährt so nah heran, dass auch die Nebengeschütze treffen
      for (const m of mounts ?? []) if (m.part === 'geschuetz') expect(m.weapon.range).toBeGreaterThan(fightAt!);
    }
  });
});
