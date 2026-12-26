# Angelo in volo (cappella, js/world/angel-flight.js): dal ritaglio frontale al corpo 3D con ossa, piu' la tavola delle piume. uso: corpo3d.py [triangoli=13000]
# Stesso metodo di tools/entita/corpo.py: la sagoma viene "gonfiata" (Poisson), il rilievo fine viene dal chiaroscuro. Unita': altezza = 1250 px = 1.
import sys, json, numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.sparse import coo_matrix, diags
from scipy.spatial import cKDTree
from skimage import measure
import fast_simplification
TRI = int(sys.argv[1]) if len(sys.argv) > 1 else 13000; OUT = 'assets/models/angelo'
I = np.asarray(Image.open('assets/tex/angelo/body.webp').convert('RGBA')).astype(np.float32); H, W = I.shape[:2]; m = I[..., 3] > 110; CX = 378.
lab, n = nd.label(m); m = lab == 1 + np.argmax(nd.sum(m, lab, range(1, n + 1))); m = nd.binary_opening(nd.binary_closing(m, iterations=3), iterations=2) | (m & (np.mgrid[:H, :W][0] < 860)); yy, xx = np.mgrid[:H, :W].astype(np.float32)
ln = lambda x: np.interp(yy, [300, 360, 450, 570, 650, 820], [283, 277, 280, 268, 258, 256]); arm = lambda X: m & (X < ln(X)) & (yy > 262) & (yy < 830); aD, aS = arm(xx), arm(2 * CX - xx); head = m & (yy < 222)

def inflate(m, it=120):
    fs = [m]
    while min(fs[-1].shape) > 50: fs.append(fs[-1][::2, ::2])
    u = np.zeros(fs[-1].shape)
    for l in range(len(fs) - 1, -1, -1):
        q = fs[l]; h2 = 4. ** l
        if u.shape != q.shape: u = nd.zoom(u, (q.shape[0] / u.shape[0], q.shape[1] / u.shape[1]), order=1)
        P = np.pad(u * q, 1); red = (np.indices(q.shape).sum(0) % 2) == 0
        for i in range(300 if l == len(fs) - 1 else it):
            for c in (red, ~red): nb = (P[:-2, 1:-1] + P[2:, 1:-1] + P[1:-1, :-2] + P[1:-1, 2:] + 2 * h2) / 4; o = P[1:-1, 1:-1]; k = c & q; o[k] += (1.7 if i < it * .75 else 1.) * (nb[k] - o[k])
        u = P[1:-1, 1:-1].copy()
    return np.sqrt(np.maximum(u, 0))
R = np.maximum.reduce([inflate(m & ~aD & ~aS), inflate(aD), inflate(aS)])
y = np.arange(H); kf = np.interp(y, [60, 120, 200, 230, 290, 380, 470, 560, 640, 900, 1285], [1.15, 1.2, 1.1, 1., .62, .74, .66, .62, .66, .62, .6]); kb = np.interp(y, [60, 120, 200, 230, 290, 380, 470, 560, 640, 900, 1285], [1.3, 1.45, 1.1, 1., .72, .70, .55, .62, .72, .62, .6])
zc = np.interp(y, [60, 210, 260, 380, 500, 620, 1285], [16, 12, -4, -8, 0, 0, 0]); f = lambda a: np.broadcast_to(a[:, None], (H, W)).astype(np.float32).copy(); kf, kb, zc = f(kf), f(kb), f(zc)
for a in (aD, aS): kf[a] = kb[a] = 1.; zc[a] = np.interp(yy[a], [262, 480, 690, 815], [-8, -14, 4, 18])
near = nd.distance_transform_edt(~m, return_indices=True)[1]; sm = lambda q, s: nd.gaussian_filter(q[near[0], near[1]], s); kf, kb, zc = sm(kf, 6), sm(kb, 6), sm(zc, 6)
def pad(rgb, k): k = nd.binary_erosion(k, iterations=2); i = nd.distance_transform_edt(~k, return_indices=True)[1]; r = rgb[i[0], i[1]]; return np.where(k[..., None], rgb, np.dstack([nd.gaussian_filter(r[..., c], 2) for c in range(3)]))
rgb = pad(I[..., :3], m); L = np.log(rgb.mean(2) + 18); wt = m.astype(np.float32); g = lambda s: nd.gaussian_filter(L * wt, s) / (nd.gaussian_filter(wt, s) + 1e-4); rel = np.zeros_like(L)
for s, k in ((.8, .8), (1.6, 1.6), (3.2, 3.), (6.4, 4.5), (12.8, 5.)): rel += np.clip(g(s) - g(s * 2), -.6, .5) * k
rel = np.where(m, rel, 0) * np.clip(nd.distance_transform_edt(m) / 8, 0, 1)

