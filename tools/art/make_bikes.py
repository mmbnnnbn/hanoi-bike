"""Models two everyday Hanoi motorbikes, a small car, a people carrier, a cyclo and the king's statue, saved in versions for near, far and very far away.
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

def vehicle(stations, wheels, R):
    """A car body from cross-sections, front to back: (forward, half width, underside, shoulder, top, half width of the top). Between the shoulders and a high roof there is glass."""
    v, f, which = [], [], []
    for y, w, zb, belt, top, tw in stations:
        half = [(w * .88, zb), (w, zb + .13), (w + .012, (zb + belt) / 2 + .04), (w - .015, belt), (tw + .05, top - .07), (tw * .8, top)]
        v += [(x, y, z) for x, z in half] + [(-x, y, z) for x, z in half[::-1]]
    n = 12; tall = [s[4] - s[3] > .3 for s in stations]
    for j in range(len(stations) - 1):
        for i in range(n):
            f.append((j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n)); side = i in (3, 7); over = i in (4, 5, 6)
            which.append(1 if (side and (tall[j] or tall[j + 1])) or (over and tall[j] != tall[j + 1]) else 0)
    f += [tuple(range(n)), tuple(range(len(v) - n, len(v)))[::-1]]; which += [0, 0]
    o = mesh(v, f, BODY); o.data.materials.append(mat('#59666f', METAL)); o.data.polygons.foreach_set('material_index', which)
    s = o.modifiers.new('s', 'SUBSURF'); s.levels = 2
    front, back = stations[0], stations[-1]; wide = max(s[1] for s in stations)
    for y in wheels:
        for q in (-1, 1):
            x = q * (wide - .005); turned([(0, 0), (R * 1.2, 0), (R * 1.22, -q * .05)], BLACK, (x, y, R), 28)
            turned([(R * .66, q * .0), (R * .7, q * .03), (R * .96, q * .03), (R, 0), (R, -q * .16)], RUBBER, (x + q * .005, y, R), 28); turned([(0, q * .02), (R * .16, q * .022), (R * .5, q * .008), (R * .68, q * .026)], ALLOY, (x + q * .005, y, R), 20)
            for k in range(5): a = k / 5 * math.tau; tube([(x + q * .03, y + math.cos(a) * R * .62, R + math.sin(a) * R * .62), (x + q * .034, y, R)], .022, CHROME, 5)
    roofed = [s for s in stations if s[4] - s[3] > .3]; mid = (roofed[0][0] + roofed[-1][0]) / 2
    for q in (-1, 1):
        for y in (mid + .02, roofed[0][0] + .42, roofed[-1][0] - .1): tube([(q * (wide + .004), y, .42), (q * (wide + .014), y, .72), (q * (wide - .012), y, roofed[0][3] - .03)], .005, BLACK, 4)  # doors
        tube([(q * (wide - .03), mid + .02, roofed[0][3] - .02), (q * (roofed[1][5] + .07), mid - .03, roofed[1][4] - .17)], .032, BLACK, 5)  # the pillar between the doors
        tube([(q * (wide - .015), roofed[0][0] + .5, roofed[0][3] + .005), (q * (wide - .015), roofed[-1][0] - .1, roofed[-1][3] + .005)], .012, CHROME, 5)
        for y in (mid + .16, mid - .62): box((q * (wide + .014), y, roofed[0][3] - .11), (.02, .15, .025), CHROME, .005)
        loft([(roofed[0][0] + .60, roofed[0][3] + .05, .075, .06), (roofed[0][0] + .5, roofed[0][3] + .05, .085, .07)], BODY, 10, 3); mv(q * (wide + .1))
        loft([(front[0] - .20, front[3] + .02, .15, .075), (front[0] - .06, front[3], .15, .065), (front[0] - .01, front[3] - .01, .11, .045)], ('#eef3f6', LAMP), 12, 3); mv(q * (front[1] - .16))
        loft([(back[0] + .14, back[3] - .05, .1, .1), (back[0] + .01, back[3] - .05, .1, .1), (back[0] - .015, back[3] - .05, .07, .07)], ('#b81614', LAMP), 12, 3); mv(q * (back[1] - .1))
    box((0, front[0] - .01, front[3] - .02), (.62, .05, .11), BLACK, .01); box((0, front[0], .36), (1.0, .06, .13), BLACK, .02); box((0, front[0] + .028, front[3] - .02), (.16, .01, .07), CHROME, .01); box((0, back[0], .36), (1.2, .06, .14), BLACK, .02)
    for y in (front[0] + .035, back[0] - .035): box((0, y, .5), (.44, .012, .1), ('#eef0ee', MATT), .002); box((0, y + math.copysign(.007, y), .5), (.36, .004, .055), BLACK, 0)
    tube([(-.35, roofed[0][0] + .60, roofed[0][3] + .1), (.1, roofed[0][0] + .55, roofed[0][3] + .12)], .01, BLACK, 4)
def car(): vehicle([(1.86, .62, .26, .62, .68, .52), (1.78, .76, .2, .70, .76, .62), (1.25, .8, .18, .82, .9, .68), (.92, .81, .18, .88, .95, .7), (.18, .815, .18, .92, 1.46, .56), (-.55, .815, .18, .94, 1.53, .57), (-1.3, .81, .18, .97, 1.47, .54), (-1.68, .78, .2, .98, 1.05, .62), (-1.8, .68, .27, .9, .95, .56)], (1.2, -1.2), .29)
def carrier(): vehicle([(2.3, .7, .3, .74, .82, .6), (2.2, .86, .24, .84, .92, .72), (1.55, .9, .22, .98, 1.07, .78), (1.2, .91, .22, 1.03, 1.12, .8), (.5, .915, .22, 1.06, 1.68, .66), (-.6, .915, .22, 1.07, 1.77, .67), (-1.85, .91, .22, 1.08, 1.7, .64), (-2.15, .88, .25, 1.09, 1.18, .72), (-2.25, .8, .32, .98, 1.05, .66)], (1.42, -1.4), .345)
RED, GOLD = ('#a51d1f', MATT), ('#d9a93a', METAL)
def cyclo():  # three wheels: the passenger sits in front, the driver pedals behind
    for x in (-.47, .47):
        before = set(bpy.context.collection.objects); wheel(.62, .33, .045, 24, False)
        for o in set(bpy.context.collection.objects) - before: o.location.x = x
    wheel(-.98, .33, .045, 24, False)
    tube([(-.47, .62, .33), (.47, .62, .33)], .018, CHROME)
    for s in (-1, 1):
        tube([(s * .33, .95, .3), (s * .34, .5, .42), (s * .33, .1, .5), (s * .3, .02, 1.0)], .02, CHROME); tube([(s * .52, .3, .5), (s * .52, .62, .72), (s * .52, .95, .5)], .012, CHROME); panel([(.09, .34, .3, .62), (.09, .62, .62, .72), (.09, .92, .96, .6)], RED); mv(s * .47)
        tube([(s * .36, .12, .72), (s * .4, .3, .8), (s * .39, .68, .76)], .022, CHROME); tube([(s * .03, -.98, .33), (s * .03, -.5, .52)], .014, BLACK); tube([(0, -.55, .92), (s * .05, -.98, .33)], .013, BLACK)
        for k in range(4): a = .35 + k * .5; tube([(s * .39, .16, .95), (s * .39, .16 + math.cos(a + 1.1) * -.02 + math.sin(a) * .62 - .1, .98 + math.cos(a) * .62)], .008, CHROME, 5)
    box((0, .38, .5), (.68, .56, .12), RED, .04); box((0, .1, .78), (.66, .1, .5), RED, .04, -.16); box((0, .86, .3), (.62, .3, .03), ('#7c5a38', MATT), .005)
    v, f = [], []; rows = 11
    for k in range(rows):  # folding hood
        a = -.75 + k / (rows - 1) * 1.95
        for i in range(9): u = i / 8 * 2 - 1; v.append((u * .42, .06 + math.sin(a) * .62 + .08, 1.0 + math.cos(a) * (.62 - .07 * abs(u) ** 3) + (.016 if k % 3 == 0 else 0)))
    for k in range(rows - 1):
        for i in range(8): q = k * 9 + i; f.append((q, q + 1, q + 10, q + 9))
    o = mesh(v, f, RED); o.modifiers.new('t', 'SOLIDIFY').thickness = .014; e = v[-9:]; tube([(p[0], p[1], p[2] - .03) for p in e], .022, GOLD, 5)
    tube([(0, -.35, .33), (0, -.5, .62), (0, -.58, .93)], .02, BLACK); tube([(0, .05, .48), (0, -.35, .33), (0, -.98, .33)], .022, BLACK); loft([(-.44, .97, .05, .03), (-.6, .98, .1, .04), (-.72, .99, .09, .03)], SEAT, 14); tube([(-.36, -.04, 1.03), (.36, -.04, 1.03)], .02, CHROME)
    turned([(0, .02), (.1, .02), (.1, .03), (0, .03)], CHROME, (.05, -.35, .33), 16)
    for s in (-1, 1): tube([(s * .05, -.35, .33), (s * .09, -.35 + s * .14, .33 + s * .05), (s * .19, -.35 + s * .14, .33 + s * .05)], .012, BLACK, 5)
def upright(rows, m, n=40, folds=0, sub=0):
    """A standing body through level cross-sections: (up, sideways, forward, half width, half depth, how deep its folds are)."""
    v, f = [], []
    for z, x, y, w, d, *k in rows:
        k = k[0] if k else 0
        for i in range(n): a = i / n * math.tau; r = 1 + k * (math.sin(a * folds + z * .5) * .6 + math.sin(a * folds * 1.7 + 2) * .4); v.append((x + math.cos(a) * w * r, y + math.sin(a) * d * r, z))
    for j in range(len(rows) - 1):
        for i in range(n): f.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    f += [tuple(range(n))[::-1], tuple(range((len(rows) - 1) * n, len(rows) * n))]; return mesh(v, f, m, sub=sub)
def king():  # Lý Thái Tổ: long robe, wide sleeves, flat crown, a scroll in the right hand. Six metres of bronze.
    B, D, L = ('#6d5230', METAL), ('#553f24', METAL), ('#84663c', METAL)
    upright([(0, 0, 0, 1.12, .9, .09), (.12, 0, 0, 1.1, .88, .09), (.9, 0, 0, .95, .74, .08), (1.9, 0, 0, .82, .62, .06), (2.7, 0, 0, .76, .56, .035), (3.05, 0, .01, .74, .54, .01)], B, 56, 13)
    upright([(3.0, 0, .01, .77, .57), (3.1, 0, .01, .79, .59), (3.24, 0, .01, .77, .57)], L); upright([(3.2, 0, 0, .74, .54), (3.7, 0, .02, .82, .57), (4.2, 0, .02, .9, .55), (4.5, 0, 0, .84, .46), (4.68, 0, 0, .5, .34), (4.78, 0, .03, .26, .25)], B)
    loft([(.56, 1.75, .28, 1.2), (.68, 1.75, .27, 1.18)], L, 20, 6); box((0, .7, 1.05), (.3, .04, .3), D, .02, .78)  # apron down the front
    for s in (-1, 1): panel([(.2, -.02, -.02, 4.55), (.3, .12, .02, 3.6), (.34, .16, .02, 2.4), (.4, .26, .06, .8), (.44, .34, .1, .15)], D, .06); mv(s * .62); bpy.context.collection.objects[-1].location.y = .42
    upright([(4.7, 0, .06, .2, .2), (4.95, 0, .07, .19, .2)], B, 20)
    upright([(4.86, 0, .12, .16, .16), (4.98, 0, .1, .25, .27), (5.15, 0, .09, .3, .33), (5.35, 0, .07, .31, .35), (5.55, 0, .05, .3, .34), (5.68, 0, .04, .24, .28)], B, 28)  # head
    loft([(.36, 5.2, .05, .11), (.46, 5.15, .045, .06)], B, 10); upright([(4.42, 0, .42, .03, .03), (4.7, 0, .42, .1, .06), (4.95, 0, .4, .17, .1), (5.05, 0, .36, .19, .1)], D, 16, 7)  # nose and beard
    for s in (-1, 1): loft([(.02, 5.22, .04, .1), (.14, 5.22, .04, .11)], B, 10); mv(s * .32); box((s * .13, .41, 5.3), (.12, .03, .035), D, .01); box((s * .13, .43, 5.39), (.17, .05, .03), D, .01)
    upright([(5.45, 0, .05, .33, .37), (5.62, 0, .05, .33, .37), (5.8, 0, .04, .3, .33), (5.86, 0, .04, .26, .28)], L, 28); box((0, .07, 5.93), (.66, 1.05, .08), D, .02, -.12)
    for x in (-.24, -.12, 0, .12, .24): tube([(x, .57, 5.86), (x, .58, 5.62)], .022, L, 5)
    # sleeves: tubes that widen to a hanging cuff
    tube([(.8, 0, 4.35), (1.08, .12, 3.8), (1.02, .55, 3.5), (.86, .82, 3.62)], [.33, .33, .34, .36], B, 18); loft([(.36, 3.05, .13, .62), (.62, 3.0, .15, .72), (.84, 3.15, .13, .55)], B, 18, 2.4); mv(.98)
    tube([(-.8, 0, 4.35), (-1.12, .06, 3.7), (-1.2, .32, 3.1), (-1.22, .58, 2.95)], [.33, .33, .34, .36], B, 18); loft([(.1, 2.6, .13, .55), (.4, 2.45, .15, .65), (.6, 2.55, .13, .5)], B, 18, 2.4); mv(-1.2)
    loft([(.8, 3.78, .12, .13), (1.0, 3.92, .13, .13), (1.1, 4.0, .1, .1)], L, 12); mv(.84); tube([(.92, .95, 3.62), (.8, 1.1, 4.62)], .1, L, 12); loft([(.6, 2.94, .11, .06), (.86, 2.98, .13, .05), (1.06, 3.04, .1, .035)], L, 12); mv(-1.22)
    for s in (-1, 1): loft([(.5, .1, .2, .14), (.95, .1, .22, .15), (1.12, .16, .16, .12)], D, 14); mv(s * .36)
    upright([(-.12, 0, .1, 1.25, 1.15), (.0, 0, .1, 1.25, 1.15)], D, 32)

def export(name, build, targets, reach=1.3):
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    build(); dg = bpy.context.evaluated_depsgraph_get(); V, F, M, off = [], [], [], 0
    for o in list(bpy.context.collection.objects):
        e = o.evaluated_get(dg); m = e.to_mesh(); m.transform(o.matrix_world); V += [tuple(v.co) for v in m.vertices]; F += [[off + i for i in p.vertices] for p in m.polygons]; M += [o.data.materials[p.material_index].name for p in m.polygons]; off += len(m.vertices)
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
        a = np.array(rows); b = np.concatenate([np.round(a[:, :3] / reach * 32767), np.zeros((len(a), 1))], 1).astype('i2').tobytes() + np.concatenate([np.round(a[:, 3:6] * 127), np.zeros((len(a), 1))], 1).astype('i1').tobytes() + np.concatenate([np.round(np.sqrt(a[:, 6:9]) * 255), a[:, 9:] * 80], 1).astype('u1').tobytes() + np.array(idx, 'u2').tobytes()
        open(f'{OUT}/{name}{tag}.bin', 'wb').write(b); out[name + tag] = dict(vertices=len(a), triangles=len(idx) // 3, reach=reach); print(name + tag, out[name + tag], 'of', tris, flush=True)
    return out
os.makedirs(OUT, exist_ok=True); info = {}
for name, build, *t in (('scooter', scooter, {'': 5200, 'far': 700, 'tiny': 170}), ('stepthrough', stepthrough, {'': 5600, 'far': 700, 'tiny': 170}), ('helmet', helmet, {'': 420}),
                       ('car', car, {'': 5200, 'far': 900, 'tiny': 260}, 2.6), ('carrier', carrier, {'': 5200, 'far': 900, 'tiny': 260}, 2.6), ('cyclo', cyclo, {'': 5200, 'far': 900, 'tiny': 260}, 2), ('king', king, {'': 9000}, 6.2)):
    info |= export(name, build, *t)
json.dump(info, open(f'{OUT}/bikes.json', 'w'))
if PREVIEW:
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    s = bpy.context.scene; seen = set()
    for build, x, y in ((scooter, -4.6, 1), (stepthrough, -3.4, 1), (cyclo, -1.7, 1), (car, .6, .6), (carrier, 3.1, .4), (king, 7.4, -1)):
        build(); new = [o for o in bpy.context.collection.objects if o not in seen]; seen |= set(new)
        for o in new: o.location.x += x; o.location.y += y
    c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(c); c.location = (-4.5, 13, 4.2); c.rotation_euler = (math.radians(80), 0, math.radians(203)); c.data.lens = 34; s.camera = c; l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'SUN')); l.data.energy = 3; l.rotation_euler = (-.7, -.5, 0); s.collection.objects.link(l)
    s.world = bpy.data.worlds.new('w'); s.world.use_nodes = True; s.world.node_tree.nodes['Background'].inputs[0].default_value = (.7, .8, .9, 1); s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.render.resolution_x, s.render.resolution_y = 1700, 850; s.view_settings.view_transform = 'Standard'; s.render.filepath = PREVIEW[0]; bpy.ops.render.render(write_still=True)
