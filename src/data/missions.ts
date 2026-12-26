/** Kampagnen der drei Länder und die Generals-Herausforderung. Alles sind Daten, die Regeln stehen in `src/sim/mission.ts`. */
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
  | { type: 'oelpumpen'; count: number; text: string };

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
