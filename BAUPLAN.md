# Bauplan

## Was der Prototyp schon kann (`prototyp/game.js`)
- Basisbau mit Energie, Sammler und Kupfer, 7 Gebäude, 7 Einheiten
- Flussfeld-Wegfindung, Nebel des Krieges, Beförderungen, Speichern
- KI-Gegner mit Bauplan, Angriffswellen und drei Schwierigkeitsgraden
- Luftschlag, Luftlandung, Feldreparatur

Die Werte stehen oben in der Datei (`WPN`, `U`, `B`, `P`, `DIFF`). Sie sind die Startwerte. Der Prototyp nutzt schon Three.js, sein Code wird also aufgeteilt und weiterverwendet, nicht weggeworfen.
Rückmeldung nach dem ersten Spielen auf „Leicht“: macht viel Spaß, die Runde dauerte etwas lang.

## Was das Generals-Gefühl ausmacht und noch fehlt
1. **Bulldozer** bauen Gebäude vor Ort, frei auf der Karte, und können dabei angegriffen werden.
2. **Generäle zur Auswahl** mit Stärken, Rabatten und eigenen Einheiten.
3. **Generalspunkte**: Abschüsse bringen Ränge, Ränge schalten Fähigkeiten in Stufen frei.
4. **Superwaffen** mit sichtbarem Countdown für beide Seiten.
5. **Neutrale Gebäude**: Ölpumpen einnehmen, Häuser mit Infanterie besetzen.
6. **Upgrades** für Einheiten in den Gebäuden kaufen.

## Meilensteine

### 1. Umzug
Prototyp in saubere TypeScript-Dateien aufteilen (Daten, Karte, Simulation, KI, Darstellung, Bedienung), automatische Tests mit KI gegen KI, Test-Webadresse, die sich bei jedem Commit aktualisiert.
**Fertig, wenn** das Spiel unter der Webadresse genauso läuft wie der Prototyp, auf Laptop und Handy.
**Freigegeben.** Gemessen auf dem Testgerät mit 150 Einheiten auf Mittel: im Schnitt 60,0 Bilder pro Sekunde, langsamste 1 % bei 58,2.

### 2. Animationsprobe
Ein Panzer und ein Soldat in Endqualität, bevor weitere Einheiten entstehen.
- Panzer: laufende Ketten, Federung und Neigung beim Anfahren, träger Turm, Rohrrückstoß, Mündungsfeuer, Staub, Wrack
- Soldat: Skelett mit Stehen, Laufen, Schießen, Sterben, weiche Übergänge
- Gebäude: ein Bau in sichtbaren Schritten mit Gerüst und Kran
- Nach dem ersten Spielen vorgezogen: realistische Oberflächen für alle Einheiten und Gebäude, und nichts steht mehr ineinander
**Fertig, wenn** ein kurzes Gefecht aus Spielhöhe überzeugt und auf dem Laptop flüssig läuft. Diese Einheiten sind der Maßstab für alle weiteren.
**Freigegeben.** Gemessen auf dem Testgerät mit 150 Einheiten auf Mittel: im Schnitt 60,0 Bilder pro Sekunde, langsamste 1 % bei 58,8.

### 3. Kernspiel
Bulldozer statt Bauen aus dem Nichts, Bau in sichtbaren Schritten für alle Gebäude, größere und abwechslungsreichere Explosionen, bessere KI, Balance.
Dazu gekommen: möglichst fotorealistisches Aussehen, auch für die Arena (Boden, Klippen, Pflanzen und Wasser aus Fotoscans), Fahrzeuge weichen aus statt zu schieben, freies Platzieren mit offenen Wegen, Mauszeiger je Aktion, änderbare Tastenbelegung und eine neue Bedienleiste (vorgezogen aus Meilenstein 6).
**Fertig, wenn** eine ganze Runde Spaß macht und auf „Leicht“ etwa 15 Minuten dauert.
**Freigegeben.** Gemessen auf dem Testgerät mit 150 Einheiten auf Hoch: im Schnitt 60,0 Bilder pro Sekunde, langsamste 1 % bei 56,0.

### 4. Generäle
| General | Stärke | Schwäche | Eigene Einheit | Superwaffe |
|---|---|---|---|---|
| Panzer | Panzer billiger und zäher | teure Flugzeuge | Koloss, schwerer Doppelrohr-Panzer | ein riesiger Einschlag |
| Luftwaffe | Flugzeuge billiger, früher verfügbar | schwache Panzer | Adler, schwerer Kampfhubschrauber | Bombenteppich |
| Artillerie | mehr Reichweite, bessere Türme | langsam, schwach im Nahkampf | Hagel, Raketenwerfer | Raketenhagel über 12 Sekunden |

Dazu Generalspunkte und fünf Fähigkeiten in bis zu drei Stufen: Luftschlag, Luftlandung, Feldreparatur, Aufklärung, Störimpuls.
Die Superwaffe lädt in einer eigenen Waffenzentrale. Der Computergegner spielt ebenfalls einen General.
Dazu gekommen: Hauptmenü mit Einzelspieler, Mehrspieler und Optionen (vorgezogen aus Meilenstein 6). Kampagne, Herausforderung und Mehrspieler stehen dort schon als „kommt später“.

### 4b. Luftwaffe und Schäden
Flughafen mit Startbahn und vier Stellplätzen, Kampfjets Sperber (Jäger) und Habicht (Bomber), Hubschrauber kommen ebenfalls von dort. Luft und Boden sind getrennt: Nur Raketentrupps, Stachel, Flugabwehr und Sperber treffen Flugzeuge.
Dazu Panzerung je nach Seite, sichtbare Schadensstufen an Gebäuden und ein lebendig animierter Wachturm.
Nach dem Spielen dazu gekommen: gut doppelt so große Karte, engeres Bauen, Rechtsverkehr, Täuschkörper mit Ausweichmanövern, Bereich sichern, Jets in Formation, Truppen sparen unnötige Schüsse.
**Fertig, wenn** Luftangriffe und ihre Abwehr Spaß machen.

### 5. Länder
**USA sind spielbar:** eigene Gebäude, Fahrzeuge, Flugzeuge und Soldaten, Bau mit Fertigteilen, die Generäle Reed, Hayes und Mason und die Kampfdrohne.
**China ist spielbar:** eigene Gebäude, Fahrzeuge, Flugzeuge und Soldaten, Bau mit Bambusgerüsten, die Generäle Wei, Lin und Zhao und die Feuerwalze.
Dazu: wehende Landesflaggen, frei wählbare Farbe, Startgeld und Spieltempo, neue Flughäfen und ein Fabriktor, das sich öffnet.
**Die GRF ist spielbar:** Zelte, Lehmbauten und Wellblech, Kampfwagen, braucht keinen Strom, dafür leichter gepanzert und teurere Gebäude.
Zwölf Länder als reine Datenpakete: zuerst USA, China und die GRF, in der zweiten Runde neun weitere.
Jedes Land hat drei Generäle (Heer, Luftwaffe, Artillerie) mit Namen aus dem Land, eigene Gebäude, eine eigene Bauweise und eine Spezialeinheit. Näheres unter „Fraktionen“. Die ersten drei Generäle gehören zum Syndikat, dem ursprünglichen Aussehen.

