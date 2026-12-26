# Angelo in volo (cappella, js/world/angel-flight.js), passo 2: dai ritagli (ritaglio3v.py) al corpo 3D con ossa, piu' le tavole di ali e piume.
# uso: corpo3d.py cartella_ritagli [triangoli=15000]. Come tools/entita/corpo.py: la sagoma viene "gonfiata" (Poisson) con gli spessori della vista di lato,
# il rilievo fine viene dal chiaroscuro. Pixel = tavola raddoppiata; unita' finali: altezza del corpo = 1400 px = 1.
import sys, json, numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.sparse import coo_matrix, diags
from scipy.spatial import cKDTree
from skimage import measure, registration
import fast_simplification
src = sys.argv[1]; TRI = int(sys.argv[2]) if len(sys.argv) > 2 else 15000; OUT = 'assets/models/angelo'; CX, Z0, BASE, K = 500., 174., 1470., 1400.
rd = lambda n: np.asarray(Image.open(f'{src}/{n}.png').convert('RGBA')).astype(np.float32)
F, S_, B = rd('fronte'), rd('lato'), rd('retro'); H, W = F.shape[:2]; yy, xx = np.mgrid[:H, :W].astype(np.float32)
clean = lambda a: nd.binary_erosion(nd.binary_closing(a[..., 3] > 127, iterations=2), iterations=2); m = clean(F); lab, n = nd.label(m); m = lab == 1 + np.argmax(nd.sum(m, lab, range(1, n + 1))); smask = clean(S_)

def nogrey(a, k):   # residui dello sfondo tra i lembi della gonna: grigi, lisci
    L = a[..., :3].mean(2); st = np.sqrt(np.maximum(0, nd.uniform_filter(L * L, 5) - nd.uniform_filter(L, 5) ** 2)); g = ((L > 100) & (st < 7) | (L > 116) & (st < 15)) & (a[..., :3].max(2) - a[..., :3].min(2) < 9) & (np.mgrid[:L.shape[0], :L.shape[1]][0] > 860); g = nd.binary_opening(g, iterations=1); return k & ~nd.binary_dilation(g, iterations=4)

# ---- retro specchiato e adattato alla sagoma davanti
Bm = B[:, ::-1]; sh = int(round(CX - (B.shape[1] - 1 - 491))); Bw = np.zeros_like(F); x0 = max(0, sh); s0 = max(0, -sh); w = min(W - x0, Bm.shape[1] - s0); Bw[:, x0:x0 + w] = Bm[:, s0:s0 + w]; bm = clean(Bw)
sd = lambda q: np.clip(nd.distance_transform_edt(q) - nd.distance_transform_edt(~q), -40, 40).astype(np.float32); a, b = sd(m), sd(bm); vy, vx = np.zeros_like(a), np.zeros_like(a)
for lev in (8, 4, 2):
    f = lambda q: nd.gaussian_filter(q, lev / 2)[::lev, ::lev]; bb = nd.map_coordinates(b, [yy + vy, xx + vx], order=1, mode='nearest'); dv, du = registration.optical_flow_ilk(f(a), f(bb), radius=9, num_warp=10, gaussian=True); z = lambda q: nd.zoom(q, (H / q.shape[0], W / q.shape[1]), order=1) * lev; vy, vx = nd.gaussian_filter(vy + z(dv), 7), nd.gaussian_filter(vx + z(du), 7)
def pad(rgb, k): k = nd.binary_erosion(k, iterations=2); i = nd.distance_transform_edt(~k, return_indices=True)[1]; r = rgb[i[0], i[1]]; return np.where(k[..., None], rgb, np.dstack([nd.gaussian_filter(r[..., c], 2) for c in range(3)]))
Bp = pad(Bw[..., :3], nogrey(Bw, bm)); back = np.dstack([nd.map_coordinates(Bp[..., c], [yy + vy, xx + vx], order=1, mode='nearest') for c in range(3)]); front = pad(F[..., :3], nogrey(F, m)); side = pad(S_[..., :3], smask)
print('retro: sagoma coincidente', round(float(((nd.map_coordinates(bm.astype(np.float32), [yy + vy, xx + vx], order=1) > .5) & m).sum() / m.sum()), 3))

