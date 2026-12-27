"""Parts for the years after oil: the open fan, and the small things a hydrogen tank, a battery bay and a folding wing need.

The new propeller engines are in props.py, the new jets in jets.py and the new cockpit in nose.py, beside the old ones.
"""
import math

import numpy as np

import kit
from kit import Part, box, loft, pipe, rod, rot, turn_on
from props import spline

# The open fan, measured in the fan's radius, with the middle of the engine at x = 0 and the way it flies at +x
FAN, FRONT, BACK = 0.62, 0.40, -0.95  # where the blades stand, and where the cover starts and ends
BLADES, STILL = 12, 10


def open_fan():
    skin, bits = Part(), Part()
    ang = np.linspace(-math.pi + 0.001, math.pi - 0.001, 49)
    ring = lambda x, r: np.stack([np.full(len(ang), x), np.cos(ang) * r, np.sin(ang) * r], 1)
    out = spline([-0.95, -0.7, -0.35, 0.0, 0.2, 0.32, 0.40], [0.330, 0.400, 0.462, 0.480, 0.468, 0.448, 0.425])
    lip = [(0.30, 0.372), (0.36, 0.372), (0.392, 0.382), (0.405, 0.400), (0.400, 0.420)]
    prof = lip + [(x, float(out(x))) for x in (0.36, 0.28, 0.16, 0.02, -0.14, -0.30, -0.46, -0.60, -0.72, -0.83, -0.90, -0.95)]
    p, t = loft([ring(x, r) for x, r in prof], closed=False)
    f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    mid = p[t].mean(1) * [0, 1, 1]
    far = t.min(1) > len(ang) * 6
    skin.add(p, t if (f[far] * mid[far]).sum() > 0 else t[:, ::-1], 'skin')

    # the way in, behind the blades: a dark ring round the shaft
    turn_on(bits, [(0.50, 0.325), (0.40, 0.325), (0.25, 0.320)], 'alloy', 36)
    disc(bits, 0.26, 0.375, 'dark', 1)
    # still blades behind the moving ones. They take the swirl out of the air.
    for i in range(STILL):
        turn = rot('x', (i + 0.5) / STILL * 2 * math.pi)
        rings = []
        for u in np.linspace(0, 1, 6):
            r, c = 0.44 + 0.46 * u, 0.20 - 0.075 * u ** 2
            back = 0.12 * u ** 1.6
            a = np.linspace(0, 2 * math.pi, 11)[:-1]
            thick = 0.016 * (1 - 0.5 * u)
            rings.append(np.stack([0.17 - back + np.cos(a) * c / 2, np.full(10, r), np.sin(a) * thick + 0.02 * np.cos(a) * (1 - u)], 1))
        p, t = loft(rings, cap1=True)
        bits.add(p @ turn.T, kit.outward(p, t, np.array([q.mean(0) for q in rings])), 'paint')
        turn_on(bits, [(0.012, 0.001), (0.012, 0.045), (-0.02, 0.055)], 'steel', 10, turn @ [0.17, 0.462, 0], turn @ kit.aim([0, 1, 0]))

    # the hot end
    inner = [(-0.95, 0.327), (-0.88, 0.335), (-0.80, 0.34)]
    turn_in(bits, inner, 'burnt')
    disc(bits, -0.82, 0.34, 'dark', -1)
    n = 72
    a = np.linspace(0, 2 * math.pi, n + 1)[:-1]
    wave = 0.5 - 0.5 * np.cos(a * 12)
    for k, flip in ((1.0, False), (0.98, True)):  # a wavy nozzle, to keep it quiet
        rings = [np.stack([np.full(n, x) - deep * 0.5 * (wave - 0.5), np.cos(a) * (r + deep * (wave - 0.5)) * k, np.sin(a) * (r + deep * (wave - 0.5)) * k], 1)
                 for x, r, deep in ((-0.86, 0.265, 0), (-1.0, 0.255, 0.01), (-1.12, 0.235, 0.05), (-1.20, 0.215, 0.07))]
        p, t = loft(rings)
        t = kit.outward(p, t, np.array([[x, 0, 0] for x in np.linspace(-0.86, -1.2, 8)]))
        bits.add(p, t[:, ::-1] if flip else t, 'burnt')
    turn_on(bits, [(-0.95, 0.15), (-1.10, 0.145), (-1.25, 0.11), (-1.38, 0.04), (-1.41, 0.001)], 'burnt', 20)
    # catches, a drain and a vent each side
    for x in (0.12, -0.10, -0.32, -0.54):
        box(bits, (0.07, 0.012, 0.035), 'steel', (x, -float(out(x)) - 0.001, 0), bevel=0.3)
    box(bits, (0.07, 0.09, 0.014), 'steel', (-0.62, -float(out(-0.62)) - 0.03, 0.05), rot('z', -0.4), bevel=0.3)
    for s in (1, -1):
        t = rot('x', s * 1.2)
        box(bits, (0.13, 0.012, 0.05), 'dark', t @ [0.02, 0.478, 0], t, bevel=0.3)
    b, n = blade(), nose()
    shaded = np.maximum(kit.shade(skin, [bits], 1.0), 0.02)
    return {'jet_open': (skin, np.maximum(shaded, 0.6 * (np.concatenate(skin.pos)[:, 0] < 0.38))), 'jet_open_bits': (bits, kit.shade(bits, [skin], 0.8, 0.06)),
            'fan_open': b, 'nose_open': n}, {'jet_open': {'fan': FAN, 'down': 0, 'front': FRONT, 'back': BACK}}


