/** Werte für Bewegung und Effekte. Sie ändern nur das Aussehen, nie den Spielverlauf. */
export interface VehicleMotion {
  /** Federung: Steifigkeit und Dämpfung für Nicken und Wanken. */
  stiffness: number;
  damping: number;
  /** Nicken je Beschleunigung, Wanken je Kurvenkraft (Bogenmaß). */
  pitchPerAccel: number;
  rollPerTurn: number;
  maxTilt: number;
  /** Stoß auf die Wanne beim Schuss. */
  shotKick: number;
  /** Rohrrücklauf: Weg und Dauer in Sekunden für zurück und wieder vor. */
  recoil: number;
  recoilBack: number;
  recoilReturn: number;
  /** Erhöhung des Rohrs, 0 = waagerecht. */
  barrelTilt: number;
  /** Startbehälter, die sich im Stand um diesen Winkel aufrichten, und wie lange das dauert. */
  raise?: number;
  raiseSeconds?: number;
  /** Abstand der Ketten oder Räder von der Mitte, für das Drehen auf der Stelle. */
  trackHalfWidth: number;
  /** Abstand der Messpunkte für die Geländeneigung. */
  /** Leere Startschiene: ab wann und bis wann nach dem Schuss die nächste Rakete hochkommt, und aus welcher Tiefe. */
  magazine?: { from: number; to: number; depth: number };
  /** Heckrampe: so weit klappt sie herunter, im Bogenmaß. */
  ramp?: number;
  groundLength: number;
  groundWidth: number;
  /** Alle so viele Einheiten Weg entsteht eine Spur. */
  markSpacing: number;
  /** Lage der Auspuffrohre: seitlich, Höhe, hinten. */
  exhaust: readonly [number, number, number];
}

const TANK: VehicleMotion = {
  stiffness: 62, damping: 7.5, pitchPerAccel: 0.011, rollPerTurn: 0.011, maxTilt: 0.16,
  shotKick: 1.15, recoil: 0.52, recoilBack: 0.05, recoilReturn: 0.55, barrelTilt: 0,
  trackHalfWidth: 1.27, groundLength: 1.7, groundWidth: 1.2, markSpacing: 0.7, exhaust: [0.78, 1.2, 2.4],
};

