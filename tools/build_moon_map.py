#!/usr/bin/env python3
"""Draw planets/moon.jpg: a simple map of the Moon (equirectangular, longitude -180..180 left to right,
east-positive, near side centred), made from the known positions of the big dark seas (maria), bright
rayed craters and random small craters. Drawn from scratch so the app needs no outside image.
Run: python3 tools/build_moon_map.py"""
import numpy as np
from PIL import Image

W, H = 1024, 512
rng = np.random.default_rng(7)
lon = (np.arange(W) + 0.5) / W * 360 - 180
lat = 90 - (np.arange(H) + 0.5) / H * 180
LON, LAT = np.meshgrid(np.radians(lon), np.radians(lat))
X, Y, Z = np.cos(LAT) * np.cos(LON), np.cos(LAT) * np.sin(LON), np.sin(LAT)


def ang(la, lo):
    """Great-circle distance (deg) from every pixel to (la, lo)."""
    la, lo = np.radians(la), np.radians(lo)
    d = X * np.cos(la) * np.cos(lo) + Y * np.cos(la) * np.sin(lo) + Z * np.sin(la)
    return np.degrees(np.arccos(np.clip(d, -1, 1)))


def bearing(la, lo):
    la, lo = np.radians(la), np.radians(lo)
    dl = LON - lo
    return np.arctan2(np.sin(dl) * np.cos(LAT), np.cos(la) * np.sin(LAT) - np.sin(la) * np.cos(LAT) * np.cos(dl))


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def noise(octaves=6, start=2, fall=1.6):
    """Smooth random noise made by adding up blurred random grids."""
    out = np.zeros((H, W))
    for o in range(octaves):
        n = 2 ** (o + start)
        g = rng.standard_normal((n // 2 + 1, n + 1))
        im = Image.fromarray(((g - g.min()) / (np.ptp(g) + 1e-9) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)
        out += (np.asarray(im, float) / 255 - 0.5) / (fall ** o)
    return out


# dark seas: (lat, lon, radius deg, depth 0..1)
MARIA = [
    # Oceanus Procellarum
    (32, -55, 13, 0.9), (20, -60, 15, 0.9), (8, -56, 13, 0.85), (-3, -45, 10, 0.85), (12, -43, 11, 0.85),
    (25, -45, 11, 0.85), (40, -47, 9, 0.8), (-10, -42, 7, 0.8), (45, -38, 6, 0.75),
    (33, -16, 15, 1.0), (40, -24, 9, 0.95), (25, -10, 7, 0.9),  # Imbrium
    (28, 17.5, 9.5, 1.0),  # Serenitatis
    (8.5, 31, 10, 1.0), (4, 24, 6, 0.95), (14, 36, 5, 0.9),  # Tranquillitatis
    (17, 59, 7, 1.0),  # Crisium
    (-8, 51, 8, 0.9), (-2, 55, 5, 0.85),  # Fecunditatis
    (-15, 35, 5, 0.9),  # Nectaris
    (-21, -17, 10, 0.85), (-14, -12, 6, 0.8),  # Nubium
    (-10, -23, 5.5, 0.85), (7, -31, 7, 0.85), (2, -22, 5, 0.8),  # Cognitum, Insularum
    (-24, -39, 5, 0.95),  # Humorum
    (13, 4, 4.5, 0.9), (2, 1, 3.5, 0.8), (-3, 70, 0, 0),  # Vaporum, Sinus Medii
    (-1.3, 87, 4, 0.8), (13, 86, 3.5, 0.75), (-38, 90, 6, 0.6), (-19, -93, 4, 0.7), (27, 147, 4, 0.7),
    (-53, -169, 30, 0.12),  # South Pole-Aitken basin, faint
]
# field > 0 inside a sea; ragged edges come from adding noise before the cut
field, depth = np.full((H, W), -1.0), np.zeros((H, W))
def add(la, lo, r, dep):
    f = 1 - ang(la, lo) / r
    take = f > field
    field[take] = f[take]; depth[take] = dep
for la, lo, r, dep in MARIA:
    if r > 0:
        add(la, lo, r, dep)
for lo in np.linspace(-40, 45, 14):  # Mare Frigoris, a long thin strip in the north
    add(56 + 3 * np.sin(np.radians(lo * 2)), lo, 4.5, 0.85)
mare = depth * smooth(-0.05, 0.2, field + 0.6 * noise(5, 4, 1.3))
mare = np.clip(mare * (1 + 0.25 * noise()), 0, 1)

alb = 0.72 - 0.40 * mare + 0.06 * noise()
# small craters: bright rims, slightly darker floors, fewer and fainter in the seas
for _ in range(1800):
    la, lo = np.degrees(np.arcsin(rng.uniform(-1, 1))), rng.uniform(-180, 180)
    r = min(12, 0.6 * rng.pareto(1.6) + 0.6)
    j, i = int((90 - la) / 180 * H), int((lo + 180) / 360 * W)
    if mare[min(H - 1, j), min(W - 1, i)] > 0.5 and rng.random() < 0.7:
        continue
    # work on a patch only, for speed
    pad = int((r * 1.6) / 180 * H) + 2
    j0, j1 = max(0, j - pad), min(H, j + pad)
    padx = min(W // 2, int(pad / max(0.1, np.cos(np.radians(la)))) + 2)
    cols = np.arange(i - padx, i + padx) % W
    sub = np.ix_(np.arange(j0, j1), cols)
    la_r, lo_r = np.radians(la), np.radians(lo)
    d = np.degrees(np.arccos(np.clip(X[sub] * np.cos(la_r) * np.cos(lo_r) + Y[sub] * np.cos(la_r) * np.sin(lo_r) + Z[sub] * np.sin(la_r), -1, 1)))
    k = 0.05 * min(1, 1.0 / r + 0.2) * rng.uniform(0.4, 1)
    alb[sub] += k * (np.exp(-((d - r) / (0.18 * r)) ** 2) - 0.35 * np.exp(-(d / (0.7 * r)) ** 2))
# bright rayed craters: (lat, lon, rays, ray length deg, strength)
for la, lo, n, L, s in [(-43.3, -11.2, 30, 30, 0.14), (9.6, -20.1, 24, 15, 0.12), (8.1, -38.0, 20, 14, 0.12),
                        (23.7, -47.4, 12, 10, 0.12), (-8.9, 61.1, 18, 15, 0.1), (-31.0, 6.4, 10, 8, 0.06)]:
    d, b = ang(la, lo), bearing(la, lo)
    ray = np.zeros((H, W))
    for a in rng.uniform(-np.pi, np.pi, n):
        diff = np.angle(np.exp(1j * (b - a)))
        w = rng.uniform(0.5, 1.4)  # ray width, deg
        ray = np.maximum(ray, np.exp(-(diff * np.maximum(d, 1) / w) ** 2) * rng.uniform(0.4, 1))
    alb += s * ray * np.exp(-d / (L * rng.uniform(0.6, 1))) * (d > 1.2)
    alb += 0.25 * np.exp(-(d / 1.0) ** 2)  # the bright crater itself
for la, lo, r in [(51.6, -9.3, 1.6), (-5.2, -68.6, 2.6)]:  # dark-floored Plato and Grimaldi
    alb -= 0.12 * (1 - smooth(r * 0.7, r, ang(la, lo)))

alb = np.clip(alb, 0.05, 1)
tint_hi, tint_mare = np.array([1.0, 0.98, 0.94]), np.array([0.93, 0.93, 0.95])
t = mare[..., None]
rgb = alb[..., None] * (tint_hi * (1 - t) + tint_mare * t) * 255
Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).save('planets/moon.jpg', quality=85)
print('wrote planets/moon.jpg')
