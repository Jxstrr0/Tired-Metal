"""Propeller engines: the cowl round each one, its pipes and vents, the blades and the spinner.

Cowls are measured in the engine's half height, with the front plate at x = 0 and +z pointing away from the body.
Blades are measured in the propeller's radius.
"""
import math

import numpy as np

import kit
from kit import Part, aim, box, loft, pipe, rod, rot, smax, smin, turn_on

LONG = 9.0  # how long a cowl is drawn. The game stretches everything behind RIGID to fit the wing.
RIGID = 3.6


def spline(xs, ys):
    from scipy.interpolate import PchipInterpolator
    f = PchipInterpolator(xs, ys)
    return lambda x: f(np.clip(x, xs[0], xs[-1]))


def tube(p, mid, high, wide, front, back, power=2.3):
    """Roughly how far each point is outside a long shape. mid, high and wide depend on the distance back."""
    d = -p[:, 0]
    y, z = p[:, 1] - mid(d), p[:, 2]
    h, w = high(d), wide(d)
    k = (np.abs(y / h) ** power + np.abs(z / w) ** power) ** (1 / power)
    side = (k - 1) * np.minimum(h, w) * (0.55 + 0.45 * np.clip(k, 0, 1.5))
    return smax(smax(side, front - d, 0.09), d - back, 0.12)


