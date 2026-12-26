# Paints the route map's one big picture, textures/world/map.webp: the country from above, with its light and shadows in it.
#   node tools/world/map.mjs <work folder>
#   python tools/world/map.py <work folder> map [colour]      about a minute; colour alone skips baking the light again. Then run soft.py
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

from ground import HERE, OUT, P, X, Z, bake, hexa, high, look, noise, read, rng, smooth, wood, xs, zs

N = look['N']
farm, ice, red = (read(n).reshape(N, N) for n in ('farm', 'ice', 'red'))
mix = lambda a, b, t: a + (np.asarray(b) - a) * np.clip(t, 0, 1)[..., None]
between = lambda a, b, k: hexa(a) + (hexa(b) - hexa(a)) * k[..., None]


def colour():
    big, mid, small, tiny = noise(9, 4, 0), noise(2.6, 4, 2), noise(0.7, 3, 5), noise(0.16, 2, 3)
    gz, gx = np.gradient(high, zs, xs)
    steep = np.hypot(gx, gz)
    south = smooth(16, 33, Z + (big - 0.5) * 12)
    # open ground: tundra, then grass, then dry gold in the south
    c = between('#66753f', '#7c8449', mid)
    c = mix(c, between('#a39a58', '#b9a662', mid), south * 0.85)
    cold = smooth(-7.5, -12.5, Z + (big - 0.5) * 6 + (mid - 0.5) * 3)
    c = mix(c, between('#8d8459', '#7d7650', mid), cold)
    # woods: the trees that stand on the map are only some of them
    c = mix(c, between('#2c3b21', '#40502b', small * 0.6 + tiny * 0.4), wood * (0.9 - 0.25 * south))
    # farms: square fields, each with its own crop, turned a little
    turn = 0.12
    u, v = X * np.cos(turn) + Z * np.sin(turn), Z * np.cos(turn) - X * np.sin(turn)
    i, j = np.floor(u / 0.85), np.floor(v / 0.85)
    half = (np.sin(i * 12.9 + j * 78.2) * 43758.5) % 1  # some squares are split in two
    j2 = np.where(half > 0.55, np.floor(v / 0.425), j * 2)
    crop = ((np.sin(i * 127.1 + j2 * 311.7) * 43758.5453) % 1 * 7).astype(int)
    crops = np.array([hexa(h) for h in ('#a89a58', '#87914f', '#74854a', '#b3a566', '#94885a', '#7c8a4c', '#b9a652')])
    rows = 0.96 + 0.08 * (np.sin(np.where(crop % 2, u, v) * 90) > 0)
    e = np.minimum(np.minimum(u / 0.85 % 1, 1 - u / 0.85 % 1), np.minimum(v / 0.85 % 1, 1 - v / 0.85 % 1)) * 0.85
    field = crops[crop] * rows[..., None] * (0.92 + 0.16 * mid[..., None])
    field = mix(field, hexa('#a89d7c'), smooth(0.05, 0.02, e))
    c = mix(c, field, smooth(0.45, 0.65, farm + (mid - 0.5) * 0.7 + (small - 0.5) * 0.2) * smooth(0.5, 0.25, steep) * 0.92)
    # rock on slopes and up high, then snow
    peaks = smooth(1.5, 2.2, high + (mid - 0.5) * 0.7) * (1 - smooth(0.2, 0.5, red))
    rock = between('#6d6a62', '#928d82', small)
    c = mix(c, rock, np.maximum(smooth(0.7, 1.3, steep + (small - 0.5) * 0.4) * smooth(0.6, 1.2, high), peaks) * 0.95)
    snow = np.maximum(smooth(2.5, 3.1, high + (mid - 0.5) * 1.1 - steep * 0.18), cold * smooth(0.5, 0.72, noise(3.2, 4, 7) + smooth(-11, -22, Z) * 0.3))
    c = mix(c, between('#e9eff2', '#fbfcfc', small), snow * 0.96)
    # the red country: bands of rock down every step
    band = 0.5 + 0.5 * np.sin(high * 30 + mid * 3)
    r = between('#c98d5c', '#d8a673', mid)
    r = mix(r, between('#9c5232', '#c47747', band), smooth(0.5, 1.1, steep))
    r = mix(r, hexa('#8d8a55'), smooth(0.62, 0.72, noise(0.9, 3, 1)) * 0.35)
    c = mix(c, r, smooth(0.15, 0.5, red + (mid - 0.5) * 0.3))
    # water: a pale edge, then shallow and deep. Inland it's darker, and by the ice it freezes
    sea = look['sea']
    d = sea - high + (tiny - 0.5) * 0.04
    lake = ndimage.gaussian_filter((high < -1.3).astype('f4'), 24) < 0.02
    c = mix(c, between('#cdbd90', '#dccfa4', mid), smooth(-0.2, -0.04, d) * (1 - lake * 0.75) * (1 - cold * 0.6))
    warm = smooth(8, 30, Z)
    shallow = between('#3f8a94', '#4fb3b0', warm)
    deep = between('#1f4f68', '#23688a', warm)
    water = mix(shallow, deep, smooth(0.03, 0.75, d + (mid - 0.5) * 0.25))
    water = mix(water, hexa('#234c57'), lake * smooth(0.0, 0.14, d))
    c = mix(c, water, smooth(-0.01, 0.015, d))
    frozen = smooth(0.42, 0.6, ice + (mid - 0.5) * 0.35)
    leads = smooth(0.03, 0.0, np.abs(noise(1.8, 3, 6) - 0.5)) 
    c = mix(c, mix(between('#dfeaef', '#f6fafb', small), hexa('#7fb0c4'), leads * 0.8), frozen * 0.95)
    return np.clip(c, 0, 1), smooth(-0.01, 0.02, d) * (1 - frozen)


c, wet = colour()
kept = os.path.join(P, 'lit.npy')
if 'colour' in sys.argv[3:]:
    lit = np.load(kept)
else:
    sun, sky = bake()
    # about how strong each is on a clear day (view/light.js), against flat open ground
    lit = 0.7 * np.clip(sun, 0, 2) / 0.757 + 0.3 * np.clip(ndimage.gaussian_filter(sky, 0.8), 0, 1)
    np.save(kept, lit)
    marks = os.path.join(HERE, 'baked.json')  # as in ground.py
    known = json.load(open(marks))
    known['map'] = open(P + '/mark').read()
    json.dump(dict(sorted(known.items())), open(marks, 'w'), indent=2)
lit = lit * (1 - wet) + (0.45 + 0.55 * lit) * wet
linear = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4) * lit[..., None]
c = np.where(linear <= 0.0031308, linear * 12.92, 1.055 * np.clip(linear, 0, 1) ** (1 / 2.4) - 0.055)
f = os.path.join(OUT, 'map.webp')
Image.fromarray(np.clip(c * 255 + 0.5, 0, 255).astype('uint8')).resize((1792, 1792), Image.LANCZOS).save(f, quality=80, method=5)  # 17 MB on the phone's graphics chip, not 22
print('map', os.path.getsize(f) // 1024, 'KB')
