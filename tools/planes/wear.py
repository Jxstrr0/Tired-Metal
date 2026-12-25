"""Paints the wear every plane shares: two square pictures that repeat without a seam.

  plane-wear.webp   red: grime, in streaks that run along the picture's height
                    green: how soon the paint lets go here, in ragged patches, chips and scrapes
                    blue: soft clouds, for colour that's faded unevenly
  plane-dents.webp  dents and ripples in thin metal, as height
Each runs from 0 to 1 around a middle of about 0.5, so a plain grey picture looks right until these have loaded.

  python tools/planes/wear.py
"""
import os

import numpy as np
from PIL import Image

N = 1024
rng = np.random.default_rng(1980)
fy, fx = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N, indexing='ij')


def level(a):
    """Spreads the values evenly from 0 to 1, so a cut-off of 0.8 always leaves a fifth."""
    r = np.empty(a.size)
    r[np.argsort(a, axis=None)] = np.linspace(0, 1, a.size)
    return r.reshape(a.shape)


def noise(power, lo=1, hi=400, stretch=1.0):
    """Cloudy noise that wraps round. power: how much smoother the big shapes are. stretch: longer up and down than across."""
    f = np.hypot(fx, fy * stretch)
    f[0, 0] = 1
    k = f ** -power * (1 - np.exp(-(f / lo) ** 4)) * np.exp(-(f / hi) ** 2)
    k[0, 0] = 0
    a = np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * k).real
    return a / a.std()


def blur(a, s):
    return np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * s / N) ** 2 * (fx ** 2 + fy ** 2))).real


def bend(a, by, much):
    """Pushes a picture around by another one, which breaks up its edges."""
    y, x = np.mgrid[0:N, 0:N]
    g0, g1 = np.roll(by, 137, 0), np.roll(by, 311, 1)
    return a[(y + g0 * much).astype(int) % N, (x + g1 * much).astype(int) % N]


def stamp(a, x, y, shape):
    h, w = shape.shape
    ys, xs = (np.arange(h) + int(y)) % N, (np.arange(w) + int(x)) % N
    a[np.ix_(ys, xs)] = np.maximum(a[np.ix_(ys, xs)], shape)


# ---- grime: thin runs of dirty water under soft clouds ----
runs = np.zeros((N, N))
for _ in range(420):
    long, wide = int(rng.integers(60, 620)), rng.uniform(1.5, 11)
    w = int(wide * 4) | 1
    t = np.linspace(0, 1, long)[:, None]
    wander = np.cumsum(rng.standard_normal((long, 1)) * 0.05, 0)
    x = np.arange(w)[None] - w // 2 - wander
    line = np.exp(-(x / wide) ** 2) * np.minimum(1, t * 14) * (1 - t) ** 1.3 * rng.uniform(0.25, 1)
    stamp(runs, rng.integers(N), rng.integers(N), line)
clouds = level(noise(1.5, 2, 120, 2.2))
fine = level(noise(1.1, 8, 220, 9))
grime = np.clip(0.48 * clouds + 0.34 * fine + 0.42 * blur(runs, 1.2) - 0.02, 0, 1)

# ---- paint loss: patches with ragged edges, loose chips round them, and a few scrapes ----
patch = bend(noise(1.7, 3, 260), noise(1.2, 6, 200), 14)
crumbs = noise(0.7, 30, 210)
flakes = level(patch + 0.42 * crumbs + 0.25 * noise(1.0, 14, 200))
scrapes = np.zeros((N, N))
for _ in range(90):
    long, a = rng.uniform(30, 240), rng.normal(0, 0.35)
    n = int(long * 2)
    t = np.linspace(0, 1, n)
    x0, y0 = rng.uniform(0, N, 2)
    k = np.minimum(1, np.minimum(t, 1 - t) * 6) * rng.uniform(0.35, 1)
    scrapes[(y0 + t * long * np.sin(a)).astype(int) % N, (x0 + t * long * np.cos(a)).astype(int) % N] = k
loss = np.clip(flakes * 0.90 + 0.55 * blur(scrapes, 0.7), 0, 1)

# ---- dents: knocks from carts and hail, over the slow ripple of old thin sheets ----
height = 0.16 * noise(2.2, 3, 26)
for _ in range(120):
    r = rng.uniform(8, 46) ** 1.0
    n = int(r * 3) | 1
    y, x = np.mgrid[0:n, 0:n] - n // 2
    a, sq = rng.uniform(0, np.pi), rng.uniform(0.55, 1)
    u, v = x * np.cos(a) + y * np.sin(a), (y * np.cos(a) - x * np.sin(a)) / sq
    d = np.hypot(u, v) / r
    dent = np.exp(-(d * 1.9) ** 2) - 0.22 * np.exp(-((d - 0.95) * 4.5) ** 2)
    ys, xs = (np.arange(n) + rng.integers(N)) % N, (np.arange(n) + rng.integers(N)) % N
    height[np.ix_(ys, xs)] -= dent * rng.uniform(0.25, 1) * (r / 46) ** 0.6
height = np.clip(0.62 + 0.42 * height, 0, 1)

faded = level(noise(1.8, 2, 40))


def write(name, picture, quality):
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../textures')
    os.makedirs(out, exist_ok=True)
    path = os.path.join(out, name)
    picture = picture[::-1]  # the game counts a picture's rows from the top (src/load.js)
    Image.fromarray((picture * 255 + 0.5).astype('u1')).save(path, quality=quality, method=6)
    print(f'{name}: {os.path.getsize(path) / 1024:.0f} KB, middle {picture.mean((0, 1))}')


if __name__ == '__main__':
    write('plane-wear.webp', np.dstack([grime, loss, faded]), 72)
    write('plane-dents.webp', height[::2, ::2], 88)
