import type { BuildingType } from './buildings';

/** Verhalten des Computergegners. */
export const AI = {
  /** Reihenfolge, in der gebaut wird. Verlorenes wird nachgebaut. */
  buildPlan: [
    'kraftwerk', 'raffinerie', 'kaserne', 'fabrik', 'turm', 'kraftwerk', 'raffinerie',
    'turm', 'labor', 'kraftwerk', 'turm', 'fabrik', 'turm', 'kraftwerk',
  ] as BuildingType[],
  /** Solange die ersten Gebäude fehlen, spart die KI immer darauf. */
  alwaysSaveSteps: 4,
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
  /** Anteile in der Fabrik (Haubitze und Falke nur mit Techzentrum), Rest: Bulle. */
  howitzerShare: 0.18,
  hawkShare: 0.18,
  foxShare: 0.19,
  repairBelow: 0.6,
  repairMinMoney: 600,
  waveGrowth: 2,
  waveMax: 22,
  /** Der erste Luftschlag kommt um diesen Faktor später. */
  firstAirstrikeFactor: 1.4,
  alarmMemory: 4,
  /** Suchradius für Bauplätze in Zellen. */
  buildSearch: 15,
  towerDistance: 8,
};
