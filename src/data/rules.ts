/** Allgemeine Spielregeln. */
export const RULES = {
  /** Breiter muss kein Weg sein, auch für große Schiffe nicht: Sonst fänden sie in Meerengen keinen Wegpunkt. */
  widest: 4.5,
  /** Schiffe drehen langsam: Auf diesen Anteil ihrer Länge heran gilt der Platz als erreicht, sonst kreisen sie um den Punkt. */
  shipArrive: 0.14,
  /** Und so viele Längen davor nehmen sie Fahrt weg. */
  shipBrake: 0.8,
  /** Fahrzeuge auf Straßen: Faktor auf die Geschwindigkeit. */
  roadPace: 1.3,
  /** Fahrzeuge meiden offenes Gelände, wenn eine Straße in die Richtung führt: Aufschlag je Zelle (ein gerader Schritt kostet 10). Kürzer als `roadsFrom` fahren sie einfach geradeaus. */
  offRoad: 5,
  roadsFrom: 34,
  /** Truppenlimit für den Computer, nach Zahl der Seiten, damit das Spiel flüssig bleibt. Menschen haben keins. */
  unitCap: { 2: 100, 3: 72, 4: 56, 5: 46, 6: 40 } as Record<number, number>,
  startMoney: 4000,
  /** Einkommen pro Sekunde, solange das Hauptquartier steht. */
  hqIncome: 5,
  /** Baugeschwindigkeit bei Energiemangel. */
  lowPowerFactor: 0.45,
  /**
   * Kleinster Abstand zwischen Gebäuden in Zellen. Dicht an dicht ist erlaubt, solange Wege und Ausfahrten offen bleiben.
   * Der Computer baut lockerer, dann hat er es beim Fahren leichter.
   */
  buildGap: 0.75,
  aiBuildGap: 2.5,
  /** Anteil der Lebenspunkte, mit dem ein Bau beginnt. */
  constructionStartHp: 0.1,
  /** Baustellen nehmen mehr Schaden. */
  constructionDamage: 1.3,
  /** Sichtweite einer Baustelle in Zellen. */
  constructionSight: 4,
  sellRefund: 0.5,
  /** Anteil des Preises, den eine abgebrochene Baustelle höchstens zurückgibt. */
  cancelRefund: 1,
  /** Reparatur: Kupfer pro Sekunde und Lebenspunkte je Kupfer. */
  repairCostPerSecond: 25,
  repairHpPerMoney: 3.2,
  /** So viele Sekunden nach dem letzten Treffer ruht die Reparatur. */
  repairCalm: 5,
  /** Unter Beschuss flicken die Trupps nur diesen Teil des Schadens gleich wieder. So kommt auch ein schwacher Angreifer immer voran. */
  repairUnderFire: 0.25,
  /** Drehgeschwindigkeit eines Turmgeschützes. */
  towerTurnRate: 3.2,
  /** Wie schnell das Geschütz Schwung holt, und wie weit und schnell es ohne Ziel die Gegend absucht. */
  towerAcceleration: 9,
  towerSweep: { angle: 1.15, speed: 0.55, turnRate: 0.7 },
  /** Sekunden, bis erneut vor einem Angriff auf die Basis gewarnt wird. */
  alarmPause: 14,
};

/** Panzerung: Faktor auf Schaden durch Kanonen und Raketen, je nachdem, wo ein Fahrzeug getroffen wird. */
export const FACING = { front: 0.85, side: 1.08, rear: 1.4 };

/** Gebäude: Unter diesen Anteilen der Lebenspunkte sind sie beschädigt und schwer beschädigt. */
export const DAMAGE_STAGES = [0.66, 0.33] as const;

/** Wracks von Fahrzeugen bleiben eine Weile als Hindernis liegen. */
export const WRECKS = {
  /** Sekunden, bis ein Wrack verschwindet. */
  life: 16,
  /** Anteil der Panzer, deren Turm weggesprengt wird, und wie weit er fliegt. */
  turretFlies: 0.7,
  turretReach: [3.6, 4.6] as const,
  turretRadius: 1.2,
  /** Sekunden, bis der Turm gelandet ist. */
  turretFlight: 1,
};

