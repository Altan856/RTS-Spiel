/** „Land gegen Land“: dein Bündnis links, die Gegner rechts, jeder mit wehender Flagge, General und Farbe. Im Startmenü wählbar, beim Laden nur zum Ansehen. */
import { COUNTRIES, type CountryType } from '../data/countries';
import { GENERALS, type GeneralType } from '../data/generals';
import { TEAM_COLORS } from '../data/teamColors';
import { GENERAL_ICONS } from './icons';
import type { Fighter } from './lineup';

const GENERALS_ART = import.meta.glob<string>('../assets/generaele/*.webp', { query: '?url', import: 'default', eager: true });
const PREVIEWS = import.meta.glob<string>('../assets/vorschau/*.webp', { query: '?url', import: 'default', eager: true });

/** Gesicht eines Generals: eigenes Bild, sonst der Offizier seines Landes. */
export function faceOf(country: CountryType, general: GeneralType | null): string {
  const look = COUNTRIES[country].look;
  return (general && GENERALS_ART[`../assets/generaele/${look || 'syndikat'}-${general}.webp`]) ?? GENERALS_ART[`../assets/generaele/${look || 'syndikat'}-offizier.webp`] ?? '';
}

export type VersusField = 'country' | 'general' | 'color' | 'start';
export interface Contender extends Fighter {
  role: string;
  status: string;
  state?: 'bereit' | 'wartet';
  start: number | null;
  /** Was sich hier ändern lässt. */
  open: readonly VersusField[];
}

export const nameOfGeneral = (c: CountryType | null, g: GeneralType | null): string => (!g ? 'Zufall' : c ? COUNTRIES[c].generals[g] : GENERALS[g].title);

export function versusHtml(list: readonly Contender[]): string {
  const mine = list.find((f) => f.you)?.side;
  const friends = list.filter((f) => f.side === mine);
  const foes = list.filter((f) => f.side !== mine);
  const card = (f: Contender): string => {
    const i = list.indexOf(f);
    const field = (key: VersusField, label: string, html: string): string =>
      f.open.includes(key) ? `<button class="f-${key}" data-seat="${i}" data-field="${key}" aria-label="${f.role}: ${label}">${html}</button>` : `<div class="f-${key}">${html}</div>`;
    const unit = f.country && f.general ? PREVIEWS[`../assets/vorschau/${COUNTRIES[f.country].look}-${GENERALS[f.general].unit}.webp`] : undefined;
    const facts = f.general ? `<p class="facts"><span class="plus">${GENERALS[f.general].strengths.join(', ')}</span><span class="minus">${GENERALS[f.general].weaknesses.join(', ')}</span></p>` : '';
    return `<article class="duelist${f.you ? ' you' : ''}${f.country ? '' : ' blind'}" style="--farbe:${TEAM_COLORS[f.color].paint}"><div class="art" aria-hidden="true">` +
      (f.country ? `<canvas data-flag="${f.country}" data-still></canvas><canvas class="banner" data-flag="${f.country}" data-still></canvas>${unit ? `<img class="unit" alt="" src="${unit}">` : ''}<img class="face" alt="" src="${faceOf(f.country, f.general)}">` : '<span>?</span>') +
      `</div><div class="words"><small class="${f.state ?? ''}">${f.role}${f.status ? `<em> · ${f.status}</em>` : ''}</small>` +
      field('country', 'Land', `<b>${f.country ? COUNTRIES[f.country].name : 'Zufall'}</b>`) +
      field('general', 'General', `${f.general ? GENERAL_ICONS[f.general] : ''}<span>${f.general ? nameOfGeneral(f.country, f.general) : 'General: Zufall'}</span>`) + facts +
      (f.open.length ? `<div class="extras">${field('color', 'Farbe', '<i></i><span>Farbe</span>')}${f.open.includes('start') || f.start !== null ? field('start', 'Startplatz', `<span>${f.start === null ? 'Platz: Zufall' : `Platz ${f.start + 1}`}</span>`) : ''}</div>` : '') +
      '</div></article>';
  };
  const camp = (side: Contender[], name: string): string => `<div class="camp ${name}" data-count="${side.length}">${side.map(card).join('')}</div>`;
  return `<div class="versus">${camp(friends, 'friends')}<canvas class="fire" aria-hidden="true"></canvas><i class="vs" aria-hidden="true">VS</i>${camp(foes, 'foes')}</div>`;
}
