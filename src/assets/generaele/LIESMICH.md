# Bilder der Generäle

Dateiname: `<land>-<fach>.webp`, zum Beispiel `tuerkei-panzer.webp`.

- Länder wie in `src/assets/soldaten/`
- Fach: `panzer`, `luft` oder `artillerie`
- Hochformat oder quadratisch, Kopf und Oberkörper, höchstens 640 × 640 Bildpunkte

Der Hintergrund muss durchsichtig sein, sonst verdeckt er die Flagge. `tools/karten/freistellen.py` erledigt das bei gleichmäßigem Hintergrund.

Liegt ein Bild hier, zeigt das Spiel es von selbst im Startmenü und beim Laden. Fehlt es, steht dort `<land>-offizier.webp`.
