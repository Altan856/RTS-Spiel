import type { BuildingType } from './buildings';
import type { UnitType } from './units';

/** Aufbau der Animationsprobe. Orte in Zellen. */
export const SHOWCASE = {
  bases: [
    [12, 86],
    [32, 86],
  ] as const,
  troops: [
    ['bulle', 4],
    ['schuetze', 9],
  ] as [UnitType, number][],
  /** Linke obere Zelle des Bauplatzes. */
  site: [11, 78] as const,
  /** Reihenfolge der gezeigten Gebäude. */
  buildings: ['kraftwerk', 'fabrik', 'hq', 'raffinerie', 'turm', 'luftabwehr', 'kaserne', 'labor'] as BuildingType[],
  /** Sekunden, die ein fertiges Gebäude steht, und Pause nach der Sprengung. */
  stands: 6,
  pause: 5,
  /** Die nächste Welle kommt, wenn höchstens so viele Gegner übrig sind. */
  nextWaveBelow: 2,
  wavePause: 7,
  camera: { x: 16, z: 84.5, distance: 50 },
  hint: 'Animationsprobe: Du steuerst die <b>blauen</b> Einheiten. <b>Pause</b> beendet sie.',
};
