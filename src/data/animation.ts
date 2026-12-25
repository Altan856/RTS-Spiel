/** Werte für Bewegung und Effekte. Sie ändern nur das Aussehen, nie den Spielverlauf. */
export const TANK_MOTION = {
  /** Federung: Steifigkeit und Dämpfung für Nicken und Wanken. */
  stiffness: 62,
  damping: 7.5,
  /** Nicken je Beschleunigung, Wanken je Kurvenkraft (Bogenmaß). */
  pitchPerAccel: 0.011,
  rollPerTurn: 0.011,
  maxTilt: 0.16,
  /** Stoß auf die Wanne beim Schuss. */
  shotKick: 1.15,
  /** Rohrrücklauf: Weg und Dauer in Sekunden für zurück und wieder vor. */
  recoil: 0.52,
  recoilBack: 0.05,
  recoilReturn: 0.55,
  /** Abstand der Ketten von der Mitte, für das Drehen auf der Stelle. */
  trackHalfWidth: 1.27,
  /** Abstand der Messpunkte für die Geländeneigung. */
  groundLength: 1.7,
  groundWidth: 1.2,
  /** Alle so viele Einheiten Weg entsteht eine Kettenspur. */
  markSpacing: 0.7,
};

/** Alle Bewegungen von Soldaten. */
export const SOLDIER_MOTION = {
  /** Überblendung zwischen zwei Bewegungen in Sekunden. */
  blend: 0.18,
  /** So lange nach dem letzten Schuss bleibt die Waffe im Anschlag. */
  aimHold: 1.4,
  /** Ab dieser Geschwindigkeit wird gelaufen. */
  runFrom: 0.6,
  /** Weiteste Drehung des Oberkörpers gegenüber den Beinen. */
  maxTwist: 1.5,
  /** Sekunden, die ein Gefallener liegen bleibt, und seine Sinkgeschwindigkeit danach. */
  lieFor: 9,
  sinkSpeed: 0.25,
};

export const TANK_WRECK = {
  /** Sekunden, bis das Wrack verschwindet. In den letzten versinkt es. */
  life: 16,
  sinkSpeed: 0.8,
  /** So lange brennt und raucht es. */
  fireFor: 8,
  smokeFor: 13,
  /** Anteil der Panzer, deren Turm weggesprengt wird. */
  turretFlies: 0.7,
  gravity: 20,
};
