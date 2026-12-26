"""dev_plane: the shape of a single seat Gripen, measured from a three-view drawing.

Everything is in metres and in the axes of the game: x right wing, y up, z towards the tail.
build(detail) returns a list of parts. A part is a dict: name, mat, v (n,3), f (lists of indices), sharp, pivot, axis.
Needs only numpy, so it runs inside Blender and outside of it.
"""
import math
import numpy as np

K = 105.0                                   # pixels of the drawing per metre
Z = lambda px: (639.0 - px) / K             # along the fuselage, 639 is the centre of gravity
Y = lambda py: (300.0 - py) / K
H = lambda h: h / K                         # sideways from the centre line


def pchip(x, y, t):
    """monotone cubic through the points: smooth, and never swings past them"""
    x, y, t = np.asarray(x, float), np.asarray(y, float), np.asarray(t, float)
    h = np.diff(x); d = np.diff(y, axis=0) / h.reshape(-1, *([1] * (y.ndim - 1)))
    m = np.zeros_like(y)
    a, b = d[:-1], d[1:]; w1 = (2 * h[1:] + h[:-1]).reshape(-1, *([1] * (y.ndim - 1))); w2 = (h[1:] + 2 * h[:-1]).reshape(-1, *([1] * (y.ndim - 1)))
    with np.errstate(divide='ignore', invalid='ignore'):
        m[1:-1] = np.where(a * b > 0, (w1 + w2) / (w1 / a + w2 / b), 0)
    m[0], m[-1] = d[0], d[-1]
    i = np.clip(np.searchsorted(x, t, side='right') - 1, 0, len(h) - 1); s = ((t - x[i]) / h[i])
    sh = (-1, *([1] * (y.ndim - 1))); s = s.reshape(sh); hh = h[i].reshape(sh)
    return (2 * s**3 - 3 * s**2 + 1) * y[i] + (s**3 - 2 * s**2 + s) * hh * m[i] + (3 * s**2 - 2 * s**3) * y[i + 1] + (s**3 - s**2) * hh * m[i + 1]


def curve(p, n):
    """n+1 points along a rounded line through the control points, evenly spaced"""
    p = np.asarray(p, float); q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); out = []
    for i in range(1, len(q) - 2):
        t = np.linspace(0, 1, 12, endpoint=False)[:, None]; a, b, c, d = q[i - 1:i + 3]
        out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3))
    o = np.vstack([*out, p[-1:]]); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(o, axis=0), axis=1))]
    s = np.linspace(0, l[-1], n + 1); return np.stack([np.interp(s, l, o[:, k]) for k in range(o.shape[1])], 1)


class Bag:
    def __init__(self, detail): self.parts, self.d = [], detail

    def n(self, k, lo=3): return max(lo, int(round(k * self.d)))

    def add(self, name, mat, v, f, sharp=35, inside=False, **kw):
        # faces look outwards, or inwards for a duct. Which way they came is measured by the volume they enclose
        v = np.asarray(v, float); c = v - v.mean(0); vol = sum(np.dot(c[q[0]], np.cross(c[q[i]], c[q[i + 1]])) for q in f for i in range(1, len(q) - 1))
        if (vol < 0) != inside: f = [q[::-1] for q in f]
        self.parts.append(dict(name=name, mat=mat, v=np.asarray(v, float), f=[list(map(int, q)) for q in f], sharp=sharp, **kw))


def grid(rows, closed=True, flip=False, cap0=False, cap1=False):
    """rows of rings to vertices and quads"""
    rows = np.asarray(rows); m, n = rows.shape[:2]; f = []
    for i in range(m - 1):
        for k in range(n if closed else n - 1):
            a, b, c, d = i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k
            f.append([a, d, c, b] if flip else [a, b, c, d])
    if cap0: f.append(list(range(n)) if flip else list(range(n))[::-1])
    if cap1: q = [(m - 1) * n + k for k in range(n)]; f.append(q[::-1] if flip else q)
    return rows.reshape(-1, 3), f


def tube(B, name, mat, pts, r, n=10, cap=True, sharp=50, sy=1.0, **kw):
    """a round bar along a line of points, r may change along the way"""
    pts = np.asarray(pts, float); r = np.broadcast_to(r, len(pts)); n = B.n(n, 6); rows = []
    for i, p in enumerate(pts):
        t = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]; t = t / np.linalg.norm(t)
        u = np.cross(t, [0, 1, 0] if abs(t[1]) < .9 else [1, 0, 0]); u /= np.linalg.norm(u); w = np.cross(u, t)
        a = np.arange(n) * 2 * math.pi / n; rows.append(p + r[i] * (np.cos(a)[:, None] * u + sy * np.sin(a)[:, None] * w))
    B.add(name, mat, *grid(rows, cap0=cap, cap1=cap), sharp=sharp, **kw)


