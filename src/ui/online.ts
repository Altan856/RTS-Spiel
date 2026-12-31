/** Mehrspieler-Raum: Code teilen, Land und General wählen, der Gastgeber bestimmt Karte und Regeln. */
import { HUMAN } from '../app/session';
import { COUNTRIES, COUNTRY_TYPES, type CountryType } from '../data/countries';
import { DIFFICULTIES, type Difficulty, LEVELS } from '../data/difficulty';
import { GENERAL_TYPES, GENERALS, type GeneralType } from '../data/generals';
import { MAP_TYPES, MAPS, type MapType } from '../data/map';
import { DEFAULT_MONEY, DEFAULT_SPEED, DEFAULT_TRUCE, SPEEDS, START_MONEY, TRUCES } from '../data/match';
import { NET } from '../data/net';
import { TEAM_COLOR_TYPES, TEAM_COLORS, type TeamColor } from '../data/teamColors';
import { type Daytime, DAYTIME_TYPES, DAYTIMES } from '../data/light';
import { cleanCode, findRival, Link, newCode, type Refusal } from '../net/link';
import { byId, setText } from './dom';

/** Was jeder für sich wählt. `start`: Platz auf der Karte, null = auslosen. */
export interface NetPlayer { country: CountryType; general: GeneralType; color: TeamColor; start: number | null }
/** Was der Gastgeber für beide festlegt. `form`: gegeneinander oder zusammen gegen zwei Computer. */
export interface NetRules { form: 'gegen' | 'zusammen'; map: MapType; money: number; speed: number; difficulty: Difficulty; daytime: Daytime; /** Friedenszeit in Minuten. */ truce: number }
export interface NetSetup { seed: number; rules: NetRules; players: [NetPlayer, NetPlayer]; seat: 0 | 1 }

interface Hooks {
  /** Beide sind bereit: Karte laden. */
  begin(setup: NetSetup, link: Link): void;
  /** Nachrichten, die zur laufenden Partie gehören. */
  message(m: { t: string }): void;
  joined(back: boolean): void;
  left(): void;
  shaky(): void;
  failed(text: string): void;
}

const REASONS: Record<Refusal, string> = {
  leer: 'Diesen Raum gibt es nicht. Stimmt der Code?',
  voll: 'In diesem Raum sind schon zwei Spieler.',
  vergeben: 'Dieser Code ist gerade vergeben. Versuch es noch einmal.',
  verbindung: 'Keine Verbindung zum Server. Prüfe dein Internet.',
};
const RULES: NetRules = { form: 'gegen', map: 'duenen', money: DEFAULT_MONEY, speed: DEFAULT_SPEED, difficulty: 3, daytime: 'tag', truce: DEFAULT_TRUCE };

export class Online {
  private link: Link | null = null;
  private seat: 0 | 1 = 0;
  private rules: NetRules = { ...RULES };
  private readonly players: [NetPlayer, NetPlayer] = [
    { country: 'usa', general: 'panzer', color: 'blau', start: null },
    { country: 'russland', general: 'panzer', color: 'rot', start: null },
  ];
  private rivalHere = false;
  private playing = false;
  private stopSearch: (() => void) | null = null;

  constructor(private readonly hooks: Hooks, private readonly open: (page: string) => void) {
    byId('netCreate').onclick = () => this.enter(newCode(), true);
    byId('netJoin').onclick = () => this.join();
    byId('netQuick').onclick = () => this.search();
    byId('netCode').addEventListener('keydown', (e) => e.key === 'Enter' && this.join());
    byId('netShare').onclick = () => void this.share();
    byId('netStart').onclick = () => this.startMatch();
    byId('netRoom').onchange = (e) => this.change(e.target as HTMLSelectElement);
  }

  /** Seite geöffnet: Wer über einen Einladungslink kommt, hat den Code schon eingetragen. */
  invited(): string | null {
    const code = cleanCode(new URLSearchParams(location.hash.slice(1)).get('raum') ?? '');
    return code.length === NET.codeLength ? code : null;
  }

  joinInvited(code: string): void {
    history.replaceState(null, '', location.pathname + location.search);
    this.enter(code, false);
  }

  private join(): void {
    const code = cleanCode(byId<HTMLInputElement>('netCode').value);
    if (code.length !== NET.codeLength) {
      this.note(`Der Code hat ${NET.codeLength} Zeichen.`);
      return;
    }
    this.enter(code, false);
  }

  private search(): void {
    if (this.stopSearch) {
      this.leave();
      return;
    }
    this.note('Suche einen Gegner …');
    setText(byId('netQuick').querySelector('b')!, 'Suche abbrechen');
    this.stopSearch = findRival((code, create) => {
      this.endSearch();
      this.enter(code, create);
    }, () => {
      this.endSearch();
      this.note(REASONS.verbindung);
    });
  }

