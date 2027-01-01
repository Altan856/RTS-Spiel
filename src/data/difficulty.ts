/** Die Nummern bleiben wegen alter Spielstände, wie sie sind: „Normal“ (3) und „Erfahren“ (4) kamen später dazu. Reihenfolge in `LEVELS`. */
export type Difficulty = 0 | 1 | 2 | 3 | 4;
export const LEVELS: readonly Difficulty[] = [0, 3, 4, 1, 2];

export interface DifficultyDef {
  name: string;
  /** Faktor auf das Einkommen des Computergegners. */
  income: number;
  /** Sekunden bis zur ersten Angriffswelle. */
  firstWave: number;
  waveGap: number;
  waveSize: number;
  /** So viele Truppen hat eine Armee, mit der er immer wieder angreift, 0 = keine. */
  army: number;
  /** So viele Einheiten schickt ein Computer beim ersten Angriff höchstens. */
  firstMost: number;
  /** Plant Angriffe: Zangen, Umgehung, Rückzug, Hilfe für Verbündete. */
  tactics: boolean;
  /** Stört Sammler und Bulldozer mit schnellen Spähwagen. */
  raids: boolean;
  /** Sekunden zwischen feindlichen Luftschlägen, 0 = keine. */
  airstrikeEvery: number;
  /** Verbündete Computer greifen bis zu dieser Sekunde nur abwechselnd an, mit so viel Abstand. Danach auch gemeinsam. */
  turnsUntil: number;
  turnGap: number;
  /** Faktor auf das Einkommen, wenn der Computer mit mehr Generälen antritt als du. */
  crowd: number;
  /** Anteil an der größten Flotte aus `ai.ts`. */
  fleet: number;
  /** Baut und benutzt eine Superwaffe. */
  superweapon: boolean;
  /**
   * Nur eine Front zur selben Zeit: Solange ein Angriff läuft, beginnt kein zweiter, weder zu Lande noch zu Wasser oder aus der Luft.
   * Jets helfen nur dort, wo gerade gekämpft wird. `longest`: So lange gilt ein Angriff höchstens als laufend, `pause`: Ruhe danach, `fleet`: Frühestens dann läuft die Flotte aus.
   */
  oneFront?: { pause: number; longest: number; fleet: number };
}

export const DIFFICULTIES: Record<Difficulty, DifficultyDef> = {
  0: { name: 'Leicht', income: 0.65, firstWave: 300, waveGap: 95, waveSize: 4, firstMost: 5, army: 0, tactics: false, raids: false, airstrikeEvery: 0, turnsUntil: Infinity, turnGap: 110, crowd: 0.7, fleet: 0.4, superweapon: false },
  3: { name: 'Normal', income: 1, firstWave: 260, waveGap: 95, waveSize: 6, firstMost: 8, army: 16, tactics: true, raids: true, airstrikeEvery: 240, turnsUntil: Infinity, turnGap: 110, crowd: 0.75, fleet: 0.7, superweapon: true, oneFront: { pause: 70, longest: 170, fleet: 480 } },
  4: { name: 'Erfahren', income: 1, firstWave: 245, waveGap: 88, waveSize: 6, firstMost: 9, army: 20, tactics: true, raids: true, airstrikeEvery: 225, turnsUntil: Infinity, turnGap: 95, crowd: 0.76, fleet: 0.7, superweapon: true, oneFront: { pause: 32, longest: 200, fleet: 400 } },
  1: { name: 'Hart', income: 1, firstWave: 230, waveGap: 82, waveSize: 6, firstMost: 9, army: 24, tactics: true, raids: true, airstrikeEvery: 210, turnsUntil: 780, turnGap: 80, crowd: 0.78, fleet: 0.7, superweapon: true },
  2: { name: 'Sehr schwer', income: 1.5, firstWave: 130, waveGap: 55, waveSize: 8, firstMost: 16, army: 30, tactics: true, raids: true, airstrikeEvery: 130, turnsUntil: 0, turnGap: 0, crowd: 1, fleet: 1.1, superweapon: true },
};
