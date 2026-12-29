/**
 * Zurück-Taste des Geräts, vor allem auf Android. Ohne das hier würde sie das ganze Spiel schließen.
 * Ein Platzhalter im Verlauf fängt sie ab: Jedes Drücken geht im Spiel einen Schritt zurück.
 */
export class BackKey {
  private armed = false;

  /** `step`: einen Schritt zurück. false = es gibt keinen, dann darf die Seite verlassen werden. */
  constructor(step: () => boolean) {
    // Browser zählen den Platzhalter erst, wenn vorher jemand die Seite berührt hat
    for (const type of ['pointerup', 'keyup'] as const) window.addEventListener(type, () => this.arm(), { capture: true });
    window.addEventListener('popstate', () => {
      this.armed = false;
      if (step()) this.arm();
      else history.back();
    });
  }

  private arm(): void {
    if (this.armed) return;
    this.armed = true;
    history.pushState({ spiel: true }, '');
  }
}
