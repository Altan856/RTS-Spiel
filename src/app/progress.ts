/** Freigeschaltete Missionen und Stand der Generals-Herausforderung, gespeichert auf dem Gerät. */
import { COUNTRY_TYPES, type CountryType } from '../data/countries';
import { GENERAL_TYPES, type GeneralType } from '../data/generals';
import { CAMPAIGNS, CHALLENGE } from '../data/missions';
import { loadText, saveText } from './storage';

const KEY = 'rts-fortschritt';

export interface Ladder {
  country: CountryType;
  general: GeneralType;
  /** Nächster Gegner. */
  step: number;
  /** Reihenfolge der Gegner. */
  foes: { country: CountryType; general: GeneralType }[];
}

interface Progress {
  /** Gewonnene Missionen je Kampagne. */
  won: number[];
  ladder: Ladder | null;
}

function read(): Progress {
  try {
    const p = JSON.parse(loadText(KEY) ?? '{}') as Partial<Progress>;
    return { won: CAMPAIGNS.map((_, i) => Number(p.won?.[i]) || 0), ladder: p.ladder ?? null };
  } catch {
    return { won: CAMPAIGNS.map(() => 0), ladder: null };
  }
}

export const missionsWon = (campaign: number): number => read().won[campaign]!;

export function missionWon(campaign: number, index: number): void {
  const p = read();
  p.won[campaign] = Math.max(p.won[campaign]!, index + 1);
  saveText(KEY, JSON.stringify(p));
}

export const ladder = (): Ladder | null => read().ladder;
export function saveLadder(l: Ladder | null): void {
  saveText(KEY, JSON.stringify({ ...read(), ladder: l }));
}

/** Neun Generäle aus neun anderen Ländern, jede Herausforderung beginnt bei einem anderen. */
export function newLadder(country: CountryType, general: GeneralType): Ladder {
  const all = COUNTRY_TYPES.filter((c) => c !== country);
  const start = Math.floor(Math.random() * all.length);
  const others = [...all.slice(start), ...all.slice(0, start)];
  const foes = GENERAL_TYPES.flatMap((_, k) => others.map((c, i) => ({ country: c, general: GENERAL_TYPES[(k + i) % GENERAL_TYPES.length]! })));
  return { country, general, step: 0, foes: foes.slice(0, CHALLENGE.steps.length) };
}
