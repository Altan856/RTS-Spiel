import type { Shape } from './rules';
import type { BuildingType } from './buildings';
import type { GeneralType } from './generals';
import type { UnitType } from './units';
import type { UpgradeType } from './upgrades';
import type { StyleType } from './variety';

export type TacticType = 'doppelschlag' | 'sturm' | 'zange' | 'ablenkung' | 'belagerung' | 'schwarm';

export interface Focus {
  early: BuildingType[];
  more: BuildingType[];
  producer: BuildingType;
  units: UnitType[];
  boost: number;
  most: number;
  escort: number;
  reserve: number;
}

/** Verhalten des Computergegners. */
export const AI = {
  /** Reihenfolge, in der gebaut wird. Verlorenes wird nachgebaut. */
  buildPlan: [
    'kraftwerk', 'raffinerie', 'kaserne', 'fabrik', 'turm', 'kraftwerk', 'raffinerie',
    'flugfeld', 'handel', 'labor', 'kraftwerk', 'waffe', 'turm', 'handel', 'kraftwerk', 'flak', 'pak', 'warnturm', 'fabrik', 'turm', 'handel', 'kraftwerk', 'rampe', 'flak', 'handel',
  ] as BuildingType[],
  /**
   * Fachgebiet: Darauf setzt jeder General zuerst.
   * `early` steht im Bauplan gleich nach der Fabrik, `more` kommt später zusätzlich dazu.
   * `units` bekommen `boost`-faches Gewicht. Solange `producer` weniger als `most` davon hat, wird mit `reserve` für sie gespart:
   * Andere Gebäude bilden dann nur aus, was für die Verteidigung nötig ist (`escort` Kampfeinheiten) oder was übrig ist.
   */
  focus: {
    panzer: { early: ['labor'], more: ['fabrik'], producer: 'fabrik', units: ['bulle', 'koloss', 'bergpanzer', 'railpanzer', 'walze', 'jaguar', 'glutwerfer'], boost: 2, most: 26, escort: 4, reserve: 700 },
    luft: { early: ['flugfeld'], more: ['flugfeld'], producer: 'flugfeld', units: ['falke', 'adler', 'sperber', 'habicht', 'drohne', 'langdrohne'], boost: 2, most: 18, escort: 6, reserve: 1300 },
    artillerie: { early: ['labor'], more: ['fabrik'], producer: 'fabrik', units: ['haubitze', 'hagel', 'taifun', 'donnerkeil', 'glutwerfer'], boost: 3.6, most: 14, escort: 7, reserve: 700 },
  } as Record<GeneralType, Focus>,
  /** Das Fachgebiet verliert an Gewicht, wenn der Gegner genau dagegen gerüstet ist: je Abwehreinheit so viel, höchstens bis `least`. */
  counter: {
    each: 0.06,
    least: 0.45,
    against: {
      luft: ['luftabwehr', 'flak', 'stachel', 'kuppel', 'rakete'],
      panzer: ['habicht', 'adler', 'falke', 'rakete', 'raketen'],
      artillerie: ['fuchs', 'falke', 'adler', 'habicht'],
    } as Record<GeneralType, (UnitType | BuildingType)[]>,
  },
  /** Spielstile, die zu einem General passen, werden so viel öfter gezogen. Die übrigen bleiben möglich. */
  styleFor: {
    panzer: { panzerkeil: 4, blitz: 2, guerilla: 1.5, luftmacht: 0.25, drohnenkrieg: 0.3, raketenregen: 0.4 }, luft: { luftmacht: 4, drohnenkrieg: 4, technik: 2, panzerkeil: 0.25, masse: 0.5, raketenregen: 0.3 }, artillerie: { raketenregen: 4, festung: 3, technik: 2, luftmacht: 0.25, drohnenkrieg: 0.4, blitz: 0.5 },
  } as Record<GeneralType, Partial<Record<StyleType, number>>>,
  /**
   * Mauern vor der Basis, quer zum Weg des Gegners, mit Tor in der Mitte und zurückgezogenen Flügeln.
   * `from`: erst wenn so viele Gebäude des Bauplans stehen und nach dem Bezahlen noch `reserve` übrig ist.
   * `ahead`: Zellen vor dem vordersten Gebäude, `half`: halbe Länge, `wing`: Länge der Flügel nach hinten.
   */
  walls: { from: 6, reserve: 450, every: 25, ahead: [4, 11], half: 8, wing: 5, sites: 2, men: 5, manEvery: 15, style: { festung: 1.4, blitz: 0.7 } as Partial<Record<StyleType, number>> },
  /**
   * Transportflugzeuge: alle `boardEvery` Sekunden steigen bis zu `atOnce` Wartende ein, `stayHome` bleiben zur Verteidigung.
   * Los geht es ab `least` belegten Plätzen, wenn sie zu `full` gefüllt sind oder `patience` Sekunden gewartet haben. `after`: ab so vielen Gebäuden im Bauplan.
   */
  airlift: { boardEvery: 7, atOnce: 20, stayHome: 3, least: 10, full: 0.7, patience: 35, danger: 26, beside: 14, after: 11, /** Gibt es einen Landweg, kommt der Gegner vor allem zu Fuß und auf Ketten: So lange liegt mindestens zwischen zwei Flügen, so viele springen höchstens ab, und eine ganze Bodenwelle bleibt vorher zu Hause. */ landGap: 260, landMost: 10, /** Auf Inseln kommt der Platz schon nach so vielen Gebäuden. */ afterIsland: 6, /** Zusätzliche Soldaten für die Flugzeuge, Suchweite für den Bauplatz, und nach so vielen Sekunden fliegen auch wenige. */ extra: 18, landExtra: 6, search: 46, longest: 100, few: 5 },
  /** Flugabwehr: höchstens so viele Stellungen, eine je so viele feindliche Flugzeuge. */
  airDefenceMax: 3,
  airDefencePer: 3,
  /** Solange die ersten Gebäude fehlen, spart die KI immer darauf. */
  alwaysSaveSteps: 4,
  /** So oft nimmt der Computer die Atombombe statt seiner eigenen Superwaffe, wenn er sie bezahlen kann. */
  atomShare: 0.3,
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
    luft: { bulle: 60, fuchs: 12, haubitze: 12 },
    artillerie: { bulle: 34, haubitze: 24, hagel: 20, fuchs: 8 },
  } as Record<GeneralType | 'keiner', Partial<Record<UnitType, number>>>,
  /** Dasselbe für den Flughafen, dazu die größte Zahl an Flugzeugen. */
  aircraft: {
    keiner: { sperber: 40, habicht: 30, falke: 30 },
    panzer: { sperber: 55, habicht: 25, falke: 20 },
    luft: { falke: 26, adler: 24, sperber: 26, habicht: 24 },
    artillerie: { sperber: 55, habicht: 25, falke: 20 },
  } as Record<GeneralType | 'keiner', Partial<Record<UnitType, number>>>,
  /** Gewicht der Einheiten, die nur ein Land hat. */
  special: { drohne: 30, walze: 18, technical: 34, sprengwagen: 14, sprengboot: 15, kamikaze: 26, langdrohne: 30, glutwerfer: 14, lichtlanze: 9, wuestenjaeger: 26, donnerkeil: 14, bergpanzer: 40, railpanzer: 20, kampfgespann: 18, jaguar: 34 } as Partial<Record<UnitType, number>>,
  /** Gewichte in der Kaserne. Sanitäter höchstens in dieser Zahl. */
  infantry: { schuetze: 46, rakete: 28, scharfschuetze: 8, moerser: 9, sanitaeter: 6 } as Partial<Record<UnitType, number>>,
  infantryMost: { sanitaeter: 2 } as Partial<Record<UnitType, number>>,
  /** Schwere Raketenwerfer in der Fabrik, zusätzlich zu den übrigen Gewichten. */
  taifun: 7,
  /** Seekrieg: Gewichte im Hafen, größte Flotte, ab so vielen Schiffen läuft sie aus, und so weit weg darf der Hafen stehen. */
  ships: { patrouille: 34, zerstoerer: 38, kreuzer: 22, schlachtschiff: 9, traeger: 10 } as Partial<Record<UnitType, number>>,
  /** Gemeinsamer Angriff: Zwei Wellen innerhalb so vieler Sekunden zählen als einer, gewarnt wird höchstens alle `quiet` Sekunden. */
  joint: { within: 25, quiet: 90 },
  /** Nach so vielen Gebäuden des Bauplans kommt ein Gefängnis. */
  jailAfter: 13,
  /** Mit nur einer Front greifen Jets und Luftschläge bloß in diesem Umkreis der eigenen Truppen an. Ohne laufenden Angriff fliegen sie nach so vielen ruhigen Sekunden einen eigenen. */
  frontRadius: 48,
  soloAirAfter: 60,
  fleetMost: 12,
  fleetFrom: 4,
  fleetEvery: 70,
  /**
   * Trägerverband: Der Träger läuft mit `escorts` Schiffen im Karree aus und bleibt auf `way` der Strecke zum Gegner liegen, mindestens `off` Meter vor ihm.
   * Unter dem Anteil `home` seines Lebens kehrt er um. Ab `from` Schiffen ohne Träger wird auf einen gespart, sobald `guard` Kampfeinheiten stehen.
   */
  carrierGroup: { escorts: 4, way: 0.6, off: 95, home: 0.45, from: 3, guard: 12, shape: 'karree' as Shape },
  /** Ist die feindliche Flotte schwächer als dieser Anteil und weiter weg als `fleetSees`, fährt er an ihr vorbei. `fleetReach`: So weit im Land beschießt er Gebäude. */
  fleetIgnores: 0.35,
  fleetSees: 90,
  fleetReach: 38,
  shoreSearch: 84,
  /** Liegt das Meer näher als so viele Zellen, kommt der Hafen gleich nach der Fabrik, sonst erst nach dem Labor. */
  shoreNear: 72,
  /** Auf Inselkarten zählt die Luftwaffe doppelt, Bodentruppen dienen nur der Verteidigung. */
  islandGarrison: 10,
  /**
   * Landungen auf Inselkarten: So viele Boote hält er, so viele laufen möglichst gemeinsam aus, Abstand der Landungen und wie lange halb volle warten (Sekunden).
   * `spare`: so viel darf im Boot frei bleiben. `squad`: ab so vielen Soldaten steigt ein Trupp ein, `stay`: so viele Panzer bleiben zu Hause. `home`: Umkreis der eigenen Insel, Anteil der Kartenbreite.
   */
  landing: { boats: 3, after: 1, together: 2, every: 75, patience: 40, spare: 0.4, squad: 6, stay: 1, boardEvery: 6, home: 0.24, /** So viele Fahrzeuge baut er dafür zusätzlich. */ extra: 5 },
  /** Forschung in dieser Reihenfolge, sobald so viel Geld übrig ist. */
  research: ['nachschub', 'panzerung', 'munition', 'westen', 'antrieb'] as UpgradeType[],
  researchReserve: 900,
  aircraftMax: { keiner: 5, panzer: 3, luft: 14, artillerie: 2 } as Record<GeneralType | 'keiner', number>,
  /** Zusätzliches Gewicht für den Flugabwehrpanzer je feindlichem Flugzeug. */
  flakPerAircraft: 7,
  /** Abfangpanzer: höchstens so viele, Gewicht je feindlichem Raketenwerfer. Ab `loose` Werfern marschiert die Armee aufgelockert. */
  catchers: { most: 3, perLauncher: 9, loose: 2 },
  /** Aufklärungsdrohne: ab so vielen Flugzeugen, Chance je Überlegung für einen neuen Ort, Strecke bis zum Gegner und seitliche Streuung. */
  scoutAfter: 2,
  scoutMoves: 0.08,
  scoutReach: [0.45, 0.85] as const,
  scoutAside: 70,
  /** Davon der Anteil für die fahrbare Fernabwehr. */
  farDefenceShare: 0.35,
  /** Jets greifen ab dieser Zahl gemeinsam an. */
  jetsPerRaid: { keiner: 2, panzer: 2, luft: 4, artillerie: 2 } as Record<GeneralType | 'keiner', number>,
  /** Der Luftwaffengeneral teilt große Verbände: So viele Jets fliegen höchstens auf ein Ziel. */
  jetsPerTarget: 4,
  /** Radarraketen: So viele Jäger fliegen vor den Bombern gegen Flugabwehr, die so nah am Ziel steht. So viele Jäger bleiben immer für die eigene Verteidigung. */
  radarHunters: { most: 2, near: 70, keep: 1 },
  /** Feldreparatur ab so vielen angeschlagenen Einheiten, Störimpuls ab so vielen Gegnern im Kreis. */
  repairFrom: 4,
  empFrom: 3,
  repairBelow: 0.6,
  repairMinMoney: 600,
  /** Abwehr nach Bedarf: Wie viele Bedrohungen eine Anlage rechtfertigen und wie viele es höchstens werden. */
  answers: {
    abfang: { per: 3, most: 2, against: ['hagel', 'taifun', 'raketen', 'rampe', 'waffe', 'donnerkeil'] },
    pak: { per: 5, most: 3, against: ['bulle', 'koloss', 'jaguar', 'bergpanzer', 'railpanzer', 'haubitze'] },
  } as Record<'abfang' | 'pak', { per: number; most: number; against: string[] }>,
  /** Startrampe: So viele Raketen gehen auf einmal los, damit nicht alle abgefangen werden. `shieldCost`: Faktor für Ziele unter feindlicher Raketenabwehr. */
  missiles: { salvo: 2, shieldCost: 0.55 },
  /** Lohnende Ziele: So viele Einheiten Umweg nimmt eine Welle dafür in Kauf. Negativ = meiden. */
  targetValue: { raffinerie: 26, fabrik: 22, kaserne: 14, kraftwerk: 12, labor: 12, hq: 4, turm: -18, waffe: 45, flugfeld: 24, frachthof: 25, luftabwehr: -6, flak: -6, raketen: 8, abfang: 2, schnellfeuer: -8, pak: -9, rampe: 38, bunker: -4, warnturm: 9, handel: 34, gefaengnis: 16, werft: 26, mauer: -99 } as Record<BuildingType, number>,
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
    /**
     * Angriffspläne. Vor jeder Welle wird einer ausgelost, der gerade möglich ist: `weight` ist die Grundchance, `from` die Mindestzahl an Truppen,
     * `likes` macht ihn bei passenden Generälen und Spielstilen häufiger.
     */
    plans: {
      doppelschlag: { weight: 24, from: 8, likes: { panzer: 1.4, masse: 1.8, panzerkeil: 1.6 } },
      sturm: { weight: 24, from: 0, likes: { masse: 2, panzerkeil: 1.6 } },
      zange: { weight: 30, from: 8, likes: { panzer: 1.6, blitz: 1.8 } },
      ablenkung: { weight: 26, from: 9, likes: { technik: 1.8, blitz: 1.4 } },
      belagerung: { weight: 26, from: 6, likes: { artillerie: 2.4, festung: 2 } },
      schwarm: { weight: 30, from: 6, likes: { luft: 2.4, luftmacht: 1.8 } },
    } as Record<TacticType, { weight: number; from: number; likes: Partial<Record<GeneralType | StyleType, number>> }>,
    /** Zange: Die zweite Gruppe kommt aus einer Richtung, die mindestens so weit gedreht ist (Bogenmaß). */
    pincerAngle: 1.9,
    /** Doppelschlag: Die zweite Hälfte bricht so viele Sekunden später auf, wenn die Abwehr gerade nachlädt. */
    second: { after: 30 },
    /** Köder: so viele schnelle Einheiten, so viele Sekunden Vorsprung vor dem Hauptangriff, so lange bleibt er dran. */
    bait: { size: 3, lead: 9, stay: 26 },
    /** Belagerung: ab so vielen Geschützen, so weit bleiben sie von den Türmen weg (Anteil der Reichweite), höchstens so lange, Umkreis um das Ziel. */
    siege: { guns: 2, standOff: 0.85, longest: 80, towers: 26 },
    /** Schwarm: ab so vielen Hubschraubern oder Drohnen, Abschreckung je Flugabwehr am Ziel. */
    swarm: { from: 3, fear: 55 },
    /**
     * Armee: jede wievielte Welle eine ist, nach `first` gewöhnlichen die erste, ab wie vielen Truppen sie auch verspätet aufbricht, das Wievielfache der üblichen Größe höchstens mitgeht (`late` Sekunden nach der Zeit) und wie viele Soldaten dafür zusätzlich ausgebildet werden.
     * `halt`: so weit vor der ersten Stellung (gesucht im Umkreis `towers` um das Ziel) hält sie, `hold` Sekunden zum Aufstellen, wenn der Anteil `share` im Umkreis `gathered` ist oder `patience` endet.
     * Dann schießen Geschütze `fire` Sekunden und Jets, ohne Geschütze dauert es `pause`. Sinkt das Leben um `losses`, geht es gleich los.
     * Die Linie rückt geschlossen vor, `charge` vor dem Ziel oder nach `advance` Sekunden stürmt jeder für sich.
     * Stößt sie vorher auf `contactWith` Gegner näher als `contact`, hält sie dort und richtet sich `dress` Meter voraus zur Linie aus.
     * Meldung: so lange (`seen`) und so weit (`view`) sieht der Angegriffene die Stelle. Rückzug: verglichen wird im Umkreis `judge`, `cover` bleibt zur Deckung.
     */
    army: {
      every: 3, first: 1, from: 12, most: 1.5, late: 130, infantry: 8, halt: 40, towers: 40, gathered: 24, share: 0.75, patience: 120, hold: 7, fire: 26, pause: 6, losses: 0.12, siegeRadius: 60,
      contact: 36, contactWith: 5, dress: 6, charge: 20, advance: 45, seen: 24, view: 26, judge: 36, cover: { seconds: 8, share: 0.3, health: 0.45 },
    },
    /** Beim Sturm fliegen die Jets so lange bevorzugt Ziele in diesem Umkreis an, Flugabwehr zuerst. */
    support: { seconds: 40, radius: 34, bonus: 900, defences: 700 },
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
  /** Ein Bomber mit Torpedos je so viele feindliche Schiffe, höchstens so viele. */
  torpedo: { perShips: 1.5, most: 4 },
  buildSearch: 15,
  /** Der Flughafen ist groß und darf weiter weg stehen. */
  airfieldSearch: 34,
  /** Ohne Bauplatz geht es mit dem nächsten Gebäude weiter, nach so vielen Sekunden folgt ein neuer Versuch. */
  siteRetry: 60,
  towerDistance: 8,
};
