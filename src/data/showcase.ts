import type { UnitType } from './units';

/** Aufbau der Animationsprobe. Orte in Zellen. */
export const SHOWCASE = {
  bases: [
    [12, 17],
    [32, 17],
  ] as const,
  troops: [
    ['bulle', 4],
    ['schuetze', 9],
  ] as [UnitType, number][],
  plant: [11, 9] as const,
  /** Sekunden, die das fertige Kraftwerk stehen bleibt, bevor der Bau von vorn beginnt. */
  plantRest: 6,
  /** Die nächste Welle kommt, wenn höchstens so viele Gegner übrig sind. */
  nextWaveBelow: 2,
  wavePause: 7,
  camera: { x: 16, z: 15.5, distance: 50 },
  hint: 'Animationsprobe: Du steuerst die <b>blauen</b> Einheiten. <b>Pause</b> beendet sie.',
};
