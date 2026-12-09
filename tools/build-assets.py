#!/usr/bin/env python3
"""Pipeline de assets do Fifi Rally — gera tudo em game/assets a partir dos originais.

Uso:  python tools/build-assets.py [--src CAMINHO_DA_PASTA_FRR]

Os originais (pastas img/ e music/) NUNCA são alterados: só lidos.
Por padrão a pasta de origem é a pasta-mãe do repositório (FRR/), ou a variável FRR_SRC.
Requer: Python 3.10+, Pillow, numpy, scipy; ffmpeg no PATH (opcional, para as músicas).
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

GAME = Path(__file__).resolve().parents[1]
OUT = GAME / "assets"
MANIFEST = {"images": {}, "music": {}, "car": {}, "generated_by": "tools/build-assets.py"}


# ----------------------------------------------------------------- utilidades
def rgba(path):
    return Image.open(path).convert("RGBA")


def save_png(im, rel, meta=None):
    dst = OUT / rel
    dst.parent.mkdir(parents=True, exist_ok=True)
    im.save(dst, optimize=True)
    MANIFEST["images"][rel] = {"w": im.width, "h": im.height, "bytes": dst.stat().st_size, **(meta or {})}
    return im


def save_jpg(im, rel, q=86):
    dst = OUT / rel
    dst.parent.mkdir(parents=True, exist_ok=True)
    im.convert("RGB").save(dst, quality=q, optimize=True, progressive=True)
    MANIFEST["images"][rel] = {"w": im.width, "h": im.height, "bytes": dst.stat().st_size}


def resize(im, w=None, h=None, scale=None):
    if scale:
        w, h = round(im.width * scale), round(im.height * scale)
    elif w and not h:
        h = round(im.height * w / im.width)
    elif h and not w:
        w = round(im.width * h / im.height)
    # redimensiona em alfa pré-multiplicado para não criar franja escura
    a = np.asarray(im.convert("RGBA")).astype(np.float32) / 255
    a[..., :3] *= a[..., 3:4]
    chans = [Image.fromarray(a[..., i]).resize((w, h), Image.LANCZOS) for i in range(4)]
    b = np.stack([np.asarray(c) for c in chans], -1).clip(0, 1)
    alpha = b[..., 3:4]
    b[..., :3] = np.where(alpha > 1e-4, b[..., :3] / np.maximum(alpha, 1e-4), 0)
    return Image.fromarray((b.clip(0, 1) * 255 + 0.5).astype(np.uint8), "RGBA")


def crop_alpha(im, pad=0, thr=8):
    a = np.asarray(im)[..., 3]
    ys, xs = np.where(a > thr)
    if len(xs) == 0:
        return im
    return im.crop((max(xs.min() - pad, 0), max(ys.min() - pad, 0),
                    min(xs.max() + 1 + pad, im.width), min(ys.max() + 1 + pad, im.height)))


def keep_main(im, min_frac=0.02, thr=40):
    """Remove pedaços soltos pequenos (ex.: lascas do quadro vizinho)."""
    arr = np.asarray(im).copy()
    m = arr[..., 3] > thr
    lab, n = ndimage.label(ndimage.binary_dilation(m, iterations=3))
    if n <= 1:
        return im
    sizes = ndimage.sum(m, lab, range(1, n + 1))
    keep = {i + 1 for i, s in enumerate(sizes) if s >= sizes.max() * min_frac}
    arr[~np.isin(lab, list(keep))] = 0
    return Image.fromarray(arr, "RGBA")


# --------------------------------------------------------- remoção de fundo
def key_blue(im):
    """Chroma key do azul #0000FF com descontaminação de cor nas bordas."""
    a = np.asarray(im.convert("RGBA")).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    dom = b - np.maximum(r, g)
    strong = (dom > 150) & (b > 170)
    bgc = np.median(a[strong][:, :3], axis=0) if strong.any() else np.array([0, 10, 245], np.float32)
    dist = np.sqrt(((a[..., :3] - bgc) ** 2).sum(-1))
    bg = strong | (dist < 60)
    near = ndimage.binary_dilation(bg, iterations=3) & ~bg
    # franja: alfa proporcional à "azulice" e desmistura da cor de fundo
    t = np.clip((dom - 30) / 130.0, 0, 1)
    alpha = np.ones_like(r)
    alpha[bg] = 0
    alpha[near] = 1 - t[near]
    out = a.copy()
    al = np.maximum(alpha, 1e-3)[..., None]
    unmixed = (a[..., :3] - (1 - alpha)[..., None] * bgc) / al
    out[..., :3] = np.where(near[..., None], unmixed, a[..., :3])
    # azul residual em pixels de borda: limita o canal B ao maior entre R e G (+ folga)
    edge = near & (dom > 25)
    out[..., 2] = np.where(edge, np.minimum(out[..., 2], np.maximum(out[..., 0], out[..., 1]) + 25), out[..., 2])
    out[..., 3] = alpha * 255
    out[alpha < 0.08] = 0
    return Image.fromarray(out.clip(0, 255).astype(np.uint8), "RGBA")


