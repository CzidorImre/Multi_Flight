"""dev_plane: the afterburner as a volume in Blender, the same recipe as src/flame.js, and the plane in flight at dusk. Runs after blender.py and scene.py."""
import math
import bpy
import shape

HAZE = (.092, .058, .072)                    # colour of the distance in the evening scene
R = .40                                      # radius of the open nozzle in metres
class Sum:
    """lets shader nodes be written as arithmetic"""
    def __init__(s, T, o): s.T, s.o = T, o
    def _op(s, op, *a, clamp=False):
        n = s.T.nodes.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
        for i, v in enumerate(a): s.T.links.new(v.o, n.inputs[i]) if isinstance(v, Sum) else setattr(n.inputs[i], 'default_value', v)
        return Sum(s.T, n.outputs[0])
    def __add__(s, b): return s._op('ADD', s, b)
    __radd__ = __add__
    def __sub__(s, b): return s._op('SUBTRACT', s, b)
    def __rsub__(s, b): return s._op('SUBTRACT', b, s)
    def __mul__(s, b): return s._op('MULTIPLY', s, b)
    __rmul__ = __mul__
    def __truediv__(s, b): return s._op('DIVIDE', s, b)
    def __pow__(s, b): return s._op('POWER', s, b)
    def f(s, op, *a, **k): return s._op(op, s, *a, **k)
    def ramp(s, a, b):  # smoothstep from a to b
        n = s.T.nodes.new('ShaderNodeMapRange'); n.interpolation_type = 'SMOOTHSTEP'; s.T.links.new(s.o, n.inputs[0]); lo, hi = min(a, b), max(a, b); n.inputs[1].default_value, n.inputs[2].default_value = lo, hi; n.inputs[3].default_value, n.inputs[4].default_value = (0, 1) if a < b else (1, 0); return Sum(s.T, n.outputs[0])


def flame_material(power=1.0):
    m = bpy.data.materials.get('dev_fire') or bpy.data.materials.new('dev_fire'); m.use_nodes = True; T = m.node_tree; T.nodes.clear(); N, L = T.nodes, T.links; out = N.new('ShaderNodeOutputMaterial'); g = N.new('ShaderNodeTexCoord'); sp = N.new('ShaderNodeSeparateXYZ'); L.new(g.outputs['Object'], sp.inputs[0]); x, y0, zz = (Sum(T, sp.outputs[i]) for i in range(3)); z = y0 * -1.0
    tm = N.new('ShaderNodeValue'); tm.label = 'time'; d = tm.outputs[0].driver_add('default_value').driver; d.expression = 'frame/24'; t_ = Sum(T, tm.outputs[0])
    def noise(vx, vy, vz, sc=1.0, det=2.0):
        c = N.new('ShaderNodeCombineXYZ')
        for i, v in enumerate((vx, vy, vz)): L.new(v.o, c.inputs[i]) if isinstance(v, Sum) else setattr(c.inputs[i], 'default_value', v)
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = sc; n.inputs['Detail'].default_value = det; L.new(c.outputs[0], n.inputs['Vector']); return Sum(T, n.outputs[0])
    LEN = 14.; t = z / LEN; run = z - t_ * 24.; swx, swz = (noise(run * .40, a, t_, 1., 0) - .5 for a in (1.3, 7.7)); k = t * t * 1.7; X, W = x - swx * k, zz - swz * k; r = (X * X + W * W).f('SQRT')
    cell = 2.25 * (1. - .12 * t); ph = (z - .15) / cell; f = ph.f('FRACT'); idx = ph.f('FLOOR'); puff = noise(3.7, run * .5, t_ * 3., 1., 1)
    edge = ((f * 6.2832).f('COSINE') * .07 + .80) * (1. - .42 * t) * (.96 + .08 * puff); nz = (noise(X * 1.6, W * 1.6, z * .62 - t_ * 22., 2., 4) - .5) * 1.7 + .5; nz = nz.f('MAXIMUM', 0.)
    torn = (nz + .62 - t * 1.15).ramp(0., .55); q = r / edge; skin = (((q - .86) / .17) ** 2. * -1.).f('EXPONENT'); fill = q.ramp(1.02, .25); fade = (1. - t).f('MAXIMUM', 0.) ** 1.35; wake = (idx * -.38).f('EXPONENT'); on = ph.f('GREATER_THAN', 0.)
    dd = (f - .5).f('ABSOLUTE') / .21 + r / (edge * .50); disc = (dd * dd * -2.1).f('EXPONENT') * on; dc = (f - .5).f('ABSOLUTE') * 2.; cone = (r - edge * (.06 + .80 * dc)).f('ABSOLUTE').ramp(.24, 0.) * (1. - dc * .8); hot = (disc * 2.3 + cone * .24) * wake * on * (.72 + .56 * nz)
    a = skin * (1. - .75 * t) * (.5 + nz) * .05; b = fill * (.14 + 1.05 * nz * nz) * (.75 + .35 * t) * fade * .95; c = hot * 1.05; e = disc * disc * wake * .9; h = z.ramp(.7, -1.) * fill * .42; alive = torn * (fade * .75 + .25) * z.ramp(LEN, LEN * .8)
    cc = N.new('ShaderNodeCombineXYZ')
    for i, (ka, kb, kc, ke, kh) in enumerate(((.16, 1., 1., 1., 1.), (.30, .29, .50, .80, .42), (1., .0, .07, .36, .05))): L.new(((a * ka + b * kb + c * kc + e * ke + h * kh) * alive).o, cc.inputs[i])
    em = N.new('ShaderNodeEmission'); L.new(cc.outputs[0], em.inputs[0]); em.inputs[1].default_value = power / R; L.new(em.outputs[0], out.inputs['Volume']); return m


