# Turns the raw pictures into the small ones the game loads, in textures/world/.
#   python pack.py <work folder> skies|tiles|trees
# The work folder has hdr/ and tex/ (CC0, Poly Haven, see CREDITS.md) and cards/ (from trees.py).
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../textures/world')
SUN = np.array([-40, 70, 45]) / np.linalg.norm([-40, 70, 45])  # SUN_FROM in src/view/light.js


def save(a, name, q=78):
    f = os.path.join(OUT, name + '.webp')
    Image.fromarray(np.clip(a * 255 + 0.5, 0, 255).astype('uint8')).save(f, quality=q, method=6)
    print(name, a.shape, os.path.getsize(f) // 1024, 'KB')


srgb = lambda x: np.where(x < 0.0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - 0.055)
linear = lambda x: np.where(x < 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)


# ---- skies ----
# The top half of a sky photo, turned so its sun is where the game's sun is. Higher up it's squeezed: row v (0 at the
# horizon) shows a height of 90 x v^1.5 degrees, so most of the picture goes to the part you see behind a plane.
# name: (photo, brightness, colour, white balance)
SKIES = {
    'fair': ('kloofendal_48d_partly_cloudy_puresky', 1.5, 0.85, (0.88, 1.06, 1.04)),
    'clear': ('qwantani_noon_puresky', 1.05, 1.05, (1, 1, 1)),
    'wispy': ('kloofendal_38d_partly_cloudy_puresky', 1.35, 1.1, (0.95, 1.03, 1.05)),
    'puffy': ('sunflowers_puresky', 1.25, 1.1, (1.05, 0.96, 1.08)),
    'storm': ('overcast_soil_puresky', 0.75, 0.7, (0.95, 1, 1.06)),
}


def skies(work, only=None):
    for name, (src, bright, rich, white) in SKIES.items():
        if only and name not in only:
            continue
        a = cv2.imread(f'{work}/hdr/{src}_4k.hdr', -1)[..., ::-1]
        H, W = a.shape[:2]
        lum = a @ np.array([0.2126, 0.7152, 0.0722], 'f4')
        blur = cv2.GaussianBlur(lum[: H // 2], (0, 0), 6)
        sx = np.unravel_index(blur.argmax(), blur.shape)[1] / W
        want = np.arctan2(SUN[2], SUN[0]) / (2 * np.pi)  # u = angle from +x toward +z
        w, h = (2048, 512) if name == 'storm' else (3072, 768)  # storms are always in memory, and nothing in them is sharp
        u = (np.arange(w) + 0.5) / w
        el = 90 * (1 - (np.arange(h) + 0.5) / h) ** 1.5
        mx = ((u - want + sx) % 1) * W - 0.5
        my = (90 - el) / 180 * H - 0.5
        b = cv2.remap(a, np.tile(mx, (h, 1)).astype('f4'), np.tile(my[:, None], (1, w)).astype('f4'), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
        # expose so the blue away from the sun sits at a natural brightness, then roll off the glare
        e = 0.3 * bright / np.median(b[h // 5 : h * 4 // 5] @ np.array([0.2126, 0.7152, 0.0722]))
        b = b * e * np.array(white, 'f4')
        g = (b @ np.array([0.2126, 0.7152, 0.0722]))[..., None]
        b = np.maximum(0, g + (b - g) * rich)
        b = np.where(b < 0.6, b, 0.6 + 0.4 * (1 - np.exp(-(b - 0.6) / 0.4)))
        save(srgb(b), 'sky-' + name, 72)


# ---- ground tiles ----
# Only the fine detail, around a middle grey: the ground's own colour comes from its map. A little sun and shade from
# the bumps is worked in.
TILES = {
    'grass': ('leafy_grass', 0.9, 0.9),
    'gravel': ('rocky_gravel', 0.7, 0.55),
    'asphalt': ('asphalt_02', 1.0, 0.4),
    'rock': ('rock_face_03', 1.0, 0.8),
    'sand': ('sandy_gravel_02', 1.3, 0.8),
    'slabs': ('concrete_pavement', 1.0, 0.5),
}


# Snow the wind has combed into small ridges. Made up, because every photo of snow has footprints in it.
def snow():
    n, rng = 512, np.random.default_rng(8)
    fy, fx = np.meshgrid(np.fft.fftfreq(n) * n, np.fft.fftfreq(n) * n, indexing='ij')

    def field(along, across, steep):  # smooth noise that fits the tile, stretched along x
        r = np.hypot(fx * along, fy * across)
        a = np.fft.ifft2(np.fft.fft2(rng.normal(size=(n, n))) / (1 + r) ** steep).real
        return a / a.std()

    bend = field(1, 1, 2.6) * 9
    y, x = np.mgrid[0:n, 0:n]
    ridges = cv2.remap(field(3.2, 0.8, 1.9).astype('f4'), x.astype('f4'), ((y + bend) % n).astype('f4'), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
    slope = np.roll(ridges, 1, 0) - np.roll(ridges, -1, 0) + 0.5 * (np.roll(ridges, 1, 1) - np.roll(ridges, -1, 1))
    d = 1 + 0.045 * np.tanh(slope / slope.std()) + 0.03 * field(1, 1, 1.8) + 0.018 * rng.normal(size=(n, n))
    save(np.repeat(np.clip(d / d.mean() * 0.5, 0, 1)[..., None], 3, 2) ** (1 / 2.2), 'tile-snow', 70)


def tiles(work, only=None):
    if not only or 'snow' in only:
        snow()
    for name, (src, strong, bumps) in TILES.items():
        if only and name not in only:
            continue
        a = linear(np.asarray(Image.open(f'{work}/tex/{src}_diff.jpg').convert('RGB')).astype('f4') / 255)
        n = np.asarray(Image.open(f'{work}/tex/{src}_nor.jpg').convert('RGB')).astype('f4') / 127.5 - 1
        shade = n @ np.array([-0.45, 0.45, 0.77], 'f4') / 0.77
        k = a.shape[0] // 8
        big = np.tile(a, (3, 3, 1))
        low = cv2.GaussianBlur(big, (0, 0), k)[a.shape[0] : 2 * a.shape[0], a.shape[1] : 2 * a.shape[1]]
        d = a / np.maximum(low, 1e-3)
        grey = d.mean(2, keepdims=True)
        d = grey + (d - grey) * 0.6  # keep some of its colour
        d = 1 + (d - 1) * strong
        d *= 1 + (shade[..., None] - 1) * bumps
        d = cv2.resize(np.tile(d, (3, 3, 1)).astype('f4'), (1536, 1536), interpolation=cv2.INTER_AREA)[512:1024, 512:1024]
        d /= d.mean((0, 1))
        save(np.clip(d * 0.5, 0, 1) ** (1 / 2.2), 'tile-' + name, 70)


# Slopes of small waves, made from many ripples that all fit the tile exactly
def waves(work):
    n, rng = 256, np.random.default_rng(4)
    y, x = np.mgrid[0:n, 0:n] / n * 2 * np.pi
    sx, sy = np.zeros((n, n)), np.zeros((n, n))
    for _ in range(90):
        r, a = 2 + 26 * rng.random() ** 1.7, rng.normal(0.6, 0.7)
        kx, ky = round(r * np.cos(a)), round(r * np.sin(a))
        w = np.cos(kx * x + ky * y + rng.random() * 6.283) / (kx * kx + ky * ky + 4) ** 0.35
        sx, sy = sx + kx * w, sy + ky * w
    k = 0.17 / np.std(sx)
    save(np.stack([0.5 + sx * k, 0.5 + sy * k, sx * 0 + 0.5], -1), 'tile-waves', 80)


# ---- tree cards ----
SHEETS = {'north': ['spruce-a', 'spruce-b', 'spruce-c', 'fir-a', 'spruce-d'], 'leafy': ['round-a', 'round-b'], 'palm': ['palm-a', 'palm-b'], 'desert': ['saguaro', 'brush']}


def trees(work, only=None):
    import OpenEXR

    table = {}
    for sheet, cards in SHEETS.items():
        if only and sheet not in only:
            continue
        W, H = 1024, 512
        col = np.zeros((H, W, 4), 'f4')
        nor = np.zeros((H, W, 3), 'f4') + 0.5
        x = 0
        table[sheet] = []
        for card in cards:
            p = OpenEXR.File(f'{work}/cards/{card}.exr').parts
            c = p[0].channels['ViewLayer.Combined'].pixels.astype('f4')
            n = np.stack([p[1].channels['ViewLayer.Normal.' + k].pixels for k in 'XYZ'], -1).astype('f4')
            w = round(c.shape[1] * H / c.shape[0])
            c = cv2.resize(c, (w, H), interpolation=cv2.INTER_AREA)
            n = cv2.resize(n, (w, H), interpolation=cv2.INTER_AREA)
            a = c[..., 3:]
            rgb = c[..., :3] / np.maximum(a, 0.02)
            # spread the tree's colour out into the empty part, so edges don't pick up black
            solid = (a[..., 0] > 0.3).astype('f4')
            fill, mask = rgb * solid[..., None], solid.copy()
            for s in (1.5, 4, 12, 40):
                bf, bm = cv2.GaussianBlur(rgb * solid[..., None], (0, 0), s), cv2.GaussianBlur(solid, (0, 0), s)
                new = (mask < 0.5) & (bm > 0.004)
                fill[new] = (bf / np.maximum(bm, 1e-5)[..., None])[new]
                mask[new] = 1
            # soften the leaves' own directions toward a round tree: camera right, up, toward the camera
            px = (np.arange(w) + 0.5) / w * 2 - 1
            hull = np.stack([np.tile(px * 0.9, (H, 1)), np.full((H, w), 0.35), np.sqrt(np.maximum(0.05, 1 - (px * 0.9) ** 2))[None].repeat(H, 0)], -1)
            leaf = np.stack([n[..., 0], n[..., 2], -n[..., 1]], -1) / np.maximum(a, 0.05)
            leaf[..., 2] = np.abs(leaf[..., 2])
            m = hull + leaf * 0.7
            m /= np.linalg.norm(m, axis=-1, keepdims=True)
            col[:, x : x + w, :3] = fill
            col[:, x : x + w, 3] = a[..., 0]
            nor[:, x : x + w] = m * 0.5 + 0.5
            table[sheet].append([round(x / W, 4), round(w / W, 4), round(w / H, 4)])
            x += w + 2
        assert x <= W + 2, x
        out = np.dstack([srgb(np.clip(col[..., :3] * 1.0, 0, 1)), 0.08 + 0.92 * np.clip(col[..., 3], 0, 1)])
        save(out, 'trees-' + sheet, 80)
        save(cv2.resize(nor, (W // 2, H // 2), interpolation=cv2.INTER_AREA), 'trees-' + sheet + '-turn', 75)
    print(json.dumps(table))


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    work, what, *rest = sys.argv[1:]
    {'skies': skies, 'tiles': tiles, 'trees': trees, 'waves': waves}[what](work, *([rest] if rest else []))
