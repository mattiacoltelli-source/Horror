# Il boia incappucciato dalle tre viste: python3 tools/boia/build.py  ->  labs/boia/{boia.json,boia.webp,spada.webp}
# Corpo a sezioni ellittiche (larghezza dalla vista frontale, profondita' da quella di lato), texture proiettata, pesi per lo scheletro.
import json, math, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../labs/boia')
CX, FLOOR, AXIS = 214, 700, 152          # asse e suolo nella vista frontale, asse del corpo in quella di lato
S = 2.10 / (700 - 31)                    # metri per pixel

def load(n):
    return np.asarray(Image.open(f'{HERE}/src/{n}.jpg').convert('RGB'), np.float32)

def mask(a, lo=55, sat_t=22):
    bg = (np.median(a[:, :12], axis=1) + np.median(a[:, -12:], axis=1)) / 2
    fg = (np.abs(a - bg[:, None, :]).sum(2) > lo) | (a.max(2) - a.min(2) > sat_t)
    im = Image.fromarray((fg * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(3))
    pad = Image.new('L', (im.width + 2, im.height + 2), 0); pad.paste(im, (1, 1))
    ImageDraw.floodfill(pad, (0, 0), 128)
    return np.asarray(pad)[1:-1, 1:-1] != 128

def bleed(a, m, n=14):                   # allarga i colori nel fondo: niente aloni chiari sui bordi
    a, m = a.copy(), m.copy()
    for _ in range(n):
        for d, ax in ((1, 0), (-1, 0), (1, 1), (-1, 1)):
            new = ~m & np.roll(m, d, ax)
            a[new] = np.roll(a, d, ax)[new]; m |= new
    a[~m] = 20
    return a

front, side, back = load('boia_fronte'), load('boia_lato'), load('boia_retro')
mf, ms, mb = mask(front), mask(side), mask(back)
for m, a in ((mf, front), (ms, side), (mb, back)):     # l'ombra chiara sul pavimento non fa parte di lui
    m[520:] &= ~((a[520:].sum(2) > 290) & (a[520:].max(2) - a[520:].min(2) < 45))
    m[640:] &= a[640:].sum(2) < 330
    m[705:] = False
BCX = float(np.mean(np.where(mb[40:100])[1]))
os.makedirs(OUT, exist_ok=True)
H = front.shape[0]

def clean_side():          # la vista di lato senza il braccio, ricoperto con stoffa presa li' accanto
    im = Image.new('L', (side.shape[1], side.shape[0])); d = ImageDraw.Draw(im)
    d.polygon([(168, 172), (222, 172), (236, 205), (234, 262), (226, 305), (222, 345), (205, 385), (192, 410), (188, 448), (134, 450), (132, 405), (146, 370), (156, 300), (176, 262), (158, 215)], fill=255)
    arm = np.asarray(im.filter(ImageFilter.MaxFilter(7))) > 0
    out = side.copy(); ys, xs = np.where(arm)
    tri = lambda v, n: np.abs((v % (2 * n)) - n)                      # ripetizione a specchio
    for y, x in zip(ys, xs):
        if y < 296:   out[y, x] = back[232 + int(tri(y, 50)), 190 + int(tri(x, 45))]      # busto
        elif y < 338: out[y, x] = side[y, 108 + int(tri(x, 30))]                             # cintura, in orizzontale
        else:         out[y, x] = side[455 + int(tri(y - 338, 110)), min(225, max(120, x))]  # veste
    soft = np.asarray(im.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(3)), np.float32)[..., None] / 255
    return side * (1 - soft) + out * soft
body_side = clean_side(); mbs = ms.copy()

PH = {'front': (bleed(front, mf, 30), mf), 'back': (bleed(back, mb, 30), mb), 'side': (bleed(body_side, mbs, 30), mbs), 'arm': (bleed(side, ms, 30), ms)}

