"""Builds the people of the game from MakeHuman's CC0 body, clothes and hair, poses them, and saves every pose as plain vertex positions.
Run: blender -b --factory-startup -P make_people.py -- <folder with base.obj, targets, rig and x/ (the unpacked asset pack)> <output folder> [preview.png]"""
import bpy, sys, os, json, math, re
import numpy as np
from mathutils import kdtree

SRC, OUT, *PREVIEW = sys.argv[sys.argv.index('--') + 1:]
SCALE = .1  # MakeHuman works in decimetres
WALK, TALK, SIT = 12, 4, 2
CLIPS = {'walk': [0, WALK], 'talk': [WALK, TALK], 'sit': [WALK + TALK, SIT], 'moto': [WALK + TALK + SIT, 1], 'back': [WALK + TALK + SIT + 1, 1], 'photo': [WALK + TALK + SIT + 2, 1], 'dance': [WALK + TALK + SIT + 3, 4]}
PEDAL, STEER = 12, 3  # the player's rider: 12 pedal positions for each of 3 handlebar positions

#            sex/age         skin             clothes                shoes     hair          shirt      pattern   trousers  hair colour
PEOPLE = [
    ('female-young', 'young_asian_female', 'female_casualsuit01', 'shoes05', 'long01', '#f2ede4', 'plain', None, '#1b1513'),
    ('male-young', 'young_asian_male', 'male_casualsuit04', 'shoes06', 'short02', '#2f3b46', 'plain', '#b9a684', '#17120f'),
    ('female-old', 'old_asian_female', 'female_casualsuit01', 'shoes04', 'hat', '#8d4f6e', 'flower', '#2a2a30', '#2a2624'),
    ('male-old', 'old_asian_male', 'male_casualsuit02', 'shoes01', 'short04', '#c9d3da', 'check', '#4b4a45', '#8d8a86'),
    ('female-young', 'middleage_asian_female', 'female_elegantsuit01', 'shoes04', 'bob01', None, 'plain', None, '#1a1412'),
    ('male-young', 'middleage_asian_male', 'male_casualsuit06', 'shoes02', 'short01', '#e9ecec', 'stripe', '#3a4148', '#15110f'),
    ('female-young', 'young_asian_female', 'female_casualsuit01', 'shoes01', 'ponytail01', '#d9738a', 'plain', '#30343c', '#231a16'),
    ('male-young', 'middleage_asian_male', 'male_casualsuit02', 'shoes05', 'short04', '#4f7f6a', 'plain', None, '#15110f'),
    ('female-young', 'young_asian_female', 'female_casualsuit01', 'shoes05', 'ponyhat', '#f6f2e8', 'plain', '#26303f', '#1b1513'),  # the player
]


def obj(path, only=None):
    v, vt, faces, on = [], [], [], True
    for line in open(path, encoding='utf8', errors='ignore'):
        p = line.split()
        if not p: continue
        if p[0] == 'v': v.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': vt.append([float(x) for x in p[1:3]])
        elif p[0] == 'g': on = only is None or p[1] == only
        elif p[0] == 'f' and on: faces.append([tuple(int(i or 1) - 1 for i in (q.split('/') + ['1'])[:2]) for q in p[1:]])
    return np.array(v), np.array(vt or [[0, 0]]), faces
