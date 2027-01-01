/** Aufstellung: dein Bündnis links, die Gegner rechts, jeder mit Flagge, General und Farbe. Für die Gefechtsauswahl und den Ladebildschirm. */
import { COUNTRIES, type CountryType } from '../data/countries';
import { GENERALS, type GeneralType } from '../data/generals';
import { TEAM_COLORS, type TeamColor } from '../data/teamColors';
import { GENERAL_ICONS } from './icons';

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

const flag = (c: CountryType | null): string => (c ? `<canvas data-flag="${c}"></canvas>` : '<span class="any">?</span>');

/** `chosen`: Karten sind Knöpfe, diese ist gewählt. */
export function lineupHtml(list: readonly Fighter[], chosen?: number): string {
  const mine = list.find((f) => f.you)?.side;
  const roles = rolesOf(list);
  const tag = chosen === undefined ? 'div' : 'button';
  const card = (f: Fighter, i: number): string => {
    const name = f.country ? COUNTRIES[f.country].name : 'Zufall';
    const general = f.general ? `${GENERAL_ICONS[f.general]}<span>${f.country ? COUNTRIES[f.country].generals[f.general].replace(/^General(in)? /, '') : GENERALS[f.general].title}</span>` : '<span>General: Zufall</span>';
    return `<${tag} class="fighter${f.you ? ' you' : ''}" data-i="${i}" style="--farbe:${TEAM_COLORS[f.color].paint}"${chosen === undefined ? '' : ` aria-pressed="${i === chosen}"`}>` +
      `${flag(f.country)}<small>${roles[i]}</small><b>${name}</b><em>${general}</em></${tag}>`;
  };
  const camp = (friend: boolean, title: string): string =>
    `<div class="camp ${friend ? 'friends' : 'foes'}"><h3>${title}</h3>${list.map((f, i) => ((f.side === mine) === friend ? card(f, i) : '')).join('')}</div>`;
  const alone = list.filter((f) => f.side === mine).length === 1;
  const foes = new Set(list.filter((f) => f.side !== mine).map((f) => f.side)).size;
  return `<div class="lineup">${camp(true, alone ? 'Du' : 'Dein Bündnis')}<i class="vs">VS</i>${camp(false, foes > 1 ? 'Jeder gegen jeden' : list.length > 2 ? 'Gegner' : 'Gegner')}</div>`;
}

/** Kurzfassung in einer Zeile: kleine Flaggen im Rahmen der Teamfarbe. */
export function shortLineup(list: readonly Fighter[]): string {
  const mine = list.find((f) => f.you)?.side;
  const chip = (f: Fighter): string => `<span class="chip" style="--farbe:${TEAM_COLORS[f.color].paint}" title="${f.country ? COUNTRIES[f.country].name : 'Zufall'}">${flag(f.country)}</span>`;
  return `<span class="chips">${list.filter((f) => f.side === mine).map(chip).join('')}<em>VS</em>${list.filter((f) => f.side !== mine).map(chip).join('')}</span>`;
}