def sample(img, x, y):                  # lettura bilineare
    h, w = img.shape[:2]
    x = np.clip(x, 0, w - 1.001); y = np.clip(y, 0, h - 1.001)
    x0, y0 = x.astype(int), y.astype(int); fx, fy = (x - x0)[..., None], (y - y0)[..., None]
    return (img[y0, x0] * (1 - fx) * (1 - fy) + img[y0, x0 + 1] * fx * (1 - fy) + img[y0 + 1, x0] * (1 - fx) * fy + img[y0 + 1, x0 + 1] * fx * fy)

def spans(m):                           # primo e ultimo pixel pieno di ogni riga
    lo, hi = np.zeros(m.shape[0]), np.zeros(m.shape[0]); last = (100, 200)
    for y in range(m.shape[0]):
        xs = np.where(m[y])[0]
        if len(xs) > 6: last = (xs[0], xs[-1])
        lo[y], hi[y] = last
    k = np.ones(9) / 9
    return np.convolve(np.pad(lo, 4, mode='edge'), k, 'valid'), np.convolve(np.pad(hi, 4, mode='edge'), k, 'valid')
SIDE_SPAN = spans(ms)
ARM_SIDE = [(170, 165, 228), (220, 165, 232), (260, 175, 228), (300, 170, 222), (340, 160, 212), (380, 146, 196), (420, 138, 185), (445, 138, 178)]

ATLAS = 1024
atlas = np.zeros((ATLAS, ATLAS, 4), np.float32)

def bake(tile, rows, kind, power):
    tx, ty, tw, th_ = tile
    ry = np.array([r[0] for r in rows])
    y = np.linspace(ry[0], ry[-1], th_)[:, None] * np.ones((1, tw))
    l, r, zf, zb = [np.interp(y, ry, np.array([row[i] for row in rows])) for i in (1, 2, 3, 4)]
    th = 2 * math.pi * np.linspace(0, 1, tw)[None, :] * np.ones((th_, 1)) - math.pi / 2
    c, sn = np.cos(th), np.sin(th)
    ex = np.sign(c) * np.abs(c) ** (2 / power); ez = np.sign(sn) * np.abs(sn) ** (2 / power)
    cx, hw = (l + r) / 2, (r - l) / 2
    zc, hd = (zf + zb) / 2, (zb - zf) / 2
    sz = zc - hd * ez
    fu = cx + hw * ex * .9
    front_c = sample(PH['front'][0], fu, y); back_c = sample(PH['back'][0], BCX - (fu - CX), y)
    frac = np.clip((sz - (zc - hd)) / np.maximum(1, 2 * hd), 0, 1)
    if kind == 'arm':
        lo = np.interp(y, [a[0] for a in ARM_SIDE], [a[1] for a in ARM_SIDE]); hi = np.interp(y, [a[0] for a in ARM_SIDE], [a[2] for a in ARM_SIDE]); src = 'arm'
    else:
        lo = np.interp(y, np.arange(len(SIDE_SPAN[0])), SIDE_SPAN[0]); hi = np.interp(y, np.arange(len(SIDE_SPAN[1])), SIDE_SPAN[1]); src = 'side'
        if kind == 'leg': lo, hi = np.maximum(lo, 146), np.minimum(hi, 222)
    side_c = sample(PH[src][0], lo + 4 + frac * np.maximum(1, hi - lo - 8), y)
    wf = np.maximum(sn, 0) ** 4; wb = np.maximum(-sn, 0) ** 4; ws = np.abs(c) ** 4
    if kind == 'leg': ws = ws * np.clip((y - 590) / 25, 0, 1) + 1e-4
    tot = wf + wb + ws
    col = (front_c * wf[..., None] + back_c * wb[..., None] + side_c * ws[..., None]) / tot[..., None]
    au = np.clip(cx + hw * np.arctan2(c, np.abs(sn)) / (math.pi / 2) * .86, l + 2, np.maximum(l + 2, r - 2))
    af = sample(mf[..., None].astype(np.float32), au, y)[..., 0]
    ab = sample(mb[..., None].astype(np.float32), BCX - (au - CX), y)[..., 0]
    alpha = np.where(sn >= 0, af, ab)
    if kind == 'arm' and ry[0] < 200:                                 # la cima della spalla sta sotto il mantello: stoffa, non pelle
        cloth = sample(PH['back'][0], 190 + np.abs((fu * 2 % 90) - 45), 236 + np.abs((y * 2 % 80) - 40))
        t = np.clip((204 - y) / 12, 0, 1)[..., None]; col = col * (1 - t) + cloth * t
    if kind in ('arm', 'head') or (kind == 'body' and ry[0] < 200):
        top = y < ry[0] + 12; alpha = np.where(top, 1, alpha)         # niente fori in cima
        if kind == 'head': col = np.where(top[..., None], sample(PH['back'][0], BCX - (fu - CX) * .5, y + 14), col)
    atlas[ty:ty + th_, tx:tx + tw, :3] = col; atlas[ty:ty + th_, tx:tx + tw, 3] = alpha * 255
    for k in range(1, 4):                                             # margine: niente righe scure fra un pezzo e l'altro
        if ty - k >= 0: atlas[ty - k, tx:tx + tw] = atlas[ty, tx:tx + tw]
        if ty + th_ + k - 1 < ATLAS: atlas[ty + th_ + k - 1, tx:tx + tw] = atlas[ty + th_ - 1, tx:tx + tw]

