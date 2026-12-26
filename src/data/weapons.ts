/** Waffenarten: MG, Kanone, Rakete, Artillerie, Turmgeschütz, Fliegerbombe, Raketensalve. */
export type WeaponKind = 'mg' | 'cannon' | 'rocket' | 'artillery' | 'tower' | 'bomb' | 'salvo';

/** Panzerungsarten: Infanterie, Fahrzeug, Gebäude, Luft. */
export type Armor = 'infantry' | 'vehicle' | 'building' | 'air';

/** Wirkung je Waffenart gegen jede Panzerung. 0 heißt: kann dieses Ziel nicht treffen. */
export const EFFECT: Record<WeaponKind, Record<Armor, number>> = {
  mg: { infantry: 1, vehicle: 0.35, building: 0.2, air: 0.7 },
  cannon: { infantry: 0.5, vehicle: 1, building: 0.75, air: 0 },
  rocket: { infantry: 0.35, vehicle: 1.25, building: 0.9, air: 1.4 },
  artillery: { infantry: 1, vehicle: 0.8, building: 1.7, air: 0 },
  tower: { infantry: 0.9, vehicle: 1, building: 1, air: 1 },
  bomb: { infantry: 1, vehicle: 1, building: 1.3, air: 0 },
  salvo: { infantry: 1, vehicle: 0.8, building: 1.2, air: 0 },
};

/** Fluggeschwindigkeit der Geschosse. Das MG trifft sofort und hat deshalb keins. */
export const PROJECTILE_SPEED: Record<Exclude<WeaponKind, 'mg' | 'bomb'>, number> = {
  cannon: 62,
  rocket: 27,
  artillery: 21,
  tower: 62,
  salvo: 26,
};

export interface WeaponDef {
  kind: WeaponKind;
  damage: number;
  /** Sekunden zwischen zwei Schüssen. */
  cooldown: number;
  range: number;
  minRange?: number;
  /** Radius des Flächenschadens. */
  splash?: number;
  /** Streuung um das Ziel. */
  spread?: number;
  /** Salve: so viele Schüsse in diesem Abstand, erst danach wird nachgeladen. */
  burst?: { count: number; interval: number };
  /** Kann nur im Stehen schießen. */
  stationary?: boolean;
  /** Lage der Mündung. `side`: Es schießen abwechselnd zwei Rohre mit diesem Abstand zur Mitte. */
  muzzle: { forward: number; height: number; side?: number };
}

/** Im hohen Bogen fliegende Geschosse. */
export const isArcing = (kind: WeaponKind): boolean => kind === 'artillery' || kind === 'salvo';

/** Schaden pro Sekunde gegen ein Ziel ohne Abzug. */
export const damagePerSecond = ({ damage, cooldown, burst }: WeaponDef): number =>
  burst ? (damage * burst.count) / (cooldown + (burst.count - 1) * burst.interval) : damage / cooldown;
