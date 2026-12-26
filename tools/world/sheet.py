# Builds the walls, windows, doors and roofs of every building in Blender and photographs them into one picture, the
# building sheet (see ROWS in src/view/world/buildings.js, same order).
#   python sheet.py <work folder>
# The work folder has tex/ with CC0 textures from Poly Haven (names in CREDITS.md).
import os
import sys

import bpy
import cv2
import numpy as np

WIDE, STOREY, BAY = 25.6, 3.2, 3.2
work = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../textures/world/sheet.webp')
rng = np.random.default_rng(3)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
mats = {}  # name: (material, how much paint shows)


# A wall texture turned nearly grey, so the game can paint it any colour. even: how small a blotch has to be to stay
def neutral(name, colour, bright, contrast, even):
    f = f'{work}/tex/{name}_diff.jpg'
    a = (cv2.imread(f)[..., ::-1].astype('f4') / 255) ** 2.2
    small = cv2.resize(a, (48, 48), interpolation=cv2.INTER_AREA)
    low = cv2.GaussianBlur(np.tile(small, (3, 3, 1)), (0, 0), even)
    low = cv2.resize(low, (a.shape[1] * 3, a.shape[0] * 3))[a.shape[0] : a.shape[0] * 2, a.shape[1] : a.shape[1] * 2]
    d = a / np.maximum(low, 1e-3)
    g = d.mean(2, keepdims=True)
    d = 1 + (g + (d - g) * colour - 1) * contrast
    out = f'{work}/neutral-{name}.png'
    cv2.imwrite(out, (np.clip(d * bright, 0, 1) ** (1 / 2.2) * 255).astype('uint8')[..., ::-1])
    return out


def material(name, colour=None, tex=None, size=3.2, paint=1.0, grey=0.4, bright=0.7, contrast=1.0, rough=0.8, turn=False, even=12):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    if colour:
        b.inputs['Base Color'].default_value = (*colour, 1)
    if tex:
        co, mp = t.nodes.new('ShaderNodeTexCoord'), t.nodes.new('ShaderNodeMapping')
        mp.inputs['Rotation'].default_value = (np.pi / 2, np.pi / 2 if turn else 0, 0)
        mp.inputs['Scale'].default_value = (1 / size,) * 3
        im = t.nodes.new('ShaderNodeTexImage')
        im.image = bpy.data.images.load(neutral(tex, grey, bright, contrast, even))
        nm, bump = t.nodes.new('ShaderNodeTexImage'), t.nodes.new('ShaderNodeBump')
        dp = f'{work}/tex/{tex}_disp.jpg'
        if not os.path.exists(dp):
            dp = dp.replace('.jpg', '.png')
        nm.image = bpy.data.images.load(dp)
        nm.image.colorspace_settings.name = 'Non-Color'
        bump.inputs['Distance'].default_value = 0.04 * size / 2
        geo = t.nodes.new('ShaderNodeNewGeometry')
        t.links.new(geo.outputs['Position'], mp.inputs['Vector'])
        # look at the wall from the front: x along, z up
        for n in (im, nm):
            n.projection = 'FLAT'
            t.links.new(mp.outputs['Vector'], n.inputs['Vector'])
        t.links.new(im.outputs['Color'], b.inputs['Base Color'])
        t.links.new(nm.outputs['Color'], bump.inputs['Height'])
        t.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    mats[name] = (m, paint)
    return m


