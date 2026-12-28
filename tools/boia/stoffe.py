# Le stoffe del boia: python3 tools/boia/stoffe.py  ->  js/world/boia/{stoffe.json,stoffe.webp}   (rifa' anche build.py)
# Strati di stoffa veri sopra il corpo: grembiule con la fodera scura, falde ai lati e dietro, mantella doppia sulle spalle, pezza del mantello.
# I bordi strappati sono disegnati come campo di distanza nella trasparenza: restano netti anche da vicino.
import json, math
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from build import front, side, back, body_side, mf, ms, mb, mbs, bleed, sample, lerp_table, w_skirt, P, B, S, CX, BCX, AXIS, OUT, atlas

W, H = 2048, 1024
rng = np.random.default_rng(11); img = np.zeros((H, W, 4), np.float32); img[..., :3] = (52, 47, 37)
TAU = 2 * math.pi
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def shape(m, p): im = Image.new('1', m.shape[::-1]); ImageDraw.Draw(im).polygon(p, fill=1); return np.asarray(im)
poly = lambda p: shape(mf, p)
tri = lambda v, n: np.abs(np.mod(v, 2 * n) - n)                       # ripetizione a specchio
def noise(shape, sig): n = ndimage.gaussian_filter(rng.standard_normal(shape), sig, mode='wrap'); return n / n.std()

# ---- strappi
def teeth(n, length, w0, w1, amp, notch):                            # lembi appuntiti: larghezze w0..w1, lunghi fino a amp, tagli profondi fino a notch
    x = np.arange(n) * length / n; out = np.zeros(n); a = 0
    while a < length:
        w = rng.uniform(w0, w1); w = length - a if length - a - w < w0 else w; k = rng.uniform(.2, .8); q = rng.uniform(.55, 1.3)
        i = (x >= a) & (x < a + w); t = (x[i] - a) / w; e = np.where(t < k, t / k, (1 - t) / (1 - k)); L = amp * rng.random() ** 1.4; g = notch * rng.random() ** 2
        out[i] = (L + g) * e ** q - g; a += w
    return out
def ragged(base, length, big=1, slit=1):                             # bordo in pixel della foto; base = altezza media lungo il giro
    n = len(base); h = base + big * teeth(n, length, 14, 34, 30, 16) + big * teeth(n, length, 4, 11, 11, 5) + teeth(n, length, 1.2, 3.2, 3.4, 1.2)
    x = np.arange(n) * length / n
    for _ in range(int(slit * length / 42)):
        c, w, d = rng.uniform(0, length), rng.uniform(1.2, 4.2), rng.uniform(12, 46) * slit
        h = np.minimum(h, np.where(np.abs(x - c) < w, h - d * (1 - np.abs(x - c) / w), h))
    return h
def cut(tw, th, length, height, hem, extra=None, holes=0):            # alfa come distanza dal bordo (0.5 = bordo) e distanza in pixel foto; hem in pixel dall'alto
    k = 2; n, m = tw * k, th * k; X, Y = np.meshgrid((np.arange(n) + .5) * length / n, (np.arange(m) + .5) * height / m)
    wob = ndimage.gaussian_filter1d(rng.standard_normal((m, 1)), 9 * k, axis=0); wob = wob / wob.std() * 1.3 + noise((m, n), 5 * k) * .5
    q = np.mod(X + wob, length); keep = Y < np.interp(q, (np.arange(len(hem)) + .5) * length / len(hem), hem, period=length)
    if extra is not None: keep &= extra(X + noise((m, n), 3 * k) * .6, Y + noise((m, n), 4 * k) * .8)
    h2 = np.interp(X[0], (np.arange(len(hem)) + .5) * length / len(hem), hem)
    for _ in range(holes):
        i = rng.integers(n); cx, cy, a, b = X[0, i], h2[i] - rng.uniform(12, 60), rng.uniform(1.2, 3.4), rng.uniform(3, 9)
        keep &= ((X - cx) / a) ** 2 + ((Y - cy) / b) ** 2 + noise((m, n), 3 * k) * .3 > 1
    lab, cnt = ndimage.label(keep); 
    if cnt > 1: keep = np.isin(lab, np.setdiff1d(lab[: 4 * k], 0))      # niente brandelli sospesi in aria
    sx, sy = length / n, height / m
    d = np.where(keep, ndimage.distance_transform_edt(keep, sampling=(sy, sx)), -ndimage.distance_transform_edt(~keep, sampling=(sy, sx)))
    d = d.reshape(th, k, tw, k).mean((1, 3)); return np.clip(.5 + d / (8 * height / th), 0, 1), d

