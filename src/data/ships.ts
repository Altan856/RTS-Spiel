/**
 * Bewaffnung der Schiffe außer dem Hauptturm: weitere Geschütze, Nahbereichsabwehr, Flugabwehrraketen und Railgun.
 * Jedes sucht sich sein Ziel selbst. Modell-Skript und Spiel benutzen dieselben Lagen.
 */
import type { WeaponDef } from './weapons';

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
}

const { PI } = Math;

const gun = (at: MountDef['at'], rest: number, arc = 2.35): MountDef => ({
  part: 'geschuetz', at, rest, arc, rate: 2.2, weapon: { kind: 'cannon', damage: 40, cooldown: 2.1, range: 28, splash: 1.2, burst: { count: 2, interval: 0.28 }, tubes: [-1, 1], muzzle: { forward: 2.25, height: 0.5, side: 0.2 } },
});
/** Nahbereichsabwehr: schießt Flugzeuge, Boote und Soldaten am Ufer zusammen. */
const close = (at: MountDef['at'], rest: number, arc = 2.2): MountDef => ({
  part: 'nah', at, rest, arc, rate: 6, weapon: { kind: 'gatling', damage: 8, cooldown: 0.1, range: 17, muzzle: { forward: 1.1, height: 0.62, side: 0.05 } },
});
const cells = (at: MountDef['at']): MountDef => ({ at, rest: 0, arc: PI, rate: 99, weapon: { kind: 'sam', damage: 80, cooldown: 3, range: 28, muzzle: { forward: 0.2, height: 0.3, side: 0.5 } } });
const launcher = (at: MountDef['at'], rest: number, arc = 2.4): MountDef => ({
  part: 'werfer', at, rest, arc, rate: 2.6, weapon: { kind: 'missile', damage: 74, cooldown: 4.6, range: 24, muzzle: { forward: 0.9, height: 0.75, side: 0.35 } },
});
/** Elektromagnetische Kanone: durchschlägt Schiffe und holt Flugzeuge aus der Luft. */
const rail = (at: MountDef['at'], rest: number, arc = 2.5): MountDef => ({
  part: 'rail', at, rest, arc, rate: 1.7, weapon: { kind: 'railgun', damage: 190, cooldown: 4.4, range: 33, muzzle: { forward: 3.3, height: 0.62 } },
});
const triple = (at: MountDef['at'], rest: number): MountDef => ({
  part: 'turm', at, rest, arc: 2.3, rate: 0.9, weapon: { kind: 'artillery', damage: 125, cooldown: 8.4, range: 36, minRange: 7, splash: 3.4, spread: 2.4, burst: { count: 3, interval: 0.42 }, tubes: [-1, 0, 1], muzzle: { forward: 4, height: 0.75, side: 0.5 } },
});

export const MOUNTS = {
  // Kleine Boote leben von ihren Raketen: im Schwarm gefährlich für die Großen
  patrouille: [{ ...launcher([0, -2.7, 1.05], PI), weapon: { ...launcher([0, 0, 0], 0).weapon, damage: 88, cooldown: 3.4, range: 26 } }],
  zerstoerer: [gun([0, -6.1, 1.5], PI), close([0, -3.3, 3.05], PI, 2.5), cells([0, 3.1, 1.75])],
  kreuzer: [rail([0, 7.1, 1.85], 0), gun([0, -8, 1.65], PI), close([1.75, -4.4, 2.95], PI * 0.62, 1.7), close([-1.75, -4.4, 2.95], -PI * 0.62, 1.7), cells([0, 4.9, 1.85])],
  schlachtschiff: [
    triple([0, 5.2, 2.85], 0), triple([0, -7.3, 1.95], PI),
    gun([2.35, 1.6, 2.4], PI * 0.5, 1.35), gun([-2.35, 1.6, 2.4], -PI * 0.5, 1.35), gun([2.35, -2.4, 2.4], PI * 0.55, 1.35), gun([-2.35, -2.4, 2.4], -PI * 0.55, 1.35),
    close([1.35, 3.1, 4.5], 0.7, 1.9), close([-1.35, 3.1, 4.5], -0.7, 1.9), rail([0, -4.3, 4.35], PI, 2.5), cells([0, -10, 2.1]),
  ],
  traeger: [close([-4.6, -15.2, 2.55], -PI * 0.6, 2.2), launcher([4.7, -16.2, 2.55], PI * 0.7, 2.2), launcher([-4.4, 10.2, 2.55], -PI * 0.4, 2.2), cells([4.75, 10.4, 2.6])],
  landungsboot: ([[1.76, 1.2], [-1.76, -1.2]] as const).map(([x, side]): MountDef => ({
    part: 'mg', at: [x, -1.9, 1.4], rest: side * 0.4, arc: 2, rate: 6, weapon: { kind: 'mg', damage: 8, cooldown: 0.18, range: 13, muzzle: { forward: 0.95, height: 0.45 } },
  })),
} satisfies Record<string, readonly MountDef[]>;