COWLS = {
    # the T-80: a fat oval cowl breathing through a wide mouth under the spinner
    't80': {
        'mid': ([0, 0.6, 1.6, 3, 5, 7, 9], [-0.02, -0.05, -0.10, -0.08, 0.05, 0.28, 0.52]),
        'high': ([0, 0.35, 1.2, 2.4, 3.8, 5.6, 7.4, 9], [0.55, 0.66, 0.86, 0.98, 0.98, 0.82, 0.48, 0.10]),
        'wide': ([0, 0.35, 1.2, 2.4, 3.8, 5.6, 7.4, 9], [0.55, 0.64, 0.78, 0.86, 0.86, 0.74, 0.44, 0.08]),
        'chin': {'y': -0.80, 'h': 0.27, 'w': 0.56, 'long': 3.4, 'front': -0.16, 'smile': 0.32},
        'pipe': 'side', 'triangles': 2300,
    },
    # the old piston: a wide flat cowl with two cheeks to breathe through
    'piston': {
        'mid': ([0, 0.6, 1.6, 3, 5, 7, 9], [-0.02, -0.04, -0.06, -0.04, 0.08, 0.30, 0.52]),
        'high': ([0, 0.3, 1.1, 2.4, 3.8, 5.6, 7.4, 9], [0.50, 0.62, 0.78, 0.84, 0.82, 0.68, 0.40, 0.09]),
        'wide': ([0, 0.3, 1.1, 2.4, 3.8, 5.6, 7.4, 9], [0.80, 0.98, 1.14, 1.18, 1.08, 0.82, 0.44, 0.08]),
        'cheeks': {'z': 0.62, 'y': 0.0, 'h': 0.27, 'w': 0.24}, 'pipe': 'both', 'triangles': 2100,
    },
    # the Q-90: slim and smooth, with a small round mouth
    'q90': {
        'mid': ([0, 0.6, 1.6, 3, 5, 7, 9], [-0.02, -0.06, -0.12, -0.10, 0.04, 0.28, 0.52]),
        'high': ([0, 0.35, 1.2, 2.4, 3.8, 5.6, 7.4, 9], [0.52, 0.62, 0.82, 0.95, 0.96, 0.80, 0.46, 0.09]),
        'wide': ([0, 0.35, 1.2, 2.4, 3.8, 5.6, 7.4, 9], [0.52, 0.60, 0.72, 0.80, 0.80, 0.70, 0.42, 0.08]),
        'chin': {'y': -0.80, 'h': 0.25, 'w': 0.36, 'long': 4.2, 'front': 0.05, 'smile': 0.12},
        'pipe': 'side', 'triangles': 2300,
    },
    # the hybrid: a sharp little cowl, a slot to breathe and cooling fins
    'hybrid': {
        'mid': ([0, 0.6, 1.6, 3, 5, 7, 9], [-0.02, -0.04, -0.06, -0.04, 0.08, 0.30, 0.52]),
        'high': ([0, 0.35, 1.2, 2.4, 3.8, 5.6, 7.4, 9], [0.50, 0.60, 0.77, 0.88, 0.88, 0.74, 0.42, 0.08]),
        'wide': ([0, 0.35, 1.2, 2.4, 3.8, 5.6, 7.4, 9], [0.50, 0.60, 0.76, 0.86, 0.84, 0.70, 0.40, 0.07]),
        'chin': {'y': -0.74, 'h': 0.17, 'w': 0.50, 'long': 3.0, 'front': 0.12, 'smile': 0.28},
        'pipe': None, 'triangles': 2100,
    },
    # the E-20: a motor hardly bigger than a barrel, so the cover is slim and round, with a small slot to cool it
    'cell': {
        'mid': ([0, 0.6, 1.6, 3, 5, 7, 9], [-0.02, -0.02, -0.02, 0.02, 0.16, 0.36, 0.54]),
        'high': ([0, 0.35, 1.2, 2.4, 3.8, 5.6, 7.4, 9], [0.50, 0.57, 0.66, 0.70, 0.66, 0.52, 0.31, 0.07]),
        'wide': ([0, 0.35, 1.2, 2.4, 3.8, 5.6, 7.4, 9], [0.50, 0.57, 0.66, 0.70, 0.66, 0.52, 0.31, 0.07]),
        'chin': {'y': -0.58, 'h': 0.12, 'w': 0.40, 'long': 2.6, 'front': 0.30, 'smile': 0.34},
        'pipe': None, 'triangles': 1900,
    },
    # the E-60: thinner again, one long needle
    'solid': {
        'mid': ([0, 0.6, 1.6, 3, 5, 7, 9], [-0.02, -0.02, 0.0, 0.06, 0.20, 0.40, 0.56]),
        'high': ([0, 0.35, 1.2, 2.4, 3.8, 5.6, 7.4, 9], [0.50, 0.545, 0.58, 0.58, 0.53, 0.42, 0.26, 0.05]),
        'wide': ([0, 0.35, 1.2, 2.4, 3.8, 5.6, 7.4, 9], [0.50, 0.545, 0.59, 0.60, 0.55, 0.43, 0.26, 0.05]),
        'pipe': None, 'triangles': 1700,
    },
    # the C-40: fuel cells make a lot of gentle heat, so it breathes through a radiator as big as the engine
    'hydro': {
        'mid': ([0, 0.6, 1.6, 3, 5, 7, 9], [-0.02, -0.06, -0.12, -0.14, 0.0, 0.26, 0.50]),
        'high': ([0, 0.35, 1.2, 2.4, 3.8, 5.6, 7.4, 9], [0.52, 0.62, 0.82, 0.98, 1.04, 0.92, 0.56, 0.12]),
        'wide': ([0, 0.35, 1.2, 2.4, 3.8, 5.6, 7.4, 9], [0.52, 0.62, 0.80, 0.94, 0.98, 0.86, 0.52, 0.10]),
        'chin': {'y': -0.86, 'h': 0.34, 'w': 0.66, 'long': 5.4, 'front': 0.02, 'smile': 0.10},
        'pipe': None, 'triangles': 2500,
    },
}
LATER = ('cell', 'solid', 'hydro')  # these go in the file for the years after oil