def box(B, name, mat, lo, hi, shear=(0, 0), **kw):
    """a box, shear moves the top towards (x, z)"""
    (a, b, c), (d, e, f) = lo, hi; v = [[a, b, c], [d, b, c], [d, b, f], [a, b, f], [a, e, c], [d, e, c], [d, e, f], [a, e, f]]
    v = [[p[0] + (shear[0] if p[1] == e else 0), p[1], p[2] + (shear[1] if p[1] == e else 0)] for p in v]
    B.add(name, mat, v, [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]], sharp=30, **kw)


def ball(B, name, mat, c, r, n=16, sharp=180, lo=0., hi=1., **kw):
    r = np.broadcast_to(r, 3); n = B.n(n, 8); m = max(4, n // 2); rows = []
    for i in range(m + 1):
        t = math.pi * (lo + (hi - lo) * i / m); a = np.arange(n) * 2 * math.pi / n
        rows.append(np.stack([c[0] + r[0] * math.sin(t) * np.cos(a), np.full(n, c[1] + r[1] * math.cos(t)), c[2] + r[2] * math.sin(t) * np.sin(a)], 1))
    B.add(name, mat, *grid(rows, flip=False), sharp=sharp, **kw)


def foil(sec, a, b, n):
    """outline of a thin wing section between two chord fractions. sec: LE px, TE px, thickness px at (h, y)"""
    le, te, th = sec; c = le - te; x = np.linspace(0, 1, n + 1); x = a + (b - a) * ((1 - np.cos(x * math.pi)) / 2 if a == 0 else x)
    t = 5 * (0.2969 * np.sqrt(x) - .126 * x - .3516 * x**2 + .2843 * x**3 - .1036 * x**4) * (1 - .25 * np.exp(-x * 60)) * th
    t = np.maximum(t, .25 if b == 1 else 0); px = le - x * c
    return np.r_[px, px[::-1]], np.r_[t, -t[::-1]]


def panel(B, name, mat, secs, a, b, place, n=10, per=2, cap=True, pivot=None, axis=None, flip=False, gap=0):
    """one piece of wing, canard or fin. secs: rows of [h, LE, TE, thick, base], a and b: functions or numbers for the chord fractions"""
    s = np.asarray(secs, float); m = B.n(per * (len(s) - 1), len(s) - 1); q = np.linspace(0, len(s) - 1, m + 1); s2 = np.stack([np.interp(q, range(len(s)), s[:, k]) for k in range(s.shape[1])], 1); rows = []
    for r in s2:
        fa = a(r) if callable(a) else a; fb = b(r) if callable(b) else b; px, t = foil(r[1:4], fa, fb, B.n(n, 4)); rows.append([place(r, x, y) for x, y in zip(px, t)])
    B.add(name, mat, *grid(rows, flip=flip, cap0=cap, cap1=cap), sharp=32, pivot=pivot, axis=axis)


# ------------------------------------------------------------------ fuselage
# drawing: x, top, half width of the spine, deck, half width of the deck, shoulder, half width, bottom, radius below, how round
TRUNK = [
    [1040, 267, 30, 267, 44, 270, 88, 356, 15, 0], [1020, 262, 33, 262, 46, 266, 92, 357, 16, 0], [985, 257, 35, 257, 48, 264, 97, 358, 17, 0], [957, 246, 35, 250, 48, 264, 100, 359, 18, 0], [940, 214, 38, 243, 49, 264, 101, 360, 19, 0],
    [900, 216, 34, 241, 50, 263, 101, 362, 20, 0], [837, 222, 24, 240, 50, 262, 101, 364, 22, 0], [757, 223, 18, 239, 48, 261, 99, 364, 24, 0], [600, 225, 15, 239, 48, 261, 90, 363, 26, 0], [455, 226, 13, 239, 50, 262, 92, 363, 28, 0],
    [330, 231, 10, 239, 50, 265, 94, 358, 30, .08], [250, 236, 8, 240, 46, 268, 88, 352, 33, .28], [188, 239, 7, 241, 40, 272, 76, 346, 36, .6], [140, 240, 6, 242, 34, 276, 61, 341, 36, .9], [111, 240, 6, 242, 30, 280, 50, 339, 36, 1]]
ANG = np.radians([0, 10, 19, 32, 50, 68, 82, 100, 124, 140, 153, 180])


def trunk_ring(r, n):
    _, yt, ws, yd, wd, yc, w, yb, rb, k = r
    p = np.array([[0, yt], [ws * .7, yt + 1], [ws, yt + (yd - yt) * .35], [ws * 1.2 + 4, yd - (yd - yt) * .08], [max(wd, ws * 1.2 + 8), yd + 1.5], [w * .90, yc - 7], [w, yc + 9], [w, (yc + yb) / 2], [w, yb - rb], [w - rb * .32, yb - rb * .30], [w - rb * 1.3, yb], [0, yb]])
    o = np.stack([w * np.sin(ANG), (yt + yb) / 2 - (yb - yt) / 2 * np.cos(ANG)], 1); return curve(p * (1 - k) + o * k, n)


def spread(a, b, n, dense=()):
    """positions along the fuselage, closer together where the shape changes quickly"""
    x = np.linspace(a, b, 400); w = np.ones_like(x)
    for c, s, g in dense: w += g * np.exp(-((x - c) / s) ** 2)
    l = np.r_[0, np.cumsum(w[1:])]; return np.interp(np.linspace(0, l[-1], n + 1), l, x)


def mirror_ring(half, z):
    """right half from top to bottom, then the left half back up"""
    full = np.vstack([half, (half * [-1, 1])[-2:0:-1]]); return np.stack([full[:, 0] / K, (300 - full[:, 1]) / K, np.broadcast_to(z, len(full))], 1)


def rake(px, y):  # the mouth of the intakes leans back towards the belly
    return px - np.clip((px - 985) / 55, 0, 1) * (y - 270) / 86 * 15 + np.clip((px - 985) / 55, 0, 1) * 6


def fuselage(B):
    T = np.array(TRUNK)[::-1]; n = B.n(24, 11); px = spread(1040, 111, B.n(44, 16), [(945, 22, 3), (1025, 25, 1.2), (150, 50, .8)]); S = pchip(T[:, 0], T, px); rows = []
    for x, r in zip(px, S): h = trunk_ring(r, n); rows.append(mirror_ring(h, Z(rake(x, np.r_[h[:, 1], h[-2:0:-1, 1]]))))
    B.add('trunk', 'skin', *grid(rows), sharp=48)
    # lip and the first two metres of the duct
    r0 = S[0]; h0 = trunk_ring(r0, n); mid = 313; inn = []
    for dx, inset in [(0, 0), (1.5, 1.2), (0.5, 3.4), (-6, 5), (-60, 8), (-190, 14)]:
        q = h0.copy(); q[:, 0] *= (r0[6] - inset) / r0[6]; q[:, 1] = mid + (q[:, 1] - mid) * (1 - inset / 43); x = 1040 + dx; inn.append(mirror_ring(q, Z(rake(1040, np.r_[q[:, 1], q[-2:0:-1, 1]]) + dx)))
    B.add('lip', 'skin', *grid(inn[:4]), sharp=70, inside=True); B.add('duct', 'duct', *grid(inn[3:], cap1=True), sharp=70, inside=True)
    # nose
    N = np.array([[1441.5, .6, 335.6, 337.4, 2], [1438, 3.5, 332.5, 340.5, 2], [1416, 14.5, 322.5, 346.5, 2], [1360, 29, 304.5, 354.5, 2], [1269, 45, 280, 361, 2.05], [1211, 50.5, 268, 363, 2.2], [1150, 52, 265.5, 363, 2.5], [1063, 51, 264.5, 362, 2.8], [1000, 50, 263, 361, 2.8], [900, 40, 270, 356, 2.8]])[::-1]
    px = spread(1441.5, 900, B.n(30, 12), [(1438, 18, 4)]); S = pchip(N[:, 0], N, px); a = np.linspace(0, math.pi, n + 1); rows = []
    for x, w, t, b, e in S: rows.append(mirror_ring(np.stack([w * np.sin(a) ** (2 / e), (t + b) / 2 - (b - t) / 2 * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** (2 / e)], 1), Z(x)))
    B.add('nose', 'skin', *grid(rows, cap0=True), sharp=60)
    for s in (-1, 1):  # splitter plates stand off the nose
        P = [(1029, 351), (1016, 338), (1033, 282), (1046, 276), (1063, 312), (1042, 351)]; v = [[s * H(h), Y(y), Z(x)] for h in (57, 59.5) for x, y in P]; f = [list(range(6)), list(range(6, 12))[::-1]] + [[i, i + 6, (i + 1) % 6 + 6, (i + 1) % 6] for i in range(6)]
        B.add('splitter', 'skin', v, f if s > 0 else [q[::-1] for q in f], sharp=20)
        box(B, 'diverter', 'duct', (min(s * H(46), s * H(57)), Y(346), Z(1022)), (max(s * H(46), s * H(57)), Y(280), Z(960)))
        for z0, y0, l in ((228, 276, 101),):  # small strakes on the tail
            pts = [[s * H(w), Y(y0 + t), Z(z0 - l * q)] for q, w, t in ((0, 80, 0), (.25, 80, 0), (.6, 72, 0), (1, 58, 0))]; tube(B, 'strake', 'skin', pts, [.004, .035, .03, .004], 8, sy=.55)
    # gun fairing under the left intake
    tube(B, 'gun', 'skin', [[-H(62), Y(355), Z(1015)], [-H(62), Y(357), Z(1000)], [-H(62), Y(358), Z(930)], [-H(60), Y(357), Z(800)], [-H(58), Y(352), Z(720)]], [.045, .085, .11, .10, .01], 12, cap=True)
    tube(B, 'gunbarrel', 'dark', [[-H(62), Y(355), Z(1021)], [-H(62), Y(355), Z(1005)]], .026, 10)


def nozzle(B):
    n = 18 * max(2, B.n(4)); a = np.arange(n) * 2 * math.pi / n; rows = []; cy = Y(289.5); wave = np.cos(a * 18); ys = 1.0
    ring = lambda px, r, amp=0., dz=0.: np.stack([H(r + amp * wave) * np.sin(a), cy + ys * H(r + amp * wave) * np.cos(a), Z(px) + dz * (wave < -.4)], 1)
    B.add('collar', 'burnt', *grid([ring(112, 49.4), ring(109, 49.6), ring(108, 48.8, .5), ring(88, 47.6, .6), ring(86, 46.6)]), sharp=25)
    B.add('petals', 'burnt', *grid([ring(87, 46.6, .2), ring(80, 46, .5), ring(55, 42.5, .7), ring(30, 37.4, .7), ring(22, 35.8, .5, -.015)]), sharp=28)
    B.add('petals_in', 'burnt', *grid([ring(22, 35.8, .5, -.015), ring(23, 34.6, .3), ring(50, 31, .2), ring(80, 34, 0), ring(150, 36, 0), ring(190, 36, 0)]), sharp=40, inside=True)
    B.add('turbine', 'dark', *grid([ring(188, 36), ring(186, 12), ring(170, .4)]), sharp=30)
    for r in (13, 24): c = np.linspace(0, 2 * math.pi, B.n(26, 10)); tube(B, 'flameholder', 'dark', np.stack([H(r) * np.sin(c), cy + H(r) * np.cos(c), np.full(len(c), Z(160))], 1), .012, 6, cap=False)


# ------------------------------------------------------------------ canopy and pilot
CZ = np.array([[1222, 1.5, 266, 266.6], [1212, 13, 260.5, 266.5], [1190, 24, 249, 266], [1160, 32.5, 233.5, 266], [1120, 39.5, 214, 265], [1100, 41, 206.5, 264], [1080, 41.8, 203, 262.5], [1040, 42.3, 202.5, 258], [1000, 42, 205.5, 253.5], [960, 40.3, 210, 249.5], [940, 39, 213, 247.5]])[::-1]


def canopy(B):
    n = B.n(20, 8); a = np.linspace(-math.pi / 2, math.pi / 2, n + 1); bow = lambda k: 1096 + 23 * k
    def P(x, ang, out=0.):
        w, t, s = pchip(CZ[:, 0], CZ[:, 1:], np.atleast_1d(x))[0]; return [H((w + out) * math.copysign(abs(math.sin(ang)) ** .92, ang)), Y(s - (s - t + out) * abs(math.cos(ang)) ** .92), Z(x)]
    k = np.abs(np.cos(a)) ** .92
    B.add('canopy', 'glass', *grid([[P(940 + (bow(kk) - 3 - 940) * t, an) for an, kk in zip(a, k)] for t in np.linspace(0, 1, B.n(18, 7))], closed=False), sharp=180)
    B.add('windscreen', 'glass', *grid([[P(bow(kk) + 3 + (1221.5 - bow(kk) - 3) * t, an) for an, kk in zip(a, k)] for t in np.linspace(0, 1, B.n(16, 6))], closed=False), sharp=180)
    m = B.n(26, 12); aa = np.linspace(-math.pi / 2, math.pi / 2, m + 1); kk = np.abs(np.cos(aa)) ** .92
    tube(B, 'bow', 'frame', [P(bow(q), an, -.4) for an, q in zip(aa, kk)], .030, 8); tube(B, 'rearbow', 'frame', [P(941, an, -.6) for an in aa], .032, 8)
    for s in (-1, 1): tube(B, 'sill', 'frame', [P(x, s * math.pi / 2, -.3) for x in np.linspace(938, 1219, B.n(24, 9))], [*([.026] * (B.n(24, 9) - 3)), .02, .014, .006], 8)
    for s in (-1, 1): box(B, 'mirror', 'dark', (s * .16 - .05, Y(219), Z(1099)), (s * .16 + .05, Y(213.5), Z(1095)))
    # floor and side consoles, dark, just above the deck
    rows = []
    for x in np.linspace(948, 1214, B.n(12, 6)):
        w, _, sl = pchip(CZ[:, 0], CZ[:, 1:], np.array([x]))[0]; rows.append([[H(w * q), Y(sl + d), Z(x)] for q, d in ((-.985, .6), (-.62, -3.4), (-.56, -1.6), (.56, -1.6), (.62, -3.4), (.985, .6))])
    v, f = grid(rows, closed=False); B.add('floor', 'dark', np.vstack([v, [[0, -1, 0]]]), f, sharp=30)
    # coaming, displays, head-up display
    c = [[1176, 20, 262, 254], [1150, 31, 262, 244], [1120, 36, 262, 238], [1106, 36, 262, 238]]; rows = []
    for x, w, b, t in c: q = np.linspace(0, math.pi, 13); rows.append(np.stack([H(w) * np.cos(q), Y(b) + (Y(t) - Y(b)) * np.sin(q) ** .6, np.full(13, Z(x))], 1))
    B.add('coaming', 'dark', *grid(rows, closed=False, flip=True), sharp=50); B.add('panel', 'dark', [*rows[-1]], [list(range(13))[::-1]], sharp=30)
    for x in (-.2, 0, .2): box(B, 'display', 'screen', (x - .08, Y(259), Z(1105.4)), (x + .08, Y(243), Z(1105)))
    v = [[-.10, Y(238), Z(1120)], [.10, Y(238), Z(1120)], [.085, Y(217), Z(1111)], [-.085, Y(217), Z(1111)]]; B.add('hud', 'glass', v, [[0, 1, 2, 3]], sharp=30)
    for s in (-1, 1): tube(B, 'hudframe', 'dark', [v[0] if s < 0 else v[1], v[3] if s < 0 else v[2]], .008, 6)
    # seat and pilot, from the elbows up
    box(B, 'seat', 'dark', (-.21, Y(268), Z(1000)), (.21, Y(224), Z(986)), (0, .10)); box(B, 'headrest', 'dark', (-.15, Y(226), Z(996)), (.15, Y(213), Z(976)), (0, .03))
    for s in (-1, 1): tube(B, 'handle', 'yellow', [[s * .11, Y(213), Z(990)], [s * .10, Y(210.5), Z(993)], [s * .04, Y(210), Z(993)]], .011, 6)
    tube(B, 'torso', 'cloth', [[0, Y(270), Z(1016)], [0, Y(255), Z(1017)], [0, Y(243), Z(1015)], [0, Y(236), Z(1013)]], [.155, .165, .15, .06], 14, sharp=80); ball(B, 'shoulders', 'vest', (0, Y(246), Z(1015)), (.225, .075, .115), 16)
    for s in (-1, 1): tube(B, 'arm', 'cloth', [[s * .20, Y(246), Z(1015)], [s * .25, Y(260), Z(1024)], [s * .21, Y(264), Z(1050)], [s * .17, Y(261), Z(1068)]], [.058, .055, .047, .035], 10, sharp=80)
    ball(B, 'helmet', 'helmet', (0, Y(225.5), Z(1017)), (.132, .142, .155), 22); ball(B, 'visor', 'visor', (0, Y(226), Z(1025)), (.122, .094, .145), 20)
    tube(B, 'mask', 'dark', [[0, Y(234), Z(1026)], [0, Y(236), Z(1034)], [0, Y(238), Z(1037)]], [.06, .05, .03], 10); tube(B, 'hose', 'dark', [[0, Y(237), Z(1036)], [.03, Y(247), Z(1037)], [.10, Y(257), Z(1030)]], .017, 8)


# ------------------------------------------------------------------ wings, canards, fin
def wings(B):
    hinge = lambda h: np.interp(h, [131, 265, 424], [332, 325, 313])
    te = lambda h: np.interp(h, [131, 265, 424], [262, 270, 279])
    for s in (-1, 1):
        fl = s < 0; side = 'L' if s < 0 else 'R'; pl = lambda r, x, t: [s * H(r[0]), Y(302) + H(t), Z(x)]
        root = [[84, 800, 240, 52], [97, 796, 241, 46], [108, 779, 246, 36], [119, 757, 254, 27], [131, 740, 262, 21]]
        panel(B, 'glove', 'skin', root, 0, 1, pl, 14, 2, flip=not fl)
        inn = [[131, 740, 262, 21], [214, 632, 267, 17], [308, 526, 272.6, 13]]; out = [[308, 547, 272.6, 13], [410, 407, 278, 8], [424, 393, 279, 8]]
        f = lambda r: (r[1] - hinge(r[0]) - .35) / (r[1] - r[2])
        panel(B, 'wing', 'skin', inn, 0, f, pl, 12, 3, flip=not fl); panel(B, 'wing', 'skin', out, 0, f, pl, 12, 3, flip=not fl)
        g = lambda r: (r[1] - hinge(r[0]) + .35) / (r[1] - r[2])
        for nm, a, b in (('elevon_in', 131.6, 264.6), ('elevon_out', 265.4, 423.4)):
            hs = [a, b] if b < 300 else [a, 307.9, 308.1, b]; th = lambda h: np.interp(h, [131, 214, 308, 410, 424], [21, 17, 13, 8, 8]); le = lambda h: np.interp(h, [131, 214, 308, 308.01, 410, 424], [740, 632, 526, 547, 407, 393])
            A = np.array([s * H(a), Y(302), Z(hinge(a))]); C = np.array([s * H(b), Y(302), Z(hinge(b))]); ax = (C - A) * s; panel(B, f'{nm}_{side}', 'skin', [[h, le(h), te(h), th(h)] for h in hs], g, 1, pl, 5, 2, flip=not fl, pivot=(A + C) / 2, axis=ax / np.linalg.norm(ax))
        # rail and a blue practice missile on the tip
        x0 = s * H(431); yc = Y(302)
        rows = [[[x0 + sx * w, yc + sy * h, Z(px)] for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for px, w, h in ((218, .035, .03), (262, .055, .055), (520, .055, .055), (545, .035, .035), (551, .006, .006))]; B.add('rail', 'skin', *grid(rows, cap0=True, cap1=True, flip=True), sharp=30)
        xm = x0 + s * .135; prof = [(604, .004), (600, .03), (592, .055), (580, .0635), (300, .0635), (298, .05)]; tube(B, 'missile', 'white', [[xm, yc, Z(p)] for p, _ in prof], [r for _, r in prof], 14, sharp=40)
        tube(B, 'missile_band', 'blue', [[xm, yc, Z(545)], [xm, yc, Z(520)]], .0645, 14, cap=False); tube(B, 'seeker', 'dark', [[xm, yc, Z(605)], [xm, yc, Z(596)]], [.004, .046], 12)
        for k in range(4):
            q = math.pi / 4 + k * math.pi / 2; u = np.array([math.cos(q), math.sin(q), 0.])
            for (a0, a1, b0, b1, sp) in ((575, 556, 562, 554, .15), (345, 302, 322, 302, .21)):
                w = np.array([-u[1], u[0], 0]) * .005; c = np.array([xm, yc, 0]); base = [c + u * .05 + [0, 0, Z(a0)], c + u * .05 + [0, 0, Z(a1)], c + u * (.0635 + sp) + [0, 0, Z(b1)], c + u * (.0635 + sp) + [0, 0, Z(b0)]]
                B.add('missile_fin', 'white', [p + w for p in base] + [p - w for p in base], [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]], sharp=20)
        for h, x1, x2 in ((203, 667, 470), (300, 586, 440)):  # pylon noses at the leading edge
            tube(B, 'fairing', 'skin', [[s * H(h), Y(305), Z(x)] for x in (x1, x1 - 12, x1 - 40, x2)], [.006, .035, .045, .01], 8)
        # pylon and drop tank
        hp = 203; xp = s * H(hp); v = [[xp + d, Y(y), Z(x)] for d in (-.045, .045) for x, y in ((650, 304), (640, 328), (390, 328), (360, 304))]; B.add('pylon', 'skin', v, [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], sharp=25)
        prof = [(796, .004), (790, .035), (770, .10), (735, .18), (690, .245), (640, .275), (520, .28), (440, .275), (380, .235), (320, .16), (285, .115), (281, .10), (280, .01)]
        px = spread(796, 280, B.n(34, 14), [(790, 15, 3), (283, 6, 4)]); rr = pchip([p for p, _ in prof][::-1], np.array([r for _, r in prof][::-1]), px); tube(B, 'tank', 'tank', [[xp, Y(328) - .262, Z(p)] for p in px], rr, 26, sharp=50)
        for q in (-.6, .6 + math.pi):  # tail fins of the tank
            u = np.array([math.cos(q), math.sin(q), 0]); c = np.array([xp, Y(328) - .262, 0]); w = np.array([-u[1], u[0], 0]) * .008; base = [c + u * .14 + [0, 0, Z(345)], c + u * .08 + [0, 0, Z(290)], c + u * .36 + [0, 0, Z(290)], c + u * .36 + [0, 0, Z(308)]]
            B.add('tank_fin', 'tank', [p + w for p in base] + [p - w for p in base], [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]], sharp=20)
        # canard: a fixed stub on the intake and the part that turns
        cy = lambda h: 283 - (h - 100) * .125
        cp = lambda r, x, t: [s * H(r[0]), Y(cy(r[0])) + H(t) + (x - 900) / K * .02, Z(x)]
        panel(B, 'stub', 'skin', [[88, 1022, 812, 17], [101, 1003, 806, 13], [124, 966, 806, 8]], 0, 1, cp, 9, 1, flip=not fl)
        pv = np.array([s * H(125), Y(cy(125)), Z(868)]); panel(B, f'canard_{side}', 'skin', [[125.5, 963, 806, 8], [180, 878.5, 776.5, 6], [232, 798, 748, 4], [236, 789, 747, 3]], 0, 1, cp, 12, 2, flip=not fl, pivot=pv, axis=[1., 0., 0.])


