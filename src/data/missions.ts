/** Fünf Kampagnen und die Generals-Herausforderung. Alles sind Daten, die Regeln stehen in `src/sim/mission.ts`. */
import type { BuildingType } from './buildings';
import type { CountryType } from './countries';
import type { Difficulty } from './difficulty';
import type { GeneralType } from './generals';
import type { MapType } from './map';
import type { UnitType } from './units';

/** Ziel einer Mission. Alle müssen erfüllt sein. */
export type Goal =
  | { type: 'vernichten'; text: string }
  | { type: 'zerstoeren'; building: BuildingType; text: string }
  | { type: 'halten'; seconds: number; text: string }
  | { type: 'einnehmen'; building: BuildingType; text: string }
  | { type: 'bauen'; building: BuildingType; count: number; text: string }
  | { type: 'ausbilden'; unit: UnitType; count: number; text: string }
  | { type: 'oelpumpen'; count: number; text: string }
  /** Feindliche Schiffe versenken. */
  | { type: 'versenken'; count: number; text: string }
  /** So viele eigene Truppen in ein Gebiet bringen, zu Fuß, im Boot oder am Fallschirm. `at`: Kartenmitte oder feindliches Hauptquartier, `radius` in Zellen. */
  | { type: 'erreichen'; at: 'mitte' | 'gegner'; radius: number; count: number; text: string };

/** Etwas, das zu einer bestimmten Zeit geschieht. */
export interface MissionEvent {
  at: number;
  text: string;
  /** Verstärkung: Seite, Einheiten und Ort in Zellen ab dem Hauptquartier dieser Seite. */
  units?: { team: 0 | 1; list: UnitType[]; x: number; z: number; attack?: boolean };
}

export interface MissionDef {
  title: string;
  /** Lage vor dem Einsatz. */
  briefing: string;
  /** Meldung nach dem Sieg. */
  outcome: string;
  map: MapType;
  general: GeneralType;
  foe: { country: CountryType; general: GeneralType };
  difficulty: Difficulty;
  money: number;
  foeMoney: number;
  goals: Goal[];
  /** Fertige Gebäude zu Beginn, in Zellen ab dem Hauptquartier. */
  start?: { team: 0 | 1; building: BuildingType; x: number; z: number }[];
  troops?: { team: 0 | 1; list: UnitType[]; x: number; z: number }[];
  events?: MissionEvent[];
  /** Bis dahin müssen alle Ziele erfüllt sein, sonst ist die Mission verloren. */
  deadline?: { seconds: number; text: string };
}

export interface CampaignDef {
  country: CountryType;
  title: string;
  text: string;
  missions: MissionDef[];
}

