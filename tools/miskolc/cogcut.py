# Copies only the needed tiles of a cloud-optimised GeoTIFF: cogcut.py URL OUT minX minY maxX maxY [level]
import sys, struct, json, urllib.request, concurrent.futures as cf
url, out, (x0, y0, x1, y1), lev = sys.argv[1], sys.argv[2], map(float, sys.argv[3:7]), int(sys.argv[7]) if len(sys.argv) > 7 else 0
def get(a, b):
    for k in range(4):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers={'Range': f'bytes={a}-{b}'}), timeout=90).read()
        except Exception as e: err = e
    raise err
h = get(0, 524287); big = h[2] == 43; assert h[:2] == b'II'
T = {1: 'B', 2: 's', 3: 'H', 4: 'I', 5: 'II', 6: 'b', 8: 'h', 9: 'i', 11: 'f', 12: 'd', 13: 'I', 16: 'Q', 17: 'q', 18: 'Q'}; Z = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 8: 2, 9: 4, 11: 4, 12: 8, 13: 4, 16: 8, 17: 8, 18: 8}
def raw(o, n): return h[o:o + n] if o + n <= len(h) else get(o, o + n - 1)
off = struct.unpack_from('<Q', h, 8)[0] if big else struct.unpack_from('<I', h, 4)[0]; I = []
while off:
    d = raw(off, 8 if big else 2); n = struct.unpack('<Q' if big else '<H', d)[0]; e = raw(off + (8 if big else 2), n * (20 if big else 12) + 8); t = {}
    for i in range(n):
        if big: tag, ty, cnt = struct.unpack_from('<HHQ', e, i * 20); v = e[i * 20 + 12:i * 20 + 20]
        else: tag, ty, cnt = struct.unpack_from('<HHI', e, i * 12); v = e[i * 12 + 8:i * 12 + 12]
        if ty not in Z: continue
        sz = Z[ty] * cnt; b = v[:sz] if sz <= len(v) else raw(struct.unpack('<Q' if big else '<I', v)[0], sz)
        t[tag] = b.decode('latin1') if ty == 2 else list(struct.unpack('<' + T[ty] * cnt, b))
    I.append(t); off = struct.unpack_from('<Q' if big else '<I', e, n * (20 if big else 12))[0]
I = [t for t in I if not (t.get(254, [0])[0] & 4)]; f = I[0]; s, tp = f[33550], f[33922]; t = I[lev]; k = f[256][0] / t[256][0]; sx, sy = s[0] * k, s[1] * k
W, H, tw, th = t[256][0], t[257][0], t[322][0], t[323][0]; a, b = max(0, int((x0 - tp[3]) / sx)), min(W - 1, int((x1 - tp[3]) / sx)); c, d = max(0, int((tp[4] - y1) / sy)), min(H - 1, int((tp[4] - y0) / sy)); nx = (W + tw - 1) // tw
L = [(i, j, t[324][j * nx + i], t[325][j * nx + i]) for j in range(c // th, d // th + 1) for i in range(a // tw, b // tw + 1)]
m = dict(w=W, h=H, tw=tw, th=th, comp=t[259][0], pred=t.get(317, [1])[0], spp=t.get(277, [1])[0], bps=t[258], fmt=t.get(339, [1]), org=[tp[3], tp[4]], px=[sx, sy], planar=t.get(284, [1])[0], tiles=[(i, j, n) for i, j, _, n in L], levels=[(q[256][0], q[257][0]) for q in I])
print(json.dumps({k: v for k, v in m.items() if k != 'tiles'}), len(L), 'tiles', round(sum(q[3] for q in L) / 1e6, 1), 'MB')
if '--dry' in sys.argv: sys.exit()
with cf.ThreadPoolExecutor(8) as ex, open(out, 'wb') as o:
    o.write(json.dumps(m).encode() + b'\n')
    for r in ex.map(lambda q: get(q[2], q[2] + q[3] - 1) if q[3] else b'', L): o.write(r)