def fin(B):
    up = lambda r, x, t: [H(t), Y(r[0]), Z(x)]; hg = lambda y: np.interp(y, [18, 96, 227], [172, 176, 183]); te = lambda y: np.interp(y, [18, 84, 227], [130, 128, 116])
    le = lambda y: np.interp(y, [18, 66, 95, 215, 222, 228, 240], [190, 248, 281, 430, 442, 462, 470])
    f = lambda r: (r[1] - hg(r[0]) - .35) / (r[1] - r[2]); g = lambda r: (r[1] - hg(r[0]) + .35) / (r[1] - r[2]); th = lambda y: np.interp(y, [18, 90, 240], [4, 8, 18])
    row = lambda y: [y, le(y), te(y), th(y)]
    panel(B, 'fin', 'fin', [row(y) for y in (242, 229, 222, 214, 160, 96.6)], 0, f, up, 12, 2); panel(B, 'fintip', 'fin', [row(y) for y in (96.6, 84, 66, 18)], 0, 1, up, 12, 1); panel(B, 'finroot', 'fin', [[242, 184, 113, 11], [227.4, 183, 116, 10]], 0, 1, up, 6, 1)
    A, C = np.array([0, Y(226), Z(hg(226))]), np.array([0, Y(97.5), Z(hg(97.5))]); ax = C - A; panel(B, 'rudder', 'fin', [row(227.1), row(96.9)], g, 1, up, 5, 3, pivot=(A + C) / 2, axis=ax / np.linalg.norm(ax))
    pr = [(313, .8), (309, 5), (300, 8), (285, 9.2), (200, 9), (150, 8), (128, 5)]; tube(B, 'pod', 'fin', [[0, Y(75.5), Z(p)] for p, _ in pr], [H(r) for _, r in pr], 14, sharp=50, sy=1.0)
    tube(B, 'bullet', 'fin', [[0, Y(124), Z(p)] for p in (332, 328, 300, 285)], [H(r) for r in (4.5, 5.5, 5.5, 1)], 10); tube(B, 'bullet_glass', 'dark', [[0, Y(124), Z(333)], [0, Y(124), Z(331)]], H(3.6), 10)
    tube(B, 'finprobe', 'metal', [[0, Y(149), Z(419)], [0, Y(149), Z(360)]], H(1.6), 6); tube(B, 'finprobe_base', 'fin', [[0, Y(149), Z(362)], [0, Y(149), Z(338)], [0, Y(149), Z(316)]], [H(2), H(4), H(1)], 8)


