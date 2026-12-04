#!/usr/bin/env python3
"""Builds every app icon from tools/icon/source.png (the square artwork with its gold rounded border).

  python3 tools/icon/make.py          (needs Pillow and NumPy)

Three cuts of the artwork:
  * framed: the whole picture, gold border included, transparent outside the border
    (PWA "any" icons, favicons, Android launcher icons for Android 7 and older)
  * art:    the picture inside the gold border, full bleed, with the border's rounded
    corners painted over (Apple touch icon, which iOS rounds itself)
  * canvas: the art centred on a bigger square whose margin is a soft continuation of
    the picture, for icons the phone masks itself (PWA maskable, Android adaptive icon).
    Launchers show only the middle of an adaptive icon (72 of 108 dp) and may move it.
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
SRC = os.path.join(HERE, 'source.png')

# Geometry of source.png (1254 px): the gold border's outer edge, its corner radius,
# and the square just inside the border where the picture itself starts.
OUTER, OUTER_R = 7, 300
INNER, INNER_R = 44, 262

src = Image.open(SRC).convert('RGB')
N = src.size[0]
assert src.size == (N, N) == (1254, 1254), 'make.py measures the border of a 1254 px source; adjust OUTER/INNER'


def rounded_mask(size, inset, radius, scale=4):
    """Antialiased rounded-square mask."""
    big = Image.new('L', (size * scale, size * scale), 0)
    ImageDraw.Draw(big).rounded_rectangle(
        [inset * scale, inset * scale, (size - inset) * scale - 1, (size - inset) * scale - 1],
        radius * scale, fill=255)
    return big.resize((size, size), Image.LANCZOS)


def fill_outside(img, mask, blur):
    """Replace pixels where mask is 0 by a blurred continuation of the pixels where it is 255
    (normalised convolution), so masked-out corners and margins blend into the picture."""
    a = np.asarray(img, np.float32)
    m = np.asarray(mask, np.float32)[..., None] / 255.0
    def box(x, r, axis):
        # running mean over 2r+1 pixels along one axis, zero outside the image
        p = [(0, 0)] * x.ndim
        p[axis] = (r + 1, r)
        c = np.cumsum(np.pad(x, p), axis=axis, dtype=np.float64)
        n = x.shape[axis]
        hi = np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), axis=axis)
        lo = np.take(c, np.arange(0, n), axis=axis)
        return ((hi - lo) / (2 * r + 1)).astype(np.float32)
    def g(x):
        r = max(1, int(blur * 0.58))   # three box passes ~ a Gaussian of sigma = blur
        for _ in range(3):
            x = box(box(x, r, 0), r, 1)
        return x
    num, den = g(a * m), g(m)
    filled = num / np.maximum(den, 1e-4)
    # where even the blur saw nothing, fall back to the darkest sky colour
    filled = np.where(den > 1e-3, filled, np.array([4, 4, 30], np.float32))
    out = a * m + filled * (1 - m)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def save(img, rel, size):
    path = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    out = img.resize((size, size), Image.LANCZOS)
    if size <= 64:
        out = out.filter(ImageFilter.UnsharpMask(radius=0.6, percent=60, threshold=0))
    out.save(path, optimize=True)
    return out


# framed: whole picture, transparent outside the gold border
framed = src.copy()
framed.putalpha(rounded_mask(N, OUTER, OUTER_R))
framed = framed.crop((OUTER, OUTER, N - OUTER, N - OUTER))

# art: inside the gold border, corners (where the border curves in) painted over
art = src.crop((INNER, INNER, N - INNER, N - INNER))
A = art.size[0]
art = fill_outside(art, rounded_mask(A, 8, INNER_R + 40), blur=40)


def canvas(visible):
    """Art centred on a square where it takes `visible` of the width; the margin continues the picture."""
    C = round(A / visible)
    C += C % 2
    off = (C - A) // 2
    big = Image.new('RGB', (C, C), (4, 4, 30))
    big.paste(art, (off, off))
    m = Image.new('L', (C, C), 0)
    m.paste(255, (off + 2, off + 2, off + A - 2, off + A - 2))
    return fill_outside(big, m, blur=max(30, off // 3))


# PWA
save(framed, 'icons/icon-192.png', 192)
save(framed, 'icons/icon-512.png', 512)
save(art, 'icons/apple-touch-icon.png', 180)
# The title reaches ~50% of the art's width from the centre at its ends, so every cut that a
# phone may mask with a circle is zoomed out until the whole title fits inside that circle.
maskable = canvas(0.76)                                # Chrome's maskable circle is the middle 80%
save(maskable, 'icons/maskable-512.png', 512)
save(maskable, 'icons/maskable-192.png', 192)
f32 = save(framed, 'icons/favicon-32.png', 32)
framed.resize((256, 256), Image.LANCZOS).save(os.path.join(ROOT, 'favicon.ico'), sizes=[(16, 16), (32, 32), (48, 48)])

# Android: adaptive icon (Android 8+) = this background + an empty foreground; legacy square and round icons
adaptive = canvas(0.63)   # the launcher shows the middle 72/108 = 0.667
clear = Image.new('RGBA', (8, 8), (0, 0, 0, 0))
for dens, s in [('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)]:
    d = f'tools/android/res/mipmap-{dens}'
    a = s * 108 // 48
    save(adaptive, f'{d}/ic_launcher_background.png', a)
    clear.resize((a, a)).save(os.path.join(ROOT, d, 'ic_launcher_foreground.png'), optimize=True)
    save(framed, f'{d}/ic_launcher.png', s)
    rnd = canvas(0.95)
    K = rnd.size[0]
    circ = Image.new('L', (K * 4, K * 4), 0)
    ImageDraw.Draw(circ).ellipse([0, 0, K * 4 - 1, K * 4 - 1], fill=255)
    rnd.putalpha(circ.resize((K, K), Image.LANCZOS))
    save(rnd, f'{d}/ic_launcher_round.png', s)

print('icons written')
