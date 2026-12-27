"""Builds windows, doors and shops as 3D scenes in Blender and photographs each one from the front.
Run: blender -b --factory-startup -P make_tiles.py -- <folder with tex/ and mdl/ from Poly Haven> <output folder> [tile names]
One tile is one window bay: 3.6 m wide and 3.4 m high. Positions are given in 256ths, the same as in js/textures.js."""
import bpy, sys, os, math, random
from mathutils import Vector, Matrix

SRC, OUT, *ONLY = sys.argv[sys.argv.index('--') + 1:]
W, H, RES = 3.6, 3.4, 512
X = lambda px: px / 256 * W
Z = lambda px: (1 - px / 256) * H
rnd = random.Random(1)


# ---------- materials ----------
def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v < .04 else ((v + .055) / 1.055) ** 2.4 for v in c) + (1,)
cache = {}
def mat(colour, rough=.6, metal=0, glow=0):
    k = (colour, rough, metal, glow)
    if k not in cache:
        m = cache[k] = bpy.data.materials.new(str(k)); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = lin(colour); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
        if glow: b.inputs['Emission Color'].default_value = lin(colour); b.inputs['Emission Strength'].default_value = glow
    return cache[k]
def photo(name, size=1.5, tint=None, turn=0, bright=1.0):
    """A photographed surface wrapped round any shape; `size` is how many metres the picture covers."""
    k = (name, size, tint, turn, bright)
    if k not in cache:
        m = cache[k] = bpy.data.materials.new(str(k)); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']
        co = t.nodes.new('ShaderNodeTexCoord'); mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / size,) * 3; mp.inputs['Rotation'].default_value = (0, turn, 0)
        t.links.new(co.outputs['Object'], mp.inputs['Vector'])
        def img(kind):
            n = t.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(f'{SRC}/tex/{name}_{kind}.jpg', check_existing=True); n.projection = 'BOX'; n.projection_blend = .1
            t.links.new(mp.outputs['Vector'], n.inputs['Vector']); return n
        d = img('Diffuse'); hs = t.nodes.new('ShaderNodeHueSaturation'); hs.inputs['Value'].default_value = bright; t.links.new(d.outputs['Color'], hs.inputs['Color']); out = hs.outputs['Color']
        if tint:
            hs.inputs['Saturation'].default_value = 0; mx = t.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1
            t.links.new(out, mx.inputs[6]); mx.inputs[7].default_value = lin(tint); out = mx.outputs[2]
        t.links.new(out, b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = .75
    return cache[k]
def PAINT():
    m = mat('#f1f1f1', .9); m['paint'] = 1; return m  # plain: the game adds weathering across the whole wall


# ---------- shapes ----------
def add(mesh, m, at=(0, 0, 0), rot=(0, 0, 0), bevel=0, smooth=False):
    o = bpy.data.objects.new('o', mesh); bpy.context.collection.objects.link(o); o.location = at; o.rotation_euler = rot; mesh.materials.append(m)
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 2
    if smooth:
        for p in mesh.polygons: p.use_smooth = True
    return o
def box(x0, x1, y0, y1, z0, z1, m, bevel=.004, rot=(0, 0, 0)):
    s = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2]; me = bpy.data.meshes.new('b')
    v = [(a * s[0], b * s[1], c * s[2]) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]
    me.from_pydata(v, [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
    return add(me, m, ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), rot, min(bevel, min(s) * .8))
def lathe(outline, m, at, n=24, rot=(0, 0, 0), squash=1):
    me = bpy.data.meshes.new('l'); v = []; f = []
    for r, z in outline:
        for i in range(n): a = i / n * math.tau; v.append((math.cos(a) * r, math.sin(a) * r * squash, z))
    for j in range(len(outline) - 1):
        for i in range(n): f.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    f += [tuple(range(n))[::-1], tuple(range((len(outline) - 1) * n, len(outline) * n))]
    me.from_pydata(v, [], f); return add(me, m, at, rot, 0, True)
def rod(x, y, z, r, length, m, rot=(0, 0, 0)): return lathe([(r, -length / 2), (r, length / 2)], m, (x, y, z), 12, rot)
props = {}
def prop(name, at, size=None, turn=0, tilt=(0, 0)):
    """A scanned object from Poly Haven, standing on the given point, scaled to `size` metres at its longest."""
    if name not in props:
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{SRC}/mdl/{name}/{name}.gltf'); new = [o for o in bpy.data.objects if o not in before]; bpy.context.view_layer.update()
        parts = [(o.data, o.matrix_world.copy()) for o in new if o.type == 'MESH']; pts = [M @ Vector(c) for d, M in parts for c in [v.co for v in d.vertices]]
        lo = Vector([min(p[i] for p in pts) for i in range(3)]); hi = Vector([max(p[i] for p in pts) for i in range(3)])
        for o in new: bpy.data.objects.remove(o)
        props[name] = (parts, lo, hi)
    parts, lo, hi = props[name]; s = size / max(hi - lo) if size else 1
    M = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(tilt[0], 4, 'X') @ Matrix.Rotation(tilt[1], 4, 'Y') @ Matrix.Scale(s, 4) @ Matrix.Translation(-Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z)))
    for d, m in parts: o = bpy.data.objects.new(name, d); o.matrix_world = M @ m; bpy.context.collection.objects.link(o)
