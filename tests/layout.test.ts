import { afterEach, expect, it } from 'vitest';
import { LAYOUT, TEST_TOOLS } from '../src/data/testTools';
import { CELL, WORLD } from '../src/map/terrain';
import { damageEntity } from '../src/sim/combat';
import { execute } from '../src/sim/commands';
import { captureLayout, fitLayout, type Layout } from '../src/sim/layout';
import { canPlace } from '../src/sim/placement';
import { loadWorld, saveWorld } from '../src/sim/save';
import type { Building, World } from '../src/sim/types';
import { buildingDefOf, createMatch, spawnBuilding } from '../src/sim/world';
import { run } from './helpers';

afterEach(() => void (TEST_TOOLS.layouts = true));

const match = (seed = 3, money = 5000): World => createMatch(1, seed, [], ['panzer', 'panzer'], ['usa', 'russland'], { map: 'duenen', money, truce: 0 });
const own = (w: World): Building[] => w.buildings.filter((b) => b.team === 0 && !b.dead);
const hq = (w: World): Building => own(w).find((b) => b.type === 'hq')!;

/** Kleine Basis rund um das Hauptquartier, dazu eine Mauer mit Tor. */
function base(w: World): void {
  const { x, z } = hq(w);
  for (const type of ['kraftwerk', 'raffinerie', 'kaserne', 'fabrik', 'labor'] as const) {
    const { size } = buildingDefOf(w, 0, type);
    search: for (let r = 14; r < 60; r += 2) for (let a = 0; a < 16; a++) {
      const [px, pz] = [Math.round((x + Math.sin(a / 2.55) * r) / CELL) * CELL + (size % 2) * (CELL / 2), Math.round((z + Math.cos(a / 2.55) * r) / CELL) * CELL + (size % 2) * (CELL / 2)];
      if (!canPlace(w, type, px, pz)) continue;
      spawnBuilding(w, type, 0, px / CELL - size / 2, pz / CELL - size / 2, true);
      break search;
    }
  }
}

it('merkt sich die Basis und baut sie im nächsten Spiel an derselben Stelle auf, mit Schulden und der Reihe nach', () => {
  const first = match();
  base(first);
  const layout = JSON.parse(JSON.stringify(captureLayout(first, 0))) as Layout;
  expect(layout.items.map((i) => i.type)).toEqual(['kraftwerk', 'raffinerie', 'kaserne', 'fabrik', 'labor']);

  const w = match(3, 1000);
  const items = fitLayout(w, 0, layout, WORLD / 2);
  expect(execute(w, 0, { type: 'layout', items })).toBe('');
  const cost = layout.items.reduce((n, i) => n + buildingDefOf(w, 0, i.type).cost, 0);
  expect(w.money[0]).toBe(1000 - cost);
  expect(w.money[0]).toBeLessThan(0);
  const at = (l: Building[]): string[] => l.filter((b) => b.type !== 'hq').map((b) => `${b.type} ${b.x} ${b.z}`).sort();
  expect(at(own(w))).toEqual(at(own(first)));
  const done: string[] = [];
  w.emit = (e) => void (e.type === 'built' && e.building.team === 0 && done.push(e.building.type));
  const seconds = layout.items.reduce((n, i) => n + buildingDefOf(w, 0, i.type).buildTime, 0);
  run(w, seconds / LAYOUT.pace + 60);
  expect(done).toEqual(layout.items.map((i) => i.type));
  // Noch einmal gedrückt: Es steht schon alles
  expect(execute(w, 0, { type: 'layout', items })).not.toBe('');
});

it('auf einem anderen Startplatz dreht sich die Basis mit und findet Platz', () => {
  const first = match();
  base(first);
  const layout = captureLayout(first, 0)!;
  let other: World | null = null;
  for (let seed = 4; seed < 40 && !other; seed++) {
    const w = createMatch(1, seed, [], ['panzer', 'panzer'], ['usa', 'russland'], { map: 'duenen', truce: 0, variety: { zones: false, events: false } } as Parameters<typeof createMatch>[5]);
    if (Math.hypot(hq(w).x - hq(first).x, hq(w).z - hq(first).z) > 100) other = w;
  }
  const w = other ?? match();
  if (!other) {
    // Gegenüber: das Hauptquartier des Gegners übernehmen
    const foe = w.buildings.find((b) => b.team === 1 && b.type === 'hq')!;
    w.buildings = w.buildings.filter((b) => b !== hq(w));
    foe.team = 0;
  }
  const items = fitLayout(w, 0, layout, WORLD / 2);
  // Gleich weit weg vom Hauptquartier wie vorher
  items.forEach((i, k) => expect(Math.hypot(i.x - hq(w).x, i.z - hq(w).z)).toBeCloseTo(Math.hypot(layout.items[k]!.x, layout.items[k]!.z), 3));
  expect(execute(w, 0, { type: 'layout', items })).toBe('');
  expect(own(w).length - 1).toBe(layout.items.length);
});

it('Schulden machen Reparatur und Beschuss nicht verrückt, und ein Spielstand behält den Bauplan', () => {
  const w = match();
  base(w);
  w.money[0] = -5000;
  const b = own(w).find((o) => o.type === 'fabrik')!;
  const foe = w.units.find((u) => u.team === 1)!;
  b.repairing = true;
  damageEntity(w, b, 100, 'cannon', foe);
  const hp = b.hp;
  expect(hp).toBeLessThan(b.maxHp);
  run(w, 20);
  expect(b.hp).toBeCloseTo(hp, 5);
  expect(w.money[0]).toBeLessThan(0);

  const fresh = match(3, 1000);
  execute(fresh, 0, { type: 'layout', items: fitLayout(fresh, 0, captureLayout(w, 0)!, WORLD / 2) });
  const again = loadWorld(JSON.parse(JSON.stringify(saveWorld(fresh))))!;
  expect(own(again).map((o) => o.plan ?? 0)).toEqual(own(fresh).map((o) => o.plan ?? 0));
});

it('Mauer und Tor kommen wieder, und ausgeschaltet ist der Befehl gesperrt', () => {
  const w = match(3, 9000);
  base(w);
  const { x, z } = hq(w);
  // Erste freie Linie vor der Basis
  let built = 'nichts frei';
  for (let d = 30; d < 80 && built; d += 4) for (const s of [1, -1]) if (built) built = execute(w, 0, { type: 'wall', lines: [[x - 14, z + d * s, x + 14, z + d * s]], gate: [x, z + d * s] });
  expect(built).toBe('');
  const layout = captureLayout(w, 0)!;
  const [walls, gates] = [layout.items.filter((i) => i.type === 'mauer').length, layout.items.filter((i) => i.gate).length];
  expect(gates).toBe(3);
  const next = match(3, 100);
  const items = fitLayout(next, 0, layout, WORLD / 2);
  TEST_TOOLS.layouts = false;
  expect(execute(next, 0, { type: 'layout', items })).not.toBe('');
  TEST_TOOLS.layouts = true;
  expect(execute(next, 0, { type: 'layout', items })).toBe('');
  expect(own(next).filter((b) => b.type === 'mauer')).toHaveLength(walls);
  expect(own(next).filter((b) => b.gate)).toHaveLength(3);
});
