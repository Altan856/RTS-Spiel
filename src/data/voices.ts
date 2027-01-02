/** Funksprüche und Ansagen. Alle Texte sind selbst geschrieben, die Aufnahmen erzeugt `tools/sounds/voices.ts` mit einer freien Stimme (CC0). */
import type { CountryType } from './countries';

/** Wer antwortet. */
export type Speaker = 'soldat' | 'fahrzeug' | 'flieger' | 'schiff' | 'arbeiter' | 'traeger' | 'spezial';
/** `treffer`: schwer beschädigt, die Truppe meldet sich von selbst. */
export type Line = 'da' | 'fahren' | 'angriff' | 'treffer';

export const VOICES: Record<Speaker, Record<Line, readonly string[]>> = {
  soldat: {
    da: ['Trupp bereit!', 'Hier Infanterie.', 'Was liegt an?', 'Wir hören.', 'Warten auf Befehle.'],
    fahren: ['Sind unterwegs.', 'Marsch, Marsch!', 'Verstanden, wir gehen.', 'Köpfe unten, los!', 'Bewegung, Leute!'],
    angriff: ['Feuer frei!', 'Wir greifen an!', 'Da vorne sind sie!', 'Drauf da!', 'Macht sie fertig!', 'Los, mir nach!'],
    treffer: ['Wir liegen unter Beschuss!', 'Wir brauchen Hilfe!', 'Deckung! Alle in Deckung!'],
  },
  fahrzeug: {
    da: ['Motor läuft.', 'Besatzung bereit.', 'Hier ist Panzer eins.', 'Geladen und bereit.', 'Stahl wartet.'],
    fahren: ['Wir rollen.', 'Setzen uns in Bewegung.', 'Neuer Kurs liegt an.', 'Wir fahren vor.', 'Aus dem Weg da vorne.'],
    angriff: ['Turm schwenkt ein.', 'Ziel erfasst!', 'Achtung, Feuer!', 'Den holen wir uns!', 'Die Granate ist geladen!', 'Wir überrollen sie!'],
    treffer: ['Panzerung getroffen!', 'Wir brennen!', 'Schwerer Treffer, wir halten durch!'],
  },
  flieger: {
    da: ['Pilot meldet sich.', 'Alle Systeme gut.', 'Staffel bereit.'],
    fahren: ['Neuer Kurs.', 'Sind in der Luft.', 'Wir drehen ab.', 'Verstanden, Kurs geändert.'],
    angriff: ['Wir greifen an.', 'Waffen scharf.', 'Ziel im Visier.', 'Bomben sind unterwegs!'],
    treffer: ['Wir sind getroffen!', 'Triebwerk brennt!'],
  },
  schiff: {
    da: ['Hier spricht die Brücke.', 'Alle Mann an Deck.', 'Maschinen bereit.', 'Schiff gefechtsklar.'],
    fahren: ['Volle Kraft voraus.', 'Setzen Kurs.', 'Leinen los.', 'Ruder hart rum.'],
    angriff: ['Geschütze ausrichten!', 'Volle Breitseite!', 'Feindschiff voraus!', 'Alle Rohre, Feuer!', 'Torpedos abfeuern!'],
    treffer: ['Wassereinbruch! Pumpen an!', 'Der Rumpf ist getroffen!', 'Feuer an Bord!'],
  },
  arbeiter: {
    da: ['Ja, Chef?', 'Bereit zur Arbeit.', 'Was wird gebaut?', 'Werkzeug liegt bereit.'],
    fahren: ['Fahre los.', 'Bin schon weg.', 'Alles klar, Chef.', 'Wird gemacht.'],
    angriff: ['Ich bin doch nur Arbeiter!'],
    treffer: ['Hilfe, die schießen auf mich!', 'Holt mich hier raus!'],
  },
  traeger: {
    da: ['Hier spricht der Träger.', 'Flugdeck ist frei.', 'Alle Maschinen startklar.'],
    fahren: ['Träger nimmt Fahrt auf.', 'Neuer Kurs, sichert das Deck.', 'Verband folgt uns.'],
    angriff: ['Staffel, Start frei!', 'Alle Jets in die Luft!', 'Ziel ist übermittelt, los!'],
    treffer: ['Treffer auf dem Flugdeck!', 'Feuer auf dem Flugdeck!'],
  },
  spezial: {
    da: ['Bin in Position.', 'Niemand hat mich gesehen.', 'Ich höre.'],
    fahren: ['Leise jetzt.', 'Bin schon weg.', 'Im Schatten bleiben.'],
    angriff: ['Ziel im Fadenkreuz.', 'Ein Schuss reicht.', 'Das war es für ihn.'],
    treffer: ['Sie haben mich entdeckt!', 'Muss hier weg!'],
  },
};

/** Ansagen aus der Zentrale. */
export const ANNOUNCER = {
  gebaut: 'Bau abgeschlossen.', einheit: 'Einheit bereit.', angriff: 'Unsere Basis wird angegriffen!', truppen: 'Unsere Einheiten werden angegriffen!', luft: 'Achtung, feindliche Flugzeuge!',
  geld: 'Nicht genug Vorräte.', strom: 'Wir brauchen mehr Energie.', super: 'Superwaffe bereit.', superfeind: 'Achtung! Der Gegner setzt eine Superwaffe ein!', rang: 'Beförderung. Neuer Generalspunkt.',
  forschung: 'Forschung abgeschlossen.', verloren: 'Gebäude verloren.', sieg: 'Wir haben gewonnen! Der Sieg ist unser!', niederlage: 'Wir haben verloren.', start: 'Willkommen zurück, General.', stellung: 'Stellung eingenommen.',
} as const;
export type Announcement = keyof typeof ANNOUNCER;
/** Dieselbe Ansage frühestens nach so vielen Sekunden wieder, und so viel Pause zwischen zwei verschiedenen. */
export const ANNOUNCE = { again: { gebaut: 6, einheit: 14, angriff: 25, truppen: 40, luft: 30, geld: 10, strom: 40 } as Partial<Record<Announcement, number>>, pause: 1.6 };

/** Tonhöhe und Tempo je Land, damit sich die Truppen unterscheiden. 1 = wie aufgenommen. */
export const VOICE_STYLE: Record<CountryType, number> = {
  usa: 1, china: 1.05, grf: 0.94, syndikat: 0.88, tuerkei: 0.97, russland: 0.9, europa: 1.02, arabien: 0.95, indien: 1.04, pakistan: 0.98, japan: 1.07, afrika: 0.92, suedamerika: 1.01,
};

/** Meldung bei schwerem Schaden: unter diesem Anteil Leben, frühestens nach so vielen Sekunden wieder. */
export const DISTRESS = { below: 0.45, every: 14 } as const;
/** So weit tritt die Musik zurück, solange die Zentrale spricht. */
export const VOICE_DUCK = 0.45;

/** Sekunden Ruhe zwischen zwei Antworten der Truppen. */
export const VOICE_GAP = 2.4;
