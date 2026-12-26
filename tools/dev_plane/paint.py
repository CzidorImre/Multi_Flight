"""dev_plane: paints the aircraft. Colour, roughness and height, all in the layout of shape.uv(). Needs Pillow and numpy.

    python3 paint.py out_folder [size]
"""
import math, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from shape import K, SIZE, Z0, Y, Z

OUT = sys.argv[1]; N = int(sys.argv[2]) if len(sys.argv) > 2 else 4096; W = N * 2; S = W / SIZE; rnd = np.random.default_rng(39)
FONT = '/usr/share/fonts/truetype/liberation/LiberationSansNarrow-Bold.ttf'
UP, SIDE, LOW, NOSE, FIN = (105, 111, 118), (105, 111, 118), (124, 130, 135), (158, 162, 164), (100, 106, 113); INK, PALE, YEL = (52, 56, 62), (196, 200, 201), (206, 188, 112)
col = Image.new('RGB', (W, W), UP); lines = Image.new('L', (W, W), 0); fine = Image.new('L', (W, W), 0); D, L, R = ImageDraw.Draw(col), ImageDraw.Draw(lines), ImageDraw.Draw(fine)

# positions on the drawing to positions on the picture
top = lambda x, h: ((Z(x) - Z0) * S, (abs(h) / K + .02) * S)
low = lambda x, h: ((Z(x) - Z0) * S, (abs(h) / K + .02 + 4.25) * S)
left = lambda x, y: ((Z(x) - Z0) * S, (8.5 + .97 - Y(y)) * S)
right = lambda x, y: ((Z(x) - Z0) * S, (10.2 + .97 - Y(y)) * S)
finl = lambda x, y: ((Z(x) - 1.3 + .15) * S, (1.35 + 2.75 - Y(y)) * S)
finr = lambda x, y: ((Z(x) - 1.3 + .15) * S, (4.25 + 1.35 + 2.75 - Y(y)) * S)
both, sides, fins = (top, low), (left, right), (finl, finr)

# ---- base colours
q = lambda a, b: [0, a * S, W, b * S]
D.rectangle(q(0, 4.25), fill=UP); D.rectangle(q(4.25, 8.5), fill=LOW); D.rectangle(q(8.5, 11.9), fill=SIDE)
for f in fins: D.rectangle([*f(480, 12), *f(108, 250)], fill=FIN)
for m in sides: D.polygon([m(1040, 352), m(900, 356), m(500, 355), m(100, 330), m(100, 385), m(1040, 385)], fill=LOW)  # the lighter belly climbs up a little
for m in (*both, *sides): x0, x1 = m(1450, 0)[0], m(1269, 0)[0]; b = {top: (0, .62), low: (4.25, 4.87), left: (8.5, 10.18), right: (10.2, 11.9)}[m]; D.rectangle([0, b[0] * S, x1, b[1] * S], fill=NOSE)
col = col.filter(ImageFilter.GaussianBlur(.012 * S)); D = ImageDraw.Draw(col)
D.rectangle([m0 := top(1269, 0)[0], 0, m0 + .012 * S, .62 * S], fill=(80, 84, 90))

# ---- panel lines, from the three-view drawing
pw = .0055 * S
def line(m, *p, w=pw, d=L, v=255): d.line([m(*q) for q in p], fill=v, width=max(1, int(w)), joint='curve')
def rivets(m, a, b, step=.045, off=.028, v=150):
    (x0, y0), (x1, y1) = m(*a), m(*b); l = math.hypot(x1 - x0, y1 - y0); n = int(l / (step * S)); nx, ny = -(y1 - y0) / (l or 1) * off * S, (x1 - x0) / (l or 1) * off * S; r = .0032 * S
    for i in range(n + 1):
        t = i / max(1, n); x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
        for s in (-1, 1): R.ellipse([x + s * nx - r, y + s * ny - r, x + s * nx + r, y + s * ny + r], fill=v)
def seam(m, *p):
    line(m, *p); [rivets(m, a, b) for a, b in zip(p, p[1:])]
