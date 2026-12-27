"""Models two everyday Hanoi motorbikes: a scooter and a step-through. Each is saved in three versions, for near, far and very far away.
Run: blender -b --factory-startup -P make_bikes.py -- <output folder> [preview.png]
Every corner stores position, normal, colour and a finish: 0 matt, 1 glossy paint (takes each bike's own colour), 2 metal, 3 lamp."""
import bpy, sys, math, os, json
import numpy as np

OUT, *PREVIEW = sys.argv[sys.argv.index('--') + 1:]
MATT, PAINT, METAL, LAMP = range(4)
mats = {}
def lin(h): return [((v + .055) / 1.055) ** 2.4 if v > .04 else v / 12.92 for v in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))]
def mat(c, kind):
    k = f'{c}|{kind}'
    if k not in mats:
        m = mats[k] = bpy.data.materials.new(k); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*(lin('#b3202a') if kind == PAINT else lin(c)), 1); b.inputs['Metallic'].default_value = kind == METAL; b.inputs['Roughness'].default_value = [.8, .25, .3, .1][kind]
    return mats[k]
RUBBER, BLACK, SEAT, CHROME, ALLOY, BODY = ('#141415', MATT), ('#1e1f21', MATT), ('#18181a', MATT), ('#d5d9dc', METAL), ('#9aa0a4', METAL), ('#ffffff', PAINT)
def mesh(v, f, m, smooth=True, sub=0, bevel=0):
    me = bpy.data.meshes.new('m'); me.from_pydata(v, [], f); me.materials.append(mat(*m)); o = bpy.data.objects.new('m', me); bpy.context.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = smooth
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'
    if sub: o.modifiers.new('s', 'SUBSURF').levels = sub
    return o
# x is left-right, y is forward, z is up
def loft(sections, m, n=16, power=2.6, sub=0):
    """A smooth body through a row of rounded cross-sections: (forward, up, half width, half height, tilt)."""
    v, f = [], []
    for y, z, w, h, *t in sections:
        t = t[0] if t else 0
        for i in range(n):
            a = i / n * math.tau; c, s = math.cos(a), math.sin(a); x = math.copysign(abs(c) ** (2 / power), c) * w; u = math.copysign(abs(s) ** (2 / power), s) * h; v.append((x, y - u * math.sin(t), z + u * math.cos(t)))
    k = len(sections)
    for j in range(k - 1):
        for i in range(n): f.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    f += [tuple(range(n))[::-1], tuple(range((k - 1) * n, k * n))]; return mesh(v, f, m, sub=sub)
def tube(points, r, m, n=8):
    from mathutils import Vector
    v, f = [], []; P = [Vector(p) for p in points]
    for i, p in enumerate(P):
        d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); a = d.cross(Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((0, 1, 0))).normalized(); b = d.cross(a); q = r[i] if isinstance(r, (list, tuple)) else r
        for k in range(n): t = k / n * math.tau; v.append(tuple(p + a * math.cos(t) * q + b * math.sin(t) * q))
    for i in range(len(P) - 1):
        for k in range(n): f.append((i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k))
    f += [tuple(range(n))[::-1], tuple(range((len(P) - 1) * n, len(P) * n))]; return mesh(v, f, m)
def turned(outline, m, at, n=28):
    """A shape turned about the axle (left-right): outline of (radius, sideways)."""
    v, f = [], []
    for r, x in outline:
        for i in range(n): a = i / n * math.tau; v.append((at[0] + x, at[1] + math.cos(a) * r, at[2] + math.sin(a) * r))
    for j in range(len(outline) - 1):
        for i in range(n): f.append((j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n))
    return mesh(v, f, m)
def box(c, s, m, bevel=.01, tilt=0):
    v = []
    for a in (-1, 1):
        for b in (-1, 1):
            for d in (-1, 1): y, z = b * s[1] / 2, d * s[2] / 2; v.append((c[0] + a * s[0] / 2, c[1] + y * math.cos(tilt) - z * math.sin(tilt), c[2] + y * math.sin(tilt) + z * math.cos(tilt)))
    return mesh(v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m, False, 0, bevel)
def panel(rows, m, thick=.012):
    """A curved sheet: rows of (half width, forward at the middle, forward at the edge, up)."""
    v, f, n = [], [], 9
    for w, y0, y1, z in rows:
        for i in range(n): u = i / (n - 1) * 2 - 1; v.append((u * w, y0 + (y1 - y0) * abs(u) ** 2.2, z))
    for j in range(len(rows) - 1):
        for i in range(n - 1): q = j * n + i; f.append((q, q + 1, q + n + 1, q + n))
    o = mesh(v, f, m); s = o.modifiers.new('t', 'SOLIDIFY'); s.thickness = thick; return o
