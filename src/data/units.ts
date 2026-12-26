import type { Armor, WeaponDef } from './weapons';

export type UnitType = 'bulldozer' | 'schuetze' | 'rakete' | 'fuchs' | 'bulle' | 'sammler' | 'haubitze' | 'falke' | 'koloss' | 'adler' | 'hagel' | 'stachel' | 'sperber' | 'habicht' | 'drohne' | 'walze';

export interface UnitDef {
  name: string;
  /** Erklärung in einem Satz, für die Karte im Pult. */
  text: string;
  cost: number;
  /** Bauzeit in Sekunden. */
  buildTime: number;
  hp: number;
  speed: number;
  /** Grober Trefferradius. */
  radius: number;
  /** Umriss am Boden: Breite und Länge. Damit stehen Einheiten nie ineinander. */
  body: { width: number; length: number };
  armor: Exclude<Armor, 'building'>;
  /** Gebäude, in dem die Einheit entsteht. */
  builtAt: 'hq' | 'kaserne' | 'fabrik' | 'flugfeld';
  /** Zusätzlich nötiges Gebäude. */
  requires?: 'labor';
  /** Sichtweite in Kartenzellen. */
  sight: number;
  /** Wendegeschwindigkeit. Ohne Angabe dreht die Einheit sofort (Infanterie). */
  turnRate?: number;
  /** Wie schnell die Höchstgeschwindigkeit erreicht wird. Kleiner ist träger, ohne Angabe 5. */
  acceleration?: number;
  /** Höchste Drehgeschwindigkeit der Waffe. */
  aimRate?: number;
  /** Träger Turm, der erst Schwung holen und wieder abbremsen muss. Schießt erst, wenn er so genau zielt. */
  heavyTurret?: { acceleration: number; tolerance: number };
  weapon?: WeaponDef;
  /** Kampfjet: Schuss je Einsatz und Sekunden zum Nachladen je Schuss. Braucht einen Stellplatz am Flughafen. */
  jet?: { ammo: number; reloadSeconds: number };
  /** Gibt es nur bei einem bestimmten General oder Land, siehe `generals.ts` und `countries.ts`. */
  special?: boolean;
}