/** Abstürze: Sekunden bis zum Aufschlag für Jets und große Flugzeuge, Anteil des Tempos, mit dem sie noch weitergleiten. Jeder wievielte Soldat springt noch ab. */
export const CRASH = { helicopter: 1.5, jet: 2.3, giant: 4.8, glide: 0.46, escapes: 3 };

/** Ausweichen und Abstand halten beim Fahren. */
/**
 * Schiffe schauen `seconds` voraus und halten dabei `margin` Abstand zueinander. `every`: so oft wird neu entschieden.
 * `patience`: Kommen sie so lange nicht näher, schieben sie sich `ghost` Sekunden lang langsam aneinander vorbei. `drift`: Mindestfahrt in der Wende, `steady`: wie ungern sie den Kurs wechseln,
 */
export const SAILING = { every: 0.4, seconds: 5.6, margin: 2.4, patience: 2.5, ghost: 5, drift: 0.3, steady: 0.9, /** Wie ungern sie einen Umweg fahren. */ detour: 1, /** Bis zu diesem Vielfachen des Wendekreises dreht es vor dem Ziel langsam ein. */ circle: 2.2, /** Gewicht eines drohenden Zusammenstoßes gegenüber einem Umweg. */ fear: 2.4, /** Wie sehr es Kurse meidet, die auf den Strand führen. */ shore: 9 };

/**
 * Ruder der Schiffe. `bite`: So schnell greift es, als Vielfaches der Drehrate je Sekunde. `pivot`: Drehpunkt vor der Mitte (Anteil der Länge).
 * `fullAt`: Ab diesem Anteil der Fahrt wirkt es voll, im Stand bleibt `thruster` (Querstrahlruder). `drag`: So viel Fahrt kostet volles Ruder.
 * `coast`: So schnell läuft das Schiff ohne Antrieb aus, `settle`: so schnell endet die Drehung.
 */
export const HELM = { bite: 1.25, pivot: 0.24, fullAt: 0.4, thruster: 0.6, drag: 0.34, coast: 0.55, settle: 1.1, /** So nah am Ziel (Anteil der Länge) reicht es, wenn es querab liegt. */ goodEnough: 0.6, /** Ist es am Ziel zu voll, reicht diese Entfernung (Anteil der Länge). */ crowded: 1.4, /** Landungsboote: so genau am Strand, und so ungefähr am Punkt davor (Anteile der Länge). */ ashore: 0.4, runUp: 0.4, /** Weniger freies Wasser rundum (in Zellen) heißt: aufgelaufen. Dann gleitet es so schnell ins Tiefere, gesucht wird in diesem Umkreis. */ afloat: 2, slide: 3, search: 12 } as const;

/** Breitseite: So weit darf ein Schiff von genau quer abweichen, so schnell zieht es dabei vorbei (Anteil), so viel Wasser braucht es vor dem Bug. */
export const BROADSIDE = { window: 0.62, pace: 0.32, clear: 7 };

/**
 * Seeschlacht in Kolonne: So nah beieinander ist es ein Verband, ab dieser Entfernung zum Gegner reiht er sich auf. `distance`: Abstand der beiden Linien,
 * `gap`: Wasser zwischen Bug und Heck, `slide`: so weit gleitet die Linie höchstens am Gegner vorbei, `pace`: Anteil der Fahrt dabei. `join`: Weiter weg fährt ein Schiff erst direkt hin. `room`: So viel freies Wasser braucht ein Platz in Zellen.
 */
