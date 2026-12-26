/** Verbesserungen aus dem Techzentrum. Jede gilt für alle vorhandenen und künftigen Einheiten einer Seite. */
export type UpgradeType = 'munition' | 'panzerung' | 'antrieb' | 'westen' | 'nachschub';

export interface UpgradeDef {
  name: string;
  text: string;
  cost: number;
  seconds: number;
}

export const UPGRADES: Record<UpgradeType, UpgradeDef> = {
  munition: { name: 'Wolframmunition', text: 'Alle Waffen richten 15 % mehr Schaden an.', cost: 2000, seconds: 40 },
  panzerung: { name: 'Verbundpanzerung', text: 'Fahrzeuge und Flugzeuge halten 20 % mehr aus.', cost: 1800, seconds: 40 },
  antrieb: { name: 'Starke Motoren', text: 'Fahrzeuge fahren 15 % schneller.', cost: 1200, seconds: 30 },
  westen: { name: 'Schutzwesten', text: 'Soldaten halten 35 % mehr aus.', cost: 900, seconds: 25 },
  nachschub: { name: 'Bessere Logistik', text: 'Sammler laden 40 % mehr, dauerhaftes Einkommen steigt um 25 %.', cost: 1500, seconds: 35 },
};
export const UPGRADE_TYPES = Object.keys(UPGRADES) as UpgradeType[];

export const UPGRADE_FACTORS = { damage: 1.15, armour: 1.2, speed: 1.15, vests: 1.35, cargo: 1.4, income: 1.25 };
