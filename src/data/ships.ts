/**
 * Bewaffnung der Schiffe außer dem Hauptturm: weitere Geschütze, Nahbereichsabwehr, Flugabwehrraketen und Railgun.
 * Jedes sucht sich sein Ziel selbst. Modell-Skript und Spiel benutzen dieselben Lagen.
 */
import type { UnitType } from './units';
import type { WeaponDef, WeaponKind } from './weapons';

/** Drehbare Teile im Schiffsmodell. */
export type MountPart = 'geschuetz' | 'nah' | 'werfer' | 'rail' | 'turm' | 'mg';

export interface MountDef {
  /** Ohne Teil: Startzellen im Deck, da dreht sich nichts. */
  part?: MountPart;
  /** Lage ab der Schiffsmitte: zur Seite, nach vorn, Höhe über der Wasserlinie. */
  at: readonly [side: number, forward: number, height: number];
  /** Ruherichtung gegenüber dem Bug und halber Schwenkbereich, im Bogenmaß. */
  rest: number;
  arc: number;
  rate: number;
  weapon: WeaponDef;
  /** Munition gegen Flugzeuge, wenn sie über das Schiff kommen. */
  air?: WeaponDef;
}

const { PI } = Math;

const gun = (at: MountDef['at'], rest: number, arc = 2.35): MountDef => ({
  part: 'geschuetz', at, rest, arc, rate: 2.2, weapon: { kind: 'cannon', damage: 40, cooldown: 2.1, range: 28, splash: 1.2, burst: { count: 2, interval: 0.28 }, tubes: [-1, 1], muzzle: { forward: 2.25, height: 0.5, side: 0.2 } },
  air: { kind: 'flak', damage: 22, cooldown: 0.5, range: 54, sure: 36, splash: 7, spread: 7, muzzle: { forward: 2.25, height: 0.9, side: 0.2 } },
});
/** Nahbereichsabwehr: schießt Flugzeuge, Boote und Soldaten am Ufer zusammen. */
const close = (at: MountDef['at'], rest: number, arc = 2.2): MountDef => ({
  part: 'nah', at, rest, arc, rate: 6, weapon: { kind: 'gatling', damage: 8, cooldown: 0.1, range: 21, muzzle: { forward: 1.1, height: 0.62, side: 0.05 } },
});
const cells = (at: MountDef['at']): MountDef => ({ at, rest: 0, arc: PI, rate: 99, weapon: { kind: 'sam', damage: 80, cooldown: 3, range: 54, sure: 38, muzzle: { forward: 0.2, height: 0.3, side: 0.5 } } });
const launcher = (at: MountDef['at'], rest: number, arc = 2.4): MountDef => ({
  part: 'werfer', at, rest, arc, rate: 2.6, weapon: { kind: 'missile', damage: 74, cooldown: 4.6, range: 24, muzzle: { forward: 0.9, height: 0.75, side: 0.35 } },
});
/** Elektromagnetische Kanone: durchschlägt Schiffe und holt Flugzeuge aus der Luft. */
const rail = (at: MountDef['at'], rest: number, arc = 2.5): MountDef => ({
  part: 'rail', at, rest, arc, rate: 1.7, weapon: { kind: 'railgun', damage: 190, cooldown: 4.4, range: 33, muzzle: { forward: 3.3, height: 0.62 } },
});
/** Torpedorohre an der Bordwand, je ein Fächer aus drei. */
const tubes = (at: MountDef['at'], rest: number, count = 3): MountDef => ({
  at, rest, arc: 1.25, rate: 99, weapon: { kind: 'torpedo', damage: 95, cooldown: 13, range: 30, burst: { count, interval: 0.5 }, muzzle: { forward: 0.9, height: -0.4, side: 0.3 } },
});
/** Drillingssalve der schweren Türme. Die Mündung zählt ab der Mitte des Turms. */
export const HEAVY: WeaponDef = { kind: 'artillery', damage: 185, cooldown: 8.4, range: 36, minRange: 7, splash: 3.8, spread: 2.2, burst: { count: 3, interval: 0.3 }, tubes: [-1, 0, 1], muzzle: { forward: 6.6, height: 1.25, side: 0.66 } };
const triple = (at: MountDef['at'], rest: number): MountDef => ({
  part: 'turm', at, rest, arc: 2.35, rate: 1.1, weapon: HEAVY,
});

