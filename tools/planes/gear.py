"""Wheels and legs. A wheel is 1 in radius and 1 wide. A leg stands on its axle at y = 0; the game stretches its top half."""
import math

import numpy as np

import kit
from kit import Part, box, pipe, rod, rot, turn_on

ACROSS = rot('y', -math.pi / 2)  # turns a round part so its axle runs across the plane, front face outward


def wheel(fat):
    part = Part()
    if fat:
        half = [(0.36, 0.555), (0.46, 0.64), (0.50, 0.75), (0.47, 0.86), (0.36, 0.955)]
        ribs = [(0.29, 0.978), (0.285, 0.955), (0.235, 0.96), (0.23, 0.990), (0.03, 1.0)]
    else:
        half = [(0.34, 0.60), (0.46, 0.67), (0.50, 0.77), (0.48, 0.87), (0.38, 0.96)]
        ribs = [(0.33, 0.980), (0.325, 0.955), (0.265, 0.957), (0.26, 0.992), (0.03, 1.0)]
    side = half + ribs
    turn_on(part, side + [(-x, r) for x, r in side[::-1]], 'rubber', 28, turn=ACROSS, sharp=0.75)
    lip = half[0][1]
    for s in (1, -1):
        m = np.diag([1, 1, s]) @ ACROSS
        m = ACROSS if s > 0 else rot('y', math.pi) @ ACROSS
        # the rim, a dished plate, and a cap over the axle
        turn_on(part, [(0.30, lip - 0.05), (0.385, lip - 0.045), (0.40, lip - 0.02), (0.385, lip + 0.012), (0.33, lip + 0.012)], 'alloy', 20, turn=m)
        turn_on(part, [(0.24, 0.13), (0.215, 0.20), (0.20, 0.30), (0.235, 0.40), (0.30, lip - 0.05)], 'alloy', 20, turn=m, sharp=2)
        turn_on(part, [(0.37, 0.001), (0.365, 0.055), (0.335, 0.085), (0.24, 0.095), (0.24, 0.13)], 'steel', 12, turn=m, sharp=1.2)
        for i in range(8):
            a = i / 8 * 2 * math.pi
            at = m @ [0.212, math.cos(a) * 0.315, math.sin(a) * 0.315]
            turn_on(part, [(0.0, 0.001), (0.0, 0.052)], 'dark', 8, at, m)
            a += math.pi / 8
            at = m @ [0.225, math.cos(a) * 0.185, math.sin(a) * 0.185]
            turn_on(part, [(0.03, 0.001), (0.02, 0.02)], 'steel', 5, at, m)
    return part