export const VEHICLE_MOTION = {
  bulle: TANK,
  walze: { ...TANK, shotKick: 0.02, recoil: 0 },
  haubitze: { ...TANK, shotKick: 1.7, recoil: 0.85, recoilBack: 0.07, recoilReturn: 1.1, barrelTilt: 0.42, exhaust: [0.9, 1.5, -0.6] },
  fuchs: {
    ...TANK, stiffness: 48, damping: 5, pitchPerAccel: 0.009, rollPerTurn: 0.008, shotKick: 0.1, recoil: 0,
    trackHalfWidth: 1, groundLength: 1.25, groundWidth: 0.95, exhaust: [0.6, 0.6, 1.9],
  },
  koloss: {
    ...TANK, stiffness: 50, damping: 8, pitchPerAccel: 0.009, shotKick: 0.75, recoil: 0.62, recoilReturn: 0.75,
    trackHalfWidth: 1.6, groundLength: 2.2, groundWidth: 1.5, markSpacing: 0.8, exhaust: [0.95, 1.5, 3],
  },
  schirm: { ...TANK, stiffness: 55, pitchPerAccel: 0.01, shotKick: 0.03, recoil: 0.04, recoilBack: 0.02, recoilReturn: 0.06, barrelTilt: 0.62 },
  stachel: { ...TANK, stiffness: 55, pitchPerAccel: 0.01, shotKick: 0.06, recoil: 0.07, recoilBack: 0.02, recoilReturn: 0.07, barrelTilt: 0.5 },
  hagel: {
    ...TANK, stiffness: 42, damping: 6.5, pitchPerAccel: 0.008, rollPerTurn: 0.01, shotKick: 0.28, recoil: 0,
    trackHalfWidth: 1.25, groundLength: 2, groundWidth: 1.15, exhaust: [1.0, 1.2, 0.4],
  },
  glutwerfer: { ...TANK, shotKick: 0.3, recoil: 0 },
  bergpanzer: { ...TANK, shotKick: 0.75, recoil: 0.36, recoilReturn: 0.34 },
  railpanzer: { ...TANK, shotKick: 0.9, recoil: 0.2, recoilBack: 0.03, recoilReturn: 0.8 },
  lichtlanze: { ...TANK, stiffness: 48, damping: 6.5, shotKick: 0, recoil: 0, trackHalfWidth: 1.25, groundLength: 2, groundWidth: 1.15, exhaust: [1.1, 1.5, 0.6] },
  jaguar: { ...TANK, stiffness: 46, damping: 6, shotKick: 1, recoil: 0.5, trackHalfWidth: 1.25, groundLength: 2, groundWidth: 1.15, exhaust: [1.1, 1.5, 0.6] },
  donnerkeil: { ...TANK, stiffness: 42, damping: 6.5, pitchPerAccel: 0.008, shotKick: 0.5, recoil: 0, trackHalfWidth: 1.25, groundLength: 2.3, groundWidth: 1.15, exhaust: [1.0, 1.4, 1.4] },
  wuestenjaeger: { ...TANK, stiffness: 46, damping: 4.4, pitchPerAccel: 0.013, rollPerTurn: 0.013, shotKick: 0.4, recoil: 0, trackHalfWidth: 1, groundLength: 1.35, groundWidth: 0.95, exhaust: [0.4, 0.8, 1.9] },
  kampfgespann: { ...TANK, stiffness: 40, damping: 4, pitchPerAccel: 0.016, rollPerTurn: 0.02, shotKick: 0.08, recoil: 0, trackHalfWidth: 0.55, groundLength: 0.95, groundWidth: 0.6, markSpacing: 0.6, exhaust: [0.35, 0.35, 1.2] },
  technical: {
    ...TANK, stiffness: 44, damping: 4.6, pitchPerAccel: 0.012, rollPerTurn: 0.012, shotKick: 0.55, recoil: 0,
    trackHalfWidth: 1, groundLength: 1.35, groundWidth: 0.9, exhaust: [0.5, 0.45, 2.2],
  },
  sprengwagen: {
    ...TANK, stiffness: 44, damping: 4.6, pitchPerAccel: 0.012, rollPerTurn: 0.012, shotKick: 0, recoil: 0,
    trackHalfWidth: 1, groundLength: 1.35, groundWidth: 0.9, exhaust: [0.5, 0.45, 2.2],
  },
  transporter: {
    ...TANK, stiffness: 50, damping: 6.5, pitchPerAccel: 0.009, rollPerTurn: 0.009, shotKick: 0.05, recoil: 0,
    trackHalfWidth: 1.2, groundLength: 1.9, groundWidth: 1.15, exhaust: [1.2, 1.9, 0.4], ramp: 2.25,
  },
  taifun: {
    ...TANK, stiffness: 40, damping: 7, pitchPerAccel: 0.007, rollPerTurn: 0.009, shotKick: 0.9, recoil: 0,
    trackHalfWidth: 1.3, groundLength: 2.4, groundWidth: 1.2, exhaust: [1.1, 1.4, -0.6], magazine: { from: 8.5, to: 12, depth: 1.5 },
  },
  kuppel: {
    ...TANK, stiffness: 40, damping: 7, pitchPerAccel: 0.007, rollPerTurn: 0.009, shotKick: 0.35, recoil: 0, raise: 1.5, raiseSeconds: 1.6,
    trackHalfWidth: 1.3, groundLength: 2.4, groundWidth: 1.2, exhaust: [1.1, 1.4, -0.6],
  },
  bulldozer: { ...TANK, stiffness: 54, damping: 7, pitchPerAccel: 0.013, shotKick: 0, recoil: 0, exhaust: [0.42, 2.8, -1.2] },
  sammler: {
    ...TANK, stiffness: 40, damping: 6.5, pitchPerAccel: 0.008, rollPerTurn: 0.012, shotKick: 0, recoil: 0,
    trackHalfWidth: 1.25, groundLength: 1.8, groundWidth: 1.15, exhaust: [1.0, 2.7, -1.0],
  },
} satisfies Record<string, VehicleMotion>;

