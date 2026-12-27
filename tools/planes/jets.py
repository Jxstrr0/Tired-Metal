"""Jet engines: the cover, everything you can see down both ends, one fan blade and the fan's nose.

Measured in the fan's radius, with the middle of the cover at x = 0, the way in at +x, and up at +y.
"""
import math

import numpy as np

import kit
from kit import Part, box, loft, rot, turn_on

E = 0.001  # the covers are cut open along the bottom by this much, so the paint has somewhere to start and end

# long: how long the cover is (the same as `long` in ENGINE_LOOK, src/view/plane/shape.js)
# flat: how much the bottom of the way in is squashed. droop: how far it hangs. teeth: wavy edges that quiet the noise
JETS = {
    # the first jets: a long thin tube, with a star-shaped mixer down the back
    'jet1': {'long': 5.4, 'thin': True, 'blades': 28, 'flat': 0, 'droop': 0.03, 'nose': 0.40},
    # the first big fans: squashed underneath to clear the ground
    'fan2': {'long': 3.1, 'blades': 26, 'flat': 0.13, 'droop': 0.05, 'nose': 0.50},
    # quieter: teeth on both edges and wide black blades
    'fan3': {'long': 2.6, 'blades': 20, 'flat': 0, 'droop': 0.05, 'nose': 0.62, 'teeth': 14, 'black': True},
    # the biggest fan in the shortest cover
    'gear4': {'long': 2.1, 'blades': 16, 'flat': 0, 'droop': 0.04, 'nose': 0.66, 'black': True},
    # hydrogen: a longer cover, to warm the cold fuel before it burns, and a frosted pipe down each side
    'hydrojet': {'long': 2.5, 'blades': 18, 'flat': 0, 'droop': 0.05, 'nose': 0.70, 'black': True, 'pipes': True},
    # no fire in it at all: a very cold electric motor turning a few big blades in a short ring
    'cold': {'long': 1.7, 'blades': 12, 'flat': 0, 'droop': 0.03, 'nose': 0.62, 'black': True, 'cool': True},
}
LATER = ('hydrojet', 'cold')  # these go in the file for the years after oil
THIN = ([0.035, 0.08, 0.18, 0.40, 0.65, 0.85, 1], [1.085, 1.13, 1.18, 1.20, 1.15, 0.99, 0.80])
WIDE = ([0.035, 0.08, 0.20, 0.42, 0.65, 0.85, 1], [1.120, 1.165, 1.215, 1.225, 1.17, 1.04, 0.90])
FAN = 0.17  # where the fan sits, as a share of the cover's length


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def cover(c):
    """Gives a function that turns [share of the length, radius] and an angle into a point on this engine."""
    long = c['long']

    def at(u, r, a, tooth=1.0):
        front = smooth(1 - u / 0.42)
        x, y, z = long * (0.5 - u) + 0.05 * np.cos(a) * smooth(1 - u / 0.15), np.cos(a) * r, np.sin(a) * r
        low = smooth(-np.cos(a) * 1.5)
        y = y * (1 - c['flat'] * front * low) - c['droop'] * front
        z = z * (1 + c['flat'] * 0.35 * front * smooth(np.sin(np.abs(a)) * 1.2))
        if 'teeth' in c:
            wave = np.abs((a / (2 * math.pi) * c['teeth']) % 1 - 0.5) * 2
            x = x - 0.15 * tooth * smooth((u - 0.86) / 0.14) * (smooth(wave) - 0.5)
        return np.stack([x * np.ones_like(a), y, z], -1)

    return at


def lip(r_in, r_out, back, n):
    """The rounded front edge, from inside to outside: [distance back, radius]."""
    mid = r_in + (r_out - r_in) * 0.42
    a = np.linspace(-1, 1, n) * math.pi / 2
    return [(back * (1 - math.cos(t)) , mid + math.sin(t) * ((r_out - mid) if t > 0 else (mid - r_in))) for t in a]


