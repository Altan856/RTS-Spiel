/** Gefechtsauswahl: Land, General und Farbe beider Seiten, Schwierigkeit, Karte, Startgeld und Tempo. */
import { loadText, saveText } from '../app/storage';
import { COUNTRIES, COUNTRY_TYPES, type CountryType } from '../data/countries';
import type { Difficulty } from '../data/difficulty';
import { GENERAL_TYPES, GENERALS, type GeneralType } from '../data/generals';
import { DEFAULT_COLORS, DEFAULT_MONEY, DEFAULT_SPEED, SPEEDS, START_MONEY } from '../data/match';
import { SUPERWEAPONS } from '../data/superweapons';
import { TEAM_COLOR_TYPES, TEAM_COLORS, type TeamColor } from '../data/teamColors';
import { UNITS } from '../data/units';
import { MAP_GRID, MAP_TYPES, MAPS, type MapType } from '../data/map';
import type { Pictures } from '../render/thumbnails';
import { byId, press, setText } from './dom';
import { GENERAL_ICONS } from './icons';
import { mountFlags, startFlags } from './waveFlags';

const KEY = 'rts-gefecht';
/** Bilder der Generals-Einheiten je Land, damit die Auswahl stimmt, bevor die Modelle geladen sind. */
const PREVIEWS = import.meta.glob<string>('../assets/vorschau/*.webp', { query: '?url', import: 'default', eager: true });

const mapPicture = (map: MapType): string => PREVIEWS[`../assets/vorschau/karte-${map}.webp`] ?? '';

/** Was für ein Gefecht gewählt wurde. null = Zufall. */
export interface MatchChoice {
  difficulty: Difficulty;
  country: CountryType;
  general: GeneralType;
  foeCountry: CountryType | null;
  foe: GeneralType | null;
  colors: [TeamColor, TeamColor];
  money: number;
  /** Stelle in `SPEEDS`. */
  speed: number;
  map: MapType;
}

const START: MatchChoice = {
  difficulty: 1, country: 'usa', general: 'panzer', foeCountry: null, foe: null, colors: [...DEFAULT_COLORS], money: DEFAULT_MONEY, speed: DEFAULT_SPEED, map: 'rotfels',
};

/** Letzte Wahl. Unbekannte Werte aus älteren Versionen fallen auf die Vorgabe zurück. */
function remembered(): MatchChoice {
  try {
    const s = { ...START, ...(JSON.parse(loadText(KEY) ?? '{}') as Partial<MatchChoice>) };
    const known =
      s.country in COUNTRIES && s.general in GENERALS && (s.foeCountry === null || s.foeCountry in COUNTRIES) && (s.foe === null || s.foe in GENERALS) &&
      Array.isArray(s.colors) && s.colors.length === 2 && s.colors.every((c) => c in TEAM_COLORS) &&
      [0, 1, 2].includes(s.difficulty) && (START_MONEY as readonly number[]).includes(s.money) && SPEEDS[s.speed] !== undefined && s.map in MAPS;
    return known ? s : structuredClone(START);
  } catch {
    return structuredClone(START);
  }
}

export class Lobby {
  private readonly choice = remembered();

