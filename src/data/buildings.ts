import type { WeaponDef } from './weapons';

export type BuildingType = 'hq' | 'kraftwerk' | 'raffinerie' | 'kaserne' | 'fabrik' | 'turm' | 'labor' | 'waffe' | 'flugfeld' | 'luftabwehr';

export interface BuildingDef {
  name: string;
  cost: number;
  /** Kantenlänge in Kartenzellen. */
  size: number;
  hp: number;
  /** Positiv erzeugt Energie, negativ verbraucht sie. */
  power: number;
  buildTime: number;
  requires?: BuildingType;
  sight: number;
  /** Freizuhaltende Zellen vor dem Tor, damit Fahrzeuge herauskommen. */
  apron?: number;
  /** Höhe, nur für die Anzeige. */
  height: number;
  weapon?: WeaponDef;
  /** Höchstzahl je Seite. */
  limit?: number;
}

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  kraftwerk: { name: 'Kraftwerk', cost: 500, size: 3, hp: 900, power: 10, buildTime: 8, sight: 8, height: 6 },
  raffinerie: {
    name: 'Raffinerie', cost: 1400, size: 4, hp: 1500, power: -3, buildTime: 10, apron: 4,
    requires: 'kraftwerk', sight: 8, height: 6,
  },
  kaserne: {
    name: 'Kaserne', cost: 500, size: 3, hp: 1100, power: -2, buildTime: 7, apron: 2,
    requires: 'kraftwerk', sight: 8, height: 4.5,
  },
  fabrik: {
    name: 'Fabrik', cost: 1500, size: 4, hp: 1600, power: -4, buildTime: 12, apron: 4,
    requires: 'raffinerie', sight: 8, height: 6,
  },
  turm: {
    name: 'Wachturm', cost: 650, size: 2, hp: 950, power: -2, buildTime: 8,
    requires: 'kaserne', sight: 12, height: 5,
    weapon: {
      kind: 'tower', damage: 34, cooldown: 0.85, range: 17,
      muzzle: { forward: 2.85, height: 3.78, side: 0.32 },
    },
  },
  labor: {
    name: 'Techzentrum', cost: 1200, size: 3, hp: 1000, power: -4, buildTime: 12,
    requires: 'fabrik', sight: 9, height: 6,
  },
  luftabwehr: {
    name: 'Flugabwehr', cost: 700, size: 2, hp: 850, power: -2, buildTime: 8,
    requires: 'kaserne', sight: 13, height: 4.5,
    weapon: {
      kind: 'sam', damage: 82, cooldown: 1.5, range: 25,
      muzzle: { forward: 1.3, height: 3.6, side: 0.62 },
    },
  },
  flugfeld: {
    name: 'Flughafen', cost: 1200, size: 7, hp: 1700, power: -4, buildTime: 16,
    requires: 'raffinerie', sight: 11, height: 5,
  },
  waffe: {
    name: 'Waffenzentrale', cost: 3000, size: 4, hp: 2000, power: -8, buildTime: 30, limit: 1,
    requires: 'labor', sight: 9, height: 6,
  },
  hq: { name: 'Hauptquartier', cost: 2500, size: 4, hp: 3200, power: 6, buildTime: 24, apron: 3, sight: 13, height: 7 },
};

export const BUILDING_TYPES = Object.keys(BUILDINGS) as BuildingType[];
