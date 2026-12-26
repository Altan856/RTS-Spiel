import type { Armor, WeaponDef } from './weapons';

export type UnitType = 'bulldozer' | 'schuetze' | 'rakete' | 'fuchs' | 'bulle' | 'sammler' | 'haubitze' | 'falke' | 'koloss' | 'adler' | 'hagel' | 'stachel' | 'sperber' | 'habicht' | 'drohne' | 'walze' | 'technical'
  | 'scharfschuetze' | 'pionier' | 'sanitaeter' | 'moerser' | 'kommando' | 'transporter' | 'lastenheli' | 'taifun'
  | 'patrouille' | 'zerstoerer' | 'kreuzer' | 'landungsboot' | 'traeger' | 'bordjet';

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
  builtAt: 'hq' | 'kaserne' | 'fabrik' | 'flugfeld' | 'werft';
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
  /** Höchstzahl je Seite. */
  limit?: number;
  /** Trägt so viele Soldaten. `fire`: Sie schießen von dort aus. */
  carries?: { room: number; fire?: boolean };
  /** Heilt Soldaten im Umkreis: Radius und Lebenspunkte je Sekunde. */
  heals?: { radius: number; perSecond: number };
  /** Nimmt feindliche Gebäude ein, Sekunden bis dahin. */
  captures?: number;
  /** Flugzeugträger: Bordjets, die er selbst startet und ersetzt. Reichweite, in der er sie einsetzt, und Sekunden je Ersatz. */
  squadron?: { type: UnitType; count: number; range: number; every: number };
  /** Gehört fest zu einem Schiff, lässt sich nicht einzeln bauen oder wählen. */
  crew?: boolean;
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
  technical: {
    name: 'Kampfwagen', text: 'Pick-up mit Raketenwerfer auf der Ladefläche. Billig, sehr schnell, dünnes Blech.', cost: 540, buildTime: 7, hp: 160, speed: 12.5, radius: 1.3, body: { width: 2.4, length: 4.6 },
    armor: 'vehicle', builtAt: 'fabrik', special: true, sight: 12, turnRate: 5, aimRate: 4.5,
    weapon: { kind: 'rocket', damage: 30, cooldown: 1.2, range: 14, muzzle: { forward: 0.9, height: 2.35, side: 0.3 } },
  },
  scharfschuetze: {
    name: 'Scharfschütze', text: 'Schaltet Soldaten aus großer Entfernung mit einem Schuss aus. Fast wirkungslos gegen Fahrzeuge.', cost: 450, buildTime: 9, hp: 60, speed: 4.4, radius: 0.7, body: { width: 0.85, length: 0.85 },
    armor: 'infantry', builtAt: 'kaserne', sight: 15, aimRate: 8,
    weapon: { kind: 'sniper', damage: 70, cooldown: 2.8, range: 23, muzzle: { forward: 1.5, height: 1.67 } },
  },
  moerser: {
    name: 'Mörsertrupp', text: 'Leichte Artillerie zu Fuß. Trifft Gruppen und Stellungen über Hindernisse hinweg.', cost: 400, buildTime: 8, hp: 75, speed: 4, radius: 0.7, body: { width: 0.95, length: 0.95 },
    armor: 'infantry', builtAt: 'kaserne', sight: 10, aimRate: 6,
    weapon: { kind: 'mortar', damage: 42, cooldown: 3, range: 21, minRange: 5, splash: 2.8, spread: 1.8, stationary: true, muzzle: { forward: 0.7, height: 1.5 } },
  },
  sanitaeter: {
    name: 'Sanitäter', text: 'Heilt alle Soldaten in seiner Nähe. Trägt keine Waffe.', cost: 300, buildTime: 7, hp: 80, speed: 5.2, radius: 0.7, body: { width: 0.85, length: 0.85 },
    armor: 'infantry', builtAt: 'kaserne', sight: 9, heals: { radius: 8, perSecond: 7 },
  },
  pionier: {
    name: 'Pionier', text: 'Nimmt feindliche Gebäude ein: Gebäude rechtsklicken. Danach gehört es dir.', cost: 500, buildTime: 10, hp: 75, speed: 4.8, radius: 0.7, body: { width: 0.85, length: 0.85 },
    armor: 'infantry', builtAt: 'kaserne', sight: 9, captures: 7,
  },
  kommando: {
    name: 'Kommandosoldat', text: 'Elitekämpfer mit schwerem Gewehr. Stark gegen alles am Boden, nur einer erlaubt.', cost: 1500, buildTime: 20, hp: 260, speed: 6.2, radius: 0.7, body: { width: 0.85, length: 0.85 },
    armor: 'infantry', builtAt: 'kaserne', requires: 'labor', limit: 1, sight: 14, aimRate: 14,
    weapon: { kind: 'cannon', damage: 34, cooldown: 0.42, range: 15, muzzle: { forward: 1.4, height: 1.67 } },
  },
  transporter: {
    name: 'Truppentransporter', text: 'Bringt sechs Soldaten geschützt nach vorn. Sie schießen aus den Luken.', cost: 700, buildTime: 9, hp: 420, speed: 9.5, radius: 1.7, body: { width: 3, length: 5.6 },
    armor: 'vehicle', builtAt: 'fabrik', sight: 11, turnRate: 3.6, acceleration: 4, aimRate: 4.5, carries: { room: 6, fire: true },
    weapon: { kind: 'mg', damage: 7, cooldown: 0.2, range: 12, muzzle: { forward: 1.0, height: 2.75 } },
  },
  taifun: {
    name: 'Taifun', text: 'Verschießt einzelne schwere Raketen über die halbe Karte. Lädt lange nach.', cost: 1900, buildTime: 20, hp: 220, speed: 4.6, radius: 1.9, body: { width: 3.2, length: 6.8 },
    armor: 'vehicle', builtAt: 'fabrik', requires: 'labor', limit: 4, sight: 9, turnRate: 2, aimRate: 1.4, heavyTurret: { acceleration: 3, tolerance: 0.12 },
    weapon: { kind: 'ballistic', damage: 330, cooldown: 15, range: 48, minRange: 14, splash: 6.5, spread: 3, stationary: true, muzzle: { forward: 1.2, height: 3.6 } },
  },
  lastenheli: {
    name: 'Transporthubschrauber', text: 'Fliegt acht Soldaten über jedes Hindernis. Sie seilen sich am Ziel ab.', cost: 1000, buildTime: 13, hp: 380, speed: 11, radius: 2.1, body: { width: 8, length: 9 },
    armor: 'air', builtAt: 'flugfeld', sight: 12, turnRate: 2.6, carries: { room: 8 },
  },
  patrouille: {
    name: 'Patrouillenboot', text: 'Schnelles Boot mit Gatling. Gut gegen Flugzeuge und Soldaten am Ufer.', cost: 600, buildTime: 8, hp: 340, speed: 10.5, radius: 1.9, body: { width: 2.7, length: 7.6 },
    armor: 'ship', builtAt: 'werft', sight: 13, turnRate: 1.9, acceleration: 2, aimRate: 5,
    weapon: { kind: 'gatling', damage: 9, cooldown: 0.11, range: 17, muzzle: { forward: 1.3, height: 2.4, side: 0.12 } },
  },
  zerstoerer: {
    name: 'Zerstörer', text: 'Kriegsschiff mit schnellem Geschütz. Beherrscht die See und beschießt die Küste.', cost: 1500, buildTime: 16, hp: 1150, speed: 7.6, radius: 3, body: { width: 4.2, length: 13.6 },
    armor: 'ship', builtAt: 'werft', sight: 14, turnRate: 1.05, acceleration: 1.3, aimRate: 2, heavyTurret: { acceleration: 6, tolerance: 0.1 },
    weapon: { kind: 'cannon', damage: 84, cooldown: 1.35, range: 23, splash: 1.6, muzzle: { forward: 2.9, height: 3.2 } },
  },
  kreuzer: {
    name: 'Raketenkreuzer', text: 'Feuert Raketensalven weit ins Land. Braucht Geleitschutz.', cost: 2400, buildTime: 22, hp: 1300, speed: 6.2, radius: 3.4, body: { width: 4.8, length: 15.6 },
    armor: 'ship', builtAt: 'werft', requires: 'labor', sight: 13, turnRate: 0.85, acceleration: 1, aimRate: 1.6, heavyTurret: { acceleration: 4, tolerance: 0.1 },
    weapon: { kind: 'salvo', damage: 62, cooldown: 7.5, range: 42, minRange: 9, splash: 3.4, spread: 4.5, burst: { count: 10, interval: 0.2 }, muzzle: { forward: 0.6, height: 3.8, side: 0.7 } },
  },
  landungsboot: {
    name: 'Landungsboot', text: 'Setzt zehn Soldaten an jeder Küste ab.', cost: 700, buildTime: 9, hp: 560, speed: 8.4, radius: 2.5, body: { width: 4, length: 8.8 },
    armor: 'ship', builtAt: 'werft', sight: 11, turnRate: 1.5, acceleration: 1.8, carries: { room: 10 },
  },
  traeger: {
    name: 'Flugzeugträger', text: 'Schwimmender Flughafen mit vier eigenen Jets, die er selbst ersetzt.', cost: 4200, buildTime: 34, hp: 3200, speed: 5, radius: 5.5, body: { width: 8.6, length: 25 },
    armor: 'ship', builtAt: 'werft', requires: 'labor', limit: 2, sight: 16, turnRate: 0.5, acceleration: 0.7, aimRate: 4,
    weapon: { kind: 'gatling', damage: 10, cooldown: 0.11, range: 17, muzzle: { forward: 1, height: 5.2, side: 0.12 } },
    squadron: { type: 'bordjet', count: 4, range: 56, every: 16 },
  },
  bordjet: {
    name: 'Bordjet', text: 'Startet vom Flugzeugträger, wirft Raketen ab und landet wieder an Deck.', cost: 0, buildTime: 1, hp: 210, speed: 23, radius: 1.5, body: { width: 4, length: 5 },
    armor: 'air', builtAt: 'werft', crew: true, sight: 12, turnRate: 2.2, jet: { ammo: 2, reloadSeconds: 5 },
    weapon: { kind: 'missile', damage: 95, cooldown: 0.5, range: 17, muzzle: { forward: 1.6, height: 0, side: 0.8 } },
  },
};

export const UNIT_TYPES = Object.keys(UNITS) as UnitType[];

/** Flugzeuge und Hubschrauber haben eine eigene Karte in der Leiste. */
export const isAircraft = (type: UnitType): boolean => UNITS[type].armor === 'air';
export const isShip = (type: UnitType): boolean => UNITS[type].armor === 'ship';
