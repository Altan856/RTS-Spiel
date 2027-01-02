/**
 * Liefert das Spiel aus und führt im Mehrspieler die Räume. Jeder Raum ist ein eigenes kleines Objekt bei Cloudflare.
 * Vor der Partie reicht er Nachrichten weiter, in der Partie gibt der Spieltisch den Takt vor, siehe `table.ts`.
 * Gespeichert werden ein zufälliger Schlüssel je Platz und die laufende Partie, damit man jederzeit zurückkommt. Danach wird alles gelöscht.
 */
import { DurableObject } from 'cloudflare:workers';
import { NET } from '../src/data/net';
import type { Seat } from '../src/net/protocol';
import { freeSeat } from './seats';
import { Table, type TableState } from './table';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  RAUM: DurableObjectNamespace<Raum>;
}
interface Ticket {
  platz: Seat;
  schluessel: string;
  /** Nachrichten in der laufenden Sekunde, zugleich die Zeit der letzten. */
  seit: number;
  anzahl: number;
}

const WAITING = 'warteraum';
/** So viele Nachrichten je Sekunde darf ein Gerät schicken. Im Spiel sind es rund zwei, beim Aufholen mehr. */
const PER_SECOND = 90;
const MINUTE = 60_000;
/** So oft sieht die Uhr nach, und so oft wird der Stand gesichert. */
const CLOCK_MS = 25;
const SAVE_MS = 5000;

const validCode = (code: string): boolean => code.length === NET.codeLength && [...code].every((c) => NET.codeLetters.includes(c));
const newCode = (): string => {
  const random = crypto.getRandomValues(new Uint32Array(NET.codeLength));
  return Array.from(random, (v) => NET.codeLetters[v % NET.codeLetters.length]).join('');
};

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith(NET.path)) return env.ASSETS.fetch(request);
    if (request.headers.get('Upgrade') !== 'websocket') return Promise.resolve(new Response('Hier verbinden sich nur Spiele.', { status: 426 }));
    const room = decodeURIComponent(url.pathname.slice(NET.path.length));
    if (room !== WAITING && !validCode(room)) return Promise.resolve(new Response('Diesen Raum gibt es nicht.', { status: 404 }));
    return env.RAUM.getByName(room).fetch(request);
  },
};