/** Feinde in der eigenen Basis: Abstand zu Gebäuden, Sekunden zwischen zwei Prüfungen. */
export const INTRUDERS = { near: 17, every: 0.3 } as const;
/** Punkte auf der Übersichtskarte in Bildschirmpunkten: Einheiten, eigene Auswahl, Eindringlinge. Auf dem Handy größer, weil die Karte dort kleiner ist. */
export const MAP_DOTS = { unit: 3, compact: 4, intruder: 1.9 } as const;
/** Aufklärungsdrohne: Feinde in diesem Umkreis sind markiert und nehmen so viel mehr Schaden. */
export const MARKING = { bonus: 1.18, seconds: 1.5 } as const;
/**
 * Geleit um den Flugzeugträger. `ring`: So viele Schiffe im inneren Ring, darüber hinaus ein zweiter mit `second`-fachem Abstand.
 * `ahead`, `aside`: Abstand vor dem Bug und neben der Bordwand. `gather`: Umkreis, aus dem sich untätige Schiffe anschließen. `leash`: So nah am Träger werden Gegner bekämpft.
 * `guardShare`: Dieser Anteil bleibt beim Angriff als Schutz zurück, ab `guardFrom` Schiffen. `late`: Hängt jemand so weit zurück, fährt der Träger langsamer (`wait`). `lead`: So weit vor dem eigenen Platz steuern die Begleiter, damit niemand umdreht.
 */
export const ESCORT = { ring: 8, second: 1.5, ahead: 26, aside: 20, gather: 95, leash: 90, guardFrom: 3, guardShare: 0.34, swing: 0.14, late: 42, pace: 0.94, wait: 0.72, arrive: 5, room: 3, catchUp: 0.12, lead: 55, slowest: 0.12, /** So nah am Platz (Anteil der Länge) reicht es beim Ankern. */ near: 0.55, /** Wasser zwischen zwei Trägern nebeneinander. */ sister: 12 } as const;

/** Schiffsformation: Wasser zwischen zwei Schiffen nebeneinander und hintereinander. */
export const FLEET = { /** So weit um den Verband halten Geleitschiffe von selbst nach Gegnern Ausschau. */ watch: 80,  abreast: 15, astern: 12, /** So dicht liegen die gemerkten Punkte im Kielwasser der Kolonne, und so viele höchstens. */ stride: 4, wake: 160, /** So weit voraus steuert jeder in der Kolonne. */ look: 26, /** Liegt eines daneben, versucht es nach so vielen Sekunden noch einmal. */ again: 5 } as const;

export const BATTLE_LINE = { together: 66, sight: 128, distance: 27, gap: 6, slide: 34, pace: 0.36, join: 40, room: 4, /** So weit dreht sich eine bestehende Linie je Neuberechnung höchstens (Bogenmaß). */ swing: 0.012 };

export const STEERING = {
  /** Nur wer deutlich langsamer ist (Anteil des eigenen Tempos), wird im eigenen Trupp überholt. */
  overtake: 0.75,
 
  /** So kurz vor dem eigenen Platz zählt der Vordermann nicht mehr. */
  parkFrom: 5,
  /** Kommt jemand so nah am Ziel so lange nicht weiter, bleibt er stehen, statt um die Geparkten zu kreisen. */
  settle: { within: 26, after: 2.6, /** So nah müssen Geparkte aus dem eigenen Trupp stehen. */ mates: 12 },

  /** Platz eines Schiffs in der Gruppe, als Anteil seiner Länge: so weit, dass es sich drehen kann. */
  berthRoom: 0.46,
  /** Plätze am Ziel liegen bei Schiffen so viel weiter auseinander, sonst reicht der Kreis für einen Verband nicht. */
  fleetSpread: 3,
  /** Kommt ein Schiff dicht am Ziel so viele Sekunden nicht näher, bleibt es dort liegen. */
  shipPatience: 1.6,
  /** Sekunden zwischen zwei Entscheidungen. */
  every: 0.14,
  /** So weit schauen Fahrzeuge voraus, dazu kommt ein Anteil je Tempo. */
  look: 3.2,
  lookInfantry: 1.8,
  /** Gewünschter seitlicher Abstand zwischen Fahrzeugen. */
  clearance: 0.45,
  /** Wartezeit, bis parkende Einheiten Platz machen sollen, und bis zurückgesetzt wird. */
  askAfter: 0.5,
  reverseAfter: 1.7,
  reverseSeconds: 0.9,
  /** So früh wird Gegenverkehr bemerkt, dann halten sich beide rechts. */
  oncomingLook: 15,
  /** Kommt ein Fahrzeug bei Gegenverkehr so viele Sekunden nicht voran, drängt es sich kurz vorbei. */
  patience: 4,
  squeezeSeconds: 3.5,
  /** Soldaten in einer Gasse: so lange warten sie voreinander, so lange dürfen sie danach aneinander vorbei. */
  patienceInfantry: 1.4, squeezeInfantry: 1.6,
  /** So weit rechts von der geraden Linie wird gefahren. Dann treffen sich Hin- und Rückweg gar nicht erst. */
  laneOffset: 2.1,
  /** So weit voraus wird die Spur angepeilt. */
  laneLook: 9,
  /** Erst ab dieser Entfernung zum Ziel, und nur, wo rechts Platz ist. */
  laneFrom: 9,
  /** Abstand zwischen Fahrzeugen in einer Aufstellung. */
  parkingRoom: 0.85,
};

