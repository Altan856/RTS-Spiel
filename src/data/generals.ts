/**
 * Generäle: jeder verändert Werte von Einheiten und Gebäuden, bringt eine eigene Einheit und eine Superwaffe mit.
 * Den Namen bekommt er von seinem Land, siehe `countries.ts`. Reine Daten. Die Spiellogik fragt immer `unitFor` und `buildingFor`, nie die Grundwerte.
 */
import { BUILDINGS, type BuildingDef, type BuildingType } from './buildings';
import { COUNTRIES, type CountryType } from './countries';
import type { SuperweaponType } from './superweapons';
import { UNITS, type UnitDef, type UnitType } from './units';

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
  superweapon: SuperweaponType;
  units: Partial<Record<UnitType, Tuning>>;
  buildings: Partial<Record<BuildingType, Tuning>>;
}

export const GENERALS: Record<GeneralType, GeneralDef> = {
  panzer: {
    title: 'Panzer',
    strengths: ['Panzer billiger und zäher'],
    weaknesses: ['teure Flugzeuge'],
    unit: 'koloss', superweapon: 'einschlag',
    units: { bulle: { cost: 0.92, hp: 1.06 }, falke: { cost: 1.35 }, sperber: { cost: 1.25 }, habicht: { cost: 1.25 } },
    buildings: {},
  },
  luft: {
    title: 'Luftwaffe',
    strengths: ['Flugzeuge billiger und ohne Techzentrum'],
    weaknesses: ['schwache Panzer'],
    unit: 'adler', superweapon: 'teppich',
    units: { falke: { cost: 0.75, hp: 1.25, early: true }, sperber: { cost: 0.8, hp: 1.1 }, habicht: { cost: 0.8, early: true }, bulle: { hp: 0.9 } },
    buildings: {},
  },
  artillerie: {
    title: 'Artillerie',
    strengths: ['mehr Reichweite, bessere Türme'],
    weaknesses: ['langsam, schwach im Nahkampf'],
    unit: 'hagel', superweapon: 'raketenhagel',
    units: {
      haubitze: { cost: 0.85, range: 1.2 },
      bulle: { speed: 0.86, damage: 0.94 }, fuchs: { speed: 0.88, damage: 0.88 }, stachel: { range: 1.12 }, schuetze: { damage: 0.9 },
    },
    buildings: { luftabwehr: { range: 1.12 }, turm: { cost: 0.9, hp: 1.2, damage: 1.1, range: 1.15 } },
  },
};

export const GENERAL_TYPES = Object.keys(GENERALS) as GeneralType[];

function tune<T extends UnitDef | BuildingDef>(def: T, t: Tuning): T {
  const round = (v: number, step: number): number => Math.round(v / step) * step;
  const out = { ...def, cost: round(def.cost * (t.cost ?? 1), 10), hp: round(def.hp * (t.hp ?? 1), 5) };
  if (t.early) delete out.requires;
  if ('speed' in out) out.speed *= t.speed ?? 1;
  if (out.weapon) {
    out.weapon = { ...out.weapon, damage: out.weapon.damage * (t.damage ?? 1), range: round(out.weapon.range * (t.range ?? 1), 0.5) };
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

/** Werte einer Einheit unter diesem General und Land. Ohne beides (Tests, Leistungstest) gelten die Grundwerte. */
export function unitFor(general: GeneralType | null, type: UnitType, country: CountryType = 'syndikat'): UnitDef {
  const { cost, sight, pace } = COUNTRIES[country];
  if (!general && cost === 1 && sight === 1 && pace === 1) return UNITS[type];
  return remembered(`${country}/${general}/${type}`, () => {
    const own = (general && GENERALS[general].units[type]) || {};
    const def = tune(UNITS[type], { ...own, cost: (own.cost ?? 1) * cost });
    def.sight = Math.round(def.sight * sight);
    def.buildTime *= pace;
    return def;
  });
}

export const buildingFor = (general: GeneralType | null, type: BuildingType): BuildingDef =>
  general ? remembered(`${general}/${type}`, () => tune(BUILDINGS[type], GENERALS[general].buildings[type] ?? {})) : BUILDINGS[type];

/** Eigene Einheiten anderer Generäle und Länder gibt es nicht. */
export const hasUnit = (general: GeneralType | null, type: UnitType, country: CountryType = 'syndikat'): boolean =>
  !UNITS[type].special || (general !== null && GENERALS[general].unit === type) || COUNTRIES[country].special === type;
