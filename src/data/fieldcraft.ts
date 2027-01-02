/** Eingraben und Nebelgranaten. */
import type { WeaponKind } from './weapons';

/**
 * Schützengraben: So lange wird gegraben, und so lange dauert das Herausklettern. `front`: halber Winkel, den die Sandsäcke decken.
 * `cover`: Anteil des Schadens, der von vorn noch ankommt, was fehlt, trifft voll. `flank`: von der Seite und von hinten. `above`: Splitter von oben, egal woher.
 * `sight`: Ein Gegner in dieser Entfernung bestimmt, wohin der Graben zeigt, sonst zeigt er von der eigenen Basis weg.
 */
export const TRENCH = {
  seconds: 3.5, leave: 0.9, front: 1.25, flank: 0.8, above: 0.55, sight: 60,
  cover: { mg: 0.4, gatling: 0.4, sniper: 0.65, cannon: 0.5, rocket: 0.5, missile: 0.5, railgun: 0.55, laser: 0.6, tower: 0.45 } as Partial<Record<WeaponKind, number>>,
  /** Darstellung: so tief steht der Soldat, so lange bleiben leere Gräben sichtbar. */
  deep: 0.42, fade: 9,
} as const;

/**
 * Nebelwand aus Wurfbechern. Durch die Wolke kann niemand zielen, der weiter als `see` weg ist, auch nicht von innen nach außen. `deceive`: Anteil der Lenkraketen im Anflug, die ihr Ziel verlieren.
 * `ahead`: so weit vor dem Panzer. `share`: Steht schon eine frische Wolke so nah (Anteil des Radius), sparen sich die Nachbarn ihre Ladung.
 */
export const SMOKE = {
  weapons: ['cannon', 'railgun', 'laser', 'flame'] as readonly WeaponKind[],
  reload: 35, radius: 6.5, seconds: 10, grow: 0.9, ahead: 3.2, see: 6.5, deceive: 0.7, share: 0.8,
} as const;

/** Der Computer ab dieser Stelle in `LEVELS`: Wachen nahe der Basis graben sich ein, aber mit Abstand `clear` zu Gebäuden und Toren. Angeschlagene Panzer nebeln sich ein. */
export const AI_FIELDCRAFT = { from: 2, near: 46, clear: 3, every: 2, below: 0.45, hit: 1.5 } as const;