def key_corners(im, tol=38):
    """Remove fundo claro/da cor dos cantos ligado à borda (preserva brancos internos)."""
    a = np.asarray(im.convert("RGBA")).astype(np.float32)
    h, w = a.shape[:2]
    corners = np.array([a[0, 0, :3], a[0, w - 1, :3], a[h - 1, 0, :3], a[h - 1, w - 1, :3]])
    bgc = np.median(corners, 0)
    dist = np.sqrt(((a[..., :3] - bgc) ** 2).sum(-1))
    cand = dist < tol
    lab, _ = ndimage.label(cand)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(border))
    near = ndimage.binary_dilation(bg, iterations=2) & ~bg
    out = a.copy()
    out[bg, 3] = 0
    # franja clara: alfa pela distância ao fundo
    t = np.clip((dist - tol) / 80.0, 0, 1)
    alpha = np.where(near, np.maximum(t, 0.0), 1.0)
    alpha[bg] = 0
    al = np.maximum(alpha, 1e-3)[..., None]
    out[..., :3] = np.where(near[..., None], (a[..., :3] - (1 - alpha)[..., None] * bgc) / al, a[..., :3])
    out[..., 3] = alpha * a[..., 3]
    out[out[..., 3] < 20] = 0
    return Image.fromarray(out.clip(0, 255).astype(np.uint8), "RGBA")


def seamless(im, band=24):
    """Garante emenda horizontal: compara bordas e, se precisar, faz transição suave."""
    a = np.asarray(im).astype(np.float32)
    diff = np.abs(a[:, :4] - a[:, -4:]).mean()
    if diff < 6:
        return im, round(float(diff), 2), False
    out = a.copy()
    w = a.shape[1]
    # as últimas `band` colunas se fundem com o espelho das primeiras: na borda direita
    # a coluna fica igual à coluna 0, então a repetição emenda sem degrau
    for i in range(band):
        k = ((i + 1) / band) ** 1.5
        out[:, w - band + i] = a[:, w - band + i] * (1 - k) + a[:, band - 1 - i] * k
    return Image.fromarray(out.clip(0, 255).astype(np.uint8), im.mode), round(float(diff), 2), True


# ----------------------------------------------------------------- etapas
def build_backgrounds(src):
    mapas = src / "img" / "Mapas"
    info = {}
    for reg, regname in (("goias", "Goiás"), ("jalapao", "Jalapão")):
        for layer, fname, key in (("ceu", f"Céu{regname}.png", False),
                                  ("serra", f"Serra{regname}.png", True),
                                  ("vegetacao", f"Vegetação{regname}.png", True)):
            im = rgba(mapas / fname)
            if key:
                im = key_blue(im)
            im = resize(im, 1440, 480)
            im, diff, fixed = seamless(im)
            save_png(im, f"img/bg/{layer}-{reg}.png", {"seam_diff": diff, "seam_fixed": fixed})
            info[f"{layer}-{reg}"] = (diff, fixed)
    return info


OBJ_NAMES = {
    "goias": ["eucalipto", "ipe-amarelo", "arvore-retorcida", "cupinzeiro", "mourao-cerca", "placa-curva"],
    "jalapao": ["buriti", "capim-dourado", "duna", "pedra-arenito", "mourao-madeira", "placa-curva"],
}


