#!/usr/bin/env python3
"""Gera os ícones do PWA (Pulso d6) a partir de desenho vetorial em PIL.

O desenho é feito em 2048 px e reduzido com LANCZOS, o que deixa as bordas
limpas nos tamanhos pequenos usados pela tela inicial.

Dependência: Pillow (veja scripts/requirements.txt).
Uso: python3 scripts/make-icons.py  (grava os PNGs em public/)
O public/icon.svg é escrito à mão e não é gerado por este script.
"""
from PIL import Image, ImageDraw, ImageFilter
import os

S = 2048
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public')

DARK_A = (42, 29, 71)
DARK_B = (18, 15, 28)
ACCENT_A = (250, 211, 106)
ACCENT_B = (214, 150, 16)
INK = (26, 19, 38)
VIOLET = (192, 132, 252)


def gradient(size, top, bottom):
    img = Image.new('RGB', (size, size), top)
    d = ImageDraw.Draw(img)
    for y in range(size):
        t = y / (size - 1)
        c = tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
        d.line([(0, y), (size, y)], fill=c)
    return img


def glow(img, center, radius, color, alpha=90):
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    x, y = center
    steps = 26
    for i in range(steps, 0, -1):
        r = radius * i / steps
        a = int(alpha * (1 - i / steps) ** 1.6)
        d.ellipse([x - r, y - r, x + r, y + r], fill=color + (a,))
    layer = layer.filter(ImageFilter.GaussianBlur(radius * 0.06))
    return Image.alpha_composite(img.convert('RGBA'), layer)


def rounded(size, radius, fill):
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(img).rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=fill)
    return img


def icon(scale=1.0, bleed=True):
    """scale < 1 encolhe a arte para caber na zona segura de ícones maskable."""
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    if bleed:
        bg = gradient(S, DARK_A, DARK_B).convert('RGBA')
        img.paste(bg, (0, 0))
    else:
        img = rounded(S, int(S * 0.22), DARK_A)

    img = glow(img, (S * 0.5, S * 0.46), S * 0.46, VIOLET, 70)
    img = glow(img, (S * 0.5, S * 0.5), S * 0.40, ACCENT_A, 34)

    # dado
    die = int(S * 0.66 * scale)
    r = int(die * 0.25)
    face = Image.new('RGBA', (die, die), (0, 0, 0, 0))
    fd = ImageDraw.Draw(face)
    # sombra/borda interna
    fd.rounded_rectangle([0, 0, die - 1, die - 1], radius=r, fill=INK)
    inner = int(die * 0.032)
    small = die - 2 * inner
    grad = gradient(small, ACCENT_A, ACCENT_B)
    mask = Image.new('L', (small, small), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, small - 1, small - 1], radius=r - inner, fill=255)
    face.paste(grad, (inner, inner), mask)

    # pips (5) em diagonal + cantos
    pd = ImageDraw.Draw(face)
    pip = int(die * 0.118)
    off = int(die * 0.27)
    c = die // 2
    for (px, py) in [(c - off, c - off), (c + off, c - off), (c, c), (c - off, c + off), (c + off, c + off)]:
        pd.ellipse([px - pip, py - pip, px + pip, py + pip], fill=INK)

    die_rot = face.rotate(-9, resample=Image.BICUBIC, expand=True)
    img.alpha_composite(die_rot, (int(S / 2 - die_rot.width / 2), int(S / 2 - die_rot.height / 2)))
    return img


def save(img, name, size):
    img.resize((size, size), Image.LANCZOS).save(os.path.join(OUT, name), optimize=True)
    print('ok', name, size)


base = icon(1.0)
save(base, 'icon-512.png', 512)
save(base, 'icon-192.png', 192)
save(base, 'apple-touch-icon.png', 180)

# maskable: arte a 72% para sobrar zona segura
mask = Image.new('RGBA', (S, S), DARK_B + (255,))
art = icon(0.72)
mask.alpha_composite(art, (0, 0))
save(mask, 'maskable-512.png', 512)
save(mask, 'maskable-192.png', 192)

# favicon pequeno, com a arte mais cheia
save(icon(1.0), 'favicon-32.png', 32)
save(icon(1.0), 'favicon-64.png', 64)
