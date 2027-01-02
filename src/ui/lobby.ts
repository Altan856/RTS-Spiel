/** Gefechtsauswahl: Land, General und Farbe beider Seiten, Schwierigkeit, Karte, Startgeld und Tempo. */
import { BATTLE, BATTLE_SIZES, type BattleSize } from '../data/battle';
import { VICTORY, VICTORY_TYPES, type VictoryType } from '../data/variety';
import { type Daytime, DAYTIME_TYPES, DAYTIMES } from '../data/light';
import { loadText, saveText } from '../app/storage';
import { COUNTRIES, type CountryType } from '../data/countries';
import { type Difficulty, DIFFICULTIES, LEVELS } from '../data/difficulty';
import { GENERALS, type GeneralType } from '../data/generals';
import { DEFAULT_COLORS, DEFAULT_MONEY, DEFAULT_SPEED, DEFAULT_TRUCE, TRUCES, MODE_TYPES, MODES, type Mode, SPEEDS, START_MONEY } from '../data/match';
import { TEAM_COLOR_TYPES, TEAM_COLORS, type TeamColor } from '../data/teamColors';
import { MAP_TYPES, MAPS, type MapType } from '../data/map';
import type { Pictures } from '../render/thumbnails';
import { byId, setText } from './dom';
import { type Fighter, rolesOf } from './lineup';
import { currentLook, lookRule, setLook } from './looks';
import { type Rule, type Seat, SetupView } from './setup';

const KEY = 'rts-gefecht';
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

/** Regeln, die Gefecht und Mehrspieler gemeinsam haben. */
export const ruleOf = {
  money: (value: number): Rule => ({ key: 'money', label: 'Startgeld', value: String(value), options: START_MONEY.map((m) => ({ value: String(m), name: m.toLocaleString('de-DE') })) }),
  speed: (value: number): Rule => ({ key: 'speed', label: 'Spieltempo', value: String(value), options: SPEEDS.map((s, i) => ({ value: String(i), name: s.name })) }),
  truce: (value: number): Rule => ({ key: 'truce', label: 'Friedenszeit', value: String(value), options: TRUCES.map((t) => ({ value: String(t), name: t ? `${t} Minuten` : 'Keine', text: t ? 'So lange kann niemand angreifen' : 'Angriffe sind von Anfang an möglich' })) }),
  daytime: (value: Daytime): Rule => ({ key: 'daytime', label: 'Tageszeit', value, options: DAYTIME_TYPES.map((d) => ({ value: d, name: DAYTIMES[d].name })) }),
  difficulty: (value: Difficulty): Rule => ({ key: 'difficulty', label: 'Computergegner', value: String(value), options: LEVELS.map((d) => ({ value: String(d), name: DIFFICULTIES[d].name })) }),
};

export class Lobby {
  private readonly choice = remembered();
  private readonly view: SetupView;
  private sandbox = false;

  constructor(pictures: Pictures, start: (choice: MatchChoice) => void) {
    this.view = new SetupView(byId('lobby'), pictures, (seat, key, value) => {
      if (key === 'look') setLook(value);
      else if (seat === null) this.setRule(key, value);
      else this.setSeat(seat, key, value);
      this.show();
    });
    byId('go').onclick = () => {
      saveText(KEY, JSON.stringify({ ...this.choice, levels: LEVELS.length }));
      start({ ...structuredClone(this.choice), mode: this.mode, sandbox: this.sandbox });
    };
    this.show();
  }

  /** Spielart, die wirklich gilt. In der Sandbox gibt es keine Feldschlacht, dort könnte man nichts bauen. */
  private get mode(): Mode {
    return this.sandbox && this.choice.mode === 'feld' ? 'duell' : this.choice.mode;
  }

  /** Dieselbe Seite dient dem Gefecht und der Sandbox. */
  setSandbox(on: boolean): void {
    this.sandbox = on;
    byId('go').textContent = on ? 'Sandbox starten' : 'Gefecht starten';
    byId('lobby').closest<HTMLElement>('.page')!.dataset.title = on ? 'Sandbox' : 'Gefecht';
  }

  /** Beim Öffnen der Seite. */
  open(): void {
    this.show();
    this.view.open();
  }

