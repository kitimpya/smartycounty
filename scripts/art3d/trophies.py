"""Shiny cartoon trophies and medals.  Usage: python3 trophies.py OUT [name ...]"""
import sys, os
from kit3d import *
#          metal      rough  plinth     band
TIERS = {'bronze': ('#D27A3E', .2, '#2A1A12'), 'silver': ('#D9E1EC', .16, '#1B1F2A'), 'gold': ('#FFC832', .17, '#15171C'), 'platinum': ('#7FF0DC', .15, '#0C2B2A'), 'diamond': ('#5DB4FF', .1, '#101B4A'), 'champion': ('#A8F602', .15, '#111512')}
def stage(w=440, h=500):
    s = reset(w, h, 32); world((1, 1, 1), (.10, .11, .13), .75)
    light((-2.6, -3.6, 3.6), 1.5, 330, target=(0, 0, 1)); light((3.2, -2.2, 1.6), .9, 150, (.9, .95, 1), target=(0, 0, 1)); light((0, 2.6, 3.4), 2.4, 220, target=(0, 0, 1.2)); light((0, -4.5, .4), 2.6, 120, target=(0, 0, 1))
    camera((0, 0, 1.13), 11, 1.95, 2.5)
def met(c, r=.18): return mat(c, r, metal=.78, coat=1)
def prism(pts, d, m, at=(0, 0, 0), bevel=.03, rot=(0, 0, 0)):
    n = len(pts); o = mesh([(x, -d/2, z) for x, z in pts] + [(x, d/2, z) for x, z in pts], [tuple(range(n)), tuple(reversed(range(n, 2*n)))] + [(i, i+n, (i+1) % n + n, (i+1) % n) for i in range(n)], m, smooth=True)
    b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 4; b.limit_method = 'ANGLE'; b.angle_limit = .4; w = o.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = False; o.location = at; o.rotation_euler = rot
    return o
def star(R, r=.5, n=5): return [(math.sin(i*math.pi/n)*(R if i % 2 == 0 else R*r), math.cos(i*math.pi/n)*(R if i % 2 == 0 else R*r)) for i in range(2*n)]
def disc(R, d, m, at, seg=64): return prism([(math.sin(i/seg*math.tau)*R, math.cos(i/seg*math.tau)*R) for i in range(seg)], d, m, at, .02)
INK = lambda: mat('#101317', .25, coat=1); WHITE = lambda: mat('#EDF1F5', .25, coat=1); LIME = lambda: mat('#A8F602', .25, coat=1)
def bar(a, b, r, m, y=0): return tube([(a[0], y, a[1], r), (b[0], y, b[1], r)], m, n=2, seg=16)

# ---------- toppers, one for each category (centre z=1.83, about .8 tall) ----------
Z = 1.83
def t_star(m): return [prism(star(.44, .52), .2, m, (0, 0, Z), .05)]
def t_bulb(m):
    o = [lathe([(.01, .43), (.2, .38), (.31, .2), (.29, .02), (.18, -.14), (.14, -.22)], mat('#F4FFE0', .08, coat=1, emit=.12), at=(0, 0, Z)), lathe([(.15, -.2), (.17, -.23), (.15, -.27), (.17, -.30), (.15, -.34), (.1, -.4)], m, at=(0, 0, Z), n=30)]
    return o + [tube([(-.1, -.27, Z-.1, .018), (-.12, -.31, Z+.1, .018), (0, -.33, Z+.02, .018), (.12, -.31, Z+.1, .018), (.1, -.27, Z-.1, .018)], INK(), n=30)]
def t_math(m):
    o = [box((x, 0, Z+z), (.36, .3, .36), m if (x > 0) == (z > 0) else INK(), .07) for x in (-.2, .2) for z in (-.2, .2)]
    def sg(x, z, segs, c): return [bar((x+a, Z+z+b), (x+d, Z+z+e), .03, c, -.165) for a, b, d, e in segs]
    return o + sg(-.2, .2, ((-.09, 0, .09, 0), (0, -.09, 0, .09)), WHITE()) + sg(.2, .2, ((-.09, 0, .09, 0),), INK()) + sg(-.2, -.2, ((-.07, -.07, .07, .07), (-.07, .07, .07, -.07)), INK()) + sg(.2, -.2, ((-.09, .045, .09, .045), (-.09, -.045, .09, -.045)), WHITE())
