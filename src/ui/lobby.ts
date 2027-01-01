/** Gefechtsauswahl: Land, General und Farbe beider Seiten, Schwierigkeit, Karte, Startgeld und Tempo. */
import { BATTLE, BATTLE_SIZES, type BattleSize } from '../data/battle';
import { VICTORY, VICTORY_TYPES, type VictoryType } from '../data/variety';
import { type Daytime, DAYTIME_TYPES, DAYTIMES } from '../data/light';
import { loadText, saveText } from '../app/storage';
import { COUNTRIES, COUNTRY_TYPES, type CountryType } from '../data/countries';
import { type Difficulty, DIFFICULTIES, LEVELS } from '../data/difficulty';
import { GENERAL_TYPES, GENERALS, type GeneralType, unitFor } from '../data/generals';
import { DEFAULT_COLORS, DEFAULT_MONEY, DEFAULT_SPEED, DEFAULT_TRUCE, TRUCES, MODE_TYPES, MODES, type Mode, SPEEDS, START_MONEY } from '../data/match';
import { SUPERWEAPONS } from '../data/superweapons';
import { TEAM_COLOR_TYPES, TEAM_COLORS, type TeamColor } from '../data/teamColors';
import { UNITS } from '../data/units';
import { MAP_GRID, MAP_TYPES, MAPS, type MapType } from '../data/map';
import { homesFor } from '../map/homes';
import type { Pictures } from '../render/thumbnails';
import { byId, press, setText } from './dom';
import { GENERAL_ICONS } from './icons';
import { type Fighter, lineupHtml, rolesOf, shortLineup } from './lineup';
import { mountFlags, startFlags } from './waveFlags';

const KEY = 'rts-gefecht';
/** Bilder der Generals-Einheiten je Land, damit die Auswahl stimmt, bevor die Modelle geladen sind. */
const PREVIEWS = import.meta.glob<string>('../assets/vorschau/*.webp', { query: '?url', import: 'default', eager: true });

export const mapPicture = (map: MapType): string => PREVIEWS[`../assets/vorschau/karte-${map}.webp`] ?? '';

/** Was für ein Gefecht gewählt wurde. null = Zufall. */
/** Weiterer Mitspieler neben dir und dem ersten Gegner. null = Zufall. */
export interface Slot {
  country: CountryType | null;
  general: GeneralType | null;
}

export interface MatchChoice {
  mode: Mode;
  /** Seiten ab der dritten, in der Reihenfolge von `MODES`. */
  slots: Slot[];
  difficulty: Difficulty;
  country: CountryType;
  general: GeneralType;
  foeCountry: CountryType | null;
  foe: GeneralType | null;
  /** Farbe je Seite. Fehlende werden der Reihe nach vergeben. */
  colors: TeamColor[];
  money: number;
  /** Stelle in `SPEEDS`. */
  speed: number;
  daytime: Daytime;
  map: MapType;
  /** Eigener Startplatz auf der Karte, null = auslosen. */
  start: number | null;
  /** null = Zufall. */
  victory: VictoryType | null;
  happenings: boolean;
  /** Friedenszeit in Minuten. */
  truce: number;
  /** Sandbox: alles kostenlos und sofort, der Gegner schläft. */
  sandbox?: boolean;
  /** Größe der Armeen in der Feldschlacht. */
  army: BattleSize;
}

const START: MatchChoice = {
  mode: 'duell', slots: [], army: 'mittel',
  difficulty: 3, country: 'usa', general: 'panzer', foeCountry: null, foe: null, colors: [DEFAULT_COLORS[0]!, DEFAULT_COLORS[1]!], money: DEFAULT_MONEY, speed: DEFAULT_SPEED, daytime: 'tag', map: 'rotfels', start: null, victory: null, happenings: false, truce: DEFAULT_TRUCE,
};

