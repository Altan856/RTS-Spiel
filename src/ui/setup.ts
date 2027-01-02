/**
 * Startseite einer Partie, gemeinsam für Gefecht, Sandbox und Mehrspieler: alle Mitspieler als Tabelle nach Bündnissen, daneben die Karte und die Regeln.
 * Ein Tipp auf ein Feld öffnet die Auswahl dazu. Was gewählt wird, entscheidet die Seite, der diese Ansicht gehört.
 */
import { COUNTRIES, COUNTRY_TYPES, type CountryType } from '../data/countries';
import { GENERAL_TYPES, GENERALS, type GeneralType, unitFor } from '../data/generals';
import { MAP_GRID, MAP_TYPES, MAPS, type MapType } from '../data/map';
import { SUPERWEAPONS } from '../data/superweapons';
import { TEAM_COLOR_TYPES, TEAM_COLORS, type TeamColor } from '../data/teamColors';
import { UNITS } from '../data/units';
import { homesFor } from '../map/homes';
import type { Pictures } from '../render/thumbnails';
import { byId } from './dom';
import { GENERAL_ICONS } from './icons';
import { mountFlags, startFlags } from './waveFlags';

/** Bilder der Generals-Einheiten je Land, damit die Auswahl stimmt, bevor die Modelle geladen sind. */
const PREVIEWS = import.meta.glob<string>('../assets/vorschau/*.webp', { query: '?url', import: 'default', eager: true });
const preview = (name: string): string | undefined => PREVIEWS[`../assets/vorschau/${name}.webp`];
export const mapPicture = (map: MapType): string => preview(`karte-${map}`) ?? '';

export interface Option { value: string; name: string; text?: string }
/** Regel mit fester Auswahl. */
export interface Rule { key: string; label: string; value: string; options: readonly Option[]; text?: string }
export type SeatField = 'country' | 'general' | 'color' | 'start';
export interface Seat {
  role: string;
  /** Kleine Zeile darunter, etwa die Schwierigkeit. */
  status: string;
  /** `bereit`, `wartet` oder nichts. */
  state?: 'bereit' | 'wartet';
  you: boolean;
  side: number;
  country: CountryType | null;
  general: GeneralType | null;
  color: TeamColor;
  /** Gewählter Startplatz, null = wird ausgelost. */
  start: number | null;
  /** Was sich hier ändern lässt. */
  open: readonly SeatField[];
  /** Darf Land und General dem Zufall überlassen. */
  random: boolean;
}
export interface SetupState {
  mode: Rule;
  seats: readonly Seat[];
  map: MapType;
  /** So viele Startplätze muss eine Karte haben. */
  players: number;
  rules: readonly Rule[];
  /** Karte und Regeln gehören jemand anderem. */
  locked: boolean;
}
type Pick = (seat: number | null, key: string, value: string) => void;

const RANDOM = '<span class="any">?</span>';
const flag = (c: CountryType | null): string => (c ? `<canvas data-flag="${c}"></canvas>` : RANDOM);
const generalName = (c: CountryType | null, g: GeneralType | null): string => (!g ? 'Zufall' : c ? COUNTRIES[c].generals[g].replace(/^General(in)? /, '') : GENERALS[g].title);
const seaOf = (m: MapType): string => (MAPS[m].islands ? 'Inseln' : MAPS[m].naval ? 'Land und Meer' : MAPS[m].towns ? 'Stadt' : 'Land');

/** Offene Auswahl, es gibt nur eine auf einmal. */
let closeOpen: (() => void) | null = null;
/** Schließt die Auswahl. false = es war keine offen. */
export function closePicker(): boolean {
  if (!closeOpen) return false;
  closeOpen();
  return true;
}

export class SetupView {
  private state: SetupState | null = null;
  /** Wessen General unten ausführlich steht. */
  private shown = 0;
  private readonly drawn = new Map<string, string>();