def engine(name):
    c = JETS[name]
    long, thin = c['long'], c.get('thin')
    at = cover(c)
    from props import spline
    out = spline(*(THIN if thin else WIDE))
    skin, bits = Part(), Part()
    sides = c['teeth'] * 4 if 'teeth' in c else 48
    ang = np.linspace(-math.pi + E, math.pi - E, sides + 1)

    # ---- the cover: from just inside the mouth, round the lip, and back to the edge ----
    start = 0.035
    prof = [(0.10, 0.955), (0.065, 0.945)] + lip(0.945, float(out(start)), start, 8) + \
           [(u, float(out(u))) for u in (0.055, 0.085, 0.14, 0.22, 0.32, 0.45, 0.58, 0.70, 0.80, 0.88, 0.94, 0.975, 1)]
    p, t = loft([at(u, r, ang) for u, r in prof], closed=False)
    skin.add(p, facing(p, t, prof, sides + 1), 'skin')
    edge = float(out(1))
    inner = [(1, edge - 0.004), (0.96, edge + 0.005), (0.88, edge + 0.035), (0.80, edge + 0.05)]
    p, t = loft([at(u, r, ang) for u, r in inner], closed=False)
    bits.add(p, facing(p, t, inner, sides + 1, inward=True), 'alloy' if c.get('cool') else 'burnt')
    # little fins that tidy the air over the wing
    if not thin:
        for s in (1, -1):
            fin(skin, at, out, s * 0.92)

    fins = 0 if thin else sum(len(q) for q in skin.pos[-6:])

    # ---- down the front ----
    x = lambda u: long * (0.5 - u)
    down = lambda u: -c['droop'] * float(smooth(1 - u / 0.42))
    ring = np.linspace(0, 2 * math.pi, 41)[:-1]
    duct = [(0.095, 0.956), (0.13, 0.968), (FAN + 0.02, 0.985), (FAN + 0.30 / long, 0.985)]
    p, t = loft([at(u, r, ring) for u, r in duct])
    bits.add(p, facing(p, t, duct, 40, inward=True), 'alloy')
    plate(bits, x(FAN) - 0.30, 0.99, 'dark', 1, down(FAN))
    for i in range(24):  # still blades behind the fan
        box(bits, (0.16, 0.66, 0.018), 'dark', rot('x', i / 24 * 2 * math.pi) @ [0, 0.62, 0] + [x(FAN) - 0.24, down(FAN), 0], rot('x', i / 24 * 2 * math.pi) @ rot('y', 0.5), bevel=0)

    # ---- down the back ----
    if thin:
        plate(bits, x(0.80), 0.86, 'dark', -1)
        star = []
        for u, deep in ((0.80, 0.02), (0.86, 0.10), (0.915, 0.17)):  # the mixer: hot and cold air fold together
            a = np.linspace(0, 2 * math.pi, 73)[:-1]
            r = 0.55 + deep * np.cos(a * 12)
            star.append(np.stack([np.full(72, x(u)), np.cos(a) * r, np.sin(a) * r], 1))
        p, t = loft(star)
        t = facing(p, t, [(0.80, 1), (0.86, 1), (0.915, 1)], 72)
        bits.add(p, t, 'burnt')
        bits.add(p * [1, 0.985, 0.985], t[:, ::-1], 'burnt')
        turn_on(bits, [(x(0.80), 0.36), (x(0.88), 0.34), (x(0.95), 0.22), (x(1.0), 0.09), (x(1.015), 0.001)], 'burnt', 20)
    elif c.get('cool'):
        plate(bits, x(0.62), edge + 0.055, 'dark', -1)
        for i in range(9):  # still blades that straighten the air
            t = rot('x', i / 9 * 2 * math.pi)
            box(bits, (0.42, 0.56, 0.03), 'paint', t @ [0, 0.64, 0] + [x(0.80), 0, 0], t @ rot('y', 0.10), bevel=0.3)
        turn_on(bits, [(x(0.60), 0.40), (x(0.80), 0.40), (x(0.93), 0.375)], 'paint', 32)
        turn_on(bits, [(x(0.93), 0.375), (x(0.935), 0.388), (x(0.975), 0.375), (x(0.98), 0.36)], 'ice', 32)
        turn_on(bits, [(x(0.98), 0.36), (x(1.12), 0.28), (x(1.27), 0.13), (x(1.34), 0.03), (x(1.345), 0.001)], 'paint', 28)
    else:
        plate(bits, x(0.80), edge + 0.055, 'dark', -1)
        hot = [(0.80, 0.735), (0.90, 0.72), (1.0, 0.665), (1.09, 0.585), (1.165, 0.505)]
        n = 14 if 'teeth' in c else 1
        a = np.linspace(0, 2 * math.pi, 57 if n > 1 else 37)[:-1]
        wave = np.abs((a / (2 * math.pi) * n) % 1 - 0.5) * 2 if n > 1 else 0 * a
        k = lambda u: 0.09 * float(smooth((u - 1.0) / 0.165))
        for some, mat in ((hot[:3], 'steel'), (hot[2:], 'burnt')):
            rings = [np.stack([x(u) - k(u) * (smooth(wave) - 0.5) * (n > 1), np.cos(a) * r, np.sin(a) * r], 1) for u, r in some]
            p, t = loft(rings)
            bits.add(p, facing(p, t, some, len(a)), mat)
        back = [(1.165, 0.500), (1.08, 0.52), (1.02, 0.53)]
        rings = [np.stack([x(u) - k(u) * (smooth(wave) - 0.5) * (n > 1), np.cos(a) * r, np.sin(a) * r], 1) for u, r in back]
        p, t = loft(rings)
        bits.add(p, facing(p, t, back, len(a), inward=True), 'burnt')
        turn_on(bits, [(x(0.985), 0.733 - 0.052), (x(0.99), 0.69), (x(1.0), 0.685)], 'steel', 36)  # a band round the join
        plate(bits, x(1.03), 0.53, 'dark', -1)
        turn_on(bits, [(x(1.03), 0.33), (x(1.12), 0.325), (x(1.20), 0.27), (x(1.28), 0.15), (x(1.33), 0.04), (x(1.335), 0.001)], 'burnt', 20)

    if c.get('pipes'):
        from kit import pipe
        for s in (1, -1):  # the cold pipes, in blue so nobody grabs one
            some = [at(u, float(out(u)) + (0.028 if 0.28 < u < 0.86 else -0.02), np.array([s * 1.02]))[0] for u in (0.25, 0.29, 0.36, 0.46, 0.58, 0.70, 0.80, 0.85, 0.89)]
            pipe(bits, some, 0.034, 'ice', 8)
            for u in (0.40, 0.55, 0.70):
                q = at(u, float(out(u)) + 0.02, np.array([s * 1.02]))[0]
                box(bits, (0.05, 0.05, 0.13), 'steel', q, rot('x', s * 1.02), bevel=0.3)
    # ---- small things bolted on ----
    under = float(out(0.55))
    box(bits, (0.10, 0.11, 0.018), 'steel', (x(0.62), -float(out(0.62)) - 0.035, 0.07), rot('z', -0.4), bevel=0.3)
    for u in (0.36, 0.46, 0.56, 0.66, 0.76):  # the catches that hold the doors shut
        slope = math.atan2(float(out(u + 0.02)) - float(out(u - 0.02)), 0.04 * long)
        y = at(u, float(out(u)), np.array([math.pi - E]))[0][1]
        box(bits, (0.10, 0.012, 0.045), 'steel', (x(u), y - 0.002, 0), rot('z', -slope), bevel=0.3)
    for s in (1, -1):  # a vent each side
        q = at(0.28, float(out(0.28)), np.array([s * 1.15]))[0]
        box(bits, (0.15, 0.012, 0.055), 'dark', q, rot('x', s * 1.15), bevel=0.3)

    open_ = np.maximum(kit.shade(skin, [bits], 1.6), 0.02)
    open_[len(open_) - fins:] = 0.9
    parts = {f'jet_{name}': (skin, open_),
             f'jet_{name}_bits': (bits, kit.shade(bits, [skin], 1.3, 0.04)),
             f'fan_{name}': blade(c), f'nose_{name}': nose(c)}
    return parts, {f'jet_{name}': {'fan': round(long * (0.5 - FAN), 4), 'down': round(down(FAN), 4)}}


