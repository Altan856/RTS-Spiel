import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { planRoute } from '../src/app/paradeRoute';
import { COUNTRY_TYPES } from '../src/data/countries';
import { MAPS, type MapType } from '../src/data/map';
import { PARADE, PARADE_COLORS } from '../src/data/parade';
import { CELL, cellAt, heightAt } from '../src/map/terrain';
import { Parade } from '../src/render/parade';
import { isBlocked } from '../src/sim/pathing';
import type { World } from '../src/sim/types';
import { createMatch } from '../src/sim/world';

const match = (map: MapType): World => createMatch(1, 3, [], [null, null], ['tuerkei', 'russland'], { map });
const HELP = { people: () => ({ renderer: { draw: () => undefined }, model: { clips: {} } }), cloth: () => undefined, smoke: () => undefined } as never;

describe('Siegesparade', () => {
  it.each(Object.keys(MAPS) as MapType[])('%s: findet eine freie, trockene Strecke für Handy und Laptop', (map) => {
    const w = match(map);
    const home = { x: w.homes[0]![0] * CELL, z: w.homes[0]![1] * CELL };
    for (const tall of [true, false]) {
      const r = planRoute(w, home, tall);
      expect(r, `${map} ${tall ? 'hochkant' : 'quer'}`).not.toBeNull();
      for (let s = -20; s <= 20; s += 2) for (const a of [-3, 0, 3]) {
        const [x, z] = [r!.x + r!.dx * s - r!.dz * a, r!.z + r!.dz * s + r!.dx * a];
        expect(isBlocked(w, cellAt(x, z))).toBe(false);
        expect(heightAt(x, z)).toBeGreaterThan(0);
      }
    }
  });

  it('lässt die echte Welt unberührt und führt die Panzer durchs Bild', () => {
    const w = match('dreistaedte');
    const before = [w.units.length, w.nextId, w.rng.state, w.revealAll];
    const r = planRoute(w, { x: 100, z: 100 }, false)!;
    const show = new Parade(new THREE.Scene(), w, r, 'tuerkei', [], HELP);
    const along = (): number[] => show.world.units.filter((u) => !u.flight).map((u) => (u.x - r.x) * r.dx + (u.z - r.z) * r.dz);
    const start = along();
    for (let i = 0; i < PARADE.seconds * 30; i++) show.move(1 / 30);
    along().forEach((s, i) => expect(s - start[i]!).toBeCloseTo(PARADE.seconds * PARADE.pace, 1));
    // Am Anfang sind Truppen zu sehen, am Ende ist der letzte Panzer noch im Bild oder gerade durch
    expect(Math.min(...along())).toBeGreaterThan(-12);
    expect([w.units.length, w.nextId, w.rng.state, w.revealAll]).toEqual(before);
    show.dispose();
  });

  it('kennt Rauchfarben für jedes Land', () => {
    for (const c of COUNTRY_TYPES) expect(PARADE_COLORS[c]).toHaveLength(3);
  });
});