def poly(p):
    im = Image.new('1', (front.shape[1], H)); ImageDraw.Draw(im).polygon(p, fill=1)
    return np.asarray(im)

def lerp_table(t, y):
    ys = [r[0] for r in t]
    return [float(np.interp(y, ys, [r[i] for r in t])) for i in range(1, len(t[0]))]

BONES = ['hips', 'spine', 'chest', 'head', 'uarmR', 'farmR', 'handR', 'uarmL', 'farmL', 'handL', 'thighR', 'shinR', 'footR', 'thighL', 'shinL', 'footL']
B = {n: i for i, n in enumerate(BONES)}
def P(x, y, sz=AXIS): return [(x - CX) * S, (FLOOR - y) * S, (AXIS - sz) * S]
JOINTS = {'hips': (None, P(214, 330)), 'spine': ('hips', P(214, 275)), 'chest': ('spine', P(214, 225)), 'head': ('chest', P(214, 135, 160)),
          'uarmR': ('chest', P(128, 200, 165)), 'farmR': ('uarmR', P(86, 298, 172)), 'handR': ('farmR', P(62, 388, 160)),
          'uarmL': ('chest', P(300, 200, 165)), 'farmL': ('uarmL', P(345, 298, 172)), 'handL': ('farmL', P(366, 388, 160)),
          'thighR': ('hips', P(172, 345)), 'shinR': ('thighR', P(152, 510)), 'footR': ('shinR', P(140, 650, 165)),
          'thighL': ('hips', P(256, 345)), 'shinL': ('thighL', P(276, 510)), 'footL': ('shinL', P(292, 650, 165))}

def sm(a, b, x):
    t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)

def chain(py, steps):   # steps: [(y_da, y_a, osso)] in ordine verso il basso
    w = {steps[0][2]: 1.0}
    for (a, b, n) in steps[1:]:
        t = sm(a, b, py); w = {k: v * (1 - t) for k, v in w.items()}; w[n] = w.get(n, 0) + t
    return w

def w_head(px, py): return chain(py, [(0, 0, 'head'), (112, 165, 'chest')])
def w_torso(px, py): return chain(py, [(0, 0, 'chest'), (232, 270, 'spine'), (290, 325, 'hips')])
def w_skirt(px, py):
    k = sm(345, 540, py) * .85; r = sm(250, 180, px); l = sm(178, 248, px)
    return {'hips': 1 - k * (r + l), 'thighR': k * r, 'thighL': k * l}