/** Treffer an Schiffen: Lecks, Munitionskammer, brennendes Deck und die Gegenwehr. */
export const DAMAGE_CONTROL = {
  /** Ein Torpedo reißt ein Leck. Anteil am Leben je Sekunde und Leck, so lange, so viele höchstens, und Tempo je Leck. */
  leak: { perSecond: 0.007, seconds: 18, most: 3, pace: 0.78 },
  /** Schwer angeschlagen (Anteil am Leben): Ein schwerer Treffer kann die Munitionskammer zünden. */
  magazine: { below: 0.45, chance: 0.16, from: 90, kinds: ['torpedo', 'railgun', 'missile', 'ballistic', 'artillery', 'bomb'] as readonly WeaponKind[] },
  /** Unter diesem Anteil brennt das Flugdeck eines Trägers. Gestartet wird trotzdem, nur dauert jeder Start so viel länger. */
  deckBurns: 0.35,
  deckSlow: 2.4,
  /** Löschtrupp: Nach so vielen ruhigen Sekunden flickt die Besatzung den Träger selbst bis zu diesem Anteil. */
  crew: { calm: 10, upTo: 0.5, perSecond: 0.005 },
  /** Nahbereichsabwehr gegen anfliegende Raketen: Umkreis und Chance je Geschütz, einmal je Rakete. */
  intercept: { distance: 11, perGun: 0.24, most: 0.6 },
  /** Schleppköder gegen Torpedos, nur größere Schiffe. */
  decoy: { chance: 0.28, distance: 9, from: 700 },
};

/** So viel länger als im Bauplan gezeichnet liegen die Rümpfe im Wasser. Echte Kriegsschiffe sind schlank, gut fünfmal so lang wie breit. */
export const SHIP_LONG = { patrouille: 1.2, zerstoerer: 1.34, kreuzer: 1.3, schlachtschiff: 1.46 } as const;
/** Landungsboot: Größe, Laderaum und Bugklappe. Lagen ab der Schiffsmitte. */
export const LANDING = {
  scale: 1.25,
  long: 1.25,
  /** Höhe des Laderaumbodens über dem Wasser. */
  deck: 0.52,
  /** Plätze der Soldaten: zwei Reihen, von vorn nach hinten. Und Mitte der zwei Fahrzeuge. */
  rows: { side: 1.05, first: 4.6, gap: 1.75 },
  vehicles: [3.0, -2.2],
  ramp: { at: [0, 0.3, 6.45] as [number, number, number], length: 2.7, closed: 0.28, open: 1.5, seconds: 0.85 },
  /** Hinausstürmen: Sekunden bis zum ersten, zwischen zwei Soldaten und nach einem Fahrzeug, Tempo gegenüber dem normalen. */
  storm: { first: 0.95, every: 0.24, vehicle: 1.5, pace: 1.25 },
  /** Liegeplätze: Abstand der Boote am Strand, gerader Anlauf davor, und wie weit sich die Trupps mehrerer Boote am Ziel verteilen. */
  berth: { apart: 8.4, runIn: 15, share: 0.7, /** Kommt es so viele Sekunden nicht näher, sucht es einen anderen Platz. */ patience: 5 },
  /** An Land fächern sie sich in diesem Umkreis auf. */
  fan: { ahead: 9, angle: 1.9, gap: 1.35 },
} as const;
/** So viel größer als gebaut fahren die Schiffe. Neben einem Panzer soll man sehen, dass es Schiffe sind. Rümpfe, Geschütze und Mündungen wachsen gemeinsam. */
export const SHIP_SCALE: Partial<Record<UnitType, number>> = { patrouille: 1.15, zerstoerer: 1.2, kreuzer: 1.2, schlachtschiff: 1.12, traeger: 1.5 };
export const shipScale = (type: UnitType): number => SHIP_SCALE[type] ?? 1;

