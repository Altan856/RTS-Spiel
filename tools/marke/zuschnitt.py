"""Zerlegt das gelieferte Titelbild in Emblem, Szene ohne Emblem und App-Symbol. Aufruf: python3 tools/marke/zuschnitt.py <Titelbild.png>"""
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
im = Image.open(sys.argv[1]).convert("RGB")
W, H = im.size
# Umriss des Emblems, von der oberen Spitze im Uhrzeigersinn
RIGHT = [(836, 358), (908, 425), (1491, 431), (1499, 498), (1655, 498), (1580, 624), (1566, 633), (1536, 679), (1528, 682), (1496, 712), (1476, 747), (1412, 751), (1370, 793), (1117, 795), (836, 921)]
LEFT = [(764, 425), (149, 429), (161, 491), (17, 498), (86, 610), (109, 633), (141, 674), (149, 678), (188, 710), (208, 738), (318, 750), (352, 794), (556, 795)]


def mask(grow: int = 0) -> Image.Image:
    m = Image.new("L", (W * 3, H * 3), 0)
    ImageDraw.Draw(m).polygon([(x * 3, y * 3) for x, y in RIGHT + LEFT[::-1]], fill=255)
    m = m.resize((W, H), Image.LANCZOS)
    return m.filter(ImageFilter.MaxFilter(grow * 2 + 1)) if grow else m


emblem = im.convert("RGBA")
emblem.putalpha(mask())
box = (10, 350, 1662, 928)
out = ROOT / "src/assets/marke"
emblem.crop(box).save(out / "emblem.webp", quality=84, alpha_quality=90, method=6)

# Szene: Das Emblem wird mit den Farben der Umgebung zugedeckt, von grob nach fein. Im Spiel liegt es ohnehin davor.
hole = mask(9)
keep = ImageChops.invert(hole)
fill = Image.new("RGB", (W, H), "#1b1410")
for radius in (160, 80, 40, 20, 10):
    part = Image.composite(im, Image.new("RGB", (W, H)), keep).filter(ImageFilter.GaussianBlur(radius))
    weight = keep.filter(ImageFilter.GaussianBlur(radius))
    px, wx, fx = part.load(), weight.load(), fill.load()
    for y in range(340, H):
        for x in range(W):
            w = wx[x, y]
            if w > 10:
                r, g, b = px[x, y]
                fx[x, y] = (min(255, r * 255 // w), min(255, g * 255 // w), min(255, b * 255 // w))
fill = ImageEnhance.Brightness(fill.filter(ImageFilter.GaussianBlur(6))).enhance(0.62)
scene = Image.composite(fill, im, hole.filter(ImageFilter.GaussianBlur(5)))
scene.save(out / "szene.webp", quality=74, method=6)

# App-Symbol: Rakete im Feuerbogen
icon = im.crop((836 - 190, 4, 836 + 190, 384))
for size in (192, 512):
    icon.resize((size, size), Image.LANCZOS).quantize(200, method=Image.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG).save(ROOT / f"public/symbol-{size}.png", optimize=True)
