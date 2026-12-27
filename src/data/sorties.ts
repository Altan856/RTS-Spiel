import type { UnitType } from './units';

/** Flugzeuge der Generalsfähigkeiten und Bomber-Superwaffen. Sie fliegen von der eigenen Kartenecke an und lassen sich abschießen. */
export interface SortieDef {
  name: string;
  speed: number;
  height: number;
  hp: number;
  /** Seitlicher Abstand in der Formation. */
  spacing: number;
}
export type SortieType = 'jet' | 'transport' | 'staffel' | 'bomber';
export const SORTIES: Record<SortieType, SortieDef> = {
  jet: { name: 'Kampfbomber', speed: 33, height: 14, hp: 560, spacing: 6 },
  transport: { name: 'Transportflugzeug', speed: 18, height: 15.5, hp: 1500, spacing: 13 },
  staffel: { name: 'Luftlandeflugzeug', speed: 27, height: 16.5, hp: 1150, spacing: 11 },
  bomber: { name: 'Schwerer Bomber', speed: 16, height: 19, hp: 1500, spacing: 7 },
};
/** Luftlandestaffel: gekauft statt erforscht. Vier schnelle Flugzeuge in Formation, aus jedem springt ein Trupp mit Fallschirmen. */
export const AIRBORNE = {
  name: 'Luftlandestaffel', text: 'Vier schnelle Transportflugzeuge in Formation. Zwanzig Soldaten, zwei Panzer und zwei Spähwagen kommen an Fallschirmen über dem Ziel herunter. Wird ein Flugzeug vorher abgeschossen, sind seine Leute verloren.',
  cost: 3900, cooldown: 110, requires: ['flugfeld', 'kaserne'] as const, planes: 4,
  /** Trupp je Flugzeug, Abstand beim Absprung längs und quer. */
  stick: ['schuetze', 'rakete', 'schuetze', 'schuetze', 'rakete'] as readonly UnitType[],
  jumpEvery: 2.6, aside: 1.6,
  /** Je Flugzeug ein Fahrzeug an drei großen Schirmen, es rollt so weit hinter dem letzten Soldaten aus der Heckklappe. */
  vehicles: ['fuchs', 'bulle', 'bulle', 'fuchs'] as readonly UnitType[],
  vehicleAfter: 5.5,
  /** Der Computer ruft sie beim Sturm, wenn er so viel mehr Geld hat, mit dieser Chance. */
  ai: { spare: 900, chance: 0.5 },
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