const grownMuzzle = (m: WeaponDef['muzzle'], k: number): WeaponDef['muzzle'] => ({ forward: m.forward * k, height: m.height * k, ...(m.side !== undefined && { side: m.side * k }) });
/** Hauptwaffe eines Schiffs in seiner wirklichen Größe. */
export const shipWeapon = (type: UnitType, weapon: WeaponDef): WeaponDef => ({ ...weapon, muzzle: grownMuzzle(weapon.muzzle, shipScale(type)) });
/** Umriss eines Schiffs in seiner wirklichen Größe. */
export const shipBody = (type: UnitType, width: number, length: number): { width: number; length: number } => ({ width: width * shipScale(type), length: length * shipScale(type) });
/**
 * Hauptturm: Lage ab der Schiffsmitte wie im Modell (zur Seite, Höhe, nach vorn), und wie weit er zu jeder Seite schwenken kann.
 * Dahinter stehen die eigenen Aufbauten im Weg, deshalb legt sich ein großes Schiff im Gefecht quer.
 */
export const MAIN_TURRET = {
  patrouille: { at: [0, 1.27, 2.0], arc: 2.6 },
  zerstoerer: { at: [0, 1.75, 5.3], arc: 2.35 },
  kreuzer: { at: [0, 1.87, -0.9], arc: Math.PI },
  schlachtschiff: { at: [0, 2.5, 6.4], arc: 2.35 },
  traeger: { at: [4.9, 2.54, 15.6], arc: 2.4 },
} as const satisfies Partial<Record<UnitType, { at: readonly [number, number, number]; arc: number }>>;
/** Dasselbe in Spieleinheiten. Mündungen ohne `ownHeight` sind schon ab der Wasserlinie gemessen. */
export const mainTurret = (type: keyof typeof MAIN_TURRET, ownHeight = false): { side: number; forward: number; height: number; arc: number } => {
  const { at: [side, height, forward], arc } = MAIN_TURRET[type];
  const k = shipScale(type);
  const long = (SHIP_LONG as Partial<Record<UnitType, number>>)[type] ?? 1;
  return { side: side * k, forward: forward * long * k, height: ownHeight ? height * k : 0, arc };
};
const spread = (type: UnitType, long: number, list: readonly MountDef[]): readonly MountDef[] => {
  const k = shipScale(type);
  return list.map((m) => ({
    ...m, at: [m.at[0] * k, m.at[1] * long * k, m.at[2] * k] as const, weapon: { ...m.weapon, muzzle: grownMuzzle(m.weapon.muzzle, k) },
    ...(m.air && { air: { ...m.air, muzzle: grownMuzzle(m.air.muzzle, k) } }),
  }));
};

