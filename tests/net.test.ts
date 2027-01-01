import { afterAll, describe, expect, it } from 'vitest';
import { useMap } from '../src/map/terrain';
import { checksum, Lockstep, type NetMessage } from '../src/net/lockstep';
import type { Team, World } from '../src/sim/types';
import { createMatch, isSeen, seatHumans } from '../src/sim/world';

afterAll(() => useMap('rotfels'));

/** Zwei Geräte an einer Leitung mit Verzögerung und Schwankung. */
function pair(delay: () => number) {
  const make = (): World => createMatch(1, 77, [], ['panzer', 'luft'], ['usa', 'russland'], { map: 'duenen' });
  const queue: { at: number; to: Team; m: string }[] = [];
  let now = 0;
  const refused: string[] = [];
  const seat = (me: Team): Lockstep => {
    const w = make();
    seatHumans(w, [0, 1], me);
    let last = 0;
    return new Lockstep(w, me, [0, 1], me === 0, (m) => {
      // Reihenfolge bleibt erhalten wie bei einer WebSocket-Verbindung
      last = Math.max(last, now + delay());
      queue.push({ at: last, to: me === 0 ? 1 : 0, m: JSON.stringify(m) });
    }, { refused: (p) => refused.push(p), replaced: () => {} });
  };
  const sides = [seat(0), seat(1)] as const;
  const tick = (): void => {
    now++;
    for (const e of queue.filter((q) => q.at <= now)) sides[e.to as 0 | 1].receive(JSON.parse(e.m) as NetMessage);
    for (let i = queue.length; i--; ) if (queue[i]!.at <= now) queue.splice(i, 1);
    for (const s of sides) if (s.ready) s.advance();
  };
  return { sides, tick, refused, lose: () => void (queue.length = 0) };
}
const soldiers = (w: World, team: Team): number[] => w.units.filter((u) => u.team === team && u.def.weapon).map((u) => u.id);

describe('Mehrspieler im Gleichschritt', () => {
  it('beide Geräte rechnen trotz schwankender Leitung exakt dieselbe Partie', () => {
    let n = 0;
    const { sides: [a, b], tick } = pair(() => 2 + (n++ * 7) % 9);
    for (let i = 0; i < 1800; i++) {
      if (i % 90 === 10) a.order({ type: 'train', unit: 'schuetze' });
      if (i % 200 === 30) a.order({ type: 'attackMove', units: soldiers(a.world, 0), x: 120 + (i % 7) * 9, z: 160 });
      if (i % 170 === 60) b.order({ type: 'attackMove', units: soldiers(b.world, 1), x: 130, z: 150 + (i % 5) * 8 });
      if (i === 100) b.order({ type: 'build', building: 'kraftwerk', x: b.world.buildings[1]!.x - 24, z: b.world.buildings[1]!.z + 4 });
      tick();
    }
    while (a.turn !== b.turn || a.world.time !== b.world.time) (a.world.time < b.world.time ? a : b).advance();
    expect(a.world.time).toBeGreaterThan(30);
    expect(checksum(a.world)).toBe(checksum(b.world));
    expect([a.resyncs, b.resyncs]).toEqual([0, 0]);
    // Jeder sieht nur seine eigene Seite
    const [mine, theirs] = [a.world.buildings.find((q) => q.team === 0)!, a.world.buildings.find((q) => q.team === 1)!];
    expect([isSeen(a.world, mine), isSeen(a.world, theirs)]).toEqual([true, false]);
    const same = b.world.buildings.find((q) => q.id === theirs.id)!;
    expect(isSeen(b.world, same)).toBe(true);
  });

  it('laufen die Partien auseinander, gleicht der Gastgeber sie wieder an', () => {
    const { sides: [a, b], tick } = pair(() => 4);
    for (let i = 0; i < 400; i++) tick();
    b.world.money[1] += 500;
    b.world.units[0]!.x += 1;
    for (let i = 0; i < 600; i++) {
      if (i % 80 === 5) b.order({ type: 'attackMove', units: soldiers(b.world, 1), x: 120, z: 150 });
      tick();
    }
    expect([a.resyncs, b.resyncs]).toEqual([1, 1]);
    while (a.turn !== b.turn || a.world.time !== b.world.time) (a.world.time < b.world.time ? a : b).advance();
    expect(checksum(a.world)).toBe(checksum(b.world));
  });

  it('nach einem Funkloch mit verlorenen Nachrichten geht es weiter', () => {
    const { sides: [a, b], tick, lose } = pair(() => 5);
    for (let i = 0; i < 300; i++) tick();
    a.order({ type: 'attackMove', units: soldiers(a.world, 0), x: 120, z: 150 });
    for (let i = 0; i < 12; i++) {
      tick();
      lose();
    }
    const stuck = Math.max(a.world.time, b.world.time);
    for (let i = 0; i < 100; i++) tick();
    expect(Math.max(a.world.time, b.world.time)).toBeLessThan(stuck + 1);
    a.rejoin();
    for (let i = 0; i < 400; i++) tick();
    expect(a.world.time).toBeGreaterThan(stuck + 8);
    while (a.turn !== b.turn || a.world.time !== b.world.time) (a.world.time < b.world.time ? a : b).advance();
    expect(checksum(a.world)).toBe(checksum(b.world));
  });

  it('ohne den anderen steht die Zeit, geht er ganz, läuft es allein weiter', () => {
    const { sides: [a] } = pair(() => 1e9);
    for (let i = 0; i < 200; i++) if (a.ready) a.advance();
    const stuck = a.world.time;
    expect(stuck).toBeLessThan(1);
    expect(a.missing).toEqual([1]);
    a.drop(1);
    for (let i = 0; i < 90; i++) if (a.ready) a.advance();
    expect(a.world.time).toBeGreaterThan(stuck + 2);
  });
});
