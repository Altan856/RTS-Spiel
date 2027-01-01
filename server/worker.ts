/**
 * Liefert das Spiel aus und vermittelt im Mehrspieler zwischen zwei Geräten.
 * Jeder Raum ist ein eigenes kleines Objekt bei Cloudflare. Es reicht Nachrichten nur weiter und kennt keine Spielregeln.
 * Gespeichert wird nur ein zufälliger Schlüssel je Platz, damit man nach einem Verbindungsabbruch auf denselben Platz zurückkommt.
 */
import { DurableObject } from 'cloudflare:workers';
import { NET } from '../src/data/net';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  RAUM: DurableObjectNamespace<Raum>;
}
interface Seat {
  platz: 0 | 1;
  schluessel: string;
  /** Nachrichten in der laufenden Sekunde. */
  seit: number;
  anzahl: number;
}

const WAITING = 'warteraum';
/** So viele Nachrichten je Sekunde darf ein Gerät schicken. Im Spiel sind es rund zehn. */
const PER_SECOND = 60;
/** So lange bleibt ein leerer Raum bestehen, damit man nach einem Funkloch zurückkommt. */
const KEEP_MS = 90_000;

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
  override async fetch(request: Request): Promise<Response> {
    const { searchParams, pathname } = new URL(request.url);
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    const answer = new Response(null, { status: 101, webSocket: client });
    const refuse = (reason: string): Response => {
      server.accept();
      server.send(JSON.stringify({ t: 'nein', grund: reason }));
      server.close(4000, reason);
      return answer;
    };
    if (pathname.endsWith(WAITING)) {
      this.pairUp(server);
      return answer;
    }
    const open = this.seats();
    const key = searchParams.get('schluessel') ?? '';
    const saved = (await this.ctx.storage.get<string[]>('schluessel')) ?? [];
    let platz: 0 | 1;
    if (key && saved.includes(key)) {
      // Zurück nach einem Abbruch: Die alte Verbindung wird abgelöst
      platz = saved.indexOf(key) as 0 | 1;
      for (const { socket, seat } of open) if (seat.platz === platz) socket.close(4001, 'ersetzt');
    } else if (searchParams.has('neu')) {
      if (open.length || saved.length) return refuse('vergeben');
      platz = 0;
    } else {
      if (!saved.length) return refuse('leer');
      if (saved.length > 1) return refuse('voll');
      platz = 1;
    }
    const schluessel = saved[platz] ?? crypto.randomUUID();
    saved[platz] = schluessel;
    await this.ctx.storage.put('schluessel', saved);
    await this.ctx.storage.deleteAlarm();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ platz, schluessel, seit: 0, anzahl: 0 } satisfies Seat);
    const other = this.seats().some((s) => s.seat.platz !== platz);
    server.send(JSON.stringify({ t: 'platz', platz, schluessel, da: other }));
    this.others(server, JSON.stringify({ t: 'dazu', platz, zurueck: Boolean(key) }));
    return answer;
  }

  /** Warteraum für „Schnelles Spiel“: Die ersten zwei bekommen denselben neuen Raum genannt. */
  private pairUp(server: WebSocket): void {
    const waiting = this.ctx.getWebSockets('wartet')[0];
    this.ctx.acceptWebSocket(server, ['wartet']);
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

  private seats(): { socket: WebSocket; seat: Seat }[] {
    return this.ctx.getWebSockets().flatMap((socket) => {
      const seat = socket.deserializeAttachment() as Seat | null;
      return seat && socket.readyState === WebSocket.OPEN ? [{ socket, seat }] : [];
    });
  }

  private others(from: WebSocket, message: string): void {
    for (const { socket } of this.seats()) if (socket !== from) socket.send(message);
  }

  override webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): void {
    const seat = socket.deserializeAttachment() as Seat | null;
    if (!seat) return;
    if (typeof message !== 'string' || message.length > NET.largest) {
      socket.close(4002, 'zu gross');
      return;
    }
    const second = Math.floor(Date.now() / 1000);
    if (seat.seit !== second) [seat.seit, seat.anzahl] = [second, 0];
    seat.anzahl++;
    socket.serializeAttachment(seat);
    if (seat.anzahl > PER_SECOND) {
      socket.close(4003, 'zu viel');
      return;
    }
    this.others(socket, message);
  }

  override async webSocketClose(socket: WebSocket): Promise<void> {
    const seat = socket.deserializeAttachment() as Seat | null;
    if (!seat) return;
    // Wurde er nur von einer neuen Verbindung desselben Geräts abgelöst, merkt der andere nichts davon
    if (this.seats().some((s) => s.socket !== socket && s.seat.platz === seat.platz)) return;
    this.others(socket, JSON.stringify({ t: 'weg', platz: seat.platz }));
    if (!this.seats().some((s) => s.socket !== socket)) await this.ctx.storage.setAlarm(Date.now() + KEEP_MS);
  }

  override async webSocketError(socket: WebSocket): Promise<void> {
    await this.webSocketClose(socket);
  }

  override async alarm(): Promise<void> {
    if (!this.seats().length) await this.ctx.storage.deleteAll();
  }
}
