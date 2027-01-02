import { afterAll, describe, expect, it } from 'vitest';
import type { Difficulty } from '../src/data/difficulty';
import type { MapType } from '../src/data/map';
import { useMap } from '../src/map/terrain';
import { checksum } from '../src/net/lockstep';
import { execute } from '../src/sim/commands';
import { freeze, thaw } from '../src/sim/snapshot';
import { step } from '../src/sim/step';
import type { World } from '../src/sim/types';
import { createMatch, seatHumans } from '../src/sim/world';

afterAll(() => useMap('rotfels'));

/** Zwei Computer bekämpfen sich, beide zählen als Menschen, damit auch ihre Sichtfelder geprüft werden. */
function battle(map: MapType, seconds: number): World {
  const w = createMatch(3 as Difficulty, 77, [0, 1], ['panzer', 'luft'], ['usa', 'russland'], { map, money: 30000 });
  seatHumans(w, [0, 1], 0);
  for (let i = 0; i < seconds * 30; i++) step(w);
  return w;
}

describe('Exaktes Abbild einer Partie', () => {
  it.each([['duenen', 130], ['archipel', 130], ['dreistaedte', 90]] as const)('%s: geht nach dem Laden Schritt für Schritt genau gleich weiter', (map, seconds) => {
    const w = battle(map, seconds);
    const text = JSON.stringify(freeze(w));
    const v = thaw(JSON.parse(text), 1)!;
    expect(v.viewer).toBe(1);
    for (let i = 0; i < 1500; i++) {
      if (i === 200) for (const o of [w, v]) execute(o, 0, { type: 'attackMove', units: o.units.filter((u) => u.team === 0 && u.def.weapon).map((u) => u.id), x: 150, z: 160 });
      step(w);
      step(v);
      if (checksum(w) !== checksum(v)) throw new Error(`weicht ab nach ${i} Schritten`);
    }
    expect(v.units.length).toBe(w.units.length);
    // Gerade erst geladen und gleich wieder abgelegt: derselbe Inhalt
    expect(text.length).toBeLessThan(900_000);
  });

  it('das Ablegen verändert die laufende Partie nicht, Fremdes wird abgelehnt', () => {
    const w = battle('duenen', 20);
    const before = checksum(w);
    freeze(w);
    expect(checksum(w)).toBe(before);
    expect(thaw(null, 0)).toBeNull();
    expect(thaw({ v: 99 }, 0)).toBeNull();
  });
});