/** Arbeit des Bulldozers. */
export const BUILDER = {
  /** Abstand zum Rand der Baustelle beim Arbeiten und größter Abstand, bei dem es vorangeht. */
  distance: 3,
  reach: 5.5,
  /** So lange bleibt er an einer Stelle, bevor er weiterrückt. */
  spotSeconds: 3,
  /** Alle so viele Sekunden sucht ein freier Bulldozer nach einer wartenden Baustelle. */
  lookEvery: 0.5,
};

/** Formation am Boden, Zeiten in Sekunden und Wege in Einheiten. */
export const MARCH = {
  /** So oft wird das Tempo der Gruppe abgestimmt. */
  every: 0.2,
  /** Ab dieser Entfernung stellt sich die Gruppe kurz auf, höchstens so lange. Den Rest ordnet sie unterwegs. */
  gatherFrom: 16,
  gatherMost: 1.8,
  /** So nah am eigenen Platz gilt man als aufgestellt. */
  inPlace: 2.2,
  /** Marschtempo: So viel schneller als allein darf jeder gehen, und so schnell geht die Gruppe im Verhältnis zum Langsamsten. */
  haste: 1.5,
  pace: 1.18,
  /** Elastisch statt starr: Wer so viele Meter vor der Mitte liegt, geht nur noch halb so schnell. Niemand bleibt stehen. */
  stretch: 7,
  slowest: 0.45,
  /** Auf dem letzten Stück sucht jeder nur noch seinen Platz. */
  releaseAt: 6,
  /** Fahrzeuge ab so vielen Lebenspunkten fahren vorn. */
  heavyFrom: 350,
  infantryGap: 0.45,
  /** Soldaten verteilen sich hinter den Panzern auf deren ganze Breite, aber höchstens so weit auseinander. */
  infantrySpread: 3.4,
  /** Gemeinsame Linie: Abstand der Punkte, so weit wird links und rechts nach Platz geschaut und so weit voraus. */
  stride: 2,
  corridor: 24,
  lookAhead: 14,
  /** Schmalere Stellen durchfährt die Gruppe als Kolonne: Fahrzeuge einzeln, Soldaten zu zweit. */
  fileBelow: 9,
  fileWidth: 4,
  /** Wieder auffächern frühestens nach so vielen Sekunden. */
  fanOutAfter: 2,
  /** Bei einem Angriff löst sich die Marschordnung so weit vor dem Ziel. */
  attackFrom: 34,
};

/** Aufstellungen. `wide`: Breite im Verhältnis zur Tiefe, `most`: höchstens so viele Meter breit. */
export const FORMATIONS = {
  linie: { name: 'Linie', text: 'Breite Front: Panzer vorn, Soldaten dahinter, Artillerie hinten. Volle Feuerkraft nach vorn.', sea: 'Alle Schiffe nebeneinander, das größte in der Mitte.', wide: 3.4, most: 36, loose: 1 },
  offen: { name: 'Aufgelockert', text: 'Viel Abstand zwischen allen. Raketen und Artillerie treffen nur wenige auf einmal, dafür braucht die Truppe viel Platz.', sea: 'Nebeneinander mit doppeltem Abstand.', wide: 2.4, most: 62, loose: 2.3 },
  kolonne: { name: 'Kolonne', text: 'Schmal und lang: gut für Straßen, Brücken und schnelle Märsche.', sea: 'Alle Schiffe hintereinander im Kielwasser, das größte vorn. Gut für enges Wasser.', wide: 0.25, most: 9.5, loose: 1 },
  karree: { name: 'Karree', text: 'Panzer außen herum, Soldaten und Artillerie geschützt in der Mitte. Gut gegen Angriffe von allen Seiten.', sea: 'Ring um das größte Schiff oder den Träger. Schützt nach allen Seiten.', wide: 1, most: 40, loose: 1 },
} as const;
export type Shape = keyof typeof FORMATIONS;
export const SHAPES = Object.keys(FORMATIONS) as Shape[];

