/**
 * Generäle: jeder verändert Werte von Einheiten und Gebäuden, bringt eine eigene Einheit und eine Superwaffe mit.
 * Den Namen bekommt er von seinem Land, siehe `countries.ts`. Reine Daten. Die Spiellogik fragt immer `unitFor` und `buildingFor`, nie die Grundwerte.
 */
import { type LoadType, LOADOUTS } from './loadouts';
import { BUILDINGS, type BuildingDef, type BuildingType, RETIRED_BUILDINGS } from './buildings';
import { NAMES, ROLES } from './names';
import { COUNTRIES, type CountryType } from './countries';
import type { SuperweaponType } from './superweapons';
import { UPGRADE_FACTORS, type UpgradeType } from './upgrades';
import { RETIRED_UNITS, UNITS, type UnitDef, type UnitType } from './units';

export type GeneralType = 'panzer' | 'luft' | 'artillerie';

/** Faktoren auf die Grundwerte. */
interface Tuning {
  cost?: number;
  hp?: number;
  speed?: number;
  damage?: number;
  range?: number;
  /** Braucht kein zusätzliches Gebäude mehr. */
  early?: boolean;
}

export interface GeneralDef {
  /** Fachgebiet, für Karte und Anzeige. */
  title: string;
  strengths: string[];
  weaknesses: string[];
  unit: UnitType;
  units: Partial<Record<UnitType, Tuning>>;
  buildings: Partial<Record<BuildingType, Tuning>>;
}

export const GENERALS: Record<GeneralType, GeneralDef> = {
  panzer: {
    title: 'Panzer',
    strengths: ['Panzer billiger und zäher'],
    weaknesses: ['teure Flugzeuge'],
    unit: 'koloss',
    units: { bulle: { cost: 0.92, hp: 1.06 }, falke: { cost: 1.35 }, sperber: { cost: 1.25 }, habicht: { cost: 1.25 } },
    buildings: {},
  },
  luft: {
    title: 'Luftwaffe',
    strengths: ['Flugzeuge billiger und ohne Techzentrum'],
    weaknesses: ['schwache Panzer'],
    unit: 'adler',
    units: { falke: { cost: 0.75, hp: 1.25, early: true }, sperber: { cost: 0.8, hp: 1.1 }, habicht: { cost: 0.8, early: true }, bulle: { hp: 0.9 } },
    buildings: {},
  },
  artillerie: {
    title: 'Artillerie',
    strengths: ['mehr Reichweite, bessere Türme'],
    weaknesses: ['langsam, schwach im Nahkampf'],
    unit: 'hagel',
    units: {
      haubitze: { cost: 0.85, range: 1.2 },
      bulle: { speed: 0.86, damage: 0.94 }, fuchs: { speed: 0.88, damage: 0.88 }, stachel: { range: 1.12 }, schuetze: { damage: 0.9 },
    },
    buildings: { flak: { range: 1.12 }, turm: { cost: 0.9, hp: 1.2, damage: 1.1, range: 1.15 } },
  },
};

export const GENERAL_TYPES = Object.keys(GENERALS) as GeneralType[];

function tune<T extends UnitDef | BuildingDef>(def: T, t: Tuning): T {
  const round = (v: number, step: number): number => Math.round(v / step) * step;
  const out = { ...def, cost: round(def.cost * (t.cost ?? 1), 10), hp: round(def.hp * (t.hp ?? 1), 5) };
  if (t.early) delete out.requires;
  if ('speed' in out) out.speed *= t.speed ?? 1;
  if (out.weapon) {
    out.weapon = { ...out.weapon, damage: out.weapon.damage * (t.damage ?? 1), range: round(out.weapon.range * (t.range ?? 1), 0.5), ...(out.weapon.sure !== undefined && { sure: out.weapon.sure * (t.range ?? 1) }) };
  }
  return out;
}

/** Merkt sich berechnete Werte je Land, General und Art. */
const cache = new Map<string, UnitDef | BuildingDef>();
function remembered<T extends UnitDef | BuildingDef>(key: string, make: () => T): T {
  const known = cache.get(key) as T | undefined;
  if (known) return known;
  const made = make();
  cache.set(key, made);
  return made;
}

/** Name des Landes für diese Einheit, dazu Gattung und Bedeutung. */
function named(type: UnitType, country: CountryType, def: UnitDef): UnitDef {
  const own = NAMES[country]?.[type];
  if (!own) return def;
  return { ...def, name: own[0], role: ROLES[type], meaning: own[1] };
}

/** Werte einer Einheit unter diesem General und Land, mit erforschten Verbesserungen. Ohne alles gelten die Grundwerte. */
export function unitFor(general: GeneralType | null, type: UnitType, country: CountryType = 'syndikat', upgrades: readonly UpgradeType[] = [], load?: LoadType): UnitDef {
  const { cost, hp, sight, pace } = COUNTRIES[country];
  if (!general && country === 'syndikat' && !upgrades.length && !load) return named(type, country, UNITS[type]);
  return remembered(`${country}/${general}/${type}/${upgrades.join()}/${load ?? ''}`, () => {
    const own = (general && GENERALS[general].units[type]) || {};
    const carried = load && LOADOUTS[type]?.[load];
    const arms = carried ? { weapon: carried.weapon, jet: carried.jet } : {};
    const base = { ...UNITS[type], ...COUNTRIES[country].units?.[type], ...arms };
    const has = (u: UpgradeType): boolean => upgrades.includes(u);
    const F = UPGRADE_FACTORS;
    const soldier = base.armor === 'infantry';
    const def = tune(base, {
      ...own,
      cost: (own.cost ?? 1) * cost,
      hp: (own.hp ?? 1) * hp * (soldier ? (has('westen') ? F.vests : 1) : has('panzerung') ? F.armour : 1),
      speed: (own.speed ?? 1) * (!soldier && has('antrieb') ? F.speed : 1),
      damage: (own.damage ?? 1) * (has('munition') ? F.damage : 1),
    });
    def.sight = Math.round(def.sight * sight);
    def.buildTime *= pace;
    return named(type, country, def);
  });
}

/** Werte eines Gebäudes: erst die Eigenheiten des Landes, dann die des Generals. */
export function buildingFor(general: GeneralType | null, type: BuildingType, country: CountryType = 'syndikat'): BuildingDef {
  return remembered(`${country}/${general}/${type}`, () => {
    const { buildings, noPower } = COUNTRIES[country];
    const def: BuildingDef = { ...BUILDINGS[type], ...buildings[type] };
    if (noPower) {
      def.power = 0;
      if (def.requires === 'kraftwerk') delete def.requires;
    }
    return general ? tune(def, GENERALS[general].buildings[type] ?? {}) : def;
  });
}

/** Wer keinen Strom braucht, baut auch keine Kraftwerke. */
export const hasBuildingType = (type: BuildingType, country: CountryType): boolean => !RETIRED_BUILDINGS.has(type) && !(type === 'kraftwerk' && COUNTRIES[country].noPower);

export const superweaponFor = (general: GeneralType, country: CountryType): SuperweaponType => COUNTRIES[country].superweapons[general];

/** Eigene Einheiten anderer Generäle und Länder gibt es nicht. */
export const hasUnit = (general: GeneralType | null, type: UnitType, country: CountryType = 'syndikat'): boolean =>
  !RETIRED_UNITS.has(type) && (!UNITS[type].special || (general !== null && GENERALS[general].unit === type) || COUNTRIES[country].special === type || (COUNTRIES[country].extra?.includes(type) ?? false));
