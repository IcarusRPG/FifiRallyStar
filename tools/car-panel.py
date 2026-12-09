"""Monta um painel com as capturas do carro: python tools/car-panel.py ROTULO [ROTULO2]
Com dois rótulos, faz antes (linha de cima) x depois (linha de baixo) por aparelho."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw

D = Path(__file__).resolve().parents[1] / "test-shots"
CASES = ["reta", "curva-leve-esq", "curva-leve-dir", "curva-forte-esq", "curva-forte-dir", "salto"]
labels = sys.argv[1:] or ["atual"]
for dev in ("pc", "cel844"):
    rows = []
    for lb in labels:
        ims = [Image.open(D / f"carro-{lb}-{dev}-{c}.png").convert("RGB") for c in CASES]
        h = 200
        ims = [im.resize((round(im.width * h / im.height), h), Image.NEAREST) for im in ims]
        row = Image.new("RGB", (sum(i.width for i in ims) + 5 * 6, h + 18), (20, 8, 24))
        x = 0
        for c, im in zip(CASES, ims):
            row.paste(im, (x, 18))
            ImageDraw.Draw(row).text((x + 4, 3), f"{lb} · {c}", fill=(255, 220, 120))
            x += im.width + 6
        rows.append(row)
    P = Image.new("RGB", (max(r.width for r in rows), sum(r.height for r in rows) + 8 * (len(rows) - 1)), (0, 0, 0))
    y = 0
    for r in rows:
        P.paste(r, (0, y)); y += r.height + 8
    out = D / f"painel-carro-{'-x-'.join(labels)}-{dev}.png"
    P.save(out)
    print(out)
