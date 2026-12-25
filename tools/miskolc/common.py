# Shared by the Miskolc map steps: projection, raw data access, polygon drawing.
# World: UTM zone 34N shifted so that x grows east, z grows south, 0/0 is about 3 km west of downtown Miskolc.
import os, json, numpy as np, cv2
from pyproj import Transformer
RAW = os.environ.get('MISKOLC_RAW', '/home/claude/miskolc'); OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/miskolc'); os.makedirs(OUT, exist_ok=True)
E0, N0, C, N = 480500.0, 5326600.0, 20.0, 2048; H = C * N / 2
_t = Transformer.from_crs(4326, 32634, always_xy=True); _r = Transformer.from_crs(32634, 4326, always_xy=True)
def xz(lon, lat): e, n = _t.transform(lon, lat); return np.asarray(e) - E0, N0 - np.asarray(n)
def ll(x, z): return _r.transform(np.asarray(x) + E0, N0 - np.asarray(z))
def raw(f): return os.path.join(RAW, f)
_c = {}
def osm(name):
    if name not in _c:
        E = json.load(open(raw(name + '.json')))['elements']
        # project everything at once, one call per file
        G = []
        for e in E:
            if 'geometry' in e: G.append(e['geometry'])
            for m in e.get('members', []):
                if 'geometry' in m: G.append(m['geometry'])
        lon = np.array([p['lon'] if p else np.nan for g in G for p in g]); lat = np.array([p['lat'] if p else np.nan for g in G for p in g])
        if len(lon):
            x, z = xz(lon, lat); P = np.stack([x, z], 1); i = 0
            for g in G: n = len(g); q = P[i:i + n]; i += n; g[:] = [q[np.isfinite(q[:, 0])]]
        for e in E:
            if 'geometry' in e: e['g'] = e.pop('geometry')[0]
            for m in e.get('members', []):
                if 'geometry' in m: m['g'] = m.pop('geometry')[0]
            if 'lat' in e: a, b = xz(e['lon'], e['lat']); e['p'] = (float(a), float(b))
            elif 'center' in e: a, b = xz(e['center']['lon'], e['center']['lat']); e['p'] = (float(a), float(b))
        _c[name] = E
    return _c[name]
def rings(e):   # outer and inner rings of a way or multipolygon
    if e['type'] == 'way': return ([e['g']] if len(e.get('g', [])) > 3 else []), []
    out = {'outer': [], 'inner': []}
    for role in out:
        S = [m['g'] for m in e.get('members', []) if m.get('role', 'outer') in (role, '' if role == 'outer' else role) and len(m.get('g', [])) > 1]
        while S:
            a = S.pop(0); go = True
            while go and np.hypot(*(a[0] - a[-1])) > .5:
                go = False
                for i, b in enumerate(S):
                    for q in (b, b[::-1]):
                        if np.hypot(*(a[-1] - q[0])) < .5: a = np.vstack([a, q[1:]]); S.pop(i); go = True; break
                    if go: break
            if len(a) > 3: out[role].append(a)
    return out['outer'], out['inner']
def draw(els, size, val=255, img=None, grow=0):   # fill polygons into a size x size picture of the whole map
    k = size / (2 * H); img = np.zeros((size, size), np.uint8) if img is None else img; P = lambda g: np.round(((g + H) * k - .5) * 16).astype(np.int32)
    for e in els:
        o, i = rings(e)
        if not o: continue
        if i:
            b = np.vstack(o); lo = np.maximum(((b.min(0) + H) * k).astype(int) - 2, 0); hi = np.minimum(((b.max(0) + H) * k).astype(int) + 3, size)
            if (hi <= lo).any(): continue
            m = np.zeros((hi[1] - lo[1], hi[0] - lo[0]), np.uint8); S = (lo * 16)
            for g in o: cv2.fillPoly(m, [P(g) - S], 255, cv2.LINE_8, 4)
            for g in i: cv2.fillPoly(m, [P(g) - S], 0, cv2.LINE_8, 4)
            v = img[lo[1]:hi[1], lo[0]:hi[0]]; v[m > 0] = val
        else: cv2.fillPoly(img, [P(g) for g in o], val, cv2.LINE_8, 4)
    return img
def lines(els, size, width, val=255, img=None):
    k = size / (2 * H); img = np.zeros((size, size), np.uint8) if img is None else img
    for e in els:
        if len(e.get('g', [])) > 1: cv2.polylines(img, [np.round(((e['g'] + H) * k - .5) * 16).astype(np.int32)], False, val, max(1, int(round(width(e) * k if callable(width) else width * k))), cv2.LINE_8, 4)
    return img
tag = lambda e, k, d=None: e.get('tags', {}).get(k, d)
