/** Einstieg ins Spiel: Szene, einschlagendes Emblem und Ladebalken. Alles Bewegte läuft über CSS, damit es auch weiterläuft, während die Modelle vorbereitet werden. */
import { loadText, saveText } from '../app/storage';
import { byId, setText } from './dom';

const SEEN = 'rts-intro';
/** So lange ist der Einstieg mindestens zu sehen, beim ersten Mal und später, und so lange blendet er aus (Millisekunden). */
const SHOW = { first: 3600, again: 2200, leave: 900 };
const EMBERS = 26;

export class Intro {
  private readonly root = byId('intro');
  private readonly bar = this.root.querySelector<HTMLElement>('.bar')!;
  private readonly note = this.root.querySelector('small')!;
  private skip: (() => void) | null = null;

  constructor() {
    const box = this.root.querySelector('.embers')!;
    for (let i = 0; i < EMBERS; i++) {
      const e = document.createElement('i');
      const size = 2 + Math.random() * 4;
      e.style.cssText = `left:${Math.random() * 100}%;width:${size}px;height:${size}px;--weg:${(Math.random() - 0.5) * 26}vw;animation-duration:${3.5 + Math.random() * 5}s;animation-delay:${-Math.random() * 8}s`;
      box.append(e);
    }
    this.root.addEventListener('pointerdown', () => this.skip?.());
    window.addEventListener('keydown', () => this.skip?.());
  }

  progress(share: number): void {
    this.bar.style.setProperty('--anteil', String(share));
    setText(this.note, share < 1 ? `Lädt … ${Math.round(share * 100)} %` : 'Schlachtfeld wird vorbereitet …');
  }

  fail(): void {
    setText(this.note, 'Laden fehlgeschlagen');
    this.root.classList.add('failed');
  }

  /** Alles ist geladen: noch zu Ende zeigen, dann den Blick auf das Menü freigeben. Ein Tipp kürzt ab. */
  async finish(): Promise<void> {
    const first = loadText(SEEN) === null;
    saveText(SEEN, '1');
    const left = (first ? SHOW.first : SHOW.again) - performance.now();
    if (left > 0) await new Promise<void>((done) => {
      this.skip = done;
      setTimeout(done, left);
    });
    this.root.classList.add('leave');
    setTimeout(() => this.root.remove(), SHOW.leave);
  }
}
