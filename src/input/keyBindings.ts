/** Aktuelle Tastenbelegung: Vorgabe plus eigene Änderungen, auf dem Gerät gespeichert. */
import { loadText, saveText } from '../app/storage';
import { KEY_ACTION_NAMES, KEY_ACTIONS, type KeyAction, RESERVED_CODES } from '../data/keys';

/** Mit der neuen Vorgabe gilt auch ein neuer Eintrag, sonst mischten sich alte und neue Tasten. */
const STORAGE_KEY = 'rts-keys-2';

/** Beschriftung ohne Hilfe des Browsers, für deutsche Tastaturen. */
const NAMES: Record<string, string> = {
  KeyZ: 'Y', KeyY: 'Z', Comma: ',', Period: '.', Slash: '-', Space: 'Leer', Delete: 'Entf', Tab: 'Tab', Backspace: '⌫', Enter: '↵',
  Semicolon: 'Ö', Quote: 'Ä', BracketLeft: 'Ü', BracketRight: '+', Backslash: '#', Minus: 'ß', Equal: '´', Backquote: '^', IntlBackslash: '<', Insert: 'Einfg',
};

interface KeyboardApi {
  getLayoutMap(): Promise<Map<string, string>>;
}

export class KeyBindings {
  private readonly codes = new Map<KeyAction, string>();
  private layout: Map<string, string> | null = null;
  private readonly listeners: (() => void)[] = [];

  constructor() {
    this.reset(false);
    try {
      const saved = JSON.parse(loadText(STORAGE_KEY) ?? '{}') as Record<string, unknown>;
      for (const a of KEY_ACTION_NAMES) if (typeof saved[a] === 'string') this.codes.set(a, saved[a]);
    } catch {
      // Beschädigter Eintrag: Vorgabe behalten
    }
    // Chrome und Edge verraten, was wirklich auf der Taste steht.
    void (navigator as { keyboard?: KeyboardApi }).keyboard?.getLayoutMap?.().then((map) => {
      this.layout = map;
      this.changed();
    }, () => {});
  }

  actionFor(code: string): KeyAction | null {
    for (const [action, c] of this.codes) if (c === code) return action;
    return null;
  }

  label(action: KeyAction): string {
    const code = this.codes.get(action) ?? '';
    const printed = this.layout?.get(code);
    if (printed && !NAMES[code]?.match(/^.{2,}$/)) return printed === 'ß' ? printed : printed.toUpperCase();
    return NAMES[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
  }

  /** Neue Taste setzen. War sie vergeben, tauschen beide. Rückgabe: Fehlertext oder leer. */
  set(action: KeyAction, code: string): string {
    if (RESERVED_CODES.has(code)) return 'Diese Taste ist fest vergeben';
    const other = this.actionFor(code);
    if (other && other !== action) this.codes.set(other, this.codes.get(action)!);
    this.codes.set(action, code);
    saveText(STORAGE_KEY, JSON.stringify(Object.fromEntries(this.codes)));
    this.changed();
    return '';
  }

  reset(store = true): void {
    for (const a of KEY_ACTION_NAMES) this.codes.set(a, KEY_ACTIONS[a].code);
    if (!store) return;
    saveText(STORAGE_KEY, '{}');
    this.changed();
  }

  onChange(listener: () => void): void {
    this.listeners.push(listener);
  }

  private changed(): void {
    for (const l of this.listeners) l();
  }
}
