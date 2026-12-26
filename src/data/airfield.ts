/** Flughafen: Lagen in Einheiten ab der Gebäudemitte. Modell und Spiel benutzen dieselben Werte. */
export const AIRFIELD = {
  /** Mitte der Startbahn. Sie verläuft in Nord-Süd-Richtung. */
  runwayX: -5.55,
  /** Stellplätze rechts der Bahn, je zwei oberhalb und unterhalb des Rollwegs in der Mitte. */
  slots: [[-0.95, -4.5], [-0.95, 4.5], [4.15, -4.5], [4.15, 4.5]] as const,
  /** Startpunkt und Aufsetzpunkt auf der Bahn, Abstand von der Mitte. */
  start: 6.3,
  touchdown: 6.9,
  /** Hier beginnt der Landeanflug. */
  approach: 32,
};

export const FLIGHT = {
  /** Reiseflughöhe. Die Felsen sind niedriger. */
  altitude: 12.5,
  climb: 7,
  taxiSpeed: 6.5,
  /** Beschleunigung beim Start und Bremsen nach der Landung. */
  thrust: 13,
  brake: 15,
  /** Anteil des Höchsttempos beim Anflug. */
  approachPace: 0.62,
  /** So lange kreist ein Jet ohne Auftrag, bevor er heimfliegt. */
  loiter: 9,
  /** Formation: So lange warten die ersten auf die anderen, Abstand der Flügelmänner, und ab hier greift jeder für sich an. */
  assembleSeconds: 18,
  wingBack: 4.5,
  wingSide: 5,
  breakFormation: 30,
  /** Ohne weiteres Ziel in der Nähe geht es nach so vielen Sekunden heim. */
  afterKill: 3,
  /** Reparatur auf dem Stellplatz, Anteil je Sekunde. */
  repairRate: 0.05,
  /** Ohne Flughafen geht der Treibstoff aus: Verlust je Sekunde. */
  strandedLoss: 0.035,
  /** Unter dieser Höhe treffen auch Bodenwaffen. */
  groundedBelow: 1.6,
};