  private endSearch(): void {
    this.stopSearch = null;
    setText(byId('netQuick').querySelector('b')!, 'Schnelles Spiel');
  }

  private note(text: string): void {
    setText(byId('netNote'), text);
  }

  private enter(code: string, create: boolean): void {
    this.leave();
    this.note('Verbinde …');
    this.link = new Link(code, create, {
      seated: (seat, other, again) => {
        this.seat = seat;
        this.rivalHere = other;
        if (again) {
          this.hooks.joined(true);
          return;
        }
        this.note('');
        this.open('raum');
        this.tell();
        this.show();
      },
      joined: (back) => {
        this.rivalHere = true;
        if (this.playing) this.hooks.joined(back);
        else this.tell();
        this.show();
      },
      left: () => {
        this.rivalHere = false;
        if (this.playing) this.hooks.left();
        this.show();
      },
      shaky: () => this.playing && this.hooks.shaky(),
      message: (m) => this.receive(m),
      failed: (why) => {
        this.link = null;
        if (this.playing) this.hooks.failed(REASONS.verbindung);
        else {
          this.open('multi');
          this.note(REASONS[why]);
        }
      },
    });
  }

  /** Verlässt den Raum oder bricht die Suche ab. */
  leave(): void {
    this.stopSearch?.();
    if (this.stopSearch) this.endSearch();
    this.note('');
    this.link?.close();
    this.link = null;
    this.playing = this.rivalHere = false;
  }

  /** Schickt dem anderen die eigene Wahl, als Gastgeber auch die Regeln. */
  private tell(): void {
    this.link?.send({ t: 'wahl', wahl: this.players[this.seat] } as { t: string });
    if (this.seat === 0) this.link?.send({ t: 'regeln', regeln: this.rules } as { t: string });
  }

  private receive(m: { t: string }): void {
    const other = this.seat === 0 ? 1 : 0;
    if (m.t === 'wahl') {
      const { wahl } = m as unknown as { wahl: NetPlayer };
      if (!valid(wahl)) return;
      this.players[other] = wahl;
      this.settle(other);
      this.show();
    } else if (m.t === 'regeln' && this.seat === 1) {
      const { regeln } = m as unknown as { regeln: NetRules };
      if (!(regeln.map in MAPS)) return;
      this.rules = regeln;
      this.show();
    } else if (m.t === 'los' && this.seat === 1) {
      const { seed, regeln, spieler } = m as unknown as { seed: number; regeln: NetRules; spieler: [NetPlayer, NetPlayer] };
      if (!(regeln.map in MAPS) || !spieler.every(valid)) return;
      this.begin({ seed, rules: regeln, players: spieler, seat: 1 });
    } else this.hooks.message(m);
  }

  /** Beide dürfen nicht dieselbe Farbe und nicht denselben Startplatz haben. Wer schon da war, behält seins. */
  private settle(kept: 0 | 1): void {
    const [a, b] = [this.players[kept]!, this.players[kept ? 0 : 1]!];
    let changed = false;
    if (a.color === b.color) [b.color, changed] = [TEAM_COLOR_TYPES.find((c) => c !== a.color)!, true];
    if (a.start !== null && a.start === b.start) [b.start, changed] = [null, true];
    if (changed) this.link?.send({ t: 'wahl', wahl: b } as { t: string });
  }

  private change(select: HTMLSelectElement): void {
    const { what } = select.dataset;
    const me = this.players[this.seat]!;
    const { value } = select;
    if (what === 'country') me.country = value as CountryType;
    else if (what === 'general') me.general = value as GeneralType;
    else if (what === 'color') me.color = value as TeamColor;
    else if (what === 'start') me.start = value === '' ? null : Number(value);
    else if (this.seat === 0) {
      if (what === 'form') this.rules.form = value as NetRules['form'];
      if (what === 'map') this.rules.map = value as MapType;
      if (what === 'money') this.rules.money = Number(value);
      if (what === 'speed') this.rules.speed = Number(value);
      if (what === 'difficulty') this.rules.difficulty = Number(value) as Difficulty;
      if (what === 'truce') this.rules.truce = Number(value);
      if (what === 'daytime') this.rules.daytime = value as Daytime;
      // Zu viert braucht es vier Startplätze
      if (this.rules.form === 'zusammen' && MAPS[this.rules.map].homes.length < 4) this.rules.map = MAP_TYPES.find((m) => MAPS[m].homes.length >= 4)!;
      if (what === 'map' || what === 'form') for (const p of this.players) p.start = null;
    }
    this.tell();
    this.show();
  }

  private startMatch(): void {
    if (this.seat !== 0 || !this.rivalHere) return;
    const seed = crypto.getRandomValues(new Uint32Array(1))[0]! % 2147483646 + 1;
    const players = structuredClone(this.players);
    this.link!.send({ t: 'los', seed, regeln: this.rules, spieler: players } as { t: string });
    this.begin({ seed, rules: { ...this.rules }, players, seat: 0 });
  }

