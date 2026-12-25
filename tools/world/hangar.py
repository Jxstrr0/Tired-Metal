# Builds the hangar in Blender and bakes its light. Everything about it is in here.
#   python tools/world/hangar.py <work folder> [quick]
# Makes models/hangar.bin.gz (the walls, roof and what stands along them), textures/world/hangar.webp (all of that, lit),
# hangar-floor.webp and hangar-around.webp (what shiny things in it reflect).
# Sizes are metres for a plane 20 m across. The game scales the lot to fit the plane that's in it.
# Coordinates are the game's: x toward the nose, y up, z to the right. Needs the work folder's tex/ (see CREDITS.md).
import gzip
import json
import math
import os
import sys

import bpy
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '../..')
work = sys.argv[1]
quick = 'quick' in sys.argv
rng = np.random.default_rng(3)

X0, X1, W, EAVE, TOP = -27, 39, 27, 13, 18.5  # back wall, front wall, half the width, how high the walls and the roof are
DOOR, DOOR_H = 15, 10.5  # half the open part of the back wall, and its height
GROUPS = ['back', 'front', 'left', 'right', 'roof', 'outside']  # hidden one by one, so you can look in from outside

# ---- shapes: all of them are four-sided, so each gets its own rectangle in the picture ----
quads = []  # (corners, material, group, how many dots a metre gets, texture turned)


def quad(p, mat, group, face=None, dense=1.0, turn=False):
    p = [np.array(c, float) for c in p]
    if face is not None and np.dot(np.cross(p[1] - p[0], p[2] - p[0]), face) < 0:
        p = [p[1], p[0], p[3], p[2]]
    quads.append((p, mat, group, dense, turn))


