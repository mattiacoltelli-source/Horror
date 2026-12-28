# La mano del boia: python3 tools/boia/mano.py  ->  js/world/boia/{mano.json,mano.webp}
# Mano destra scolpita con campi di distanza (palmo, cinque dita, fasciatura), scheletro a 17 ossa, colori cotti da davanti e da dietro.
# Spazio della mano: polso nell'origine, +Y verso le dita, +X il pollice, +Z il palmo. Qui in centimetri, nel file in metri.
import json, os
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage, optimize
from skimage import measure
import fast_simplification

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../js/world/boia')
REST = np.radians(20)                                                 # le dita si scolpiscono un po' piegate: si aprono e si chiudono senza strappi
FING = [  # nocca, lunghezze, raggi, apertura (gradi)
    ((3.35, 10.1, -.25), (5.0, 3.1, 2.4), (1.22, 1.1, 1.0, .82), 5),
    ((1.15, 10.6, -.45), (5.5, 3.5, 2.6), (1.25, 1.12, 1.02, .84), 1),
    ((-1.1, 10.1, -.35), (5.1, 3.3, 2.5), (1.2, 1.07, .98, .8), -4),
    ((-3.2, 9.1, 0), (4.0, 2.5, 2.1), (1.05, .93, .86, .72), -9)]
THUMB = [np.array(p, float) for p in ((2.9, 2.6, 1.1), (5.1, 6.3, 2.2), (6.0, 9.5, 2.9), (6.4, 12.0, 3.3))]; TR = (1.55, 1.38, 1.2, .95)

def rotx(a): c, s = np.cos(a), np.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def rotz(a): c, s = np.cos(a), np.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
def chain(f, angles):
    k, L, _, sp = f; p = [np.array(k, float)]; R = rotz(-np.radians(sp))
    for l, a in zip(L, np.cumsum(angles)): p.append(p[-1] + R @ rotx(a) @ np.array([0, l, 0]))
    return p
CH = [chain(f, [REST] * 3) for f in FING]

def cone(P, a, b, ra, rb):                                            # capsula rastremata: distanza e posizione lungo l'osso
    d = b - a; t = np.clip(((P - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(P - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t), t
def ell(P, c, r):
    q = (P - np.array(c)) / np.array(r); k = np.linalg.norm(q, axis=-1); return (k - 1) * min(r) * np.clip(k, .3, 1)
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)

def fingers(P):
    out = []
    for f, p in zip(FING, CH):
        d = None
        for i in range(3):
            c, _ = cone(P, p[i], p[i + 1], f[2][i], f[2][i + 1]); c = smin(c, np.linalg.norm(P - p[i], axis=-1) - f[2][i] * 1.06, .3) if i else c
            d = c if d is None else smin(d, c, .25)
        out.append(d)
    return out
def thumb(P):
    d = None
    for i in range(3):
        c, _ = cone(P, THUMB[i], THUMB[i + 1], TR[i], TR[i + 1]); d = c if d is None else smin(d, c, .35)
    return d
def palm(P):
    q = P * np.array([1 / 4.55, 0, 1 / 3.65]); y = P[..., 1]
    sleeve = np.maximum((np.linalg.norm(q, axis=-1) - 1) * 3.65, np.maximum(-5.5 - y, y - .3)); d = sleeve
    for f in FING:
        k = np.array(f[0]); c, _ = cone(P, np.array([k[0] * .72, .2, -.1]), k, 2.0, f[2][0] * 1.12); d = smin(d, c, 1.1)
    d = smin(d, ell(P, (2.7, 4.4, 1.2), (1.9, 3.4, 1.55)), .9); return smin(d, ell(P, (-2.6, 4.2, 1.0), (1.6, 3.5, 1.4)), .9)
def edge(P): return 8.1 + .35 * np.sin(P[..., 0] * 1.3 + 1) + .18 * np.sin(P[..., 0] * 4.1) - .25 * P[..., 2] * (P[..., 2] > 0)   # dove finisce la fascia
def bands(P):                                                         # strisce di stoffa oblique: 0..1 dentro ogni striscia
    s = P[..., 1] + .32 * P[..., 0] * np.sign(P[..., 2] + 1e-6) + .25 * np.sin(P[..., 0] * .8 + P[..., 1] * .5); return (s / 1.75) % 1
def wrap(P):
    on = np.clip((edge(P) - P[..., 1]) / .12, 0, 1); return on * (.13 + .1 * bands(P))
def parts(P): return palm(P) - wrap(P), fingers(P), thumb(P)
def sdf(P):
    p, f, t = parts(P); d = f[0]
    for g in f[1:]: d = np.minimum(d, g)
    return smin(smin(p, d, .55), t, .8)
def grad(P, e=.04):
    n = np.stack([sdf(P + np.eye(3)[i] * e) - sdf(P - np.eye(3)[i] * e) for i in range(3)], -1); return n / np.maximum(1e-9, np.linalg.norm(n, axis=-1, keepdims=True))

# ---- superficie
LO, HI, VOX = np.array([-7., -6, -4.5]), np.array([9., 23, 12.]), .24
ax = [np.arange(LO[i], HI[i], VOX) for i in range(3)]
F = np.stack([sdf(np.stack(np.meshgrid([x], ax[1], ax[2], indexing='ij'), -1))[0] for x in ax[0]])
v, tri, _, _ = measure.marching_cubes(F, 0, spacing=(VOX,) * 3); v += LO
v, tri = fast_simplification.simplify(v.astype(np.float32), tri.astype(np.int32), target_count=4600); v = v.astype(float)
for _ in range(3): v -= grad(v) * sdf(v)[:, None] * .9
n = grad(v)
fn = np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]])
if np.mean(np.sum(fn * n[tri[:, 0]], 1)) < 0: tri = tri[:, ::-1]; fn = -fn
keep = v[tri][:, :, 1].min(1) > -5.35; tri, fn = tri[keep], fn[keep]          # il tappo della manica resta dentro il braccio: via

