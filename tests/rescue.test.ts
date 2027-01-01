import { describe, expect, it } from 'vitest';
import { execute } from '../src/sim/commands';
import { addCaptive } from '../src/sim/captives';
import { parkedFlight, slotPosition } from '../src/sim/jets';
import type { GameEvent, Unit, World } from '../src/sim/types';
import { createMatch, spawnBuilding, spawnUnit } from '../src/sim/world';
import { run } from './helpers';

function field(map: 'duenen' | 'inseln' = 'duenen'): { w: World; heli: Unit; jet: Unit; at: { x: number; z: number }; seen: GameEvent[] } {
  const w = createMatch(1, 3, [], ['luft', 'panzer'], ['tuerkei', 'china'], { map });
  w.units = [];
  w.revealAll = true;
  const hq = w.buildings.find((b) => b.team === 0 && b.type === 'hq')!;
  for (let i = 0; i < 3; i++) spawnBuilding(w, 'kraftwerk', 0, hq.cellX - 10 + i * 5, hq.cellZ + 9, true);
  const base = spawnBuilding(w, 'flugfeld', 0, hq.cellX + 9, hq.cellZ - 12, true);
  const [x, z] = slotPosition(base, 0);
  const jet = spawnUnit(w, 'habicht', 0, x, z);
  jet.flight = parkedFlight(base, 0, jet.def.jet!.ammo);
  const heli = spawnUnit(w, 'lastenheli', 0, hq.x + 6, hq.z - 8);
  const seen: GameEvent[] = [];
  w.emit = (e) => seen.push(e);
  return { w, heli, jet, at: hq, seen };
}
const until = (w: World, done: () => boolean, seconds: number): boolean => {
  for (let t = 0; t < seconds && !done(); t += 0.5) run(w, 0.5);
  return done();
};

describe('Piloten retten', () => {
  it('ein freier Transporthubschrauber holt den Piloten von selbst, der gibt einem Jet einen Rang', () => {
    const { w, jet, at, seen } = field();
    addCaptive(w, 'pilot', 0, at.x + 70, at.z - 50, 0);
    expect(w.captives).toHaveLength(1);
    expect(until(w, () => jet.rank === 1, 90)).toBe(true);
    expect(w.captives).toHaveLength(0);
    const what = seen.filter((e) => e.type === 'captive').map((e) => (e as { what: string }).what);
    expect(what).toEqual(['wartet', 'geborgen', 'eingestiegen']);
  });

  it('steht dort feindliche Flugabwehr, fliegt er nicht von selbst, auf Befehl schon', () => {
    const { w, heli, at } = field();
    addCaptive(w, 'pilot', 0, at.x + 70, at.z - 50, 0);
    const sam = spawnBuilding(w, 'luftabwehr', 1, Math.round((at.x + 90) / 2), Math.round((at.z - 60) / 2), false);
    sam.done = true;
    // Steht still, damit nur die Entscheidung geprüft wird
    sam.stun = 1e6;
    run(w, 8);
    expect(heli.rescue).toBeUndefined();
    execute(w, 0, { type: 'move', units: [heli.id], x: at.x + 68, z: at.z - 48 });
    expect(heli.rescue).toBe(w.captives[0]!.id);
    expect(until(w, () => heli.pilots === 1, 40)).toBe(true);
  });

  it('auch aus dem Wasser, dort kann ihn niemand festnehmen', () => {
    const { w, heli } = field('inseln');
    const sea = { x: 330, z: 330 };
    addCaptive(w, 'pilot', 0, sea.x, sea.z, 0);
    expect(w.captives[0]!.sea).toBe(true);
    addCaptive(w, 'verwundet', 0, sea.x, sea.z, 0);
    expect(w.captives).toHaveLength(1);
    expect(until(w, () => (heli.pilots ?? 0) > 0, 90)).toBe(true);
  });

  it('ohne passendes Flugzeug gibt es Geld', () => {
    const { w, jet, at } = field();
    jet.rank = 2;
    const before = w.money[0];
    addCaptive(w, 'pilot', 0, at.x + 40, at.z - 40, 0);
    expect(until(w, () => w.captives.length === 0 && w.units.every((u) => !u.pilots), 80)).toBe(true);
    expect(w.money[0]).toBeGreaterThan(before + 200);
  });
});
