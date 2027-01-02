/** Patrouille: höchstens so viele Wegpunkte. Ein einzelner Punkt wird zum Rundgang: Grundradius, Zuschlag je Einheit und Zahl der Ecken. */
export const PATROL = {
  most: 8,
  ring: { radius: 13, perUnit: 0.35, corners: 6 },
  /** Sind so viele angekommen, geht es weiter, spätestens nach so vielen Sekunden. So lange bleiben sie an jeder Ecke stehen und sehen sich um. */
  arrived: 0.7, patience: 45, look: 2.5,
} as const;