/** Unbewaffnete Fahrzeuge zwängen sich an engen Stellen durch. Durch Wände und Fels geht es nie. */
export const SQUEEZE = {
  /** So oft wird geprüft, ob das Fahrzeug vom Fleck kommt, und wie weit es dabei mindestens kommen muss. */
  every: 2.8,
  least: 0.9,
  /** Das Gleiche über einen längeren Zeitraum, falls es nur hin und her rangiert. */
  leastLong: 5,
  seconds: 3.2,
  /** Nur auf dem Weg, nicht beim Warten kurz vor dem Ziel. */
  notBefore: 7,
  /** So viel schmaler gilt das Fahrzeug solange, gegenüber eigenen Einheiten, Wracks und Gebäudekanten. */
  units: 0.95,
  wrecks: 1.2,
  buildings: 0.5,
};

/** So oft zahlt der Handel aus, in Sekunden. */
export const TRADE = { every: 6 } as const;
/** Anzeige der Einnahmen: gemessen über so viele Sekunden, ab so vielen Sekunden sichtbar, Abstand der Messungen. */
export const INCOME_VIEW = { over: 60, from: 15, every: 3 } as const;

export const HARVEST = {
  capacity: 300,
  minePerSecond: 78,
  /** So nah muss der Sammler am Kupfer stehen. */
  reach: 4.2,
  unloadPerSecond: 300,
  /** So nah an der Abladestelle beginnt das Abladen. */
  unloadReach: 2.6,
};

/** Erschöpftes Kupfer wächst langsam nach: Anteil der vollen Menge je Sekunde, und ab diesem Anteil lohnt sich das Sammeln wieder. */
export const REGROW = { perSecond: 0.0016, from: 0.25 };

/** Reparatur neben Fabrik, Kaserne, Flughafen und Hafen. */
export const MEND = {
  /** Abstand zum Gebäude, in dem geholfen wird. */
  reach: 8,
  /** Anteil der vollen Lebenspunkte je Sekunde. */
  perSecond: 0.07,
  /** Preis einer vollen Reparatur im Verhältnis zum Kaufpreis. */
  price: 0.2,
  /** Erst so viele Sekunden nach dem letzten Treffer. */
  calm: 3,
  /** Unter diesem Anteil schickt der Computer seine Einheiten zur Reparatur. */
  aiBelow: 0.55,
};

/** Ein- und Aussteigen bei Fahrzeugen und Hubschraubern. */
export const TRANSPORT = {
  /** So nah muss ein Soldat an das Fahrzeug. */
  reach: 2.6,
  reachShip: 7.5,
  /** Landungsboot: Was ein Weg auf dem Wasser gegenüber einem an Land zählt, beim Abholen und beim Absetzen. */
  seaWay: { boarding: 0.7, landing: 0.12 },
  /** Der Knopf „Einsteigen“ ruft freie Truppen aus diesem Umkreis. */
  callFrom: 60,
  /** Landungsboote holen sie am Strand ab, der liegt oft ein Stück von der Basis weg. */
  callToShore: 170,
  /** Hubschrauber: Erst fallen die Seile, dann kommt alle paar Zehntel einer herunter, abwechselnd links und rechts. */
  ropesFirst: 0.75,
  /** Nach dem Letzten bleibt er noch so lange am Boden. */
  liftAfter: 1.1,
  every: 0.5,
  ropeSide: 1.35,
  /** Im Flug springen sie mit Fallschirmen ab, in diesem Takt, sobald der Hubschrauber schneller ist als `jumpFrom`. */
  jumpEvery: 0.42,
  jumpFrom: 2.5,
  /** Tempo am Seil, kurz über dem Boden wird gebremst. Unten verteilen sie sich in diesem Abstand und sichern. */
  ropeSpeed: 6.5,
  brakeBelow: 1.6,
  ringAt: 4.6,
  /** Landen zum Einsteigen: ab dieser Entfernung der Soldaten, Dauer in Sekunden. */
  landFor: 22,
  landSeconds: 1.7,
  /** Anteil der Lebenspunkte, der nach der Zerstörung des Fahrzeugs bleibt. */
  survivors: 0.4,
};

