/**
 * Spieltisch: führt eine laufende Partie auf dem Server. Er gibt den Takt vor, sammelt die Befehle und verteilt sie.
 * Kein Gerät wartet auf ein anderes. Wer weg war, bekommt das letzte Abbild und alles, was seitdem geschah.
 * Spielregeln kennt er nicht, und von Cloudflare weiß er auch nichts, deshalb lässt er sich ohne Server prüfen.
 */
import { NET } from '../src/data/net';
import { type Entry, type FromServer, photoTurn, type Seat } from '../src/net/protocol';

type Log = [turn: number, entries: Entry<unknown>[]][];
export interface TableState {
  setup: unknown;
  /** Dauer eines Zugs in Millisekunden. */
  takt: number;
  turn: number;
  log: Log;
  acks: [number, number];
  ki: [boolean, boolean];
  begun: boolean;
  over: boolean;
}
export interface TableIo {
  /** Nichts tun, wenn der Platz gerade nicht verbunden ist. */
  send(seat: Seat, message: FromServer<unknown> | Uint8Array): void;
  connected(seat: Seat): boolean;
  savePhoto(photo: Uint8Array): void;
}

const SEATS = [0, 1] as const;
const other = (s: Seat): Seat => (s ? 0 : 1);

export class Table {
  private readonly state: TableState;
  private pending: Entry<unknown>[] = [];
  /** Wer gerade beliefert wird, und wie weit er gerechnet hat. */
  private readonly streaming: [boolean, boolean] = [false, false];
  private readonly reached: [number, number] = [0, 0];
  private readonly goneAt: [number, number] = [0, 0];
  private readonly sums = new Map<number, [Seat, number]>();
  private nextAt = 0;
  private waitUntil = 0;
  /** Dieses Abbild gilt danach für beide. */
  private forAll = false;
  private askedAt = -Infinity;
  private photoAt = 0;
  /** Nach einem Neustart des Servers fehlen Züge. Bis ein Abbild da ist, ruht die Partie. */
  private gap = false;

  constructor(private readonly io: TableIo, start: TableState | { setup: unknown; takt: number }, private photo: Uint8Array | null = null) {
    this.state = { turn: 0, log: [], acks: [0, 0], ki: [false, false], begun: false, over: false, ...start, takt: Math.min(500, Math.max(30, Number(start.takt) || 100)) };
  }

  get saved(): TableState {
    return this.state;
  }

  get setup(): unknown {
    return this.state.setup;
  }

  get over(): boolean {
    return this.state.over;
  }

  /** Nachricht eines Spielers. */
  receive(seat: Seat, m: { t: string } & Record<string, unknown>, now: number): void {
    const { state } = this;
    if (m.t === 'her') this.arrive(seat, whole(m.ab), now);
    else if (m.t === 'tu' && Array.isArray(m.cmds)) {
      const nr = whole(m.nr);
      // Schon bekannt: Die Bestätigung ging verloren
      if (nr <= state.acks[seat]) return;
      state.acks[seat] = nr;
      this.pending.push([seat, m.cmds]);
    } else if (m.t === 'da') {
      this.reached[seat] = Math.max(this.reached[seat], Math.min(state.turn, whole(m.n)));
      if (Array.isArray(m.sum)) this.compare(seat, whole(m.sum[0]), Number(m.sum[1]), now);
      // Wieder auf dem Stand: Der Computer gibt den Platz zurück
      if (state.ki[seat] && this.streaming[seat] && state.turn - this.reached[seat] < NET.rush) this.standIn(seat, false);
    } else if (m.t === 'fertig') state.over = true;
    else if (m.t === 'ende') {
      this.gone(seat, now);
      if (state.begun && !state.ki[seat]) this.standIn(seat, true);
    }
  }

  /** Verbindung weg oder ohne Lebenszeichen. */
  gone(seat: Seat, now: number): void {
    this.streaming[seat] = false;
    this.goneAt[seat] ||= now;
  }

  private arrive(seat: Seat, from: number, now: number): void {
    const { state } = this;
    this.goneAt[seat] = 0;
    this.streaming[seat] = true;
    this.waitUntil ||= now + NET.startWait * 1000;
    if (from > state.turn) {
      // Der Spieler weiß mehr als der Server: Der wurde neu gestartet
      state.turn = from;
      this.gap = true;
    }
    if (this.gap) {
      this.streaming[seat] = from === state.turn;
      if (from === state.turn) this.ask(seat, now, true, true);
      return;
    }
    this.catchUp(seat, from);
  }

