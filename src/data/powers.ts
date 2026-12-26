import type { CountryType } from './countries';
import type { GeneralType } from './generals';
import type { HazardKind, ShotKind } from './superweapons';
import type { UnitType } from './units';

/** Fähigkeiten des Generals. Sie werden mit Generalspunkten in bis zu drei Stufen freigeschaltet. */
export type PowerType = 'luft' | 'drop' | 'rep' | 'spaeh' | 'emp' | 'sperrfeuer' | 'napalm' | 'gift' | 'drohnen' | 'orbital' | 'schild' | 'sturm' | 'reserve' | 'nachschub' | 'atomrakete';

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
  sperrfeuer: {
    name: 'Sperrfeuer', cooldown: 110, firstReady: 70, ranks: [1, 3, 5],
    levels: ['14 Granaten auf ein Gebiet', '24 Granaten', '38 schwere Granaten'],
  },
  napalm: {
    name: 'Napalm', cooldown: 130, firstReady: 90, ranks: [2, 3, 5],
    levels: ['Jets legen einen Feuerstreifen', 'Breiter, brennt länger', 'Riesige Feuerwand'],
  },
  gift: {
    name: 'Giftraketen', cooldown: 130, firstReady: 90, ranks: [2, 3, 5],
    levels: ['Zwei Raketen mit Giftwolke', 'Vier Raketen', 'Sechs Raketen'],
  },
  drohnen: {
    name: 'Drohnenangriff', cooldown: 110, firstReady: 70, ranks: [1, 3, 5],
    levels: ['8 Drohnen suchen sich Ziele', '14 Drohnen', '22 Drohnen'],
  },
  orbital: {
    name: 'Orbitalstrahl', cooldown: 140, firstReady: 100, ranks: [2, 4, 5],
    levels: ['6 Strahlen aus dem All auf die stärksten Ziele', '10 Strahlen', '16 Strahlen'],
  },
  schild: {
    name: 'Schutzschirm', cooldown: 100, firstReady: 50, ranks: [1, 3, 4],
    levels: ['Truppen halten 12 Sekunden doppelt so viel aus', 'Größer, 16 Sekunden', 'Sehr groß, 22 Sekunden'],
  },
  sturm: {
    name: 'Sturmbefehl', cooldown: 90, firstReady: 40, ranks: [1, 2, 4],
    levels: ['Truppen schießen 15 Sekunden viel schneller', 'Größer, 20 Sekunden', 'Sehr groß, 28 Sekunden'],
  },
  reserve: {
    name: 'Panzerreserve', cooldown: 190, firstReady: 120, ranks: [2, 3, 5],
    levels: ['Zwei Panzer kommen aus der Heimat', 'Drei Panzer', 'Fünf Panzer'],
  },
  nachschub: {
    name: 'Nachschub', cooldown: 150, firstReady: 60, ranks: [1, 2, 4],
    levels: ['Sofort 900 Vorräte', '1.600 Vorräte', '2.800 Vorräte'],
  },
  atomrakete: {
    name: 'Atomrakete', cooldown: 300, firstReady: 200, ranks: [4, 5, 5],
    levels: ['Kleine Atomrakete, das Gebiet bleibt verstrahlt', 'Größerer Sprengkopf', 'Schwerer Sprengkopf'],
  },
};

