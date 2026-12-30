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

/**
 * Dünung auf offenem Wasser: Laufrichtung, Wellenlänge, Höhe und Tempo jeder Welle. Zum Ufer hin läuft sie aus.
 * Grafikkarte und Schiffe rechnen mit denselben Werten, darum liegen die Rümpfe richtig in den Wellen.
 */
export const SEA = {
  waves: [
    { dir: [0.86, 0.51], length: 23, height: 0.2, speed: 4.6 },
    { dir: [0.35, 0.94], length: 14.5, height: 0.12, speed: 3.7 },
    { dir: [0.97, -0.24], length: 8.6, height: 0.066, speed: 2.9 },
    { dir: [-0.42, 0.91], length: 5.3, height: 0.034, speed: 2.3 },
  ],
  /** Wie spitz die Wellenkämme sind, 0 = runder Sinus. */
  steep: 0.72,
  /** Wassertiefe, ab der die Wellen beginnen und voll ausgebildet sind, und was am Ufer übrig bleibt. */
  shallow: 0.15, deep: 1.5, atShore: 0.12,
  /** Gitter unter der Kamera: Felder je Seite und Größe je Kameraabstand. */
  grid: 110, size: 3.6,
  /** Wie stark Schiffe der Welle folgen: Höhe, Neigung längs und quer. */
  ship: { lift: 0.95, pitch: 0.8, roll: 0.75, most: 0.13 },
} as const;