def text(s, x, y, z, size, m):
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.size = size; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.extrude = .004
    f = 'C:/Windows/Fonts/arialbd.ttf'
    if os.path.exists(f): c.font = bpy.data.fonts.load(f, check_existing=True)
    o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); o.location = (x, y, z); o.rotation_euler = (math.pi / 2, 0, 0); c.materials.append(m)


# ---------- walls and windows ----------
def wall(*hole):
    if not hole: return box(-.3, W + .3, 0, .3, -.3, H + .3, PAINT(), 0)
    x0, x1, z0, z1 = X(hole[0]), X(hole[1]), Z(hole[3]), Z(hole[2]); p = PAINT()
    for b in [(-.3, x0, -.3, H + .3), (x1, W + .3, -.3, H + .3), (x0, x1, -.3, z0), (x0, x1, z1, H + .3)]: box(b[0], b[1], 0, .3, b[2], b[3], p, 0)
GLASS = lambda: mat('#2c3f4c', .1)
def frame(a, b, c, d, m, w=.06, y0=.05, y1=.13):
    x0, x1, z0, z1 = X(a), X(b), Z(d), Z(c)
    for q in [(x0, x0 + w, z0, z1), (x1 - w, x1, z0, z1), (x0, x1, z0, z0 + w), (x0, x1, z1 - w, z1)]: box(q[0], q[1], y0, y1, q[2], q[3], m)
def panes(a, b, c, d, m, rows=3):
    x0, x1, z0, z1 = X(a), X(b), Z(d), Z(c); box(x0, x1, .12, .13, z0, z1, GLASS(), 0)
    box(x0 + (x1 - x0) * .12, x1 - (x1 - x0) * .5, .119, .12, z0 + .1, z1 - .05, mat('#46606e', .3), 0)  # a pale curtain behind the glass
    frame(a, b, c, d, m, .055, .07, .115)
    for i in range(1, rows): z = z0 + (z1 - z0) * i / rows; box(x0, x1, .08, .11, z - .014, z + .014, m)
def louvre(a, b, c, d, m, y=.0, gaps=2):
    frame(a, b, c, d, m, .07, y, y + .05); x0, x1, z0, z1 = X(a), X(b), Z(d), Z(c); z = z0 + .09
    while z < z1 - .09: box(x0 + .06, x1 - .06, y + .012, y + .024, z - .024, z + .024, m, .002, (-.62, 0, 0)); z += .046
    for i in range(1, gaps): q = z0 + (z1 - z0) * i / gaps; box(x0, x1, y - .002, y + .05, q - .04, q + .04, m)
    box(x0, x1, y + .045, y + .05, z0, z1, mat('#15120f'), 0)
OLDGREEN = lambda: photo('green_rough_planks', .9, None, math.pi / 2, .9)
OLDWOOD = lambda: photo('weathered_brown_planks', 1.3, None, math.pi / 2, 1.25)
def ledge(): p = PAINT(); box(-.3, W + .3, -.03, .1, -.1, .1, p); box(-.3, W + .3, -.015, .1, .1, .13, p)

def casement(): wall(72, 184, 58, 192); ledge(); frame(72, 184, 58, 192, OLDWOOD(), .05); panes(74, 128, 60, 190, OLDWOOD()); panes(128, 182, 60, 190, OLDWOOD())
def shutters(): wall(72, 184, 58, 192); ledge(); box(X(66), X(190), -.08, .05, Z(199), Z(192), PAINT()); louvre(72, 128, 58, 192, OLDGREEN()); louvre(128, 184, 58, 192, OLDGREEN())
def plain(): wall(); ledge()
def concrete(): box(-.3, W + .3, 0, .3, -.3, H + .3, PAINT(), 0)
def balconyDoors():
    wall(66, 190, 44, 250); ledge(); p = PAINT(); w = photo('wood_shutter', 1.6, None, 0, .85); frame(62, 194, 40, 254, p, .06, -.03, .1)
    for a, b in ((67, 128), (128, 189)): louvre(a, b, 76, 249, w, .03, 2)
    panes(67, 128, 46, 75, w, 1); panes(128, 189, 46, 75, w, 1)
def modern():
    wall(40, 166, 56, 178); ledge(); m = mat('#dfe5e4', .4); frame(40, 166, 56, 178, m, .05)
    panes(42, 103, 58, 176, m, 1); panes(103, 164, 58, 176, m, 1); s = mat('#c9cfd0', .35, .6)
    for i in range(1, 12): rod(X(40 + i * 10.5), .01, (Z(56) + Z(178)) / 2, .011, Z(56) - Z(178), s)
    for q in (76, 117, 158): box(X(40), X(166), 0, .015, Z(q) - .012, Z(q) + .012, s)
    x0, x1, z0, z1 = X(184), X(242), Z(192), Z(148); c = mat('#dcdcd2', .5); box(x0, x1, -.28, 0, z0, z1, c, .02)  # air conditioner
    cx, cz = X(205), Z(170); r = .24
    lathe([(r, 0), (r, .02), (r - .02, .02)], mat('#3c4142', .5), (cx, -.27, cz), 32, (math.pi / 2, 0, 0))
    for i in range(6): lathe([(r * (i + 1) / 6.2, 0), (r * (i + 1) / 6.2 + .004, .012)], mat('#b9bbb4', .4), (cx, -.291, cz), 32, (math.pi / 2, 0, 0))
    for i in range(7): box(X(226), X(239), -.29, -.28, z0 + .07 + i * .06, z0 + .1 + i * .06, mat('#8d918c'))
    rod(X(207), -.03, Z(224), .025, 1, mat('#cfcfc6'))