def hexrgb(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
def folder(kind, name): return f'{SRC}/x/{kind}/{name}'

BASE, BASE_UV, BASE_F = obj(f'{SRC}/base.obj', 'body')
RIG = json.load(open(f'{SRC}/default.mhskel')); BONES = RIG['bones']; NAMES = list(BONES); INDEX = {n: i for i, n in enumerate(NAMES)}
ORDER = []
while len(ORDER) < len(NAMES): ORDER += [n for n in NAMES if n not in ORDER and (not BONES[n]['parent'] or BONES[n]['parent'] in ORDER)]
W = np.zeros((len(BASE), len(NAMES)))
for b, l in json.load(open(f'{SRC}/default_weights.mhw'))['weights'].items():
    for i, w in l: W[i, INDEX[b]] = w
W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
known = np.where(W.sum(1) > .5)[0]; tree = kdtree.KDTree(len(known))  # helper points have no bones of their own: borrow from the nearest skin
for i, a in enumerate(known): tree.insert(BASE[a], i)
tree.balance()
for a in np.where(W.sum(1) <= .5)[0]: W[a] = W[known[tree.find(BASE[a])[1]]]

def body(kind):
    v = BASE.copy()
    for f in (f'asian-{kind}.target',):
        for line in open(f'{SRC}/{f}'):
            p = line.split()
            if len(p) == 4 and p[0].isdigit(): v[int(p[0])] += [float(x) for x in p[1:]]
    return v
def fit(path, v):
    """Clothes are stored relative to the body, so they fit any body shape. Returns positions, weights, hidden body points."""
    scale = np.ones(3); pos, wei, hide, mode = [], [], set(), None
    for line in open(path, encoding='utf8', errors='ignore'):
        p = line.split()
        if not p or p[0][0] == '#': continue
        if p[0] in ('x_scale', 'y_scale', 'z_scale'): a = 'xyz'.index(p[0][0]); scale[a] = abs(v[int(p[1])][a] - v[int(p[2])][a]) / float(p[3])
        elif p[0] in ('verts', 'delete_verts'): mode = p[0]
        elif mode == 'verts' and re.match(r'^\d+$', p[0]):
            if len(p) == 1: pos.append(v[int(p[0])]); wei.append(W[int(p[0])])
            else: i = [int(x) for x in p[:3]]; q = [float(x) for x in p[3:6]]; pos.append(sum(v[a] * b for a, b in zip(i, q)) + np.array([float(x) for x in p[6:9]] or [0, 0, 0]) * scale); wei.append(sum(W[a] * b for a, b in zip(i, q)))
        elif mode == 'delete_verts' and p[0].isdigit():
            t = [x for x in p]; k = 0
            while k < len(t):
                if k + 2 < len(t) and t[k + 1] == '-': hide.update(range(int(t[k]), int(t[k + 2]) + 1)); k += 3
                else: hide.add(int(t[k])); k += 1
    wei = np.maximum(wei, 0); return np.array(pos), wei / wei.sum(1, keepdims=True), hide  # points outside their triangle get negative shares


# ---------- pictures: skin, clothes, hair and shoes share one sheet per person ----------
def image(path, size):
    im = bpy.data.images.load(path); im.scale(size, size); a = np.array(im.pixels[:], dtype='f4').reshape(size, size, 4); bpy.data.images.remove(im); return a
SHEET = 1024
CELL = {'cloth': (0, 0, 512), 'skin': (512, 0, 512), 'hair': (0, 512, 384), 'shoe': (384, 512, 256), 'eye': (640, 512, 128), 'brow': (768, 512, 128), 'straw': (896, 512, 128)}
def png(folder_, end='_diffuse.png'):
    l = [f for f in os.listdir(folder_) if f.endswith('.png') and 'normal' not in f and '_ao' not in f]; return f'{folder_}/{l[0]}'
def sheet(person):
    kind, skin, cloth, shoe, hair, shirt, pattern, trousers, haircolour = person; s = np.zeros((SHEET, SHEET, 4), 'f4'); s[..., 3] = 1
    def put(cell, a): x, y, n = CELL[cell]; s[y:y + n, x:x + n] = a
    a = image(png(folder('skins', skin)), 512); a[..., :3] = np.clip(a[..., :3] * [.93, .86, .78], 0, 1); a[..., 3] = 1; put('skin', a)
    c = image(png(folder('clothes', cloth)), 512); ao = f"{folder('clothes', cloth)}/{cloth}_ao.png"; shade = image(ao, 512)[..., :1] if os.path.exists(ao) else np.ones((512, 512, 1)); lum = c[..., :3].mean(2, keepdims=True)
    yy, xx = np.mgrid[0:512, 0:512] / 512; legs = (yy < .575) & (xx < .77) if shirt else np.zeros((512, 512), bool)
    if shirt:
        col = np.ones((512, 512, 3)) * hexrgb(shirt); rng = np.random.default_rng(3)
        if pattern == 'stripe': col[(xx * 40 % 1) < .22] *= [.45, .55, .75]
        if pattern == 'check': col *= np.where((xx * 26 % 1) < .3, .72, 1)[..., None] * np.where((yy * 26 % 1) < .3, .78, 1)[..., None]
        if pattern == 'flower':
            for _ in range(420):
                x, y = rng.integers(0, 508, 2); t = [[.95, .85, .8], [.98, .6, .3], [.3, .5, .35]][rng.integers(3)]; col[y:y + 4, x + 1:x + 3] = t; col[y + 1:y + 3, x:x + 4] = t
        col *= 1 + (rng.random((512, 512, 1)) - .5) * .06; c[..., :3] = np.where(legs[..., None], c[..., :3], col)
        if trousers: c[..., :3] = np.where(legs[..., None], np.clip(hexrgb(trousers) * (.55 + 1.15 * lum), 0, 1), c[..., :3])
    c[..., :3] *= .35 + .65 * shade; c[..., 3] = 1; put('cloth', c)
    if hair != 'hat': h = image(png(folder('hair', 'ponytail01' if hair == 'ponyhat' else hair)), 384); l = h[..., :3].mean(2, keepdims=True); h[..., :3] = np.clip(hexrgb(haircolour) * (.45 + 2.2 * l), 0, 1); put('hair', h)
    a = image(png(folder('clothes', shoe)), 256); a[..., 3] = 1; put('shoe', a); a = image(f"{SRC}/x/eyes/materials/brown_eye.png", 128); a[..., 3] = 1; put('eye', a)
    a = image(png(folder('eyebrows', 'eyebrow001')), 128); a[..., :3] = .07; put('brow', a)
    y, x = np.mgrid[0:128, 0:128] / 128; f = .93 + .03 * np.sin(x * 150) - .16 * (np.sin(y * 75) > .93); put('straw', np.dstack([.93 * f, .85 * f, .64 * f, np.ones_like(f)]))
    return s


# ---------- one mesh per person ----------
def part(v, uv, faces, w, cell, target):
    """Thin a mesh to about `target` triangles; keep picture positions and bone weights."""
    m = bpy.data.meshes.new('p'); used = sorted({a for f in faces for a, _ in f}); re_ = {a: i for i, a in enumerate(used)}
    m.from_pydata([tuple(v[a]) for a in used], [], [[re_[a] for a, _ in f] for f in faces]); l = m.uv_layers.new(); l.data.foreach_set('uv', np.array([uv[b] for f in faces for _, b in f], 'f4').ravel())
    o = bpy.data.objects.new('p', m); bpy.context.collection.objects.link(o); tris = sum(len(f) - 2 for f in faces)
    if tris > target: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = target / tris; d.use_collapse_triangulate = True
    else: o.modifiers.new('t', 'TRIANGULATE')
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); t = kdtree.KDTree(len(used)) 
    for i, a in enumerate(used): t.insert(v[a], i)
    t.balance(); p = np.array([q.co for q in e.vertices]); ww = np.array([w[used[t.find(q)[1]]] for q in p]); cx, cy, n = CELL[cell]; look = {}; P, U, G, F = [], [], [], []; lu = e.uv_layers[0].data
    for f in e.polygons:
        for li in f.loop_indices:
            i = e.loops[li].vertex_index; q = lu[li].uv; key = (i, round(q[0], 4), round(q[1], 4))
            if key not in look: look[key] = len(P); P.append(p[i]); G.append(ww[i]); U.append(((cx + 1 + np.clip(q[0], 0, 1) * (n - 2)) / SHEET, (cy + 1 + np.clip(q[1], 0, 1) * (n - 2)) / SHEET))
            F.append(look[key])
    bpy.data.objects.remove(o); return np.array(P), np.array(U), np.array(G), np.array(F).reshape(-1, 3)