def disc(part, x, r, mat, way):
    a = np.linspace(0, 2 * math.pi, 33)[:-1]
    pos = np.vstack([[x, 0, 0], np.stack([np.full(32, x), np.cos(a) * r, np.sin(a) * r], 1)])
    tri = np.array([[0, 1 + i, 1 + (i + 1) % 32] for i in range(32)])
    part.add(pos, tri if way > 0 else tri[:, ::-1], mat, np.tile([way, 0, 0], (33, 1)))


def turn_in(part, prof, mat):
    """A round part you look into."""
    p = Part()
    turn_on(p, prof, mat, 36)
    pos, nor, _, tri = p.arrays()
    part.add(pos, tri[:, ::-1], mat, -nor)


def blade():
    """One bare blade, standing up at +y: thin, black and swept back like a scythe, with a metal front edge and a bright tip."""
    part = Part()
    foil = [(0.5, 0.0), (0.43, 0.026), (0.20, 0.046), (-0.10, 0.042), (-0.5, 0.003), (-0.10, -0.020), (0.20, -0.026), (0.43, -0.020)]
    chord = spline([0, 0.15, 0.45, 0.75, 0.92, 1], [0.105, 0.150, 0.215, 0.195, 0.125, 0.030])
    back = spline([0, 0.3, 0.6, 0.85, 1], [0, -0.040, -0.010, 0.090, 0.200])
    us, rings = [0, 0.06, 0.14, 0.26, 0.38, 0.5, 0.62, 0.73, 0.82, 0.90, 0.905, 0.95, 0.985, 1.0], []
    for u in us:
        r, turn = 0.31 + 0.69 * u, 0.42 + 0.72 * u ** 0.8
        c, thick = float(chord(u)), 1.7 - 1.1 * u ** 0.6
        rings.append([[(a * c - float(back(u))) * math.cos(turn) - b * thick * c * math.sin(turn), r, (a * c - float(back(u))) * math.sin(turn) + b * thick * c * math.cos(turn)] for a, b in foil])
    rings = np.array(rings)
    pos, tri = loft(rings, cap1=True)
    tri = kit.outward(pos, tri, rings.mean(1))
    nor = kit.smooth_normals(pos, tri)
    P, rows = len(foil), len(us)
    row = tri.min(1) // P
    body = (tri < P * rows).all(1)
    bright = (row >= us.index(0.905)) | ~body
    metal = np.isin(tri % P, [0, 1, 7]).all(1) & body & ~bright & (row >= 2)
    for keep, mat in ((bright, 'tip'), (metal, 'steel'), (~bright & ~metal, 'blade')):
        used, new = np.unique(tri[keep], return_inverse=True)
        part.add(pos[used], new.reshape(-1, 3), mat, nor[used])
    return part, np.clip(0.45 + 0.9 * (np.concatenate(part.pos)[:, 1] - 0.31) / 0.5, 0.45, 1)


def nose():
    """The cap in front of the open fan, and the drum the blades stand in."""
    part = Part()
    turn_on(part, [(0.40, 0.001), (0.395, 0.03), (0.36, 0.085), (0.29, 0.155), (0.19, 0.225), (0.09, 0.280), (0.055, 0.293)], 'main', 32, sharp=9)
    turn_on(part, [(0.055, 0.293), (0.050, 0.303), (-0.03, 0.325), (-0.11, 0.330), (-0.115, 0.31)], 'steel', 36)
    for i in range(BLADES):  # each blade turns in a cup of its own
        t = rot('x', i / BLADES * 2 * math.pi)
        turn_on(part, [(0.335, 0.001), (0.335, 0.055), (0.322, 0.066), (0.30, 0.070)], 'dark', 12, t @ [-0.03, 0, 0], t @ kit.aim([0, 1, 0]))
    from props import spline as line
    rows, r = [], line([0.055, 0.09, 0.19, 0.29, 0.36, 0.395], [0.293, 0.280, 0.225, 0.155, 0.085, 0.03])
    for i in range(19):  # the white curl
        u = i / 18
        a, x = u * 4.4, 0.36 - 0.27 * u
        w = 0.016 * (0.35 + math.sin(u * math.pi) ** 0.6)
        rows.append([[q, (float(r(q)) + 0.004) * math.cos(a), (float(r(q)) + 0.004) * math.sin(a)] for q in (x + w, x - w)])
    p, t = loft(rows, closed=False)
    f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    part.add(p, t if (f * p[t].mean(1) * [0, 1, 1]).sum() > 0 else t[:, ::-1], 'band')
    return part, np.ones(sum(map(len, part.pos)))


