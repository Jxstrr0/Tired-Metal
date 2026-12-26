# Makes the tiny blurry copies that stand in for big pictures on a slow connection (`soft` in src/load.js).
#   python tools/world/soft.py
# Run it after baking a place or the map, or changing a sheet of trees. About a second.
import glob
import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
WORLD = os.path.join(HERE, '../../textures/world')
total = 0
for f in sorted(glob.glob(f'{WORLD}/*.webp')):
    name = os.path.basename(f)[:-5]
    trees = name.startswith('trees-') and not name.endswith('-turn')
    if name.endswith('-soft') or name == 'tile-waves' or not (trees or name == 'map' or name.startswith('tile-') or name.endswith(('-colour', '-light'))):
        continue
    im = Image.open(f)
    k = (384 if name == 'map' else 256 if trees else 128) / max(im.size)
    small = im.resize([max(4, round(v * k)) for v in im.size], Image.Resampling.BOX)
    small.save(f'{WORLD}/{name}-soft.webp', quality=45, method=6)
    total += os.path.getsize(f'{WORLD}/{name}-soft.webp')
print('soft copies:', total // 1024, 'KB')