def t_chip(m):
    o = [box((0, 0, Z), (.6, .2, .6), INK(), .06), box((0, -.09, Z), (.42, .1, .42), m, .04)]
    for k in (-.17, 0, .17): o += [box((k, 0, Z+s*.35), (.07, .1, .16), m, .02) for s in (-1, 1)] + [box((s*.35, 0, Z+k), (.16, .1, .07), m, .02) for s in (-1, 1)]
    return o + [bar(a, b, .026, INK(), -.15) for a, b in (((-.05, Z+.09), (-.13, Z)), ((-.13, Z), (-.05, Z-.09)), ((.05, Z+.09), (.13, Z)), ((.13, Z), (.05, Z-.09)))]
def t_flask(m): return [lathe([(.11, .42), (.11, .12), (.16, .04), (.35, -.28), (.33, -.38), (.02, -.4)], mat('#E9FBFF', .04, trans=.92, alpha=.5, coat=1), at=(0, 0, Z)), lathe([(.02, -.04), (.17, -.05), (.32, -.29), (.3, -.36), (.02, -.37)], mat('#7ED600', .12, coat=1, emit=.35), at=(0, 0, Z)), torus((0, 0, Z+.42), .125, .04, m), torus((0, 0, Z+.12), .12, .025, m)] + [ball((x, -.2, Z+z), r, WHITE()) for x, z, r in ((-.06, -.2, .04), (.08, -.27, .03), (.02, -.1, .025))]
def t_globe(m):
    g = ball((0, 0, Z), .33, mat('#1F86E0', .15, coat=1), seg=64, rings=44)
    land = [ball((x, -y, Z+z), s, mat('#7ED600', .25, coat=1), rot=r) for x, y, z, s, r in ((-.13, .25, .13, (.13, .06, .11), (.4, 0, -.4)), (.12, .26, -.04, (.1, .06, .15), (0, 0, .4)), (-.1, .26, -.15, (.07, .05, .08), (-.4, 0, -.3)), (.2, .18, .18, (.08, .05, .05), (.4, 0, .7)))]
    return [g] + land + [tube([(math.sin(a)*.41, 0, Z+math.cos(a)*.41, .03) for a in (i/24*math.pi*1.1-.25 for i in range(25))], m, n=60)] + [ball((math.sin(a)*.41, 0, Z+math.cos(a)*.41), .05, m) for a in (-.25, math.pi*1.1-.25)]
def t_ball(m):
    R = .37; o = [ball((0, 0, Z), R, WHITE(), seg=80, rings=56)]; g = (1+5**.5)/2; p = Vector((0, 0, Z)); from mathutils import Euler
    e = Euler((.35, .2, .3)).to_matrix()
    for v in [e @ Vector(v).normalized() for a in (-1, 1) for b in (-g, g) for v in ((0, a, b), (a, b, 0), (b, 0, a))]:
        q = v.to_track_quat('Z', 'Y'); ring = lambda k: [p + (q @ Vector((math.cos(t)*k, math.sin(t)*k, .93))).normalized()*(R*1.012) for t in (i/30*math.tau for i in range(30))]
        pent = lambda k: [p + (q @ Vector((math.cos(t)*k*f, math.sin(t)*k*f, .93))).normalized()*(R*1.012) for t in (i/30*math.tau for i in range(30)) for f in (math.cos(math.pi/5)/math.cos((t % (math.tau/5))-math.pi/5),)]
        o.append(mesh(pent(.38) + pent(.25) + pent(.12) + [p+v*(R*1.012)], [(j*30+i, j*30+(i+1) % 30, j*30+30+(i+1) % 30, j*30+30+i) for j in (0, 1) for i in range(30)] + [(60+i, 60+(i+1) % 30, 90) for i in range(30)], INK()))
    return o