/** Zwei Fähigkeiten bringt die Waffengattung des Generals mit, zwei sein Land. Die Atomrakete ist bei allen die letzte. */
const BY_GENERAL: Record<GeneralType, readonly PowerType[]> = { panzer: ['rep', 'reserve'], luft: ['luft', 'drop'], artillerie: ['sperrfeuer', 'emp'] };
const BY_COUNTRY: Record<CountryType, readonly PowerType[]> = {
  usa: ['spaeh', 'orbital'], china: ['nachschub', 'drohnen'], grf: ['sturm', 'gift'], syndikat: ['spaeh', 'gift'], tuerkei: ['sturm', 'drohnen'], russland: ['sturm', 'napalm'], europa: ['schild', 'orbital'],
  arabien: ['nachschub', 'napalm'], indien: ['schild', 'sturm'], pakistan: ['schild', 'drohnen'], japan: ['schild', 'spaeh'], afrika: ['nachschub', 'sturm'], suedamerika: ['nachschub', 'spaeh'],
};
/** Fähigkeiten eines Generals in diesem Land, in der Reihenfolge der Karten. */
export const powersOf = (general: GeneralType | null, country: CountryType): PowerType[] => [...BY_GENERAL[general ?? 'panzer'], ...BY_COUNTRY[country], 'atomrakete'];

/** Fähigkeiten, die aus einer Reihe von Einschlägen bestehen. `prey`: jeder sucht sich ein Ziel im Gebiet. `delay`: Vorwarnung, `seconds`: Dauer. */
export interface Barrage {
  shot: ShotKind;
  shots: readonly [number, number, number];
  damage: number;
  splash: number;
  radius: readonly [number, number, number];
  delay: number;
  seconds: number;
  prey?: boolean;
  hazard?: { kind: HazardKind; radius: number; seconds: number };
}
export const BARRAGES: Partial<Record<PowerType, Barrage>> = {
  sperrfeuer: { shot: 'rakete', shots: [14, 24, 38], damage: 115, splash: 4.4, radius: [10, 12, 15], delay: 2, seconds: 5 },
  gift: { shot: 'gift', shots: [2, 4, 6], damage: 260, splash: 7, radius: [6, 9, 12], delay: 2.4, seconds: 3, hazard: { kind: 'gift', radius: 7, seconds: 22 } },
  drohnen: { shot: 'drohne', shots: [8, 14, 22], damage: 130, splash: 3, radius: [13, 16, 20], delay: 1.8, seconds: 4, prey: true },
  orbital: { shot: 'orbital', shots: [6, 10, 16], damage: 260, splash: 3.4, radius: [12, 15, 18], delay: 1.4, seconds: 4.5, prey: true },
  atomrakete: { shot: 'taktik', shots: [1, 1, 1], damage: 1500, splash: 17, radius: [17, 17, 17], delay: 5, seconds: 0, hazard: { kind: 'strahlung', radius: 14, seconds: 30 } },
};
/** Atomrakete je Stufe: Faktor auf Schaden und Radius. */
export const WARHEAD = [1, 1.2, 1.45] as const;
/** Napalm aus Jets: Bomben je Stufe, Feuerfläche und Brenndauer. */
export const NAPALM = { damage: 70, radius: 5, levels: [{ bombs: 9, burn: 9 }, { bombs: 15, burn: 13 }, { bombs: 24, burn: 17 }], fire: 5.5 };
/** Schutzschirm und Sturmbefehl: Faktor auf den Schaden und auf die Feuerrate, Umkreis und Dauer je Stufe. */
export const AURAS = {
  schild: { armour: 0.5, haste: 1, levels: [{ radius: 13, seconds: 12 }, { radius: 16, seconds: 16 }, { radius: 20, seconds: 22 }] },
  sturm: { armour: 0.92, haste: 1.55, levels: [{ radius: 13, seconds: 15 }, { radius: 16, seconds: 20 }, { radius: 20, seconds: 28 }] },
} as const;
export const RESERVE: readonly UnitType[][] = [['bulle', 'bulle'], ['bulle', 'bulle', 'bulle'], ['bulle', 'bulle', 'bulle', 'stachel', 'bulle']];
export const SUPPLIES = [900, 1600, 2800] as const;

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
  const barrage = BARRAGES[power];
  if (power === 'atomrakete') return barrage!.splash * WARHEAD[i]!;
  if (barrage) return barrage.radius[i]!;
  if (power === 'schild' || power === 'sturm') return AURAS[power].levels[i]!.radius;
  return power === 'luft' || power === 'napalm' ? 9 : 6;
}