def w_arm(s): return lambda px, py: chain(py, [(0, 0, 'chest'), (185, 222, 'uarm' + s), (280, 318, 'farm' + s), (374, 396, 'hand' + s)])
def w_leg(s): return lambda px, py: chain(py, [(0, 0, 'thigh' + s), (485, 535, 'shin' + s), (648, 676, 'foot' + s)])

V, UV, SI, SW, IDX = [], [], [], [], []
NS = 26

def uvmap(tile, fu, fv):
    tx, ty, tw, th_ = tile
    return [round((tx + .5 + fu * (tw - 1)) / ATLAS, 5), round(1 - (ty + .5 + fv * (th_ - 1)) / ATLAS, 5)]

def loft(tile, kind, polygon, y0, y1, step, depth, weight, hidden=None, cap=True, power=2.3):
    m = mf & poly(polygon); rows = []
    ys = list(np.arange(y0, y1, step)) + [y1]
    for y in ys:
        if hidden and y < hidden[1]:
            l, r = lerp_table(hidden[0], y); sample = hidden[1]
        else:
            band = m[max(0, int(y) - 2):int(y) + 3].any(0); xs = np.where(band)[0]
            if len(xs) < 2: continue
            l, r, sample = xs[0], xs[-1], y
        rows.append((float(y), float(l), float(r), float(sample)))
    if len(rows) > 4:                                                # profilo liscio: i bordi strappati li fa la trasparenza
        for col in (1, 2):
            v = np.array([r[col] for r in rows]); v = np.convolve(np.pad(v, 2, mode='edge'), np.ones(5) / 5, 'valid')
            rows = [tuple(float(v[i]) if j == col else r[j] for j in range(4)) for i, r in enumerate(rows)]
    if kind == 'arm' and y1 > 380:                                    # l'avambraccio si stringe fino al polso, dove entra la mano (mano.py)
        rows = [(y, (l + r) / 2 - h, (l + r) / 2 + h, q) for y, l, r, q in rows for h in [(r - l) / 2 * (1 - sm(318, 388, y)) + 14.2 * sm(318, 388, y)]]
    base = len(V) // 3
    geo = []
    for y, l, r, _ in rows:
        cx, hw = (l + r) / 2, max(2.0, (r - l) / 2)
        if depth is None: zf, zb = lerp_table([(195, 122, 215), (300, 140, 210), (390, 135, 188), (440, 140, 180)], y); half = min((zb - zf) / 2, hw * (1.05 - .24 * sm(340, 388, y))); zc, hd = (zf + zb) / 2, half
        else: zf, zb = lerp_table(depth, y); zc, hd = (zf + zb) / 2, (zb - zf) / 2
        geo.append((y, cx - hw, cx + hw, zc - hd, zc + hd))
        for k in range(NS + 1):
            th = 2 * math.pi * k / NS - math.pi / 2                 # parte da dietro: la cucitura resta nascosta
            c, s_ = math.cos(th), math.sin(th)
            ex = math.copysign(abs(c) ** (2 / power), c); ez = math.copysign(abs(s_) ** (2 / power), s_)
            px = cx + hw * ex; sz = zc - hd * ez                     # ez>0 = davanti
            V.extend([(px - CX) * S, (FLOOR - y) * S, (AXIS - sz) * S])
            UV.extend(uvmap(tile, k / NS, (y - rows[0][0]) / max(1, rows[-1][0] - rows[0][0])))
            w = sorted(weight(px, y).items(), key=lambda kv: -kv[1])[:4]; tot = sum(v for _, v in w)
            w += [('hips', 0)] * (4 - len(w))
            SI.extend(B[n] for n, _ in w); SW.extend(round(v / tot, 3) for _, v in w)
    bake(tile, geo, kind, power)
    for i in range(len(rows) - 1):
        for k in range(NS):
            a = base + i * (NS + 1) + k; b = a + 1; c_ = a + NS + 1; d = c_ + 1
            IDX.extend([a, c_, b, b, c_, d])
    if cap and rows:                                                  # chiusura in alto
        y, l, r, _ = rows[0]; n = len(V) // 3
        V.extend([((l + r) / 2 - CX) * S, (FLOOR - y + 2) * S, float(np.mean([V[(base + k) * 3 + 2] for k in range(NS)]))])
        UV.extend(uvmap(tile, .25, 0)); SI.extend(SI[base * 4:base * 4 + 4]); SW.extend(SW[base * 4:base * 4 + 4])
        for k in range(NS): IDX.extend([n, base + k, base + k + 1])

