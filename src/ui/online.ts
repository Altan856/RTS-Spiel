/** Mehrspieler-Raum: Code teilen, Land und General wählen, der Gastgeber bestimmt Karte und Regeln. */
import { HUMAN } from '../app/session';
import { COUNTRIES, type CountryType } from '../data/countries';
import { DIFFICULTIES, type Difficulty } from '../data/difficulty';
import { GENERALS, type GeneralType } from '../data/generals';
import { MAP_TYPES, MAPS, type MapType } from '../data/map';
import { DEFAULT_MONEY, DEFAULT_SPEED, DEFAULT_TRUCE, SPEEDS } from '../data/match';
import { NET } from '../data/net';
import { TEAM_COLOR_TYPES, TEAM_COLORS, type TeamColor } from '../data/teamColors';
import type { Daytime } from '../data/light';
import { cleanCode, findRival, Link, newCode, openMatch, type Refusal } from '../net/link';
import { TICK } from '../sim/world';
import type { Pictures } from '../render/thumbnails';
import { byId, setText } from './dom';
import { ruleOf } from './lobby';
import { currentLook, lookRule, setLook } from './looks';
import { type Seat, SetupView } from './setup';

/** Was jeder für sich wählt. `start`: Platz auf der Karte, null = auslosen. */
export interface NetPlayer { country: CountryType; general: GeneralType; color: TeamColor; start: number | null }
/** Was der Gastgeber für beide festlegt. `form`: gegeneinander oder zusammen gegen zwei Computer. */
export interface NetRules { form: 'gegen' | 'zusammen'; map: MapType; money: number; speed: number; difficulty: Difficulty; daytime: Daytime; /** Friedenszeit in Minuten. */ truce: number }
export interface NetSetup { seed: number; rules: NetRules; players: [NetPlayer, NetPlayer]; seat: 0 | 1 }

interface Start { seed: number; regeln: NetRules; spieler: [NetPlayer, NetPlayer] }

interface Hooks {
  /** Beide sind bereit: Karte laden. */
  begin(setup: NetSetup, link: Link): void;
  /** Nachrichten, die zur laufenden Partie gehören. */
  message(m: { t: string }): void;
  /** Eigene Verbindung steht wieder. */
  again(): void;
  photo(data: Uint8Array): void;
  joined(back: boolean): void;
  left(): void;
  shaky(): void;
  failed(text: string): void;
}

