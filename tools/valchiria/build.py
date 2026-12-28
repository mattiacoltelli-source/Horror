# La Valchiria: guerriera con l'elmo cornuto e l'ascia runica. python3 -I tools/valchiria/build.py
#   -> labs/valchiria/{corpo.bin,corpo.json,corpo.webp,corpo_n.webp,corpo_m.webp,corpo_e.webp}
# Ogni pezzo e' una superficie f(u, v) modellata in pixel della vista di fronte (src/fronte.png), con la sua tessera d'atlante:
# elmo, carnagione e placca del lupo vengono dalle foto; acciaio, cuoio e legature sono dipinti ad alta risoluzione sul rilievo.
import json, math, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.interpolate import PchipInterpolator

HERE = os.path.dirname(os.path.abspath(__file__)); SRC = f'{HERE}/src'; OUT = os.path.join(HERE, '../../labs/valchiria')
load = lambda n: np.asarray(Image.open(f'{SRC}/{n}.png').convert('RGB'), np.float32)
FRONT, HELM = load('fronte'), load('elmo')
CX, FLOOR, S = 259., 722., 1.80 / (722 - 56)                          # asse, suolo, metri per pixel (fronte.png comincia a x = 67 della tavola)
sstep = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
lerp = lambda a, b, t: a + (b - a) * t
norm = lambda a: a / np.maximum(1e-9, np.linalg.norm(a, axis=-1, keepdims=True))
curve = lambda pts: (lambda P: PchipInterpolator(P[:, 0], P[:, 1:]))(np.array(pts, float))
def pic(img, x, y): return np.stack([ndimage.map_coordinates(img[..., k], [np.clip(y, 0, img.shape[0] - 1), np.clip(x, 0, img.shape[1] - 1)], order=1, mode='nearest') for k in range(3)], -1)

# ---------------------------------------------------------------- rumore e materiali
_rng = np.random.default_rng(11); _N = [_rng.random((32, 32, 32)) for _ in range(4)]
def noise(P, f, k=0): return ndimage.map_coordinates(_N[k % 4], (P * f).reshape(-1, 3).T + k * 7.3, order=1, mode='grid-wrap').reshape(P.shape[:-1])
def fbm(P, f, k=0, n=4): return sum(noise(P, f * 2.03 ** i, k + i) * .5 ** i for i in range(n)) / sum(.5 ** i for i in range(n))
RGB = lambda r, g, b: np.array([r, g, b], float)
class Look:                                                            # colore, ruvidita', metallo, rilievo (px), luce propria
    def __init__(s, c, r, m, h, e=None): s.c, s.r, s.m, s.h, s.e = c, r, m, h, e
def over(a, b, k):
    k_ = k[..., None]; return Look(a.c * (1 - k_) + b.c * k_, a.r * (1 - k) + b.r * k, a.m * (1 - k) + b.m * k, a.h * (1 - k) + b.h * k)
def steel(P, tone=1., seed=0, stretch=(1, .25, 1)):
    big, mid = fbm(P, .045, seed), fbm(P, .21, seed + 1); q = P * np.array(stretch); scr = np.clip(noise(q, 2.9, seed + 2) * noise(q[..., [1, 0, 2]] * [.4, 3, 1], 1.7, seed + 3) - .5, 0, 1) * 2.4
    c = lerp(RGB(92, 92, 97), RGB(168, 168, 174), np.clip((big - .32) * 2.3, 0, 1)[..., None]) * (.72 + .56 * mid)[..., None] * tone
    dirt = sstep(.5, .72, fbm(P, .1, seed + 2)); c = lerp(c, RGB(50, 44, 42) * tone, .55 * dirt[..., None]); c += scr[..., None] * 60
    pits = sstep(.7, .8, noise(P, 1.5, seed + 1)); return Look(c, .40 + .22 * mid + .16 * dirt - .1 * scr, .68 - .3 * dirt, .16 * mid - .25 * pits - .1 * scr)
def leather(P, base=(47, 42, 41), seed=0, grain=1.):
    a, b = fbm(P, .07, seed), fbm(P, .5, seed + 1); cell = np.abs(noise(P, 1.25, seed + 2) - .5) * 2; c = RGB(*base) * (.62 + .5 * a + .34 * b)[..., None]
    crack = np.clip(1 - cell * 7, 0, 1); worn = sstep(.56, .74, a) * .5; c = c * (1 - .28 * crack)[..., None]; c = lerp(c, RGB(88, 76, 68), (worn * .45)[..., None])
    return Look(c, .56 + .22 * b - .08 * worn, np.zeros_like(a), (-.22 * crack + .3 * b) * grain)
RED = (84, 27, 26)
def edge(L, d, bright=1., w=1.5, lift=.7):                             # bordo consumato di una placca: orlo rialzato e chiaro, poi il solco scuro. d = px dal bordo
    rim = sstep(w + .5, w - .5, d) * np.clip(.35 + 1.3 * ndimage.gaussian_filter(np.random.default_rng(int(d.size)).random(d.shape), 5, mode='wrap') ** 1, 0, 1); groove = np.exp(-((d - w - .9) / .55) ** 2); L.c = L.c * (1 - .55 * groove)[..., None]; L.c = lerp(L.c, RGB(182, 180, 180) * bright, (rim * .6)[..., None]); L.h = L.h + lift * rim - .45 * groove; L.r = L.r - .12 * rim; return L
def line(L, d, w=.45, red=0.):                                         # incisione, eventualmente col fondo rosso
    k = np.exp(-(d / w) ** 2); L.c = lerp(L.c, RGB(120, 24, 26) if red else RGB(20, 18, 19), (k * (.75 if red else .65))[..., None]); L.h = L.h - .5 * k; L.m = L.m * (1 - .6 * k); return L
def rivet(L, d, r=1.3):
    k = sstep(r, r - .7, d); ring = np.exp(-((d - r - .25) / .4) ** 2); L.c = L.c * (1 - .5 * ring)[..., None]; L.c = lerp(L.c, RGB(150, 148, 148), (k * .75)[..., None]); L.h = L.h + 1.1 * np.sqrt(np.clip(1 - (d / r) ** 2, 0, 1)) - .3 * ring; return L
def seg(x, y, a, b):                                                   # distanza da un segmento
    ax, ay = a; dx, dy = b[0] - ax, b[1] - ay; t = np.clip(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1); return np.hypot(x - ax - t * dx, y - ay - t * dy)
def poly(x, y, pts, close=False): return np.min([seg(x, y, a, b) for a, b in zip(pts, pts[1:] + ([pts[0]] if close else []))][:len(pts) - (0 if close else 1)], axis=0)

def shot(L, P, cx=0., k=.8, zoom=.92, gain=1.25, y0=None, y1=None, facing=6., cy=None):
    """riporta la tavola sul pezzo dipinto: tinta, luci e usura vere dalla foto, grana fine e rilievo dal dipinto."""
    y = P[..., 1] if cy is None else cy + (P[..., 1] - cy) * zoom; c = pic(FRONT, CX + cx + (P[..., 0] - cx) * zoom, y); g = L.c.mean(-1); fine = np.clip(g / np.maximum(12, ndimage.gaussian_filter(g, 9)), .45, 1.9)[..., None]; w = k * sstep(-facing, facing, P[..., 2] - np.median(P[..., 2])) * sstep(5, 1, c[..., 2] - c[..., 0])       # il fondo grigio-azzurro della tavola resta fuori
    if y0 is not None: w = w * sstep(y0 - 1.5, y0 + 1.5, P[..., 1]) * sstep(y1 + 1.5, y1 - 1.5, P[..., 1])
    e = c.mean(-1) / 255; L.c = lerp(L.c, c * gain * fine ** .8, w[..., None]); L.h = L.h + 4 * w * (ndimage.gaussian_filter(e, 1.2) - ndimage.gaussian_filter(e, 10)); return L

# ---------------------------------------------------------------- pelle: la foto di fronte, con le parti coperte ricucite
lum = FRONT.mean(2); r_, g_, b_ = [FRONT[..., i] for i in range(3)]
skin = (lum > 88) & (r_ > g_ * 1.07) & (g_ > b_ * 1.0) & (r_ - b_ > 16); skin = ndimage.binary_erosion(ndimage.binary_opening(skin, iterations=2), iterations=2)
lab, n = ndimage.label(skin); skin = np.isin(lab, 1 + np.where(ndimage.sum(skin, lab, range(1, n + 1)) > 60)[0])
def sew(img, m, s=26):
    w = ndimage.gaussian_filter(m.astype(np.float32), s) + 1e-4; soft = np.stack([ndimage.gaussian_filter(img[..., k] * m, s) for k in range(3)], -1) / w[..., None]
    d = ndimage.distance_transform_edt(~m); idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True); near = np.stack([ndimage.gaussian_filter(img[..., k][tuple(idx)], 2.5) for k in range(3)], -1)
    far = np.clip(d / 14, 0, 1)[..., None]; out = near * (1 - far) + soft * far; k = np.clip(1 - d, 0, 1)[..., None]; return img * k + out * (1 - k)
