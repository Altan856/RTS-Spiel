/** Was jede Runde anders macht: Spielstile des Computers, Ereignisse auf der Karte und Siegziele. */
import type { BuildingType } from './buildings';
import type { UnitType } from './units';

/* ---------- Spielstile ---------- */

export type StyleType = 'seemacht' | 'guerilla' | 'drohnenkrieg' | 'raketenregen' | 'ausgewogen' | 'blitz' | 'festung' | 'luftmacht' | 'masse' | 'panzerkeil' | 'technik';
export interface StyleDef {
  name: string;
  /** Hinweis der Aufklärung kurz nach dem Start. */
  hint: string;
  /** Faktoren auf erste Welle, Abstand der Wellen, Größe und Wachstum der Wellen, Abstand der Störangriffe. */
  first: number;
  gap: number;
  size: number;
  growth: number;
  raid: number;
  /** Faktor auf Größe und Zahl der Schiffe. Über 1 gibt es den Stil nur auf Karten mit Meer. */
  navy?: number;
  /** Eigener Bauplan, sonst der übliche aus `ai.ts`. */
  plan?: readonly BuildingType[];
  /** Faktoren auf die Gewichte in Kaserne, Fabrik und Flughafen, auf die Zahl der Soldaten und der Flugzeuge. */
  weights: Partial<Record<UnitType, number>>;
  infantry: number;
  aircraft: number;
  /** Faktor auf das Einkommen, damit alle Stile gleich gefährlich sind. Gemessen in Partien gegen „Ausgewogen“. */
  income: number;
}
const OPENING = ['kraftwerk', 'raffinerie', 'kaserne', 'fabrik'] as const;
export const STYLES: Record<StyleType, StyleDef> = {
  ausgewogen: { name: 'Ausgewogen', hint: 'Der Gegner mischt seine Truppen. Rechne mit allem.', first: 1, gap: 1, size: 1, growth: 1, raid: 1, weights: {}, infantry: 1, aircraft: 1, income: 1 },
  blitz: {
    name: 'Blitzangriff', hint: 'Der Gegner setzt auf schnelle, frühe Angriffe. Bau zeitig Türme!', first: 0.6, gap: 0.75, size: 0.95, growth: 1, raid: 0.6,
    plan: ['kraftwerk', 'raffinerie', 'kaserne', 'fabrik', 'kraftwerk', 'raffinerie', 'fabrik', 'turm', 'handel', 'labor', 'kraftwerk', 'flugfeld', 'handel', 'waffe', 'kraftwerk', 'turm'],
    weights: { fuchs: 1.5, bulle: 1.3, haubitze: 0.6, rakete: 1.4, technical: 1.8, jaguar: 1.8, wuestenjaeger: 1.8 }, infantry: 1.2, aircraft: 0.7, income: 1.18,
  },
  festung: {
    name: 'Festung', hint: 'Der Gegner gräbt sich ein und baut an einer Superwaffe. Lass ihm keine Zeit!', first: 1.4, gap: 1.25, size: 1.5, growth: 1.3, raid: 1.6,
    plan: [...OPENING, 'turm', 'kraftwerk', 'raffinerie', 'turm', 'labor', 'pak', 'kraftwerk', 'flak', 'waffe', 'turm', 'handel', 'kraftwerk', 'rampe', 'pak', 'turm', 'handel', 'flak', 'flugfeld', 'kraftwerk', 'turm'],
    weights: { haubitze: 2, hagel: 2, koloss: 1.6, fuchs: 0.4 }, infantry: 0.8, aircraft: 0.5, income: 1.1,
  },
  luftmacht: {
    name: 'Luftmacht', hint: 'Der Gegner baut auf seine Luftwaffe. Himmelswall, Adlerauge und Jäger helfen.', first: 1, gap: 1, size: 1, growth: 1.1, raid: 1,
    plan: [...OPENING, 'turm', 'kraftwerk', 'raffinerie', 'flugfeld', 'handel', 'fabrik', 'flugfeld', 'labor', 'kraftwerk', 'waffe', 'handel', 'flak', 'turm', 'kraftwerk', 'rampe', 'handel'],
    weights: { habicht: 1.6, sperber: 1.4 }, infantry: 1.1, aircraft: 1.6, income: 1.4,
  },
  masse: {
    name: 'Massenheer', hint: 'Der Gegner schickt Soldaten in Massen. Flächenwaffen und Bunker sind jetzt gut.', first: 1, gap: 1.05, size: 1.5, growth: 1.4, raid: 1,
    plan: ['kraftwerk', 'raffinerie', 'kaserne', 'kaserne', 'fabrik', 'kraftwerk', 'raffinerie', 'kaserne', 'handel', 'turm', 'labor', 'kraftwerk', 'handel', 'flugfeld', 'waffe', 'turm', 'kraftwerk', 'handel'],
    weights: { schuetze: 1.3, rakete: 1.6, moerser: 1.6, bulle: 0.8 }, infantry: 2.4, aircraft: 0.6, income: 1.15,
  },
  panzerkeil: {
    name: 'Panzerkeil', hint: 'Der Gegner rollt mit schweren Panzern an. Halte Raketentrupps bereit.', first: 1.1, gap: 1.1, size: 1.1, growth: 1.3, raid: 1.2,
    plan: [...OPENING, 'kraftwerk', 'raffinerie', 'fabrik', 'labor', 'turm', 'handel', 'kraftwerk', 'handel', 'flugfeld', 'waffe', 'kraftwerk', 'turm', 'pak', 'fabrik'],
    weights: { koloss: 2.4, bulle: 1.5, bergpanzer: 2, railpanzer: 2, fuchs: 0.4 }, infantry: 0.6, aircraft: 0.6, income: 1.1,
  },
  technik: {
    name: 'Spezialkräfte', hint: 'Der Gegner setzt auf Technik, Störtrupps und Spezialeinheiten.', first: 1.25, gap: 1.15, size: 0.85, growth: 0.95, raid: 0.55,
    plan: [...OPENING, 'kraftwerk', 'labor', 'raffinerie', 'flugfeld', 'turm', 'waffe', 'kraftwerk', 'handel', 'rampe', 'handel', 'flak', 'turm', 'kraftwerk', 'pak'],
    weights: { scharfschuetze: 2.6, taifun: 1.4, drohne: 1.4, langdrohne: 1.4, lichtlanze: 1.4, glutwerfer: 1.3, donnerkeil: 1.3 }, infantry: 1, aircraft: 1.1, income: 0.98,
  },
  guerilla: {
    name: 'Nadelstiche', hint: 'Der Gegner meidet die große Schlacht. Er kommt oft, mit kleinen schnellen Trupps, und jagt deine Sammler. Sichere deine Wege!', first: 0.75, gap: 0.6, size: 0.6, growth: 0.6, raid: 0.35,
    weights: { fuchs: 2.4, technical: 2, jaguar: 1.8, wuestenjaeger: 1.8, bulle: 0.8, koloss: 0.3, haubitze: 0.4 }, infantry: 0.8, aircraft: 0.8, income: 1.1,
  },
  drohnenkrieg: {
    name: 'Drohnenkrieg', hint: 'Der Gegner setzt auf Drohnen und Hubschrauber im Schwarm. Himmelswall und Flugabwehrpanzer sind jetzt Gold wert.', first: 1.1, gap: 1, size: 0.9, growth: 1.1, raid: 1.1,
    plan: [...OPENING, 'kraftwerk', 'raffinerie', 'flugfeld', 'turm', 'handel', 'labor', 'flugfeld', 'kraftwerk', 'waffe', 'handel', 'flak', 'kraftwerk', 'rampe', 'turm'],
    weights: { drohne: 3, langdrohne: 3, kamikaze: 3.4, falke: 1.8, adler: 1.8, habicht: 0.6, sperber: 0.7 }, infantry: 0.9, aircraft: 1.7, income: 1.25,
  },
  raketenregen: {
    name: 'Raketenregen', hint: 'Der Gegner schießt aus der Ferne: Haubitzen, Raketenwerfer, Startrampen. Bau Abfangschilde in deine Basis und greif seine Werfer an.', first: 1.2, gap: 1.15, size: 1.1, growth: 1.1, raid: 1.3,
    plan: [...OPENING, 'kraftwerk', 'raffinerie', 'labor', 'turm', 'rampe', 'handel', 'kraftwerk', 'fabrik', 'waffe', 'handel', 'kraftwerk', 'rampe', 'flak', 'turm'],
    weights: { haubitze: 2.4, hagel: 2.6, moerser: 2, bulle: 0.9, donnerkeil: 1.8 }, infantry: 0.9, aircraft: 0.6, income: 1.15,
  },
  seemacht: {
    name: 'Seemacht', hint: 'Der Gegner setzt alles auf seine Flotte. Bau Häfen, Schiffe und Torpedojets, sonst liegt er bald vor deiner Küste.', first: 1.2, gap: 1.2, size: 0.9, growth: 1, raid: 1.3, navy: 1.6,
    weights: { zerstoerer: 1.5, kreuzer: 1.4, schlachtschiff: 2, traeger: 1.6 }, infantry: 0.8, aircraft: 0.9, income: 1.05,
  },
};
/** Stile, die nur mit Meer Sinn ergeben. */
export const SEA_STYLES: readonly StyleType[] = ['seemacht'];
export const STYLE_TYPES = Object.keys(STYLES) as StyleType[];

