# Makes the metal the interface is built from: rolled aluminium, the grime on an old airline's panels, and chipped paint.
#   python3 tools/look.py        writes the pictures in look/. Needs numpy and Pillow. The same pictures come out every time.
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / 'look'
SIZE = 384
rng = np.random.default_rng(4)


def cloud(w, h, across, down):
    """Soft noise that tiles. `across` and `down` say how far each blob is stretched, in pixels."""
    fy, fx = np.fft.fftfreq(h)[:, None], np.fft.fftfreq(w)[None]
    soft = np.exp(-2 * np.pi**2 * ((fx * across) ** 2 + (fy * down) ** 2))
    a = np.real(np.fft.ifft2(np.fft.fft2(rng.normal(size=(h, w))) * soft))
    return (a - a.mean()) / a.std()


def save(pixels, name, **how):
    Image.fromarray(np.clip(pixels, 0, 255).astype('uint8')).save(OUT / name, **how)


# Aluminium: long fine grain from the rolling mill, with slow light and dark patches
v = 202 + 2.6 * cloud(SIZE, SIZE, 40, 0.5) + 4.5 * cloud(SIZE, SIZE, 60, 40) + 1.6 * cloud(SIZE, SIZE, 2, 0.4)
save(np.stack([v - 3, v + 1, v + 4], 2), 'metal.webp', quality=92)

# Grime: none on a new airline, more every fifteen years. One pattern, so it spreads instead of jumping around.
blots = cloud(SIZE, SIZE, 26, 18) + 0.5 * cloud(SIZE, SIZE, 5, 4)
for age, (start, most) in enumerate([(1.1, 26), (0.7, 44), (0.3, 62)], 1):
    im = np.zeros((SIZE, SIZE, 4))
    im[..., :3] = (92, 66, 42)
    im[..., 3] = np.clip((blots - start) * 50, 0, most)
    save(im, f'grime-{age}.webp', quality=60, alpha_quality=60)

# Paint: solid where it's still there, gone where it has chipped. Edges go first.
W, H = 360, 112
flakes = cloud(W, H, 2.2, 2) + 0.6 * cloud(W, H, 9, 7) + 0.4 * cloud(W, H, 0.9, 0.9)
y, x = np.mgrid[:H, :W]
edge = np.minimum(np.minimum(x, W - 1 - x), np.minimum(y, H - 1 - y))
for age, (hold, worn) in enumerate([(4.4, 2.6), (3.8, 2.6), (3.3, 2.6)], 1):
    gone = np.clip((flakes - hold + worn * np.exp(-edge / 7)) * 3 + 0.5, 0, 1)
    im = np.zeros((H, W, 4))
    im[..., 3] = 255 * (1 - gone)
    save(im, f'paint-{age}.webp', lossless=True)