### 5b. Tiefe
Fertig: Ölpumpen und besetzbare Häuser, Gebäude einnehmen, Forschung im Techzentrum, fünf Karten und die Generals-Herausforderung mit neun Gegnern.
Gebäude lassen sich beim Platzieren drehen. Ausfahrt, Flughafen, Kran, Flagge und Effekte drehen sich mit.

### 5c. Kampagne und Schiffe
Fertig: drei Kampagnen (USA, China, GRF) mit je drei Missionen (`src/data/missions.ts`). Fünf Schiffe samt Flugzeugträger mit eigenen Jets und ein Hafen, auf den Karten Smaragdbucht und Inselkrieg.

### 6. Feinschliff
Bedienung am Handy neu durchdenken: größere Ziele für den Daumen, schnelle Befehle, weniger Leisten im Bild.
Mehr Leben in den Gebäuden: Kasernentür, Förderband der Raffinerie, Arbeiter, drehende Windräder (die Hangars bleiben offen, damit Jets ein- und ausrollen) (offen, Punkt 22 der Arbeitsliste).
Fertig: Musik je Land (im Code erzeugt), Funkstimmen über die Stimmen des Geräts, Minikarte im Spielfeld am Handy, Leben in den Gebäuden, App-Symbol für den Startbildschirm. Mögliche Verbesserung: echte Sprecher statt Gerätestimmen.
Eigene Sprachausgabe, Musik, Sounds, Menüs, Einstellungen, als App auf dem Handy-Startbildschirm speicherbar.

### 7. Veröffentlichung
Als App für Android und iOS und als PC-Version auf Steam, alles aus einem Code. Die Browserversion bleibt die gemeinsame Grundlage.

### 8. In-Game-Käufe
Kommen ganz zuletzt und nur ohne Pay-to-win: Käufe geben nie einen Vorteil im Spiel.

Mehrspieler: am 27.12. vom Nutzer freigegeben, siehe Punkt 136 der Arbeitsliste.

## Arbeitsliste
Vom Nutzer freigegeben: alles bis einschließlich Meilenstein 6 am Stück bauen, danach auf seine Rückmeldung warten. Meilenstein 7 und 8 hat er am 27.12. ebenfalls freigegeben.
Nach jedem Punkt: Tests, Bild ansehen, Commit, Push, Haken setzen.

- [x] 1. Bedienung: Klick auf ein Gebäude zeigt, was es baut. Truppen leichter treffen, Gruppen mit Knöpfen, Haltung (angreifen, Stellung halten, Feuer einstellen)
- [x] 2. Wartende Einheiten greifen Bedrohungen in der Nähe an, wehren sich und helfen Nachbarn
- [x] 3. Superwaffen mit mehr Reichweite
- [x] 4. Bedienfeld schöner, auf Laptop und Handy
- [x] 5. Grafik: Licht, Leuchten, Boden, Schüsse, Raketen der Hubschrauber, Einschläge
- [x] 6. Drittes Land: Global Resistance Front (GRF), braucht keine Energie
- [x] 7. Länder unterscheiden sich mehr: eigene Kraftwerke (Name und Art), eigene Abwehr (Wachturm, Flugabwehr und weitere Stellungen), auch mit Raketen
- [x] 8. Größerer, realistischerer Flughafen
- [x] 9. Mehr Einheiten: Scharfschütze, Pionier (nimmt Gebäude ein), Kommandosoldat, Sanitäter, Mörsertrupp, Transporthubschrauber und Truppentransporter (einsteigen, abseilen), Fallschirmjäger, mehr Artillerie, Upgrades
- [x] 9b. Superwaffen je Land verschieden (passend zum General), darunter die Atombombe: Pilzwolke, verstrahltes Gebiet schadet Soldaten und vergeht nach einer Minute
- [x] 9c. Schneller Geld verdienen, wenn das Kupfer in der Nähe zu Ende geht: Kupfer wächst nach, Versorgungsabwurf oder Nachschubzentrum mit Dauereinkommen
- [x] 9d. Lange auf eine Einheit halten zeigt ihre Stärke, Geschwindigkeit und Reichweite
- [x] 9e. Animationen überall flüssiger: weiches Anfahren und Drehen, mehr Bewegungen der Soldaten
- [x] 10. Mehr Karten
- [x] 11. Schiffe, Häfen nur am Wasser, Flugzeugträger, Seekarte, KI baut Schiffe
- [x] 12. Generals-Herausforderung
- [x] 13. Kampagne
- [x] 14. Feinschliff: Musik, Sounds, Stimmen, Gebäude-Animationen, Handy-Bedienung, Einstellungen, vom Startbildschirm starten
- [x] 14b. Formation: Gruppe stellt sich auf, marschiert im gleichen Tempo, wartet auf Nachzügler und greift gemeinsam an
- [x] 14c. Sammler zwängen sich an engen Stellen durch, aber nie durch Wände
- [x] 14d. Reparatur in der Basis: Fahrzeuge fahren zur Fabrik, Soldaten zur Kaserne, Flugzeuge zum Flughafen
- [x] 15. Gesamtprüfung: Balance, Leistung, Downloadgröße, alle Szenarien
- [x] 16. Gebäude beim Platzieren drehen, in Vierteldrehungen (`src/core/facing.ts`)

Zweite Runde, vom Nutzer am 26.12. freigegeben: alles am Stück durchbauen, ohne zwischendurch auf Freigaben zu warten. Meilenstein 7 und 8 bleiben zu.

- [x] 17. Echte Klänge und Kriegsmusik aus freien Quellen (nur CC0 oder gleichwertig, Eintrag in `ASSETS.md`)
- [x] 18. Flugzeugträger schickt seine Jets los, ohne selbst hinzufahren
- [x] 19. Schiffe neu: mehrere Geschütztürme, Startzellen, Nahbereichsabwehr, Flugabwehr, Railgun
- [x] 20. Oberflächen aus echten Fotoaufnahmen: Lack, Stahl, Beton, Gummi, Stoff, für Schiffe, Flugzeuge, Fahrzeuge und Gebäude
- [x] 21. Flugzeuge mit mehr Einzelheiten
- [x] 22. Mehr Leben in den Gebäuden: Kasernentür, Förderband der Raffinerie, Arbeiter, drehende Windräder (die Hangars bleiben offen, damit Jets ein- und ausrollen)
- [x] 23. Türkei
- [x] 24. Russland
- [x] 25. Europa
- [x] 26. Arabische Union
- [x] 27. Indien
- [x] 28. Pakistan
- [x] 29. Japan
- [x] 30. Afrikanische Union
- [x] 31. Südamerika
- [x] 32. Gesamtprüfung: Balance aller Länder, Leistung, Downloadgröße, alle Szenarien

