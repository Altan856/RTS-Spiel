import { afterAll, expect, it } from 'vitest';
import { cellX, cellZ, SEA_ROOM, useMap } from '../src/map/terrain';
import { shoot } from '../src/sim/combat';
import { execute } from '../src/sim/commands';
import { loadWorld, saveWorld } from '../src/sim/save';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

afterAll(() => useMap('rotfels'));

function setup() {
  const w = createMatch(1, 3, [], ['luft', 'panzer'], ['usa', 'china'], { map: 'bucht' });
  w.sandbox = w.revealAll = true;
  w.units = [];
  const hq = w.buildings[0]!;
  const field = spawnBuilding(w, 'flugfeld', 0, hq.cellX - 12, hq.cellZ, true);
  const jets = [spawnUnit(w, 'habicht', 0, field.x, field.z), spawnUnit(w, 'habicht', 0, field.x + 2, field.z)];
  // Mitten auf dem freien Wasser
  const c = SEA_ROOM.indexOf(Math.max(...SEA_ROOM));
  const ship = spawnUnit(w, 'zerstoerer', 1, cellX(c), cellZ(c), { stance: 'ruhe' });
  // Bis sie gelandet sind und am Stellplatz stehen
  for (let i = 0; i < 60 && jets.some((u) => u.flight!.phase !== 'parked'); i++) run(w, 1);
  return { w, jets, ship };
}

it('Jets rüsten am Boden auf Torpedos um und versenken damit Schiffe, Gebäude lassen sie in Ruhe', () => {
  const { w, jets, ship } = setup();
  ship.hp = ship.maxHp = 3000;
  const units = jets.map((u) => u.id);
  execute(w, 0, { type: 'arm', units, load: 'torpedos' });
  run(w, 1);
  expect(jets.every((u) => u.def.weapon!.kind === 'torpedo' && u.flight!.ammo === 0)).toBe(true);
  run(w, 32);
  expect(jets.every((u) => u.flight!.ammo === u.def.jet!.ammo)).toBe(true);
  // Beim Speichern bleibt die Bestückung erhalten
  const again = loadWorld(JSON.parse(JSON.stringify(saveWorld(w))))!;
  expect(again.units.filter((u) => u.type === 'habicht').every((u) => u.def.weapon!.kind === 'torpedo')).toBe(true);
  useMap('bucht');
  execute(w, 0, { type: 'attack', units, target: w.buildings.find((b) => b.team === 1)!.id });
  expect(jets.every((u) => u.target === null)).toBe(true);
  execute(w, 0, { type: 'attack', units, target: ship.id });
  let lowest = Infinity, running = 0;
  for (let i = 0; i < 300 && ship.hp === ship.maxHp; i++) {
    run(w, 0.1);
    for (const u of jets) if (u.flight!.phase === 'fly' && Math.hypot(u.x - ship.x, u.z - ship.z) < 26) lowest = Math.min(lowest, u.flight!.alt);
    running = Math.max(running, w.projectiles.filter((p) => p.kind === 'torpedo').length);
  }
  run(w, 4);
  expect(lowest).toBeLessThan(5);
  expect(running).toBeGreaterThan(1);
  // Ein Teil läuft auf Köder, der Rest reißt Lecks
  expect(ship.maxHp - ship.hp).toBeGreaterThan(500);
});

it('Zerstörer schießen Torpedofächer aufeinander, an Land wirken sie nicht', () => {
  const { w, ship } = setup();
  ship.hp = ship.maxHp = 1e5;
  const own = spawnUnit(w, 'zerstoerer', 0, ship.x + 18, ship.z);
  own.hp = own.maxHp = 1e5;
  execute(w, 0, { type: 'attack', units: [own.id], target: ship.id });
  let seen = 0;
  for (let i = 0; i < 200; i++) {
    run(w, 0.1);
    seen = Math.max(seen, w.projectiles.filter((p) => p.kind === 'torpedo').length);
  }
  expect(seen).toBeGreaterThan(1);
});

it('Volltreffer: Raketen von hinten zerstören Panzer oft sofort, von vorn selten, Gebäude nie', () => {
  const kills = (heading: number, type: 'bulle' | 'koloss'): number => {
    let n = 0;
    for (let i = 0; i < 40; i++) {
      const w = createMatch(1, 100 + i, [], ['luft', 'panzer'], ['usa', 'china'], { map: 'rotfels' });
      w.sandbox = w.revealAll = true;
      w.units = [];
      w.time = 1;
      const tank = spawnUnit(w, type, 1, 100, 110, { stance: 'ruhe', heading });
      tank.hp = tank.maxHp = 1e6;
      const man = spawnUnit(w, 'rakete', 0, 100, 100, { heading: 0 });
      shoot(w, man, tank, man.def.weapon!);
      run(w, 1.5);
      n += Number(tank.dead);
    }
    return n;
  };
  // Rakete fliegt nach +z: Heck zum Schützen heißt gleiche Richtung
  const [rear, front, heavy] = [kills(0, 'bulle'), kills(Math.PI, 'bulle'), kills(0, 'koloss')];
  expect(rear).toBeGreaterThan(front + 3);
  expect(rear).toBeGreaterThan(heavy);
  const { w } = setup();
  const hq = w.buildings.find((b) => b.team === 1)!;
  const man = spawnUnit(w, 'rakete', 0, hq.x + 9, hq.z);
  for (let i = 0; i < 6; i++) shoot(w, man, hq, man.def.weapon!);
  run(w, 2);
  expect(hq.dead).toBe(false);
});

it('Torpedos versenken Boote sofort, reißen großen Schiffen Lecks, und die Mannschaft dichtet sie ab', () => {
  const { w } = setup();
  const c = SEA_ROOM.indexOf(Math.max(...SEA_ROOM));
  const [x, z] = [cellX(c), cellZ(c)];
  const shot = (type: 'patrouille' | 'schlachtschiff', n: number): ReturnType<typeof spawnUnit>[] =>
    Array.from({ length: n }, () => {
      w.units = [];
      const t = spawnUnit(w, type, 1, x, z, { stance: 'ruhe' });
      const from = spawnUnit(w, 'zerstoerer', 0, x + 20, z, { stance: 'ruhe' });
      shoot(w, from, t, from.def.mounts!.find((m) => m.weapon.kind === 'torpedo')!.weapon);
      w.units = [t];
      run(w, 3);
      return t;
    });
  expect(shot('patrouille', 20).filter((t) => t.dead).length).toBeGreaterThan(12);
  const big = shot('schlachtschiff', 20);
  expect(big.every((t) => !t.dead)).toBe(true);
  const hit = big.filter((t) => t.leaks);
  expect(hit.length).toBeGreaterThan(8);
  expect(hit.length).toBeLessThan(20);
  const last = hit.at(-1)!;
  w.units = [last];
  const before = last.hp;
  run(w, 10);
  expect(last.hp).toBeLessThan(before);
  run(w, 12);
  expect(last.leaks).toBe(0);
});