def cowl(name):
    c = COWLS[name]
    mid, high, wide = (spline(*c[k]) for k in ('mid', 'high', 'wide'))

    def field(p):
        f = tube(p, mid, high, wide, 0, LONG)
        if 'chin' in c:
            k = c['chin']
            q = p.copy()
            q[:, 1] -= k['smile'] * p[:, 2] ** 2  # the mouth curves up round the cowl, like a smile
            y = lambda d: k['y'] + 0.10 * np.clip(d / k['long'], 0, 1) ** 1.5
            grow = lambda d: np.clip(1.06 - 0.12 * np.clip((0.3 - d) / 0.5, 0, 1) ** 2, 0, 9) * (1 - np.clip(d / k['long'], 0, 1) ** 2.2 * 0.75)
            lip = tube(q, y, lambda d: k['h'] * grow(d), lambda d: k['w'] * grow(d), k['front'], k['long'], 2.6)
            f = smin(f, lip, 0.16)
            hole = tube(q, lambda d: k['y'] + 0 * d, lambda d: 0 * d + k['h'] * 0.74, lambda d: 0 * d + k['w'] * 0.86, k['front'] - 1, 1.3, 2.6)
            f = smax(f, -hole, 0.035)
        if 'cheeks' in c:
            k = c['cheeks']
            for s in (1, -1):
                q = p.copy()
                q[:, 2] -= s * k['z']
                f = smax(f, -tube(q, lambda d: k['y'] + 0 * d, lambda d: 0 * d + k['h'], lambda d: 0 * d + k['w'], -1, 0.9, 2.4), 0.05)
        if c['pipe']:  # a hollow in the side for the exhaust to come out of
            for s in ((1, -1) if c['pipe'] == 'both' else (1,)):
                q = (p - exhaust_at(c, s)[0]) @ aim(exhaust_at(c, s)[1])
                r = np.linalg.norm(q[:, 1:] / [1.15, 1], axis=1)
                f = smax(f, -smax(r - 0.235, np.abs(q[:, 0] + 0.1) - 0.55, 0.05), 0.06)
        return f

    skin, bits = Part(), Part()
    pos, tri, nor = kit.carve(field, (-LONG - 0.1, -1.35, -1.3), (0.3, 1.15, 1.3), 0.034, c['triangles'])
    skin.add(pos, tri, 'skin', nor)

    # ---- what's inside the mouth, the pipes, and small things bolted on ----
    if 'chin' in c:
        k = c['chin']
        for i in range(5):  # a grille across the mouth
            z = (i - 2) * k['w'] * 0.32
            rod(bits, (-0.62, k['y'] - k['h'] * 0.8 + k['smile'] * z * z, z), (-0.62, k['y'] + k['h'] * 0.8 + k['smile'] * z * z, z), 0.018, 'steel', 6)
    if 'cheeks' in c:
        k = c['cheeks']
        for s in (1, -1):  # the cylinders, with their cooling fins
            for i in range(5):
                box(bits, (0.05, k['h'] * 1.9, k['w'] * 1.9), 'alloy', (-0.36 - i * 0.085, 0, s * k['z']), bevel=0.2)
    if c['pipe']:
        for s in ((1, -1) if c['pipe'] == 'both' else (1,)):
            at, way = exhaust_at(c, s)
            turn_on(bits, [(0.30, 0.165), (-0.44, 0.183), (-0.50, 0.175), (-0.50, 0.150)], 'burnt', 18, at, aim(way))
            turn_on(bits, [(-0.50, 0.150), (0.0, 0.148), (0.0, 0.001)], 'dark', 18, at, aim(way))
    else:
        for i in range(7):
            box(bits, (0.62, 0.028, 0.05), 'dark', (-2.1, 0.34 - i * 0.085, wide(2.1) * 0.985 - 0.02 * abs(i - 3) ** 1.3), bevel=0.3)
    if name == 'hydro':  # two cold pipes along the outside, and slats for the warm air to leave by
        for y in (0.42, 0.56):
            pipe(bits, [(-d, y - 0.03 * d, wide(d) * 0.90 * math.sqrt(max(0.1, 1 - ((y - 0.03 * d - mid(d)) / high(d)) ** 2)) + 0.05) for d in (1.0, 1.8, 2.8, 3.8, 4.8)], 0.035, 'ice', 7)
        for i in range(6):
            box(bits, (0.10, 0.03, 0.9), 'dark', (-3.9 - i * 0.19, mid(3.9 + i * 0.19) - high(3.9 + i * 0.19) * 0.985, 0), rot('z', 0.6), bevel=0.3)
    if name in ('cell', 'solid'):  # the thick orange cable every electric plane has
        pipe(bits, [(-d, mid(d) + high(d) * 0.80, wide(d) * 0.62 + 0.015) for d in (1.1, 1.6, 2.2, 2.8, 3.4)], 0.03, 'tip', 7)
    x = -2.9  # a drain mast and the oil cooler's flap underneath
    under = lambda d, z=0.0: mid(d) - high(d)
    box(bits, (0.16, 0.20, 0.022), 'steel', (-5.0, under(5.0) - 0.06, 0.14), rot('z', -0.35), bevel=0.3)
    # the plate behind the spinner
    turn_on(bits, [(0.012, 0.001), (0.012, 0.49), (-0.03, 0.50)], 'dark', 32, (0, -0.02, 0))
    skin_open = kit.shade(skin, [bits], 1.4)
    return {f'cowl_{name}': (skin, skin_open), f'cowl_{name}_bits': (bits, kit.shade(bits, [skin], 1.0, 0.05))}, \
           {f'cowl_{name}': {'long': LONG, 'rigid': RIGID}}