Dritte Runde, Feinschliff, vom Nutzer am 26.12. gewünscht. Ebenfalls am Stück, Meilenstein 7 und 8 bleiben zu.

- [x] 33. Jedes Land hat eigene Namen für seine Einheiten, in der Landessprache und frei erfunden (keine echten Modellnamen, siehe „Rechte“)
- [x] 34. Mehr als zwei Seiten: 2 gegen 2 und 3 gegen 3, Verbündete vom Computer gespielt, gemeinsame Sicht, Truppenlimit je nach Anzahl
- [x] 35. Größere Karten, Kartengröße je Karte verschieden
- [x] 36. Karten mit Städten und Straßen: Häuserblöcke, Kreuzungen, Brücken, Laternen, Autos
- [x] 37. KI greift klüger an: sammelt sich, greift schwache Stellen und von mehreren Seiten an, zieht sich zurück, hilft Verbündeten
- [x] 38. Flugzeugträger einfacher: Ziel antippen genügt, Jets kreisen als Schutz, Anzeige am Schiff
- [x] 39. Bewegungen überall feiner: Soldaten, Fahrzeuge, Flugzeuge, Gebäude, Wind
- [x] 40. Bild realistischer: Licht, Boden, Fernsicht, Fahrspuren, Trümmer
- [x] 41. Bedienung: jeder weiß, was zu tun ist. Einführung, klare Hinweise, Steuerung auf Laptop und Handy geprüft
- [x] 43. Formation: Panzer vorn als Schutz, Soldaten gleichmäßig dahinter, Artillerie hinten, in Engstellen eine Kolonne
- [x] 44. Schnellwahl: Alle, Panzer, Soldaten, Luft und Schiffe mit einem Tipp, mit Anzahl
- [x] 45. Fertige Trupps mit Commander, Schützen, Raketentrupps und Sanitäter
- [x] 46. Formation flotter und stabiler, drei Aufstellungen zur Wahl: Linie, Kolonne, Karree
- [x] 47. Jets trennen sich vor dem Ziel und fliehen aus der Gefahr
- [x] 48. Härtere Kriegsmusik je Land, wechselnde Stücke
- [x] 49. Trupps kommen gemeinsam heraus, sind größer und günstiger
- [x] 50. Vorräte statt Kupfer: größere Lager mit Kisten und Containern, günstigere Einheiten
- [x] 51. Hubschrauber landen zum Einsteigen, Abseilen und Absprung schöner
- [x] 52. Fehler: Alle Karten zeigen in der Auswahl dasselbe Vorschaubild
- [x] 53. Wird einer aus der Gruppe angegriffen, kämpft die ganze Gruppe mit
- [x] 54. Flughafen größer und schöner, mit zwei Startbahnen
- [x] 55. Jets starten und fliegen zu zweit (auch vom Träger), Bomber zu dritt
- [x] 56. Ausweichen mit Rolle und Täuschkörpern, dann Flucht, nicht dauernd. Nach dem Abwurf sofort weg
- [x] 57. Jets lassen sich abfangen und leichter abschießen
- [x] 58. Größere Explosionen
- [x] 59. Karten größer, damit große Gebäude Platz haben
- [x] 60. Fähigkeiten je Land und General verschieden, dazu Atomrakete als Fähigkeit
- [x] 61. Warnturm je Land: Alarm bei anfliegenden Flugzeugen, Alarm bei Angriff auf die Basis
- [x] 62. Minikarte und „Abwählen“ besser platziert, vor allem auf dem Handy
- [x] 63. Prüfen, ob schlechtes Internet das Bild verschlechtert (nein, aber die Automatik blieb nach einem Ruckler dauerhaft auf niedriger Auflösung. Behoben)
- [x] 64. Nebel offener: Gelände von Anfang an sichtbar, Gegner nur im Sichtfeld

Fünfte Runde, vom Nutzer am 26.12. gewünscht. Meilenstein 7 und 8 bleiben zu.

- [x] 65. Warnturm größer und auffälliger, Dauersirene solange Gefahr besteht, Suchscheinwerfer und roter Bildrand
- [x] 66. Flugabwehr mit mehr Reichweite
- [x] 67. Trägerjets selbst steuern: bewegen, angreifen, Bereich sichern, statt nur über den Träger
- [x] 68. Flugzeugträger nach echtem Vorbild: Schrägdeck, vier Katapulte, Aufzüge, Insel hinten rechts, Decksmannschaft
- [x] 69. Stopp holt Jets und Bomber nach Hause
- [x] 70. Kein Truppenlimit mehr für Spieler, nur der Computer hat eins
- [x] 71. Jede Runde anders: sieben Spielstile des Computers, wechselnde Startplätze, Bericht der Aufklärung
- [x] 72. Ereignisse: Versorgungsabwurf, verlassene Panzer, Satellitenbild, Kopfgeld, Hochbetrieb, Sturm
- [x] 73. Zweites Siegziel „Vorherrschaft“ mit drei Stellungen

Sechste Runde, vom Nutzer am 27.12. gewünscht. Meilenstein 7 und 8 bleiben zu.

- [x] 74. Bomber starten und fliegen zu zweit, niemand wartet mehr auf einen dritten
- [x] 75. Schiffe: Jedes Rohr feuert einzeln nacheinander, mit Rückstoß, Mündungsfeuer und Einschlag nach Kaliber. Sie fahren nah genug heran, damit auch kleine Geschütze treffen
- [x] 76. Schiffe ausgeglichen, gemessen in Gefechten mit gleichem Geldwert
- [x] 77. Flugzeuge der Generalsfähigkeiten und Bomber-Superwaffen fliegen von der eigenen Kartenecke an und lassen sich abschießen
- [x] 78. Fünf verschiedene Sirenen je nach Land
- [x] 79. Fünf weitere freie Kampfstücke

Siebte Runde, Rückmeldung vom Handy am 27.12. Meilenstein 7 und 8 bleiben zu.