def ignite(power=1.0):
    """adds the flame, opens the nozzle, puts a flickering light into it"""
    C = bpy.data.collections['dev_plane']; root = bpy.data.objects['dev_plane']
    for o in list(C.objects):
        if o.name.startswith('fire'): bpy.data.objects.remove(o, do_unlink=True)
    z0 = shape.Z(22); bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=1.4, depth=15.0); o = bpy.context.object; o.name = 'fire'
    for v in o.data.vertices: v.co = (v.co.x, -(v.co.z + 6.5), v.co.y)
    for c in o.users_collection: c.objects.unlink(o)
    C.objects.link(o); o.parent = root; o.location = (0, -z0, shape.Y(289.5)); o.scale = (R, R, R); o.data.materials.clear(); o.data.materials.append(flame_material(power))
    for i, (dy, e, size) in enumerate(((.5, 130, .35), (2.6, 110, .35), (-.5, 5, .25))):
        l = bpy.data.lights.new(f'fire_light{i}', 'POINT'); l.color = (1, .46, .18); l.shadow_soft_size = size; q = bpy.data.objects.new(l.name, l); C.objects.link(q); q.parent = root; q.location = (0, -z0 - dy, shape.Y(289.5)); q.visible_camera = False; d = l.driver_add('energy').driver; d.expression = f'{e * power}*(0.86+0.09*sin(frame*2.57+{i})+0.05*sin(frame*5.96)+0.05*sin(frame*1.16))'
    me = bpy.data.objects['airframe'].data; hot = me.materials.find('dev_burnt'); done = set()  # the petals swing open
    if not me.get('open'):
        for p in me.polygons:
            if p.material_index != hot: continue
            for i in p.vertices:
                if i in done: continue
                done.add(i); v = me.vertices[i].co; k = 1 + .22 * max(0., min(1., (-v.y - shape.Z(86)) / (shape.Z(22) - shape.Z(86)))); cy = shape.Y(289.5); v.x *= k; v.z = cy + (v.z - cy) * k
        me['open'] = 1; me.update()