def bits(B):
    def blade(x0, x1, x2, x3, y0, y1, w=.012, mat='skin', x=0.):  # antenna: foot from x0 to x1, tip from x2 to x3
        v = [[x + d * k, Y(yy), Z(p)] for d in (-w, w) for p, yy, k in ((x0, y0, 1), (x1, y0, 1), (x3, y1, .5), (x2, y1, .5))]; f = [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]]; B.add('antenna', mat, v, f, sharp=20)
    blade(758, 731, 737, 723, 224, 185, .018); blade(671, 657, 665, 657, 226, 214); blade(511, 497, 505, 497, 227, 215); blade(252, 230, 236, 219, 350, 374); blade(324, 317, 324, 317, 356, 367); blade(1165, 1153, 1155, 1141, 360, 377, .008); blade(1224, 1210, 1222, 1208, 361, 370, .008)
    v = [[d * w, Y(y), Z(x)] for d in (-1, 1) for x, y, w in ((722, 360, .05), (709, 386, .03), (503, 386, .03), (493, 360, .05))]; B.add('bellypylon', 'skin', v, [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], sharp=25)
    tube(B, 'boom', 'metal', [[0, Y(336.6), Z(1436)], [0, Y(341.5), Z(1498)], [0, Y(342), Z(1499)], [0, Y(343.6), Z(1528)]], [.026, .022, .010, .006], 10)
    for s in (-1, 1):
        blade(1438, 1420, 1427, 1417, 337, 338, .003, 'metal', 0); v = [[s * H(w), Y(336.8) + d, Z(x)] for d in (-.003, .003) for x, w in ((1444, 2), (1418, 17), (1416, 12), (1432, 2))]; B.add('vane', 'metal', v, [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]], sharp=20)
        tube(B, 'probe', 'metal', [[s * H(50), Y(305), Z(1183)], [s * H(60), Y(305), Z(1188)]], .008, 6)
        # cooling scoop and its wedge on the back
        v = [[s * H(4), Y(222.5), Z(842)], [s * H(20), Y(224.5), Z(842)], [s * H(20), Y(216), Z(842)], [s * H(4), Y(214.5), Z(842)], [s * H(4), Y(223.5), Z(768)], [s * H(15), Y(224.5), Z(768)]]; B.add('scoop', 'skin', v, [[0, 1, 2, 3], [3, 2, 5, 4], [1, 5, 2], [0, 3, 4]] if s < 0 else [[3, 2, 1, 0], [4, 5, 2, 3], [2, 5, 1], [4, 3, 0]], sharp=30)
        box(B, 'scoopmouth', 'dark', (min(s * H(5), s * H(18)), Y(223.4), Z(843.2)), (max(s * H(5), s * H(18)), Y(216.6), Z(842)))
        ball(B, 'light', 'red' if s < 0 else 'green', (s * H(431), Y(302) + .055, Z(300)), (.022, .02, .05), 8); ball(B, 'light', 'red' if s < 0 else 'green', (s * H(101.4), Y(331), Z(907)), (.012, .025, .06), 8)
    ball(B, 'light', 'white', (0, Y(75.5), Z(127)), (.03, .03, .03), 8)