def finish(col, d, tile, fray=.6):                                    # trama, fili chiari sul bordo, orlo scuro subito dentro
    x, y, tw, th = tile; s = (th, tw)
    weave = noise(s, (2.2, .55)) * .03 + noise(s, (.55, 2.2)) * .03 + noise(s, 9) * .05
    col = col * (1 + weave)[..., None]; g = col.mean(2, keepdims=True)
    f = (fray * np.exp(-np.maximum(d, 0) / 1.1) * np.clip(.75 + .5 * noise(s, (1.6, .6)), 0, 1.3))[..., None]
    col = col * (1 - .22 * np.exp(-((d - 5) / 3.5) ** 2))[..., None]
    col = col * (1 - f) + (g * .55 + 48) * np.array([1.12, 1.0, .78]) * f
    return np.clip(col, 0, 255)
def put(tile, col, alpha):
    x, y, tw, th = tile; img[y:y + th, x:x + tw, :3] = col; img[y:y + th, x:x + tw, 3] = alpha * 255
def veil(x, y): return sample(back, 146 + tri(x, 90), 386 + tri(y, 146))             # stoffa pulita della veste, senza catene
def patch(a, s):                                                      # stoffa pulita della schiena, ripetuta a specchio
    return sample(back, 178 + tri(a, 62), 166 + tri(s, 34))

V, UV, SI, SW, IDX, SEAM = [], [], [], [], [], []
def mesh(tile, pts, uv, weight, closed):                              # pts [righe, colonne, 3] in pixel foto (x, y, z)
    n, m = pts.shape[:2]; base = len(V) // 3; tx, ty, tw, th = tile
    for i in range(n):
        for j in range(m):
            x, y, z = pts[i, j]; V.extend(P(x, y, z)); UV.extend([(tx + .5 + uv[i, j, 0] * (tw - 1)) / W, 1 - (ty + .5 + uv[i, j, 1] * (th - 1)) / H])
            w = sorted(weight(x, y, z).items(), key=lambda kv: -kv[1])[:4]; t = sum(v for _, v in w); w += [('hips', 0)] * (4 - len(w))
            SI.extend(B[b] for b, _ in w); SW.extend(round(float(v / t), 3) for _, v in w)
        if closed: SEAM.extend([base + i * m, base + i * m + m - 1])
    for i in range(n - 1):
        for j in range(m - 1): a = base + i * m + j; IDX.extend([a, a + m, a + 1, a + 1, a + m, a + m + 1])

# ---- veste: anello a sezione ellittica; a = angolo dal davanti, positivo verso la sua sinistra (a destra nella foto)
Y0, Y1 = 298, 652; PW = 2.3
m = mf & poly([(132, 296), (296, 296), (312, 360), (336, 480), (350, 600), (345, 642), (214, 628), (82, 615), (78, 590), (105, 480), (126, 360)])
ys = np.arange(Y0, 566); lr = np.array([[np.where(m[y - 2:y + 3].any(0))[0][k] for k in (0, -1)] for y in ys], float)
lr = np.stack([np.poly1d(np.polyfit(ys, lr[:, i], 3))(ys) for i in (0, 1)], 1)
DEPTH = [(298, 102, 230), (400, 96, 242), (500, 92, 255), (590, 98, 266), (652, 100, 268)]
def ring(a, y, off=0):
    l = np.interp(y, ys, lr[:, 0]) - np.maximum(0, y - 565) * .12; r = np.interp(y, ys, lr[:, 1]) + np.maximum(0, y - 565) * .12
    d = np.array(DEPTH, float); zf, zb = np.interp(y, d[:, 0], d[:, 1]), np.interp(y, d[:, 0], d[:, 2])
    c, s_ = np.cos(a), np.sin(a); ex = np.sign(s_) * np.abs(s_) ** (2 / PW); ez = np.sign(c) * np.abs(c) ** (2 / PW)
    return (l + r) / 2 + ((r - l) / 2 + off) * ex, (zf + zb) / 2 - ((zb - zf) / 2 + off) * ez