# ---- ossa e pesi
BONES = [['palm', None, (0, 0, 0)], ['cuff', 'palm', (0, 0, 0)]]
for i, p in enumerate(CH):
    for j in range(3): BONES.append([f'f{i}{j}', f'f{i}{j-1}' if j else 'palm', tuple(p[j])])
for j in range(3): BONES.append([f't{j}', f't{j-1}' if j else 'palm', tuple(THUMB[j])])
ID = {b[0]: i for i, b in enumerate(BONES)}
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
W = np.zeros((len(v), len(BONES)))
fd = np.stack(fingers(v) + [thumb(v)], 1); who = fd.argmin(1); near = fd.min(1); pd = palm(v)
for i in range(5):
    p = CH[i] if i < 4 else THUMB; m = who == i; q = v[m]; w = np.zeros((m.sum(), 3)); along = np.zeros((m.sum(), 3))
    for j in range(3):
        d = p[j + 1] - p[j]; prev = p[j] - p[j - 1] if j else d; axis = d / np.linalg.norm(d) + prev / np.linalg.norm(prev); along[:, j] = (q - p[j]) @ (axis / np.linalg.norm(axis))
    a0 = ss(-.7, 1.1, along[:, 0]) if i < 4 else ss(-1.6, 1.8, along[:, 0]) * ss(1.6, -.1, near[m]); a1, a2 = ss(-.6, .6, along[:, 1]) * a0, ss(-.5, .5, along[:, 2]) * a0; a2 = np.minimum(a2, a1)
    nm = f'f{i}' if i < 4 else 't'; W[np.ix_(m, [ID[f'{nm}{j}'] for j in range(3)])] = np.stack([a0 - a1, a1 - a2, a2], 1)
W[:, 0] = 1 - W.sum(1); c = ss(1.6, -1.8, v[:, 1]) * W[:, 0]; W[:, 1] += c; W[:, 0] -= c

# ---- colori: due viste (palmo e dorso), ogni pixel tocca la superficie e prende il suo colore
TW, TH = 352, 640; X0, X1, Y0, Y1 = -6.2, 9.4, -5.6, 22.75
atlas = np.asarray(Image.open(f'{OUT}/boia.webp').convert('RGB'), float); rng = np.random.default_rng(5)
def noise(P, f, seed):
    r = np.random.default_rng(seed); g = ndimage.zoom(r.random((16, 16, 16)), 1); return ndimage.map_coordinates(g, (P * f).reshape(-1, 3).T, order=1, mode='grid-wrap').reshape(P.shape[:-1])
