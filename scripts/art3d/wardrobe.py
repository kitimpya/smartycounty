"""Everything a character can wear. Each entry: slot -> [(id, label, builder)].  Order matters: codes store positions, so only ever add to the end."""
from people import *
import cloth as C
from mathutils.bvhtree import BVHTree

HEAD = {}
def surf(x, z, tree=None):
    "Where the face is, looking from the front."
    h = (tree or HEAD['tree']).ray_cast(Vector((x, -5, z)), Vector((0, 1, 0)))[0]
    return h.y if h else face_y(x, z)
def along(tr, pts, m, r=.012, flat=.5, n=40, d=.004):
    q = spline(pts, n) if len(pts) > 2 else [tuple(a+(b-a)*i/n for a, b in zip(*pts)) for i in range(n+1)]
    return tube([(x, surf(x, z, tr)-d, z, r) for x, z in q], m, n=n*2, seg=10, flat=flat)
def tree_of(o):
    bpy.context.view_layer.update(); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); d = e.to_mesh(); w = o.matrix_world
    return BVHTree.FromPolygons([w @ v.co for v in d.vertices], [tuple(p.vertices) for p in d.polygons])
def baked(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.convert(target='MESH'); return o

INK = lambda: mat('#120C0A', .12, coat=1)
WOOL = lambda c='#15100E': mat(c, .6, coat=.12, bump=1, bumpscale=70)
FAB = lambda c, r=.62: mat(c, r, coat=.18, bump=.15, bumpscale=140)
PRINT = lambda i, s=(1.4, 1.4), w='flat', o=(.5, 0): mat('#ffffff', .58, coat=.2, image=i, scale=s, wrap=w, offset=o, bump=.15, bumpscale=140)
GOLD = lambda: mat('#F2B437', .22, metal=1)

# ---------- faces ----------
def eye(s, h=.104, look=0):
    x = s*.235; y = surf(x, 2.25); o = [ball((x, y+.004, 2.25), (.074, .036, h), INK(), rot=(-.05, 0, s*.38))]
    o += [ball((x-.02, y-.03, 2.25+h*.4), (.02, .012, .026), mat('#FFFFFF', .3, emit=1)), ball((x+.022, y-.03, 2.25-h*.38), (.009, .008, .011), mat('#FFFFFF', .3, emit=.8))]
    return o
def brow(s, up=0, w=.022, tilt=0): return tube([(s*a, surf(s*a, z)-.012, z, r) for a, z, r in ((.14, 2.465+up-tilt, .014), (.24, 2.485+up, w), (.35, 2.43+up+tilt, .010))], WOOL(), n=12)
def lashes(s):
    o = [tube([(s*a, surf(s*a, z)-.02, z, .013) for a, z in ((.165, 2.31), (.235, 2.35), (.305, 2.315))], INK(), n=10)]
    return o + [tube([(s*(.285+k*.012), surf(s*.29, 2.32)-.02, 2.325-k*.03, .012), (s*(.35+k*.008), surf(s*.34, 2.35)-.045, 2.36-k*.035, .003)], INK(), n=6) for k in range(2)]
def curve(z, w, dip, m, r=.015): return tube([(x*w, surf(x*w, z+dip*x*x)-.006, z+dip*x*x, r*(1-.45*abs(x))) for x in (-1, -.6, -.25, .25, .6, 1)], m, n=24)
LIP = lambda: mat('#3A120E', .55)
def open_mouth(w=.16, h=.1, z=1.985):
    pts = lambda k, d: [(math.sin(t)*0 + x*w*k, surf(x*w*k, z)-d, z - h*k*math.sqrt(max(0, 1-x*x)) + .012*x*x) for x in (i/12-1 for i in range(25)) for t in (0,)]
    low = pts(1, .012); top = [(x*w, surf(x*w, z)-.012, z+.012*x*x) for x in (i/12-1 for i in range(25))]
    m = mesh(low + top, [(i, i+1, i+26, i+25) for i in range(24)], mat('#4A0E12', .5))
    teeth = mesh([(x*w*.86, surf(x*w*.86, z)-.02, z+.008-(.034 if k else 0)*math.sqrt(max(0, 1-x*x))) for k in (1, 0) for x in (i/12-1 for i in range(25))], [(i, i+1, i+26, i+25) for i in range(24)], mat('#FFFFFF', .3))
    tongue = ball((0, surf(0, z-h*.7)-.006, z-h*.74), (w*.42, .014, h*.22), mat('#D2505A', .4))
    return [m, teeth, tongue, curve(z+.004, w*1.04, .014, LIP(), .010)]
def lips(c='#8E2338', z=1.985): return [tube([(x*.095, surf(x*.095, z)-.012, z+.018-.012*abs(abs(x)-.4), .022*(1-x*x*.8)) for x in (-1, -.45, 0, .45, 1)], mat(c, .3, coat=.6), n=20), tube([(x*.085, surf(x*.085, z-.03)-.016, z-.022+.02*x*x, .028*(1-x*x*.75)) for x in (-1, -.5, 0, .5, 1)], mat(c, .3, coat=.6), n=20)]
both = lambda f, *a, **k: [q for s in (-1, 1) for q in (lambda r: r if isinstance(r, list) else [r])(f(s, *a, **k))]
def closed(s, up=1): return tube([(s*(.235+x*.07), surf(s*(.235+x*.07), 2.25)-.012, 2.25+up*(.035-.05*x*x), .016*(1-.4*abs(x))) for x in (-1, -.5, 0, .5, 1)], INK(), n=14)
FACES = [('smile', 'Smile', lambda: both(eye) + both(brow) + [curve(1.965, .16, .055, INK(), .019)]), ('grin', 'Big grin', lambda: both(eye) + both(brow, up=.02) + open_mouth()),
    ('lashes', 'Lashes', lambda: both(eye) + both(lashes) + both(brow, up=.03, w=.016) + [curve(1.965, .14, .055, INK(), .018)]), ('lipstick', 'Lipstick', lambda: both(eye) + both(lashes) + both(brow, up=.03, w=.016) + lips()),
    ('wink', 'Wink', lambda: eye(-1) + [closed(1, -1), brow(-1, .03), brow(1, -.02)] + open_mouth(.12, .075)), ('cool', 'Cool', lambda: both(eye, h=.075) + both(brow, up=-.035, tilt=-.02, w=.026) + [tube([(x, surf(x, z)-.006, z, .013) for x, z in ((-.09, 1.965), (.02, 1.965), (.13, 1.995))], LIP(), n=12)]),
    ('laugh', 'Laughing', lambda: [closed(s) for s in (-1, 1)] + both(brow, up=.02) + open_mouth(.18, .125, 1.995)), ('laughlash', 'Laughing, lashes', lambda: [closed(s) for s in (-1, 1)] + both(lashes) + both(brow, up=.04, w=.016) + open_mouth(.16, .1))]

# ---------- beards ----------
def full_beard(c):
    def keep(x, y, z):
        a = abs(x); top = 1.985 + .3*max(0, (a-.3)/.3)**1.6 + .05*max(0, 1-a/.24)
        return z < top and y < .06 and (x/.185)**2 + ((z-1.965)/.075)**2 > 1
    return [rough(thick(cut(ball((0, -.045, 2.13), (.655, .59, .6), WOOL(c), seg=150, rings=110), keep), .035), .025, .07), moustache(c)]
def moustache(c): return tube([(x, surf(x, z)-.018, z, r) for x, z, r in ((-.21, 2.0, .010), (-.12, 2.04, .028), (0, 2.052, .024), (.12, 2.04, .028), (.21, 2.0, .010))], WOOL(c), n=24)
def goatee(c): return [moustache(c), rough(ball((0, surf(0, 1.84)-.01, 1.80), (.12, .055, .1), WOOL(c)), .03, .06)]
BEARDS = [('none', 'None', None), ('moustache', 'Moustache', lambda: [moustache('#15100E')]), ('goatee', 'Goatee', lambda: goatee('#15100E')), ('full', 'Full beard', lambda: full_beard('#15100E')), ('grey', 'Grey beard', lambda: full_beard('#C9CBD0'))]

# ---------- hair ----------
def line(x, y, z, front=2.5, side=2.28, back=1.95):
    "The hairline: high at the front, low at the back, clear of the ears."
    t = max(0, min(1, (y + .42) / .5)); base = front - .1*(x/.5)**2 if y < -.3 else None
    lim = front + (side - front) * max(0, min(1, (abs(x) - .34) / .24)) if y < -.05 else side + (back - side) * min(1, (y + .05) / .35)
    return z > lim
def scalp(c='#15100E', grow=1.035, t=.02, **k): return thick(cut(ball((0, 0, HC), (HX*grow, HY*grow, HZ*grow), WOOL(c), seg=96, rings=64), lambda x, y, z: line(x, y, z, **k)), t)
def afro(c, r, up=.16, back=.1, amp=.09):
    p = [q for q in cover(900, (0, back, HC+up), (r*.95, r*.88, r*.9)) if (q[2] > 2.5 + .10*(1-min(1, abs(q[0])/.45)) if q[1] < -.12 else q[2] > (2.24 if q[1] < .12 else 2.0))]
    return [scalp(c), curls(p, .078, WOOL(c)), cut(ball((0, back, HC+up), (r*.95, r*.88, r*.9), WOOL(c), seg=80, rings=60), lambda x, y, z: z > (2.56 if y < -.12 else 2.26))]
def high_top(c): 
    random.seed(4); p = [(math.sin(a)*q, -math.cos(a)*q*.9+.02, z) for _ in range(900) for a, h in ((random.uniform(0, math.tau), random.random()),) for q, z in ((.55-.05*h, 2.55+.42*h) if random.random() < .72 else (.5*math.sqrt(random.random()), 2.98),)]
    return [scalp(c), lathe([(.05, 2.98), (.42, 2.98), (.49, 2.93), (.52, 2.75), (.55, 2.52)], WOOL(c), sy=.9, at=(0, .02, 0)), curls(p, .05, WOOL(c))]
def braids(c, n, r, low, front_low, seed=1, twist=0, tip=None, back_only=False):
    "Strands that start at the crown, follow the head and hang down. The front ones part to each side."
    random.seed(seed); F, B = [scalp(c, 1.02)], []
    for i in range(n):
        a = -math.pi + (i+.5)/n*math.tau; x, y = math.sin(a), math.cos(a); s = 1 if x > 0 else -1; j = random.uniform(-.03, .03); back = y > .05
        if y > -.35: p = [(x*.07, y*.09, HC+.635, r*.8), (x*.42, y*.38, HC+.49, r), (x*.62, y*.57, HC+.2, r), (x*(.735+abs(j)), y*.66, HC-.12, r)]; end = low if back else front_low; e = (x, y)
        else:
            f = abs(x); p = [(s*.03, -.10, HC+.635, r*.8), (x*.5, -.36, HC+.52-.03*f, r), (s*(.40+.2*f), -.36+.1*f, HC+.34+.05*f, r), (s*(.70+.03*f), -.16+.05*f, HC+.02, r)]; end = front_low+.04; e = (s*.98, -.3+.1*f)
        p += [(e[0]*(.72+j), e[1]*.6-.02, (HC-.12+end)/2, r), (e[0]*(.69+j), e[1]*.55-.03, end+j, r*.55)]
        o = tube(p, WOOL(c), seg=10, n=34); (B if back else F).append(o)
        if tip: (B if back else F).append(ball((p[-1][0], p[-1][1], p[-1][2]), r*1.5, tip()))
    return F, B
def cornrows(c):
    o = [scalp(c, 1.012, .008)]
    for i in range(9):
        a = (i-4)/4*.98; pts = []
        for k in range(9):
            t = k/8*math.pi*.80 + .56 + .12*abs(a); d = Vector((math.sin(a)*(.35+.65*math.sin(t)), -math.cos(t), math.sin(t)*math.cos(a*.9))).normalized(); pts.append((d.x*HX*1.015, d.y*HY*1.015, HC+d.z*HZ*1.015, .034 if 0 < k < 8 else .012))
        o.append(rough(tube(pts, WOOL(c), n=60, seg=12), .025, .035))
    return o
def knots(c):
    o = [scalp(c)]
    for x, y, z in ((0, -.3, 2.77), (-.32, -.22, 2.7), (.32, -.22, 2.7), (0, .1, 2.88), (-.4, .12, 2.68), (.4, .12, 2.68), (-.18, -.06, 2.84), (.18, -.06, 2.84)):
        o += [torus((x*1.02, y, z+.0), .062, .042, WOOL(c)), torus((x*1.04, y, z+.05), .042, .036, WOOL(c)), ball((x*1.05, y, z+.09), .042, WOOL(c))]
    return o
def puffs(c): return [scalp(c)] + [q for s in (-1, 1) for q in (ball((s*.58, .02, 2.8), .24, WOOL(c)), curls(cover(170, (s*.58, .02, 2.8), (.24, .24, .24)), .065, WOOL(c)))] + [torus((s*.44, .0, 2.66), .1, .03, mat('#A8F602', .4), tilt=.2) for s in (-1, 1)]
def bun(c): return [scalp(c), ball((0, .02, 2.98), (.25, .24, .2), WOOL(c)), curls(cover(170, (0, .02, 2.98), (.25, .24, .2)), .062, WOOL(c)), torus((0, .01, 2.83), .17, .035, mat('#A8F602', .4))]
K = '#15100E'
HAIR = [('bald', 'Bald', None), ('fade', 'Fade', lambda: [scalp(K)]), ('afro', 'Afro', lambda: afro(K, .72)), ('bigafro', 'Big afro', lambda: afro(K, .9, .2, .14, .12)), ('hightop', 'High top', lambda: high_top(K)), ('cornrows', 'Cornrows', lambda: cornrows(K)),
    ('locs', 'Short locs', lambda: braids(K, 24, .058, 1.86, 2.0, 3)), ('longlocs', 'Long locs', lambda: braids(K, 26, .056, 1.12, 1.2, 4)), ('braids', 'Box braids', lambda: braids(K, 38, .034, .98, 1.08, 5, tip=GOLD)), ('moran', 'Ochre braids', lambda: braids('#8E2A12', 40, .028, 1.05, 1.9, 6, tip=lambda: mat('#FFFFFF', .4))),
    ('knots', 'Bantu knots', lambda: knots(K)), ('puffs', 'Afro puffs', lambda: puffs(K)), ('bun', 'Top bun', lambda: bun(K)), ('grey', 'Grey', lambda: [scalp('#B9BBC2')]), ('honey', 'Honey afro', lambda: afro('#8A4B17', .74))]

# ---------- tops ----------
TORSO = [(.17, 1.62), (.29, 1.575), (.375, 1.43), (.365, 1.2)]
def shirt(m, hem=.9, sleeve=.45, grow=0, hemr=.39, neck=True, cuff=None):
    p = [(r+grow, z) for r, z in TORSO] + [(hemr+grow, 1.0), (hemr+grow+.005, hem)]; o = [lathe(p, sy=.8)]
    arm = [(.22, 0, 1.51, .14), (.40, 0, 1.38, .142), (.53, -.01, 1.16, .125), (.595, -.045, .985, .112)]
    pts = arm[:2] + [tuple(a+(b-a)*min(1, sleeve/.5) for a, b in zip(arm[1], arm[2]))] if sleeve <= .5 else arm
    for s in (-1, 1): o.append(tube([(s*x, y, z, r+grow) for x, y, z, r in pts], n=22))
    f = [fuse(o, m, .02, 7)]
    if neck: f.append(torus((0, -.0, 1.625), .165+grow, .03, cuff or m, sy=.85))
    if cuff:
        x, y, z, r = pts[-1]; q = pts[-2]
        for s in (-1, 1): f.append(tube([(s*(x+(q[0]-x)*.16), y, z+(q[2]-z)*.16, r+grow+.012), (s*x, y, z, r+grow+.012), (s*(x+.012), y, z-.02, r+grow)], cuff, n=8))
    return f
def flat_print(target, text, x, z, size, m, d=.008):
    t = tree_of(target); c = bpy.data.curves.new('t', 'FONT'); c.body = text; c.font = bpy.data.fonts.load(__file__.rsplit('/', 1)[0] + '/Barlow-Black-Italic.ttf', check_existing=True); c.size = size; c.align_x = 'CENTER'; c.resolution_u = 6
    o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); baked(o)
    r = o.modifiers.new('r', 'REMESH'); r.mode = 'SHARP'; r.octree_depth = 7; o.modifiers.remove(r)
    import bmesh
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.triangulate(b, faces=b.faces); bmesh.ops.subdivide_edges(b, edges=b.edges, cuts=2, use_grid_fill=True)
    for v in b.verts: px, pz = v.co.x + x, v.co.y + z; v.co = (px, surf(px, pz, t) - d, pz)
    b.to_mesh(o.data); b.free(); o.data.materials.append(m); return o
