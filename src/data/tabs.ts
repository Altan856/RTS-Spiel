/** Reiter der Leiste und was darin steht. Soldaten und Fahrzeuge, Basis und Abwehr sind getrennt, damit jede Karte groß genug für ihr Bild ist. */
import type { BuildingType } from './buildings';
import { isAircraft, isShip, type UnitType, UNITS } from './units';

/** Gebäude, Abwehr, Soldaten, Fahrzeuge, Luft, See, General. */
export type Tab = 'b' | 'd' | 'i' | 'u' | 'a' | 's' | 'g';

/** Reihenfolge der Abwehranlagen im Reiter. Alles andere steht unter „Gebäude“. */
export const DEFENCES: readonly BuildingType[] = ['turm', 'pak', 'flak', 'abfang', 'warnturm', 'bunker', 'mauer', 'rampe'];

/** Soldaten in dieser Reihenfolge, die fertigen Trupps danach. */
export const SOLDIERS: readonly UnitType[] = ['schuetze', 'rakete', 'offizier', 'moerser', 'sanitaeter', 'scharfschuetze'];

export const tabOfUnit = (type: UnitType): Tab => (UNITS[type].armor === 'infantry' ? 'i' : isAircraft(type) ? 'a' : isShip(type) ? 's' : 'u');
export const tabOfBuilding = (type: BuildingType): Tab => (DEFENCES.includes(type) ? 'd' : 'b');
