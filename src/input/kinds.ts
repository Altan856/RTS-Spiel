/** Schnellwahl: welche Truppen ein Knopf auf einmal wählt. */
import type { KeyAction } from '../data/keys';
import type { Unit } from '../sim/types';

const fights = (u: Unit): boolean => u.def.weapon !== undefined || u.def.heals !== undefined;

export const KINDS = {
  alle: { label: 'Alle', key: 'army', has: (u: Unit) => fights(u) && u.def.armor !== 'air' && u.def.armor !== 'ship' },
  panzer: { label: 'Panzer', key: 'tanks', has: (u: Unit) => fights(u) && u.def.armor === 'vehicle' },
  soldaten: { label: 'Soldaten', key: 'soldiers', has: (u: Unit) => fights(u) && u.def.armor === 'infantry' },
  luft: { label: 'Luft', key: 'airforce', has: (u: Unit) => u.def.armor === 'air' && !u.def.crew && !u.def.hauler },
  schiffe: { label: 'Schiffe', key: 'navy', has: (u: Unit) => u.def.armor === 'ship' && !u.def.squadron && !u.def.carries },
  traeger: { label: 'Träger', key: 'carriers', has: (u: Unit) => u.def.squadron !== undefined },
  boote: { label: 'Boote', key: 'boats', has: (u: Unit) => u.def.armor === 'ship' && u.def.carries !== undefined },
} satisfies Record<string, { label: string; key: KeyAction; has: (u: Unit) => boolean }>;

export type Kind = keyof typeof KINDS;
export const KIND_TYPES = Object.keys(KINDS) as Kind[];