/** Letzte Wahl. Unbekannte Werte aus älteren Versionen fallen auf die Vorgabe zurück. */
function remembered(): MatchChoice {
  try {
    const old = JSON.parse(loadText(KEY) ?? '{}') as Partial<MatchChoice> & { levels?: number };
    const s = { ...START, ...old };
    // Das frühere „Normal“ heißt jetzt „Hart“. Wer es zuletzt gewählt hatte, bekommt die neue mittlere Stufe
    if ((old.levels ?? 3) < 4 && s.difficulty === 1) s.difficulty = 3;
    const known =
      s.mode in MODES && s.army in BATTLE.sizes && Array.isArray(s.slots) && s.slots.every((o) => (o.country === null || o.country in COUNTRIES) && (o.general === null || o.general in GENERALS)) &&
      s.country in COUNTRIES && s.general in GENERALS && (s.foeCountry === null || s.foeCountry in COUNTRIES) && (s.foe === null || s.foe in GENERALS) &&
      Array.isArray(s.colors) && s.colors.length >= 2 && new Set(s.colors).size === s.colors.length && s.colors.every((c) => c in TEAM_COLORS) &&
      LEVELS.includes(s.difficulty) && (START_MONEY as readonly number[]).includes(s.money) && SPEEDS[s.speed] !== undefined && s.daytime in DAYTIMES && s.map in MAPS && (s.victory === null || s.victory in VICTORY) && typeof s.happenings === 'boolean' && (TRUCES as readonly number[]).includes(s.truce);
    if (s.start !== null && !(known && MAPS[s.map].homes[s.start])) s.start = null;
    return known ? s : structuredClone(START);
  } catch {
    return structuredClone(START);
  }
}

/** Farben aller Seiten: die gewählten, danach die übrigen der Reihe nach. */
export function colorsOf({ colors, mode }: Pick<MatchChoice, 'colors' | 'mode'>): TeamColor[] {
  const rest = [...DEFAULT_COLORS, ...TEAM_COLOR_TYPES].filter((c, i, all) => !colors.includes(c) && all.indexOf(c) === i);
  return [...colors, ...rest].slice(0, MODES[mode].sides.length);
}

export class Lobby {
  private readonly choice = remembered();
  /** Seite, deren Land, General und Farbe gerade gewählt werden, ab 1. */
  private editing = 1;

  constructor(private readonly pictures: Pictures, start: (choice: MatchChoice) => void) {
    this.build();
    this.bind();
    byId('go').onclick = () => {
      saveText(KEY, JSON.stringify({ ...this.choice, levels: LEVELS.length }));
      start({ ...structuredClone(this.choice), sandbox: this.sandbox });
    };
    byId('steps').onclick = (e) => {
      const step = (e.target as HTMLElement).dataset.step;
      if (step) this.step(step);
    };
    this.show();
  }

  /** Auf schmalen Bildschirmen ist immer nur ein Schritt zu sehen. */
  private step(step: string): void {
    byId('lobby').dataset.step = step;
    press('steps', (b) => b.dataset.step === step);
    byId('menu').scrollTop = 0;
    startFlags();
  }

  private sandbox = false;
  /** Dieselbe Seite dient dem Gefecht und der Sandbox. */
  setSandbox(on: boolean): void {
    this.sandbox = on;
    byId('go').textContent = on ? 'Sandbox starten' : 'Gefecht starten';
  }

  /** Beim Öffnen der Seite. */
  open(): void {
    this.step('you');
  }

  private build(): void {
    const country = (c: CountryType): string => `<button data-v="${c}"><canvas data-flag="${c}"></canvas><b>${COUNTRIES[c].name}</b></button>`;
    byId('lands').innerHTML = COUNTRY_TYPES.map(country).join('');
    byId('foeLand').innerHTML = '<button data-v=""><span>?</span><b>Zufall</b></button>' + COUNTRY_TYPES.map(country).join('');
    byId('gens').innerHTML = GENERAL_TYPES.map((g) => {
      const { title, strengths, weaknesses } = GENERALS[g];
      return `<button data-v="${g}"><img alt="">${GENERAL_ICONS[g]}<b></b><small>${title}</small>` +
        `<span class="plus">${strengths.join(', ')}</span><span class="minus">${weaknesses.join(', ')}</span>` +
        `<span class="eh"></span><span class="sw"></span></button>`;
    }).join('');
    byId('mode').innerHTML = MODE_TYPES.map((m) => `<button data-v="${m}">${MODES[m].name}</button>`).join('');
    byId('army').innerHTML = BATTLE_SIZES.map((a) => `<button data-v="${a}">${BATTLE.sizes[a].name}</button>`).join('');
    byId('foe').innerHTML = '<button data-v="">Zufall</button>' + GENERAL_TYPES.map((g) => `<button data-v="${g}">${GENERALS[g].title}</button>`).join('');
    const swatches = TEAM_COLOR_TYPES.map((c) => `<button data-v="${c}" aria-label="${TEAM_COLORS[c].name}" title="${TEAM_COLORS[c].name}" style="--farbe:${TEAM_COLORS[c].paint}"></button>`).join('');
    byId('color').innerHTML = byId('foeColor').innerHTML = swatches;
    byId('money').innerHTML = START_MONEY.map((m) => `<button data-v="${m}">${m.toLocaleString('de-DE')}</button>`).join('');
    byId('victory').innerHTML = '<button data-v="">Zufall</button>' + VICTORY_TYPES.map((v) => `<button data-v="${v}">${VICTORY[v].name}</button>`).join('');
    byId('truce').innerHTML = TRUCES.map((t) => `<button data-v="${t}">${t ? `${t} min` : 'Keine'}</button>`).join('');
    byId('daytime').innerHTML = DAYTIME_TYPES.map((t) => `<button data-v="${t}">${DAYTIMES[t].name}</button>`).join('');
    byId('speed').innerHTML = SPEEDS.map((s, i) => `<button data-v="${i}">${s.name}</button>`).join('');
    byId('maps').innerHTML = MAP_TYPES.map((m) => `<button data-v="${m}"><img alt="" src="${mapPicture(m)}"><b>${MAPS[m].name}</b><small>${MAPS[m].islands ? 'Inseln' : MAPS[m].naval ? 'mit Meer' : MAPS[m].towns ? 'Stadt' : ''}</small></button>`).join('');
    mountFlags(byId('lobby'));
  }