SKIN = sew(FRONT, skin); SKIN_LOW = np.stack([ndimage.gaussian_filter(SKIN[..., k], 16) for k in range(3)], -1); TONE = np.median(FRONT[skin], 0)
def flesh(P, x, y, back, seed=0):
    c = pic(SKIN, x, y); low = pic(SKIN_LOW, x, y); c = c * (1 - .55 * back[..., None]) + TONE * (.55 * back[..., None]); c = lerp(c, TONE * (c.mean(-1) / np.maximum(60, low.mean(-1)))[..., None] ** .8, .6)
    a, b = fbm(P, .16, seed), noise(P, 2.6, seed + 1); c = c * (.90 + .07 * a + .05 * b)[..., None] * RGB(.98, .96, .96); dirt = sstep(.58, .82, fbm(P, .09, seed + 2)) * .08; c = lerp(c, RGB(74, 55, 46), dirt[..., None])
    return Look(c, .44 + .14 * b + .1 * a, np.zeros_like(a), .12 * b + .1 * noise(P, 1.4, seed + 3))

# ---------------------------------------------------------------- atlante e pezzi
SIZE, PAD, FIT = 2048, 4, .74; atlas = {'c': np.zeros((SIZE, SIZE, 3), np.float32) + 30, 'n': np.zeros((SIZE, SIZE, 3), np.float32) + [128, 128, 255], 'm': np.zeros((SIZE, SIZE, 3), np.float32) + [255, 180, 0], 'e': np.zeros((SIZE, SIZE, 3), np.float32)}
tiles = []                                                             # (pezzi, tessera): si impacchettano alla fine, dalla piu' alta
BONES = [['hips', None, (0, 372, 0)], ['spine', 'hips', (0, 318, 2)], ['chest', 'spine', (0, 262, 0)], ['head', 'chest', (0, 158, 2)]]
for k, s in (('R', -1), ('L', 1)):
    BONES += [['uarm' + k, 'chest', (s * 66, 200, -4)], ['farm' + k, 'uarm' + k, (s * 113, 292, -9)], ['hand' + k, 'farm' + k, (s * 149, 376, 2)],
              ['thigh' + k, 'hips', (s * 38, 366, 0)], ['shin' + k, 'thigh' + k, (s * 50, 534, 4)], ['foot' + k, 'shin' + k, (s * 60, 684, -6)],
              ['pauldron' + k, 'chest', (s * 66, 200, -4)], ['tasset' + k, 'hips', (s * 54, 332, 0)]]
BONES += [['falda', 'hips', (0, 350, 34)]]
ID = {b[0]: i for i, b in enumerate(BONES)}; AT = {b[0]: np.array(b[2], float) for b in BONES}
parts = []
def one(b): return lambda P: {b: np.ones(P.shape[:-1])}
def split(a, b, y0, y1): return lambda P: (lambda t: {a: 1 - t, b: t})(sstep(y0, y1, P[..., 1]))          # y cresce verso il basso, come nella foto
# gambe vicine e fianchi stretti, dopo aver modellato e colorato sulle misure della foto: il bacino si stringe in proporzione,
# le gambe si spostano intere verso il centro (di piu' in basso), la vita in su e le braccia restano come sono
def narrow(P, W):
    y = P[:, 1]; kind = lambda *n: W[:, [j for b, j in ID.items() if b.rstrip('RL') in n]].sum(1)
    trunk, leg = kind('hips', 'spine', 'falda', 'tasset'), kind('thigh', 'shin', 'foot')
    x = P[:, 0]; squeeze = x * (1 - np.interp(y, [296, 345, 400, 470], [0, .17, .17, .08]))
    shift = x - np.sign(x) * np.minimum(np.abs(x), np.interp(y, [352, 366, 430, 533, 690], [6, 8, 14, 21, 27]))
    Q = P.copy(); Q[:, 0] = x + trunk * (squeeze - x) + leg * (shift - x); return Q
