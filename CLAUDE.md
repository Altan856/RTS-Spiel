# Projektregeln

3D-Echtzeitstrategiespiel im Browser: TypeScript, Three.js und Vite. Läuft auf Laptop und Handy, ohne Installation.
Ich habe keinen PC, auf dem ich etwas installieren kann. Alles muss über Claude Code im Browser, GitHub und eine Test-Webadresse gehen.
Spielgefühl wie C&C Generals, Zero Hour und Shockwave. Animationsqualität in Richtung Generals Evolution.
Der Plan steht in BAUPLAN.md. Der spielbare Browser-Prototyp liegt in `prototyp/`.

## Arbeitsweise
- Antworte immer auf Deutsch, kurz und ehrlich. Sag klar, wenn etwas nicht funktioniert oder keine gute Idee ist.
- Arbeite immer nur an einem Meilenstein. Fang den nächsten erst an, wenn ich den aktuellen gespielt und freigegeben habe.
- Baue und starte das Spiel nach jeder Änderung selbst in einem Headless-Browser, sieh dir Screenshots an und behebe alle Fehler, bevor du „fertig“ sagst.
- Sag mir am Ende jedes Schritts, was ich im Spiel ausprobieren soll.
- Mach nach jedem funktionierenden Schritt einen Git-Commit, damit die Test-Webadresse den neuen Stand zeigt.
- Erhöhe vor jedem Hochladen `GAME_VERSION` in `src/data/game.ts` um 1 und schreib mir im Chat, welche Nummer ich im Spiel sehen muss.
- Verlange nie von mir, etwas lokal zu installieren oder im Terminal auszuführen.
- Prüfe die installierte Three.js-Version und halte dich an deren Dokumentation, statt Befehle zu raten.

## Technik
- Alle Werte (Kosten, Leben, Schaden, Reichweite, Bauzeit) liegen in Dateien unter `src/data/`, nie fest im Code.
- Simulation und Darstellung trennen: Die Spiellogik läuft in festen Schritten und kennt keine Modelle oder Animationen.
- Einheiten bekommen nur Befehle (bewegen, angreifen, bauen). Mensch und KI nutzen dieselben Befehle. Das hält Multiplayer für später offen.
- Bewegung für viele Einheiten: ein Flussfeld pro Ziel, geteilt von der ganzen Gruppe, plus Abstand halten. So macht es der Prototyp.
- Ziel: 150 Einheiten flüssig auf einem Büro-Laptop ohne eigene Grafikkarte. Gleiche Objekte mit InstancedMesh zeichnen, Animationen vieler Soldaten auf der Grafikkarte berechnen.
- Grafikstufen Niedrig, Mittel, Hoch mit automatischer Wahl. Der Prototyp senkt die Auflösung schon selbst.
- Modelle als komprimierte GLB-Dateien. Der erste Start lädt höchstens 25 MB.
- Bedienung mit Maus und Tastatur und mit Touch, wie im Prototyp.
- Der Spielname steht an genau einer Stelle: `src/data/game.ts`. Überall sonst wird er von dort geholt, nie ausgeschrieben.

## Veröffentlichung (später)
- Das Spiel soll als App für Android und iOS und als PC-Version auf Steam erscheinen, alles aus diesem einen Code. Kein eigener Code-Zweig je Plattform.
- Deshalb schon jetzt nichts einbauen, was nur auf einer Webseite funktioniert: Schriften, Modelle und Sounds liegen im Projekt und werden nicht von fremden Servern geladen.
- In-Game-Käufe kommen ganz zuletzt und nur ohne Pay-to-win: Nichts Kaufbares darf einen Vorteil im Spiel geben.
- Nichts davon bauen, bevor der Bauplan dort angekommen ist.

## Rechte
- Keine Namen, Logos, Modelle, Sounds oder Texte von EA oder aus Mods übernehmen.
- Fremde Assets nur mit Lizenz, die kommerzielle Nutzung in einem verkauften Spiel erlaubt. Im Zweifel nicht verwenden. Quelle und Lizenz jedes Mal in `ASSETS.md` eintragen.

## Testgerät und Leistungsziel
- Testgerät: Laptop mit Ryzen 5 Pro 7535U, eingebauter Radeon 660M und 16 GB RAM.
- Ziel: 150 Einheiten bei 60 Bildern pro Sekunde in Full HD auf Stufe Mittel, nie unter 30.
- Der Headless-Browser hier hat keine Grafikkarte. Bildraten von dort sagen nichts über das Testgerät aus. Gemessen wird auf dem Gerät mit dem eingebauten Leistungstest (Startbildschirm, „Grafik und Leistung“).