export class Raum extends DurableObject<Env> {
  private keys: string[] = [];
  private table: Table | null = null;
  private clock: ReturnType<typeof setInterval> | null = null;
  private savedAt = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Lebenszeichen beantwortet Cloudflare selbst, dafür muss der Raum nicht wach sein
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('p', 'q'));
    void ctx.blockConcurrencyWhile(async () => {
      this.keys = (await ctx.storage.get<string[]>('schluessel')) ?? [];
      const state = await ctx.storage.get<TableState>('partie');
      if (state) this.table = this.openTable(state, (await ctx.storage.get<Uint8Array>('abbild')) ?? null);
    });
  }

  override async fetch(request: Request): Promise<Response> {
    const { searchParams, pathname } = new URL(request.url);
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    const answer = new Response(null, { status: 101, webSocket: client });
    if (pathname.endsWith(WAITING)) {
      this.pairUp(server);
      return answer;
    }
    const taken = ([0, 1] as const).map((s) => this.connected(s)) as [boolean, boolean];
    const platz = freeSeat(this.keys, taken, searchParams.get('schluessel') ?? '', searchParams.has('neu'), this.table !== null);
    if (typeof platz === 'string') {
      server.accept();
      server.send(JSON.stringify({ t: 'nein', grund: platz }));
      server.close(4000, platz);
      return answer;
    }
    const back = this.keys[platz] !== undefined && this.keys[platz] === searchParams.get('schluessel');
    // Wer den Platz vorher hatte, ist weg oder verbindet sich gerade neu
    for (const { socket, ticket } of this.seats()) if (ticket.platz === platz) socket.close(4001, 'ersetzt');
    const schluessel = back ? this.keys[platz]! : crypto.randomUUID();
    this.keys[platz] = schluessel;
    for (let i = 0; i < platz; i++) this.keys[i] ??= '';
    await this.ctx.storage.put('schluessel', this.keys);
    await this.ctx.storage.deleteAlarm();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ platz, schluessel, seit: Math.floor(Date.now() / 1000), anzahl: 0 } satisfies Ticket);
    server.send(JSON.stringify({ t: 'platz', platz, schluessel, da: this.connected(platz ? 0 : 1), ...(this.table && !this.table.over && { partie: this.table.setup }) }));
    this.others(platz, JSON.stringify({ t: 'dazu', platz, zurueck: back }));
    return answer;
  }

  /** Warteraum für „Schnelles Spiel“: Die ersten zwei bekommen denselben neuen Raum genannt. */
  private pairUp(server: WebSocket): void {
    const now = Date.now();
    const waiting = this.ctx.getWebSockets('wartet').find((s) => s.readyState === WebSocket.OPEN && now - this.heard(s) < NET.silent * 1000);
    this.ctx.acceptWebSocket(server, ['wartet']);
    server.serializeAttachment({ seit: Math.floor(now / 1000) });
    if (!waiting) {
      server.send(JSON.stringify({ t: 'warten' }));
      return;
    }
    const code = newCode();
    waiting.send(JSON.stringify({ t: 'raum', code, neu: true }));
    server.send(JSON.stringify({ t: 'raum', code, neu: false }));
    waiting.close(1000, 'gefunden');
    server.close(1000, 'gefunden');
  }

  /* ---------- Plätze ---------- */

  private seats(): { socket: WebSocket; ticket: Ticket }[] {
    return this.ctx.getWebSockets().flatMap((socket) => {
      const ticket = socket.deserializeAttachment() as Ticket | null;
      return ticket?.schluessel && socket.readyState === WebSocket.OPEN ? [{ socket, ticket }] : [];
    });
  }

  /** Wann kam zuletzt etwas von diesem Gerät? */
  private heard(socket: WebSocket): number {
    const { seit } = socket.deserializeAttachment() as { seit: number };
    return Math.max(seit * 1000, this.ctx.getWebSocketAutoResponseTimestamp(socket)?.getTime() ?? 0);
  }

  /** Ein Gerät im Funkloch meldet sich nicht ab. Ohne Lebenszeichen gilt sein Platz als frei. */
  private connected(platz: Seat): boolean {
    return this.seats().some(({ socket, ticket }) => ticket.platz === platz && ticket.schluessel === this.keys[platz] && Date.now() - this.heard(socket) < NET.silent * 1000);
  }

  private others(platz: Seat, message: string): void {
    for (const { socket, ticket } of this.seats()) if (ticket.platz !== platz) socket.send(message);
  }

  /* ---------- Partie ---------- */

  private openTable(state: TableState | { setup: unknown; takt: number }, photo: Uint8Array | null): Table {
    return new Table({
      send: (platz, m) => {
        for (const { socket, ticket } of this.seats()) if (ticket.platz === platz) socket.send(m instanceof Uint8Array ? new Uint8Array(m) : JSON.stringify(m));
      },
      connected: (platz) => this.connected(platz),
      savePhoto: (p) => void this.ctx.storage.put('abbild', p),
    }, state, photo);
  }

  private save(): void {
    this.savedAt = Date.now();
    if (this.table) void this.ctx.storage.put('partie', this.table.saved);
  }

  /** Die Uhr läuft nur, solange jemand da ist. */
  private wind(): void {
    if (this.clock || !this.table || this.table.over) return;
    let looked = 0;
    this.clock = setInterval(() => {
      const now = Date.now();
      if (now - looked > 1000) {
        looked = now;
        for (const { socket, ticket } of this.seats()) if (now - this.heard(socket) >= NET.silent * 1000) {
          socket.close(4004, 'still');
          this.left(ticket.platz);
        }
      }
      const runs = this.table?.tick(now) ?? false;
      if (now - this.savedAt > SAVE_MS || !runs) this.save();
      if (runs) return;
      clearInterval(this.clock!);
      this.clock = null;
    }, CLOCK_MS);
  }

  private left(platz: Seat): void {
    this.table?.gone(platz, Date.now());
    this.others(platz, JSON.stringify({ t: 'weg', platz }));
  }

  override async webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const ticket = socket.deserializeAttachment() as Ticket | null;
    if (!ticket?.schluessel) return;
    const size = typeof message === 'string' ? message.length : message.byteLength;
    if (size > NET.largest) {
      socket.close(4002, 'zu gross');
      return;
    }
    const second = Math.floor(Date.now() / 1000);
    if (ticket.seit !== second) [ticket.seit, ticket.anzahl] = [second, 0];
    ticket.anzahl++;
    socket.serializeAttachment(ticket);
    if (ticket.anzahl > PER_SECOND) {
      socket.close(4003, 'zu viel');
      return;
    }
    if (typeof message !== 'string') {
      this.table?.receivePhoto(ticket.platz, new Uint8Array(message));
      this.save();
      return;
    }
    let m: { t: string } & Record<string, unknown>;
    try {
      m = JSON.parse(message) as typeof m;
    } catch {
      return;
    }
    if (m.t === 'los') {
      // Nur der Gastgeber startet, und nicht mitten in einer laufenden Partie
      if (ticket.platz !== 0 || (this.table && !this.table.over)) return;
      await this.ctx.storage.delete('abbild');
      this.table = this.openTable({ setup: m, takt: Number(m.takt) }, null);
      this.save();
      this.others(ticket.platz, message);
      return;
    }
    if (this.table && ['her', 'tu', 'da', 'fertig', 'ende'].includes(m.t)) {
      this.table.receive(ticket.platz, m, Date.now());
      this.wind();
      return;
    }
    this.others(ticket.platz, message);
  }

  override async webSocketClose(socket: WebSocket): Promise<void> {
    const ticket = socket.deserializeAttachment() as Ticket | null;
    if (!ticket?.schluessel) return;
    // Wurde er nur von einer neuen Verbindung abgelöst, merkt der andere nichts davon
    if (this.seats().some((s) => s.socket !== socket && s.ticket.platz === ticket.platz)) return;
    this.left(ticket.platz);
    if (this.seats().some((s) => s.socket !== socket)) return;
    this.save();
    await this.ctx.storage.setAlarm(Date.now() + (this.table && !this.table.over ? NET.keepMatch : NET.keepRoom) * MINUTE);
  }

  override async webSocketError(socket: WebSocket): Promise<void> {
    await this.webSocketClose(socket);
  }

  override async alarm(): Promise<void> {
    if (this.seats().length) return;
    this.keys = [];
    this.table = null;
    await this.ctx.storage.deleteAll();
  }
}