def build_objects(src):
    mapas = src / "img" / "Mapas"
    for reg, regname in (("goias", "Goiás"), ("jalapao", "Jalapão")):
        for i, nm in enumerate(OBJ_NAMES[reg], 1):
            im = key_blue(rgba(mapas / f"Objeto{regname}{i:02d}.png"))
            im = keep_main(im, 0.01)
            im = crop_alpha(im)
            im = resize(im, scale=0.3)
            im = crop_alpha(im)
            save_png(im, f"img/obj/{reg}-{nm}.png", {"anchor": [im.width // 2, im.height]})


def mask_nondust(arr):
    r, g, b, al = [arr[..., i].astype(int) for i in range(4)]
    dust = (r > 150) & (g > 90) & (b < 120) & (r - b > 70)
    return (al > 60) & ~dust


def build_car(src):
    sheet = rgba(src / "img" / "sprite" / "CR7 — sprite sheet.png")
    A = np.asarray(sheet)
    m = A[..., 3] > 40
    # centros das etiquetas numeradas (faixa y 266-304) definem as colunas dos 15 quadros
    lab_band = m[262:310]
    cols = []
    xs = np.where(lab_band.any(0))[0]
    s = p = xs[0]
    for x in xs[1:]:
        if x - p > 8:
            cols.append((s + p) / 2); s = x
        p = x
    cols.append((s + p) / 2)
    assert len(cols) == 15, cols
    # Os 15 carros se encostam na folha. Separação: erode a máscara até virar 15 "sementes"
    # (uma por carro, a mais próxima de cada coluna) e entrega cada pixel à semente mais próxima.
    y0, y1 = 80, 258
    band = A[y0:y1]
    opaque = band[..., 3] > 40
    for it in range(1, 30):
        er = ndimage.binary_erosion(opaque, iterations=it)
        lab, n = ndimage.label(er)
        if n == 0:
            break
        sizes = ndimage.sum(er, lab, range(1, n + 1))
        big = [k + 1 for k, sz in enumerate(sizes) if sz > 400]
        cents = [ndimage.center_of_mass(er, lab, k)[1] for k in big]
        owners = {min(range(15), key=lambda j: abs(cols[j] - cx)) for cx in cents}
        if len(big) >= 15 and len(owners) == 15:
            break
    seeds = np.zeros_like(lab)
    for k in big:
        cx = ndimage.center_of_mass(er, lab, k)[1]
        j = min(range(15), key=lambda j: abs(cols[j] - cx))
        seeds[lab == k] = j + 1
    _, (iy, ix) = ndimage.distance_transform_edt(seeds == 0, return_indices=True)
    owner = seeds[iy, ix]
    frames = []
    for i, c in enumerate(cols):
        arr = band.copy()
        arr[owner != i + 1] = 0
        cell = Image.fromarray(arr, "RGBA")
        cell = keep_main(cell, 0.25)
        frames.append((f"turn{i - 7:+d}".replace("+0", "0"), crop_alpha(cell)))
    # especiais (linha de baixo): cortar acima das etiquetas (que começam em ~y626)
    specials = {}
    for name, (x0, x1) in (("salto", (150, 540)), ("drift-esq", (560, 1040)),
                           ("drift-dir", (1040, 1560)), ("danificado", (1570, 2040))):
        cell = sheet.crop((x0, 330, x1, 624))
        specials[name] = keep_main(cell, 0.004)
    # escala dos especiais para casar com o tamanho dos quadros de cima (pela largura do corpo)
    def body_w(im):
        nd = mask_nondust(np.asarray(im))
        lab, n = ndimage.label(ndimage.binary_dilation(nd, iterations=2))
        if n == 0:
            return im.width
        sizes = ndimage.sum(nd, lab, range(1, n + 1))
        sl = ndimage.find_objects(lab)[int(np.argmax(sizes))]
        return sl[1].stop - sl[1].start
    top_w = np.median([body_w(f) for n, f in frames if n in ("turn0", "turn-1", "turn+1")])
    sp_w = body_w(specials["drift-esq"]) * 0.5 + body_w(specials["salto"]) * 0.5
    # os especiais foram desenhados com câmera mais baixa; 1,35 aproxima a altura visual do carro
    k = top_w / sp_w * 1.35
    print(f"   carro: corpo dos quadros={top_w:.0f}px, especiais={sp_w:.0f}px, escala={k:.3f}")
    for nm in specials:
        specials[nm] = resize(specials[nm], scale=k)
    allf = frames + list(specials.items())
    # âncora: centro horizontal do corpo (sem poeira) e base das rodas
    ext = []
    for nm, im in allf:
        arr = np.asarray(im)
        nd = mask_nondust(arr)
        lab, n = ndimage.label(ndimage.binary_dilation(nd, iterations=2))
        sizes = ndimage.sum(nd, lab, range(1, n + 1))
        sl = ndimage.find_objects(lab)[int(np.argmax(sizes))]
        cx = (sl[1].start + sl[1].stop) / 2
        bottom = sl[0].stop
        al = arr[..., 3] > 8
        ys, xs = np.where(al)
        ext.append((nm, im, cx, bottom, xs.min(), xs.max() + 1, ys.min(), ys.max() + 1))
    L = max(cx - x0 for _, _, cx, _, x0, _, _, _ in ext)
    R = max(x1 - cx for _, _, cx, _, _, x1, _, _ in ext)
    T = max(bt - y0 for _, _, _, bt, _, _, y0, _ in ext)
    B = max(y1 - bt for _, _, _, bt, _, _, _, y1 in ext)
    half = int(np.ceil(max(L, R))) + 2
    W, H = half * 2, int(np.ceil(T + B)) + 2
    ay = int(np.ceil(T)) + 1
    for nm, im, cx, bt, *_ in ext:
        canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        canvas.alpha_composite(im, (int(round(half - cx)), int(round(ay - bt))))
        save_png(canvas, f"img/car/cr7-{nm}.png")
    MANIFEST["car"] = {"w": W, "h": H, "anchor": [half, ay], "body_w": float(top_w),
                       "frames": [nm for nm, *_ in ext]}


def build_hud(src):
    hud = rgba(src / "img" / "HUD" / "Elementos de HUD.png")
    a = np.asarray(hud)[..., 3] > 200
    lab, n = ndimage.label(a)
    boxes = []
    for sl in ndimage.find_objects(lab):
        x, y, w, h = sl[1].start, sl[0].start, sl[1].stop - sl[1].start, sl[0].stop - sl[0].start
        if w * h > 1500:
            boxes.append((x, y, w, h))
    curve = sorted([b for b in boxes if 700 < b[1] < 760 and b[3] > 90], key=lambda b: b[0])
    alerts = sorted([b for b in boxes if 840 < b[1] < 870 and 140 < b[2] < 180], key=lambda b: b[0])
    assert len(curve) == 12 and len(alerts) == 5, (len(curve), len(alerts))
    names = [f"esq{i}" for i in range(1, 7)] + [f"dir{i}" for i in range(1, 7)]
    for (x, y, w, h), nm in zip(curve, names):
        im = hud.crop((x - 2, y - 2, x + w + 2, y + h + 2))
        save_png(resize(im, h=88), f"img/hud/nota-{nm}.png")
    for (x, y, w, h), nm in zip(alerts, ["crista", "salto", "vado", "pedras", "cuidado"]):
        im = hud.crop((x - 2, y - 2, x + w + 2, y + h + 2))
        save_png(resize(im, h=88), f"img/hud/alerta-{nm}.png")


def build_portraits(src):
    sh = rgba(src / "img" / "sprite" / "lelinho — retratos para o HUD.png")
    names = ["neutro", "sorrindo", "cerrado", "assustado", "rindo", "gritando", "suando", "piscadela"]
    rows = [(19, 425), (451, 857)]
    cols = [[26, 466, 905, 1343], [22, 464, 906, 1343]]
    k = 0
    for r, (y0, y1) in enumerate(rows):
        for x0 in cols[r]:
            im = crop_alpha(sh.crop((x0 - 4, y0 - 4, x0 + 420, y1 + 4)))
            save_png(resize(im, 128, 128), f"img/hud/lelinho-{names[k]}.png")
            k += 1


def build_lelinho(src):
    sh = key_corners(rgba(src / "img" / "sprite" / "lelinho — folha de personagem.png"))
    # A pose grande da esquerda tem cenário pintado atrás (poeira, carro): não serve como recorte.
    # Expressões de corpo inteiro (linha de baixo, y 555-912, acima das etiquetas), em colunas fixas
    centers = [468, 668, 842, 1014, 1206, 1401]
    names = ["feliz", "turbo", "focado", "assustado", "piscada", "comemorando"]
    for i, (c, nm) in enumerate(zip(centers, names)):
        x0 = (centers[i - 1] + c) // 2 if i else c - 100
        x1 = (c + centers[i + 1]) // 2 if i < 5 else c + 110
        im = keep_main(sh.crop((x0, 550, x1, 914)), 0.15)
        save_png(resize(crop_alpha(im), h=180), f"img/lelinho/lelinho-{nm}.png")


def build_art(src):
    img = src / "img"
    save_jpg(rgba(img / "Capa" / "Tela de título.png").resize((1280, 720), Image.LANCZOS), "img/art/titulo.jpg")
    save_jpg(rgba(img / "Artes" / "CR7 — arte de destaque.png").resize((1280, 720), Image.LANCZOS), "img/art/cr7-destaque.jpg")
    save_jpg(rgba(img / "Artes" / "Parque de assistência.png").resize((1280, 720), Image.LANCZOS), "img/art/parque.jpg")
    save_jpg(rgba(img / "Artes" / "Pódio.png").resize((1280, 720), Image.LANCZOS), "img/art/podio.jpg")
    logo = crop_alpha(rgba(img / "Capa" / "logo do jogo.png"))
    save_png(resize(logo, 760), "img/art/logo.png")
    # ícones do app (PWA)
    for size in (192, 512):
        ic = Image.new("RGBA", (size, size), (0x84, 0x39, 0x7E, 255))
        d = ImageDraw.Draw(ic)
        d.ellipse((-size * .3, size * .55, size * 1.3, size * 1.6), fill=(0xC4, 0x5A, 0x2A, 255))
        lg = resize(logo, int(size * 0.92))
        ic.alpha_composite(lg, ((size - lg.width) // 2, (size - lg.height) // 2))
        dst = OUT / "icons" / f"icon-{size}.png"
        dst.parent.mkdir(parents=True, exist_ok=True)
        ic.save(dst, optimize=True)
        MANIFEST["images"][f"icons/icon-{size}.png"] = {"w": size, "h": size, "bytes": dst.stat().st_size}


def build_music(src):
    names = {"Intro.mp3": "intro.mp3", "BoxFifi.mp3": "boxfifi.mp3", "Goias.mp3": "goias.mp3", "Jalapão.mp3": "jalapao.mp3"}
    ff = shutil.which("ffmpeg")
    for s, d in names.items():
        sp = src / "music" / s
        dp = OUT / "music" / d
        dp.parent.mkdir(parents=True, exist_ok=True)
        if ff:
            # 128 kbps estéreo: qualidade boa para jogo e mantém o pacote < 20 MB
            subprocess.run([ff, "-y", "-v", "error", "-i", str(sp), "-vn", "-map_metadata", "-1",
                            "-b:a", "128k", "-ar", "44100", str(dp)], check=True)
        else:
            shutil.copyfile(sp, dp)
        MANIFEST["music"][d] = {"bytes": dp.stat().st_size, "from": s, "reencoded": bool(ff)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default=os.environ.get("FRR_SRC", str(GAME.parent)))
    ap.add_argument("--skip-music", action="store_true")
    args = ap.parse_args()
    src = Path(args.src)
    if not (src / "img").is_dir():
        sys.exit(f"Pasta de originais não encontrada em {src} (esperado img/ e music/). Use --src.")
    for d in ("img", "icons"):
        shutil.rmtree(OUT / d, ignore_errors=True)
    steps = [build_backgrounds, build_objects, build_car, build_hud, build_portraits, build_lelinho, build_art]
    if not args.skip_music:
        steps.append(build_music)
    elif (OUT / "music").is_dir():
        for p in (OUT / "music").glob("*.mp3"):
            MANIFEST["music"][p.name] = {"bytes": p.stat().st_size}
    for st in steps:
        print("->", st.__name__)
        st(src)
    total = sum(v["bytes"] for v in MANIFEST["images"].values()) + sum(v["bytes"] for v in MANIFEST["music"].values())
    MANIFEST["total_bytes"] = total
    (OUT / "manifest.json").write_text(json.dumps(MANIFEST, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"OK: {len(MANIFEST['images'])} imagens, {len(MANIFEST['music'])} músicas, total {total / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