def buttons(t, zs, m, x=0): tr = tree_of(t); return [ball((x, surf(x, z, tr)-.004, z), (.022, .014, .022), m) for z in zs]
def pocket(t, x, z, w, h, m): tr = tree_of(t); y = surf(x, z, tr); return [box((x, y+.004, z), (w, .035, h), m, .012, rot=(0, 0, x*.9)), box((x, y-.006, z+h*.42), (w*1.08, .04, h*.26), m, .012, rot=(0, 0, x*.9))]
def collar(m, w=.05): return [tube([(s*.02, -.2, 1.55, .012), (s*.13, -.17, 1.6, w), (s*.17, .0, 1.66, w), (s*.05, .15, 1.68, w*.8)], m, n=18, flat=.5) for s in (-1, 1)]
def placket(t, m, z0=1.56, z1=.95): return along(tree_of(t), [(0, z0), (0, z1)], m, .03, .35, 24)
def tee(c, text='47', ink='#0A1400'): f = shirt(FAB(c)); return f + ([flat_print(f[0], text, 0, 1.14, .3, mat(ink, .5))] if text else [])
def kit_shirt(i, trim): f = shirt(PRINT(i, (1.5, 1.5)), hem=.8, sleeve=.45, grow=.012); return f + collar(FAB(trim)) + [placket(f[0], FAB(trim), 1.55, 1.2)] + buttons(f[0], (1.47, 1.36, 1.25), GOLD())
def jersey(): f = shirt(FAB('#B3121F', .55), cuff=FAB('#FFFFFF')); t = tree_of(f[0]); return f + [flat_print(f[0], '47', 0, 1.1, .33, mat('#FFFFFF', .5))] + [along(t, [(s*.29, 1.44), (s*.29, .93)], FAB('#141018'), .024, .4) for s in (-1, 1)]
def hoodie(c='#17191F', a='#A8F602'):
    f = shirt(FAB(c, .85), hem=.86, sleeve=1, grow=.035, neck=False, cuff=FAB(c)); t = tree_of(f[0])
    return f + [torus((0, .06, 1.63), .27, .085, FAB(c, .85), sy=.95, tilt=.25), box((0, surf(0, 1.02, t)+.0, 1.02), (.42, .05, .2), FAB(c, .85), .03), flat_print(f[0], '47', 0, 1.2, .2, mat(a, .5))] + [tube([(s*.07, surf(s*.07, 1.52, t)-.03, 1.56, .014), (s*.08, surf(s*.08, 1.36, t)-.02, 1.36, .014)], mat(a, .5), n=8) for s in (-1, 1)]
