# Makes a place's own two pictures: <id>-light (shadows and open sky, baked in Blender) and <id>-colour (the ground from above).
#   node tools/world/plan.mjs <work folder> [ids]      writes down where everything is
#   python tools/world/ground.py <work folder> <id>    bakes it, about half a minute
#   python tools/world/soft.py                         then its tiny copies, for slow connections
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
    'ice': dict(grass=['#eef2f4', '#e2e9ed'], dry='#d5dee3', wet='#e8eef1', forest=['#ccd6d8', '#bcc8ca'], canopy=['#46544d', '#8d9b97'], rock=['#868b92', '#6c7178'], shore='#d5dee2', deep='#7fa9ba', dirt=['#c6d0d5', '#b3bec4'], mown='#e6edf0'),
    'alpine': dict(grass=['#6d7c42', '#5b6d39'], dry='#8f9155', wet='#56683a', forest=['#36442a', '#46532f'], canopy=['#1f2d1c', '#31422a'], rock=['#8d8a84', '#6a6865'], dirt=['#a89c86', '#8c806c'], mown='#7f8c4d'),
    'farms': dict(grass=['#727f49', '#63723f'], dry='#97905a', wet='#5f6a3d', mown='#7d8a4d'),
    'island': dict(grass=['#6f8046', '#5d703b'], dry='#93925a', wet='#5d7040', forest=['#3d4a2e', '#4a5733'], canopy=['#2c3b24', '#3f4e2d'], rock=['#8b8781', '#625f5b'], shore='#8f887a', deep='#2f4a50', dirt=['#a59a84', '#8b816d'], mown='#7f8a4c'),
    'beach': dict(grass=['#7f9447', '#6b833c'], dry='#a9a25e', wet='#6f8a40', forest=['#5f7038', '#76823f'], canopy=['#34502a', '#4b6832'], rock=['#e2cf9f', '#d3bd8a'], shore='#ecdcb2', deep='#8fc6bd', dirt=['#e3d2a4', '#d2bd8c'], mown='#8d9d50', sand='#ead9ac'),
    'desert': dict(grass=['#c08a5c', '#b0744a'], dry='#cfa273', wet='#a4653f', forest=['#a8764c', '#94683f'], canopy=['#9c7648', '#ab8353'], rock=['#b5623c', '#94492c'], shore='#c79a70', deep='#7a4a34', dirt=['#d0a47a', '#b98a60'], mown='#c29465', bands=['#b4572f', '#d59a68', '#9f4a2b', '#c97a4b', '#e2b483', '#a85231', '#c26a3e']),
    'coast': dict(grass=['#77854a', '#64773d'], dry='#a39a5c', wet='#5e703a', forest=['#44522f', '#525f38'], canopy=['#2f4025', '#435330'], rock=['#c9c0ab', '#a39a88'], shore='#d2c49c', deep='#3d6468', mown='#7f8d4c'),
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
    if look.get('kind') in ('farms', 'coast'):
        tame = smooth(0.5, 0.2, wood)
        for x, z, r in look.get('wild', []):  # nobody farms here
            tame = tame * smooth(r, r * 1.3, np.hypot(X - x, Z - z) + (mid - 0.5) * r * 0.4)
        c = farms(c, tame)
    # under the trees, then far off where the forest is only a picture
    c = mix(c, mix(np.broadcast_to(k['forest'][0], c.shape), k['forest'][1], small), wood * 0.85)
    off = np.hypot(np.maximum(0, np.abs(X - LEN / 2) - LEN / 2), Z)
    speck = rng.random((N, N))
    speck = np.clip(0.5 + (speck - ndimage.gaussian_filter(speck, 1.2)) * 1.1, 0, 1)
    c = mix(c, mix(np.broadcast_to(k['canopy'][0], c.shape), k['canopy'][1], speck), wood * smooth(230, 800, off) * 0.95)
    # bare rock where it's steep, and here and there in the open
    slabs = smooth(0.7, 0.8, noise(60, 5, 3)) * smooth(60, 200, off) * (1 - wood * 0.7) * ('sand' not in k)
    rocky = np.clip(smooth(0.42, 0.8, steep + 0.25 * (mid - 0.5)) + slabs, 0, 1)
    stone = mix(np.broadcast_to(k['rock'][0], c.shape), k['rock'][1], small)
    if 'bands' in k:  # cliffs of the desert, in layers, one for every few metres up
        at = (high + 4 * (mid - 0.5) + 1.5 * (small - 0.5)) / 11
        i = np.floor(at).astype(int) % len(k['bands'])
        layers = np.array(k['bands'])
        stone = mix(layers[i], layers[(i + 1) % len(layers)], smooth(0.75, 1, at % 1)) * (0.88 + 0.24 * small[..., None])
    c = mix(c, stone, rocky * 0.9)
    if 'sand' in k:  # dunes and beaches, with grass behind
        c = mix(c, k['sand'], np.maximum(smooth(-0.35, -0.9, high + (mid - 0.5) * 1.2), smooth(0.6, 0.7, noise(90, 4, 8)) * smooth(70, 130, off) * 0.8))
    # the shore: pebbles, then dark under water
    if look['land'].get('lakes') or look['land'].get('rivers') or look.get('sea'):
        over = high + look.get('sea', 1.4) - 1.4  # as if the water stood at -1.4, where lakes do
        wet = over + (small - 0.5) * 0.7
        by_water = ndimage.maximum_filter((over < -1).astype('f4'), 25)
        c = mix(c, k['shore'], smooth(0.5, -0.5, wet) * by_water)
        c = mix(c, k['deep'], smooth(-1.1, -3.2, wet))
        if look.get('sea'):  # sand and stones are darker where the waves have been
            c = c * (1 - 0.2 * smooth(-0.6, -1.1, over + (small - 0.5) * 0.4) * by_water)[..., None]
    if look.get('snowAt'):  # on the hilltops, and drifts that last all summer
        drifts = smooth(0.66, 0.74, noise(75, 4, 7, along=2.6)) * smooth(60, 260, off) * smooth(0.5, 1.5, high)
        c = mix(c, hexa('#eef3f5'), np.maximum(drifts, smooth(-25, 25, high - look['snowAt'] + (mid - 0.5) * 90)))
    if look['land'].get('frozen'):
        c = bay(c, small, mid)
    # what people have done to it: gardens, small fields, mown sides, tracks and yards
    ragged = (small - 0.5) * 7 + (mid - 0.5) * 5
    if look.get('lawns'):  # greener along the streets, and no two gardens quite the same
        lawn = mix(np.broadcast_to(hexa('#66803f'), c.shape), hexa('#87924f'), noise(26, 2, 4))
        c = mix(c, lawn, smooth(4, -6, road_edge('streets', '') - look['lawns'] + ragged) * (wood < 0.1) * 0.9)
    for x, z, a, b, turn, *how in look.get('fields', []):
        u, v = (X - x) * np.cos(turn) - (Z - z) * np.sin(turn), (X - x) * np.sin(turn) + (Z - z) * np.cos(turn)
        inside = np.minimum(a - np.abs(u), b - np.abs(v)) + ragged * 0.12
        rows = 1 + how[0].get('rows', 0) * np.sin(v * 1.1)
        c = mix(c, hexa(how[0]['colour']) * (rows * (0.9 + 0.2 * mid))[..., None], smooth(-0.6, 1.2, inside) * 0.85)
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
    c = mix(c, hexa('#83878a') * (0.93 + 0.12 * small[..., None]), smooth(0.8, -0.8, road_edge('', 'aprons')))
    street = road_edge('streets', '') + (small - 0.5) * 0.4
    c = mix(c, hexa('#a5a297'), smooth(3.2, 1.8, street) * 0.8)
    c = mix(c, hexa('#5d5f61') * (0.9 + 0.2 * small[..., None]), smooth(0.8, -0.8, street))
    edge = np.minimum(edge, street)
    return np.clip(c, 0, 1), np.clip(rocky * smooth(0, 6, edge) * (1 - mown), 0, 1)


