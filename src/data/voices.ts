/** Funksprüche. Alle Texte sind selbst geschrieben. Gesprochen werden sie von den Stimmen, die das Gerät mitbringt. */
import type { CountryType } from './countries';

/** Wer antwortet. */
export type Speaker = 'soldat' | 'fahrzeug' | 'flieger' | 'schiff' | 'arbeiter';
export type Line = 'da' | 'fahren' | 'angriff';

export const VOICES: Record<Speaker, Record<Line, readonly string[]>> = {
  soldat: {
    da: ['Trupp bereit.', 'Hier Infanterie.', 'Was liegt an?', 'Wir hören.'],
    fahren: ['Sind unterwegs.', 'Marsch, Marsch!', 'Verstanden, wir gehen.', 'Köpfe unten, los.'],
    angriff: ['Feuer frei!', 'Wir greifen an!', 'Ziel gesehen!', 'Drauf da!'],
  },
  fahrzeug: {
    da: ['Motor läuft.', 'Besatzung bereit.', 'Panzer hört.', 'Geladen und bereit.'],
    fahren: ['Wir rollen.', 'Ketten in Bewegung.', 'Kurs liegt an.', 'Fahren vor.'],
    angriff: ['Turm dreht ein.', 'Ziel erfasst.', 'Geschütz feuert!', 'Den holen wir uns.'],
  },
  flieger: {
    da: ['Startfreigabe erbeten.', 'Pilot hört.', 'Alle Systeme gut.'],
    fahren: ['Neuer Kurs.', 'Sind in der Luft.', 'Drehen ab.'],
    angriff: ['Gehen in den Sturzflug.', 'Waffen scharf.', 'Ziel im Visier.'],
  },
  schiff: {
    da: ['Brücke hört.', 'Alle Mann an Deck.', 'Maschinen bereit.'],
    fahren: ['Volle Kraft voraus.', 'Setzen Kurs.', 'Leinen los.'],
    angriff: ['Geschütze ausrichten.', 'Breitseite!', 'Feindschiff voraus.'],
  },
  arbeiter: {
    da: ['Ja, Chef?', 'Bereit zur Arbeit.', 'Was wird gebaut?'],
    fahren: ['Fahre los.', 'Bin schon weg.', 'Geht klar.'],
    angriff: ['Ich bin doch nur Arbeiter!'],
  },
};

/** Tonhöhe und Tempo der Stimme je Land, damit sie sich unterscheiden. */
export const VOICE_STYLE: Record<CountryType, { pitch: number; rate: number }> = {
  usa: { pitch: 0.85, rate: 1.12 },
  china: { pitch: 1, rate: 1.18 },
  grf: { pitch: 0.7, rate: 1.05 },
  syndikat: { pitch: 0.55, rate: 1 },
};

/** Sekunden Ruhe zwischen zwei Antworten der Truppen. */
export const VOICE_GAP = 2.4;