/** Beförderung: verdiente Punkte (Wert der Abschüsse) im Verhältnis zum eigenen Preis. */
export const RANKS = {
  thresholds: [1.6, 5],
  damage: [1, 1.25, 1.55],
  healOnPromotion: 0.3,
  /** Höchster Rang heilt sich langsam selbst, wenn er einige Sekunden nicht getroffen wurde. */
  selfHealPerSecond: 0.015,
  selfHealDelay: 4,
};

/** Täuschkörper und Ausweichmanöver von Hubschraubern und Jets gegen Lenkraketen. */
export const FLARES = {
  /** Ladungen je Flugzeug und Sekunden, bis eine nachgeladen ist. */
  count: 5,
  reload: 16,
  /** Ab dieser Entfernung der Rakete wird reagiert. */
  distance: 11,
  /** Wie oft eine Rakete darauf hereinfällt. */
  success: 0.85,
  /** Ohne Täuschkörper: Chance, die Rakete auszumanövrieren. */
  dodge: { jet: 0.4, helicopter: 0.3 },
  /** Dauer des Manövers in Sekunden und seitliches Ausweichen. */
  evadeSeconds: 1.1,
  /** Jets drehen danach ab und fliehen mit Nachbrenner aus der Gefahr, bevor sie wiederkommen. */
  fleeSeconds: 3.4,
  fleePace: 1.35,
  /** Frühestens so viele Sekunden später flieht derselbe Jet wieder. Unter diesen Anteilen an Leben dreht er ab oder fliegt heim. */
  fleeAgain: 9,
  fleeBelow: 0.6,
  /** Nach dem Abwurf der Waffen: so lange geht es mit Vollgas weg vom Ziel. */
  breakAway: 2.1,
  homeBelow: 0.35,
  evadeSpeed: 7,
};

/** Haltung einer Einheit: greift von selbst an, bleibt dabei stehen oder schießt nur auf Befehl. */
export const STANCES = {
  frei: { name: 'Angreifen', text: 'greifen Gegner in der Nähe von selbst an' },
  halten: { name: 'Stellung halten', text: 'schießen, bleiben aber stehen' },
  ruhe: { name: 'Feuer einstellen', text: 'schießen nur auf Befehl' },
} as const;
export type Stance = keyof typeof STANCES;
export const STANCE_TYPES = Object.keys(STANCES) as Stance[];

/** Wartende Einheiten achten auf ihre Umgebung. */
export const ALERT = {
  /** So weit über ihre Waffenreichweite hinaus gehen sie auf Bedrohungen los. Weitreichende Artillerie bleibt fast stehen. */
  reach: 9,
  reachArtillery: 2,
  /** Ab dieser Reichweite gilt eine Waffe als Artillerie. */
  artilleryFrom: 20,
  /** So weit lassen sie sich von ihrem Platz weglocken, nach einem Treffer weiter. */
  leash: 20,
  leashHit: 34,
  /** Warnturm: heult, solange Gefahr besteht, und danach noch so viele Sekunden. Ein Treffer auf ein Gebäude zählt so lange als Gefahr. */
  sirenFor: 5,
  sirenAfterHit: 6,
  /** Frühestens so viele Sekunden nach dem letzten wird ein neuer Luftalarm gemeldet. */
  airAlertEvery: 30,
  /** In diesem Umkreis helfen Nachbarn einer getroffenen Einheit, Kameraden aus Trupp oder Formation noch von weiter her. */
  help: 20,
  helpMates: 48,
  /** So viele Sekunden setzen Helfer nach, auch weit weg vom eigenen Platz, und so lange ist ein Schütze im Nebel zu sehen. */
  helpFor: 9,
  /** Schiffe liegen weit auseinander: So weit hören sie den Hilferuf, im selben Verband und sonst, und so weit dürfen sie dafür weg. */
  ships: { fleet: 170, near: 105, leash: 150 },
  leashHelp: 60,
  spottedFor: 4,
};

