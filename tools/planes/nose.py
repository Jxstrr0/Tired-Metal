"""The front of the body: skin with real window openings, frames, glass, and the cockpit you can see through it.

Everything is in body radii, with the tip of the nose at x = 0 and the plane stretching away toward -x.
"""
import math

import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

import kit
from kit import Part, box, loft, pipe, rod, rot

# Windows on the right side, front to back: corners as [angle round the cockpit's middle, height], anticlockwise
# from the lower front. The left side is a mirror image. post: where the crack hunt looks for a cracked window post.
DECKS = {
    'dials': {
        'axis': 1.66,
        'panes': [
            [(0.075, 0.385), (0.60, 0.415), (0.585, 0.725), (0.095, 0.735)],
            [(0.715, 0.425), (1.10, 0.455), (1.10, 0.715), (0.70, 0.725)],
            [(1.215, 0.465), (1.60, 0.50), (1.44, 0.71), (1.215, 0.715)],
        ],
        'round': 0.055, 'rim': 0.024, 'wipers': 1,
    },
    'glass': {
        'axis': 1.86,
        'panes': [
            [(0.07, 0.40), (0.60, 0.44), (0.56, 0.755), (0.085, 0.77)],
            [(0.70, 0.45), (1.12, 0.485), (1.10, 0.735), (0.665, 0.755)],
            [(1.225, 0.495), (1.66, 0.53), (1.40, 0.725), (1.21, 0.732)],
        ],
        'round': 0.06, 'rim': 0.02, 'wipers': 1,
    },
    'wire': {
        'axis': 2.0,
        'panes': [
            [(0.06, 0.41), (0.68, 0.45), (0.60, 0.80), (0.075, 0.82)],
            [(0.76, 0.46), (1.62, 0.55), (1.20, 0.755), (0.675, 0.795)],
        ],
        'round': 0.075, 'rim': 0.016, 'wipers': 1,
    },
    # one pilot in the middle, behind two big curved panes and a slim one each side
    'solo': {
        'axis': 2.35,
        'panes': [
            [(0.045, 0.40), (0.98, 0.45), (0.80, 0.80), (0.055, 0.83)],
            [(1.06, 0.475), (1.62, 0.55), (1.30, 0.715), (0.90, 0.785)],
        ],
        'round': 0.085, 'rim': 0.013, 'wipers': 1, 'seats': (0.0,),
    },
}
AROUND, ALONG = 0.8, 3.4  # stretches (angle, w) so distances on the flat sheet are close to real ones


class Nose:
    def __init__(self, shape):
        self.long, self.rings = shape['long'], np.array(shape['rings'])

    def section(self, w):
        w = np.clip(np.asarray(w, float), 0, 1) * (len(self.rings) - 1)
        i = np.minimum(w.astype(int), len(self.rings) - 2)
        k = (w - i)[..., None]
        return self.rings[i] * (1 - k) + self.rings[i + 1] * k

    def at(self, w, a):
        c, h, wide = np.moveaxis(self.section(w), -1, 0)
        return np.stack([-np.asarray(w, float) ** 2 * self.long, c + np.cos(a) * h, np.sin(a) * wide], -1)

    def normal(self, w, a):
        w, a = np.broadcast_arrays(np.asarray(w, float), np.asarray(a, float))
        e, w1 = 0.004, np.clip(w, 0.03, 0.99)
        n = np.cross(self.at(w1, a + e) - self.at(w1, a - e), self.at(w1 + e, a) - self.at(w1 - e, a))
        n = -n / np.linalg.norm(n, axis=-1, keepdims=True)
        n[w < 0.012] = [1, 0, 0]
        out = self.at(w1, a) - np.stack([-w1 ** 2 * self.long, self.section(w1)[..., 0], 0 * w1], -1)
        return n * np.sign((n * out).sum(-1) + 1e-9)[..., None]

    def look(self, axis, az, y):
        """Where a level line from the cockpit's middle, in direction az at height y, comes out through the skin: (w, angle)."""
        lo, hi = 0.0, 4.0
        for _ in range(48):
            t = (lo + hi) / 2
            x, z = -axis + t * math.cos(az), t * math.sin(az)
            if x >= 0:
                hi = t
                continue
            c, h, wide = self.section(min(1, math.sqrt(-x / self.long)))
            if ((y - c) / h) ** 2 + (z / wide) ** 2 < 1:
                lo = t
            else:
                hi = t
        x, z = -axis + lo * math.cos(az), lo * math.sin(az)
        w = min(1, math.sqrt(max(0, -x) / self.long))
        c, h, wide = self.section(w)
        return w, math.atan2(z / wide, (y - c) / h)