def oldWood():
    wall(28, 228, 70, 196); ledge(); w = OLDWOOD(); dark = photo('weathered_brown_planks', 1.1, None, math.pi / 2, .8); box(X(28), X(228), .1, .12, Z(196), Z(70), dark, 0)
    n = 6
    for i in range(n):
        a = 28 + i * 200 / n; b = a + 200 / n; frame(a, b, 70, 196, w, .05, .02, .1)
        for c, d in ((74, 128), (134, 192)): box(X(a) + .08, X(b) - .08, .06, .1, Z(d) + .05, Z(c) - .05, w, .015)
    for z in (Z(178), Z(214)): box(X(24), X(232), -.1, -.04, z - .035, z + .035, w)
    for i in range(17): x = X(27 + i * 12.6); lathe([(.018, 0), (.03, .1), (.018, .2), (.034, .3), (.018, .45)], w, (x, -.07, Z(214)), 10)
def arched():
    p = PAINT(); box(-.3, W + .3, .1, .3, -.3, H + .3, p, 0); ledge(); cx = W / 2; zc = Z(102)
    def ring(r0, r1, y0, y1, m):
        me = bpy.data.meshes.new('a'); v = []; f = []; n = 28
        for i in range(n + 1):
            a = math.pi * i / n
            for r in (r0, r1):
                for y in (y0, y1): v.append((cx + math.cos(a) * r, y, zc + math.sin(a) * r))
        for i in range(n): q = i * 4; f += [(q, q + 2, q + 6, q + 4), (q + 2, q + 3, q + 7, q + 6), (q, q + 4, q + 5, q + 1)]
        me.from_pydata(v, [], f); add(me, m)
    r = X(46); ring(r, r + .17, -.03, .1, p); ring(0, r, .095, .1, GLASS())
    for s in (-1, 1): box(cx + s * (r + .085) - .085, cx + s * (r + .085) + .085, -.03, .1, Z(214), zc, p)
    box(cx - r, cx + r, .09, .1, Z(214), zc, GLASS(), 0); box(cx - r - .25, cx + r + .25, -.08, .1, Z(224), Z(214), p)
    for x in (cx - r / 3, cx + r / 3): box(x - .02, x + .02, .05, .1, Z(214), zc + r * .92, p)
    for z in (Z(134), Z(174), zc): box(cx - r, cx + r, .05, .1, z - .018, z + .018, p)
def tiles(): box(-.3, W + .3, 0, .3, -.3, H + .3, photo('clay_roof_tiles_02', 3.4, None, 0, .72), 0)
def metal(): m = photo('worn_corrugated_iron', 1.8, '#ffffff', 0, 2.0); m['paint'] = 1; box(-.3, W + .3, 0, .3, -.3, H + .3, m, 0)
def roller(): m = photo('painted_metal_shutter', 2.0, None, 0, 1.15); box(-.3, W + .3, 0, .3, -.3, H + .3, m, 0)
def floor(): box(-.3, W + .3, 0, .3, -.3, H + .3, photo('terrazzo_tiles', 1.8, None, 0, 1.3), 0)


# ---------- shops ----------
L, R, TOP, DEEP = X(14), X(242), Z(74), 1.5
def room(back, side=None, ceiling='#d9d2c2', ground=None):
    p = PAINT(); box(-.3, L, 0, .3, -.3, H + .3, p, 0); box(R, W + .3, 0, .3, -.3, H + .3, p, 0); box(L, R, 0, .3, TOP, H + .3, p, 0)
    box(L, R, DEEP, DEEP + .1, 0, TOP, back, 0); s = side or back
    box(L - .1, L, .01, DEEP, 0, TOP, s, 0); box(R, R + .1, .01, DEEP, 0, TOP, s, 0); box(L, R, 0, DEEP, TOP, TOP + .1, mat(ceiling), 0); box(L, R, -1, DEEP, -.1, 0, ground or photo('terrazzo_tiles', 1.5), 0)
    for x in (L + .8, R - .8):  # tube lights
        box(x - .45, x + .45, .55, .6, TOP - .07, TOP - .04, mat('#fff2d8', .5, 0, 7), .01)
def shelf(x0, x1, y, z, m, d=.32): box(x0, x1, y - d, y, z - .03, z, m)
def fill(x0, x1, y, z, kinds, gap=.02):
    x = x0 + .03
    while True:
        k = rnd.choice(kinds); w = k(x, y, z, False)
        if x + w > x1 - .02: break
        k(x, y, z, True); x += w + gap
def boxes(cols, w=(.1, .26), h=(.12, .3)):
    def f(x, y, z, go, s={}):
        if not go: s['w'] = rnd.uniform(*w); return s['w']
        a = rnd.uniform(*h); c = rnd.choice(cols); box(x, x + s['w'], y - .28, y - .05, z, z + a, mat(c), .006)
        box(x + .015, x + s['w'] - .015, y - .283, y - .28, z + a * .35, z + a * .7, mat(rnd.choice(['#f6efdd', '#f4d35e', '#ffffff', '#20304a'])), 0); return 0
    return f