export const CAMPAIGNS: CampaignDef[] = [
  {
    country: 'usa', title: 'Operation Morgenlicht', text: 'Die USA sichern die Nachschubstraße gegen die GRF.',
    missions: [
      {
        title: 'Brückenkopf', map: 'duenen', general: 'panzer', foe: { country: 'grf', general: 'panzer' }, difficulty: 0, money: 9000, foeMoney: 3000,
        briefing: 'Die GRF hat das Dünenmeer besetzt und überfällt jeden Konvoi. Deine Vorhut ist gelandet. Errichte einen Stützpunkt und nimm ihnen die Ölquellen.',
        outcome: 'Der Brückenkopf steht. Aus abgefangenen Funksprüchen wissen wir: Der Feind baut etwas Großes in den Bergen.',
        goals: [
          { type: 'bauen', building: 'raffinerie', count: 1, text: 'Baue ein Depot' },
          { type: 'oelpumpen', count: 2, text: 'Besetze zwei Ölpumpen mit Soldaten' },
          { type: 'vernichten', text: 'Vertreibe die GRF' },
        ],
        troops: [{ team: 0, list: ['bulle', 'bulle', 'pionier', 'schuetze', 'schuetze'], x: 6, z: 3 }],
        events: [{ at: 150, text: 'Verstärkung trifft ein: zwei Panzer und ein Transporter.', units: { team: 0, list: ['bulle', 'bulle', 'transporter'], x: 5, z: 8 } }],
      },
      {
        title: 'Der Frostpass', map: 'frost', general: 'artillerie', foe: { country: 'grf', general: 'artillerie' }, difficulty: 1, money: 9000, foeMoney: 9000,
        briefing: 'Im Gebirge steht ein Raketenversteck. In wenigen Minuten ist es einsatzbereit. Halte die Pässe, dann zerstöre es, bevor es unsere Städte erreicht.',
        outcome: 'Das Versteck ist zerstört. Die Spur der Waffen führt übers Meer.',
        goals: [{ type: 'halten', seconds: 240, text: 'Halte deine Basis vier Minuten' }, { type: 'zerstoeren', building: 'waffe', text: 'Zerstöre das Raketenversteck' }],
        start: [{ team: 1, building: 'waffe', x: 6, z: -4 }, { team: 0, building: 'kraftwerk', x: 6, z: -1 }, { team: 0, building: 'turm', x: 9, z: -7 }],
        events: [
          { at: 60, text: 'Feindliche Kampfwagen im westlichen Pass!', units: { team: 1, list: ['technical', 'technical', 'technical', 'schuetze', 'schuetze'], x: -6, z: 6, attack: true } },
          { at: 200, text: 'Sie versuchen es noch einmal, diesmal mit Panzern.', units: { team: 1, list: ['bulle', 'bulle', 'technical', 'technical', 'rakete', 'rakete'], x: -6, z: 6, attack: true } },
        ],
      },
      {
        title: 'Smaragdküste', map: 'bucht', general: 'luft', foe: { country: 'grf', general: 'luft' }, difficulty: 1, money: 14000, foeMoney: 12000,
        briefing: 'Hier werden die Waffen verschifft. Unsere Flotte kommt zu spät, also baust du eine eigene. Schalte ihren Hafen aus und beende die Sache.',
        outcome: 'Die Nachschubstraße ist frei. Gute Arbeit, General.',
        goals: [{ type: 'bauen', building: 'werft', count: 1, text: 'Baue einen Hafen' }, { type: 'zerstoeren', building: 'werft', text: 'Zerstöre den feindlichen Hafen' }, { type: 'vernichten', text: 'Zerschlage die GRF an der Küste' }],
        start: [{ team: 0, building: 'kraftwerk', x: 6, z: -1 }],
        events: [{ at: 240, text: 'Der Träger ist da. Du hast das Kommando über sechs Jets.', units: { team: 0, list: ['traeger'], x: 24, z: -20 } }],
      },
      {
        title: 'Straßenkampf', map: 'kreuzstadt', general: 'panzer', foe: { country: 'grf', general: 'panzer' }, difficulty: 1, money: 13000, foeMoney: 12000,
        briefing: 'Der Rest der GRF hat sich in einer Großstadt verschanzt. Panzer allein kommen dort nicht weit. Besetze Häuser, sichere das Zentrum und treib sie Block für Block hinaus.',
        outcome: 'Die Stadt ist frei. Ihr Anführer ist auf eine Insel geflohen.',
        goals: [{ type: 'erreichen', at: 'mitte', radius: 12, count: 6, text: 'Bring sechs Einheiten ins Stadtzentrum' }, { type: 'vernichten', text: 'Räume die Basis auf der anderen Seite' }],
        start: [{ team: 0, building: 'kraftwerk', x: 6, z: -1 }],
        troops: [{ team: 0, list: ['bulle', 'bulle', 'transporter', 'schuetze', 'schuetze', 'schuetze', 'rakete', 'rakete'], x: 6, z: 3 }],
        events: [
          { at: 100, text: 'Aus den Seitenstraßen kommen Kampfwagen!', units: { team: 1, list: ['technical', 'technical', 'technical', 'rakete', 'rakete'], x: -6, z: 8, attack: true } },
          { at: 300, text: 'Ein Zug Panzer meldet sich zum Einsatz.', units: { team: 0, list: ['bulle', 'bulle', 'bulle'], x: 5, z: 8 } },
        ],
      },
      {
        title: 'Aus heiterem Himmel', map: 'atoll', general: 'luft', foe: { country: 'grf', general: 'artillerie' }, difficulty: 1, money: 20000, foeMoney: 14000,
        briefing: 'Seine Insel ist vermint und voller Geschütze. Über das Wasser kommt niemand heran, aber von oben. Baue einen Transportflugplatz, belade die Flugzeuge und spring direkt hinter seiner Basis ab.',
        outcome: 'Der Anführer ist gefasst, die Operation beendet. Willkommen zu Hause, General.',
        goals: [{ type: 'bauen', building: 'frachthof', count: 1, text: 'Baue einen Transportflugplatz' }, { type: 'erreichen', at: 'gegner', radius: 20, count: 10, text: 'Lande zehn Einheiten bei der feindlichen Basis' }, { type: 'vernichten', text: 'Zerstöre die Festung' }],
        start: [{ team: 0, building: 'kraftwerk', x: 6, z: -1 }, { team: 0, building: 'raffinerie', x: -9, z: 2 }],
        events: [{ at: 20, text: 'Sechzehn Fallschirmjäger warten auf ihre Flugzeuge.', units: { team: 0, list: ['schuetze', 'schuetze', 'schuetze', 'schuetze', 'schuetze', 'schuetze', 'schuetze', 'schuetze', 'rakete', 'rakete', 'rakete', 'rakete', 'rakete', 'rakete', 'pionier', 'pionier'], x: 5, z: 7 } }],
      },
    ],
  },
  {
    country: 'china', title: 'Eiserner Drache', text: 'China verteidigt seine Handelswege gegen eine Söldnerarmee.',
    missions: [
      {
        title: 'Alarm im Tal', map: 'rotfels', general: 'panzer', foe: { country: 'syndikat', general: 'panzer' }, difficulty: 0, money: 10000, foeMoney: 5000,
        briefing: 'Das Syndikat greift unser Bergbaugebiet an. Der erste Angriff kommt gleich. Halte stand und schlage dann zurück.',
        outcome: 'Das Tal ist gesichert. Doch die Söldner hatten amerikanische Pläne bei sich.',
        goals: [{ type: 'halten', seconds: 180, text: 'Halte drei Minuten durch' }, { type: 'vernichten', text: 'Vernichte die Basis des Syndikats' }],
        start: [{ team: 0, building: 'kraftwerk', x: 6, z: -1 }, { team: 0, building: 'turm', x: 9, z: -7 }],
        troops: [{ team: 0, list: ['walze', 'bulle', 'schuetze', 'schuetze', 'rakete'], x: 6, z: 3 }],
        events: [{ at: 45, text: 'Sie kommen!', units: { team: 1, list: ['bulle', 'bulle', 'fuchs', 'fuchs', 'schuetze', 'schuetze'], x: -8, z: 8, attack: true } }],
      },
      {
        title: 'Geheime Pläne', map: 'duenen', general: 'artillerie', foe: { country: 'usa', general: 'luft' }, difficulty: 1, money: 11000, foeMoney: 11000,
        briefing: 'Im Techzentrum des Gegners liegen die Baupläne der neuen Raketen. Wir brauchen sie unbeschädigt. Schick einen Pionier hinein, zerstöre das Gebäude nicht.',
        outcome: 'Die Pläne sind in unserer Hand. Nun wissen wir, wo ihre Flotte liegt.',
        goals: [{ type: 'einnehmen', building: 'labor', text: 'Nimm ein Techzentrum mit einem Pionier ein' }],
        start: [{ team: 1, building: 'labor', x: -8, z: 7 }, { team: 0, building: 'kraftwerk', x: 6, z: -1 }],
        events: [{ at: 30, text: 'Zwei Pioniere stehen bereit. Sie sind unbewaffnet, gib ihnen Schutz.', units: { team: 0, list: ['pionier', 'pionier', 'transporter'], x: 5, z: 7 } }],
      },
      {
        title: 'Insel des Drachen', map: 'inseln', general: 'panzer', foe: { country: 'usa', general: 'artillerie' }, difficulty: 1, money: 18000, foeMoney: 15000,
        briefing: 'Ihre letzte Festung liegt auf einer Insel. Zu Fuß kommt niemand hinüber. Du hast Schiffe, Jets und, wenn es sein muss, die Bombe.',
        outcome: 'Die Handelswege gehören wieder uns. China dankt dir, General Wei.',
        goals: [{ type: 'bauen', building: 'werft', count: 1, text: 'Baue einen Hafen' }, { type: 'ausbilden', unit: 'zerstoerer', count: 2, text: 'Stelle zwei Zerstörer in Dienst' }, { type: 'vernichten', text: 'Zerstöre die Inselfestung' }],
        start: [{ team: 0, building: 'kraftwerk', x: 6, z: -1 }],
      },
      {
        title: 'Zweistromland', map: 'zweistrom', general: 'artillerie', foe: { country: 'usa', general: 'panzer' }, difficulty: 1, money: 13000, foeMoney: 13000,
        briefing: 'Drei Brücken führen über den Fluss. Sie kommen über alle drei. Halte dein Ufer, bis unsere Geschütze stehen, dann gehört dir auch das andere.',
        outcome: 'Der Fluss gehört uns. Ihr Hauptquartier liegt im Eis, und genau dorthin gehen wir.',
        goals: [{ type: 'halten', seconds: 300, text: 'Halte dein Ufer fünf Minuten' }, { type: 'ausbilden', unit: 'haubitze', count: 4, text: 'Stelle vier Haubitzen auf' }, { type: 'vernichten', text: 'Setze über und vernichte ihre Basis' }],
        start: [{ team: 0, building: 'kraftwerk', x: 6, z: -1 }, { team: 0, building: 'turm', x: 9, z: -7 }],
        events: [
          { at: 80, text: 'Panzer auf der ersten Brücke!', units: { team: 1, list: ['bulle', 'bulle', 'fuchs', 'schuetze', 'schuetze'], x: -6, z: 8, attack: true } },
          { at: 190, text: 'Die zweite Welle, diesmal mit Haubitzen.', units: { team: 1, list: ['bulle', 'bulle', 'bulle', 'haubitze', 'rakete', 'rakete'], x: -8, z: 6, attack: true } },
        ],
      },
      {
        title: 'Winter in der Stadt', map: 'winterstadt', general: 'panzer', foe: { country: 'usa', general: 'luft' }, difficulty: 2, money: 20000, foeMoney: 18000,
        briefing: 'Ihre Superwaffe steht am Rand einer verschneiten Stadt und lädt. Fünfzehn Minuten, dann fällt sie auf Peking. Du weißt, was zu tun ist.',
        outcome: 'Der Countdown steht still. Der Krieg ist vorbei, und China schläft heute Nacht ruhig.',
        goals: [{ type: 'zerstoeren', building: 'waffe', text: 'Zerstöre die Waffenzentrale rechtzeitig' }],
        deadline: { seconds: 900, text: 'Die Superwaffe ist gestartet. Zu spät.' },
        start: [{ team: 1, building: 'waffe', x: 7, z: -4 }, { team: 1, building: 'kraftwerk', x: 7, z: 3 }, { team: 1, building: 'luftabwehr', x: -7, z: -7 }, { team: 0, building: 'kraftwerk', x: 6, z: -1 }, { team: 0, building: 'fabrik', x: -10, z: 2 }],
        troops: [{ team: 0, list: ['bulle', 'bulle', 'bulle', 'walze', 'stachel'], x: 6, z: 5 }],
        events: [{ at: 600, text: 'Noch fünf Minuten bis zum Start der Superwaffe!' }, { at: 780, text: 'Noch zwei Minuten!' }],
      },
    ],
  },
  {
    country: 'grf', title: 'Sandsturm', text: 'Die GRF kämpft um ihr Land. Wenig Mittel, viele Tricks.',
    missions: [
      {
        title: 'Aus dem Nichts', map: 'rotfels', general: 'panzer', foe: { country: 'syndikat', general: 'luft' }, difficulty: 0, money: 7000, foeMoney: 7000,
        briefing: 'Das Syndikat plündert unsere Vorräte. Wir haben keine Kraftwerke und keine Fabriken wie sie, aber Kampfwagen und Freunde im Dorf. Besetze die Häuser und jag sie fort.',
        outcome: 'Das Dorf gehört wieder uns. Morgen reden alle davon.',
        goals: [{ type: 'oelpumpen', count: 1, text: 'Besetze eine Ölpumpe' }, { type: 'ausbilden', unit: 'technical', count: 6, text: 'Baue sechs Kampfwagen' }, { type: 'vernichten', text: 'Vertreibe das Syndikat' }],
        troops: [{ team: 0, list: ['technical', 'technical', 'schuetze', 'schuetze', 'rakete', 'rakete'], x: 6, z: 3 }],
      },
      {
        title: 'Beutezug', map: 'duenen', general: 'luft', foe: { country: 'usa', general: 'panzer' }, difficulty: 1, money: 9000, foeMoney: 12000,
        briefing: 'Warum bauen, was man stehlen kann? Nimm eine ihrer Fabriken ein. Danach fahren ihre eigenen Panzer für uns.',
        outcome: 'Ihre Fabrik arbeitet jetzt für uns. Das vergessen sie nicht so schnell.',
        goals: [{ type: 'einnehmen', building: 'fabrik', text: 'Nimm eine feindliche Fabrik ein' }, { type: 'bauen', building: 'handel', count: 2, text: 'Betreibe zwei Schwarzmärkte' }],
        start: [{ team: 1, building: 'fabrik', x: -8, z: 7 }],
        events: [{ at: 20, text: 'Unsere Leute sind bereit.', units: { team: 0, list: ['pionier', 'pionier', 'kommando'], x: 5, z: 7 } }],
      },
      {
        title: 'Giftiger Wind', map: 'frost', general: 'artillerie', foe: { country: 'china', general: 'panzer' }, difficulty: 1, money: 12000, foeMoney: 14000,
        briefing: 'Sie laden ihre Bombe. Wir sind schneller, wenn du die Pässe hältst. Zerstöre die Waffenzentrale, bevor sie fällt.',
        outcome: 'Der Himmel bleibt klar. Die Berge gehören uns.',
        goals: [{ type: 'zerstoeren', building: 'waffe', text: 'Zerstöre die Waffenzentrale' }, { type: 'vernichten', text: 'Vernichte die feindliche Basis' }],
        start: [{ team: 1, building: 'waffe', x: 6, z: -4 }, { team: 1, building: 'kraftwerk', x: 6, z: 1 }, { team: 0, building: 'turm', x: 9, z: -7 }, { team: 0, building: 'bunker', x: 6, z: -8 }],
        events: [{ at: 120, text: 'Feindliche Feuerwalzen rücken vor!', units: { team: 1, list: ['walze', 'walze', 'bulle', 'schuetze', 'schuetze'], x: -6, z: 6, attack: true } }],
      },
      {
        title: 'Schwarze Flaggen', map: 'meerenge', general: 'panzer', foe: { country: 'europa', general: 'panzer' }, difficulty: 1, money: 12000, foeMoney: 13000,
        briefing: 'Durch diese Meerenge fährt halb Europas Öl. Wir haben keine Flotte, aber schnelle Boote und nichts zu verlieren. Versenk, was vorbeikommt.',
        outcome: 'Die Meerenge ist dicht. Jetzt müssen sie mit uns reden, und wir haben ein paar Forderungen.',
        goals: [{ type: 'bauen', building: 'werft', count: 1, text: 'Baue einen Hafen' }, { type: 'versenken', count: 4, text: 'Versenke vier Schiffe' }],
        start: [{ team: 0, building: 'raffinerie', x: -9, z: 2 }],
        events: [
          { at: 150, text: 'Ein Geleitzug läuft ein.', units: { team: 1, list: ['patrouille', 'patrouille', 'landungsboot'], x: -10, z: 14, attack: true } },
          { at: 330, text: 'Sie schicken Verstärkung: ein Zerstörer!', units: { team: 1, list: ['zerstoerer', 'patrouille'], x: -10, z: 14, attack: true } },
          { at: 520, text: 'Noch ein Geleitzug, schwer bewacht.', units: { team: 1, list: ['zerstoerer', 'patrouille', 'patrouille', 'landungsboot'], x: -10, z: 14, attack: true } },
        ],
      },
    ],
  },
  {
    country: 'tuerkei', title: 'Falkenauge', text: 'Die Türkei schützt ihre Küsten mit Drohnen, Torpedos und kühlem Kopf.',
    missions: [
      {
        title: 'Augen am Himmel', map: 'canyon', general: 'luft', foe: { country: 'syndikat', general: 'panzer' }, difficulty: 0, money: 11000, foeMoney: 6000,
        briefing: 'In den Schluchten verschwinden Lastwagen. Schick Drohnen voraus, dann weißt du, was hinter der nächsten Biegung wartet.',
        outcome: 'Das Lager ist ausgehoben. Die Kisten waren für ein Schiff bestimmt.',
        goals: [{ type: 'ausbilden', unit: 'langdrohne', count: 2, text: 'Baue zwei Einheiten „Langstreckendrohne“' }, { type: 'vernichten', text: 'Zerschlage das Lager der Schmuggler' }],
        start: [{ team: 0, building: 'kraftwerk', x: 6, z: -1 }, { team: 0, building: 'raffinerie', x: -9, z: 2 }],
        events: [{ at: 130, text: 'Sie haben uns bemerkt!', units: { team: 1, list: ['fuchs', 'fuchs', 'bulle', 'schuetze', 'schuetze'], x: -6, z: 8, attack: true } }],
      },
      {
        title: 'Unter der Oberfläche', map: 'archipel', general: 'luft', foe: { country: 'syndikat', general: 'luft' }, difficulty: 1, money: 18000, foeMoney: 13000,
        briefing: 'Ihre Frachter fahren unter Geleitschutz. Bestücke deine Jets mit Torpedos und greif im Tiefflug an, bevor ihre Flugabwehr reagiert.',
        outcome: 'Fünf Schiffe weniger. Und an Bord des letzten lag eine Karte.',
        goals: [{ type: 'bauen', building: 'flugfeld', count: 1, text: 'Baue einen Flughafen' }, { type: 'versenken', count: 5, text: 'Versenke fünf Schiffe' }],
        start: [{ team: 0, building: 'kraftwerk', x: 6, z: -1 }, { team: 0, building: 'raffinerie', x: -9, z: 2 }],
        events: [
          { at: 170, text: 'Der erste Geleitzug ist in Sicht.', units: { team: 1, list: ['patrouille', 'patrouille', 'zerstoerer'], x: -12, z: 14, attack: true } },
          { at: 360, text: 'Der zweite Geleitzug, größer als der erste.', units: { team: 1, list: ['zerstoerer', 'patrouille', 'patrouille', 'landungsboot'], x: -12, z: 14, attack: true } },
        ],
      },
      {
        title: 'Die belagerte Stadt', map: 'wuestenstadt', general: 'panzer', foe: { country: 'grf', general: 'artillerie' }, difficulty: 1, money: 14000, foeMoney: 14000,
        briefing: 'Sechs Minuten, bis der letzte Bus die Stadt verlassen hat. Halte so lange aus. Danach darfst du zurückschlagen.',
        outcome: 'Alle sind in Sicherheit. Die Karte zeigt eine Insel ohne Namen.',
        goals: [{ type: 'halten', seconds: 360, text: 'Halte sechs Minuten, bis die Stadt geräumt ist' }, { type: 'vernichten', text: 'Schlage die Belagerer zurück' }],
        start: [{ team: 0, building: 'kraftwerk', x: 6, z: -1 }, { team: 0, building: 'bunker', x: 6, z: -8 }, { team: 0, building: 'turm', x: 0, z: -9 }],
        troops: [{ team: 0, list: ['bulle', 'bulle', 'schuetze', 'schuetze', 'schuetze', 'rakete', 'rakete', 'sanitaeter'], x: 6, z: 4 }],
        events: [
          { at: 70, text: 'Sie kommen durch die Vorstadt!', units: { team: 1, list: ['technical', 'technical', 'technical', 'technical'], x: -6, z: 8, attack: true } },
          { at: 180, text: 'Zweite Welle!', units: { team: 1, list: ['bulle', 'technical', 'technical', 'rakete', 'rakete', 'rakete'], x: -6, z: 8, attack: true } },
          { at: 290, text: 'Die letzte Welle, haltet durch!', units: { team: 1, list: ['bulle', 'bulle', 'bulle', 'haubitze', 'technical', 'technical'], x: -6, z: 8, attack: true } },
        ],
      },
      {
        title: 'Insel ohne Namen', map: 'vierecke', general: 'luft', foe: { country: 'syndikat', general: 'artillerie' }, difficulty: 2, money: 24000, foeMoney: 18000,
        briefing: 'Hier sitzt der Kopf des Syndikats. Kein Landweg, starke Flugabwehr, eine eigene Flotte. Nimm alles, was du gelernt hast.',
        outcome: 'Das Syndikat ist zerschlagen. An der Küste ist es zum ersten Mal seit Jahren still.',
        goals: [{ type: 'versenken', count: 3, text: 'Versenke drei Schiffe der Wachflotte' }, { type: 'erreichen', at: 'gegner', radius: 22, count: 8, text: 'Bring acht Einheiten auf die Insel' }, { type: 'vernichten', text: 'Schalte das Syndikat aus' }],
        start: [{ team: 0, building: 'kraftwerk', x: 6, z: -1 }, { team: 0, building: 'raffinerie', x: -9, z: 2 }, { team: 1, building: 'luftabwehr', x: 8, z: 8 }],
        events: [{ at: 200, text: 'Die Wachflotte läuft aus!', units: { team: 1, list: ['zerstoerer', 'patrouille', 'patrouille', 'patrouille'], x: 0, z: 18, attack: true } }],
      },
    ],
  },
  {
    country: 'russland', title: 'Nordlicht', text: 'Russland verteidigt den hohen Norden mit schwerem Gerät und langem Atem.',
    missions: [
      {
        title: 'Weiße Stille', map: 'frost', general: 'panzer', foe: { country: 'europa', general: 'luft' }, difficulty: 0, money: 11000, foeMoney: 7000,
        briefing: 'Funkstille auf Station Nord. Auf dem Pass stehen fremde Zelte. Sieh nach, und nimm genug Panzer mit.',
        outcome: 'Die Station ist zurück. Ihre Leute suchen etwas unter dem Eis.',
        goals: [{ type: 'erreichen', at: 'mitte', radius: 11, count: 5, text: 'Bring fünf Einheiten auf den Pass in der Kartenmitte' }, { type: 'vernichten', text: 'Vertreibe die Eindringlinge' }],
        start: [{ team: 0, building: 'kraftwerk', x: 6, z: -1 }],
        troops: [{ team: 0, list: ['bulle', 'bulle', 'bulle', 'fuchs', 'schuetze', 'schuetze'], x: 6, z: 3 }],
      },
      {
        title: 'Eisbrecher', map: 'fjord', general: 'panzer', foe: { country: 'europa', general: 'panzer' }, difficulty: 1, money: 15000, foeMoney: 13000,
        briefing: 'Im Fjord liegt ihre Versorgungsflotte. Baue einen Hafen, versenke sie und nimm ihnen damit den Rückweg.',
        outcome: 'Kein Schiff kam zurück. Sie sitzen fest, und sie wissen es.',
        goals: [{ type: 'bauen', building: 'werft', count: 1, text: 'Baue einen Hafen' }, { type: 'versenken', count: 4, text: 'Versenke vier Schiffe' }, { type: 'vernichten', text: 'Räume die Küste' }],
        start: [{ team: 0, building: 'kraftwerk', x: 6, z: -1 }, { team: 0, building: 'raffinerie', x: -9, z: 2 }],
        events: [
          { at: 200, text: 'Versorgungsschiffe im Fjord!', units: { team: 1, list: ['patrouille', 'landungsboot', 'patrouille'], x: -14, z: 14, attack: true } },
          { at: 400, text: 'Ein Zerstörer deckt den Rückzug.', units: { team: 1, list: ['zerstoerer', 'patrouille'], x: -14, z: 14, attack: true } },
        ],
      },
      {
        title: 'Feuer frei', map: 'schlucht', general: 'artillerie', foe: { country: 'europa', general: 'artillerie' }, difficulty: 1, money: 16000, foeMoney: 15000,
        briefing: 'Eine lange Straße, eine Stadt, zwei Armeen. Wer die größeren Geschütze hat, bestimmt, wo die Front verläuft.',
        outcome: 'Die Stadt hält. Ihr letztes Ass ist eine Waffe, die sie nie hätten bauen dürfen.',
        goals: [{ type: 'ausbilden', unit: 'haubitze', count: 5, text: 'Stelle fünf Haubitzen auf' }, { type: 'zerstoeren', building: 'labor', text: 'Zerstöre ihr Techzentrum' }, { type: 'vernichten', text: 'Brich den Widerstand' }],
        start: [{ team: 1, building: 'labor', x: -8, z: 7 }, { team: 1, building: 'kraftwerk', x: 6, z: -1 }, { team: 0, building: 'kraftwerk', x: 6, z: -1 }, { team: 0, building: 'fabrik', x: -10, z: 2 }],
        events: [{ at: 220, text: 'Gegenangriff!', units: { team: 1, list: ['bulle', 'bulle', 'bulle', 'haubitze', 'rakete', 'rakete'], x: -6, z: 9, attack: true } }],
      },
      {
        title: 'Vierzehn Minuten', map: 'winterstadt', general: 'panzer', foe: { country: 'europa', general: 'luft' }, difficulty: 2, money: 22000, foeMoney: 18000,
        briefing: 'Der Countdown läuft. Vierzehn Minuten bis zum Start. Spring hinter ihren Linien ab oder walz mitten hindurch, aber sei schnell.',
        outcome: 'Der Himmel über dem Norden bleibt dunkel, nur das Nordlicht leuchtet. Danke, General.',
        goals: [{ type: 'zerstoeren', building: 'waffe', text: 'Zerstöre die Waffenzentrale rechtzeitig' }, { type: 'vernichten', text: 'Beende den Krieg im Norden' }],
        deadline: { seconds: 840, text: 'Der Start ließ sich nicht mehr aufhalten.' },
        start: [{ team: 1, building: 'waffe', x: 7, z: -4 }, { team: 1, building: 'kraftwerk', x: 7, z: 3 }, { team: 1, building: 'flak', x: -7, z: -7 }, { team: 0, building: 'kraftwerk', x: 6, z: -1 }, { team: 0, building: 'fabrik', x: -10, z: 2 }, { team: 0, building: 'raffinerie', x: 8, z: 7 }],
        troops: [{ team: 0, list: ['bulle', 'bulle', 'bulle', 'bulle', 'stachel', 'rakete', 'rakete', 'rakete'], x: 4, z: 9 }],
        events: [{ at: 540, text: 'Noch fünf Minuten!' }, { at: 720, text: 'Noch zwei Minuten!' }],
      },
    ],
  },
];

