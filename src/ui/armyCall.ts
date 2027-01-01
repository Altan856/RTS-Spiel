import { byId } from './dom';

/** Kleiner Knopf unter den Meldungen: Ein Tipp fährt die Kamera zur gemeldeten Armee. Verschwindet von selbst. */
export class ArmyCall {
  private readonly button = byId<HTMLButtonElement>('armyCall');
  private timer = 0;

  show(text: string, friend: boolean, look: () => void): void {
    this.button.innerHTML = `<span>${text}</span><b>Ansehen</b>`;
    this.button.className = friend ? 'friend' : '';
    this.button.hidden = false;
    this.button.onclick = () => {
      look();
      this.hide();
    };
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.hide(), 14000);
  }

  hide(): void {
    clearTimeout(this.timer);
    this.button.hidden = true;
  }
}