- [x] 80. Fähigkeiten wirken spürbar, sind schneller da und werden angekündigt
- [x] 81. Jets ziehen bis zum Abwurf durch und weichen erst danach aus
- [x] 82. Alarm ohne Rauschen und ohne rotes Bild, die Sirene wird nach ein paar Sekunden leise
- [x] 83. Nacht: Gebäude, Laternen und Truppen beleuchten den Boden ringsum
- [x] 84. Ereignisse sind ausgeschaltet, bis man sie einschaltet. Der Sturm ist gestrichen
- [x] 85. Eigene Superwaffe für die Türkei (Hyperschallschlag), Feuersturm und Drohnenschwarm stärker
- [x] 86. Fähigkeiten und Superwaffe als feste Leiste am Bildrand
- [x] 87. Aufklärung und Satellit merken sich keine gegnerischen Gebäude
- [x] 88. Landschaft: Gras in 3D, Hügel, Krater, tiefe Spuren
- [x] 89. Kamera näher, wird beim Heranzoomen flacher
- [x] 90. Aufgenommene Funksprüche und Ansagen statt der Stimme des Geräts
- [x] 91. Bessere Soldatenbewegungen: gehen, nachladen, Deckung, Trägheit beim Drehen und Anlaufen
- [x] 92. Mauern zum Ziehen, Preis und Bauzeit nach Länge, Soldaten gehen dahinter in Deckung
- [x] 93. Gebäude auf einen Blick erkennbar: größer im Verhältnis zu den Truppen, gepflasterter Hof mit Rand in Teamfarbe und einem Zeichen je Aufgabe, ruhigeres Licht
- [x] 94. Flugabwehr wie im Film: zusätzliche Raketen und Sprengwolken neben dem Flugzeug, an Land und auf Schiffen. Schaden macht nur der echte Schuss
- [x] 95. Im Hintergrund ist das Spiel vollkommen still, die Musik geht danach an derselben Stelle weiter
- [x] 96. Schiffe schlank wie echte, mit Teamfarbe, Bugwelle und Kielwasser. Wasser dunkler mit Spiegelung und Brandung
- [x] 97. Landungsboot: holt Truppen selbst am Strand ab, Bugklappe öffnet sich, sichtbare Besatzung, alle stürmen heraus. Trägt auch zwei Fahrzeuge
- [x] 98. Mauern: weiter weg gezoomt, mehrere Linien zeichnen, erst „Bauen“ setzt alle
- [x] 99. Jäger mit eigener Rolle: sechs Raketen auf verschiedene Ziele in einem Überflug
- [x] 100. Flakbatterie: Sprenggranaten am Himmel, Schaden an allen Flugzeugen in der Nähe. Auch die Geschütztürme der Schiffe schießen damit
- [x] 101. Fünf neue Karten, vier mit viel Wasser
- [x] 102. Tor für Mauern, Computergegner baut Mauern
- [x] 103. Fahrbare Fernabwehr für alle Länder: vier Startrohre, die sich im Stand aufrichten, eigenes Radar, größere Reichweite für alle Flugabwehr
- [x] 104. Russland mit eigenen Panzern, Jets und Hubschraubern
- [x] 105. Hubschrauber mit Raketensalven und Bordkanone, Jets halten in der Luft und am Flughafen Abstand
- [x] 106. Aufklärungsdrohne für jedes Land
- [x] 107. Eigene Panzer, Jets und Hubschrauber für die übrigen acht Länder
- [x] 108. Eigene Haubitzen, Raketenwerfer, Flugabwehrpanzer und Spähwagen für Russland und die acht Länder
- [x] 109. Computergegner setzt vor allem auf das Fachgebiet seines Generals
- [x] 110. Computergegner baut auch an entfernten Küsten Häfen (Nordfjord, Meerenge)
- [x] 111. Handy: Bauknöpfe in der Leiste statt im Spielfeld, keine Bautipps mehr, Karten zum Wegklappen, Namen nicht abgeschnitten
- [x] 112. Karten mit eigenem Reiter im Gefecht, gewählte Karte steht über dem Startknopf
- [x] 113. Angriffspläne des Computers: Zange, Ablenkung, Belagerung, Hubschrauberschwarm, Sturm, mit Luftunterstützung
- [x] 114. Unbemannte Sprengfahrzeuge (GRF) und Sturzdrohnen vom Träger (Japan)
- [x] 115. Luftlandestaffel: vier Transportflugzeuge, zwanzig Fallschirmjäger. Hubschrauber setzen im Flug am Schirm ab
- [x] 116. Insassen: Zahl über Fahrzeugen und Bunkern, einzeln aussteigen lassen
- [x] 117. Kritische Treffer bei Raketen
- [x] 118. Zehn neue Karten, größer, darunter Großstädte mit festen Basen und offenes Meer
- [x] 119. Napalm und Explosionen realistischer
- [x] 120. Fehlende Animationen: Propeller der Bomber, Heckrotoren und Schiffsradare drehen sich, wer im Feuer steht, brennt
- [x] 121. Fahrzeuge springen mit Fallschirmen aus den Luftlandeflugzeugen
- [x] 122. Einsteigen geprüft: jede Einheit, jedes Haus, jede Karte. Zugebaute Höfe geöffnet, Trupps verkeilen sich nicht mehr in Gassen
- [x] 123. Transportflugplatz: bis zu vier Flugzeuge kommen von der nächsten Kartenkante, laden über die Heckrampe (20 Soldaten oder 4 Fahrzeuge je Flugzeug), Luftlandung in Formation, auch für den Computer
- [x] 124. Abstürze: Triebwerksbrand, Trümmer, Aufschlag mit Schleifspur, Schleudersitz, einige Soldaten springen noch ab
- [x] 125. Flugabwehr schießt weiter, trifft außen selten und nah am meisten
- [x] 126. Rauchspuren hinter Raketen und Erdfontänen bei Einschlägen

