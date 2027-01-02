/** Symbole als SVG: Abzeichen der Generäle, Fähigkeiten und Superwaffen. */
import type { GeneralType } from '../data/generals';
import type { PowerType } from '../data/powers';
import type { SuperweaponType } from '../data/superweapons';
import type { UpgradeType } from '../data/upgrades';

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
  sperrfeuer: card('M28 4c8 8 10 16 10 26v20H18V30C18 20 20 12 28 4zM60 24c8 8 10 16 10 26v20H50V50c0-10 2-18 10-26zM86 0c6 7 8 13 8 22v16H78V22c0-9 2-15 8-22zM6 84l14-8 12 10 14-12 14 12 14-10 20 10v10H6z'),
  napalm: card('M52 4c4 18 24 26 24 52a26 34 0 0 1-52 0c0-14 8-20 12-32 6 6 8 10 8 16 6-8 10-20 8-36zM50 58c-8 8-12 12-12 20a12 13 0 0 0 24 0c0-8-4-12-12-20z').replace('<path', '<path fill-rule="evenodd"'),
  gift: card('M50 6a34 32 0 0 1 22 56v14H28V62A34 32 0 0 1 50 6zM36 30a9 9 0 1 0 .1 0zM64 30a9 9 0 1 0 .1 0zM50 48l-6 12h12zM30 82h40v12H30z').replace('<path', '<path fill-rule="evenodd"'),
  drohnen: card('M50 14l10 20 34-8-26 20 10 12H22l10-12L6 26l34 8zM30 68l5 9 17-4-13 10 5 6H16l5-6L8 73l17 4zM72 68l5 9 17-4-13 10 5 6H58l5-6-13-10 17 4z'),
  orbital: card('M44 0h12v54H44zM50 56a20 20 0 1 1-.1 0zM50 66a10 10 0 1 0 .1 0zM6 72h16v8H6zM78 72h16v8H78zM18 46l12 10-6 6-12-10zM82 46L70 56l6 6 12-10z').replace('<path', '<path fill-rule="evenodd"'),
  schild: card('M50 4l40 14v28c0 26-20 40-40 50C30 86 10 72 10 46V18zM50 18L24 27v20c0 16 12 26 26 34 14-8 26-18 26-34V27z').replace('<path', '<path fill-rule="evenodd"'),
  sturm: card('M8 20l28 30L8 80h20l28-30-28-30zM46 20l28 30-28 30h20l28-30-28-30z'),
  reserve: card('M10 34h34l8-14h26l10 14v16H10zM52 26l44-10v7L56 34zM4 54h92l-8 26H12zM22 62a6 6 0 1 0 .1 0zM42 62a6 6 0 1 0 .1 0zM62 62a6 6 0 1 0 .1 0zM80 62a6 6 0 1 0 .1 0z').replace('<path', '<path fill-rule="evenodd"'),
  nachschub: card('M50 4l42 20v46L50 94 8 70V24zM50 16L24 28l26 12 26-12zM18 38v26l26 14V50zM82 38L56 50v28l26-14z').replace('<path', '<path fill-rule="evenodd"'),
};

