/** Aussehen der Leiste und aller Anzeigen im Spiel. Farben und Formen stehen in `src/themes.css`. */
export const LOOKS = {
  glas: { name: 'Glas', text: 'Ruhig und modern, runde Ecken.' },
  stahl: { name: 'Stahl', text: 'Mattes Metall mit Bernstein, kantig.' },
  nacht: { name: 'Nachtblau', text: 'Fast schwarz, feine Linien, rote Akzente.' },
} as const;
export type LookType = keyof typeof LOOKS;
export const LOOK_TYPES = Object.keys(LOOKS) as LookType[];
export const DEFAULT_LOOK: LookType = 'glas';