Achte Runde, vom Nutzer am 27.12. gewünscht. Er hat dabei auch Mehrspieler, Kampagne und die Meilensteine 7 und 8 freigegeben („Hauptsache es steht etwas“).
- [x] 127. Optimierung: halb so viele Dreiecke in großen Schlachten, schnelleres Laden der Panzer, weniger Daten je Bild
- [x] 128. Schnellwahl nimmt zuerst nur, was im Bild ist, ein zweiter Tipp alle
- [x] 129. Gelandete Fallschirmjäger greifen von selbst an
- [x] 130. Bomber werfen viele kleine Bomben bei gleichem Gesamtschaden
- [x] 131. Torpedos: Zerstörer und Patrouillenboote mit Torpedorohren, Jets lassen sich am Flughafen umrüsten (Raketen, Bomben, Lenkbomben, Torpedos), auch der Computer
- [x] 132. Volltreffer: Raketen zerstören Jets meist sofort, Panzer von hinten oft. Dafür mehr Täuschkörper und bessere Ausweichmanöver
- [x] 133. Schiffe: Lecks nach Torpedotreffern, Munitionskammer, brennendes Flugdeck, Abwehr gegen Raketen und Torpedos
- [x] 134. Startplatz auf der Karte wählen, sechs kleine Karten mit vier statt zwei Plätzen
- [x] 135. Städte: ungleiche Blöcke, Allee, Zentrum mit Hochhäusern, fünf neue Gebäude, eigene Farbe, Höhe und Ausrichtung je Haus, Passanten, die bei Schüssen fliehen
- [x] 136. Mehrspieler für zwei: Raum mit Code oder Link, schnelles Spiel, gegeneinander oder zusammen gegen zwei Computer. Gleichschritt mit eigenen, überall gleichen Rechenfunktionen, von selbst wieder angeglichen
- [x] 137. Kampagne: fünf Länder, 22 Missionen, neue Ziele (Schiffe versenken, Gebiet erreichen, Frist)
- [x] 138. Meilenstein 7, Grundlage: Android-App (Testversion) sowie Windows- und Linux-Version entstehen automatisch auf GitHub aus demselben Code. Offen: Konten bei Google, Apple und Steam, Signatur, iOS (braucht ein Apple-Entwicklerkonto), Größe unter die Grenze der Stores bringen
- [x] 139. Meilenstein 8, Grundlage: Ausrüstungskammer mit Lackierungen, Raketenspuren und Fallschirmen, nur Aussehen. Freischalten mit Orden fürs Spielen. Offen: Bezahlen, das geht erst mit den Konten der Stores
- [x] 140. Vier neue Karten: Altstadt, Inselstadt, Drei Städte, Polarhafen
- [x] 141. Schneller Start: Vor dem Gefecht lädt nur das eigene Land, Handys bekommen halb so große Texturen, einmal Geladenes bleibt im Browser. Die Zurück-Taste geht im Menü, beim Laden und im Spiel einen Schritt zurück
- [x] 142. Reparatur ruht unter Beschuss und fängt nur ein Viertel des Schadens ab. Neue Truppen gehen in ein Gebäude, wenn der Sammelpunkt darauf liegt
- [x] 143. Raketen mit sichtbarer Flugbahn, Raketenabwehr, Fernabwehr gegen Atomraketen, Startrampe für eigene Langstreckenraketen
- [x] 144. Neue Anlagen gegen Bodentruppen: Panzerabwehr und Schnellfeuerstellung, dazu stärkere Türme und Bunker
- [x] 145. Maßstab: Karten rund ein Viertel größer, Straßen und Brücken 11 bis 16 Meter breit, Fahrzeuge bevorzugen Straßen, Hauptgebäude 20 Prozent größer, Kamera näher
- [x] 146. Teams mit Flaggen in Lobby und Ladebildschirm, Truppenbilder mit Hintergrund und Waffe, Bestückung der Jets als Karten
- [x] 147. Neuer Schwerbomber, reparierter Tarnkappenbomber, schwer bewaffnete Hubschrauber mit Rotorscheiben, Kondensstreifen
- [x] 148. Friedenszeit: 0, 3, 5, 10 oder 15 Minuten kann niemand angreifen, danach greifen die Computer gestaffelt und mit begrenzter erster Welle an
- [x] 149. Ruckler: Shader und Modelle vor dem Start vorbereitet, Detailstufen in eigenem Thread, Wegfelder nur so weit wie nötig, schnellere Bauplatzsuche
- [x] 150. Eigene Baukörper für jedes Land: Hauptquartier, Fabrik, Kaserne, Raffinerie, Labor, Raketenzentrale, Türme, Abwehranlagen, Bunker und Startrampe, dazu ein eigener schwerer Bomber
- [x] 151. Grafik: Feuerschein auf Boden, Fahrzeugen und Häusern, echte Wellen mit schaukelnden Schiffen, Dunst und goldenes Abendlicht, Dampf über den Flügeln in engen Kurven
- [x] 152. Genaue Analyse im Leistungstest: schaltet reihum Teile des Bildes ab und zeigt, was das Gerät bremst
- [ ] 153. Leistungsziel auf dem Testlaptop erreichen (gemessen: rund 31 Bilder/s, langsamste 1 % 13 bis 14)
- [x] 154. Tasten wie in klassischen Strategiespielen: Q, W, E, R, T wählen Truppen, A, S, D, F, G befehlen, Strg oder Umschalt + Zahl merkt Gruppen. Die Kamera springt beim Auswählen nicht mehr, Enter fährt weich hin
- [x] 155. Leiste nach Gattung: Gebäude, Abwehr, Soldaten, Fahrzeuge, Luft, See, General. Größere Bilder, ein großes Bild beim Darüberfahren, die Auswahl öffnet ihre Gattung
- [x] 156. Sechs Soldatenarten statt acht, weniger Abwehranlagen. Pionier und Kommandosoldat gibt es nur noch in Missionen
- [x] 157. Raketenabwehr abgeschwächt: 8 statt 20 Abfangraketen, kleinerer Umkreis, trifft seltener, höchstens drei je Seite
- [x] 158. Atombombe als Superwaffe der Waffenzentrale statt als Fähigkeit
- [x] 159. Kurze Aufklärung am Ziel von Fähigkeiten, Raketen und Superwaffen, unter schweren Raketen auch entlang der Strecke
- [x] 160. Rangtafel des Generals: Fähigkeiten als Zeilen, Ränge als Spalten
- [x] 161. Landungsboote: jedes mit eigenem Liegeplatz am Strand, gerades Einlaufen, Aussteigen für alle gewählten zugleich
- [x] 162. Eigene Steuerung für Schiffe: schaut Sekunden voraus, hält im Verband die Bahn, kreist nicht mehr um das Ziel
- [x] 163. Großer Flugzeugträger mit acht Jets: schräge Stellplätze, paarweiser Katapultstart, Landung auf dem Schrägdeck mit Fangseil. Jets bleiben am Kartenrand nicht mehr hängen
- [x] 164. Größere Kriegsschiffe und neuer Hafen mit Trockendock, Hammerkran, Leitturm und Containerlager
- [x] 165. Fahrzeuge fahren in Gruppen ruhiger: Kolonne statt gegenseitigem Ausweichen, jeder behält am Ziel seinen Platz in der Gruppe
- [x] 166. Kombinierte Abwehranlagen: Bollwerk, Panzerbrecher und Himmelswall, je ein großer Turm mit zwei selbst zielenden Stellungen. Abfangschild und Radarturm Adlerauge mit Feuerleitung
- [x] 167. Klang überarbeiten (siehe 190 und 191)
- [x] 168. Träger startet auch mit brennendem Deck, nur langsamer. Der Brand ist zu sehen und wird gemeldet, die Besatzung flickt in ruhigen Momenten. Große Schiffe halten Abstand zum Strand
- [x] 169. Neuer Name „Warhead Marshals“ und animierter Einstieg beim Laden, Emblem im Hauptmenü, neues App-Symbol
- [ ] 170. Vor der Veröffentlichung: Namen auf Markenrechte prüfen lassen
- [x] 171. Schlachtschiff neu gezeichnet: schlanker Rumpf, zwei Drillingstürme mit hebbaren Rohren, Gittermast. Große Schiffe legen sich im Gefecht breitseits, damit alle Türme feuern. Träger kleiner
- [x] 172. Träger: Bordjets so groß wie die vom Flughafen, Start mit hörbarem Nachbrenner. „Bereich sichern“ gilt, bis man Stopp drückt, auch nach Verlusten. Jeder Klick schickt die Jets, das Schiff fährt nur mit „Schiff fahren“
- [x] 173. Computergegner kommt vor allem am Boden, Fallschirmtruppen sind seltener und kleiner
- [x] 174. Alle Karten neu: 15 statt 28, größer und jede mit eigener Idee. Sechs Landkarten, fünf mit Meer und Brücken, vier fast nur aus Wasser
- [x] 175. Hohe Schrägseilbrücken: oben fahren Panzer, darunter Schiffe. Sehr hohe Masten fahren beim Durchfahren ein
- [x] 176. Städte erobern: Wer die Mitte hält, bekommt jede Minute ein Fahrzeug und Vorräte. Auch der Computer besetzt sie
- [x] 177. Computergegner setzt auf Inselkarten Panzer mit Landungsbooten über, statt nur mit dem Fallschirm zu kommen
- [x] 178. Jets kreisen nicht mehr endlos um Ziele, die dicht neben ihnen liegen, sondern holen aus und greifen an
- [x] 179. Seekarten mit zwei- bis dreimal so viel Wasser, dazu „Zwei Inseln“ und „Vier Inseln“ mit riesigem Ozean
- [x] 180. Seeschlacht in Kolonne: Flotten reihen sich auf und ziehen feuernd aneinander vorbei. Der Computer fährt nach dem Sieg vor die Küste. Neuer Spielstil „Seemacht“
- [x] 181. Sprengboot und Kamikaze-Drohne für GRF, Russland und die Arabische Union, Torpedos deutlich sichtbar
- [x] 182. „Normal“ fairer: Verbündete Gegner greifen anfangs abwechselnd an, später gemeinsam mit Warnung. „Schwer“ bleibt, wie es war
- [x] 183. Neue Spielstile „Nadelstiche“, „Drohnenkrieg“ und „Raketenregen“, neuer Angriffsplan „Doppelschlag“
- [x] 184. Trägerdeck als Warteschlange: hinten anstellen, aufrücken, vorn starten. Ersatz kommt mit dem Aufzug aus dem Hangar oder als Staffel von außen, Bordjets sind stärker
- [x] 185. Feinde in der eigenen Basis bleiben rot markiert, im Bild und auf der Karte. Größere Punkte auf dem Handy, Schutzkreis der Raketenabwehr, stabilere Waffenzentrale, Aufklärungsdrohne markiert Ziele
- [x] 186. Träger länger und breiter: zwölf Jets in zwei geraden Reihen, Nase zum Bug, die Landebahn bleibt frei
- [x] 187. Länder ähnlich stark: jedes gegen denselben Gegner gemessen, fünf Ausreißer angeglichen
- [x] 188. Schiffe fahren wie Schiffe: Ruder mit Schwung, das Heck schert aus, Fahrtverlust in der Kurve, Ausgleiten am Ziel, kein Schlingern mehr
- [x] 189. Träger mit zwei Landebahnen und abgenutztem Deck, die Jets rollen abwechselnd los und heben am Bug ab
- [x] 190. Waffen und Explosionen neu gemischt: harter Knall, Körper auch auf dem Handy, Trümmer, Nachhall. Große Kaliber, Treffer auf Stahl, Druckwelle dämpft den Rest, ferner Donner kommt später
- [x] 191. Funksprüche mit Charakter: eigene Tonlage, Stimmung und Hintergrund je Truppe, Träger und Einzelkämpfer mit eigenen Sprüchen, Hilferufe bei schwerem Schaden. Musik gleich laut, bei Ansagen tritt sie zurück
- [x] 192. Testhilfe: Basis je Karte speichern und von den Bulldozern aufbauen lassen (Pausemenü)
- [x] 194. Bereich sichern: größerer Kreis, Gegner dicht außerhalb werden angegriffen, wer von draußen schießt auch weiter weg, Jets laden in Ruhephasen nach
- [ ] 195. Gemalte Kartenbilder der Soldaten je Land, alle sechs Arten für 12 Länder. USA vorläufig: umgefärbtes Europa-Bild, Commander aus der ersten Übersicht
- [x] 196. Soldaten auf dem Feld nach den Kartenbildern neu: Tarnmuster je Land, Sturmhauben, Zottelanzug, Barette und Schirmmützen, Mäntel, dickes Raketenrohr, großer Rucksack für Sanitäter und Mörsertrupp
- [x] 197. Neue Stufe „Normal“: gleiche Truppenzahl, aber nur eine Front zur selben Zeit und danach eine Pause. Die bisherigen Stufen heißen „Hart“ und „Sehr schwer“
- [x] 198. Einnahmen sichtbar: Der Handel zahlt alle sechs Sekunden aus, der Betrag steigt über dem Gebäude auf, oben steht das Einkommen je Minute, die Info zeigt die Summe
- [x] 199. Gefangene: abgesprungene Piloten und Verletzte festnehmen, Gefängnis, Geld dafür
- [x] 200. Flotte fährt im Ring um den Flugzeugträger, der in der Mitte liegt. Beim Angriff bleibt ein Teil als Schutz. Große Schiffe halten Abstand vom Ufer und bleiben zwischen Inseln nicht mehr hängen
- [x] 201. Befeuerung für Landebahn und Flugdeck: Randlichter, grüne Schwelle, rotes Ende, Gleitwegfeuer, blaue Rollwege, Lauflicht bei Starts und Landungen
- [x] 204. Gebäude stürzen in Stücken ein, Türme werden weggesprengt
- [x] 205. Große Schiffe brechen auseinander: Bug und Heck richten sich auf, Rettungsinseln treiben davon
- [x] 202. Neue Animationen: Panzer verlieren Ketten und Besatzung, Soldaten werfen sich hin und bergen Verletzte
- [x] 203. Neue Animation: sichtbares Ein- und Aussteigen, Heckrampe am Truppentransporter
- [x] 206. Neue Animationen: arbeitende Fabrik und Flughafen, Deckmannschaft, Raketenluken, Nachladen und Hülsen
- [x] 207. Schiffe lenken: kein Kreiseln mehr, eigene Schiffe weichen einander nicht in Schlangenlinien aus, schnellere Ruder, Flotte mit Träger fährt wie eine ohne
- [x] 208. Landungsboote: Ruderfehler behoben, holen Soldaten und Panzer auf allen Seekarten ab und setzen sie ab
- [x] 209. Hafen: Schiffe entstehen nur im offenen Meer und räumen den Kai
- [x] 210. Träger gesunken: fliegende Jets verschießen den Rest, stürzen sich auf ein Ziel oder fliegen davon
- [x] 211. Träger als eigene Gruppe, zwei Träger als gemeinsamer Verband, mehr Geld aus Basar und besetzten Häusern
- [x] 212. Knopf „Geleit rufen“: alle Kampfschiffe kommen zum Träger
- [x] 213. Sandbox zum Testen: alles kostenlos und sofort, auch für den Gegner. Vor der Veröffentlichung mit 193 entscheiden, ob sie bleibt (`TEST_TOOLS.sandbox`)
- [x] 214. Zoom bis Abstand 260 statt 105
- [x] 215. Raketenabwehr gegen alle Raketen, Trefferquoten und Vorrat nach echten Vorbildern, beliebig viele Abfangschilde
- [x] 216. Bomber fliegen doppelt so hoch wie Jäger, Bomben fallen sichtbar und lassen sich abschießen, Abwehr in Schichten, Notabwurf, Fliegeralarm mit Suchscheinwerfern
- [x] 217. Flugabwehr fair: ein Treffer kostet etwa ein Drittel Leben, Volltreffer bei Bombern 25 %, Gleitbomben, Störsender, Begleitjäger, Radarraketen
- [x] 218. Computer benutzt Radarraketen: Jäger blenden die Flugabwehr vor seinen Bombern, außer auf Leicht
- [x] 219. Jets fliegen mit Abstand, legen sich weich in Kurven und kehren auf Reiseflughöhe heim
- [x] 220. Eigene Schiffsformationen: Linie, Kolonne im Kielwasser und Ring um das größte Schiff, statt der Regeln für Panzer
- [x] 221. Alle Jets neu lackiert: feine Blechstöße, glatter Lack, Cockpit mit Pilot, der türkische Bomber bekommt eine Kanzel
- [x] 222. Jets bewegen Ruder, Kanzel, Bombenschacht und Fahrwerk, Nachbrenner, Einschusslöcher, Flügelbruch, Gleitbomben mit Flügeln, Bremsschirm, Pilot steigt aus
- [x] 223. Schiffe: Bugwelle, Gischt über dem Vordeck, Matrosen auf allen Kriegsschiffen mit Alarm und Löschtrupp, Flaggen und Signallampe im Verband
- [x] 224. Boden: Kommandant in der Turmluke, Jubel nach dem Fall großer Ziele, Nachladetrupp an der Raketenabwehr, Gabelstapler, Fahnen schlagen bei Explosionen
- [x] 225. Schiffe verteidigen sich gegenseitig, auch in der Fahrt und ohne Formation
- [x] 226. Bomben fallen länger und sind größer, mit Schweif. Neue Stufe „Erfahren“ zwischen Normal und Hart
- [x] 227. Piloten mit dem Transporthubschrauber retten, auch aus dem Wasser. Sie geben danach einem Flugzeug einen Rang
- [x] 228. Computer greift ab Normal mit ganzen Armeen an: Anmarsch in Formation, Halt, Beschuss, geschlossener Vorstoß, gedeckter Rückzug
- [x] 229. Computer baut Flugzeugträger und läuft mit Geleit aus
- [x] 230. Meldung bei feindlichen Armeen mit Knopf, der die Kamera hinfährt
- [x] 231. Modus „Feldschlacht“ in drei Größen, auf Inselkarten mit Flotten, mit einmaliger Verstärkung
- [x] 232. Doppelter Rechtsklick sichert den Bereich, Hubschrauber sichern ein größeres Gebiet
- [x] 233. Dauerproduktion mit Umschalt und Klick
- [x] 234. Flugabwehr bleibt im Verband hinter den kämpfenden Panzern
- [x] 235. Soldaten fallen durch Gewehre und MG, kaum durch Kanonen. Kampfpanzer haben ein Turm-MG
- [x] 236. Bomben fallen 3 Sekunden und folgen fahrenden Zielen nicht. Jede Rakete am Jäger ist sichtbar
- [x] 237. Neue Leiste unten mit großem Bild der Auswahl und Warteschlange
- [x] 238. Nachtlicht: weiche Scheinwerfer ohne weiße Balken, Truppen und Häuser leuchten nicht mehr übereinander, weniger Lichtflächen
- [x] 239. Leiste in drei Aussehen wählbar: Glas, Stahl, Nachtblau
- [x] 240. Minikarte neu gezeichnet: schärfer, mit Zeichen für Truppenarten, Städte und Hauptquartiere
- [x] 241. Mauern höher und kugelfest, Soldaten stehen darauf und schießen
- [x] 242. Mehr Bauplatz und echte, gut sichtbare Berge
- [x] 243. Gegen Raketen: aufgelockerte Formation, Warnkreise mit Ausweichen, Abfangpanzer, Gegenfeuer
- [x] 244. Karten im Baumenü: ganzes Bild und Text getrennt, kein dunkler Kasten mehr über dem Fahrzeug
- [x] 245. Soldaten auf der Mauer: eigenes Leben, Zinnen halten Kugeln halb ab, Feuer wandert zum nächsten besetzten Stück
- [x] 246. Bomber: Teppich über Gruppen mit einmaligem Vorhalten, mehrere Bomber teilen sich die Ziele auf
- [x] 247. Sandbox: Seite wechseln und den Gegner voll steuern, Gruppen auch über den Ziffernblock
- [x] 248. Startmenü für Gefecht und Mehrspieler neu geordnet
- [x] 249. Schützengräben und Sandsäcke, Nebelgranaten für Panzer, Wiederholung am Ende
- [x] 250. Hänger behoben: gestrichelte Kreise hinter der Kamera bremsten das Spiel auf 2 Bilder je Sekunde
- [x] 251. Startmenü passt auf einen Bildschirm, groß „Land gegen Land“, Platz für eigene Generalsbilder
- [x] 252. Mauern werden sichtbar weggesprengt, Sanitäter holen Verwundete, Transporthubschrauber sichtbar im Einsatz
- [x] 253. Patrouille: Rundgang um eine Stelle oder Weg mit Punkten
- [x] 254. Häuserkampf, Leben in der Basis, Druckwelle bei großen Explosionen, Szene bei Sieg und Niederlage
- [x] 256. Sandbox startet nie mehr als Feldschlacht ohne Baumenü, große Flaggen stehen ruhig
- [x] 257. Handy hat eigene Aufteilung: Startmenü ohne Scrollen, hochkant und quer, alle Befehle im Spiel sichtbar
- [x] 258. Hagelfänger deutlich schwächer, Startseite auf dem Handy mit ganzer Flagge und größerem General, scharfes USA-Bild
- [x] 259. Flughafen, Transportflugplatz und Handelsgebäude: jedes Land mit eigener Bauform
- [x] 261. Gefängnis, Waffenzentrale und Abwehranlagen: jedes Land mit eigener Bauform
- [x] 260. Transporter und Spähwagen: jedes Land mit eigener Form
- [x] 262. Sammler, Bulldozer und Panzer: jedes Land mit eigener Form
- [x] 263. Flughäfen stehen eben auf einem Betonfundament, Ladebildschirm füllt das Handy
- [x] 265. Schiffe nehmen am ganzen Rumpf Schaden, Antippen und Markierung passen zur Schiffsform
- [x] 266. Siegesparade mit schweren Panzern, Soldaten, Jets und jubelnden Bewohnern
- [x] 272. Strommangel sofort sichtbar: Anzeige oben blinkt rot, jede betroffene Anlage zeigt „Kein Strom“
- [x] 268. Mehrspieler: Der Server gibt den Takt vor, schlechtes Netz bremst nur noch das eigene Gerät, man kommt jederzeit zurück
- [x] 269. Räume: Wer weg ist, blockiert keinen Platz mehr
- [x] 270. Laden übersteht Abbrüche, mit Knopf „Nochmal versuchen“
- [x] 271. Schlussszene endet nur über den Knopf, lange Auswahllisten lassen sich auf dem Handy scrollen
- [ ] 267. Realistische Bilder für Panzer und Flugzeuge in den Knöpfen (Prompts und Vorlagen sind beim Projektinhaber)
- [x] 264. Fernrakete, Fernabwehr und Hagelfänger: jedes Land mit eigener Form
- [x] 255. Eigene Bilder für alle 39 Generäle, auf der Startseite, beim Laden und in der Auswahl
- [ ] 193. Vor der Veröffentlichung: Testhilfen in `src/data/testTools.ts` ausschalten
- [ ] 42. Gesamtprüfung wie bei Punkt 32, dazu Leistungsmessung auf dem Testgerät (Gerät ab 30.12. wieder da)

