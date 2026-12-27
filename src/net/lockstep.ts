/**
 * Gleichschritt: Alle Geräte rechnen dieselbe Partie, übers Netz gehen nur Befehle.
 * Die Zeit ist in Züge geteilt. Ein Zug läuft erst, wenn von jedem Mitspieler die Befehle dafür da sind.
 */
import { NET } from '../data/net';
import { type Command, execute } from '../sim/commands';
import { loadWorld, saveWorld } from '../sim/save';
import { step } from '../sim/step';
import type { Team, World } from '../sim/types';
import { seatHumans } from '../sim/world';

export type NetMessage =
  /** Befehle einer Seite für einen Zug, ab und zu mit Prüfsumme eines früheren Zugs. */
  | { t: 'zug'; turn: number; team: Team; cmds: Command[]; check?: [turn: number, sum: number] }
  /** Die Partien sind auseinandergelaufen: Der Gastgeber schickt seinen Stand, ab diesem Zug gilt er für alle. */
  | { t: 'stand'; turn: number; world: unknown };

export interface LockstepEvents {
  /** Ein eigener Befehl ging nicht, mit Grund. */
  refused(problem: string): void;
  /** Der Stand wurde angeglichen, die Welt ist eine neue. */
  replaced(world: World): void;
}

export class Lockstep {
  /** Zug, der als Nächstes läuft, und Schritte, die davon schon gerechnet sind. */
  turn = 0;
  private done = 0;
  private outbox: Command[] = [];
  private readonly inbox = new Map<number, Map<Team, Command[]>>();
  /** Eigene Prüfsummen, bis die der anderen da sind. */
  private readonly sums = new Map<number, number>();
  private readonly foreign = new Map<number, number>();
  /** Ab hier gilt der angeglichene Stand, vorher steht alles. */
  private fresh: { turn: number; world: unknown } | null = null;
  private stopped = false;
  /** Letzter Zug, für den die eigenen Befehle schon verschickt sind. */
  private posted = NET.ahead - 1;
  /** Der Gastgeber gleicht zu Beginn des nächsten Zugs an. */
  private apart = false;
  resyncs = 0;

  constructor(
    public world: World,
    readonly me: Team,
    private readonly players: Team[],
    private readonly host: boolean,
    private readonly send: (m: NetMessage) => void,
    private readonly events: LockstepEvents,
  ) {
    // Die ersten Züge sind leer, sonst wartet jeder auf den anderen
    for (let t = 0; t < NET.ahead; t++) this.inbox.set(t, new Map(players.map((p) => [p, []])));
  }

  /** Eigener Befehl: wird für einen kommenden Zug verschickt und dort bei allen ausgeführt. */
  order(c: Command): void {
    this.outbox.push(c);
  }

  /** Kann der nächste Schritt laufen? */
  get ready(): boolean {
    if (this.stopped) return false;
    if (this.done > 0) return true;
    const got = this.inbox.get(this.turn);
    return this.players.every((p) => got?.has(p));
  }

  /** Die anderen sind schon weiter: Es liegen mehr Züge bereit als üblich. */
  get behind(): boolean {
    const ahead = this.inbox.get(this.turn + NET.ahead + 1);
    return this.players.some((p) => p !== this.me && ahead?.has(p));
  }

  /** Auf wen wird gewartet? */
  get missing(): Team[] {
    const got = this.inbox.get(this.turn);
    return this.done ? [] : this.players.filter((p) => !got?.has(p));
  }

  /** Einen Simulationsschritt rechnen. Vorher `ready` fragen. */
  advance(): void {
    if (this.done === 0) this.beginTurn();
    step(this.world);
    if (++this.done < NET.turn) return;
    this.done = 0;
    this.turn++;
    if (this.apart) this.realign();
  }

