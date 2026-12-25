# Step 3: airfields, final heights, and everything packed for the game.
from common import *; import zlib, struct, math, pickle, collections
from scipy.ndimage import map_coordinates, gaussian_filter
S = np.load(raw('step1.npz')); h, sd, forest, farm = S['h'].copy(), S['sd'], S['forest'], S['farm']; K = pickle.load(open(raw('step2a.pkl'), 'rb')); LN, AR, PT, BD = osm('lines'), osm('areas'), osm('points'), osm('buildings')
defl = lambda b: (lambda o: o.compress(b) + o.flush())(zlib.compressobj(9, zlib.DEFLATED, -15, 9)); T, NT = 1280.0, 32
gh = lambda x, z, a=None: map_coordinates(h if a is None else a, [(np.asarray(z) + H) / C - .5, (np.asarray(x) + H) / C - .5], order=1, mode='nearest')
hp = lambda x, z: float(h[min(N - 1, max(0, int((z + H) / C))), min(N - 1, max(0, int((x + H) / C)))])
named = lambda n, *fs: next((e.get('p') or tuple(rings(e)[0][0].mean(0)) for f in fs for e in osm(f) if tag(e, 'name') == n), None)
# ------------------------------------------------------------------ airfields. Only LHMC is real; the others are strips laid on fields that are flat enough
road = lines([e for e in LN if tag(e, 'highway') in ('motorway', 'motorway_link', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service') or tag(e, 'railway') in ('rail', 'narrow_gauge') or tag(e, 'waterway') in ('river', 'stream', 'canal') or tag(e, 'power')], 2048, 14); block = (draw(BD, 2048) > 0) | (road > 0) | (cv2.resize(sd, (2048, 2048)) < 25); wood = cv2.resize(forest.astype(np.uint8), (2048, 2048), interpolation=cv2.INTER_AREA) > 0; bad = cv2.dilate(block.astype(np.uint8), np.ones((3, 3))) + 0
def strip(cx, cz, R, L, Wd, wood_ok=0.0, app=1200):
    best = None
    for a in range(0, 180, 10):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); U, V = np.meshgrid(np.arange(-L / 2 - 50, L / 2 + 51, 20), np.arange(-Wd / 2 - 22, Wd / 2 + 23, 14)); qx, qz = U * c - V * s, U * s + V * c
        for x in np.arange(cx - R, cx + R + 1, 80):
            for z in np.arange(cz - R, cz + R + 1, 80):
                i, j = ((x + qx + H) / 20).astype(int), ((z + qz + H) / 20).astype(int)
                if i.min() < 2 or j.min() < 2 or i.max() > 2045 or j.max() > 2045 or bad[j, i].any() or wood[j, i].mean() > wood_ok: continue
                v = h[j, i]; r = v.max() - v.min(); ap = max(hp(x + sg * d * c, z + sg * d * s) - float(v.mean()) - d * .045 for sg in (-1, 1) for d in (L / 2 + 250, L / 2 + 600, L / 2 + app)); sc = r + max(0, ap) * .8 + np.hypot(x - cx, z - cz) / 900
                if best is None or sc < best[0]: best = (sc, x, z, a, r, float(v.mean()), ap)
    return best
r = next(e for e in LN if tag(e, 'aeroway') == 'runway')['g']; c = r.mean(0); AP = [dict(code='MCQ', name='Miskolc Airport', x=float(c[0]), z=float(c[1]), hdg=round(math.degrees(math.atan2(r[1][1] - r[0][1], r[1][0] - r[0][0])) % 180, 1), len=800, wid=30, surf='grass', real=True)]
AP[0]['elev'] = float(np.mean(gh(*r.T)))
for code, name, near, R, L, Wd, surf, w_ in [('HRN', 'Hernád Field', (14600, -4200), 2400, 1800, 34, 'asphalt', 0), ('EMD', 'Emőd South', (9000, 17600), 2200, 1200, 26, 'asphalt', 0), ('KZB', 'Kazincbarcika Meadow', (-4600, -17600), 2600, 760, 26, 'grass', 0), ('SZK', 'Szikszó Strip', (12200, -10500), 2200, 860, 24, 'grass', 0), ('NGM', 'Nagymező Plateau', named('Nagymező', 'points') or (-19000, 2000), 1500, 520, 24, 'grass', .10), ('HRS', 'Harsány Hills', (-1500, 13200), 2600, 640, 22, 'gravel', 0)]:
    b = strip(*near, R, L, Wd, w_)
    if b is None: print('no room for', name); continue
    AP.append(dict(code=code, name=name, x=float(b[1]), z=float(b[2]), hdg=float(b[3]), len=L, wid=Wd, surf=surf, elev=b[5])); print(name, [round(float(q), 1) for q in b])
X, Z = np.meshgrid((np.arange(N) + .5) * C - H, (np.arange(N) + .5) * C - H)
for a in AP:
    c, s = math.cos(math.radians(a['hdg'])), math.sin(math.radians(a['hdg'])); dx, dz = X - a['x'], Z - a['z']; u, v = np.abs(dx * c + dz * s) - (a['len'] / 2 + 70), np.abs(-dx * s + dz * c) - (a['wid'] / 2 + 34); d = np.hypot(np.maximum(u, 0), np.maximum(v, 0)); w = np.clip(1 - d / 170, 0, 1); w = w * w * (3 - 2 * w); a['elev'] = round(a['elev'], 2); h = h * (1 - w) + a['elev'] * w; a['x'], a['z'] = round(a['x'], 1), round(a['z'], 1)
# ------------------------------------------------------------------ heights: predicted from the neighbours, then deflated
QH = np.sign(h) * np.where(np.abs(h) < 100, np.abs(h) * 10, 1000 + (np.sqrt(np.maximum(np.abs(h), 100) / 100) - 1) * 3000); q = np.round(QH).astype(np.int32); p = np.zeros_like(q); p[1:, 1:] = q[1:, :-1] + q[:-1, 1:] - q[:-1, :-1]; p[0, 1:] = q[0, :-1]; p[1:, 0] = q[:-1, 0]; r = q - p; zz = np.where(r < 0, -2 * r - 1, 2 * r).astype(np.uint32).ravel(); lo = np.where(zz < 255, zz, 255).astype(np.uint8); esc = zz[zz >= 255].astype('<u4')
sdb = np.clip(np.round(127.5 + 127.5 * np.clip(sd / 64, -1, 1)), 0, 255).astype(np.uint8); blob = struct.pack('<II', len(lo), len(esc)) + lo.tobytes() + esc.tobytes() + bytes(N * N // 8) + sdb.tobytes(); open(OUT + '/height.bin', 'wb').write(defl(blob))
# ------------------------------------------------------------------ buildings
SKIP = [named('Lillafüred Palotaszálló', 'buildings') + (52,), named('Avasi kilátó', 'buildings') + (16,), named('Diósgyőri Vár', 'points') + (62,), named('DVTK Stadion', 'areas') + (105,), named('Avasi harangtorony', 'buildings') + (9,), named('Deszkatemplom', 'buildings') + (16,)]
clear = lambda x, z: all(math.hypot(x - a, z - b) > r for a, b, r in SKIP) and all(abs((x - a['x']) * math.cos(math.radians(a['hdg'])) + (z - a['z']) * math.sin(math.radians(a['hdg']))) > a['len'] / 2 + 60 or abs(-(x - a['x']) * math.sin(math.radians(a['hdg'])) + (z - a['z']) * math.cos(math.radians(a['hdg']))) > a['wid'] / 2 + 20 for a in AP)
P = [p for p in K['parts'] if clear(p[0], p[1])]; tl = lambda x, z: int((z + H) // T) * NT + int((x + H) // T); mort = lambda x, z: (lambda a, b: sum(((a >> i & 1) << 2 * i) | ((b >> i & 1) << (2 * i + 1)) for i in range(5)))(int(((x + H) % T) / T * 32), int(((z + H) % T) / T * 32)); P.sort(key=lambda p: (tl(p[0], p[1]), mort(p[0], p[1])))
cnt = np.zeros(NT * NT, '<u4'); [cnt.__setitem__(tl(p[0], p[1]), cnt[tl(p[0], p[1])] + 1) for p in P]; A = lambda f, d: np.array([f(p) for p in P], d).tobytes(); u8 = lambda v: int(min(255, max(0, round(v)))); c565 = lambda c: (int(c[0]) >> 3) << 11 | (int(c[1]) >> 2) << 5 | int(c[2]) >> 3
B1 = struct.pack('<I', len(P)) + cnt.tobytes() + A(lambda p: int(((p[0] + H) % T) / T * 65535), '<u2') + A(lambda p: int(((p[1] + H) % T) / T * 65535), '<u2') + A(lambda p: u8(p[4] / math.pi * 256) & 255, 'u1') + A(lambda p: u8(p[2] * 4), 'u1') + A(lambda p: u8(p[3] * 4), 'u1') + A(lambda p: u8(p[5] * 4), 'u1') + A(lambda p: u8(p[6] * 20), 'u1') + A(lambda p: p[8] | p[7] << 4, 'u1') + A(lambda p: c565(p[9]), '<u2') + A(lambda p: p[10], 'u1')
G = sorted([p for p in K['polys'] if clear(*p[0].mean(0)) and np.ptp(p[0], 0).max() < 1600], key=lambda p: tl(*p[0][0])); B2 = struct.pack('<I', len(G)) + b''.join(struct.pack('<HBBBxHii', len(g), k, u8(ev * 4), sd_, c565(co), int(round(g[0][0] * 20)), int(round(g[0][1] * 20))) + np.round((g[1:] - g[0]) * 20).astype('<i2').tobytes() for g, ev, k, co, sd_ in G); open(OUT + '/buildings.bin', 'wb').write(defl(struct.pack('<I', len(B1)) + B1 + B2))
# churches: nave and tower from the outline
CH = []
for g, A_, name, t, den in K['churches']:
    if not clear(*g.mean(0)) or A_ < 24: continue
    (cx, cz), (w, d), an = cv2.minAreaRect(g.astype(np.float32)); an = math.radians(an)
    if w < d: w, d, an = d, w, an + math.pi / 2
    ax = np.array([math.cos(an), math.sin(an)]); u = (g - [cx, cz]) @ ax; v = (g - [cx, cz]) @ np.array([-ax[1], ax[0]]); wid = lambda sg: np.ptp(v[u * sg > w / 2 - 3]) if (u * sg > w / 2 - 3).sum() > 1 else d
    sg = 1 if wid(1) < wid(-1) else -1; ref = 'református' in name.lower() or 'evang' in name.lower() or den in ('reformed', 'lutheran', 'protestant', 'evangelical'); CH.append([round(float(cx), 1), round(float(cz), 1), round(an if sg > 0 else an + math.pi, 3), round(float(w), 1), round(float(d), 1), 2 if t == 'chapel' or A_ < 90 else 1 if ref else 0, name])
# ------------------------------------------------------------------ lines
W_ = lambda e, d: (lambda v: v if v and 1 < v < 30 else d)(next((float(q) for q in [str(tag(e, 'width', '')).replace('m', '').replace(',', '.').strip()] if q.replace('.', '', 1).isdigit()), None))
def kind(e):
    hw, rl, ww = tag(e, 'highway'), tag(e, 'railway'), tag(e, 'waterway'); tun = tag(e, 'tunnel') in ('yes', 'culvert', 'building_passage'); lanes = tag(e, 'lanes', ''); ln_ = int(lanes) if lanes.isdigit() else 0; one = tag(e, 'oneway') == 'yes'
    if tun: return None
    if hw in ('motorway', 'trunk'): return 0, 11.5
    if hw in ('primary', 'secondary') or hw in ('motorway_link', 'trunk_link', 'primary_link', 'secondary_link'): return 1, max(4.2 if one or 'link' in hw else 7.4, ln_ * 3.4)
    if hw in ('tertiary', 'tertiary_link', 'unclassified'): return 2, W_(e, max(6.0 if hw != 'unclassified' else 5.2, ln_ * 3.1))
    if hw in ('residential', 'living_street', 'road'): return 3, W_(e, 4.8)
    if hw == 'service': return 3, W_(e, 3.4)
    if hw == 'track': return 4, W_(e, 2.9)
    if hw in ('path', 'footway', 'steps', 'pedestrian', 'bridleway', 'cycleway'): return (6 if hw == 'cycleway' else 5), W_(e, 5.0 if hw == 'pedestrian' else 2.2 if hw == 'cycleway' else 1.5)
    if rl in ('rail', 'narrow_gauge', 'light_rail', 'tram'): return (8 if rl == 'tram' else 7), 3.0 if rl in ('narrow_gauge', 'tram') else 4.4
    if ww in ('stream', 'ditch', 'drain', 'river', 'canal'): return 9, W_(e, 2.6 if ww == 'stream' else 1.6)
    return None
L = []
for e in LN:
    k = kind(e)
    if not k or len(e['g']) < 2: continue
    if k[0] == 9 and tag(e, 'waterway') in ('river', 'canal'): continue
    g = e['g']; g = cv2.approxPolyDP(g.astype(np.float32).reshape(-1, 1, 2), {4: .8, 5: .6, 9: .9}.get(k[0], .22), False).reshape(-1, 2)
    paved = tag(e, 'surface') in ('asphalt', 'paved', 'concrete', 'paving_stones', 'sett', 'concrete:plates'); fl = (1 if paved else 0) | (2 if tag(e, 'oneway') == 'yes' or tag(e, 'highway') in ('motorway', 'motorway_link') else 0) | (4 if tag(e, 'bridge') else 0)
    for i in range(0, len(g) - 1, 240): L.append((k[0], u8(k[1] * 8), fl, g[i:i + 241]))
L.sort(key=lambda l: (l[0], tl(*np.clip(l[3][0], -H + 1, H - 1)))); hd = b''.join(struct.pack('<BBBxHxxii', k, w, f, len(g), int(round(g[0][0] * 8)), int(round(g[0][1] * 8))) for k, w, f, g in L); dl = [np.diff(np.round(g * 8).astype(np.int64), axis=0) for *_, g in L]; dl = np.vstack(dl); assert np.abs(dl).max() < 32767; dl = dl.astype('<i2'); lnb = struct.pack('<II', len(L), len(dl)) + hd + dl[:, 0].tobytes() + dl[:, 1].tobytes()
# ------------------------------------------------------------------ areas painted on the ground
SP = {'soccer': 1, 'tennis': 2, 'basketball': 3, 'handball': 3, 'multi': 3, 'beachvolleyball': 4, 'volleyball': 4, 'running': 2}; Q = []
for e in AR:
    lu, le, am = tag(e, 'landuse'), tag(e, 'leisure'), tag(e, 'amenity'); k = 0 if am == 'parking' and tag(e, 'parking') not in ('underground', 'multi-storey') else SP.get(tag(e, 'sport', '').split(';')[0], 1) if le == 'pitch' else 2 if le == 'track' else 5 if le == 'swimming_pool' else 6 if lu == 'vineyard' else 7 if lu == 'orchard' else 8 if lu == 'cemetery' else 9 if lu in ('industrial', 'commercial', 'retail', 'garages') else 10 if le in ('park', 'garden') or lu in ('grass', 'village_green', 'recreation_ground', 'flowerbed') else 11 if lu == 'allotments' else 12 if tag(e, 'area:highway') else None
    if k is None: continue
    for g in rings(e)[0]:
        g = g[:-1]; g = cv2.approxPolyDP(g.astype(np.float32).reshape(-1, 1, 2), .4 if len(g) < 60 else 1.5, True).reshape(-1, 2)
        if len(g) < 3 or np.abs(g).max() > H - 10 or np.ptp(g, 0).max() > 2600: continue
        (_, _), (w, d), an = cv2.minAreaRect(g); an = an if w >= d else an + 90; Q.append((k, int(round((an % 180) / 180 * 255)), g))
Q.sort(key=lambda q: -abs(np.ptp(q[2], 0).prod())); arb = struct.pack('<I', len(Q)) + b''.join(struct.pack('<BBHii', k, a, len(g), int(round(g[0][0] * 8)), int(round(g[0][1] * 8))) + np.round((g[1:] - g[0]) * 8).astype('<i2').tobytes() for k, a, g in Q)
# ------------------------------------------------------------------ trees standing alone, power lines
TR = np.array([e['p'] for e in PT if tag(e, 'natural') == 'tree']); trb = struct.pack('<I', len(TR)) + np.round(TR * 1.5).astype('<i2').tobytes(); PW = [e['g'] for e in LN if tag(e, 'power') == 'line']; PV = [str(tag(e, 'voltage', '')).split(';')[0] for e in LN if tag(e, 'power') == 'line']; pwb = struct.pack('<I', len(PW)) + b''.join(struct.pack('<HH', len(g), int(v) // 1000 if v.isdigit() else 0) + np.round(g * 1.5).astype('<i2').tobytes() for g, v in zip(PW, PV))
blob = b''.join(struct.pack('<I', len(b)) + b for b in (lnb, arb, trb, pwb)); open(OUT + '/lines.bin', 'wb').write(defl(blob))
# ------------------------------------------------------------------ names and things with a height
num = lambda s, d: (lambda v: v if v else d)(next((float(q) for q in [str(s or '').replace('m', '').replace(',', '.').split(';')[0].strip()] if q.replace('.', '', 1).isdigit()), None)); TW = []
for e in PT:
    m = tag(e, 'man_made'); 
    if not m or 'p' not in e or np.abs(e['p']).max() > H - 30: continue
    k = {'chimney': 0, 'water_tower': 1, 'cooling_tower': 2, 'mast': 3, 'communications_tower': 3, 'silo': 4, 'storage_tank': 5, 'tower': 6}.get(m); 
    if k is None or not clear(*e['p']): continue
    if k == 6: tt = tag(e, 'tower:type', ''); nm = tag(e, 'name', ''); k = 3 if 'comm' in tt or 'adó' in nm.lower() or 'antenna' in nm.lower() or 'radar' in nm.lower() else 7 if tt == 'observation' or 'kilátó' in nm.lower() or 'torony' in nm.lower() else 8 if tt in ('bell_tower', 'campanile') or 'harang' in nm.lower() else 9
    if k == 9: continue
    ar = rings(e)[0] if 'g' in e else None; R = math.sqrt(abs(np.prod(np.ptp(ar[0], 0)))) / 2 if ar else {0: 2.4, 1: 4.5, 2: 14, 3: 1, 4: 3.5, 5: 8, 7: 2.5, 8: 1.5}[k]; TW.append([k, round(e['p'][0], 1), round(e['p'][1], 1), num(tag(e, 'height'), {0: 45, 1: 34, 2: 40, 3: 42, 4: 16, 5: 11, 7: 18, 8: 7}[k]), round(float(min(R, 30)), 1), tag(e, 'name', '')])
PL = [[tag(e, 'name'), round(e['p'][0]), round(e['p'][1]), {'city': 5, 'town': 4, 'village': 3, 'suburb': 2, 'hamlet': 1, 'neighbourhood': 1, 'locality': 0}[tag(e, 'place')]] for e in PT if tag(e, 'place') in ('city', 'town', 'village', 'suburb', 'hamlet', 'neighbourhood') and tag(e, 'name') and 'p' in e and np.abs(e['p']).max() < H - 100]; PK = [[tag(e, 'name'), round(e['p'][0]), round(e['p'][1]), round(num(tag(e, 'ele'), 0))] for e in PT if tag(e, 'natural') == 'peak' and tag(e, 'name') and 'p' in e and np.abs(e['p']).max() < H - 100 and num(tag(e, 'ele'), 0) > 300]
walls = [[round(float(v), 1) for v in e['g'].ravel()] for e in LN if tag(e, 'barrier') == 'city_wall' and np.abs(e['g']).max() < H - 50]; fp = lambda n, f='buildings': [[round(float(v), 1) for v in g.ravel()] for e in osm(f) if tag(e, 'name') == n for g in rings(e)[0]]
castle = [[round(float(v), 1) for v in g.ravel()] for e in BD for g in rings(e)[0] if math.hypot(*(g.mean(0) - np.array(named('Diósgyőri Vár', 'points')))) < 62]; stadium = [[round(float(v), 1) for v in g.ravel()] for e in BD for g in rings(e)[0] if math.hypot(*(g.mean(0) - np.array(named('DVTK Stadion', 'areas')))) < 130]
pitch = [[round(float(v), 1) for v in g.ravel()] for e in AR if tag(e, 'leisure') == 'pitch' for g in rings(e)[0] if math.hypot(*(g.mean(0) - np.array(named('DVTK Stadion', 'areas')))) < 60]
turb = [[round(e['p'][0]), round(e['p'][1]), num(tag(e, 'height') or tag(e, 'height:hub'), 80)] for e in PT if tag(e, 'power') == 'generator' and tag(e, 'generator:source') == 'wind' and 'p' in e]
J = dict(airports=AP, places=PL, peaks=PK, towers=TW, churches=CH, walls=walls, castle=castle, stadium=stadium, pitch=pitch, palota=fp('Lillafüred Palotaszálló'), turbines=turb, spots={k: [round(float(v)) for v in named(n, *f)] for k, n, f in [('avas', 'Avasi TV-torony', ['points']), ('castle', 'Diósgyőri Vár', ['points']), ('palota', 'Lillafüred Palotaszálló', ['buildings']), ('lake', 'Hámori-tó', ['areas']), ('stadium', 'DVTK Stadion', ['areas']), ('uni', 'Miskolci Egyetem', ['areas']), ('station', 'Tiszai pályaudvar', ['buildings']), ('bells', 'Avasi harangtorony', ['buildings']), ('wood', 'Deszkatemplom', ['buildings']), ('radar', 'NATO radar', ['points']), ('bankut', 'Bánkút', ['points']), ('stars', 'Bükki Csillagda', ['buildings']), ('theatre', 'Miskolci Nemzeti Színház', ['buildings']), ('cave', 'Barlangfürdő', ['buildings']), ('quarry', 'Miskolctapolcai (ex. Holcim) Mészkőbánya', ['areas']), ('heat', 'Borsodi Hőerőmű', ['buildings'])]})
json.dump(J, open(OUT + '/world.json', 'w'), ensure_ascii=False, separators=(',', ':')); np.save(raw('final_h.npy'), h.astype(np.float32)); import glob
print('parts', len(P), 'outlines', len(G), 'lines', len(L), 'points', len(dl), 'areas', len(Q), 'trees', len(TR), 'power lines', len(PW), 'churches', len(CH), collections.Counter(t[0] for t in TW), 'places', len(PL), 'peaks', len(PK), 'castle', len(castle), 'stadium', len(stadium), 'pitch', len(pitch), 'walls', len(walls), 'turbines', len(turb)); print({os.path.basename(f): os.path.getsize(f) // 1024 for f in glob.glob(OUT + '/*')}); print(J['spots'])
