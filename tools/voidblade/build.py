# The Voidblade realistico dalle viste fotografiche: python3 -I tools/voidblade/build.py
#   -> labs/voidblade/{knight.json,knight.webp,knight_n.webp,knight_e.webp, sword.json,sword.webp,sword_e.webp, mantello.webp}
# Ogni pezzo d'armatura e' un solido a sezioni: larghezza dalla vista di fronte, profondita' da quella di lato, foto proiettate.
# Braccia e gambe vengono raddrizzate (asse dell'arto lungo -Y): cosi' valgono le pose di labs/voidblade/voidblade.js.
import json, math, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__)); SRC = f'{HERE}/src'; OUT = os.path.join(HERE, '../../labs/voidblade')

def load(n): return np.asarray(Image.open(f'{SRC}/{n}.jpg').convert('RGB'), np.float32)

def mask(a, lo=34, floor=None):
    bg = (np.median(a[:, :14], axis=1) + np.median(a[:, -14:], axis=1)) / 2
    fg = (np.abs(a - bg[:, None, :]).sum(2) > lo) | ((a.max(2) - a.min(2) > 34) & (a.sum(2) < 560))
    if floor:   # l'ombra chiara sul pavimento non fa parte di lui
        fg[floor:] &= (a[floor:].sum(2) < 330) | (a[floor:].max(2) - a[floor:].min(2) > 30)
    im = Image.fromarray((fg * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5))
    pad = Image.new('L', (im.width + 2, im.height + 2), 0); pad.paste(im, (1, 1)); ImageDraw.floodfill(pad, (0, 0), 128)
    return np.asarray(pad)[1:-1, 1:-1] != 128

def bleed(a, m, n=40):                   # allarga i colori nel fondo: niente aloni chiari sui bordi
    a, m = a.copy(), m.copy()
    m = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5))) > 0
    for _ in range(n):
        for d, ax in ((1, 0), (-1, 0), (1, 1), (-1, 1)):
            new = ~m & np.roll(m, d, ax); a[new] = np.roll(a, d, ax)[new]; m |= new
    a[~m] = 24
    return a

def sample(img, x, y):                  # lettura bilineare
    h, w = img.shape[:2]
    x = np.clip(x, 0, w - 1.001); y = np.clip(y, 0, h - 1.001)
    x0, y0 = x.astype(int), y.astype(int); fx, fy = (x - x0)[..., None], (y - y0)[..., None]
    return img[y0, x0] * (1 - fx) * (1 - fy) + img[y0, x0 + 1] * fx * (1 - fy) + img[y0 + 1, x0] * (1 - fx) * fy + img[y0 + 1, x0 + 1] * fx * fy