/** Alle Bewegungen von Soldaten. */
export const SOLDIER_MOTION = {
  /** Überblendung zwischen zwei Bewegungen in Sekunden. */
  blend: 0.18,
  /** So lange nach dem letzten Schuss bleibt die Waffe im Anschlag. */
  aimHold: 1.4,
  /** Ab dieser Geschwindigkeit wird gelaufen. */
  runFrom: 0.6,
  /** Bis zu dieser Geschwindigkeit geht er ruhig, darüber rennt er. Dazu der Weg eines Schrittpaars im Gehen. */
  walkUpTo: 2.9,
  walkStride: 1.55,
  /** Wie schnell der Körper einer neuen Richtung folgt: im Gefecht, im Lauf und im Stand (Bogenmaß je Sekunde). */
  turn: { fight: 16, move: 8, stand: 4.2 },
  /** Ab dieser Abweichung setzt er im Stand die Füße um, statt sich zu drehen wie eine Figur. So viel Schritt je Bogenmaß. */
  stepFrom: 0.12,
  stepPerTurn: 0.62,
  /** Neigung in die Beschleunigung und in die Kurve, und der Ruck bei einem Treffer. */
  lean: { speed: 0.055, turn: 0.035, most: 0.2, follow: 7, hit: 0.17 },
  /** Nach dem Gefecht lädt nach, wer mindestens so oft geschossen hat. */
  reload: { from: 4, seconds: 2.5 },
  /** Wer lange wartet, richtet alle paar Sekunden Helm und Gewehr. */
  relaxEvery: 17,
  relaxSeconds: 7,
  /** Unterschied in der Körpergröße zwischen zwei Soldaten. */
  sizes: 0.035,
  /** Jeder dritte Schütze feuert auf einem Knie. Um so viel tiefer sitzt dann das Mündungsfeuer. */
  kneelEvery: 3,
  muzzleDrop: { knien_feuern: 0.37, liegen_feuern: 1.2, hinwerfen: 1.3 } as Partial<Record<string, number>>,
  /** Einschlag in der Nähe: Wer steht, wirft sich hin. Umkreis je Wurzel des Schadens, höchstens so weit, Anteil der Soldaten, Dauer am Boden. */
  dive: { perDamage: 0.75, most: 9, from: 22, share: 0.7, seconds: 2.1, again: 5 },
  /** Verliert einer auf einmal so viel von seinem Leben, taumelt er. */
  stagger: { from: 0.16, seconds: 0.95 },
  /** Nach so vielen Sekunden Warten geht jeder dritte in die Hocke und sichert. Der Commander gibt alle paar Sekunden Handzeichen. */
  guardAfter: 5,
  signalEvery: 11,
  signalSeconds: 2.3,
  /** Weiteste Drehung des Oberkörpers gegenüber den Beinen. */
  maxTwist: 1.5,
  /** Sekunden, die ein Gefallener liegen bleibt, und seine Sinkgeschwindigkeit danach. */
  lieFor: 9,
  sinkSpeed: 0.25,
};

/** Fallschirm: Höhe über dem Soldaten, Größe, und wie weit er pendelt. */
/** Schiffsgeschütze: So weit fährt der Turm beim Schuss zurück und so schnell wieder vor. */
/** Erhöhung der schweren Schiffsrohre: in Ruhe, nah und auf volle Entfernung (Bogenmaß), und wie zügig sie folgen. */
export const ELEVATION = { rest: 0.05, near: 0.08, far: 0.42, rate: 2.2 };
export const NAVAL_RECOIL = { artillery: 0.42, cannon: 0.24, railgun: 0.3, missile: 0.1, back: 5.5 } as const;

export const PARACHUTE = {
  /** Fallgeschwindigkeit der Kisten. */
  crateFall: 5, above: 4.7, size: 2.3, swing: 0.1,
  /** Fahrzeuge hängen an drei großen Schirmen: Größe, Höhe darüber und Abstand der Schirme voneinander. */
  heavy: { size: 2.6, above: 7.8, apart: 2.9 } };

/** Geschütze auf Gebäuden. */
export const TURRETS = {
  /** Rücklauf der Rohre: Weg, Dauer zurück und wieder vor. */
  turm: { recoil: 0.42, back: 0.04, forth: 0.4, rest: 0.03, least: -0.35 },
  raketen: { recoil: 0.1, back: 0.04, forth: 0.12, rest: 0.42, least: 0.5 },
  flak: { recoil: 0.3, back: 0.03, forth: 0.14, rest: 0.75, least: 0.3 },
  abfang: { recoil: 0.06, back: 0.03, forth: 0.1, rest: 0.98, least: 0.98 },
  schnellfeuer: { recoil: 0.07, back: 0.02, forth: 0.05, rest: 0.04, least: -0.4 },
  pak: { recoil: 0.16, back: 0.05, forth: 0.5, rest: 0.12, least: -0.25 },
  luftabwehr: { recoil: 0.14, back: 0.05, forth: 0.6, rest: 0.42, least: 0.2 },
  /** Wie schnell sich die Rohre heben und senken, und wie schnell das Radar kreist. */
  lift: 5,
  radar: 1.7,
};