  private beginTurn(): void {
    const { turn } = this;
    if (turn % NET.checkEvery === 0) this.sums.set(turn, checksum(this.world));
    // Immer in derselben Reihenfolge, egal wessen Nachricht zuerst da war
    const got = this.inbox.get(turn)!;
    for (const team of [...this.players].sort((a, b) => a - b)) {
      for (const c of got.get(team) ?? []) {
        const problem = execute(this.world, team, c);
        if (problem && team === this.me) this.events.refused(problem);
      }
    }
    // Ein paar alte Züge bleiben liegen: Nach einem Angleichen werden sie noch einmal gebraucht
    this.inbox.delete(turn - NET.ahead * 4);
    const checked = turn - (turn % NET.checkEvery);
    const sum = this.sums.get(checked);
    if (turn + NET.ahead > this.posted) {
      this.post(turn + NET.ahead, this.outbox, turn === checked && sum !== undefined ? [checked, sum] : undefined);
      this.outbox = [];
    }
    this.compare();
  }

  private post(turn: number, cmds: Command[], check?: [number, number]): void {
    this.posted = turn;
    this.take(turn, this.me, cmds);
    this.send({ t: 'zug', turn, team: this.me, cmds, ...(check && { check }) });
  }

  private take(turn: number, team: Team, cmds: Command[]): void {
    let got = this.inbox.get(turn);
    if (!got) this.inbox.set(turn, (got = new Map()));
    if (!got.has(team)) got.set(team, cmds);
  }

  receive(m: NetMessage): void {
    if (m.t === 'stand') {
      this.fresh = m;
      this.adopt();
      return;
    }
    if (m.team === this.me || !this.players.includes(m.team)) return;
    this.take(m.turn, m.team, m.cmds);
    if (m.check) this.foreign.set(...m.check);
    this.compare();
  }

  /** Prüfsummen vergleichen. Weichen sie ab, gibt der Gastgeber den Stand vor. */
  private compare(): void {
    for (const [turn, sum] of this.foreign) {
      const own = this.sums.get(turn);
      if (own === undefined) continue;
      this.foreign.delete(turn);
      for (const t of this.sums.keys()) if (t <= turn) this.sums.delete(t);
      if (own !== sum && this.host) this.apart = true;
    }
  }

  /** Nur beim Gastgeber: aktuellen Stand verschicken und selbst genauso neu laden, dann stimmen alle wieder überein. */
  private realign(): void {
    this.apart = false;
    const world = JSON.parse(JSON.stringify(saveWorld(this.world))) as unknown;
    this.fresh = { turn: this.turn, world };
    this.send({ t: 'stand', turn: this.turn, world });
    this.adopt();
  }

  private adopt(): void {
    const { turn, world } = this.fresh!;
    this.fresh = null;
    const next = loadWorld(world);
    if (!next) return;
    next.emit = this.world.emit;
    seatHumans(next, [...this.players], this.me);
    next.revealAll = this.world.revealAll;
    // Die Sicht aus dem Stand gilt nur für den Gastgeber, jeder sieht ab jetzt wieder seine eigene
    this.world = next;
    this.turn = turn;
    this.done = 0;
    this.resyncs++;
    this.sums.clear();
    this.foreign.clear();
    // Wer hinterherhing, hat für die übersprungenen Züge noch nichts geschickt
    for (let t = this.posted + 1; t < turn + NET.ahead; t++) this.post(t, []);
    // Was in einem Funkloch verloren ging, noch einmal schicken. Doppeltes überliest der andere
    for (let t = turn; t <= this.posted; t++) {
      const cmds = this.inbox.get(t)?.get(this.me);
      if (cmds) this.send({ t: 'zug', turn: t, team: this.me, cmds });
    }
    this.events.replaced(next);
  }

  /** Nach einem Verbindungsabbruch: Der Gastgeber gibt den Stand neu vor, sobald ein Zug zu Ende ist. */
  rejoin(): void {
    if (!this.host) return;
    this.apart = true;
    if (this.done === 0) this.realign();
  }

  /** Ein Mitspieler ist weg: Seine Befehle fehlen ab jetzt, die Partie läuft ohne ihn weiter. */
  drop(team: Team): void {
    const i = this.players.indexOf(team);
    if (i >= 0) this.players.splice(i, 1);
  }

  stop(): void {
    this.stopped = true;
  }
}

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