  private bind(): void {
    const { choice } = this;
    const row = (id: string, key: string, set: (value: string) => void): void => {
      byId(id).onclick = (e) => {
        const value = (e.target as HTMLElement).closest('button')?.dataset[key];
        if (value === undefined) return;
        set(value);
        this.show();
      };
    };
    row('lands', 'v', (v) => (choice.country = v as CountryType));
    row('gens', 'v', (v) => (choice.general = v as GeneralType));
    row('foeLand', 'v', (v) => this.change({ country: (v || null) as CountryType | null }));
    row('mode', 'v', (v) => {
      choice.mode = v as Mode;
      const sides = MODES[choice.mode].sides.length;
      choice.slots = Array.from({ length: sides - 2 }, (_, i) => choice.slots[i] ?? { country: null, general: null });
      // Die gewählte Karte ist zu klein: die erste nehmen, auf die alle passen
      if (MAPS[choice.map].homes.length < sides) choice.map = MAP_TYPES.find((m) => MAPS[m].homes.length >= sides)!;
    });
    // Wer in der Aufstellung angetippt wird, dessen Wahl steht darunter. Die eigene Karte führt zum ersten Schritt
    byId('lineup').onclick = (e) => {
      const i = (e.target as HTMLElement).closest<HTMLElement>('[data-i]')?.dataset.i;
      if (i === undefined) return;
      if (i === '0') return this.step('you');
      this.editing = Number(i);
      this.show();
    };
    row('army', 'v', (v) => (choice.army = v as BattleSize));
    row('foe', 'v', (v) => this.change({ general: (v || null) as GeneralType | null }));
    byId('diff').innerHTML = LEVELS.map((d) => `<button data-d="${d}">${DIFFICULTIES[d].name}</button>`).join('');
    row('diff', 'd', (v) => (choice.difficulty = Number(v) as Difficulty));
    row('money', 'v', (v) => (choice.money = Number(v)));
    row('maps', 'v', (v) => {
      if (choice.map !== v) choice.start = null;
      choice.map = v as MapType;
    });
    // Startplatz auf der Karte antippen, noch einmal: wieder auslosen
    byId<HTMLCanvasElement>('mapView').onclick = (e) => {
      const box = (e.target as HTMLElement).getBoundingClientRect();
      const grid = MAPS[choice.map].grid ?? MAP_GRID;
      const [x, z] = [((e.clientX - box.left) / box.width) * grid, ((e.clientY - box.top) / box.height) * grid];
      const { homes } = MAPS[choice.map];
      const near = homes.map(([hx, hz], i) => ({ i, d: Math.hypot(hx - x, hz - z) })).sort((a, b) => a.d - b.d)[0]!;
      if (near.d > grid * 0.14) return;
      choice.start = choice.start === near.i ? null : near.i;
      this.show();
    };
    row('victory', 'v', (v) => (choice.victory = (v || null) as VictoryType | null));
    row('events', 'v', (v) => (choice.happenings = v !== ''));
    row('truce', 'v', (v) => (choice.truce = Number(v)));
    row('daytime', 'v', (v) => (choice.daytime = v as Daytime));
    row('speed', 'v', (v) => (choice.speed = Number(v)));
    row('color', 'v', (v) => this.paint(0, v as TeamColor));
    row('foeColor', 'v', (v) => this.paint(this.editing, v as TeamColor));
  }