/** Einsturz eines Gebäudes. */
export const RUIN = {
  /** Dauer des Zusammensackens. */
  collapse: 1.6,
  /** So lange bleibt der Trümmerhaufen liegen und so lange brennt er. */
  lieFor: 40,
  burnFor: 14,
  sinkSpeed: 0.25,
  /**
   * Einsturz in Stücken, ab `from` Zellen Kantenlänge: Fallbeschleunigung, größter Versatz im Beginn, zusätzliche Verzögerung je Stockwerk, Schwung nach außen,
   * größte Kippung, ab wann die Brocken im Schutt versinken und wie schnell, und wie lange sie gezeichnet werden. `storey`: Höhe eines Stockwerks in Einheiten.
   */
  shards: { from: 3, start: 0.45, gravity: 10, spread: 0.75, perFloor: 0.24, push: 1.7, tilt: 1.05, sinkAt: 5.5, sink: 0.7, until: 10, storey: 3.4, most: 3, /** Der Schutthaufen wächst erst, wenn die Brocken liegen: Beginn und Dauer. */ rubbleAt: 1.5, rubbleFor: 1.6 },
};

/**
 * Untergang großer Schiffe, ab `from` Einheiten Länge: `breaks` Sekunden nach dem Treffer reißt der Rumpf. Dann knicken Bug und Heck hoch (`bow`, `stern`, Bogenmaß)
 * und gehen bis `until` unter. `rafts`: Rettungsinseln je Schiff und wie lange sie treiben.
 */
export const SHIPBREAK = { from: 20, breaks: 1.1, folds: 5.5, bow: 0.85, stern: 1.15, until: 15.5, apart: 2.2, rafts: 4, raftsFor: 45, raftDrift: 0.35 } as const;

/** Rolltor der Fabrik: ab diesem Baufortschritt geht es auf, Dauer in Sekunden, und so weit muss ein Fahrzeug draußen sein. */
export const GATE = { opensAt: 0.9, opening: 1.1, closing: 1.6, clear: 6.4 };

/** Kleine Flagge am Fahrzeug: seitlich, Höhe, vorn, gemessen von der Mitte in Turmrichtung. */
export const FLAG_MOUNTS: Partial<Record<string, readonly [number, number, number]>> = {
  bulle: [0.62, 3.35, -1.35],
  koloss: [0.9, 4.2, -1.85],
};

/** Hebewinkel des Bulldozer-Schilds beim Fahren. */
export const BLADE_LIFT = 0.32;