def cone(head, r=.24, h=.155):
    n = 20; v = [[0, h, 0]] + [[math.cos(i / n * math.tau) * r * q, h * (1 - q), math.sin(i / n * math.tau) * r * q] for q in (.5, 1) for i in range(n)]; uv = [[.5, 1]] + [[.5, 1 - q] for q in (.5, 1) for i in range(n)]; f = []
    for i in range(n): j = (i + 1) % n; f += [[(0, 0), (1 + j, 1 + j), (1 + i, 1 + i)], [(1 + i, 1 + i), (1 + j, 1 + j), (1 + n + j, 1 + n + j), (1 + n + i, 1 + n + i)]]
    return np.array(v) / SCALE + head, np.array(uv), f
def person(p, rich):
    kind, skin, cloth, shoe, hair, *_ = p; v = body(kind); hide = set(); parts = []
    joints = {n: v[i].mean(0) for n, i in RIG['joints'].items()}; heads = np.array([joints[BONES[n]['head']] for n in NAMES]); tails = np.array([joints[BONES[n]['tail']] for n in NAMES])
    for d, cell, n in ((folder('clothes', cloth), 'cloth', 1700), (folder('clothes', shoe), 'shoe', 420)) + (((folder('hair', 'ponytail01' if hair == 'ponyhat' else hair), 'hair', 750),) if hair != 'hat' else ()):
        f = [x for x in os.listdir(d) if x.endswith('.mhclo')][0]; q, w, hid = fit(f'{d}/{f}', v); hide |= hid if cell != 'hair' else set(); o = [x for x in os.listdir(d) if x.endswith('.obj')][0]; _, uv, faces = obj(f'{d}/{o}')
        if cell == 'hair': w = np.zeros_like(w); w[:, INDEX['head']] = 1
        parts.append(part(q, uv, faces, w, cell, int(n * rich)))
    parts.append(part(v, BASE_UV, [f for f in BASE_F if not any(a in hide for a, _ in f)], W, 'skin', int(1900 * rich)))
    for d, cell in ((f'{SRC}/x/eyes/low-poly/low-poly', 'eye'), (folder('eyebrows', 'eyebrow001') + '/eyebrow001', 'brow')):
        q, w, _ = fit(d + '.mhclo', v); _, uv, faces = obj(d + '.obj'); w = np.zeros_like(w); w[:, INDEX['head']] = 1; parts.append(part(q, uv, faces, w, cell, 200))
    if 'hat' in hair:
        top = v[:13380][:, 1].max(); at = np.array([0, top - .72, v[np.argmax(v[:13380, 1])][2] + .1]); q, uv, faces = cone(at); w = np.zeros((len(q), len(NAMES))); w[:, INDEX['head']] = 1; parts.append(part(q, uv, faces, w, 'straw', 4000))
    P, U, G, F, o = [], [], [], [], 0
    for a, b, c, d in parts: P.append(a); U.append(b); G.append(c); F.append(d + o); o += len(a)
    return np.concatenate(P), np.concatenate(U), np.concatenate(G), np.concatenate(F), heads, tails


