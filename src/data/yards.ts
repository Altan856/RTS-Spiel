/** Hof um jedes Gebäude: Pflaster mit Rand in Teamfarbe und einem aufgemalten Zeichen, das zeigt, wozu das Gebäude da ist. Nur fürs Auge. */
import type { BuildingType } from './buildings';
import type { Look } from './construction';

/** Zeichen auf dem Vorplatz, gemalt in `src/render/yards.ts`. */
export const YARD_SIGNS = ['stern', 'blitz', 'kiste', 'helm', 'zahnrad', 'atom', 'muenze', 'rakete', 'schild', 'faden', 'welle', 'flugabwehr'] as const;
export type YardSign = (typeof YARD_SIGNS)[number];

export const YARDS: Partial<Record<BuildingType, { sign: YardSign; ahead: number }>> = {
  hq: { sign: 'stern', ahead: 3.6 }, kraftwerk: { sign: 'blitz', ahead: 2.6 }, raffinerie: { sign: 'kiste', ahead: 3.4 }, kaserne: { sign: 'helm', ahead: 3 }, fabrik: { sign: 'zahnrad', ahead: 4.2 },
  labor: { sign: 'atom', ahead: 2.8 }, handel: { sign: 'muenze', ahead: 2.8 }, waffe: { sign: 'rakete', ahead: 3 }, gefaengnis: { sign: 'schild', ahead: 2.8 }, bunker: { sign: 'schild', ahead: 2.1 }, turm: { sign: 'faden', ahead: 2.1 },
  abfang: { sign: 'schild', ahead: 2.1 }, schnellfeuer: { sign: 'faden', ahead: 2.1 }, pak: { sign: 'faden', ahead: 2.1 }, rampe: { sign: 'rakete', ahead: 3 },
  raketen: { sign: 'faden', ahead: 2.1 }, flak: { sign: 'flugabwehr', ahead: 2.1 }, luftabwehr: { sign: 'flugabwehr', ahead: 2.1 }, warnturm: { sign: 'welle', ahead: 2.1 },
};
export const YARD = {
  /** Überstand an den drei anderen Seiten und Abstand des Farbrands von der Kante. */
  margin: 0.55,
  line: 0.62,
  /** Größe des Zeichens als Anteil der Tiefe des Vorplatzes. */
  sign: 1.02,
};
/** Färbung des Pflasters je Bauweise. */
export const YARD_TONES: Partial<Record<Look, string>> = { grf: '#c79a66', arabien: '#e6c795', afrika: '#d9a878', usa: '#d8d0bd' };
export const YARD_TONE = '#cbc6b8';
