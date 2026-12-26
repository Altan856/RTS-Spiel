import type { UnitType } from './units';

/** Fähigkeiten des Generals. Sie werden mit Generalspunkten in bis zu drei Stufen freigeschaltet. */
export type PowerType = 'luft' | 'drop' | 'rep' | 'spaeh' | 'emp';

export interface PowerDef {
  name: string;
  /** Sekunden zwischen zwei Einsätzen. */
  cooldown: number;
  /** Sekunden bis zum ersten Einsatz nach Spielbeginn. */
  firstReady: number;
  /** Nötiger Rang des Generals je Stufe. */
  ranks: readonly [number, number, number];
  /** Wirkung je Stufe in Worten. */
  levels: readonly [string, string, string];
}

export const POWERS: Record<PowerType, PowerDef> = {
  luft: {
    name: 'Luftschlag', cooldown: 120, firstReady: 80, ranks: [2, 3, 5],
    levels: ['Drei Jets werfen 9 Bomben', '15 Bomben', '24 schwere Bomben'],
  },
  drop: {
    name: 'Luftlandung', cooldown: 150, firstReady: 60, ranks: [1, 3, 4],
    levels: ['4 Soldaten springen ab', '7 Soldaten', '11 Soldaten'],
  },
  rep: {
    name: 'Feldreparatur', cooldown: 75, firstReady: 30, ranks: [1, 2, 4],
    levels: ['Repariert alles im Umkreis', 'Repariert schneller', 'Größer und noch schneller'],
  },
  spaeh: {
    name: 'Aufklärung', cooldown: 60, firstReady: 20, ranks: [1, 2, 3],
    levels: ['Deckt ein Gebiet 15 Sekunden auf', 'Größer, 25 Sekunden', 'Sehr groß, 40 Sekunden'],
  },
  emp: {
    name: 'Störimpuls', cooldown: 140, firstReady: 100, ranks: [2, 4, 5],
    levels: ['Legt Fahrzeuge und Gebäude 7 Sekunden lahm', 'Größer, 11 Sekunden', 'Sehr groß, 16 Sekunden'],
  },
};

export const POWER_TYPES = Object.keys(POWERS) as PowerType[];
export const MAX_LEVEL = 3;

/** Laufbahn des Generals: Wert der zerstörten Gegner je Rang und Punkte, die der Rang bringt. */
export const CAREER = {
  thresholds: [0, 3000, 8500, 17000, 30000],
  points: [1, 1, 2, 2, 3],
};

export const AIRSTRIKE = {
  /** Anflugzeit in Sekunden, bis die Jets über dem Ziel sind. */
  approach: 1.6,
  /** Sekunden nach dem Überflug, bis die Jets verschwinden. */
  departure: 3,
  jets: 3,
  levels: [{ bombs: 9, damage: 120 }, { bombs: 15, damage: 130 }, { bombs: 24, damage: 145 }],
  bombInterval: 0.02,
  releaseTime: -0.12,
  fallTime: 0.34,
  fallStagger: 0.03,
  radius: 4.4,
  /** Abstand der Bombenreihen quer und längs zur Flugrichtung. */
  spacingAcross: 4.5,
  spacingAlong: 3.4,
  scatter: 1.5,
};

const squad = (rifles: number, rockets: number): UnitType[] =>
  [...Array<UnitType>(rifles).fill('schuetze'), ...Array<UnitType>(rockets).fill('rakete')];

export const AIRDROP = {
  levels: [squad(3, 1), squad(5, 2), squad(7, 4)],
  spread: 4,
  height: 9,
  heightStep: 0.9,
  fallSpeed: 4,
};

/** `unitRate`, `buildingRate`: Anteil der vollen Lebenspunkte pro Sekunde. */
export const FIELD_REPAIR = {
  duration: 8,
  levels: [
    { radius: 10, unitRate: 0.06, buildingRate: 0.022 },
    { radius: 11, unitRate: 0.095, buildingRate: 0.035 },
    { radius: 15, unitRate: 0.13, buildingRate: 0.05 },
  ],
};

/** Aufklärung: Radius in Spieleinheiten und Dauer in Sekunden. */
export const SCAN = { levels: [{ radius: 18, duration: 15 }, { radius: 26, duration: 25 }, { radius: 38, duration: 40 }] };

/** Störimpuls: Infanterie und Hubschrauber sind nicht betroffen. */
export const EMP = { levels: [{ radius: 8, duration: 7 }, { radius: 11, duration: 11 }, { radius: 14, duration: 16 }] };

/** Wirkungskreis einer Fähigkeit auf dieser Stufe (1 bis 3), für die Zielanzeige. */
export function powerRadius(power: PowerType, level: number): number {
  const i = Math.max(0, level - 1);
  if (power === 'rep') return FIELD_REPAIR.levels[i]!.radius;
  if (power === 'spaeh') return SCAN.levels[i]!.radius;
  if (power === 'emp') return EMP.levels[i]!.radius;
  return power === 'luft' ? 9 : 6;
}
