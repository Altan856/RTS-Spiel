import type { UnitType } from './units';

export type PowerType = 'luft' | 'drop' | 'rep';

export interface PowerDef {
  name: string;
  /** Sekunden zwischen zwei Einsätzen. */
  cooldown: number;
  /** Sekunden bis zum ersten Einsatz nach Spielbeginn. */
  firstReady: number;
}

export const POWERS: Record<PowerType, PowerDef> = {
  luft: { name: 'Luftschlag', cooldown: 120, firstReady: 80 },
  drop: { name: 'Luftlandung', cooldown: 150, firstReady: 50 },
  rep: { name: 'Feldreparatur', cooldown: 75, firstReady: 30 },
};

export const POWER_TYPES = Object.keys(POWERS) as PowerType[];

export const AIRSTRIKE = {
  /** Anflugzeit in Sekunden, bis die Jets über dem Ziel sind. */
  approach: 1.6,
  /** Sekunden nach dem Überflug, bis die Jets verschwinden. */
  departure: 3,
  jets: 3,
  bombs: 15,
  bombInterval: 0.02,
  releaseTime: -0.12,
  fallTime: 0.34,
  fallStagger: 0.03,
  damage: 130,
  radius: 4.4,
  /** Abstand der Bombenreihen quer und längs zur Flugrichtung. */
  spacingAcross: 4.5,
  spacingAlong: 3.4,
  scatter: 1.5,
};

export const AIRDROP = {
  units: ['schuetze', 'schuetze', 'rakete', 'schuetze', 'schuetze', 'rakete'] as UnitType[],
  spread: 4,
  height: 9,
  heightStep: 1.1,
  fallSpeed: 4,
};

export const FIELD_REPAIR = {
  duration: 8,
  radius: 11,
  /** Anteil der vollen Lebenspunkte pro Sekunde. */
  unitRate: 0.085,
  buildingRate: 0.03,
};