  constructor(private readonly pictures: Pictures, start: (choice: MatchChoice) => void) {
    this.build();
    this.bind();
    byId('go').onclick = () => {
      saveText(KEY, JSON.stringify(this.choice));
      start(structuredClone(this.choice));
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

  /** Beim Öffnen der Seite. */
  open(): void {
    this.step('you');
  }

  private build(): void {
    const country = (c: CountryType): string => `<button data-v="${c}"><canvas data-flag="${c}"></canvas><b>${COUNTRIES[c].name}</b></button>`;
    byId('lands').innerHTML = COUNTRY_TYPES.map(country).join('');
    byId('foeLand').innerHTML = '<button data-v=""><span>?</span><b>Zufall</b></button>' + COUNTRY_TYPES.map(country).join('');
    byId('gens').innerHTML = GENERAL_TYPES.map((g) => {
      const { title, strengths, weaknesses, unit } = GENERALS[g];
      return `<button data-v="${g}"><img alt="">${GENERAL_ICONS[g]}<b></b><small>${title}</small>` +
        `<span class="plus">${strengths.join(', ')}</span><span class="minus">${weaknesses.join(', ')}</span>` +
        `<span>Einheit: ${UNITS[unit].name}</span><span class="sw"></span></button>`;
    }).join('');
    byId('foe').innerHTML = '<button data-v="">Zufall</button>' + GENERAL_TYPES.map((g) => `<button data-v="${g}">${GENERALS[g].title}</button>`).join('');
    const swatches = TEAM_COLOR_TYPES.map((c) => `<button data-v="${c}" aria-label="${TEAM_COLORS[c].name}" title="${TEAM_COLORS[c].name}" style="--farbe:${TEAM_COLORS[c].paint}"></button>`).join('');
    byId('color').innerHTML = byId('foeColor').innerHTML = swatches;
    byId('money').innerHTML = START_MONEY.map((m) => `<button data-v="${m}">${m.toLocaleString('de-DE')}</button>`).join('');
    byId('speed').innerHTML = SPEEDS.map((s, i) => `<button data-v="${i}">${s.name}</button>`).join('');
    byId('maps').innerHTML = MAP_TYPES.map((m) => `<button data-v="${m}"><img alt="" src="${mapPicture(m)}"><b>${MAPS[m].name}</b></button>`).join('');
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
    row('foeLand', 'v', (v) => (choice.foeCountry = (v || null) as CountryType | null));
    row('foe', 'v', (v) => (choice.foe = (v || null) as GeneralType | null));
    row('diff', 'd', (v) => (choice.difficulty = Number(v) as Difficulty));
    row('money', 'v', (v) => (choice.money = Number(v)));
    row('maps', 'v', (v) => (choice.map = v as MapType));
    row('speed', 'v', (v) => (choice.speed = Number(v)));
    row('color', 'v', (v) => this.paint(0, v as TeamColor));
    row('foeColor', 'v', (v) => this.paint(1, v as TeamColor));
  }

  /** Beide Seiten brauchen verschiedene Farben: Wer die des anderen nimmt, tauscht mit ihm. */
  private paint(side: 0 | 1, color: TeamColor): void {
    const { colors } = this.choice;
    const other = side ? 0 : 1;
    if (colors[other] === color) colors[other] = colors[side];
    colors[side] = color;
  }

  private show(): void {
    const { country, general, foeCountry, foe, colors, difficulty, money, speed, map } = this.choice;
    const { perk, generals, look, superweapons } = COUNTRIES[country];
    setText(byId('perk'), perk);
    this.showSpecial(country);
    for (const g of GENERAL_TYPES) {
      const card = byId('gens').querySelector<HTMLElement>(`[data-v="${g}"]`)!;
      setText(card.querySelector('b')!, generals[g]);
      const weapon = SUPERWEAPONS[superweapons[g]];
      setText(card.querySelector('.sw')!, `Superwaffe: ${weapon.name}`);
      card.title = `${weapon.name}: ${weapon.text}`;
      const { unit } = GENERALS[g];
      const image = PREVIEWS[`../assets/vorschau/${look}-${unit}.webp`] ?? this.pictures.of(look, unit);
      if (image) card.querySelector('img')!.src = image;
    }
    press('lands', (b) => b.dataset.v === country);
    press('gens', (b) => b.dataset.v === general);
    press('foeLand', (b) => b.dataset.v === (foeCountry ?? ''));
    press('foe', (b) => b.dataset.v === (foe ?? ''));
    press('color', (b) => b.dataset.v === colors[0]);
    press('foeColor', (b) => b.dataset.v === colors[1]);
    press('diff', (b) => Number(b.dataset.d) === difficulty);
    press('money', (b) => Number(b.dataset.v) === money);
    press('maps', (b) => b.dataset.v === map);
    setText(byId('mapName'), MAPS[map].name);
    setText(byId('mapText'), MAPS[map].text);
    press('speed', (b) => Number(b.dataset.v) === speed);
    const rival = foeCountry ? COUNTRIES[foeCountry].name : 'Zufall';
    byId('versus').innerHTML =
      `<i style="--farbe:${TEAM_COLORS[colors[0]].paint}"></i>${COUNTRIES[country].name}, ${generals[general]} <em>gegen</em> <i style="--farbe:${TEAM_COLORS[colors[1]].paint}"></i>${rival}`;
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
    const { map, colors } = this.choice;
    const image = new Image();
    image.onload = () => {
      // Inzwischen schon eine andere gewählt?
      if (this.choice.map !== map) return;
      const ctx = byId<HTMLCanvasElement>('mapView').getContext('2d')!;
      const size = ctx.canvas.width;
      const k = size / MAP_GRID;
      ctx.drawImage(image, 0, 0, size, size);
      const both = (x: number, z: number, draw: (x: number, z: number) => void): void => {
        draw(x * k, z * k);
        draw(size - x * k, size - z * k);
      };
      ctx.fillStyle = '#1fd0b4';
      for (const [x, z] of MAPS[map].ore) both(x, z, (px, pz) => ctx.fillRect(px - 5, pz - 5, 10, 10));
      ctx.fillStyle = '#efe3c8';
      for (const [, x, z] of MAPS[map].houses) both(x + 1.5, z + 1.5, (px, pz) => ctx.fillRect(px - 2.5, pz - 2.5, 5, 5));
      MAPS[map].homes.forEach(([x, z], i) => {
        ctx.beginPath();
        ctx.arc(x * k, z * k, 10, 0, 7);
        ctx.fillStyle = TEAM_COLORS[colors[i]!].paint;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#fff';
        ctx.stroke();
      });
    };
    image.src = mapPicture(map);
  }
}