def hatch(m, x0, y0, x1, y1, screws=True):
    a, b = m(x0, y0), m(x1, y1); bx = [min(a[0], b[0]), min(a[1], b[1]), max(a[0], b[0]), max(a[1], b[1])]; L.rounded_rectangle(bx, radius=.012 * S, outline=255, width=max(1, int(pw)))
    if screws:
        g = .016 * S; r = .0036 * S
        for t in np.linspace(0, 1, 5):
            for u, v in ((bx[0] + g + (bx[2] - bx[0] - 2 * g) * t, bx[1] + g), (bx[0] + g + (bx[2] - bx[0] - 2 * g) * t, bx[3] - g), (bx[0] + g, bx[1] + g + (bx[3] - bx[1] - 2 * g) * t), (bx[2] - g, bx[1] + g + (bx[3] - bx[1] - 2 * g) * t)): R.ellipse([u - r, v - r, u + r, v + r], fill=190)

for m in sides:
    seam(m, (1269, 270), (1262, 370)); seam(m, (1211, 262), (1211, 372)); seam(m, (1155, 280), (1139, 330), (1139, 368)); seam(m, (1064, 258), (1072, 348)); line(m, (1030, 346), (1211, 346)); line(m, (1269, 300), (1211, 296)); line(m, (1262, 338), (1211, 332)); hatch(m, 1211, 296, 1178, 328); hatch(m, 1146, 313, 1176, 327)
    seam(m, (928, 266), (928, 362)); seam(m, (840, 270), (840, 366)); seam(m, (797, 270), (797, 366)); seam(m, (740, 262), (740, 366)); line(m, (740, 344), (930, 344)); line(m, (840, 357), (870, 357)); hatch(m, 864, 298, 844, 308); hatch(m, 830, 316, 806, 326); hatch(m, 900, 300, 876, 330)
    for x in (700, 636, 562, 490, 432, 313, 253, 190, 126): seam(m, (x, 236), (x, 366))
    line(m, (1000, 262), (740, 262), (433, 262), (300, 270), (190, 290), (112, 300)); hatch(m, 413, 246, 338, 263); hatch(m, 186, 256, 128, 332); line(m, (690, 240), (430, 240), (190, 240)); hatch(m, 420, 340, 316, 352); hatch(m, 300, 308, 240, 336)
    for x in range(1240, 1040, -13): R.ellipse([m(x, 268)[0] - .003 * S, m(x, 269)[1] - .003 * S, m(x, 268)[0] + .003 * S, m(x, 269)[1] + .003 * S], fill=200)
for m in both:
    for x in (1269, 1211, 1155): seam(m, (x, 0), (x, 56))
    for x in (928, 793, 737, 700, 636, 564, 528, 433, 330, 253, 189): seam(m, (x, 0), (x, 100))
    seam(m, (930, 82), (793, 72), (700, 62), (540, 58), (433, 58)); seam(m, (792, 28), (636, 29), (440, 29)); seam(m, (438, 61), (433, 61), (120, 60)); line(m, (120, 14), (440, 14)); hatch(m, 414, 24, 338, 50); hatch(m, 348, 67, 318, 86); hatch(m, 469, 60, 443, 68)
    # wing
    seam(m, (757, 104), (548, 107), (262, 112)); line(m, (548, 96), (548, 137)); seam(m, (475, 137), (475, 306)); seam(m, (607, 137), (607, 172), (636, 200)); seam(m, (607, 172), (567, 212)); seam(m, (740, 121), (607, 222), (366, 410)); line(m, (722, 125), (380, 410)); seam(m, (344, 137), (322, 410)); seam(m, (330, 300), (420, 300)); line(m, (446, 300), (475, 300)); hatch(m, 446, 295, 416, 305); seam(m, (266, 203), (475, 203)); seam(m, (531, 203), (636, 203)); hatch(m, 530, 195, 503, 211); line(m, (486, 308), (547, 308)); seam(m, (450, 424), (365, 424)); seam(m, (366, 410), (366, 424)); line(m, (304, 131), (318, 131)); line(m, (314, 265), (305, 424))
    seam(m, (795, 233), (962, 130)); line(m, (806, 130), (750, 233)); seam(m, (870, 128), (775, 233)); line(m, (270, 431), (270, 440)); line(m, (520, 424), (520, 440))
    for h in np.arange(140, 400, 21): rivets(m, (346 - (h - 140) * .09, h), (max(368, 735 - (h - 131) * 1.33), h), .05, 0, 90)