  constructor(private readonly root: HTMLElement, private readonly pictures: Pictures, private readonly pick: Pick) {
    root.classList.add('setup');
    root.innerHTML = '<div class="modes" role="tablist"></div><p class="modeText"></p>' +
      '<section class="seats"></section>' +
      '<section class="field"><div class="plan"><canvas width="480" height="480" role="img" aria-label="Karte mit Startplätzen"></canvas></div><div class="mapInfo"></div></section>' +
      '<section class="rules"></section><section class="about"></section>';
    root.addEventListener('click', (e) => this.click(e));
  }

  private part(name: string): HTMLElement {
    return this.root.querySelector<HTMLElement>(`.${name}`)!;
  }

  /** Zeichnet nur, was sich geändert hat, sonst zucken die Flaggen. */
  private fill(name: string, html: string): void {
    if (this.drawn.get(name) === html) return;
    this.drawn.set(name, html);
    const box = this.part(name);
    box.innerHTML = html;
    mountFlags(box);
  }

  open(): void {
    this.shown = 0;
    if (this.state) this.show(this.state);
    startFlags();
  }

  show(state: SetupState): void {
    this.state = state;
    const { mode, seats, map, rules, locked } = state;
    this.shown = Math.min(this.shown, seats.length - 1);
    this.fill('modes', mode.options.map((o) => `<button role="tab" data-mode="${o.value}" aria-selected="${o.value === mode.value}"${locked ? ' disabled' : ''}>${o.name}</button>`).join(''));
    this.fill('modeText', mode.options.find((o) => o.value === mode.value)?.text ?? '');
    this.fill('seats', this.seatsHtml(seats));
    const { name, text, homes } = MAPS[map];
    const own = seats.find((s) => s.you)!;
    this.fill('mapInfo', `<div><b>${name}</b><small>${seaOf(map)}, bis ${homes.length} Spieler</small></div>${locked ? '' : '<button data-maps>Karte ändern</button>'}<p>${text}. ${own.start === null ? 'Tippe einen Startplatz an, sonst wird ausgelost.' : `Du startest auf Platz ${own.start + 1}.`}</p>`);
    this.fill('rules', `<h2>${locked ? 'Regeln, bestimmt der Gastgeber' : 'Regeln'}</h2><div>${rules.map((r) => `<button data-rule="${r.key}"${locked ? ' disabled' : ''}><small>${r.label}</small><b>${r.options.find((o) => o.value === r.value)?.name ?? ''}</b></button>`).join('')}</div>`);
    this.fill('about', this.aboutHtml(seats[this.shown]!));
    this.drawMap();
  }

  private seatsHtml(seats: readonly Seat[]): string {
    const mine = seats.find((s) => s.you)!.side;
    const sides = [...new Set([mine, ...seats.map((s) => s.side)])];
    const row = (s: Seat): string => {
      const i = seats.indexOf(s);
      const cell = (key: SeatField, label: string, html: string): string =>
        `<button class="f-${key}" data-seat="${i}" data-field="${key}" aria-label="${s.role}: ${label}"${s.open.includes(key) ? '' : ' disabled'}>${html}</button>`;
      const place = s.start === null ? '<b>?</b>' : `<b>${s.start + 1}</b>`;
      return `<div class="seat${s.you ? ' you' : ''}${i === this.shown ? ' shown' : ''}" data-i="${i}" style="--farbe:${TEAM_COLORS[s.color].paint}">` +
        `<div class="who"><b>${s.role}</b><small${s.state ? ` class="${s.state}"` : ''}>${s.status}</small></div>` +
        cell('country', 'Land', `${flag(s.country)}<b>${s.country ? COUNTRIES[s.country].name : 'Zufall'}</b>`) +
        cell('general', 'General', `${s.general ? GENERAL_ICONS[s.general] : RANDOM}<span><b>${generalName(s.country, s.general)}</b><small>${s.general ? GENERALS[s.general].title : 'General'}</small></span>`) +
        cell('color', 'Farbe', '<i></i>') + cell('start', 'Startplatz', place) + '</div>';
    };
    const several = sides.length > 2;
    return '<div class="cols" aria-hidden="true"><span>Spieler</span><span>Land</span><span>General</span><span>Farbe</span><span>Platz</span></div>' + sides.map((side, n) => {
      const list = seats.filter((s) => s.side === side);
      const title = side === mine ? (list.length > 1 ? 'Dein Bündnis' : 'Deine Seite') : several ? `Gegner ${n}` : list.length > 1 ? 'Gegnerisches Bündnis' : 'Gegner';
      return `<div class="team ${side === mine ? 'mine' : 'foes'}"><h2>${title}</h2>${list.map(row).join('')}</div>`;
    }).join('');
  }

