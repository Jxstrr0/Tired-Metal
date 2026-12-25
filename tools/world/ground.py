# Makes a place's own two pictures: <id>-light (shadows and open sky, baked in Blender) and <id>-colour (the ground from above).
#   node tools/world/plan.mjs <work folder> [ids]      writes down where everything is
#   python tools/world/ground.py <work folder> <id>    bakes it, about half a minute
# Needs: pip install bpy numpy pillow scipy
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../textures/world')
SUN = np.array([-40, 70, 45]) / np.linalg.norm([-40, 70, 45])  # SUN_FROM in src/view/light.js
work, ID = sys.argv[1:3]
P = os.path.join(work, ID)
look = json.load(open(P + '/look.json'))
N = look['N']
read = lambda n: np.fromfile(f'{P}/{n}.f32', 'f4')
xs, zs = read('xs'), read('zs')
high, wood = read('high').reshape(N, N), read('wood').reshape(N, N)
X, Z = np.meshgrid(xs, zs)
LEN = look['len']
rng = np.random.default_rng(4)
smooth = lambda a, b, v: (lambda k: k * k * (3 - 2 * k))(np.clip((v - a) / (b - a), 0, 1))
hexa = lambda h: np.array([int(h[i : i + 2], 16) for i in (1, 3, 5)]) / 255
LATTICE = [rng.random((256, 256)).astype('f4') for _ in range(8)]


def noise(size, times=4, seed=0, along=1):
    """Smooth random patches about `size` metres across, 0 to 1, that sit still in the world"""
    out, k, total = 0, 1, 0
    for i in range(times):
        s = size / 2**i
        a = ndimage.map_coordinates(LATTICE[(seed + i) % 8], [Z / s + 37 * i, X / s / along + 11 * i], order=3, mode='grid-wrap')
        out, total, k = out + a * k, total + k, k * 0.5
    return np.clip((out / total - 0.5) * 1.5 + 0.5, 0, 1)


def road_edge(paths='paths', yards='yards'):
    """Metres from the nearest road or yard (less than 0 is on it)"""
    d = np.full((N, N), 1e9)
    for w, *p in look.get(paths, []):
        for i in range(0, len(p) - 3, 2):
            a, b = np.array(p[i : i + 2]), np.array(p[i + 2 : i + 4])
            v = b - a
            q = np.clip(((X - a[0]) * v[0] + (Z - a[1]) * v[1]) / (v @ v), 0, 1)
            d = np.minimum(d, np.hypot(X - a[0] - v[0] * q, Z - a[1] - v[1] * q) - w / 2)
    for x, z, a, b in look.get(yards, []):
        qx, qz = np.abs(X - x) - a, np.abs(Z - z) - b
        d = np.minimum(d, np.hypot(np.maximum(qx, 0), np.maximum(qz, 0)) + np.minimum(0, np.maximum(qx, qz)))
    return d


# ---- the ground's colour ----
# Colours for each kind of country, as they look from above
KINDS = {
    'north': dict(grass=['#76794c', '#5f6b41'], dry='#96875a', wet='#5c5a38', forest=['#39442b', '#4a5233'], canopy=['#26331f', '#37452a'], rock=['#8a877e', '#6d6a63'], shore='#a39a80', deep='#39443d', dirt=['#a48e6d', '#8b7555'], mown='#8d8c58'),
    'town': dict(grass=['#727b4c', '#626f42'], dry='#948c58', mown='#7f864f'),
    'tundra': dict(grass=['#8b8259', '#7a734d'], dry='#a8935f', wet='#75593a', forest=['#5a5a3c', '#6a6444'], canopy=['#565839', '#6a6846'], rock=['#a5a198', '#837f78'], shore='#b7af9b', deep='#36505b', dirt=['#a89f8e', '#8f8677'], mown='#978d68'),
}