# ---------------------------------------------------------------- atlante
class Atlas:
    def __init__(s, size, high): s.size, s.high = size, high; s.img = np.zeros((high, size, 3), np.float32) + 24; s.x = s.y = s.row = 0
    def alloc(s, w, h):                 # a scaffali, con 4 px di margine
        if s.x + w + 8 > s.size: s.x, s.y, s.row = 0, s.y + s.row, 0
        if s.y + h + 8 > s.high: raise SystemExit(f'atlante pieno: {w}x{h} a y={s.y}')
        t = (s.x + 4, s.y + 4, w, h); s.x += w + 8; s.row = max(s.row, h + 8); return t
    def put(s, t, col):
        x, y, w, h = t; s.img[y - 4:y + h + 4, x - 4:x + w + 4] = np.pad(col, ((4, 4), (4, 4), (0, 0)), mode='edge')
    def uv(s, t, fu, fv):
        x, y, w, h = t; return [round(float((x + .5 + fu * (w - 1)) / s.size), 5), round(float(1 - (y + .5 + fv * (h - 1)) / s.high), 5)]
    def save(s, name, quality=90):
        c = np.clip(s.img, 0, 255)
        Image.fromarray(c.astype(np.uint8)).save(f'{OUT}/{name}.webp', quality=quality, method=6)
        # rilievo: dalle variazioni fini di luce (graffi, incisioni, bordi delle placche)
        lum = c @ np.array([.3, .6, .1]); blur = np.asarray(Image.fromarray(lum.astype(np.uint8)).filter(ImageFilter.GaussianBlur(5)), np.float32)
        h = np.asarray(Image.fromarray(np.clip(128 + (lum - blur) * 1.4, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8)), np.float32) / 255
        dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 3.2; dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * 3.2
        n = np.dstack((-dx, -dy, np.ones_like(dx))); n /= np.linalg.norm(n, axis=2, keepdims=True)
        half = lambda a: Image.fromarray(a.astype(np.uint8)).resize((s.size // 2, s.high // 2), Image.LANCZOS)
        half(n * 127 + 128).save(f'{OUT}/{name}_n.webp', quality=86, method=6)
        # brace: i rossi accesi brillano di luce propria
        r, g, b = c[..., 0], c[..., 1], c[..., 2]; k = np.clip((r - np.maximum(g, b) - 28) / 50, 0, 1) * np.clip((r - 70) / 60, 0, 1)
        half(c * k[..., None]).save(f'{OUT}/{name}_e.webp', quality=86, method=6)

# ---------------------------------------------------------------- un solido a sezioni
def rows_from(m, polygon, y0, y1, step, smooth=2):
    im = Image.new('1', (m.shape[1], m.shape[0])); ImageDraw.Draw(im).polygon(polygon, fill=1); inside = m & np.asarray(im)
    ys = list(np.arange(y0, y1, step)) + [y1]; out = []
    for y in ys:
        xs = np.where(inside[max(0, int(y) - 2):int(y) + 3].any(0))[0]
        if len(xs) < 2: continue
        out.append([float(y), float(xs[0]), float(xs[-1])])
    if len(out) > 4:
        for c in (1, 2):
            v = np.array([r[c] for r in out]); v = np.convolve(np.pad(v, smooth, mode='edge'), np.ones(2 * smooth + 1) / (2 * smooth + 1), 'valid')
            for r, q in zip(out, v): r[c] = float(q)
    return out

def interp(table, y, i): return np.interp(y, [r[0] for r in table], [r[i] for r in table])

class Views:
    """Le tre foto di un personaggio, messe in scala sulla vista di fronte."""
    def __init__(s, front, back, side, cx, floor, scale, axis):
        s.front, s.back, s.side = load(front), load(back), load(side) if side else None
        s.mf = mask(s.front, floor=floor - 90); s.mb = mask(s.back, floor=floor - 90); s.ms = mask(s.side, floor=floor - 90) if side else None
        s.cx, s.floor, s.S, s.axis = cx, floor, scale, axis
        box = lambda m: (np.where(m.any(1))[0][[0, -1]], np.where(m.any(0))[0][[0, -1]])
        (s.fy, _), (s.by, bx) = box(s.mf), box(s.mb); s.bcx = float((bx[0] + bx[1]) / 2)
        if side: s.sy = box(s.ms)[0]
        s.pf, s.pb = bleed(s.front, s.mf), bleed(s.back, s.mb)
        if side: s.ps = bleed(s.side, s.ms)
    def yb(s, y): return s.by[0] + (y - s.fy[0]) * (s.by[1] - s.by[0]) / (s.fy[1] - s.fy[0])
    def ys(s, y): return s.sy[0] + (y - s.fy[0]) * (s.sy[1] - s.sy[0]) / (s.fy[1] - s.fy[0])
    def world(s, x, y, z=0.): return np.array([(x - s.cx) * s.S, (s.floor - y) * s.S, z])

def solid(V, atlas, rows, depth, sides='wrap', power=2.3, ns=30):
    """rows = [y, sinistra, destra] in pixel di fronte; depth = [y, davanti, dietro] in pixel di lato (o in metri se sides='m')."""
    y = np.array([r[0] for r in rows]); l = np.array([r[1] for r in rows]); r = np.array([r[2] for r in rows])
    if sides == 'm': zf, zb = interp(depth, y, 1), interp(depth, y, 2)
    else: zf, zb = (V.axis - interp(depth, y, 1)) * V.S, (V.axis - interp(depth, y, 2)) * V.S
    cx, hw = (l + r) / 2, np.maximum(1.5, (r - l) / 2)
    th = 2 * math.pi * np.linspace(0, 1, ns + 1) - math.pi / 2          # la cucitura sta dietro
    c, sn = np.cos(th), np.sin(th)
    ex = np.sign(c) * np.abs(c) ** (2 / power); ez = np.sign(sn) * np.abs(sn) ** (2 / power)
    X = (cx[:, None] + hw[:, None] * ex[None, :] - V.cx) * V.S
    Y = np.repeat(((V.floor - y) * V.S)[:, None], ns + 1, 1)
    Z = ((zf + zb) / 2)[:, None] + ((zf - zb) / 2)[:, None] * ez[None, :]
    # tessera: tanti pixel quanti ne servono al giro
    tw = int(min(760, max(48, np.max(hw) * 4.4))); th_ = int(max(24, y[-1] - y[0]))
    t = atlas.alloc(tw, th_)
    py = np.linspace(y[0], y[-1], th_)[:, None] * np.ones((1, tw))
    L, R = np.interp(py, y, l), np.interp(py, y, r)
    a = 2 * math.pi * np.linspace(0, 1, tw)[None, :] * np.ones((th_, 1)) - math.pi / 2
    C, Sn = np.cos(a), np.sin(a); Ex = np.sign(C) * np.abs(C) ** (2 / power)
    CX, HW = (L + R) / 2, (R - L) / 2
    wrap = sides == 'wrap' or sides == 'm'
    squeeze = .94 - (.3 * np.abs(C) ** 3 if wrap else .04)             # sui fianchi si legge un po' piu' all'interno: niente strisce tirate
    fu = CX + HW * Ex * squeeze
    front = sample(V.pf, fu, py); back = sample(V.pb, V.bcx - (fu - V.cx), V.yb(py))
    if wrap:
        k = np.clip(Sn * 2.2 + .5, 0, 1)[..., None]; col = front * k + back * (1 - k)
    else:
        ZF = np.interp(py, y, zf); ZB = np.interp(py, y, zb); Ez = np.sign(Sn) * np.abs(Sn) ** (2 / power)
        z = (ZF + ZB) / 2 + (ZF - ZB) / 2 * Ez
        sx = V.axis - z / V.S
        lo, hi = V.axis - ZF / V.S, V.axis - ZB / V.S
        sx = np.clip(sx, lo + 5, np.maximum(lo + 5, hi - 5))
        side = sample(V.ps, sx, V.ys(py))
        wf = np.maximum(Sn, 0) ** 5; wb = np.maximum(-Sn, 0) ** 5; ws = np.abs(C) ** 5 * 1.3 + 1e-4
        col = (front * wf[..., None] + back * wb[..., None] + side * ws[..., None]) / (wf + wb + ws)[..., None]
    atlas.put(t, col)
    pos, uv, idx = [], [], []
    for i in range(len(rows)):
        for k in range(ns + 1):
            pos.append([X[i, k], Y[i, k], Z[i, k]]); uv.append(atlas.uv(t, k / ns, (y[i] - y[0]) / max(1e-6, y[-1] - y[0])))
    for i in range(len(rows) - 1):
        for k in range(ns):
            a0 = i * (ns + 1) + k; b = a0 + 1; c0 = a0 + ns + 1; d = c0 + 1
            idx += [a0, b, c0, b, d, c0]
    for row, sign, fv in ((0, 1, 0), (len(rows) - 1, -1, 1)):            # tappi
        n = len(pos); pos.append([float(X[row, :-1].mean()), float(Y[row, 0] + sign * .012), float(Z[row, :-1].mean())]); uv.append(atlas.uv(t, .25, fv))
        base = row * (ns + 1)
        for k in range(ns): idx += ([n, base + k + 1, base + k] if sign > 0 else [n, base + k, base + k + 1])
    return {'p': np.array(pos), 'uv': uv, 'i': idx}

def rot_to_down(v):                      # la rotazione che porta la direzione v sull'asse -Y
    v = v / np.linalg.norm(v); d = np.array([0., -1, 0]); k = np.cross(v, d); c = float(v @ d)
    K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)

def quat_of(R):
    w = math.sqrt(max(0, 1 + R[0, 0] + R[1, 1] + R[2, 2])) / 2
    return [round(float((R[2, 1] - R[1, 2]) / (4 * w)), 5), round(float((R[0, 2] - R[2, 0]) / (4 * w)), 5), round(float((R[1, 0] - R[0, 1]) / (4 * w)), 5), round(float(w), 5)]

def pack(geo, origin, R):
    p = (geo['p'] - origin) @ R.T
    return {'position': [round(float(q), 4) for q in p.ravel()], 'uv': [q for u in geo['uv'] for q in u], 'index': geo['i']}

# ================================================================ cavaliere
def knight():
    CX, FLOOR = 417, 1196; S = 1.90 / (FLOOR - 77)
    V = Views('cavaliere_fronte', 'cavaliere_retro', 'cavaliere_lato', CX, FLOOR, S, 430)
    atlas = Atlas(2048, 1024)
    # l'occhio visto di lato, proiettato sul fianco dell'elmo, di fronte sembrava un terzo occhio: attenuato
    zone = V.ps[120:215]; hot = np.clip((zone[..., 0] - zone[..., 1:].max(2) - 25) / 40, 0, 1)[..., None]
    V.ps[120:215] = zone * (1 - hot * .72)
    mir = lambda poly: [(2 * CX - x, y) for x, y in poly]
    J = lambda x, y, z=0.: V.world(x, y, z)
    joints = {'hips': J(CX, 607), 'spine': J(CX, 537), 'chest': J(CX, 432), 'neck': J(CX, 272), 'head': J(CX, 232, .01)}
    photo = {}                            # giunti come stanno nella foto (braccia e gambe aperte)
    for k, s in (('R', 1), ('L', -1)):
        px = lambda x: CX - (CX - x) * s
        photo['shoulder' + k] = J(px(278), 322, -.03); photo['elbow' + k] = J(px(224), 468, -.075); photo['hand' + k] = J(px(176), 672, -.005)
        photo['thigh' + k] = J(px(358), 640); photo['knee' + k] = J(px(328), 880, -.02); photo['foot' + k] = J(px(306), 1118, -.04)
    lens = {}
    for a, b, c in (('shoulder', 'elbow', 'hand'), ('thigh', 'knee', 'foot')):
        lens[a] = float(np.linalg.norm(photo[b + 'R'] - photo[a + 'R'])); lens[b] = float(np.linalg.norm(photo[c + 'R'] - photo[b + 'R']))
    fix = {}
    for k in 'RL':
        for a, b, c in (('shoulder', 'elbow', 'hand'), ('thigh', 'knee', 'foot')):
            fix[a + k] = rot_to_down(photo[b + k] - photo[a + k]); fix[b + k] = rot_to_down(photo[c + k] - photo[b + k])
    parts = []
    def part(name, bone, origin, rows, depth, R=np.eye(3), **kw):
        parts.append({'name': name, 'bone': bone, **pack(solid(V, atlas, rows, depth, **kw), origin, R)})

    helm = [(417, 77), (448, 86), (470, 110), (480, 140), (492, 165), (490, 215), (474, 244), (446, 262), (417, 270), (388, 262), (360, 244), (344, 215), (342, 165), (354, 140), (364, 110), (386, 86)]
    part('elmo', 'head', joints['head'], rows_from(V.mf, helm, 79, 268, 5, 1),
         [(78, 392, 440), (92, 350, 472), (120, 335, 486), (165, 328, 492), (205, 336, 476), (240, 346, 458), (270, 362, 430)], sides='side', power=2.15, ns=34)
    part('gorgiera', 'neck', joints['neck'], rows_from(V.mf, [(372, 225), (462, 225), (482, 300), (352, 300)], 228, 296, 6), [(228, 372, 462), (296, 362, 478)], power=2.2)
    part('petto', 'chest', joints['chest'], rows_from(V.mf, [(352, 258), (482, 258), (524, 288), (542, 345), (524, 420), (522, 478), (312, 478), (310, 420), (292, 345), (310, 288)], 262, 476, 5),
         [(262, 374, 468), (295, 348, 500), (355, 324, 506), (415, 318, 498), (450, 326, 486), (478, 336, 474)], power=2.7, ns=40)
    part('addome', 'spine', joints['spine'], rows_from(V.mf, [(320, 440), (514, 440), (500, 500), (512, 590), (322, 590), (334, 500)], 448, 586, 5),
         [(448, 334, 478), (500, 338, 466), (545, 330, 482), (586, 332, 498)], power=2.5, ns=36)
    part('bacino', 'hips', joints['hips'], rows_from(V.mf, [(326, 548), (508, 548), (522, 640), (458, 706), (376, 706), (312, 640)], 550, 704, 5),
         [(550, 332, 486), (600, 338, 508), (650, 348, 520), (704, 370, 496)], power=2.3, ns=36)
    # falda centrale davanti: una placca sottile a punta
    part('falda', 'hips', joints['hips'], rows_from(V.mf, [(368, 585), (466, 585), (466, 655), (417, 700), (368, 655)], 590, 697, 5, 1),
         [(590, 318, 372), (697, 340, 380)], power=2.6, ns=20)
    for k, m in (('R', lambda p: p), ('L', mir)):
        O = lambda n: photo[n + k]
        # spallaccio: resta sul petto e segue solo in parte il braccio
        part('spallaccio' + k, 'pauldron' + k, O('shoulder'), rows_from(V.mf, m([(292, 230), (308, 262), (330, 292), (334, 335), (320, 366), (292, 372), (246, 366), (204, 362), (214, 325), (240, 292), (274, 270)]), 232, 366, 5),
             [(232, 440, 480), (262, 396, 526), (300, 372, 548), (366, 378, 552)], sides='side', power=2.3, ns=32)
        part('lamelle' + k, 'pauldron' + k, O('shoulder'), rows_from(V.mf, m([(224, 356), (306, 356), (284, 400), (262, 446), (205, 440), (210, 398)]), 358, 440, 4),
             [(358, 414, 520), (440, 432, 514)], sides='side', power=2.4, ns=28)
        part('braccio' + k, 'shoulder' + k, O('shoulder'), rows_from(V.mf, m([(262, 330), (308, 352), (304, 420), (268, 482), (210, 466), (222, 414), (240, 360)]), 334, 478, 6),
             [(334, 424, 522), (420, 430, 516), (478, 436, 524)], R=fix['shoulder' + k], sides='side', power=2.0, ns=26)
        part('avambraccio' + k, 'elbow' + k, O('elbow'), rows_from(V.mf, m([(222, 446), (280, 484), (270, 525), (222, 598), (212, 646), (142, 634), (156, 556), (176, 482)]), 448, 640, 5),
             [(448, 448, 522), (480, 438, 546), (540, 418, 520), (600, 400, 486), (640, 398, 462)], R=fix['elbow' + k], sides='side', power=2.2, ns=30)
        part('coscia' + k, 'thigh' + k, O('thigh'), rows_from(V.mf, m([(330, 630), (416, 704), (408, 770), (390, 872), (298, 872), (290, 780), (298, 690)]), 636, 868, 6),
             [(636, 362, 492), (700, 352, 504), (780, 358, 498), (868, 358, 478)], R=fix['thigh' + k], sides='side', power=2.2, ns=30)
        part('tasso' + k, 'tasset' + k, O('thigh'), rows_from(V.mf, m([(346, 556), (300, 540), (284, 600), (266, 745), (300, 728), (352, 660), (362, 590)]), 552, 742, 5, 1),
             [(552, 362, 488), (640, 352, 516), (742, 372, 490)], sides='side', power=2.4, ns=24)
        part('gamba' + k, 'knee' + k, O('knee'), rows_from(V.mf, m([(296, 852), (388, 856), (372, 905), (362, 1000), (356, 1080), (350, 1132), (276, 1132), (288, 1048), (282, 960), (284, 890)]), 858, 1128, 6),
             [(858, 362, 476), (905, 356, 470), (945, 390, 516), (1000, 398, 518), (1060, 404, 500), (1128, 398, 508)], R=fix['knee' + k], sides='side', power=2.2, ns=30)
        part('ginocchio' + k, 'knee' + k, O('knee'), rows_from(V.mf, m([(330, 825), (374, 855), (384, 890), (368, 935), (332, 955), (292, 930), (276, 886), (290, 852)]), 830, 952, 4, 1),
             [(830, 380, 440), (870, 352, 462), (910, 356, 462), (952, 396, 436)], R=fix['knee' + k], sides='side', power=2.4, ns=26)
        part('stivale' + k, 'foot' + k, O('foot'), rows_from(V.mf, m([(276, 1096), (352, 1096), (358, 1150), (346, 1188), (300, 1198), (252, 1182), (256, 1150), (276, 1122)]), 1100, 1194, 4, 1),
             [(1100, 402, 506), (1128, 388, 514), (1150, 344, 518), (1172, 322, 518), (1194, 330, 510)], R=fix['foot' + k] if 'foot' + k in fix else np.eye(3), sides='side', power=2.4, ns=28)
    atlas.save('knight')
    # scheletro a riposo: braccia e gambe dritte
    rest = {n: joints[n] for n in ('hips', 'spine', 'chest', 'neck', 'head')}
    for k in 'RL':
        rest['shoulder' + k] = photo['shoulder' + k]; rest['elbow' + k] = rest['shoulder' + k] - [0, lens['shoulder'], 0]; rest['hand' + k] = rest['elbow' + k] - [0, lens['elbow'], 0]
        rest['thigh' + k] = photo['thigh' + k]; rest['knee' + k] = rest['thigh' + k] - [0, lens['thigh'], 0]; rest['foot' + k] = rest['knee' + k] - [0, lens['knee'], 0]
    for a in ('shoulder', 'thigh'):
        pass
    json.dump({'rest': {n: [round(float(q), 4) for q in p] for n, p in rest.items()},
               'fix': {n: quat_of(R) for n, R in fix.items()},
               'ankle': round(float(photo['footR'][1]), 4), 'parts': parts}, open(f'{OUT}/knight.json', 'w'), separators=(',', ':'))
    print('cavaliere: triangoli', sum(len(p['index']) for p in parts) // 3, 'pezzi', len(parts), 'atlante usato fino a', atlas.y + atlas.row)

# ================================================================ spada
def blade():
    a = load('spada'); m = mask(a, lo=40)
    # l'alone rosso sfumato attorno alla guardia non e' metallo: via i rosa chiari
    glow = (a[..., 0] > 150) & (a[..., 1] > 110) & (a[..., 2] > 100)
    m &= ~(glow & (a.sum(2) > 480))
    # il buco nero dipinto si toglie (lo ricostruisce voidblade.js in 3D): disco e anello, punte di luce sopra e sotto,
    # alone rosa attorno alla guardia e schegge che galleggiano. Restano le due meta' di metallo: lama e impugnatura
    yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]; dist = np.hypot(xx - 909, yy - 379)
    # l'ombra chiara sul fondale non e' metallo: via i chiari smorti che toccano il fondo (i riflessi dentro la lama restano)
    pale, _ = ndimage.label((a.sum(2) > 385) & (a.max(2) - a.min(2) < 62) & m)
    m &= ~np.isin(pale, np.setdiff1d(np.unique(pale[ndimage.binary_dilation(~m, iterations=2)]), [0]))
    m &= dist > 69
    m &= ~((xx > 866) & (xx < 938) & (np.abs(yy - 379) > 55))
    m &= ~((dist < 135) & (a[..., 0] > 150) & (a[..., 1] > 88) & (a[..., 0] - a[..., 1] > 26))
    m = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(3))) > 0
    lab, n = ndimage.label(m); sizes = ndimage.sum(m, lab, range(1, n + 1)); m = ndimage.binary_fill_holes(np.isin(lab, 1 + np.argsort(sizes)[-2:]))
    # la spada e' simmetrica: quel che resta solo da una parte dell'asse e' ombra
    twice = 2 * 379                      # l'asse passa per il centro del buco (l'ombra sta tutta sotto)
    mirror = np.zeros_like(m); rows = np.arange(m.shape[0]); ok = (twice - rows >= 0) & (twice - rows < m.shape[0]); mirror[rows[ok]] = m[(twice - rows)[ok]]
    m &= mirror | (np.arange(m.shape[0])[:, None] < 379)
    m = ndimage.binary_opening(m, iterations=1)
    cols = np.where(m.sum(0) > 2)[0]; x0, x1 = int(cols[0]), int(cols[-1]); rr = np.where(m.any(1))[0]; y0, y1 = int(rr[0]), int(rr[-1])
    col = bleed(a, m, 30)[y0:y1 + 1, x0:x1 + 1]; al = (m * 255)[y0:y1 + 1, x0:x1 + 1]
    Image.fromarray(np.dstack((col, al)).astype(np.uint8), 'RGBA').save(f'{OUT}/sword.webp', quality=92, method=6, exact=True)
    c = a[y0:y1 + 1, x0:x1 + 1]; r, g, b = c[..., 0], c[..., 1], c[..., 2]
    k = np.clip((r - np.maximum(g, b) - 25) / 45, 0, 1) * np.clip((r - 70) / 60, 0, 1)
    Image.fromarray((c * k[..., None] * (al[..., None] > 0)).astype(np.uint8)).save(f'{OUT}/sword_e.webp', quality=88, method=6)
    LEN = 1.36; s = LEN / (x1 - x0)
    gx = 1110; axis = float(np.mean(np.where(m[:, gx])[0])); hx, hy, hr = 909, axis, 36
    W, H = x1 - x0 + 1, y1 - y0 + 1
    pos, uv, idx = [], [], []
    def vert(x, y, t):   # la lama va lungo +Z, il piatto guarda +-X
        pos.extend([round(t, 4), round((axis - y) * s, 4), round((gx - x) * s, 4)]); uv.extend([round((x - x0) / W, 5), round(1 - (y - y0) / H, 5)]); return len(pos) // 3 - 1
    xs = np.arange(x0, x1 + 7, 7)
    cols_ = []
    for x in xs:
        x = int(min(x, x1)); ys = np.where(m[:, x])[0]
        if len(ys) < 1: continue
        cols_.append((x, float(ys[0]), float(ys[-1]) + 1))
    NY = 8
    for face in (1, -1):
        grid = []
        for x, t, b_ in cols_:
            f = (x - x0) / (x1 - x0)
            th = .009 if f < .5 else (.012 if f < .62 else (.022 if f < .8 else .017))
            col_ = []
            for j in range(NY + 1):
                v = j / NY; y = t + (b_ - t) * v
                col_.append(vert(x, y, face * th * (.18 + .82 * (1 - abs(2 * v - 1)))))
            grid.append(col_)
        for i in range(len(grid) - 1):
            for j in range(NY):
                p, q, r2, s2 = grid[i][j], grid[i][j + 1], grid[i + 1][j], grid[i + 1][j + 1]
                idx += [p, q, r2, r2, q, s2] if face > 0 else [p, r2, q, r2, s2, q]
    json.dump({'position': pos, 'uv': uv, 'index': idx, 'tip': round((gx - x0) * s, 4), 'hole': [0, 0, round((gx - hx) * s, 4)], 'holeR': round(hr * s, 4)}, open(f'{OUT}/sword.json', 'w'), separators=(',', ':'))
    print('spada: lunghezza', LEN, 'punta a', round((gx - x0) * s, 3), 'buco a', round((gx - hx) * s, 3))