seam(low, (1130, 0), (1130, 27)); hatch(low, 1130, -1, 1010, 25); hatch(low, 640, 62, 478, 98); hatch(low, 900, 8, 770, 46); hatch(low, 300, 10, 210, 48)
for m in fins:
    seam(m, (281, 96), (184, 96)); seam(m, (400, 208), (260, 206), (184, 214), (112, 219)); seam(m, (260, 96), (358, 206)); line(m, (306, 110), (272, 110)); line(m, (336, 142), (300, 142)); line(m, (366, 164), (320, 164)); seam(m, (253, 206), (253, 240)); seam(m, (313, 206), (313, 240)); seam(m, (378, 207), (378, 240)); hatch(m, 371, 220, 346, 229); hatch(m, 405, 225, 382, 235); hatch(m, 421, 212, 408, 222); seam(m, (231, 66), (231, 84)); line(m, (264, 66), (264, 84)); line(m, (170, 98), (163, 226)); seam(m, (184, 150), (300, 150)); seam(m, (184, 122), (270, 122)); line(m, (200, 24), (186, 64)); line(m, (128, 75), (230, 75), v=140)

# ---- markings
def text(m, x, y, s, h, fill, flip=False, tilt=0, squeeze=1., spacing=0):
    """letters with a cap height of h metres, centred on x, y of the drawing"""
    f = ImageFont.truetype(FONT, int(h * S / .69)); w = sum(f.getlength(c) + spacing * S for c in s); im = Image.new('L', (int(w + .5 * h * S), int(h * S * 2.2)), 0); d = ImageDraw.Draw(im); px = .25 * h * S
    for c in s: d.text((px, im.height * .68), c, font=f, fill=255, anchor='ls'); px += f.getlength(c) + spacing * S
    if squeeze != 1: im = im.resize((int(im.width * squeeze), im.height), Image.LANCZOS)
    if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    if tilt: im = im.rotate(tilt, expand=True, resample=Image.BICUBIC)
    cx, cy = m(x, y); col.paste(fill, (int(cx - im.width / 2), int(cy - im.height * (.5 if tilt else .455) ) ), im)
def badge(m, x, y, l, flip_y=False):
    """the triangle of the Hungarian air force in low visibility greys, pointing forward. x, y: middle of its base, l: length in drawing units"""
    for k, c in ((1.0, PALE), (.93, INK), (.70, PALE), (.40, (66, 72, 80))):
        a = l * (1 - k) * .30; D.polygon([m(x + a + l * k, y), m(x + a, y - l * .27 * k), m(x + a, y + l * .27 * k)], fill=c)
    D.polygon([m(x + l * .22 + l * .02, y)] * 3, fill=PALE)
def bar(m, x, y, w=8, h=2.4, c=YEL): a, b = m(x, y), m(x - w, y + h); D.rectangle([a[0], a[1], b[0], b[1]], fill=c)