q = 2; s_ = lambda a: a[::q, ::q]; r0 = s_(nd.gaussian_filter(np.where(m, R, -nd.distance_transform_edt(~m) * .9), 1.)); h2 = s_(nd.gaussian_filter(rel, 1.2)); zs = np.arange(-110, 112, q, dtype=np.float32); V = np.empty((len(zs),) + r0.shape, np.float32); skirt = s_((yy > 640) & ~aD & ~aS)
for i, z in enumerate(zs): d = z - s_(zc); h = np.where(d > 0, (d - h2) / s_(kf), (-d - h2 * skirt) / s_(kb)); V[i] = (np.sign(r0) * r0 * r0 - np.sign(h) * h * h) / (np.abs(r0) + np.abs(h) + 6)
lab, n = nd.label(V > 0); V[(lab > 0) & (lab != 1 + np.argmax(nd.sum(V > 0, lab, range(1, n + 1))))] = -1
v, F, _, _ = measure.marching_cubes(np.pad(V, 1, constant_values=-5), 0); v = (v - 1) * q; v = np.stack([v[:, 2], v[:, 1], v[:, 0] + zs[0]], 1).astype(np.float32); F = F.astype(np.int32)
def adj(f, n): e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); A = coo_matrix((np.ones(len(e), np.float32), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr(); A.data[:] = 1; return diags(1 / np.maximum(1, np.asarray(A.sum(1)).ravel())) @ A
A = adj(F, len(v))
for i in range(4): v = v + .5 * (A @ v - v); v = v - .52 * (A @ v - v)
if np.einsum('ij,ij->', v[F[:, 0]], np.cross(v[F[:, 1]], v[F[:, 2]])) < 0: F = F[:, ::-1]
c = np.cross(v[F[:, 1]] - v[F[:, 0]], v[F[:, 2]] - v[F[:, 0]]); N0 = np.zeros_like(v); [np.add.at(N0, F[:, k], c) for k in range(3)]; N0 /= np.linalg.norm(N0, axis=1, keepdims=True) + 1e-9
lv, lf = v, F
while len(lf) > TRI * 1.02:
    k = len(lf); lv, lf = fast_simplification.simplify(np.ascontiguousarray(lv, np.float32), np.ascontiguousarray(lf, np.int32), target_reduction=max(.02, min(.6, 1 - TRI / len(lf))), agg=6)
    if len(lf) > k * .99: break
used = np.unique(lf); re = np.full(len(lv), -1); re[used] = np.arange(len(used)); lv, lf = np.asarray(lv)[used], re[lf]; N = N0[cKDTree(v).query(lv, k=6)[1]].sum(1); N /= np.linalg.norm(N, axis=1, keepdims=True)

J = [('bacino', -1, 378, 610, 0), ('ventre', 0, 378, 510, 0), ('petto', 1, 378, 400, 0), ('collo', 2, 378, 262, -4), ('testa', 3, 378, 205, 8)]; nm = {j[0]: i for i, j in enumerate(J)}; tip = {4: (378, 80, 10)}
def jo(n, p, *c): nm[n] = len(J); J.append((n, nm[p], *c))
for s, X in (('D', lambda x: x), ('S', lambda x: 2 * CX - x)): jo('spalla' + s, 'petto', X(262), 298, -8); jo('gomito' + s, 'spalla' + s, X(228), 492, -14); jo('polso' + s, 'gomito' + s, X(212), 685, 4); tip[nm['polso' + s]] = (X(232), 800, 16)
jo('gonna1', 'bacino', 378, 680, 0); jo('gonna2', 'gonna1', 378, 880, 0); jo('gonna3', 'gonna2', 378, 1090, 0); tip[nm['gonna3']] = (378, 1300, 0)
pos = np.array([j[2:] for j in J], float); D = np.empty((len(lv), len(J)))
for i in range(len(J)):
    ch = [pos[k] for k, j in enumerate(J) if j[1] == i and not (i == 2 and j[0].startswith('spalla'))] or [tip[i]]; ds = []
    for e in ch: a, b = pos[i], np.array(e, float); ab = b - a; t = np.clip(((lv - a) @ ab) / (ab @ ab), 0, 1); p = lv - a - t[:, None] * ab; ds.append(np.linalg.norm(p * ([.35, 1, .6] if not J[i][0][-1] in 'DS' else [1, 1, 1]), axis=1))
    D[:, i] = np.min(ds, 0)
xi, yi = np.clip(lv[:, 0].round().astype(int), 0, W - 1), np.clip(lv[:, 1].round().astype(int), 0, H - 1); yi, xi = near[0][yi, xi], near[1][yi, xi]; allow = np.ones((len(lv), len(J)), bool)
for s, a in (('D', aD), ('S', aS)): k = [nm[b + s] for b in ('spalla', 'gomito', 'polso')]; on = a[yi, xi]; allow[:, k] = on[:, None]; allow[np.ix_(on, [i for i in range(len(J)) if i not in k])] = 0
w = np.where(allow, 1 / (D + 5) ** 4, 0); w /= w.sum(1, keepdims=True); LA = adj(lf, len(lv))
for i in range(10): w = .5 * w + .5 * (LA @ w)
o = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, o, 1); ww /= ww.sum(1, keepdims=True); wq = np.round(ww * 255).astype(int); wq[:, 0] += 255 - wq.sum(1)
S = 1 / 1250; m3 = lambda p: np.stack([(p[..., 0] - CX) * S, (1285 - p[..., 1]) * S, p[..., 2] * S], -1); pv = m3(lv); nn = N * [1, -1, 1]; c = np.cross(pv[lf[:, 1]] - pv[lf[:, 0]], pv[lf[:, 2]] - pv[lf[:, 0]])
if (np.einsum('ij,ij->i', c, nn[lf].sum(1)) > 0).mean() < .5: lf = lf[:, ::-1]
if np.einsum('ij,ij->', pv - pv.mean(0), nn) < 0: nn = -nn; lf = lf[:, ::-1]
_, first = np.unique(lf.ravel(), return_index=True); order = lf.ravel()[np.sort(first)]; inv = np.empty(len(lv), int); inv[order] = np.arange(len(order)); lf = inv[lf]; mx = np.abs(pv).max()
open(f'{OUT}/angelo.bin', 'wb').write(b''.join([np.round(pv[order] / mx * 32767).astype('<i2').tobytes(), np.round(nn[order] * 127).astype('i1').tobytes(), o[order].astype('u1').tobytes(), wq[order].astype('u1').tobytes(), lf.astype('<u2').tobytes()]))
json.dump({'n': len(lv), 'tri': len(lf), 'scala': float(mx), 'ossa': [[j[0], j[1]] + m3(np.array(j[2:], float)).round(5).tolist() for j in J]}, open(f'{OUT}/angelo.json', 'w'), separators=(',', ':'))
gy, gx = np.gradient(nd.gaussian_filter(rel, .7)); cav = np.clip((rel - nd.gaussian_filter(rel, 7)) * .18 + .62, 0, 1); sheet = np.concatenate([rgb, np.dstack([gx * 60 + 128, gy * 60 + 128, cav * 255])], 1)
Image.fromarray(np.clip(sheet, 0, 255).astype(np.uint8)).save(f'{OUT}/corpo.webp', quality=86, method=6); print('corpo', len(lv), len(lf), pv.min(0).round(2), pv.max(0).round(2))

# ---- piume: 4 in fila (128x512 l'una), calamo in basso; rgb colore, alfa sagoma. Barbe oblique, spacchi, punte bruciate
Z = 3; FH, FW = 512 * Z, 128 * Z; rng = np.random.default_rng(5); out = []
for t in range(4):
    Y, X = np.mgrid[:FH, :FW].astype(np.float32); v_ = 1 - (Y + .5) / FH; bow = (.05 + .03 * t) * np.sin(v_ * 2.6) - .03; u_ = (X / FW - .5) * 2 - bow; wide = [.62, .74, .8, .88][t]; tipk = [.40, .34, .27, .23][t]
    prof = np.clip((v_ - .07) / .16, 0, 1) ** .6 * np.clip((1 - v_) / tipk, 0, 1) ** .55; lead = [.45, .6, .8, .9][t]; edge = np.where(u_ < 0, prof * wide, prof * wide * lead); a = np.abs(u_) / np.maximum(edge, 1e-3)
    s = v_ - np.abs(u_) * .34 * (FW / FH) * 4; nseg = 420; tab = nd.gaussian_filter1d(rng.normal(size=(2, nseg)), 1.2, axis=1); tab /= tab.std(); side = (u_ > 0).astype(int); bi = np.clip(s * nseg, 0, nseg - 1.01); j = bi.astype(int); fr = bi - j; b = tab[side, j] * (1 - fr) + tab[side, np.minimum(j + 1, nseg - 1)] * fr
    big = nd.gaussian_filter1d(rng.normal(size=(2, nseg)), 5, axis=1); big /= big.std(); B = big[side, j]; reach = 1 - .05 * np.clip(b, -1, 2) - .10 * np.clip(B - .6, 0, 2); alpha = np.clip((reach - a) * edge * FW * .5 / 1.5, 0, 1)
    gaps = (rng.random((2, nseg)) < .022).astype(np.float32); gaps = nd.maximum_filter1d(gaps, 2, axis=1) * (np.linspace(0, 1, nseg) > .18); alpha *= 1 - np.clip(nd.gaussian_filter1d(gaps, .6, axis=1)[side, j] * 1.6, 0, 1) * np.clip((a - .35) * 3, 0, 1); fluff = np.clip((.22 - v_) / .12, 0, 1); alpha *= 1 - fluff * (np.sin(s * 900) * .5 + .5) * .8
    rach = np.clip(1.3 - np.abs(u_) / (.030 * (1.15 - v_) + .006), 0, 1) * (v_ < .97); alpha = np.maximum(alpha, rach * (v_ > .0))
    lum = .50 + .10 * b * .6 + .09 * B - .20 * a + .10 * (u_ < 0) - .30 * np.clip((v_ - .72) / .28, 0, 1); hue = np.array([1.0, .93, .84]) * (1 - .10 * t) + np.array([-.03, 0, .05]) * (t % 2); col = np.clip(lum, .06, 1)[..., None] * hue * 150; col = col * (1 - rach[..., None]) + np.array([168, 148, 120]) * rach[..., None] * (1.05 - .6 * v_[..., None])
    r = np.dstack([col * alpha[..., None], alpha * 255]).reshape(512, Z, 128, Z, 4).mean((1, 3)); al = r[..., 3:] / 255; c = r[..., :3] / np.maximum(al, .02); solid = al[..., 0] > .3; i = nd.distance_transform_edt(~solid, return_indices=True)[1]; c = np.where(solid[..., None], c, c[i[0], i[1]]); out.append(np.dstack([c, r[..., 3]]))
Image.fromarray(np.clip(np.concatenate(out, 1), 0, 255).astype(np.uint8), 'RGBA').save(f'{OUT}/piume.webp', quality=88, method=6)