def t_watch(m):
    return [disc(.36, .2, m, (0, 0, Z-.05)), disc(.28, .22, WHITE(), (0, -.012, Z-.05)), box((0, 0, Z+.37), (.12, .12, .12), m, .03), box((0, 0, Z+.45), (.22, .14, .07), INK(), .03), box((.29, 0, Z+.25), (.1, .1, .1), INK(), .03, (0, .8, 0)),
            bar((0, Z-.05), (0, Z+.15), .024, INK(), -.14), bar((0, Z-.05), (.13, Z+.03), .024, LIME(), -.14), ball((0, -.14, Z-.05), .04, INK())] + [bar((math.sin(a)*.2, Z-.05+math.cos(a)*.2), (math.sin(a)*.24, Z-.05+math.cos(a)*.24), .014, INK(), -.12) for a in (k*math.tau/12 for k in range(12))]
def t_temple(m):
    o = [prism([(-.46, 0), (0, .24), (.46, 0)], .34, m, (0, 0, Z+.16), .03), box((0, 0, Z+.11), (.84, .34, .08), INK(), .02), box((0, 0, Z-.3), (.84, .36, .08), INK(), .02), box((0, 0, Z-.38), (.96, .42, .08), m, .02), disc(.06, .06, LIME(), (0, -.17, Z+.25), 32)]
    return o + [lathe([(.075, -.26), (.055, -.23), (.05, .04), (.075, .07)], WHITE(), at=(x, 0, Z), n=20) for x in (-.33, -.11, .11, .33)]
def t_flag(m):
    wave = lambda u: .05*math.sin(u*7)
    def band(z0, z1, c):
        n = 28; pts = []
        for y in (-.02, .02): pts += [(-.27+k/n*.66, wave(k/n)+y, Z+z) for k in range(n+1) for z in (z0+.02*math.sin(k/n*5), z1+.02*math.sin(k/n*5))]
        k2 = 2*(n+1); fs = [(2*k, 2*k+2, 2*k+3, 2*k+1) for k in range(n)] + [(k2+2*k+1, k2+2*k+3, k2+2*k+2, k2+2*k) for k in range(n)]
        fs += [(2*k+1, 2*k+3, k2+2*k+3, k2+2*k+1) for k in range(n)] + [(2*k, k2+2*k, k2+2*k+2, 2*k+2) for k in range(n)] + [(0, 1, k2+1, k2), (2*n, k2+2*n, k2+2*n+1, 2*n+1)]
        return mesh(pts, fs, c, smooth=True)
    return [bar((-.3, Z-.42), (-.3, Z+.44), .032, m), ball((-.3, 0, Z+.46), .06, m), band(.24, .4, LIME()), band(.08, .24, WHITE()), band(-.08, .08, INK())]
AFRICA = [(-.17, .40), (-.02, .43), (.04, .36), (.16, .36), (.22, .22), (.29, .10), (.42, .11), (.33, -.04), (.22, -.16), (.23, -.26), (.16, -.33), (.09, -.44), (-.01, -.45), (-.05, -.33), (-.09, -.2), (-.06, -.09), (-.13, .0), (-.29, -.01), (-.41, .08), (-.40, .2), (-.31, .32)]
def t_africa(m): return [prism(AFRICA, .2, m, (0, 0, Z), .035), ball((.17, -.11, Z-.0), .05, LIME()), torus((.17, -.105, Z-.0), .085, .014, INK(), tilt=math.pi/2)]
def t_pin(m): return [lathe([(.01, .43), (.16, .4), (.27, .28), (.3, .14), (.25, -.02), (.14, -.22), (.01, -.42)], m, at=(0, 0, Z), n=60), disc(.13, .3, WHITE(), (0, -.16, Z+.14)), prism(star(.085), .06, INK(), (0, -.33, Z+.14), .01), torus((0, 0, Z-.41), .2, .02, LIME())]
def t_laugh(m):
    y = lambda x, z, r=.415: -math.sqrt(max(.01, r*r - x*x - z*z))
    eye = lambda s: tube([(s*.16+dx, y(s*.16+dx, dz), Z+dz, .032) for dx, dz in ((-.085, .06), (-.05, .12), (0, .145), (.05, .12), (.085, .06))], INK(), n=30)
    mouth = [(-.24, -.02), (.24, -.02), (.21, -.14), (.13, -.23), (0, -.265), (-.13, -.23), (-.21, -.14)]
    return [ball((0, 0, Z), .42, m, seg=72, rings=50), eye(-1), eye(1), prism(mouth, .2, INK(), (0, -.31, Z), .03), prism([(-.19, -.035), (.19, -.035), (.18, -.09), (-.18, -.09)], .06, WHITE(), (0, -.41, Z), .015), ball((0, -.385, Z-.2), .075, mat('#FF5A6A', .25, coat=1))]
