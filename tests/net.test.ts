import { afterAll, describe, expect, it } from 'vitest';
import { freeSeat } from '../server/seats';
import { Table } from '../server/table';
import { NET } from '../src/data/net';
import { useMap } from '../src/map/terrain';
import { checksum, Lockstep } from '../src/net/lockstep';
import type { FromServer, Seat, ToServer } from '../src/net/protocol';
import type { Team, World } from '../src/sim/types';
import { createMatch, isSeen, seatHumans, TICK } from '../src/sim/world';

afterAll(() => useMap('rotfels'));

const TAKT = NET.turn * TICK * 1000;
type Packet = { at: number; go: () => void | Promise<void> };

/** Ein Server und zwei Geräte. Jedes hat seine eigene Leitung mit Verzögerung und kann weg sein. */
class Net {
  now = 0;
  readonly packets: Packet[] = [];
  readonly up: [boolean, boolean] = [true, true];
  delay: [() => number, () => number] = [() => 40, () => 40];
  private readonly last = [0, 0, 0, 0];
  readonly games: [Lockstep, Lockstep];
  readonly notes: string[] = [];
  table: Table;
  photo: Uint8Array | null = null;

  constructor() {
    this.table = this.open({ setup: { karte: 'duenen' }, takt: TAKT });
    this.games = [this.seat(0), this.seat(1)];
  }

  private open(state: ConstructorParameters<typeof Table>[1]): Table {
    return new Table({
      send: (s, m) => this.post(s, s + 2, () => {
        const text = m instanceof Uint8Array ? null : JSON.stringify(m);
        return text === null ? this.games[s].adopt(new Uint8Array(m as Uint8Array)) : this.games[s].receive(JSON.parse(text) as FromServer);
      }),
      connected: (s) => this.up[s],
      savePhoto: (p) => void (this.photo = p),
    }, state, this.photo);
  }

  /** Reihenfolge bleibt erhalten wie bei einer WebSocket-Verbindung. Reißt die Leitung, ist alles darin verloren. */
  private post(s: Seat, lane: number, go: Packet['go']): void {
    if (!this.up[s]) return;
    const at = (this.last[lane] = Math.max(this.last[lane]!, this.now + this.delay[s]()));
    this.packets.push({ at, go: () => (this.up[s] ? go() : undefined) });
  }

  world(me: Team): World {
    const w = createMatch(1, 77, [], ['panzer', 'luft'], ['usa', 'russland'], { map: 'duenen' });
    seatHumans(w, [0, 1], me);
    return w;
  }

  seat(s: Seat): Lockstep {
    return new Lockstep(this.world(s), [0, 1], s, {
      send: (m: ToServer) => {
        const text = JSON.stringify(m);
        this.post(s, s, () => this.table.receive(s, JSON.parse(text) as { t: string }, this.now));
      },
      sendPhoto: (p) => this.post(s, s, () => this.table.receivePhoto(s, p)),
    }, { refused: () => {}, replaced: () => {}, standIn: (who, on) => void this.notes.push(`${s} sieht: ${who} ${on ? 'Computer' : 'zurück'}`) });
  }

  cut(s: Seat): void {
    this.up[s] = false;
    this.table.gone(s, this.now);
  }

  join(s: Seat, fresh = false): void {
    this.up[s] = true;
    if (fresh) this.games[s] = this.seat(s);
    this.games[s].arrive();
  }

  /** Neuer Server mit dem Stand, der zuletzt gesichert war. */
  restart(saved: string): void {
    this.table = this.open(JSON.parse(saved) as ConstructorParameters<typeof Table>[1]);
  }

