"""dev_plane: an airfield in low sun around the aircraft, and the cameras for the pictures. Runs inside Blender after blender.py."""
import math, random
import bpy
GROUND = -1.79; EXPOSURE = {'burner': -.6, 'chase': -.35}


def _mat(name, build):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.clear(); o, p = N.new('ShaderNodeOutputMaterial'), N.new('ShaderNodeBsdfPrincipled'); L.new(p.outputs[0], o.inputs[0]); build(N, L, p); return m


def _ramp(N, L, src, a, b, ca, cb):
    r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = a, b; r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = (*ca, 1), (*cb, 1); L.new(src, r.inputs[0]); return r.outputs[0]


def concrete(N, L, p):
    g = N.new('ShaderNodeTexCoord'); big, small, spots = (N.new('ShaderNodeTexNoise') for _ in range(3))
    for n, sc, d in ((big, .16, 8), (small, 14, 10), (spots, .55, 3)): n.inputs['Scale'].default_value = sc; n.inputs['Detail'].default_value = d; L.new(g.outputs['Object'], n.inputs['Vector'])
    b = N.new('ShaderNodeTexBrick'); b.offset = 0; b.inputs['Scale'].default_value = 1; b.inputs['Brick Width'].default_value = 6; b.inputs['Row Height'].default_value = 6; b.inputs['Mortar Size'].default_value = .022; b.inputs['Mortar Smooth'].default_value = .3; b.inputs['Color1'].default_value = (.36, .355, .335, 1); b.inputs['Color2'].default_value = (.42, .41, .385, 1); b.inputs['Mortar'].default_value = (.06, .058, .052, 1); L.new(g.outputs['Object'], b.inputs['Vector'])
    def mul(a, c, f=1.):
        m = N.new('ShaderNodeMix'); m.data_type = 'RGBA'; m.blend_type = 'MULTIPLY'; m.inputs[0].default_value = f; L.new(a, m.inputs[6]); L.new(c, m.inputs[7]); return m.outputs[2]
    c = mul(b.outputs['Color'], _ramp(N, L, big.outputs[0], .35, .65, (.62, .6, .57), (1.05, 1.04, 1.02))); c = mul(c, _ramp(N, L, small.outputs[0], .3, .7, (.8, .8, .8), (1.08, 1.08, 1.08))); c = mul(c, _ramp(N, L, spots.outputs[0], .30, .37, (.45, .43, .41), (1, 1, 1)), .8); L.new(c, p.inputs['Base Color'])
    L.new(_ramp(N, L, big.outputs[0], .3, .7, (.48,) * 3, (.8,) * 3), p.inputs['Roughness']); q = N.new('ShaderNodeBump'); q.inputs['Strength'].default_value = .35; q.inputs['Distance'].default_value = .01; L.new(small.outputs[0], q.inputs['Height']); L.new(q.outputs[0], p.inputs['Normal'])


def grass(N, L, p):
    g = N.new('ShaderNodeTexCoord'); n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = .09; n.inputs['Detail'].default_value = 12; L.new(g.outputs['Object'], n.inputs['Vector']); L.new(_ramp(N, L, n.outputs[0], .3, .7, (.055, .075, .022), (.16, .15, .055)), p.inputs['Base Color']); p.inputs['Roughness'].default_value = .95


def plain(c, r=.6, m=0.):
    def f(N, L, p): p.inputs['Base Color'].default_value = (*c, 1); p.inputs['Roughness'].default_value = r; p.inputs['Metallic'].default_value = m
    return f


def leaves(N, L, p):
    g = N.new('ShaderNodeTexCoord'); n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1.4; n.inputs['Detail'].default_value = 8; L.new(g.outputs['Object'], n.inputs['Vector']); L.new(_ramp(N, L, n.outputs[0], .35, .7, (.006, .011, .004), (.035, .046, .016)), p.inputs['Base Color']); p.inputs['Roughness'].default_value = 1


