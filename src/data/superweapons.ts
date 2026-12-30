/** Superwaffen. Sie laden in der Waffenzentrale auf, den Countdown sehen beide Seiten. Welche ein General hat, steht in `countries.ts`. */
export type SuperweaponType = 'einschlag' | 'teppich' | 'raketenhagel' | 'partikel' | 'atom' | 'feuersturm' | 'giftsturm' | 'drohnenschwarm' | 'hyperschall';
/** Was bei einem Treffer fällt oder einschlägt. */
export type ShotKind = 'bombe' | 'rakete' | 'einschlag' | 'strahl' | 'atom' | 'napalm' | 'gift' | 'drohne' | 'orbital' | 'taktik' | 'hyper' | 'marsch';

export interface SuperweaponDef {
  name: string;
  text: string;
  shot: ShotKind;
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
  /** Verseuchtes Gebiet, das zurückbleibt: Art, Radius und Dauer. `every`: nur jeder wievielte Treffer hinterlässt eines. */
  hazard?: { kind: HazardKind; radius: number; seconds: number; every: number };
}

export const SUPERWEAPONS: Record<SuperweaponType, SuperweaponDef> = {
  einschlag: { name: 'Hammerschlag', text: 'Ein Geschoss aus der Umlaufbahn vernichtet alles im Umkreis.', shot: 'einschlag', warning: 5, duration: 0, radius: 25, shots: 1, damage: 2600, splash: 25 },
  teppich: { name: 'Bombenteppich', text: 'Fünf Bomber legen einen breiten Streifen in Schutt.', shot: 'bombe', warning: 6, duration: 3.2, radius: 30, shots: 240, damage: 96, splash: 5.8 },
  raketenhagel: { name: 'Raketenhagel', text: 'Über hundert Raketen schlagen 14 Sekunden lang ein.', shot: 'rakete', warning: 7, duration: 14, radius: 23, shots: 130, damage: 220, splash: 5.2 },
  partikel: { name: 'Partikelstrahl', text: 'Ein gleißender Strahl aus dem All brennt eine Spirale in den Boden.', shot: 'strahl', warning: 4, duration: 10, radius: 21, shots: 100, damage: 190, splash: 5.6 },
  atom: {
    name: 'Atombombe', text: 'Gewaltige Explosion. Das Gebiet bleibt eine Minute verstrahlt und schadet Soldaten.', shot: 'atom', warning: 8, duration: 0, radius: 33, shots: 1, damage: 3600, splash: 33,
    hazard: { kind: 'strahlung', radius: 27, seconds: 60, every: 1 },
  },
  feuersturm: {
    name: 'Feuersturm', text: 'Bomber werfen Brandbomben, der Boden brennt weiter.', shot: 'napalm', warning: 6, duration: 3, radius: 28, shots: 80, damage: 330, splash: 6.8,
    hazard: { kind: 'feuer', radius: 8, seconds: 16, every: 3 },
  },
  giftsturm: {
    name: 'Giftsturm', text: 'Neun schwere Raketen, jede hinterlässt eine Giftwolke.', shot: 'gift', warning: 7.5, duration: 11, radius: 22, shots: 9, damage: 780, splash: 10,
    hazard: { kind: 'gift', radius: 9, seconds: 40, every: 1 },
  },
  drohnenschwarm: { name: 'Drohnenschwarm', text: 'Neunzig Kampfdrohnen suchen sich ihre Ziele selbst.', shot: 'drohne', warning: 8.5, duration: 13, radius: 30, shots: 90, damage: 260, splash: 4.4 },
  hyperschall: { name: 'Hyperschallschlag', text: 'Zwölf Hyperschallraketen zertrümmern nacheinander die stärksten Ziele im Gebiet.', shot: 'hyper', warning: 4, duration: 9, radius: 32, shots: 12, damage: 1900, splash: 9 },
};

/** Sekunden bis zum Einsatz und zwischen zwei Einsätzen. Ohne Strom steht der Countdown. */
export const SUPERWEAPON_CHARGE = 210;
/** Vorräte für die Atombombe, wenn der General sonst eine andere Superwaffe hat. */
export const ATOM_PRICE = 2500;

/** Superwaffen, für die Bomber über die Karte fliegen. */
export const BY_BOMBER: ReadonlySet<SuperweaponType> = new Set(['teppich', 'feuersturm']);

/** Fallzeit der einzelnen Geschosse, nur sichtbar vor dem Einschlag. */
export const FALL_SECONDS: Record<ShotKind, number> = { bombe: 0.9, rakete: 1.1, einschlag: 0.7, strahl: 0.02, atom: 2.6, napalm: 0.9, gift: 1.5, drohne: 1.6, orbital: 0.02, taktik: 1.7, hyper: 0.45, marsch: 1.7 };

/** Weg des Partikelstrahls: Spirale von außen nach innen. `t`: Anteil der Dauer. */
export function beamOffset(t: number): [x: number, z: number] {
  const r = (SUPERWEAPONS.partikel.radius - 3) * (1 - t * 0.92);
  const a = t * 17;
  return [Math.cos(a) * r, Math.sin(a) * r];
}

/** Gefährliche Gebiete. Sie schaden beiden Seiten. */
export type HazardKind = 'strahlung' | 'feuer' | 'gift';
export const HAZARDS: Record<HazardKind, { name: string; infantry: number; vehicle: number; building: number }> = {
  /** Schaden je Sekunde. */
  strahlung: { name: 'Verstrahlt', infantry: 5, vehicle: 1.5, building: 0 },
  feuer: { name: 'Brennt', infantry: 16, vehicle: 6, building: 14 },
  gift: { name: 'Vergiftet', infantry: 10, vehicle: 0.5, building: 0 },
};
/** Alle so viele Sekunden wird der Schaden verrechnet. */
export const HAZARD_TICK = 0.5;