  /** Bild der Spezialeinheit eines Generals. */
  private generalPicture(country: CountryType | null, g: GeneralType): string {
    const { unit } = GENERALS[g];
    const look = country ? COUNTRIES[country].look : 'usa';
    return preview(`${look}-${unit}`) ?? this.pictures.of(country ? COUNTRIES[country].look : '', unit) ?? '';
  }

  /** Stärken, Schwächen, Einheit und Superwaffe. */
  private generalFacts(country: CountryType | null, g: GeneralType): string {
    const { strengths, weaknesses } = GENERALS[g];
    const own = country ? unitFor(g, GENERALS[g].unit, country) : null;
    return `<span class="plus">${strengths.join(', ')}</span><span class="minus">${weaknesses.join(', ')}</span>` +
      (own && country ? `<span>Einheit: ${own.name}${own.role ? ` (${own.role})` : ''}</span><span>Superwaffe: ${SUPERWEAPONS[COUNTRIES[country].superweapons[g]].name}</span>` : '');
  }

  private aboutHtml(s: Seat): string {
    if (!s.country && !s.general) return `<h2>${s.role}</h2><p class="blind">Land und General werden ausgelost. Wer es ist, siehst du beim Start.</p>`;
    const general = s.general ? `<article><img alt="" src="${this.generalPicture(s.country, s.general)}"><div><b>${generalName(s.country, s.general)}</b><small>${GENERALS[s.general].title}</small>${this.generalFacts(s.country, s.general)}</div></article>` : '';
    const { perk, look, special } = s.country ? COUNTRIES[s.country] : { perk: '', look: '', special: undefined };
    const image = special && preview(`${look}-spezial`);
    const land = s.country ? `<article>${image ? `<img alt="" src="${image}">` : ''}<div><b>${COUNTRIES[s.country].name}</b><small>${perk}</small>${special ? `<span><strong>${UNITS[special].name}:</strong> ${UNITS[special].text}</span>` : ''}</div></article>` : '';
    return `<h2>${s.you ? 'Dein General' : s.role}</h2><div>${general}${land}</div>`;
  }

  private click(e: MouseEvent): void {
    const target = e.target as HTMLElement;
    const button = target.closest('button');
    const { state } = this;
    if (!state) return;
    const seat = target.closest<HTMLElement>('.seat')?.dataset.i;
    if (seat !== undefined) {
      this.shown = Number(seat);
      this.show(state);
    }
    if (target.closest('.plan')) return this.tapMap(e);
    if (!button || button.disabled) return;
    const { mode, rule, field } = button.dataset;
    if (mode) this.pick(null, state.mode.key, mode);
    else if ('maps' in button.dataset) this.chooseMap();
    else if (rule) this.chooseRule(state.rules.find((r) => r.key === rule)!);
    else if (field) this.chooseFor(Number(button.dataset.seat), field as SeatField);
  }