const RED = '#ff8a66';
const SOFT = '#ffd98a';
/** Startrampe: aufsteigende Rakete mit Feuerstrahl. */
export const MISSILE_ICON = card('M50 2c10 10 14 22 14 34v24l12 12v12l-16-8H40l-16 8V72l12-12V36C36 24 40 12 50 2zM50 24a6 6 0 1 0 .1 0zM42 80h16l-3 14-5-6-5 6z', RED);
export const SUPER_ICONS: Record<SuperweaponType, string> = {
  einschlag: card('M62 0l-8 44 14-10-6 22 20-6-16 18 28 6-28 6 14 16-20-8-2 22-10-20-16 14 6-20-26 2 22-12-18-14 22 4z', RED),
  teppich: card('M50 4l44 34-10 4-20-10-14 14-14-14-20 10-10-4zM24 58l6 14-6 12-6-12zM50 62l6 14-6 12-6-12zM76 58l6 14-6 12-6-12z', RED),
  partikel: card('M46 0h8l6 62h-20zM50 58l34 22-26-2 6 22-14-16-14 16 6-22-26 2z', RED),
  atom: card('M50 6c22 0 36 12 36 26 0 10-8 16-18 18H58c0 14 4 26 14 36H28c10-10 14-22 14-36H32c-10-2-18-8-18-18C14 18 28 6 50 6zM18 92h64v6H18z', RED),
  feuersturm: card('M52 4c4 18 24 26 24 52a26 34 0 0 1-52 0c0-14 8-20 12-32 6 6 8 10 8 16 6-8 10-20 8-36zM50 62c-8 8-10 12-10 18a10 12 0 0 0 20 0c0-6-4-10-10-18z', RED),
  hyperschall: card('M92 6L62 14 30 46l-14-2-10 12 18 4-8 16 16-8 4 18 12-10-2-14 32-32zM18 78l-12 16 16-12zM34 84l-8 12 14-10z', RED),
  giftsturm: card('M50 10a26 24 0 0 1 14 44l2 12H34l2-12a26 24 0 0 1 14-44zM40 30a6 6 0 1 0 .1 0zM60 30a6 6 0 1 0 .1 0zM18 72l64 18-3 7-64-18zM82 72L18 90l3 7 64-18z', RED),
  drohnenschwarm: card('M30 10l22 16-22 6-22-6zM74 22l20 14-20 6-20-6zM44 50l26 18-26 8-26-8zM80 60l16 12-16 5-16-5z', RED),
  raketenhagel: card('M30 0l8 14v34l8 12H14l8-12V14zM70 14l8 14v34l8 12H54l8-12V28zM26 66h8v26h-8zM66 80h8v16h-8z', RED),
};

const line = (path: string): string => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;

/** Symbole der Befehlsknöpfe, Schlüssel ist die Nummer des Knopfs. */
export const KIND_ICONS = {
  alle: line('<path d="M12 3l9 5-9 5-9-5zM3 12.500l9 5 9-5M3 17l9 5 9-5"/>'),
  panzer: line('<path d="M3 16h18l-2 4H5zM6 11h10l3 4H4zM15 12h7"/>'),
  soldaten: line('<path d="M7.500 9a4.500 4.500 0 0 1 9 0M6 9h12M9 9v2a3 3 0 0 0 6 0V9M4 22c0-5 3-7 8-7s8 2 8 7"/>'),
  luft: line('<path d="M12 2l2 7 8 5v2l-8-2v4l3 2v2l-5-1-5 1v-2l3-2v-4l-8 2v-2l8-5z"/>'),
  schiffe: line('<path d="M3 14h18l-3 6H6zM7 14V9h7l3 5M10 9V4h2v5M2 22c2-1.500 4-1.500 6 0 2-1.500 4-1.500 6 0 2-1.500 4-1.500 6 0"/>'),
  traeger: line('<path d="M2 13h20l-2 5H5zM14 13V8h4v5M4 10h7M7 8l4 2-4 2M2 22c2-1.500 4-1.500 6 0 2-1.500 4-1.500 6 0 2-1.500 4-1.500 6 0"/>'),
  boote: line('<path d="M3 9h14l4 3v4H5zM17 9v7M7 9V6h2v3M11 9V6h2v3M2 21c2-1.500 4-1.500 6 0 2-1.500 4-1.500 6 0 2-1.500 4-1.500 6 0"/>'),
};

