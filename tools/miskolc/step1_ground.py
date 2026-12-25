# Step 1: heights, water, land cover and the colour photo of the ground.
from common import *; from cogread import load; import zlib, struct
from scipy.ndimage import map_coordinates, gaussian_filter, grey_opening, minimum_filter, label, distance_transform_edt, find_objects
c = (np.arange(N) + .5) * C - H; X, Z = np.meshgrid(c, c); lon, lat = ll(X, Z)
# ---- elevation: four 1 degree tiles side by side
A = np.full((3600, 5400), np.nan, np.float32); L0, T0, p = 20.0, 48.5, 1 / 3600
for f in ('dem48', 'dem48e', 'dem47', 'dem47e'):
    a, (ox, oy), _ = load(raw(f + '.bin')); a = a[..., 0]; i, j = round((ox - L0) / p), round((T0 - oy) / p); a = np.where(a == 0, np.nan, a); s = slice(max(0, j), min(3600, j + a.shape[0])); t = slice(i, min(5400, i + a.shape[1])); v = a[s.start - j:s.stop - j, :t.stop - i]; w = A[s, t]; w[np.isnan(w)] = v[np.isnan(w)]
dsm = map_coordinates(A, [(T0 - lat) / p, (lon - L0) / p], order=1); assert not np.isnan(dsm).any(); print('surface', dsm.min(), dsm.max()); np.save(raw('dsm.npy'), dsm)
areas, ln, bl = osm('areas'), osm('lines'), osm('buildings')
wood = [e for e in areas if tag(e, 'landuse') == 'forest' or tag(e, 'natural') == 'wood']; water = [e for e in areas if tag(e, 'natural') == 'water' or tag(e, 'landuse') in ('reservoir', 'basin')]
# ---- photo: May 2026, the few clouds patched from August
t = np.load(raw('tci.npy')).astype(np.float32); aug, (ox, oy), _ = load(raw('aug.bin')); ax, ay = int(round((ox - (E0 - H)) / 10)), int(round(((N0 + H) - oy) / 10)); g = np.zeros_like(t); y0, y1, x0, x1 = max(0, ay), min(4096, ay + aug.shape[0]), max(0, ax), min(4096, ax + aug.shape[1]); g[y0:y1, x0:x1] = aug[y0 - ay:y1 - ay, x0 - ax:x1 - ax]
m = np.zeros((4096, 4096), np.uint8); poly = lambda ox, oz, s, P: cv2.fillPoly(m, [np.array([[(ox + a * s + H) / 10, (oz + b * s + H) / 10] for a, b in P], np.int32)], 255); rect = lambda ox, oz, s, a, b, c_, d: poly(ox, oz, s, [(a, b), (c_, b), (c_, d), (a, d)])
poly(-7000, -20480, 9.375, [(205, 0), (500, 0), (560, 60), (560, 200), (490, 250), (480, 360), (300, 420), (225, 300), (160, 200), (195, 120)])
for r in [(125, 80, 275, 175), (150, 155, 320, 335), (195, 310, 285, 355), (235, 385, 320, 430), (360, 385, 460, 455), (380, 450, 485, 605)]: rect(-11500, -7000, 12.5, *r)
for r in [(280, 140, 335, 180), (150, 185, 265, 295), (185, 280, 305, 330), (150, 325, 190, 355), (205, 335, 265, 390), (100, 355, 165, 425), (185, 410, 265, 455), (140, 450, 220, 525), (250, 50, 290, 80)]: rect(-11000, 9000, 9.375, *r)
ring = (cv2.dilate(m, np.ones((61, 61))) > 0) & (m == 0) & (g.sum(2) > 0); lab, n = label(cv2.dilate(m, np.ones((9, 9))) > 0); fixed = g.copy()
for i, s in enumerate(find_objects(lab)):
    s = tuple(slice(max(0, q.start - 40), q.stop + 40) for q in s); r = ring[s]; a, b = t[s][r], g[s][r]; ok = (a.max(1) < 170) & (b.max(1) < 170); a, b = a[ok], b[ok]; q = lab[s] == i + 1
    if len(b) < 500 or (g[s][q].sum(1) == 0).any(): # no August photo here: borrow a piece of forest from next door
        y_, x_ = np.nonzero(q); y_ += s[0].start; x_ += s[1].start; best = min(((np.abs(t[np.clip(y_ + dy, 0, 4095), np.clip(x_ + dx, 0, 4095)].mean(0) - a.mean(0)).sum() + 200 * (m[np.clip(y_ + dy, 0, 4095), np.clip(x_ + dx, 0, 4095)] > 0).mean() + t[np.clip(y_ + dy, 0, 4095), np.clip(x_ + dx, 0, 4095)].std(), dy, dx) for dy in range(-260, 261, 40) for dx in range(-260, 261, 40) if dy or dx)); fixed[y_, x_] = t[np.clip(y_ + best[1], 0, 4095), np.clip(x_ + best[2], 0, 4095)]; continue
    fixed[s][q] = np.clip((g[s][q] - b.mean(0)) * np.clip(a.std(0) / (b.std(0) + 1), .5, 1.2) + a.mean(0), 1, 255)
