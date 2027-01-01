/** Waffenarten: MG, Kanone, Rakete, Artillerie, Turmgeschütz, Fliegerbombe, Raketensalve, Flugabwehrkanone, Flugabwehrrakete, Luft-Boden-Rakete, Flammenwerfer, Scharfschützengewehr, Mörser, ballistische Rakete, Railgun, Laser, Flak, Torpedo. */
export type WeaponKind = 'mg' | 'cannon' | 'rocket' | 'artillery' | 'tower' | 'bomb' | 'salvo' | 'gatling' | 'sam' | 'missile' | 'flame' | 'sniper' | 'mortar' | 'ballistic' | 'railgun' | 'laser' | 'flak' | 'torpedo';

/** Panzerungsarten: Infanterie, Fahrzeug, Gebäude, Luft, Schiff. */
export type Armor = 'infantry' | 'vehicle' | 'building' | 'air' | 'ship';

/** Kritischer Treffer: Raketen, die etwas Empfindliches erwischen. Von hinten klappt das öfter. */
export const CRITICAL = {
  kinds: ['rocket', 'missile', 'sam', 'salvo', 'ballistic'] as readonly WeaponKind[],
  chance: 0.12, rear: 0.14, factor: 2.2,
  /** Schwächere Schüsse zeigen keinen eigenen Effekt, sonst blitzt es bei jeder Salve. */
  shownFrom: 24,
};

/**
 * Volltreffer: Wer von so etwas wirklich getroffen wird, ist sofort weg. Schutz davor gibt es vorher: Täuschkörper, Ausweichen, Abstand und bei Panzern die starke Front.
 * Chance je Ziel, mal `kinds` je Waffe. Gebäude und große Schiffe fallen nie durch einen einzelnen Treffer.
 */
export const FATAL = {
  kinds: { sam: 1, rocket: 0.85, missile: 1, torpedo: 1, railgun: 0.8 } as Partial<Record<WeaponKind, number>>,
  /** Schwächere Geschosse (Schaden je Schuss) wirken nur anteilig. */
  full: 60,
  jet: 0.7, bomber: 0.25, helicopter: 0.25, drone: 1, transport: 0.12,
  /** Fahrzeuge: vorn, seitlich, von hinten. Schwere Kolosse ab `heavy` Lebenspunkten halten das Doppelte aus. */
  vehicle: { front: 0.03, side: 0.12, rear: 0.32 }, heavy: 1000,
  /** Boote bis so viele Lebenspunkte. Größere Schiffe: siehe `DAMAGE_CONTROL` in `ships.ts`. */
  boat: 0.85, small: 700,
};

/**
 * Wirkung je Waffenart gegen jede Panzerung. 0 heißt: kann dieses Ziel nicht treffen.
 * Luft und Boden sind getrennt: Gegen Flugzeuge helfen nur Raketentrupps, Flugabwehr und Jäger.
 */
export const EFFECT: Record<WeaponKind, Record<Armor, number>> = {
  mg: { infantry: 1.25, vehicle: 0.35, building: 0.2, air: 0, ship: 0.15 },
  cannon: { infantry: 0.25, vehicle: 1, building: 0.75, air: 0, ship: 0.9 },
  rocket: { infantry: 0.2, vehicle: 1.25, building: 0.9, air: 1.6, ship: 1.2 },
  artillery: { infantry: 1, vehicle: 0.8, building: 1.7, air: 0, ship: 0.9 },
  tower: { infantry: 0.9, vehicle: 1, building: 1, air: 0, ship: 1 },
  bomb: { infantry: 1, vehicle: 1, building: 1.3, air: 0, ship: 1.5 },
  salvo: { infantry: 1, vehicle: 0.8, building: 1.2, air: 0, ship: 0.9 },
  gatling: { infantry: 1.2, vehicle: 0.3, building: 0.15, air: 1.45, ship: 0.15 },
  sam: { infantry: 0, vehicle: 0, building: 0, air: 1.2, ship: 0 },
  missile: { infantry: 0.2, vehicle: 1.25, building: 0.9, air: 0, ship: 1.4 },
  sniper: { infantry: 1.6, vehicle: 0.08, building: 0.04, air: 0, ship: 0 },
  mortar: { infantry: 1.1, vehicle: 0.6, building: 0.9, air: 0, ship: 0.3 },
  ballistic: { infantry: 1, vehicle: 1, building: 1.8, air: 0, ship: 1 },
  railgun: { infantry: 0.25, vehicle: 1.5, building: 1, air: 1.3, ship: 1.5 },
  laser: { infantry: 0.85, vehicle: 0.85, building: 0.45, air: 1.6, ship: 0.5 },
  /** Sprenggranaten mit Zeitzünder, siehe `airBurst` in `combat.ts`. */
  flak: { infantry: 0, vehicle: 0, building: 0, air: 1, ship: 0 },
  /** Läuft unter Wasser, trifft nur, was schwimmt. */
  torpedo: { infantry: 0, vehicle: 0, building: 0, air: 0, ship: 1.5 },
  flame: { infantry: 1.4, vehicle: 0.45, building: 0.75, air: 0, ship: 0.2 },
};