def rounded(corners, r, step=0.08, curve=5):
    """A polygon with round corners and evenly spaced points."""
    c, out = np.array(corners, float), []
    n = len(c)
    for i in range(n):
        p, a, b = c[i], c[i - 1] - c[i], c[(i + 1) % n] - c[i]
        a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
        half = math.acos(np.clip(a @ b, -1, 1)) / 2
        m = p + (a + b) / np.linalg.norm(a + b) * r / math.sin(half)
        s, e = p + a * r / math.tan(half) - m, p + b * r / math.tan(half) - m
        t0, t1 = math.atan2(s[1], s[0]), math.atan2(e[1], e[0])
        d = (t1 - t0 + math.pi) % (2 * math.pi) - math.pi
        out.append([m + r * np.array([math.cos(t0 + d * k / curve), math.sin(t0 + d * k / curve)]) for k in range(curve + 1)])
    full = []
    for i in range(n):
        full += out[i]
        a, b = out[i][-1], out[(i + 1) % n][0]
        k = int(np.linalg.norm(b - a) / step)
        full += [a + (b - a) * j / (k + 1) for j in range(1, k + 1)]
    return np.array(full)


def grow(loop, d):
    """Moves an anticlockwise loop outward by d."""
    t = np.roll(loop, -1, 0) - np.roll(loop, 1, 0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    return loop + np.stack([t[:, 1], -t[:, 0]], 1) * d


def holds(loop, pts):
    x, y = pts[:, 0], pts[:, 1]
    a, b = loop, np.roll(loop, -1, 0)
    hit = np.zeros(len(pts), bool)
    for (x0, y0), (x1, y1) in zip(a, b):
        cross = (y0 > y) != (y1 > y)
        hit ^= cross & (x < (x1 - x0) * (y - y0) / ((y1 - y0) or 1e-12) + x0)
    return hit


def near(loop, pts):
    a, b = loop, np.roll(loop, -1, 0)
    d = np.full(len(pts), 9.0)
    for p, q in zip(a, b):
        t = np.clip(((pts - p) @ (q - p)) / ((q - p) @ (q - p)), 0, 1)
        d = np.minimum(d, np.linalg.norm(pts - p - t[:, None] * (q - p), axis=1))
    return d


def fill(points, loops):
    """Triangles over a cloud of flat points, keeping the loops as edges."""
    edges, o = [], len(points)
    for l in loops:
        edges += [(o + i, o + (i + 1) % len(l)) for i in range(len(l))]
        o += len(l)
    pts = np.vstack([points, *loops]) if loops else points
    v, _, f, *_ = delaunay_2d_cdt([Vector(p) for p in pts], edges, [], 0, 1e-6)
    return np.array([p[:] for p in v]), np.array(f)


def make(shape, deck):
    nose, look = Nose(shape), DECKS[deck]
    flat = lambda w, a: np.stack([np.asarray(a) * AROUND, np.asarray(w) * ALONG], -1)
    unflat = lambda p: (p[:, 1] / ALONG, p[:, 0] / AROUND)
    skin, glass, trim = Part(), Part(), Part()

    # ---- window outlines ----
    R0 = 0.72
    loops = []
    for pane in look['panes']:
        inner = rounded([(az * R0, y) for az, y in pane], look['round'])
        rings = {'glass': inner, 'lip': grow(inner, look['rim'] * 0.4), 'edge': grow(inner, look['rim'])}
        loops.append({k: np.array([nose.look(look['axis'], x / R0, y) for x, y in v]) for k, v in rings.items()})

    # ---- skin ----
    grid = []
    rows = 26
    for i in range(rows + 1):
        w = i / rows
        n = 24
        for j in range(n + 1):
            grid.append((w, math.pi * j / n))
    grid = flat(*np.array(grid).T)
    outs = [flat(l['edge'][:, 0], l['edge'][:, 1]) for l in loops]
    keep = np.ones(len(grid), bool)
    for q in outs:
        keep &= ~holds(q, grid) & (near(q, grid) > 0.045)
    v, f = fill(grid[keep], outs)
    mid = v[f].mean(1)
    ok = np.ones(len(f), bool)
    for q in outs:
        ok &= ~holds(q, mid)
    f = f[ok]
    w, a = unflat(v)
    pos, nor = nose.at(w, a), nose.normal(w, a)
    mirror = np.array([1, 1, -1])
    for s in (1, -1):
        m = np.array([1, 1, s])
        skin.add(pos * m, facing(pos * m, f, nor * m), 'skin', nor * m)

    # ---- the lining inside, so you don't see out through the far wall ----
    sparse = np.array([(p, q) for p in np.linspace(0.40, 1, 9) for q in np.linspace(0, math.pi, 13)])
    sparse = flat(*sparse.T)
    clear = np.ones(len(sparse), bool)
    for q in outs:
        clear &= ~holds(q, sparse) & (near(q, sparse) > 0.09)
    v, back = fill(sparse[clear], outs)
    mid = v[back].mean(1)
    back = back[~np.any([holds(q, mid) for q in outs], axis=0)]
    w, a = unflat(v)
    nor = nose.normal(w, a)
    inside = nose.at(w, a) - nor * 0.035
    for s in (1, -1):
        m = np.array([1, 1, s])
        trim.add(inside * m, facing(inside * m, back, -nor * m), 'cabin', -nor * m)

    # ---- frames and glass ----
    for l in loops:
        ring = {k: (nose.at(q[:, 0], q[:, 1]), nose.normal(q[:, 0], q[:, 1])) for k, q in l.items()}
        out = ring['edge'][0] - ring['glass'][0]
        out /= np.linalg.norm(out, axis=1, keepdims=True)
        up = 0.007
        ep, en = ring['edge']
        lp, ln = ring['lip']
        gp, gn = ring['glass']
        strips = [
            ([ep - en * 0.003, ep + en * up * 0.8], [out, out], 'steel'),
            ([ep + en * up * 0.8, lp + ln * up], [en, ln], 'steel'),
            ([lp + ln * up, gp - gn * 0.004], [ln * 0.7 - out * 0.7, ln * 0.5 - out * 0.9], 'steel'),
            ([gp - gn * 0.004, gp - gn * 0.012], [-out, -out], 'rubber'),
            ([gp - gn * 0.012, ep - en * 0.036], [-out, -out], 'cabin'),
        ]
        q = flat(l['glass'][:, 0], l['glass'][:, 1])
        lo, hi = q.min(0), q.max(0)
        inner = np.stack(np.meshgrid(np.arange(lo[0], hi[0], 0.075), np.arange(lo[1], hi[1], 0.075)), -1).reshape(-1, 2)
        inner = inner[holds(q, inner) & (near(q, inner) > 0.03)]
        gv, gf = fill(inner, [q])
        gf = gf[holds(q, gv[gf].mean(1))]
        gw, ga = unflat(gv)
        p, n = nose.at(gw, ga), nose.normal(gw, ga)
        flatn = n.mean(0) / np.linalg.norm(n.mean(0))
        n = n * 0.45 + flatn * 0.55  # panes are flatter than the skin, so each one catches its own piece of sky
        p = p - nose.normal(gw, ga) * 0.008
        for s in (1, -1):
            m = np.array([1, 1, s])
            for rows2, ns, mat in strips:
                sp, st = loft([r * m for r in rows2])
                sn = np.concatenate([k * m for k in ns])
                trim.add(sp, facing(sp, st, sn), mat, sn)
            glass.add(p * m, facing(p * m, gf, n * m), 'glass', n * m)

    cockpit(trim, nose, look)
    if look['wipers']:
        for s in (1, -1):
            wiper(trim, nose, look, s)
    shell = [skin]
    post = [(look['panes'][0][1][0] + look['panes'][1][0][0]) / 2, 0.56]
    w, a = nose.look(look['axis'], *post)
    about = {'post': [round(-w * w * nose.long, 4), round(a, 4)]}
    open_trim = kit.shade(trim, shell, 0.9, 0.12)
    return {f'nose_{deck}': (skin, np.ones(sum(map(len, skin.pos)))), f'glass_{deck}': (glass, np.ones(sum(map(len, glass.pos)))),
            f'cockpit_{deck}': (trim, open_trim)}, {f'nose_{deck}': about}


def facing(pos, tri, nor):
    f = np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]])
    bad = (f * nor[tri].mean(1)).sum(1) < 0
    tri = tri.copy()
    tri[bad] = tri[bad][:, ::-1]
    return tri


