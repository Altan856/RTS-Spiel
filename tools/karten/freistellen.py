"""Stellt Porträts mit gleichmäßigem Hintergrund frei. Aufruf: python3 tools/karten/freistellen.py <ausgabeordner> <bild>[=<name>] ... (braucht opencv-python-headless und Pillow)

Der Hintergrund wird als weicher Farbverlauf aus den Rändern geschätzt. Was davon abweicht, ist die Figur. GrabCut zieht die Kante nach, am Saum wird der Farbstich entfernt.
"""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image


def cut(path: str) -> Image.Image:
    source = Image.open(path).convert("RGB")
    source.thumbnail((860, 860), Image.LANCZOS)
    rgb = np.array(source)
    h, w = rgb.shape[:2]
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = xx / w - 0.5, yy / h - 0.5
    terms = np.stack([np.ones_like(x), x, y, x * x, y * y, x * y, x * x * y, y * y * x, x**3, y**3, x**4, y**4], -1)
    # Erst die Ränder, dann alles, was dazu passt
    known = (yy < h * 0.03) | (xx < w * 0.1) | (xx > w * 0.9)
    for limit in (14, 9, 7, 6):
        fit, *_ = np.linalg.lstsq(terms[known], lab[known], rcond=None)
        off = np.linalg.norm((lab - terms @ fit) * (0.7, 1, 1), axis=-1)
        known = off < limit
    off = cv2.GaussianBlur(off, (0, 0), 1.2)
    mask = np.full((h, w), cv2.GC_PR_BGD, np.uint8)
    mask[off > 9] = cv2.GC_PR_FGD
    sure = cv2.erode((off > 16).astype(np.uint8), np.ones((9, 9), np.uint8))
    mask[sure > 0] = cv2.GC_FGD
    mask[(off < 4) & (cv2.dilate((off > 12).astype(np.uint8), np.ones((15, 15), np.uint8)) == 0)] = cv2.GC_BGD
    cv2.grabCut(cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR), mask, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
    solid = np.isin(mask, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.uint8)
    # Nur das größte Stück, Löcher im Inneren füllen
    _, label, stats, _ = cv2.connectedComponentsWithStats(solid)
    solid = (label == 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])).astype(np.uint8)
    solid = cv2.morphologyEx(solid, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
    _, holes, stats, _ = cv2.connectedComponentsWithStats(1 - solid)
    for i in range(1, len(stats)):
        left, top, width, height, area = stats[i]
        if area < 900 and left > 0 and top > 0 and left + width < w and top + height < h:
            solid[holes == i] = 1
    # Durchblicke in der Armbeuge: gleiche Farbe wie der Hintergrund und deutlich blau
    r, g, b = (rgb[..., i].astype(np.int16) for i in range(3))
    gap = ((off < 16) & (b - np.maximum(r, g) > 30)).astype(np.uint8)
    solid[cv2.dilate(cv2.morphologyEx(gap, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)), np.ones((5, 5), np.uint8)) > 0] = 0
    inner = cv2.erode(solid, np.ones((3, 3), np.uint8), iterations=2)
    alpha = np.clip((cv2.GaussianBlur(solid.astype(np.float32), (0, 0), 1.7) - 0.45) / 0.5, 0, 1)
    # Saum: Farbe von weiter innen übernehmen, sonst bleibt ein blauer Rand
    weight = cv2.GaussianBlur(inner.astype(np.float32), (0, 0), 3)[..., None]
    spread = cv2.GaussianBlur(rgb.astype(np.float32) * inner[..., None], (0, 0), 3) / np.maximum(weight, 1e-3)
    color = np.where(inner[..., None] > 0, rgb, np.where(weight > 0.01, spread, rgb))
    out = np.dstack([np.clip(color, 0, 255), alpha * 255]).astype(np.uint8)
    ys, xs = np.where(alpha > 0.5)
    return Image.fromarray(out).crop((max(0, xs.min() - 4), max(0, ys.min() - 4), min(w, xs.max() + 5), h))


if __name__ == "__main__":
    target = Path(sys.argv[1])
    for entry in sys.argv[2:]:
        # `bild.jpg=tuerkei-panzer` gibt dem Ergebnis einen neuen Namen
        name, _, title = entry.partition("=")
        picture = cut(name)
        picture.thumbnail((640, 640), Image.LANCZOS)
        picture.save(target / f"{title or Path(name).stem}.webp", quality=84, method=6)
        print(title or Path(name).stem, picture.size)