  async run(seconds: number, each?: (i: number) => void): Promise<void> {
    const rest = [0, 0];
    for (let i = 0; i < (seconds * 1000) / 20; i++) {
      this.now += 20;
      each?.(i);
      if (!this.frozen) this.table.tick(this.now);
      for (;;) {
        const k = this.packets.findIndex((p) => p.at <= this.now);
        if (k < 0) break;
        await this.packets.splice(k, 1)[0]!.go();
      }
      for (const s of [0, 1] as const) {
        const g = this.games[s];
        if (g.lag > NET.rush) g.hush();
        rest[s]! += g.hurrying ? 1 : 0.6;
        // Wer hinterherhängt, rechnet je Bild viel mehr
        for (let n = g.hurrying ? 24 : 1; n-- && g.ready && (g.hurrying || rest[s]! >= 1); ) {
          g.advance();
          rest[s] = Math.max(0, rest[s]! - 1);
        }
        rest[s] = Math.min(rest[s]!, 2);
      }
      if (i % 50 === 0) await new Promise((r) => setTimeout(r));
    }
  }

  private frozen = false;

  /** Den Server anhalten, alles zustellen und ausrechnen lassen, dann vergleichen. */
  async same(): Promise<boolean> {
    this.frozen = true;
    await this.run(3);
    this.frozen = false;
    const [a, b] = this.games;
    expect([a.lag, b.lag]).toEqual([0, 0]);
    expect(a.turn).toBe(b.turn);
    return checksum(a.world) === checksum(b.world);
  }
}
const soldiers = (w: World, team: Team): number[] => w.units.filter((u) => u.team === team && u.def.weapon).map((u) => u.id);
const act = (net: Net) => (i: number): void => {
  const [a, b] = net.games;
  if (i % 60 === 7 && net.up[0]) a.order({ type: 'train', unit: 'schuetze' });
  if (i % 130 === 20 && net.up[0]) a.order({ type: 'attackMove', units: soldiers(a.world, 0), x: 120 + (i % 7) * 9, z: 160 });
  if (i % 110 === 40 && net.up[1]) b.order({ type: 'attackMove', units: soldiers(b.world, 1), x: 130, z: 150 + (i % 5) * 8 });
};