loft((4, 4, 504, 180), 'head', [(214, 28), (252, 46), (266, 95), (280, 132), (262, 160), (214, 168), (166, 160), (148, 132), (162, 95), (176, 46)], 31, 160, 4.5,
     [(31, 130, 170), (50, 105, 200), (90, 85, 212), (125, 100, 222), (160, 110, 232)], w_head)
loft((4, 192, 504, 220), 'body', [(165, 130), (265, 130), (305, 155), (348, 198), (305, 238), (294, 305), (133, 305), (128, 240), (98, 185), (110, 158), (150, 138)], 140, 305, 6,
     [(140, 125, 215), (175, 108, 245), (230, 104, 235), (270, 108, 218), (305, 102, 228)], w_torso)
loft((4, 420, 504, 450), 'body', [(132, 296), (296, 296), (312, 360), (336, 480), (350, 600), (345, 642), (214, 628), (82, 615), (78, 590), (105, 480), (126, 360)], 298, 640, 7,
     [(298, 102, 230), (400, 96, 242), (500, 92, 255), (590, 98, 266), (640, 105, 262)], w_skirt, cap=False)
for s, up, low in (('R', [(108, 172), (150, 182), (138, 255), (112, 312), (52, 302), (68, 255), (88, 195)], [(52, 292), (112, 300), (90, 370), (88, 402), (80, 446), (32, 440), (36, 390), (50, 335)]),
                   ('L', [(320, 172), (280, 185), (292, 255), (318, 314), (376, 300), (360, 250), (342, 192)], [(378, 292), (318, 304), (338, 370), (340, 402), (348, 446), (396, 438), (390, 390), (380, 335)])):
    row = 0 if s == 'R' else 1
    loft((772, 4 + row * 320, 248, 140), 'arm', up, 180, 306, 6, None, w_arm(s), power=2.0)
    loft((772, 152 + row * 320, 248, 160), 'arm', low, 298, 388, 5, None, w_arm(s), power=2.0)
for s, pl, inner, outer in (('R', [(122, 560), (178, 560), (174, 640), (170, 702), (98, 702), (112, 650)], 182, 132),
                            ('L', [(250, 560), (306, 560), (316, 650), (322, 702), (256, 702), (254, 640)], 246, 296)):
    lo, hi = min(inner, outer), max(inner, outer)
    loft((516, 4 if s == 'R' else 452, 248, 440), 'leg', pl, 345, 700, 7, [(345, 122, 205), (520, 130, 205), (600, 140, 218), (655, 134, 222), (676, 112, 224), (700, 108, 222)], w_leg(s),
         hidden=([(345, lo, hi), (520, lo - 4, hi - 4) if s == 'R' else (520, lo + 4, hi + 4), (598, 124, 176) if s == 'R' else (598, 252, 306)], 598), power=2.1)

def pale(x0, y0, x1, y1):                                             # resti del fondo chiaro fra gli strappi: stoffa scura presa li' accanto
    t = atlas[y0:y1, x0:x1]; c = t[..., :3]; m = (c.min(2) > 92) & (c.max(2) - c.min(2) < 34)
    m = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))) > 0
    t[..., :3] = bleed(c, ~m, 60)
    soft = np.asarray(Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2)), np.float32); t[m, :3] = soft[m]