# ---------- posing ----------
def about(axis, deg):
    a = np.array(axis, float); a /= np.linalg.norm(a); t = math.radians(deg); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]]); return np.eye(3) + math.sin(t) * K + (1 - math.cos(t)) * K @ K
def between(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); c = np.cross(a, b); d = np.clip(a @ b, -1, 1)
    return np.eye(3) if np.linalg.norm(c) < 1e-8 else about(c, math.degrees(math.acos(d)))
class Pose:
    def __init__(s, heads, tails): s.h, s.t = heads, tails; s.turn = {}; s.move = np.zeros(3); s.solve()
    def solve(s):
        s.R = {}; s.at = {}
        for n in ORDER:
            i, p = INDEX[n], BONES[n]['parent']
            if p: s.at[n] = s.at[p] + s.R[p] @ (s.h[i] - s.h[INDEX[p]]); s.R[n] = s.turn.get(n, np.eye(3)) @ s.R[p]
            else: s.at[n] = s.h[i] + s.move; s.R[n] = s.turn.get(n, np.eye(3))
    def rot(s, n, axis, deg): s.turn[n] = about(axis, deg) @ s.turn.get(n, np.eye(3)); s.solve()
    def aim(s, n, end, to):  # turn bone n until the joint `end` points at `to`
        s.turn[n] = between(s.at[end] - s.at[n], np.array(to) - s.at[n]) @ s.turn.get(n, np.eye(3)); s.solve()
    def reach(s, a, b, c, to, pole):  # bend a two-part limb so that joint c lands on `to`
        A, to = s.at[a], np.array(to, float); l1 = np.linalg.norm(s.at[b] - A); l2 = np.linalg.norm(s.at[c] - s.at[b]); d = to - A; L = min(np.linalg.norm(d), (l1 + l2) * .999); d /= np.linalg.norm(d)
        x = (l1 * l1 - l2 * l2 + L * L) / (2 * L); h = math.sqrt(max(0, l1 * l1 - x * x)); q = np.array(pole, float); q -= d * (q @ d); q /= np.linalg.norm(q); s.aim(a, b, A + d * x + q * h); s.aim(b, c, A + d * L)
    def curl(s, side, deg, thumb=.4):
        across = s.at[f'finger5-1.{side}'] - s.at[f'finger2-1.{side}']; sign = 1 if side == 'L' else -1
        for f in range(1, 6):
            for k in range(1, 4): s.rot(f'finger{f}-{k}.{side}', across * sign, deg * (thumb if f == 1 else 1))
    def skin(s, P, G):
        out = np.zeros_like(P)
        for n in NAMES:
            i = INDEX[n]; w = G[:, i]; m = w > 1e-4
            if m.any(): out[m] += w[m, None] * ((P[m] - s.h[i]) @ s.R[n].T + s.at[n])
        return out
