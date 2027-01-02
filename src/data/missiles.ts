/** Raketen, die sichtbar quer über die Karte fliegen, und die Abwehr, die sie vom Himmel holt. */
import type { BuildingType } from './buildings';
import type { ShotKind } from './superweapons';
import type { WeaponKind } from './weapons';

/** Flugkörper mit eigener Flugbahn. `marsch` kommt von der Startrampe. */
export type MissileKind = Extract<ShotKind, 'rakete' | 'gift' | 'drohne' | 'taktik' | 'atom' | 'hyper'> | 'marsch';

export interface MissileDef {
  name: string;
  /** Spieleinheiten je Sekunde über Grund, dazu kürzeste und längste Flugzeit in Sekunden. */
  speed: number;
  seconds: readonly [number, number];
  /** Gipfelhöhe: Grundwert und Zuschlag je Spieleinheit Entfernung, höchstens `most`. */
  climb: { base: number; each: number; most: number };
  /** So viele Treffer der Abwehr hält er aus. */
  toughness: number;
  /** Größe in der Darstellung. */
  size: number;
  /** Schwere Raketen erreicht nur die Fernabwehr verlässlich. */
  heavy?: true;
  /** Wie schwer er zu treffen ist: Anteil der üblichen Trefferchance, der übrig bleibt. */
  agile?: number;
}

export const MISSILES: Record<MissileKind, MissileDef> = {
  rakete: { name: 'Rakete', speed: 58, seconds: [3.4, 6.4], climb: { base: 13, each: 0.09, most: 32 }, toughness: 1, size: 1.25 },
  gift: { name: 'Giftrakete', speed: 48, seconds: [3.8, 7], climb: { base: 14, each: 0.1, most: 34 }, toughness: 2, size: 2.3 },
  drohne: { name: 'Kampfdrohne', speed: 40, seconds: [3.6, 8], climb: { base: 11, each: 0.01, most: 13 }, toughness: 1, size: 1 },
  marsch: { name: 'Langstreckenrakete', speed: 50, seconds: [3.8, 7.5], climb: { base: 15, each: 0.1, most: 36 }, toughness: 2, size: 2.5 },
  taktik: { name: 'Atomrakete', speed: 46, seconds: [5, 8], climb: { base: 18, each: 0.1, most: 40 }, toughness: 3, size: 3.3, heavy: true },
  atom: { name: 'Atombombe', speed: 44, seconds: [6, 8], climb: { base: 22, each: 0.1, most: 44 }, toughness: 5, size: 4.2, heavy: true },
  hyper: { name: 'Hyperschallrakete', speed: 130, seconds: [1.9, 3.2], climb: { base: 20, each: 0.08, most: 40 }, toughness: 2, size: 1.9, heavy: true, agile: 0.5 },
};
export const isMissile = (kind: string): kind is MissileKind => kind in MISSILES;

/**
 * Raketen aus Werfern, von Schiffen, Flugzeugen, Drohnen und Soldaten. Die Abwehr holt sie alle herunter, Granaten und Torpedos nicht.
 * `flat`: fliegt niedrig und kurz, da bleibt wenig Vorwarnzeit, die Trefferchance sinkt auf diesen Anteil.
 */
export const STOPPABLE: Partial<Record<WeaponKind, { toughness: number; heavy?: true; agile?: number; flat?: number }>> = {
  salvo: { toughness: 1 }, ballistic: { toughness: 2 }, rocket: { toughness: 1, flat: 0.72 }, missile: { toughness: 1, flat: 0.72 },
};

export interface ShieldDef {
  /** Umkreis, in dem Einschläge verhindert werden. */
  covers: number;
  /** Bereitliegende Abfangraketen, Sekunden je Nachschub und Abstand zweier Starts. */
  stock: number;
  every: number;
  interval: number;
  /** Trefferchance gegen leichte und schwere Ziele, und wie viele Treffer einer zählt. */
  light: number;
  heavy: number;
  power: number;
  /** Tempo der Abfangraketen. */
  speed: number;
  /** Höhe der Startrohre. */
  height: number;
  size: number;
}

/**
 * Zwei Schichten wie in echt, beide gegen alle Raketen. Trefferquoten nach dem, was über echte Systeme bekannt ist: gegen Kurzstreckenraketen und Drohnen
 * rund neun von zehn, gegen ballistische Raketen die Fernabwehr etwa acht von zehn, Hyperschall nur die Hälfte davon. Schwachpunkt ist wie in echt der Vorrat:
 * Wer mehr schickt, als Abfangraketen bereitliegen, kommt durch.
 */
export const SHIELDS: { abfang: ShieldDef; kuppel: ShieldDef } = {
  abfang: { covers: 44, stock: 20, every: 2.6, interval: 0.24, light: 0.9, heavy: 0.3, power: 1, speed: 58, height: 3.4, size: 0.85 },
  kuppel: { covers: 74, stock: 8, every: 4, interval: 0.5, light: 0.9, heavy: 0.82, power: 2, speed: 74, height: 4.6, size: 1.7 },
};

/**
 * Abfangpanzer: schießt auf alles Leichte, das im Umkreis `reach` herunterkommt, `interval` Sekunden je Feuerstoß, mit dieser Trefferchance. Nach `stock` Stößen ist das Magazin leer,
 * alle `every` Sekunden kommt einer dazu. `from` und `until`: So viele Sekunden vor dem Einschlag trifft er. Große Raketen brauchen mindestens `tough` Treffer.
 */
export const CATCHER = { reach: 21, tough: 2, stock: 12, every: 1.7, interval: 0.14, skill: 0.5, from: 1, until: 0.1 } as const;

export const INTERCEPT = {
  /** Frühestens so viele Sekunden vor dem Einschlag wird abgefangen, spätestens so viele. */
  from: 1.2, until: 0.3,
  /** Tiefer platzt nichts, sonst sähe es aus wie ein Einschlag. */
  lowest: 6,
  /** Flach fliegende Raketen werden dicht über dem Boden getroffen. */
  lowestFlat: 0.9,
  /** Kürzester Schuss, auf den die Abwehr noch reagieren kann. */
  shortest: 9,
  /** So viele Abfangraketen hebt sie für schwere Raketen auf, solange nur kleine kommen. */
  reserve: 3,
  /** Wie steil Abfangraketen starten: Anteil der Flughöhe, den sie erst senkrecht steigen. */
  boost: 0.55,
  /** Schwere Ziele bekommen eine Rakete mehr, als rechnerisch nötig wäre. */
  spare: 1,
} as const;

/** Startrampe: sammelt fertige Raketen, der Spieler wählt das Ziel. */
export const RAMP = {
  stock: 3, every: 34, damage: 760, splash: 8.5,
  /** Abstand zwischen zwei Starts derselben Rampe. */
  interval: 0.9, height: 2.6,
} as const;

/** Gebäude, die Flugkörper sammeln: Vorrat und Sekunden je Stück. */
export const MAGAZINES: Partial<Record<BuildingType, { stock: number; every: number }>> = { abfang: SHIELDS.abfang, rampe: RAMP };
