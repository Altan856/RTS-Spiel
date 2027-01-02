import type { WeaponKind } from './weapons';

/** Mauern: gezogen von Feld zu Feld. Kosten, Leben und Bauzeit je Stück stehen bei den Gebäuden unter `mauer`. */
export const WALLS = {
  /** Längste Mauer in einem Zug, in Stücken. */
  longest: 45,
  /** Abstand der Kamera beim Zeichnen: weit genug weg, um die ganze Basis zu sehen. */
  view: 96,
  /** Beginnt oder endet der Zug so nah an einer eigenen Mauer, schließt er dort an. In Einheiten. */
  snap: 3.2,
  /** Soldaten so nah hinter einer Mauer bekommen nur diesen Anteil des Schadens, wenn der Schuss von der anderen Seite kommt. */
  cover: { reach: 3.1, share: 0.4 },
  /** So viel höher als das Modell steht die Mauer, und in dieser Höhe laufen die Soldaten darauf. Abstand der beiden zur Mitte ihres Stücks. */
  tall: 1.55,
  walk: 2.32,
  apart: 0.5,
  /** Soldaten auf der Mauer sehen so viele Felder weit. */
  sight: 11,
  /** Deckung durch die Zinnen: Anteil des Schadens, der oben ankommt. Was hier nicht steht, trifft voll: Scharfschützen, Mörser, Artillerie, Raketensalven, Bomben und Flammen. */
  battlement: { mg: 0.5, gatling: 0.5, cannon: 0.5, tower: 0.5, rocket: 0.5, missile: 0.5, railgun: 0.5, laser: 0.5 } as Partial<Record<WeaponKind, number>>,
  /** Kleine Kugeln und Flammen gehen auf die Soldaten, die Mauer selbst bekommt davon fast nichts ab. */
  onlyMen: ['mg', 'gatling', 'sniper', 'flame'] as readonly WeaponKind[],
  /** Anteil der Besatzung, den es mitreißt, wenn die Mauer unter ihr gesprengt wird. */
  thrown: 0.5,
  /** So weit wandert das Feuer der Gewehre zum nächsten besetzten Mauerstück. */
  sweep: 14,
  /** Diese Waffen schießen flach und bleiben in einer feindlichen Mauer stecken. Was höher ist als `over`, ragt darüber hinaus und wird trotzdem getroffen. */
  stops: ['mg', 'gatling', 'cannon', 'tower', 'rocket', 'missile', 'railgun', 'laser', 'sniper', 'flame'] as readonly WeaponKind[],
  over: 4.2,
  /** Abstand der Schützen von der Mitte der Mauer und zur Seite. */
  stand: 1.55,
  side: 0.52,
  /** Tor: so viele Stücke breit, Aufpreis, wievielfache Festigkeit. Es öffnet sich, sobald eigene Truppen so nah sind (nur Darstellung), in so vielen Sekunden. */
  gate: { pieces: 3, cost: 120, tough: 1.8, opensAt: 6.5, seconds: 0.7,
    /** Jedes zugestellte Feld vor oder hinter dem Tor zählt bei der Platzwahl wie so viel Umweg. */
    avoid: 1.5 },
} as const;