def sideof(s): return 1 if s == 'L' else -1  # MakeHuman's left is +x
def stand(H, T, thigh=(0, 0), knee=(3, 3), arm=(0, 0), elbow=(18, 18)):
    p = Pose(H, T); rest = min(p.at['foot.L'][1], p.at['foot.R'][1])
    for i, s in enumerate('LR'):
        q = sideof(s); p.rot(f'upperleg01.{s}', (1, 0, 0), -thigh[i]); p.rot(f'lowerleg01.{s}', (1, 0, 0), knee[i]); p.rot(f'foot.{s}', (1, 0, 0), min(12, thigh[i] * .5 - knee[i] * .25))
        a = math.radians(arm[i]); b = math.radians(arm[i] + elbow[i]); S = p.at[f'upperarm01.{s}']; p.aim(f'upperarm01.{s}', f'lowerarm01.{s}', S + [q * .17, -math.cos(a), math.sin(a)]); S = p.at[f'lowerarm01.{s}']; p.aim(f'lowerarm01.{s}', f'wrist.{s}', S + [q * .1, -math.cos(b), math.sin(b)]); p.curl(s, 16)
    p.move[1] += rest - min(p.at['foot.L'][1], p.at['foot.R'][1]); p.solve(); return p
def poses(H, T):
    out = []
    for f in range(WALK):
        a = f / WALK * math.tau; t = [24 * math.sin(a) + 3, 24 * math.sin(a + math.pi) + 3]; k = [7 + 50 * max(0, math.cos(a + (0 if i == 0 else math.pi)) ) ** 1.6 for i in (0, 1)]
        p = stand(H, T, t, k, (-t[0] * .75 + 3, -t[1] * .75 + 3), (22, 22)); p.rot('spine03', (0, 1, 0), 5 * math.sin(a)); p.rot('neck01', (0, 1, 0), -5 * math.sin(a)); out.append(p)
    for f in range(TALK):
        a = f / TALK * math.tau; p = stand(H, T, (1, -3), (3, 5), (12 + 8 * math.sin(a), 0), (78 + 14 * math.cos(a), 14)); p.rot('head', (1, .5, 0), 4 * math.sin(a)); p.rot('spine03', (0, 1, 0), 3 * math.cos(a)); out.append(p)
    def seat(hip, lean, hands, feet, head=.55, knees=(.25, .3, 1), curl=52, elbows=(1, -.5, -.6)):
        p = Pose(H, T); mid = (p.at['upperleg01.L'] + p.at['upperleg01.R']) / 2; p.move = np.array([0, hip[1], hip[2]]) / SCALE - mid; p.solve()
        for b, k in (('root', .3), ('spine04', .4), ('spine02', .3)): p.rot(b, (1, 0, 0), lean * k)
        p.rot('neck01', (1, 0, 0), -lean * head)
        p.move += np.array([0, hip[1], hip[2]]) / SCALE - (p.at['upperleg01.L'] + p.at['upperleg01.R']) / 2; p.solve()
        for i, s in enumerate('LR'):
            q = sideof(s); f = np.array(feet[i]) / SCALE; p.reach(f'upperleg01.{s}', f'lowerleg01.{s}', f'foot.{s}', f, (q * knees[0], knees[1], knees[2]))
            foot = T[INDEX[f'foot.{s}']] - H[INDEX[f'foot.{s}']]; p.turn[f'foot.{s}'] = np.linalg.inv(p.R[f'lowerleg02.{s}']); p.solve()  # keep the sole level
            w = np.array(hands[i]) / SCALE; p.reach(f'upperarm01.{s}', f'lowerarm01.{s}', f'wrist.{s}', w + [0, .3, -.75], (q * elbows[0], elbows[1], elbows[2])); p.aim(f'wrist.{s}', f'finger3-1.{s}', w + [0, .25, .3]); p.curl(s, curl)
        return p
    for f in range(SIT): p = seat((0, .37, 0), 14 + f * 5, [(.16, .60 + f * .06, .36), (-.14, .58, .34)], [(.13, .09, .36), (-.14, .09, .33)], .3, (.3, 1, .4), 30); p.rot('head', (0, 1, 0), 14 - 26 * f); out.append(p)
    out.append(seat((0, .86, -.30), 9, [(.33, 1.03, .27), (-.33, 1.03, .27)], [(.18, .40, .10), (-.18, .40, .10)], .6, (.35, .4, 1)))
    out.append(seat((0, .93, -.66), 3, [(.15, 1.02, -.34), (-.15, 1.02, -.34)], [(.21, .42, -.36), (-.21, .42, -.36)], .4, (.6, .4, 1), 30))  # on the back of a motorbike
    p = stand(H, T, (2, -2), (4, 4), (0, 0), (18, 18))  # taking a picture
    for s in 'LR': q = sideof(s); p.reach(f'upperarm01.{s}', f'lowerarm01.{s}', f'wrist.{s}', p.at['head'] + [q * .9, .1, 3.6], (q, -1.2, 0)); p.curl(s, 30)
    out.append(p)
    for f, (up, bend) in enumerate(((0, 8), (62, 3), (0, 8), (-62, 26))):  # morning exercises in the square
        side = 1 if f == 0 else -1 if f == 2 else 0; p = stand(H, T, (bend * .6, bend * .6), (bend, bend), (0, 0), (18, 18)); a = math.radians(up)
        for s in 'LR': q = sideof(s); tip = p.at[f'upperarm01.{s}'] + np.array([q * math.cos(a) * 5, math.sin(a) * 5 + side * q * 1.4, .8]); p.aim(f'upperarm01.{s}', f'lowerarm01.{s}', tip); p.aim(f'lowerarm01.{s}', f'wrist.{s}', tip + [-q * 1.5 * abs(math.sin(a)), 0, .4])
        p.rot('spine03', (0, 0, 1), 9 * side); out.append(p)
    return out, seat
