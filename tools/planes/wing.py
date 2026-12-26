"""Small things on the wings: flap fairings and brackets, lights, wicks and vortex generators.

Everything is about 1 unit big, with +x forward and +y up. The game stretches each to its wing (view/plane/wing.js).
"""
import math

import numpy as np

import kit
from kit import Part, box, loft, pipe, rod, rot, turn_on


def canoe_wide(u):
    return max(math.sin(math.pi * u ** 0.85), 0.002) ** 0.62


def canoe(front):
    """A long fairing under the wing, 1 long and about 1 half-wide, in two halves. The back half swings down with the flap."""
    part, rings = Part(), []
    lo, hi = (0, 0.5) if front else (0.505, 1)
    for u in np.linspace(lo, hi, 11):
        k = canoe_wide(u)
        a = np.linspace(0, 2 * math.pi, 18, endpoint=False)
        wide, up = np.sin(a) * k, np.cos(a) * k
        up = np.where(up > 0, up * 0.75 + k * 0.35, up * 1.25)  # deeper than it is wide, with a flat top against the wing
        rings.append(np.column_stack([np.full(18, -u), up - 0.55, wide]))
    p, t = loft(rings, cap0=not front, cap1=front)
    part.add(p, kit.outward(p, t, np.array([(-u, -0.6, 0) for u in np.linspace(lo, hi, 11)])), 'paint')
    if front:
        for u in (0.16, 0.30, 0.43):  # screws along the joint
            for z in (-1, 1):
                turn_on(part, [(0.03, 0.001), (0.02, 0.05)], 'steel', 6, (-u, -0.55, z * canoe_wide(u)), rot('y', -z * math.pi / 2))
    return part


def arm():
    """An open bracket that holds a simple flap: two plates, a link and a pivot. The pivot is at (-1, -0.55, 0)."""
    part = Part()
    for z in (-0.11, 0.11):
        side = np.array([(0, 0), (-0.62, 0), (-1.08, -0.42), (-1.10, -0.62), (-0.96, -0.68), (-0.5, -0.36)], float)
        for zz, way in ((z - 0.018, -1), (z + 0.018, 1)):
            p = np.column_stack([side, np.full(len(side), zz)])
            t = [(0, i, i + 1) if way < 0 else (0, i + 1, i) for i in range(1, len(side) - 1)]
            face = np.cross(p[t[0][1]] - p[t[0][0]], p[t[0][2]] - p[t[0][0]])
            if face[2] * way < 0:
                t = [(a, c, b) for a, b, c in t]
            part.add(p, t, 'paint', np.tile([0, 0, way], (len(p), 1)))
        n = len(side)
        for i in range(n):  # the edge of the plate
            a, b = side[i], side[(i + 1) % n]
            q = [(*a, z - 0.018), (*b, z - 0.018), (*b, z + 0.018), (*a, z + 0.018)]
            out = np.array([b[1] - a[1], a[0] - b[0], 0.0])
            mid = (a + b) / 2 - side.mean(0)
            out *= np.sign(out[:2] @ mid) / np.linalg.norm(out)
            f = np.cross(np.subtract(q[1], q[0]), np.subtract(q[2], q[0]))
            part.add(q, [(0, 1, 2), (0, 2, 3)] if f @ out > 0 else [(0, 2, 1), (0, 3, 2)], 'paint', np.tile(out, (4, 1)))
    rod(part, (-1.0, -0.55, -0.2), (-1.0, -0.55, 0.2), 0.075, 'steel', 10, bevel=0.02)
    rod(part, (-0.35, -0.12, -0.16), (-0.35, -0.12, 0.16), 0.05, 'steel', 8, bevel=0.015)
    rod(part, (-0.12, -0.10, 0), (-0.98, -0.53, 0), 0.05, 'chrome', 8)
    rod(part, (-0.12, -0.10, 0), (-0.55, -0.32, 0), 0.085, 'steel', 10, bevel=0.02)
    return part


def light():
    """The coloured light at the tip: a clear fairing (1 long, facing forward) over a lens, in a metal foot."""
    part = Part()
    turn_on(part, [(0.62, 0.001), (0.60, 0.10), (0.50, 0.22), (0.32, 0.31), (0.10, 0.34)], 'lamp', 14, sharp=2)
    turn_on(part, [(0.10, 0.34), (0.12, 0.385), (-0.05, 0.40), (-0.45, 0.30), (-0.80, 0.10), (-0.86, 0.001)], 'alloy', 14, sharp=0.9)
    return part


def wick():
    """A wick that lets static off the back edge: 1 long, pointing back."""
    part = Part()
    box(part, (0.24, 0.05, 0.09), 'alloy', (0.02, 0, 0))
    rod(part, (-0.08, 0, 0), (-1, -0.03, 0), 0.030, 'dark', 5, r2=0.012)
    return part


def vane():
    """A vortex generator: a little fin, 1 long and 0.5 high, set at an angle on a foot."""
    part, turn = Part(), rot('y', 0.30)
    box(part, (1.0, 0.03, 0.34), 'alloy', (0, 0.015, 0), turn)
    outline = np.array([(0.48, 0.03), (0.05, 0.55), (-0.46, 0.55), (-0.46, 0.03)])
    for way in (-1, 1):
        p = np.column_stack([outline, np.full(4, way * 0.025)]) @ turn.T
        t = [(0, 1, 2), (0, 2, 3)] if way < 0 else [(0, 2, 1), (0, 3, 2)]
        n = np.array([0, 0, way]) @ turn.T
        f = np.cross(p[t[0][1]] - p[t[0][0]], p[t[0][2]] - p[t[0][0]])
        part.add(p, t if f @ n > 0 else [(a, c, b) for a, b, c in t], 'alloy', np.tile(n, (4, 1)))
    return part


def make():
    made = {'canoe_front': canoe(True), 'canoe_back': canoe(False), 'flap_arm': arm(), 'tip_light': light(), 'wick': wick(), 'vane': vane()}
    return {name: (p, kit.shade(p, (), 0.6, 0.15)) for name, p in made.items()}, {}