def strut(part, foot, top, t, steer):
    """The leg itself, from `foot` up: a bright piston sliding into a painted tube, with everything that hangs off it."""
    mid = foot + 0.27
    turn_on(part, [(mid, t * 0.68), (foot - 0.02, t * 0.68)], 'chrome', 16, turn=rot('z', math.pi / 2))
    turn_on(part, [(top, t * 1.02), (mid + 0.07, t * 1.02), (mid + 0.055, t * 1.22), (mid - 0.005, t * 1.22), (mid - 0.02, t * 1.08), (mid - 0.02, t * 0.68)],
            'paint', 18, turn=rot('z', math.pi / 2))
    # scissor link behind, which stops the wheel twisting
    knee = (-t * 3.5, (foot + mid) / 2 + 0.03, 0)
    for z in (-0.6, 0.6):
        rod(part, (-t * 0.9, mid + 0.02, z * t), knee, t * 0.24, 'steel', 6)
        rod(part, knee, (-t * 0.5, foot + 0.045, z * t), t * 0.24, 'steel', 6)
    rod(part, (knee[0], knee[1], -t * 0.95), (knee[0], knee[1], t * 0.95), t * 0.36, 'steel', 8, bevel=t * 0.1)
    rod(part, (-t, mid + 0.02, -t * 0.95), (-t, mid + 0.02, t * 0.95), t * 0.36, 'paint', 8, bevel=t * 0.1)
    # the pivot at the top and a brace that folds
    rod(part, (0, top, -t * 2.6), (0, top, t * 2.6), t * 1.15, 'paint', 12, bevel=t * 0.2)
    way = -1 if steer else 1
    rod(part, (way * t * 0.6, mid + 0.17, 0), (way * 0.42, top + 0.02, 0), t * 0.46, 'steel', 8)
    rod(part, (way * 0.21, (mid + top) / 2 + 0.05, -t * 0.7), (way * 0.21, (mid + top) / 2 + 0.05, t * 0.7), t * 0.6, 'paint', 8, bevel=t * 0.12)
    # hoses down to the brakes
    pipe(part, [(-t * 1.05, top, t * 0.7), (-t * 1.12, mid + 0.12, t * 0.75), (-t * 2.0, mid - 0.05, t * 0.9), (-t * 0.9, foot + 0.02, t * 0.8)], t * 0.13, 'dark', 5)
    if steer:
        for z in (-1, 1):
            at = (t * 1.35, mid + 0.17, z * t * 1.9)
            turn_on(part, [(0.02, 0.001), (0.012, t * 0.85), (0.0, t * 0.95)], 'lamp', 16, at, sharp=2)
            turn_on(part, [(0.0, t * 0.95), (0.008, t * 1.1), (-0.02, t * 1.1), (-t * 1.0, t * 0.55), (-t * 1.1, 0.001)], 'paint', 16, at)
        rod(part, (t * 0.4, mid + 0.17, -t * 1.9), (t * 0.4, mid + 0.17, t * 1.9), t * 0.3, 'steel', 6)
        for z in (-1, 1):  # steering jacks
            rod(part, (t * 0.2, mid + 0.05, z * t * 1.5), (t * 1.7, mid + 0.05, z * t * 0.8), t * 0.32, 'steel', 8)


def leg(kind, steer):
    """twin: an axle with a wheel each side (axle ends at z = 1). fork: arms round one wheel (arms at z = 1, crown at y = 1)."""
    part, t = Part(), 0.085
    if kind == 'twin':
        strut(part, 0.0, 1.0, t, steer)
        rod(part, (0, 0, -1), (0, 0, 1), t * 0.62, 'steel', 12)
        turn_on(part, [(t * 1.5, t * 0.8), (t * 1.4, t * 1.05), (-t * 1.4, t * 1.05), (-t * 1.5, t * 0.8)], 'paint', 14, turn=ACROSS)
        rod(part, (0, -t * 1.1, 0), (0, t * 1.4, 0), t * 0.95, 'paint', 14, bevel=t * 0.2)
    else:
        strut(part, 1.0, 2.0, t, steer)
        for z in (-1, 1):
            pipe(part, [(0, 0, z), (0, 0.55, z), (0, 0.86, z * 0.97), (0, 1.0, z * 0.72), (0, 1.03, 0)], t * 0.72, 'paint', 10)
            turn_on(part, [(0.05, 0.001), (0.05, t * 0.9), (0.03, t * 1.1), (-0.05, t * 1.1)], 'steel', 12, (0, 0, z), ACROSS if z > 0 else rot('y', math.pi) @ ACROSS)
        rod(part, (0, 0, -1), (0, 0, 1), t * 0.5, 'steel', 10)
    return part


def make():
    parts = {}
    for name, fat in (('fat', True), ('thin', False)):
        w = wheel(fat)
        parts[f'wheel_{name}'] = (w, kit.shade(w, (), 0.45, 0.08))
    for kind in ('twin', 'fork'):
        for who, steer in (('main', False), ('nose', True)):
            g = leg(kind, steer)
            parts[f'leg_{kind}_{who}'] = (g, kit.shade(g, (), 0.35, 0.1))
    return parts, {}