def save(P, U, F, frames, name):
    lo = min(q.min() for q in frames) * SCALE; hi = max(q.max() for q in frames) * SCALE; n = len(P); weld = {}; same = np.array([weld.setdefault(tuple(np.round(p, 3)), i) for i, p in enumerate(P)]); data = np.zeros((len(frames), n, 4), 'i2')
    for i, q in enumerate(frames):
        q = q * SCALE; t = np.cross(q[F[:, 1]] - q[F[:, 0]], q[F[:, 2]] - q[F[:, 0]]); N = np.zeros((n, 3))
        for k in range(3): np.add.at(N, same[F[:, k]], t)
        N = N[same]; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); data[i, :, :3] = np.round(q / 2.2 * 32767)
        o = N[:, :2] / np.abs(N).sum(1, keepdims=True); neg = N[:, 2] < 0; f = (1 - np.abs(o[:, ::-1])) * np.where(o >= 0, 1, -1); o = np.where(neg[:, None], f, o); b = np.round((o * .5 + .5) * 255).astype(int); data[i, :, 3] = (b[:, 0] * 256 + b[:, 1] - 32768)
    assert abs(lo) < 2.2 and hi < 2.2, (lo, hi)
    open(f'{OUT}/{name}.bin', 'wb').write(data.tobytes() + np.round(U * 65535).astype('u2').tobytes() + F.astype('u2').tobytes()); return dict(vertices=n, triangles=len(F), frames=len(frames))