def colour():
    k = {n: ([hexa(c) for c in v] if isinstance(v, list) else hexa(v)) for n, v in {**KINDS['north'], **KINDS.get(look.get('kind'), {})}.items()}
    c = np.zeros((N, N, 3))
    mix = lambda a, b, t: a + (b - a) * np.clip(t, 0, 1)[..., None]
    gz, gx = np.gradient(high, zs, xs)
    steep = np.hypot(gx, gz)
    big, mid, small = noise(420, 4, 0), noise(95, 4, 2), noise(14, 3, 5)
    c[:] = k['grass'][0]
    c = mix(c, k['grass'][1], smooth(0.35, 0.65, big * 0.6 + mid * 0.4))
    c = mix(c, k['dry'], smooth(0.56, 0.74, noise(130, 4, 4)) * 0.8)
    c = mix(c, k['wet'], smooth(0.62, 0.78, noise(260, 4, 6)) * 0.7)
    # under the trees, then far off where the forest is only a picture
    c = mix(c, mix(np.broadcast_to(k['forest'][0], c.shape), k['forest'][1], small), wood * 0.85)
    off = np.hypot(np.maximum(0, np.abs(X - LEN / 2) - LEN / 2), Z)
    speck = rng.random((N, N))
    speck = np.clip(0.5 + (speck - ndimage.gaussian_filter(speck, 1.2)) * 1.1, 0, 1)
    c = mix(c, mix(np.broadcast_to(k['canopy'][0], c.shape), k['canopy'][1], speck), wood * smooth(230, 800, off) * 0.95)
    # bare rock where it's steep, and here and there in the open
    slabs = smooth(0.7, 0.8, noise(60, 5, 3)) * smooth(60, 200, off) * (1 - wood * 0.7)
    rocky = np.clip(smooth(0.42, 0.8, steep + 0.25 * (mid - 0.5)) + slabs, 0, 1)
    stone = mix(np.broadcast_to(k['rock'][0], c.shape), k['rock'][1], small)
    c = mix(c, stone, rocky * 0.9)
    # the shore: pebbles, then dark under water
    if look['land'].get('lakes') or look['land'].get('rivers'):
        wet = high + (small - 0.5) * 0.7
        by_water = ndimage.maximum_filter((high < -1).astype('f4'), 25)
        c = mix(c, k['shore'], smooth(0.5, -0.5, wet) * by_water)
        c = mix(c, k['deep'], smooth(-1.1, -3.2, wet))
    if look.get('snowAt'):  # on the hilltops, and drifts that last all summer
        drifts = smooth(0.66, 0.74, noise(75, 4, 7, along=2.6)) * smooth(60, 260, off) * smooth(0.5, 1.5, high)
        c = mix(c, hexa('#eef3f5'), np.maximum(drifts, smooth(-25, 25, high - look['snowAt'] + (mid - 0.5) * 90)))
    # what people have done to it: mown sides, tracks and yards
    ragged = (small - 0.5) * 7 + (mid - 0.5) * 5
    mown = smooth(6, -4, np.abs(Z) - 43 + ragged * 1.3 + (big - 0.5) * 14) * smooth(4, -6, np.maximum(-95 - X, X - LEN - 62) + ragged * 2)
    stripes = 0.5 + 0.5 * np.tanh(3 * np.sin(Z * np.pi / 4.5))
    c = mix(c, mix(np.broadcast_to(k['mown'], c.shape), k['mown'] * 0.88, stripes * 0.35 + mid * 0.8), mown * 0.8)
    edge = road_edge() + ragged * 0.18
    dirt = mix(np.broadcast_to(k['dirt'][0], c.shape), k['dirt'][1], noise(9, 3, 1))
    c = mix(c, dirt, smooth(1.1, -0.7, edge))
    # towns: yards, gardens and car parks run together, with paved streets through them
    town = road_edge('', 'lots')
    ground = mix(mix(np.broadcast_to(hexa('#8d897e'), c.shape), hexa('#7b8257'), smooth(0.45, 0.6, noise(40, 3, 2))), hexa('#a39f94'), small * 0.5)
    c = mix(c, ground, smooth(3, -6, town + ragged * 0.5))
    street = road_edge('streets', '') + (small - 0.5) * 0.4
    c = mix(c, hexa('#a5a297'), smooth(3.2, 1.8, street) * 0.8)
    c = mix(c, hexa('#5d5f61') * (0.9 + 0.2 * small[..., None]), smooth(0.8, -0.8, street))
    edge = np.minimum(edge, street)
    return np.clip(c, 0, 1), np.clip(rocky * smooth(0, 6, edge) * (1 - mown), 0, 1)