  /** Wahl der gerade bearbeiteten Seite. Die zweite steht für sich, alle weiteren in `slots`. */
  private get edited(): Slot {
    const { choice } = this;
    return this.editing === 1 ? { country: choice.foeCountry, general: choice.foe } : choice.slots[this.editing - 2]!;
  }

  private change(part: Partial<Slot>): void {
    const { choice } = this;
    const next = { ...this.edited, ...part };
    if (this.editing === 1) [choice.foeCountry, choice.foe] = [next.country, next.general];
    else choice.slots[this.editing - 2] = next;
  }

  /** Alle Seiten brauchen verschiedene Farben: Wer die eines anderen nimmt, tauscht mit ihm. */
  private paint(side: number, color: TeamColor): void {
    const colors = colorsOf(this.choice);
    const other = colors.indexOf(color);
    if (other >= 0) colors[other] = colors[side]!;
    colors[side] = color;
    this.choice.colors = colors;
  }

  private fighters(): Fighter[] {
    const { choice } = this;
    const colors = colorsOf(choice);
    const all: Slot[] = [{ country: choice.country, general: choice.general }, { country: choice.foeCountry, general: choice.foe }, ...choice.slots];
    return MODES[choice.mode].sides.map((side, i) => ({ ...all[i]!, side, color: colors[i]!, you: i === 0 }));
  }

  /** Zeichnet die Aufstellung nur neu, wenn sich etwas geändert hat, sonst zucken die Flaggen. */
  private showLineup(): void {
    const list = this.fighters();
    this.editing = Math.min(this.editing, list.length - 1);
    const key = JSON.stringify([list, this.editing]);
    if (key === this.lineupShown) return;
    this.lineupShown = key;
    byId('lineup').innerHTML = lineupHtml(list, this.editing);
    byId('versus').innerHTML = shortLineup(list);
    mountFlags(byId('lineup'));
    mountFlags(byId('versus'));
    setText(byId('editWho'), `${rolesOf(list)[this.editing]}: Land und General`);
  }
  private lineupShown = '';

  private show(): void {
    const { country, general, difficulty, money, speed, map, mode } = this.choice;
    this.showLineup();
    const { country: otherCountry, general: otherGeneral } = this.edited;
    const colors = colorsOf(this.choice);
    press('mode', (b) => b.dataset.v === mode);
    setText(byId('modeText'), MODES[mode].text);
    // In der Feldschlacht gibt es keine Basis, die Regeln dafür entfallen
    const field = mode === 'feld';
    for (const [id, on] of [['army', field], ['truce', !field], ['victory', !field], ['events', !field], ['money', !field]] as const) {
      const box = byId(id);
      const [title, hint] = [box.previousElementSibling as HTMLElement, box.nextElementSibling as HTMLElement | null];
      box.hidden = title.hidden = !on;
      if (hint?.tagName === 'P') hint.hidden = !on;
    }
    const { troops, ships } = BATTLE.sizes[this.choice.army];
    press('army', (b) => b.dataset.v === this.choice.army);
    setText(byId('armyText'), MAPS[map].islands ? `Je Seite etwa ${ships} Schiffe mit Flugzeugträger.` : `Je Seite etwa ${troops} Kämpfer, dazu Jets.`);
    for (const b of byId('maps').querySelectorAll('button')) b.disabled = MAPS[b.dataset.v as MapType].homes.length < MODES[mode].sides.length;
    const { perk, generals, look, superweapons } = COUNTRIES[country];
    setText(byId('perk'), perk);
    this.showSpecial(country);
    for (const g of GENERAL_TYPES) {
      const card = byId('gens').querySelector<HTMLElement>(`[data-v="${g}"]`)!;
      setText(card.querySelector('b')!, generals[g]);
      const weapon = SUPERWEAPONS[superweapons[g]];
      const own = unitFor(g, GENERALS[g].unit, country);
      setText(card.querySelector('.eh')!, `Einheit: ${own.name}${own.role ? ` (${own.role})` : ''}`);
      setText(card.querySelector('.sw')!, `Superwaffe: ${weapon.name}`);
      card.title = `${weapon.name}: ${weapon.text}`;
      const { unit } = GENERALS[g];
      const image = PREVIEWS[`../assets/vorschau/${look}-${unit}.webp`] ?? this.pictures.of(look, unit);
      if (image) card.querySelector('img')!.src = image;
    }
    press('lands', (b) => b.dataset.v === country);
    press('gens', (b) => b.dataset.v === general);
    press('foeLand', (b) => b.dataset.v === (otherCountry ?? ''));
    press('foe', (b) => b.dataset.v === (otherGeneral ?? ''));
    press('color', (b) => b.dataset.v === colors[0]);
    press('foeColor', (b) => b.dataset.v === colors[this.editing]);
    press('diff', (b) => Number(b.dataset.d) === difficulty);
    press('money', (b) => Number(b.dataset.v) === money);
    press('maps', (b) => b.dataset.v === map);
    setText(byId('mapName'), MAPS[map].name);
    setText(byId('mapText'), `${MAPS[map].text}. ${this.choice.start === null ? 'Tippe auf der Karte deinen Startplatz an, sonst wird ausgelost.' : `Du startest auf Platz ${this.choice.start + 1}.`}`);
    press('victory', (b) => b.dataset.v === (this.choice.victory ?? ''));
    press('events', (b) => (b.dataset.v !== '') === this.choice.happenings);
    setText(byId('victoryText'), this.choice.victory ? VICTORY[this.choice.victory].text : 'Mal so, mal so. Was gilt, erfährst du zu Beginn.');
    press('truce', (b) => Number(b.dataset.v) === this.choice.truce);
    setText(byId('truceText'), this.choice.truce ? `Die ersten ${this.choice.truce} Minuten kann niemand angreifen. Alle bauen in Ruhe auf.` : 'Angriffe sind von Anfang an möglich.');
    press('daytime', (b) => b.dataset.v === this.choice.daytime);
    press('speed', (b) => Number(b.dataset.v) === speed);
    setText(byId('startMap'), MAPS[map].name);
    this.drawMap();
  }

