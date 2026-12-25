/**
 * Ablauf der sichtbaren Bauphasen beim Kraftwerk. Zeiten sind Anteile der Bauzeit (0 bis 1),
 * Lagen in Einheiten ab der Gebäudemitte. Modell-Skript und Spiel benutzen dieselben Werte.
 */
export interface CraneLift {
  /** Zu diesem Zeitpunkt sitzt das Teil an seinem Platz. */
  lands: number;
  x: number;
  y: number;
  z: number;
  /** Stapel, von dem der Kran das Teil holt. */
  fromX: number;
  fromZ: number;
}

export const PLANT = {
  towerX: 1.35,
  towerZ: -0.95,
  /** Höhen, an denen die Ringe der Kühltürme beginnen, zuletzt die Oberkante. */
  rings: [0.25, 1.75, 3.2, 4.55],
};

export const CRANE = {
  x: 0,
  z: -2.62,
  /** Höhe des Auslegers. */
  height: 7.6,
  /** Der Mast wächst in diesem Zeitraum und wird am Ende wieder abgebaut. */
  rises: [0.0, 0.1] as const,
  leaves: [0.9, 0.99] as const,
  /** Höhe des Hakens beim Schwenken. */
  carryHeight: 6.1,
  /** Abstand zwischen Haken und Unterkante eines hängenden Teils. */
  sling: 1.9,
};

const PILE = { x: 2.3, z: -2.5 };

/** Der Kran setzt die oberen Turmringe. Die unteren wachsen im Gerüst. */
export const LIFTS: CraneLift[] = [
  { lands: 0.48, x: -PLANT.towerX, y: PLANT.rings[2]!, z: PLANT.towerZ, fromX: -PILE.x, fromZ: PILE.z },
  { lands: 0.8, x: PLANT.towerX, y: PLANT.rings[2]!, z: PLANT.towerZ, fromX: PILE.x, fromZ: PILE.z },
];