cube = bpy.data.meshes.new('cube')
v = [(x, y, z) for x in (0, 1) for y in (0, 1) for z in (0, 1)]
cube.from_pydata(v, [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
shapes = {}


# A block on the wall: x from the left, z up from this row's floor, both in metres, sticking `out` from the wall
def block(row, x, z, w, h, out, mat, back=-0.6):
    if mat not in shapes:
        shapes[mat] = cube.copy()
        shapes[mat].materials.append(mats[mat][0])
    o = bpy.data.objects.new('b', shapes[mat])
    o.location = (x, -out, (15 - row) * STOREY + z)
    o.scale = (w, out - back, h)
    scene.collection.objects.link(o)


def wall(row, mat, holes=()):
    # the wall in strips around its holes: (x, z, w, h)
    xs = sorted({0, WIDE, *[a for x, z, w, h in holes for a in (x, x + w)]})
    for a, b in zip(xs, xs[1:]):
        cut = sorted((z, z + h) for x, z, w, h in holes if x < b - 1e-6 and x + w > a + 1e-6)
        z = 0
        for lo, hi in cut + [(STOREY, STOREY)]:
            if lo > z:
                block(row, a, z, b - a, lo - z, 0, mat)
            z = max(z, hi)


def glass(row, x, z, w, h, deep=0.1):
    k = rng.random()
    block(row, x, z, w, h, -deep, 'glass%d' % rng.integers(4), -0.4)
    if k < 0.3:  # a blind, part way down
        d = h * rng.uniform(0.25, 0.6)
        block(row, x, z + h - d, w, d, -deep - 0.002 + 0.004, 'blind', -0.3)


def window(row, x, z, w, h, frame='white', across=1, up=1, sill=True, thick=0.07, deep=0.1, trim=0.1):
    glass(row, x, z, w, h, deep)
    t = thick
    for a, b, c, d in ((x, z, t, h), (x + w - t, z, t, h), (x, z, w, t), (x, z + h - t, w, t)):
        block(row, a, b, c, d, -deep + 0.05, frame)
    for i in range(1, across + 1):
        block(row, x + w * i / (across + 1) - t / 3, z, t * 0.66, h, -deep + 0.035, frame)
    for i in range(1, up + 1):
        block(row, x, z + h * i / (up + 1) - t / 3, w, t * 0.66, -deep + 0.035, frame)
    if trim:
        for a, b, c, d in ((x - trim, z, trim, h), (x + w, z, trim, h), (x - trim, z + h, w + 2 * trim, trim * 1.3)):
            block(row, a, b, c, d, 0.03, frame)
    if sill:
        block(row, x - 0.14, z - 0.1, w + 0.28, 0.1, 0.09, frame)


def door(row, x, w=0.95, h=2.15, mat='door', light=True, frame='white'):
    block(row, x, 0, w, h, -0.06, mat, -0.3)
    for a, b, c, d in ((x - 0.09, 0, 0.09, h + 0.09), (x + w, 0, 0.09, h + 0.09), (x, h, w, 0.09)):
        block(row, a, b, c, d, 0.03, frame)
    if light:
        block(row, x + w * 0.2, h * 0.52, w * 0.6, h * 0.36, -0.045, 'glass1', -0.2)
    else:
        for i in range(2):
            block(row, x + 0.12, 0.2 + i * 0.95, w - 0.24, 0.75, -0.045, mat, -0.2)
    block(row, x + w - 0.14, h * 0.45, 0.05, 0.12, 0, 'steel', -0.2)


for i, c in enumerate([(0.02, 0.03, 0.04), (0.035, 0.05, 0.06), (0.015, 0.02, 0.03), (0.06, 0.075, 0.08)]):
    material('glass%d' % i, c, paint=0.2, rough=0.3)
for i, c in enumerate([0.5, 0.54, 0.58, 0.52]):
    material('mirror%d' % i, (c, c, c), paint=0.2, rough=0.4)
material('mirrorLow', (0.36, 0.36, 0.36), paint=0.34)
material('mirrorFrame', (0.5, 0.5, 0.5), paint=0.8)
material('blind', (0.42, 0.4, 0.35), paint=0.3)
material('white', (0.78, 0.77, 0.73), paint=0.55)
material('dark', (0.06, 0.065, 0.07), paint=0.55)
material('steel', (0.32, 0.34, 0.36), paint=0.55, rough=0.5)
material('door', (0.2, 0.09, 0.05), paint=0.55)
material('door2', (0.07, 0.13, 0.12), paint=0.55)
material('stone', (0.5, 0.47, 0.41), paint=0.55)
material('concrete', (0.42, 0.41, 0.39), paint=0.55)
material('shutter', (0.1, 0.17, 0.16), paint=0.55)
material('siding', tex='weathered_plank_siding', size=3.2, grey=0.15, contrast=0.55, bright=0.72)
material('metal', tex='corrugated_iron_02', size=3.2, grey=0.3, contrast=0.7, bright=0.72, rough=0.5)
material('brick', tex='red_brick_03', size=3.2, grey=0.5, contrast=0.9, bright=0.72)
material('plaster', tex='plastered_wall', size=6.4, grey=0.3, contrast=0.8, bright=0.75)
material('render', tex='concrete_wall_006', size=6.4, grey=0.3, contrast=0.8, bright=0.72)
material('shingles', tex='grey_roof_01', size=3.2, grey=0.6, contrast=0.8, bright=0.65, even=2.5)
material('castle', tex='stone_wall_04', size=3.2, grey=0.5, contrast=0.85, bright=0.62, even=6)
material('tiles', tex='clay_roof_tiles_02', size=3.2, grey=0.15, contrast=0.9, bright=0.65)
material('planks', tex='wood_planks_grey', size=3.2, grey=0.5, contrast=0.9, bright=0.7)

bays = [i * BAY for i in range(8)]
# 0 and 1: painted boards. Real ones, each a little proud of the one below
for row in (0, 1):
    holes = []
    if row:
        for i, x in enumerate(bays):
            w, h, z = (1.25, 1.35, 0.95) if i % 4 != 2 else (1.9, 1.35, 0.95)
            holes.append((x + (BAY - w) / 2, z, w, h))
    wall(row, 'siding', holes)
    for k in range(16):
        z = k * 0.2
        xs = sorted({0, WIDE, *[a for x, zz, w, h in holes if zz - 0.1 < z + 0.2 and zz + h + 0.1 > z for a in (x - 0.1, x + w + 0.1)]})
        for a, b in list(zip(xs, xs[1:]))[:: 2 if len(xs) > 2 else 1]:
            block(row, a, z, b - a, 0.03, 0.035, 'siding')
    for i, (x, z, w, h) in enumerate(holes):
        window(row, x, z, w, h, across=1, up=1 if w < 1.5 else 0)
# 2 and 3: metal sheds
wall(2, 'metal')
holes = [(x + 0.8, 1.7, 1.6, 0.75) for x in bays[::2]]
wall(3, 'metal', holes)
for x, z, w, h in holes:
    window(3, x, z, w, h, 'steel', across=1, up=0, sill=False, trim=0.06)
door(3, bays[1] + 1.1, mat='door2', frame='steel', light=False)
door(3, bays[5] + 1.1, mat='door2', frame='steel')
# 4 and 5: brick
wall(4, 'brick')
holes = [(x + 0.95, 0.85, 1.3, 1.75) for x in bays]
wall(5, 'brick', holes)
for x, z, w, h in holes:
    window(5, x, z, w, h, 'white' if rng.random() < 0.8 else 'dark', across=1, up=1, trim=0)
    block(5, x - 0.15, z + h, w + 0.3, 0.24, 0.04, 'stone')
# 6: old town
holes = [(x + 1.0, 0.7, 1.2, 1.95) for x in bays]
wall(6, 'plaster', holes)
for i, (x, z, w, h) in enumerate(holes):
    window(6, x, z, w, h, 'white', across=1, up=2, trim=0.12)
    if i % 8 in (0, 1, 2, 5, 6):
        for a in (x - 0.72, x + w + 0.12):
            block(6, a, z, 0.6, h, 0.05, 'shutter')
            for k in range(12):
                block(6, a + 0.06, z + 0.1 + k * 0.15, 0.48, 0.05, 0.07, 'shutter')
block(6, 0, 3.05, WIDE, 0.15, 0.1, 'stone')
# 7: a plain wall
wall(7, 'plaster')
# 10: the mirror glass of a tall tower. The game puts the sky in it, tinted by the paint
for i in range(16):
    block(10, i * 1.6, 0.75, 1.6, 2.45, -0.03, 'mirror%d' % rng.integers(4), -0.4)
    block(10, i * 1.6 - 0.04, 0, 0.08, STOREY, 0.05, 'mirrorFrame')
block(10, 0, 0, WIDE, 0.75, 0, 'mirrorLow')
block(10, 0, 0.73, WIDE, 0.07, 0.04, 'mirrorFrame')
# 8: offices with a long band of windows
wall(8, 'render', [(0, 1.0, WIDE, 1.6)])
for i in range(16):
    glass(8, i * 1.6, 1.0, 1.6, 1.6, 0.14)
    block(8, i * 1.6 - 0.04, 1.0, 0.08, 1.6, -0.04, 'steel')
block(8, 0, 0.94, WIDE, 0.08, 0.06, 'steel')
block(8, 0, 2.58, WIDE, 0.06, 0.03, 'steel')
# 9: all glass
for i in range(16):
    glass(9, i * 1.6, 0.75, 1.6, 2.45, 0.05)
    block(9, i * 1.6 - 0.035, 0, 0.07, STOREY, 0.06, 'steel')
block(9, 0, 0, WIDE, 0.7, 0, 'render')
block(9, 0, 0.7, WIDE, 0.07, 0.04, 'steel')
block(9, 0, 3.14, WIDE, 0.06, 0.04, 'steel')
# 11, 13, 15: roofs and planks. 12: big old blocks of stone
wall(11, 'shingles')
wall(12, 'castle')
wall(13, 'tiles')
wall(15, 'planks')
# 14: the ground floor of shops, workshops and houses
holes = [(1.1, 0, 0.95, 2.15), (3.7, 0.85, 2.2, 1.4), (7.0, 0, 3.2, 2.7), (11.3, 0.85, 1.3, 1.4), (13.9, 0, 0.95, 2.15), (16.3, 0.5, 2.8, 2.0), (19.9, 0, 0.95, 2.15), (22.6, 0.5, 2.4, 2.0)]
wall(14, 'plaster', holes)
door(14, 1.1)
window(14, 3.7, 0.85, 2.2, 1.4, across=2, up=0)
for k in range(9):
    block(14, 7.0, k * 0.3, 3.2, 0.28, -0.06, 'steel', -0.3)
window(14, 11.3, 0.85, 1.3, 1.4)
door(14, 13.9, mat='door2')
window(14, 16.3, 0.5, 2.8, 2.0, 'dark', across=1, up=0)
door(14, 19.9, mat='door2')
window(14, 22.6, 0.5, 2.4, 2.0, 'dark', across=1, up=0)

# ---- the photograph ----
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
scene.collection.objects.link(cam)
scene.camera = cam
cam.data.type = 'ORTHO'
cam.data.ortho_scale = STOREY * 16
cam.location = (WIDE / 2, -20, STOREY * 8)
cam.rotation_euler = (np.pi / 2, 0, 0)
scene.world = bpy.data.worlds.new('w')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
r = scene.render
r.engine = 'CYCLES'
r.resolution_x, r.resolution_y = 2048, 4096
scene.cycles.samples = 8  # shrinking the picture to half averages four of these for every point
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 3
scene.view_settings.view_transform = 'Standard'
r.image_settings.file_format = 'PNG'
r.filepath = f'{work}/sheet-colour.png'
# a soft light from above, so sills and boards cast a little shade
lamp = bpy.data.objects.new('l', bpy.data.lights.new('l', 'SUN'))
lamp.data.energy, lamp.data.angle = 0.9, 0.7
lamp.rotation_euler = (0.6, 0, 0)
scene.collection.objects.link(lamp)
scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0.85
bpy.ops.render.render(write_still=True)
# and again with every material showing only how much paint it takes
for m, paint in mats.values():
    t = m.node_tree
    e = t.nodes.new('ShaderNodeEmission')
    e.inputs[0].default_value = (paint, paint, paint, 1)
    t.links.new(e.outputs[0], next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL').inputs['Surface'])
scene.cycles.samples, scene.cycles.use_denoising = 1, False
scene.view_settings.view_transform = 'Raw'
r.filepath = f'{work}/sheet-paint.png'
bpy.ops.render.render(write_still=True)

from PIL import Image

c = Image.open(f'{work}/sheet-colour.png').convert('RGB').resize((1024, 2048), Image.LANCZOS)
a = Image.open(f'{work}/sheet-paint.png').convert('L').resize((1024, 2048), Image.BOX)
c.putalpha(a)
c.save(OUT, quality=72, method=6)
print('sheet', os.path.getsize(OUT) // 1024, 'KB')