export const TANK_WRECK = {
  /** Sinkgeschwindigkeit kurz vor dem Verschwinden. */
  sinkSpeed: 0.8,
  /** So lange brennt und raucht ein Wrack. */
  fireFor: 8,
  smokeFor: 13,
  /** Anteil der Kettenfahrzeuge, denen eine Kette reißt, ab wann und wie lange sie abläuft. */
  torn: 0.6,
  tornAt: 0.2,
  tornFor: 0.9,
  /** Stichflammen aus der Luke: von wann bis wann, wenn der Turm noch sitzt. */
  hatch: [0.35, 3.4] as const,
  hatchAt: 2.3,
};
/** Montage vor der Fabrik: Platz des Fahrzeugs vor der Gebäudemitte, freier Umkreis, Portalkran (halbe Breite, Höhe) und bei welchem Baufortschritt welches Teil von oben kommt. */
export const ASSEMBLY = {
  ahead: 4.1, clear: 4.6, gantry: { half: 3.05, height: 4.5 },
  hull: [0.08, 0.26], turret: [0.46, 0.62], barrel: [0.68, 0.8], drop: 2.4,
  /** Hier wird geschweißt. */
  weld: [[0.27, 0.45], [0.63, 0.67], [0.81, 0.93]],
} as const;
/** Bodenmannschaft. Lagen in Deckmaßen des Trägers (`DECK_PLAN`) oder ab der Mitte eines Jets, seitlich und nach vorn. */
export const GROUND_CREW = {
  pace: 1.7, rest: 3.5, mount: 0.9, most: 3, ground: 0.12,
  cart: { cart: [2.3, 5.4], wing: [1.15, 2.1] }, guide: { x: 0.6, z: 7.4, from: [6, 10] },
  deck: {
    shooters: [[-2.5, 14.2, 0.5], [5.05, 14.8, -0.5]], landing: [-8.05, -14.5],
    walks: [[-8.05, -4, -8.05, 5], [3.4, -17.2, 1.0, -20.4], [1.2, -17.4, 3.0, -20.8]],
    cart: { cart: [2.9, -2.6], wing: [1.7, -1.2] },
  },
} as const;
/** Hülsen: höchstens so viele, so lange liegen sie, je Waffe Dicke und bei welchem Anteil der Schüsse man eine sieht. */
export const CASINGS = {
  most: 70, life: 5,
  kinds: { cannon: { size: 0.24, share: 1 }, mg: { size: 0.07, share: 0.5 }, gatling: { size: 0.085, share: 0.6 }, tower: { size: 0.26, share: 1 }, flak: { size: 0.17, share: 0.7 }, sniper: { size: 0.08, share: 1 } },
} as const;
/** Deckel der Startzellen auf Schiffen: Größe, Abstand der Zellen, Öffnungswinkel, Sekunden zum Öffnen, Schließen und insgesamt. */
export const HATCH = { size: 0.62, pitch: 0.52, angle: 1.9, opens: 0.16, closes: 0.9, stays: 3.2 };
/** Ein- und Aussteigen zu Fuß: Tempo, Zeit in der Tür, Abstand zwischen zweien, und wie lange die Rampe braucht und danach offen bleibt. */
export const BOARDING = {
  pace: 4.6, step: 0.5, every: 0.28, ramp: 0.55, linger: 1.1, near: 6,
  /** Türen in Fahrzeugmaßen: Schwelle draußen und Platz drinnen (seitlich, hoch, nach vorn). */
  truck: { out: [0, 0, -3.9], in: [0, 0.95, -2.2] },
  helicopter: { out: [2.1, 0, 0.3], in: [0.5, 1.1, 0.3] },
} as const;
/** Treffer auf ein Fahrzeug: ab diesem Anteil seines Lebens schaukelt es, und wie stark höchstens. */
export const TANK_HIT = { from: 0.035, full: 0.22, kick: 1.5 };

/** Explosionen: Größe der Feuerbälle, bei kleinen Treffern und bei großen. Große hinterlassen eine Rauchsäule. */
/** Flammen: Obergrenze (je Grafikstufe weniger, siehe `graphics.ts`), Stellen je Einheit Halbmesser einer brennenden Fläche, Grundgröße, Sekunden bis eine Fläche ganz lodert. */
export const FLAMES = { most: 220, perRadius: 3.4, size: 2.2, spread: 0.7, fadeSeconds: 5 };
/** Rauchspuren hinter Raketen: höchstens so viele Stücke, Länge eines Stücks, Sekunden bis verweht je Größe, Anteil davon je Grafikstufe. */
export const TRAILS = { most: 4400, step: 0.85, life: { rocket: 2.8, big: 4.2, wake: 5 }, share: { niedrig: 0.55, mittel: 0.85, hoch: 1 } };
/** Erdfontänen: höchstens so viele zugleich, Strahlen, Ballen je Strahl, Staubballen am Boden, Dauer, Höhe je Stärke des Einschlags, Farbe des Bodens je Landschaft. */
export const FOUNTAINS = { most: 48, jets: 8, puffs: 9, dust: 14, seconds: 1.9, base: 2.6, height: 4.2, soil: { wueste: '#6e5942', duenen: '#8f7452', schnee: '#706d69', mild: '#4a4036', tropen: '#53402f' } as Record<string, string> };
/** Große Explosionen bestehen aus mehreren Feuerbällen, ab dieser Stärke und mit so vielen Nebenbällen je Stärke. */
export const CLUSTER = { from: 1.3, balls: 2.6, reach: 1.35, size: 0.62, stagger: 0.16 };
/** Abfang am Himmel: Größe des Feuerballs je Raketengröße, glühende Trümmer und wie lange die dunkle Wolke steht. `step`: Länge eines Rauchstücks bei weit fliegenden Raketen. */
export const SKY_HIT = { base: 0.95, each: 0.42, debris: 9, cloud: 4.6, puffs: 7, step: 2.3, thin: 1.5, life: 5.5, thinLife: 4 };
export const EXPLOSION = { small: 1.3, large: 1.6, longer: 1.2, debris: 13, columnFrom: 1.15, columnSeconds: 6 };

