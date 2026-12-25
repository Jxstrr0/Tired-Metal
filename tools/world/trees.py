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


def shoot(root, out, card):
    what = CARDS[card]
    if what[0] == 'spruce':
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