FOLD = [(5, .7), (9, 2.1), (14, 4.2), (23, 1.3)]
fold = lambda a, k=0: sum(np.sin(f * a + p + k) / (i + 1.4) for i, (f, p) in enumerate(FOLD))
wskirt = lambda x, y, z: w_skirt(x, y)
def grid(tw, th, a0, a1, y0, y1): return np.meshgrid(a0 + (a1 - a0) * (np.arange(tw) + .5) / tw, y0 + (y1 - y0) * (np.arange(th) + .5) / th)
LEN = 640                                                             # giro della veste vicino all'orlo, in pixel foto
def skirt(tile, a0, a1, y0, y1, nc, nr, off, amp, k, closed):
    a, y = np.meshgrid(np.linspace(a0, a1, nc + 1), np.linspace(y0, y1, nr + 1)); t = sm(350, 600, y)
    x, z = ring(a, y, off(y) + amp * t * fold(a, k)); mesh(tile, np.stack((x, y, z), -1), np.stack(((a - a0) / (a1 - a0), (y - y0) / (y1 - y0)), -1), wskirt, closed)

EL, ER = math.radians(-60), math.radians(50)                          # dove si aprono le falde
FH = np.array([(100, 560), (116, 546), (130, 549), (150, 554), (168, 556), (184, 568), (197, 584), (212, 597), (222, 588), (236, 566), (250, 570), (255, 522), (262, 510), (276, 497), (288, 508), (300, 520)], float)

# A) grembiule e fodera: davanti la foto, ai lati e dietro la stoffa scura che si vede fra le falde
A = (0, 0, 1024, 512); a, y = grid(1024, 512, -math.pi, math.pi, Y0, Y1); x, z = ring(a, y)
hx = np.interp(x, FH[:, 0], FH[:, 1]); fy = np.where(y > hx - 4, 2 * (hx - 4) - y, y); isf = sm(-math.radians(88), -math.radians(66), a) * (1 - sm(math.radians(52), math.radians(74), a))
isf = np.where(np.cos(a) > 0, isf, 0) * sample(ndimage.gaussian_filter(ndimage.binary_erosion(mf, iterations=4).astype(np.float32), 1.5)[..., None], CX + (x - CX) * .97, fy)[..., 0]; F = bleed(front, mf, 30)
cf = sample(F, CX + (x - CX) * .97, fy); cb = sample(bleed(back, mb, 30), BCX - (x - CX) * .95, np.minimum(y, 1120 - y)); frac = (z - 96) / 160
cs = sample(bleed(body_side, mbs, 30), 104 + frac * 140, np.minimum(y, 400))
belt = 1 - sm(338, 356, y); inner = (cb * .5 + 8) * .55
wf, wb, ws = np.maximum(np.cos(a), 0) ** 4, np.maximum(-np.cos(a), 0) ** 4, np.abs(np.sin(a)) ** 4
top = (cf * wf[..., None] + cb * wb[..., None] + cs * ws[..., None]) / (wf + wb + ws)[..., None]
low = cf * isf[..., None] + inner * (1 - isf[..., None]); col = top * belt[..., None] + low * (1 - belt[..., None])
u = np.linspace(-math.pi, math.pi, 4096, endpoint=False); ux, _ = ring(u, np.full_like(u, 560.0)); infront = (np.cos(u) > 0) & (u > math.radians(-72)) & (u < math.radians(58))
hem = np.where(infront, np.interp(ux, FH[:, 0], FH[:, 1]) - 6, 578); hem = ndimage.gaussian_filter1d(hem, 14, mode='wrap')
al, d = cut(1024, 512, LEN, Y1 - Y0, ragged(hem, LEN) - Y0, holes=5)
col = col * (1 + .13 * fold(a) * sm(380, 600, y))[..., None]; put(A, finish(col, d, A), al)
skirt(A, -math.pi, math.pi, Y0, Y1, 56, 20, lambda y: 0 * y, 4.2, 0, True)

