/** Tastenbelegung im Menü ansehen und ändern. */
import { KEY_ACTION_NAMES, KEY_ACTIONS, type KeyAction } from '../data/keys';
import type { KeyBindings } from '../input/keyBindings';
import { byId, setText } from './dom';

export class KeyEditor {
  private readonly buttons = new Map<KeyAction, HTMLButtonElement>();
  private waiting: KeyAction | null = null;

  constructor(private readonly keys: KeyBindings) {
    const box = byId('keyList');
    const groups = new Map<string, HTMLElement>();
    for (const action of KEY_ACTION_NAMES) {
      const { label, group } = KEY_ACTIONS[action];
      let list = groups.get(group);
      if (!list) {
        const section = document.createElement('section');
        section.innerHTML = '<h3></h3>';
        section.querySelector('h3')!.textContent = group;
        box.append(section);
        groups.set(group, (list = section));
      }
      const row = document.createElement('div');
      row.className = 'keyRow';
      const name = document.createElement('span');
      name.textContent = label;
      const button = document.createElement('button');
      button.setAttribute('aria-label', `Taste für ${label} ändern`);
      button.onclick = () => this.wait(this.waiting === action ? null : action);
      this.buttons.set(action, button);
      row.append(name, button);
      list.append(row);
    }
    byId('keyReset').onclick = () => {
      this.wait(null);
      keys.reset();
      setText(byId('keyHint'), 'Vorgabe wiederhergestellt.');
    };
    keys.onChange(() => this.show());
    // Vor allen anderen, damit die neue Taste nicht gleichzeitig etwas auslöst
    window.addEventListener('keydown', (e) => this.capture(e), true);
    this.show();
  }

  private wait(action: KeyAction | null): void {
    this.waiting = action;
    setText(byId('keyHint'), action ? `Neue Taste für „${KEY_ACTIONS[action].label}“ drücken. Escape bricht ab.` : 'Taste anklicken, dann die neue drücken.');
    this.show();
  }

  private capture(e: KeyboardEvent): void {
    if (!this.waiting) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.code === 'Escape') {
      this.wait(null);
      return;
    }
    const problem = this.keys.set(this.waiting, e.code);
    if (problem) {
      setText(byId('keyHint'), problem);
      return;
    }
    this.wait(null);
  }

  private show(): void {
    for (const [action, button] of this.buttons) {
      setText(button, this.waiting === action ? '…' : this.keys.label(action));
      button.classList.toggle('on', this.waiting === action);
    }
  }
}
