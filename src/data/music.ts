/** Musikstücke je Land: eins für Ruhe und Aufbau, eins für den Kampf. Dateien liegen in `src/assets/musik/`. */
import type { CountryType } from './countries';

export interface Track {
  title: string;
  artist: string;
  license: string;
  source: string;
  /** Ausschnitt in Sekunden, ohne Angabe das ganze Stück. */
  from?: number;
  seconds?: number;
}

const macleod = (title: string, from?: number, seconds?: number): Track => ({
  title, artist: 'Kevin MacLeod (incompetech.com)', license: 'Creative Commons Namensnennung 4.0 (creativecommons.org/licenses/by/4.0)', source: 'https://incompetech.com',
  ...(from !== undefined && { from }), ...(seconds !== undefined && { seconds }),
});

export const TRACKS = {
  mars: { title: 'Mars, the Bringer of War (Gustav Holst)', artist: 'USAF Heritage of America Band', license: 'gemeinfrei (Werk der US-Regierung)', source: 'https://archive.org/details/Holst-ThePlanets', from: 0, seconds: 178 },
  startrampe: macleod('At Launch'), trailer: macleod('Clash Defiant', 0, 190),
  bergkaiser: macleod('Mountain Emperor'), trommeln: macleod('Asian Drums'),
  wuestenstadt: macleod('Desert City'), mumie: macleod('Return of the Mummy'),
  schatten: macleod('Oppressive Gloom'), steinwelt: macleod('Stoneworld Battle'),
  altestrasse: macleod('Old Road'), abgrund: macleod('Crossing the Chasm'),
  wolga: macleod('Song of the Volga Boatmen'), endzaehlung: macleod('Final Count'),
  gefallene: macleod('For the Fallen'), bergkoenig: macleod('Hall of the Mountain King'),
  ibn: macleod('Ibn Al-Noor'), skarabaeus: macleod('Curse of the Scarab', 0, 190),
  jalandhar: macleod('Jalandhar'), vadodora: macleod('Vadodora Chill Mix'),
  dhaka: macleod('Dhaka', 0, 170), realitaet: macleod('Hiding Your Reality'),
  ishikari: macleod('Ishikari Lore'), mojo: macleod('Big Mojo'),
  expedition: macleod('Expeditionary'), exotisch: macleod('Exotic Battle'),
  io: macleod('River of Io', 0, 180), suvaco: macleod('Latin Industries'),
  attentaeter: macleod('Hitman'),
} satisfies Record<string, Track>;

export type TrackName = keyof typeof TRACKS;

export const MENU_TRACK: TrackName = 'mars';

/** Schlüssel ist das Aussehen eines Landes. */
export const MUSIC: Partial<Record<CountryType, { calm: TrackName; battle: TrackName }>> = {
  usa: { calm: 'startrampe', battle: 'trailer' },
  china: { calm: 'trommeln', battle: 'bergkaiser' },
  grf: { calm: 'wuestenstadt', battle: 'mumie' },
  syndikat: { calm: 'schatten', battle: 'steinwelt' },
  tuerkei: { calm: 'altestrasse', battle: 'abgrund' },
  russland: { calm: 'wolga', battle: 'endzaehlung' },
  europa: { calm: 'gefallene', battle: 'bergkoenig' },
  arabien: { calm: 'ibn', battle: 'skarabaeus' },
  indien: { calm: 'jalandhar', battle: 'vadodora' },
  pakistan: { calm: 'dhaka', battle: 'realitaet' },
  japan: { calm: 'ishikari', battle: 'mojo' },
  afrika: { calm: 'expedition', battle: 'exotisch' },
  suedamerika: { calm: 'io', battle: 'suvaco' },
};
export const FALLBACK_MUSIC = { calm: 'schatten', battle: 'attentaeter' } as const;