  private begin(setup: NetSetup): void {
    this.playing = true;
    this.hooks.begin(setup, this.link!);
  }

  private async share(): Promise<void> {
    if (!this.link) return;
    // Aus der App heraus führt der Link auf die Webseite, dort spielt man ohne Installation mit
    const site = import.meta.env.VITE_NET_SERVER as string | undefined;
    const url = `${site ? `https://${site}/` : `${location.origin}${location.pathname}`}#raum=${this.link.code}`;
    try {
      if (navigator.share) await navigator.share({ title: document.title, text: `Komm in meinen Raum: ${this.link.code}`, url });
      else {
        await navigator.clipboard.writeText(url);
        setText(byId('netShare'), 'Link kopiert');
        setTimeout(() => setText(byId('netShare'), 'Link teilen'), 1800);
      }
    } catch {
      // Teilen abgebrochen, der Code steht ja da
    }
  }

  private show(): void {
    if (!this.link || this.playing) return;
    const { rules, seat } = this;
    setText(byId('netCodeShown'), this.link.code);
    const pick = (what: string, label: string, options: readonly (readonly [string | number, string])[], value: string | number, locked = false): string =>
      `<label>${label}<select data-what="${what}"${locked ? ' disabled' : ''}>${options.map(([v, name]) => `<option value="${v}"${String(v) === String(value) ? ' selected' : ''}>${name}</option>`).join('')}</select></label>`;
    const me = this.players[seat]!;
    const rival = this.players[seat ? 0 : 1]!;
    const guest = seat === 1;
    const places = MAPS[rules.map].homes.map((_, i) => i).filter((i) => i !== rival.start);
    byId('netRoom').innerHTML =
      '<h2>Du</h2><div class="picks">' +
      pick('country', 'Land', COUNTRY_TYPES.map((c) => [c, COUNTRIES[c].name]), me.country) +
      pick('general', 'General', GENERAL_TYPES.map((g) => [g, GENERALS[g].title]), me.general) +
      pick('color', 'Farbe', TEAM_COLOR_TYPES.filter((c) => c !== rival.color).map((c) => [c, TEAM_COLORS[c].name]), me.color) +
      pick('start', 'Startplatz', [['', 'Auslosen'], ...places.map((i): [number, string] => [i, `Platz ${i + 1}`])], me.start ?? '') +
      `</div><h2>${guest ? 'Regeln, bestimmt der Gastgeber' : 'Regeln'}</h2><div class="picks">` +
      pick('form', 'Spielart', [['gegen', 'Gegeneinander'], ['zusammen', 'Zusammen gegen 2 Computer']], rules.form, guest) +
      pick('map', 'Karte', MAP_TYPES.filter((m) => rules.form === 'gegen' || MAPS[m].homes.length >= 4).map((m) => [m, MAPS[m].name]), rules.map, guest) +
      pick('money', 'Startgeld', START_MONEY.map((m) => [m, m.toLocaleString('de-DE')]), rules.money, guest) +
      pick('speed', 'Tempo', SPEEDS.map((s, i) => [i, s.name]), rules.speed, guest) +
      pick('truce', 'Friedenszeit', TRUCES.map((t) => [t, t ? `${t} Minuten` : 'Keine']), rules.truce, guest) +
      pick('daytime', 'Tageszeit', DAYTIME_TYPES.map((d) => [d, DAYTIMES[d].name]), rules.daytime, guest) +
      (rules.form === 'zusammen' ? pick('difficulty', 'Computer', LEVELS.map((d) => [String(d), DIFFICULTIES[d].name]), rules.difficulty, guest) : '') +
      '</div>';
    const state = byId('netState');
    state.classList.toggle('da', this.rivalHere);
    setText(state, !this.rivalHere ? 'Warte auf Mitspieler. Schick den Code oder den Link.' : `Mitspieler ist da: ${COUNTRIES[rival.country].name}, ${GENERALS[rival.general].title}${guest ? '. Der Gastgeber startet.' : ''}`);
    const start = byId<HTMLButtonElement>('netStart');
    start.hidden = guest;
    start.disabled = !this.rivalHere;
  }
}

const valid = (p: NetPlayer): boolean => p && p.country in COUNTRIES && p.general in GENERALS && p.color in TEAM_COLORS && (p.start === null || Number.isInteger(p.start));

/** Seite des Spielers auf diesem Platz. Zusammen stehen beide auf geraden Seiten, dazwischen die Computer. */
export const teamOf = (rules: NetRules, seat: 0 | 1): typeof HUMAN => (rules.form === 'gegen' ? seat : ((seat * 2) as typeof HUMAN));