def exhaust_at(c, s):
    d = 2.75
    y = 0.20
    wide = float(spline(*c['wide'])(d))
    return np.array([-d, y, s * wide * 0.985]), np.array([math.cos(0.42), 0.08, -s * math.sin(0.42)])


# ---- blades ----
BLADES = {
    # chord and sweep along the blade, how many colours, and its thickness
    'paddle': {'chord': ([0.10, 0.2, 0.42, 0.7, 0.9, 1], [0.062, 0.088, 0.158, 0.182, 0.172, 0.140]),
               'back': ([0, 1], [0, 0]), 'end': 0.035, 'twist': (1.12, 0.36), 'boot': 0.42},
    'scimitar': {'chord': ([0.10, 0.2, 0.42, 0.7, 0.88, 1], [0.060, 0.090, 0.190, 0.196, 0.140, 0.050]),
                 'back': ([0, 0.35, 0.7, 0.9, 1], [0, -0.030, 0.005, 0.080, 0.150]), 'end': 0.02, 'twist': (1.12, 0.36), 'boot': 0.45},
    # wide and curved like a sail, to turn slowly and hardly make a sound
    'sail': {'chord': ([0.10, 0.2, 0.42, 0.7, 0.88, 1], [0.062, 0.105, 0.235, 0.262, 0.200, 0.060]),
             'back': ([0, 0.35, 0.7, 0.9, 1], [0, -0.050, -0.010, 0.095, 0.200]), 'end': 0.02, 'twist': (1.16, 0.42), 'boot': 0.36},
}


