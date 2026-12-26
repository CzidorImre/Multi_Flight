"""dev_plane in Blender: builds the objects and materials, sets up the scene, renders. Runs inside Blender (Scripting tab) or with the bpy module."""
import math, os, sys
import bpy, numpy as np
from mathutils import Vector

HERE = globals().get('HERE') or os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path: sys.path.insert(0, HERE)
import importlib, shape; importlib.reload(shape)
MOVES = ('elevon', 'canard_', 'rudder', 'gear_')
COL = dict(skin=(.13, .14, .155), fin=(.12, .13, .145), duct=(.045, .048, .052), frame=(.085, .092, .10), dark=(.012, .013, .014), screen=(.01, .03, .02), cloth=(.055, .062, .035), vest=(.075, .078, .045), helmet=(.30, .31, .32), visor=(.01, .01, .012), yellow=(.55, .33, .02), white=(.62, .63, .63), blue=(.03, .10, .28), tank=(.30, .315, .325), metal=(.55, .54, .52), chrome=(.75, .75, .75), burnt=(.27, .225, .185), tyre=(.018, .018, .019), hub=(.55, .56, .56), panel=(.32, .335, .345), lamp=(1, 1, .9), red=(.7, .02, .01), green=(.01, .5, .08), glass=(1, 1, 1))
METAL = dict(metal=(.95, .32), chrome=(1, .12), burnt=(.9, .42), hub=(.2, .4), visor=(.0, .05), helmet=(0, .35), tyre=(0, .85), screen=(0, .1))


def materials(tex):
    M = {}
    for k, c in COL.items():
        m = bpy.data.materials.get('dev_' + k) or bpy.data.materials.new('dev_' + k); M[k] = m; m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.clear(); out = N.new('ShaderNodeOutputMaterial'); m.diffuse_color = (*c, 1)
        if k == 'glass':
            a, b, x, f = N.new('ShaderNodeBsdfTransparent'), N.new('ShaderNodeBsdfGlossy'), N.new('ShaderNodeMixShader'), N.new('ShaderNodeFresnel'); a.inputs[0].default_value = (.93, .95, .93, 1); b.inputs['Roughness'].default_value = .01; f.inputs[0].default_value = 1.45
            L.new(f.outputs[0], x.inputs[0]); L.new(a.outputs[0], x.inputs[1]); L.new(b.outputs[0], x.inputs[2]); L.new(x.outputs[0], out.inputs[0]); continue
        p = N.new('ShaderNodeBsdfPrincipled'); L.new(p.outputs[0], out.inputs[0]); p.inputs['Base Color'].default_value = (*c, 1); mt, ro = METAL.get(k, (0, .55)); p.inputs['Metallic'].default_value = mt; p.inputs['Roughness'].default_value = ro
        if k == 'lamp': p.inputs['Emission Color'].default_value = (1, 1, .9, 1); p.inputs['Emission Strength'].default_value = 1.0
        if k in ('skin', 'fin') and tex:
            for f, sock, cs in (('color', 'Base Color', 'sRGB'), ('rough', 'Roughness', 'Non-Color'), ('height', None, 'Non-Color')):
                t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.join(tex, f'dev_plane_{f}.jpg'), check_existing=True); t.image.colorspace_settings.name = cs; t.interpolation = 'Cubic'
                if sock: L.new(t.outputs[0], p.inputs[sock])
                else: b = N.new('ShaderNodeBump'); b.inputs['Distance'].default_value = .006; b.inputs['Strength'].default_value = .55; L.new(t.outputs[0], b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal'])
        elif k in ('tank', 'white', 'burnt', 'tyre', 'panel', 'metal'):  # a little dirt
            n, r = N.new('ShaderNodeTexNoise'), N.new('ShaderNodeValToRGB'); g = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (6, 1.2, 6); n.inputs['Scale'].default_value = 2.2; n.inputs['Detail'].default_value = 8; L.new(g.outputs['Object'], mp.inputs[0]); L.new(mp.outputs[0], n.inputs['Vector']); L.new(n.outputs[0], r.inputs[0]); d = .55 if k == 'burnt' else .82
            r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = .3, .7; r.color_ramp.elements[0].color = (*[q * d for q in c], 1); r.color_ramp.elements[1].color = (*[min(1, q * 1.12) for q in c], 1); L.new(r.outputs[0], p.inputs['Base Color'])
    return M


def model(detail=2.5, tex=None):
    old = bpy.data.collections.get('dev_plane')
    if old: [bpy.data.objects.remove(o, do_unlink=True) for o in list(old.objects)]; bpy.data.collections.remove(old)
    C = bpy.data.collections.new('dev_plane'); bpy.context.scene.collection.children.link(C); M = materials(tex); root = bpy.data.objects.new('dev_plane', None); C.objects.link(root); root.empty_display_size = 2
    by = {}
    for p in shape.build(detail): by.setdefault(p['name'] if p['name'].startswith(MOVES) else ('glazing' if p['mat'] == 'glass' else 'airframe'), []).append(p)
    for name, ps in by.items():
        V, F, mi, sm, uvs, mats, off = [], [], [], [], [], [], 0; pv = np.array(ps[0].get('pivot') if ps[0].get('pivot') is not None else [0, 0, 0], float)
        for p in ps:
            if p['mat'] not in mats: mats.append(p['mat'])
            v = p['v']; V.append(v - pv)
            for f in p['f']:
                q = v[f]; n = np.zeros(3)
                for i in range(len(f)): n += np.cross(q[i], q[(i + 1) % len(f)])
                n /= np.linalg.norm(n) or 1; F.append([i + off for i in f]); mi.append(mats.index(p['mat'])); uvs += [shape.uv(p, n, c) for c in q]
            off += len(v)
        V = np.vstack(V); me = bpy.data.meshes.new(name); me.from_pydata([(x, -z, y) for x, y, z in V], [], F); me.materials.clear(); [me.materials.append(M[m]) for m in mats]
        me.polygons.foreach_set('material_index', mi); u = me.uv_layers.new(name='paint'); u.data.foreach_set('uv', np.array([(a / shape.SIZE, 1 - b / shape.SIZE) for a, b in uvs]).ravel()); me.update()
        import bmesh; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.dissolve_degenerate(bm, dist=1e-6, edges=bm.edges); bm.to_mesh(me); bm.free()
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(33))
        o = bpy.data.objects.new(name, me); o.location = (pv[0], -pv[2], pv[1]); C.objects.link(o); o.parent = root
    return C


def camera(loc, look, lens=50):
    S = bpy.context.scene; c = S.camera
    if not c: c = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera')); S.collection.objects.link(c); S.camera = c
    c.location = loc; c.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); c.data.lens = lens; c.data.clip_end = 1000000; return c
