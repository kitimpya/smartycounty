"""Modelling helpers on top of Blender's Python module (pip install bpy)."""
import bpy, math, random
from mathutils import Vector

def reset(w=480, h=720, samples=40):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = samples; s.cycles.use_denoising = True
    s.cycles.max_bounces = 5; s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
    s.render.film_transparent = True; s.render.resolution_x, s.render.resolution_y = w, h
    s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'
    s.view_settings.view_transform = 'Standard'; s.render.use_persistent_data = True
    return s

def light(loc, size, power, color=(1, 1, 1), target=(0, 0, 1.5)):
    d = bpy.data.lights.new('l', 'AREA'); d.size = size; d.energy = power; d.color = color
    o = bpy.data.objects.new('l', d); o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
    return o
def world(top, bottom, strength=1):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; n = w.node_tree.nodes; k = w.node_tree.links
    bg = next(x for x in n if x.type == 'BACKGROUND'); bg.inputs[1].default_value = strength
    c = n.new('ShaderNodeTexCoord'); sp = n.new('ShaderNodeSeparateXYZ'); r = n.new('ShaderNodeValToRGB')
    r.color_ramp.elements[0].color = (*bottom, 1); r.color_ramp.elements[0].position = .35; r.color_ramp.elements[1].color = (*top, 1); r.color_ramp.elements[1].position = .7
    m = n.new('ShaderNodeMapRange'); m.inputs[1].default_value = -1
    k.new(c.outputs['Generated'], sp.inputs[0]); k.new(sp.outputs[2], m.inputs[0]); k.new(m.outputs[0], r.inputs[0]); k.new(r.outputs[0], bg.inputs[0])
def camera(target, dist, height, scale):
    d = bpy.data.cameras.new('c'); d.type = 'PERSP'; d.lens = 85; d.sensor_fit = 'VERTICAL'; d.sensor_height = 24
    o = bpy.data.objects.new('c', d); o.location = (0, -dist, height)
    o.rotation_euler = (Vector(target) - o.location).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o); bpy.context.scene.camera = o
    d.lens = 24 * dist / scale
    return o

def srgb(h):
    h = h.lstrip('#'); f = lambda v: v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
    return tuple(f(int(h[i:i+2], 16) / 255) for i in (0, 2, 4))