# ---- small parts. Each stands on y = 0, with its front at +x ----
def filler():
    """Where the hydrogen goes in: a round hatch with a cold blue ring."""
    part = Part()
    up = kit.aim([0, 1, 0])
    turn_on(part, [(0.06, 0.001), (0.06, 0.30), (0.045, 0.33)], 'alloy', 24, (0, 0, 0), up)
    turn_on(part, [(0.045, 0.33), (0.055, 0.345), (0.055, 0.44), (0.03, 0.46), (-0.05, 0.47)], 'ice', 24, (0, 0, 0), up)
    for i in range(8):
        a = i / 8 * 2 * math.pi
        turn_on(part, [(0.075, 0.001), (0.075, 0.022), (0.055, 0.026)], 'steel', 6, (math.cos(a) * 0.25, 0, math.sin(a) * 0.25), up)
    box(part, (0.26, 0.03, 0.05), 'steel', (0, 0.075, 0), bevel=0.3)
    return part


def chimney():
    """The mast a hydrogen tank breathes through: 1 high, leaning back."""
    part = Part()
    a = np.linspace(0, 2 * math.pi, 15)[:-1]
    rings = [np.stack([np.cos(a) * c - 0.42 * y, np.full(14, y), np.sin(a) * w], 1) for y, c, w in ((-0.05, 0.30, 0.13), (0.06, 0.22, 0.075), (0.5, 0.17, 0.06), (0.93, 0.15, 0.055), (1.0, 0.14, 0.05))]
    p, t = loft(rings)
    part.add(p, kit.outward(p, t, np.array([q.mean(0) for q in rings])), 'paint')
    rod(part, (-0.40, 0.97, 0), (-0.44, 1.10, 0), 0.05, 'ice', 12, bevel=0.012)
    turn_on(part, [(0.002, 0.001), (0.002, 0.036)], 'dark', 10, (-0.44, 1.10, 0), kit.aim([-0.3, 1, 0]))
    return part


def battery_door():
    """A door over a row of batteries: 1 long and 1 wide, with gills for the heat and a handle at each corner. The open air is at +y."""
    part = Part()
    box(part, (0.96, 0.05, 0.96), 'paint', (0, 0.0, 0), bevel=0.35)
    for i in range(5):
        x = 0.24 - i * 0.12
        box(part, (0.075, 0.03, 0.56), 'dark', (x, 0.018, 0), bevel=0.2)
        box(part, (0.05, 0.012, 0.58), 'alloy', (x + 0.028, 0.045, 0), rot('z', 0.45), bevel=0.3)
    for x in (-0.39, 0.39):
        for z in (-0.39, 0.39):
            turn_on(part, [(0.036, 0.001), (0.036, 0.030), (0.02, 0.038)], 'steel', 10, (x, 0, z), kit.aim([0, 1, 0]))
    box(part, (0.10, 0.012, 0.22), 'tip', (-0.33, 0.026, 0), bevel=0.3)
    return part


def hinge():
    """The hinge of a folding wing tip: 1 long from front to back, with knuckles round a pin."""
    part = Part()
    for i in range(9):
        x = 0.46 - i * 0.115
        rod(part, (x, 0, 0), (x - 0.10, 0, 0), 0.036, 'alloy' if i % 2 else 'steel', 12, bevel=0.008)
        box(part, (0.085, 0.022, 0.11), 'alloy' if i % 2 else 'steel', (x - 0.05, -0.018, 0.055 if i % 2 else -0.055), bevel=0.3)
    return part


def eye():
    """A laser that feels the air ahead: a glass ball in a cup, looking forward."""
    part = Part()
    turn_on(part, [(0.05, 0.62), (0.10, 0.66), (0.02, 0.80), (-0.45, 0.88)], 'steel', 20, sharp=0.6)
    a = np.linspace(0, math.pi / 2, 6)
    turn_on(part, [(0.05 + 0.30 * math.cos(t), max(0.001, 0.62 * math.sin(t))) for t in a], 'glass', 20, sharp=9)
    turn_on(part, [(0.355, 0.001), (0.352, 0.09), (0.33, 0.13)], 'ice', 12, sharp=9)
    return part


def small():
    made = {'later_filler': filler(), 'later_chimney': chimney(), 'later_door': battery_door(), 'later_hinge': hinge(), 'later_eye': eye()}
    return {name: (p, kit.shade(p, (), 0.4, 0.3)) for name, p in made.items()}, {}