def blade(kind):
    b, part = BLADES[kind], Part()
    chord, back = spline(*b['chord']), spline(*b['back'])
    n = 9  # points along each side

    def ring(y, end=1.0):
        u = (y - 0.1) / 0.9
        c = float(chord(y)) * end
        tw = b['twist'][0] + (b['twist'][1] - b['twist'][0]) * u ** 0.75
        root = np.clip(1 - (y - 0.1) / 0.13, 0, 1) ** 1.5  # round where it plugs into the hub, thin and flat further out
        t = (0.30 * root + (0.17 - 0.115 * u ** 0.7) * (1 - root))
        x = (1 - np.cos(np.arange(n + 1) / n * math.pi)) / 2
        foil = 5 * (0.2969 * np.sqrt(x) - 0.126 * x - 0.3516 * x ** 2 + 0.2843 * x ** 3 - 0.1036 * x ** 4)
        round_ = np.sqrt(np.maximum(0, 0.25 - (x - 0.5) ** 2)) * 1.0
        half = (foil * t * (1 - root) + round_ * root) * c
        lift = 0.035 * 4 * x * (1 - x) * c * (1 - root)
        p = (0.5 - x) * c - float(back(u)) + (0.15 * c * (1 - root) if kind == 'paddle' else 0)
        over, under = np.stack([p, lift + half], 1), np.stack([p, lift - half], 1)[1:-1][::-1]
        q = np.vstack([over, under])
        return np.stack([q[:, 1] * math.cos(tw) + q[:, 0] * math.sin(tw), np.full(len(q), y), q[:, 0] * math.cos(tw) - q[:, 1] * math.sin(tw)], 1)

    e = b['end']
    spans = [('boot', [0.10, 0.14, 0.19, 0.25, 0.32, b['boot']]), ('blade', [b['boot'], 0.52, 0.62, 0.72, 0.80, 0.855]),
             ('band', [0.855, 0.885]), ('tip', [0.885, 0.92, 1 - e])]
    ends = [(1 - e * (1 - math.sin(a)), math.cos(a) * 0.96 + 0.04) for a in (0.35, 0.7, 1.05, 1.35, 1.52)]
    # shade it as one smooth blade, then colour it in lengths
    ys = [y for _, l in spans for y in l]
    rings = [ring(y) for y in ys] + [ring(min(y, 1), k) for y, k in ends]
    pos, tri = loft(rings, flip=True, cap1=True)
    nor = kit.smooth_normals(*loft([r for i, r in enumerate(rings) if i == 0 or not np.allclose(r, rings[i - 1])], flip=True))
    P = len(rings[0])
    where, k = [], -1
    for i, r in enumerate(rings):
        k += 0 if i and np.allclose(r, rings[i - 1]) else 1
        where.append(k)
    full = np.concatenate([nor[w * P:(w + 1) * P] for w in where])
    full = np.vstack([full, np.tile([0, 1.0, 0], (P + 1, 1))])
    face = np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]])
    area = np.linalg.norm(face, axis=1) > 1e-12
    if (face[area] * full[tri[area]].mean(1)).sum() < 0:
        tri = tri[:, ::-1]
    mats = [m for m, l in spans for _ in l] + ['tip'] * (len(ends) + 1)
    start = 0
    for i, m in enumerate(mats):
        count = P if i < len(rings) else P + 1
        part.mat.append(np.full(count, kit.MATS.index(m)))
        start += count
    part.pos.append(pos), part.nor.append(full / np.maximum(1e-9, np.linalg.norm(full, axis=1, keepdims=True))), part.tri.append(tri[area])
    return part


def spinner(blades):
    """The pointed cap, with a collar where each blade goes in. Measured in the engine's half height."""
    part = Part()
    prof = [(1.08, 0.001), (1.07, 0.04), (1.02, 0.11), (0.92, 0.20), (0.78, 0.29), (0.58, 0.375), (0.38, 0.43), (0.12, 0.465), (-0.02, 0.475)]
    turn_on(part, prof, 'main', 32, sharp=9)
    turn_on(part, [(-0.02, 0.475), (-0.03, 0.487), (-0.075, 0.487), (-0.085, 0.47), (-0.085, 0.3)], 'steel', 32)
    r = 0.13 if blades <= 4 else 0.095
    for i in range(blades):
        t = rot('x', i / blades * 2 * math.pi)
        turn_on(part, [(0.475, 0.001), (0.475, r), (0.455, r * 1.12), (0.36, r * 1.2)], 'dark', 14, t @ [0.17, 0, 0], t @ aim([0, 1, 0]))
    return part


def blades():
    parts = {}
    for kind in BLADES:
        b = blade(kind)
        parts[f'blade_{kind}'] = (b, np.ones(sum(map(len, b.pos))))
    for n in (3, 4, 5, 6, 7, 8):
        s = spinner(n)
        parts[f'spinner_{n}'] = (s, np.clip(kit.shade(s, (), 0.3) * 1.05, 0, 1))
    return parts, {}
