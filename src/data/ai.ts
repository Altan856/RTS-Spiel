import type { BuildingType } from './buildings';
import type { GeneralType } from './generals';
import type { PowerType } from './powers';
import type { UnitType } from './units';

/** Verhalten des Computergegners. */
export const AI = {
  /** Reihenfolge, in der gebaut wird. Verlorenes wird nachgebaut. */
  buildPlan: [
    'kraftwerk', 'raffinerie', 'kaserne', 'fabrik', 'turm', 'kraftwerk', 'raffinerie',
    'turm', 'labor', 'kraftwerk', 'waffe', 'kraftwerk', 'turm', 'fabrik', 'turm', 'kraftwerk',
  ] as BuildingType[],
  /** Solange die ersten Gebäude fehlen, spart die KI immer darauf. */
  alwaysSaveSteps: 4,
  /** Ab so vielen Kampfeinheiten wird auf die Waffenzentrale gespart. */
  superweaponArmy: 9,
  saveReserve: 500,
  saveToggleChance: 0.12,
  harvestersPerRefinery: 2,
  /** So viele Bulldozer hält sie, sobald eine Fabrik steht. Vorher einen. */
  buildersWithFactory: 2,
  /** Infanterie: höchstens Grundzahl plus Faktor je Fahrzeug. Ohne Fabrik gilt eine feste Grenze. */
  infantryBase: 5,
  infantryPerVehicle: 1.3,
  infantryWithoutFactory: 6,
  rifleShare: 0.6,
  /** Gewichte in der Fabrik. Was noch nicht gebaut werden kann, fällt heraus. */
  vehicles: {
    keiner: { bulle: 45, fuchs: 19, haubitze: 18, falke: 18 },
    panzer: { bulle: 48, koloss: 24, fuchs: 14, haubitze: 14 },
    luft: { falke: 34, adler: 22, bulle: 22, fuchs: 14, haubitze: 8 },
    artillerie: { bulle: 34, haubitze: 24, hagel: 20, fuchs: 14, falke: 8 },
  } as Record<GeneralType | 'keiner', Partial<Record<UnitType, number>>>,
  /** Reihenfolge, in der Generalspunkte ausgegeben werden. */
  powerPlan: ['rep', 'luft', 'luft', 'emp', 'rep', 'drop', 'emp', 'luft', 'emp', 'drop', 'rep', 'drop'] as PowerType[],
  /** Feldreparatur ab so vielen angeschlagenen Einheiten, Störimpuls ab so vielen Gegnern im Kreis. */
  repairFrom: 4,
  empFrom: 3,
  repairBelow: 0.6,
  repairMinMoney: 600,
  /** Lohnende Ziele: So viele Einheiten Umweg nimmt eine Welle dafür in Kauf. Negativ = meiden. */
  targetValue: { raffinerie: 26, fabrik: 22, kaserne: 14, kraftwerk: 12, labor: 12, hq: 4, turm: -18, waffe: 45 } as Record<BuildingType, number>,
  /** Eine Welle zieht sich zurück, wenn sie im Umkreis so deutlich unterlegen ist. */
  retreatRadius: 22,
  retreatBelow: 0.45,
  /** Zurückgezogene Einheiten bleiben so lange bei der Basis. */
  regroupSeconds: 25,
  /** Störtrupp aus Spähwagen gegen Sammler und Bulldozer. */
  raidSize: 2,
  raidEvery: 95,
  waveGrowth: 2,
  waveMax: 22,
  /** Der erste Luftschlag kommt um diesen Faktor später. */
  firstAirstrikeFactor: 1.4,
  alarmMemory: 4,
  /** Suchradius für Bauplätze in Zellen. */
  buildSearch: 15,
  towerDistance: 8,
};