def patch(name, surf, nu, nv, look, weights, density=4., closed=False, both=True, flip=False, size=None):
    """surf(U, V) -> punti in px (x dal centro, y foto, z avanti); look(U, V, P) -> Look. both: copia specchiata per l'altro lato."""
    U, V = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv)); P = surf(U, V)
    lu = np.linalg.norm(np.diff(P, axis=1), axis=-1).sum(1).max(); lv = np.linalg.norm(np.diff(P, axis=0), axis=-1).sum(0).max()
    tw, th = size or (int(np.clip(lu * density * FIT, 12, 1000)), int(np.clip(lv * density * FIT, 12, 900)))
    u, v = np.meshgrid((np.arange(tw) + .5) / tw, (np.arange(th) + .5) / th); Q = surf(u, v); L = look(u, v, Q)
    e = L.h; du, dv = max(.05, lu / tw), max(.05, lv / th); gu = np.gradient(ndimage.gaussian_filter(e, .6), axis=1) / du; gv = np.gradient(ndimage.gaussian_filter(e, .6), axis=0) / dv
    n = norm(np.stack([-gu * .8, -gv * .8, np.ones_like(gu)], -1))
    T = {'size': (tw, th), 'uv': np.stack([U, V], -1).reshape(-1, 2)}; tiles.append(T); put = lambda k, a: T.__setitem__(k, np.pad(a, ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge').astype(np.float32))
    cav = np.clip(1 + (e - ndimage.gaussian_filter(e, 5)) * .28, .55, 1.25)[..., None]                       # i solchi si scuriscono
    put('c', np.clip(L.c * cav, 0, 255)); put('n', n * 127 + 128); put('m', np.stack([np.full_like(L.r, 255), np.clip(L.r, .16, 1) * 255, np.clip(L.m, 0, 1) * 255], -1)); put('e', np.zeros(Q.shape) if L.e is None else L.e)
    dPu, dPv = np.gradient(P, axis=1), np.gradient(P, axis=0)
    if closed: d = (P[:, 1] - P[:, -2]) / 2; dPu[:, 0] = dPu[:, -1] = d
    N = np.cross(dPu, dPv); flat = np.linalg.norm(N, axis=-1) < 1e-6; N = norm(N)
    for j in np.where(flat.any(1))[0]: k = j + 1 if j < nv // 2 else j - 1; N[j] = norm(np.where(flat[j][:, None], N[k].mean(0), N[j]))
    i = np.arange(nu * nv).reshape(nv, nu); a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(); tri = np.concatenate([np.stack([a, b, c], 1), np.stack([b, d, c], 1)])
    Pf = P.reshape(-1, 3); ar = np.linalg.norm(np.cross(Pf[tri[:, 1]] - Pf[tri[:, 0]], Pf[tri[:, 2]] - Pf[tri[:, 0]]), axis=1); tri = tri[ar > 1e-6]
    N = N.reshape(-1, 3)
    if flip: N = -N
    W = np.zeros((len(Pf), len(BONES)))
    for bone, w_ in weights(P).items(): W[:, ID[bone]] = np.broadcast_to(w_, P.shape[:-1]).ravel()
    def add(P_, N_, W_, tri_):
        P_ = narrow(P_, W_)
        pos = np.stack([P_[:, 0], FLOOR - P_[:, 1], P_[:, 2]], 1) * S; nor = norm(N_ * [1, -1, 1])
        q = pos[tri_]; g = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); bad = (g * nor[tri_].sum(1)).sum(1) < 0; tri_ = tri_.copy(); tri_[bad] = tri_[bad][:, ::-1]
        parts.append({'name': name, 'p': pos, 'n': nor, 'tile': T, 'w': W_, 'i': tri_})
    add(Pf, N, W, tri)
    if both:
        M = W.copy()
        for bname, j in ID.items():
            if bname[-1] in 'RL' and bname[:-1] + ('L' if bname[-1] == 'R' else 'R') in ID: M[:, ID[bname[:-1] + ('L' if bname[-1] == 'R' else 'R')]] = W[:, j]
        add(Pf * [-1, 1, 1], N * [-1, 1, 1], M, tri)

def tube(st, a0=0., a1=1., power=2., wob=None, front=(0, 0, 1)):
    """arto: st = [v, x, y, z, mezza larghezza, davanti, dietro]; u = 0 dietro, .5 davanti (a0..a1 = quanta parte del giro)."""
    c = curve(st); F = np.array(front, float)
    def f(U, V):
        q = c(V); C = q[..., :3]; T = norm(c(np.minimum(1, V + .01))[..., :3] - c(np.maximum(0, V - .01))[..., :3]); f_ = norm(F - T * (T @ F)[..., None]); s_ = np.cross(T, f_)
        th = (a0 + (a1 - a0) * U) * 2 * np.pi - np.pi / 2; co, si = np.cos(th), np.sin(th); ex = np.sign(co) * np.abs(co) ** (2 / power); ez = np.sign(si) * np.abs(si) ** (2 / power)
        k = 1 if wob is None else wob(U, V, C)
        return C + s_ * (q[..., 3] * ex * k)[..., None] * np.sign(s_[..., :1] + 1e-9) + f_ * (np.where(si > 0, q[..., 4], q[..., 5]) * ez * k)[..., None]
    return f
def photo_x(P, cx, hw, U):                                            # dove leggere la foto: sui fianchi un po' piu' all'interno, niente strisce tirate
    a = np.abs(((U * 2) % 2) - 1); a = 1 - np.abs(1 - 2 * np.abs(U - .5) * 1.0) if False else np.clip(np.abs(U - .5) * 4, 0, 2); a = np.where(a > 1, 2 - a, a); side = np.sign(P[..., 0] - cx); return CX + cx + side * hw * .84 * a

# ================================================================ corpo
TOR = [(0, 0, 150, -4, 18, 17, 19), (.05, 0, 162, -4, 19, 17, 20), (.10, 0, 172, -5, 29, 19, 23), (.16, 0, 184, -5, 47, 23, 27), (.23, 0, 198, -5, 60, 31, 33), (.32, 0, 218, -4, 60, 38.5, 35), (.42, 0, 240, -3, 56.5, 41, 34.5), (.52, 0, 262, -2, 50, 37, 32), (.64, 0, 288, 0, 44, 30, 28.5), (.72, 0, 305, 1, 44.5, 28.5, 28), (.82, 0, 325, 1, 53, 30, 32), (.92, 0, 348, 0, 63, 32.5, 39), (1, 0, 372, -1, 65, 32, 40)]
def shape(st, dx=0., dz=0., dy=None): return [(q[0], q[1], q[2], q[3], q[4] + dx, q[5] + dz, q[6] + dz) for q in st]
def torso_w(P):
    y = P[..., 1]; a, b, c = sstep(330, 285, y), sstep(300, 248, y), sstep(176, 156, y); return {'hips': 1 - a, 'spine': a * (1 - b), 'chest': a * b * (1 - c), 'head': a * b * c}
def skin_torso(U, V, P): return flesh(P, CX + P[..., 0] * .9, P[..., 1], sstep(.0, -8., P[..., 2]))
patch('busto', tube(TOR, power=2.25), 49, 45, skin_torso, torso_w, 1.8, closed=True, both=False)

ARM = [(0, 60, 186, -5, 15, 16, 16), (.08, 68, 200, -5, 19, 20, 20), (.2, 80, 224, -6, 18, 19, 19), (.33, 93, 252, -7, 16.4, 17.8, 17.6), (.44, 105, 276, -8, 13, 14, 14), (.5, 111, 289, -9, 12.4, 12.8, 13), (.58, 117, 303, -8, 13.5, 13.5, 13), (.7, 127, 327, -5, 12.5, 12.5, 12), (.85, 138, 353, -1, 9.4, 9.6, 9.6), (1, 149, 378, 2, 7.6, 8.6, 8.6)]
arm_w = lambda P: (lambda t: {'uarmL': 1 - t, 'farmL': t})(sstep(278, 306, P[..., 1]))
def arm_centre(y): return np.interp(y, [q[2] for q in ARM], [q[1] for q in ARM])
def skin_arm(U, V, P): cx = arm_centre(P[..., 1]); L = flesh(P, photo_x(P, cx, 13, U), P[..., 1], sstep(0, -8, P[..., 2] + 6), 1); return L
patch('braccio', tube(ARM), 21, 34, skin_arm, arm_w, 3.2, closed=True)

LEG = [(0, 33, 352, -3, 34, 32, 41), (.06, 40.5, 370, -2, 37.5, 34, 41.5), (.16, 48, 398, 1, 36, 34.5, 39), (.28, 50.5, 430, 3, 33.8, 33.5, 35.5), (.4, 50.5, 463, 4, 30.5, 31.5, 32), (.5, 50, 492, 4, 26.8, 27.5, 27.5), (.57, 50, 513, 4, 23.4, 24.6, 23), (.64, 50.5, 533, 4, 21, 22.4, 20.5), (.72, 51, 556, 1, 21, 20, 24), (1, 53, 590, -2, 22, 19, 28)]
def muscle(U, V, C):                                                    # quadricipite, goccia interna sopra il ginocchio, cavo dietro (u = .25 fuori, .75 dentro)
    g = lambda u, v, a, b: np.exp(-((U - u) / a) ** 2 - ((V - v) / b) ** 2); return 1 + .045 * g(.33, .33, .1, .16) + .06 * g(.655, .5, .07, .075) + .035 * g(.36, .5, .07, .07) - .035 * g(.5, .5, .035, .07) + .03 * g(.5, .3, .06, .14) - .03 * g(.24, .42, .04, .2) + .03 * g(.12, .3, .08, .14) + .03 * g(.88, .3, .08, .14)
leg_w = lambda P: (lambda t, h: {'hips': h, 'thighL': (1 - h) * (1 - t), 'shinL': (1 - h) * t})(sstep(514, 552, P[..., 1]), sstep(392, 352, P[..., 1]) * .8)
def leg_centre(y): return np.interp(y, [q[2] for q in LEG], [q[1] for q in LEG])
def skin_leg(U, V, P): cx = leg_centre(P[..., 1]); return flesh(P, photo_x(P, cx, np.interp(P[..., 1], [370, 430, 530], [31, 29, 19]), U), P[..., 1], sstep(2, -10, P[..., 2]), 2)
patch('gamba', tube(LEG, power=2.05, wob=muscle), 37, 48, skin_leg, leg_w, 2.5, closed=True)

# calzoncini di cuoio sotto la stoffa
SH = shape(LEG[:3], 1.6, 1.8); SH = [(i / 2, *q[1:]) for i, q in enumerate(SH)]
def shorts(U, V, P): L = leather(P, (33, 31, 33), 3); L = line(L, np.abs(np.abs(U - .5) - .13) * 200, .5); return edge(L, (1 - V) * 46, .5, 1.6)
patch('calzoncini', tube(SH, power=2.05), 27, 9, shorts, leg_w, 2.6, closed=True)
def pelvis(U, V):                                                      # cintola: dietro alta, davanti scende al centro come nella foto
    f = np.clip(np.cos((U - .5) * 2 * np.pi), 0, 1) ** 1.6; y = lerp(313 + 23 * f, 398 - 0 * f, V); q = curve([(a[2], *a[3:]) for a in TOR] + [(385, -1, 58, 31, 40), (398, -1, 48, 29, 37)])(y)
    th = U * 2 * np.pi - np.pi / 2; co, si = np.cos(th), np.sin(th); p = 2 / 2.25; return np.stack([(q[..., 1] + 2.2) * np.sign(co) * np.abs(co) ** p, y, q[..., 0] + (np.where(si > 0, q[..., 2], q[..., 3]) + 2.2) * np.sign(si) * np.abs(si) ** p], -1)
def waist(U, V, P):
    L = leather(P, (44, 38, 37), 1); d = (P[..., 1] - pelvis(U, V * 0)[..., 1]); red = leather(P, RED, 2); L = over(L, red, sstep(14, 13, d)); L.h = L.h + 1. * sstep(14, 13, d); return line(edge(L, d, .5, 1.2), d - 7, .4)
patch('bacino', pelvis, 49, 16, waist, one('hips'), 2.0, closed=True, both=False)

# ================================================================ corazza del petto: chiusa fino al collo, con la bordatura rossa a V della tavola
SCALLOP = np.array([(-180, 288), (-100, 287), (-62, 287), (-44, 297), (-33, 288), (-16, 291), (0, 303), (16, 291), (33, 288), (44, 297), (62, 287), (100, 287), (180, 288)], float)
CU = curve([(q[2], *q[3:]) for q in TOR])
def cuirass(U, V):
    a = (U - .5) * 360; x_ = np.interp(a, SCALLOP[:, 0], SCALLOP[:, 1]); y = lerp(166., x_, V); q = CU(y); th = U * 2 * np.pi - np.pi / 2; co, si = np.cos(th), np.sin(th); p = 2 / 2.4
    ridge = 3.0 * np.exp(-(a / 17) ** 2) * sstep(180, 215, y); off = 2.2 + .6 * sstep(250, 262, y); return np.stack([(q[..., 1] + off) * np.sign(co) * np.abs(co) ** p, y, q[..., 0] + (np.where(si > 0, q[..., 2], q[..., 3]) + off) * np.sign(si) * np.abs(si) ** p + ridge], -1)
def breast(U, V, P):
    x, y, a = P[..., 0], P[..., 1], (U - .5) * 360; ax = np.abs(x); front = P[..., 2] > -4; low = cuirass(U, V * 0 + 1)[..., 1] - y
    L = over(leather(P, (36, 35, 37), 0, 1.2), steel(P, .8, 1), np.full(x.shape, .85)); L.r = L.r - .1                       # acciaio brunito su cuoio
    vee = ax - np.interp(y, [196, 206, 247], [48, 44, 0]); L.h = L.h + 1.5 * front * np.exp(-((vee - 15 - 3 * np.sin(y * .07)) / 5) ** 2) * (y < 250); inside = front & (vee < 0) & (y < 248)             # dentro la V: cuoio trapuntato fino al collo
    row_ = np.floor(y / 4.2); fy = y / 4.2 - row_; fx = (x / 5.4 + .5 * (row_ % 2)) % 1 - .5; rr = np.hypot(fx * 1.75, fy * .92); quilt = steel(P, .5, 2); tone_ = noise(np.stack([np.floor(x / 5.4 + .5 * (row_ % 2)), row_, 0 * x], -1), .37, 1); quilt.c = quilt.c * (.45 + .75 * sstep(.05, .85, fy) + .35 * (tone_ - .5))[..., None] * (1 - .6 * sstep(.8, 1., rr))[..., None]; quilt.h = quilt.h + 1.5 * fy - 1.2 * sstep(.82, 1., rr)
    soft = lambda m, w=.35: ndimage.gaussian_filter(m.astype(float), w * 2); L = over(L, quilt, soft(inside | (front & (y < 192)) | (~front & (y < 186))))
    band = soft(front & (vee > -1) & (vee < 6.5) & (y < 252) & (y > 192)); red = leather(P, RED, 3); red.h = red.h + 1.4; L = over(L, red, band); L = line(L, np.where(front & (y < 250), np.minimum(np.abs(vee + .4), np.abs(vee - 5.9)), 9), .5)
    for s in (-1, 1): L = line(L, np.where(front & (y > 206) & (y < 256) & (vee > 6), np.abs(ax - 41 - (y - 206) * .10 + ((y - 230) / 16) ** 2 * 1.6), 9), .5)       # nervature del piatto
    for y0, y1, z in ((183, 193, 0), (203, 192, 0)):                                                       # cinghie incrociate
        c = np.where(front & (ax < 34), np.abs(y - lerp(188.5, y0, ax / 32) - z), 9) if y0 < 190 else np.where(front & (ax < 34), np.abs(y - lerp(191.5, y0, ax / 32)), 9)
        st = leather(P, (74, 42, 36), 1); st.h = st.h + 1.6; k = sstep(2.3, 1.7, c); L.c = L.c * (1 - .6 * np.exp(-((c - 2.8) / .8) ** 2))[..., None]; L = over(L, st, k)
    foot = steel(P, .74, 2); up = np.interp(np.abs(a), [0, 16, 34, 52, 70, 100, 180], [250, 258, 262, 258, 262, 263, 262]); d = y - up; F = sstep(-.4, .4, d); L = over(L, foot, F); L.h = L.h + 1.6 * F        # fascia bassa: due file di lamine a punta
    L = edge(L, np.where(d > 0, d, 9), .9, 1.1); d2 = y - (cuirass(U, V * 0 + 1)[..., 1] - 13); L.h = L.h + 1.3 * sstep(-.3, .3, d2); L.c = L.c * (1 - .55 * np.exp(-((d2 + 1.2) / 1.2) ** 2))[..., None]; L = edge(L, np.where(d2 > 0, d2, 9), .8, .9)
    red2 = np.where((d > 3) & (d2 < -2) & front, np.abs(np.sin(x * .42)) * 3 + np.abs(d - 6) * .35, 9); L = line(L, red2, .8, 1); L = edge(L, low, 1., 1.3)
    m = np.hypot(x, (y - 256) * .9); w = np.where(front, m, 99); med = steel(P, 1.15, 3); L = over(L, med, sstep(8.6, 7.8, w)); L.h = L.h + 1.8 * sstep(9, 7.4, w); L = line(L, np.abs(w - 6.2), .5); L = line(L, np.where(w < 6, poly(x, y, [(0, 250), (-3.4, 256), (0, 263), (3.4, 256)], True), 9), .6, 1)
    for s in (-1, 1): L = rivet(L, np.where(front, np.hypot(x - s * 29, y - 268), 9), 1.4)
    if True:                                                          # dietro: spina e lacci
        bk = ~front; L = line(L, np.where(bk & (y > 190), np.abs(ax - 7), 9), .6); L = line(L, np.where(bk & (y > 192) & (ax < 7), np.abs(((y / 9) % 1 - .5) * 9) , 9), .5, 1)
    return L
patch('corazza', cuirass, 65, 34, breast, torso_w, 4.4, closed=True, both=False)

# collare
def collar(U, V): th = U * 2 * np.pi - np.pi / 2; f = np.sin(th); y = lerp(157 + 3 * np.maximum(0, f), 174 + 5 * np.maximum(0, f), V); r = lerp(21.5, 31, V ** 1.7); return np.stack([np.cos(th) * r, y, -4 + f * (r - 1.5)], -1)
def collar_l(U, V, P): L = leather(P, (42, 37, 37), 1); L = edge(L, V * 17, .7, 1.4); red = leather(P, RED, 2); return line(over(L, red, sstep(5.2, 4.6, np.abs(V * 17 - 9.5) * 2)), np.abs(V * 17 - 9.5) - 2.5, .4)
patch('collare', collar, 33, 7, collar_l, lambda P: (lambda t: {'chest': 1 - t, 'head': t})(sstep(180, 156, P[..., 1]) * .5), 3.4, closed=True, both=False)

# ================================================================ spallacci
C0 = np.array([66., 200., -5.])
def frame(ax): a = norm(np.array(ax, float)); f = norm(np.array([0, 0, 1.]) - a * a[2]); return a, f, np.cross(a, f) * (1 if np.cross(a, f)[0] > 0 else -1)
def dome(c, ax, rf, zs=1.):                                            # calotta attorno a un asse: u gira (0 dietro, .25 di lato, .5 davanti, .75 verso il collo), v scende dal polo
    a, f, o = frame(ax)
    def g(U, V):
        th = U * 2 * np.pi - np.pi / 2; co, si = np.cos(th), np.sin(th); r, h = rf(co, si, V); return c + a * h[..., None] + (o * (co * r)[..., None] + f * (si * r * zs)[..., None])
    return g
def main_rf(co, si, V):
    out = np.maximum(co, 0); inn = np.maximum(-co, 0); ph = V * (1.62 - .42 * inn); r = 29.5 * np.sin(ph) * (1 + .13 * out) + 7.5 * out ** 1.2 * V ** 7 + 1.4 * V ** 8; h = 25 * np.cos(ph) + 10 * inn ** 2 * V ** 2 - 1.5 * V ** 8 + 1.6 * np.cos(np.arctan2(si, co) * 5) * V * (1 - V)
    return r, h
def main_l(U, V, P):
    th = U * 2 * np.pi - np.pi / 2; s = V * 42; w = (U * 5 + .25) % 1 - .5; L = steel(P, .8, 0); d = (1 - V) * 42; L = edge(L, d, 1.05, 1.7, 1.); L = line(L, d - 6.2, .5); L = line(L, d - 7.6, .3)
    gap = np.abs(w) * np.maximum(s, 8) * 1.15; L = line(L, np.where((s > 10) & (d > 7.6), np.abs(np.abs(w) - .47) * np.maximum(s, 8) * 1.2, 9), .55)
    x, y = w * s * 1.15, s - 24; tri = poly(x, y, [(0, -8), (-6.5, 5), (6.5, 5)], True); L = line(L, np.where(d > 7, tri, 9), .7, 1); L = line(L, np.where(d > 7, np.minimum(seg(x, y, (0, -8), (0, 5)), seg(x, y, (-3.2, -1.5), (3.2, -1.5))), 9), .45, 1)
    for q in (-.36, .36): L = rivet(L, np.hypot((w - q) * np.maximum(s, 8) * 1.15, d - 4), 1.3)
    return edge(shot(L, P, 76, .6, .92, 1.8), d, 1.1, 1.5, .3)
patch('spallaccio', dome(C0 + [2, -3, 1], (.42, -.9, 0), main_rf, 1.02), 45, 16, main_l, one('pauldronL'), 4.6, closed=True)
for k in range(4):                                                     # lamelle: ognuna infilata sotto quella sopra
    q0 = C0 + np.array([10., 16., 0]) + np.array([.47, .88, -.05]) * (k * 12.)
    def band(U, V, q0=q0, k=k):
        a, f, o = frame((.47, .88, -.05)); th = lerp(-1.75, 1.75, U); r = 25.5 - k * 1.3 + 3.8 * V + 1.8 * V ** 5; pt = 3.0 * np.exp(-(th / .5) ** 2) * V; L_ = 17.5; return q0 + a * (V * L_ + pt)[..., None] + o * (np.cos(th) * r)[..., None] + f * (np.sin(th) * r)[..., None]
    def band_l(U, V, P, k=k): d = (1 - V) * 17.5; L = steel(P, .88, k); L.c = L.c * lerp(.42, 1, sstep(0, .42, V))[..., None]; L = edge(L, np.minimum(d, np.minimum(U, 1 - U) * 80), 1., 1.2); return rivet(rivet(L, np.hypot((U - .1) * 80, d - 6), 1.2), np.hypot((U - .9) * 80, d - 6), 1.2)
    patch(f'lamella{k}', band, 19, 6, band_l, one('pauldronL'), 4.2)
def horn_spike(name, pts, r0, bone, tone=1.25, n=9):                       # punte ricurve
    c = curve([(i / (len(pts) - 1), *p, 0) for i, p in enumerate(pts)])
    def f(U, V): C = c(V)[..., :3]; T = norm(c(np.minimum(1, V + .02))[..., :3] - c(np.maximum(0, V - .02))[..., :3]); s_ = norm(np.cross(T, [0, .2, 1])); b_ = np.cross(T, s_); r = r0 * (1 - V) ** .75 + .12; a = U * 2 * np.pi; return C + s_ * (np.cos(a) * r)[..., None] + b_ * (np.sin(a) * r)[..., None]
    def l(U, V, P): L = steel(P, tone, 2); L.c = L.c * lerp(.55, 1.25, V)[..., None]; L.c = L.c * (1 - .5 * np.exp(-((V * 20 - 1) / .7) ** 2))[..., None]; return L
    patch(name, f, 9, n, l, one(bone), 4)
horn_spike('punta1', [(80, 186, 2), (92, 178, 3), (97, 166, 3), (96, 151, 2)], 5.2, 'pauldronL'); horn_spike('punta2', [(54, 180, 8), (55, 168, 10), (57, 160, 10), (59, 150, 9)], 4.4, 'pauldronL')
def ring(name, st, v0, v1, off, bone, look, nu=25, nv=5, d=4.):                 # fascia attorno a un arto, a sezione bombata
    base = tube([(q[0], *q[1:4], q[4] + off, q[5] + off, q[6] + off) for q in st]); c = tube([(q[0], *q[1:4], q[4] - 1.5, q[5] - 1.5, q[6] - 1.5) for q in st])
    def f(U, V): v = lerp(v0, v1, V); k = np.sin(np.clip(V, 0, 1) * np.pi) ** .35; return c(U, v) * (1 - k)[..., None] + base(U, v) * k[..., None]
    patch(name, f, nu, nv, look, bone if callable(bone) else one(bone), d, closed=True)
strap = lambda seed=0, col=(70, 45, 38): lambda U, V, P: line(line(leather(P, col, seed), np.abs(V - .2) * 8, .4), np.abs(V - .8) * 8, .4)
ring('cinghia1', ARM, .205, .245, 1.4, 'uarmL', strap()); ring('cinghia2', ARM, .275, .315, 1.4, 'uarmL', strap(1))
def boss(name, c, n_, r, bone, both=True):                                 # borchia rotonda
    a, f, o = frame(n_)
    def g(U, V): th = U * 2 * np.pi; rr = V * r; h = np.where(V < .45, 2.6 * np.sqrt(np.clip(1 - (V / .5) ** 2, 0, 1)) + 1.2, 1.2 + 1.6 * np.exp(-((V - .78) / .13) ** 2)) - 3 * sstep(.92, 1, V); return np.array(c, float) + a * h[..., None] + o * (np.cos(th) * rr)[..., None] + f * (np.sin(th) * rr)[..., None]
    def l(U, V, P): L = steel(P, 1.05, 1); L = line(L, np.abs(V - .5) * r, .6); L = line(L, np.where((V > .55) & (V < .95), np.abs(((U * 8) % 1) - .5) * r * .7, 9), .4, 1); return L
    patch(name, g, 21, 10, l, one(bone), 5, both=both, closed=True)
boss('fibbia', (45, 197, 25), (.35, -.35, 1), 8.5, 'chest')

# ================================================================ bracciali
def wrapcloth(U, V, P, n=9, col=(38, 37, 38), seed=0, reds=()):                # strisce di cuoio avvolte
    t = V * n + .35 * np.sin(U * 2 * np.pi + 1) ; k = t % 1; L = leather(P, col, seed); L.c = L.c * lerp(.5, 1.12, sstep(0, .3, k))[..., None]; L.h = L.h + 1.7 * k - .6 * (k < .06)
    for a, b in reds: R = leather(P, RED, seed + 1); R.h = R.h + 1.5 * k; L = over(L, R, sstep(a - .012, a, V) * sstep(b + .012, b, V))
    return L
FO = [((q[0] - .52) / .48, *q[1:4], q[4] + 2.4, q[5] + 2.4, q[6] + 2.4) for q in ARM if q[0] >= .58]; FO = [(0, 112.5, 293, -8.5, 15.5, 15.8, 15.6)] + FO
patch('fascia', tube(FO), 25, 22, lambda U, V, P: wrapcloth(U, V, P, 9, reds=((.1, .2), (.78, .87))), lambda P: (lambda t: {'uarmL': 1 - t, 'farmL': t})(sstep(272, 300, P[..., 1])), 4.2, closed=True)
def vamb(U, V):                                                            # la piastra sull'esterno, con la punta che copre il gomito
    q = curve([(0, 111, 281, -9, 17.5), (.2, 115, 297, -9, 17.8), (.5, 125, 322, -5.5, 17), (.8, 136, 348, -2, 14.2), (1, 142, 363, 0, 13.4)])(V); a, f, o = frame((.4, .915, .08)); half = np.interp(V, [0, .12, .3, .8, 1], [.35, .95, 1.35, 1.25, 1.1]); th = lerp(-1, 1, U) * half
    lift = 5 * np.exp(-(V / .13) ** 2) + 1.2 * V ** 8; r = q[..., 3] + lift + 1.8 * np.exp(-(th / .16) ** 2); return q[..., :3] + o * (np.cos(th) * r)[..., None] + f * (np.sin(th) * r)[..., None] - a * (7 * np.exp(-(th / .4) ** 2) * (1 - V) ** 4)[..., None]
def vamb_l(U, V, P):
    d = np.minimum(np.minimum(U, 1 - U) * 42, np.minimum(V, 1 - V) * 86); L = edge(steel(P, .98, 3), d, 1.1, 1.5, .9); x, y = (U - .5) * 42, (V - .5) * 86; L = line(L, np.where(d > 4, poly(x, y, [(0, -28), (-8, -8), (0, 26), (8, -8)], True), 9), .6, 1); L = line(L, np.where(d > 4, poly(x, y, [(0, -18), (-4, -7), (0, 14), (4, -7)], True), 9), .5)
    for yy in (-33, 33): L = rivet(rivet(L, np.hypot(x - 10, y - yy), 1.4), np.hypot(x + 10, y - yy), 1.4)
    return L
patch('bracciale', vamb, 17, 20, vamb_l, one('farmL'), 4.6)
horn_spike('punta3', [(131, 292, -8), (139, 285, -9), (143, 276, -9), (142, 266, -8)], 3.8, 'farmL'); horn_spike('punta4', [(143, 322, -4), (150, 317, -4), (154, 309, -4), (153, 301, -4)], 3.2, 'farmL')
for i, v in enumerate((.66, .88)): ring(f'laccio{i}', ARM, v, v + .03, 5.4 - 2.6 * i, 'farmL', strap(2, RED))

# ================================================================ cintura, placca del lupo, falde
def belt(U, V):
    th = U * 2 * np.pi - np.pi / 2; f = np.maximum(0, np.sin(th)); y = lerp(330., 347., V) + 7 * f ** 2; q = CU(np.minimum(y, 371)); co, si = np.cos(th), np.sin(th); p = 2 / 2.25; o = 4.2 + 2. * np.sin(V * np.pi) ** .5
    return np.stack([(q[..., 1] + o) * np.sign(co) * np.abs(co) ** p, y, q[..., 0] + (np.where(si > 0, q[..., 2], q[..., 3]) + o) * np.sign(si) * np.abs(si) ** p], -1)
def belt_l(U, V, P): L = leather(P, (78, 42, 36), 0); d = np.minimum(V, 1 - V) * 18; L = edge(L, d, .6, 1.); L = line(L, d - 3, .4); return rivet(L, np.hypot(((U * 34) % 1 - .5) * 11, (V - .5) * 18), 1.5)
patch('cintura', belt, 49, 6, belt_l, one('hips'), 3.6, closed=True, both=False)
boss('borchia', (50, 338, 27), (.75, -.05, .75), 11.5, 'hips')
def plaque(rows, z0, bulge, tilt=0.):                                       # lastra davanti: rows = [y, sinistra, destra] in px della foto
    q = curve(rows)
    def f(U, V): y = lerp(rows[0][0], rows[-1][0], V); e = q(y); x = lerp(e[..., 0], e[..., 1], U) - CX; k = 2 * U - 1; return np.stack([x, y, z0 + tilt * V + bulge * (1 - k * k) * np.sin(np.clip(V * .8 + .2, 0, 1) * np.pi) ** .5 + 2.2 * np.exp(-(k / .13) ** 2)], -1)
    return f
def from_photo(U, V, P, gain=.72, inset=.9):                               # la foto ingrandita e' morbida: le si ridanno grana e bordo d'acciaio
    c = pic(FRONT, CX + P[..., 0] * inset, P[..., 1]); L = steel(P, 1., 1); l_ = c.mean(-1, keepdims=True); L.c = c * gain * (.72 + .56 * (L.c.mean(-1, keepdims=True) / 95.)); e = l_[..., 0] / 255; L.h = L.h + 9 * (ndimage.gaussian_filter(e, 1.5) - ndimage.gaussian_filter(e, 14)); L.m = np.clip(L.m, 0, .7); return L
def loin(U, V, P, w=30., h=60.): L = shot(steel(P, .5, 2), P, 0, .8, .95, 1.35); d = np.minimum(np.minimum(U, 1 - U) * w, (1 - V) * h); L = edge(L, d, 1.05, 1.5, .9); L = line(L, np.where(d > 2, np.abs(U - .5) * w, 9), .4); return rivet(rivet(L, np.where(V > .3, np.hypot((U - .17) * w, (V - .5) * h), 9), 1.3), np.where(V > .3, np.hypot((U - .83) * w, (V - .5) * h), 9), 1.3)
patch('falda2', plaque([(372, 238, 280), (380, 243, 275), (418, 242, 276), (424, 243, 275), (440, 258.6, 259.4)], 38, 3, 2), 17, 18, lambda U, V, P: loin(U, V, P, 32, 68), one('falda'), 5, both=False)
patch('falda1', plaque([(355, 232, 286), (366, 235, 283), (378, 236.5, 281.5), (382, 238, 280), (400, 258.6, 259.4)], 42, 3.5, 1), 17, 14, lambda U, V, P: loin(U, V, P, 46, 45), one('falda'), 5, both=False)
patch('lupo', plaque([(337, 243, 275), (343, 240, 278), (350, 237, 281), (358, 243, 275), (366, 250, 268), (373, 258, 260)], 43, 6), 25, 20, lambda U, V, P: edge(from_photo(U, V, P), np.minimum(U, 1 - U) * 34, .9, .8, .5), one('hips'), 8, both=False)

# fiancali: quattro lamine per lato, a tegola
for k in reversed(range(4)):
    def tas(U, V, k=k):
        a = np.radians(lerp(-72., 36. if k == 0 else 47. - 6 * k, U)); y0 = 325 + 18.5 * k; last = k == 3; e_ = np.abs(2 * U - 1); pt = (13 if last else 6) * np.exp(-((U - .5) / .26) ** 2) - 4 * e_ ** 6 - 8 * (1 - U) ** 10; y = y0 + 5 * (1 - V) * (k == 0) * e_ ** 3 + V * (24 + pt); q = CU(min(371, y0)); o = 11.5 + 4.6 * k + 6 * V + 1.6 * V ** 6
        return np.stack([(q[1] + o) * np.cos(a) + 0 * V, y + 0 * U, q[0] + (np.where(a > 0, q[2], q[3] + 3) + o) * np.sin(a)], -1)
    def tas_l(U, V, P, k=k):
        w, h = 122., 27.; d = np.minimum((1 - V) * h, np.minimum(U, 1 - U) * w); L = steel(P, .78, k); L.c = L.c * lerp(.4, 1, sstep(0, .35, V))[..., None]; L = edge(L, d, 1.05, 1.4, .9); L = line(L, np.where(d > 2, d - 4.6, 9), .35)
        for x in (.08, .5, .92): L = rivet(L, np.hypot((U - x) * w, (1 - V) * h - 9), 1.5)
        x = ((U * 4) % 1 - .5) * w / 4; y = (1 - V) * h - 11; return line(L, np.where((U > .12) & (U < .88), np.minimum(seg(x, y, (-6, 0), (0, 4)), seg(x, y, (0, 4), (6, 0))), 9), .5, 1)
    patch(f'fiancale{k}', tas, 25, 6, tas_l, one('tassetL'), 3.6)

def ribbon(name, pts, w, look, bone, d=4.):                               # cinghia tesa fra punti, bombata, che guarda in fuori
    c = curve([(i / (len(pts) - 1), *p, 0) for i, p in enumerate(pts)])
    def f(U, V): C = c(U)[..., :3]; T = norm(c(np.minimum(1, U + .02))[..., :3] - c(np.maximum(0, U - .02))[..., :3]); o = norm(C * [1, 0, 1] - [30, 0, -4]); b = np.cross(T, o); k = 2 * V - 1; return C + b * (k * w / 2)[..., None] + o * (1.3 * (1 - k * k) - .6)[..., None]
    patch(name, f, 15, 5, look, bone, d)
hang = lambda P: {'hips': .8 + 0 * P[..., 0], 'thighL': .2 + 0 * P[..., 0]}
ribbon('tirante1', [(17, 352, 41), (36, 361, 42.5), (55, 368, 38), (74, 372, 26)], 6., strap(4, (72, 34, 31)), hang); ribbon('tirante2', [(20, 366, 40), (38, 372, 41.5), (57, 384, 38), (78, 396, 24)], 5., strap(5, (66, 36, 32)), hang)

# ================================================================ stivali
BOOT = [(0, 50.8, 545, 1, 23.4, 22.8, 25), (.1, 51.5, 560, 0, 24.6, 22.6, 27.5), (.28, 52.5, 588, -3, 26, 21.8, 31), (.45, 54.5, 614, -5, 24, 20.6, 29), (.65, 57, 640, -6, 19.6, 18.6, 22.5), (.82, 58.5, 662, -6.5, 16.6, 17, 18), (1, 60, 690, -7, 16.4, 17.5, 17.5)]
def boot_l(U, V, P):
    L = leather(P, (50, 49, 50), 1, 1.3); L = shot(L, P, 53, .8, .78, 1.3, 583, 645); a = np.abs(((U * 10) % 1) - .5) * 10; L = line(L, a, .5); L.h = L.h + .8 * np.cos(((U * 10) % 1 - .5) * np.pi); s = np.where(np.abs(U - .5) < .05, np.abs(((V * 26) % 1) - .5) * 5.4, 9); L = line(L, np.where(np.abs(U - .5) < .03, s, 9), .5, 0); L.c = L.c * (.82 + .3 * fbm(P * [1, .2, 1], .3, 2))[..., None]; return L
shin_w = lambda P: (lambda t: {'shinL': 1 - t, 'footL': t})(sstep(672, 692, P[..., 1]))
patch('gambale', tube(BOOT, power=2.1), 31, 26, boot_l, shin_w, 3.6, closed=True)
for i, (v, c_, o) in enumerate(((.115, RED, 3.0), (.165, RED, 2.6), (.205, RED, 2.0), (.72, RED, 2.6), (.765, RED, 2.4))): ring(f'legaccio{i}', BOOT, v, v + .046, o, 'shinL', strap(i, c_), 25, 4, 3.4)
def knot(U, V): a = lerp(-.5, .5, V); th = U * 2 * np.pi; return np.stack([44 + np.cos(th) * 2.2 + a * 3, 573 + a * 17, 23.5 + np.sin(th) * 1.6 * np.cos(a * 2.4)], -1)
patch('nodo', knot, 9, 6, lambda U, V, P: leather(P, RED, 4), one('shinL'), 4, closed=True)
def knee(U, V):                                                            # ginocchiera a punta
    y0, y1 = 523., 566.; half = np.interp(V, [0, .16, .32, .62, 1], [.62, 1.35, 1.2, 1.15, .1]); th = lerp(-1, 1, U) * half; y = lerp(y0, y1, V) - 5 * (np.abs(lerp(-1, 1, U)) ** 2) * (V < .5) * (1 - 2 * V); r = 25 + 4.2 * np.sin(np.clip(V * 1.1, 0, 1) * np.pi) + 2.4 * np.exp(-(th / .13) ** 2); return np.stack([50.5 + np.sin(th) * r * .98, y, 1.5 + np.cos(th) * r], -1)
def knee_l(U, V, P): d = np.minimum(np.minimum(U, 1 - U) * 44, np.minimum(V, 1 - V) * 43); L = edge(steel(P, .5, 1), d, 1.1, 1.5, 1.); x, y = (U - .5) * 44, (V - .5) * 43; return edge(shot(L, P, 50.5, .75, .84, 1.25), d, 1.15, 1.3, .4)
patch('ginocchiera', knee, 21, 16, knee_l, lambda P: {'thighL': .35 + 0 * P[..., 0], 'shinL': .65 + 0 * P[..., 0]}, 4.8)
for s in (-1, 1): horn_spike(f'punta5{s}', [(50.5 + s * 27, 529, 9), (50.5 + s * 22, 532, 19), (50.5 + s * 16, 537, 25.5), (50.5 + s * 10, 543, 29.5)], 2.4, 'shinL', 1.5, n=7)     # le due lame d'acciaio posate sulla piastra
def ankle(U, V): th = U * 2 * np.pi - np.pi / 2; q = lerp(664., 678., V) + 3 * np.maximum(0, np.sin(th)) * (V - .5) * 2; r = lerp(18.4, 21.5, V); return np.stack([59 + np.cos(th) * r, q, -6 + np.sin(th) * (r + 1.5)], -1)
patch('cavigliera', ankle, 25, 5, lambda U, V, P: edge(steel(P, 1.1, 2), np.minimum(V, 1 - V) * 14, 1.1, 1.3), one('shinL'), 4, closed=True)
FOOT = curve([(0, -24.2, .1, 706), (.015, -24, 6, 700), (.05, -23.5, 10.5, 696), (.13, -18, 15, 690), (.27, -6, 16.6, 681), (.42, 9, 17, 681), (.56, 24, 18.6, 690), (.7, 39, 20.6, 699), (.83, 53, 20, 704), (.93, 63, 15.5, 708), (.985, 68, 6, 713), (1, 68.6, .1, 717)])
def foot(U, V):                                                            # dal tallone alla punta; la suola e' piatta, davanti l'alluce diviso
    q = FOOT(V); th = U * 2 * np.pi; co, si = np.cos(th), np.sin(th); hw, top = q[..., 1], q[..., 2]; x = -np.sign(si) * np.abs(si) ** .72 * hw; y = lerp(top, 720., (1 - np.sign(co) * np.abs(co) ** .8) / 2); split_ = 5 * np.exp(-((x + 3.5) / 1.8) ** 2) * sstep(.68, .8, V) * np.clip(co + .3, 0, 1); z = q[..., 0] - 2.5 * np.exp(-((x + 3.5) / 2.2) ** 2) * sstep(.8, 1, V)
    r = np.radians(13); X, Z = x, z; return np.stack([60 + X * np.cos(r) + Z * np.sin(r), np.minimum(y + split_, 720.), -2 + Z * np.cos(r) - X * np.sin(r)], -1)
def foot_l(U, V, P):
    L = leather(P, (48, 46, 47), 2, 1.3); y = P[..., 1]; top = np.where(y < 711, 0., 9.); sole = sstep(713.5, 714.5, y); L = over(L, leather(P, (24, 22, 22), 0), sole); L.h = L.h + 1.2 * sole; x = (U - .5) * 60 * np.sign(.5 - np.abs(U - .5) + 1e-6); u = np.minimum(U, 1 - U) * 2 * np.sign(.5 - U)
    for v0, slope, col in ((.36, .10, (70, 60, 52)), (.47, -.10, (70, 60, 52)), (.62, .13, (62, 52, 46))):      # corregge incrociate sul collo del piede
        d = np.abs(V - v0 - slope * u) * 95 + top; st = leather(P, col, 1); st.h = st.h + 1.3; L.c = L.c * (1 - .5 * np.exp(-((d - 2.5) / .9) ** 2))[..., None]; L = over(L, st, sstep(2.0, 1.4, d))
    X = -np.sign(np.sin(U * 2 * np.pi)) * np.abs(np.sin(U * 2 * np.pi)) ** .72 * FOOT(V)[..., 1]; L = line(L, np.where((V > .68) & (y < 712), np.abs(X + 3.5), 9), .9); L.c = L.c * (1 - .5 * np.exp(-((X + 3.5) / 2.4) ** 2) * sstep(.66, .76, V) * (y < 713))[..., None]
    return line(L, np.abs(y - 711.5), .4)
patch('piede', foot, 29, 28, foot_l, one('footL'), 3.6, closed=True)

# ================================================================ elmo: la foto ravvicinata (vista di tre quarti) sul lato sinistro, specchiata a destra
HR = curve([(56, .5, -8, -9), (57.5, 8, 6, 20), (61, 14.5, 16.5, 29), (68, 21.5, 26, 36), (78, 29, 35, 40.5), (90, 32.5, 39.5, 41), (101, 34, 41, 40.5), (110, 34, 41.5, 39), (120, 32.5, 42, 36), (132, 28.5, 40.5, 27), (143, 23, 37, 14), (153, 14, 32, 4)])
def helm(U, V):
    y = lerp(56., 152.5, V); th = (U - .5) * 2 * np.pi; f, s_ = np.cos(th), np.sin(th); back = sstep(-.1, -.6, f); yb = np.minimum(y, lerp(152.5, 122, back) if False else y); q = HR(yb); w, zf, zb = q[..., 0], q[..., 1], q[..., 2]
    p = np.where(f > 0, 1.72, 2.1); X = np.sign(s_) * np.abs(s_) ** (2 / p) * w; Zf = np.abs(f) ** (2 / p) * zf; Z = np.where(f > 0, Zf, -np.abs(f) ** (2 / 2.1) * zb)
    deg = np.abs(np.degrees(th)); crest = 3.6 * np.exp(-(deg / 5.5) ** 2) * sstep(112, 100, y); ey = 104.5 - .13 * (np.abs(X) - 4) ; slot = np.exp(-(((y - ey) / 4.2) ** 4)) * sstep(3, 9, np.abs(X)) * sstep(32, 25, np.abs(X)) * (f > 0)
    brow = 2.6 * np.exp(-((y - (ey - 6.2)) / 3) ** 2) * sstep(2, 8, np.abs(X)) * (f > 0); nose = -2.2 * np.exp(-((y - 113) / 5) ** 2) * np.exp(-(X / 4.5) ** 2) * (f > 0); rib = .9 * np.cos(np.clip(deg, 0, 70) / 70 * np.pi * 5) * sstep(122, 132, y) * (f > 0) * sstep(75, 60, deg)
    k = 1 + (crest + brow + nose + rib - 5.0 * slot) / 40; return np.stack([X * k, y, (Z + 0) * k - 1], -1)
YAW = math.radians(22.)
def helm_px(x, y, z): return (x * math.cos(YAW) - z * math.sin(YAW)) * 1.55 + 98.5, (y - 56) * 1.585 + 56.5     # proiezione nella foto elmo.png (ritaglio che parte da 708, 36)
def helm_l(U, V, P):
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]; deg = np.abs(U - .5) * 360; px, py = helm_px(x, y, z); c = pic(HELM, px, py); L = steel(P, 1., 1); fine = L.c.mean(-1, keepdims=True) / 95.
    c = lerp(c, np.repeat(c.mean(-1, keepdims=True) * .62, 3, -1), sstep(134, 142, y)[..., None]); l_ = c.mean(-1); red = np.clip((c[..., 0] - np.maximum(c[..., 1], c[..., 2]) - 45) / 60, 0, 1); photo = np.clip(c * (.8 + .6 * sstep(112, 126, y)[..., None]) * (.74 + .5 * fine), 0, 235); e = ndimage.gaussian_filter(l_ / 255, 1.6) - ndimage.gaussian_filter(l_ / 255, 16)
    F = Look(photo, .44 + .18 * fine[..., 0], np.full_like(x, .62), L.h + 5 * e); k = sstep(80, 62, deg) ; side = steel(P, .66, 2)                         # oltre la tempia: acciaio dipinto, con la fascia e le nervature
    side = line(side, np.where(y < 104, np.abs(((deg / 30) % 1) - .5) * 14, 9), .6); band = sstep(104, 105, y) * sstep(119, 118, y); side.h = side.h + 1.4 * band; side = line(side, np.minimum(np.abs(y - 104.5), np.abs(y - 118.5)), .7); side = rivet(side, np.hypot(((deg / 15) % 1 - .5) * 9, y - 111.5), 1.6)
    out = over(side, F, k); eye = red * k * sstep(97, 99, y) * sstep(114, 112, y); hot = np.clip((l_ - 120) / 90, 0, 1) * eye; out.e = (np.clip(c * 1.1, 0, 255) * eye[..., None] + RGB(255, 190, 150) * (hot * .5)[..., None]); out.c = out.c * (1 - .7 * eye)[..., None]; out.m = out.m * (1 - eye); return edge(out, np.where(deg > 60, (1 - V) * 96, 9), .9, 1.4) if False else out