/** Fluggeschwindigkeit der Geschosse. MG, Flugabwehrkanone und Flammen treffen sofort und haben deshalb keins. */
export const PROJECTILE_SPEED: Record<Exclude<WeaponKind, 'mg' | 'gatling' | 'bomb' | 'flame' | 'sniper' | 'railgun' | 'laser'>, number> = {
  mortar: 19,
  ballistic: 24,
  cannon: 62,
  rocket: 27,
  artillery: 21,
  tower: 62,
  salvo: 26,
  sam: 44,
  missile: 34,
  flak: 58,
  torpedo: 15,
};

export interface WeaponDef {
  kind: WeaponKind;
  damage: number;
  /** Sekunden zwischen zwei Schüssen. */
  cooldown: number;
  range: number;
  /** Flugabwehr: bis hierher trifft sie wie gewohnt. Bis `range` schießt sie auch, trifft aber immer seltener. */
  sure?: number;
  minRange?: number;
  /** Sucht nur Radarstrahlung: trifft Flugabwehr und Warntürme, sonst nichts. */
  radar?: true;
  /** Legt das Ziel so viele Sekunden lahm. */
  jams?: number;
  /** Eigene Geschossgeschwindigkeit, sonst gilt `PROJECTILE_SPEED`. */
  speed?: number;
  /** Radius des Flächenschadens. */
  splash?: number;
  /** Streuung um das Ziel. */
  spread?: number;
  /** Salve: so viele Schüsse in diesem Abstand, erst danach wird nachgeladen. */
  burst?: { count: number; interval: number };
  /** Rohre in der Reihenfolge, in der sie bei einer Salve feuern: −1 = links, 0 = Mitte, 1 = rechts. */
  tubes?: readonly number[];
  /** Salve gegen Flugzeuge: Jede Rakete sucht sich ein eigenes Ziel, solange es mehrere gibt. */
  fan?: boolean;
  /** Störfester Suchkopf: Täuschkörper und Ausweichen wirken nur zu diesem Anteil. */
  seeker?: number;
  /** Kann nur im Stehen schießen. */
  stationary?: boolean;
  /** Lage der Mündung. `side`: Es schießen abwechselnd zwei Rohre mit diesem Abstand zur Mitte. */
  muzzle: { forward: number; height: number; side?: number };
}

/** Flugabwehr: Trefferchance ganz außen, mehr Schaden aus nächster Nähe (Anteil) und um wie viel die Granaten außen weiter streuen.
 * `splinter`: Knapp daneben kostet auch: Anteil des Schadens durch Splitter. `lured`: dasselbe, wenn sie auf Täuschkörper hereinfällt. */
export const AIR_DEFENCE = { edge: 0.08, close: 0.3, scatter: 1.7, splinter: 0.28, lured: 0.12 };

/** Treffer ohne Geschoss, nur mit Leuchtspur oder Feuerstrahl. */
export const isInstant = (kind: WeaponKind): boolean => kind === 'mg' || kind === 'gatling' || kind === 'flame' || kind === 'sniper' || kind === 'railgun' || kind === 'laser';
/** Verfolgt ein bewegtes Ziel. */
export const isHoming = (kind: WeaponKind): boolean => kind === 'rocket' || kind === 'sam' || kind === 'missile' || kind === 'torpedo';

/** Im hohen Bogen fliegende Geschosse. */
export const isArcing = (kind: WeaponKind): boolean => kind === 'artillery' || kind === 'salvo' || kind === 'mortar' || kind === 'ballistic';

/** Schaden pro Sekunde gegen ein Ziel ohne Abzug. */
export const damagePerSecond = ({ damage, cooldown, burst }: WeaponDef): number =>
  burst ? (damage * burst.count) / (cooldown + (burst.count - 1) * burst.interval) : damage / cooldown;

/** Wogegen eine Waffe hilft, in Worten. */
export function targetsOf(kind: WeaponKind): string {
  const { air, ...ground } = EFFECT[kind];
  if (kind === 'torpedo') return 'nur Schiffe';
  const down = Object.values(ground).some((v) => v > 0);
  return air > 0 ? (down ? 'Boden und Luft' : 'nur Luft') : 'nur Boden';
}

/** Hauptwaffe in einem Wort, für die Bilder der Auswahl. */
export const WEAPON_NAMES: Record<WeaponKind, string> = {
  mg: 'Sturmgewehr', cannon: 'Kanone', rocket: 'Raketen', artillery: 'Haubitze', tower: 'Geschütz', bomb: 'Bomben', salvo: 'Raketensalve', gatling: 'Schnellfeuer', sam: 'Flugabwehr', missile: 'Lenkraketen',
  flame: 'Flammen', sniper: 'Präzision', mortar: 'Mörser', ballistic: 'Fernrakete', railgun: 'Railgun', laser: 'Laser', flak: 'Flak', torpedo: 'Torpedos',
};
