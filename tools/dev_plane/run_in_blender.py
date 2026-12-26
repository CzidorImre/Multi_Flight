"""dev_plane: does everything in one go inside Blender. Expects the other files of this folder and the three pictures next to it.

    build()            the model, the airfield, camera and light
    evening()          the same plane in the air with the afterburner lit
"""
import os, sys, importlib
import bpy
HERE = globals().get('HERE') or os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE) if HERE not in sys.path else None
import blender, scene, fire
for m in (blender, scene, fire): importlib.reload(m)


def gpu():
    """the graphics card, if there is one"""
    P = bpy.context.preferences.addons['cycles'].preferences
    for k in ('OPTIX', 'CUDA', 'HIP', 'METAL', 'ONEAPI'):
        try: P.compute_device_type = k; P.refresh_devices()
        except Exception: continue
        d = [q for q in P.devices if q.type == k]
        if d:
            for q in P.devices: q.use = q.type == k
            bpy.context.scene.cycles.device = 'GPU'; return k, [q.name for q in d]
    return 'CPU', []


def build(detail=2.5):
    blender.model(detail, HERE); scene.airfield(); scene.sky(13, 270); scene.shot('apron', (2560, 1440), 256)


def evening():
    fire.ignite(3.6); fire.flight(); scene.sky(1.6, 205, .17, 1.1); scene.shot('chase', (1920, 1080), 128); S = bpy.context.scene; S.cycles.volume_bounces = 0; S.frame_start, S.frame_end, S.render.fps = 1, 96, 24; S.render.use_motion_blur = False
