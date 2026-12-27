"""Tools shared by the scripts that make the plane parts in Blender.

A Part is a list of points with a normal, a material and how shaded each one is (0 in a corner, 1 in the open).
save() packs every part into one small file that src/view/plane/models.js reads.
"""
import gzip
import json
import math

import bpy  # noqa: F401  (loads Blender, which mathutils needs)
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# The same names, in the same order, as INKS in src/view/plane/models.js.
MATS = ['skin', 'glass', 'steel', 'chrome', 'paint', 'rubber', 'dark', 'burnt', 'main', 'blade', 'tip', 'band',
        'boot', 'cabin', 'seat', 'dial', 'lamp', 'alloy', 'brass', 'red', 'cloth', 'primer', 'ice']


class Part:
    def __init__(self):
        self.pos, self.nor, self.mat, self.tri = [], [], [], []

    def add(self, pos, tri, mat, nor=None):
        """Adds a piece. Without normals, it's shaded smooth across the piece."""
        pos, tri = np.asarray(pos, float), np.asarray(tri, int).reshape(-1, 3)
        nor = smooth_normals(pos, tri) if nor is None else np.asarray(nor, float)
        o = sum(len(p) for p in self.pos)
        self.pos.append(pos)
        self.nor.append(nor / np.maximum(1e-9, np.linalg.norm(nor, axis=1, keepdims=True)))
        self.mat.append(np.full(len(pos), MATS.index(mat)))
        self.tri.append(tri + o)
        return self

    def join(self, other, move=(0, 0, 0), turn=None, scale=(1, 1, 1)):
        pos, nor, mat, tri = other.arrays()
        turn, scale = np.eye(3) if turn is None else np.asarray(turn), np.asarray(scale, float)
        pos, nor = (pos * scale) @ turn.T + np.asarray(move), (nor / scale) @ turn.T
        if np.prod(scale) < 0:
            tri = tri[:, ::-1]
        o = sum(len(p) for p in self.pos)
        self.pos.append(pos)
        self.nor.append(nor / np.maximum(1e-9, np.linalg.norm(nor, axis=1, keepdims=True)))
        self.mat.append(mat)
        self.tri.append(tri + o)
        return self

    def arrays(self):
        return (np.concatenate(self.pos), np.concatenate(self.nor), np.concatenate(self.mat), np.concatenate(self.tri))


def smooth_normals(pos, tri):
    n = np.zeros_like(pos)
    a, b, c = pos[tri[:, 0]], pos[tri[:, 1]], pos[tri[:, 2]]
    face = np.cross(b - a, c - a)
    for k in range(3):
        np.add.at(n, tri[:, k], face)
    return n


def rot(axis, a):
    c, s = math.cos(a), math.sin(a)
    return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]],
                     'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[axis])


# ---- shapes ----
def loft(rings, closed=True, flip=False, cap0=False, cap1=False):
    """Skin over rings of points, each ring the same length. Gives points and triangles."""
    rings = np.asarray(rings, float)
    R, P = rings.shape[:2]
    tri = []
    for i in range(R - 1):
        for j in range(P if closed else P - 1):
            a, b = i * P + j, i * P + (j + 1) % P
            tri += [[a, a + P, b], [b, a + P, b + P]]
    pos = rings.reshape(-1, 3)
    for on, i, back in ((cap0, 0, False), (cap1, R - 1, True)):
        if on:
            o = len(pos)
            pos = np.vstack([pos, rings[i].mean(0), rings[i]])
            tri += [[o, o + 1 + (j if back else (j + 1) % P), o + 1 + ((j + 1) % P if back else j)] for j in range(P)]
            tri[-P:] = [t[::-1] for t in tri[-P:]]
    tri = np.array(tri)
    return pos, tri[:, ::-1] if flip else tri


