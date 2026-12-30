/** Musikstücke je Land für Ruhe und Kampf, dazu gemeinsame harte Kriegsstücke. Nichts läuft in Dauerschleife. Dateien liegen in `src/assets/musik/`. */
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

/** Frei ohne jede Auflage, von opengameart.org. */
const free = (title: string, artist: string, page: string, from?: number, seconds?: number): Track => ({
  title, artist, license: 'CC0 1.0 (gemeinfrei)', source: `https://opengameart.org/content/${page}`, ...(from !== undefined && { from }), ...(seconds !== undefined && { seconds }),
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
  // Harte Kriegsmusik, von mehreren Ländern genutzt
  feuerbefehl: macleod('Ready Aim Fire', 0, 190), reaktion: macleod('Volatile Reaction'), stahl: macleod('Metalmania', 0, 185),
  vernichtung: macleod('Obliteration'), rausch: macleod('Exhilarate'), jaeger: macleod('Killers', 0, 190),
  vorstoss: macleod('Take the Lead', 0, 190), titanen: macleod('Strength of the Titans'), einsatz: macleod('Prelude and Action'),
  schwarz: macleod('Unholy Knight'), verloren: macleod('Desert of Lost Souls'), tabuk: macleod('Tabuk'),
  akkra: macleod('Accralate', 0, 190), kumasi: macleod('Kumasi Groove', 0, 190), isobel: macleod('Samba Isobel', 0, 190),
  bewegung: macleod('Movement Proposition'),
  heldenmut: free('Battle Theme A', 'cynicmusic', 'battle-theme-a'), verfolgung: free('Determined Pursuit', 'Emma_MA', 'determined-pursuit-epic-orchestra-loop'),
  wucht: free('Dramatic Boss Encounter', 'cynicmusic', 'dramatic-boss-encounter'), letzteschlacht: free('Epic Endgame Cinematic', 'cynicmusic', 'epic-endgame-cinematic', 0, 190),
  endgegner: free('Epic Boss Battle', 'Juhani Junkala', 'boss-battle-music', 0, 190),
  // Ruhigere Stücke zur Abwechslung beim Aufbau
  armeen: macleod('Five Armies'), wirbel: macleod('Black Vortex'), herr: macleod('Lord of the Land'),
} satisfies Record<string, Track>;

export type TrackName = keyof typeof TRACKS;

/** Ausgleich der Lautheit, gemessen nach EBU R 128, Ziel -16,2 LUFS. Fehlt ein Stück, passt es schon. */
export const TRIM: Partial<Record<TrackName, number>> = {
  armeen: 0.85, bergkaiser: 1.1, bergkoenig: 0.77, dhaka: 0.9, einsatz: 0.89, expedition: 1.08, gefallene: 0.79, ibn: 0.92, io: 0.86, jaeger: 1.2, mars: 0.84, mojo: 1.14, reaktion: 0.9, realitaet: 0.9, schwarz: 0.91, skarabaeus: 0.9, tabuk: 0.91, verfolgung: 0.89, vorstoss: 0.86, wirbel: 0.92, wucht: 1.08,
};

export const MENU_TRACK: TrackName = 'mars';

/** Eigener Trommelauftakt, der jeden Kampf eröffnet. Selbst erzeugt mit `tools/sounds/drums.ts`. */
export type Opening = 'marsch' | 'pauken' | 'taiko' | 'gong' | 'davul' | 'darbuka' | 'dhol' | 'djembe' | 'samba' | 'industrie';
export interface CountryMusic {
  calm: TrackName[];
  battle: TrackName[];
  opening: Opening;
}

/** Das erste Kampfstück ist das des Landes, danach geht es gemischt weiter. */
export const MUSIC: Record<CountryType, CountryMusic> = {
  usa: { calm: ['startrampe', 'armeen'], battle: ['feuerbefehl', 'trailer', 'stahl', 'reaktion', 'vorstoss', 'verfolgung', 'endgegner'], opening: 'marsch' },
  china: { calm: ['trommeln', 'wirbel'], battle: ['bergkaiser', 'rausch', 'jaeger', 'bewegung', 'feuerbefehl', 'wucht', 'letzteschlacht'], opening: 'gong' },
  grf: { calm: ['wuestenstadt', 'schatten'], battle: ['mumie', 'verloren', 'stahl', 'vernichtung', 'jaeger', 'wucht'], opening: 'darbuka' },
  syndikat: { calm: ['schatten', 'wirbel'], battle: ['attentaeter', 'jaeger', 'stahl', 'vernichtung', 'steinwelt', 'endgegner'], opening: 'industrie' },
  tuerkei: { calm: ['altestrasse', 'herr'], battle: ['tabuk', 'abgrund', 'rausch', 'feuerbefehl', 'vernichtung', 'heldenmut', 'wucht'], opening: 'davul' },
  russland: { calm: ['wolga', 'wirbel'], battle: ['titanen', 'endzaehlung', 'stahl', 'reaktion', 'schwarz', 'letzteschlacht', 'verfolgung'], opening: 'pauken' },
  europa: { calm: ['gefallene', 'armeen'], battle: ['bergkoenig', 'schwarz', 'einsatz', 'rausch', 'feuerbefehl', 'heldenmut', 'verfolgung'], opening: 'marsch' },
  arabien: { calm: ['ibn', 'wuestenstadt'], battle: ['skarabaeus', 'verloren', 'tabuk', 'reaktion', 'vernichtung', 'endgegner'], opening: 'darbuka' },
  indien: { calm: ['jalandhar', 'herr'], battle: ['vadodora', 'rausch', 'jaeger', 'vorstoss', 'bewegung', 'heldenmut'], opening: 'dhol' },
  pakistan: { calm: ['dhaka', 'altestrasse'], battle: ['realitaet', 'tabuk', 'stahl', 'feuerbefehl', 'reaktion', 'wucht'], opening: 'dhol' },
  japan: { calm: ['ishikari', 'wirbel'], battle: ['mojo', 'bewegung', 'jaeger', 'rausch', 'stahl', 'endgegner', 'letzteschlacht'], opening: 'taiko' },
  afrika: { calm: ['expedition', 'kumasi'], battle: ['akkra', 'exotisch', 'rausch', 'reaktion', 'feuerbefehl', 'heldenmut'], opening: 'djembe' },
  suedamerika: { calm: ['io', 'herr'], battle: ['isobel', 'suvaco', 'vorstoss', 'stahl', 'vernichtung', 'verfolgung'], opening: 'samba' },
};
