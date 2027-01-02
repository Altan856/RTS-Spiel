/**
 * Gleichschritt: Alle Geräte rechnen dieselbe Partie, übers Netz gehen nur Befehle. Der Server sagt zu jedem Zug, was darin geschieht.
 * Auf den Mitspieler wartet hier niemand. Kommt vom Server eine Weile nichts, steht nur dieses Gerät und holt danach auf.
 */
import { NET } from '../data/net';
import { type Command, execute } from '../sim/commands';
import { freeze, thaw } from '../sim/snapshot';
import { step } from '../sim/step';
import type { Team, World } from '../sim/types';
import { createAi } from '../sim/world';
import { type Entry, type FromServer, photoBody, photoTurn, type Seat, type ToServer, wrapPhoto } from './protocol';

export interface LockstepEvents {
  /** Ein eigener Befehl ging nicht, mit Grund. */
  refused(problem: string): void;
  /** Die Welt ist eine andere: nach dem Zurückkommen oder Angleichen. */
  replaced(world: World): void;
  /** Der Computer übernimmt einen Platz oder gibt ihn zurück. */
  standIn(seat: Seat, on: boolean): void;
}
export interface Wire {
  send(m: ToServer): void;
  sendPhoto(photo: Uint8Array): void;
}

export class Lockstep {
  /** Zug, der als Nächstes läuft, und Schritte, die davon schon gerechnet sind. */
  turn = 0;
  private done = 0;
  /** Alle Züge bis vor diesen sind bekannt. Gemerkt werden nur die mit Inhalt. */
  private known = 0;
  private readonly inbox = new Map<number, Entry[]>();
  /** Eigene Befehle, deren Ankunft der Server noch nicht bestätigt hat. */
  private unsure: { nr: number; cmds: Command[] }[] = [];
  private count = 0;
  private stopped = false;
  /** Ein Abbild wird gerade ausgepackt. */
  private opening = 0;
  /** Die Lücke ist schon gemeldet, die Antwort unterwegs. */
  private asked = false;
  private toldAt = 0;
  private wanted: 'gleich' | 'am Ende' | null = null;
  /** Der Computer vertritt gerade diese Plätze. */
  readonly away: [boolean, boolean] = [false, false];
  resyncs = 0;
  /** Beim Aufholen bleibt es still: keine Klänge und Effekte von dem, was längst vorbei ist. */
  private voice: World['emit'] | null = null;

  constructor(
    public world: World,
    /** Seite je Platz im Raum. */
    private readonly teams: readonly [Team, Team],
    readonly seat: Seat,
    private readonly wire: Wire,
    private readonly events: LockstepEvents,
  ) {}

  get me(): Team {
    return this.teams[this.seat];
  }

  /** Zu Beginn und nach jedem Abbruch: Der Server schickt alles, was noch fehlt. */
  arrive(): void {
    this.wire.send({ t: 'her', ab: this.known });
    for (const { nr, cmds } of this.unsure) this.wire.send({ t: 'tu', nr, cmds });
  }

  /** Eigener Befehl: Der Server legt fest, in welchem Zug er bei allen geschieht. */
  order(c: Command): void {
    const own = { nr: ++this.count, cmds: [c] };
    this.unsure.push(own);
    this.wire.send({ t: 'tu', ...own });
  }

  /** Kann der nächste Schritt laufen? */
  get ready(): boolean {
    return !this.stopped && !this.opening && (this.done > 0 || this.turn < this.known);
  }

  /** Hat der Server schon angefangen? */
  get begun(): boolean {
    return this.known > 0;
  }

  /** So viele Züge liegen schon bereit. */
  get lag(): number {
    return this.known - this.turn;
  }

  /** Einen Simulationsschritt rechnen. Vorher `ready` fragen. */
  advance(): void {
    if (this.done === 0) this.beginTurn();
    step(this.world);
    if (++this.done < NET.turn) return;
    this.done = 0;
    this.turn++;
    if (this.voice && this.lag <= NET.buffer) this.wake();
    if (this.wanted === 'gleich' || (this.wanted && this.lag === 0)) this.photograph();
  }

  /** Aufholen: ab jetzt still, bis der Rückstand weg ist. */
  hush(): void {
    if (this.voice) return;
    this.voice = this.world.emit;
    this.world.emit = () => {};
  }

  get hurrying(): boolean {
    return this.voice !== null;
  }

  private wake(): void {
    this.world.emit = this.voice!;
    this.voice = null;
    this.events.replaced(this.world);
  }

