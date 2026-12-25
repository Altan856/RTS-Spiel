import { byId } from './dom';

/** Kurze Meldung über dem Spielfeld. */
export class Toast {
  private readonly element = byId('toast');
  private timer = 0;

  show(text: string, info = false): void {
    this.element.textContent = text;
    this.element.className = info ? 'on info' : 'on';
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => (this.element.className = info ? 'info' : ''), info ? 1500 : 2400);
  }

  hide(): void {
    clearTimeout(this.timer);
    this.element.className = '';
  }
}