export const MOUNTS = {
  // Kleine Boote leben von ihren Raketen: im Schwarm gefährlich für die Großen
  patrouille: spread('patrouille', SHIP_LONG.patrouille, [{ ...launcher([0, -2.7, 1.05], PI), weapon: { ...launcher([0, 0, 0], 0).weapon, damage: 88, cooldown: 3.4, range: 26 } }, tubes([1.1, 0.6, 0.9], PI / 2, 1), tubes([-1.1, 0.6, 0.9], -PI / 2, 1)]),
  zerstoerer: spread('zerstoerer', SHIP_LONG.zerstoerer, [gun([0, -6.1, 1.5], PI), close([0, -3.3, 3.05], PI, 2.5), cells([0, 3.1, 1.75]), tubes([1.5, -1, 1.2], PI / 2), tubes([-1.5, -1, 1.2], -PI / 2)]),
  kreuzer: spread('kreuzer', SHIP_LONG.kreuzer, [rail([0, 7.1, 1.85], 0), gun([0, -8, 1.65], PI), close([1.75, -4.4, 2.95], PI * 0.62, 1.7), close([-1.75, -4.4, 2.95], -PI * 0.62, 1.7), cells([0, 4.9, 1.85])]),
  schlachtschiff: spread('schlachtschiff', SHIP_LONG.schlachtschiff, [
    triple([0, -7.6, 1.95], PI),
    gun([2.1, 2.5, 2.35], PI * 0.5, 1.4), gun([-2.1, 2.5, 2.35], -PI * 0.5, 1.4), gun([2.1, -2.7, 2.35], PI * 0.5, 1.4), gun([-2.1, -2.7, 2.35], -PI * 0.5, 1.4),
    close([1.55, 0.2, 3.55], PI * 0.5, 1.7), close([-1.55, 0.2, 3.55], -PI * 0.5, 1.7), rail([0, -4.0, 3.7], PI, 2.4), cells([0, -10.4, 2.0]),
  ]),  traeger: spread('traeger', 1, [close([-7.1, -19.6, 2.55], -PI * 0.6, 2.2), launcher([4.7, -21.4, 2.55], PI * 0.7, 2.2), launcher([-4.7, 16, 2.55], -PI * 0.4, 2.2), cells([4.9, 15.6, 2.6])]),
  landungsboot: ([[1.76, 1.2], [-1.76, -1.2]] as const).map(([x, side]): MountDef => ({
    part: 'mg', at: [x * LANDING.scale, -1.9 * LANDING.scale * LANDING.long, 1.4 * LANDING.scale], rest: side * 0.4, arc: 2, rate: 6, weapon: { kind: 'mg', damage: 8, cooldown: 0.18, range: 13, muzzle: { forward: 0.95, height: 0.45 } },
  })),
} satisfies Record<string, readonly MountDef[]>;

/**
 * Deck des Flugzeugträgers, wie es im Modell gezeichnet ist: seitlich und nach vorn ab der Schiffsmitte.
 * `slots`: Stellplätze mit Drehung gegenüber dem Bug. `strips`: Landebahnen links, vom Heck nach vorn.
 */
export const DECK_PLAN = {
  height: 2.6,
  /** Warteschlange in zwei geraden Reihen, Nase zum Bug: Die vordersten starten zuerst, alle dahinter rücken auf. */
  slots: [9.3, 5.1, 0.9, -3.3, -7.5, -11.7].flatMap((z) => [[0.4, z, 0], [4.05, z, 0]] as const),
  /** Je Reihe eine Startbahn: von der Startlinie schräg zum Bug. Gestartet wird abwechselnd. */
  starts: [{ from: [0.4, 12.4], to: [-0.9, 23] }, { from: [4.05, 12.4], to: [2.1, 23] }],
  /** Zwei Landebahnen nebeneinander, so breit wie ein Jet. */
  strips: [{ from: [-3.0, -23], to: [-3.0, 11.5] }, { from: [-6.4, -23], to: [-6.4, 11] }],
  /** Aufzug an der Bordwand hinter der Schlange: Mitte, Breite und Länge der Plattform. */
  lift: { x: 6.1, z: -11.8, w: 3.7, l: 4.9 },
  /** Wendepunkt neben der Landebahn: Gelandete Jets rollen hinten herum ans Ende der Schlange. */
  turn: [-1.9, -14.2],
} as const;
const K = shipScale('traeger');