def kaunda(c): m = FAB(c, .65); f = shirt(m, hem=.76, sleeve=1, grow=.02, hemr=.4); return f + collar(m, .055) + [placket(f[0], m, 1.55, .8)] + buttons(f[0], (1.44, 1.28, 1.12, .96), mat('#101318', .3)) + [q for s in (-1, 1) for z, w, h in ((1.36, .15, .14), (.95, .19, .18)) for q in pocket(f[0], s*.2, z, w, h, m)]
def shuka_jacket(): k = FAB('#15161B'); f = shirt(PRINT(C.SHUKA, (1.7, 1.7)), hem=.92, sleeve=1, grow=.03, neck=False, cuff=k); return f + collar(k, .06) + [placket(f[0], mat('#C7CCD6', .3, metal=1), 1.55, .95), lathe([(.425, .97), (.43, .92), (.42, .87)], k, sy=.8)]
def safari_shirt(): m = FAB('#A9905F'); f = shirt(m, hem=.84, sleeve=.45); return f + collar(m) + [placket(f[0], m)] + buttons(f[0], (1.45, 1.3, 1.15, 1.0), mat('#5A431F', .4)) + pocket(f[0], -.19, 1.32, .16, .15, m) + pocket(f[0], .19, 1.32, .16, .15, m)
def singlet():
    a = lathe([(.2, 1.56), (.345, 1.44), (.352, 1.2), (.365, 1.0), (.37, .9)], sy=.79); o = [a] + [tube([(s*.17, -.2, 1.46, .05), (s*.19, -.06, 1.625, .05), (s*.17, .16, 1.5, .05)], n=12, flat=.6) for s in (-1, 1)]
    f = fuse(o, FAB('#0E7A3B', .5), .02, 4); t = tree_of(f); return [f, flat_print(f, '47', 0, 1.12, .3, mat('#FFFFFF', .5))] + [along(t, [(-.34, .965), (.34, .965)], FAB('#B3121F'), .032, .4)]
def lab_coat(): m = FAB('#D9DEE3', .6); f = shirt(m, hem=.5, sleeve=1, grow=.03, hemr=.42); return f + collar(m, .06) + [placket(f[0], m, 1.5, .55)] + buttons(f[0], (1.3, 1.12, .94), mat('#8E99A8', .3)) + pocket(f[0], .22, 1.3, .14, .14, m)
def kanzu(c='#DEDCD2', a='#B98A2E'):
    m = FAB(c, .6); f = shirt(m, hem=1.0, sleeve=1, grow=.015); r = lathe([(.39, 1.1), (.4, .9), (.41, .6), (.43, .3), (.44, .15)], m, sy=.82, wave=.035, waves=9); t = tree_of(f[0])
    return f + [r, torus((0, 0, 1.63), .19, .018, FAB(a), sy=.85)] + [along(t, [(-.055, 1.56), (-.055, 1.42), (-.05, 1.3), (0, 1.25), (.05, 1.3), (.055, 1.42), (.055, 1.56)], FAB(a), .013)]
def leso_dress(i, trim):
    m = PRINT(i, (3.0, 1.35), 'round'); a = lathe([(.3, 1.49), (.36, 1.42), (.352, 1.2), (.37, 1.0), (.41, .8), (.42, .55), (.44, .3)], m, sy=.8, wave=.03, waves=7)
    return [a, torus((0, 0, 1.47), .325, .032, FAB(trim), sy=.8), torus((0, 0, .32), .44, .02, FAB(trim), sy=.8), ball((.12, -.3, 1.44), (.075, .05, .055), FAB(trim))] + [tube([(.12, -.31, 1.43, .035), (.12+d, -.34, 1.3, .05), (.13+d*1.6, -.33, 1.17, .012)], m, n=12, flat=.4) for d in (-.05, .06)]
def kitenge_dress(i, trim, long=True):
    m = PRINT(i, (1.45, 1.45)); f = shirt(m, hem=1.12, sleeve=.3, hemr=.35); puff = [rough(ball((s*.43, 0, 1.40), (.18, .17, .17), m), .02, .1) for s in (-1, 1)]
    sk = lathe([(.33, 1.2), (.4, 1.02), (.5, .75), (.6, .45)] + ([(.68, .2)] if long else []), m, sy=.8, wave=.07, waves=11, caps=(True, False))
    return f + puff + [sk, torus((0, 0, 1.17), .345, .035, FAB(trim), sy=.8)] + [torus((s*.47, 0, 1.27), .125, .022, FAB(trim), tilt=0) for s in (-1, 1)]
def shuka_robe(i):
    m = PRINT(i, (1.6, 1.6)); a = lathe([(.32, 1.45), (.375, 1.36), (.37, 1.15), (.4, .9), (.43, .6), (.45, .42)], m, sy=.82, wave=.045, waves=8)
    d = [tube([(-.30, -.2, 1.28, .11), (0, -.335, 1.36, .13), (.24, -.2, 1.55, .13), (.30, .06, 1.6, .12), (.15, .28, 1.4, .11)], PRINT(i, (1.6, 1.6), 'diag'), n=36, flat=.3)]
    return [a] + d + [torus((0, 0, 1.0), .405, .03, mat('#FFFFFF', .4, image=C.BEADS, scale=(9, 9), wrap='round'), sy=.82, flat=1.7), ball((.27, -.235, 1.50), (.05, .03, .05), mat('#E9EDF2', .15, metal=1))]
def hide_dress():
    m = mat('#7A4526', .7, coat=.05, bump=.6, bumpscale=18); a = lathe([(.3, 1.5), (.37, 1.4), (.36, 1.18), (.4, .95), (.47, .7), (.52, .45)], m, sy=.8, wave=.05, waves=7)
    o = [a] + [tube([(s*.2, -.24, 1.45, .035), (s*.21, -.02, 1.625, .035), (s*.2, .2, 1.45, .035)], m, n=12, flat=.5) for s in (-1, 1)]
    for k, (z, r, c) in enumerate(((.62, .497, '#FFFFFF'), (.585, .503, '#C9152B'), (.55, .508, '#1C4FC4'), (1.02, .395, '#FFFFFF'), (.985, .4, '#C9152B'))): o.append(torus((0, 0, z), r, .018, mat(c, .35, coat=.5), sy=.8))
    return o + [ball((math.sin(t)*.515, -math.cos(t)*.41, .485), (.026, .018, .034), mat('#FBF6E6', .25, coat=.7)) for t in (i/11*2.4-1.2 for i in range(12))]
def buibui(): 
    m = FAB('#101116', .6); f = shirt(m, hem=1.0, sleeve=1, grow=.035); r = lathe([(.41, 1.1), (.44, .85), (.49, .5), (.53, .14)], m, sy=.82, wave=.05, waves=10); c = mat('#A8F602', .5)
    t = tree_of(f[0]); return f + [r, along(t, [(0, 1.56), (0, 1.02)], c)] + [torus((0, 0, .19), .535, .014, c, sy=.82)]
TOPS = [('tee-lime', 'Lime 47 tee', lambda: tee('#8FD90A')), ('tee-black', 'Black 47 tee', lambda: tee('#17191F', '47', '#A8F602')), ('tee-white', 'White tee', lambda: tee('#DCE1E4', '47', '#0E7A3B')),
    ('kitenge-shirt', 'Kitenge shirt', lambda: kit_shirt(C.KIT1, '#0B2A1B')), ('kitenge-shirt-2', 'Kitenge shirt, blue', lambda: kit_shirt(C.KIT2, '#0E1D4A')), ('shuka', 'Maasai shuka', lambda: shuka_robe(C.SHUKA)), ('shuka-blue', 'Blue shuka', lambda: shuka_robe(C.SHUKAB)),
    ('kanzu', 'Kanzu', lambda: kanzu()), ('leso', 'Leso dress', lambda: leso_dress(C.LESO, '#141018')), ('leso-green', 'Green leso dress', lambda: leso_dress(C.LESO2, '#F26B21')), ('kitenge-dress', 'Kitenge dress', lambda: kitenge_dress(C.KIT3, '#5A1040')), ('kitenge-dress-2', 'Kitenge gown, blue', lambda: kitenge_dress(C.KIT2, '#F0642A')),
    ('hide', 'Beaded hide dress', hide_dress), ('buibui', 'Buibui', buibui), ('kaunda', 'Kaunda suit', lambda: kaunda('#27483A')), ('kaunda-grey', 'Grey Kaunda suit', lambda: kaunda('#59616E')), ('shuka-jacket', 'Shuka jacket', shuka_jacket), ('hoodie', 'Hoodie', hoodie), ('jersey', 'Football jersey', jersey), ('singlet', 'Running vest', singlet), ('safari', 'Safari shirt', safari_shirt), ('labcoat', 'Lab coat', lab_coat)]