/** Hubschrauber: so viel größer als das Modell, Neigung nach vorn je Tempo und Beschleunigung, Schräglage in Kurven, Radius der flirrenden Rotorscheibe und Sekunden zwischen zwei Lichtblitzen. */
export const HELI = {
  scale: { falke: 1.18, adler: 1.2, lastenheli: 1.18, drohne: 1.1, spaeher: 1.15, langdrohne: 1.15 } as Record<string, number>,
  pitch: 0.021, surge: 0.055, most: 0.42, bank: 0.021,
  disc: { falke: 3.6, adler: 4.25, lastenheli: 4, drohne: 0.85 } as Partial<Record<string, number>>,
  strobe: 1.25,
  /** Ab dieser Höhe über Grund wirbelt der Abwind nur noch wenig Staub auf. */
  washBelow: 9,
};
/** Dampf über den Flügeln in engen Kurven: ab welcher Drehgeschwindigkeit er entsteht und voll steht, wie schnell er kommt und geht, Breite und Tiefe der Wolke je Jet, Deckkraft. */
export const VAPOUR = { from: 0.55, full: 1.35, rise: 7, fall: 2.6, width: 5.6, depth: 3.9, back: -0.7, above: 0.28, alpha: 0.82 };
/** Kondensstreifen an den Flügelspitzen: Breite, Lebensdauer, Farbe und Länge eines Stücks. Jets ziehen sie nur schnell oder in Kurven. */
/** Düsen und Flügelspitzen des allgemeinen Schwerbombers. Die der Länder stehen im Modell. */
export const BOMBER: { jets: readonly (readonly [number, number, number])[]; tips: readonly [number, number] } = { jets: [-2.02, -1.28, 1.28, 2.02].map((x) => [x, -0.3, -4.3] as const), tips: [7.6, -3.7] };
export const CONTRAIL = { bomber: { size: 0.75, life: 5.5, tint: [0.95, 0.97, 1, 0.5] }, jet: { size: 0.24, life: 1.7, tint: [0.96, 0.98, 1, 0.5] }, step: 1.8, tips: { sperber: [2.2, -1.3], habicht: [2.6, -0.6], frachter: [0, 0] } } as const;

/** Raketen am Jäger: drei Paare. Hat das Modell nur zwei, kommt eins in die Lücke, wenn sie breiter als `gap` ist, sonst weiter innen. `standard`: für Modelle ohne Aufhängung. */
export const RAILS = { pairs: 3, radius: 0.085, length: 1.65, gap: 0.8, innermost: 0.62, standard: [[1.75, -0.16, -1.1], [1.25, -0.16, -0.8], [0.78, -0.2, -0.5]] as [number, number, number][] };

/** Kampfjets: Ausschläge der Ruder (Bogenmaß), Kanzel, Bombenschacht, Schäden, Nachbrenner, Landung. */
export const JET = {
  /** Querruder und Leitwerk je Drehgeschwindigkeit und Steigen, höchstens `most`. */
  controls: { aileron: 0.34, elevator: 0.22, climb: 1.6, most: 0.5 },
  /** Öffnungswinkel der Kanzel, so schnell geht sie auf, und so lange nach dem Abstellen. */
  canopy: { open: 0.95, pace: 1.1, after: 0.7 },
  /** Schachtklappen: Winkel, Tempo und so weit vor dem Abwurfpunkt. */
  doors: { open: 1.35, pace: 3.2, before: 16 },
  /** Unter diesen Anteilen an Leben: erste Löcher, Rauch, Feuer. */
  damage: { holes: 0.85, smoke: 0.62, fire: 0.34 },
  /** Nachbrenner: Länge und Dicke der Flamme bei voller Kraft, wie schnell sie wächst. */
  burner: { length: 2.9, thick: 0.25, grow: 3 },
  /** Fahrwerk: unter dieser Höhe draußen, darüber so weit einfahrend. */
  gear: { below: 5.5, travel: 2.5 },
  /** Bremsschirm: ab dieser Rollgeschwindigkeit, Abstand hinter dem Heck, Größe. */
  chute: { above: 2.8, behind: 6, size: 0.85 },
  /** Beim Abschuss bricht ein Flügel ab: ab diesem Anteil des Sturzes, so schnell trudelt er. */
  wing: { at: 0.12, spin: 6.5, drift: 5 },
  /** Der Pilot geht nach der Landung vom Jet weg: Startpunkt neben der Kanzel, Ziel und Sekunden, die er zu sehen ist. */
  pilot: { from: [-1.5, 1.6], to: [-2.6, -7.5], wait: 1.4, seconds: 9 },
  /** Gleitbombe: Flügel klappen in dieser Zeit aus. */
  glider: { after: 0.18, unfold: 0.35 },
} as const;