/** Generals-Herausforderung: neun Gegner nacheinander, jeder etwas stärker. */
export interface ChallengeStep {
  difficulty: Difficulty;
  foeMoney: number;
  map: MapType;
}
export const CHALLENGE: { money: number; steps: ChallengeStep[]; taunts: Record<GeneralType, readonly string[]> } = {
  money: 12000,
  steps: [
    { difficulty: 0, foeMoney: 8000, map: 'duenen' }, { difficulty: 0, foeMoney: 12000, map: 'rotfels' }, { difficulty: 1, foeMoney: 8000, map: 'frost' },
    { difficulty: 1, foeMoney: 11000, map: 'duenen' }, { difficulty: 1, foeMoney: 14000, map: 'bucht' }, { difficulty: 1, foeMoney: 18000, map: 'rotfels' },
    { difficulty: 2, foeMoney: 12000, map: 'frost' }, { difficulty: 2, foeMoney: 16000, map: 'bucht' }, { difficulty: 2, foeMoney: 22000, map: 'rotfels' },
  ],
  taunts: {
    panzer: ['Meine Panzer rollen schon. Räum lieber freiwillig.', 'Stahl schlägt Mut. Jedes Mal.', 'Ich fahre durch deine Basis wie durch Sand.'],
    luft: ['Schau nach oben. Das sind meine.', 'Wer den Himmel hat, hat alles.', 'Du hörst meine Jets erst, wenn es zu spät ist.'],
    artillerie: ['Ich muss dich nicht sehen, um dich zu treffen.', 'Dreißig Kilometer Abstand, und trotzdem bist du in Reichweite.', 'Zähl die Einschläge. Es werden mehr.'],
  },
};
