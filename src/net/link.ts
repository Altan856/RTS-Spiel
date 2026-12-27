/** Verbindung zum Vermittler. Reißt sie ab, versucht sie von selbst auf denselben Platz zurückzukommen. */
import { NET } from '../data/net';

export type Refusal = 'leer' | 'voll' | 'vergeben' | 'verbindung';
export interface LinkEvents {
  /** Eigener Platz im Raum: 0 hat ihn erstellt. `other`: ist der Mitspieler schon da? */
  seated(seat: 0 | 1, other: boolean, again: boolean): void;
  joined(back: boolean): void;
  left(): void;
  message(m: { t: string }): void;
  /** Verbindung weg, es wird neu versucht. */
  shaky(): void;
  failed(why: Refusal): void;
}

/** In der App liegt das Spiel nicht auf der Webseite, dort steht die Adresse des Servers in `VITE_NET_SERVER`. */
function serverUrl(): string {
  const fixed = import.meta.env.VITE_NET_SERVER as string | undefined;
  if (fixed) return `wss://${fixed}${NET.path}`;
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${NET.path}`;
}

export const newCode = (): string => Array.from(crypto.getRandomValues(new Uint32Array(NET.codeLength)), (v) => NET.codeLetters[v % NET.codeLetters.length]).join('');
export const cleanCode = (text: string): string => [...text.toUpperCase()].filter((c) => NET.codeLetters.includes(c)).join('').slice(0, NET.codeLength);

export class Link {
  private socket: WebSocket | null = null;
  private key = '';
  private seat: 0 | 1 | null = null;
  private closed = false;
  private lostAt = 0;

  constructor(readonly code: string, private readonly create: boolean, private readonly events: LinkEvents) {
    this.connect();
  }

  private connect(): void {
    const query = this.key ? `?schluessel=${this.key}` : this.create ? '?neu=1' : '';
    const socket = new WebSocket(serverUrl() + this.code + query);
    this.socket = socket;
    socket.onmessage = (e) => {
      if (socket !== this.socket) return;
      const m = JSON.parse(String(e.data)) as { t: string; platz?: 0 | 1; schluessel?: string; da?: boolean; zurueck?: boolean; grund?: Refusal };
      switch (m.t) {
        case 'platz': {
          const again = this.seat !== null;
          this.seat = m.platz!;
          this.key = m.schluessel!;
          this.lostAt = 0;
          this.events.seated(this.seat, m.da === true, again);
          return;
        }
        case 'dazu':
          this.events.joined(m.zurueck === true);
          return;
        case 'weg':
          this.events.left();
          return;
        case 'nein':
          this.fail(m.grund ?? 'verbindung');
          return;
        default:
          this.events.message(m);
      }
    };
    socket.onclose = () => {
      if (this.closed || socket !== this.socket) return;
      // Noch nie verbunden: Da ist kein Netz oder kein Server
      if (this.seat === null) {
        this.fail('verbindung');
        return;
      }
      this.lostAt ||= Date.now();
      if (Date.now() - this.lostAt > NET.giveUp * 1000) {
        this.fail('verbindung');
        return;
      }
      this.events.shaky();
      setTimeout(() => !this.closed && this.connect(), 900);
    };
  }

  private fail(why: Refusal): void {
    if (this.closed) return;
    this.close();
    this.events.failed(why);
  }

  send(m: { t: string }): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(m));
  }

  close(): void {
    this.closed = true;
    this.socket?.close();
  }
}

/** Schnelles Spiel: wartet, bis noch jemand sucht. Gibt eine Funktion zum Abbrechen zurück. */
export function findRival(found: (code: string, create: boolean) => void, failed: () => void): () => void {
  const socket = new WebSocket(`${serverUrl()}warteraum`);
  let done = false;
  socket.onmessage = (e) => {
    const m = JSON.parse(String(e.data)) as { t: string; code?: string; neu?: boolean };
    if (m.t !== 'raum' || done) return;
    done = true;
    // Der Zweite wartet kurz, bis der Erste den Raum geöffnet hat
    setTimeout(() => found(m.code!, m.neu === true), m.neu ? 0 : 1200);
  };
  socket.onclose = () => {
    if (done) return;
    done = true;
    failed();
  };
  return () => {
    done = true;
    socket.close();
  };
}
