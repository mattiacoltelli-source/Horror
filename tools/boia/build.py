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
W = front.shape[1] + side.shape[1] + back.shape[1]; H = front.shape[0]
atlas = np.concatenate([np.dstack((bleed(a, m), m * 255)) for a, m in ((front, mf), (side, ms), (back, mb))], axis=1)
os.makedirs(OUT, exist_ok=True)
Image.fromarray(atlas.astype(np.uint8), 'RGBA').save(f'{OUT}/boia.webp', quality=88, method=6, exact=True)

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
WRAP = {}   # vertice -> (u avvolta attorno al corpo, bordo sinistro, bordo destro)
NS = 26

def loft(polygon, y0, y1, step, depth, weight, sides=False, hidden=None, cap=True, power=2.3):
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
    base = len(V) // 3
    for y, l, r, sample in rows:
        cx, hw = (l + r) / 2, max(2.0, (r - l) / 2)
        if depth is None: zf, zb = lerp_table([(195, 122, 215), (300, 140, 210), (390, 135, 188), (440, 140, 180)], y); half = min((zb - zf) / 2, hw * 1.05); zc, hd = (zf + zb) / 2, half
        else: zf, zb = lerp_table(depth, y); zc, hd = (zf + zb) / 2, (zb - zf) / 2
        for k in range(NS + 1):
            th = 2 * math.pi * k / NS - math.pi / 2                 # parte da dietro: la cucitura resta nascosta
            c, s_ = math.cos(th), math.sin(th)
            ex = math.copysign(abs(c) ** (2 / power), c); ez = math.copysign(abs(s_) ** (2 / power), s_)
            px = cx + hw * ex; sz = zc - hd * ez                     # ez>0 = davanti
            WRAP[len(V) // 3] = (cx + hw * math.atan2(c, abs(s_)) / (math.pi / 2), cx - hw, cx + hw)   # passo uniforme: i fianchi non si stirano
            V.extend([(px - CX) * S, (FLOOR - y) * S, (AXIS - sz) * S])
            w = sorted(weight(px, y).items(), key=lambda kv: -kv[1])[:4]; tot = sum(v for _, v in w)
            w += [('hips', 0)] * (4 - len(w))
            SI.extend(B[n] for n, _ in w); SW.extend(round(v / tot, 3) for _, v in w)
    for i in range(len(rows) - 1):
        for k in range(NS):
            a = base + i * (NS + 1) + k; b = a + 1; c_ = a + NS + 1; d = c_ + 1
            IDX.append((a, c_, b, i, k, rows, sides, cx)); IDX.append((b, c_, d, i, k, rows, sides, cx))
    if cap and rows:                                                  # chiusura in alto
        y, l, r, _ = rows[0]; n = len(V) // 3
        V.extend([((l + r) / 2 - CX) * S, (FLOOR - y + 2) * S, float(np.mean([V[(base + k) * 3 + 2] for k in range(NS)]))])
        SI.extend(SI[base * 4:base * 4 + 4]); SW.extend(SW[base * 4:base * 4 + 4])
        for k in range(NS): IDX.append((n, base + k, base + k + 1, 0, k, rows, sides, (l + r) / 2))

loft([(214, 28), (252, 46), (266, 95), (280, 132), (262, 160), (214, 168), (166, 160), (148, 132), (162, 95), (176, 46)], 31, 160, 4.5,
     [(31, 130, 170), (50, 105, 200), (90, 85, 212), (125, 100, 222), (160, 110, 232)], w_head, sides=True)
loft([(165, 130), (265, 130), (305, 155), (348, 198), (305, 238), (294, 305), (133, 305), (128, 240), (98, 185), (110, 158), (150, 138)], 140, 305, 6,
     [(140, 125, 215), (175, 108, 245), (230, 104, 235), (270, 108, 218), (305, 102, 228)], w_torso)
loft([(132, 296), (296, 296), (312, 360), (336, 480), (350, 600), (345, 642), (214, 628), (82, 615), (78, 590), (105, 480), (126, 360)], 298, 640, 7,
     [(298, 102, 230), (400, 96, 242), (500, 92, 255), (590, 98, 266), (640, 105, 262)], w_skirt, cap=False)
for s, up, low in (('R', [(108, 172), (150, 182), (138, 255), (112, 312), (52, 302), (68, 255), (88, 195)], [(52, 292), (112, 300), (90, 370), (88, 402), (80, 446), (32, 440), (36, 390), (50, 335)]),
                   ('L', [(320, 172), (280, 185), (292, 255), (318, 314), (376, 300), (360, 250), (342, 192)], [(378, 292), (318, 304), (338, 370), (340, 402), (348, 446), (396, 438), (390, 390), (380, 335)])):
    loft(up, 180, 306, 6, None, w_arm(s), sides=True, power=2.0)
    loft(low, 298, 440, 5, None, w_arm(s), sides=True, power=2.0)
for s, pl, inner, outer in (('R', [(122, 560), (178, 560), (174, 640), (170, 702), (98, 702), (112, 650)], 182, 132),
                            ('L', [(250, 560), (306, 560), (316, 650), (322, 702), (256, 702), (254, 640)], 246, 296)):
    lo, hi = min(inner, outer), max(inner, outer)
    loft(pl, 345, 700, 7, [(345, 122, 205), (520, 130, 205), (600, 140, 218), (655, 134, 222), (676, 112, 224), (700, 108, 222)], w_leg(s),
         hidden=([(345, lo, hi), (520, lo - 4, hi - 4) if s == 'R' else (520, lo + 4, hi + 4), (598, 124, 176) if s == 'R' else (598, 252, 306)], 598), power=2.1)

# UV: ogni triangolo prende la vista che guarda (fronte, retro; il lato solo dove non e' coperto dal braccio)
pos = np.array(V).reshape(-1, 3); out_v, out_uv, out_si, out_sw, out_i, cache = [], [], [], [], [], {}
for a, b, c, i, k, rows, sides, cx in IDX:
    th = 2 * math.pi * (k + .5) / NS - math.pi / 2; facing, lateral = math.sin(th), math.cos(th)
    view = 'front' if facing >= 0 else 'back'
    if sides and abs(lateral) > .72: view = 'side'
    tri = []
    for v in (a, b, c):
        key = (v, view)
        if key not in cache:
            x, y, z = pos[v]; px = x / S + CX; py = FLOOR - y / S; sz = AXIS - z / S
            yy = min(H - 2, max(1, py))
            m, off = {'front': (mf, 0), 'side': (ms, front.shape[1]), 'back': (mb, front.shape[1] + side.shape[1])}[view]
            au, l, r = WRAP.get(v, (px, px - 3, px + 3))
            if view == 'side': u = sz
            else:
                au = (l + r) / 2 + (au - (l + r) / 2) * .86   # i margini della foto (catene, chiavi, fondo) restano fuori
                u = min(max(au, l + 2), max(l + 2, r - 2))
                if view == 'back': u = BCX - (u - CX)
            u = min(m.shape[1] - 2, max(1, u))
            cache[key] = len(out_v) // 3
            out_v.extend(round(float(q), 4) for q in pos[v]); out_uv.extend([round((off + u) / W, 5), round(1 - yy / H, 5)])
            out_si.extend(SI[v * 4:v * 4 + 4]); out_sw.extend(SW[v * 4:v * 4 + 4])
        tri.append(cache[key])
    out_i.extend(tri)

# ---- spada: lama a sezione a rombo dalla foto, impugnatura nell'origine, punta verso -Y
sw = load('spada'); # sagoma tracciata a mano: l'acciaio chiaro si confonde col fondo e la segmentazione lo mangiava
_im = Image.new('1', (sw.shape[1], sw.shape[0])); ImageDraw.Draw(_im).polygon([(x - 30, y - 230) for x, y in [
    (53, 381), (150, 340), (205, 336), (700, 330), (956, 328), (956, 251), (986, 251), (984, 353), (1000, 358), (1234, 361), (1260, 348), (1278, 348), (1291, 362),
    (1291, 397), (1276, 410), (1258, 408), (1236, 397), (1000, 404), (984, 410), (989, 507), (956, 507), (960, 430), (870, 429), (420, 424), (150, 418)]], fill=1)
msw = np.asarray(_im)
cols = np.where(msw.any(0))[0]; x0, x1 = int(cols[0]), int(cols[-1]); rows_ = np.where(msw.any(1))[0]; y0, y1 = int(rows_[0]), int(rows_[-1])
crop = (x0, y0, x1 + 1, y1 + 1)
rgba = np.dstack((bleed(sw, msw, 6), msw * 255))[y0:y1 + 1, x0:x1 + 1]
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