export const UNITS: Record<UnitType, UnitDef> = {
  bulldozer: {
    name: 'Bulldozer', text: 'Errichtet Gebäude und setzt Baustellen fort.', cost: 600, buildTime: 10, hp: 420, speed: 7, radius: 1.7, body: { width: 3.2, length: 5.2 },
    armor: 'vehicle', builtAt: 'hq', sight: 8, turnRate: 2.8, acceleration: 3.5,
  },
  schuetze: {
    name: 'Schütze', text: 'Billige Infanterie. Stark gegen Soldaten, besetzt Häuser.', cost: 100, buildTime: 4, hp: 70, speed: 5, radius: 0.7, body: { width: 0.85, length: 0.85 },
    armor: 'infantry', builtAt: 'kaserne', sight: 9,
    aimRate: 12,
    weapon: { kind: 'mg', damage: 7, cooldown: 0.4, range: 11, muzzle: { forward: 1.3, height: 1.67 } },
  },
  rakete: {
    name: 'Raketentrupp', text: 'Gut gegen Panzer und Flugzeuge, schwach gegen Soldaten.', cost: 250, buildTime: 6, hp: 65, speed: 4.6, radius: 0.7, body: { width: 0.85, length: 0.85 },
    armor: 'infantry', builtAt: 'kaserne', sight: 9,
    aimRate: 12,
    weapon: { kind: 'rocket', damage: 36, cooldown: 2.3, range: 14, muzzle: { forward: 1.4, height: 1.6 } },
  },
  fuchs: {
    name: 'Fuchs', text: 'Schneller Spähwagen mit MG. Jagt Infanterie und Sammler.', cost: 450, buildTime: 7, hp: 190, speed: 11, radius: 1.3, body: { width: 2.5, length: 4.3 },
    armor: 'vehicle', builtAt: 'fabrik', sight: 12, turnRate: 5, aimRate: 4.5,
    weapon: { kind: 'mg', damage: 8, cooldown: 0.17, range: 12, muzzle: { forward: 1.0, height: 2.09 } },
  },
  bulle: {
    name: 'Bulle', text: 'Kampfpanzer für jede Lage. Vorn stärker gepanzert als hinten.', cost: 800, buildTime: 10, hp: 440, speed: 6.4, radius: 1.85, body: { width: 3.5, length: 5.1 },
    armor: 'vehicle', builtAt: 'fabrik', sight: 10, turnRate: 2.6, acceleration: 3,
    aimRate: 3.4, heavyTurret: { acceleration: 11, tolerance: 0.12 },
    weapon: { kind: 'cannon', damage: 56, cooldown: 1.7, range: 13, muzzle: { forward: 3.9, height: 1.73 } },
  },
  sammler: {
    name: 'Sammler', text: 'Holt Kupfer und bringt es zur Raffinerie.', cost: 900, buildTime: 12, hp: 500, speed: 7, radius: 1.7, body: { width: 3.0, length: 5.9 },
    armor: 'vehicle', builtAt: 'fabrik', sight: 7, turnRate: 3,
  },
  haubitze: {
    name: 'Haubitze', text: 'Beschießt Gebäude aus großer Entfernung. Wehrlos im Nahkampf.', cost: 1000, buildTime: 13, hp: 180, speed: 4.8, radius: 1.7, body: { width: 3.5, length: 5.2 },
    armor: 'vehicle', builtAt: 'fabrik', requires: 'labor', sight: 9, turnRate: 2, aimRate: 2.4, heavyTurret: { acceleration: 6, tolerance: 0.12 },
    weapon: {
      kind: 'artillery', damage: 85, cooldown: 4.4, range: 27, minRange: 7, splash: 3.6, spread: 2.4, stationary: true,
      muzzle: { forward: 4.1, height: 4 },
    },
  },
  falke: {
    name: 'Falke', text: 'Hubschrauber mit Raketen gegen Fahrzeuge.', cost: 1100, buildTime: 14, hp: 210, speed: 11.5, radius: 1.6, body: { width: 7.0, length: 7.0 },
    armor: 'air', builtAt: 'flugfeld', requires: 'labor', sight: 13, turnRate: 3.4, aimRate: 4.5,
    weapon: {
      kind: 'missile', damage: 34, cooldown: 1.1, range: 13,
      muzzle: { forward: 0.6, height: 0, side: 1.4 },
    },
  },
  koloss: {
    name: 'Koloss', text: 'Schwerer Panzer mit zwei Rohren. Langsam, aber kaum zu stoppen.', cost: 1800, buildTime: 19, hp: 1050, speed: 4.4, radius: 2.3, body: { width: 4.3, length: 6.5 },
    armor: 'vehicle', builtAt: 'fabrik', requires: 'labor', special: true, sight: 10, turnRate: 1.9, acceleration: 2.2,
    aimRate: 2.4, heavyTurret: { acceleration: 7, tolerance: 0.12 },
    weapon: { kind: 'cannon', damage: 68, cooldown: 0.95, range: 14, muzzle: { forward: 4.9, height: 2.2, side: 0.42 } },
  },
  adler: {
    name: 'Adler', text: 'Schwerer Kampfhubschrauber mit Raketensalven.', cost: 1550, buildTime: 17, hp: 520, speed: 9.5, radius: 2, body: { width: 8.2, length: 8.2 },
    armor: 'air', builtAt: 'flugfeld', requires: 'labor', special: true, sight: 13, turnRate: 2.6, aimRate: 3.6,
    weapon: {
      kind: 'missile', damage: 44, cooldown: 0.75, range: 14.5,
      muzzle: { forward: 0.8, height: -0.1, side: 1.9 },
    },
  },
  hagel: {
    name: 'Hagel', text: 'Verschießt eine ganze Raketensalve über weite Strecken.', cost: 1500, buildTime: 17, hp: 240, speed: 5, radius: 1.8, body: { width: 3.2, length: 6.3 },
    armor: 'vehicle', builtAt: 'fabrik', requires: 'labor', special: true, sight: 9, turnRate: 2.2, aimRate: 1.8,
    heavyTurret: { acceleration: 5, tolerance: 0.14 },
    weapon: {
      kind: 'salvo', damage: 40, cooldown: 7.5, range: 31, minRange: 9, splash: 3.2, spread: 6, stationary: true,
      burst: { count: 10, interval: 0.17 }, muzzle: { forward: 1.2, height: 3.5, side: 0.5 },
    },
  },
  stachel: {
    name: 'Stachel', text: 'Flugabwehrpanzer. Auch gut gegen Infanterie.', cost: 700, buildTime: 9, hp: 270, speed: 8, radius: 1.6, body: { width: 3.2, length: 5.1 },
    armor: 'vehicle', builtAt: 'fabrik', sight: 12, turnRate: 3, acceleration: 3.5, aimRate: 5,
    weapon: { kind: 'gatling', damage: 8, cooldown: 0.13, range: 16, muzzle: { forward: 2.3, height: 2.3, side: 0.75 } },
  },
  sperber: {
    name: 'Sperber', text: 'Schneller Jäger mit Raketen gegen Luft und Boden. Lädt am Flughafen nach.', cost: 1200, buildTime: 13, hp: 230, speed: 25, radius: 1.6, body: { width: 4.4, length: 5.8 },
    armor: 'air', builtAt: 'flugfeld', sight: 14, turnRate: 1.9, jet: { ammo: 4, reloadSeconds: 2.2 },
    weapon: { kind: 'rocket', damage: 74, cooldown: 0.45, range: 19, muzzle: { forward: 1, height: -0.2, side: 1.2 } },
  },
  habicht: {
    name: 'Habicht', text: 'Bomber gegen Gebäude und Panzer. Lädt am Flughafen nach.', cost: 1400, buildTime: 15, hp: 280, speed: 21, radius: 1.6, body: { width: 4.8, length: 5.8 },
    armor: 'air', builtAt: 'flugfeld', requires: 'labor', sight: 13, turnRate: 1.6, jet: { ammo: 2, reloadSeconds: 6 },
    weapon: { kind: 'bomb', damage: 330, cooldown: 0.16, range: 15, splash: 5.2, spread: 2.4, muzzle: { forward: 0, height: 0 } },
  },
  drohne: {
    name: 'Kampfdrohne', text: 'Günstige, schnelle Drohne mit Lenkraketen.', cost: 650, buildTime: 8, hp: 110, speed: 13, radius: 1.2, body: { width: 4, length: 4 },
    armor: 'air', builtAt: 'flugfeld', special: true, sight: 15, turnRate: 4.2, aimRate: 5,
    weapon: { kind: 'missile', damage: 26, cooldown: 1.3, range: 13, muzzle: { forward: 0.6, height: -0.2, side: 0.9 } },
  },
  walze: {
    name: 'Feuerwalze', text: 'Flammenpanzer. Verbrennt Infanterie und räumt Häuser.', cost: 750, buildTime: 9, hp: 520, speed: 6.6, radius: 1.85, body: { width: 3.5, length: 5.1 },
    armor: 'vehicle', builtAt: 'fabrik', special: true, sight: 9, turnRate: 2.8, acceleration: 3.2, aimRate: 4,
    weapon: { kind: 'flame', damage: 10, cooldown: 0.2, range: 7.5, splash: 1.9, muzzle: { forward: 2.9, height: 1.72 } },
  },
};

export const UNIT_TYPES = Object.keys(UNITS) as UnitType[];

/** Flugzeuge und Hubschrauber haben eine eigene Karte in der Leiste. */
export const isAircraft = (type: UnitType): boolean => UNITS[type].armor === 'air';
