/** Nachrichten zwischen Spiel und Server während einer Partie. Der Server versteht nur die Hülle, nie die Befehle darin. */
import type { Command } from '../sim/commands';

export type Seat = 0 | 1;
/** Was in einem Zug geschieht: Befehle eines Platzes, oder der Computer übernimmt einen Platz und gibt ihn zurück. */
export type Entry<C = Command> = [seat: Seat, cmds: C[]] | ['ki', seat: Seat, on: boolean];

export type ToServer<C = Command> =
  /** Bereit für alle Züge ab diesem. Nach dem Laden und nach jedem Abbruch. */
  | { t: 'her'; ab: number }
  /** Eigene Befehle, fortlaufend gezählt. Nach einem Funkloch kommen unbestätigte noch einmal. */
  | { t: 'tu'; nr: number; cmds: C[] }
  /** Lebenszeichen: so weit ist gerechnet, ab und zu mit Prüfsumme. */
  | { t: 'da'; n: number; sum?: [turn: number, sum: number] }
  /** Die Partie ist entschieden, oder der Spieler geht. */
  | { t: 'fertig' } | { t: 'ende' };

export type FromServer<C = Command> =
  /** Alle Züge von `ab` bis vor `bis` stehen fest. `c`: nur die mit Inhalt. `q`: letzter eigener Befehl, der angekommen ist. */
  | { t: 'zuege'; ab: number; bis: number; c?: [turn: number, entries: Entry<C>[]][]; q?: number }
  /** Bitte ein Abbild schicken. `ganz`: erst wenn alles Bekannte gerechnet ist. */
  | { t: 'foto'; ganz?: boolean };

/** Abbild unterwegs: Nummer des nächsten Zugs, ob gepackt, dann der Inhalt. */
const HEAD = 5;
export function wrapPhoto(turn: number, packed: boolean, body: Uint8Array): Uint8Array<ArrayBuffer> {
  const all = new Uint8Array(HEAD + body.length);
  new DataView(all.buffer).setUint32(0, turn);
  all[4] = packed ? 1 : 0;
  all.set(body, HEAD);
  return all;
}
export const photoTurn = (photo: Uint8Array): number => (photo.length > HEAD ? new DataView(photo.buffer, photo.byteOffset).getUint32(0) : -1);
export const photoBody = (photo: Uint8Array): { packed: boolean; body: Uint8Array<ArrayBuffer> } => ({ packed: photo[4] === 1, body: new Uint8Array(photo.subarray(HEAD)) });