def colour(P, N, back):
    fs = fingers(P); t = thumb(P); fmin = np.minimum.reduce(fs); on = (palm(P) - wrap(P) < np.minimum(fmin, t - .15)) & (P[..., 1] < edge(P) + .03)
    ao = np.clip(.5 + sdf(P + N * .7) / .7 * .5, 0, 1) * np.clip(.35 + sdf(P + N * 2) / 2 * .65, 0, 1)
    skin = np.array([150., 117, 101]) * (.86 + .28 * noise(P, .55, 1) * 1.0)[..., None] * (.93 + .14 * noise(P, 3.1, 2))[..., None]
    red = np.zeros(P.shape[:-1]); line = np.zeros_like(red); nail = np.zeros_like(red); rim = np.zeros_like(red)
    for i, p in enumerate(CH + [THUMB]):
        mine = (np.stack(fs + [t], -1).argmin(-1) == i)
        for j in ((0, 1, 2) if i < 4 else (1, 2)):
            d = p[j + 1] - p[j]; d = d / np.linalg.norm(d); s = (P - p[j]) @ d; g = np.exp(-(s / .85) ** 2) * mine; red += g * (.8 if back else .35)
            for o in ((-.22, .02, .26) if back else (0, .3)): line += np.exp(-((s - o + .06 * np.sin(P[..., 0] * 5)) / .05) ** 2) * mine * (.5 if back else .75) * (j > 0)
        d = p[3] - p[2]; L = np.linalg.norm(d); d = d / L; s = (P - p[2]) @ d
        if back or i == 4:                                             # unghia: ovale sul dorso dell'ultima falange (il pollice la mostra di lato)
            up = np.array([0, 0, -1.]) if i < 4 else np.array([.75, 0, -.65]); up = up - d * (up @ d); up /= np.linalg.norm(up); side = np.cross(up, d)
            r = np.hypot((s - L * .82) / .78, ((P - p[2]) @ side) / (.62 if i < 3 else .5 if i == 3 else .74)); lift = (N @ up) > .35
            nail = np.maximum(nail, np.clip((1 - r) * 9, 0, 1) * mine * lift); rim = np.maximum(rim, np.exp(-((r - 1.02) / .1) ** 2) * mine * lift)
    skin = skin * (1 - .5 * np.clip(line, 0, 1))[..., None]; skin += np.clip(red, 0, 1)[..., None] * np.array([9., -10, -9])
    skin = skin * (1 - nail[..., None]) + np.array([152., 124, 108]) * nail[..., None]; skin *= (1 - .55 * rim)[..., None]
    dirt = np.clip(noise(P, .9, 3) * 1.5 - .6, 0, 1) * .34; skin = skin * (1 - dirt[..., None]) + np.array([62., 46, 34]) * dirt[..., None]
    a = np.arctan2(P[..., 2], P[..., 0]) / (2 * np.pi) % 1; u = 776 + np.abs(((a * 480) % 480) - 240); vv = 196 + np.clip((P[..., 1] + 5.5) / 14.5, 0, 1) * 92     # la stessa fasciatura fotografata dell'avambraccio
    cloth = np.stack([ndimage.map_coordinates(atlas[..., k], [vv, u], order=1, mode='nearest') for k in range(3)], -1); b = bands(P)
    cloth = (cloth * .55 + np.array([88., 72, 54]) * .45) * (.62 + .5 * b)[..., None] * (1 - .5 * np.exp(-((b - .02) / .05) ** 2))[..., None] * (.88 + .24 * noise(P * np.array([.4, 6, .4]), 1, 4))[..., None]
    under = np.clip((P[..., 1] - edge(P)) / .5, 0, 1) if True else 1
    skin = np.where((palm(P) < np.minimum(fmin, t) + .5)[..., None], skin * (.55 + .45 * under)[..., None], skin)     # ombra sotto l'orlo della fascia
    return np.where(on[..., None], cloth, skin) * (.34 + .66 * ao)[..., None]
tex = np.zeros((TH, TW * 2, 3)); gx, gy = np.meshgrid(X0 + (np.arange(TW) + .5) / TW * (X1 - X0), Y1 - (np.arange(TH) + .5) / TH * (Y1 - Y0))
for side in (0, 1):
    s = 1 if side == 0 else -1; P = np.stack([gx, gy, np.full_like(gx, 13. * s)], -1)
    for _ in range(70): P[..., 2] -= s * np.clip(sdf(P), -.3, 1.2) * .85
    ok = (np.abs(sdf(P)) < .05) & (np.abs(P[..., 2]) < 12.5); col = np.zeros((TH, TW, 3)); Q = P[ok]; col[ok] = colour(Q, grad(Q), side == 1)
    idx = ndimage.distance_transform_edt(~ndimage.binary_erosion(ok, iterations=2), return_distances=False, return_indices=True); tex[:, side * TW:(side + 1) * TW] = col[tuple(idx)]
Image.fromarray(np.clip(tex, 0, 255).astype(np.uint8)).save(f'{OUT}/mano.webp', quality=88, method=6)