def turned(profile, sides=24, sharp=0.5):
    """A round part along x from [x, radius] points, going from front (+x) to back. Edges sharper than `sharp` stay crisp."""
    prof = [tuple(p) for p in profile]
    groups, cur = [], [prof[0]]
    for i in range(1, len(prof)):
        cur.append(prof[i])
        if i + 1 < len(prof):
            a = math.atan2(prof[i][1] - prof[i - 1][1], prof[i][0] - prof[i - 1][0])
            b = math.atan2(prof[i + 1][1] - prof[i][1], prof[i + 1][0] - prof[i][0])
            if abs((b - a + math.pi) % (2 * math.pi) - math.pi) > sharp:
                groups.append(cur)
                cur = [prof[i]]
    groups.append(cur)
    P, N, T, o = [], [], [], 0
    ang = np.arange(sides) / sides * 2 * math.pi
    for g in groups:
        g = np.array(g, float)
        d = np.gradient(g, axis=0) if len(g) > 2 else np.repeat(g[1:] - g[:1], 2, 0)
        nx, nr = d[:, 1], -d[:, 0]  # outward when going backwards along x
        ring = [np.stack([np.full(sides, x), np.cos(ang) * r, np.sin(ang) * r], 1) for x, r in g]
        p, t = loft(ring)
        n = np.concatenate([np.stack([np.full(sides, a), np.cos(ang) * b, np.sin(ang) * b], 1) for a, b in zip(nx, nr)])
        face = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
        if (face * n[t].mean(1)).sum() < 0:
            t = t[:, ::-1]
        good = np.linalg.norm(np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]), axis=1) > 1e-10
        P.append(p), N.append(n), T.append(t[good] + o)
        o += len(p)
    return np.concatenate(P), np.concatenate(T), np.concatenate(N)


def turn_on(part, profile, mat, sides=24, move=(0, 0, 0), turn=None, sharp=0.5):
    p, t, n = turned(profile, sides, sharp)
    turn = np.eye(3) if turn is None else np.asarray(turn)
    part.add(p @ turn.T + np.asarray(move), t, mat, n @ turn.T)


def aim(d):
    """Turns +x to point along d."""
    x = np.asarray(d, float) / np.linalg.norm(d)
    up = np.array([0, 0, 1.0]) if abs(x[2]) < 0.9 else np.array([0, 1.0, 0])
    y = np.cross(up, x)
    y /= np.linalg.norm(y)
    return np.stack([x, y, np.cross(x, y)], 1)


