import { describe, expect, it } from 'vitest';
import { MAPS } from '../src/data/map';
import { EVENT_RULES, EVENTS, type EventType, STYLES, STYLE_TYPES, ZONES } from '../src/data/variety';
import { SEA_CELLS, cellAt, WORLD } from '../src/map/terrain';
import { crewOf } from '../src/sim/carrier';
import { damageEntity } from '../src/sim/combat';
import { execute } from '../src/sim/commands';
import { loadWorld, saveWorld } from '../src/sim/save';
import type { Unit, World } from '../src/sim/types';
import { startEvent } from '../src/sim/variety';
import { createMatch, type MatchSetup, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

const match = (seed: number, setup: MatchSetup = {}, ai: number[] = []): World => {
  const w = createMatch(1, seed, ai as never, ['panzer', 'panzer'], ['usa', 'china'], { map: 'duenen', varied: true, events: true, ...setup });
  return w;
};

describe('Jede Runde anders', () => {
  it('Startplätze und Spielstile wechseln, gegenüber bleibt gegenüber', () => {
    const starts = new Set<string>();
    const styles = new Set<string>();
    for (let seed = 1; seed < 60; seed++) {
      const w = match(seed, {}, [1]);
      starts.add(w.homes[0].join());
      styles.add(w.ai[1]!.style);
      const { grid } = MAPS.duenen;
      expect([w.homes[0][0] + w.homes[1][0], w.homes[0][1] + w.homes[1][1]]).toEqual([grid, grid]);
    }
    expect(starts.size).toBeGreaterThan(1);
    expect(styles.size).toBe(STYLE_TYPES.length);
  });

  it('jeder Bauplan beginnt mit Strom, Vorräten und Kaserne', () => {
    for (const s of Object.values(STYLES)) if (s.plan) expect(s.plan.slice(0, 3)).toEqual(['kraftwerk', 'raffinerie', 'kaserne']);
  });

  it('ohne Ereignisse und mit Vernichtung bleibt alles wie gewohnt', () => {
    expect(match(3, { events: false }).variety).toBeNull();
  });
});

describe('Ereignisse', () => {
  it('kommen von selbst, nie zweimal dasselbe hintereinander', () => {
    const w = match(5);
    w.sandbox = true;
    const seen: EventType[] = [];
    w.emit = (e) => void (e.type === 'event' && seen.push(e.kind));
    run(w, 700);
    expect(seen.length).toBeGreaterThan(3);
    seen.forEach((k, i) => i && expect(k).not.toBe(seen[i - 1]));
  });

  it('Kisten landen gespiegelt, der Erste bekommt den Inhalt', () => {
    const w = match(5);
    startEvent(w, 'abwurf');
    const [middle, a, b] = w.variety!.crates;
    expect(w.variety!.crates).toHaveLength(3);
    expect(Math.hypot(a!.x + b!.x - WORLD, a!.z + b!.z - WORLD)).toBeLessThan(8);
    const before = w.money[1]!;
    spawnUnit(w, 'bulle', 1, middle!.x + 1, middle!.z);
    run(w, EVENT_RULES.fall - 1);
    expect(w.variety!.crates).toHaveLength(3);
    run(w, 3);
    expect(w.variety!.crates).toHaveLength(2);
    expect(w.money[1]! - before).toBeGreaterThanOrEqual(EVENT_RULES.supplies);
  });

  it('herrenlose Panzer gehören dem Finder, Kopfgeld zahlt für Abschüsse', () => {
    const w = match(5);
    startEvent(w, 'panzer');
    const c = w.variety!.crates[0]!;
    spawnUnit(w, 'schuetze', 0, c.x, c.z);
    run(w, EVENT_RULES.fall + 2);
    expect(w.units.filter((u) => u.team === 0 && u.type === 'bulle')).toHaveLength(2);
    startEvent(w, 'kopfgeld');
    const foe = spawnUnit(w, 'koloss', 1, 100, 100);
    const before = w.money[0]!;
    damageEntity(w, foe, 1e6, 'cannon', w.units.find((u) => u.team === 0 && u.type === 'bulle')!);
    expect(w.money[0]! - before).toBeCloseTo(foe.def.cost * EVENT_RULES.bounty, 0);
  });

  it('im Sturm bleiben Jets am Boden, danach starten sie', () => {
    const w = match(5, { money: 50000 });
    const hq = w.buildings.find((b) => b.team === 0)!;
    spawnBuilding(w, 'kraftwerk', 0, hq.cellX, hq.cellZ - 9, true);
    const field = spawnBuilding(w, 'flugfeld', 0, hq.cellX + 8, hq.cellZ - 14, true);
    execute(w, 0, { type: 'train', unit: 'sperber' });
    run(w, 40);
    const jet = w.units.find((u) => u.flight)!;
    startEvent(w, 'sturm');
    execute(w, 0, { type: 'guard', units: [jet.id], x: field.x + 60, z: field.z });
    run(w, EVENTS.sturm.seconds - 5);
    expect(jet.flight!.phase).toBe('parked');
    run(w, 25);
    expect(jet.flight!.phase).not.toBe('parked');
  });

  it('übersteht Speichern und Laden', () => {
    const w = match(9, { goal: 'vorherrschaft' });
    run(w, 130);
    const loaded = loadWorld(JSON.parse(JSON.stringify(saveWorld(w))))!;
    expect(loaded.variety).toEqual(JSON.parse(JSON.stringify(w.variety)));
    expect(loaded.homes).toEqual(w.homes);
  });
});

describe('Vorherrschaft', () => {
  it('Stellungen werden eingenommen, bringen Punkte und entscheiden die Runde', () => {
    const w = match(4, { goal: 'vorherrschaft', events: false });
    const [a] = w.variety!.zones;
    for (let i = 0; i < 3; i++) spawnUnit(w, 'bulle', 0, a!.x + i * 3 - 3, a!.z);
    run(w, ZONES.captureSeconds + 3);
    expect(a!.side).toBe(w.sides[0]);
    w.time = ZONES.opens + 1;
    w.variety!.points[w.sides[0]!] = ZONES.points - 5;
    run(w, 8);
    expect(w.result).toBe(1);
  });

  it('stehen beide darin, wechselt sie nicht', () => {
    const w = match(4, { goal: 'vorherrschaft', events: false });
    const [a] = w.variety!.zones;
    for (const team of [0, 1] as const) {
      const u = spawnUnit(w, 'bulle', team, a!.x + team * 4, a!.z, { stance: 'ruhe' });
      u.hp = u.maxHp = 1e6;
    }
    run(w, ZONES.captureSeconds * 2);
    expect(a!.side).toBeNull();
  });

  it('auf Inseln gilt weiter Vernichtung', () => {
    expect(match(4, { goal: 'vorherrschaft', map: 'inseln' }).variety!.goal).toBe('vernichten');
  });
});

describe('Trägerjets und Stopp', () => {
  const fleet = (): { w: World; ship: Unit } => {
    const w = match(4, { map: 'inseln', events: false, varied: false });
    w.revealAll = true;
    let [x, z] = [0, 0];
    for (let i = 20; i < WORLD - 20 && !x; i += 4) for (let k = 20; k < WORLD - 20; k += 4) if ([0, 1, 2, 3, 4, 5, 6, 7].every((a) => SEA_CELLS[cellAt(i + Math.cos(a) * 16, k + Math.sin(a) * 16)])) [x, z] = [i, k];
    const ship = spawnUnit(w, 'traeger', 0, x, z);
    run(w, 105);
    return { w, ship };
  };

  it('Jets sichern einen eigenen Bereich, das Schiff bleibt liegen, Stopp holt sie zurück', () => {
    const { w, ship } = fleet();
    const from = [ship.x, ship.z];
    const jets = crewOf(w, ship).slice(2);
    expect(jets).toHaveLength(4);
    const spot = { x: WORLD - ship.x, z: WORLD - ship.z };
    expect(execute(w, 0, { type: 'guard', units: jets.map((j) => j.id), ...spot })).toBe('');
    run(w, 25);
    for (const j of jets) expect(Math.hypot(j.x - spot.x, j.z - spot.z)).toBeLessThan(45);
    expect(Math.hypot(ship.x - from[0]!, ship.z - from[1]!)).toBeLessThan(2);
    execute(w, 0, { type: 'stop', units: jets.map((j) => j.id) });
    run(w, 30);
    for (const j of jets) expect(Math.hypot(j.x - ship.x, j.z - ship.z)).toBeLessThan(30);
  });

  it('„Bereich sichern“ am Träger schickt die Jets, nicht das Schiff', () => {
    const { w, ship } = fleet();
    execute(w, 0, { type: 'guard', units: [ship.id], x: WORLD - ship.x, z: WORLD - ship.z });
    expect(ship.strike).not.toBeNull();
    expect(ship.order).toBe('idle');
  });

  it('Stopp ruft auch Bomber vom Flughafen zurück', () => {
    const w = match(4, { events: false, varied: false, money: 50000 });
    const hq = w.buildings.find((b) => b.team === 0)!;
    spawnBuilding(w, 'kraftwerk', 0, hq.cellX, hq.cellZ - 9, true);
    spawnBuilding(w, 'labor', 0, hq.cellX - 7, hq.cellZ - 9, true);
    spawnBuilding(w, 'flugfeld', 0, hq.cellX + 8, hq.cellZ - 14, true);
    expect(execute(w, 0, { type: 'train', unit: 'habicht' })).toBe('');
    run(w, 60);
    const bomber = w.units.find((u) => u.type === 'habicht')!;
    execute(w, 0, { type: 'move', units: [bomber.id], x: WORLD - 40, z: 40 });
    while (bomber.flight!.phase !== 'fly') run(w, 0.5);
    run(w, 3);
    execute(w, 0, { type: 'stop', units: [bomber.id] });
    expect(bomber.flight!.phase).toBe('home');
    run(w, 40);
    expect(bomber.flight!.phase).toBe('parked');
  });
});

it('die Sirene heult durchgehend, solange ein Flugzeug in der Nähe ist', () => {
  const w = match(4, { events: false, varied: false });
  const hq = w.buildings.find((b) => b.team === 0)!;
  spawnBuilding(w, 'kraftwerk', 0, hq.cellX, hq.cellZ - 9, true);
  const tower = spawnBuilding(w, 'warnturm', 0, hq.cellX + 9, hq.cellZ, true);
  const raider = spawnUnit(w, 'falke', 1, tower.x + 60, tower.z, { stance: 'ruhe' });
  raider.hp = raider.maxHp = 1e6;
  run(w, 2);
  for (let i = 0; i < 30; i++) {
    run(w, 1);
    expect(tower.alertUntil).toBeGreaterThan(w.time);
  }
  raider.dead = true;
  run(w, 8);
  expect(tower.alertUntil).toBeLessThan(w.time);
});