def jars(cols, r=(.05, .075), h=(.17, .26)):
    def f(x, y, z, go, s={}):
        if not go: s['r'] = rnd.uniform(*r); return s['r'] * 2
        q, t = s['r'], rnd.uniform(*h); lathe([(q * .9, 0), (q, .02), (q, t * .72), (q * .7, t * .82), (q * .7, t * .86)], mat(rnd.choice(cols), .18), (x + q, y - .15, z), 20)
        lathe([(q * .78, t * .86), (q * .78, t)], mat(rnd.choice(['#b3261e', '#d9a514', '#e8e4da', '#2b5d3a']), .4), (x + q, y - .15, z), 20); lathe([(q * 1.012, t * .25), (q * 1.012, t * .58)], mat('#f3ead2'), (x + q, y - .15, z), 20); return 0
    return f
def thing(name, size, w):
    def f(x, y, z, go):
        if not go: return w
        prop(name, (x + w / 2, y - .16, z), size, rnd.uniform(-.3, .3)); return 0
    return f
def sack(x, y, r, heap):
    lathe([(r * .8, 0), (r, .08), (r * 1.02, .3), (r * .94, .4), (r * 1.04, .44), (r * .98, .46)], mat('#c9b48a', .95), (x, y, 0), 22)
    lathe([(r * .95, .42), (r * .75, .49), (r * .35, .55), (.01, .57)], mat(heap, .95), (x, y, 0), 22)
    for _ in range(60): a = rnd.random() * math.tau; q = r * .88 * math.sqrt(rnd.random()); lathe([(.012, 0), (.02, .012), (.004, .026)], mat(heap, .9), (x + math.cos(a) * q, y + math.sin(a) * q, .43 + .12 * (1 - (q / r) ** 2)), 6)
def garment(x, y, z, c, long=.75, w=.46, turn=0, sleeves=True):
    n, k = 18, 14; v = []; f = []; me = bpy.data.meshes.new('g'); ph = rnd.random() * 9
    for j in range(k + 1):
        t = j / k; half = (w * .5) * (.55 + .45 * min(1, t * 6) if t < .17 else .86 + .2 * t)
        for i in range(n + 1): u = i / n * 2 - 1; v.append((u * half, -.05 * (1 - u * u) - .022 * math.sin(u * 9 + ph + t) * (.3 + t), -t * long - .045 * abs(u) * (1 if t < .17 else 1)))
    for j in range(k):
        for i in range(n): q = j * (n + 1) + i; f.append((q, q + 1, q + n + 2, q + n + 1))
    me.from_pydata(v, [], f); m = mat(c, .85); o = add(me, m, (x, y, z), (0, 0, turn), 0, True); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .02
    if sleeves:
        for q in (-1, 1): lathe([(.075, 0), (.07, -.2), (.06, -.38)], m, (x + q * w * .43 * math.cos(turn), y + q * w * .43 * math.sin(turn), z - .08), 12, (0, -.28 * q, 0), .6)
    rod(x, y, z + .03, .006, .09, mat('#c9c9c9', .3, 1))
SILK = ['#b3202a', '#d7486b', '#e8b93f', '#2f6f9a', '#f1e8da', '#3f8f6a', '#7c3f94', '#1f2a44', '#e07b1a', '#efc4cf', '#111417', '#c9dfe8']
def menu(x, z, lines, w=.62, h=.7, c='#b3261e'):
    box(x, x + w, DEEP - .03, DEEP, z, z + h, mat(c, .4)); box(x + .025, x + w - .025, DEEP - .034, DEEP - .03, z + .025, z + h - .025, mat('#fdf6e0', .4), 0)
    for i, l in enumerate(lines): text(l, x + w / 2, DEEP - .036, z + h - .1 - i * (h - .12) / len(lines), .085 if i else .11, mat(c if i == 0 else '#26221e'))
def cabinet(x0, x1, fillers, y=.35):
    s = mat('#b9c0c2', .3, .9); box(x0, x1, y, y + .55, 0, .82, s, .01); box(x0 + .05, x1 - .05, y - .004, y, .1, .74, mat('#a8302a', .4), .0)
    for x in (x0, x1 - .025): box(x, x + .025, y, y + .55, .82, 1.45, s)
    box(x0, x1, y, y + .55, 1.45, 1.48, s); box(x0, x1, y + .05, y + .5, 1.12, 1.13, mat('#d6dde0', .1))
    for z in (.83, 1.14):
        x = x0 + .12
        while x < x1 - .1: rnd.choice(fillers)(x, y + .25, z); x += .2
def bowl(col): return lambda x, y, z: (lathe([(.05, 0), (.095, .06), (.1, .075)], mat('#f4f1ea', .2), (x, y, z), 20), lathe([(.09, .06), (.05, .1), (.005, .115)], mat(col, .7), (x, y, z), 14))
def stool(x, y, c): box(x - .15, x + .15, y - .15, y + .15, .27, .3, mat(c, .35), .012); [rod(x + a * .12, y + b * .12, .135, .017, .27, mat(c, .35), (b * -.08, a * .08, 0)) for a in (-1, 1) for b in (-1, 1)]
def table(x, y, c='#2f6fc4', w=.55): box(x - w / 2, x + w / 2, y - .25, y + .25, .5, .53, mat(c, .35), .01); [box(x + a * w * .4 - .02, x + a * w * .4 + .02, y + b * .2 - .02, y + b * .2 + .02, 0, .5, mat(c, .35)) for a in (-1, 1) for b in (-1, 1)]
WHITE_TILES = lambda: photo('long_white_tiles', 1.7, None, 0, 1.0)
def eatery(title, dishes, foods, wallm=None, seats='#c8241c', steam=True):
    room(wallm or WHITE_TILES()); cabinet(L + .1, L + 1.45, foods); menu(L + 1.75, 1.45, [title] + dishes); prop('wall_clock', (R - .45, DEEP - .06, 1.75), .3)
    prop('brass_pot_01', (L + .45, .75, 1.49), .4); lathe([(.24, 0), (.24, .5), (.26, .52)], mat('#c3c8c9', .25, 1), (R - .35, .8, 0), 28); table(R - 1.0, .75, '#9aa3a6', .7); stool(R - 1.45, .45, seats); stool(R - .75, .3, seats); stool(R - 1.15, 1.2, seats)
    lathe([(.035, 0), (.035, .17), (.014, .2), (.014, .24)], mat('#c0392b', .3), (R - 1.1, .72, .53), 12); lathe([(.035, 0), (.035, .14), (.02, .17)], mat('#3a2416', .2), (R - .98, .75, .53), 12)