# B) falde: dal fianco sinistro, dietro, al fianco destro
b0, b1 = ER, TAU + EL; BT = (0, 512, 1024, 512); a, y = grid(1024, 512, b0, b1, 334, Y1); x, z = ring(a, y); blen = LEN * (b1 - b0) / TAU
fr = np.minimum((a - b0), (b1 - a)) / (math.pi / 2)                   # distanza dal bordo davanti, uguale sui due lati
cs = veil((a - math.pi) * LEN / TAU + 71, y - 340); cb = sample(bleed(back, mb, 30), BCX - (x - CX) * .95, np.where(y > 538, 1076 - y, y)); wb = sm(.78, 1.0, fr)[..., None]
col = cs * (1 - wb) + cb * wb; col = col * (1 + .17 * fold(a, 1.9) * sm(360, 560, y))[..., None]
u = np.linspace(b0, b1, 4096); uf = np.minimum(u - b0, b1 - u) / (math.pi / 2); hem = np.interp(uf, [0, .08, .22, .5, 1, 1.4], [612, 618, 598, 586, 590, 582])
edge = lambda X, Y: np.minimum(X, blen - X) > 2 + 2.5 * np.interp(Y, np.linspace(0, 330, 700), E1) + .05 * np.maximum(0, Y - 190)
E1 = teeth(700, 330, 6, 22, 2.2, .6) + teeth(700, 330, 1.5, 4, .9, .3)
al, d = cut(1024, 512, blen, Y1 - 334, ragged(hem, blen, 1.15, 1.2) - 334, edge, holes=9); al[:3] = np.maximum(al[:3], 0)
put(BT, finish(col, d, BT), al)
skirt(BT, b0, b1, 334, Y1, 46, 18, lambda y: 1.2 + 9 * sm(340, 470, y), 5.5, 1.9, False)

# ---- mantella: scende dal collo, appoggia su spalle e braccia e da li' cade dritta
NA, zc = 360, 166; ay = np.arange(124, 300); aa = np.linspace(-math.pi, math.pi, NA, endpoint=False)
mt = mf & poly([(165, 130), (265, 130), (305, 155), (348, 198), (305, 238), (294, 305), (133, 305), (128, 240), (98, 185), (110, 158), (150, 138)])
tl = np.array([[np.where(mt[max(y, 140)])[0][k] for k in (0, -1)] for y in ay], float); tl = ndimage.gaussian_filter1d(tl, 3, axis=0, mode='nearest')
tl[:, 0] = np.maximum(tl[:, 0], 104); tl[:, 1] = np.minimum(tl[:, 1], 324)
R = np.zeros((len(ay), NA)); rr = np.arange(0, 190.)
for i, y in enumerate(ay):
    X = CX + rr[:, None] * np.sin(aa); Z = zc - rr[:, None] * np.cos(aa)
    def inside(l, r, zf, zb, p): return np.abs((X - (l + r) / 2) / ((r - l) / 2)) ** p + np.abs((Z - (zf + zb) / 2) / ((zb - zf) / 2)) ** p < 1
    ins = inside(*tl[i], *lerp_table([(140, 125, 215), (175, 108, 245), (230, 104, 235), (270, 108, 218), (305, 102, 228)], y), 2.3)
    if y > 172:                                                       # braccia (come in build.py)
        for l, r in ((np.interp(y, [172, 195, 255, 302], [100, 88, 68, 52]), np.interp(y, [182, 255, 312], [150, 138, 112])), (np.interp(y, [182, 255, 314], [280, 292, 318]), np.interp(y, [172, 192, 250, 300], [330, 342, 360, 376]))):
            zf, zb = lerp_table([(195, 122, 215), (300, 140, 210)], y); h = min((zb - zf) / 2, (r - l) / 2 * 1.05); q = min(1, .55 + (y - 172) / 30); ins |= inside((l + r) / 2 - (r - l) / 2 * q, (l + r) / 2 + (r - l) / 2 * q, (zf + zb) / 2 - h * q, (zf + zb) / 2 + h * q, 2)
    R[i] = np.where(ins.any(0), len(rr) - 1 - ins[::-1].argmax(0), 0)
si = np.interp(ay, [124, 134, 148, 158, 166], [52, 72, 90, 106, 110])[:, None]; fb = np.where(np.cos(aa) > 0, 40 + (ay[:, None] - 124) * .5, 16 + .62 * si)      # dal collo alle spalle, come nella foto
R = np.where(ay[:, None] < 140, 0, R); R = np.maximum(R, 1 / np.sqrt((np.sin(aa) / si) ** 2 + (np.cos(aa) / fb) ** 2))
R = np.maximum.accumulate(R, 0); R = ndimage.gaussian_filter(R, (3, 5), mode=('nearest', 'wrap')); R = np.maximum.accumulate(R, 0)