pale(4, 660, 508, 870)
Image.fromarray(np.clip(atlas, 0, 255).astype(np.uint8), 'RGBA').save(f'{OUT}/boia.webp', quality=88, method=6, exact=True)
out_v = [round(float(q), 4) for q in V]; out_uv, out_si, out_sw, out_i = UV, SI, SW, IDX

# ---- spada: lama a sezione a rombo dalla foto, impugnatura nell'origine, punta verso -Y
sw = load('spada'); # sagoma tracciata a mano: l'acciaio chiaro si confonde col fondo e la segmentazione lo mangiava
_im = Image.new('1', (sw.shape[1], sw.shape[0])); ImageDraw.Draw(_im).polygon([(x - 30, y - 230) for x, y in [
    (53, 381), (150, 340), (205, 336), (700, 330), (956, 328), (956, 251), (986, 251), (984, 353), (1000, 358), (1234, 361), (1260, 348), (1278, 348), (1291, 362),
    (1291, 397), (1276, 410), (1258, 408), (1236, 397), (1000, 404), (984, 410), (989, 507), (956, 507), (960, 430), (870, 429), (420, 424), (150, 418)]], fill=1)
msw = np.asarray(_im)
cols = np.where(msw.any(0))[0]; x0, x1 = int(cols[0]), int(cols[-1]); rows_ = np.where(msw.any(1))[0]; y0, y1 = int(rows_[0]), int(rows_[-1])
crop = (x0, y0, x1 + 1, y1 + 1)
rim = msw & ~(np.asarray(Image.fromarray((msw * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(25))) > 0)   # l'alone chiaro del fondo lungo il bordo: via
halo = np.asarray(Image.fromarray(((rim & (sw.min(2) > 150)) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))) > 0
rgba = np.dstack((bleed(sw, msw & ~halo, 26), msw * 255))[y0:y1 + 1, x0:x1 + 1]
Image.fromarray(rgba.astype(np.uint8), 'RGBA').save(f'{OUT}/spada.webp', quality=90, method=6, exact=True)
LEN = 1.62; k = LEN / (x1 - x0)
grip_x = x0 + (x1 - x0) * .885; axis_y = float(np.mean(np.where(msw[:, int(grip_x)])[0]))
sv, suv, si = [], [], []
xs_ = sorted(set([int(x) for x in np.linspace(x0, x1, 150)]))
col = []
for x in xs_:
    ys_ = np.where(msw[:, x])[0]
    if not len(ys_): continue
    t, b_ = float(ys_[0]), float(ys_[-1]); f = (x - x0) / (x1 - x0)
    th = .016 if f < .72 else (.022 if f < .78 else .024)
    col.append((x, t, b_, th))
for face in (1, -1):
    base = len(sv) // 3
    for x, t, b_, th in col:
        for y, z in ((t, .002), (axis_y, th), (b_, .002)):
            sv.extend([round((y - axis_y) * k * -1, 4), round((x - grip_x) * k, 4), round(z * face, 4)])
            suv.extend([round((x - x0) / (x1 - x0 + 1), 5), round(1 - (y - y0) / (y1 - y0 + 1), 5)])
    for i in range(len(col) - 1):
        for j in range(2):
            a = base + i * 3 + j; b2 = a + 1; c2 = a + 3; d = c2 + 1
            si.extend([a, c2, b2, b2, c2, d] if face > 0 else [a, b2, c2, b2, d, c2])

json.dump({'bones': [[n, JOINTS[n][0], [round(v, 4) for v in JOINTS[n][1]]] for n in BONES],
           'body': {'position': out_v, 'uv': out_uv, 'skinIndex': out_si, 'skinWeight': out_sw, 'index': out_i},
           'sword': {'position': sv, 'uv': suv, 'index': si, 'tip': round((x0 - grip_x) * k, 4)}},
          open(f'{OUT}/boia.json', 'w'), separators=(',', ':'))
print('vertici', len(out_v) // 3, 'triangoli', len(out_i) // 3, 'spada', len(si) // 3)