/** Dasselbe in Spieleinheiten, dazu die Regeln für Starts und Landungen. */
export const DECK = {
  slots: DECK_PLAN.slots.map(([x, z, turn]) => [x * K, z * K, turn] as const),
  /** Höhe über dem Wasser, mit der die Jets an Deck rechnen. */
  height: DECK_PLAN.height * K + 0.9,
  /** Ab hier hebt der Jet ab, dort beginnt auch die Schanze mancher Träger. */
  lift: 19.6 * K,
  starts: DECK_PLAN.starts.map(({ from, to }) => ({ x: from[0] * K, z: from[1] * K, angle: Math.atan2(to[0] - from[0], to[1] - from[1]) })),
  strips: DECK_PLAN.strips.map(({ from, to }) => ({ from: [from[0] * K, from[1] * K], to: [to[0] * K, to[1] * K] })),
  /** Wer weiter links rollt, ist noch auf der inneren Landebahn. */
  offStrip: -1.5 * K,
  turn: [DECK_PLAN.turn[0] * K, DECK_PLAN.turn[1] * K] as const,
  /** So weit neben ihrer Reihe schwenken sie schon ein. */
  swingIn: 1.75 * K,
  /** Aufzug: Mitte, Tiefe des Hangars unter dem Deck, Sekunden zum Absenken, Herausrollen und Hochfahren. */
  hoist: { x: DECK_PLAN.lift.x * K, z: DECK_PLAN.lift.z * K, inside: 2.2 * K, down: 3.1, /** So weit weg müssen andere Jets sein, bevor er fährt. */ clear: 3.4 * K, times: [1.1, 0.9, 2.1] as const },
  /** Fehlen so viele Jets auf einmal, fliegt eine Staffel von außen ein, höchstens so viele, nach so viel mal der normalen Bauzeit. */
  ferry: { from: 4, most: 6, wait: 1.6 },
  taxi: 9.5,
  /** An der Startlinie laufen die Triebwerke kurz hoch, dann rollt der Jet los und wird bis zum Bug immer schneller. */
  spool: 0.45,
  thrust: 12,
  /** Ab dieser Höhe fliegt der Jet frei. */
  freeAt: 8.2,
  /** So weit hinter dem Heck beginnt der Endanflug, in dieser Höhe. */
  approach: 42,
  approachAlt: 11,
  /** Aufsetzpunkt und Haltepunkt nach dem Fangseil, Anteil der Landebahn. */
  touchdown: 0.17,
  hooked: 0.44,
  /** Der Nächste beginnt den Endanflug erst, wenn der Vordermann schon so nah am Deck ist. */
  spacing: 20,
  /** So lange nach dem Vordermann folgt der Nächste auf derselben Startbahn, und so weit versetzt kommen zwei Landende herein. */
  gap: 1.3,
  stagger: 11,
  /** Abstand beim Rollen über die Landebahnen. */
  apart: 7.5,
  /** So weit neben der Bahnmitte gilt sie wieder als frei. */
  clearOf: 1.2,
  /** Abstand des Anflugpunkts vom Kartenrand. */
  edge: 14,
};

/** Lage im Wasser: Neigung in der Kurve und gehobener Bug bei voller Fahrt, je für ein kleines Boot (geteilt durch die Länge) und höchstens so viel (Bogenmaß). */
export const HULL = { lean: { small: 1.9, most: 0.16 }, lift: { small: 0.75, most: 0.07 } } as const;

/** Hafen: So viele Zellen freies Wasser braucht es davor, so weit draußen darf es liegen, und so weit reicht das Hafenbecken für neue Schiffe. */
export const HARBOUR = {
  room: 5, reach: 12, basin: 26,
  /** So breit muss eine Durchfahrt sein, und so groß ein Becken im Vergleich zum größten, damit es als offenes Meer gilt. */
  passage: 4, basinShare: 0.25,
  /** Reede: Hier ankern neue Schiffe ohne Sammelpunkt, Abstand zum Hafen von, bis, in Schritten, und so viel Wasser rundum. */
  road: { near: 46, far: 130, step: 9, deep: 9 },
};