export const SHAPE_ICONS = {
  linie: line('<path fill="currentColor" d="M1.5 6h3v3h-3zM7 6h3v3h-3zM12.5 6h3v3h-3zM18 6h3v3h-3z"/><path d="M4 12h3v3h-3zM10.5 12h3v3h-3zM17 12h3v3h-3z"/>'),
  offen: line('<path fill="currentColor" d="M2 3h3v3H2zM10.5 3h3v3h-3zM19 3h3v3h-3z"/><path d="M6.2 10.5h3v3h-3zM14.8 10.5h3v3h-3zM2 18h3v3H2zM10.5 18h3v3h-3zM19 18h3v3h-3z"/>'),
  kolonne: line('<path fill="currentColor" d="M7 1.5h3v3h-3zM13.5 1.5h3v3h-3z"/><path d="M7 7.5h3v3h-3zM13.5 7.5h3v3h-3zM7 13.5h3v3h-3zM13.5 13.5h3v3h-3zM7 19.5h3v3h-3zM13.5 19.5h3v3h-3z"/>'),
  karree: line('<path fill="currentColor" d="M3 3h3v3h-3zM10.5 3h3v3h-3zM18 3h3v3h-3zM3 10.5h3v3h-3zM18 10.5h3v3h-3zM3 18h3v3h-3zM10.5 18h3v3h-3zM18 18h3v3h-3z"/><path d="M10.5 10.5h3v3h-3z"/>'),
  aus: line('<path d="M6 6l12 12M18 6L6 18"/>'),
};

export const COMMAND_ICONS: Record<string, string> = {
  cBox: line('<path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5" /><path d="M8 12h8M12 8v8"/>'),
  cDoz: line('<path d="M3 5v14M3 12h4M8 17h12M8 17V9h6l2 4h4v4M9 9V6h4v3"/><circle cx="10" cy="19" r="1.5"/><circle cx="18" cy="19" r="1.5"/>'),
  cBase: line('<path d="M3 21V10l9-6 9 6v11M9 21v-6h6v6M12 4V1h5v3"/>'),
  cAm: line('<path d="M4 20L18 6M13 5l7-1-1 7M4 14l6 6M3 21l2-2"/>'),
  cGuard: line('<path d="M12 2l8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>'),
  cEscort: line('<path d="M9 13h6l-1 4h-4z"/><path d="M12 13V9"/><path d="M12 2v3M10.500 3.500L12 5l1.500-1.500M12 22v-3M10.500 20.500L12 19l1.500 1.500M2 13h3M3.500 11.500L5 13l-1.500 1.500M22 13h-3M20.500 11.500L19 13l1.500 1.500"/>'),
  cSide: line('<path d="M4 8h14l-4-4M20 16H6l4 4"/>'),
  cFoes: line('<rect x="5" y="7" width="14" height="11"/><path d="M12 7V3M9 12h.01M15 12h.01M9 15h6M2 11v4M22 11v4"/>'),
  cErase: line('<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5M9.500 9.500l5 5M14.500 9.500l-5 5"/>'),
  cDeck: line('<path d="M2 15h20l-3 5H6z"/><path d="M15 15v-4h3v4"/><path d="M4 9h7M8 6l3 3-3 3M20 6h-6"/>'),
  cSail: line('<path d="M3 14h18l-3 6H6z"/><path d="M12 14V4M12 4l6 7h-6M9 14V9"/>'),
  cForm: line('<path d="M12 2l3 4H9zM6 10l3 4H3zM18 10l3 4h-6zM6 18l3 4H3zM12 18l3 4H9zM18 18l3 4h-6z"/>'),
  cPatrol: line('<path d="M4 12a8 8 0 0 1 14-5.300M20 12a8 8 0 0 1-14 5.300"/><path d="M18 2v5h-5M6 22v-5h5"/><circle cx="12" cy="12" r="2"/>'),
  cDig: line('<path d="M2 20h20M3 16h5a1.500 1.500 0 0 1 0 4M10 16h5a1.500 1.500 0 0 1 0 4M17 16h4M6 12h5a1.500 1.500 0 0 1 0 4M13 12h5a1.500 1.500 0 0 1 0 4M12 2v6M9 5l3 3 3-3"/>'),
  cSmoke: line('<path d="M6 18a4 4 0 0 1-.5-8A6 6 0 0 1 17 8.500a4.700 4.700 0 0 1 1 9.400z"/><path d="M4 21.500h9M16 21.500h4"/>'),
  cStop: line('<path d="M8 2.5h8l5.5 5.5v8L16 21.5H8L2.5 16V8z"/><path d="M8 12h8"/>'),
  cStance: line('<circle cx="12" cy="12" r="7"/><path d="M12 1v6M12 17v6M1 12h6M17 12h6"/>'),
  cRep: line('<path d="M14 6a5 5 0 0 1 7-3l-3 3 1 2 2 1 3-3a5 5 0 0 1-7 6L8 21a2.5 2.5 0 0 1-4-4l9-8a5 5 0 0 1 1-3z" transform="translate(-1.5 0)"/>'),
  cTurn: line('<path d="M20 12a8 8 0 1 1-3-6.2M20 2v5h-5"/>'),
  cEvac: line('<path d="M10 3H4v18h6M9 12h12M16 7l5 5-5 5"/>'),
  cGate: line('<path d="M3 21V7l3-3h1v17M21 21V7l-3-3h-1v17M7 9h10M7 21h10"/><path d="M12 19v-6M9.500 15l2.500-2.500 2.500 2.500"/>'),
  cSell: line('<circle cx="12" cy="12" r="9"/><path d="M15 8.5c-1-1-5-1.5-5.5.5-.5 2.5 5.5 1.5 5 4-.5 2-4.5 1.5-6 0M12 5v14"/>'),
  cNone: line('<path d="M5 5l14 14M19 5L5 19"/>'),
};
/** Haltung: Fadenkreuz, Schild mit Balken, durchgestrichen. */
export const STANCE_ICONS = {
  frei: COMMAND_ICONS.cStance!,
  halten: line('<circle cx="12" cy="12" r="7"/><path d="M12 1v6M12 17v6M1 12h6M17 12h6M8 12h8"/><path d="M4 23h16"/>'),
  ruhe: line('<circle cx="12" cy="12" r="9"/><path d="M5.5 5.5l13 13"/>'),
};