LONG = {'shuka', 'shuka-blue', 'kanzu', 'leso', 'leso-green', 'kitenge-dress', 'kitenge-dress-2', 'hide', 'buibui'}   # these replace trousers

# ---------- bottoms ----------
def trousers(m, end=.14, belt=None, flare=0):
    o = [lathe([(.36, 1.02), (.385, .92), (.3, .8), (.1, .77)], sy=.8)] + [tube([(s*.18, 0, .93, .2), (s*.19, 0, .6, .172+flare), (s*.195, 0, end+.02, .15+flare), (s*.195, 0, end, .148+flare)], n=22) for s in (-1, 1)]
    f = [fuse(o, m, .02, 6)]
    return f + ([torus((0, 0, .99), .372, .026, belt, sy=.8, flat=1.5), box((0, -.315, .99), (.09, .03, .075), GOLD(), .012)] if belt else [])
def wrap_skirt(m, end=.3, knot=None): return [lathe([(.36, 1.02), (.4, .9), (.415, .65), (.43, end)], m, sy=.82, wave=.035, waves=7), torus((0, 0, 1.0), .375, .03, knot or m, sy=.81), tube([(.1, -.33, .98, .045), (.14, -.375, .8, .06), (.16, -.37, .58, .02)], m, n=14, flat=.4)]
def flare_skirt(m): return [lathe([(.35, 1.03), (.42, .92), (.52, .7), (.6, .5)], m, sy=.82, wave=.08, waves=11, caps=(True, False)), torus((0, 0, 1.01), .37, .03, FAB('#141018'), sy=.81)]
BOTTOMS = [('jeans', 'Jeans', lambda: trousers(FAB('#2C4F86', .8), belt=FAB('#2A1A10', .5))), ('black', 'Black trousers', lambda: trousers(FAB('#1A1C22'), belt=FAB('#0B0C0F', .4))), ('khaki', 'Khaki trousers', lambda: trousers(FAB('#A48F63'), belt=FAB('#4A3018', .5))), ('joggers', 'Shuka joggers', lambda: trousers(PRINT(C.SHUKA, (1.7, 1.7)))),
    ('shorts', 'Shorts', lambda: trousers(FAB('#1D7A44'), end=.52, flare=.03)), ('khaki-shorts', 'Khaki shorts', lambda: trousers(FAB('#A48F63'), end=.5, flare=.03, belt=FAB('#4A3018', .5))), ('kikoi', 'Kikoi', lambda: wrap_skirt(PRINT(C.KIKOI, (1, 1.5), 'round'))), ('kikoi-red', 'Red kikoi', lambda: wrap_skirt(PRINT(C.KIKOI2, (1, 1.5), 'round'))), ('kitenge-skirt', 'Kitenge skirt', lambda: flare_skirt(PRINT(C.KIT1, (1.5, 1.5)))), ('green', 'Green trousers', lambda: trousers(FAB('#27483A'), belt=FAB('#0B0C0F', .4)))]

# ---------- shoes ----------
def shoe(m, sole, high=False, lace=None):
    o = []
    for s in (-1, 1):
        parts = [ball((s*.2, -.08, .085), (.135, .215, .09)), tube([(s*.195, .02, .1, .13), (s*.195, .0, .3 if high else .2, .13)], n=6)]
        o += [fuse(parts, m, .016, 5), box((s*.2, -.075, .022), (.27, .44, .05), sole, .024)]
        if lace: o += [tube([(s*.2-.06, -.17-.03*k, .165-.022*k, .011), (s*.2, -.185-.03*k, .18-.022*k, .011), (s*.2+.06, -.17-.03*k, .165-.022*k, .011)], lace, n=8) for k in range(3)]
    return o
def akala():
    o = []; r = mat('#1B1B1E', .7, bump=.5, bumpscale=30)
    for s in (-1, 1):
        o += [box((s*.2, -.075, .012), (.27, .43, .045), r, .02), tube([(s*.2-.125, -.02, .04, .03), (s*.2-.06, -.12, .155, .03), (s*.2+.06, -.12, .155, .03), (s*.2+.125, -.02, .04, .03)], r, n=16, flat=.45), tube([(s*.2-.12, .05, .05, .025), (s*.2-.1, .0, .16, .025), (s*.2, -.06, .2, .025), (s*.2+.1, .0, .16, .025), (s*.2+.12, .05, .05, .025)], r, n=18, flat=.45)]
    return o
SHOES = [('barefoot', 'Barefoot', None), ('akala', 'Akala sandals', akala), ('sneakers', 'White sneakers', lambda: shoe(FAB('#DDE2E7', .45), mat('#D8DDE3', .6), lace=mat('#A8F602', .5))), ('black-sneakers', 'Black sneakers', lambda: shoe(FAB('#1A1C22', .5), mat('#FFFFFF', .6), lace=mat('#FFFFFF', .5))), ('boots', 'Brown boots', lambda: shoe(mat('#6B3D1E', .45, coat=.4), mat('#2A1A10', .7), True, mat('#2A1A10', .6))), ('smart', 'Smart shoes', lambda: shoe(mat('#141418', .2, coat=.8), mat('#0B0B0D', .5))), ('red-sneakers', 'Red sneakers', lambda: shoe(FAB('#C9152B', .5), mat('#FFFFFF', .6), lace=mat('#FFFFFF', .5)))]

# ---------- wraps and jewellery ----------
def drape(i): m = PRINT(i, (1.6, 1.6), 'diag'); return [tube([(-.36, -.2, 1.06, .13), (-.2, -.36, 1.24, .16), (.1, -.36, 1.44, .16), (.33, -.16, 1.6, .16), (.40, .08, 1.52, .17), (.36, .24, 1.2, .16)], m, n=44, flat=.3), tube([(.40, -.13, 1.52, .13), (.47, -.24, 1.28, .15), (.46, -.27, 1.0, .15), (.45, -.26, .8, .13)], m, n=24, flat=.32)]
def shawl(i): m = PRINT(i, (2, 2), 'flat'); return [tube([(s*.05, .24, 1.62, .14), (s*.34, .1, 1.54, .19), (s*.41, -.14, 1.34, .19), (s*.27, -.34, 1.1, .16), (s*.2, -.38, .74, .14)], m, n=34, flat=.35) for s in (-1, 1)]
def scarf(): 
    o = [torus((0, -.02, 1.62), .25, .075, FAB('#0E7A3B'), sy=.95, tilt=.12)]; zs = [1.55, 1.42, 1.29, 1.16, 1.03, .9]
    return o + [tube([(.17, -.36-(.03 if k else 0), zs[k]+.01, .09), (.18, -.385, zs[k+1]-.01, .09)], FAB(('#0E7A3B', '#141018', '#FFFFFF')[k % 3]), n=6, flat=.35) for k in range(5)]
def backpack():
    c = FAB('#17191F'); F = [tube([(s*.25, .2, 1.52, .05), (s*.26, -.02, 1.65, .055), (s*.27, -.25, 1.48, .05), (s*.29, -.31, 1.25, .045), (s*.35, -.12, 1.05, .04)], c, n=26, flat=.45) for s in (-1, 1)] + [ball((-.275, -.34, 1.36), (.05, .02, .05), mat('#A8F602', .4))]
    return F, [box((0, .48, 1.3), (.86, .4, .86), c, .14), box((0, .45, 1.72), (.3, .06, .1), mat('#A8F602', .5), .03)]
WRAPS = [('none', 'None', None), ('shuka', 'Shuka over the shoulder', lambda: drape(C.SHUKA)), ('shuka-blue', 'Blue shuka over the shoulder', lambda: drape(C.SHUKAB)), ('leso', 'Leso shawl', lambda: shawl(C.LESO)), ('kitenge', 'Kitenge shawl', lambda: shawl(C.KIT1)), ('scarf', 'Fan scarf', scarf), ('backpack', 'Backpack', backpack)]
def bead_collar():
    o = []
    for k, c in enumerate(['#C9152B', '#FFFFFF', '#1C4FC4', '#F26B21', '#1C8A4A', '#FFFFFF', '#141018', '#C9152B', '#FFFFFF', '#1C4FC4']):
        t = k/9; o.append(torus((0, -.03-t*.045, 1.665-t*.155), .185+t*.235, .017, mat(c, .3, coat=.6), sy=.93-t*.02, tilt=.13+t*.13, seg=96))
    return o + [ball((math.sin(a)*.44, -math.cos(a)*.42-.1, 1.40+abs(math.sin(a))*.04), (.02, .012, .03), mat('#E9EDF2', .15, metal=1)) for a in (i/10*1.8-.9 for i in range(11))]
