/** Wer mitspielt und wie er heißt: Du, Verbündeter, Gegner. */
import type { CountryType } from '../data/countries';
import type { GeneralType } from '../data/generals';
import type { TeamColor } from '../data/teamColors';

export interface Fighter {
  /** null = Zufall. */
  country: CountryType | null;
  general: GeneralType | null;
  color: TeamColor;
  /** Nummer des Bündnisses. */
  side: number;
  /** Spielt an diesem Gerät. */
  you: boolean;
}

/** Bezeichnung je Seite: Du, Verbündeter, Gegner, bei mehreren mit Nummer. */
export function rolesOf(list: readonly Fighter[]): string[] {
  const mine = list.find((f) => f.you)?.side;
  const count = (friend: boolean): number => list.filter((f) => !f.you && (f.side === mine) === friend).length;
  let [friends, foes] = [0, 0];
  return list.map((f) => {
    if (f.you) return 'Du';
    const friend = f.side === mine;
    const n = friend ? ++friends : ++foes;
    return (friend ? 'Verbündeter' : 'Gegner') + (count(friend) > 1 ? ` ${n}` : '');
  });
}