describe('Mehrspieler: Der Server gibt den Takt vor', () => {
  it('beide rechnen trotz schwankender Leitung exakt dieselbe Partie', async () => {
    const net = new Net();
    let n = 0;
    net.delay = [() => 30 + ((n++ * 37) % 90), () => 120 + ((n++ * 53) % 400)];
    for (const s of [0, 1] as const) net.join(s);
    await net.run(40, act(net));
    expect(await net.same()).toBe(true);
    const [a, b] = net.games;
    expect(a.world.time).toBeGreaterThan(36);
    expect([a.resyncs, b.resyncs]).toEqual([0, 0]);
    expect(a.world.units.some((u) => u.team === 0 && Math.hypot(u.x - u.homeX, u.z - u.homeZ) > 1 || u.order !== 'idle')).toBe(true);
    // Jeder sieht nur seine eigene Seite
    const theirs = a.world.buildings.find((q) => q.team === 1)!;
    expect(isSeen(a.world, theirs)).toBe(false);
    expect(isSeen(b.world, b.world.buildings.find((q) => q.id === theirs.id)!)).toBe(true);
  });

  it('ist einer im Funkloch, läuft es beim anderen ohne jede Pause weiter, und er holt danach auf', async () => {
    const net = new Net();
    for (const s of [0, 1] as const) net.join(s);
    await net.run(10, act(net));
    net.cut(1);
    const before = net.games[0].world.time;
    await net.run(15, act(net));
    expect(net.games[0].world.time - before).toBeGreaterThan(14.5);
    // Was er im Funkloch befiehlt, kommt hinterher an
    const id = soldiers(net.games[1].world, 1)[0]!;
    net.games[1].order({ type: 'move', units: [id], x: 101, z: 140 });
    net.join(1);
    await net.run(4);
    const moved = net.games[0].world.units.find((u) => u.id === id)!;
    expect(Math.hypot(moved.goalX - 101, moved.goalZ - 140)).toBeLessThan(6);
    expect(await net.same()).toBe(true);
    expect(net.games[1].lag).toBeLessThan(NET.rush);
    expect(net.notes).toEqual([]);
  });

  it('wer die Seite neu lädt, kommt mitten in die Partie zurück, auch nach langer Zeit', async () => {
    const net = new Net();
    for (const s of [0, 1] as const) net.join(s);
    await net.run(NET.photoEvery + 15, act(net));
    expect(net.photo).not.toBeNull();
    net.cut(1);
    await net.run(NET.standIn + 5, act(net));
    // Der Computer vertritt ihn so lange
    expect(net.notes).toContain('0 sieht: 1 Computer');
    expect(net.games[0].world.ai[1]).not.toBeNull();
    net.join(1, true);
    await net.run(12);
    expect(net.notes).toContain('0 sieht: 1 zurück');
    expect(net.games[0].world.ai[1]).toBeNull();
    expect(await net.same()).toBe(true);
    expect(net.games[1].world.viewer).toBe(1);
  });

  it('laufen die Partien auseinander, gilt ab dann ein Stand für beide', async () => {
    const net = new Net();
    for (const s of [0, 1] as const) net.join(s);
    await net.run(8, act(net));
    net.games[1].world.money[1] += 500;
    await net.run(12, act(net));
    expect(net.games[1].resyncs).toBe(1);
    expect(net.games[0].resyncs).toBe(0);
    expect(await net.same()).toBe(true);
  });

  it('startet der Server neu, geht die Partie weiter', async () => {
    const net = new Net();
    for (const s of [0, 1] as const) net.join(s);
    await net.run(10, act(net));
    const saved = JSON.stringify(net.table.saved);
    await net.run(4, act(net));
    for (const s of [0, 1] as const) net.cut(s);
    net.restart(saved);
    for (const s of [0, 1] as const) net.join(s);
    const before = net.games[0].world.time;
    await net.run(8, act(net));
    expect(net.games[0].world.time).toBeGreaterThan(before + 4);
    expect(await net.same()).toBe(true);
  });

  it('wartet am Anfang auf beide, aber nicht ewig', async () => {
    const net = new Net();
    net.join(0);
    await net.run(NET.startWait - 3);
    expect(net.games[0].world.time).toBe(0);
    await net.run(8);
    expect(net.games[0].world.time).toBeGreaterThan(3);
    net.join(1);
    await net.run(3);
    expect(await net.same()).toBe(true);
  });

  it('wer absichtlich geht, wird sofort vertreten und darf trotzdem zurück', async () => {
    const net = new Net();
    for (const s of [0, 1] as const) net.join(s);
    await net.run(5);
    net.table.receive(1, { t: 'ende' }, net.now);
    net.cut(1);
    await net.run(2);
    expect(net.games[0].away).toEqual([false, true]);
    net.join(1, true);
    await net.run(4);
    expect(net.games[0].away).toEqual([false, false]);
    expect(await net.same()).toBe(true);
  });
});

describe('Plätze im Raum', () => {
  const keys = ['a', 'b'];
  it('mit eigenem Schlüssel gibt es immer den eigenen Platz', () => {
    expect(freeSeat(keys, [true, true], 'b', false, true)).toBe(1);
    expect(freeSeat(keys, [true, true], 'a', true, true)).toBe(0);
  });
  it('wer weg ist, blockiert keinen Platz mehr', () => {
    expect(freeSeat(keys, [true, false], '', false, false)).toBe(1);
    expect(freeSeat(keys, [false, true], 'alt', false, true)).toBe(0);
    expect(freeSeat(keys, [true, true], '', false, true)).toBe('voll');
  });
  it('Räume, die es nicht gibt oder die vergeben sind', () => {
    expect(freeSeat([], [false, false], '', false, false)).toBe('leer');
    expect(freeSeat([], [false, false], '', true, false)).toBe(0);
    expect(freeSeat(['a'], [true, false], '', true, false)).toBe('vergeben');
  });
});
