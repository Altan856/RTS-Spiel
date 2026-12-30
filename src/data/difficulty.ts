export type Difficulty = 0 | 1 | 2;

export interface DifficultyDef {
  name: string;
  /** Faktor auf das Einkommen des Computergegners. */
  income: number;
  /** Sekunden bis zur ersten Angriffswelle. */
  firstWave: number;
  waveGap: number;
  waveSize: number;
  /** So viele Einheiten schickt ein Computer beim ersten Angriff höchstens. */
  firstMost: number;
  /** Plant Angriffe: Zangen, Umgehung, Rückzug, Hilfe für Verbündete. */
  tactics: boolean;
  /** Stört Sammler und Bulldozer mit schnellen Spähwagen. */
  raids: boolean;
  /** Sekunden zwischen feindlichen Luftschlägen, 0 = keine. */
  airstrikeEvery: number;
  /** Anteil an der größten Flotte aus `ai.ts`. */
  fleet: number;
  /** Baut und benutzt eine Superwaffe. */
  superweapon: boolean;
}

export const DIFFICULTIES: Record<Difficulty, DifficultyDef> = {
  0: { name: 'Leicht', income: 0.65, firstWave: 300, waveGap: 95, waveSize: 4, firstMost: 5, tactics: false, raids: false, airstrikeEvery: 0, fleet: 0.4, superweapon: false },
  1: { name: 'Normal', income: 1, firstWave: 200, waveGap: 75, waveSize: 6, firstMost: 9, tactics: true, raids: true, airstrikeEvery: 210, fleet: 0.7, superweapon: true },
  2: { name: 'Schwer', income: 1.5, firstWave: 130, waveGap: 55, waveSize: 8, firstMost: 16, tactics: true, raids: true, airstrikeEvery: 130, fleet: 1.1, superweapon: true },
};