def cockpit(part, nose, look):
    """A shelf over the instruments, two seats, two yokes and the wall behind."""
    ax = look['axis']
    front = nose.look(ax, 0.3, 0.42)[0] ** 2 * nose.long  # how far back the glass starts
    c, h, wide = nose.section(math.sqrt((front + 0.35) / nose.long))
    half = wide * math.sqrt(max(0.05, 1 - ((0.36 - c) / h) ** 2)) - 0.05
    # the shelf, curving down at its back edge
    rows = []
    for u, y in ((0.02, 0.335), (0.2, 0.375), (0.36, 0.385), (0.42, 0.36), (0.43, 0.30), (0.42, 0.0)):
        x = front + u
        c, h, wide = nose.section(math.sqrt(x / nose.long))
        half = wide * math.sqrt(max(0.02, 1 - (max(0, y - c) / h) ** 2)) - 0.045
        rows.append([[-x, y + 0.012 * math.cos(k * math.pi), k * half] for k in np.linspace(-1, 1, 13)])
    p, t = loft(rows, closed=False)
    n = kit.smooth_normals(p, t)
    if n[len(rows[0])][1] < 0:
        t = t[:, ::-1]
    part.add(p, t, 'cabin')
    seat_x = -(ax + 0.42)
    for z in look.get('seats', (-0.34, 0.34)):
        box(part, (0.40, 0.10, 0.36), 'seat', (seat_x + 0.12, 0.02, z), bevel=0.3)
        box(part, (0.10, 0.56, 0.35), 'seat', (seat_x - 0.10, 0.30, z), rot('z', 0.18), bevel=0.35)
        box(part, (0.085, 0.15, 0.21), 'cloth', (seat_x - 0.155, 0.655, z), rot('z', 0.14), bevel=0.35)
        yx = seat_x + 0.44
        rod(part, (yx + 0.16, 0.10, z), (yx, 0.24, z), 0.014, 'dark', 6)
        pipe(part, [(yx, 0.33, z - 0.10), (yx, 0.25, z - 0.09), (yx, 0.235, z), (yx, 0.25, z + 0.09), (yx, 0.33, z + 0.10)], 0.014, 'dark', 6)
    # the wall behind, with a door in it
    x = nose.long * 0.985
    c, h, wide = nose.section(math.sqrt(x / nose.long))
    ang = np.linspace(-1.75, 1.75, 21)
    rim = np.stack([np.full(21, -x), c + np.cos(ang) * (h - 0.03), np.sin(ang) * (wide - 0.03)], 1)
    p = np.vstack([[[-x, 0, 0]], rim])
    t = [[0, i, i + 1] for i in range(1, 21)]
    n = np.tile([1.0, 0, 0], (22, 1))
    part.add(p, facing(p, np.array(t), n), 'cabin', n)
    box(part, (0.02, 1.0, 0.42), 'seat', (-x + 0.02, 0.2, 0), bevel=0.2)


def wiper(part, nose, look, side):
    def on(az, y, off):
        w, a = nose.look(look['axis'], az, y)
        p, n = nose.at(np.array([w]), np.array([a]))[0], nose.normal(np.array([w]), np.array([a]))[0]
        return (p + n * off) * [1, 1, side]
    low = look['panes'][0][0][1]
    az0 = 0.36
    pivot, tip = on(az0, low - 0.055, 0.02), on(0.20, low + 0.135, 0.016)
    rod(part, on(az0, low - 0.055, -0.005), on(az0, low - 0.055, 0.03), 0.016, 'dark', 8)
    pipe(part, [pivot, on(0.29, low + 0.03, 0.026), tip], 0.0065, 'dark', 5)
    pipe(part, [on(0.13, low + 0.05, 0.010), on(0.20, low + 0.135, 0.010), on(0.27, low + 0.215, 0.010)], 0.0075, 'rubber', 5)