/** Signale im Schiffsverband: so lange wehen die Flaggen, so schnell steigen sie, Abstand, Größe und Farben. Lampe: Beginn, Antwort, Takt und Blinkfolge. */
export const SIGNALS = {
  shown: 11, hoist: 1.6, gap: 0.95, size: 1.15, colors: ['#c8322b', '#e0b02c', '#2c56b8', '#c8322b'],
  lamp: { from: 0.8, answer: 4.2, beat: 0.16, code: '1010111011100101110100011101' },
} as const;

/** Matrosen auf Kriegsschiffen: nur aus der Nähe, höchstens so viele je Schiff und insgesamt. Bei Alarm rennen sie, bei schweren Schäden löschen sie. */
export const SAILORS = { closer: 82, each: 5, most: 26, pace: 1.25, run: 3.6, rest: 3.5, alarmFor: 9, hoseBelow: 0.6, hose: 4.5 } as const;

/** Kommandant in der Turmluke: nur aus der Nähe zu sehen. Unter Beschuss oder mit Ziel taucht er ab und bleibt so lange unten. `sunk`: so tief steht er im Turm. */
export const COMMANDER = { closer: 85, types: ['bulle', 'koloss', 'bergpanzer', 'railpanzer'], down: 6, pace: 2.2, sunk: 1.18 } as const;
/** Örtlicher Jubel, wenn ein feindliches Gebäude oder schweres Fahrzeug fällt: Umkreis, Dauer und Anteil der Soldaten. */
export const CHEER = { radius: 20, seconds: [1.8, 3.4], share: 0.7, from: 900 } as const;
/** Nachladetrupp an der Raketenabwehr: ab so vielen fehlenden Raketen, Lage von Wagen und Werfer. */
export const LOADERS = { from: 1, cart: [3.3, 1.4], launcher: [1.7, 0.2], most: 4 } as const;
/** Gabelstapler: an diesen Gebäuden, Tempo, Pause an den Enden, Abstand vor dem Gebäude, und so weit hält er vor Einheiten. */
export const FORKLIFT = { at: ['raffinerie', 'handel', 'frachthof', 'labor'], closer: 95, pace: 2.3, rest: 2.6, before: 1.5, wait: 3.2, most: 8 } as const;
/** Böen an Fahnen nach einer Explosion: Reichweite und Dauer. */
export const GUST = { reach: 34, seconds: 1.9 } as const;

/**
 * Gesprengte Mauer: `pieces` Brocken je Stück, ihre Größe, Schub vom Einschlag weg, Auftrieb und Streuung zur Seite. Höchstens `most` auf einmal, sie liegen `lie` Sekunden.
 * Ein Treffer, der mindestens den Anteil `chip` des Lebens kostet, schlägt schon vorher `chips` Stücke heraus. `thrown`: So hoch und weit fliegt ein Soldat von der Mauer.
 */
export const WALL_BLAST = { pieces: 18, size: [0.2, 0.66], push: [5, 13], lift: [4, 11], aside: 6, gravity: 17, bounce: 0.3, most: 420, lie: 14, chip: 0.07, chips: 4, thrown: { up: 6.5, out: 5.5 } } as const;

/**
 * Druckwelle großer Explosionen ab Größe `from`: Soldaten näher als `throws` (mal Größe) wirft es kurz um, bis `reels` taumeln sie, bis `glass` bersten Scheiben.
 * `dead`: So hoch und weit fliegen Gefallene, mal Zufall. `hop`: So hoch hebt es Überlebende an.
 */
export const SHOCK = { from: 0.9, throws: 2.6, reels: 5.5, glass: 8, dead: { up: [3.2, 6.2], out: [3, 7] }, hop: 2.9, down: 1.1, again: 1.6 } as const;
