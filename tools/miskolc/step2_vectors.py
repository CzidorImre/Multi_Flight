# Step 2: buildings, roads, rails, water names, pylons, towers, places -> compact binary files.
from common import *; import zlib, struct, math, collections
from numba import njit
from scipy.ndimage import map_coordinates
S = np.load(raw('step1.npz')); h, built = S['h'], S['built']; rgb = cv2.cvtColor(cv2.imread(raw('macro.png')), cv2.COLOR_BGR2RGB); dsm = np.load(raw('dsm.npy')) if os.path.exists(raw('dsm.npy')) else None
rng = np.random.default_rng(3534); T = 1280.0; NT = 32
def gh(x, z): return map_coordinates(h, [np.atleast_1d((np.asarray(z) + H) / C - .5), np.atleast_1d((np.asarray(x) + H) / C - .5)], order=1, mode='nearest')
def area2(g): x, y = g[:, 0], g[:, 1]; return (np.dot(x[:-1], y[1:]) - np.dot(x[1:], y[:-1])) / 2
@njit(cache=True)
def biggest(m):   # largest all-ones rectangle in a grid
    R, Q = m.shape; hs = np.zeros(Q + 1, np.int32); best = (0, 0, 0, 0, 0); st = np.zeros(Q + 2, np.int32)
    for r in range(R):
        for q in range(Q): hs[q] = hs[q] + 1 if m[r, q] else 0
        n = 0
        for q in range(Q + 1):
            cur = hs[q] if q < Q else 0
            while n and hs[st[n - 1]] >= cur and (q == Q or hs[st[n - 1]] > cur or True):
                t = hs[st[n - 1]]; n -= 1; l = st[n - 1] + 1 if n else 0; a = t * (q - l)
                if a > best[0]: best = (a, r - t + 1, r + 1, l, q)
                if n == 0: break
            st[n] = q; n += 1
    return best