def strands(): return [q for k, c in enumerate(['#C9152B', '#FFFFFF', '#1C8A4A', '#1C4FC4']) for q in [ball((math.sin(a)*(.2+k*.03), -.17-math.cos(a)*(.2+k*.028)*(1 if abs(a) < 1.6 else .2), 1.6-(1+math.cos(a))*(.075+k*.05)), .024, mat(c, .3, coat=.6), seg=14, rings=10) for a in (i/21*3.6-1.8 for i in range(22))]]
def cowries(): return [ball((math.sin(a)*.23, -.18-math.cos(a)*.19, 1.6-(1+math.cos(a))*.1), (.034, .022, .046), mat('#FBF6E6', .22, coat=.8), rot=(0, a*.5, 0)) for a in (i/12*3.2-1.6 for i in range(13))]
def medal(): return [tube([(s*.17, -.16, 1.6, .035), (s*.09, -.36, 1.38, .035), (0, -.42, 1.2, .035)], FAB(c), n=16, flat=.35) for s, c in ((-1, '#0E7A3B'), (1, '#141018'))] + [thing for thing in [lathe([(.001, .02), (.11, .02), (.12, 0), (.11, -.02), (.001, -.02)], GOLD(), n=0)] if not thing.__setattr__('location', (0, -.44, 1.1)) and not thing.__setattr__('rotation_euler', (math.pi/2, 0, 0))] + [ball((0, -.465, 1.1), (.06, .01, .06), mat('#FFD96B', .15, metal=1))]
def neck_cans(): c = mat('#17191F', .35, coat=.6); return [tube([(s*.29, -.16, 1.56, .035), (s*.32, .06, 1.62, .035), (0, .27, 1.68, .035)], c, n=16) for s in (-1, 1)] + [ball((s*.25, -.31, 1.5), (.1, .07, .12), mat('#A8F602', .3, coat=.6), rot=(0, 0, s*.4)) for s in (-1, 1)]
NECKS = [('none', 'None', None), ('collar', 'Beaded collar', bead_collar), ('strands', 'Bead strands', strands), ('cowries', 'Cowrie necklace', cowries), ('medal', 'Medal', medal), ('headphones', 'Headphones', neck_cans)]

# ---------- glasses ----------
def frames(m, lens, sq=False, r=.17):
    o = []
    for s in (-1, 1):
        y = surf(s*.25, 2.24)-.075; ring = [(s*.25+math.copysign(abs(math.cos(t))**(.55 if sq else 1), math.cos(t))*r*1.03, y+abs(math.cos(t))*.0+(s*math.cos(t))*.055+.03, 2.24+math.copysign(abs(math.sin(t))**(.55 if sq else 1), math.sin(t))*r*(.82 if sq else 1), .02) for t in (i/28*math.tau for i in range(29))]
        o.append(tube(ring, m, n=112, seg=10, caps=(False, False)))
        if lens: o.append(mesh([p[:3] for p in ring[:-1]], [tuple(range(28))], lens))
        o.append(tube([(s*.425, y+.09, 2.26, .02), (s*.6, -.2, 2.27, .02), (s*.67, .0, 2.24, .02)], m, n=14))
    y = surf(0, 2.27)-.06; return o + [tube([(-.085, y+.0, 2.26, .017), (0, y-.01, 2.29, .017), (.085, y, 2.26, .017)], m, n=10)]
EYEWEAR = [('none', 'None', None), ('round', 'Round glasses', lambda: frames(mat('#17191F', .2, coat=1), None)), ('square', 'Square glasses', lambda: frames(mat('#5A2A12', .25, coat=1), None, True)), ('shades', 'Shades', lambda: frames(mat('#101116', .2, coat=1), mat('#0B0E12', .4, coat=.15), True, .175)), ('lime-shades', 'Lime shades', lambda: frames(mat('#A8F602', .25, coat=1), mat('#0B0E12', .4, coat=.15), False, .18))]

# ---------- headwear ----------
def kofia_(i): return [lathe([(.01, 2.985), (.3, 2.98), (.53, 2.955), (.585, 2.9), (.605, 2.72), (.618, 2.55), (.612, 2.5)], mat('#FFFFFF', .75, coat=0, image=i, scale=(3, 1.9), wrap='round', offset=(0, .28)), sy=.93)]
def headwrap(i): 
    m = PRINT(i, (1.6, 1.6)); o = [lathe([(.02, 3.02), (.3, 3.0), (.56, 2.86), (.68, 2.64), (.665, 2.46), (.62, 2.42)], m, sy=.94), rough(ball((.0, .05, 3.03), (.36, .33, .2), m), .06, .2)]
    return o + [tube([(-.6+k*.02, -.2, 2.5+k*.1, .07), (0, -.6+k*.05, 2.58+k*.09, .085), (.6-k*.02, -.2, 2.52+k*.12, .07)], m, n=26, flat=.6) for k in range(3)] + [torus((.12, -.42, 2.95), .13, .06, m, tilt=1.2)]
def bead_band(feathers=False):
    b = mat('#FFFFFF', .35, coat=.5, image=C.BEADS, scale=(7, 8), wrap='round'); o = [torus((0, 0, 2.6), .605, .045, b, sy=.93, tilt=-.06, flat=1.7)]
    o += [tube([(math.sin(a)*.6, -math.cos(a)*.565, 2.55, .016), (math.sin(a)*.63, -math.cos(a)*.6, 2.45, .02)], mat('#E9EDF2', .15, metal=1), n=5) for a in (i/8*1.7-.85 for i in range(9))]
    if feathers:
        for k in range(17):
            a = k/16*math.pi*1.25-math.pi*.625; L = .62 if k % 2 else .5; c = ('#15161B', '#F4F6F8')[k % 2]; x, y = math.sin(a), -math.cos(a)*.35+.22
            o.append(rough(tube([(x*.5, y, 2.62, .03), (x*.62, y+.02, 2.62+L*.4, .085), (x*.74, y+.05, 2.62+L*.75, .1), (x*.82, y+.05, 2.62+L, .02)], WOOL(c), n=20, flat=.35), .04, .07))
    else: o += [ball((0, -.615, 2.57), (.05, .02, .065), mat('#E9EDF2', .15, metal=1)), tube([(-.42, -.42, 2.62, .02), (0, -.5, 2.86, .02), (.42, -.42, 2.62, .02)], b, n=20)]
    return o
def cap(c, a): 
    m = FAB(c); o = [cut(ball((0, .0, 2.4), (.69, .635, .56), m, seg=80, rings=50), lambda x, y, z: z > 2.5)]; brim = [tube([(-.42, -.46, 2.52, .05), (-.3, -.72, 2.47, .075), (0, -.82, 2.455, .08), (.3, -.72, 2.47, .075), (.42, -.46, 2.52, .05)], n=30, flat=.28), box((0, -.6, 2.49), (.62, .34, .04), None, .02)]
    return [thick(o[0], .03), fuse(brim, m, .016, 6), along(tree_of(o[0]), [(-.5, 2.56), (.5, 2.56)], FAB(a), .02, .5, 40, .03), ball((0, 0, 2.965), (.05, .05, .025), FAB(a)), flat_print(o[0], '47', 0, 2.65, .27, mat(a, .5), .04)]
def beanie(c, a): m = mat(c, .9, coat=0, bump=.8, bumpscale=45); return [cut(ball((0, .02, 2.42), (.7, .65, .6), m, seg=80, rings=50), lambda x, y, z: z > 2.52), torus((0, .01, 2.54), .655, .07, mat(a, .9, coat=0, bump=.8, bumpscale=45), sy=.94, flat=1.5), rough(ball((0, .02, 3.08), .12, WOOL(a)), .05, .05)]
def brim_hat(c, band, R=1.0, straw=False): m = mat(c, .85, coat=0, bump=.9 if straw else .2, bumpscale=26 if straw else 120); return [lathe([(.01, 3.0), (.33, 3.01), (.5, 2.94), (.58, 2.74), (.635, 2.55), (.72, 2.5), (R*.86, 2.49), (R, 2.54)], m, sy=.92, caps=(True, False)), torus((0, 0, 2.6), .625, .045, FAB(band), sy=.92, flat=1.4)]
def hijab(c):
    m = FAB(c, .6); shell = lambda s, z, t: ball((0, .05, z), s, m, seg=110, rings=80)
    face = lambda x, y, z: not (y < 0 and (x/.5)**2 + ((z-2.2)/.47)**2 < 1)
    a = thick(cut(shell((.75, .7, .73), 2.24, 0), face), .04); rim = tube([(math.sin(t)*.5, -.62+abs(math.sin(t))**3*.27+(.05 if math.cos(t) < 0 else 0), 2.2+math.cos(t)*.47, .035) for t in (i/36*math.tau for i in range(37))], m, n=110, caps=(False, False))
    b = lathe([(.42, 1.86), (.47, 1.68), (.56, 1.46), (.6, 1.25), (.58, 1.14)], m, sy=.86, wave=.05, waves=8, caps=(True, False)); return [a, rim, b, tube([(-.4, -.42, 1.75, .06), (0, -.52, 1.6, .08), (.42, -.3, 1.7, .07)], m, n=20, flat=.5)]
