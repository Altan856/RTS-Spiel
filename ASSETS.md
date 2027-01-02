# Fremde Inhalte und Lizenzen

Nur Inhalte, die in einem verkauften Spiel verwendet werden dürfen.

| Inhalt | Wo | Quelle | Lizenz |
|---|---|---|---|
| Schrift „Saira Semi Condensed“ | Paket `@fontsource/saira-semi-condensed` | https://github.com/Omnibus-Type/Saira | SIL Open Font License 1.1 (kommerzielle Nutzung erlaubt, Lizenztext muss mitgeliefert werden) |
| Three.js | Paket `three` | https://threejs.org | MIT (kommerzielle Nutzung erlaubt, Lizenztext muss mitgeliefert werden) |
| meshoptimizer | Paket `meshoptimizer` | https://github.com/zeux/meshoptimizer | MIT (kommerzielle Nutzung erlaubt, Lizenztext muss mitgeliefert werden) |
| Straßenbelag `asphalt_01` und Gehweg `concrete_pavement_02` | `src/assets/arena/boden-asphalt*`, `boden-gehweg*` | https://polyhaven.com | CC0 1.0 |
| Bodentexturen `sandy_gravel_02`, `dry_ground_rocks`, `cliff_side`, `aerial_grass_rock` | `src/assets/arena/boden-*` | https://polyhaven.com | CC0 1.0 (kommerzielle Nutzung erlaubt, keine Namensnennung nötig) |
| Felsen `namaqualand_boulder_02`, `_03`, `_04`, `_06`, auch als Kupfererz umgefärbt | `src/assets/arena/felsen*` | https://polyhaven.com | CC0 1.0 |
| Pflanzen `quiver_tree_01`, `quiver_tree_02`, `jacaranda_tree`, `searsia_lucida`, `searsia_burchellii`, `wild_rooibos_bush`, als Bilder gerendert | `src/assets/arena/pflanzen*` | https://polyhaven.com | CC0 1.0 |
| Klänge aus der USC Optical Sound Effects Library und der Sammlung Sunset Editorial (Waffen, Explosionen, Motoren, Flugzeuge, Alarm), geschnitten und bearbeitet mit `tools/sounds/build.ts`. Knall, Körper, Höhen, Trümmer und Nachhall darüber sind selbst erzeugt (`tools/sounds/mix.ts`) | `src/assets/ton/` | https://archive.org/details/SSE_Library_GUNS und weitere, genaue Liste in `tools/sounds/clips.ts` | CC0 1.0 |
| Musik von Kevin MacLeod, Titel in `src/data/music.ts`, gekürzt und in der Lautstärke angepasst | `src/assets/musik/` | https://incompetech.com | CC BY 4.0 (kommerzielle Nutzung erlaubt, Namensnennung Pflicht: steht unter Optionen, Ton) |
| Kampfmusik „Battle Theme A“, „Dramatic Boss Encounter“, „Epic Endgame Cinematic“ (cynicmusic), „Determined Pursuit“ (Emma_MA), „Epic Boss Battle“ (Juhani Junkala), gekürzt und in der Lautstärke angepasst | `src/assets/musik/heldenmut.mp3`, `wucht.mp3`, `letzteschlacht.mp3`, `verfolgung.mp3`, `endgegner.mp3` | https://opengameart.org | CC0 1.0 |
| Sirenen des Warnturms | `src/assets/ton/l-sirene*-0.mp3`, `basisalarm-0.mp3` | selbst erzeugt mit `tools/sounds/siren.ts` | eigenes Werk |
| Titelbild: Emblem, Szene im Einstieg und App-Symbol, zugeschnitten mit `tools/marke/zuschnitt.py` | `src/assets/marke/`, `public/symbol-*.png` | vom Projektinhaber geliefert | Rechte beim Projektinhaber |
| Generäle für die Startseite: 39 eigene Porträts und die Offiziere aus den Kartenbildern, freigestellt mit `tools/karten/freistellen.py` | `src/assets/generaele/` | vom Projektinhaber geliefert | Rechte beim Projektinhaber |
| Kartenbilder der Soldaten je Land, zugeschnitten mit `tools/karten/soldaten.py` | `src/assets/soldaten/` | vom Projektinhaber geliefert | Rechte beim Projektinhaber |
| Jubelnde Menge der Siegesparade | `src/assets/ton/jubel-0.mp3` | selbst erzeugt mit `tools/sounds/crowd.ts` aus der Stimme „Thorsten“ und berechnetem Applaus | Stimme CC0 1.0, sonst eigenes Werk |
| Trommelauftakte je Land | `src/assets/musik/auftakt-*.mp3` | selbst erzeugt mit `tools/sounds/drums.ts` | eigenes Werk |
| Gustav Holst, „Mars“, gespielt von der USAF Heritage of America Band | `src/assets/musik/mars.mp3` | https://archive.org/details/Holst-ThePlanets | gemeinfrei: Werk von 1916, Aufnahme der US-Regierung |
| Materialaufnahmen für die Modelle (Lack, Rost, Stahl, Beton, Stoff, Holz), Liste in `tools/models/scans.ts` | eingerechnet in `src/assets/models/*.webp` | https://polyhaven.com | CC0 1.0 |

Nur zum Erzeugen der Modelle, nicht im Spiel enthalten: glTF Transform, watlas (alle MIT), sharp (Apache 2.0).

Die Lizenztexte liegen in `public/lizenzen.txt` und werden mit dem Spiel ausgeliefert.

Alle anderen Modelle, Animationen, Texturen, Explosionen und Symbole entstehen im Code dieses Projekts. Die GLB- und WebP-Dateien in `src/assets/models/` erzeugt `npm run models` aus `tools/models/`.
`docs/fraktionen-vorschau.png` ist eine Stilvorlage und nicht Teil des Spiels.

## Stimmen
Funksprüche und Ansagen (`src/assets/stimmen/`) sind selbst geschrieben (`src/data/voices.ts`) und mit `tools/sounds/voices.ts` erzeugt. Stimme: „Thorsten“ von Thorsten Müller (https://github.com/thorstenMueller/Thorsten-Voice), CC0 1.0, Modell `de_DE-thorsten_emotional-medium` (https://huggingface.co/rhasspy/piper-voices). Es baut auf dem Modell „rdh“ auf, das ebenfalls CC0 ist. Das Programm Piper wird nur zum Erzeugen benutzt und nicht ausgeliefert.

## Flaggen
Die Flaggen der USA, Chinas, der Türkei, Russlands, Indiens, Pakistans und Japans sind Hoheitszeichen und werden im Code gezeichnet (`src/render/flagArt.ts`), es liegen keine fremden Bilddateien bei. Die Zeichen von Europa, Arabischer Union, Afrikanischer Union, Südamerika, GRF und Syndikat sind frei erfunden und absichtlich nicht die Embleme bestehender Organisationen.

Vor dem Verkauf rechtlich prüfen lassen: Einige Staaten regeln die Verwendung ihrer Flagge in Produkten und Werbung (vor allem China, Indien und die Türkei). Lässt sich eine nicht klären, wird sie in `flagArt.ts` durch ein erfundenes Zeichen ersetzt.