# Fields: strips of crops and hay, a different way around in every quarter section, well away from the airfield
def farms(c, bare):
    size = 620
    i, j = np.floor(X / size), np.floor(Z / size)
    luck = lambda a, b, n: np.abs(np.sin(a * 127.1 + b * 311.7 + n * 74.7) * 43758.5453) % 1
    across = luck(i, j, 1) > 0.5
    n = 2 + np.floor(luck(i, j, 2) * 4)
    u, v = np.where(across, X, Z) / size, np.where(across, Z, X) / size
    strip = np.floor((u % 1) * n)
    crops = np.array([hexa(h) for h in ('#b9a550', '#5f7a38', '#8f9449', '#77603f', '#c9b160', '#4c6a34', '#a3a552')])
    crop = crops[(luck(i * 7 + strip, j * 5, 3) * 6.99).astype(int)]
    rows = 1 + 0.05 * np.sin((np.where(across, X, Z) + noise(300, 2, 3) * 14) * 0.7)
    crop = crop * rows[..., None] * (0.9 + 0.2 * noise(70, 3, 1)[..., None])
    edge = np.minimum(np.minimum(u % 1, 1 - u % 1) * size, np.abs(((u % 1) * n + 0.5) % 1 - 0.5) / n * size)
    edge = np.minimum(edge, np.minimum(v % 1, 1 - v % 1) * size)
    off = np.maximum(np.abs(X - LEN / 2) - LEN / 2, np.abs(Z) * 1.0)
    k = smooth(230, 330, off) * bare * smooth(3, 9, edge) * (luck(i, j, 5) > 0.12) * smooth(40, 16, high)
    return c + (crop - c) * k[..., None]


