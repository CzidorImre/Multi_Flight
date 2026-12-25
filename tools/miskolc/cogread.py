import json, zlib, numpy as np
def load(fn):
    b = open(fn, 'rb').read(); i = b.index(b'\n'); m = json.loads(b[:i]); b = b[i + 1:]; T = m['tiles']; xs = [t[0] for t in T]; ys = [t[1] for t in T]; x0, y0 = min(xs), min(ys); tw, th, s = m['tw'], m['th'], m['spp']; W, H = (max(xs) - x0 + 1) * tw, (max(ys) - y0 + 1) * th
    dt = {(1, 8): np.uint8, (1, 16): np.uint16, (3, 32): np.float32}[(m['fmt'][0], m['bps'][0])]; out = np.zeros((H, W, s), dt); o = 0
    for i, j, n in T:
        if not n: continue
        d = zlib.decompress(b[o:o + n]); o += n
        if m['pred'] == 3: a = np.frombuffer(d, np.uint8).reshape(th, tw * 4); a = np.cumsum(a, 1, dtype=np.uint8).reshape(th, 4, tw); a = np.stack([a[:, 3 - k] for k in range(4)], -1).copy().view(np.float32).reshape(th, tw, 1)
        else:
            a = np.frombuffer(d, dt).reshape(th, tw, s)
            if m['pred'] == 2: a = np.cumsum(a, 1, dtype=dt)
        out[(j - y0) * th:(j - y0 + 1) * th, (i - x0) * tw:(i - x0 + 1) * tw] = a
    return out, (m['org'][0] + x0 * tw * m['px'][0], m['org'][1] - y0 * th * m['px'][1]), m['px']
