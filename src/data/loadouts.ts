/** Bestückung der Jets: Am Boden wählt man, womit sie das nächste Mal losfliegen. Die erste ist die übliche. */
import type { UnitDef, UnitType } from './units';

export type LoadType = 'raketen' | 'bomben' | 'torpedos' | 'lenkbomben' | 'radarraketen';

export interface LoadDef {
  name: string;
  /** Wofür sie gut ist, ein paar Worte. */
  text: string;
  weapon: NonNullable<UnitDef['weapon']>;
  jet: NonNullable<UnitDef['jet']>;
}

const pylon = { forward: 1, height: -0.2, side: 1.2 };
const torpedo = (ammo: number): LoadDef => ({
  name: 'Torpedos', text: 'nur gegen Schiffe, sehr hoher Schaden', jet: { ammo, reloadSeconds: 7 },
  weapon: { kind: 'torpedo', damage: 235, cooldown: 0.55, range: 26, muzzle: { forward: 0, height: -0.6, side: 0.9 } },
});

/** Ohne Eintrag oder bei der ersten gelten die Werte aus `units.ts`. */
export const LOADOUTS: Partial<Record<UnitType, Partial<Record<LoadType, LoadDef | null>>>> = {
  sperber: {
    raketen: null,
    bomben: { name: 'Bomben', text: 'gegen Gebäude und Gruppen', jet: { ammo: 6, reloadSeconds: 1.5 }, weapon: { kind: 'bomb', damage: 55, cooldown: 0.05, range: 15, splash: 5.6, spread: 1.6, muzzle: { forward: 0, height: 0 } } },
    radarraketen: { name: 'Radarraketen', text: 'schalten Flugabwehr von weitem aus', jet: { ammo: 2, reloadSeconds: 6 }, weapon: { kind: 'missile', damage: 130, cooldown: 0.5, speed: 46, range: 64, radar: true, jams: 14, muzzle: pylon } },
    torpedos: torpedo(2),
  },
  habicht: {
    bomben: null,
    lenkbomben: { name: 'Lenkbomben', text: 'zwei schwere, sehr genau gegen einzelne Ziele', jet: { ammo: 2, reloadSeconds: 6 }, weapon: { kind: 'missile', damage: 330, cooldown: 0.5, range: 19, splash: 2.2, muzzle: pylon } },
    torpedos: torpedo(4),
  },
};
/** Namen der üblichen Bestückung. */
export const USUAL: Record<LoadType, { name: string; text: string }> = {
  raketen: { name: 'Raketen', text: 'gegen Fahrzeuge und Flugzeuge' },
  bomben: { name: 'Bomben', text: 'gegen Gebäude und Gruppen' },
  torpedos: { name: 'Torpedos', text: 'nur gegen Schiffe' },
  lenkbomben: { name: 'Lenkbomben', text: 'sehr genau' },
  radarraketen: { name: 'Radarraketen', text: 'gegen Flugabwehr' },
};

export const loadsOf = (type: UnitType): LoadType[] => Object.keys(LOADOUTS[type] ?? {}) as LoadType[];
export const usualLoad = (type: UnitType): LoadType | undefined => loadsOf(type)[0];

/** Tiefflug vor dem Abwurf: ab dieser Entfernung, in dieser Höhe. Danach taucht der Torpedo ein. */
export const TORPEDO = { lowFrom: 48, low: 4.2, dive: 5, armed: 3 };