def airfield():
    S = bpy.context.scene; old = bpy.data.collections.get('airfield')
    if old: [bpy.data.objects.remove(o, do_unlink=True) for o in list(old.objects)]; bpy.data.collections.remove(old)
    C = bpy.data.collections.new('airfield'); S.collection.children.link(C)
    def mesh(name, v, f, m, loc=(0, 0, 0), smooth=False):
        me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.materials.append(m); me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons)); me.update(); o = bpy.data.objects.new(name, me); o.location = loc; C.objects.link(o); return o
    quad = lambda x0, y0, x1, y1, z: ([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [(0, 1, 2, 3)])
    mesh('grass', *quad(-3000, -3000, 3000, 3000, GROUND - .06), _mat('af_grass', grass)); mesh('apron', *quad(-62, -75, 46, 75, GROUND), _mat('af_concrete', concrete)); mesh('taxiway', *quad(120, -900, 146, 900, GROUND - .03), _mat('af_concrete', concrete))
    y = _mat('af_yellow', plain((.55, .38, .03), .7)); mesh('line', *quad(-.09, -75, .09, 6.5, GROUND + .004), y); mesh('stop', *quad(-1.6, 6.5, 1.6, 6.7, GROUND + .004), y)
    # chocks
    red = _mat('af_red', plain((.45, .03, .02), .6))
    for x in (-1.13, 1.13):
        for d in (-1, 1): c = -.85 + d * .37; mesh('chock', [(x - .2, c - .09, GROUND), (x + .2, c - .09, GROUND), (x + .2, c + .09, GROUND), (x - .2, c + .09, GROUND), (x - .2, c + d * .07, GROUND + .15), (x + .2, c + d * .07, GROUND + .15)], [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5), (0, 3, 2, 1)], red)
    # two hangars
    wall, roof, door = _mat('af_wall', plain((.32, .31, .28), .8)), _mat('af_roof', plain((.10, .13, .11), .5)), _mat('af_door', plain((.17, .21, .20), .55))
    for x, yy in ((-88, 44), (-88, -4), (-88, 92)):
        w, d, h, n = 19, 26, 6.5, 24; arc = [(w * math.cos(math.pi * i / n), h + 5.5 * math.sin(math.pi * i / n)) for i in range(n + 1)]; v = [(-e, a, b + GROUND) for e in (0, d) for a, b in [(w, 0), *arc, (-w, 0)]]; k = n + 3
        mesh('hangar', v, [(i, i + 1, k + i + 1, k + i) for i in range(k - 1)], roof, (x, yy, 0), True); mesh('gable', [(.02, a, b + GROUND) for a, b in [(w, 0), *arc, (-w, 0)]], [tuple(range(k))[::-1]], wall, (x, yy, 0))
        for i in range(6): a = -15 + i * 5; mesh('door', [(.15 + .12 * (i % 2), a + .05, GROUND), (.15 + .12 * (i % 2), a + 4.95, GROUND), (.15 + .12 * (i % 2), a + 4.95, GROUND + 7.2), (.15 + .12 * (i % 2), a + .05, GROUND + 7.2)], [(0, 1, 2, 3)], door, (x, yy, 0))
    # trees all around
    R = random.Random(7); tr = _mat('af_trees', leaves); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=1); src = bpy.context.object; me = src.data; bpy.data.objects.remove(src); me.name = 'crown'
    for vtx in me.vertices: q = vtx.co; k = 1 + .16 * math.sin(q.x * 7 + q.y * 5) * math.cos(q.z * 6) + .07 * math.sin(q.x * 19 + q.z * 17) * math.cos(q.y * 21) + R.uniform(-.06, .06); vtx.co = q * k
    me.materials.append(tr); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    for i in range(1500):
        a = R.uniform(0, 2 * math.pi); d = R.uniform(260, 340) if i % 3 else R.uniform(560, 900); h = R.uniform(6, 11) * (1 if i % 3 else 1.7); o = bpy.data.objects.new('tree', me); o.location = (math.cos(a) * d, math.sin(a) * d, GROUND + h * .55); o.scale = (h * R.uniform(.55, .9), h * R.uniform(.55, .9), h * .8); o.rotation_euler = (0, 0, R.uniform(0, 6)); C.objects.link(o)
    hill = _mat('af_hills', plain((.055, .08, .10), 1)); v, f = [], []; n = 160
    for i in range(n + 1): a = 2 * math.pi * i / n; z = 95 + 55 * math.sin(a * 5 + 1) + 32 * math.sin(a * 11) + 18 * math.sin(a * 23 + 2); v += [(math.cos(a) * 2800, math.sin(a) * 2800, GROUND - 5), (math.cos(a) * 2900, math.sin(a) * 2900, z)]
    mesh('hills', v, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n)], hill, smooth=True)