  private setRule(key: string, v: string): void {
    const { choice } = this;
    if (key === 'mode') {
      choice.mode = v as Mode;
      const sides = MODES[choice.mode].sides.length;
      choice.slots = Array.from({ length: sides - 2 }, (_, i) => choice.slots[i] ?? { country: null, general: null });
      // Die gewählte Karte ist zu klein: die erste nehmen, auf die alle passen
      if (MAPS[choice.map].homes.length < sides) [choice.map, choice.start] = [MAP_TYPES.find((m) => MAPS[m].homes.length >= sides)!, null];
    } else if (key === 'map') {
      if (choice.map !== v) choice.start = null;
      choice.map = v as MapType;
    } else if (key === 'army') choice.army = v as BattleSize;
    else if (key === 'difficulty') choice.difficulty = Number(v) as Difficulty;
    else if (key === 'money') choice.money = Number(v);
    else if (key === 'speed') choice.speed = Number(v);
    else if (key === 'truce') choice.truce = Number(v);
    else if (key === 'daytime') choice.daytime = v as Daytime;
    else if (key === 'victory') choice.victory = (v || null) as VictoryType | null;
    else if (key === 'events') choice.happenings = v !== '';
  }

  private setSeat(seat: number, key: string, v: string): void {
    const { choice } = this;
    if (key === 'color') return this.paint(seat, v as TeamColor);
    if (key === 'start') {
      choice.start = v === '' ? null : Number(v);
      return;
    }
    const part: Partial<Slot> = key === 'country' ? { country: (v || null) as CountryType | null } : { general: (v || null) as GeneralType | null };
    if (seat === 0) Object.assign(choice, part);
    else if (seat === 1) {
      if ('country' in part) choice.foeCountry = part.country!;
      if ('general' in part) choice.foe = part.general!;
    } else Object.assign(choice.slots[seat - 2]!, part);
  }

  /** Alle Seiten brauchen verschiedene Farben: Wer die eines anderen nimmt, tauscht mit ihm. */
  private paint(side: number, color: TeamColor): void {
    const colors = colorsOf({ colors: this.choice.colors, mode: this.mode });
    const other = colors.indexOf(color);
    if (other >= 0) colors[other] = colors[side]!;
    colors[side] = color;
    this.choice.colors = colors;
  }

  private fighters(): Fighter[] {
    const { choice } = this;
    const colors = colorsOf({ colors: choice.colors, mode: this.mode });
    const all: Slot[] = [{ country: choice.country, general: choice.general }, { country: choice.foeCountry, general: choice.foe }, ...choice.slots];
    return MODES[this.mode].sides.map((side, i) => ({ ...all[i]!, side, color: colors[i]!, you: i === 0 }));
  }

  private show(): void {
    const { choice } = this;
    const list = this.fighters();
    const roles = rolesOf(list);
    const level = DIFFICULTIES[choice.difficulty].name;
    const seats = list.map((f, i): Seat => ({
      ...f, role: roles[i]!, status: f.you ? '' : `Computer, ${level}`, start: f.you ? choice.start : null, random: !f.you,
      open: f.you ? ['country', 'general', 'color', 'start'] : ['country', 'general', 'color'],
    }));
    this.view.show({
      mode: { key: 'mode', label: 'Spielart', value: this.mode, options: MODE_TYPES.filter((m) => !(this.sandbox && m === 'feld')).map((m) => ({ value: m, name: MODES[m].name, short: MODES[m].short, text: MODES[m].text })) },
      seats, map: choice.map, players: list.length, rules: this.rules(), locked: false,
    });
    setText(byId('startMap'), `${MODES[this.mode].name}, ${MAPS[choice.map].name}`);
  }

  private rules(): Rule[] {
    const { choice } = this;
    const common = [ruleOf.daytime(choice.daytime), ruleOf.speed(choice.speed)];
    // In der Feldschlacht gibt es keine Basis, die Regeln dafür entfallen
    if (this.mode === 'feld') {
      const ships = MAPS[choice.map].islands;
      return [ruleOf.difficulty(choice.difficulty), {
        key: 'army', label: 'Größe der Armeen', value: choice.army,
        options: BATTLE_SIZES.map((a) => ({ value: a, name: BATTLE.sizes[a].name, text: ships ? `Je Seite etwa ${BATTLE.sizes[a].ships} Schiffe mit Flugzeugträger` : `Je Seite etwa ${BATTLE.sizes[a].troops} Kämpfer, dazu Jets` })),
      }, ...common, lookRule(currentLook())];
    }
    return [
      ruleOf.difficulty(choice.difficulty), ruleOf.money(choice.money), ruleOf.truce(choice.truce),
      { key: 'victory', label: 'Siegziel', value: choice.victory ?? '', options: [{ value: '', name: 'Zufall', text: 'Mal so, mal so. Was gilt, erfährst du zu Beginn.' }, ...VICTORY_TYPES.map((v) => ({ value: v, name: VICTORY[v].name, text: VICTORY[v].text }))] },
      { key: 'events', label: 'Ereignisse', value: choice.happenings ? '1' : '', options: [{ value: '1', name: 'An', text: 'Ab und zu passiert etwas auf der Karte' }, { value: '', name: 'Aus' }] },
      ...common, lookRule(currentLook()),
    ];
  }
}