def helm_cut(U, V):                                                      # dietro l'elmo si ferma alla nuca: le file si accorciano
    f = np.cos((U - .5) * 2 * np.pi); end = lerp(152.5, 122., sstep(.05, -.45, f)); return helm(U, (lerp(56., 1, 0) * 0 + V * (end - 56)) / 96.5)
patch('elmo', helm_cut, 65, 44, helm_l, one('head'), 6., closed=True, both=False)
HORN = [(0, 27, 92, -3, 10), (.12, 36, 86, -4, 10.2), (.26, 46.5, 78, -5, 9.6), (.4, 52, 66, -7, 8.4), (.54, 48.5, 54, -8, 6.8), (.68, 40.5, 45.5, -7.5, 5.2), (.82, 33.5, 37, -5, 3.6), (.93, 31, 28.5, -2, 1.9), (1, 31, 22, 0, .25)]
_h = curve(HORN); NR = 21.
def horn(U, V):
    q = _h(V); C = q[..., :3]; T = norm(_h(np.minimum(1, V + .015))[..., :3] - _h(np.maximum(0, V - .015))[..., :3]); s_ = norm(np.cross(T, [0, 0, 1.])); b_ = np.cross(T, s_); a = U * 2 * np.pi; g = (V * NR) % 1; r = q[..., 3] * (1 + np.where(V > .27, .11 * np.sin(g * np.pi) ** .6 * (1 - V * .7), .02) + .05 * np.cos(a * 2)); return C + s_ * (np.cos(a) * r)[..., None] + b_ * (np.sin(a) * r)[..., None]