## Fraktionen (Meilenstein 5)
Eine Fraktion ist ein reines Datenpaket: Farben, Baustil, Einheiten, Boni und Generäle. Neue Fraktionen kommen dazu, ohne den Code zu ändern.
Jede Fraktion hat ihren eigenen Baustil und baut auch anders, so wie es in den Ländern wirklich üblich ist: zum Beispiel Fertigteile mit Autokran, Beton mit Turmkran und Gerüst oder von Hand mit Holz und Blech. Der Ablauf steckt schon in einer Datentabelle (`src/data/construction.ts`), jede Fraktion bekommt eine eigene.
Alle Fraktionen sind spielbar und können in jeder Kombination gegeneinander antreten.

Stilrichtung: [`docs/fraktionen-vorschau.png`](docs/fraktionen-vorschau.png)

| Zum Start | Stil | Spezialeinheit |
|---|---|---|
| USA | kantig, sandfarben mit Blau, viel Technik | Kampfdrohne |
| China | massiv, grüne Dächer mit Rot und Gold | Feuerwalze (Flammenpanzer) |
| Global Resistance Front, kurz GRF (eigene, erfundene Miliz, früher „Schattenfront“) | rostig und selbst gebaut, mit Violett | bewaffneter Pickup |

| Zweite Runde | Stil | Kraftwerk | Spezialeinheit |
|---|---|---|---|
| Türkei | heller Kalkstein, Bleikuppeln, Bögen | Erdwärme | Langstreckendrohne |
| Russland | Klinker, grüne Blechdächer, Uhrturm mit goldenen Hauben | Gas | Glutwerfer (24 Raketen) |
| Europa | Ziegeldächer, Glas und Stahl | Windräder, drehen sich | Lichtlanze (Laser), dazu Laserturm |
| Arabische Union | Lehmputz, Zinnen, Windtürme, goldene Kuppel | Solarturm mit Spiegeln | Wüstenjäger (Buggy) |
| Indien | roter Sandstein, Pavillons, weiße Kuppeln | Solarpark | Donnerkeil (Überschallraketen) |
| Pakistan | weiße Kuppeln mit Grün | Staudamm | Bergpanzer |
| Japan | dunkle, geschwungene Ziegeldächer | Fusionsring | Railgun-Panzer, dazu Railgun-Turm |
| Afrikanische Union | Lehmbau mit Balkenköpfen | Solar und Speicher | Kampfgespann (Beiwagen) |
| Südamerika | Kolonialbau, rote Ziegel, Glockengiebel | Biogas | Jaguar (Radpanzer) |