def cloak():
    a = load('mantello')                  # il telo e' molto piu' scuro del fondo: basta la luminosita' (e l'ombra del fondale resta fuori)
    im = Image.fromarray((((a.sum(2) < 340) | ((a.max(2) - a.min(2) > 22) & (a.sum(2) < 420))) * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(3))
    pad = Image.new('L', (im.width + 2, im.height + 2), 0); pad.paste(im, (1, 1)); ImageDraw.floodfill(pad, (0, 0), 128); m = np.asarray(pad)[1:-1, 1:-1] != 128
    rr = np.where(m.any(1))[0]; cc = np.where(m.any(0))[0]; box = (slice(rr[0], rr[-1] + 1), slice(cc[0], cc[-1] + 1))
    col = bleed(a, m, 24)[box]; al = (m * 255)[box]
    im = Image.fromarray(np.dstack((col, al)).astype(np.uint8), 'RGBA'); im.thumbnail((768, 1024), Image.LANCZOS)
    im.save(f'{OUT}/mantello.webp', quality=90, method=6, exact=True)
    print('mantello', im.size)

# ================================================================ avatar
def avatar():
    CX, FLOOR, S = 432, 1116, .0038
    V = Views('avatar_fronte', 'avatar_retro', None, CX, FLOOR, S, 0)
    atlas = Atlas(2048, 1024)
    G = lambda pts: [(x / 1.25, y / 1.25) for x, y in pts]      # punti letti sulla griglia ingrandita 1.25
    mir = lambda pts: [(2 * CX - x, y) for x, y in pts]
    J = lambda x, y, z=0.: V.world(x, y, z)
    photo = {}
    for k, s in (('R', 1), ('L', -1)):
        px = lambda x: CX - (CX - x) * s
        photo['shoulder' + k] = J(px(240), 416); photo['elbow' + k] = J(px(148), 640); photo['hand' + k] = J(px(92), 844)
    fix = {}
    for k in 'RL':
        fix['shoulder' + k] = rot_to_down(photo['elbow' + k] - photo['shoulder' + k]); fix['elbow' + k] = rot_to_down(photo['hand' + k] - photo['elbow' + k])
    lens = [float(np.linalg.norm(photo['elbowR'] - photo['shoulderR'])), float(np.linalg.norm(photo['handR'] - photo['elbowR']))]
    parts = []; O = np.zeros(3)
    def part(name, bone, origin, poly, y0, y1, step, depth, R=np.eye(3), smooth=1, **kw):
        rows = rows_from(V.mf, G(poly), y0 / 1.25, y1 / 1.25, step, smooth)
        parts.append({'name': name, 'bone': bone, **pack(solid(V, atlas, rows, [(a / 1.25, b, c) for a, b, c in depth], sides='m', **kw), origin, R)})
    head_at = J(CX, 330, .1)
    part('elmo', 'head', head_at, [(540,170),(590,195),(630,250),(640,300),(628,345),(625,395),(590,435),(560,462),(520,462),(490,435),(455,395),(452,345),(440,300),(450,250),(490,195)],
         172, 460, 4, [(170,.2,.02),(250,.4,-.14),(330,.44,-.12),(400,.4,-.04),(462,.34,.08)], power=2.15, ns=34)
    horn = [(455,70),(460,100),(442,140),(422,175),(430,212),(452,236),(470,252),(445,292),(420,272),(395,240),(384,195),(400,158),(430,122),(446,92)]
    for k, poly in (('R', horn), ('L', [(1080 - x, y) for x, y in horn])):
        part('corno' + k, 'head', head_at, poly, 76, 288, 3, [(70,.14,.09),(180,.16,.04),(290,.14,.0)], ns=12, power=2.0)
    part('collo', 'torso', O, [(455,400),(625,400),(665,500),(415,500)], 405, 500, 6, [(400,.16,-.1),(500,.22,-.18)], ns=24, power=2.2)
    part('petto', 'torso', O, [(462,428),(618,428),(704,458),(722,520),(745,570),(750,650),(738,770),(690,865),(690,960),(390,960),(390,865),(342,770),(330,650),(335,570),(358,520),(376,458)],
         434, 958, 7, [(428,.2,-.22),(540,.4,-.32),(660,.42,-.3),(780,.34,-.24),(880,.26,-.2),(960,.24,-.19)], power=2.5, ns=44)
    part('ventre', 'torso', O, [(392,900),(688,900),(718,1045),(690,1135),(390,1135),(362,1045)], 910, 1130, 8, [(900,.24,-.19),(1020,.22,-.18),(1130,.14,-.12)], ns=36)
    shoulder = [(345,372),(376,382),(392,450),(388,545),(340,592),(255,602),(228,690),(163,688),(180,620),(158,575),(200,505),(225,458),(272,438),(330,410)]
    upper = [(262,520),(345,575),(322,700),(272,805),(215,870),(128,822),(148,755),(186,650),(222,575)]
    fore = [(135,755),(258,820),(232,932),(170,1048),(68,1062),(88,940),(108,840)]
    for k, m in (('R', lambda p: p), ('L', lambda p: [(1080 - x, y) for x, y in p])):
        part('spallaccio' + k, 'pauldron' + k, photo['shoulder' + k], m(shoulder), 376, 690, 5, [(372,.14,-.14),(450,.3,-.28),(580,.32,-.3),(690,.2,-.2)], ns=32, power=2.2)
        part('braccio' + k, 'shoulder' + k, photo['shoulder' + k], m(upper), 525, 845, 7, [(520,.2,-.2),(660,.19,-.19),(850,.13,-.13)], R=fix['shoulder' + k], ns=28, power=2.0)
        part('avambraccio' + k, 'elbow' + k, photo['elbow' + k], m(fore), 765, 1058, 6, [(760,.12,-.12),(900,.15,-.15),(1060,.1,-.1)], R=fix['elbow' + k], ns=28, power=2.0)
    atlas.save('avatar', quality=88)
    # frange della vita e mano ad artigli: lamine ritagliate
    def card(name, img, m, box, size=None):
        x0, y0, x1, y1 = [int(v / 1.25) for v in box]
        col = bleed(img, m, 10)[y0:y1, x0:x1]; al = (m * 255)[y0:y1, x0:x1]
        im = Image.fromarray(np.dstack((col, al)).astype(np.uint8), 'RGBA')
        if size: im.thumbnail(size, Image.LANCZOS)
        im.save(f'{OUT}/{name}.webp', quality=90, method=6, exact=True)
        return [round((x0 - CX) * S, 4), round((FLOOR - y1) * S, 4), round((x1 - CX) * S, 4), round((FLOOR - y0) * S, 4)]
    rags = card('avatar_frange', V.front, V.mf, (392, 975, 692, 1405))
    card('avatar_frange_r', V.back, V.mb, (392, 975, 692, 1405))
    # la mano: solo cio' che sta sotto il polso
    cut = Image.new('1', (V.front.shape[1], V.front.shape[0])); ImageDraw.Draw(cut).polygon(G([(72,1045),(172,1042),(232,1180),(232,1305),(60,1305),(58,1150)]), fill=1)
    claw = card('avatar_artiglio', V.front, V.mf & np.asarray(cut), (55, 1040, 235, 1305))
    wrist = J(92, 844)
    json.dump({'lens': [round(v, 4) for v in lens], 'shoulder': [round(float(q), 4) for q in photo['shoulderL']], 'head': [round(float(q), 4) for q in head_at],
               'fix': {n: quat_of(R) for n, R in fix.items()}, 'core': [0, round((FLOOR - 508) * S, 4), .4], 'coreR': round(31 * S, 4),
               'rags': rags, 'claw': [round(claw[0] - float(wrist[0]), 4), round(claw[1] - float(wrist[1]), 4), round(claw[2] - float(wrist[0]), 4), round(claw[3] - float(wrist[1]), 4)],
               'parts': parts}, open(f'{OUT}/avatar.json', 'w'), separators=(',', ':'))
    print('avatar: triangoli', sum(len(p['index']) for p in parts) // 3, 'bracci', [round(v, 2) for v in lens], 'atlante fino a', atlas.y + atlas.row)

def mail():                       # sotto le giunture, ripetibili (specchiate): maglia di ferro e muscoli
    for name, src, (x0, y0, x1, y1) in (('maglia', 'cavaliere_fronte', (250, 420, 282, 452)), ('carne', 'avatar_fronte', (170, 500, 215, 560))):
        a = load(src)[y0:y1, x0:x1]
        a = np.concatenate((a, a[:, ::-1]), 1); a = np.concatenate((a, a[::-1]), 0)
        Image.fromarray(a.astype(np.uint8)).resize((128, 128), Image.LANCZOS).save(f'{OUT}/{name}.webp', quality=90, method=6)

knight(); blade(); cloak(); avatar(); mail()
