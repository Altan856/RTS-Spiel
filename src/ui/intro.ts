/** Einstieg ins Spiel: Szene, einschlagendes Emblem und Ladebalken. Alles Bewegte läuft über CSS, damit es auch weiterläuft, während die Modelle vorbereitet werden. */
import { loadText, saveText } from '../app/storage';
import { NoNetwork } from '../core/fetching';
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

  private unsteady = false;

  /** Das Netz hakt gerade: Es geht von selbst weiter, aber man soll wissen, warum es dauert. */
  shaky(yes: boolean): void {
    if (yes === this.unsteady) return;
    this.unsteady = yes;
    this.root.classList.toggle('shaky', yes);
  }

  progress(share: number): void {
    this.root.classList.remove('failed');
    this.bar.style.setProperty('--anteil', String(share));
    setText(this.note, share < 1 ? `Lädt … ${Math.round(share * 100)} %` : 'Schlachtfeld wird vorbereitet …');
  }

  /** Es ging nicht. Wartet auf „Nochmal versuchen“, Fertiges muss dann nicht noch einmal durchs Netz. */
  fail(error: unknown): Promise<void> {
    const offline = error instanceof NoNetwork;
    // Der Grund steht dabei, damit man auf einem Bildschirmfoto sieht, woran es lag
    setText(this.note, offline ? 'Das Internet ist zu schwach oder weg.' : `Laden fehlgeschlagen: ${error instanceof Error ? error.message.slice(0, 120) : 'unbekannter Grund'}`);
    this.shaky(false);
    this.root.classList.add('failed');
    return new Promise((again) => {
      byId('introAgain').onclick = () => {
        setText(this.note, 'Lädt …');
        this.root.classList.remove('failed');
        again();
      };
    });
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
