/** Verbindung zum Server. Reißt sie ab, versucht sie von selbst weiter, auf denselben Platz zurückzukommen. */
import { loadText, saveText } from '../app/storage';
import { NET } from '../data/net';
import type { Seat } from './protocol';

export type Refusal = 'leer' | 'voll' | 'vergeben' | 'verbindung';
export interface LinkEvents {
  /** Eigener Platz im Raum: 0 hat ihn erstellt. `other`: Ist der Mitspieler da? `match`: Hier läuft schon eine Partie. */
  seated(seat: Seat, other: boolean, again: boolean, match: unknown): void;
  joined(back: boolean): void;
  left(): void;
  message(m: { t: string }): void;
  photo(data: Uint8Array): void;
  /** Verbindung weg, es wird neu versucht. */
  shaky(): void;
  /** Beide Plätze sind besetzt, es wird noch ein paar Mal nachgesehen. */
  full(): void;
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

/* ---------- Letzter Raum: bleibt auch nach dem Neuladen der Seite bekannt ---------- */

const SAVED = 'rts-raum';
interface Ticket { code: string; key: string; at: number; playing: boolean }
function ticket(): Ticket | null {
  try {
    const t = JSON.parse(loadText(SAVED) ?? 'null') as Ticket | null;
    return t && typeof t.code === 'string' && Date.now() - t.at < NET.keepMatch * 60_000 ? t : null;
  } catch {
    return null;
  }
}
const keep = (t: Ticket | null): void => saveText(SAVED, JSON.stringify(t));
/** Code der Partie, in die man zurückkann, sonst null. */
export const openMatch = (): string | null => {
  const t = ticket();
  return t?.playing ? t.code : null;
};
export const forgetMatch = (): void => keep(null);

/** Versuche, bevor der erste Verbindungsaufbau als gescheitert gilt. Bei schwachem Netz klappt oft erst der zweite oder dritte. */
const FIRST_TRIES = 5;
/** So oft wird bei vollem Raum noch einmal nachgesehen. */
const FULL_TRIES = 6;

export class Link {
  private socket: WebSocket | null = null;
  private key = '';
  private seat: Seat | null = null;
  private closed = false;
  private tries = 0;
  private full = 0;
  private heard = 0;
  private readonly pulse: ReturnType<typeof setInterval>;
  /** In der Partie gibt es kein Aufgeben, nur der Spieler selbst kann gehen. */
  playing = false;

  constructor(readonly code: string, private readonly create: boolean, private readonly events: LinkEvents) {
    const known = ticket();
    if (known?.code === code) this.key = known.key;
    this.connect();
    this.pulse = setInterval(() => this.beat(), NET.pulse * 1000);
    // Wieder Netz oder wieder im Vordergrund: gleich nachsehen, nicht erst beim nächsten Takt
    window.addEventListener('online', this.wake);
    document.addEventListener('visibilitychange', this.wake);
  }

  private readonly wake = (): void => {
    if (!document.hidden) this.beat();
  };

  /** Lebenszeichen. Kommt lange nichts zurück, ist die Leitung tot, auch wenn der Browser es noch nicht gemerkt hat. */
  private beat(): void {
    const { socket } = this;
    if (this.closed || !socket) return;
    if (socket.readyState === WebSocket.OPEN) {
      if (Date.now() - this.heard > NET.silent * 1000) this.again(socket);
      else socket.send('p');
    } else if (socket.readyState === WebSocket.CONNECTING && Date.now() - this.heard > NET.silent * 1000) this.again(socket);
  }

  private connect(): void {
    const query = new URLSearchParams({ ...(this.key && { schluessel: this.key }), ...(this.create && this.seat === null && { neu: '1' }) }).toString();
    const socket = new WebSocket(`${serverUrl()}${this.code}${query && `?${query}`}`);
    socket.binaryType = 'arraybuffer';
    this.socket = socket;
    this.heard = Date.now();
    socket.onmessage = (e) => {
      if (socket !== this.socket) return;
      this.heard = Date.now();
      if (e.data === 'q') return;
      if (e.data instanceof ArrayBuffer) {
        this.events.photo(new Uint8Array(e.data));
        return;
      }
      const m = JSON.parse(String(e.data)) as { t: string; platz?: Seat; schluessel?: string; da?: boolean; zurueck?: boolean; grund?: Refusal; partie?: unknown };
      switch (m.t) {
        case 'platz': {
          const again = this.seat !== null;
          this.seat = m.platz!;
          this.key = m.schluessel!;
          this.tries = 0;
          this.remember();
          this.events.seated(this.seat, m.da === true, again, m.partie ?? null);
          return;
        }
        case 'dazu':
          this.events.joined(m.zurueck === true);
          return;
        case 'weg':
          this.events.left();
          return;
        case 'nein':
          // Wer eben aus dem Netz gefallen ist, hält seinen Platz noch ein paar Sekunden besetzt. Danach ist er frei
          if (m.grund === 'voll' && this.seat === null && this.full++ < FULL_TRIES) {
            this.socket = null;
            this.events.full();
            setTimeout(() => !this.closed && !this.socket && this.connect(), 2500);
            return;
          }
          this.fail(m.grund ?? 'verbindung');
          return;
        default:
          this.events.message(m);
      }
    };
    socket.onclose = () => socket === this.socket && this.again(socket);
  }

  /** Merkt sich den Platz, damit man auch nach dem Neuladen zurückfindet. */
  remember(): void {
    if (this.key) keep({ code: this.code, key: this.key, at: Date.now(), playing: this.playing });
  }

  private again(old: WebSocket): void {
    if (this.closed) return;
    this.socket = null;
    old.close();
    this.tries++;
    if (this.seat === null && this.tries >= FIRST_TRIES) {
      this.fail('verbindung');
      return;
    }
    this.events.shaky();
    setTimeout(() => !this.closed && !this.socket && this.connect(), Math.min(4000, 400 * 1.6 ** this.tries));
  }

  private fail(why: Refusal): void {
    if (this.closed) return;
    if (why === 'leer') forgetMatch();
    this.close();
    this.events.failed(why);
  }

  send(m: { t: string }): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(m));
  }

  sendPhoto(data: Uint8Array): void {
    if (this.socket?.readyState === WebSocket.OPEN && data.length < NET.largest) this.socket.send(new Uint8Array(data));
  }

  close(): void {
    this.closed = true;
    clearInterval(this.pulse);
    window.removeEventListener('online', this.wake);
    document.removeEventListener('visibilitychange', this.wake);
    this.socket?.close();
  }
}

/** Schnelles Spiel: wartet, bis noch jemand sucht. Gibt eine Funktion zum Abbrechen zurück. */
export function findRival(found: (code: string, create: boolean) => void, failed: () => void): () => void {
  const socket = new WebSocket(`${serverUrl()}warteraum`);
  let done = false;
  const pulse = setInterval(() => socket.readyState === WebSocket.OPEN && socket.send('p'), NET.pulse * 1000);
  const end = (): void => {
    done = true;
    clearInterval(pulse);
  };
  socket.onmessage = (e) => {
    if (e.data === 'q' || done) return;
    const m = JSON.parse(String(e.data)) as { t: string; code?: string; neu?: boolean };
    if (m.t !== 'raum') return;
    end();
    // Der Zweite wartet kurz, bis der Erste den Raum geöffnet hat
    setTimeout(() => found(m.code!, m.neu === true), m.neu ? 0 : 1200);
  };
  socket.onclose = () => {
    if (done) return;
    end();
    failed();
  };
  return () => {
    end();
    socket.close();
  };
}
