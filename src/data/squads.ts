/** Fertige Trupps aus der Kaserne: ein Auftrag, eine Gruppe, geführt von einem Commander. */
import type { BuildingType } from './buildings';
import type { UnitType } from './units';

export interface SquadDef {
  name: string;
  text: string;
  /** In dieser Reihenfolge ausgebildet. */
  units: UnitType[];
  /** Zusätzlich zur Kaserne nötig. */
  requires?: BuildingType;
}

export const SQUADS = {
  sturm: {
    name: 'Sturmtrupp', text: 'Gemischter Trupp für jeden Zweck. Bleibt in Formation zusammen, ein Tipp wählt alle.',
    units: ['offizier', 'schuetze', 'schuetze', 'schuetze', 'schuetze', 'schuetze', 'schuetze', 'schuetze', 'schuetze', 'rakete', 'rakete', 'rakete', 'sanitaeter'],
  },
  panzerjagd: {
    name: 'Panzerjäger', text: 'Trupp gegen Fahrzeuge und Flugzeuge.',
    units: ['offizier', 'schuetze', 'schuetze', 'schuetze', 'schuetze', 'rakete', 'rakete', 'rakete', 'rakete', 'rakete', 'rakete', 'sanitaeter'],
  },
  spezial: {
    name: 'Spezialtrupp', text: 'Scharfschützen und Mörser, von Schützen gedeckt. Wirkt auf weite Entfernung.', requires: 'labor',
    units: ['offizier', 'schuetze', 'schuetze', 'schuetze', 'schuetze', 'scharfschuetze', 'scharfschuetze', 'scharfschuetze', 'moerser', 'moerser', 'sanitaeter'],
  },
} satisfies Record<string, SquadDef>;

export type SquadType = keyof typeof SQUADS;
export const SQUAD_TYPES = Object.keys(SQUADS) as SquadType[];
/** Ein Trupp ist zusammen schneller ausgebildet und billiger als jeder Soldat einzeln. */
export const SQUAD_BUILD_TIME = 0.4;
export const SQUAD_PRICE = 0.75;

/** Wer den Trupp auf seiner Karte und in der Warteschlange vertritt. */
export const SQUAD_FACE: Record<SquadType, UnitType> = { sturm: 'offizier', panzerjagd: 'rakete', spezial: 'scharfschuetze' };
