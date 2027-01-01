import type { Difficulty } from './difficulty';
import type { BuildingType } from './buildings';
import type { UnitType } from './units';

/** Feldschlacht: Beide Seiten beginnen mit einer fertigen Armee, gebaut wird nichts. Auf Inselkarten treten Flotten an. */
export const BATTLE = {
  /** Kämpfer je Seite, Schiffe je Seite und Jets am Flughafen. */
  sizes: {
    klein: { name: 'Klein', troops: 25, ships: 7, jets: 2 },
    mittel: { name: 'Mittel', troops: 45, ships: 11, jets: 4 },
    gross: { name: 'Groß', troops: 70, ships: 16, jets: 6 },
  },
  /** Stärke des Gegners im Verhältnis zu deiner. */
  foe: { 0: 0.7, 3: 0.9, 4: 1, 1: 1.1, 2: 1.25 } as Record<Difficulty, number>,
  /** Zusammensetzung an Land, Anteile. `own`: Einheiten, die nur dieses Land oder dieser General hat. */
  mix: { bulle: 20, koloss: 7, fuchs: 8, stachel: 4, schirm: 3, haubitze: 6, hagel: 4, schuetze: 28, rakete: 13, scharfschuetze: 3, sanitaeter: 2, falke: 4 } as Partial<Record<UnitType, number>>,
  own: 8,
  /** Reihenfolge der Schiffe. Die kleine Flotte nimmt die ersten. */
  ships: ['traeger', 'schlachtschiff', 'kreuzer', 'zerstoerer', 'zerstoerer', 'patrouille', 'kreuzer', 'zerstoerer', 'patrouille', 'schlachtschiff', 'zerstoerer', 'kreuzer', 'patrouille', 'zerstoerer', 'kreuzer', 'patrouille', 'zerstoerer', 'kreuzer', 'patrouille', 'zerstoerer'] as UnitType[],
  jets: ['sperber', 'habicht'] as UnitType[],
  base: ['kraftwerk', 'kraftwerk', 'flugfeld', 'luftabwehr'] as BuildingType[],
  /** So weit vor dem Hauptquartier steht die Armee (Meter). Die Flotte liegt mindestens so weit draußen und mindestens so weit auf dem Weg zum Gegner. Abstand der Schiffe. */
  ahead: 44,
  landShare: 0.21,
  seaAhead: 70,
  seaShare: 0.27,
  shipGap: 24,
  /** Reihen von vorn nach hinten: Abstand nach vorn, Lücke zur Seite, höchstens so viele nebeneinander. */
  rows: { heavy: { z: 12, gap: 6, most: 9 }, foot: { z: 2, gap: 2.4, most: 16 }, light: { z: -8, gap: 6, most: 9 }, guns: { z: -18, gap: 7, most: 8 } },
  rowDepth: { heavy: 8, foot: 2.4, light: 8, guns: 9 },
  /** So viele Sekunden hast du, bevor der Gegner losmarschiert. */
  calm: 30,
  /** Eine Armee ist geschlagen, wenn nur noch dieser Anteil ihres Wertes steht. */
  broken: 0.1,
  /** Einmal kommt Verstärkung vom Hauptquartier: wenn nur noch der Anteil `at` steht, so viele Truppen im Verhältnis zum Beginn. */
  reserve: { at: 0.5, share: 0.3 },
} as const;
export type BattleSize = keyof typeof BATTLE.sizes;
export const BATTLE_SIZES = Object.keys(BATTLE.sizes) as BattleSize[];