def wheel(y, R, w, spokes, disc):
    r = R - w * 1.05; turned([(r, -w * .42), (R - w * .45, -w * .52), (R - w * .1, -w * .33), (R, 0), (R - w * .1, w * .33), (R - w * .45, w * .52), (r, w * .42)], RUBBER, (0, y, R), 36)
    turned([(r + .004, -w * .4), (r - .012, -w * .36), (r - .02, 0), (r - .012, w * .36), (r + .004, w * .4)], ALLOY, (0, y, R), 36); turned([(.0, -.05), (.036, -.05), (.036, .05), (0, .05)], ALLOY, (0, y, R), 16)
    for i in range(spokes):
        a = i / spokes * math.tau; tube([(0, y + math.cos(a) * .03, R + math.sin(a) * .03), (0, y + math.cos(a + .12) * (r - .01), R + math.sin(a + .12) * (r - .01))], [.017, .011] if spokes < 9 else .0035, ALLOY, 6)
    if disc: turned([(.035, .058), (.1, .058), (.1, .062), (.035, .062)], CHROME, (0, y, R), 24)
def bars(y, z, wide, back=.09):
    tube([(-wide, y - back, z), (-wide * .6, y - back * .3, z + .01), (0, y, z), (wide * .6, y - back * .3, z + .01), (wide, y - back, z)], .012, CHROME)
    for s in (-1, 1):
        tube([(s * (wide - .13), y - back * .62, z + .005), (s * (wide + .01), y - back * 1.02, z)], .018, BLACK, 10); tube([(s * (wide - .15), y - back * .4, z), (s * (wide - .01), y - back * .5, z - .01)], .006, CHROME, 5)
        tube([(s * (wide - .18), y - back * .3, z + .01), (s * (wide - .13), y - .02, z + .13), (s * (wide - .08), y - .01, z + .17)], .006, BLACK, 5); loft([(y - .035, z + .2, .055, .038), (y - .01, z + .2, .058, .04), (y + .012, z + .2, .03, .02)], BLACK, 12, 3); mv(s * (wide - .06)); box((s * (wide - .06), y - .037, z + .2), (.095, .004, .062), CHROME, .001)
def mv(x): bpy.context.collection.objects[-1].location.x = x
def plate(y, z): box((0, y, z), (.19, .006, .14), ('#eef0ee', MATT), .002); box((0, y - .004, z + .025), (.13, .003, .035), BLACK, 0); box((0, y - .004, z - .03), (.15, .003, .045), BLACK, 0)
def lamps(y, z, w, tail, tz):
    loft([(y - .05, z, w, .05), (y + .02, z, w * .95, .048), (y + .045, z - .005, w * .6, .03)], ('#f3f6f8', LAMP), 14, 3); loft([(tail + .03, tz, .085, .035), (tail - .02, tz, .075, .03), (tail - .03, tz, .04, .02)], ('#c01512', LAMP), 12, 3)
    for s in (-1, 1): loft([(tail + .02, tz, .02, .022), (tail - .02, tz, .018, .018)], ('#e08a1a', LAMP), 8); mv(s * .115); loft([(y - .02, z - .085, .03, .018), (y + .03, z - .09, .02, .012)], ('#e08a1a', LAMP), 8); mv(s * w * .95)