  /** Schickt alles ab diesem Zug, bei großem Rückstand zuerst das Abbild. */
  private catchUp(seat: Seat, from: number): void {
    const { state } = this;
    const photoed = this.photo ? photoTurn(this.photo) : 0;
    let start = from;
    if (this.photo && from < photoed) {
      this.io.send(seat, this.photo);
      start = photoed;
    }
    this.io.send(seat, { t: 'zuege', ab: start, bis: state.turn, c: state.log.filter(([n]) => n >= start), q: state.acks[seat] });
  }

  /** Uhr: regelmäßig aufrufen. true, solange die Partie läuft. */
  tick(now: number): boolean {
    const { state, io } = this;
    if (state.over || !SEATS.some((s) => io.connected(s))) {
      this.nextAt = 0;
      return false;
    }
    if (this.gap) {
      if (now - this.askedAt > 5000) {
        const seat = SEATS.find((s) => this.streaming[s]);
        if (seat !== undefined) this.ask(seat, now, true, true);
      }
      return true;
    }
    if (!state.begun) {
      const here = SEATS.filter((s) => this.streaming[s]);
      // Alle haben geladen, oder einer braucht zu lange. Der holt dann auf
      if (!here.length || (here.length < 2 && now < this.waitUntil)) return true;
      state.begun = true;
      this.photoAt = now;
    }
    this.nextAt ||= now;
    // Nach einer Pause des Servers nicht alles auf einmal nachholen
    if (now - this.nextAt > 2000) this.nextAt = now;
    while (now >= this.nextAt) {
      this.nextAt += state.takt;
      this.issue();
    }
    for (const s of SEATS) if (this.goneAt[s] && !state.ki[s] && now - this.goneAt[s] > NET.standIn * 1000) this.standIn(s, true);
    if (now - this.photoAt > NET.photoEvery * 1000) {
      this.photoAt = now;
      // Wer am wenigsten hinterherhängt, hat vermutlich auch das bessere Netz
      const here = SEATS.filter((s) => this.streaming[s]).sort((a, b) => this.reached[b] - this.reached[a]);
      if (here.length) this.ask(here[0]!, now, false, false);
    }
    return true;
  }

  private issue(): void {
    const { state } = this;
    const n = state.turn++;
    const entries = this.pending;
    this.pending = [];
    if (entries.length) state.log.push([n, entries]);
    for (const s of SEATS) if (this.streaming[s]) this.io.send(s, { t: 'zuege', ab: n, bis: n + 1, ...(entries.length && { c: [[n, entries]], q: state.acks[s] }) });
  }

  private standIn(seat: Seat, on: boolean): void {
    this.state.ki[seat] = on;
    this.pending.push(['ki', seat, on]);
  }

  private ask(seat: Seat, now: number, forAll: boolean, ganz: boolean): void {
    this.askedAt = now;
    this.forAll ||= forAll;
    this.io.send(seat, { t: 'foto', ...(ganz && { ganz }) });
  }

  /** Beide schicken zu denselben Zügen Prüfsummen. Weichen sie ab, gilt ab jetzt das Abbild eines der beiden. */
  private compare(seat: Seat, turn: number, sum: number, now: number): void {
    const known = this.sums.get(turn);
    if (!known || known[0] === seat) {
      this.sums.set(turn, [seat, sum]);
      if (this.sums.size > 60) this.sums.delete(this.sums.keys().next().value!);
      return;
    }
    this.sums.delete(turn);
    if (known[1] === sum || now - this.askedAt < 4000) return;
    const judge = SEATS.find((s) => this.streaming[s] && !this.state.ki[s]) ?? seat;
    this.ask(judge, now, true, false);
  }

  /** Abbild der Partie von einem Spieler. */
  receivePhoto(seat: Seat, photo: Uint8Array): void {
    const { state } = this;
    const turn = photoTurn(photo);
    if (turn < 0 || turn > state.turn || (this.photo && turn < photoTurn(this.photo)) || !this.streaming[seat] || (this.gap && turn !== state.turn)) return;
    this.photo = photo;
    this.io.savePhoto(photo);
    state.log = state.log.filter(([n]) => n >= turn);
    const all = this.forAll;
    this.forAll = this.gap = false;
    if (!all) return;
    this.sums.clear();
    const to = other(seat);
    if (!this.io.connected(to) || this.goneAt[to]) return;
    this.streaming[to] = true;
    this.catchUp(to, -1);
  }
}

const whole = (v: unknown): number => (Number.isSafeInteger(v) && (v as number) >= 0 ? (v as number) : 0);
