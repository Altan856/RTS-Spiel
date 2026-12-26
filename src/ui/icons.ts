/** Symbole als SVG: Abzeichen der Generäle, Fähigkeiten und Superwaffen. */
import type { GeneralType } from '../data/generals';
import type { PowerType } from '../data/powers';
import type { SuperweaponType } from '../data/superweapons';

const badge = (path: string): string => `<svg class="badge" viewBox="0 0 64 64" aria-hidden="true">${path}</svg>`;

/** Abzeichen: Kette mit Turm, Schwinge, gekreuzte Geschossbahnen. */
export const GENERAL_ICONS: Record<GeneralType, string> = {
  panzer: badge('<path d="M8 40h48l-6 12H14zM16 26h26l6 10H12zM38 28h22v5H42z"/><circle cx="18" cy="46" r="3" class="cut"/><circle cx="32" cy="46" r="3" class="cut"/><circle cx="46" cy="46" r="3" class="cut"/>'),
  luft: badge('<path d="M32 8l5 16 23 14v6l-22-6-1 12 7 5v4l-12-3-12 3v-4l7-5-1-12-22 6v-6l23-14z"/>'),
  artillerie: badge('<path d="M12 8l10 4 22 30-8 6L14 18zM52 8l-10 4-22 30 8 6 22-30zM10 52h44v6H10z"/>'),
};

const card = (path: string, color = '#d9f3f2'): string =>
  `<svg viewBox="-35 -14 170 150"><path d="${path}" fill="${color}" stroke="${color}" stroke-width="2" stroke-linejoin="round"/></svg>`;

export const POWER_ICONS: Record<PowerType, string> = {
  luft: card('M10 60L70 34l18-22 8 3-8 24 10 34-9 3-22-26-20 9 2 14-8 3-7-14-15-6z'),
  drop: card('M50 8C26 8 10 24 10 40c8-6 14-6 20 0 6-6 14-6 20 0 6-6 14-6 20 0 6-6 12-6 20 0C90 24 74 8 50 8zM12 42l34 30M88 42L54 72M50 42v28M42 70h16v18H42z'),
  rep: card('M38 10h24v28h28v24H62v28H38V62H10V38h28z'),
  spaeh: card('M50 22C26 22 10 48 6 52c4 4 20 30 44 30s40-26 44-30C90 48 74 22 50 22zM50 36a16 16 0 1 1 0 32a16 16 0 1 1 0-32z').replace('<path', '<path fill-rule="evenodd"'),
  emp: card('M56 4L20 54h22l-8 42 44-56H54z'),
};

const RED = '#ff8a66';
export const SUPER_ICONS: Record<SuperweaponType, string> = {
  einschlag: card('M62 0l-8 44 14-10-6 22 20-6-16 18 28 6-28 6 14 16-20-8-2 22-10-20-16 14 6-20-26 2 22-12-18-14 22 4z', RED),
  teppich: card('M50 4l44 34-10 4-20-10-14 14-14-14-20 10-10-4zM24 58l6 14-6 12-6-12zM50 62l6 14-6 12-6-12zM76 58l6 14-6 12-6-12z', RED),
  raketenhagel: card('M30 0l8 14v34l8 12H14l8-12V14zM70 14l8 14v34l8 12H54l8-12V28zM26 66h8v26h-8zM66 80h8v16h-8z', RED),
};