  /** Hauptquartier und Spezialeinheit des gewählten Landes. */
  private showSpecial(country: CountryType): void {
    const { look, special } = COUNTRIES[country];
    const card = byId('landCard');
    const pictures = (['hq', 'spezial'] as const).map((p) => PREVIEWS[`../assets/vorschau/${look}-${p}.webp`]);
    card.hidden = !special || pictures.some((p) => !p);
    if (!special || card.hidden) return;
    card.querySelectorAll('img').forEach((img, i) => (img.src = pictures[i]!));
    setText(card.querySelector('b')!, UNITS[special].name);
    setText(card.querySelector('span')!, UNITS[special].text);
  }

  /** Vorschau der Karte mit Kupfer, Häusern und beiden Startplätzen in den gewählten Farben. */
  private drawMap(): void {
    const { map } = this.choice;
    const colors = colorsOf(this.choice);
    const { start } = this.choice;
    const homes = homesFor(map, MODES[this.choice.mode].sides, null, [start]);
    const image = new Image();
    image.onload = () => {
      // Inzwischen schon eine andere gewählt?
      if (this.choice.map !== map || this.choice.start !== start) return;
      const ctx = byId<HTMLCanvasElement>('mapView').getContext('2d')!;
      const size = ctx.canvas.width;
      const k = size / (MAPS[map].grid ?? MAP_GRID);
      ctx.drawImage(image, 0, 0, size, size);
      const both = (x: number, z: number, draw: (x: number, z: number) => void): void => {
        draw(x * k, z * k);
        draw(size - x * k, size - z * k);
      };
      ctx.fillStyle = '#1fd0b4';
      for (const [x, z] of MAPS[map].ore) both(x, z, (px, pz) => ctx.fillRect(px - 8, pz - 8, 16, 16));
      ctx.fillStyle = '#efe3c8';
      for (const [, x, z] of MAPS[map].houses) both(x + 1.5, z + 1.5, (px, pz) => ctx.fillRect(px - 4, pz - 4, 8, 8));
      // Alle Plätze mit Nummer. Solange ausgelost wird, ist noch keiner vergeben
      const r = size * 0.052;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.round(r * 1.25)}px "Saira Semi Condensed", sans-serif`;
      MAPS[map].homes.forEach((home, i) => {
        const side = start === null ? -1 : homes.indexOf(home);
        const [x, z] = [home[0] * k, home[1] * k];
        ctx.beginPath();
        ctx.arc(x, z, i === start ? r * 1.25 : r, 0, 7);
        ctx.fillStyle = side < 0 ? 'rgba(8,24,30,.78)' : TEAM_COLORS[colors[side]!].paint;
        ctx.fill();
        ctx.lineWidth = i === start ? 5 : 3;
        ctx.strokeStyle = side < 0 ? '#63e2e8' : '#fff';
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.fillText(String(i + 1), x, z + 1);
      });
    };
    image.src = mapPicture(map);
  }
}
