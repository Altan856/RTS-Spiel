/** Superwaffen. Sie laden in der Waffenzentrale auf, den Countdown sehen beide Seiten. */
export type SuperweaponType = 'einschlag' | 'teppich' | 'raketenhagel';

export interface SuperweaponDef {
  name: string;
  /** Vorwarnung in Sekunden zwischen Auslösen und erstem Einschlag. */
  warning: number;
  /** Dauer des Angriffs ab dem ersten Einschlag. */
  duration: number;
  /** Getroffenes Gebiet, für die Zielanzeige. */
  radius: number;
  shots: number;
  damage: number;
  /** Radius des Flächenschadens je Treffer. */
  splash: number;
}

export const SUPERWEAPONS: Record<SuperweaponType, SuperweaponDef> = {
  einschlag: { name: 'Hammerschlag', warning: 5, duration: 0, radius: 25, shots: 1, damage: 2600, splash: 25 },
  teppich: { name: 'Bombenteppich', warning: 6, duration: 3.2, radius: 30, shots: 96, damage: 240, splash: 5.8 },
  raketenhagel: { name: 'Raketenhagel', warning: 4, duration: 14, radius: 23, shots: 130, damage: 220, splash: 5.2 },
};

/** Sekunden bis zum Einsatz und zwischen zwei Einsätzen. Ohne Strom steht der Countdown. */
export const SUPERWEAPON_CHARGE = 210;

/** Formation der Bomber: Anzahl, Abstand, Flughöhe und Breite des Streifens. */
export const BOMBERS = { count: 5, spacing: 6.5, height: 19, width: 28 };

/** Fallzeit der einzelnen Geschosse, nur sichtbar vor dem Einschlag. */
export const FALL_SECONDS = { bombe: 0.9, rakete: 1.1, einschlag: 0.7 } as const;