SCOPES = {'overall': t_star, 'general': t_bulb, 'math': t_math, 'technology': t_chip, 'science': t_flask, 'geography': t_globe, 'football': t_ball, 'sports': t_watch, 'history': t_temple, 'flags': t_flag, 'shapes': t_africa, 'capitals': t_pin, 'funny': t_laugh}
def leaf(x, z, a, m, s=1): o = ball((x, -.02, z), (.055*s, .03, .13*s), m, rot=(0, a, 0)); return o
def trophy(scope, tier):
    c, r, pl = TIERS[tier]; m = met(c, r); n = list(TIERS).index(tier); p = mat(pl, .22, coat=1)
    lathe([(.46, 0), (.47, .03), (.46, .2), (.4, .22)], p, n=0, at=(0, 0, .02), smooth=True); torus((0, 0, .06), .465, .03, m); torus((0, 0, .25), .37, .035, m)
    prism(star(.075), .04, m, (0, -.475, .15), .012)
    lathe([(.36, .24), (.3, .3), (.13, .38), (.085, .5), (.13, .58), (.09, .64), (.12, .70)], m, n=60, at=(0, 0, 0))
    lathe([(.08, .69), (.3, .76), (.45, .95), (.5, 1.2), (.53, 1.4), (.555, 1.42), (.52, 1.44), (.47, 1.4), (.44, 1.2), (.3, 1.1), (.01, 1.05)], m, n=90)
    torus((0, 0, 1.41), .53, .035, m)
    for s in (-1, 1): tube([(s*.47, 0, 1.32, .045), (s*.68, 0, 1.38, .055), (s*.82, 0, 1.2, .06), (s*.72, 0, .98, .055), (s*.5, 0, .88, .05), (s*.4, 0, .9, .045)], m, n=50)
    prism(star(.17), .1, INK() if tier in ('gold', 'silver', 'champion', 'platinum') else WHITE(), (0, -.485, 1.14), .025, (-.12, 0, 0))
    if n >= 2:   # laurels from gold up
        for s in (-1, 1):
            tube([(s*(.5+.44*math.sin(a)), .02, .32+(1-math.cos(a))*.52, .018) for a in (.2+k*.3 for k in range(7))], met('#6FC400' if tier != 'champion' else '#FFFFFF', .25), n=40)
            for k in range(6 if n < 4 else 7): a = .35 + k*.27; leaf(s*(.55+.42*math.sin(a)), .32+(1-math.cos(a))*.52, s*(1.35-a*.75), met('#A8F602' if tier != 'champion' else '#FFFFFF', .25), 1.05-k*.05)
    if n >= 4:   # gems round the base
        for k in range(5): a = (k-2)*.42; o = ball((math.sin(a)*.4, -math.cos(a)*.4, .25), .05, mat('#C9F3FF' if tier == 'diamond' else '#A8F602', .05, coat=1, emit=.3), seg=6, rings=4, smooth=False)
    SCOPES[scope](m)
MEDALS = [('warming-up', 3, '#E08A4A', '#5A2A12'), ('on-fire', 5, '#FF6A3A', '#6A1414'), ('brain-warrior', 10, '#4FD8EA', '#0F4654'), ('unstoppable', 15, '#3FD47A', '#0F4A26'), ('county-genius', 25, '#A98BFF', '#33186E'),
          ('county-legend', 50, '#FFC02E', '#5A3A08'), ('national-legend', 100, '#FF7DB8', '#6A1446'), ('immortal', 250, '#DDE5F0', '#232B38'), ('brain-goat', 500, '#A8F602', '#1E3A06')]
