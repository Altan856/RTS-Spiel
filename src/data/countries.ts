/**
 * Länder: jedes hat eigenes Aussehen, eine eigene Bauweise, drei Generäle, eigene Superwaffen und eigene Verteidigung.
 * Neue Länder kommen hier als Eintrag dazu, mit Modellen unter `src/assets/models/<look>-*`.
 */
import type { BuildingDef, BuildingType } from './buildings';
import type { Look } from './construction';
import type { GeneralType } from './generals';
import type { SuperweaponType } from './superweapons';
import type { UnitDef, UnitType } from './units';

export type CountryType = 'syndikat' | 'usa' | 'china' | 'grf' | 'tuerkei' | 'russland' | 'europa' | 'arabien' | 'indien' | 'pakistan' | 'japan' | 'afrika' | 'suedamerika';

export interface CountryDef {
  name: string;
  look: Look;
  /** Besonderheit in einem Satz. */
  perk: string;
  generals: Record<GeneralType, string>;
  superweapons: Record<GeneralType, SuperweaponType>;
  /** Einheit, die nur dieses Land hat, und weitere eigene. */
  special?: UnitType;
  extra?: readonly UnitType[];
  /** Eigene Ausführung einer Einheit, die alle haben. */
  units?: Partial<Record<UnitType, Partial<UnitDef>>>;
  /** Faktoren auf alle Einheiten. */
  sight: number;
  cost: number;
  /** Faktor auf die Lebenspunkte der Einheiten. */
  hp: number;
  /** Faktor auf die Bauzeit der Einheiten. */
  pace: number;
  /** Zusätzliche Täuschkörper je Flugzeug. */
  flares: number;
  /** Kommt ganz ohne Strom aus: keine Kraftwerke, kein Verbrauch. */
  noPower?: boolean;
  /** Abweichungen einzelner Gebäude, zum Beispiel Name, Art der Energie oder Bewaffnung. */
  buildings: Partial<Record<BuildingType, Partial<BuildingDef>>>;
}