/**
 * Bereich sichern: Radius für Bodentruppen und Hubschrauber, und für Jets, die darüber kreisen.
 * `rim`: So weit außerhalb des Kreises greifen sie noch von selbst an. `chase`: So weit verfolgen sie ein Ziel, das sie schon haben.
 * `answer`: So weit draußen darf stehen, wer sie beschießt, und wird trotzdem bekämpft, `remember` Sekunden lang nach dem letzten Treffer.
 */
export const GUARD = {
  radius: 21, heliRadius: 36, jetRadius: 40,
  ground: { rim: 7, chase: 13, answer: 24 },
  jets: { rim: 14, chase: 26, answer: 60 },
  remember: 10,
  /** Jets ohne Ziel nutzen die Ruhe zum Nachladen, sobald nur noch dieser Anteil der Munition übrig ist. */
  refillBelow: 0.5,
} as const;

/**
 * Raketensalven: So viele Sekunden zielt der Werfer auf eine feste Stelle, bevor er feuert, und so lange gilt sie. Soldaten laufen bis `beyond` Meter hinter den Rand, wenn sie es
 * mit dem Anteil `hurry` ihres Tempos noch schaffen, sonst liegen sie `stayDown` Sekunden länger als der Einschlag und nehmen nur `prone` des Schadens.
 * `shown`: So lange ist ein Geschütz nach dem Schuss für den Gegner zu sehen.
 */
export const SALVO = { aim: 0.9, valid: 3.2, beyond: 1.2, hurry: 0.9, stayDown: 0.7, prone: 0.5, shown: 7 } as const;

/**
 * Flugabwehr im Verband bleibt `behind` Meter hinter den kämpfenden Kameraden. Als solche zählen alle im Umkreis `reach`, deren Ziel höchstens `sameGoal` vom eigenen entfernt liegt
 * und die ihren Gegner fast in Reichweite haben (`contact`). Erst wenn sich die Front um `shift` verschiebt, rückt sie nach, und `linger` Sekunden nach dem letzten Schuss fährt sie weiter.
 * `weakBelow`: Nur Waffen, die Fahrzeugen kaum schaden, gelten als reine Flugabwehr.
 */
export const COVER = { behind: 9, reach: 45, sameGoal: 45, contact: 3, shift: 5, linger: 2.5, weakBelow: 0.31 } as const;

/** Truppen denken mit und verschwenden keine Schüsse. */
export const FOCUS = {
  /** Lenkraketen gegen Flugzeuge treffen nicht immer, deshalb zählt nur dieser Anteil als sicher. */
  airCertainty: 0.55,
  /** Umweg in Spieleinheiten, den ein Ziel wert ist, das noch niemand beschießt. */
  spread: 6,
};

/** Zivilgebäude besetzen. */
export const GARRISON = {
  /** Häuserkampf: Je Verteidiger kommen so viele zusätzlich mit. So lange sammeln sie sich an der Tür, bevor einer hineinstürmt, und so lange dauert der Kampf bis zum nächsten. Anteil der Verteidiger, die am Ende fliehen statt zu sterben. */
  storm: { extra: 1.5, stack: 1.1, fight: 0.8, flees: 0.35, run: 9 },
  /** So nah muss ein Soldat an die Wand. */
  reach: 2.4,
  /** Anteil der Lebenspunkte, mit dem die Besatzung aus einem einstürzenden Haus kommt. */
  survivors: 0.45,
  /** Zusätzliche Reichweite aus dem Fenster. */
  rangeBonus: 3,
  /** Schutz: So viel Schaden nimmt das Haus durch Infanteriewaffen. */
  lookEvery: 0.35,
};