w = cv2.GaussianBlur((cv2.dilate(m, np.ones((5, 5))) > 0).astype(np.float32), (0, 0), 4)[..., None]; w = np.clip(w * 2 - .5, 0, 1); t = t * (1 - w) + fixed * w; print('clouds patched', round((m > 0).mean() * 100, 2), '% of the map')
nir = cv2.resize(np.load(raw('nir.npy')), (4096, 4096), interpolation=cv2.INTER_LINEAR); red = t[..., 0] * 10000 * .3558 / 255; ndvi = np.where(w[..., 0] > .1, .7, (nir - 1000 - red) / np.maximum(nir - 1000 + red, 1))
# ---- masks at 10 m
W10 = draw(wood, 4096) > 0; dark = (cv2.GaussianBlur(t[..., 1], (0, 0), 1.2) < 62) & (cv2.GaussianBlur(ndvi.astype(np.float32), (0, 0), 1.2) > .72); farm = draw([e for e in areas if tag(e, 'landuse') in ('farmland', 'meadow', 'orchard', 'vineyard') or tag(e, 'natural') in ('grassland', 'heath')], 4096) > 0
town = draw([e for e in areas if tag(e, 'landuse') in ('residential', 'industrial', 'commercial', 'retail', 'farmyard', 'garages', 'allotments')], 4096) > 0; built = cv2.GaussianBlur((draw(bl, 4096) > 0).astype(np.float32), (0, 0), 6)
tex = cv2.GaussianBlur(np.abs(t[..., 1] - cv2.GaussianBlur(t[..., 1], (0, 0), 2)), (0, 0), 4); forest = (W10 & (ndvi > .55)) | (dark & ~farm & ~town & (tex > 2.2)); forest = cv2.morphologyEx(forest.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3))) > 0; wat = draw(water, 8192) > 0
rivers = [e for e in ln if tag(e, 'waterway') in ('river', 'canal', 'stream')]; NAR = {'Sajó': 42, 'Hernád': 40, 'Bódva': 16, 'Szinva': 7, 'Hejő': 8, 'Bán-patak': 6, 'Vadász-patak': 7, 'Takta': 9, 'Szuha': 6}
rw = lambda e: float(NAR.get(tag(e, 'name', ''), 0) or (12 if tag(e, 'waterway') == 'river' else 8 if tag(e, 'waterway') == 'canal' else 3.2)); big = [e for e in rivers if rw(e) >= 5 and tag(e, 'tunnel') is None]; lines(big, 8192, lambda e: max(6, rw(e)), 1, wat.astype(np.uint8)); w8 = wat.astype(np.uint8); lines(big, 8192, lambda e: max(6, rw(e)), 1, w8); wat = w8 > 0
sd = distance_transform_edt(~wat) * 5 - distance_transform_edt(wat) * 5; sd = cv2.resize(sd.astype(np.float32), (N, N), interpolation=cv2.INTER_AREA)
# ---- bare ground from the surface model: take off tree tops and houses
f20 = cv2.resize(forest.astype(np.float32), (N, N), interpolation=cv2.INTER_AREA); b20 = cv2.resize(built, (N, N), interpolation=cv2.INTER_AREA); h = dsm - 11.5 * gaussian_filter(f20, 1.0); u = np.clip(gaussian_filter((b20 > .03).astype(np.float32), 2) * 2, 0, 1); op = gaussian_filter(grey_opening(h, size=(7, 7)), 2.2); h = h * (1 - u) + op * u
near = np.clip(1 - sd / 60, 0, 1); lo = gaussian_filter(minimum_filter(dsm, size=5), 1.5); h = h * (1 - near) + np.minimum(h, lo) * near; h = h * .35 + gaussian_filter(h, .8) * .65
lk = cv2.resize(draw([e for e in water if tag(e, 'water') != 'river'], 8192), (N, N), interpolation=cv2.INTER_AREA) > 90; lab, n = label(lk); print('lakes', n)
for i, s in enumerate(find_objects(lab)):
    q = lab[s] == i + 1; v = np.percentile(dsm[s][q], 20); s2 = tuple(slice(max(0, k.start - 2), k.stop + 2) for k in s); q2 = cv2.dilate(q_ := np.pad(q.astype(np.uint8), [(s[0].start - s2[0].start, s2[0].stop - s[0].stop), (s[1].start - s2[1].start, s2[1].stop - s[1].stop)])[:h[s2].shape[0], :h[s2].shape[1]], np.ones((3, 3))) > 0; h[s2][q2] = np.where(q_[q2] > 0, v, np.maximum(h[s2][q2], v)); h[s][q] = v
