/** Flughafen: Lagen in Einheiten ab der Gebäudemitte. Modell und Spiel benutzen dieselben Werte. */
import { BOMBING } from './bombing';
import type { WeaponKind } from './weapons';

/** Bombenabwurf: in diesem Umkreis um das Ziel fallen die Bomben, so lang ist die Reihe. */
export const BOMB_RUN = { window: 8, length: 7 };

/** Reiseflughöhe: Wer Bomben trägt, fliegt weit oben. */
export const cruiseOf = (def: { weapon?: { kind: WeaponKind } }): number => (def.weapon?.kind === 'bomb' ? BOMBING.altitude : FLIGHT.altitude);

export const AIRFIELD = {
  /** Mitte der beiden Startbahnen. Sie verlaufen in Nord-Süd-Richtung, so starten zwei Jets nebeneinander. */
  runways: [-6.2, -9.3] as const,
  /** Stellplätze rechts der Bahnen, je drei oberhalb und unterhalb des Rollwegs in der Mitte. Nachbarn bilden eine Rotte. */
  slots: [[-2.5, -7.5], [2.2, -7.5], [6.9, -7.5], [-2.5, 7.5], [2.2, 7.5], [6.9, 7.5]] as const,
  /** Rotte: Jäger und Bomber fliegen zu zweit. Wer startklar ist, wartet höchstens so lange auf den Partner. */
  pair: 2,
  /** So weit steht der Zweite einer Rotte beim Start versetzt. */
  stagger: 3.2,
  /** Abstand zum Vordermann beim Rollen, und ab dieser Höhe des Ersten darf der Nächste einschweben. */
  queueGap: 5,
  nextLandsBelow: 6.2,
  bombers: 2,
  waitForPartner: 7,
  /** Eigene Jäger steigen auf, wenn feindliche Flugzeuge der Basis so nahe kommen. */
  interceptRange: 75,
  /** Startpunkt und Aufsetzpunkt auf der Bahn, Abstand von der Mitte. */
  start: 9,
  touchdown: 9.8,
  /** Hier beginnt der Landeanflug. */
  approach: 32,
};

export const FLIGHT = {
  /** Mindestabstand der Mittelpunkte in der Luft und wie zügig er hergestellt wird. */
  clearance: 10,
  clearRate: 1.1,
  /** So hoch übereinander fliegen Nachbarn versetzt. */
  stagger: 1.2,
  /** Querlage: so schnell baut sich eine Kurve auf und ab, und ab welcher Abweichung sie voll geflogen wird. */
  rollIn: 3.4,
  ease: 2.6,
  /** Heimflug: So nah am Platz beginnt der Sinkflug, so weit außen fliegen sie nebeneinander und mit diesem Abstand. */
  descend: 85,
  abreast: 11,
  /** Reiseflughöhe. Die Felsen sind niedriger. */
  altitude: 12.5,
  climb: 7,
  taxiSpeed: 8.5,
  /** Beschleunigung beim Start und Bremsen nach der Landung. */
  thrust: 13,
  brake: 15,
  /** Anteil des Höchsttempos beim Anflug. */
  approachPace: 0.62,
  /** So lange kreist ein Jet ohne Auftrag, bevor er heimfliegt. */
  loiter: 9,
  /** Formation: So lange warten die ersten auf die anderen, Abstand der Flügelmänner, und ab hier greift jeder für sich an. */
  assembleSeconds: 8,
  wingBack: 7.5,
  wingSide: 9,
  breakFormation: 46,
  /** Dort schert jeder zu seiner Seite aus und greift aus einer anderen Richtung an: Winkel je Reihe und Dauer. */
  splitAngle: 0.3,
  splitSeconds: 0.7,
  /** Ohne weiteres Ziel in der Nähe geht es nach so vielen Sekunden heim. */
  afterKill: 3,
  /** Jäger verteilen ihre Raketen auf alles in diesem Umkreis um das Ziel. */
  shareRadius: 15,
  /** Reparatur auf dem Stellplatz, Anteil je Sekunde. */
  repairRate: 0.05,
  /** Ohne Flughafen geht der Treibstoff aus: Verlust je Sekunde. */
  strandedLoss: 0.035,
  /** Bordjets nach dem Untergang ihres Trägers: Anteil, der sich nach der letzten Rakete auf ein Ziel stürzt, wie weit es dafür weg sein darf, Schaden und Umkreis. */
  stray: { dives: 0.4, reach: 80, damage: 170, splash: 4 },
  /** Unter dieser Höhe treffen auch Bodenwaffen. */
  groundedBelow: 1.6,
};