# ---- parti, gonfiatura, spessori dalla vista di lato
def armm(X): line = np.interp(yy, [300, 412, 430], [388, 372, 366]); return m & (yy > 300) & (yy < 880) & (X < line) & ~((X > 340) & (yy > 640))
aD, aS = armm(xx), armm(2 * CX - xx); head = m & (yy < 250)
def inflate(q0, it=120):
    fs = [q0]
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
trunk = m & ~aD & ~aS; R = np.maximum.reduce([inflate(trunk), inflate(aD), inflate(aS)]); y = np.arange(H)
P = np.array([[36, 676, 681], [42, 660, 697], [50, 650, 705], [75, 640, 714], [95, 643, 716], [108, 650, 713], [120, 655, 703], [128, 655, 688], [140, 648, 688], [155, 637, 690], [170, 627, 698], [190, 621, 706], [210, 621, 712], [230, 624, 714], [250, 628, 715], [270, 634, 712], [290, 640, 708], [305, 640, 706], [320, 631, 706], [335, 626, 705], [360, 624, 708], [430, 624, 709], [520, 622, 708], [600, 621, 706], [655, 622, 702], [690, 634, 690], [715, 632, 706], [735, 632, 726]], float)
bk = nd.gaussian_filter1d((np.interp(y / 2, P[:, 0], P[:, 1]) - 580) * 2 - Z0, 5); fr = nd.gaussian_filter1d((np.interp(y / 2, P[:, 0], P[:, 2]) - 580) * 2 - Z0, 5); mid = (fr + bk) / 2; mx = np.array([R[j][trunk[j]].max() if trunk[j].any() else np.nan for j in y]); ok = ~np.isnan(mx); mx = nd.gaussian_filter1d(np.maximum(np.interp(y, y[ok], mx[ok]), 14), 7)
r = R / mx[:, None]; r = np.where(r > .85, .85 + .2 * np.tanh((r - .85) / .2), r); prof = r ** np.where(yy < 250, .9, .78) / np.maximum(R, 1.); f = lambda q: np.broadcast_to(q[:, None], (H, W)).astype(np.float32).copy(); zc, kf, kb = f(mid), (f(fr - mid) * prof).astype(np.float32), (f(mid - bk) * prof).astype(np.float32)
pts = [(352, 345, -26), (262, 545, -34), (140, 700, 78), (112, 760, 104), (100, 850, 128)]
for reg, X in ((aD, xx), (aS, 2 * CX - xx)):   # braccia: tonde, con il gomito indietro e la mano avanti come nella vista di lato
    best = np.full((H, W), 1e9, np.float32); zz = np.zeros_like(best)
    for (ax, ay, az), (bx, by, bz) in zip(pts, pts[1:]): dx, dy = bx - ax, by - ay; t = np.clip(((X - ax) * dx + (yy - ay) * dy) / (dx * dx + dy * dy), 0, 1); d = np.hypot(X - ax - dx * t, yy - ay - dy * t); k = d < best; best = np.where(k, d, best); zz = np.where(k, az + (bz - az) * t, zz)
    zc[reg] = zz[reg]; kf[reg] = kb[reg] = np.interp(yy[reg], [690, 740, 800, 830], [1., .72, .8, 1.])
near = nd.distance_transform_edt(~m, return_indices=True)[1]; sm = lambda q, s: nd.gaussian_filter(q[near[0], near[1]], s); zc, kf, kb = sm(zc, 9), sm(kf, 7), sm(kb, 7)
def relief(rgb, k):
    L = np.log(rgb.mean(2) + 16); wt = k.astype(np.float32); g = lambda s: nd.gaussian_filter(L * wt, s) / (nd.gaussian_filter(wt, s) + 1e-4); h = np.zeros_like(L)
    for s, q in ((.9, .8), (1.8, 1.8), (3.6, 3.6), (7.2, 5.5), (14., 7.)): h += np.clip(g(s) - g(s * 2), -.6, .5) * q
    return np.where(k, h, 0) * np.clip(nd.distance_transform_edt(k) / 8, 0, 1)
hf, hb, hs = relief(front, m), relief(back, m), relief(side, smask)