def rod(part, a, b, r, mat, sides=10, r2=None, bevel=0.0):
    """A rod from a to b with closed ends, and bevelled ones if asked."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    n, r2 = np.linalg.norm(b - a), r if r2 is None else r2
    e = bevel or 0
    prof = [(n, 1e-5), (n, r2 - e), (n - e, r2), (e, r), (0, r - e), (0, 1e-5)] if e else \
        [(n, 1e-5), (n, r2), (0, r), (0, 1e-5)]
    turn_on(part, prof, mat, sides, a, aim(b - a))


def pipe(part, points, r, mat, sides=6):
    """A bent hose through some points."""
    pts = np.asarray(points, float)
    d = np.gradient(pts, axis=0)
    rings = []
    ang = np.arange(sides) / sides * 2 * math.pi
    for p, t in zip(pts, d):
        m = aim(t)
        rings.append(p + np.cos(ang)[:, None] * m[:, 1] * r + np.sin(ang)[:, None] * m[:, 2] * r)
    p, t = loft(rings, flip=True)
    part.add(p, outward(p, t, pts), mat)


def outward(p, t, spine):
    """Flips triangles that face the middle line."""
    face = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    mid = p[t].mean(1)
    near = spine[np.argmin(((mid[:, None] - spine[None]) ** 2).sum(-1), 1)]
    return t[:, ::-1] if (face * (mid - near)).sum() < 0 else t


def box(part, size, mat, move=(0, 0, 0), turn=None, bevel=0.12):
    """A box with softened edges. bevel: share of the smallest side."""
    s = np.asarray(size, float) / 2
    e = s.min() * 2 * bevel
    turn = np.eye(3) if turn is None else np.asarray(turn)
    P, N, T = [], [], []

    def quad(q, n):
        o = len(P)
        P.extend(q), N.extend(n)
        f = np.cross(np.subtract(q[1], q[0]), np.subtract(q[2], q[0]))
        T.extend([[o, o + 1, o + 2], [o, o + 2, o + 3]] if np.dot(f, np.mean(n, 0)) > 0 else [[o, o + 2, o + 1], [o, o + 3, o + 2]])

    def corner(ax, sg, u, v, su, sv):
        c = np.zeros(3)
        c[ax], c[u], c[v] = sg * s[ax], su * (s[u] - e), sv * (s[v] - e)
        return c

    for ax in range(3):
        u, v = (ax + 1) % 3, (ax + 2) % 3
        for sg in (-1, 1):
            n = np.zeros(3)
            n[ax] = sg
            quad([corner(ax, sg, u, v, a, b) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [n] * 4)
    for ax in range(3):  # the edges along ax
        u, v = (ax + 1) % 3, (ax + 2) % 3
        for a in (-1, 1):
            for b in (-1, 1):
                nu, nv = np.zeros(3), np.zeros(3)
                nu[u], nv[v] = a, b
                pu = lambda k: np.eye(3)[ax] * k * (s[ax] - e) + np.eye(3)[u] * a * s[u] + np.eye(3)[v] * b * (s[v] - e)
                pv = lambda k: np.eye(3)[ax] * k * (s[ax] - e) + np.eye(3)[u] * a * (s[u] - e) + np.eye(3)[v] * b * s[v]
                quad([pu(-1), pu(1), pv(1), pv(-1)], [nu, nu, nv, nv])
    for a in (-1, 1):
        for b in (-1, 1):
            for c in (-1, 1):
                sg = np.array([a, b, c], float)
                q = [(s - e) * sg + np.eye(3)[k] * sg * e for k in range(3)]
                o = len(P)
                P.extend(q), N.extend([np.eye(3)[k] * sg for k in range(3)])
                T.append([o, o + 1, o + 2] if a * b * c > 0 else [o, o + 2, o + 1])
    part.add(np.array(P) @ turn.T + np.asarray(move), T, mat, np.array(N) @ turn.T)


# ---- smooth blended shapes: a function that says how far outside the shape a point is ----
def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def carve(field, lo, hi, step, triangles):
    """Turns such a function into a mesh, thins it out with Blender, and takes the shading from the function itself."""
    from skimage.measure import marching_cubes
    lo, hi = np.array(lo, float), np.array(hi, float)
    n = np.ceil((hi - lo) / step).astype(int) + 1
    ax = [lo[k] + np.arange(n[k]) * step for k in range(3)]
    grid = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    v, f, *_ = marching_cubes(field(grid.reshape(-1, 3)).reshape(n), 0)
    pos, tri = thin(v * step + lo, f, triangles)
    e = step * 0.5
    nor = np.stack([field(pos + np.eye(3)[k] * e) - field(pos - np.eye(3)[k] * e) for k in range(3)], 1)
    face = np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]])
    if (face * nor[tri].mean(1)).sum() < 0:
        tri = tri[:, ::-1]
    return pos, tri, nor


def thin(pos, tri, count):
    if len(tri) <= count:
        return pos, tri
    me = bpy.data.meshes.new('thin')
    me.from_pydata(pos.tolist(), [], tri.tolist())
    o = bpy.data.objects.new('thin', me)
    bpy.context.collection.objects.link(o)
    mod = o.modifiers.new('d', 'DECIMATE')
    mod.ratio = count / len(tri)
    mod.use_collapse_triangulate = True
    out = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    out.calc_loop_triangles()
    p = np.array([v.co[:] for v in out.vertices])
    t = np.array([q.vertices[:] for q in out.loop_triangles])
    bpy.data.objects.remove(o)
    return p, t


# ---- shading and saving ----
RAYS = 72


def shade(part, around=(), reach=1.0, floor=0.0):
    """How open each point is to the sky and its surroundings, from rays sent out in every direction."""
    pos, nor, _, tri = part.arrays()
    P, T = [pos], [tri]
    for o in around:
        p, _, _, t = o.arrays()
        T.append(t + sum(len(q) for q in P))
        P.append(p)
    tree = BVHTree.FromPolygons(np.concatenate(P).tolist(), np.concatenate(T).tolist())
    i = np.arange(RAYS) + 0.5
    r, a = np.sqrt(i / RAYS), i * 2.399963
    local = np.stack([np.sqrt(1 - i / RAYS), r * np.cos(a), r * np.sin(a)], 1)  # more rays straight out
    out = np.empty(len(pos))
    for k in range(len(pos)):
        d = local @ aim(nor[k]).T
        s = Vector(pos[k] + nor[k] * reach * 0.004)
        seen = 0.0
        for q in d:
            hit = tree.ray_cast(s, Vector(q), reach)
            seen += 1 if hit[0] is None else (hit[3] / reach) ** 1.5
        out[k] = seen / RAYS
    return np.clip(floor + (1 - floor) * out, 0, 1)


def weld(pos, nor, mat, open_, tri):
    """Joins points that are the same, and drops flat triangles."""
    key = np.round(np.column_stack([pos * 20000, nor * 60, mat]), 0).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    tri = inv.reshape(-1)[tri]
    tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
    return pos[first], nor[first], mat[first], open_[first], tri


def steps(columns, size):
    """Each number as the step from the one before it, with all the low bytes first. It zips to about half the size."""
    d = np.diff(columns, axis=0, prepend=0).T.reshape(-1) & (65535 if size == 2 else 255)
    return np.concatenate([(d >> (8 * k)) & 255 for k in range(size)]).astype('u1')


def tidy(pos, nor, mat, open_, tri):
    """Numbers the points in the order the triangles use them, which zips better and draws faster."""
    left = np.arange(len(tri))
    order = np.lexsort((tri.min(1), left * 0))
    tri = tri[order]
    _, first = np.unique(tri.reshape(-1), return_index=True)
    used = tri.reshape(-1)[np.sort(first)]
    new = np.full(len(pos), -1)
    new[used] = np.arange(len(used))
    return pos[used], nor[used], mat[used], open_[used], new[tri]


def save(path, parts, about):
    """parts: name -> (Part, how open each point is). The file is a header in JSON, then packed numbers."""
    head, body, at = {}, [], 0

    def put(a):
        nonlocal at
        b = a.tobytes()
        b += b'\0' * (-len(b) % 4)
        body.append(b)
        at += len(b)

    for name, (part, open_) in parts.items():
        pos, nor, mat, tri = part.arrays()
        pos, nor, mat, open_, tri = weld(pos, nor, mat, open_, tri)
        pos, nor, mat, open_, tri = tidy(pos, nor, mat, open_, tri)
        lo, size = pos.min(0), np.maximum(np.ptp(pos, axis=0), 1e-9)
        head[name] = {'at': at, 'points': len(pos), 'corners': len(tri) * 3,
                      'lo': [round(float(v), 6) for v in lo], 'size': [round(float(v), 6) for v in size]}
        if about.get(name):
            head[name]['about'] = about[name]
        put(steps(np.round((pos - lo) / size * 16383).astype(np.int64), 2))
        put(steps(np.round(nor * 127).astype(np.int64), 1))
        put(steps(np.column_stack([mat, np.round(open_ * 63) * 4]).astype(np.int64), 1))
        put(steps(tri.reshape(-1, 1).astype(np.int64), 2))
        print(f'  {name}: {len(pos)} points, {len(tri)} triangles')
    text = json.dumps(head, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    raw = len(text).to_bytes(4, 'little') + text + b''.join(body)
    packed = gzip.compress(raw, 9, mtime=0)
    with open(path, 'wb') as f:
        f.write(packed)
    print(f'{path}: {len(packed) / 1024:.0f} KB packed, {len(raw) / 1024:.0f} KB unpacked')
