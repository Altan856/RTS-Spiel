/** Flugabwehr wie im Film: Neben den echten Lenkraketen steigen weitere auf, die am Flugzeug vorbeiziehen und in der Luft zerplatzen. Reiner Effekt, Schaden macht nur der echte Schuss. */
import type { WeaponKind } from './weapons';

export const FLAK = {
  /** So viele Fehlschüsse begleiten jede echte Rakete, je Waffe und Grafikstufe. */
  strays: { sam: 4, missile: 1, rocket: 1 } as Partial<Record<WeaponKind, number>>,
  share: { niedrig: 0.67, mittel: 0.85, hoch: 1 },
  most: 36,
  /** Sekunden zwischen zwei Starts. */
  delay: [0.09, 0.26],
  /** Abstand zum Flugzeug, in dem sie zerplatzen: nie so nah, dass es wie ein Treffer aussieht. */
  miss: [3.6, 8.5],
  /** Tempo beim Start und im Flug, Beschleunigung, und wie eng sie Kurven fliegen (Bogenmaß je Sekunde). */
  speed: [17, 47],
  push: 46,
  turn: 3.4,
  /** Länger fliegt keine. */
  longest: 4.5,
  /** Schnellfeuer gegen Flugzeuge: Anteil der Schüsse mit Sprengwolke, Streuung der Leuchtspur und wie weit sie am Ziel vorbeiziehen. */
  /** Leuchtspurgarben als fliegende Funken: je Schuss so viele, Tempo, Streuung im Winkel und Lebensdauer. */
  stream: { count: 2, speed: 62, spread: 0.035, life: 0.95, most: 320 },
  /** Flak: zusätzliche Sprengwolken je Granate und in welchem Umkreis. */
  sky: { around: 2, reach: 10 },
  burst: { share: 0.55, spread: 4.5, from: 1.8, past: 1.3 },
} as const;