MEAT, HERB, NOODLE, GOLD = bowl('#a4512b'), bowl('#5d8a34'), bowl('#f1e6cb'), bowl('#d99a35')
def loaf(x, y, z): [lathe([(.004, -.12), (.035, -.09), (.045, 0), (.035, .09), (.004, .12)], mat('#c98638', .8), (x + i * .06 - .03, y, z + .045 + (i % 2) * .06), 14, (1.2, 0, .3 * i)) for i in range(3)]
def s_pho(): eatery('PHỞ', ['Tái 50k', 'Chín 50k', 'Gà 45k'], [MEAT, NOODLE, HERB])
def s_cafe():
    room(photo('weathered_brown_planks', 1.6, None, 0, 1.5), None, '#8d7a5e'); w = photo('wood_shutter', 1.4)
    for z in (1.3, 1.75, 2.15): shelf(L + .1, R - .1, DEEP, z, w); fill(L + .1, R - .1, DEEP, z, [jars(['#3a2110', '#5a3620', '#efe6d2']), thing('tea_set_01', .3, .32), boxes(['#4a2c1a', '#c9a36a', '#e9dfc8'], (.09, .16), (.14, .24))])
    box(L + .1, L + 1.7, .5, .95, 0, 1.0, w, .01); box(L + .05, L + 1.75, .45, 1.0, 1.0, 1.05, mat('#2a1c14', .3), .008); prop('potted_plant_04', (L + .3, .7, 1.05), .4); prop('wooden_bowl_01', (L + .8, .7, 1.05), .22); lathe([(.05, 0), (.05, .1), (.07, .11), (.07, .16)], mat('#c9ced1', .2, 1), (L + 1.2, .7, 1.05), 16)
    table(R - .55, .75, '#6b452c', .6); stool(R - 1.0, .5, '#7a5233'); stool(R - .3, .35, '#7a5233')
def s_buncha(): eatery('BÚN CHẢ', ['Suất 45k', 'Nem 10k', 'Trà đá 5k'], [MEAT, HERB, NOODLE, GOLD], photo('long_white_tiles', 1.7, '#f3dc9c', 0, 1.1), '#2f6fc4')
def s_bia():
    room(photo('worn_mossy_plasterwall', 2.4, '#f2e2a8', 0, 1.7)); menu(L + .2, 1.3, ['BIA HƠI', 'Cốc 12k', 'Lạc 15k', 'Mực 90k'], .75, .85, '#1f7a3d')
    for i in range(4): lathe([(.2, 0), (.24, .06), (.24, .54), (.2, .6)], mat('#c0c6c8', .25, 1), (R - .35 - i * .52, 1.15, 0), 28)
    for i in range(3): lathe([(.2, 0), (.24, .06), (.24, .54), (.2, .6)], mat('#c0c6c8', .25, 1), (R - .6 - i * .52, 1.15, .6), 28)
    for tx in (L + .6, L + 1.9):
        table(tx, .5); [stool(tx + d, .5 + e, '#2f6fc4' if tx < 1.5 else '#c8241c') for d, e in ((-.45, 0), (.45, -.05), (0, .5))]
        for i in range(4): q = (tx - .18 + i * .12, .4 + (i % 2) * .15, .53); lathe([(.032, 0), (.04, .12)], mat('#e0a12c', .1), q, 14); lathe([(.04, .12), (.04, .145), (.02, .155)], mat('#fffaf0', .9), q, 14)