def cowl(tile, hemdeg, smax, off, bulge, fray, big, shade=None):
    x0, y0, tw, th = tile; ang = np.radians([q[0] for q in hemdeg]); hy = np.array([q[1] for q in hemdeg], float)
    fo = lambda a: np.sin(7 * a + .6) * .5 + np.sin(12 * a + 2.2) * .35 + np.sin(19 * a) * .2
    r = R + off + bulge * np.exp(-((ay - 158) / 9) ** 2)[:, None] + (2.2 + 2.2 * fo(aa)) * sm(165, 215, ay)[:, None]
    ds = np.hypot(np.gradient(r, axis=0), 1.0); s_ = np.cumsum(ds, 0) - ds[:1]                                                                 # lunghezza lungo la stoffa
    def at(a, s):                                                     # punto della stoffa all'angolo a e distanza s dal collo
        f = np.mod((a + math.pi) / TAU * NA, NA); i0 = np.floor(f).astype(int) % NA; w = f - np.floor(f); out = 0
        for i, k in ((i0, 1 - w), ((i0 + 1) % NA, w)):
            yy = np.empty_like(s, float); ra = np.empty_like(yy)
            for c in np.unique(i): q = i == c; yy[q] = np.interp(s[q], s_[:, c], ay); ra[q] = np.interp(s[q], s_[:, c], r[:, c])
            out = out + np.stack((ra * k, yy * k))
        return CX + out[0] * np.sin(a), out[1], zc - out[0] * np.cos(a)
    col_h = np.interp(aa, ang, hy, period=TAU); hs = np.array([np.interp(col_h[i], ay, s_[:, i]) for i in range(NA)]); hs = ndimage.gaussian_filter1d(hs, 3, mode='wrap')
    a, s = np.meshgrid(-math.pi + TAU * (np.arange(tw) + .5) / tw, (np.arange(th) + .5) * smax / th); X, Y, Z = at(a, s)
    du = np.stack([np.gradient(q, axis=1) for q in (X, Y, Z)], -1); dv = np.stack([np.gradient(q, axis=0) for q in (X, Y, Z)], -1)
    n = np.cross(du, dv); n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-6; n *= np.sign((n[..., 0] * np.sin(a) - n[..., 2] * np.cos(a)).mean())
    skin = lambda im: (im[..., 0] - im[..., 2] > 42) & (im[..., 0] > 95)
    def view(im, mk, px, py):                                         # foto dove c'e' davvero stoffa, altrove la pezza pulita
        ok = ndimage.binary_erosion(mk & ~ndimage.binary_dilation(skin(im), iterations=2), iterations=2); w = ndimage.gaussian_filter(ok.astype(np.float32), 2)[..., None]; w = np.where(ok[..., None], w, w * .6)
        k = np.clip(sample(w, px, py) * 1.4 - .25, 0, 1); return sample(bleed(im, ok, 12), px, py) * k + patch(a * 95 + 40, s) * (1 - k)
    Lr = X > CX
    fm = mf & poly([(150, 120), (280, 120), (310, 148), (345, 200), (320, 214), (290, 224), (263, 260), (240, 222), (212, 213), (180, 210), (150, 193), (118, 170), (102, 162)])
    bm = mb & shape(mb, [(140, 120), (290, 120), (322, 160), (286, 184), (262, 199), (235, 217), (215, 211), (190, 222), (165, 204), (125, 210), (85, 194), (120, 150)])
    smk = ms & shape(ms, [(100, 160), (130, 120), (240, 120), (252, 230), (235, 205), (222, 172), (165, 176), (128, 214), (103, 238)])
    wf, wb, ws = np.maximum(-n[..., 2], 0) ** 3 + 1e-4, np.maximum(n[..., 2], 0) ** 3, np.maximum(np.abs(n[..., 0]) ** 3 * .8, np.maximum(-n[..., 1], 0) ** 3 * 0)
    col = (view(front, fm, X, Y) * wf[..., None] + view(back, bm, BCX - (X - CX), Y) * wb[..., None] + view(side, smk, Z, Y) * ws[..., None]) / (wf + wb + ws)[..., None]
    base = np.interp(np.linspace(-math.pi, math.pi, 4096, endpoint=False), aa, hs, period=TAU); L = 600
    al, d = cut(tw, th, L, smax, ragged(base, L, big, .35))
    col = col * (1 + .1 * fo(a) * sm(165, 215, Y))[..., None]
    if shade is not None: col = col * (1 - .55 * np.exp(-np.maximum(0, s - np.interp(a, aa, shade, period=TAU)) / 6))[..., None]
    put(tile, finish(col, d, tile, fray), al)
    nc, nr = 56, 13; ga = np.linspace(-math.pi, math.pi, nc + 1); end = np.minimum(np.interp(ga, aa, ndimage.maximum_filter1d(hs, 25, mode='wrap'), period=TAU) + 24 * big + 6, smax)
    s = np.linspace(0, 1, nr + 1)[:, None] * end; a = np.repeat(ga[None], nr + 1, 0); X, Y, Z = at(a, s)
    def weight(x, y, z):                                              # sopra il braccio segue il braccio
        k = float(sm(84, 132, abs(x - CX)) * sm(158, 200, y)) * .62; return {'chest': 1 - k, 'uarmL' if x > CX else 'uarmR': k} if k > .01 else {'chest': 1.0}
    mesh(tile, np.stack((X, Y, Z), -1), np.stack(((a + math.pi) / TAU, s / smax), -1), weight, True); return hs, col_h
