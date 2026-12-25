# Makes what the interface is built from: the wrinkle paint of a cockpit panel, and the wear on an old one.
#   python3 tools/look.py        writes the pictures in look/. Needs numpy and Pillow. The same pictures come out every time.
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / 'look'
SIZE = 512
rng = np.random.default_rng(4)


def cloud(across, down):
    """Soft noise that tiles. `across` and `down` say how far each blob is stretched, in pixels."""
    fy, fx = np.fft.fftfreq(SIZE)[:, None], np.fft.fftfreq(SIZE)[None]
    soft = np.exp(-2 * np.pi**2 * ((fx * across) ** 2 + (fy * down) ** 2))
    a = np.real(np.fft.ifft2(np.fft.fft2(rng.normal(size=(SIZE, SIZE))) * soft))
    return (a - a.mean()) / a.std()


def save(pixels, name, **how):
    Image.fromarray(np.clip(pixels, 0, 255).astype('uint8')).save(OUT / name, **how)


# Wrinkle paint: small soft bumps, lit from the top left
bumps = cloud(1.5, 1.5)
lit = 3.4 * (np.roll(bumps, 1, 0) - np.roll(bumps, -1, 0) + np.roll(bumps, 1, 1) - np.roll(bumps, -1, 1))
save(np.stack([66 + lit, 72 + lit, 72 + lit], 2), 'panel.webp', quality=80)

# Wear: none on a new airline, then paint rubbed down to bare metal, a bit more every ten years or so.
# One pattern for all three, so the bare spots spread instead of jumping around.
rubbed = cloud(1.3, 1.1) + 1.1 * cloud(22, 16) + 0.5 * cloud(5, 2)
for age, start in enumerate([4.0, 3.4, 2.9], 1):
    im = np.zeros((SIZE, SIZE, 4))
    im[..., :3] = (150, 158, 156)
    im[..., 3] = np.clip((rubbed - start) * 190, 0, 105)
    save(im, f'worn-{age}.webp', quality=60, alpha_quality=70)