def s_taphoa():
    room(mat('#e6dfcf')); m = mat('#d5d8d6', .4)
    snack = [boxes(['#c0392b', '#f4d35e', '#2f8f5b', '#2b62a8', '#e07b1a', '#7c3f94', '#f1efe8']), boxes(['#c0392b', '#f4d35e', '#2f8f5b', '#e2557c', '#2b62a8'], (.07, .13), (.2, .32)), boxes(['#e07b1a', '#f1efe8', '#2f8f5b', '#c0392b'], (.16, .3), (.1, .17)), thing('russian_food_cans_01', .42, .42), jars(['#2f8f5b', '#8a2a1c', '#d9a514', '#3a2110'], (.035, .045), (.24, .33)), jars(['#c9843a', '#d9cf9c', '#6b2b18', '#8a9a52'])]
    for z in (.35, .78, 1.2, 1.62, 2.04): shelf(L + .05, R - .05, DEEP, z, m, .36); fill(L + .05, R - .05, DEEP, z, snack)
    for i in range(3): prop(f'plastic_crate_0{i + 1}', (L + .35 + i * .55, .45, 0), .5, .1 * i)
    for i, n in enumerate(('food_lime_01', 'food_apple_01', 'food_pears_asian_01')):
        for k in range(12): prop(n, (L + .2 + i * .55 + (k % 4) * .1, .33 + (k // 4) * .1, .22 + rnd.random() * .04), .08, rnd.random() * 6)
    prop('plastic_bottle_gallon', (R - .3, .5, 0), .36); prop('plastic_bottle_gallon', (R - .6, .6, 0), .36, 1); 
    for i in range(9): x = L + .3 + i * .33; box(x, x + .17, .1, .13, TOP - .55 - (i % 3) * .05, TOP - .12, mat(rnd.choice(['#e8b93f', '#c0392b', '#2f8f5b', '#e07b1a']), .3), .012)
def clothes(cols, two=True):
    room(mat('#efe6d8', .8), None, '#efe6d8', photo('long_white_tiles', 1.6)); s = mat('#c9ced1', .25, 1)
    rod((L + R) / 2, DEEP - .15, 2.2, .014, R - L, s, (0, math.pi / 2, 0)); x = L + .25
    while x < R - .2: garment(x, DEEP - .12, 2.14, rnd.choice(cols), rnd.uniform(.6, .85), .44, rnd.uniform(-.25, .25)); x += .36
    rod((L + R) / 2, DEEP - .35, 1.22, .014, R - L, s, (0, math.pi / 2, 0)); x = L + .16
    while x < R - .1: garment(x, DEEP - .35, 1.17, rnd.choice(cols), rnd.uniform(.75, .95), .42, 1.1 + rnd.uniform(-.2, .2), False); x += .11
def s_lua():
    clothes(SILK)
    for i, c in enumerate(('#b3202a', '#e8b93f', '#2f6f9a')):  # áo dài on stands
        x = L + .45 + i * 1.12; lathe([(.03, 0), (.03, .75)], mat('#2a211b'), (x, .4, 0), 10); lathe([(.17, .55), (.15, .85), (.13, 1.0), (.17, 1.22), (.17, 1.36), (.06, 1.44), (.05, 1.52), (.0, 1.53)], mat(c, .5), (x, .4, 0), 24, (0, 0, 0), .6); garment(x, .4, 1.1, c, .95, .34, 0, False)
def s_banhmi(): eatery('BÁNH MÌ', ['Trứng 20k', 'Pate 25k', 'Thịt 30k'], [loaf, loaf, HERB, MEAT], photo('long_white_tiles', 1.7, '#f6c98a', 0, 1.1))
def s_lantern():
    room(photo('worn_mossy_plasterwall', 2.4, '#c98a5a', 0, 1.6), None, '#7a4a2c')
    for i in range(46):
        r = rnd.uniform(.1, .2); x = rnd.uniform(L + .2, R - .2); y = rnd.uniform(.25, DEEP - .25); z = rnd.uniform(.75, TOP - .3); c = rnd.choice(['#e23a24', '#f2a53a', '#d9366e', '#ffd24a', '#3f9f8a', '#e23a24', '#5a7fd0', '#f4e6c8']); k = rnd.choice([.75, 1.0, 1.3])
        m = mat(c, .6, 0, .55); lathe([(r * .35, -r * k)] + [(r * math.cos(t) * (1 + .04 * (j % 2)), r * k * math.sin(t)) for j, t in enumerate([-1.1 + q * 2.2 / 14 for q in range(15)])] + [(r * .35, r * k)], m, (x, y, z), 20)
        for q in (-1, 1): lathe([(r * .38, -.012), (r * .38, .012)], mat('#c9952b', .3, .8), (x, y, z + q * r * k), 14)
        lathe([(.012, 0), (.028, -.16)], mat('#c9241c'), (x, y, z - r * k), 8); rod(x, y, z + r * k + .3, .003, .6, mat('#3a2a1a'))
    for i in range(5): box(L + .1 + i * .62, L + .62 + i * .62, .4, .9, 0, .4 + .1 * (i % 2), photo('wood_shutter', 1.2), .01)
def s_trada():
    room(photo('worn_mossy_plasterwall', 2.4, '#bfe0d2', 0, 1.7)); menu(L + 1.3, 1.4, ['TRÀ ĐÁ', '5k', 'Nhân trần', 'Hướng dương'], .75, .75, '#2c7f78'); table(L + .7, .6, '#8a5a34', .8)
    for z in (1.3, 1.7): shelf(R - 1.0, R - .1, DEEP, z, mat('#8a5a34')); fill(R - 1.0, R - .1, DEEP, z, [jars(['#c9843a', '#8a9a52', '#e2cf9c', '#6b2b18'])])
    for i in range(5): lathe([(.05, 0), (.06, .18), (.045, .2)], mat(rnd.choice(['#c9843a', '#e9d9b0', '#7a3b1c', '#d9a83f']), .15), (L + .42 + i * .14, .6, .53), 18)
    lathe([(.16, 0), (.18, .2), (.18, .42), (.1, .48), (.05, .5)], mat('#2f8f5b', .3), (L + .35, .9, .0), 24); [stool(L + 1.35 + i * .42, .45 + (i % 2) * .4, ['#c8241c', '#2f6fc4'][i % 2]) for i in range(5)]
def s_suaxe():
    room(photo('worn_mossy_plasterwall', 2.4, '#aeb6b8', 0, 1.5), None, '#8d8d86', photo('asphalt_04', 1.5, None, 0, .7))
    for i in range(10): prop('old_tyre', (L + .35 + (i % 5) * .62, DEEP - .13, 1.12 + (i // 5) * .62), .58, 0, (0, 0))
    for i in range(4): lathe([(.18, 0), (.29, .01), (.31, .07), (.29, .13), (.18, .14)], mat('#1b1b1c', .85), (R - .42, .75, i * .145), 30)
    box(L + .1, L + 1.5, .8, 1.3, .7, .76, photo('weathered_brown_planks', 1.2), .005); [box(L + .15 + i * 1.2, L + .22 + i * 1.2, .85, 1.25, 0, .7, mat('#4a4f52')) for i in range(2)]
    fill(L + .15, L + 1.45, 1.25, .76, [boxes(['#c0392b', '#28323c', '#d9a514', '#2b62a8'], (.12, .3), (.1, .24)), jars(['#1d1d1f', '#c0392b', '#d9a514'])]); box(L + .2, L + .75, .3, .6, 0, .3, mat('#b3202a', .35), .02); lathe([(.12, 0), (.12, .6), (.05, .7)], mat('#2b62a8', .35), (L + 1.75, .9, 0), 20)
    for i in range(12): x = L + 1.75 + (i % 6) * .16; rod(x, DEEP - .02, .95 + (i // 6) * -.3, .012, .2, mat('#aab0b2', .3, 1))
def shoe(x, y, z, c, t=0):
    m = mat(c, .4); lathe([(.001, -.13), (.032, -.11), (.042, -.02), (.036, .07), (.03, .12), (.001, .135)], m, (x, y, z + .035), 14, (math.pi / 2, 0, t), 1); lathe([(.03, 0), (.034, .05), (.03, .075)], m, (x, y + .08, z + .03), 12); box(x - .04, x + .04, y - .13, y + .13, z, z + .014, mat('#efece4'), .004)
def s_giay():
    room(mat('#f0eae0'), None, '#f0eae0', photo('long_white_tiles', 1.6)); m = mat('#ffffff', .4)
    for z in (.3, .62, .94, 1.26, 1.58, 1.9): 
        shelf(L + .05, R - .05, DEEP, z, m, .34); x = L + .15
        while x < R - .15: c = rnd.choice(['#111417', '#6b3f22', '#f1efe8', '#b3202a', '#2b62a8', '#c9a36a', '#e2557c', '#3f6f5a']); shoe(x, DEEP - .18, z, c); shoe(x + .095, DEEP - .18, z, c); x += .24
    for i in range(3): box(L + .3 + i * 1.0, L + .95 + i * 1.0, .3, .75, 0, .42, mat('#7b5bb0', .5), .02); [shoe(L + .42 + i * 1.0 + k * .13, .52, .42, rnd.choice(['#111417', '#6b3f22', '#c9a36a', '#b3202a'])) for k in range(4)]
def s_che(): eatery('CHÈ & KEM', ['Chè 25k', 'Kem 20k', 'Caramen 15k'], [bowl('#e2557c'), bowl('#f4f0e6'), bowl('#7fae4a'), bowl('#6b2b4a'), GOLD], photo('long_white_tiles', 1.7, '#f7c3cf', 0, 1.15), '#e2557c')
def s_thuoc():
    w = photo('wood_shutter', 1.8, None, 0, .75); room(w, w, '#6b452c'); d = photo('wood_shutter', 1.2, None, 0, 1.05)
    for r in range(8):
        for c in range(12): x = L + .08 + c * .262; z = .55 + r * .165; box(x, x + .245, DEEP - .06, DEEP, z, z + .148, d, .008); lathe([(.012, 0), (.018, .012)], mat('#d9a53a', .25, 1), (x + .12, DEEP - .06, z + .05), 10, (math.pi / 2, 0, 0)); box(x + .055, x + .19, DEEP - .063, DEEP - .06, z + .085, z + .125, mat('#f3e6c0'), 0)
    shelf(L + .05, R - .05, DEEP, 1.92, w, .36); fill(L + .05, R - .05, DEEP, 1.92, [jars(['#8a5a2c', '#c9a36a', '#6b2b18', '#a8b06a', '#e2cf9c'], (.07, .1), (.24, .36))])
    for i, h in enumerate(('#a8592c', '#d9b36a', '#6b7a3a', '#c9402c', '#8a6a4a', '#e2cf9c')): sack(L + .32 + i * .52, .45 + .3 * (i % 2), .2, h)
def s_dogo():
    room(photo('worn_mossy_plasterwall', 2.4, '#e8d2ac', 0, 1.6)); w = photo('wood_shutter', 1.3, None, 0, 1.0); k = photo('weathered_brown_planks', 1.2, None, 0, 1.6)
    prop('wooden_display_shelves_01', (L + .75, DEEP - .3, 0), 1.9) ; prop('painted_wooden_shelves', (R - .7, DEEP - .3, 0), 1.6)
    for i in range(3):  # carved round tables and stools
        x = L + .55 + i * 1.05; lathe([(.16, 0), (.06, .06), (.05, .2), (.09, .3), (.05, .38), (.26, .44), (.27, .48)], w if i % 2 else k, (x, .5, 0), 28)
        lathe([(.02, 0), (.06, .03), (.075, .12), (.04, .2), (.045, .26)], mat(['#8a4a2a', '#c9a36a', '#3a6f66'][i], .3), (x, .5, .48), 20)
    for i in range(6): lathe([(.17, 0), (.17, .012), (.12, .02)], w if i % 2 else k, (L + 1.5 + (i % 3) * .38, DEEP - .02, 1.5 + (i // 3) * .42), 28, (math.pi / 2, 0, 0))
def s_vangbac():  # gold and silver: a lit glass counter, red velvet trays, jewellery on busts behind
    room(mat('#f1e4c6'), None, '#f5efe0', photo('long_white_tiles', 1.6)); gold, silver, red = mat('#f0b429', .22, 1), mat('#dfe3e6', .2, 1), mat('#8e1420', .9)
    ring = lambda x, y, z, m, r=.03: lathe([(r, -.006), (r + .009, 0), (r, .006), (r - .006, 0), (r, -.006)], m, (x, y, z), 18, (math.pi / 2, 0, 0))
    for k in range(3):
        a = L + .12 + k * 1.02; box(a, a + .92, DEEP - .16, DEEP, .95, 2.15, mat('#5a2a1c', .4), .01); box(a + .04, a + .88, DEEP - .165, DEEP - .16, .99, 2.11, red, 0); box(a + .04, a + .88, DEEP - .24, DEEP - .16, 2.12, 2.15, mat('#fff0c8', .5, 0, 5), 0)
        for i in range(4):
            x = a + .15 + i * .205; lathe([(.05, 0), (.075, .1), (.08, .2), (.03, .27), (.028, .34)], mat('#f3ead8', .8), (x, DEEP - .23, 1.62), 18, (0, 0, 0), .6); box(a + .04, a + .88, DEEP - .32, DEEP - .16, 1.59, 1.62, mat('#d6dde0', .1), 0)
            for j in range(3): ring(x, DEEP - .3, 1.8 - j * .035, gold if (i + k) % 3 else silver, .035 + j * .013)
            for j in range(3): ring(x, DEEP - .19, 1.5 - j * .17, silver if (i + j) % 3 == 0 else gold, .045)
    box(L + .1, R - .1, .32, .82, 0, .62, mat('#7a1a1f', .35), .015); box(L + .1, R - .1, .31, .32, .5, .56, gold, 0); box(L + .1, R - .1, .32, .82, .98, 1.0, mat('#cfd8da', .08), .004)
    for x in (L + .1, L + 1.13, R - 1.15, R - .12): box(x, x + .02, .32, .34, .62, .98, silver, 0)
    box(L + .12, R - .12, .8, .82, .62, .98, mat('#fff0c8', .5, 0, .55), 0)
    for i in range(9):
        x = L + .18 + i * .335; box(x, x + .29, .4, .74, .62, .7, red, .01, (.35, 0, 0))
        for q in range(10): ring(x + .035 + (q % 5) * .054, .42 + (q // 5) * .13, .74 + (q // 5) * .07, silver if i % 3 == 1 else gold, .019)

SHOPS = [s_pho, s_cafe, s_buncha, s_bia, s_taphoa, s_lua, s_banhmi, s_lantern, s_trada, s_suaxe, s_giay, s_che, s_thuoc, s_dogo, s_vangbac]
ALL = {f.__name__: f for f in (casement, plain, shutters, balconyDoors, modern, oldWood, concrete, tiles, metal, roller, floor, arched)} | {f'shop{i}': f for i, f in enumerate(SHOPS)}

# ---------- the camera ----------
s = bpy.context.scene
s.render.engine = 'CYCLES'; s.cycles.samples = 96; s.cycles.use_denoising = True; s.render.resolution_x = s.render.resolution_y = RES; s.view_settings.view_transform = 'Standard'; s.render.image_settings.file_format = 'PNG'
p = bpy.context.preferences.addons['cycles'].preferences
for kind in ('OPTIX', 'CUDA'):
    try: p.compute_device_type = kind; p.get_devices(); s.cycles.device = 'GPU'; [setattr(d, 'use', d.type == kind) for d in p.devices]; break
    except TypeError: pass
s.world = bpy.data.worlds.new('w'); s.world.use_nodes = True
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = W; cam.rotation_euler = (math.pi / 2, 0, 0); cam.location = (W / 2, -6, H / 2)
s.render.pixel_aspect_x = W / H if W > H else 1; s.camera = cam
for name, build in ALL.items():
    if ONLY and name not in ONLY: continue
    rnd.seed(name)
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)if o is not cam else None
    if cam.name not in s.collection.objects: s.collection.objects.link(cam)
    build()
    s.world.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); s.world.node_tree.nodes['Background'].inputs[1].default_value = 1.0
    s.cycles.samples = 96; s.cycles.use_denoising = True; s.render.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True)
    # second picture: white where the house's own paint goes
    flat = {k: bpy.data.materials.get(k) or bpy.data.materials.new(k) for k in ('_paint', '_other')}
    for k, m in flat.items():
        m.use_nodes = True; t = m.node_tree; t.nodes.clear(); e = t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (1, 1, 1, 1) if k == '_paint' else (0, 0, 0, 1); t.links.new(e.outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs[0])
    keep = []
    for o in s.collection.all_objects:
        for sl in o.material_slots if o.type in ('MESH', 'FONT') else []:
            keep.append((sl, sl.material)); 
    seen = {}
    for sl, m in keep: seen[sl] = m
    for sl, m in keep: sl.material = flat['_paint' if m and m.get('paint') else '_other'] if m not in flat.values() else m
    s.cycles.samples = 8; s.cycles.use_denoising = False; s.render.filepath = f'{OUT}/{name}_mask.png'; bpy.ops.render.render(write_still=True)
    for sl, m in keep:
        if m not in flat.values(): sl.material = m
    print('done', name, flush=True)