def facing(p, t, prof, row, inward=False):
    """Turns the triangles of a tube so they face out, or in."""
    face = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    # look at a stretch that runs lengthwise, where 'out' is easy to tell
    long = np.argmax([abs(prof[i + 1][0] - prof[i][0]) for i in range(len(prof) - 1)])
    some = (t.min(1) >= long * row) & (t.max(1) < (long + 2) * row)
    mid = p[t].mean(1) * [0, 1, 1]
    out = (face[some] * mid[some]).sum() > 0
    return t if out != inward else t[:, ::-1]


def plate(part, x, r, mat, way, y=0.0):
    a = np.linspace(0, 2 * math.pi, 33)[:-1]
    pos = np.vstack([[x, y, 0], np.stack([np.full(32, x), np.cos(a) * r + y, np.sin(a) * r], 1)])
    tri = np.array([[0, 1 + i, 1 + (i + 1) % 32] for i in range(32)])
    part.add(pos, tri if way > 0 else tri[:, ::-1], mat, np.tile([way, 0, 0], (33, 1)))


def fin(part, at, out, a):
    """A thin swept fin standing on the cover at angle a."""
    us, high = np.linspace(0.20, 0.44, 5), [0.0, 0.055, 0.10, 0.135, 0.125]
    side = np.array([0, -math.sin(a), math.cos(a)]) * 0.007
    up = np.array([0, math.cos(a), math.sin(a)])
    foot = np.array([at(u, float(out(u)), np.array([a]))[0] - up * 0.01 for u in us])
    top = foot + np.outer(np.array(high) + 0.01, up) + np.outer(np.array(high), [-0.25, 0, 0])
    for s in (1, -1):
        p, t = loft([foot + side * s, top + side * s * 0.4], closed=False)
        f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]).sum(0)
        part.add(p, t if f @ side * s > 0 else t[:, ::-1], 'skin')
    back = np.array([foot[-1] + side, foot[-1] - side, top[-1] - side * 0.4, top[-1] + side * 0.4])
    f = np.cross(back[1] - back[0], back[2] - back[0])
    t = np.array([[0, 1, 2], [0, 2, 3]])
    part.add(back, t if f[0] < 0 else t[:, ::-1], 'skin')


