# Photographs trees into the flat cards the game plants. Needs Blender's Python module (pip install bpy) and the CC0
# models named in CARDS, downloaded from Poly Haven.
#   python trees.py <folder of models> <folder for pictures> [card ...]
# For each card it makes <card>-colour.png (lit by an even sky, with the background cut out) and <card>-normal.png
# (which way each bit faces, so the game's own sun can light it).
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

W, H = 512, 1024  # each card, twice the size it ends up in the sheet
# card: (model, object, turn in degrees)
# or a spruce grown here from that model's twigs: ('spruce', how tall, how wide at the bottom, seed)
# or one grown here from nothing: ('grow', which, seed)
CARDS = {
    'spruce-a': ('spruce', 14, 4.6, 1),
    'spruce-b': ('spruce', 15, 3.4, 2),
    'spruce-c': ('spruce', 9, 4.4, 3),
    'spruce-d': ('spruce', 12, 2.9, 7),
    'fir-a': ('fir_tree_01', 'fir_tree_01_a_LOD1', 0),
    'fir-b': ('fir_tree_01', 'fir_tree_01_b_LOD1', 40),
    'fir-c': ('fir_tree_01', 'fir_tree_01_c_LOD1', 200),
    'fir-d': ('fir_sapling_medium', 'fir_sapling_medium_a_LOD1', 90),
    'pine-a': ('pine_tree_01', 'pine_tree_01_a_LOD2', 0),
    'pine-b': ('pine_tree_01', 'pine_tree_01_c_LOD2', 120),
    'leafy-a': ('jacaranda_tree', 'jacaranda_tree_LOD1', 0),
    'leafy-b': ('tree_small_02', 'tree_small_02_LOD1', 0),
    'leafy-c': ('island_tree_01', 'island_tree_01_LOD1', 0),
    'leafy-d': ('island_tree_02', 'island_tree_02_LOD1', 60),
    'round-a': ('grow', 'leafy', 1),
    'round-b': ('grow', 'leafy', 4),
    'palm-a': ('grow', 'palm', 2),
    'palm-b': ('grow', 'palm', 5),
    'saguaro': ('grow', 'saguaro', 1),
    'brush': ('grow', 'brush', 3),
    'quiver': ('quiver_tree_01', 'quiver_tree_01_LOD2', 0),
}