# ---- due facce di texture: i vertici sul confine si raddoppiano (le normali restano quelle vere)
back = (fn[:, 2] < 0).astype(int); key = {}; order = []; index = []
for f, s in zip(tri, back):
    for q in f:
        k = (int(q), int(s))
        if k not in key: key[k] = len(order); order.append(k)
        index.append(key[k])
q = np.array([o[0] for o in order]); s = np.array([o[1] for o in order])
uv = np.stack([((v[q, 0] - X0) / (X1 - X0) + s) / 2, (v[q, 1] - Y0) / (Y1 - Y0)], 1)
top = np.argsort(-W[q], 1)[:, :4]; tw = np.take_along_axis(W[q], top, 1); tw /= tw.sum(1, keepdims=True)

# ---- presa: angoli delle dita che avvolgono un'impugnatura di raggio R inclinata di tau rispetto al palmo
R, GY, GZ = 3.05, 7.9, 5.0; THUMBS = []
def grip(tau, near=None):
    ct = 1 / np.tan(np.radians(tau)); g = np.array([1, ct, 0]) / np.hypot(1, ct); G0 = np.array([0, GY, GZ])
    dist = lambda P: np.linalg.norm((P - G0) - np.outer((P - G0) @ g, g), axis=1)
    res = []
    for f in FING:
        ang = []
        for j in range(3):
            best = None
            for a in np.radians(np.arange(0, 112, 1.)):
                p = chain(f, ang + [a] + [0] * (2 - j)); seg = p[j] + (p[j + 1] - p[j]) * np.linspace(0, 1, 9)[:, None]; r = np.interp(np.linspace(0, 1, 9), [0, 1], [f[2][j], f[2][j + 1]])
                if (dist(seg)[1:] - r[1:]).min() < R - .05: break
                best = a
            ang.append(best if best is not None else 0.)
        res += ang
    def th(x):
        A = [rotz(x[2]) @ rotx(x[0]) @ np.array([[np.cos(x[1]), 0, np.sin(x[1])], [0, 1, 0], [-np.sin(x[1]), 0, np.cos(x[1])]])]; A.append(A[0] @ rotx(x[3])); A.append(A[1] @ rotx(x[4])); p = [THUMB[0]]
        for j in range(3): p.append(p[-1] + A[j] @ (THUMB[j + 1] - THUMB[j]))
        return p
    want = lambda x, a, r: G0 + g * ((x - G0[0]) / g[0]) + r * (np.cos(a) * np.cross([1, 0, 0], np.cross(g, [0, 0, 1])) * 0 + np.cos(a) * np.array([0, 0, 1]) + np.sin(a) * np.cross(g, [0, 0, 1]))
    sg = 1 if np.cross(g, [0, 0, 1])[1] < 0 else -1; tip, ip = want(3.0, np.radians(12) * sg, R + .95), want(4.6, np.radians(62) * sg, R + 1.2)
    def cost(x):
        p = th(x); seg = np.concatenate([p[j] + (p[j + 1] - p[j]) * np.linspace(.2, 1, 6)[:, None] for j in range(3)]); return np.concatenate([(p[3] - tip), .8 * (p[2] - ip), .12 * x if near is None else .9 * (x - near), 3 * np.minimum(0, dist(seg) - R - 1.0)])
    r = optimize.least_squares(cost, [.4, -.4, .2, .2, .2] if near is None else near, bounds=([-1.3] * 3 + [-.05, 0], [1.3] * 3 + [1.0, 1.2])); p = th(r.x); THUMBS.append(r.x); print('pollice', tau, np.round(np.degrees(r.x)), 'dist', np.round(dist(np.array(p)), 1))
    return [round(float(a), 3) for a in res] + [round(float(a), 3) for a in r.x]
json.dump({'bones': [[b, p, [round(float(c) / 100, 5) for c in q_]] for b, p, q_ in BONES], 'rest': round(float(REST), 4), 'grip': [0, GY / 100, GZ / 100], 'tau': [44, 64, 90], 'close': (lambda b, c: [grip(44, THUMBS[0]), b, c])(grip(64), grip(90, THUMBS[0])),
           'position': [round(float(a) / 100, 4) for a in v[q].ravel()], 'normal': [round(float(a), 3) for a in n[q].ravel()], 'uv': [round(float(a), 4) for a in uv.ravel()],
           'skinIndex': [int(a) for a in top.ravel()], 'skinWeight': [round(float(a), 3) for a in tw.ravel()], 'index': index}, open(f'{OUT}/mano.json', 'w'), separators=(',', ':'))
print('vertici', len(order), 'triangoli', len(index) // 3)
