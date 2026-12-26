"""dev_plane: packs the model for the game. python3 export.py paint_folder assets_folder   (needs the bpy module for the shading)

Two versions in one file: the player's own plane, and a lighter one for the others in the sky. The layout is read by src/model.js:
u32 length of the JSON, the JSON, then the arrays it points at, every one aligned to 4 bytes.
"""
import json, os, sys, struct
import numpy as np
import bpy  # brings mathutils with it
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image
import shape
from blender import COL
TEX, OUT = sys.argv[1], sys.argv[2]; MOVES = ('elevon', 'canard_', 'rudder', 'gear_')
SKIP = ('hose', 'handle', 'display', 'hud', 'mirror', 'visor', 'mask', 'arm', 'flameholder', 'probe', 'vane', 'light', 'panel', 'diverter', 'scoopmouth', 'bullet_glass', 'gunbarrel')
srgb = lambda c: tuple(int(round(255 * (12.92 * v if v < .0031308 else 1.055 * v ** (1 / 2.4) - .055))) for v in c)
rnd = np.random.default_rng(1); dirs = rnd.normal(size=(40, 3)); dirs /= np.linalg.norm(dirs, axis=1)[:, None]


def corners(p):
    """triangles with a normal per corner: smooth, except over edges sharper than the part allows"""
    v = p['v']; tri = np.array([[q[0], q[i], q[i + 1]] for q in p['f'] for i in range(1, len(q) - 1)]); a, b, c = v[tri[:, 0]], v[tri[:, 1]], v[tri[:, 2]]; n = np.cross(b - a, c - a); area = np.linalg.norm(n, axis=1); ok = area > 1e-9; tri, n, area = tri[ok], n[ok], area[ok]; un = n / area[:, None]
    key = np.unique(np.round(v * 2000).astype(int), axis=0, return_inverse=True)[1].ravel(); near = {}
    for t, q in enumerate(tri): [near.setdefault(key[k], []).append(t) for k in q]
    cs = np.cos(np.radians(min(p['sharp'], 80))); N = np.zeros((len(tri), 3, 3))
    for t, q in enumerate(tri):
        for k in range(3): l = near[key[q[k]]]; m = un[l] @ un[t] > cs; s = n[l][m].sum(0); N[t, k] = s / (np.linalg.norm(s) or 1)
    return v[tri], N, un


def pack(detail, lite):
    P = [p for p in shape.build(detail) if not (lite and p['name'].startswith(SKIP))]; bv, bf, off = [], [], 0
    for p in P:
        if p['mat'] != 'glass': bv.append(p['v']); bf += [[i + off for i in q] for q in p['f']]; off += len(p['v'])
    tree = BVHTree.FromPolygons([Vector(v) for v in np.vstack(bv)], bf); groups = {}
    for p in P:
        mv = p['name'].startswith(MOVES if not lite else 'gear_'); base = p['name'] if mv else 'body'; m = p['mat']; kind = 'skin' if m in ('skin', 'fin') else 'glass' if m == 'glass' else 'hot' if m == 'burnt' else 'plain'
        g = groups.setdefault((base, kind), dict(pivot=p.get('pivot') if mv else None, axis=p.get('axis') if mv else None, V=[], N=[], U=[], C=[], M=[])); pv = np.array(p.get('pivot') if mv else [0, 0, 0], float)
        X, N, un = corners(p); inside = p['name'] in ('duct', 'petals_in', 'turbine')
        for t in range(len(X)):
            for k in range(3):
                x, n = X[t, k], N[t, k]; ao = 1.
                if kind != 'glass':
                    d = dirs * np.sign(dirs @ n)[:, None]; w = d @ n; o = Vector(x + n * .012 + un[t] * .004); hit = sum(wi for di, wi in zip(d, w) if tree.ray_cast(o, Vector(di), 1.6)[0] is not None); ao = 1 - .85 * hit / w.sum()
                    if inside: ao = min(ao, .5)
                u = shape.uv(p, un[t], x); c = (255,) * 3 if kind in ('skin', 'glass') else srgb(COL[m]); f = np.interp(ao, [0, 1], [.42, 1]); g['V'].append(x - pv); g['N'].append(n); g['U'].append((u[0] / shape.SIZE, u[1] / shape.SIZE)); g['C'].append([*(int(q * f) for q in c), 255]); g['M'].append(petal(p['name'], x))
    return groups


def petal(name, x):
    """how much this point moves outwards when the nozzle opens, 0 at the hinge and 1 at the end"""
    return float(np.clip((x[2] - shape.Z(86)) / (shape.Z(22) - shape.Z(86)), 0, 1)) if name in ('petals', 'petals_in') else 0.


def main():
    head, blobs, pos = {}, [], 0
    def put(a):
        nonlocal pos
        b = a.tobytes(); b += b'\0' * (-len(b) % 4); blobs.append(b); at = pos; pos += len(b); return at
    for name, d, lite in (('own', .85, False), ('far', .4, True)):
        L = head[name] = []; tris = 0
        for (base, kind), g in pack(d, lite).items():
            rows = np.concatenate([np.round(np.array(g['V']) * 1000), np.round(np.array(g['N']) * 127), np.round(np.array(g['U']) * 65535), np.array(g['C']), np.round(np.array(g['M'])[:, None] * 255)], 1).astype(np.int64); q, ix = np.unique(rows, axis=0, return_inverse=True); ix = ix.ravel(); n = len(q); tris += len(ix) // 3
            e = dict(part=base, kind=kind, n=n, i=len(ix), p=put(np.c_[q[:, :3], np.zeros(n)].astype('<i2')), nr=put(np.c_[q[:, 3:6], np.zeros(n)].astype('i1')), c=put(q[:, 8:12].astype('u1')), ix=put(ix.astype('<u2' if n < 65536 else '<u4')), wide=int(n >= 65536))
            if kind == 'skin': e['uv'] = put(q[:, 6:8].astype('<u2'))
            if kind == 'hot': e['m'] = put(q[:, 12].astype('u1'))
            if g['pivot'] is not None: e['pivot'] = [round(float(v), 4) for v in g['pivot']]; e['axis'] = [round(float(v), 4) for v in g['axis']]
            L.append(e)
        print(name, len(L), 'pieces', tris, 'triangles', sum(e['n'] for e in L), 'corners')
    j = json.dumps(head, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(os.path.join(OUT, 'dev_plane.bin'), 'wb') as f: f.write(struct.pack('<I', len(j)) + j + b''.join(blobs))
    im = Image.open(os.path.join(TEX, 'dev_plane_color.jpg')).convert('RGB'); im.resize((2048, 2048), Image.LANCZOS).save(os.path.join(OUT, 'dev_plane_paint.webp'), quality=92, method=6)
    for f in ('dev_plane.bin', 'dev_plane_paint.webp'): print(f, os.path.getsize(os.path.join(OUT, f)) // 1024, 'KB')


main()