os.makedirs(OUT, exist_ok=True); info = []; shown = []
for i, who in enumerate(PEOPLE):
  for far in ('', 'far', 'tiny'):
    player = i == len(PEOPLE) - 1
    if far and player: continue
    P, U, G, F, H, T = person(who, 1.7 if player else {'': 1.0, 'far': .2, 'tiny': .055}[far]); lift = P[:, 1].min(); P[:, 1] -= lift; H = H - [0, lift, 0]; T = T - [0, lift, 0]; made, seat = poses(H, T)
    if player:
        made = []
        for st in range(STEER):
            a = (st - 1) * .5
            for f in range(PEDAL):
                t = f / PEDAL * math.tau; feet = [(q * .12, .3 + math.cos(t + (math.pi if q > 0 else 0)) * .165 + .085, math.sin(t + (math.pi if q > 0 else 0)) * .165 - .07) for q in (1, -1)]
                gx, gz = .27, -.23; hands = [(q * gx * math.cos(a) + gz * math.sin(a), 1.045, .44 - q * gx * math.sin(a) + gz * math.cos(a)) for q in (1, -1)]
                made.append(seat((0, .965, -.2), 17, hands, feet, .6, (.12, .3, 1)))
    frames = [p.skin(P, G) for p in made]; head = [((p.at['head'] * SCALE).round(3).tolist()) for p in made[CLIPS['moto'][0]:][:1] or made[-1:]]; r = save(P, U, F, frames, f"person{i}{far}")
    if far: info[i][far] = r; continue
    r['head'] = head[0]; r['height'] = round(float(P[:, 1].max() * SCALE), 2); info.append(r); print('person', i, r, flush=True)
    a = sheet(who); im = bpy.data.images.new('s', SHEET, SHEET, alpha=True); im.pixels.foreach_set(a.ravel()); im.filepath_raw = f'{OUT}/person{i}.png'; im.file_format = 'PNG'; im.save(); shown.append((F, U, frames, im))
json.dump(dict(clips=CLIPS, pedal=PEDAL, steer=STEER, people=info), open(f'{OUT}/people.json', 'w'))

if PREVIEW:
    s = bpy.context.scene; bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete()
    for i, (F, U, frames, im) in enumerate(shown):
        m = bpy.data.materials.new('m'); m.use_nodes = True; t = m.node_tree; n = t.nodes.new('ShaderNodeTexImage'); n.image = im; b = t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .8; t.links.new(n.outputs[0], b.inputs['Base Color']); t.links.new(n.outputs[1], b.inputs['Alpha'])
        for row, f in enumerate([1, 13, 18] if i < 8 else [0, 15, 28]):
            q = frames[f] * SCALE; me = bpy.data.meshes.new('q'); me.from_pydata([(x[0] * math.cos(.7) + x[2] * math.sin(.7) + i * 1.0, x[0] * math.sin(.7) - x[2] * math.cos(.7), x[1] - row * 1.95) for x in q], [], F.tolist()); l = me.uv_layers.new(); l.data.foreach_set('uv', U[F.ravel()].astype('f4').ravel()); me.materials.append(m)
            for g in me.polygons: g.use_smooth = True
            bpy.context.collection.objects.link(bpy.data.objects.new('q', me))
    c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(c); c.data.type = 'ORTHO'; c.data.ortho_scale = 9.6; c.location = (4, -12, -1.1); c.rotation_euler = (math.pi / 2, 0, 0); s.camera = c
    l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'SUN')); l.data.energy = 3; l.rotation_euler = (.8, -.4, 0); s.collection.objects.link(l); s.world = bpy.data.worlds.new('w'); s.world.use_nodes = True; s.world.node_tree.nodes['Background'].inputs[0].default_value = (.7, .8, .9, 1)
    s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.cycles.device = 'CPU'; s.render.resolution_x, s.render.resolution_y = 1500, 1000; s.view_settings.view_transform = 'Standard'; s.render.filepath = PREVIEW[0]; bpy.ops.render.render(write_still=True)