def flight():
    """wheels up, over a hazy evening landscape"""
    S = bpy.context.scene
    for o in bpy.data.collections['dev_plane'].objects: o.hide_render = o.hide_viewport = o.name.startswith('gear_')
    old = bpy.data.collections.get('evening')
    if old: [bpy.data.objects.remove(o, do_unlink=True) for o in list(old.objects)]; bpy.data.collections.remove(old)
    af = bpy.data.collections.get('airfield')
    if af: af.hide_render = af.hide_viewport = True
    C = bpy.data.collections.new('evening'); S.collection.children.link(C)
    def sheet(name, z, size, build):
        me = bpy.data.meshes.new(name); me.from_pydata([(-size, -size, z), (size, -size, z), (size, size, z), (-size, size, z)], [], [(0, 1, 2, 3)]); m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True; T = m.node_tree; T.nodes.clear(); build(T, T.nodes, T.links, T.nodes.new('ShaderNodeOutputMaterial')); me.materials.append(m); o = bpy.data.objects.new(name, me); C.objects.link(o); return o
    def moving(T, N, L, speed):
        g, mp = N.new('ShaderNodeTexCoord'), N.new('ShaderNodeMapping'); L.new(g.outputs['Object'], mp.inputs[0]); mp.inputs['Location'].driver_add('default_value', 1).driver.expression = f'frame/24*{speed}'; return mp.outputs[0]
    def far(N, L, src, out, a, b, clear=False):  # into the haze with distance
        haze = N.new('ShaderNodeBsdfTransparent') if clear else N.new('ShaderNodeEmission'); mx, cd, mr = N.new('ShaderNodeMixShader'), N.new('ShaderNodeCameraData'), N.new('ShaderNodeMapRange'); L.new(cd.outputs['View Distance'], mr.inputs[0]); mr.inputs[1].default_value, mr.inputs[2].default_value = a, b; mr.interpolation_type = 'SMOOTHSTEP'; L.new(mr.outputs[0], mx.inputs[0]); L.new(src, mx.inputs[1]); L.new(haze.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], out.inputs[0])
        if not clear: haze.inputs[0].default_value = (*HAZE, 1); haze.inputs[1].default_value = 1
    def land(T, N, L, out):
        v = moving(T, N, L, 210); p = N.new('ShaderNodeBsdfPrincipled'); a, b, vo = N.new('ShaderNodeTexNoise'), N.new('ShaderNodeTexNoise'), N.new('ShaderNodeTexVoronoi'); a.inputs['Scale'].default_value = .0009; a.inputs['Detail'].default_value = 12; b.inputs['Scale'].default_value = .006; b.inputs['Detail'].default_value = 8; vo.inputs['Scale'].default_value = .0021; vo.distance = 'CHEBYCHEV'
        for n in (a, b, vo): L.new(v, n.inputs['Vector'])
        r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = (.012, .022, .010, 1), (.075, .068, .035, 1); r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = .42, .62; L.new(a.outputs[0], r.inputs[0]); hs = N.new('ShaderNodeMix'); hs.data_type = 'RGBA'; hs.blend_type = 'MULTIPLY'; hs.inputs[0].default_value = .7; L.new(r.outputs[0], hs.inputs[6]); L.new(vo.outputs['Color'], hs.inputs[7]); L.new(hs.outputs[2], p.inputs['Base Color']); p.inputs['Roughness'].default_value = 1; L.new(p.outputs[0], out.inputs[0])
        far(N, L, p.outputs[0], out, 2000, 22000)
    def cloud(T, N, L, out):
        v = moving(T, N, L, 210); n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = .0016; n.inputs['Detail'].default_value = 14; n.inputs['Roughness'].default_value = .58; L.new(v, n.inputs['Vector']); r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = .52, .70; L.new(n.outputs[0], r.inputs[0]); a, b, m = N.new('ShaderNodeBsdfTransparent'), N.new('ShaderNodeBsdfDiffuse'), N.new('ShaderNodeMixShader'); b.inputs[0].default_value = (.75, .72, .72, 1); L.new(r.outputs[0], m.inputs[0]); L.new(a.outputs[0], m.inputs[1]); L.new(b.outputs[0], m.inputs[2]); far(N, L, m.outputs[0], out, 3000, 14000, True)
    sheet('ev_land', -1500, 600000, land); sheet('ev_cloud', -700, 40000, cloud)
    root = bpy.data.objects['dev_plane']; root.rotation_mode = 'XYZ'
    for i, e in enumerate(('0.07+0.006*sin(frame*0.11)', '-0.20+0.03*sin(frame*0.05)', '0')): root.driver_add('rotation_euler', i).driver.expression = e
    root.driver_add('location', 2).driver.expression = '0.05*sin(frame*0.13)+0.012*sin(frame*0.9)'
