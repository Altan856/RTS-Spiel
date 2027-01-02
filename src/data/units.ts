import { AIRLIFT } from './airlift';
import { HEAVY, mainTurret, type MountDef, MOUNTS, shipBody, shipScale, shipWeapon } from './ships';
import { type Armor, damagePerSecond, type WeaponDef } from './weapons';

export type UnitType = 'bulldozer' | 'schuetze' | 'rakete' | 'fuchs' | 'bulle' | 'sammler' | 'haubitze' | 'falke' | 'koloss' | 'adler' | 'hagel' | 'stachel' | 'sperber' | 'habicht' | 'drohne' | 'walze' | 'technical'
  | 'scharfschuetze' | 'pionier' | 'sanitaeter' | 'moerser' | 'kommando' | 'offizier' | 'transporter' | 'lastenheli' | 'taifun' | 'kuppel' | 'schirm' | 'spaeher' | 'sprengwagen' | 'sturzdrohne' | 'sprengboot' | 'kamikaze'
  | 'patrouille' | 'zerstoerer' | 'kreuzer' | 'landungsboot' | 'schlachtschiff' | 'traeger' | 'bordjet' | 'langdrohne' | 'frachter' | 'glutwerfer' | 'lichtlanze' | 'wuestenjaeger' | 'donnerkeil' | 'bergpanzer' | 'railpanzer' | 'kampfgespann' | 'jaguar';

export interface UnitDef {
  name: string;
  /** Gattung, wenn der Name allein nichts verrät, dazu die Bedeutung des Namens. */
  role?: string;
  meaning?: string;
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
  /** So nah fährt sie heran, damit auch die kleineren Geschütze treffen. Sonst reicht die Reichweite der Hauptwaffe. */
  fightAt?: number;
  /** Schiffe: Lage des Hauptturms und wie weit er schwenkt. */
  pivot?: { side: number; forward: number; height: number; arc: number };
  /** Im Gefecht legt es sich so weit quer zum Ziel (Bogenmaß), dass alle Türme freies Schussfeld haben. */
  broadside?: number;
  /** Weitere Geschütze, die selbst zielen. */
  mounts?: readonly MountDef[];
  /** Kampfjet: Schuss je Einsatz und Sekunden zum Nachladen je Schuss. Braucht einen Stellplatz am Flughafen. */
  jet?: { ammo: number; reloadSeconds: number };
  /** Gibt es nur bei einem bestimmten General oder Land, siehe `generals.ts` und `countries.ts`. */
  special?: boolean;
  /** Höchstzahl je Seite. */
  limit?: number;
  /** Trägt so viele Soldaten. `fire`: Sie schießen von dort aus. */
  /** Unbemannt und nur einmal zu gebrauchen: explodiert am Ziel. `shot`: Anteil der Wirkung, wenn es vorher abgeschossen wird. */
  oneWay?: { damage: number; splash: number; shot: number };
  /** Starrflügler: kreist ohne Auftrag in diesem Bogen, mit diesem Anteil des Tempos. */
  loiter?: { radius: number; pace: number };
  /** Schwer zu orten: Waffen erfassen sie von selbst nur bis zu diesem Anteil ihrer Reichweite. */
  stealth?: number;
  /** Eigenes Radar: macht feindliche Flugzeuge in diesem Umkreis sichtbar. */
  radar?: number;
  /** Aufklärer: markiert Feinde in diesem Umkreis. */
  marks?: number;
  /** Einzelkämpfer: flüstert am Funk. */
  secret?: true;
  carries?: { room: number; fire?: boolean; /** Plätze, die ein Fahrzeug braucht. Ohne Angabe passen nur Soldaten hinein. */ vehicles?: number };
  /** Heilt Soldaten im Umkreis: Radius und Lebenspunkte je Sekunde. */
  heals?: { radius: number; perSecond: number };
  /** Führt Soldaten in der Nähe: Sie nehmen weniger Schaden und schießen schneller (Faktoren). */
  leads?: { radius: number; armour: number; haste: number };
  /** Nimmt feindliche Gebäude ein, Sekunden bis dahin. */
  captures?: number;
  /** Flugzeugträger: Bordjets, die er selbst startet und ersetzt. Reichweite, in der er sie einsetzt, und Sekunden je Ersatz. */
  squadron?: { type: UnitType; count: number; range: number; every: number; /** So viele kreisen ohne Auftrag als Schutz über dem Schiff. */ patrol: number };
  /** Transportflugzeug: kommt von selbst zum Transportflugplatz und setzt Truppen am Fallschirm ab. */
  hauler?: true;
  /** Gehört fest zu einem Schiff, lässt sich nicht einzeln bauen oder wählen. */
  crew?: boolean;
}

/** Bordkanone unter der Nase: sucht sich ihr Ziel selbst, während die Raketen auf etwas anderes gehen. */
const CHIN_GUN: MountDef = { at: [0, 1.6, -0.5], rest: 0, arc: 1.9, rate: 5, weapon: { kind: 'mg', damage: 5.5, cooldown: 0.12, range: 14, muzzle: { forward: 1.1, height: 0 } } };