def box(c, s, mat, group, turn=0, skip='', dense=1.0):
    """A box by its middle and size. skip: sides you never see, of 'xXyYzZ'"""
    k, j = math.cos(turn), math.sin(turn)
    at = lambda a, b, d: (c[0] + a * k + d * j, c[1] + b, c[2] - a * j + d * k)
    w, h, d = (v / 2 for v in s)
    for n, side in (((1, 0, 0), 'X'), ((-1, 0, 0), 'x'), ((0, 1, 0), 'Y'), ((0, -1, 0), 'y'), ((0, 0, 1), 'Z'), ((0, 0, -1), 'z')):
        if side in skip:
            continue
        i = [abs(v) for v in n].index(1)
        a, b = [(0, 0, 1), (1, 0, 0), (1, 0, 0)][i], [(0, 1, 0), (0, 0, 1), (0, 1, 0)][i]
        cs = [[(n[q] + a[q] * u + b[q] * v) * (w, h, d)[q] for q in range(3)] for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        face = (n[0] * k + n[2] * j, n[1], -n[0] * j + n[2] * k)
        quad([at(*q) for q in cs], mat, group, face, dense)


def beam(a, b, thick, mat, group, dense=0.6, sides=4):
    """A bar from a to b"""
    a, b = np.array(a, float), np.array(b, float)
    way = (b - a) / np.linalg.norm(b - a)
    s = np.cross(way, (0, 1, 0) if abs(way[1]) < 0.95 else (1, 0, 0))
    s /= np.linalg.norm(s)
    t = np.cross(way, s)
    r = thick / 2 / math.cos(math.pi / sides)
    ring = [(math.cos((i + 0.5) / sides * math.tau) * s + math.sin((i + 0.5) / sides * math.tau) * t) * r for i in range(sides)]
    for i in range(sides):
        p, q = ring[i], ring[(i + 1) % sides]
        quad([a + p, a + q, b + q, b + p], mat, group, p + q, dense)


def drum(a, b, r, mat, group, sides=14, cap=None, dense=1.0):
    """A round thing from a to b, closed at both ends"""
    beam(a, b, 2 * r * math.cos(math.pi / sides), mat, group, dense, sides)
    a, b = np.array(a, float), np.array(b, float)
    way = (b - a) / np.linalg.norm(b - a)
    s = np.cross(way, (0, 1, 0) if abs(way[1]) < 0.95 else (1, 0, 0))
    s /= np.linalg.norm(s)
    t = np.cross(way, s)
    p = [(math.cos((i + 0.5) / sides * math.tau) * s + math.sin((i + 0.5) / sides * math.tau) * t) * r for i in range(sides)]
    for end, face in ((a, -way), (b, way)):
        for i in range(0, sides - 2, 2):
            quad([end + p[0], end + p[i + 1], end + p[i + 2], end + p[(i + 3) % sides if i + 3 < sides else 0]], cap or mat, group, face, dense)


# ---- the building ----
def side_wall(z, group):
    n = -math.copysign(1, z)
    # panels between the columns: a painted band, sheets, a row of windows, sheets again
    step = (X1 - X0) / 8
    for i in range(8):
        a, b = X0 + i * step, X0 + (i + 1) * step
        for y0, y1, mat, dense in ((0, 2.6, 'band', 1.1), (2.6, 2.85, 'stripe', 1.1), (2.85, 7.2, 'sheets', 1), (9.8, EAVE, 'sheets', 0.8)):
            quad([(a, y0, z), (b, y0, z), (b, y1, z), (a, y1, z)], mat, group, (0, 0, n), dense)
        quad([(a, 7.2, z), (b, 7.2, z), (b, 9.8, z), (a, 9.8, z)], 'dusk', group, (0, 0, n), 0.4)
        for q in range(9):
            x = a + (b - a) * q / 8
            beam((x, 7.2, z + n * 0.06), (x, 9.8, z + n * 0.06), 0.09, 'frame', group, 0.7)
        for y in (7.2, 8.5, 9.8):
            beam((a, y, z + n * 0.07), (b, y, z + n * 0.07), 0.12, 'frame', group, 0.7)
        # columns, and rails the sheets are screwed to
        box((a, EAVE / 2, z + n * 0.25), (0.34, EAVE, 0.5), 'steel', group, skip='yY', dense=0.8)
    for y in (4.6, 6.2, 11.3):
        beam((X0, y, z + n * 0.1), (X1, y, z + n * 0.1), 0.16, 'steel', group, 0.6)


def end_wall(x, group, door):
    n = -math.copysign(1, x - 5)
    face = (n, 0, 0)
    ridge = lambda z: EAVE + (TOP - EAVE) * (1 - abs(z) / W)
    cuts = np.unique(np.r_[np.linspace(-W, W, 13), -DOOR, DOOR]) if door else np.linspace(-W, W, 13)
    for a, b in zip(cuts, cuts[1:]):
        low = DOOR_H if door and a >= -DOOR and b <= DOOR else 0
        if not low:
            quad([(x, 0, a), (x, 0, b), (x, 2.6, b), (x, 2.6, a)], 'band', group, face, 1.1)
            quad([(x, 2.6, a), (x, 2.6, b), (x, 2.85, b), (x, 2.85, a)], 'stripe', group, face, 1.1)
            low = 2.85
        quad([(x, low, a), (x, low, b), (x, EAVE, b), (x, EAVE, a)], 'sheets', group, face)
        quad([(x, EAVE, a), (x, EAVE, b), (x, ridge(b), b), (x, ridge(a), a)], 'sheets', group, face, 0.7)
    for z in np.linspace(-W, W, 7)[1:-1]:
        lo = DOOR_H if door and abs(z) < DOOR else 0
        box((x + n * 0.2, (lo + ridge(z)) / 2, z), (0.4, ridge(z) - lo, 0.3), 'steel', group, skip='yY', dense=0.7)
    beam((x + n * 0.15, 11.6, -W), (x + n * 0.15, 11.6, W), 0.2, 'steel', group)
    if not door:
        return
    # the rail, and the door's four leaves, pushed to the sides one in front of the other
    box((x + n * 0.7, DOOR_H + 0.3, 0), (0.9, 0.6, 2 * W - 1), 'steel', group)
    for k in (-1, 1):
        for i in range(2):
            z, X = k * (DOOR + 5.2 - i * 1.6), x + n * (0.45 + i * 0.35)
            box((X, DOOR_H / 2, z), (0.16, DOOR_H, 10.2), 'leaf', group, skip='yY')
            for y in (0.3, 3.4, 7, DOOR_H - 0.2):
                beam((X + n * 0.12, y, z - 5), (X + n * 0.12, y, z + 5), 0.16, 'steel', group)
            for q in range(5):
                Z = z - 4 + q * 2
                quad([(X + n * 0.1, 5, Z - 0.75), (X + n * 0.1, 5, Z + 0.75), (X + n * 0.1, 6.6, Z + 0.75), (X + n * 0.1, 6.6, Z - 0.75)], 'dusk', group, face, 0.6)
    # outside: the evening
    quad([(x - n * 26, -1, -60), (x - n * 26, -1, 60), (x - n * 26, 33, 60), (x - n * 26, 33, -60)], 'evening', 'outside', face, 0.36)
    quad([(x, 0, -DOOR), (x, 0, DOOR), (x - n * 26, 0, DOOR + 22), (x - n * 26, 0, -DOOR - 22)], 'apron', 'outside', (0, 1, 0), 0.4)


def roof():
    g = 'roof'
    for k in (-1, 1):
        for i in range(8):
            a, b = X0 + (X1 - X0) * i / 8, X0 + (X1 - X0) * (i + 1) / 8
            quad([(a, EAVE, k * W), (b, EAVE, k * W), (b, TOP, 0), (a, TOP, 0)], 'roofing', g, (0, -1, 0), 0.6)
        for q in (0.2, 0.4, 0.6, 0.8):
            y, z = EAVE + (TOP - EAVE) * q - 0.15, k * W * (1 - q)
            beam((X0, y, z), (X1, y, z), 0.2, 'steel', g, 0.4)
    for i in range(9):
        x = X0 + (X1 - X0) * i / 8 + (0.3 if i == 0 else -0.3 if i == 8 else 0)
        n = 10
        low = lambda z: (x, EAVE - 0.4, z)
        high = lambda z: (x, EAVE - 0.3 + (TOP - EAVE) * (1 - abs(z) / W), z)
        beam(low(-W), low(W), 0.26, 'steel', g, 0.7)
        for k in (-1, 1):
            beam(high(k * W), high(0), 0.26, 'steel', g, 0.7)
        zs = np.linspace(-W, W, n + 1)
        for q, z in enumerate(zs[1:-1], 1):
            beam(low(z), high(z), 0.13, 'steel', g, 0.5)
            t = zs[q + 1] if z < 0 else zs[q - 1]
            beam(low(z), high(t), 0.13, 'steel', g, 0.5)
    for x, z in LAMPS:
        beam((x, 11.9, z), (x, 13.4, z), 0.06, 'dark', g, 0.4)
        for i in range(12):  # the shade, a cone
            a, b = i / 12 * math.tau, (i + 1) / 12 * math.tau
            c = [(x + math.cos(q) * r, y, z + math.sin(q) * r) for q, r, y in ((a, 0.75, 11.4), (b, 0.75, 11.4), (b, 0.16, 11.95), (a, 0.16, 11.95))]
            quad(c, 'shade', g, (math.cos(a), 0.4, math.sin(a)), 0.7)
        for i in range(0, 6, 2):
            p = [(x + math.cos(q / 6 * math.tau) * 0.72, 11.42, z + math.sin(q / 6 * math.tau) * 0.72) for q in (0, i, i + 1, i + 2)]
            if i:
                quad(p, 'bulb', g, (0, -1, 0), 0.5)
        quad([(x - 0.68, 11.41, z - 0.3), (x + 0.68, 11.41, z - 0.3), (x + 0.68, 11.41, z + 0.3), (x - 0.68, 11.41, z + 0.3)], 'bulb', g, (0, -1, 0), 0.5)
    # a crane that runs the length of the hall
    x = -14
    for d in (-0.6, 0.6):
        box((x + d, 11.2, 0), (0.35, 0.8, 2 * W - 2), 'yellow', g, skip='zZ', dense=0.7)
    box((x, 10.9, -9), (1.8, 0.9, 1.6), 'dark', g)
    beam((x, 10.5, -9), (x, 7.6, -9), 0.07, 'dark', g)
    box((x, 7.4, -9), (0.35, 0.6, 0.35), 'yellow', g)


LAMPS = [(x, z) for x in (-20, -8, 4, 16, 28) for z in (-13.5, 13.5)]


# ---- what stands along the walls ----
def chest(x, z, w, h, colour, g, turn=0):
    box((x, h / 2 + 0.12, z), (w, h, 0.6), colour, g, turn, skip='y', dense=2)
    s = 1 if z < 0 else -1
    for i in range(int(h / 0.2)):
        y = 0.24 + i * 0.2
        c, k = math.cos(turn), math.sin(turn)
        box((x + k * s * 0.31, y, z + c * s * 0.31), (w * 0.92, 0.16, 0.03), colour, g, turn, skip='y', dense=2)
        box((x + k * s * 0.34, y + 0.05, z + c * s * 0.34), (w * 0.8, 0.02, 0.03), 'chrome', g, turn, skip='y', dense=1.5)
    for a in (-1, 1):
        drum((x + a * w * 0.4, 0.07, z - 0.2), (x + a * w * 0.4, 0.07, z + 0.2), 0.07, 'dark', g, 6)


def shelves(x, z, w, h, g):
    for a in (-1, 1):
        for b in (-1, 1):
            beam((x + a * w / 2, 0, z + b * 0.4), (x + a * w / 2, h, z + b * 0.4), 0.09, 'blue', g)
    y = 0.25
    while y < h:
        box((x, y, z), (w, 0.08, 0.9), 'wood', g, dense=1.2)
        at = x - w / 2 + 0.2
        while at < x + w / 2 - 0.5:
            s = rng.uniform(0.35, 0.8)
            t = rng.uniform(0.25, 0.75)
            if rng.random() < 0.8:
                box((at + s / 2, y + 0.04 + t / 2, z + rng.uniform(-0.1, 0.1)), (s, t, 0.65), rng.choice(['card', 'card', 'crate', 'red', 'blue', 'grey', 'white']), g, skip='y', dense=1.4)
            at += s + 0.07
        y += 1.05


def bench(x, z, w, g):
    s = 1 if z < 0 else -1
    box((x, 0.92, z), (w, 0.09, 0.95), 'wood', g, dense=2)
    for a in np.linspace(-w / 2 + 0.2, w / 2 - 0.2, 4):
        box((x + a, 0.44, z), (0.1, 0.88, 0.8), 'grey', g, skip='yY')
    box((x, 0.3, z), (w - 0.4, 0.05, 0.8), 'wood', g)
    back = z - s * 0.55
    quad([(x - w / 2, 1.15, back), (x + w / 2, 1.15, back), (x + w / 2, 2.5, back), (x - w / 2, 2.5, back)], 'pegs', g, (0, 0, s), 3)
    for i in range(int(w * 5)):  # tools on their hooks
        a, t = x - w / 2 + 0.15 + i * 0.2, rng.uniform(0.2, 0.55)
        box((a, 2.3 - t / 2, back + s * 0.03), (rng.uniform(0.04, 0.1), t, 0.03), rng.choice(['chrome', 'red', 'dark', 'yellow', 'chrome']), g, skip='y', dense=2)
    for i in range(7):
        box((x + rng.uniform(-w / 2 + 0.4, w / 2 - 0.4), 1.06, z + rng.uniform(-0.2, 0.2)), (rng.uniform(0.15, 0.5), rng.uniform(0.1, 0.3), 0.25), rng.choice(['red', 'grey', 'card', 'dark', 'blue']), g, rng.uniform(-0.4, 0.4), skip='y', dense=2)
    box((x, 2.75, back + s * 0.35), (w * 0.8, 0.06, 0.2), 'tube', g, dense=1.5)


def engine_stand(x, z, g):
    for a in (-1, 1):
        for b in (-1, 1):
            beam((x + a * 0.9, 0.1, z + b * 0.6), (x + a * 0.6, 1.1, z + b * 0.35), 0.1, 'yellow', g, 1)
        beam((x + a * 0.9, 0.12, z - 0.7), (x + a * 0.9, 0.12, z + 0.7), 0.12, 'yellow', g, 1)
    beam((x - 1, 0.12, z), (x + 1, 0.12, z), 0.12, 'yellow', g, 1)
    for a, b, r, m in ((-1.3, -0.9, 0.24, 'burnt'), (-0.9, -0.1, 0.4, 'chrome'), (-0.1, 0.25, 0.46, 'grey'), (0.25, 0.9, 0.36, 'chrome'), (0.9, 1.25, 0.2, 'dark')):
        drum((x + a, 1.5, z), (x + b, 1.5, z), r, m, g, 14, dense=1.6)
    for i in range(7):
        q = i / 7 * math.tau
        beam((x - 0.8, 1.5 + math.sin(q) * 0.45, z + math.cos(q) * 0.45), (x + 0.6, 1.5 + math.sin(q + 0.5) * 0.42, z + math.cos(q + 0.5) * 0.42), 0.05, 'copper', g, 1.2)


def stairs(x, z, g, turn=1):
    for a in (-0.55, 0.55):
        beam((x - turn * 1.9, 0.2, z + a), (x + turn * 0.6, 2.9, z + a), 0.12, 'yellow', g, 1)
        beam((x - turn * 1.9, 1.2, z + a), (x + turn * 0.6, 3.9, z + a), 0.06, 'yellow', g, 1)
        beam((x + turn * 0.6, 3.9, z + a), (x + turn * 1.9, 3.9, z + a), 0.06, 'yellow', g, 1)
        for q in (0.6, 1.9):
            beam((x + turn * q, 0.1, z + a), (x + turn * q, 3.9, z + a), 0.1, 'yellow', g, 1)
    for i in range(9):
        box((x - turn * (1.8 - i * 0.28), 0.35 + i * 0.3, z), (0.26, 0.05, 1.05), 'grey', g, dense=1.2)
    box((x + turn * 1.25, 2.9, z), (1.4, 0.08, 1.15), 'grey', g, dense=1.2)


def barrels(x, z, n, g):
    for i in range(n):
        a, b = x + (i % 4) * 0.72, z + (i // 4) * 0.7
        drum((a, 0, b), (a, 0.9, b), 0.3, ['blue', 'red', 'blue', 'grey', 'yellow'][i % 5], g, 14, dense=1.3)


def tires(x, z, g):
    for i in range(4):
        drum((x, i * 0.34, z), (x, i * 0.34 + 0.32, z), 0.55 - 0.02 * i, 'rubber', g, 16, dense=1)


def sign(x, y, z, w, h, what, g, face):
    n = np.array(face, float)
    s = np.cross((0, 1, 0), n)
    c = np.array((x, y, z), float)
    quad([c - s * w / 2 - (0, h / 2, 0), c + s * w / 2 - (0, h / 2, 0), c + s * w / 2 + (0, h / 2, 0), c - s * w / 2 + (0, h / 2, 0)], what, g, None, 3.5)


def build():
    side_wall(-W, 'left')
    side_wall(W, 'right')
    end_wall(X0, 'back', True)
    end_wall(X1, 'front', False)
    roof()
    # along the left wall, the one behind the plane on the start page
    L = -W + 0.95
    shelves(-22.5, L, 5.2, 4.3, 'left')
    shelves(-16.6, L, 5.2, 3.3, 'left')
    bench(-9.4, L + 0.1, 6.4, 'left')
    chest(-5.2, L + 0.1, 1.1, 1.1, 'red', 'left')
    chest(-3.9, L + 0.1, 1.1, 1.5, 'red', 'left')
    engine_stand(-0.4, L + 2.6, 'left')
    bench(3.6, L + 0.1, 6, 'left')
    barrels(8.6, L, 7, 'left')
    shelves(14.6, L, 5.2, 4.3, 'left')
    tires(18.6, L + 0.3, 'left')
    tires(19.9, L + 0.3, 'left')
    stairs(-13, L + 3.2, 'left')
    chest(-7.6, L + 4, 1.2, 1, 'red', 'left', 0.5)
    sign(1.9, 5.4, -W + 0.4, 6.8, 1.36, 'sign', 'left', (0, 0, 1))
    sign(9.3, 3.9, -W + 0.12, 1.5, 1.5, 'nosmoke', 'left', (0, 0, 1))
    sign(-13, 3.7, -W + 0.12, 1.1, 1.1, 'clock', 'left', (0, 0, 1))
    # the right wall
    R = W - 0.95
    bench(-18, R - 0.1, 6.4, 'right')
    chest(-13.6, R - 0.1, 1.1, 1.5, 'red', 'right')
    shelves(-8, R, 5.2, 4.3, 'right')
    shelves(-2, R, 5.2, 3.3, 'right')
    barrels(3, R - 0.7, 8, 'right')
    engine_stand(9, R - 2.4, 'right')
    bench(14, R - 0.1, 6.4, 'right')
    tires(19, R - 0.3, 'right')
    stairs(-14, R - 3.4, 'right')
    sign(1.9, 5.4, W - 0.4, 6.8, 1.36, 'sign', 'right', (0, 0, -1))
    # both ends
    barrels(X0 + 2, 20, 4, 'back')
    chest(X0 + 2.4, -22, 1.1, 1.1, 'red', 'back')
    shelves(30, L, 5.2, 4.3, 'front')
    tires(33.5, 20, 'front')


build()
print(len(quads), 'faces')

# ---- where each face goes in the picture ----
PW, PH, PAD = 2048, 1024, 2


def lay(scale):
    size = []
    for i, (p, _, _, dense, _) in enumerate(quads):
        w = max(np.linalg.norm(p[1] - p[0]), np.linalg.norm(p[2] - p[3])) * scale * dense
        h = max(np.linalg.norm(p[3] - p[0]), np.linalg.norm(p[2] - p[1])) * scale * dense
        w, h = max(2, round(w)), max(2, round(h))
        size.append((i, h, w, True) if h > w else (i, w, h, False))  # lying down
    size.sort(key=lambda s: (-s[2], -s[1]))
    spots, free, y = {}, [], 0  # shelves: [x, y, height]
    for i, w, h, turned in size:
        w = min(w, PW - 2 * PAD)
        for s in free:
            if s[0] + w + 2 * PAD <= PW and h <= s[2]:
                break
        else:
            s = [0, y, h]
            y += h + 2 * PAD
            free.append(s)
            if y > PH:
                return None
        spots[i] = (s[0] + PAD, s[1] + PAD, w, h, turned)
        s[0] += w + 2 * PAD
    return spots


lo, hi = 1, 60
for _ in range(14):
    mid = (lo + hi) / 2
    lo, hi = (mid, hi) if lay(mid) else (lo, mid)
spots = lay(lo)
print('dots a metre:', round(lo, 1))


def corners(i):
    x, y, w, h, turned = spots[i]
    c = [(x, y + h), (x + w, y + h), (x + w, y), (x, y)]
    return [c[3], c[0], c[1], c[2]] if turned else c


# ---- into Blender ----
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.view_settings.view_transform = 'Raw'
bl = lambda p: (p[0], -p[2], p[1])
TEX = os.path.join(work, 'tex')
linear = lambda h: tuple(((int(h[i : i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (1, 3, 5))


def drawn(name, w, h, draw):
    im = Image.new('RGB', (w, h))
    draw(ImageDraw.Draw(im), im)
    f = os.path.join(work, f'hangar-{name}.png')
    im.save(f)
    return f


def font(size):
    for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'):
        if os.path.exists(f):
            return ImageFont.truetype(f, size)
    return ImageFont.load_default(size)


def evening(d, im):
    # the sky just after sunset, with a line of trees and the lights of the field
    a = np.zeros((256, 1024, 3))
    stops = [(0, '#14233f'), (0.45, '#33527d'), (0.72, '#7f8fa8'), (0.86, '#d69a78'), (0.93, '#e8a86c'), (1, '#e8a86c')]
    y = np.linspace(0, 1, 256)
    for c in range(3):
        a[..., c] = np.interp(y, [s[0] for s in stops], [int(s[1][1 + 2 * c : 3 + 2 * c], 16) for s in stops])[:, None]
    x = np.arange(1024)
    hill = 226 - 7 * np.sin(x / 90) - 4 * np.sin(x / 31 + 2)
    a[np.arange(256)[:, None] > hill] = (38, 48, 60)
    tree = 236 - np.abs((x * 0.31) % 9 - 4.5) * 2.4 * (0.6 + 0.5 * np.sin(x / 57)) - 5 * np.sin(x / 40 + 1)
    a[np.arange(256)[:, None] > tree] = (18, 26, 30)
    im.paste(Image.fromarray(a.astype('uint8')))
    for i in range(26):
        X, c = 30 + i * 38 + (i * 53) % 17, ['#ffd9a0', '#ffd9a0', '#7db4ff', '#ff8a5a'][i % 4]
        d.ellipse([X - 2, 245, X + 2, 249], fill=c)


def painted_sign(d, im):
    d.rectangle([0, 0, 1023, 203], fill='#1b2c45')
    d.rectangle([10, 10, 1013, 193], outline='#e9e2d0', width=6)
    f = font(118)
    d.text((512, 100), 'HANGAR 1', font=f, fill='#e9e2d0', anchor='mm')


def no_smoking(d, im):
    d.rectangle([0, 0, 255, 255], fill='#e8e4d8')
    d.ellipse([28, 12, 228, 212], outline='#c8281e', width=20)
    d.rectangle([64, 104, 190, 122], fill='#222')
    d.line([66, 48, 192, 176], fill='#c8281e', width=20)
    d.text((128, 233), 'NO SMOKING', font=font(32), fill='#c8281e', anchor='mm')


def clock(d, im):
    d.rectangle([0, 0, 255, 255], fill='#8e989c')
    d.ellipse([4, 4, 251, 251], fill='#f1eee4', outline='#20262b', width=12)
    for i in range(12):
        a = i / 12 * math.tau
        d.line([128 + math.sin(a) * 94, 128 - math.cos(a) * 94, 128 + math.sin(a) * 108, 128 - math.cos(a) * 108], fill='#20262b', width=8)
    d.line([128, 128, 128 + 34, 128 + 52], fill='#20262b', width=12)
    d.line([128, 128, 128 - 60, 128 - 56], fill='#20262b', width=8)


def pegs(d, im):
    d.rectangle([0, 0, 1023, 255], fill='#b9a27c')
    for i in range(64):
        for j in range(16):
            d.ellipse([i * 16 + 6, j * 16 + 6, i * 16 + 10, j * 16 + 10], fill='#6d5c40')


# name: colour, photo, metres it covers, how strong the photo is, glow
MATS = {
    'sheets': ('#a9b1ab', 'corrugated_iron_02', 3, 0.7, 0),
    'band': ('#2d4a5c', 'corrugated_iron_02', 3, 0.7, 0),
    'stripe': ('#c03a2a', None, 1, 0, 0),
    'roofing': ('#8b9290', 'corrugated_iron', 3, 0.7, 0),
    'leaf': ('#8f9c9d', 'box_profile_metal_sheet', 2.4, 0.7, 0),
    'steel': ('#59656c', 'metal_plate', 2, 0.35, 0),
    'frame': ('#d5d8d2', None, 1, 0, 0),
    'dark': ('#22272b', None, 1, 0, 0),
    'shade': ('#25433c', None, 1, 0, 0),
    'grey': ('#7c8588', 'metal_plate', 1.5, 0.5, 0),
    'white': ('#dad9d0', None, 1, 0, 0),
    'red': ('#b02a20', None, 1, 0, 0),
    'blue': ('#28517c', None, 1, 0, 0),
    'yellow': ('#d59a1c', 'metal_plate', 1.5, 0.4, 0),
    'chrome': ('#a9b0b4', 'metal_plate', 1, 0.4, 0),
    'copper': ('#a8623c', None, 1, 0, 0),
    'burnt': ('#5b4a40', 'metal_plate', 0.7, 0.8, 0),
    'rubber': ('#1d1f20', None, 1, 0, 0),
    'wood': ('#a07d52', 'wood_planks_grey', 2, 0.9, 0),
    'card': ('#a9855a', None, 1, 0, 0),
    'crate': ('#8a6d46', 'wood_planks_grey', 1, 1, 0),
    'apron': ('#5a6068', 'asphalt_02', 5, 0.8, 0),
    'bulb': ('#ffd9a0', None, 1, 0, 6),
    'tube': ('#fff0d2', None, 1, 0, 5),
    'dusk': ('#5c7ba3', None, 1, 0, 0.32),
    'evening': (None, drawn('evening', 1024, 256, evening), 0, 1, 0.75),
    'sign': (None, drawn('sign', 1024, 204, painted_sign), 0, 1, 0),
    'nosmoke': (None, drawn('nosmoke', 256, 256, no_smoking), 0, 1, 0),
    'clock': (None, drawn('clock', 256, 256, clock), 0, 1, 0),
    'pegs': (None, drawn('pegs', 1024, 256, pegs), 0, 1, 0),
    'floor': ('#8d8f8c', 'hangar_concrete_floor', 7, 0.9, 0),
}
targets = []  # the picture nodes that get baked to
glows = []


def material(name):
    colour, photo, size, strong, glow = MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = 0.85
    b.inputs['Specular IOR Level'].default_value = 0.2
    out = None
    if photo:
        n = t.nodes.new('ShaderNodeTexImage')
        f = photo if os.path.isabs(photo) else f'{TEX}/{photo}_diff.jpg'
        n.image = bpy.data.images.load(f)
        uv = t.nodes.new('ShaderNodeUVMap')
        uv.uv_map = 'tile'
        t.links.new(uv.outputs[0], n.inputs[0])
        out = n.outputs[0]
        if colour:  # keep the photo's light and dark, and paint it
            px = np.empty(len(n.image.pixels), 'f4')
            n.image.pixels.foreach_get(px)
            mean = np.clip(px.reshape(-1, 4)[::97, :3], 0, 1) ** 2.2
            grey = t.nodes.new('ShaderNodeRGBToBW')
            t.links.new(out, grey.inputs[0])
            k = t.nodes.new('ShaderNodeMath')
            k.operation = 'MULTIPLY_ADD'
            t.links.new(grey.outputs[0], k.inputs[0])
            k.inputs[1].default_value = strong / float(mean.mean())
            k.inputs[2].default_value = 1 - strong
            mul = t.nodes.new('ShaderNodeVectorMath')
            mul.operation = 'SCALE'
            mul.inputs[0].default_value = linear(colour)
            t.links.new(k.outputs[0], mul.inputs['Scale'])
            out = mul.outputs[0]
    if out:
        t.links.new(out, b.inputs['Base Color'])
    else:
        b.inputs['Base Color'].default_value = (*linear(colour), 1)
    if glow:
        if out:
            t.links.new(out, b.inputs['Emission Color'])
        else:
            b.inputs['Emission Color'].default_value = (*linear(colour), 1)
        b.inputs['Emission Strength'].default_value = glow
        b.inputs['Base Color'].default_value = (0.02, 0.02, 0.02, 1)
        for l in list(b.inputs['Base Color'].links):
            t.links.remove(l)
    n = t.nodes.new('ShaderNodeTexImage')
    uv = t.nodes.new('ShaderNodeUVMap')
    uv.uv_map = 'bake'
    t.links.new(uv.outputs[0], n.inputs[0])
    t.nodes.active = n
    targets.append(n)
    return m


mats = {}


def thing(name, faces):
    """faces: (corners, material, where it is in the picture 0 to 1 with v up, texture turned)"""
    me = bpy.data.meshes.new(name)
    me.from_pydata([bl(c) for f in faces for c in f[0]], [], [tuple(range(i * 4, i * 4 + 4)) for i in range(len(faces))])
    a, b = me.uv_layers.new(name='bake'), me.uv_layers.new(name='tile')
    order = []
    for i, (p, mat, spot, turn) in enumerate(faces):
        if mat not in order:
            order.append(mat)
            mats[mat] = mats.get(mat) or material(mat)
            me.materials.append(mats[mat])
        me.polygons[i].material_index = order.index(mat)
        w, h = np.linalg.norm(p[1] - p[0]), np.linalg.norm(p[3] - p[0])
        s = MATS[mat][2]
        o = rng.random(2) if s and w < 5 else (0, 0) if not s else (p[0][0] / s if abs(p[1][0] - p[0][0]) > 0.1 else p[0][2] / s, p[0][1] / s)
        for j in range(4):
            a.data[i * 4 + j].uv = spot[j]
            u, v = ((0, 0), (1, 0), (1, 1), (0, 1))[j]
            b.data[i * 4 + j].uv = (o[0] + u * w / s, o[1] + v * h / s) if s else (u, v)
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    return o


hall = thing('hall', [(p, m, [(x / PW, 1 - y / PH) for x, y in corners(i)], t) for i, (p, m, _, _, t) in enumerate(quads)])
FX0, FX1, FZ = X0, X1, W
floor = thing('floor', [([np.array(c, float) for c in ((FX0, 0, FZ), (FX1, 0, FZ), (FX1, 0, -FZ), (FX0, 0, -FZ))], 'floor', [(0, 0), (1, 0), (1, 1), (0, 1)], False)])

# lights: warm under every lamp, and what comes in from the evening
for x, z in LAMPS:
    l = bpy.data.lights.new('lamp', 'SPOT')
    l.energy, l.color, l.shadow_soft_size, l.spot_size, l.spot_blend = 5600, (1, 0.7, 0.4), 0.5, 2.0, 0.9
    o = bpy.data.objects.new('lamp', l)
    o.location = bl((x, 11.3, z))
    scene.collection.objects.link(o)
for z, x, w in ((-W + 1, -9.4, 5), (-W + 1, 3.6, 5), (W - 1, -18, 5), (W - 1, 14, 5)):  # over the benches
    l = bpy.data.lights.new('bench', 'AREA')
    l.shape, l.size, l.size_y, l.energy, l.color = 'RECTANGLE', w, 0.2, 190, (1, 0.86, 0.66)
    o = bpy.data.objects.new('bench', l)
    o.location = bl((x, 2.7, z))
    scene.collection.objects.link(o)
l = bpy.data.lights.new('evening', 'AREA')
l.shape, l.size, l.size_y, l.energy, l.color = 'RECTANGLE', 2 * DOOR, DOOR_H, 9000, (0.52, 0.7, 1)
o = bpy.data.objects.new('evening', l)
o.location = bl((X0 - 1, DOOR_H / 2, 0))
from mathutils import Vector

o.rotation_euler = Vector((-1, 0, 0.12)).to_track_quat('Z', 'Y').to_euler()
scene.collection.objects.link(o)
scene.world = bpy.data.worlds.new('w')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (0.02, 0.035, 0.07, 1)

scene.cycles.max_bounces = 5
scene.cycles.sample_clamp_indirect = 4
scene.render.bake.margin = 0


def bake(obj, w, h, kind, times, **passes):
    img = bpy.data.images.new('b', w, h, float_buffer=True)
    for n in targets:
        n.image = img
    for o in scene.objects:
        o.select_set(o == obj)
    bpy.context.view_layer.objects.active = obj
    scene.cycles.samples = times
    b = scene.render.bake
    for k in ('direct', 'indirect', 'color'):
        setattr(b, 'use_pass_' + k, passes.get(k, False))
    obj.data.uv_layers.active = obj.data.uv_layers['bake']
    bpy.ops.object.bake(type=kind, use_clear=True, margin=0)
    a = np.empty(w * h * 4, 'f4')
    img.pixels.foreach_get(a)
    return a.reshape(h, w, 4)[::-1, :, :3].copy()


S = 1 if quick else 4
light = bake(hall, PW, PH, 'DIFFUSE', 10 * S, direct=True, indirect=True)
paint = bake(hall, PW, PH, 'DIFFUSE', 2, color=True)
glow = bake(hall, PW, PH, 'EMIT', 1)
for x, y, w, h, _ in spots.values():  # grain off, one face at a time so nothing leaks into its neighbour
    s = light[y : y + h, x : x + w]
    k = 0.5 if min(w, h) < 5 else 1.6
    light[y : y + h, x : x + w] = cv2.GaussianBlur(np.minimum(s, 6), (0, 0), k, borderType=cv2.BORDER_REPLICATE)
whole = light * paint + glow
# carry each face's edge a little way out, so nothing dark shows along the joins
for x, y, w, h, _ in spots.values():
    a, b = max(0, y - PAD), max(0, x - PAD)
    whole[a : y + h + PAD, b : x + w + PAD] = np.pad(whole[y : y + h, x : x + w], ((y - a, min(PAD, PH - y - h)), (x - b, min(PAD, PW - x - w)), (0, 0)), 'edge')

F = 1024
under = cv2.GaussianBlur(bake(floor, F, F, 'DIFFUSE', 10 * S, direct=True, indirect=True), (0, 0), 2.2)
stone = bake(floor, F, F, 'DIFFUSE', 2, color=True)
fx, fz = np.meshgrid(np.linspace(FX0, FX1, F), np.linspace(-FZ, FZ, F))
from scipy import ndimage

lump = lambda s, seed: ndimage.zoom(np.random.default_rng(seed).random((s, s)), F / s, order=3)[:F, :F]
wear = 0.5 * lump(12, 1) + 0.3 * lump(40, 2) + 0.2 * lump(130, 3)
worn = np.clip((wear - 0.36) * 3.2, 0, 1)
stone *= (0.78 + 0.4 * wear)[..., None]


def line(mask, colour, k=0.9):
    global stone
    stone = stone * (1 - (mask * worn * k)[..., None]) + np.array(linear(colour)) * (mask * worn * k)[..., None]


soft = lambda d, w: np.clip((w - np.abs(d)) / 0.07 + 0.5, 0, 1)  # a stripe w wide each way
line(soft(fz, 0.12) * (fx < 24), '#d9a21e')
line(soft(np.maximum(np.abs(fx - 2) - 17, np.abs(fz) - 15.5), 0.1), '#c9cdc8', 0.7)
for i in range(26):  # oil, mostly where engines stand
    x, z, r = rng.normal(2, 7), rng.choice([-1, 1]) * abs(rng.normal(3.5, 2.5)), rng.uniform(0.2, 1.1)
    spot = np.clip(1.4 - np.hypot(fx - x, (fz - z) * 1.2) / r - (wear - 0.5) * 2, 0, 1)
    stone *= 1 - 0.45 * spot[..., None]
for z in (-9, 9):  # a drain each side
    stone *= 1 - 0.75 * (soft(fz - z, 0.16) * (np.sin(fx * 26) > -0.2))[..., None]
ground = under * stone


def save(a, name, q, scale=1.0):
    a = np.clip(a / scale, 0, 1)
    a = np.where(a < 0.0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - 0.055)
    f = os.path.join(ROOT, f'textures/world/{name}.webp')
    Image.fromarray((a * 255 + 0.5).astype('uint8')).save(f, quality=q, method=6)
    print(name, os.path.getsize(f) // 1024, 'KB')


print('light', light.mean(), 'floor', under.mean(), under.max())
np.savez_compressed(os.path.join(work, 'hangar.npz'), whole=whole.astype('f2'), ground=ground.astype('f2'))
save(whole, 'hangar', 80)
save(ground, 'hangar-floor', 80)

# ---- what shiny things in here reflect: a picture all the way around, from where the plane stands ----
cam = bpy.data.cameras.new('c')
cam.type = 'PANO'
cam.panorama_type = 'EQUIRECTANGULAR'
co = bpy.data.objects.new('c', cam)
co.location = bl((0, 3.5, 0))
co.rotation_euler = (math.pi / 2, 0, -math.pi / 2)  # looks along x, so the middle of the picture is the front wall
scene.collection.objects.link(co)
scene.camera = co
r = scene.render
r.resolution_x, r.resolution_y, r.resolution_percentage = 256, 128, 100
r.image_settings.file_format = 'OPEN_EXR'
r.filepath = os.path.join(work, 'around.exr')
scene.cycles.samples, scene.cycles.use_denoising = 24 * S, True
bpy.ops.render.render(write_still=True)
os.environ['OPENCV_IO_ENABLE_OPENEXR'] = '1'
img = bpy.data.images.load(r.filepath)
a = np.empty(256 * 128 * 4, 'f4')
img.pixels.foreach_get(a)
save(a.reshape(128, 256, 4)[:, :, :3], 'hangar-around', 85, 2.0)  # upside down on purpose: pictures aren't flipped in the game

# ---- the model ----
# A line of JSON with how many corners each group has, then for every face its corners (x, y, z in 1/500 m) and where they are in the picture.
pos, uv, counts = [], [], []
for g in GROUPS:
    mine = [i for i, q in enumerate(quads) if q[2] == g]
    counts.append(len(mine))
    for i in mine:
        for c, (x, y) in zip(quads[i][0], corners(i)):
            pos += [round(v * 500) for v in c]
            uv += [round(x / PW * 65535), round(y / PH * 65535)]
head = json.dumps(dict(zip(GROUPS, counts))).encode()
head += b' ' * (-(len(head) + 4) % 4)
data = len(head).to_bytes(4, 'little') + head + np.array(pos, '<i2').tobytes() + np.array(uv, '<u2').tobytes()
f = os.path.join(ROOT, 'models/hangar.bin.gz')
open(f, 'wb').write(gzip.compress(data, 9, mtime=0))
print('model', os.path.getsize(f) // 1024, 'KB', counts)