def horn_l(U, V, P):
    g = (V * NR) % 1; a, b = fbm(P, .12, 1), noise(P * [1, 1, 1], 1.6, 2); c = lerp(RGB(52, 44, 45), RGB(122, 108, 106), np.clip(a * 1.2 - .1, 0, 1)[..., None]) * (.62 + .5 * np.sin(g * np.pi) ** .7 + .16 * b)[..., None]; c = c * lerp(.75, 1.25, V)[..., None]; L = Look(c, .46 + .2 * b, np.zeros_like(a), 1.6 * np.sin(g * np.pi) ** .7 + .3 * b)
    streak = noise(np.stack([U * 40, V * 3, V * 0], -1), 1., 3); L.c = L.c * (.85 + .3 * streak)[..., None]; cuff = wrapcloth(U, V * 3.6, P, 3.4, (40, 35, 35), 1); return over(L, cuff, sstep(.275, .265, V))
patch('corno', horn, 21, 78, horn_l, one('head'), 5.2, closed=True)

# ---------------------------------------------------------------- atlante
sky = np.zeros(SIZE, int)                                             # profilo occupato: ogni tessera va dove scende di piu'
for T in sorted(tiles, key=lambda T: -T['size'][1]):
    w, h = T['size']; W_ = w + 2 * PAD; H_ = h + 2 * PAD; best = min((int(sky[x:x + W_].max()), x) for x in range(0, SIZE - W_ + 1, 4)); y, x = best
    if y + H_ > SIZE: raise SystemExit(f'atlante pieno: {w}x{h} a y={y}')
    for k in atlas: atlas[k][y:y + H_, x:x + W_] = T[k]
    T['uv'] = (T['uv'] * [w - 1, h - 1] + [x + PAD + .5, y + PAD + .5]) / SIZE; sky[x:x + W_] = y + H_