def load(root, model, name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with bpy.data.libraries.load(os.path.join(root, model, model + '.blend')) as (src, dst):
        dst.objects = [name]
    ob = dst.objects[0]
    for m in bpy.data.images:  # the paths in the file are relative to it
        m.filepath = os.path.join(root, model, 'textures', os.path.basename(m.filepath.replace('\\', '/')))
    bpy.context.scene.collection.objects.link(ob)
    return ob


# The spruce of the far north: full to the ground, narrow, a little ragged. Rings of real twigs around a trunk.
def spruce(root, tall, wide, seed):
    twigs = ['fir_tree_01_twig_main_' + k + '_LOD1' for k in 'abc']
    load(root, 'fir_tree_01', twigs[0])
    with bpy.data.libraries.load(os.path.join(root, 'fir_tree_01', 'fir_tree_01.blend')) as (src, dst):
        dst.objects = twigs[1:] + ['fir_tree_01_trunk_a']
    trunk = dst.objects[-1]
    for im in bpy.data.images:
        im.filepath = os.path.join(root, 'fir_tree_01', 'textures', os.path.basename(im.filepath.replace('\\', '/')))
    link = bpy.context.scene.collection.objects.link
    link(trunk)
    trunk.matrix_world = Matrix.Diagonal((0.34, 0.34, tall / 17.7, 1))
    first = bpy.data.objects[twigs[0]]
    meshes = [first.data] + [o.data for o in dst.objects[:2]]
    first.hide_render = True
    rng = np.random.default_rng(seed)
    z, turn = 0.35, 0.0
    while z < tall * 0.985:
        up = z / tall
        reach = wide / 2 * (1 - up) ** 0.8 * (1 if up > 0.08 else 0.8) + 0.12
        n = 4 + int(9 * (1 - up))
        for i in range(n):
            turn += 2.4 + rng.normal(0, 0.25)
            r = reach * rng.uniform(0.72, 1.16) * (0.6 if rng.random() < 0.12 else 1)
            # out along the branch: one twig near the trunk, one at the tip when it's long
            for start, size in ([(0.05, r)] if r < 1.5 else [(0.05, r * 0.62), (r * 0.42, r * 0.6)]):
                droop = -0.42 + 0.95 * up + rng.normal(0, 0.1)
                o = bpy.data.objects.new('t', meshes[rng.integers(3)])
                k = size / 2.1
                o.matrix_world = (
                    Matrix.Translation((0, 0, z + start * math.sin(droop) + rng.normal(0, 0.05)))
                    @ Matrix.Rotation(turn, 4, 'Z')
                    @ Matrix.Translation((0, start, 0))
                    @ Matrix.Rotation(droop, 4, 'X')
                    @ Matrix.Rotation(rng.normal(0, 0.35), 4, 'Y')
                    @ Matrix.Diagonal((k * 1.15, k, k * 1.4, 1))
                )
                link(o)
        z += 0.17 + 0.16 * (1 - up)
    tip = bpy.data.objects.new('t', meshes[1])
    tip.matrix_world = Matrix.Translation((0, 0, tall * 0.93)) @ Matrix.Rotation(1.5, 4, 'X') @ Matrix.Scale(0.55, 4)
    link(tip)
    return tall * 1.01, wide * 1.2


# Collects flat bits, each with its own colour, and turns them into one thing to photograph.
class Bits:
    def __init__(self):
        self.v, self.f, self.c = [], [], []

    def quad(self, pts, colour):
        i = len(self.v)
        self.v += [tuple(p) for p in pts]
        self.f.append((i, i + 1, i + 2, i + 3))
        self.c.append(colour)

    # a round stem through these points, [x, y, z, how thick]
    def stem(self, line, colour, sides=10, ribs=0.0):
        rings = []
        for i, (x, y, z, r) in enumerate(line):
            a, b = Vector(line[max(0, i - 1)][:3]), Vector(line[min(len(line) - 1, i + 1)][:3])
            way = (b - a).normalized()
            side = way.cross(Vector((0.3, 1, 0.2))).normalized()
            over = way.cross(side)
            rings.append([Vector((x, y, z)) + (side * math.cos(t) + over * math.sin(t)) * r * (1 - ribs * (k % 2)) for k, t in enumerate(np.linspace(0, 2 * math.pi, sides, endpoint=False))])
        for i in range(len(rings) - 1):
            for k in range(sides):
                n = (k + 1) % sides
                shade = (0.72 if ribs and k % 2 else 1) * (0.9 + 0.2 * ((i * 7) % 3) / 2)
                self.quad((rings[i][k], rings[i][n], rings[i + 1][n], rings[i + 1][k]), [q * shade for q in colour])

    def done(self):
        me = bpy.data.meshes.new('tree')
        me.from_pydata(self.v, [], self.f)
        col = me.color_attributes.new('paint', 'FLOAT_COLOR', 'CORNER')
        col.data.foreach_set('color', np.repeat(np.array([(*c[:3], 1) for c in self.c], 'f4'), 4, 0).ravel())
        m = bpy.data.materials.new('tree')
        m.use_nodes = True
        t = m.node_tree
        at = t.nodes.new('ShaderNodeVertexColor')
        at.layer_name = 'paint'
        b = t.nodes['Principled BSDF']
        t.links.new(at.outputs['Color'], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.8
        me.materials.append(m)
        bpy.context.scene.collection.objects.link(bpy.data.objects.new('tree', me))
        v = np.array(self.v)
        return v[:, 2].max(), 2 * np.abs(v[:, 0]).max()


# Trees grown from nothing, so there's nobody to credit and they can be as full as the game needs.
def grow(kind, seed):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rng, b = np.random.default_rng(seed), Bits()

    def leaf(at, way, long, wide, colour):  # one flat leaf
        way = Vector(way).normalized()
        side = way.cross(Vector(rng.normal(size=3))).normalized() * wide / 2
        a, c = Vector(at), Vector(at) + way * long
        m = a + (c - a) * 0.45
        b.quad((a, m + side, c, m - side), colour)

    if kind == 'leafy':
        # boughs, each with a ball of leaves around its end
        tall, wide = 11, rng.uniform(7.5, 8.5)
        bark = (0.09, 0.07, 0.05)
        b.stem([(0, 0, 0, 0.34), (0.1, 0, 1.5, 0.25), (0.05, 0, 4, 0.2), (0, 0, 8, 0.08)], bark)
        for _ in range(34):
            u, a = rng.uniform(0.0, 1), rng.uniform(0, 6.283)
            out = wide / 2 * math.sin(math.pi * (0.2 + 0.74 * u)) * math.sqrt(rng.uniform(0.15, 0.85))
            c = Vector((math.cos(a) * out, math.sin(a) * out, 3.1 + 6.9 * u))
            b.stem([(0, 0, max(1.6, c.z - out * 0.9 - 0.6), 0.09), (c.x * 0.6, c.y * 0.6, c.z - 0.5, 0.05), (*c, 0.02)], bark, 5)
            size = rng.uniform(0.95, 1.65)
            tone = rng.uniform(0.8, 1.2)
            for _ in range(950):
                d = Vector(rng.normal(size=3)).normalized()
                d.z *= 0.75
                k = rng.uniform(0.6, 1.05)
                q = tone * rng.uniform(0.75, 1.25) * (0.62 + 0.38 * max(0, d.z) + 0.2 * k)
                leaf(c + d * size * k, d + Vector(rng.normal(0, 0.6, 3)), 0.27, 0.17, (0.075 * q, 0.135 * q, 0.03 * q))
    elif kind == 'palm':
        tall = rng.uniform(9.5, 11)
        lean = rng.uniform(0.6, 1.5) * (1 if seed % 2 else -1)
        line = [(lean * (z / tall) ** 2, 0, z, 0.2 + 0.13 * math.exp(-z * 1.6) - 0.05 * z / tall + 0.018 * (i % 2)) for i, z in enumerate(np.linspace(0, tall, 46))]
        b.stem(line, (0.21, 0.17, 0.125))
        top = Vector(line[-1][:3])
        for i in range(34):
            a, up = i * 2.4 + rng.normal(0, 0.15), 1.15 - 1.75 * (i / 34) + rng.normal(0, 0.07)
            long = rng.uniform(3.3, 4.1)
            old = up < -0.35
            p, way = top.copy(), up
            for k in range(44):
                f = k / 44
                step = long / 44
                way -= 0.042 + 0.02 * f
                along = Vector((math.cos(a) * math.cos(way), math.sin(a) * math.cos(way), math.sin(way)))
                n = p + along * step
                side = along.cross(Vector((0, 0, 1))).normalized()
                q = rng.uniform(0.8, 1.2) * (1.1 - 0.25 * (i / 34))
                colour = (0.2 * q, 0.15 * q, 0.06 * q) if old else (0.085 * q, 0.15 * q, 0.035 * q)
                b.quad((p - side * 0.03, p + side * 0.03, n + side * 0.03, n - side * 0.03), (0.16, 0.17, 0.06))
                if k > 4:
                    reach = 0.95 * math.sin(math.pi * (0.12 + 0.84 * f)) ** 0.7
                    for s in (-1, 1):
                        leaf(p, side * s + along * 0.55 + Vector((0, 0, -0.35 - 0.3 * rng.random())), reach, 0.085, colour)
                p = n
    elif kind == 'saguaro':
        skin = (0.105, 0.145, 0.06)
        def column(x, z0, z1, r, y=0.0, frm=None):
            line = [(*frm, r * 0.7), (x * 0.75 + frm[0] * 0.25, y, frm[2] - 0.05, r * 0.95)] if frm else [(x, y, z0, r * 0.82)]
            line += [(x, y, z, r * (0.9 + 0.12 * math.sin(math.pi * q))) for q, z in zip(np.linspace(0, 1, 14), np.linspace(z0 + 0.25, z1 - r, 14))]
            line += [(x, y, z1 - r * 0.35, r * 0.72), (x, y, z1, r * 0.15)]
            b.stem(line, skin, 26, 0.17)
        column(0, 0, 7.2, 0.36)
        column(1.25, 3.1, 5.9, 0.25, 0, (0.2, 0, 2.7))
        column(-1.1, 4.0, 6.3, 0.23, 0.1, (-0.2, 0, 3.6))
        column(0.55, 4.6, 5.6, 0.19, -0.6, (0.1, -0.2, 4.3))
    else:  # brush: the dry bushes of the desert
        for _ in range(60):
            a, out = rng.uniform(0, 6.283), rng.uniform(0.25, 1.1)
            c = Vector((math.cos(a) * out, math.sin(a) * out, rng.uniform(0.5, 1.45) * (1.15 - 0.45 * out)))
            b.stem([(c.x * 0.1, c.y * 0.1, 0, 0.025), (c.x * 0.6, c.y * 0.6, c.z * 0.65, 0.016), (*c, 0.006)], (0.15, 0.11, 0.075), 4)
            for _ in range(130):
                d = Vector(rng.normal(size=3)) * 0.13
                q = rng.uniform(0.7, 1.3)
                leaf(c + d, d + Vector((0, 0, 0.1)), 0.085, 0.045, (0.16 * q, 0.17 * q, 0.075 * q))
    return b.done()


def shoot(root, out, card):
    what = CARDS[card]
    if what[0] == 'grow':
        tall, wide = grow(*what[1:])
    elif what[0] == 'spruce':
        tall, wide = spruce(root, *what[1:])
    else:
        tall, wide = stand(root, *what)
    photograph(out, card, tall, wide)


# Puts a whole tree on the spot, and says how tall and wide it is.
def stand(root, model, name, turn):
    ob = load(root, model, name)
    bpy.context.view_layer.update()
    pts = np.empty(len(ob.data.vertices) * 3)
    ob.data.vertices.foreach_get('co', pts)
    pts = pts.reshape(-1, 3)
    foot = pts[pts[:, 2] < pts[:, 2].min() + 0.5].mean(0)
    ob.matrix_world = Matrix.Rotation(math.radians(turn), 4, 'Z') @ Matrix.Translation((-foot[0], -foot[1], 0))
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    x = (pts[:, 0] - foot[0]) * c - (pts[:, 1] - foot[1]) * s
    tall = pts[:, 2].max()
    return tall, 2 * np.abs(x).max()


def photograph(out, card, tall, wide):
    sc = bpy.context.scene
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = tall * 1.01  # the picture's height
    cam.data.clip_end = 200
    cam.location = (0, -80, tall * 1.01 / 2)
    cam.rotation_euler = (math.pi / 2, 0, 0)
    sc.world = bpy.data.worlds.new('w')
    sc.world.use_nodes = True
    sc.world.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
    r = sc.render
    r.engine = 'CYCLES'
    sc.cycles.samples = 48
    sc.cycles.use_denoising = False  # it smears needles
    sc.cycles.max_bounces = 6
    sc.cycles.transparent_max_bounces = 24
    r.film_transparent = True
    # as wide as the tree needs, no more: see-through pixels cost the phone too
    r.resolution_y = H
    r.resolution_x = max(64, min(W * 2, int(H * wide / tall) + 8))
    sc.view_settings.view_transform = 'Raw'
    vl = bpy.context.view_layer
    vl.use_pass_normal = True
    r.image_settings.media_type = 'MULTI_LAYER_IMAGE'
    r.image_settings.file_format = 'OPEN_EXR_MULTILAYER'
    r.filepath = os.path.join(out, card + '.exr')
    bpy.ops.render.render(write_still=True)
    print(card, 'tall %.1f wide %.1f' % (tall, wide), r.resolution_x, r.resolution_y)


if __name__ == '__main__':
    root, out, *which = sys.argv[1:]
    os.makedirs(out, exist_ok=True)
    for card in which or CARDS:
        shoot(root, out, card)
