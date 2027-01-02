import type { Session } from '../app/session';
import type { KeyAction } from '../data/keys';
import type { Tab } from '../data/tabs';
import type { Actions } from './actions';
import type { KeyBindings } from './keyBindings';

interface KeyboardHooks {
  togglePause(): void;
  togglePerfPanel(): void;
  showTab(tab: Tab): void;
  /** Karte in der Leiste auslösen, wie ein Klick. `cancel`: letzten Auftrag abbrechen. */
  pressCard(index: number, cancel: boolean): void;
}

export class KeyboardInput {
  private readonly held = new Set<string>();

  constructor(
    private readonly session: Session,
    private readonly actions: Actions,
    private readonly keys: KeyBindings,
    private readonly hooks: KeyboardHooks,
  ) {
    window.addEventListener('keydown', (e) => this.down(e));
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => this.held.clear());
  }

  /** Richtung der gedrückten Pfeiltasten. */
  scroll(): [number, number] {
    const axis = (minus: string, plus: string): number => Number(this.held.has(plus)) - Number(this.held.has(minus));
    return [axis('ArrowLeft', 'ArrowRight'), axis('ArrowUp', 'ArrowDown')];
  }

  private down(e: KeyboardEvent): void {
    if (this.session.mode !== 'play') return;
    this.held.add(e.code);
    const action = this.keys.actionFor(e.code);
    if (e.code.startsWith('Arrow') || (action && !e.ctrlKey && !e.metaKey && !e.altKey && !this.session.paused)) e.preventDefault();
    // Gruppe merken wie gewohnt mit Strg. Manche Browser behalten Strg + Zahl für sich, dort geht Umschalt.
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (digit && !e.repeat && !e.metaKey && !e.altKey && !this.session.paused) {
      const n = Number(digit[1]);
      e.preventDefault();
      if (e.shiftKey || e.ctrlKey) this.actions.saveGroup(n);
      else this.actions.recallGroup(n);
      return;
    }
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (action === 'pause') return this.hooks.togglePause();
    if (action === 'perf') return this.hooks.togglePerfPanel();
    if (this.session.paused) {
      if (e.code === 'Escape') this.hooks.togglePause();
      return;
    }
    if (e.code === 'Escape') {
      if (!this.actions.cancel()) this.hooks.togglePause();
    } else if (action) this.run(action, e.shiftKey);
  }

  private run(action: KeyAction, shift: boolean): void {
    if (action.startsWith('card')) {
      this.hooks.pressCard(Number(action.slice(4)) - 1, shift);
      return;
    }
    switch (action) {
      case 'attackMove': return this.actions.toggleTool('attackMove');
      case 'sail': return this.actions.toggleSail();
      case 'deck': return this.actions.toggleDeck();
      case 'guard': return this.actions.toggleTool('guard');
      case 'stance': return this.actions.cycleStance();
      case 'formation': return this.actions.cycleFormation();
      case 'stop': return this.actions.stop();
      case 'special': return this.actions.special();
      case 'army': return this.actions.selectKind('alle');
      case 'tanks': return this.actions.selectKind('panzer');
      case 'soldiers': return this.actions.selectKind('soldaten');
      case 'navy': return this.actions.selectKind('schiffe');
      case 'airforce': return this.actions.selectKind('luft');
      case 'same': return this.actions.selectSame();
      case 'focus': return this.actions.showSelection();
      case 'box': return this.actions.toggleTool('box');
      case 'builder': return this.actions.nextBuilder();
      case 'turn': return this.actions.turnGhost();
      case 'repair': return this.actions.toggleRepair();
      case 'sell': return this.actions.sell();
      case 'tabBuildings': return this.hooks.showTab('b');
      case 'tabDefence': return this.hooks.showTab('d');
      case 'tabSoldiers': return this.hooks.showTab('i');
      case 'tabUnits': return this.hooks.showTab('u');
      case 'tabAir': return this.hooks.showTab('a');
      case 'tabSea': return this.hooks.showTab('s');
      case 'tabPowers': return this.hooks.showTab('g');
      case 'base': return this.actions.showBase();
      case 'alarm': return this.actions.showAlarm();
    }
  }
}
