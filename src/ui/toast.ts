import { byId } from './dom';

/** Kurze Meldung über dem Spielfeld. */
export class Toast {
  private readonly element = byId('toast');
  private timer = 0;

  private holdUntil = 0;

  /** `seconds`: Lesezeit für längere Texte. Kurze Hinweise warten, bis sie vorbei ist. */
  show(text: string, info = false, seconds = 0): void {
    if (info && !seconds && performance.now() < this.holdUntil) return;
    this.holdUntil = seconds ? performance.now() + seconds * 1000 : 0;
    this.element.textContent = text;
    this.element.className = info ? 'on info' : 'on';
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => (this.element.className = info ? 'info' : ''), seconds ? seconds * 1000 : info ? 1500 : 2400);
  }

  hide(): void {
    clearTimeout(this.timer);
    this.holdUntil = 0;
    this.element.className = '';
  }
}