np.savez_compressed(raw('step1.npz'), h=h.astype(np.float32), sd=sd, forest=forest, farm=farm, town=town, built=built, ndvi=ndvi.astype(np.float16)); print('ground', h.min(), h.max(), 'forest %', forest.mean() * 100)
# ---- albedo: gentle grade so that it matches the game's light
r = t / 255 * .3558; lum = r @ np.array([.3, .59, .11], np.float32); r = np.clip(lum[..., None] + (r - lum[..., None]) * 1.18, .004, 1); r *= 1.32; r = r / (1 + np.maximum(r - .30, 0) * 1.4); s = np.where(r <= .0031308, r * 12.92, 1.055 * np.power(r, 1 / 2.4) - .055); s8 = np.clip(s * 255, 0, 255).astype(np.uint8)
cv2.imwrite(raw('macro.png'), s8[..., ::-1]); from PIL import Image
im = Image.fromarray(s8); im.save(OUT + '/macro.webp', quality=80, method=6); im.resize((2048, 2048), Image.LANCZOS).save(OUT + '/macrolo.webp', quality=82, method=6)
light = np.clip(built * 3.2, 0, 1) * 255; cov = np.stack([cv2.GaussianBlur(forest.astype(np.float32), (0, 0), .8) * 255, (farm & ~forest & ~town).astype(np.float32) * 255, light], -1); Image.fromarray(np.clip(cv2.resize(cov, (2048, 2048), interpolation=cv2.INTER_AREA), 0, 255).astype(np.uint8)).save(OUT + '/cover.webp', quality=80, method=6)
import glob; print({os.path.basename(f): os.path.getsize(f) // 1024 for f in glob.glob(OUT + '/*')})
gy, gx = np.gradient(h, C); sh = np.clip(.5 + (-gx * .6 - gy * .6) * 1.5, 0, 1); cv2.imwrite(raw('ground.png'), cv2.resize((sh * 255).astype(np.uint8), (1024, 1024), interpolation=cv2.INTER_AREA)); cv2.imwrite(raw('m1k.png'), cv2.resize(s8[..., ::-1], (1024, 1024), interpolation=cv2.INTER_AREA)); cv2.imwrite(raw('c1k.png'), cv2.resize(cov[..., ::-1], (1024, 1024), interpolation=cv2.INTER_AREA))
