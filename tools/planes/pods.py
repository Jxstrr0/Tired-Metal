"""Things that hang off the plane: fuel tanks, the arm that holds one, the brace under a strong wing, and the cap on a high tail."""
import math

import numpy as np

import kit
from kit import Part, loft, turn_on


def drop(x, front, back, peak, tail):
    """How fat a teardrop is at x. It's 1 at its fattest, a share `peak` of the way back."""
    u = (front - x) / (front + back)
    nose = math.sqrt(max(0, 1 - max(0, (peak - u) / peak) ** 2.2))
    return max(nose * (1 - tail * max(0, (u - peak) / (1 - peak)) ** 2.15), 0.001)


def tank():
    """A fuel tank, 1 in radius. Its nose is in the airline's colour, then a stripe, and the rest is painted."""
    part = Part()
    r = lambda x: drop(x, 4.6, 5.6, 0.36, 0.95)
    for a, b, mat, n in ((4.6, 2.2, 'main', 9), (2.2, 1.75, 'band', 2), (1.75, -5.6, 'paint', 11)):
        xs = a + (b - a) * (np.linspace(0, 1, n) ** (1.7 if a == 4.6 else 1))
        turn_on(part, [(x, r(x)) for x in xs], mat, 18, sharp=9)
    for x in (0.9, -1.6):  # straps where its three pieces are bolted together
        turn_on(part, [(x + 0.07, r(x + 0.07)), (x + 0.05, r(x) + 0.018), (x - 0.05, r(x) + 0.018), (x - 0.07, r(x - 0.07))], 'paint', 18, sharp=9)
    turn_on(part, [(0.02, 0.001), (0.02, 0.13), (0, 0.16), (-0.03, 0.16)], 'steel', 12, (0.2, math.cos(0.7) * r(0.2), math.sin(0.7) * r(0.2)), kit.aim([0, math.cos(0.7), math.sin(0.7)]))  # filler cap
    turn_on(part, [(0.05, 0.001), (0.05, 0.05), (-0.02, 0.07)], 'steel', 8, (-0.4, -r(-0.4), 0), kit.aim([0, -1, 0]))  # drain
    return part


def arm():
    """A streamlined arm: 1 long, 1 high from y = 0 up to 1, and 1 thick."""
    part = Part()
    x = (1 - np.cos(np.linspace(0, math.pi, 9))) / 2
    half = 0.5 * np.sin(math.pi * x ** 0.62) ** 0.8
    x, z = np.r_[x, x[1:-1][::-1]], np.r_[half, -half[1:-1][::-1]]
    rings = [np.stack([(0.5 - x) * k, np.full(len(x), y), z * w], 1) for y, k, w in ((0, 1.12, 1.6), (0.12, 1.02, 1.1), (0.3, 1, 1), (0.8, 1, 1), (1, 1.08, 1.5))]
    p, t = loft(rings)
    part.add(p, kit.outward(p, t, np.array([q.mean(0) for q in rings])), 'paint')
    return part


def brace():
    """The brace under a strong wing: from y = 0 on the body to 1 at the wing, 1 wide and 1 thick, with a boot at each end."""
    part = Part()
    x = (1 - np.cos(np.linspace(0, math.pi, 11))) / 2
    half = 0.5 * np.sin(math.pi * x ** 0.6) ** 0.8
    x, z = np.r_[x, x[1:-1][::-1]], np.r_[half, -half[1:-1][::-1]]
    ring = lambda y, k, w: np.stack([(0.5 - x) * k, np.full(len(x), y), z * w], 1)
    for mat, some in (('paint', ((0.0, 1.55, 1.9), (0.02, 1.4, 1.65), (0.045, 1.16, 1.25))), ('alloy', ((0.045, 1.2, 1.3), (0.053, 1.2, 1.3))),
                      ('paint', ((0.053, 1, 1), (0.5, 1, 1), (0.947, 1, 1))), ('alloy', ((0.947, 1.2, 1.3), (0.955, 1.2, 1.3))),
                      ('paint', ((0.955, 1.16, 1.25), (0.98, 1.4, 1.7), (1.0, 1.7, 2.2)))):
        rings = [ring(*q) for q in some]
        p, t = loft(rings)
        part.add(p, kit.outward(p, t, np.array([q.mean(0) for q in rings])), mat)
    return part


def bullet():
    """The cap where a high tailplane meets the fin: 1 long, 1 in radius, with a light at the back."""
    part = Part()
    r = lambda u: math.sin(math.pi * u ** 0.6) ** 0.68 if 0 < u < 1 else 0.0
    us = np.linspace(0, 1, 10) ** 1.8 * 0.30
    turn_on(part, [(0.5 - u, max(r(u), 0.001)) for u in us], 'main', 16, sharp=9)
    turn_on(part, [(0.200, r(0.30)), (0.198, r(0.302) + 0.03), (0.186, r(0.314) + 0.03), (0.184, r(0.316))], 'alloy', 16, sharp=9)
    turn_on(part, [(0.5 - u, r(u)) for u in np.linspace(0.316, 0.93, 11)], 'main', 16, sharp=9)
    e = r(0.93)
    turn_on(part, [(-0.43, e * 1.12), (-0.445, e * 1.12), (-0.445, e * 0.8)], 'steel', 14, sharp=0.6)
    turn_on(part, [(-0.445, e * 0.85), (-0.47, e * 0.7), (-0.49, e * 0.35), (-0.495, 0.001)], 'lamp', 14, sharp=9)
    return part


def make():
    made = {'tank': tank(), 'tank_arm': arm(), 'brace': brace(), 'bullet': bullet()}
    return {name: (p, kit.shade(p, (), 0.5, 0.3)) for name, p in made.items()}, {}
