/** Allgemeine Spielregeln. */
export const RULES = {
  /** Truppenlimit je Seite. */
  unitCap: 50,
  startMoney: 4000,
  /** Einkommen pro Sekunde, solange das Hauptquartier steht. */
  hqIncome: 5,
  /** Baugeschwindigkeit bei Energiemangel. */
  lowPowerFactor: 0.45,
  /** Abstand zwischen Gebäuden in Zellen, damit zwei Fahrzeuge aneinander vorbeikommen. */
  buildGap: 2.5,
  /** Anteil der Lebenspunkte, mit dem ein Bau beginnt. */
  constructionStartHp: 0.1,
  /** Baustellen nehmen mehr Schaden. */
  constructionDamage: 1.3,
  /** Sichtweite einer Baustelle in Zellen. */
  constructionSight: 4,
  sellRefund: 0.5,
  /** Anteil des Preises, den eine abgebrochene Baustelle höchstens zurückgibt. */
  cancelRefund: 1,
  /** Reparatur: Kupfer pro Sekunde und Lebenspunkte je Kupfer. */
  repairCostPerSecond: 40,
  repairHpPerMoney: 3.2,
  /** Drehgeschwindigkeit eines Turmgeschützes. */
  towerTurnRate: 3.2,
  /** Wie schnell das Geschütz Schwung holt, und wie weit und schnell es ohne Ziel die Gegend absucht. */
  towerAcceleration: 9,
  towerSweep: { angle: 1.15, speed: 0.55, turnRate: 0.7 },
  /** Sekunden, bis erneut vor einem Angriff auf die Basis gewarnt wird. */
  alarmPause: 14,
};

/** Panzerung: Faktor auf Schaden durch Kanonen und Raketen, je nachdem, wo ein Fahrzeug getroffen wird. */
export const FACING = { front: 0.85, side: 1.08, rear: 1.4 };

/** Gebäude: Unter diesen Anteilen der Lebenspunkte sind sie beschädigt und schwer beschädigt. */
export const DAMAGE_STAGES = [0.66, 0.33] as const;

/** Wracks von Fahrzeugen bleiben eine Weile als Hindernis liegen. */
export const WRECKS = {
  /** Sekunden, bis ein Wrack verschwindet. */
  life: 16,
  /** Anteil der Panzer, deren Turm weggesprengt wird, und wie weit er fliegt. */
  turretFlies: 0.7,
  turretReach: [3.6, 4.6] as const,
  turretRadius: 1.2,
  /** Sekunden, bis der Turm gelandet ist. */
  turretFlight: 1,
};

/** Ausweichen und Abstand halten beim Fahren. */
export const STEERING = {
  /** Sekunden zwischen zwei Entscheidungen. */
  every: 0.14,
  /** So weit schauen Fahrzeuge voraus, dazu kommt ein Anteil je Tempo. */
  look: 3.2,
  lookInfantry: 1.8,
  /** Gewünschter seitlicher Abstand zwischen Fahrzeugen. */
  clearance: 0.45,
  /** Wartezeit, bis parkende Einheiten Platz machen sollen, und bis zurückgesetzt wird. */
  askAfter: 0.5,
  reverseAfter: 1.7,
  reverseSeconds: 0.9,
  /** So früh wird Gegenverkehr bemerkt, dann halten sich beide rechts. */
  oncomingLook: 15,
  /** Kommt ein Fahrzeug bei Gegenverkehr so viele Sekunden nicht voran, drängt es sich kurz vorbei. */
  patience: 4,
  squeezeSeconds: 3.5,
  /** Abstand zwischen Fahrzeugen in einer Aufstellung. */
  parkingRoom: 0.85,
};

/** Arbeit des Bulldozers. */
export const BUILDER = {
  /** Abstand zum Rand der Baustelle beim Arbeiten und größter Abstand, bei dem es vorangeht. */
  distance: 3,
  reach: 5.5,
  /** So lange bleibt er an einer Stelle, bevor er weiterrückt. */
  spotSeconds: 3,
  /** Alle so viele Sekunden sucht ein freier Bulldozer nach einer wartenden Baustelle. */
  lookEvery: 0.5,
};

export const HARVEST = {
  capacity: 300,
  minePerSecond: 78,
  /** So nah muss der Sammler am Kupfer stehen. */
  reach: 4.2,
  unloadPerSecond: 300,
  /** So nah an der Abladestelle beginnt das Abladen. */
  unloadReach: 2.6,
};

/** Beförderung: verdiente Punkte (Wert der Abschüsse) im Verhältnis zum eigenen Preis. */
export const RANKS = {
  thresholds: [1.6, 5],
  damage: [1, 1.25, 1.55],
  healOnPromotion: 0.3,
  /** Höchster Rang heilt sich langsam selbst, wenn er einige Sekunden nicht getroffen wurde. */
  selfHealPerSecond: 0.015,
  selfHealDelay: 4,
};