def wheel(B, name, x, y, z, r, w, **kw):
    n = B.n(30, 12); a = np.arange(n) * 2 * math.pi / n; ring = lambda dx, q: np.stack([np.full(n, x + dx), y + q * np.cos(a), z + q * np.sin(a)], 1)
    B.add(name, 'tyre', *grid([ring(-w * .36, r * .60), ring(-w * .48, r * .72), ring(-w * .5, r * .86), ring(-w * .38, r * .97), ring(-w * .15, r), ring(w * .15, r), ring(w * .38, r * .97), ring(w * .5, r * .86), ring(w * .48, r * .72), ring(w * .36, r * .60)], flip=True), sharp=40, **kw)
    B.add(name, 'hub', *grid([ring(-w * .30, .02), ring(-w * .40, r * .22), ring(-w * .26, r * .30), ring(-w * .30, r * .5), ring(-w * .40, r * .62), ring(w * .40, r * .62), ring(w * .30, r * .5), ring(w * .26, r * .30), ring(w * .40, r * .22), ring(w * .30, .02)], flip=True, cap0=True, cap1=True), sharp=30, **kw)


def gear(B):
    # nose leg, folds backwards. The wheels stand on y = -1.79
    g = dict(pivot=[0, Y(352), Z(1077)], axis=[1., 0., 0.]); n = 'gear_nose'; z = Z(1077); yw = Y(468)
    tube(B, n, 'white', [[0, Y(350), Z(1084)], [0, Y(405), Z(1080)]], .055, 14, **g); tube(B, n, 'chrome', [[0, Y(404), Z(1080)], [0, Y(440), z - .02]], .036, 12, **g); tube(B, n, 'white', [[0, Y(436), z - .02], [0, Y(462), z - .005]], [.05, .045], 12, **g); tube(B, n, 'chrome', [[-.17, yw, z], [.17, yw, z]], .03, 10, **g)
    tube(B, n, 'white', [[0, Y(395), Z(1080)], [0, Y(360), Z(1130)]], .026, 8, **g)
    for s in (-1, 1):
        tube(B, n, 'white', [[s * .05, Y(400), Z(1078)], [s * .13, Y(360), Z(1046)]], .018, 8, **g); wheel(B, n, s * .125, yw, z, H(20), .13, **g)
        v = [[s * (.24 + k * .10) + d, Y(y), Z(x)] for d in (0, s * .012) for x, y, k in ((1128, 357, 0), (1010, 355, 0), (1012, 386, 1), (1126, 390, 1))]; B.add(n, 'panel', v, [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]] if s < 0 else [[3, 2, 1, 0], [4, 5, 6, 7], [1, 5, 4, 0], [2, 6, 5, 1], [3, 7, 6, 2], [0, 4, 7, 3]], sharp=20, **g)
    box(B, n, 'lamp', (-.05, Y(412), Z(1080) - .10), (.05, Y(402), Z(1080) - .06), **g)
    # main legs, fold inwards
    for s in (-1, 1):
        n = 'gear_L' if s < 0 else 'gear_R'; X = s * 1.13; zz = Z(550); yw = Y(452.4); g = dict(pivot=[s * .72, Y(346), zz], axis=[0., 0., 1.]); a, b = np.array([s * .70, Y(346), zz]), np.array([X - s * .17, Y(446), zz])
        tube(B, n, 'white', [a, a + (b - a) * .60], [.075, .068], 14, **g); tube(B, n, 'chrome', [a + (b - a) * .58, b], .045, 12, **g); tube(B, n, 'chrome', [b, [X + s * .10, yw, zz]], [.05, .04], 10, **g)
        tube(B, n, 'white', [a + (b - a) * .52, [s * .74, Y(352), zz - .62]], .032, 8, **g); tube(B, n, 'white', [a + (b - a) * .50, [s * .40, Y(362), zz + .05]], .036, 8, **g)
        for q in (.62, .80): tube(B, n, 'white', [a + (b - a) * q + [0, 0, .05], a + (b - a) * (q + .09) + [0, 0, .15], a + (b - a) * (q + .18) + [0, 0, .05]], .016, 6, **g)
        tube(B, n, 'dark', [a + [s * .02, 0, .06], a + (b - a) * .5 + [s * .03, 0, .085], b + [0, .04, .05]], .010, 6, **g)
        wheel(B, n, X, yw, zz, H(34.5), .23, **g)
        v = [[s * (.93 + k * .17) + d, Y(y), Z(x)] for d in (0, s * .014) for x, y, k in ((640, 338, 0), (478, 338, 0), (484, 404, 1), (628, 404, 1))]; B.add(n, 'panel', v, [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]] if s < 0 else [[3, 2, 1, 0], [4, 5, 6, 7], [1, 5, 4, 0], [2, 6, 5, 1], [3, 7, 6, 2], [0, 4, 7, 3]], sharp=20, **g)


def build(detail=1.0):
    B = Bag(detail)
    for f in (fuselage, nozzle, canopy, wings, fin, bits, gear): f(B)
    return B.parts


# ------------------------------------------------------------------ texture coordinates
# One picture of 14.2 x 14.2 m: the upper side, the lower side, both flanks and both sides of the fin, all at the same scale.
SIZE = 14.2; Z0 = -7.7
def uv(part, tri_n, p):
    """where a corner p of a face with normal tri_n lies in the picture, in metres from its top left corner"""
    x, y, z = p; nx, ny, _ = tri_n; u = z - Z0
    if part['mat'] == 'fin': return (z - 1.3 + .15, 1.35 + (2.75 - y) + (4.25 if nx > 0 else 0))
    if abs(ny) > abs(nx) * 1.7: return (u, abs(x) + .02 + (0 if ny > 0 else 4.25))
    return (u, (8.5 if nx < 0 else 10.2) + (.97 - y))


if __name__ == '__main__':
    for d in (.4, 1, 2.5): P = build(d); print(d, len(P), 'parts', sum(len(q) - 2 for p in P for q in p['f']), 'triangles')
