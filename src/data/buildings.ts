import type { WeaponDef } from './weapons';

/** Zivilgebäude der Karte. Niemand baut sie, Soldaten können sie besetzen. */
export type CivilType = 'wohnhaus' | 'hochhaus' | 'lagerhalle' | 'oelpumpe' | 'buero' | 'laden' | 'tankstelle' | 'altbau' | 'hotel' | 'glasturm' | 'markthalle' | 'parkhaus';
export type BuildingType = 'hq' | 'kraftwerk' | 'raffinerie' | 'kaserne' | 'fabrik' | 'turm' | 'labor' | 'waffe' | 'flugfeld' | 'frachthof' | 'warnturm' | 'luftabwehr' | 'raketen' | 'flak' | 'abfang' | 'rampe' | 'pak' | 'schnellfeuer' | 'bunker' | 'handel' | 'werft' | 'mauer' | CivilType;

export interface BuildingDef {
  name: string;
  /** Erklärung in einem Satz, für die Karte im Pult. */
  text: string;
  cost: number;
  /** Kantenlänge in Kartenzellen. */
  size: number;
  /** So viel größer als das gebaute Modell steht es auf der Karte, damit das Verhältnis zu Panzern und Soldaten stimmt. Ohne Angabe 1. */
  scale?: number;
  hp: number;
  /** Positiv erzeugt Energie, negativ verbraucht sie. */
  power: number;
  buildTime: number;
  requires?: BuildingType;
  sight: number;
  /** Freizuhaltende Zellen vor dem Tor, damit Fahrzeuge herauskommen. */
/** Heimat der Transportflugzeuge, siehe `airlift.ts`. */
  hub?: true;
  /** Freizuhaltender Streifen links und rechts, in Zellen: Dort stehen Truppen vor den Rampen an. */
  flanks?: number;
  apron?: number;
  /** Höhe, nur für die Anzeige. */
  height: number;
  weapon?: WeaponDef;
  /** Zivilgebäude: Plätze für Soldaten und Kupfer je Sekunde, solange es besetzt ist. */
  civil?: { capacity: number; income?: number };
  /** Eigenes Gebäude mit Plätzen für Soldaten, die von dort schießen. */
/** Bemerkt feindliche Flugzeuge in diesem Umkreis und macht sie sichtbar. */
  warns?: number;
  shelter?: number;
  /** Steht halb im Wasser und baut Schiffe. */
  shore?: boolean;
  /** Kupfer je Sekunde, dauerhaft. */
  income?: number;
  /** Höchstzahl je Seite. */
  limit?: number;
}

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  kraftwerk: { name: 'Kraftwerk', text: 'Liefert Energie für die Basis.', cost: 500, size: 5, scale: 1.60, hp: 900, power: 10, buildTime: 8, sight: 8, height: 9.6 },
  raffinerie: {
    name: 'Depot', text: 'Hier laden die Sammler ihre Vorräte ab.', cost: 1400, size: 6, scale: 1.46, hp: 1500, power: -3, buildTime: 10, apron: 4,
    requires: 'kraftwerk', sight: 8, height: 8.8,
  },
  kaserne: {
    name: 'Kaserne', text: 'Bildet Soldaten aus.', cost: 500, size: 5, scale: 1.60, hp: 1100, power: -2, buildTime: 7, apron: 3,
    requires: 'kraftwerk', sight: 8, height: 7.2,
  },
  fabrik: {
    name: 'Fabrik', text: 'Baut Panzer und Fahrzeuge.', cost: 1500, size: 7, scale: 1.66, hp: 1600, power: -4, buildTime: 12, apron: 4,
    requires: 'raffinerie', sight: 8, height: 9.9,
  },
  turm: {
    name: 'Wachturm', text: 'Geschützturm gegen alles am Boden, von Soldaten bis zu leichten Fahrzeugen.', cost: 650, size: 2, hp: 1400, power: -2, buildTime: 8,
    requires: 'kaserne', sight: 12, height: 5,
    weapon: {
      kind: 'tower', damage: 42, cooldown: 0.8, range: 20,
      muzzle: { forward: 2.85, height: 3.78, side: 0.32 },
    },
  },
  labor: {
    name: 'Techzentrum', text: 'Schaltet schwere Einheiten frei.', cost: 1200, size: 5, scale: 1.60, hp: 1000, power: -4, buildTime: 12,
    requires: 'fabrik', sight: 9, height: 9.6,
  },
  luftabwehr: {
    name: 'Flugabwehr', text: 'Lenkraketen gegen Flugzeuge und Hubschrauber: jeder Schuss sitzt auf einem einzelnen Ziel.', cost: 700, size: 2, hp: 850, power: -2, buildTime: 8,
    requires: 'kaserne', sight: 20, height: 4.5,
    weapon: {
      kind: 'sam', damage: 82, cooldown: 1.5, range: 60, sure: 42,
      muzzle: { forward: 1.3, height: 3.6, side: 0.62 },
    },
  },
  flak: {
    name: 'Flugabwehr', text: 'Vier Rohre füllen den Himmel mit Splittern und treffen alles, was in der Nähe fliegt. Ihr Radar sieht Flugzeuge von weitem kommen und schlägt Alarm.', cost: 850, size: 2, hp: 950, warns: 85, power: -2, buildTime: 9,
    requires: 'kaserne', sight: 19, height: 4,
    weapon: { kind: 'flak', damage: 14, cooldown: 0.17, range: 74, sure: 50, splash: 7.5, spread: 7, muzzle: { forward: 2.1, height: 3.1, side: 0.42 } },
  },
  raketen: {
    name: 'Raketenstellung', text: 'Schießt Raketensalven weit ins Vorfeld. Braucht Abstand zum Ziel.', cost: 1300, size: 2, hp: 900, power: -3, buildTime: 12,
    requires: 'labor', sight: 13, height: 4.5,
    weapon: {
      kind: 'salvo', damage: 42, cooldown: 6, range: 33, minRange: 8, splash: 3, spread: 5, burst: { count: 8, interval: 0.16 },
      muzzle: { forward: 1.2, height: 3.7, side: 0.55 },
    },
  },
  abfang: {
    name: 'Raketenabwehr', text: 'Holt einen Teil der anfliegenden Raketen, Drohnen und Salven vom Himmel. Acht Abfangraketen liegen bereit, der Nachschub dauert. Eine allein hält keine ganze Salve auf.', cost: 1100, size: 2, hp: 850, power: -3, buildTime: 10, limit: 3,
    requires: 'kaserne', sight: 14, height: 4.6,
  },
  schnellfeuer: {
    name: 'Schnellfeuerstellung', text: 'Sechs Rohre im Dauerfeuer, verheerend gegen Soldaten und leichte Fahrzeuge. Trifft auch Hubschrauber.', cost: 550, size: 2, hp: 1000, power: -1, buildTime: 7,
    requires: 'kaserne', sight: 13, height: 3.8,
    weapon: { kind: 'gatling', damage: 9.5, cooldown: 0.09, range: 18, muzzle: { forward: 2.05, height: 2.55 } },
  },
  pak: {
    name: 'Panzerabwehr', text: 'Schwere Lenkraketen gegen Panzer, trifft weiter als jede Kanone. Schwach gegen Soldaten.', cost: 800, size: 2, hp: 950, power: -2, buildTime: 9,
    requires: 'fabrik', sight: 15, height: 4,
    weapon: { kind: 'missile', damage: 150, cooldown: 3.1, range: 25, speed: 40, muzzle: { forward: 1.5, height: 3, side: 0.62 } },
  },
  rampe: {
    name: 'Startrampe', text: 'Baut Langstreckenraketen und schießt sie auf jeden Punkt der Karte. Du bestimmst das Ziel. Eine Raketenabwehr kann sie abfangen.', cost: 2200, size: 4, hp: 1300, power: -5, buildTime: 18, limit: 2,
    requires: 'labor', sight: 10, height: 6.5,
  },
  warnturm: {
    name: 'Warnturm', text: 'Sieht feindliche Flugzeuge von weitem und schlägt Alarm. Heult auch, wenn die Basis angegriffen wird.', cost: 500, size: 2, hp: 900, power: -1, buildTime: 11,
    requires: 'kaserne', sight: 20, height: 10, warns: 85,
  },
  mauer: {
    name: 'Mauer', text: 'Zum Ziehen: je länger, desto teurer. Soldaten gehen dahinter in Deckung. Schließt sie die Basis ein, bekommt sie von selbst ein Tor.', cost: 35, size: 1, hp: 520, power: 0, buildTime: 1.1,
    requires: 'kaserne', sight: 3, height: 2.1,
  },
  bunker: {
    name: 'Bunker', text: 'Fünf Soldaten finden hier Deckung und schießen aus den Scharten.', cost: 400, size: 2, hp: 2000, power: 0, buildTime: 7,
    requires: 'kaserne', sight: 10, height: 3, shelter: 5,
  },
  handel: {
    name: 'Handelsposten', text: 'Dauerhaftes Einkommen, auch wenn die Lager leer sind.', cost: 2000, size: 5, scale: 1.60, hp: 900, power: -2, buildTime: 14,
    requires: 'raffinerie', sight: 8, height: 7.2, income: 13, limit: 5,
  },
  werft: {
    name: 'Hafen', text: 'Baut Schiffe. Muss an tiefem Wasser stehen, halb an Land und halb im Meer.', cost: 1400, size: 10, scale: 2.03, hp: 1900, power: -4, buildTime: 16,
    requires: 'raffinerie', sight: 13, height: 10.2, shore: true,
  },
  flugfeld: {
    name: 'Flughafen', text: 'Baut Jets, Hubschrauber und Drohnen. Zwei Startbahnen und Platz für sechs Jets. Jäger steigen von selbst auf, wenn feindliche Flugzeuge kommen.', cost: 1200, size: 11, hp: 2200, power: -4, buildTime: 17,
    requires: 'raffinerie', sight: 11, height: 5,
  },
  frachthof: {
    name: 'Transportflugplatz', text: 'Bis zu vier große Transportflugzeuge kommen von selbst eingeflogen. Schick deine Truppen hierher, sie steigen über die Heckrampe ein: 20 Soldaten oder 4 Fahrzeuge je Flugzeug. Dann tippst du auf den Absprungort.', cost: 2400, size: 16, hp: 2600, power: -4, buildTime: 20,
    requires: 'raffinerie', sight: 11, height: 5, limit: 1, hub: true, flanks: 2,
  },
  waffe: {
    name: 'Waffenzentrale', text: 'Lädt die Superwaffe deines Generals auf. Statt ihr kannst du auch eine Atombombe starten.', cost: 3000, size: 6, scale: 1.46, hp: 2000, power: -8, buildTime: 30, limit: 1,
    requires: 'labor', sight: 9, height: 8.8,
  },
  wohnhaus: { name: 'Wohnhaus', text: 'Leeres Haus, bietet Soldaten Deckung.', cost: 0, size: 3, hp: 1300, power: 0, buildTime: 1, sight: 11, height: 5, civil: { capacity: 6 } },
  hochhaus: { name: 'Wohnblock', text: 'Hoher Wohnblock mit weiter Sicht.', cost: 0, size: 3, hp: 2200, power: 0, buildTime: 1, sight: 15, height: 9.5, civil: { capacity: 10 } },
  lagerhalle: { name: 'Lagerhalle', text: 'Große Halle, bietet Soldaten Deckung.', cost: 0, size: 4, hp: 1700, power: 0, buildTime: 1, sight: 10, height: 5, civil: { capacity: 8 } },
  oelpumpe: { name: 'Ölpumpe', text: 'Bringt Vorräte, solange sie besetzt ist.', cost: 0, size: 3, hp: 1500, power: 0, buildTime: 1, sight: 9, height: 5.5, civil: { capacity: 3, income: 7 } },
  buero: { name: 'Bürohaus', text: 'Glasfassade, viele Stockwerke, weite Sicht.', cost: 0, size: 4, hp: 2600, power: 0, buildTime: 1, sight: 16, height: 11, civil: { capacity: 12 } },
  laden: { name: 'Ladenzeile', text: 'Geschäfte unten, Wohnungen oben. Gute Deckung.', cost: 0, size: 4, hp: 1500, power: 0, buildTime: 1, sight: 10, height: 5, civil: { capacity: 8 } },
  tankstelle: { name: 'Tankstelle', text: 'Bringt Vorräte, solange sie besetzt ist. Brennt gut.', cost: 0, size: 4, hp: 1000, power: 0, buildTime: 1, sight: 9, height: 4, civil: { capacity: 4, income: 5 } },
  altbau: { name: 'Altbau', text: 'Altes Stadthaus mit Ziegeldach, dicke Mauern.', cost: 0, size: 3, hp: 1700, power: 0, buildTime: 1, sight: 12, height: 6.5, civil: { capacity: 8 } },
  hotel: { name: 'Hotel', text: 'Viele Zimmer, viele Fenster. Platz für einen ganzen Trupp.', cost: 0, size: 4, hp: 2300, power: 0, buildTime: 1, sight: 14, height: 9, civil: { capacity: 14 } },
  glasturm: { name: 'Glasturm', text: 'Das höchste Haus der Stadt, von hier sieht man am weitesten.', cost: 0, size: 4, hp: 3000, power: 0, buildTime: 1, sight: 19, height: 15, civil: { capacity: 12 } },
  markthalle: { name: 'Markthalle', text: 'Bringt Vorräte, solange sie besetzt ist.', cost: 0, size: 4, hp: 1500, power: 0, buildTime: 1, sight: 10, height: 4, civil: { capacity: 6, income: 5 } },
  parkhaus: { name: 'Parkhaus', text: 'Beton auf vier Etagen, hält viel aus.', cost: 0, size: 4, hp: 3200, power: 0, buildTime: 1, sight: 12, height: 5.5, civil: { capacity: 12 } },
  hq: { name: 'Hauptquartier', text: 'Herz der Basis. Bildet Bulldozer aus.', cost: 2500, size: 7, scale: 1.66, hp: 3200, power: 6, buildTime: 24, apron: 3, sight: 13, height: 11.5 },
};

/** Alles, was man selbst bauen kann. */
export const BUILDING_TYPES = (Object.keys(BUILDINGS) as BuildingType[]).filter((t) => !BUILDINGS[t].civil);
/** Nicht mehr im Baumenü: Ihre Aufgaben haben Wachturm, Panzerabwehr und Flugabwehr übernommen. In Missionen können sie noch stehen. */
export const RETIRED_BUILDINGS: ReadonlySet<BuildingType> = new Set(['luftabwehr', 'raketen', 'schnellfeuer', 'warnturm']);
export const CIVIL_TYPES = (Object.keys(BUILDINGS) as BuildingType[]).filter((t) => BUILDINGS[t].civil) as CivilType[];