def blade(c):
    """One fan blade, standing up at +y, with the fan's middle at x = 0. Newer ones are wide, swept and black with a metal front edge."""
    black = c.get('black')
    wide = 1.75 * 2 * math.pi / c['blades']
    part, rings = Part(), []
    us = np.linspace(0, 1, 9)
    foil = [(0.5, 0.0), (0.42, 0.030), (0.10, 0.045), (-0.5, 0.004), (0.10, -0.028), (0.42, -0.022)]  # along and through, front first
    for u in us:
        r = 0.24 + (0.968 - 0.24) * u
        turn = 0.30 + 0.80 * u ** 0.9
        chord = wide * (0.40 + 0.46 * u - 0.05 * u ** 6)
        sweep = (-0.13 * math.sin(u * math.pi) + 0.10 * u ** 3) if black else -0.05 * math.sin(u * math.pi)
        thick = 1.5 - 0.9 * u
        ring = []
        for along, through in foil:
            a, b = along * chord, (through * thick + 0.05 * (1 - (along * 2) ** 2)) * chord
            ring.append([a * math.cos(turn) - b * math.sin(turn) + sweep * 0.6, r, a * math.sin(turn) + b * math.cos(turn)])
        rings.append(ring)
    rings = np.array(rings)
    pos, tri = loft(rings, cap1=True)
    mid = rings.mean(1)
    tri = kit.outward(pos, tri, mid)
    nor = kit.smooth_normals(pos, tri)
    if not black:
        part.add(pos, tri, 'steel', nor)
    else:  # the front edge has its own points, in metal
        metal = np.isin(tri % 6, [0, 1, 5]).all(1) & (tri < 54).all(1)
        for keep, mat in ((metal, 'steel'), (~metal, 'blade')):
            used, new = np.unique(tri[keep], return_inverse=True)
            part.add(pos[used], new.reshape(-1, 3), mat, nor[used])
    p = np.concatenate(part.pos)
    return part, np.clip(0.30 + 0.75 * (p[:, 1] - 0.24) / 0.5, 0.3, 1)


def nose(c):
    """The spinner, with the white curl that shows the ground crew it's turning."""
    n, part = c['nose'], Part()
    prof = [(n, 0.001), (n * 0.985, 0.025), (n * 0.93, 0.065), (n * 0.78, 0.125), (n * 0.55, 0.19), (n * 0.25, 0.25), (-0.02, 0.285), (-0.14, 0.30)]
    turn_on(part, prof, 'blade', 28, sharp=9)
    from props import spline
    r = spline([q[0] for q in prof][::-1], [q[1] for q in prof][::-1])
    rows, m = [], 22
    for i in range(m + 1):
        u = i / m
        a, x = u * 4.6, n * (0.90 - 0.62 * u)
        w = 0.022 * (0.35 + math.sin(u * math.pi) ** 0.6)
        rows.append([[q, (float(r(q)) + 0.004) * math.cos(a), (float(r(q)) + 0.004) * math.sin(a)] for q in (x + w, x - w)])
    p, t = loft(rows, closed=False)
    f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    part.add(p, t if (f * p[t].mean(1) * [0, 1, 1]).sum() > 0 else t[:, ::-1], 'band')
    return part, np.ones(sum(map(len, part.pos)))