  private beginTurn(): void {
    const { turn, world } = this;
    const check = turn % NET.checkEvery === 0 && !this.voice ? checksum(world) : undefined;
    // Beim Aufholen rasen die Züge vorbei, da reicht ab und zu ein Lebenszeichen
    const now = performance.now();
    if (this.voice ? now - this.toldAt > 700 : turn % 10 === 0) {
      this.toldAt = now;
      this.wire.send({ t: 'da', n: turn, ...(check !== undefined && { sum: [turn, check] as [number, number] }) });
    }
    for (const e of this.inbox.get(turn) ?? []) {
      if (e[0] === 'ki') {
        const [, seat, on] = e;
        this.away[seat] = on;
        world.ai[this.teams[seat]] = on ? createAi(world.difficulty) : null;
        this.events.standIn(seat, on);
        continue;
      }
      const [seat, cmds] = e;
      for (const c of cmds) {
        const problem = execute(world, this.teams[seat], c);
        if (problem && seat === this.seat && !this.voice) this.events.refused(problem);
      }
    }
    this.inbox.delete(turn);
  }

  receive(m: FromServer): void {
    if (m.t === 'foto') {
      this.wanted = m.ganz ? 'am Ende' : 'gleich';
      // Steht gerade alles still, kommt kein Zugende mehr
      if (this.done === 0 && (this.wanted === 'gleich' || this.lag <= 0)) this.photograph();
      return;
    }
    if (m.q !== undefined) this.unsure = this.unsure.filter((o) => o.nr > m.q!);
    // Eine Lücke davor: Dann stimmt der Anschluss nicht, neu anfragen
    if (m.ab > this.known) {
      if (!this.asked) this.arrive();
      this.asked = true;
      return;
    }
    this.asked = false;
    for (const [n, entries] of m.c ?? []) if (n >= this.known) this.inbox.set(n, entries);
    this.known = Math.max(this.known, m.bis);
  }

  private photograph(): void {
    this.wanted = null;
    const { turn } = this;
    const text = new TextEncoder().encode(JSON.stringify({ away: this.away, world: freeze(this.world) }));
    void squeeze(text).then(([packed, body]) => this.wire.sendPhoto(wrapPhoto(turn, packed, body)));
  }

  /** Abbild vom Server: Ab hier geht es genau so weiter wie bei dem, der es gemacht hat. */
  async adopt(photo: Uint8Array): Promise<void> {
    const turn = photoTurn(photo);
    const { packed, body } = photoBody(photo);
    // Was ab jetzt an Zügen kommt, schließt schon an das Abbild an
    this.known = turn;
    this.inbox.clear();
    const mine = (this.opening = turn + 1);
    const { away, world } = JSON.parse(new TextDecoder().decode(packed ? await unsqueeze(body) : body)) as { away: [boolean, boolean]; world: unknown };
    // Inzwischen kam schon ein neueres
    if (this.opening !== mine || this.stopped) return;
    this.opening = 0;
    const next = thaw(world, this.me);
    if (!next) return;
    next.emit = this.voice ? () => {} : this.world.emit;
    next.revealAll = this.world.revealAll;
    this.world = next;
    this.turn = turn;
    this.done = 0;
    [this.away[0], this.away[1]] = away;
    this.resyncs++;
    this.events.replaced(next);
  }

  stop(): void {
    this.stopped = true;
  }
}

const through = async (data: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> =>
  new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());
/** Gepackt ist ein Abbild nur noch ein Zehntel so groß. Ältere Browser schicken es ungepackt. */
async function squeeze(data: Uint8Array<ArrayBuffer>): Promise<[packed: boolean, body: Uint8Array]> {
  return typeof CompressionStream === 'function' ? [true, await through(data, new CompressionStream('gzip'))] : [false, data];
}
const unsqueeze = (data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> => through(data, new DecompressionStream('gzip'));

/** Fingerabdruck der Partie: Lage, Leben und Geld. Unterscheidet sich schon bei der kleinsten Abweichung. */
export function checksum(w: World): number {
  let h = 2166136261;
  const add = (v: number): void => {
    h = Math.imul(h ^ (Math.round(v * 1024) | 0), 16777619);
  };
  add(w.rng.state);
  for (const t of w.teams) add(w.money[t]);
  for (const u of w.units) for (const v of [u.id, u.x, u.z, u.hp]) add(v);
  for (const b of w.buildings) for (const v of [b.id, b.hp, b.progress]) add(v);
  return h >>> 0;
}
