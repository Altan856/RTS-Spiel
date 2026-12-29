
/** Flugzeuge der Generalsfähigkeiten und Bomber-Superwaffen. Sie fliegen von der eigenen Kartenecke an und lassen sich abschießen. */
export interface SortieDef {
  name: string;
  speed: number;
  height: number;
  hp: number;
  /** Seitlicher Abstand in der Formation. */
  spacing: number;
}
export type SortieType = 'jet' | 'transport' | 'bomber';
export const SORTIES: Record<SortieType, SortieDef> = {
  jet: { name: 'Kampfbomber', speed: 33, height: 14, hp: 560, spacing: 6 },
  transport: { name: 'Transportflugzeug', speed: 18, height: 15.5, hp: 1500, spacing: 13 },
  bomber: { name: 'Schwerer Bomber', speed: 16, height: 19, hp: 1500, spacing: 17 },
};
export const SORTIE_RULES = {
  /** Nach höchstens so vielen Sekunden sind sie über dem Ziel, auch auf der größten Karte. */
  arrival: { jet: 5, transport: 7.5 },
  /** Jets je Luftschlag, Soldaten je Transporter und ihr Abstand beim Absprung. */
  jets: 3,
  seats: 6,
  jumpEvery: 2.3,
  jumpHeight: 13,
  bombers: 5,
  /** Fallzeit der Bomben, siehe `drawBombs`. */
  fall: 0.75,
};