num = lambda s, d=None: (lambda v: v if v is not None else d)(next((float(q) for q in [str(s).replace(',', '.').replace('m', '').split(';')[0].strip()] if q.replace('.', '', 1).isdigit()), None))
# ------------------------------------------------------------------ buildings
B = osm('buildings'); hall = draw([e for e in osm('areas') if tag(e, 'landuse') in ('industrial', 'commercial', 'retail', 'railway')], 4096); lots = draw([e for e in osm('areas') if tag(e, 'landuse') == 'allotments'], 4096); farmy = draw([e for e in osm('areas') if tag(e, 'landuse') == 'farmyard'], 4096)
at = lambda img, x, z: img[min(4095, max(0, int((z + H) / 10))), min(4095, max(0, int((x + H) / 10)))]
KIND = dict(house=0, detached=0, semidetached_house=0, bungalow=0, terrace=0, cabin=0, farm=0, garage=5, garages=5, shed=5, outbuilding=5, service=5, roof=5, shelter=5, apartments=1, dormitory=1, residential=1, hotel=2, industrial=3, warehouse=3, barn=3, stable=3, greenhouse=3, manufacture=3, hangar=3, construction=3, storage_tank=3, silo=3, transportation=3, retail=4, commercial=4, office=4, supermarket=4, school=2, kindergarten=2, public=2, hospital=4, university=2, civic=2, government=2, train_station=2, church=6, chapel=6, cathedral=6)
parts, polys, churches, blocks = [], [], [], []; stat = collections.Counter(); skip = set()
for e in B:
    if 'building:part' in e.get('tags', {}) and 'building' not in e['tags']: continue
    o, inn = rings(e)
    for g in o:
        c = g.mean(0)
        if (np.abs(c) > H - 60).any(): continue
        a = area2(g); A = abs(a); g = g[::-1] if a < 0 else g; g = g[:-1] if np.hypot(*(g[0] - g[-1])) < .05 else g
        if A < 9 or len(g) < 3: continue
        t = tag(e, 'building', 'yes'); k = KIND.get(t); ind = at(hall, *c) > 0; col = rgb[tuple(np.clip(((c[::-1] + H) / 10).astype(int), 0, 4095))].astype(float)
        if A > 700:   # average the photo over big roofs
            i0, j0 = np.clip(((g.min(0) + H) / 10).astype(int), 0, 4094); i1, j1 = np.clip(((g.max(0) + H) / 10).astype(int) + 1, 1, 4095); q = rgb[j0:j1, i0:i1].reshape(-1, 3).astype(float); mk = np.zeros((j1 - j0, i1 - i0), np.uint8); cv2.fillPoly(mk, [(((g + H) / 10 - [i0, j0])).astype(np.int32)], 1); mk = mk.reshape(-1) > 0; col = np.median(q[mk], 0) if mk.sum() > 3 else col
        red = (col[0] + 8) / (col[1] + 8)
        if k is None: k = 3 if (ind or at(farmy, *c)) and A > 170 else 5 if A < 34 else 0 if A < 330 else 2 if red > 1.10 else 3 if ind else 4
        lv = num(tag(e, 'building:levels')); ht = num(tag(e, 'height')); 
        if t == 'ruins': continue
        if k == 6: churches.append((g, A, tag(e, 'name', ''), t, tag(e, 'denomination', ''))); continue
        if lv is None:
            if k == 1: lv = 4 if A > 180 else 2
            elif k == 0: lv = 1 if A < 190 else 2 if rng.random() < .35 else 1
            elif k == 2: lv = 2 if A < 900 else 3
            elif k == 4: lv = 1 if A > 900 else 2
            else: lv = 1
            if dsm is not None and A > 900:
                q = float(dsm[min(N - 1, int((c[1] + H) / C)), min(N - 1, int((c[0] + H) / C))] - gh(*c)[0]); lv = max(lv, min(6, round(q / 3.3))) if k != 3 else lv
        lv = min(lv, 21); fl = {0: 2.75, 1: 2.85, 2: 3.7, 3: 6.2, 4: 4.0, 5: 2.4}[k]; eave = ht if ht and ht < 90 else lv * fl + {0: .55, 1: 1.2, 2: .8, 3: .6 + min(5, A / 1500), 4: .8, 5: 0}[k]
        if k == 0: eave += rng.uniform(-.2, .5)
        rs = tag(e, 'roof:shape'); pitched = rs in ('gabled', 'hipped', 'half-hipped', 'pyramidal', 'side_hipped') if rs else (k == 0 or (k in (1, 2) and red > 1.10 and lv <= 5) or (k == 5 and A > 26 and rng.random() < .55) or (k == 3 and A < 2600))
        (cx, cy), (w, d), an = cv2.minAreaRect(g.astype(np.float32)); fill = A / max(w * d, .1); an = math.radians(an)
        if w < d: w, d, an = d, w, an + math.pi / 2
        roofc = np.clip(col * (1.0 if A > 260 else 1.0), 0, 255); stat[(k, 'pitched' if pitched else 'flat')] += 1; seed = int(rng.integers(256))
        def put(cx, cy, w, d, an, eave):   # one rectangular piece
            if w < d: w, d, an = d, w, an + math.pi / 2
            if pitched:
                sl = {0: .72, 1: .55, 2: .68, 3: .16, 4: .3, 5: .35}[k]; rh = min(d / 2 * sl, 6.5 if k != 3 else 3.0); hip = 0 if rs == 'gabled' or k in (3, 5) else 2 if rs in ('hipped', 'pyramidal') or (k == 0 and w / d < 1.22 and (seed & 3)) or (k in (1, 2) and seed & 1) else 1 if rs == 'half-hipped' else 0
            else: rh, hip = 0, 3
            parts.append((cx, cy, w, d, an % math.pi, eave, rh, hip, k, roofc, seed))
        if fill > .84 and w < 63: put(cx, cy, w, d, an, eave); stat['one piece'] += 1; continue
        if pitched and A < 6000:
            r = .5 if A < 900 else 1.0; ca, sa = math.cos(-an), math.sin(-an); q = (g - [cx, cy]) @ np.array([[ca, sa], [-sa, ca]]); lo = q.min(0) - r; sz = np.ceil((q.max(0) + r - lo) / r).astype(int); m = np.zeros((sz[1], sz[0]), np.uint8); cv2.fillPoly(m, [np.round((q - lo) / r * 16 - 8).astype(np.int32)], 1, cv2.LINE_8, 4)
            for iv in inn: cv2.fillPoly(m, [np.round(((iv - [cx, cy]) @ np.array([[ca, sa], [-sa, ca]]) - lo) / r * 16 - 8).astype(np.int32)], 0, cv2.LINE_8, 4)
            left = m.copy(); tot = m.sum(); got = 0
            for n_ in range(5):
                b = biggest(left)
                if b[0] < max(12 / r / r, tot * .07) or min(b[2] - b[1], b[4] - b[3]) * r < 2.6: break
                # let the piece grow back into parts already covered, so that the roofs run into each other
                r0, r1, c0, c1 = b[1:]; W_, D_ = (c1 - c0) * r, (r1 - r0) * r; u, v = lo[0] + (c0 + c1) / 2 * r, lo[1] + (r0 + r1) / 2 * r; ca2, sa2 = math.cos(an), math.sin(an); put(cx + u * ca2 - v * sa2, cy + u * sa2 + v * ca2, min(W_, 51), min(D_, 51), an, eave); left[r0:r1, c0:c1] = 0; got += b[0]
                if got > .9 * tot: break
            if got: stat['split'] += 1; continue
        # flat or odd: keep the real outline
        g2 = cv2.approxPolyDP(g.astype(np.float32).reshape(-1, 1, 2), .35 if A < 3000 else .7, True).reshape(-1, 2)
        if len(g2) < 3 or len(g2) > 250: g2 = g
        polys.append((g2, eave, k, roofc, seed)); stat['outline'] += 1
print(stat); print('pieces', len(parts), 'outlines', len(polys), 'corner total', sum(len(p[0]) for p in polys), 'churches', len(churches))
import pickle; pickle.dump(dict(parts=parts, polys=polys, churches=churches), open(raw('step2a.pkl'), 'wb'))