/* ---------- Ereignisse ---------- */

export type EventType = 'abwurf' | 'panzer' | 'satellit' | 'kopfgeld' | 'boom';
export interface EventDef {
  name: string;
  text: string;
  /** Wie oft es im Vergleich zu den anderen kommt. */
  weight: number;
  /** Dauer in Sekunden, 0 = sofort vorbei. */
  seconds: number;
  /** Braucht Landwege zwischen den Basen. */
  land?: boolean;
}
export const EVENTS: Record<EventType, EventDef> = {
  abwurf: { name: 'Versorgungsabwurf', text: 'Drei Kisten mit Vorräten gehen an Fallschirmen nieder. Wer zuerst da ist, bekommt sie!', weight: 30, seconds: 0, land: true },
  panzer: { name: 'Verlassene Panzer', text: 'Irgendwo stehen herrenlose Panzer. Schick jemanden hin, dann gehören sie dir!', weight: 18, seconds: 0, land: true },
  satellit: { name: 'Satellitenbild', text: 'Du siehst für kurze Zeit die ganze Karte.', weight: 12, seconds: 25 },
  kopfgeld: { name: 'Kopfgeld', text: 'Jeder Abschuss bringt jetzt Vorräte. Zeit für einen Angriff!', weight: 16, seconds: 70 },
  boom: { name: 'Hochbetrieb', text: 'Sammler liefern die nächste Zeit deutlich mehr ab. Beschütze sie!', weight: 14, seconds: 75 },
};
export const EVENT_RULES = {
  /** Erstes Ereignis nach so vielen Sekunden, danach Abstände zwischen diesen beiden Werten. */
  first: 120,
  every: [85, 150],
  /** Kisten: Inhalt in Vorräten, Panzer je Kiste, Umkreis zum Einsammeln, Haltbarkeit und Dauer des Falls in Sekunden. */
  supplies: 900,
  tanks: ['bulle', 'bulle'] as readonly UnitType[],
  reach: 3.6,
  keep: 140,
  fall: 5,
  /** So weit von der Kartenmitte höchstens, als Anteil der Kantenlänge. */
  spread: 0.24,
  bounty: 0.4,
  harvest: 1.6,
  /** So viele Truppen schickt der Computer zu einer Kiste. */
  aiSquad: 3,
};

/* ---------- Siegziele ---------- */

export type VictoryType = 'vernichten' | 'vorherrschaft';
export const VICTORY: Record<VictoryType, { name: string; text: string }> = {
  vernichten: { name: 'Vernichtung', text: 'Zerstöre alle Gebäude des Gegners.' },
  vorherrschaft: { name: 'Vorherrschaft', text: 'Halte die Stellungen A, B und C mit Bodentruppen. Jede bringt einen Punkt je Sekunde, 1.200 Punkte gewinnen.' },
};
export const VICTORY_TYPES = Object.keys(VICTORY) as VictoryType[];
export const ZONES = { points: 1200, /** Erst danach zählen Punkte. */ opens: 90, radius: 9, captureSeconds: 8, /** Wachen je Stellung beim Computer. */ guards: 4 };