UP = [(-180, 224), (-150, 214), (-125, 196), (-95, 176), (-65, 174), (-48, 182), (-30, 196), (-12, 210), (0, 212), (12, 208), (26, 193), (42, 178), (65, 168), (95, 168), (125, 186), (152, 206), (180, 224)]
LO = [(-180, 212), (-140, 196), (-110, 188), (-88, 184), (-62, 190), (-40, 192), (-15, 206), (4, 214), (14, 238), (25, 262), (34, 242), (46, 226), (66, 212), (90, 202), (120, 206), (145, 206), (180, 212)]
hs, _ = cowl((1024, 0, 1024, 256), UP, 155, 7.5, 5, .75, .42)
_, lowhem = cowl((1024, 256, 1024, 320), LO, 195, 4, 1, .65, .5, hs)

# C) pezza del mantello (la muove js/world/boia/boia.js)
C = (1024, 576, 512, 448); x, y = np.meshgrid((np.arange(512) + .5) / 512, (np.arange(448) + .5) / 448)
col = veil(x * 270, y * 292) * np.array([.8, .76, .66]) * (1 - .35 * y)[..., None]
hem = ragged(np.full(2048, 262.), 290, 1.5, 1.6); s1 = teeth(900, 372, 8, 26, 5, 2) + teeth(900, 372, 2, 5, 2, .6); s2 = teeth(900, 372, 8, 26, 5, 2) + teeth(900, 372, 2, 5, 2, .6); yy = np.linspace(0, 372, 900)
al, d = cut(512, 448, 290, 300, hem, lambda X, Y: (X > 3 + np.interp(Y, yy, s1) * sm(20, 90, Y)) & (290 - X > 3 + np.interp(Y, yy, s2) * sm(20, 90, Y)), holes=11)
put(C, finish(col, d, C), al)

# ombra della mantella sul busto dipinto
tx, ty, tw, th = 4, 192, 504, 220; an = np.linspace(0, TAU, tw) - math.pi; an = np.where(an > math.pi, an - TAU, an); by = np.linspace(140, 305, th)[:, None]
dd = by - np.interp(an, aa, lowhem, period=TAU)[None]; atlas[ty:ty + th, tx:tx + tw, :3] *= np.where(dd < 0, .5, 1 - .5 * np.exp(-np.maximum(dd, 0) / 9))[..., None]
Image.fromarray(np.clip(atlas, 0, 255).astype(np.uint8), 'RGBA').save(f'{OUT}/boia.webp', quality=88, method=6, exact=True)

Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), 'RGBA').save(f'{OUT}/stoffe.webp', quality=84, method=6, exact=True)
json.dump({'position': [round(float(v), 4) for v in V], 'uv': [round(float(v), 5) for v in UV], 'skinIndex': SI, 'skinWeight': SW, 'index': IDX, 'seam': SEAM,
           'cape': [C[0] / W, 1 - (C[1] + C[3]) / H, C[2] / W, C[3] / H]}, open(f'{OUT}/stoffe.json', 'w'), separators=(',', ':'))
print('stoffe: vertici', len(V) // 3, 'triangoli', len(IDX) // 3)