const REASONS: Record<Refusal, string> = {
  leer: 'Diesen Raum gibt es nicht. Stimmt der Code?',
  voll: 'In diesem Raum sind gerade zwei Spieler verbunden.',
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
  /** Der Gast sagt, wann es losgehen kann. Ändert der Gastgeber die Regeln, fragt er noch einmal. */
  private ready = false;
  private readonly view: SetupView;

  constructor(private readonly hooks: Hooks, private readonly open: (page: string) => void, pictures: Pictures) {
    this.view = new SetupView(byId('netRoom'), pictures, (seat, key, value) => this.change(seat, key, value));
    byId('netCreate').onclick = () => this.enter(newCode(), true);
    byId('netJoin').onclick = () => this.join();
    byId('netQuick').onclick = () => this.search();
    byId('netCode').addEventListener('keydown', (e) => e.key === 'Enter' && this.join());
    for (const id of ['netBack', 'rejoin']) byId(id).onclick = () => this.back();
    byId('netShare').onclick = () => void this.share();
    byId('netStart').onclick = () => {
      if (this.seat === 0) return this.startMatch();
      this.ready = !this.ready;
      this.tell();
      this.show();
    };
  }

  /** Zurück in die laufende Partie. */
  back(): void {
    const code = openMatch();
    if (!code) return this.showReturn();
    this.open('multi');
    this.enter(code, false);
  }

  /** Läuft noch eine Partie, aus der man nur herausgefallen ist? Dann stehen die Knöpfe zum Zurückkommen da. */
  showReturn(): void {
    const code = openMatch();
    for (const id of ['netBack', 'rejoin']) {
      byId(id).hidden = code === null;
      setText(byId(id).querySelector('small')!, `Deine Partie läuft noch, Raum ${code ?? ''}`);
    }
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
      photo: (data) => this.hooks.photo(data),
      seated: (seat, other, again, match) => {
        this.seat = seat;
        this.rivalHere = other;
        if (this.playing) {
          this.hooks.again();
          return;
        }
        if (match) {
          // Hier wird schon gespielt: gleich hinein, ohne Umweg über den Raum
          this.startFrom(match as Start);
          return;
        }
        if (again) {
          this.tell();
          this.show();
          return;
        }
        this.note('');
        this.ready = false;
        this.open('raum');
        this.view.open();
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
        this.rivalHere = this.ready = false;
        if (this.playing) this.hooks.left();
        this.show();
      },
      shaky: () => (this.playing ? this.hooks.shaky() : this.note('Schwaches Internet, versuche es weiter …')),
      full: () => this.note('Der Raum ist noch besetzt. Ich sehe gleich wieder nach …'),
      message: (m) => this.receive(m),
      failed: (why) => {
        this.link = null;
        const played = this.playing;
        this.playing = false;
        this.showReturn();
        if (played) this.hooks.failed(why === 'voll' ? 'Auf deinem Platz spielt jetzt ein anderes Gerät.' : 'Die Partie ist auf dem Server zu Ende.');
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
    this.playing = this.rivalHere = this.ready = false;
    this.showReturn();
  }

  /** Schickt dem anderen die eigene Wahl, als Gastgeber auch die Regeln. */
  private tell(): void {
    this.link?.send({ t: 'wahl', wahl: this.players[this.seat], bereit: this.ready } as { t: string });
    if (this.seat === 0) this.link?.send({ t: 'regeln', regeln: this.rules } as { t: string });
  }

  private receive(m: { t: string }): void {
    const other = this.seat === 0 ? 1 : 0;
    if (m.t === 'wahl') {
      const { wahl, bereit } = m as unknown as { wahl: NetPlayer; bereit?: boolean };
      if (!valid(wahl)) return;
      if (this.seat === 0) this.ready = bereit === true;
      this.players[other] = wahl;
      this.settle(other);
      this.show();
    } else if (m.t === 'regeln' && this.seat === 1) {
      const { regeln } = m as unknown as { regeln: NetRules };
      if (!(regeln.map in MAPS)) return;
      const changed = JSON.stringify(regeln) !== JSON.stringify(this.rules);
      this.rules = regeln;
      if (changed && this.ready) {
        this.ready = false;
        this.tell();
      }
      this.show();
    } else if (m.t === 'los' && this.seat === 1) {
      this.startFrom(m as unknown as Start);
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

  private change(seat: number | null, what: string, value: string): void {
    if (what === 'look') {
      setLook(value);
      this.show();
      return;
    }
    const me = this.players[this.seat]!;
    if (seat !== null) {
      if (what === 'country') me.country = value as CountryType;
      else if (what === 'general') me.general = value as GeneralType;
      else if (what === 'color' && this.players[this.seat ? 0 : 1]!.color !== value) me.color = value as TeamColor;
      else if (what === 'start') me.start = value === '' ? null : Number(value);
    } else if (this.seat === 0) {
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
    if (this.seat !== 0 || !this.rivalHere || !this.ready) return;
    const seed = crypto.getRandomValues(new Uint32Array(1))[0]! % 2147483646 + 1;
    const players = structuredClone(this.players);
    // So lange dauert ein Zug. Den Takt schlägt der Server
    const takt = (NET.turn * TICK * 1000) / SPEEDS[this.rules.speed]!.factor;
    this.link!.send({ t: 'los', seed, regeln: this.rules, spieler: players, takt } as { t: string });
    this.begin({ seed, rules: { ...this.rules }, players, seat: 0 });
  }

  /** Partie aus der Ansage des Gastgebers oder vom Server. */
  private startFrom({ seed, regeln, spieler }: Start): void {
    if (!(regeln.map in MAPS) || !spieler.every(valid)) return;
    this.begin({ seed, rules: regeln, players: spieler, seat: this.seat });
  }

  private begin(setup: NetSetup): void {
    this.playing = true;
    this.link!.playing = true;
    this.link!.remember();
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
    const { rules, seat, rivalHere, ready } = this;
    setText(byId('netCodeShown'), this.link.code);
    const guest = seat === 1;
    const [me, rival] = [this.players[seat]!, this.players[seat ? 0 : 1]!];
    const together = rules.form === 'zusammen';
    const own: Seat = { ...me, role: 'Du', status: guest ? (ready ? 'Bereit' : 'Noch nicht bereit') : 'Gastgeber', you: true, side: 0, open: ['country', 'general', 'color', 'start'], random: false, ...(guest && { state: ready ? 'bereit' as const : 'wartet' as const }) };
    const other: Seat = {
      ...rival, role: 'Mitspieler', you: false, side: together ? 0 : 1, open: [], random: false, status: !rivalHere ? 'Platz ist frei' : guest ? 'Gastgeber' : ready ? 'Bereit' : 'Wählt noch',
      ...(!rivalHere || (!guest && !ready) ? { state: 'wartet' as const } : { state: 'bereit' as const }),
      ...(!rivalHere && { country: null, general: null, start: null }),
    };
    const spare = TEAM_COLOR_TYPES.filter((c) => c !== me.color && c !== rival.color);
    const computers = (together ? [0, 1] : []).map((i): Seat => ({ role: `Gegner ${i + 1}`, status: `Computer, ${DIFFICULTIES[rules.difficulty].name}`, you: false, side: 1, country: null, general: null, color: spare[i]!, start: null, open: [], random: false }));
    this.view.show({
      mode: { key: 'form', label: 'Spielart', value: rules.form, options: [{ value: 'gegen', name: 'Gegeneinander', text: 'Ihr beide gegeneinander.' }, { value: 'zusammen', name: 'Zusammen gegen 2 Computer', short: 'Zusammen', text: 'Ihr kämpft Seite an Seite und seht dasselbe.' }] },
      seats: [own, other, ...computers], map: rules.map, players: together ? 4 : 2, locked: guest,
      rules: [...(together ? [ruleOf.difficulty(rules.difficulty)] : []), ruleOf.money(rules.money), ruleOf.truce(rules.truce), ruleOf.daytime(rules.daytime), ruleOf.speed(rules.speed), lookRule(currentLook())],
    });
    const state = byId('netState');
    state.classList.toggle('da', rivalHere);
    setText(state, !rivalHere ? 'Warte auf Mitspieler. Schick den Code oder den Link.'
      : guest ? (ready ? 'Du bist bereit. Der Gastgeber startet.' : 'Wähle Land und General, dann tippe auf „Bereit“.')
        : ready ? `Mitspieler ist bereit: ${COUNTRIES[rival.country].name}, ${GENERALS[rival.general].title}.` : 'Mitspieler ist da und wählt noch.');
    const start = byId<HTMLButtonElement>('netStart');
    setText(start, guest ? (ready ? 'Doch noch ändern' : 'Bereit') : 'Partie starten');
    start.disabled = !rivalHere || (!guest && !ready);
  }
}

const valid = (p: NetPlayer): boolean => p && p.country in COUNTRIES && p.general in GENERALS && p.color in TEAM_COLORS && (p.start === null || Number.isInteger(p.start));

/** Seite des Spielers auf diesem Platz. Zusammen stehen beide auf geraden Seiten, dazwischen die Computer. */
export const teamOf = (rules: NetRules, seat: 0 | 1): typeof HUMAN => (rules.form === 'gegen' ? seat : ((seat * 2) as typeof HUMAN));