# ---------------------------------------------------------------- ombra propria: quanto e' chiuso l'intorno di ogni vertice
off = 0; P, N, UV, W, I = [], [], [], [], []
for q in parts: P.append(q['p']); N.append(q['n']); UV.append(q['tile']['uv']); W.append(q['w']); I.append(q['i'] + off); off += len(q['p'])
P, N, UV, W, I = map(np.concatenate, (P, N, UV, W, I)); assert len(P) < 65536, len(P)
vox = .008; lo = P.min(0) - .15; dim = np.ceil((P.max(0) + .15 - lo) / vox).astype(int); occ = np.zeros(dim, np.float32); t = P[I]
for a, b in [(i / 6, j / 6) for i in range(7) for j in range(7 - i)]: q = ((t[:, 0] * (1 - a - b) + t[:, 1] * a + t[:, 2] * b - lo) / vox).astype(int); occ[tuple(q.T)] = 1
ao = np.ones(len(P))
for s_, d_, k_ in ((1.6, .02, .95), (4., .05, 1.5)): B_ = ndimage.gaussian_filter(occ, s_); ao -= k_ * np.clip(ndimage.map_coordinates(B_, ((P + N * d_ - lo) / vox).T, order=1) - (.05 if s_ < 2 else .03), 0, .5)
ao = np.clip(ao, .28, 1); print('ombra', ao.min(), np.median(ao))