# ---- light ----
def bake():
    import bpy

    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.use_denoising = False
    s.render.bake.use_pass_indirect = False
    s.render.bake.use_pass_color = False
    s.render.bake.margin = 0

    def mesh(name, verts, faces, uv=None):
        m = bpy.data.meshes.new(name)
        m.vertices.add(len(verts))
        m.vertices.foreach_set('co', np.stack([verts[:, 0], -verts[:, 2], verts[:, 1]], 1).astype('f4').ravel())
        n, k = faces.shape
        m.loops.add(n * k)
        m.loops.foreach_set('vertex_index', faces.astype('i4').ravel())
        m.polygons.add(n)
        m.polygons.foreach_set('loop_start', np.arange(n, dtype='i4') * k)
        if uv is not None:
            m.uv_layers.new().data.foreach_set('uv', uv[faces.ravel()].astype('f4').ravel())
        m.update()
        o = bpy.data.objects.new(name, m)
        s.collection.objects.link(o)
        return o

    # the land, one corner for every other dot of the picture
    pick = np.r_[0 : N : 2, N - 1]
    M = len(pick)
    H = high[np.ix_(pick, pick)]
    v = np.stack([X[np.ix_(pick, pick)].ravel(), H.ravel(), Z[np.ix_(pick, pick)].ravel()], 1)
    U, V = np.meshgrid((pick + 0.5) / N, 1 - (pick + 0.5) / N)
    i = np.arange(M * M).reshape(M, M)
    f = np.stack([i[1:, :-1], i[1:, 1:], i[:-1, 1:], i[:-1, :-1]], -1).reshape(-1, 4)
    land = mesh('land', v, f, np.stack([U.ravel(), V.ravel()], 1))
    land.data.shade_smooth()
    walls = read('walls').reshape(-1, 3)
    if len(walls):
        mesh('walls', walls, np.arange(len(walls)).reshape(-1, 3))
    # trees: a six-sided spike each is plenty for a shadow
    t = read('trees').reshape(-1, 6)
    if len(t):
        a = np.arange(6) * np.pi / 3
        r = t[:, 3:4] * 0.15
        ring = np.stack([t[:, :1] + np.cos(a) * r, np.repeat(t[:, 1:2] + t[:, 3:4] * 0.1, 6, 1), t[:, 2:3] + np.sin(a) * r], -1)
        tip = t[:, None, :3] + np.stack([0 * r, t[:, 3:4], 0 * r], -1)
        tv = np.concatenate([ring, tip], 1).reshape(-1, 3)
        k = np.arange(6)
        tf = np.stack([k, (k + 1) % 6, np.full(6, 6)], 1)[None] + np.arange(len(t))[:, None, None] * 7
        mesh('trees', tv, tf.reshape(-1, 3))

    img = bpy.data.images.new('bake', N, N, float_buffer=True)
    mat = bpy.data.materials.new('white')
    mat.use_nodes = True
    mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (1, 1, 1, 1)
    mat.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0
    node = mat.node_tree.nodes.new('ShaderNodeTexImage')
    node.image = img
    mat.node_tree.nodes.active = node
    land.data.materials.append(mat)
    world = bpy.data.worlds.new('w')
    s.world = world
    world.use_nodes = True
    sky = world.node_tree.nodes['Background']
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.angle = 0.02
    so = bpy.data.objects.new('sun', sun)
    s.collection.objects.link(so)
    from mathutils import Vector

    so.rotation_euler = Vector((SUN[0], -SUN[2], SUN[1])).to_track_quat('Z', 'Y').to_euler()
    bpy.context.view_layer.objects.active = land
    land.select_set(True)
    out = []
    for power, white, times in ((np.pi, 0, 12), (0, 1, 40)):
        sun.energy = power
        sky.inputs[0].default_value = (white,) * 3 + (1,)
        s.cycles.samples = times
        bpy.ops.object.bake(type='DIFFUSE', use_clear=True, margin=0)
        a = np.empty(N * N * 4, 'f4')
        img.pixels.foreach_get(a)
        out.append(a.reshape(N, N, 4)[::-1, :, 0].copy())
    return out


def save(a, name, q):
    f = os.path.join(OUT, f'{ID}-{name}.webp')
    Image.fromarray(np.clip(a * 255 + 0.5, 0, 255).astype('uint8')).save(f, quality=q, method=6)
    print(name, os.path.getsize(f) // 1024, 'KB')


if __name__ == '__main__':
    c, rocky = colour()
    save(c, 'colour', 80)
    if 'colour' in sys.argv[3:]:  # only the ground's colour, for trying things out
        sys.exit()
    sun, sky = bake()
    sky = ndimage.gaussian_filter(sky, 0.7)
    marks = os.path.join(HERE, 'baked.json')  # what each place looked like when it was baked, for tests/world.test.mjs
    known = json.load(open(marks)) if os.path.exists(marks) else {}
    known[ID] = open(P + '/mark').read()
    json.dump(dict(sorted(known.items())), open(marks, 'w'), indent=2)
    save(np.stack([np.sqrt(np.clip(sun, 0, 1)), np.sqrt(np.clip(sky, 0, 1)), rocky], -1), 'light', 82)
