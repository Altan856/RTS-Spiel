"""Schneidet die gelieferte Übersicht aller Soldaten in einzelne Kartenbilder. Aufruf: python3 tools/karten/soldaten.py <Übersicht.png>"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter
from scipy import ndimage

OUT = Path(__file__).resolve().parents[2] / "src/assets/soldaten"
OUT.mkdir(parents=True, exist_ok=True)
sheet = Image.open(sys.argv[1]).convert("RGB")
pixels = np.asarray(sheet).astype(np.float32)
KINDS = ["rakete", "scharfschuetze", "schuetze", "offizier", "moerser"]
# Je Reihe: Beginn unter der Rahmenlinie und Boden. Je Land: linke und rechte Kante jeder Figur
ROWS = [(52, 216), (310, 465), (561, 713), (806, 955)]
FIGURES = {
    "usa": (0, [(21, 104), (126, 229), (236, 322), (342, 409), (419, 534)]),
    "china": (0, [(563, 643), (651, 750), (751, 827), (837, 902), (908, 1021)]),
    "russland": (0, [(1063, 1146), (1163, 1261), (1264, 1347), (1360, 1417), (1421, 1520)]),
    "europa": (1, [(21, 102), (122, 226), (236, 322), (343, 407), (421, 535)]),
    "arabien": (1, [(570, 643), (664, 754), (763, 836), (852, 908), (935, 1025)]),
    "indien": (1, [(1061, 1140), (1168, 1260), (1266, 1342), (1352, 1409), (1417, 1518)]),
    "pakistan": (2, [(22, 102), (128, 227), (240, 324), (342, 408), (427, 535)]),
    "japan": (2, [(567, 643), (662, 753), (760, 826), (845, 907), (929, 1028)]),
    "afrika": (2, [(1062, 1139), (1165, 1258), (1267, 1348), (1358, 1409), (1417, 1517)]),
    "suedamerika": (3, [(15, 84), (99, 181), (183, 242), (255, 306), (314, 405)]),
    "syndikat": (3, [(433, 495), (501, 575), (575, 634), (638, 688), (694, 781)]),
    "grf": (3, [(803, 868), (878, 959), (960, 1021), (1036, 1092), (1100, 1193)]),
    "tuerkei": (3, [(1219, 1279), (1282, 1346), (1350, 1405), (1409, 1448), (1453, 1520)]),
}
WIDTH, HEIGHT = 360, 300


def top_of(x0: int, x1: int, y0: int, y1: int) -> int:
    """Oberste Zeile mit deutlicher Zeichnung: Helm, Mütze oder Rohr."""
    part = pixels[y0:y1, x0:x1].mean(2)
    busy = (np.abs(np.diff(part, axis=0)) > 9).sum(1) + (np.abs(np.diff(part, axis=1)) > 9)[1:].sum(1)
    return y0 + int(np.argmax(busy > 4))


def backdrop(x0: int, x1: int, y0: int, y1: int) -> np.ndarray:
    """Blauer Hintergrund einer Tafel, eine Farbe je Zeile: nur Punkte, die deutlich blau und ruhig sind."""
    part = pixels[y0:y1, x0:x1]
    blue = (part[:, :, 2] > part[:, :, 0] + 14) & (part[:, :, 2] > part[:, :, 1] + 5)
    calm = np.abs(np.diff(part.mean(2), axis=1, append=part[:, -1:].mean(2))) < 4
    colors = np.stack([np.median(row[ok], 0) if (ok := blue[k] & calm[k]).sum() > 6 else np.full(3, np.nan) for k, row in enumerate(part)])
    for c in range(3):
        known = ~np.isnan(colors[:, c])
        colors[:, c] = np.interp(np.arange(len(colors)), np.where(known)[0], colors[known, c])
        colors[:, c] = np.convolve(np.pad(colors[:, c], 3, "edge"), np.ones(7) / 7, "valid")
    return colors


for land, (row, figures) in FIGURES.items():
    y0, y1 = ROWS[row]
    behind = backdrop(figures[0][0], figures[-1][1], y0, y1)
    for kind, (x0, x1) in zip(KINDS, figures):
        # Darf über die Rahmenlinie hinausreichen, dort läuft der Hintergrund weiter
        top = top_of(x0, x1, y0, y1) - 9
        size = y1 - top
        # Kopf bis Hüfte, der Mörser braucht Rohr und Schützen
        tall = size * (0.9 if kind == "moerser" else 0.66)
        wide = tall * WIDTH / HEIGHT
        if x1 - x0 > wide - 4:
            wide = x1 - x0 + 4
            tall = wide * HEIGHT / WIDTH
        middle = (x0 + x1) / 2
        left, right = round(middle - wide / 2), round(middle + wide / 2)
        bottom = min(y1, round(top + tall))
        # Nur die zusammenhängende Figur bleibt stehen, alles andere wird Hintergrund: Nachbarn, Linien und Flaggen verschwinden
        ys, xs = np.arange(top, bottom), np.arange(left, right)
        ground = np.repeat(behind[np.clip(ys - y0, 0, y1 - y0 - 1)][:, None], right - left, 1)
        source = pixels[np.clip(ys, y0, y1 - 1)][:, np.clip(xs, 0, pixels.shape[1] - 1)]
        solid = np.abs(source - ground).max(2) > 20
        solid[:, (xs < x0 - 1) | (xs > x1 + 1)] = False
        solid[ys <= y0] = False
        parts, count = ndimage.label(solid, np.ones((3, 3)))
        sizes = ndimage.sum(solid, parts, range(1, count + 1))
        figure = ndimage.binary_fill_holes(ndimage.binary_dilation(parts == 1 + int(np.argmax(sizes)), iterations=2))
        figure[ys < y0] = False
        soft = np.clip(ndimage.gaussian_filter(figure.astype(np.float32), 0.8), 0, 1)[:, :, None]
        cut = ground + (source - ground) * soft
        picture = Image.fromarray(cut.clip(0, 255).astype(np.uint8)).resize((WIDTH, HEIGHT), Image.LANCZOS)
        picture = picture.filter(ImageFilter.UnsharpMask(radius=2.4, percent=85, threshold=2))
        picture = ImageEnhance.Brightness(picture).enhance(1.14)
        picture.save(OUT / f"{land}-{kind}.webp", quality=80, method=6)
print(sum(f.stat().st_size for f in OUT.glob("*.webp")) // 1024, "kB,", len(list(OUT.glob("*.webp"))), "Bilder")