Die Gebäude entstehen aus einem gemeinsamen Baukasten (`tools/models/kit.ts`), Farben und Fahrzeugmischung stehen in `tools/models/nations.ts`.

Keine echten Logos, Abzeichen, Hersteller- oder Modellnamen. Nationalflaggen der spielbaren Länder sind erlaubt und werden im Code gezeichnet (`src/render/flagArt.ts`).

## Woher Modelle und Animationen kommen
- Seit Meilenstein 2: eigene Modelle und Bewegungen, per Skript erzeugt (`tools/models/`, Befehl `npm run models`). Sie sind frei von fremden Rechten und passen zum Stil der Fraktionen.
- Arena seit Meilenstein 3: Fotoscans von Poly Haven (CC0), aufbereitet mit `npm run arena` (`tools/arena/`)
- Mixamo wäre für Soldaten möglich, aber die Rohdateien dürfen nicht in ein öffentliches Repository.
- Fahrzeuge und Gebäude: ebenfalls eigene Modelle, Texturen und Schatten in den Ecken werden beim Erzeugen eingerechnet
- Ketten, Türme, Rückstoß, Räder und Rotoren: per Code, das sieht oft besser aus als feste Animationen
Nur Assets mit Lizenz für kommerzielle Nutzung verwenden, weil das Spiel verkauft werden soll. Lizenz vor jeder Nutzung prüfen und in `ASSETS.md` eintragen.