def scooter():
    wheel(.62, .235, .095, 5, True); wheel(-.6, .235, .1, 5, False)
    for s in (-1, 1): tube([(s * .062, .62, .235), (s * .062, .53, .5), (s * .04, .47, .66)], .016, ALLOY)
    panel([(.06, .80, .79, .34), (.062, .77, .77, .44), (.064, .66, .66, .492), (.062, .53, .53, .47), (.05, .47, .47, .43)], BODY)  # front mudguard
    panel([(.12, .50, .44, .27), (.19, .56, .41, .42), (.215, .555, .39, .6), (.2, .50, .37, .78), (.15, .46, .37, .9)], BODY, .02)  # leg shield, outside
    panel([(.11, .45, .42, .28), (.18, .43, .39, .45), (.2, .41, .37, .62), (.185, .39, .35, .78), (.13, .39, .345, .88)], BLACK, .012)
    loft([(.52, .84, .10, .075), (.44, .93, .135, .085), (.36, .99, .13, .06), (.28, 1.0, .08, .03)], BODY, 16, 2.8); lamps(.535, .86, .098, -.93, .73); bars(.36, 1.0, .33); loft([(.33, 1.035, .07, .015, .5), (.27, 1.02, .055, .01, .5)], BLACK, 10)
    loft([(.42, .27, .13, .03), (.2, .25, .15, .035), (-.05, .26, .15, .04), (-.2, .33, .14, .06)], BLACK, 14, 4)  # floor
    loft([(-.12, .46, .12, .17), (-.24, .55, .165, .19), (-.45, .61, .175, .15), (-.68, .68, .155, .1), (-.86, .73, .11, .06), (-.93, .745, .06, .03)], BODY, 20, 2.9)  # rear body
    loft([(-.08, .765, .1, .03), (-.18, .79, .135, .045), (-.36, .8, .145, .045), (-.5, .82, .14, .05), (-.7, .845, .12, .045), (-.84, .85, .07, .025)], SEAT, 18, 2.6)
    tube([(.09, -.72, .82), (.1, -.88, .84), (0, -.96, .85), (-.1, -.88, .84), (-.09, -.72, .82)], .013, ALLOY); loft([(-.1, .3, .07, .07), (-.35, .27, .09, .09), (-.62, .24, .07, .075)], ('#4a4d50', METAL), 12); mv(-.09)
    tube([(.12, -.18, .27), (.15, -.32, .25)], .018, ALLOY); loft([(-.32, .26, .045, .05), (-.4, .27, .056, .062), (-.78, .32, .058, .064), (-.84, .33, .03, .035)], BLACK, 12, 2.4); mv(.165); box((.225, -.6, .31), (.008, .28, .07), CHROME, .003, -.12)
    for s in (-1, 1): tube([(s * .1, -.72, .28), (s * .1, -.68, .58)], .022, BLACK); tube([(s * .1, -.72, .28), (s * .1, -.68, .55)], .03, CHROME, 7) if s < 0 else None
    panel([(.06, -.92, -.92, .62), (.065, -.93, -.93, .5), (.06, -.92, -.92, .36)], BLACK); plate(-.945, .56); tube([(-.1, -.15, .2), (-.2, -.2, .03)], .009, BLACK)
def stepthrough():
    wheel(.63, .29, .07, 30, True); wheel(-.6, .29, .075, 30, False)
    for s in (-1, 1): tube([(s * .055, .63, .29), (s * .055, .53, .6), (s * .04, .46, .82)], [.02, .017, .015], ALLOY); tube([(s * .085, -.1, .33), (s * .08, -.6, .29)], .017, BLACK); tube([(s * .1, -.58, .32), (s * .095, -.45, .68)], .024, CHROME)
    panel([(.045, .86, .85, .47), (.048, .8, .8, .56), (.05, .66, .66, .61), (.048, .51, .51, .575)], BODY)
    for s in (-1, 1): panel([(.055, .4, .36, .3), (.07, .5, .42, .45), (.075, .5, .42, .62), (.06, .43, .38, .8)], BODY, .014); mv(s * .115)
    loft([(.52, .87, .07, .07), (.45, .95, .115, .08), (.37, 1.0, .11, .055), (.3, 1.01, .06, .025)], BODY, 16, 2.6); lamps(.53, .92, .075, -.95, .74); bars(.37, 1.02, .33)
    loft([(.42, .72, .065, .09, .8), (.25, .53, .07, .075, .6), (.08, .47, .085, .07, .2), (-.1, .52, .1, .1), (-.25, .6, .125, .115), (-.5, .66, .125, .085), (-.75, .72, .1, .055), (-.93, .76, .05, .03)], BODY, 18, 2.6)  # backbone and rear body
    loft([(-.04, .7, .07, .025), (-.16, .745, .11, .04), (-.36, .76, .125, .045), (-.6, .79, .125, .05), (-.8, .815, .1, .04), (-.88, .815, .05, .02)], SEAT, 18, 2.6)
    loft([(.2, .33, .07, .08), (.08, .33, .09, .1), (-.1, .35, .09, .1), (-.18, .36, .05, .06)], ALLOY, 14, 3); loft([(.32, .38, .05, .05), (.2, .37, .06, .06)], ('#5a5e61', METAL), 12)  # engine
    tube([(.05, .3, .33), (.08, .24, .22), (.11, 0, .19), (.13, -.25, .23)], .015, CHROME); loft([(-.25, .23, .03, .03), (-.34, .245, .044, .044), (-.78, .33, .046, .046), (-.86, .345, .02, .02)], CHROME, 12, 2); mv(.14)
    tube([(.1, -.6, .8), (.11, -.85, .84), (0, -.97, .86), (-.11, -.85, .84), (-.1, -.6, .8)], .011, CHROME); panel([(.055, -.95, -.95, .66), (.06, -.98, -.98, .5), (.055, -.95, -.95, .36)], BLACK); plate(-.985, .56)
    tube([(-.2, .02, .26), (.2, .02, .26)], .011, BLACK); [tube([(s * .13, .02, .26), (s * .21, .02, .26)], .02, RUBBER) for s in (-1, 1)]; tube([(-.09, -.05, .28), (-.2, -.1, .03)], .009, BLACK)