  /** Startplatz auf der Karte antippen, noch einmal: wieder auslosen. */
  private tapMap(e: MouseEvent): void {
    const { seats, map } = this.state!;
    const me = seats.findIndex((s) => s.you);
    const box = this.root.querySelector('canvas[role=img]')!.getBoundingClientRect();
    const grid = MAPS[map].grid ?? MAP_GRID;
    const [x, z] = [((e.clientX - box.left) / box.width) * grid, ((e.clientY - box.top) / box.height) * grid];
    const near = MAPS[map].homes.map(([hx, hz], i) => ({ i, d: Math.hypot(hx - x, hz - z) })).sort((a, b) => a.d - b.d)[0]!;
    if (near.d > grid * 0.14 || seats.some((s, i) => i !== me && s.start === near.i)) return;
    this.pick(me, 'start', seats[me]!.start === near.i ? '' : String(near.i));
  }

  /* ---------- Auswahlfenster ---------- */

  private sheet(title: string, kind: string, html: string, choose: (value: string) => void): void {
    const box = byId('pick');
    const before = document.activeElement as HTMLElement | null;
    const mark = before?.closest<HTMLElement>('button')?.dataset;
    const close = (): void => {
      closeOpen = null;
      box.hidden = true;
      box.textContent = '';
      // Die Zeile wurde neu gezeichnet, der Knopf von vorhin ist jetzt ein anderer
      const again = mark?.field ? `[data-seat="${mark.seat}"][data-field="${mark.field}"]` : mark?.rule ? `[data-rule="${mark.rule}"]` : '[data-maps]';
      this.root.querySelector<HTMLElement>(again)?.focus();
    };
    box.innerHTML = `<div class="panel ${kind}" role="dialog" aria-modal="true" aria-label="${title}"><header><h2>${title}</h2><button class="shut" aria-label="Schließen">✕</button></header><div class="choices">${html}</div></div>`;
    box.hidden = false;
    closeOpen = close;
    mountFlags(box);
    box.onclick = (e) => {
      const button = (e.target as HTMLElement).closest('button');
      if (e.target === box || button?.classList.contains('shut')) return close();
      const value = button?.dataset.v;
      if (value === undefined) return;
      choose(value);
      close();
    };
    box.querySelector<HTMLElement>('[aria-pressed=true]')?.focus();
  }

  private chooseRule(r: Rule): void {
    this.sheet(r.label, 'liste', r.options.map((o) => `<button data-v="${o.value}" aria-pressed="${o.value === r.value}"><b>${o.name}</b>${o.text ? `<small>${o.text}</small>` : ''}</button>`).join(''), (v) => this.pick(null, r.key, v));
  }

  private chooseMap(): void {
    const { map, players } = this.state!;
    this.sheet('Karte wählen', 'karten', MAP_TYPES.map((m) => {
      const small = MAPS[m].homes.length < players;
      return `<button data-v="${m}" aria-pressed="${m === map}"${small ? ' disabled' : ''}><img alt="" src="${mapPicture(m)}"><b>${MAPS[m].name}</b><small>${small ? `Nur ${MAPS[m].homes.length} Plätze` : `${seaOf(m)}, bis ${MAPS[m].homes.length}`}</small></button>`;
    }).join(''), (v) => this.pick(null, 'map', v));
  }

