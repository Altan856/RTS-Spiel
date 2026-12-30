/** Kurze Erklärungen zu den Befehlsknöpfen, am PC beim Darüberfahren. */
export const COMMAND_HELP: Record<string, { name: string; text: string }> = {
  cDoz: { name: 'Nächster Bulldozer', text: 'Wählt einen Bulldozer aus, freie zuerst. Noch einmal: der nächste. Hast du nur einen, fährt die Kamera hin.' },
  cBase: { name: 'Zur Basis', text: 'Springt zu deinem Hauptquartier.' },
  cAm: { name: 'Angriffsmarsch', text: 'Danach auf die Karte klicken: Die Truppen kämpfen sich dorthin durch, statt nur zu fahren.' },
  cGuard: { name: 'Bereich sichern', text: 'Danach auf die Karte klicken: Die Truppen bekämpfen alles im Kreis und kehren immer wieder zurück.' },
  cDeck: { name: 'Jets steuern', text: 'Wählt statt des Trägers seine Jets. Du kannst sie bewegen, angreifen und Bereiche sichern lassen wie andere Flugzeuge. Stopp schickt sie zurück an Deck.' },
  cSail: { name: 'Schiff fahren', text: 'Für Flugzeugträger. Danach Wasser anklicken, dorthin fährt das Schiff. Ohne diesen Knopf schickst du mit jedem Klick die Jets. Stopp ruft sie zurück.' },
  cStance: { name: 'Haltung', text: 'Wechselt zwischen Angreifen, Stellung halten und nur auf Befehl schießen.' },
  cForm: { name: 'Formation', text: 'Wähle Linie, Kolonne oder Karree. Alle marschieren zusammen, in Engstellen wird daraus von selbst eine Kolonne.' },
  cStop: { name: 'Stopp', text: 'Bricht den Befehl ab. Truppen bleiben stehen, Jets und Bomber fliegen heim.' },
  cBox: { name: 'Auswahlrahmen', text: 'Danach einen Rahmen über die Truppen ziehen.' },
  cRep: { name: 'Reparieren', text: 'Truppen fahren zur Reparatur, Gebäude werden an Ort und Stelle repariert.' },
  cEvac: { name: 'Aussteigen', text: 'Alle verlassen das Gebäude oder Fahrzeug. Ist es leer, steigen freie Truppen aus der Nähe ein.' },
  cGate: { name: 'Tor', text: 'Baut dort, wo du die Mauer angetippt hast, ein Tor ein. Nur deine Truppen und Verbündete kommen durch, Gegner müssen es aufschießen. Noch einmal gedrückt mauert es wieder zu.' },
  cSell: { name: 'Verkaufen', text: 'Reißt das Gebäude ab, du bekommst einen Teil der Vorräte zurück.' },
  cNone: { name: 'Abwählen', text: 'Hebt die Auswahl auf. Auf dem Handy liegt der Knopf unten rechts über der Leiste.' },
};