_mats = {}
def mat(color='#888888', rough=.5, metal=0, coat=.15, image=None, scale=(1, 1), offset=(0, 0), wrap='flat', bump=0, bumpscale=60, sss=0, emit=0, alpha=1, trans=0):
    key = (color, rough, metal, coat, image, scale, offset, wrap, bump, bumpscale, sss, emit, alpha, trans)
    if key in _mats:
        try: _mats[key].name; return _mats[key]
        except ReferenceError: pass
    m = bpy.data.materials.new('m'); m.use_nodes = True; n = m.node_tree.nodes; k = m.node_tree.links; b = next(x for x in n if x.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*srgb(color), 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .25; b.inputs['Alpha'].default_value = alpha; b.inputs['Transmission Weight'].default_value = trans
    if sss: b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (.12, .05, .03); b.inputs['Subsurface Scale'].default_value = .25
    if emit: b.inputs['Emission Color'].default_value = (*srgb(color), 1); b.inputs['Emission Strength'].default_value = emit
    if image:
        # Cloth patterns: straight on from the front, or wrapped round the body.
        t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(image, check_existing=True); t.extension = 'REPEAT'
        g = n.new('ShaderNodeNewGeometry'); sp = n.new('ShaderNodeSeparateXYZ'); cb = n.new('ShaderNodeCombineXYZ'); k.new(g.outputs['Position'], sp.inputs[0])
        def math_(op, a, v=None, w=None):
            q = n.new('ShaderNodeMath'); q.operation = op
            if hasattr(a, 'links') or hasattr(a, 'is_linked'): k.new(a, q.inputs[0])
            else: q.inputs[0].default_value = a
            if v is not None:
                if hasattr(v, 'is_linked'): k.new(v, q.inputs[1])
                else: q.inputs[1].default_value = v
            return q.outputs[0]
        if wrap == 'round': ang = math_('ARCTAN2', sp.outputs[0], math_('MULTIPLY', sp.outputs[1], -1)); u = math_('MULTIPLY', ang, scale[0] / math.tau)
        elif wrap == 'diag': u = math_('MULTIPLY', math_('ADD', math_('MULTIPLY', sp.outputs[0], .8), math_('MULTIPLY', sp.outputs[2], .6)), scale[0])
        else: u = math_('MULTIPLY', sp.outputs[0], scale[0])
        v = math_('MULTIPLY', math_('SUBTRACT', math_('MULTIPLY', sp.outputs[2], .8), math_('MULTIPLY', sp.outputs[0], .6)), scale[1]) if wrap == 'diag' else math_('MULTIPLY', sp.outputs[2], scale[1])
        k.new(math_('ADD', u, offset[0]), cb.inputs[0]); k.new(math_('ADD', v, offset[1]), cb.inputs[1]); k.new(cb.outputs[0], t.inputs[0]); k.new(t.outputs[0], b.inputs['Base Color'])
    if bump:
        z = n.new('ShaderNodeTexNoise'); z.inputs['Scale'].default_value = bumpscale; z.inputs['Detail'].default_value = 4
        c = n.new('ShaderNodeTexCoord'); k.new(c.outputs['Object'], z.inputs['Vector'])
        p = n.new('ShaderNodeBump'); p.inputs['Strength'].default_value = min(1, bump); p.inputs['Distance'].default_value = .03; k.new(z.outputs[0], p.inputs['Height']); k.new(p.outputs[0], b.inputs['Normal'])
    _mats[key] = m
    return m

def mesh(verts, faces, m=None, smooth=True, sub=0, name='o'):
    d = bpy.data.meshes.new(name); d.from_pydata([tuple(v) for v in verts], [], faces); d.update()
    if smooth: d.polygons.foreach_set('use_smooth', [True] * len(d.polygons))
    o = bpy.data.objects.new(name, d); bpy.context.collection.objects.link(o)
    if m: d.materials.append(m)
    if sub: x = o.modifiers.new('s', 'SUBSURF'); x.levels = x.render_levels = sub
    return o
def grid(rows, m=None, closed=True, caps=(True, True), **k):
    n = len(rows[0]); v = [p for r in rows for p in r]; f = []
    for i in range(len(rows) - 1):
        for j in range(n if closed else n - 1): a, b = i * n + j, i * n + (j + 1) % n; f.append((a, b, b + n, a + n))
    if closed and caps[0]: f.append(tuple(reversed(range(n))))
    if closed and caps[1]: f.append(tuple(range((len(rows) - 1) * n, len(rows) * n)))
    return mesh(v, f, m, **k)
def spline(pts, n):
    "Smooth path through points. Each point can carry extra numbers, such as a radius."
    p = [tuple(q) for q in pts]; p = [tuple(2 * a - b for a, b in zip(p[0], p[1]))] + p + [tuple(2 * a - b for a, b in zip(p[-1], p[-2]))]; out = []; seg = len(p) - 3
    for i in range(n + 1):
        t = i / n * seg; s = min(int(t), seg - 1); t -= s; a, b, c, d = p[s:s+4]
        out.append(tuple(.5 * (2 * q + (r - o) * t + (2 * o - 5 * q + 4 * r - e) * t * t + (3 * q - o - 3 * r + e) * t ** 3) for o, q, r, e in zip(a, b, c, d)))
    return out
def lathe(profile, m=None, sx=1, sy=1, seg=48, n=40, at=(0, 0, 0), wave=0, waves=0, caps=(True, True), **k):
    prof = spline(profile, n) if n else profile
    top = prof[0][1]; bot = prof[-1][1]; rows = []
    for r, z in prof:
        f = abs((z - top) / ((bot - top) or 1))
        rows.append([(at[0] + math.sin(a) * r * sx * (1 + wave * f * math.sin(waves * a)), at[1] - math.cos(a) * r * sy * (1 + wave * f * math.sin(waves * a)), at[2] + z) for a in (j / seg * math.tau for j in range(seg))])
    return grid(rows, m, caps=caps, **k)
def tube(pts, m=None, seg=16, n=20, flat=1, **k):
    path = spline(pts, n); rows = []; up = None
    for i, p in enumerate(path):
        a, b = Vector(path[max(0, i - 1)][:3]), Vector(path[min(len(path) - 1, i + 1)][:3]); d = (b - a).normalized()
        if up is None: up = Vector((0, 1, 0)) if abs(d.y) < .9 else Vector((1, 0, 0))
        s = d.cross(up).normalized(); up = s.cross(d).normalized(); c = Vector(p[:3]); r = max(p[3], .001)
        rows.append([c + s * math.cos(t) * r + up * math.sin(t) * r * flat for t in (j / seg * math.tau for j in range(seg))])
    return grid(rows, m, **k)
def ball(loc, scale, m=None, seg=40, rings=24, rot=(0, 0, 0), **k):
    if not hasattr(scale, '__len__'): scale = (scale,) * 3
    rows = [[(math.sin(j / seg * math.tau) * math.sin(math.pi * (i + .02) / (rings + .04)), -math.cos(j / seg * math.tau) * math.sin(math.pi * (i + .02) / (rings + .04)), math.cos(math.pi * (i + .02) / (rings + .04))) for j in range(seg)] for i in range(rings + 1)]
    o = grid(rows, m, **k); o.scale = scale; o.location = loc; o.rotation_euler = rot
    return o
def torus(loc, R, r, m=None, sx=1, sy=1, tilt=0, seg=64, flat=1):
    o = grid([[((R + r * math.cos(b)) * math.sin(a) * sx, -(R + r * math.cos(b)) * math.cos(a) * sy, r * math.sin(b) * flat) for b in (j / 14 * math.tau for j in range(14))] for a in (i / seg * math.tau for i in range(seg + 1))], m, caps=(False, False)); o.location = loc; o.rotation_euler = (tilt, 0, 0)
    return o
def box(loc, size, m=None, r=.04, rot=(0, 0, 0)):
    x, y, z = (s / 2 for s in size); o = mesh([(a, b, c) for a in (-x, x) for b in (-y, y) for c in (-z, z)], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m, smooth=True)
    o.location = loc; o.rotation_euler = rot
    if r: b = o.modifiers.new('b', 'BEVEL'); b.width = r; b.segments = 5
    return o
def fuse(objs, m=None, voxel=.022, smooth=8):
    "Melts shapes into one soft piece, like clay."
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.convert(target='MESH'); bpy.ops.object.join(); o = bpy.context.active_object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = voxel; r.use_smooth_shade = True
    if smooth: s = o.modifiers.new('s', 'SMOOTH'); s.factor = .5; s.iterations = smooth
    if m: o.data.materials.clear(); o.data.materials.append(m)
    return o
def cut(o, keep):
    "Drops the parts of a mesh where keep(x, y, z) is false."
    import bmesh
    bpy.context.view_layer.update(); w = o.matrix_world.copy(); b = bmesh.new(); b.from_mesh(o.data)
    bmesh.ops.delete(b, geom=[v for v in b.verts if not keep(*(w @ v.co))], context='VERTS')
    for _ in range(14):   # iron out the stair-steps along the cut
        edge = {v: [e.other_vert(v).co for e in v.link_edges if e.is_boundary] for v in b.verts if v.is_boundary}
        new = {v: v.co * .4 + sum(n, Vector()) / len(n) * .6 for v, n in edge.items() if n}
        for v, c in new.items(): v.co = c
    b.to_mesh(o.data); b.free()
    return o
def thick(o, t=.03, off=1): s = o.modifiers.new('t', 'SOLIDIFY'); s.thickness = t; s.offset = off; return o
def rough(o, strength=.05, size=.25, seed=0):
    t = bpy.data.textures.new('n', 'CLOUDS'); t.noise_scale = size; d = o.modifiers.new('d', 'DISPLACE'); d.texture = t; d.strength = strength; d.mid_level = .5; d.texture_coords = 'GLOBAL'
    return o
def render(path): bpy.context.scene.render.filepath = path; bpy.ops.render.render(write_still=True)
def curls(points, r, m, seed=1):
    "Lots of little coils, for afros and puffs."
    random.seed(seed); u = [(math.sin(j/8*math.tau)*math.sin(math.pi*(i+.05)/5.1), math.cos(j/8*math.tau)*math.sin(math.pi*(i+.05)/5.1), math.cos(math.pi*(i+.05)/5.1)) for i in range(6) for j in range(8)]; v, f = [], []
    for p in points:
        q = r * random.uniform(.8, 1.25); b = len(v); v += [(p[0]+a*q, p[1]+c*q, p[2]+d*q) for a, c, d in u]
        f += [(b+i*8+j, b+i*8+(j+1) % 8, b+i*8+8+(j+1) % 8, b+i*8+8+j) for i in range(5) for j in range(8)]
    return mesh(v, f, m, sub=1)
def cover(n, c, s):
    random.seed(n); j = lambda: random.uniform(-.045, .045)
    return [(c[0]+math.cos(i*2.39996)*math.sqrt(1-z*z)*s[0]+j(), c[1]+math.sin(i*2.39996)*math.sqrt(1-z*z)*s[1]+j(), c[2]+z*s[2]+j()) for i in range(n) for z in (1-2*(i+.5)/n,)]