def helmet():  # the half helmet nearly every rider in Hanoi wears; stands on the middle of the head
    v, f, n, k = [], [], 24, 9
    for j in range(k + 1):
        a = j / k * 1.72
        for i in range(n): t = i / n * math.tau; v.append((math.cos(t) * math.sin(a) * .128, math.sin(t) * math.sin(a) * .152 - .008, math.cos(a) * .135))
    for j in range(k):
        for i in range(n): f.append((j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n))
    o = mesh(v, f, BODY); o.modifiers.new('t', 'SOLIDIFY').thickness = .012; panel([(.1, .15, .1, .03), (.105, .19, .12, .0), (.1, .215, .13, -.02)], BLACK, .005)
    for s in (-1, 1): tube([(s * .122, 0, -.02), (s * .1, .02, -.12), (s * .03, .05, -.17)], .006, BLACK, 5)

def export(name, build, targets):
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    build(); dg = bpy.context.evaluated_depsgraph_get(); V, F, M, off = [], [], [], 0
    for o in list(bpy.context.collection.objects):
        e = o.evaluated_get(dg); m = e.to_mesh(); m.transform(o.matrix_world); c, k = o.data.materials[0].name.split('|'); V += [tuple(v.co) for v in m.vertices]; F += [[off + i for i in p.vertices] for p in m.polygons]; M += [o.data.materials[0].name] * len(m.polygons); off += len(m.vertices)
    out = {}
    for tag, target in targets.items():
        for o in list(bpy.data.objects): bpy.data.objects.remove(o)
        me = bpy.data.meshes.new(name); me.from_pydata(V, [], F); names = sorted(set(M)); [me.materials.append(bpy.data.materials[n]) for n in names]; me.polygons.foreach_set('material_index', [names.index(x) for x in M]); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
        for p in me.polygons: p.use_smooth = True
        tris = sum(len(f) - 2 for f in F); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, target / tris); d.use_collapse_triangulate = True; w = o.modifiers.new('e', 'EDGE_SPLIT'); w.split_angle = math.radians(38)
        e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); look, rows, idx = {}, [], []
        for t in e.loop_triangles:
            n = names[e.polygons[t.polygon_index].material_index]; c, k = n.split('|')
            for li in t.loops:
                i = e.loops[li].vertex_index
                if (i, n) not in look: q = e.vertices[i]; look[i, n] = len(rows); rows.append((-q.co.x, q.co.z, q.co.y, -q.normal.x, q.normal.z, q.normal.y, *lin(c), int(k)))
                idx.append(look[i, n])
        a = np.array(rows); b = np.concatenate([np.round(a[:, :3] / 1.3 * 32767), np.zeros((len(a), 1))], 1).astype('i2').tobytes() + np.concatenate([np.round(a[:, 3:6] * 127), np.zeros((len(a), 1))], 1).astype('i1').tobytes() + np.concatenate([np.round(np.sqrt(a[:, 6:9]) * 255), a[:, 9:] * 80], 1).astype('u1').tobytes() + np.array(idx, 'u2').tobytes()
        open(f'{OUT}/{name}{tag}.bin', 'wb').write(b); out[name + tag] = dict(vertices=len(a), triangles=len(idx) // 3); print(name + tag, out[name + tag], 'of', tris, flush=True)
    return out
os.makedirs(OUT, exist_ok=True); info = {}
for name, build, t in (('scooter', scooter, {'': 5200, 'far': 700, 'tiny': 170}), ('stepthrough', stepthrough, {'': 5600, 'far': 700, 'tiny': 170}), ('helmet', helmet, {'': 420})): info |= export(name, build, t)
json.dump(info, open(f'{OUT}/bikes.json', 'w'))
if PREVIEW:
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    s = bpy.context.scene; scooter(); a = list(bpy.context.collection.objects)
    for o in a: o.location.y += 0
    stepthrough(); [setattr(o.location, 'y', o.location.y - 2.2) for o in bpy.context.collection.objects if o not in a]
    c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(c); c.location = (4.4, 2.2, 1.7); c.rotation_euler = (math.radians(77), 0, math.radians(127)); c.data.lens = 42; s.camera = c; l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'SUN')); l.data.energy = 3; l.rotation_euler = (.7, .5, 0); s.collection.objects.link(l)
    s.world = bpy.data.worlds.new('w'); s.world.use_nodes = True; s.world.node_tree.nodes['Background'].inputs[0].default_value = (.7, .8, .9, 1); s.render.engine = 'CYCLES'; s.cycles.samples = 40; s.render.resolution_x, s.render.resolution_y = 1400, 700; s.view_settings.view_transform = 'Standard'; s.render.filepath = PREVIEW[0]; bpy.ops.render.render(write_still=True)