def mortar(): m = FAB('#101A2E'); return [lathe([(.3, 2.86), (.56, 2.78), (.645, 2.55), (.64, 2.48)], m, sy=.93), box((0, 0, 2.93), (1.3, 1.2, .05), m, .015, rot=(.1, 0, .5)), ball((0, -.02, 2.97), .035, GOLD()), tube([(0, -.02, 2.97, .013), (.42, -.42, 2.92, .013), (.5, -.55, 2.7, .013)], mat('#A8F602', .5), n=20), tube([(.5, -.55, 2.72, .02), (.5, -.56, 2.55, .045)], mat('#A8F602', .5), n=5)]
def cans(): c = mat('#17191F', .3, coat=.6); return [tube([(math.sin(a)*.74, .02, 2.2+math.cos(a)*.86, .05) for a in (i/10*2.9-1.45 for i in range(11))], c, n=50, flat=.7)] + [q for s in (-1, 1) for q in (ball((s*.75, .0, 2.2), (.1, .19, .23), c), ball((s*.8, -.02, 2.2), (.07, .13, .16), mat('#A8F602', .3, coat=.7)))]
def goggles(): return [torus((0, .0, 2.58), .635, .04, FAB('#17191F'), sy=.94, flat=1.6)] + [q for s in (-1, 1) for q in (ball((s*.2, -.57, 2.6), (.17, .06, .13), mat('#C7CCD6', .2, metal=1), rot=(-.15, 0, s*.25)), ball((s*.2, -.61, 2.6), (.135, .045, .1), mat('#19C2D6', .08, coat=1), rot=(-.15, 0, s*.25)))]
HEADS = [('none', 'None', None), ('kofia', 'Kofia', lambda: kofia_(C.KOFIA)), ('kofia-black', 'Black kofia', lambda: kofia_(C.KOFIA2)), ('headwrap', 'Kitenge headwrap', lambda: headwrap(C.KIT1)), ('headwrap-pink', 'Pink headwrap', lambda: headwrap(C.KIT3)), ('beads', 'Beaded headband', lambda: bead_band()), ('feathers', 'Feather headdress', lambda: bead_band(True)), ('hijab', 'Black hijab', lambda: hijab('#15161B')), ('hijab-green', 'Green hijab', lambda: hijab('#1C7A4A')),
    ('cap', '47 cap', lambda: cap('#17191F', '#A8F602')), ('beanie', 'Beanie', lambda: beanie('#C9152B', '#17191F')), ('safari', 'Safari hat', lambda: brim_hat('#B39B69', '#4A3018')), ('straw', 'Straw hat', lambda: brim_hat('#D9B36A', '#C9152B', 1.03, True)), ('mortarboard', 'Graduation cap', mortar), ('headphones', 'Headphones', cans), ('goggles', 'Goggles', goggles)]
COVERS = {'kofia', 'kofia-black', 'headwrap', 'headwrap-pink', 'cap', 'beanie', 'safari', 'straw', 'mortarboard'}   # hair shows only below the hat
HIDES = {'hijab', 'hijab-green'}

# ---------- things to hold (in the hand on the right of the picture) ----------
H = (.63, -.16, .84)
def football():
    o = [ball((.72, -.24, .74), .235, mat('#F6F8FA', .3, coat=.7), seg=60, rings=40)]; g = (1+5**.5)/2; vs = [Vector(v).normalized() for a in (-1, 1) for b in (-g, g) for v in ((0, a, b), (a, b, 0), (b, 0, a))]
    for v in vs:
        q = v.to_track_quat('Z', 'Y'); r = [q @ Vector((math.cos(t)*.36, math.sin(t)*.36, 0)) + v*.93 for t in (i/5*math.tau for i in range(5))]; r = [w.normalized()*.2475 for w in r]; c = v*.2525; p = Vector((.72, -.24, .74)); o.append(mesh([p+w for w in r]+[p+c], [(i, (i+1) % 5, 5) for i in range(5)], mat('#15161B', .35, coat=.6), smooth=False))
    return o
def kiondo(): m = mat('#C98B4A', .85, coat=0, image=C.stripes('kio', '#D9A35F', [(40, 50, '#8E1230'), (120, 30, '#1C7A4A'), (180, 60, '#5A2A12'), (300, 40, '#F26B21'), (380, 70, '#8E1230')]), scale=(1, 2.4), wrap='flat', bump=1, bumpscale=50); b = lathe([(.02, .37), (.17, .38), (.215, .5), (.225, .66), (.205, .74)], m, sy=.85, at=(.68, -.16, 0), caps=(True, False)); return [b, torus((.68, -.16, .74), .205, .02, mat('#5A2A12', .6), sy=.85), tube([(.5, -.16, .72, .017), (.6, -.17, .9, .017), (.68, -.18, .93, .017), (.76, -.17, .9, .017), (.86, -.16, .72, .017)], mat('#5A2A12', .5), n=26)]
def mic(): return [tube([(.63, -.2, .72, .035), (.66, -.24, .96, .045)], mat('#17191F', .3, coat=.6), n=8), ball((.68, -.265, 1.06), .095, mat('#A9B2BF', .35, metal=1, bump=1, bumpscale=70)), torus((.667, -.25, .985), .058, .018, mat('#A8F602', .3))]
def video(): c = mat('#23262E', .35, coat=.6); o = [box((.66, -.3, .98), (.3, .42, .28), c, .05), tube([(.66, -.52, .98, .1), (.66, -.62, .98, .115), (.66, -.7, .98, .12)], c, n=8), ball((.66, -.69, .98), (.095, .03, .095), mat('#19C2D6', .05, coat=1)), torus((.66, -.7, .98), .1, .02, mat('#A8F602', .3), tilt=math.pi/2), ball((.76, -.52, 1.07), (.03, .02, .03), mat('#FF2A2A', .3, emit=2)), tube([(.66, -.42, 1.12, .025), (.66, -.4, 1.21, .025), (.66, -.2, 1.21, .025), (.66, -.16, 1.12, .025)], c, n=16)]; return o
def book(): return [box((.66, -.24, .9), (.3, .09, .4), mat('#1C7A4A', .4, coat=.5), .02, rot=(.1, .12, 0)), box((.67, -.245, .895), (.28, .065, .385), mat('#F7F5EC', .7), .01, rot=(.1, .12, 0)), box((.655, -.29, .93), (.14, .012, .09), mat('#A8F602', .4), .005, rot=(.1, .12, 0))]
def laptop(): c = mat('#AEB6C4', .3, metal=.8); return [box((.62, -.32, .92), (.46, .025, .32), c, .015, rot=(-.22, 0, -.12)), box((.62, -.335, .92), (.41, .016, .27), mat('#0E1A12', .2, coat=1), .008, rot=(-.22, 0, -.12)), box((.605, -.45, .755), (.46, .3, .025), c, .012, rot=(.1, 0, -.12))] + [tube([(.62+x+a*.03*q, -.36-z*.22, .92+z, .009) for a, z in ((1, .05), (-1, 0), (1, -.05))], mat('#A8F602', .4, emit=1), n=8) for x, q in ((-.08, 1), (.08, -1))]
def palette(): return [thick(mesh([(.66+math.cos(t)*.2*(1-.18*math.cos(t-2.4)), -.3, .93+math.sin(t)*.17) for t in (i/40*math.tau for i in range(40))], [tuple(range(40))], mat('#C9935A', .45, coat=.5)), .03)] + [ball((.66+x, -.33, .93+z), (.036, .02, .036), mat(c, .2, coat=1)) for x, z, c in ((-.1, .07, '#E5243B'), (0, .11, '#A8F602'), (.1, .07, '#1C8FE5'), (.13, -.03, '#FF8A1F'), (-.12, -.03, '#8A3FFC'))]
def maize(): o = [lathe([(.01, 1.2), (.05, 1.16), (.075, 1.0), (.07, .85), (.03, .78)], mat('#F2B92E', .4, coat=.4, bump=1, bumpscale=42), at=(.66, -.22, 0))]; return o + [tube([(.66, -.2, .74, .02), (.66+s*.1, -.24, .9, .06), (.66+s*.17, -.26, 1.08, .008)], mat('#4E9A2E', .6), n=14, flat=.35) for s in (-1, 1)]
def flask(): return [lathe([(.05, 1.16), (.05, 1.02), (.07, .98), (.17, .78), (.15, .74), (.01, .735)], mat('#DDF6FF', .05, trans=.9, alpha=.45, coat=1), at=(.66, -.24, 0)), lathe([(.01, .9), (.115, .895), (.158, .785), (.14, .752), (.01, .745)], mat('#A8F602', .15, coat=1, emit=.25), at=(.66, -.24, 0)), torus((.66, -.24, 1.16), .055, .014, mat('#FFFFFF', .1, coat=1))]
def globe_(): return [ball((.68, -.24, .98), .2, mat('#1C7FD0', .2, coat=.9)), torus((.68, -.24, .98), .235, .015, GOLD(), tilt=math.pi/2)] + [ball((.68+x, -.24-y, .98+z), s, mat('#6FC400', .4), rot=r) for x, y, z, s, r in ((-.06, .135, .07, (.08, .05, .07), (.3, 0, -.3)), (.07, .15, -.05, (.055, .035, .08), (-.2, 0, .3)), (-.09, .15, -.09, (.035, .025, .04), (0, 0, 0)))] + [tube([(.68, -.24, .75, .02), (.68, -.24, .7, .09), (.68, -.24, .68, .1)], GOLD(), n=6)]
def rungu(): m = mat('#4A2412', .3, coat=.7); return [tube([(.6, -.12, .42, .022), (.64, -.18, .85, .028), (.68, -.23, 1.22, .034)], m, n=16), ball((.69, -.24, 1.3), (.085, .085, .095), m)] + [torus((.655, -.2, 1.0+k*.04), .034, .013, mat(c, .3, coat=.6)) for k, c in enumerate(('#C9152B', '#FFFFFF', '#1C4FC4', '#FFFFFF'))]
def cup(): g = GOLD(); return [lathe([(.17, 1.16), (.16, 1.08), (.12, .97), (.035, .9), (.03, .82), (.1, .78), (.1, .74)], g, at=(.66, -.24, 0), caps=(False, True))] + [tube([(.66+s*.15, -.24, 1.12, .018), (.66+s*.24, -.24, 1.1, .018), (.66+s*.22, -.24, 1.0, .018), (.66+s*.11, -.24, .96, .018)], g, n=16) for s in (-1, 1)]
PROPS = [('none', 'Nothing', None), ('kiondo', 'Kiondo', kiondo), ('football', 'Football', football), ('mic', 'Microphone', mic), ('camera', 'Video camera', video), ('book', 'Book', book), ('laptop', 'Laptop', laptop), ('palette', 'Paint palette', palette), ('maize', 'Maize', maize), ('flask', 'Science flask', flask), ('globe', 'Globe', globe_), ('rungu', 'Rungu', rungu), ('cup', 'Trophy cup', cup)]

