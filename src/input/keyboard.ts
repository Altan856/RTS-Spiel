import type { Session } from '../app/session';
import type { Actions } from './actions';

interface KeyboardHooks {
  togglePause(): void;
  togglePerfPanel(): void;
}

export class KeyboardInput {
  private readonly held = new Set<string>();

  constructor(
    private readonly session: Session,
    private readonly actions: Actions,
    private readonly hooks: KeyboardHooks,
  ) {
    window.addEventListener('keydown', (e) => this.down(e));
    window.addEventListener('keyup', (e) => this.held.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.held.clear());
  }

  /** Richtung der gedrückten Pfeiltasten. */
  scroll(): [number, number] {
    const axis = (minus: string, plus: string): number => Number(this.held.has(plus)) - Number(this.held.has(minus));
    return [axis('arrowleft', 'arrowright'), axis('arrowup', 'arrowdown')];
  }

  private down(e: KeyboardEvent): void {
    if (this.session.mode !== 'play') return;
    const key = e.key.toLowerCase();
    this.held.add(key);
    if (key.startsWith('arrow')) e.preventDefault();
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (key === 'p') return this.hooks.togglePause();
    if (key === 'f') return this.hooks.togglePerfPanel();
    if (this.session.paused) {
      if (key === 'escape') this.hooks.togglePause();
      return;
    }
    const digit = /^Digit([1-9])$/.exec(e.code);
    if (digit) {
      const n = Number(digit[1]);
      if (e.shiftKey) this.actions.saveGroup(n);
      else this.actions.recallGroup(n);
      return;
    }
    switch (key) {
      case 'escape':
        if (!this.actions.cancel()) this.hooks.togglePause();
        break;
      case 'a': this.actions.toggleTool('attackMove'); break;
      case 's': this.actions.stop(); break;
      case 'e': this.actions.selectArmy(); break;
      case 'h': this.actions.showBase(); break;
    }
  }
}