for m, fl in ((left, False), (right, True)):
    text(m, 1118, 320, '39', .40, INK, fl, squeeze=1.18, spacing=.02)
    text(m, 1110, 279, 'imre', .115, (238, 240, 238), fl, squeeze=1.12, spacing=.008); [bar(m, 1141, 274 + i * 3.0, 7.5, 3.0, c) for i, c in enumerate(((176, 38, 42), (232, 232, 228), (34, 104, 62)))]
    text(m, 975, 300, 'DANGER', .058, INK, fl); a = [(1000, 292), (960, 292), (948, 300), (960, 308), (1000, 308)] if False else [(953, 291), (993, 291), (1007, 300), (993, 309), (953, 309), (953, 291)]; line(m, *a, d=D, v=INK, w=.006 * S)
    bar(m, 1200, 310); bar(m, 900, 314); bar(m, 866, 336); bar(m, 470, 250)
    text(m, 905, 325, '30-39', .035, INK, fl); text(m, 780, 350, 'NO STEP', .03, INK, fl); text(m, 650, 352, 'GROUND HERE', .022, INK, fl); text(m, 1100, 338, 'STATIC PORT', .02, INK, fl); text(m, 230, 322, 'HOT', .035, INK, fl)
    for x, y in ((1185, 280), (820, 280), (560, 275), (300, 285)): p = [(x - 3.5, y - 3), (x + 3.5, y - 3), (x, y + 3.6), (x - 3.5, y - 3)]; line(m, *p, d=D, v=INK, w=.005 * S)
    D.polygon([m(1174, 277), m(1167, 277), m(1170.5, 283)], fill=(150, 48, 44))
for m, fl in ((finl, False), (finr, True)):
    text(m, 226, 112, 'imre', .30, (232, 234, 233), fl, squeeze=1.12, spacing=.012); badge(m, 200, 152, 74); text(m, 293, 180, 'HUNAF', .155, INK, fl, spacing=.006); text(m, 293, 199, 'DEV_PLANE', .10, INK, fl, spacing=.004); bar(m, 415, 233, 11, 3); bar(m, 370, 233, 11, 3); bar(m, 240, 73.5, 9, 3)
for m in both: badge(m, 400, 262, 105); bar(m, 520, 427, 9, 4); bar(m, 300, 427, 9, 4)
line(top, (720, 98), (340, 98), d=D, v=INK, w=.008 * S); line(top, (722, 122), (346, 128), d=D, v=INK, w=.008 * S)  # where you may walk

# ---- everything together at the final size, with age
C = np.asarray(col.resize((N, N), Image.LANCZOS), np.float32) / 255; ln = np.asarray(lines.resize((N, N), Image.LANCZOS), np.float32) / 255; rv = np.asarray(fine.resize((N, N), Image.LANCZOS), np.float32) / 255
def noise(ax, ay, oct_=5):
    o = np.zeros((N, N), np.float32); amp = 1.; tot = 0
    for i in range(oct_):
        g = rnd.random((max(2, int(ay * 2**i)), max(2, int(ax * 2**i)))).astype(np.float32); o += amp * np.asarray(Image.fromarray(g).resize((N, N), Image.BICUBIC)); tot += amp; amp *= .55
    return (o / tot - .5) * 2
blur = lambda a, r: np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r * N / SIZE)), np.float32) / 255
cloud, streak, grain = noise(14, 14, 6), noise(10, 260, 4), noise(700, 700, 2); dirt = blur(ln, .03) * 2.2 + blur(rv, .02) * 1.1
cells = np.asarray(Image.fromarray(rnd.random((90, 120)).astype(np.float32)).resize((N, N), Image.NEAREST)) - .5  # touched up patches, very faint
gain = 1 + .075 * cloud + .06 * streak + .02 * grain + .018 * cells - .13 * np.clip(dirt + .1 * streak, 0, 1)
soot = np.zeros((N, N), np.float32); xs = (np.arange(N) / N * SIZE + Z0)[None, :]; soot += np.clip((xs - 3.2) / 2, 0, 1) * .10 * (1 + streak); gain -= soot
C = C * gain[..., None]; C *= (1 - .52 * ln - .30 * rv)[..., None]; C = np.clip(C, 0, 1)
Image.fromarray((C * 255 + .5).astype(np.uint8)).save(f'{OUT}/dev_plane_color.jpg', quality=94, subsampling=0)
Image.fromarray((np.clip(.50 + .10 * cloud + .07 * streak + .05 * grain + .15 * ln + .10 * np.clip(dirt, 0, 1), .2, .95) * 255).astype(np.uint8)).save(f'{OUT}/dev_plane_rough.jpg', quality=94, subsampling=0)
Image.fromarray((np.clip(.8 - .62 * ln - .35 * rv + .05 * noise(34, 34, 3), 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/dev_plane_height.jpg', quality=94, subsampling=0)