# ---------- modern looks (Nairobi street style: bombers, denim, soft tailoring, cargos, bucket hats) ----------
def opened(m, inner, gap=.12, hem=.9, grow=.05, cuff=None, lapel=None, hemr=.39, band=None):
    "A jacket worn open over a top."
    f = shirt(m, hem=hem, sleeve=1, grow=grow, hemr=hemr, neck=False, cuff=cuff); j = baked(f[0]); cut(j, lambda x, y, z: y > -.02 or abs(x) > gap + .10*max(0, z-1.3)); thick(j, .028)
    o = shirt(inner, hem=.93) + f; t = tree_of(j)
    if lapel: o += [tube([(s*.15, .1, 1.67, .035), (s*.215, -.14, 1.6, .055), (s*(gap+.06), -.315, 1.36, .06), (s*(gap+.005), -.36, 1.17, .012)], lapel, n=26, flat=.45) for s in (-1, 1)]
    if band: r = lathe([(hemr+grow+.022, hem+.05), (hemr+grow+.03, hem), (hemr+grow+.01, hem-.05)], band, sy=.8, caps=(False, False)); cut(r, lambda x, y, z: y > 0 or abs(x) > gap); o.append(thick(r, .02)); o.append(torus((0, .06, 1.62), .235, .045, band, sy=.9, tilt=.2))
    return o
def edge(t, m, x, z0=1.5, z1=.95, r=.013): return [along(t, [(s*x, z0), (s*x, z1)], m, r) for s in (-1, 1)]
def denim(): d = FAB('#3E6EA8', .8); g = mat('#E0A23C', .4, metal=.6); o = opened(d, FAB('#E4E7EA'), cuff=FAB('#2F5788', .8), lapel=FAB('#2F5788', .8)); t = tree_of(o[2 if len(o) > 2 else 0]); return o + [box((s*.27, -.315, 1.30), (.14, .04, .12), FAB('#2F5788', .8), .015, rot=(0, 0, s*.35)) for s in (-1, 1)] + [ball((s*.27, -.345, 1.31), .016, g) for s in (-1, 1)]
def bomber(): k = FAB('#15161B'); return opened(PRINT(C.KIT1, (1.5, 1.5)), FAB('#15161B'), cuff=k, band=k)
def varsity(): w = FAB('#E8ECEA'); o = opened(FAB('#0E7A3B'), FAB('#E8ECEA'), cuff=w, band=w); return o + [flat_print(o[0], '47', 0, 1.16, .2, mat('#0E7A3B', .5))]
def blazer(i=None): m = PRINT(i, (1.5, 1.5)) if i else FAB('#D8C3A2', .6); return opened(m, FAB('#17191F'), gap=.09, hem=.78, lapel=FAB('#0E1D4A') if i else FAB('#C4AC87', .6)) + [box((.28, -.345, .98), (.15, .03, .045), FAB('#C4AC87', .6) if not i else FAB('#0E1D4A'), .01, rot=(0, 0, .35))]
def puffer():
    m = mat('#1B1D22', .3, coat=.5); a = [torus((0, 0, z), r, .085, m, sy=.8, flat=.85) for z, r in ((1.42, .325), (1.29, .35), (1.16, .355), (1.03, .365), (.92, .37))] + [torus((0, .03, 1.6), .2, .07, m, sy=.9), torus((0, .03, 1.53), .27, .07, m, sy=.85)]
    p = baked(fuse(a, m, .02, 3)); return shirt(FAB('#8FD90A'), sleeve=.45) + [p, along(tree_of(p), [(0, 1.5), (0, .9)], mat('#A8F602', .4), .018)]
def crop(i): m = PRINT(i, (1.7, 1.7)); return shirt(m, hem=1.16, sleeve=.28, hemr=.34) + [torus((0, 0, 1.16), .355, .028, FAB('#F0642A'), sy=.8), ball((0, -.31, 1.16), (.05, .035, .04), FAB('#F0642A'))] + [tube([(0, -.31, 1.15, .02), (s*.07, -.33, 1.08, .03), (s*.09, -.32, 1.0, .008)], FAB('#F0642A'), n=10, flat=.4) for s in (-1, 1)]
def cardigan(): c = mat('#C98BB0', .85, coat=0, bump=.8, bumpscale=48); o = opened(c, FAB('#F0EDE6'), gap=.08, hem=.84); t = tree_of(o[2]); return o + [ball((.115, -.375, z), .024, mat('#FFFFFF', .2, coat=1)) for z in (1.28, 1.14, 1.0)]
def turtleneck(): m = mat('#3A2A24', .8, coat=0, bump=.5, bumpscale=60); return shirt(m, sleeve=1, grow=.01) + [torus((0, 0, 1.64+k*.045), .165, .035, m, sy=.9) for k in range(2)]
def tracktop(): m = FAB('#101A2E', .5); f = shirt(m, hem=.9, sleeve=1, grow=.02, cuff=FAB('#A8F602')); t = tree_of(f[0]); return f + collar(m, .05) + [along(t, [(0, 1.56), (0, .92)], mat('#C7CCD6', .3, metal=1), .014)] + [along(t, [(s*.30, 1.42), (s*.30, .93)], FAB(c), .016, .4) for s in (-1, 1) for c in ('#A8F602',)] + [flat_print(f[0], '47', .16, 1.34, .1, mat('#A8F602', .5))]
def polo(): m = FAB('#0C6B4A'); w = FAB('#F0F2F0'); f = shirt(m, cuff=w); return f[:1] + f[2:] + collar(w, .05) + [placket(f[0], w, 1.55, 1.3)] + buttons(f[0], (1.47, 1.38), mat('#0C6B4A', .3))
def dungarees():
    d = FAB('#3E6EA8', .8); g = mat('#E0A23C', .35, metal=.8); f = shirt(FAB('#F2F0E8'), hem=1.0); t = tree_of(f[0]); bib = [tube([(x, surf(x, 1.44, t)-.018, 1.44, .035), (x, surf(x, 1.2, t)-.018, 1.2, .035), (x, surf(x, 1.0, t)-.018, .98, .035)], n=10) for x in (-.18, -.12, -.06, 0, .06, .12, .18)]
    b = fuse(bib, d, .016, 4); leg = trousers(d, end=.14, flare=.012); u = tree_of(b)
    return f + leg + [b, box((0, surf(0, 1.27, u)-.006, 1.27), (.19, .03, .15), FAB('#2F5788', .8), .015)] + [tube([(s*.17, -.29, 1.43, .032), (s*.19, -.18, 1.58, .034), (s*.17, .02, 1.66, .034), (s*.1, .24, 1.5, .034)], d, n=20, flat=.45) for s in (-1, 1)] + [ball((s*.17, -.335, 1.41), (.03, .015, .03), g) for s in (-1, 1)]
def ankara_maxi():
    m = PRINT(C.KIT1, (1.45, 1.45)); a = lathe([(.33, 1.47), (.365, 1.4), (.33, 1.17), (.4, .98), (.43, .75), (.40, .5), (.52, .18)], m, sy=.8, wave=.02, waves=9); fr = [rough(torus((0, -.01, 1.46), .385, .075, m, sy=.86, flat=.7), .03, .1)]
    return [a] + fr + [ball((s*.45, -.01, 1.40), (.16, .14, .12), m) for s in (-1, 1)] + [torus((0, 0, 1.15), .335, .03, FAB('#A8F602'), sy=.8)]
TOPS += [('bomber', 'Kitenge bomber', bomber), ('denim', 'Denim jacket', denim), ('varsity', 'Varsity jacket', varsity), ('blazer', 'Beige blazer', blazer), ('blazer-kitenge', 'Kitenge blazer', lambda: blazer(C.KIT2)), ('puffer', 'Puffer vest', puffer), ('crop', 'Kitenge crop top', lambda: crop(C.KIT2)), ('cardigan', 'Knit cardigan', cardigan),
    ('turtleneck', 'Turtleneck', turtleneck), ('tracktop', 'Track jacket', tracktop), ('polo', 'Polo shirt', polo), ('dungarees', 'Dungarees', dungarees), ('maxi', 'Off-shoulder kitenge gown', ankara_maxi)]