def sky(elev=13, turn=270., strength=.32, cloud=2.6):
    S = bpy.context.scene; w = S.world or bpy.data.worlds.new('World'); S.world = w; w.use_nodes = True; N, L = w.node_tree.nodes, w.node_tree.links; N.clear(); o, b, t = N.new('ShaderNodeOutputWorld'), N.new('ShaderNodeBackground'), N.new('ShaderNodeTexSky')
    for k in ('MULTIPLE_SCATTERING', 'NISHITA', 'SINGLE_SCATTERING'):
        try: t.sky_type = k; break
        except TypeError: pass
    t.sun_elevation = math.radians(elev); t.sun_rotation = math.radians(turn); t.sun_size = math.radians(.6)
    for a, v in (('altitude', 120), ('air_density', 1.1), ('aerosol_density', 1.6), ('dust_density', 1.6), ('ozone_density', 1.4)):
        if hasattr(t, a): setattr(t, a, v)
    # thin high clouds over it
    g, mp, n = N.new('ShaderNodeTexCoord'), N.new('ShaderNodeMapping'), N.new('ShaderNodeTexNoise'); mp.inputs['Scale'].default_value = (1.2, 3.2, 7); n.inputs['Scale'].default_value = 1.7; n.inputs['Detail'].default_value = 12; n.inputs['Roughness'].default_value = .58; L.new(g.outputs['Generated'], mp.inputs[0]); L.new(mp.outputs[0], n.inputs['Vector']); f = _ramp(N, L, n.outputs[0], .48, .78, (0, 0, 0), (.62, .62, .62)); m = N.new('ShaderNodeMix'); m.data_type = 'RGBA'; m.blend_type = 'SCREEN' if False else 'MIX'; L.new(f, m.inputs[0]); L.new(t.outputs[0], m.inputs[6]); m.inputs[7].default_value = (cloud, cloud * .96, cloud * .94, 1); L.new(m.outputs[2], b.inputs[0]); b.inputs[1].default_value = strength; L.new(b.outputs[0], o.inputs[0])


SHOTS = {  # where the camera is, what it looks at, lens, focus distance, aperture
    'burner': ((-7.4, -10.4, -.9), (.1, -5.0, .25), 46, 9.5, 8), 'chase': ((-10.5, -14.5, 2.6), (.4, -4.2, .15), 44, 15, 8),
    'apron': ((-9.6, 12.4, .15), (.15, 1.35, .15), 46, 11.5, 5.6), 'tail': ((-8.2, -9.2, 1.0), (0, -2.0, .55), 50, 9.5, 5.6), 'nose': ((-4.6, 9.4, .55), (0, 3.9, .15), 58, 6.5, 4.0), 'top': ((-11, 11, 9.5), (0, .2, -.4), 42, 17, 8), 'right': ((10.5, 10.5, .5), (0, .8, .25), 46, 12.5, 5.6)}


def shot(name, size=(1920, 1080), samples=128):
    from blender import camera
    S = bpy.context.scene; loc, look, lens, foc, ap = SHOTS[name]; c = camera(loc, look, lens); c.data.dof.use_dof = True; c.data.dof.focus_distance = foc; c.data.dof.aperture_fstop = ap; S.render.resolution_x, S.render.resolution_y = size; S.render.resolution_percentage = 100
    S.render.engine = 'CYCLES'; S.cycles.samples = samples; S.cycles.use_denoising = True; S.cycles.use_adaptive_sampling = True; S.view_settings.view_transform = 'AgX'
    try: S.view_settings.look = 'AgX - Medium High Contrast'
    except TypeError: pass
    S.view_settings.exposure = EXPOSURE.get(name, -1.5)