export const TAB_ICONS = {
  b: line('<path d="M3 21V9l6 4V9l6 4V4h6v17zM7 17h2M12 17h2M17 17h1"/>'),
  d: line('<path d="M12 2l8 3v6c0 5.500-3.500 9-8 11-4.500-2-8-5.500-8-11V5zM12 7v9M8 11.500h8"/>'),
  i: KIND_ICONS.soldaten,
  u: KIND_ICONS.panzer,
  a: KIND_ICONS.luft,
  s: line('<path d="M3 14h18l-3 6H6zM7 14V9h7l3 5M10 9V4h2v5M2 22c2-1.5 4-1.5 6 0 2-1.5 4-1.5 6 0 2-1.5 4-1.5 6 0"/>'),
  g: line('<path d="M12 2l3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21l1.4-7L2 9.3l7-.8z"/>'),
};

export const BOARD_ICON = card('M50 4l12 26 28 4-20 20 5 28-25-14-25 14 5-28-20-20 28-4z', '#ffd27a');

/** Verbesserungen im Techzentrum. */
export const UPGRADE_ICONS: Record<UpgradeType, string> = {
  munition: card('M40 8c10 10 14 22 14 34v46H26V42C26 30 30 18 40 8zM68 24c7 8 10 16 10 26v38H60V50c0-10 2-18 8-26z', SOFT),
  panzerung: card('M50 6l38 14v28c0 24-18 38-38 46C30 86 12 72 12 48V20z', SOFT),
  antrieb: card('M50 14a36 36 0 1 0 .1 0zM50 30l8 16 18 4-18 6-8 16-8-16-18-6 18-4z', SOFT),
  westen: card('M28 10l12 8h20l12-8 14 16-8 14v48H22V40l-8-14zM42 34h16v36H42z', SOFT),
  nachschub: card('M12 30l38-18 38 18v42L50 90 12 72zM50 48L18 33v35l32 15zM56 48v35l26-15V33z', SOFT),
};