def flame(h, m, y, z, w=1): return tube([(0, y, z-h*.42, .10*w*h), (0, y, z-h*.2, .30*w*h), (0, y, z+h*.05, .29*w*h), (.05*h, y, z+h*.3, .16*w*h), (0, y, z+h*.58, .01)], m, n=40, seg=32, flat=.35)
def medallion(i):
    key, num, col, dark = MEDALS[i]; m = met(col, .17); ink = mat('#0C1210', .7, coat=0); rib = mat(dark, .35, coat=.6); R = .70; z = 1.22
    for s in (-1, 1): prism([(s*.08, .95), (s*.46, .95), (s*.66, .1), (s*.42, .22), (s*.26, .02)][::-s], .06, rib, (0, .08+.02*s, 0), .02)
    lobes = 6 if i < 3 else 10 if i < 6 else 16
    disc_ = [(math.sin(t)*R*(1+.05*math.cos(t*lobes)), math.cos(t)*R*(1+.05*math.cos(t*lobes))) for t in (k/240*math.tau for k in range(240))]
    prism(disc_, .18, m, (0, 0, z), .05); disc(R*.80, .2, ink, (0, -.02, z)); torus((0, -.12, z), R*.80, .042, m, tilt=math.pi/2)
    flame(.82, mat('#FF5A14', .18, coat=1, emit=.2), -.14, z+.13); flame(.46, mat('#FFD27A', .18, coat=1, emit=.3), -.25, z+.0)
    c = bpy.data.curves.new('t', 'FONT'); c.body = str(num); c.font = bpy.data.fonts.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'Barlow-Black-Italic.ttf'), check_existing=True); c.size = .42 if num < 100 else .36; c.align_x = 'CENTER'; c.extrude = .04; c.bevel_depth = .004; c.bevel_resolution = 3
    o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); o.location = (0, -.27, z-.69); o.rotation_euler = (math.pi/2, 0, 0); c.materials.append(WHITE())
    prism([(-.40, .19), (.40, .19), (.48, 0), (.40, -.19), (-.40, -.19), (-.48, 0)], .14, ink, (0, -.14, z-.56), .05); prism([(-.43, .23), (.43, .23), (.53, 0), (.43, -.23), (-.43, -.23), (-.53, 0)], .1, m, (0, -.09, z-.56), .04)
    if i >= 3:
        for s in (-1, 1):
            for k in range(6): a = .55+k*.33; leaf(s*(R+.13)*math.sin(a), z-math.cos(a)*(R+.13), s*(1.9-a), m, 1.25-k*.07)
    if i >= 5:
        tube([(s*(R+.13)*math.sin(a), 0, z-math.cos(a)*(R+.13), .016) for s in (1,) for a in (.5+k*.2 for k in range(10))], m, n=40); tube([(-(R+.13)*math.sin(a), 0, z-math.cos(a)*(R+.13), .016) for a in (.5+k*.2 for k in range(10))], m, n=40)
        prism([(-.3, 0), (-.36, .32), (-.17, .17), (0, .4), (.17, .17), (.36, .32), (.3, 0)][::-1], .12, m, (0, -.02, z+.68), .03)
        for x, h in ((-.36, .33), (0, .42), (.36, .33)): ball((x, -.02, z+.68+h), .055, mat('#E5243B' if x else '#FFFFFF', .08, coat=1))
def main(out, only):
    os.makedirs(f'{out}/trophy', exist_ok=True); os.makedirs(f'{out}/medal', exist_ok=True)
    for sc in SCOPES:
        for t in TIERS:
            if only and f'{sc}-{t}' not in only: continue
            stage(); trophy(sc, t); render(f'{out}/trophy/{sc}-{t}.png'); print('DONE', sc, t, flush=True)
    for i, (k, *_) in enumerate(MEDALS):
        if only and k not in only: continue
        stage(); medallion(i); render(f'{out}/medal/{k}.png'); print('DONE', k, flush=True)
if __name__ == '__main__': main(sys.argv[1], sys.argv[2:])