# ---- volume, superficie, alleggerimento
q = 2; s_ = lambda a: a[::q, ::q]; r0 = s_(nd.gaussian_filter(np.where(m, R, -nd.distance_transform_edt(~m) * .9), 1.)); f2, b2 = s_(nd.gaussian_filter(hf, 1.2)), s_(nd.gaussian_filter(hb, 1.2)); zs = np.arange(-120, 172, q, dtype=np.float32); V = np.empty((len(zs),) + r0.shape, np.float32); kf2, kb2 = np.maximum(s_(kf), .25), np.maximum(s_(kb), .25)
for i, z in enumerate(zs): d = z - s_(zc); h = np.where(d > 0, (d - f2) / kf2, (-d - b2) / kb2); V[i] = (np.sign(r0) * r0 * r0 - np.sign(h) * h * h) / (np.abs(r0) + np.abs(h) + 6)
lab, n = nd.label(V > 0); V[(lab > 0) & (lab != 1 + np.argmax(nd.sum(V > 0, lab, range(1, n + 1))))] = -1
v, G, _, _ = measure.marching_cubes(np.pad(V, 1, constant_values=-5), 0); v = (v - 1) * q; v = np.stack([v[:, 2], v[:, 1], v[:, 0] + zs[0]], 1).astype(np.float32); G = G.astype(np.int32)
def adj(f, n): e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); A = coo_matrix((np.ones(len(e), np.float32), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr(); A.data[:] = 1; return diags(1 / np.maximum(1, np.asarray(A.sum(1)).ravel())) @ A
A = adj(G, len(v))
for i in range(4): v = v + .5 * (A @ v - v); v = v - .52 * (A @ v - v)
if np.einsum('ij,ij->', v[G[:, 0]], np.cross(v[G[:, 1]], v[G[:, 2]])) < 0: G = G[:, ::-1]
c = np.cross(v[G[:, 1]] - v[G[:, 0]], v[G[:, 2]] - v[G[:, 0]]); N0 = np.zeros_like(v); [np.add.at(N0, G[:, k], c) for k in range(3)]; N0 /= np.linalg.norm(N0, axis=1, keepdims=True) + 1e-9
lv, lf = v, G
while len(lf) > TRI * 1.02:
    k = len(lf); lv, lf = fast_simplification.simplify(np.ascontiguousarray(lv, np.float32), np.ascontiguousarray(lf, np.int32), target_reduction=max(.02, min(.6, 1 - TRI / len(lf))), agg=6)
    if len(lf) > k * .99: break
used = np.unique(lf); re = np.full(len(lv), -1); re[used] = np.arange(len(used)); lv, lf = np.asarray(lv)[used], re[lf]; N = N0[cKDTree(v).query(lv, k=6)[1]].sum(1); N /= np.linalg.norm(N, axis=1, keepdims=True)

# ---- ossa e pesi
zm = lambda y_: float(mid[int(y_)]); J = [('bacino', -1, 500, 700, zm(700)), ('ventre', 0, 500, 590, zm(590)), ('petto', 1, 500, 460, zm(460)), ('collo', 2, 500, 290, -30), ('testa', 3, 500, 225, -8)]; nm = {j[0]: i for i, j in enumerate(J)}; tip = {4: (500, 90, 10)}
def jo(n, p, *c): nm[n] = len(J); J.append((n, nm[p], *c))
for s, X in (('D', lambda x: x), ('S', lambda x: 2 * CX - x)): jo('spalla' + s, 'petto', X(352), 345, -26); jo('gomito' + s, 'spalla' + s, X(262), 545, -34); jo('polso' + s, 'gomito' + s, X(140), 700, 78); tip[nm['polso' + s]] = (X(100), 850, 128)
jo('gonna1', 'bacino', 500, 780, zm(780)); jo('gonna2', 'gonna1', 500, 1000, zm(1000)); jo('gonna3', 'gonna2', 500, 1230, zm(1230)); tip[nm['gonna3']] = (500, 1470, -10)
pos = np.array([j[2:] for j in J], float); D = np.empty((len(lv), len(J)))
for i in range(len(J)):
    ch = [pos[k] for k, j in enumerate(J) if j[1] == i and not (i == 2 and j[0].startswith('spalla'))] or [tip[i]]; ds = []
    for e in ch: a, b = pos[i], np.array(e, float); ab = b - a; t = np.clip(((lv - a) @ ab) / (ab @ ab), 0, 1); p = lv - a - t[:, None] * ab; ds.append(np.linalg.norm(p * ([.35, 1, .5] if not J[i][0][-1] in 'DS' else [1, 1, 1]), axis=1))
    D[:, i] = np.min(ds, 0)
xi, yi = np.clip(lv[:, 0].round().astype(int), 0, W - 1), np.clip(lv[:, 1].round().astype(int), 0, H - 1); yi, xi = near[0][yi, xi], near[1][yi, xi]; allow = np.ones((len(lv), len(J)), bool)
for s, a in (('D', aD), ('S', aS)): k = [nm[b + s] for b in ('spalla', 'gomito', 'polso')]; on = a[yi, xi]; allow[:, k] = on[:, None]; allow[np.ix_(on, [i for i in range(len(J)) if i not in k])] = 0
w = np.where(allow, 1 / (D + 5) ** 4, 0); w /= w.sum(1, keepdims=True); LA = adj(lf, len(lv))
for i in range(12): w = .5 * w + .5 * (LA @ w)
o = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, o, 1); ww /= ww.sum(1, keepdims=True); wq = np.round(ww * 255).astype(int); wq[:, 0] += 255 - wq.sum(1)
m3 = lambda p: np.stack([(p[..., 0] - CX) / K, (BASE - p[..., 1]) / K, p[..., 2] / K], -1); pv = m3(lv); nn = N * [1, -1, 1]; c = np.cross(pv[lf[:, 1]] - pv[lf[:, 0]], pv[lf[:, 2]] - pv[lf[:, 0]])
if (np.einsum('ij,ij->i', c, nn[lf].sum(1)) > 0).mean() < .5: lf = lf[:, ::-1]
if np.einsum('ij,ij->', pv - pv.mean(0), nn) < 0: nn = -nn; lf = lf[:, ::-1]
_, first = np.unique(lf.ravel(), return_index=True); order = lf.ravel()[np.sort(first)]; inv = np.empty(len(lv), int); inv[order] = np.arange(len(order)); lf = inv[lf]; mx_ = np.abs(pv).max()
open(f'{OUT}/angelo.bin', 'wb').write(b''.join([np.round(pv[order] / mx_ * 32767).astype('<i2').tobytes(), np.round(nn[order] * 127).astype('i1').tobytes(), o[order].astype('u1').tobytes(), wq[order].astype('u1').tobytes(), lf.astype('<u2').tobytes()]))
json.dump({'n': len(lv), 'tri': len(lf), 'scala': float(mx_), 'px': K, 'cx': CX, 'base': BASE, 'lato': Z0, 'ossa': [[j[0], j[1]] + m3(np.array(j[2:], float)).round(5).tolist() for j in J]}, open(f'{OUT}/angelo.json', 'w'), separators=(',', ':'))
print('corpo', len(lv), len(lf), pv.min(0).round(2), pv.max(0).round(2))

# ---- atlante del corpo a 3/4 di scala, 1536x1100: fronte (0,0) | retro (690,0), x da 40 a 960 | testa di lato (1390,0), x da 80 a 274. colore; pendenza (rg) + ombra (b)
AW, AH, E = 1536, 1100, .75; col = np.full((AH, AW, 3), 40, np.float32); nrm = np.full((AH, AW, 3), (128, 128, 160), np.float32)
def shade(h): gy, gx = np.gradient(nd.gaussian_filter(h, .8)); return np.dstack([gx * 60 + 128, gy * 60 + 128, np.clip((h - nd.gaussian_filter(h, 8)) * .15 + .62, 0, 1) * 255])
def put(rgb, h, x0, x1, y0, y1, ax):
    for dst, a in ((col, rgb), (nrm, shade(h))): p = np.clip(a[y0:y1, x0:x1], 0, 255).astype(np.uint8); im = np.asarray(Image.fromarray(p).resize((round((x1 - x0) * E), round((y1 - y0) * E)), Image.LANCZOS)); dst[:im.shape[0], ax:ax + im.shape[1]] = im
put(front, hf, 40, 960, 40, 1500, 0); put(back, hb, 40, 960, 40, 1500, 690); put(side, hs, 80, 274, 40, 300, 1390)
Image.fromarray(col.astype(np.uint8)).save(f'{OUT}/corpo.webp', quality=88, method=6); Image.fromarray(nrm.astype(np.uint8)).save(f'{OUT}/rilievo.webp', quality=86, method=6)

# ---- ali: sotto (y 0-489) e sopra (y 512-1001), 1024 px di larghezza, 2010 px di ritaglio; colore esteso oltre il bordo, alfa = sagoma senza l'osso staccato
T = np.zeros((1024, 1024, 4), np.float32)
for i, n in enumerate(('ala_sotto', 'ala_sopra')):
    a = rd(n); al = a[..., 3] > 200; L = a[..., :3].mean(2); sat = a[..., :3].max(2) - a[..., :3].min(2); e = nd.distance_transform_edt(al); al &= ~((e < 14) & (L > 108) & (sat < 16)); al = nd.binary_erosion(al, iterations=2); al[:, :150] = 0; rgb = pad(a[..., :3], al)
    p = np.dstack([rgb, nd.gaussian_filter(al.astype(np.float32), 1.) * 255]).astype(np.uint8); c = np.asarray(Image.fromarray(p[..., :3]).resize((1024, 489), Image.LANCZOS)); z = np.asarray(Image.fromarray(p[..., 3]).resize((1024, 489), Image.LANCZOS)); T[512 * i:512 * i + 489, :, :3] = c; T[512 * i:512 * i + 489, :, 3] = z
Image.fromarray(np.clip(T, 0, 255).astype(np.uint8), 'RGBA').save(f'{OUT}/ali.webp', quality=88, method=6)

# ---- forma delle piume: 4 in fila (128x512 l'una), calamo in basso; r = chiaroscuro delle barbe, alfa = sagoma con spacchi
Z = 3; FH, FW = 512 * Z, 128 * Z; rng = np.random.default_rng(5); out = []
for t in range(4):
    Y, X = np.mgrid[:FH, :FW].astype(np.float32); v_ = 1 - (Y + .5) / FH; bow = (.05 + .03 * t) * np.sin(v_ * 2.6) - .03; u_ = (X / FW - .5) * 2 - bow; wide = [.62, .74, .8, .88][t]; tipk = [.40, .34, .27, .23][t]
    prof = np.clip((v_ - .07) / .16, 0, 1) ** .6 * np.clip((1 - v_) / tipk, 0, 1) ** .55; lead = [.45, .6, .8, .9][t]; edge = np.where(u_ < 0, prof * wide, prof * wide * lead); a = np.abs(u_) / np.maximum(edge, 1e-3)
    s = v_ - np.abs(u_) * .34 * (FW / FH) * 4; nseg = 420; tab = nd.gaussian_filter1d(rng.normal(size=(2, nseg)), 1.2, axis=1); tab /= tab.std(); sd_ = (u_ > 0).astype(int); bi = np.clip(s * nseg, 0, nseg - 1.01); j = bi.astype(int); fr_ = bi - j; b = tab[sd_, j] * (1 - fr_) + tab[sd_, np.minimum(j + 1, nseg - 1)] * fr_
    big = nd.gaussian_filter1d(rng.normal(size=(2, nseg)), 5, axis=1); big /= big.std(); Bg = big[sd_, j]; reach = 1 - .05 * np.clip(b, -1, 2) - .10 * np.clip(Bg - .6, 0, 2); alpha = np.clip((reach - a) * edge * FW * .5 / 1.5, 0, 1); rach = np.clip(1.3 - np.abs(u_) / (.030 * (1.15 - v_) + .006), 0, 1) * (v_ < .97); alpha = np.maximum(alpha, rach)
    lum = np.clip(.62 + .05 * b + .05 * Bg - .34 * np.clip(a, 0, 1) ** 3 + .25 * rach, 0, 1); q_ = np.dstack([lum * alpha, alpha]).reshape(512, Z, 128, Z, 2).mean((1, 3)); al = q_[..., 1]; lu = q_[..., 0] / np.maximum(al, .02); i = nd.distance_transform_edt(al < .3, return_indices=True)[1]; lu = np.where(al > .3, lu, lu[i[0], i[1]]); out.append(np.dstack([lu, lu, lu, al]) * 255)
Image.fromarray(np.clip(np.concatenate(out, 1), 0, 255).astype(np.uint8), 'RGBA').save(f'{OUT}/piume.webp', quality=86, method=6)