  private chooseFor(i: number, key: SeatField): void {
    const { seats, map } = this.state!;
    const s = seats[i]!;
    const choose = (v: string): void => this.pick(i, key, v);
    const any = s.random ? `<button data-v="" aria-pressed="${s[key as 'country' | 'general'] === null}">${RANDOM}<b>Zufall</b></button>` : '';
    if (key === 'country') {
      this.sheet(`${s.role}: Land`, 'laender', any + COUNTRY_TYPES.map((c) => `<button data-v="${c}" aria-pressed="${c === s.country}">${flag(c)}<b>${COUNTRIES[c].name}</b><small>${COUNTRIES[c].perk}</small></button>`).join(''), choose);
    } else if (key === 'general') {
      this.sheet(`${s.role}: General`, 'generaele', any + GENERAL_TYPES.map((g) =>
        `<button data-v="${g}" aria-pressed="${g === s.general}"><img alt="" src="${this.generalPicture(s.country, g)}">${GENERAL_ICONS[g]}<b>${generalName(s.country, g)}</b><small>${GENERALS[g].title}</small>${this.generalFacts(s.country, g)}</button>`).join(''), choose);
    } else if (key === 'color') {
      this.sheet(`${s.role}: Farbe`, 'farben', TEAM_COLOR_TYPES.map((c) => {
        const other = seats.find((o) => o !== s && o.color === c);
        return `<button data-v="${c}" aria-pressed="${c === s.color}" style="--farbe:${TEAM_COLORS[c].paint}"><i></i><b>${TEAM_COLORS[c].name}</b>${other ? `<small>Tauscht mit ${other.you ? 'dir' : other.role}</small>` : ''}</button>`;
      }).join(''), choose);
    } else {
      const taken = (n: number): Seat | undefined => seats.find((o) => o !== s && o.start === n);
      this.sheet(`${s.role}: Startplatz`, 'liste', `<button data-v="" aria-pressed="${s.start === null}"><b>Auslosen</b></button>` +
        MAPS[map].homes.map((_, n) => `<button data-v="${n}" aria-pressed="${n === s.start}"${taken(n) ? ' disabled' : ''}><b>Platz ${n + 1}</b>${taken(n) ? `<small>${taken(n)!.role}</small>` : ''}</button>`).join(''), choose);
    }
  }

  /* ---------- Karte ---------- */

  private mapShown = '';
  /** Vorschau mit Kupfer, Häusern und Startplätzen. Steht jemand fest, sieht man auch, wo die anderen landen. */
  private drawMap(): void {
    const { map, seats } = this.state!;
    const picks = seats.map((s) => s.start);
    const key = JSON.stringify([map, picks, seats.map((s) => [s.color, s.side])]);
    if (key === this.mapShown) return;
    this.mapShown = key;
    const known = picks.some((p) => p !== null);
    const homes = homesFor(map, seats.map((s) => s.side), null, picks);
    const me = seats.findIndex((s) => s.you);
    const image = new Image();
    image.onload = () => {
      // Inzwischen schon etwas anderes gewählt?
      if (this.mapShown !== key) return;
      const ctx = this.root.querySelector<HTMLCanvasElement>('canvas[role=img]')!.getContext('2d')!;
      const size = ctx.canvas.width;
      const k = size / (MAPS[map].grid ?? MAP_GRID);
      ctx.drawImage(image, 0, 0, size, size);
      const both = (x: number, z: number, draw: (x: number, z: number) => void): void => {
        draw(x * k, z * k);
        draw(size - x * k, size - z * k);
      };
      ctx.fillStyle = '#1fd0b4';
      for (const [x, z] of MAPS[map].ore) both(x, z, (px, pz) => ctx.fillRect(px - 6, pz - 6, 12, 12));
      ctx.fillStyle = '#efe3c8';
      for (const [, x, z] of MAPS[map].houses) both(x + 1.5, z + 1.5, (px, pz) => ctx.fillRect(px - 3, pz - 3, 6, 6));
      const r = size * 0.05;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.round(r * 1.25)}px "Saira Semi Condensed", sans-serif`;
      MAPS[map].homes.forEach((home, i) => {
        const side = known ? homes.indexOf(home) : -1;
        const mine = side >= 0 && side === me;
        const [x, z] = [home[0] * k, home[1] * k];
        ctx.beginPath();
        ctx.arc(x, z, mine ? r * 1.25 : r, 0, 7);
        ctx.fillStyle = side < 0 ? 'rgba(8,24,30,.78)' : TEAM_COLORS[seats[side]!.color].paint;
        ctx.fill();
        ctx.lineWidth = mine ? 5 : 3;
        ctx.strokeStyle = side < 0 ? '#63e2e8' : '#fff';
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.fillText(String(i + 1), x, z + 1);
      });
    };
    image.src = mapPicture(map);
  }
}