/** MG auf dem Turm der Kampfpanzer: hält Soldaten fern, schwächer als ein Spähwagen. Die Kanone ist für Fahrzeuge und Gebäude da. */
const roofGun = (height: number, side = 0.45): MountDef => ({ at: [side, 0, height], rest: 0, arc: Math.PI, rate: 4, weapon: { kind: 'mg', damage: 5, cooldown: 0.3, range: 11, muzzle: { forward: 0.9, height: 0 } } });

export const UNITS: Record<UnitType, UnitDef> = {
  bulldozer: {
    name: 'Bulldozer', text: 'Errichtet Gebäude und setzt Baustellen fort.', cost: 480, buildTime: 10, hp: 420, speed: 7, radius: 1.7, body: { width: 3.2, length: 5.2 },
    armor: 'vehicle', builtAt: 'hq', sight: 8, turnRate: 2.8, acceleration: 3.5,
  },
  schuetze: {
    name: 'Schütze', text: 'Billige Infanterie. Stark gegen Soldaten, besetzt Häuser.', cost: 80, buildTime: 4, hp: 70, speed: 5, radius: 0.7, body: { width: 0.85, length: 0.85 },
    armor: 'infantry', builtAt: 'kaserne', sight: 9,
    aimRate: 12,
    weapon: { kind: 'mg', damage: 7, cooldown: 0.4, range: 11, muzzle: { forward: 1.3, height: 1.67 } },
  },
  rakete: {
    name: 'Raketentrupp', text: 'Gut gegen Panzer und Flugzeuge, schwach gegen Soldaten.', cost: 200, buildTime: 6, hp: 65, speed: 4.6, radius: 0.7, body: { width: 0.85, length: 0.85 },
    armor: 'infantry', builtAt: 'kaserne', sight: 9,
    aimRate: 12,
    weapon: { kind: 'rocket', damage: 36, cooldown: 2.3, range: 14, muzzle: { forward: 1.4, height: 1.6 } },
  },
  fuchs: {
    name: 'Fuchs', text: 'Schneller Spähwagen mit MG. Jagt Infanterie und Sammler.', cost: 360, buildTime: 7, hp: 190, speed: 11, radius: 1.3, body: { width: 2.5, length: 4.3 },
    armor: 'vehicle', builtAt: 'fabrik', sight: 12, turnRate: 5, aimRate: 4.5,
    weapon: { kind: 'mg', damage: 8, cooldown: 0.17, range: 12, muzzle: { forward: 1.0, height: 2.09 } },
  },
  bulle: {
    name: 'Bulle', text: 'Kampfpanzer für jede Lage. Vorn stärker gepanzert als hinten.', cost: 640, buildTime: 10, hp: 440, speed: 6.4, radius: 1.85, body: { width: 3.5, length: 5.1 },
    armor: 'vehicle', builtAt: 'fabrik', sight: 10, turnRate: 2.6, acceleration: 3,
    aimRate: 3.4, heavyTurret: { acceleration: 11, tolerance: 0.12 },
    weapon: { kind: 'cannon', damage: 56, cooldown: 1.7, range: 13, muzzle: { forward: 3.9, height: 1.73 } },
    mounts: [roofGun(2.55)],
  },
  sammler: {
    name: 'Sammler', text: 'Holt Vorräte und bringt sie zum Depot.', cost: 720, buildTime: 12, hp: 500, speed: 7, radius: 1.7, body: { width: 3.0, length: 5.9 },
    armor: 'vehicle', builtAt: 'fabrik', sight: 7, turnRate: 3,
  },
  haubitze: {
    name: 'Haubitze', text: 'Beschießt Gebäude aus großer Entfernung. Wehrlos im Nahkampf.', cost: 800, buildTime: 13, hp: 180, speed: 4.8, radius: 1.7, body: { width: 3.5, length: 5.2 },
    armor: 'vehicle', builtAt: 'fabrik', requires: 'labor', sight: 9, turnRate: 2, aimRate: 2.4, heavyTurret: { acceleration: 6, tolerance: 0.12 },
    weapon: {
      kind: 'artillery', damage: 85, cooldown: 4.4, range: 27, minRange: 7, splash: 3.6, spread: 2.4, stationary: true,
      muzzle: { forward: 4.1, height: 4 },
    },
  },
  falke: {
    name: 'Falke', text: 'Kampfhubschrauber: Vierersalven gegen Fahrzeuge, dazu eine Bordkanone gegen Soldaten.', cost: 880, buildTime: 14, hp: 290, speed: 12.5, radius: 1.6, body: { width: 7.0, length: 7.0 },
    armor: 'air', builtAt: 'flugfeld', requires: 'labor', sight: 13, turnRate: 3.4, aimRate: 4.5,
    weapon: {
      kind: 'missile', damage: 36, cooldown: 2.7, range: 17, splash: 1.8, burst: { count: 4, interval: 0.17 },
      muzzle: { forward: 0.6, height: 0, side: 1.4 },
    },
    mounts: [CHIN_GUN],
  },
  koloss: {
    name: 'Koloss', text: 'Schwerer Panzer mit zwei Rohren. Langsam, aber kaum zu stoppen.', cost: 1440, buildTime: 19, hp: 1050, speed: 4.4, radius: 2.3, body: { width: 4.3, length: 6.5 },
    armor: 'vehicle', builtAt: 'fabrik', requires: 'labor', special: true, sight: 10, turnRate: 1.9, acceleration: 2.2,
    aimRate: 2.4, heavyTurret: { acceleration: 7, tolerance: 0.12 },
    weapon: { kind: 'cannon', damage: 68, cooldown: 0.95, range: 14, muzzle: { forward: 4.9, height: 2.2, side: 0.42 } },
    mounts: [roofGun(3.1)],
  },
  adler: {
    name: 'Adler', text: 'Schwerer Kampfhubschrauber: Salven aus zehn Raketen pflügen ganze Gruppen um, die Bordkanone hält Soldaten fern.', cost: 1240, buildTime: 17, hp: 680, speed: 10.5, radius: 2, body: { width: 8.2, length: 8.2 },
    armor: 'air', builtAt: 'flugfeld', requires: 'labor', special: true, sight: 13, turnRate: 2.6, aimRate: 3.6,
    weapon: {
      kind: 'missile', damage: 38, cooldown: 4.4, range: 19, splash: 2.4, spread: 2.2, burst: { count: 10, interval: 0.12 },
      muzzle: { forward: 0.8, height: -0.1, side: 1.9 },
    },
    mounts: [{ ...CHIN_GUN, weapon: { ...CHIN_GUN.weapon, damage: 8 } }],
  },
  hagel: {
    name: 'Hagel', text: 'Verschießt eine ganze Raketensalve über weite Strecken.', cost: 1200, buildTime: 17, hp: 240, speed: 5, radius: 1.8, body: { width: 3.2, length: 6.3 },
    armor: 'vehicle', builtAt: 'fabrik', requires: 'labor', special: true, sight: 9, turnRate: 2.2, aimRate: 1.8,
    heavyTurret: { acceleration: 5, tolerance: 0.14 },
    weapon: {
      kind: 'salvo', damage: 40, cooldown: 7.5, range: 31, minRange: 9, splash: 3.2, spread: 6, stationary: true,
      burst: { count: 10, interval: 0.17 }, muzzle: { forward: 1.2, height: 3.5, side: 0.5 },
    },
  },
  stachel: {
    name: 'Stachel', text: 'Flugabwehrpanzer gegen Hubschrauber und Jäger, schießt auch fallende Bomben ab. Hoch fliegende Bomber erreicht er nicht. Auch gut gegen Infanterie.', cost: 560, buildTime: 9, hp: 270, speed: 8, radius: 1.6, body: { width: 3.2, length: 5.1 },
    armor: 'vehicle', builtAt: 'fabrik', sight: 12, turnRate: 3, acceleration: 3.5, aimRate: 5,
    weapon: { kind: 'gatling', damage: 8, cooldown: 0.13, range: 20, muzzle: { forward: 2.3, height: 2.3, side: 0.75 } },
  },
  sperber: {
    name: 'Sperber', text: 'Feuert in einem Überflug sechs Lenkraketen ab, jede sucht sich ihr eigenes Ziel. Stark gegen fahrende Panzer und alles in der Luft.', cost: 960, buildTime: 13, hp: 300, speed: 27, radius: 1.6, body: { width: 4.4, length: 5.8 },
    armor: 'air', builtAt: 'flugfeld', sight: 14, turnRate: 1.9, jet: { ammo: 6, reloadSeconds: 1.5 },
    weapon: { kind: 'rocket', damage: 88, cooldown: 0.17, range: 25, splash: 2.4, muzzle: { forward: 1, height: -0.2, side: 1.2 } },
  },
  habicht: {
    name: 'Habicht', text: 'Fliegt hoch, wo ihn nur Flugabwehr und Jäger erreichen, und wirft zwölf Gleitbomben schon weit vor dem Ziel. Zu mehreren stören sie das Radar, begleitende Jäger lenken die Flugabwehr ab. Über Gruppen legt er einen Bombenteppich und hält dabei vor. Wer nach dem Abwurf abbiegt, entkommt. Trifft keine Flugzeuge.', cost: 1120, buildTime: 15, hp: 340, speed: 21, radius: 1.6, body: { width: 4.8, length: 5.8 },
    armor: 'air', builtAt: 'flugfeld', requires: 'labor', sight: 13, turnRate: 1.6, jet: { ammo: 12, reloadSeconds: 1 },
    weapon: { kind: 'bomb', damage: 55, cooldown: 0.05, range: 15, splash: 6, spread: 1.8, muzzle: { forward: 0, height: 0 } },
  },
  drohne: {
    name: 'Kampfdrohne', text: 'Günstige, schnelle Drohne mit Lenkraketen.', cost: 520, buildTime: 8, hp: 110, speed: 13, radius: 1.2, body: { width: 4, length: 4 },
    armor: 'air', builtAt: 'flugfeld', special: true, sight: 15, turnRate: 4.2, aimRate: 5,
    weapon: { kind: 'missile', damage: 26, cooldown: 1.3, range: 13, muzzle: { forward: 0.6, height: -0.2, side: 0.9 } },
  },
  walze: {
    name: 'Feuerwalze', text: 'Flammenpanzer. Verbrennt Infanterie und räumt Häuser.', cost: 600, buildTime: 9, hp: 520, speed: 6.6, radius: 1.85, body: { width: 3.5, length: 5.1 },
    armor: 'vehicle', builtAt: 'fabrik', special: true, sight: 9, turnRate: 2.8, acceleration: 3.2, aimRate: 4,
    weapon: { kind: 'flame', damage: 10, cooldown: 0.2, range: 7.5, splash: 1.9, muzzle: { forward: 2.9, height: 1.72 } },
  },
  technical: {
    name: 'Kampfwagen', text: 'Pick-up mit Raketenwerfer auf der Ladefläche. Billig, sehr schnell, dünnes Blech.', cost: 430, buildTime: 7, hp: 160, speed: 12.5, radius: 1.3, body: { width: 2.4, length: 4.6 },
    armor: 'vehicle', builtAt: 'fabrik', special: true, sight: 12, turnRate: 5, aimRate: 4.5,
    weapon: { kind: 'rocket', damage: 30, cooldown: 1.2, range: 14, muzzle: { forward: 0.9, height: 2.35, side: 0.3 } },
  },
  sprengwagen: {
    name: 'Sprengwagen', text: 'Ferngesteuerter Kleinlaster voller Sprengstoff, niemand sitzt darin. Rast ins Ziel und reißt alles im Umkreis mit. Geht auch hoch, wenn er beschossen wird, also halt ihn von deinen eigenen Leuten fern.', cost: 450, buildTime: 8, hp: 170, speed: 12.5, radius: 1.3, body: { width: 2.3, length: 4.5 },
    armor: 'vehicle', builtAt: 'fabrik', special: true, sight: 9, turnRate: 4.6, aimRate: 6, oneWay: { damage: 430, splash: 7.5, shot: 0.6 },
    weapon: { kind: 'ballistic', damage: 430, cooldown: 1, range: 4.2, splash: 7.5, muzzle: { forward: 0, height: 1 } },
  },
  langdrohne: {
    name: 'Langstreckendrohne', text: 'Kreist hoch über dem Feld, sieht sehr weit und trifft aus großer Entfernung.', cost: 680, buildTime: 10, hp: 130, speed: 12, radius: 1.5, body: { width: 6, length: 4 },
    armor: 'air', builtAt: 'flugfeld', special: true, sight: 20, loiter: { radius: 5.5, pace: 0.45 }, turnRate: 2.4, aimRate: 4,
    weapon: { kind: 'missile', damage: 52, cooldown: 2.5, range: 20, muzzle: { forward: 0.4, height: -0.3, side: 1 } },
  },
  glutwerfer: {
    name: 'Glutwerfer', text: 'Panzer mit 24 Brandraketen. Vernichtet auf mittlere Entfernung alles in einem Umkreis.', cost: 1360, buildTime: 17, hp: 560, speed: 5.6, radius: 2, body: { width: 3.6, length: 5.6 },
    armor: 'vehicle', builtAt: 'fabrik', requires: 'labor', special: true, sight: 10, turnRate: 2.2, acceleration: 2.4, aimRate: 1.5, heavyTurret: { acceleration: 3, tolerance: 0.12 },
    weapon: { kind: 'salvo', damage: 34, cooldown: 8.5, range: 24, minRange: 6, splash: 3.6, spread: 5, burst: { count: 12, interval: 0.15 }, muzzle: { forward: 0.7, height: 2.7 } },
  },
  lichtlanze: {
    name: 'Lichtlanze', text: 'Radpanzer mit Hochenergielaser. Holt Flugzeuge und Hubschrauber vom Himmel, blendet auch Fahrzeuge.', cost: 920, buildTime: 12, hp: 420, speed: 7.8, radius: 1.8, body: { width: 3.2, length: 6 },
    armor: 'vehicle', builtAt: 'fabrik', special: true, sight: 13, turnRate: 2.8, acceleration: 3.5, aimRate: 5,
    weapon: { kind: 'laser', damage: 4.6, cooldown: 0.1, range: 20, muzzle: { forward: 0.35, height: 2.57 } },
  },
  wuestenjaeger: {
    name: 'Wüstenjäger', text: 'Sehr schneller Buggy mit schweren Panzerabwehrraketen. Zuschlagen und verschwinden.', cost: 560, buildTime: 8, hp: 180, speed: 13.5, radius: 1.35, body: { width: 2.6, length: 4.3 },
    armor: 'vehicle', builtAt: 'fabrik', special: true, sight: 13, turnRate: 5, aimRate: 4.5,
    weapon: { kind: 'missile', damage: 58, cooldown: 2.2, range: 17, muzzle: { forward: 0.5, height: 2.17, side: 0.45 } },
  },
  donnerkeil: {
    name: 'Donnerkeil', text: 'Lastwagen mit Überschallraketen. Jeder Treffer reißt ein Loch in Gebäude, Panzer und Schiffe.', cost: 1320, buildTime: 16, hp: 260, speed: 6, radius: 1.9, body: { width: 3.1, length: 7 },
    armor: 'vehicle', builtAt: 'fabrik', requires: 'labor', special: true, sight: 11, turnRate: 2.1, aimRate: 1.8, heavyTurret: { acceleration: 3, tolerance: 0.12 },
    weapon: { kind: 'missile', damage: 230, cooldown: 7.4, speed: 58, range: 33, minRange: 8, splash: 3, muzzle: { forward: 0.8, height: 2.95, side: 0.5 } },
  },
  bergpanzer: {
    name: 'Bergpanzer', text: 'Leichter Kampfpanzer mit Ladeautomatik: flink und mit doppelter Feuerrate.', cost: 720, buildTime: 10, hp: 360, speed: 8.6, radius: 1.75, body: { width: 3.2, length: 4.8 },
    armor: 'vehicle', builtAt: 'fabrik', special: true, sight: 11, turnRate: 3.2, acceleration: 4.2, aimRate: 4.2, heavyTurret: { acceleration: 14, tolerance: 0.12 },
    weapon: { kind: 'cannon', damage: 34, cooldown: 0.8, range: 13.5, muzzle: { forward: 3.5, height: 1.68 } },
    mounts: [roofGun(2.4)],
  },
  railpanzer: {
    name: 'Railgun-Panzer', text: 'Elektromagnetische Kanone. Durchschlägt jede Panzerung und trifft sogar Flugzeuge.', cost: 1440, buildTime: 17, hp: 560, speed: 5.8, radius: 2, body: { width: 3.6, length: 5.6 },
    armor: 'vehicle', builtAt: 'fabrik', requires: 'labor', special: true, sight: 11, turnRate: 2.2, acceleration: 2.4, aimRate: 2.2, heavyTurret: { acceleration: 6, tolerance: 0.1 },
    weapon: { kind: 'railgun', damage: 135, cooldown: 4.2, range: 21, muzzle: { forward: 3.95, height: 1.72 } },
    mounts: [roofGun(2.5)],
  },
  kampfgespann: {
    name: 'Kampfgespann', text: 'Motorrad mit Beiwagen und schwerem MG. Billig, sehr schnell, am besten im Schwarm.', cost: 260, buildTime: 4.5, hp: 110, speed: 15, radius: 1, body: { width: 1.9, length: 2.7 },
    armor: 'vehicle', builtAt: 'fabrik', special: true, sight: 13, turnRate: 6, aimRate: 6,
    weapon: { kind: 'mg', damage: 9, cooldown: 0.16, range: 12, muzzle: { forward: 1, height: 1.28 } },
  },
  jaguar: {
    name: 'Jaguar', text: 'Achtrad-Jagdpanzer: schnell auf jeder Straße, lange Kanone, wenig Panzerung.', cost: 780, buildTime: 11, hp: 380, speed: 9.4, radius: 1.85, body: { width: 3.1, length: 6 },
    armor: 'vehicle', builtAt: 'fabrik', special: true, sight: 12, turnRate: 2.9, acceleration: 4, aimRate: 3.4, heavyTurret: { acceleration: 10, tolerance: 0.12 },
    weapon: { kind: 'cannon', damage: 62, cooldown: 1.75, range: 15.5, muzzle: { forward: 3.6, height: 2.12 } },
    mounts: [roofGun(2.85)],
  },
  scharfschuetze: {
    name: 'Scharfschütze', text: 'Schaltet Soldaten aus großer Entfernung mit einem Schuss aus. Fast wirkungslos gegen Fahrzeuge.', cost: 360, buildTime: 9, hp: 60, speed: 4.4, radius: 0.7, body: { width: 0.85, length: 0.85 },
    armor: 'infantry', secret: true, builtAt: 'kaserne', sight: 15, aimRate: 8,
    weapon: { kind: 'sniper', damage: 70, cooldown: 2.8, range: 23, muzzle: { forward: 1.5, height: 1.67 } },
  },
  moerser: {
    name: 'Mörsertrupp', text: 'Leichte Artillerie zu Fuß. Trifft Gruppen und Stellungen über Hindernisse hinweg.', cost: 320, buildTime: 8, hp: 75, speed: 4, radius: 0.7, body: { width: 0.95, length: 0.95 },
    armor: 'infantry', builtAt: 'kaserne', sight: 10, aimRate: 6,
    weapon: { kind: 'mortar', damage: 42, cooldown: 3, range: 21, minRange: 5, splash: 2.8, spread: 1.8, stationary: true, muzzle: { forward: 0.7, height: 1.5 } },
  },
  sanitaeter: {
    name: 'Sanitäter', text: 'Heilt alle Soldaten in seiner Nähe. Trägt keine Waffe.', cost: 240, buildTime: 7, hp: 80, speed: 5.2, radius: 0.7, body: { width: 0.85, length: 0.85 },
    armor: 'infantry', builtAt: 'kaserne', sight: 9, heals: { radius: 8, perSecond: 7 },
  },
  pionier: {
    name: 'Pionier', text: 'Nimmt feindliche Gebäude ein: Gebäude rechtsklicken. Danach gehört es dir.', cost: 400, buildTime: 10, hp: 75, speed: 4.8, radius: 0.7, body: { width: 0.85, length: 0.85 },
    armor: 'infantry', builtAt: 'kaserne', sight: 9, captures: 7,
  },
  offizier: {
    name: 'Commander', text: 'Führt Soldaten: In seiner Nähe halten sie mehr aus und schießen schneller.', cost: 260, buildTime: 7, hp: 150, speed: 5.4, radius: 0.7, body: { width: 0.85, length: 0.85 },
    armor: 'infantry', builtAt: 'kaserne', sight: 13, aimRate: 12, leads: { radius: 10, armour: 0.82, haste: 1.15 },
    weapon: { kind: 'mg', damage: 9, cooldown: 0.24, range: 11, muzzle: { forward: 0.85, height: 1.67 } },
  },
  kommando: {
    name: 'Kommando', text: 'Elitekämpfer mit schwerem Gewehr. Stark gegen alles am Boden, nur einer erlaubt.', cost: 1200, buildTime: 20, hp: 260, speed: 6.2, radius: 0.7, body: { width: 0.85, length: 0.85 },
    armor: 'infantry', secret: true, builtAt: 'kaserne', requires: 'labor', limit: 1, sight: 14, aimRate: 14,
    weapon: { kind: 'cannon', damage: 34, cooldown: 0.42, range: 15, muzzle: { forward: 1.4, height: 1.67 } },
    mounts: [{ at: [0, 0, 1.67], rest: 0, arc: 1.2, rate: 14, weapon: { kind: 'mg', damage: 5, cooldown: 0.3, range: 15, muzzle: { forward: 1.4, height: 0 } } }],
  },
  transporter: {
    name: 'Truppentransporter', text: 'Bringt sechs Soldaten geschützt nach vorn. Sie schießen aus den Luken.', cost: 560, buildTime: 9, hp: 420, speed: 9.5, radius: 1.7, body: { width: 3, length: 5.6 },
    armor: 'vehicle', builtAt: 'fabrik', sight: 11, turnRate: 3.6, acceleration: 4, aimRate: 4.5, carries: { room: 6, fire: true },
    weapon: { kind: 'mg', damage: 7, cooldown: 0.2, range: 12, muzzle: { forward: 1.0, height: 2.75 } },
  },
  taifun: {
    name: 'Taifun', text: 'Verschießt einzelne schwere Raketen über die halbe Karte. Lädt lange nach.', cost: 1520, buildTime: 20, hp: 220, speed: 4.6, radius: 1.9, body: { width: 3.2, length: 6.8 },
    armor: 'vehicle', builtAt: 'fabrik', requires: 'labor', limit: 4, sight: 9, turnRate: 2, aimRate: 1.4, heavyTurret: { acceleration: 3, tolerance: 0.12 },
    weapon: { kind: 'ballistic', damage: 330, cooldown: 15, range: 48, minRange: 14, splash: 6.5, spread: 3, stationary: true, muzzle: { forward: 1.2, height: 3.6 } },
  },
  kuppel: {
    name: 'Kuppel', text: 'Fahrbare Fernabwehr: holt Flugzeuge und alle Raketen vom Himmel, auch Atom- und Hyperschallraketen, lange bevor sie da sind, und sieht sie mit eigenem Radar kommen. Schießt nur im Stehen, wehrlos gegen Bodentruppen.', cost: 1700, buildTime: 20, hp: 340, speed: 5, radius: 1.9, body: { width: 3.2, length: 6.8 },
    armor: 'vehicle', builtAt: 'fabrik', requires: 'labor', limit: 8, sight: 10, turnRate: 2, aimRate: 1.6, heavyTurret: { acceleration: 3, tolerance: 0.2 }, radar: 66,
    weapon: { kind: 'sam', damage: 300, cooldown: 7.5, range: 86, sure: 66, speed: 66, burst: { count: 4, interval: 0.4 }, fan: true, seeker: 0.35, stationary: true, muzzle: { forward: -2.4, height: 6.4, side: 0.5 } },
  },
  schirm: {
    name: 'Hagelfänger', role: 'Raketenabwehr', text: 'Fährt mit der Armee und schießt Raketen, Salven und Fernraketen mit einer sechsläufigen Kanone aus der Luft, auch während der Fahrt. Gegen wenige Werfer hilft er sehr, eine große Salve schwächen mehrere zusammen nur ab. Sein Magazin ist schnell leer. Leicht gepanzert, bleibt beim Angriff hinter den Panzern.', cost: 950, buildTime: 13, hp: 340, speed: 7, radius: 1.65, body: { width: 3.2, length: 5.1 },
    armor: 'vehicle', builtAt: 'fabrik', requires: 'labor', sight: 11, turnRate: 2.8, acceleration: 3.4, aimRate: 7,
    weapon: { kind: 'gatling', damage: 5, cooldown: 0.12, range: 15, muzzle: { forward: 2, height: 3.1 } },
  },
  spaeher: {
    name: 'Aufklärungsdrohne', text: 'Unbewaffnet, aber sieht weiter als alles andere. Markiert Feinde unter sich: Markierte Ziele nehmen von allen deinen Truppen mehr Schaden. Schnell und schwer zu orten, Flugabwehr trifft sie erst aus der Nähe.', cost: 420, buildTime: 7, hp: 160, speed: 20, radius: 1.5, body: { width: 6, length: 4 },
    armor: 'air', builtAt: 'flugfeld', sight: 36, turnRate: 2.4, limit: 4, loiter: { radius: 5.5, pace: 0.36 }, stealth: 0.38, marks: 26,
  },
  lastenheli: {
    name: 'Transporthubschrauber', text: 'Fliegt acht Soldaten über jedes Hindernis. Sie seilen sich am Ziel ab. Holt außerdem abgesprungene Piloten, auch aus dem Wasser. Sie geben danach einem Flugzeug einen Rang.', cost: 800, buildTime: 13, hp: 380, speed: 11, radius: 2.1, body: { width: 8, length: 9 },
    armor: 'air', builtAt: 'flugfeld', sight: 12, turnRate: 2.6, carries: { room: 13 },
  },
  frachter: {
    name: 'Transportflugzeug', text: 'Vier Triebwerke, Heckrampe, Platz für 20 Soldaten oder 4 Fahrzeuge. Setzt sie im Überflug an Fallschirmen ab und kommt zum Transportflugplatz zurück.', cost: 1200, buildTime: 14, hp: 1150, speed: 23, radius: 4.2, body: { width: 5, length: 11.8 },
    armor: 'air', builtAt: 'flugfeld', sight: 12, turnRate: 0.85, hauler: true, carries: { room: AIRLIFT.room, vehicles: AIRLIFT.vehicles },
  },
  patrouille: {
    name: 'Patrouillenboot', text: 'Schnelles Boot mit Schnellfeuerkanone und Lenkraketen.', cost: 560, buildTime: 9, hp: 520, speed: 10.5, radius: 2.1 * shipScale('patrouille'), body: shipBody('patrouille', 2.9, 10.3), mounts: MOUNTS.patrouille, pivot: mainTurret('patrouille'),
    armor: 'ship', builtAt: 'werft', sight: 13, turnRate: 1.5, acceleration: 1.5, aimRate: 5,
    weapon: shipWeapon('patrouille', { kind: 'gatling', damage: 9, cooldown: 0.11, range: 17, muzzle: { forward: 1.55, height: 1.85, side: 0.1 } }),
  },
  zerstoerer: {
    name: 'Zerstörer', text: 'Zwei Geschütztürme, Flugabwehrraketen aus dem Deck und Nahbereichsabwehr.', cost: 1520, buildTime: 18, hp: 1420, speed: 7.6, radius: 3.4 * shipScale('zerstoerer'), body: shipBody('zerstoerer', 4.4, 22.2), mounts: MOUNTS.zerstoerer, pivot: mainTurret('zerstoerer'), broadside: 1.2,
    armor: 'ship', builtAt: 'werft', sight: 14, turnRate: 0.92, acceleration: 1.2, aimRate: 2, heavyTurret: { acceleration: 6, tolerance: 0.1 },
    weapon: shipWeapon('zerstoerer', { kind: 'cannon', damage: 60, cooldown: 1.9, range: 28, splash: 1.6, burst: { count: 2, interval: 0.28 }, tubes: [-1, 1], muzzle: { forward: 2.35, height: 2.3, side: 0.17 } }), fightAt: 22,
  },
  kreuzer: {
    name: 'Raketenkreuzer', text: 'Raketensalven weit ins Land und eine Railgun, die auch Flugzeuge vom Himmel holt.', cost: 2400, buildTime: 24, hp: 1520, speed: 6.2, radius: 4 * shipScale('kreuzer'), body: shipBody('kreuzer', 5.2, 26), mounts: MOUNTS.kreuzer, pivot: mainTurret('kreuzer'), broadside: 1.2,
    armor: 'ship', builtAt: 'werft', requires: 'labor', sight: 13, turnRate: 0.74, acceleration: 0.95, aimRate: 1.6, heavyTurret: { acceleration: 4, tolerance: 0.1 },
    weapon: shipWeapon('kreuzer', { kind: 'salvo', damage: 50, cooldown: 7.5, range: 42, minRange: 9, splash: 3.4, spread: 4.5, burst: { count: 10, interval: 0.2 }, muzzle: { forward: 0.7, height: 3.5, side: 0.55 } }), fightAt: 25,
  },
  schlachtschiff: {
    name: 'Schlachtschiff', text: 'Zwei Drillingstürme, vier Geschütztürme, Railgun, Raketen und Nahbereichsabwehr. Legt sich breitseits, dann feuern alle zugleich. Die größte Feuerkraft auf See.', cost: 4160, buildTime: 40, hp: 3700, speed: 4.6, radius: 5 * shipScale('schlachtschiff'), body: shipBody('schlachtschiff', 5.8, 36.5), mounts: MOUNTS.schlachtschiff, pivot: mainTurret('schlachtschiff', true), broadside: 1.4,
    armor: 'ship', builtAt: 'werft', requires: 'labor', limit: 1, sight: 16, turnRate: 0.48, acceleration: 0.7, aimRate: 0.9, heavyTurret: { acceleration: 2.5, tolerance: 0.09 },
    weapon: shipWeapon('schlachtschiff', HEAVY), fightAt: 24,
  },
  landungsboot: {
    name: 'Landungsboot', text: 'Bringt zehn Soldaten oder zwei Fahrzeuge an jede Küste. Tippe auf Land, und es setzt sie dort ab.', cost: 600, buildTime: 9, hp: 560, speed: 8.4, radius: 3.2, body: { width: 5.2, length: 14 }, mounts: MOUNTS.landungsboot,
    armor: 'ship', builtAt: 'werft', sight: 11, turnRate: 1.7, acceleration: 2, carries: { room: 10, vehicles: 5 },
  },
  traeger: {
    name: 'Flugzeugträger', text: 'Schwimmender Flughafen mit zwölf eigenen Kampfjets, so groß und stark gebaut wie die vom Flughafen. Tippe irgendwohin, und die Jets fliegen: Gegner greifen sie an, jeden anderen Ort sichern sie, bis du Stopp drückst. Das Schiff selbst bewegst du mit „Schiff fahren“. Zwei kreisen immer als Schutz.', cost: 4200, buildTime: 38, hp: 5000, speed: 5, radius: 5.8 * shipScale('traeger'), body: shipBody('traeger', 14.4, 46.8), mounts: MOUNTS.traeger, pivot: mainTurret('traeger'),
    armor: 'ship', builtAt: 'werft', requires: 'labor', limit: 2, sight: 16, turnRate: 0.32, acceleration: 0.6, aimRate: 4,
    weapon: shipWeapon('traeger', { kind: 'gatling', damage: 10, cooldown: 0.11, range: 17, muzzle: { forward: 1.1, height: 3.9, side: 0.05 } }),
    squadron: { type: 'bordjet', count: 12, range: 56, every: 11, patrol: 2 },
  },
  sprengboot: {
    name: 'Sprengboot', text: 'Unbemanntes Schnellboot voller Sprengstoff. Rast auf feindliche Schiffe oder Häfen zu und reißt ein riesiges Loch. Wird es vorher getroffen, geht es mitten im Wasser hoch, also schick mehrere.', cost: 420, buildTime: 7, hp: 270, speed: 16, radius: 1.7, body: { width: 2.2, length: 7 },
    armor: 'ship', builtAt: 'werft', special: true, sight: 11, turnRate: 2.2, acceleration: 3.4, aimRate: 6, oneWay: { damage: 900, splash: 9, shot: 0.35 },
    weapon: { kind: 'ballistic', damage: 900, cooldown: 1, range: 4.6, splash: 9, muzzle: { forward: 0, height: 0.6 } },
  },
  kamikaze: {
    name: 'Kamikaze-Drohne', text: 'Billige Einwegdrohne. Fliegt über alles hinweg und stürzt sich auf ihr Ziel. Flugabwehr holt sie leicht herunter, im Schwarm kommt immer eine durch.', cost: 300, buildTime: 5, hp: 75, speed: 16, radius: 1.1, body: { width: 3.4, length: 3.6 },
    armor: 'air', builtAt: 'flugfeld', special: true, sight: 13, turnRate: 3, aimRate: 6, oneWay: { damage: 330, splash: 4.6, shot: 0 },
    weapon: { kind: 'ballistic', damage: 330, cooldown: 1, range: 2.6, splash: 4.6, muzzle: { forward: 0, height: 0 } },
  },
  bordjet: {
    name: 'Bordjet', text: 'Startet vom Flugzeugträger, wirft Raketen ab und landet wieder an Deck.', cost: 0, buildTime: 1, hp: 320, speed: 27, radius: 1.6, body: { width: 4.4, length: 5.8 },
    armor: 'air', builtAt: 'werft', crew: true, sight: 12, turnRate: 2.2, jet: { ammo: 6, reloadSeconds: 2 },
    weapon: { kind: 'rocket', damage: 78, cooldown: 0.2, range: 22, muzzle: { forward: 1.6, height: 0, side: 0.8 } },
  },
  sturzdrohne: {
    name: 'Sturzdrohne', text: 'Unbemannter Flugkörper vom Träger. Stürzt sich mit voller Fahrt auf sein Ziel.', cost: 0, buildTime: 1, hp: 80, speed: 25, radius: 1.3, body: { width: 3.4, length: 4.2 },
    armor: 'air', builtAt: 'werft', crew: true, sight: 12, turnRate: 2.8, jet: { ammo: 1, reloadSeconds: 2 }, oneWay: { damage: 300, splash: 4, shot: 0 },
    weapon: { kind: 'missile', damage: 300, cooldown: 1, range: 16, splash: 4, muzzle: { forward: 0, height: 0 } },
  },
};

