# RTS-Spiel

3D-Echtzeitstrategie im Browser. Regeln für die Arbeit stehen in `CLAUDE.md`, der Plan in `BAUPLAN.md`.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `src/data/` | Alle Werte: Einheiten, Gebäude, Waffen, Schwierigkeit, Karte, Grafikstufen, Länder, Missionen, Spielname |
| `src/map/` | Gelände, begehbare Zellen, Straßen, Vorräte |
| `src/sim/` | Simulation in festen Schritten (30 pro Sekunde), ohne Grafik. Eingriffe nur über Befehle (`commands.ts`) |
| `src/ai/` | Computergegner |
| `src/render/` | Darstellung mit Three.js |
| `src/render/animated/` | Einheiten in Endqualität: Panzer, Soldat, Kraftwerk mit Kran |
| `src/assets/models/` | Erzeugte Modelle (GLB) und Texturen (WebP) |
| `src/assets/arena/` | Boden, Felsen, Pflanzen und Explosion der Arena |
| `src/audio/` | Klänge, Musik je Land, Dauerklänge der Umgebung, Funkstimmen |
| `src/assets/ton/`, `src/assets/musik/` | Echte Aufnahmen und Musik mit freier Lizenz, siehe `ASSETS.md` |
| `src/input/` | Maus, Touch, Tastatur |
| `src/ui/` | Leiste, Minikarte, Menü, Bildraten-Anzeige |
| `src/app/` | Ablauf, Speichern, Leistungstest |
| `tests/` | Automatische Tests, darunter KI gegen KI |
| `tools/` | Browsertest mit Bildschirmfotos, Modellstudio (`tools/studio.html`) |
| `tools/models/` | Skripte, die Modelle, Skelett und Bewegungen erzeugen. `kit.ts` ist der Baukasten für Gebäude, `nations.ts` beschreibt neun Länder |
| `tools/sounds/` | Holt und schneidet Klänge und Musik |
| `prototyp/` | Ursprünglicher Prototyp zum Vergleich |

## Befehle (für Claude Code)

- `npm run build` prüft die Typen und baut nach `dist/`
- `npm test` startet die automatischen Tests
- `npm run models` erzeugt Modelle und Texturen neu, einzeln mit `npm run models -- bulle fuchs`, schnell zum Prüfen mit `ENTWURF=0.5` davor
- `npm run arena` erzeugt Boden, Felsen, Pflanzen und Explosion neu und lädt dafür die Fotoscans herunter
- `node tools/browser-test.cjs <Ordner>` spielt den Bau im Headless-Browser an und macht Bildschirmfotos

## Veröffentlichung

Cloudflare baut jeden Stand selbst (`wrangler.jsonc`): `main` ist die feste Webadresse, jeder andere Branch bekommt eine eigene Testadresse.