# A frozen bay: blown snow, clear blue ice where the wind sweeps it, and cracks that froze over again
def bay(c, small, mid):
    q = np.full((N, N), 9.0)
    for x, z, a, b, *s in look['land']['frozen']:
        q = np.minimum(q, 1 + (np.hypot((X - LEN / 2 - x) / a, (Z - z) / b) - 1) * (s[0] if s else 1))
    on = smooth(1.06, 0.98, q + (mid - 0.5) * 0.12)
    mix = lambda a, b, t: a + (b - a) * np.clip(t, 0, 1)[..., None]
    ice = mix(np.broadcast_to(hexa('#dce8ed'), c.shape), hexa('#eef3f5'), noise(110, 4, 3, along=2.6))
    swept = smooth(0.52, 0.68, noise(190, 4, 1, along=1.9) * 0.75 + small * 0.25)
    ice = mix(ice, mix(np.broadcast_to(hexa('#9cc6d6'), c.shape), hexa('#7fb2c6'), small), swept * 0.85)
    for size, seed, wide, dark in ((330, 2, 3.2, '#4f8ba3'), (140, 5, 1.7, '#6aa0b5'), (820, 6, 9, '#2f6780')):
        n = noise(size, 3, seed) - 0.5
        gz, gx = np.gradient(n, zs, xs)
        from_line = np.abs(n) / np.maximum(np.hypot(gx, gz), 0.35 / size)  # metres to the crack
        ice = mix(ice, hexa('#f4f8f9'), smooth(wide * 3.2, wide * 1.2, from_line) * 0.8)
        ice = mix(ice, hexa(dark), smooth(wide, wide * 0.35, from_line) * 0.85)
    return mix(c, ice, on)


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


# By the sea, the colours' see-through channel says how deep the water is, for water.js: 0.55 is the shore, and every
# metre down is 0.1 more. It's never 0, or the colour there would be lost.
def deep(c):
    if not look.get('sea'):
        return c
    return np.concatenate([c, np.clip(0.55 - 0.1 * (high + look['sea']), 0.1, 1)[..., None]], -1)


def save(a, name, q):
    f = os.path.join(OUT, f'{ID}-{name}.webp')
    Image.fromarray(np.clip(a * 255 + 0.5, 0, 255).astype('uint8')).save(f, quality=q, method=6, alpha_quality=80)
    print(name, os.path.getsize(f) // 1024, 'KB')


if __name__ == '__main__':
    c, rocky = colour()
    save(deep(c), 'colour', 80)
    if 'colour' in sys.argv[3:]:  # only the ground's colour, for trying things out
        sys.exit()
    sun, sky = bake()
    sky = ndimage.gaussian_filter(sky, 0.7)
    marks = os.path.join(HERE, 'baked.json')  # what each place looked like when it was baked, for tests/world.test.mjs
    known = json.load(open(marks)) if os.path.exists(marks) else {}
    known[ID] = open(P + '/mark').read()
    json.dump(dict(sorted(known.items())), open(marks, 'w'), indent=2)
    save(np.stack([np.sqrt(np.clip(sun, 0, 1)), np.sqrt(np.clip(sky, 0, 1)), rocky], -1), 'light', 82)
