import type { BuildingType } from './buildings';
import type { GeneralType } from './generals';
import type { UnitType } from './units';
import type { UpgradeType } from './upgrades';

/** Verhalten des Computergegners. */
export const AI = {
  /** Reihenfolge, in der gebaut wird. Verlorenes wird nachgebaut. */
  buildPlan: [
    'kraftwerk', 'raffinerie', 'kaserne', 'fabrik', 'turm', 'kraftwerk', 'raffinerie',
    'flugfeld', 'handel', 'labor', 'kraftwerk', 'waffe', 'turm', 'handel', 'kraftwerk', 'warnturm', 'raketen', 'fabrik', 'turm', 'handel', 'kraftwerk', 'raketen', 'flak', 'handel',
  ] as BuildingType[],
  /** Der Luftwaffengeneral baut den Flughafen gleich nach der Fabrik. */
  airfieldFirst: ['luft'] as GeneralType[],
  /** Flugabwehr: höchstens so viele Stellungen, eine je so viele feindliche Flugzeuge. */
  airDefenceMax: 3,
  airDefencePer: 3,
  /** Solange die ersten Gebäude fehlen, spart die KI immer darauf. */
  alwaysSaveSteps: 4,
  /** Ab so vielen Kampfeinheiten wird auf die Waffenzentrale gespart. */
  superweaponArmy: 7,
  saveReserve: 500,
  saveToggleChance: 0.12,
  harvestersPerRefinery: 2,
  /** So viele Bulldozer hält sie, sobald eine Fabrik steht. Vorher einen. */
  buildersWithFactory: 2,
  /** Infanterie: höchstens Grundzahl plus Faktor je Fahrzeug. Ohne Fabrik gilt eine feste Grenze. */
  infantryBase: 5,
  infantryPerVehicle: 1.3,
  infantryWithoutFactory: 6,
  /** Gewichte in der Fabrik. Was noch nicht gebaut werden kann, fällt heraus. */
  vehicles: {
    keiner: { bulle: 50, fuchs: 20, haubitze: 18 },
    panzer: { bulle: 48, koloss: 24, fuchs: 14, haubitze: 14 },
    luft: { bulle: 60, fuchs: 25, haubitze: 15 },
    artillerie: { bulle: 34, haubitze: 24, hagel: 20, fuchs: 14 },
  } as Record<GeneralType | 'keiner', Partial<Record<UnitType, number>>>,
  /** Dasselbe für den Flughafen, dazu die größte Zahl an Flugzeugen. */
  aircraft: {
    keiner: { sperber: 40, habicht: 30, falke: 30 },
    panzer: { sperber: 55, habicht: 25, falke: 20 },
    luft: { falke: 26, adler: 24, sperber: 26, habicht: 24 },
    artillerie: { sperber: 55, habicht: 25, falke: 20 },
  } as Record<GeneralType | 'keiner', Partial<Record<UnitType, number>>>,
  /** Gewicht der Einheiten, die nur ein Land hat. */
  special: { drohne: 30, walze: 18, technical: 34, langdrohne: 30, glutwerfer: 14, lichtlanze: 9, wuestenjaeger: 26, donnerkeil: 14, bergpanzer: 40, railpanzer: 20, kampfgespann: 18, jaguar: 34 } as Partial<Record<UnitType, number>>,
  /** Gewichte in der Kaserne. Sanitäter und Kommando höchstens in dieser Zahl. */
  infantry: { schuetze: 46, rakete: 28, scharfschuetze: 8, moerser: 9, sanitaeter: 6, kommando: 7, pionier: 3 } as Partial<Record<UnitType, number>>,
  infantryMost: { sanitaeter: 2, pionier: 1 } as Partial<Record<UnitType, number>>,
  /** Schwere Raketenwerfer in der Fabrik, zusätzlich zu den übrigen Gewichten. */
  taifun: 7,
  /** Seekrieg: Gewichte im Hafen, größte Flotte, ab so vielen Schiffen läuft sie aus, und so weit weg darf der Hafen stehen. */
  ships: { patrouille: 34, zerstoerer: 38, kreuzer: 22, schlachtschiff: 9, traeger: 10 } as Partial<Record<UnitType, number>>,
  fleetMost: 12,
  fleetFrom: 4,
  fleetEvery: 70,
  shoreSearch: 36,
  /** Auf Inselkarten zählt die Luftwaffe doppelt, Bodentruppen dienen nur der Verteidigung. */
  islandGarrison: 10,
  /** Forschung in dieser Reihenfolge, sobald so viel Geld übrig ist. */
  research: ['nachschub', 'panzerung', 'munition', 'westen', 'antrieb'] as UpgradeType[],
  researchReserve: 900,
  aircraftMax: { keiner: 5, panzer: 3, luft: 14, artillerie: 4 } as Record<GeneralType | 'keiner', number>,
  /** Zusätzliches Gewicht für den Flugabwehrpanzer je feindlichem Flugzeug. */
  flakPerAircraft: 7,
  /** Aufklärungsdrohne: ab so vielen Flugzeugen, Chance je Überlegung für einen neuen Ort, Strecke bis zum Gegner und seitliche Streuung. */
  scoutAfter: 2,
  scoutMoves: 0.08,
  scoutReach: [0.45, 0.85] as const,
  scoutAside: 70,
  /** Davon der Anteil für die fahrbare Fernabwehr. */
  farDefenceShare: 0.35,
  /** Jets greifen ab dieser Zahl gemeinsam an. */
  jetsPerRaid: 2,
  /** Feldreparatur ab so vielen angeschlagenen Einheiten, Störimpuls ab so vielen Gegnern im Kreis. */
  repairFrom: 4,
  empFrom: 3,
  repairBelow: 0.6,
  repairMinMoney: 600,
  /** Lohnende Ziele: So viele Einheiten Umweg nimmt eine Welle dafür in Kauf. Negativ = meiden. */
  targetValue: { raffinerie: 26, fabrik: 22, kaserne: 14, kraftwerk: 12, labor: 12, hq: 4, turm: -18, waffe: 45, flugfeld: 24, luftabwehr: -6, flak: -6, raketen: 8, bunker: -4, warnturm: 9, handel: 34, werft: 26, mauer: -99 } as Record<BuildingType, number>,
  /** Planung ab „Normal“, siehe `src/ai/tactics.ts`. */
  tactics: {
    /** Umkreis, in dem feindliche Truppen als Gefahr zählen, Gewicht der Türme und wie stark Gefahr abschreckt. */
    seeRadius: 18,
    towerFear: 1.5,
    fear: 0.016,
    /** Anmarsch in Formation, Panzer vorn. */
    formation: true,
    /** Etwas Zufall, damit nicht jeder Angriff gleich läuft. */
    whim: 22,
    /** Bereitstellung so weit vor dem Ziel. Los geht es, wenn dieser Anteil da ist oder die Geduld endet. */
    stageDistance: 32,
    gatherRadius: 13,
    gatherShare: 0.7,
    patience: 75,
    waitForOther: 45,
    /** Ab so vielen Truppen greifen zwei Gruppen verschiedene Ziele an. */
    splitFrom: 12,
    siegeRadius: 42,
    pullOutBelow: 0.3,
    guardRadius: 22,
    /** Abwehr: So viel stärker als der Angreifer schickt sie, dem Verbündeten hilft sie ab so vielen freien Truppen. */
    defendWith: 1.5,
    helpFrom: 5,
    /** Greift ein Verbündeter an, zieht sie mit diesem Anteil der üblichen Wellenstärke mit. */
    joinShare: 0.6,
    /** Zeitpunkt: Ab diesem Vorteil gegenüber den Truppen des Gegners schlägt sie sofort zu, darunter wartet sie höchstens so viele Sekunden. */
    pushAt: 1.6,
    pushFrom: 4,
    holdBelow: 0.75,
    holdSeconds: 60,
  },
  /** Eine Welle zieht sich zurück, wenn sie im Umkreis so deutlich unterlegen ist. */
  retreatRadius: 22,
  retreatBelow: 0.45,
  /** Zurückgezogene Einheiten bleiben so lange bei der Basis. */
  regroupSeconds: 25,
  /** Häuser: höchstens so viele Soldaten insgesamt, so weit weg von der Basis, je Haus ein Trupp dieser Größe. */
  garrison: { most: 7, reach: 80, squad: 2 },
  /** Störtrupp aus Spähwagen gegen Sammler und Bulldozer. */
  raidSize: 2,
  raidEvery: 95,
  waveGrowth: 2,
  waveMax: 22,
  /** Der erste Luftschlag kommt um diesen Faktor später. */
  firstAirstrikeFactor: 1.4,
  alarmMemory: 4,
  /** Suchradius für Bauplätze in Zellen. */
  buildSearch: 15,
  /** Der Flughafen ist groß und darf weiter weg stehen. */
  airfieldSearch: 34,
  /** Ohne Bauplatz geht es mit dem nächsten Gebäude weiter, nach so vielen Sekunden folgt ein neuer Versuch. */
  siteRetry: 60,
  towerDistance: 8,
};
