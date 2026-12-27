/** Schiffe im Wasser: Schaumsaum am Rumpf, Bugwelle und Kielwasser. Zeiten in Sekunden, Längen in Einheiten. */
export const WAKE = {
  /** Fläche um den Rumpf im Verhältnis zu Breite und Länge. */
  skirt: { width: 1.9, length: 1.2 },
  /** Volle Bugwelle ab diesem Tempo. */
  fullAt: 6,
  /** Alle so viele Einheiten Fahrt bleibt ein Schaumfleck liegen. */
  every: 0.95,
  life: 7.5,
  /** Wie schnell die beiden Arme auseinanderlaufen, und wie breit die Flecken werden. */
  spread: 0.95,
  grow: 0.5,
  most: 640,
} as const;