export const COUNTRIES: Record<CountryType, CountryDef> = {
  usa: {
    name: 'USA', look: 'usa', perk: 'Sieht weiter, mehr Täuschkörper, Kampfdrohne. Einheiten sind zäher, kosten aber etwas mehr.',
    generals: { panzer: 'General Reed', luft: 'General Hayes', artillerie: 'General Mason' },
    superweapons: { panzer: 'partikel', luft: 'teppich', artillerie: 'einschlag' },
    special: 'drohne', sight: 1.2, cost: 1.04, hp: 1.08, pace: 1, flares: 1,
    buildings: {
      kraftwerk: { name: 'Kernreaktor', text: 'Zwei kleine Reaktoren und Solarflächen liefern viel Energie.', power: 12, cost: 580 },
      turm: {
        name: 'Raketenbatterie', text: 'Lenkraketen gegen Fahrzeuge und Gebäude, mit großer Reichweite.', cost: 750,
        weapon: { kind: 'missile', damage: 52, cooldown: 1.15, range: 22, muzzle: { forward: 1.5, height: 3.95, side: 0.62 } },
      },
      handel: { name: 'Versorgungszentrum', text: 'Bekommt laufend Nachschub aus der Luft: dauerhaftes Einkommen, auch ohne Vorräte auf der Karte.' },
    },
  },
  china: {
    name: 'China', look: 'china', perk: 'Baut Einheiten schneller, hat Feuerwalze und Atombombe. Sieht weniger weit.',
    generals: { panzer: 'General Wei', luft: 'General Lin', artillerie: 'General Zhao' },
    superweapons: { panzer: 'atom', luft: 'feuersturm', artillerie: 'raketenhagel' },
    special: 'walze', sight: 0.9, cost: 1, hp: 1, pace: 0.92, flares: 0,
    buildings: {
      kraftwerk: { name: 'Kohlekraftwerk', text: 'Zwei Kühltürme und ein Kohlelager liefern günstig Energie.', power: 10, cost: 480 },
      turm: {
        name: 'Zwillingsgeschütz', text: 'Zwei schwere Kanonen in einem runden Panzerturm.',
        weapon: { kind: 'tower', damage: 40, cooldown: 0.95, range: 18.5, muzzle: { forward: 2.85, height: 3.78, side: 0.32 } },
      },
      handel: { name: 'Rechenzentrum', text: 'Verdient dauerhaft Geld, auch wenn die Lager leer sind.' },
    },
  },
  grf: {
    name: 'GRF', look: 'grf', perk: 'Braucht keinen Strom. Truppen sind billig, aber leichter gepanzert, Gebäude teurer. Kampfwagen, ferngesteuerte Sprengwagen und Giftraketen.',
    generals: { panzer: 'Kommandant Kobra', luft: 'Kommandant Milan', artillerie: 'Kommandant Skorpion' },
    superweapons: { panzer: 'giftsturm', luft: 'drohnenschwarm', artillerie: 'raketenhagel' },
    special: 'technical', extra: ['sprengwagen'], sight: 1, cost: 0.95, hp: 0.86, pace: 1, flares: 0, noPower: true,
    buildings: {
      hq: { name: 'Lager', text: 'Kommandozelt der Widerstandsfront. Bildet Bulldozer aus.' },
      kaserne: { name: 'Ausbildungslager', cost: 700, text: 'Zelte und Übungsplatz, hier entstehen Soldaten.' },
      fabrik: { name: 'Werkstatt', cost: 1900, text: 'Schweißt aus allem Fahrbaren Kampfwagen und Panzer.' },
      raffinerie: { name: 'Umschlagplatz', cost: 1700, text: 'Hier laden die Sammler ihre Vorräte ab.' },
      labor: { name: 'Bastelwerkstatt', cost: 1700, text: 'Schaltet schwere Einheiten und Verbesserungen frei.' },
      waffe: { name: 'Raketenversteck', text: 'Lädt die Superwaffe deines Kommandanten auf.' },
      werft: { name: 'Fischerhafen', text: 'Rüstet Kutter und Frachter zu Kriegsschiffen um. Muss an tiefem Wasser stehen.' },
      flugfeld: { name: 'Feldflugplatz', cost: 1700, text: 'Sandpiste mit Tarnnetzen. Platz für sechs Jets.' },
      turm: {
        name: 'Raketennest', text: 'Schützen mit Raketenwerfern hinter Sandsäcken. Trifft Boden und Luft.', cost: 500,
        weapon: { kind: 'rocket', damage: 34, cooldown: 0.95, range: 18, muzzle: { forward: 1.1, height: 3.2, side: 0.6 } },
      },
      luftabwehr: { name: 'Flakstellung', text: 'Vierlingsflak gegen Flugzeuge, auch gut gegen Infanterie.', cost: 550, weapon: { kind: 'gatling', damage: 7.5, cooldown: 0.12, range: 24, muzzle: { forward: 2, height: 3.3, side: 0.5 } } },
      handel: { name: 'Schwarzmarkt', text: 'Dauerhaftes Einkommen aus dunklen Geschäften, auch ohne Vorräte auf der Karte.' },
    },
  },
  tuerkei: {
    name: 'Türkei', look: 'tuerkei', perk: 'Meister der Drohnen: Langstreckendrohne, weite Sicht. Flugzeuge haben mehr Täuschkörper.',
    generals: { panzer: 'General Aslan', luft: 'General Yıldırım', artillerie: 'General Demir' },
    superweapons: { panzer: 'hyperschall', luft: 'drohnenschwarm', artillerie: 'einschlag' },
    special: 'langdrohne', sight: 1.12, cost: 0.97, hp: 1.05, pace: 1, flares: 1,
    buildings: {
      kraftwerk: { name: 'Erdwärmekraftwerk', text: 'Heißer Dampf aus der Tiefe treibt die Turbinen.', power: 10, cost: 500 },
      turm: { name: 'Lenkwaffenturm', text: 'Zwei Kästen mit Lenkraketen gegen Fahrzeuge und Gebäude.', cost: 700, weapon: { kind: 'missile', damage: 46, cooldown: 1.1, range: 21, muzzle: { forward: 1.4, height: 3.95, side: 0.72 } } },
      handel: { name: 'Basar', text: 'Handel bringt dauerhaft Geld, auch ohne Vorräte auf der Karte.' },
    },
  },
  russland: {
    name: 'Russland', look: 'russland', perk: 'Schwere Panzerung und der Glutwerfer. Dafür langsamer in der Fertigung.',
    generals: { panzer: 'General Wolkow', luft: 'General Sokolow', artillerie: 'General Morosow' },
    superweapons: { panzer: 'atom', luft: 'teppich', artillerie: 'raketenhagel' },
    special: 'glutwerfer', sight: 0.95, cost: 1, hp: 1.12, pace: 1.12, flares: 0,
    buildings: {
      kraftwerk: { name: 'Gasturbinenwerk', text: 'Erdgas aus großen Tanks treibt zwei Turbinen an.', power: 11, cost: 540 },
      turm: { name: 'Festungsturm', text: 'Zwei schwere Rohre hinter dickem Beton.', cost: 720, hp: 1500, weapon: { kind: 'tower', damage: 40, cooldown: 0.95, range: 19, muzzle: { forward: 2.85, height: 3.78, side: 0.32 } } },
      handel: { name: 'Rohstoffbörse', text: 'Verkauf von Rohstoffen bringt dauerhaft Geld.' },
    },
  },
  europa: {
    name: 'Europa', look: 'europa', perk: 'Laserabwehr gegen Flugzeuge und sauberer Windstrom. Einheiten sind gut geschützt.',
    generals: { panzer: 'General Brandt', luft: 'General Moreau', artillerie: 'General Lindqvist' },
    superweapons: { panzer: 'partikel', luft: 'feuersturm', artillerie: 'einschlag' },
    special: 'lichtlanze', sight: 1.08, cost: 0.98, hp: 1.2, pace: 1, flares: 1,
    buildings: {
      kraftwerk: { name: 'Windpark', text: 'Drei Windräder mit Speicher liefern sauberen Strom.', power: 11, cost: 500 },
      turm: { name: 'Laserturm', text: 'Bündelt Licht auf ein Ziel. Trifft auch Flugzeuge.', cost: 650, power: -2, weapon: { kind: 'laser', damage: 7.2, cooldown: 0.1, range: 20.5, muzzle: { forward: 0.95, height: 3.92 } } },
      handel: { name: 'Logistikzentrum', text: 'Verdient dauerhaft Geld, auch wenn die Lager leer sind.' },
    },
  },
  arabien: {
    name: 'Arabische Union', look: 'arabien', perk: 'Reiche Kassen: Handelsposten verdienen mehr. Schnelle Wüstenjäger, aber dünne Panzerung.',
    generals: { panzer: 'General Al-Nasir', luft: 'General Haddad', artillerie: 'General Qasim' },
    superweapons: { panzer: 'einschlag', luft: 'feuersturm', artillerie: 'raketenhagel' },
    special: 'wuestenjaeger', sight: 1.05, cost: 0.98, hp: 0.96, pace: 0.96, flares: 0,
    buildings: {
      kraftwerk: { name: 'Solarturm', text: 'Spiegel bündeln die Sonne auf einen Turm.', power: 11, cost: 540 },
      turm: { name: 'Wüstenfestung', text: 'Zwillingskanone auf einem Lehmziegelturm.', cost: 640, weapon: { kind: 'tower', damage: 35, cooldown: 0.85, range: 19.5, muzzle: { forward: 2.85, height: 3.78, side: 0.32 } } },
      handel: { name: 'Ölhandel', text: 'Der Verkauf von Öl bringt besonders viel Geld.', income: 18 },
    },
  },
  indien: {
    name: 'Indien', look: 'indien', perk: 'Günstige, große Armee und der Donnerkeil mit Überschallraketen.',
    generals: { panzer: 'General Rathore', luft: 'General Iyer', artillerie: 'General Khanna' },
    superweapons: { panzer: 'atom', luft: 'teppich', artillerie: 'einschlag' },
    special: 'donnerkeil', sight: 1, cost: 0.96, hp: 0.98, pace: 0.96, flares: 0,
    buildings: {
      kraftwerk: { name: 'Solarpark', text: 'Große Solarfelder mit Umspannwerk.', power: 9, cost: 460 },
      turm: { name: 'Sandsteinfestung', text: 'Schnelle Zwillingskanone hinter rotem Sandstein.', cost: 640, weapon: { kind: 'tower', damage: 30, cooldown: 0.72, range: 19, muzzle: { forward: 2.85, height: 3.78, side: 0.32 } } },
      handel: { name: 'Technologiepark', text: 'Programmierer verdienen dauerhaft Geld.' },
    },
  },
  pakistan: {
    name: 'Pakistan', look: 'pakistan', perk: 'Der flinke Bergpanzer schießt doppelt so schnell. Raketentruppen und Abwehr sind günstig.',
    generals: { panzer: 'General Durrani', luft: 'General Rehman', artillerie: 'General Baloch' },
    superweapons: { panzer: 'atom', luft: 'drohnenschwarm', artillerie: 'raketenhagel' },
    special: 'bergpanzer', sight: 1, cost: 0.95, hp: 0.99, pace: 0.97, flares: 1,
    buildings: {
      kraftwerk: { name: 'Wasserkraftwerk', text: 'Ein Staudamm mit zwei Turbinen.', power: 10, cost: 500 },
      turm: { name: 'Raketenturm', text: 'Lenkraketen gegen Boden und Luft.', cost: 640, weapon: { kind: 'rocket', damage: 38, cooldown: 0.98, range: 19, muzzle: { forward: 1.4, height: 3.95, side: 0.72 } } },
      handel: { name: 'Textilhandel', text: 'Der Export bringt dauerhaft Geld.' },
    },
  },
  japan: {
    name: 'Japan', look: 'japan', perk: 'Spitzentechnik: Railgun-Panzer, weite Sicht, präzise Abwehr, Träger mit Sturzdrohnen. Kleine, teure Armee.',
    generals: { panzer: 'General Takeda', luft: 'General Mori', artillerie: 'General Sato' },
    superweapons: { panzer: 'partikel', luft: 'drohnenschwarm', artillerie: 'einschlag' },
    units: { traeger: { text: 'Startrampe für Sturzdrohnen: Statt Jets stehen sechs unbemannte Drohnen bereit, die sich auf ihr Ziel stürzen. Verbrauchte ersetzt er schnell. Tippe auf einen Gegner oder an Land, und sie fliegen los.', squadron: { type: 'sturzdrohne', count: 6, range: 62, every: 6, patrol: 0 } } },
    special: 'railpanzer', sight: 1.15, cost: 1.04, hp: 1.09, pace: 0.96, flares: 1,
    buildings: {
      kraftwerk: { name: 'Fusionsreaktor', text: 'Ein Ringreaktor liefert viel Strom auf kleinem Raum.', power: 14, cost: 680 },
      turm: { name: 'Railgun-Turm', text: 'Durchschlägt jede Panzerung und trifft auch Flugzeuge. Feuert langsam.', cost: 900, power: -4, weapon: { kind: 'railgun', damage: 105, cooldown: 3.1, range: 23, muzzle: { forward: 2.55, height: 3.9 } } },
      handel: { name: 'Elektronikwerk', text: 'Der Verkauf von Technik bringt dauerhaft Geld.' },
    },
  },
  afrika: {
    name: 'Afrikanische Union', look: 'afrika', perk: 'Schwärme schneller Kampfgespanne. Alles ist billig und schnell gebaut, aber leicht.',
    generals: { panzer: 'General Okoye', luft: 'General Diallo', artillerie: 'General Tesfaye' },
    superweapons: { panzer: 'raketenhagel', luft: 'feuersturm', artillerie: 'giftsturm' },
    special: 'kampfgespann', sight: 1.05, cost: 0.86, hp: 0.95, pace: 0.86, flares: 0,
    buildings: {
      kraftwerk: { name: 'Sonnenkraftwerk', text: 'Solarfelder über Lehmbauten.', power: 8, cost: 420 },
      turm: { name: 'Lehmfestung', text: 'Zwillingskanone auf einem dicken Lehmturm.', cost: 560, weapon: { kind: 'tower', damage: 31, cooldown: 0.86, range: 18.5, muzzle: { forward: 2.85, height: 3.78, side: 0.32 } } },
      handel: { name: 'Karawanserei', text: 'Karawanen bringen dauerhaft Geld.' },
    },
  },
  suedamerika: {
    name: 'Südamerika', look: 'suedamerika', perk: 'Der Radpanzer Jaguar jagt schnell und weit. Sammler und Bau sind günstig.',
    generals: { panzer: 'General Vargas', luft: 'General Oliveira', artillerie: 'General Quispe' },
    superweapons: { panzer: 'einschlag', luft: 'feuersturm', artillerie: 'giftsturm' },
    special: 'jaguar', sight: 1.04, cost: 0.94, hp: 0.99, pace: 0.98, flares: 0,
    buildings: {
      kraftwerk: { name: 'Biogasanlage', text: 'Gärkuppeln machen aus Pflanzen Strom.', power: 10, cost: 480 },
      turm: { name: 'Bastion', text: 'Zwillingskanone auf einer alten Hafenfestung.', cost: 640, weapon: { kind: 'tower', damage: 34, cooldown: 0.84, range: 19, muzzle: { forward: 2.85, height: 3.78, side: 0.32 } } },
      handel: { name: 'Kaffeehandel', text: 'Der Export bringt dauerhaft Geld.' },
    },
  },
  syndikat: {
    name: 'Syndikat', look: '', perk: 'Söldner mit robuster Technik zum normalen Preis.',
    generals: { panzer: 'General Stahl', luft: 'General Sturm', artillerie: 'General Donner' },
    superweapons: { panzer: 'einschlag', luft: 'teppich', artillerie: 'raketenhagel' },
    sight: 1, cost: 1, hp: 1, pace: 1, flares: 0,
    buildings: { kraftwerk: { name: 'Gaskraftwerk', text: 'Gasturbinen mit zwei Kühltürmen liefern Energie.' } },
  },
};

export const COUNTRY_TYPES = Object.keys(COUNTRIES) as CountryType[];