LONG |= {'dungarees', 'maxi'}
def cargos(c): m = FAB(c, .8); d = FAB('#5C6142' if c == '#6C7250' else '#101216', .8); return trousers(m, end=.15, flare=.035, belt=FAB('#141418')) + [q for s in (-1, 1) for q in (box((s*.35, -.06, .56), (.07, .22, .22), d, .025, rot=(0, 0, 0)), box((s*.36, -.06, .67), (.085, .24, .06), m, .02), box((s*.29, -.165, .56), (.13, .05, .2), d, .02, rot=(0, 0, s*.5)))]
def wide(): m = FAB('#6E9BCB', .85); o = [lathe([(.36, 1.02), (.385, .92), (.3, .8), (.1, .77)], sy=.8)] + [tube([(s*.18, 0, .93, .2), (s*.2, 0, .6, .195), (s*.205, 0, .24, .198), (s*.205, 0, .17, .196)], n=22) for s in (-1, 1)]; return [fuse(o, m, .02, 6), torus((0, 0, .99), .372, .024, FAB('#5480B2', .85), sy=.8, flat=1.6), ball((0, -.32, .99), .022, GOLD())]
def track(): m = FAB('#101A2E', .5); f = trousers(m, end=.17); return f + [tube([(s*.38, -.05, .92, .02), (s*.37, -.07, .55, .02), (s*.345, -.07, .2, .02)], FAB('#A8F602'), n=16, flat=.6) for s in (-1, 1)] + [torus((s*.195, 0, .17), .14, .03, m) for s in (-1, 1)]
def mini(): m = FAB('#4A78B0', .85); return [lathe([(.36, 1.02), (.395, .92), (.42, .78), (.435, .62)], m, sy=.82, caps=(True, False)), torus((0, 0, .995), .372, .024, FAB('#37608F', .85), sy=.81, flat=1.5), torus((0, 0, .63), .43, .016, FAB('#DDE6EE'), sy=.82), ball((0, -.33, .99), .022, GOLD())]
def pleats(): return [lathe([(.35, 1.03), (.41, .93), (.50, .72), (.56, .55)], FAB('#E7EAE6', .7), sy=.82, wave=.05, waves=26, seg=208, caps=(True, False)), torus((0, 0, 1.01), .37, .028, FAB('#0E7A3B'), sy=.81)]
BOTTOMS += [('cargo', 'Olive cargos', lambda: cargos('#6C7250')), ('cargo-black', 'Black cargos', lambda: cargos('#1A1C22')), ('wide', 'Wide-leg jeans', wide), ('track', 'Track pants', track), ('mini', 'Denim skirt', mini), ('pleats', 'Pleated skirt', pleats)]
def chunky(): 
    o = shoe(FAB('#E6EAEC', .45), mat('#C9D0D4', .6), lace=mat('#15161B', .5)); return o + [box((s*.2, -.075, .035), (.31, .48, .085), mat('#F2F5F2', .5), .04) for s in (-1, 1)] + [tube([(s*.2-.13, -.02, .13, .02), (s*.2-.11, -.17, .11, .022), (s*.2-.05, -.26, .09, .015)], mat('#A8F602', .4), n=10) for s in (-1, 1)]
def slides(): return [q for s in (-1, 1) for q in (box((s*.2, -.075, .018), (.28, .45, .06), mat('#15161B', .6), .028), tube([(s*.2-.135, -.1, .05, .06), (s*.2-.07, -.13, .165, .07), (s*.2+.07, -.13, .165, .07), (s*.2+.135, -.1, .05, .06)], mat('#A8F602', .45, coat=.3), n=18, flat=.4))]
SHOES += [('chunky', 'Chunky sneakers', chunky), ('slides', 'Slides', slides)]
def chain(): return [torus((math.sin(a)*.25, -.17-math.cos(a)*.215, 1.58-(1+math.cos(a))*.115), .03, .011, GOLD(), tilt=math.pi/2 if i % 2 else .5, seg=20) for i, a in enumerate(k/26*3.3-1.65 for k in range(27))]
def pearls(): return [ball((math.sin(a)*.205, -.09-math.cos(a)*.165, 1.62-(1+math.cos(a))*.045), .03, mat('#F6F1E8', .15, coat=1), seg=18, rings=12) for a in (k/20*3.4-1.7 for k in range(21))]
NECKS += [('chain', 'Gold chain', chain), ('pearls', 'Pearls', pearls)]
def bag(): c = mat('#15161B', .4, coat=.4); return [tube([(-.27, -.16, 1.55, .022), (-.13, -.33, 1.4, .022), (.1, -.4, 1.2, .022), (.29, -.36, 1.05, .022), (.4, -.12, .97, .022)], c, n=40, flat=.6), box((.24, -.42, 1.02), (.26, .1, .2), c, .035, rot=(0, .1, .3)), box((.24, -.475, 1.05), (.18, .02, .02), mat('#A8F602', .4), .005, rot=(0, .1, .3))]
WRAPS += [('bag', 'Crossbody bag', bag)]
def bucket(m, band): return [lathe([(.01, 2.97), (.36, 2.965), (.52, 2.9), (.585, 2.72), (.63, 2.58), (.655, 2.54), (.76, 2.47), (.86, 2.43)], m, sy=.93, caps=(True, False)), torus((0, 0, 2.565), .642, .022, band, sy=.93)]
def beret(): m = mat('#A3142A', .85, coat=0, bump=.4, bumpscale=70); return [ball((.10, .02, 2.74), (.74, .68, .2), m, rot=(-.1, .16, 0)), torus((0, 0, 2.6), .6, .05, m, sy=.93, tilt=-.05), tube([(.08, .0, 2.92, .025), (.1, .0, 3.02, .02)], m, n=5)]
HEADS += [('bucket', 'Black bucket hat', lambda: bucket(FAB('#17191F', .8), FAB('#A8F602'))), ('bucket-kitenge', 'Kitenge bucket hat', lambda: bucket(PRINT(C.KIT1, (1.6, 1.6)), FAB('#0B2A1B'))), ('beret', 'Red beret', beret)]
COVERS |= {'bucket', 'bucket-kitenge', 'beret'}

# ---------- a moran's spear and shield ----------
def leaf_face(cx, cz, w, h, y, bulge, m, sub=0):
    "A pointed, gently domed oval."
    rows = [[(cx+u*w*math.sin(math.pi*t)**.72, y-bulge*(1-u*u)*math.sin(math.pi*t)-.0, cz+h*(.5-t)) for u in (i/14-1 for i in range(29))] for t in (.006+k/40*.988 for k in range(41))]
    return grid(rows, m, closed=False)
def shield_():
    x, z = .70, .80; fur = mat('#ffffff', .85, coat=0, image=C.HIDE, scale=(1.1, 1.1), wrap='flat', offset=(.1, .1), bump=.6, bumpscale=55); w, h = .235, .84
    back = rough(thick(leaf_face(x, z, .335, 1.22, -.31, .10, fur), .05), .035, .05)
    face = thick(leaf_face(x, z, w, h, -.372, .098, mat('#ffffff', .42, coat=.5, image=C.SHIELD, scale=(1/(2*w), 1/h), wrap='flat', offset=(.5-x/(2*w), .5-z/h), bump=.12, bumpscale=70)), .012)
    edge = [(x+s*w*math.sin(math.pi*t)**.72, -.374, z+h*(.5-t), .017) for s, ts in ((1, range(0, 25)), (-1, range(24, -1, -1))) for t in (.006+k/24*.988 for k in ts)]
    return [back, face, tube(edge, mat('#F4EEE0', .5), n=150, seg=10)]
def spear():
    p = lambda z: (-.607-.105*(z-.86), -.075-.02*(z-.86)); wood = mat('#6A3A1C', .32, coat=.6); steel = mat('#C9D2DC', .2, metal=1); iron = mat('#4A5058', .35, metal=1)
    o = [tube([(*p(z), z, .022) for z in (.42, 1.2, 1.98)], wood, n=20), tube([(*p(z), z, r) for z, r in ((.02, .005), (.12, .016), (.46, .024))], iron, n=12), tube([(*p(z), z, r) for z, r in ((1.94, .032), (2.06, .028), (2.16, .02))], iron, n=10)]
    zs = [2.12+k/30*1.02 for k in range(31)]; wide = lambda t: .012+.088*math.sin(math.pi*min(1, t*.62+.30))**1.5*min(1, (1-t)*3.2+.0)*(1 if t > .12 else .35+t*5.4)
    rows = []
    for k, z in enumerate(zs): cx, cy = p(z); w = wide(k/30); rows.append([(cx-w, cy, z), (cx-w*.12, cy-.024*min(1, w*14), z), (cx+w*.12, cy-.024*min(1, w*14), z), (cx+w, cy, z), (cx, cy+.02*min(1, w*14), z)])
    blade = grid(rows, steel, smooth=False); o.append(blade)
    return o + [torus((*p(z), z), .03, .012, mat(c, .3, coat=.6)) for z, c in ((1.70, '#C9152B'), (1.735, '#FFFFFF'), (1.77, '#1C4FC4'), (1.805, '#FFFFFF'), (1.84, '#C9152B'))]
PROPS += [('warrior', 'Spear and shield', lambda: spear() + shield_()), ('spear', 'Spear', spear), ('shield', 'Shield', shield_)]

SLOTS = {'face': FACES, 'beard': BEARDS, 'hair': HAIR, 'top': TOPS, 'bottom': BOTTOMS, 'shoes': SHOES, 'wrap': WRAPS, 'neck': NECKS, 'eyes': EYEWEAR, 'head': HEADS, 'prop': PROPS}
