"""Schneidet die gelieferten Bilder der Soldaten in Kartenbilder. Je Land eine Datei `<land>.png` mit 3 x 2 Feldern.
Aufruf: python3 tools/karten/soldaten.py <Ordner> [land:sand …]   `sand` färbt die Uniform auf Sandtarn um."""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parents[2] / "src/assets/soldaten"
OUT.mkdir(parents=True, exist_ok=True)
SAND = {a.split(":")[0] for a in sys.argv[2:] if a.endswith(":sand")}
WIDTH, HEIGHT = 360, 300
# Mitte des Ausschnitts, Oberkante und Höhe auf dem Blatt
CUTS = {
    "schuetze": (255, 0, 345),
    "rakete": (735, 0, 345),
    "scharfschuetze": (1275, 4, 385),
    "moerser": (268, 520, 400),
    "sanitaeter": (775, 514, 415),
    "offizier": (1290, 512, 345),
}
# Abzeichen an Mütze und Barett werden zu einem schlichten Punkt, einige ähneln echten: Mitte und Radien
BADGES = {
    "china": [(1309, 540, 13, 15), (1336, 672, 8, 10), (1254, 671, 8, 10)], "russland": [(1311, 552, 17, 12), (1358, 715, 20, 6)],
    "japan": [(1294, 536, 13, 12)], "indien": [(1308, 545, 11, 11)], "pakistan": [(1309, 541, 11, 13)], "usa": [(1323, 541, 7, 13)],
    "europa": [(1303, 543, 8, 11)], "tuerkei": [(281, 36, 9, 13), (1319, 541, 8, 13)], "grf": [(1313, 540, 9, 10)], "syndikat": [(1318, 541, 8, 11)],
}


def to_sand(im: Image.Image) -> Image.Image:
    """Grüner und brauner Stoff wird sandfarben, Hintergrund, Metall und das blaue Barett bleiben."""
    a = np.asarray(im).astype(np.float32) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    cloth = np.clip((np.maximum(r, g) - b - 0.035) / 0.07, 0, 1)[..., None]
    light = (r * 0.35 + g * 0.5 + b * 0.15)[..., None]
    tint = np.clip(light * 1.42 + 0.035, 0, 1) * np.array([1.17, 1.0, 0.74], np.float32)
    return Image.fromarray(((a * (1 - cloth * 0.78) + tint * cloth * 0.78).clip(0, 1) * 255).astype(np.uint8))


for path in sorted(Path(sys.argv[1]).glob("*.png")):
    land = path.stem
    sheet = Image.open(path).convert("RGB")
    for x, y, rx, ry in BADGES.get(land, []):
        mask = Image.new("L", sheet.size, 0)
        ImageDraw.Draw(mask).ellipse((x - rx, y - ry, x + rx, y + ry), fill=255)
        sheet = Image.composite(sheet.filter(ImageFilter.GaussianBlur(5)), sheet, mask.filter(ImageFilter.GaussianBlur(1.5)))
    if land in SAND:
        sheet = to_sand(sheet)
    for kind, (x, top, tall) in CUTS.items():
        # Der Commander der USA trägt Schirmmütze, das umgefärbte Blatt zeigt ein Barett: Hier bleibt das frühere Bild
        if land in SAND and kind == "offizier":
            continue
        wide = tall * WIDTH / HEIGHT
        left = min(max(0, round(x - wide / 2)), sheet.width - round(wide))
        picture = sheet.crop((left, top, left + round(wide), top + tall)).resize((WIDTH, HEIGHT), Image.LANCZOS)
        # Schatten aufhellen, sonst verschwinden dunkle Uniformen auf der kleinen Karte
        a = np.asarray(picture).astype(np.float32) / 255
        a = a ** (0.76 if land in ("syndikat", "grf") else 0.86)
        picture = Image.fromarray((a.clip(0, 1) * 255).astype(np.uint8)).filter(ImageFilter.UnsharpMask(radius=1.2, percent=60, threshold=2))
        picture.save(OUT / f"{land}-{kind}.webp", quality=82, method=6)
files = list(OUT.glob("*.webp"))
print(sum(f.stat().st_size for f in files) // 1024, "kB,", len(files), "Bilder")