export const UNIT_TYPES = Object.keys(UNITS) as UnitType[];

/** Flugzeuge und Hubschrauber haben eine eigene Karte in der Leiste. */
export const isAircraft = (type: UnitType): boolean => UNITS[type].armor === 'air';
export const isShip = (type: UnitType): boolean => UNITS[type].armor === 'ship';

/** Schaden je Sekunde aller Waffen zusammen. */
export const firepower = ({ weapon, mounts = [] }: { weapon?: WeaponDef; mounts?: readonly MountDef[] }): number => (weapon ? damagePerSecond(weapon) : 0) + mounts.reduce((n, m) => n + damagePerSecond(m.weapon), 0);

/** Reihenfolge der Baukarten. Einheiten, die nur manche Länder haben, stehen neben ihren Verwandten. */
/** Nicht mehr ausbildbar, nur noch in Missionen dabei. */
export const RETIRED_UNITS: ReadonlySet<UnitType> = new Set(['pionier', 'kommando']);
export const UNIT_CARDS: UnitType[] = UNIT_TYPES.filter((t) => !UNITS[t].special && !UNITS[t].crew && !UNITS[t].hauler).flatMap((t) => (t === 'bulle' ? [t, ...UNIT_TYPES.filter((u) => UNITS[u].special && !isAircraft(u))] : t === 'falke' ? [t, 'adler' as const, ...UNIT_TYPES.filter((u) => UNITS[u].special && isAircraft(u) && u !== 'adler')] : [t]));
