/** Transportflugplatz: große Transportflugzeuge, die Truppen über die Heckrampe laden und in Formation absetzen. Lagen in Einheiten ab der Mitte des Platzes. */
export const AIRLIFT = {
  /** Stellplätze links und rechts der Bahn in der Mitte. Die Nase zeigt zur Bahn, die Rampe nach außen zur Ladezone. */
  slots: [[-10.2, -6.3], [10.2, -6.3], [-10.2, 6.3], [10.2, 6.3]] as const,
  /** Plätze je Flugzeug, ein Fahrzeug braucht so viele wie `vehicles` Soldaten. */
  room: 20,
  vehicles: 5,
  /** Sekunden bis zum ersten Flugzeug und bis zu jedem weiteren. So weit vor der Kartenkante tauchen sie auf. */
  first: 2,
  every: 14,
  outside: 45,
  /** Warteschlange vor der Rampe: Beginn ab der Platzkante, Abstand der Reihen, der beiden Spalten und hinter Fahrzeugen. */
  queue: { from: 1.7, row: 1.45, file: 0.8, car: 1.1, near: 2.3, nearCar: 2.8, /** Unter so vielen Vordersten wird ausgesucht, wer schon an der Rampe steht. */ pick: 5, /** So lange darf der Erste die Schlange aufhalten. */ patience: 2.2 },
  /** Sekunden zwischen zwei Soldatenpaaren und nach einem Fahrzeug, Tempo auf der Rampe. */
  admit: { foot: 0.38, car: 1.5, pace: 1.05, carPace: 0.62 },
  /** Flugzeug: Höhe des Laderaumbodens, Scharnier und Fuß der Rampe, Ende des Wegs im Laderaum, alles ab der Mitte nach vorn. */
  plane: { deck: 0.66, hinge: -3.0, foot: -5.65, inside: 0.8 },
  /** Heckklappe: Sekunden zum Öffnen, Winkel zu und offen. */
  door: { seconds: 1.5, closed: 0.69, open: -0.225 },
  /** Startpunkt und Aufsetzpunkt auf der Bahn, Beginn des Anflugs. */
  start: 11.6,
  touchdown: 13.4,
  approach: 72,
  /** Halbmesser der Warteschleife, wenn die Bahn besetzt ist. */
  hold: 21,
  taxi: { speed: 9, turn: 2.1, back: 4.6, corner: 3.2 },
  thrust: 10.5,
  brake: 9,
  climb: 4.6,
  altitude: 15.5,
  /** Mindestabstand in der Luft. */
  apart: 14,
  /** So viel höher fliegt die nächste Maschine. */
  stacked: 1.7,
  /** Erst wenn alle in der Luft sind, geht es los. Bis dahin kreisen sie in diesem Bogen, höchstens so lange. */
  gather: { ahead: 46, radius: 20, longest: 50 },
  /** Formation: Abstand der Flugzeuge zur Seite und nach hinten je Einheit Abstand. Anlauf auf den Absprungort. */
  formation: { side: 14, back: 0.42, runIn: 72, align: 40 },
  /** Absprung: Weg zwischen zwei Paaren und nach einem Fahrzeug, Abstand zur Seite, Höhe, ab wann die Klappe aufgeht. */
  drop: { pair: 2.9, car: 7, aside: 1.4, height: 13, doorAt: -48, leave: 30, /** So weit suchen Gelandete nach Gegnern, die sie von selbst angreifen. */ raid: 48 },
  /** Kreis, in dem der Knopf „Einsteigen“ am Flugplatz freie Truppen herbeiruft. */
  callFrom: 70,
};