top = np.argsort(-W, 1)[:, :4]; tw = np.take_along_axis(W, top, 1); tw = np.where(tw < .004, 0, tw); tw /= tw.sum(1, keepdims=True); qw = np.floor(tw * 255 + .5).astype(int); qw[:, 0] += 255 - qw.sum(1); top = np.where(qw > 0, top, 0)
world = lambda p: [round(float(v), 4) for v in (p[0] * S, (FLOOR - p[1]) * S, p[2] * S)]
chunks = {'position': np.round(P * 10000).astype(np.int16), 'normal': np.round(N * 127).astype(np.int8), 'uv': np.round(UV * 65535).astype(np.uint16), 'skinIndex': top.astype(np.uint8), 'skinWeight': qw.astype(np.uint8), 'ao': np.round(ao * 255).astype(np.uint8), 'index': I.astype(np.uint16)}
head, data = {}, b''
for k, a in chunks.items(): data += b'\0' * (-len(data) % 4); head[k] = [len(data), int(a.size)]; data += a.tobytes()
open(f'{OUT}/corpo.bin', 'wb').write(data)
json.dump({'bones': [[b, p, world(narrow(np.array([q], float), np.eye(len(BONES))[[ID[b]]])[0])] for b, p, q in BONES], 'chunks': head, 'parts': None}, open(f'{OUT}/corpo.json', 'w'), separators=(',', ':'))
img = lambda k, n=SIZE: Image.fromarray(np.clip(atlas[k], 0, 255).astype(np.uint8)).resize((n, n), Image.LANCZOS) if n != SIZE else Image.fromarray(np.clip(atlas[k], 0, 255).astype(np.uint8))
img('c').save(f'{OUT}/corpo.webp', quality=86, method=4); img('n', 1024).save(f'{OUT}/corpo_n.webp', quality=88, method=4); img('m', 1024).save(f'{OUT}/corpo_m.webp', quality=80, method=4); img('e', 1024).save(f'{OUT}/corpo_e.webp', quality=84, method=4)
print('vertici', len(P), 'triangoli', len(I), 'atlante fino a', sky.max(), 'bin', len(data) // 1024, 'KB')
