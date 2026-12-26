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
  einschlag: { name: 'Hammerschlag', warning: 5, duration: 0, radius: 17, shots: 1, damage: 2100, splash: 17 },
  teppich: { name: 'Bombenteppich', warning: 6, duration: 2.2, radius: 20, shots: 48, damage: 230, splash: 5 },
  raketenhagel: { name: 'Raketenhagel', warning: 4, duration: 12, radius: 15, shots: 66, damage: 210, splash: 4.6 },
};

/** Sekunden bis zum Einsatz und zwischen zwei Einsätzen. Ohne Strom steht der Countdown. */
export const SUPERWEAPON_CHARGE = 210;

/** Formation der Bomber: Anzahl, Abstand, Flughöhe und Breite des Streifens. */
export const BOMBERS = { count: 3, spacing: 7.5, height: 19, width: 19 };

/** Fallzeit der einzelnen Geschosse, nur sichtbar vor dem Einschlag. */
export const FALL_SECONDS = { bombe: 0.9, rakete: 1.1, einschlag: 0.7 } as const;
