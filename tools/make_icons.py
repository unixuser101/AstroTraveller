import math, random, sys
from PIL import Image, ImageDraw, ImageFilter
out = sys.argv[1]
def icon(size, maskable):
    S = size * 4
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    pad = 0 if maskable else int(S * 0.04)
    if maskable: d.rectangle([0, 0, S, S], fill=(4, 6, 16, 255))
    else: d.ellipse([pad, pad, S - pad, S - pad], fill=(4, 6, 16, 255))
    # Milky Way band
    band = Image.new('L', (S, S), 0); bd = ImageDraw.Draw(band)
    for i in range(-3, 4):
        w = int(S * 0.11) - abs(i) * int(S * 0.02)
        bd.line([(0, S * 0.85 + i * S * 0.015), (S, S * 0.15 + i * S * 0.015)], fill=60 + 25 * (3 - abs(i)), width=w)
    band = band.filter(ImageFilter.GaussianBlur(S * 0.04))
    glow = Image.new('RGBA', (S, S), (190, 205, 255, 255)); glow.putalpha(band)
    img = Image.alpha_composite(img, glow)
    d = ImageDraw.Draw(img)
    rnd = random.Random(7)
    for _ in range(70):
        x, y = rnd.uniform(0.15, 0.85) * S, rnd.uniform(0.15, 0.85) * S
        r = rnd.choice([1, 1, 1.5, 2]) * S / 256
        d.ellipse([x - r, y - r, x + r, y + r], fill=(230, 235, 255, 255))
    # Moon crescent and a planet
    cx, cy, R = S * 0.66, S * 0.34, S * 0.12
    d.ellipse([cx - R, cy - R, cx + R, cy + R], fill=(242, 238, 220, 255))
    d.ellipse([cx - R * 0.55, cy - R * 1.05, cx + R * 1.45, cy + R * 0.95], fill=(4, 6, 16, 255))
    px, py, pr = S * 0.33, S * 0.66, S * 0.035
    d.ellipse([px - pr, py - pr, px + pr, py + pr], fill=(255, 216, 138, 255))
    if not maskable:
        mask = Image.new('L', (S, S), 0); ImageDraw.Draw(mask).ellipse([pad, pad, S - pad, S - pad], fill=255)
        img.putalpha(Image.composite(img.getchannel('A'), Image.new('L', (S, S), 0), mask))
    return img.resize((size, size), Image.LANCZOS)
icon(192, False).save(f'{out}/icon-192.png'); icon(512, False).save(f'{out}/icon-512.png'); icon(512, True).save(f'{out}/maskable-512.png')
