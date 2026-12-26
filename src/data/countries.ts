/**
 * Länder: jedes hat eigenes Aussehen, eine eigene Bauweise, drei Generäle und eine Besonderheit.
 * Neue Länder kommen hier als Eintrag dazu, mit Modellen unter `src/assets/models/<look>-*`.
 */
import type { Look } from './construction';
import type { GeneralType } from './generals';
import type { UnitType } from './units';

export type CountryType = 'syndikat' | 'usa' | 'china';

export interface CountryDef {
  name: string;
  look: Look;
  /** Besonderheit in einem Satz. */
  perk: string;
  generals: Record<GeneralType, string>;
  /** Einheit, die nur dieses Land hat. */
  special?: UnitType;
  /** Faktoren auf alle Einheiten. */
  sight: number;
  cost: number;
  /** Faktor auf die Bauzeit der Einheiten. */
  pace: number;
  /** Zusätzliche Täuschkörper je Flugzeug. */
  flares: number;
}

export const COUNTRIES: Record<CountryType, CountryDef> = {
  usa: {
    name: 'USA', look: 'usa', perk: 'Sieht weiter, mehr Täuschkörper, Kampfdrohne. Einheiten kosten etwas mehr.',
    generals: { panzer: 'General Reed', luft: 'General Hayes', artillerie: 'General Mason' },
    special: 'drohne', sight: 1.2, cost: 1.04, pace: 1, flares: 1,
  },
  china: {
    name: 'China', look: 'china', perk: 'Baut Einheiten schneller und billiger, dazu die Feuerwalze. Sieht etwas weniger weit.',
    generals: { panzer: 'General Wei', luft: 'General Lin', artillerie: 'General Zhao' },
    special: 'walze', sight: 0.92, cost: 0.94, pace: 0.85, flares: 0,
  },
  syndikat: {
    name: 'Syndikat', look: '', perk: 'Söldner mit robuster Technik zum normalen Preis.',
    generals: { panzer: 'General Stahl', luft: 'General Sturm', artillerie: 'General Donner' },
    sight: 1, cost: 1, pace: 1, flares: 0,
  },
};

export const COUNTRY_TYPES = Object.keys(COUNTRIES) as CountryType[];
/** Geplante Länder, im Menü schon zu sehen. */
export const COMING_COUNTRIES = ['Schakale'];
