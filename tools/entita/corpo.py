# Entita' cosmica, passo 2: dalle tre viste ritagliate al corpo 3D con ossa. uso: corpo.py cartella_ritagli cartella_uscita
# Volume: ogni sagoma viene "gonfiata" (equazione di Poisson: una striscia diventa un cilindro), con gli spessori misurati nella vista di lato;
# il rilievo fine viene dal chiaroscuro. Misure in pixel della tavola raddoppiata; z = profondita' verso chi guarda, 0 = x 195 della vista di lato.
import sys, json, numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.sparse import coo_matrix, diags
from skimage import measure, registration
import fast_simplification
src, out = sys.argv[1], sys.argv[2]; TRI = int(sys.argv[3]) if len(sys.argv) > 3 else 36000
rd = lambda n: np.asarray(Image.open(f'{src}/{n}.png').convert('RGBA')).astype(np.float32)
F, S_, B = rd('fronte'), rd('lato'), rd('retro'); H, W = F.shape[:2]; CX, HY, HR = 502., 473., 36.5
mask = F[..., 3] > 127; yy, xx = np.mgrid[:H, :W].astype(np.float32)
hole = np.hypot(xx - CX, yy - HY) < 60; full = mask | hole

# ---- retro specchiato e adattato alla sagoma davanti
Bm = B[:, ::-1]; shift = int(round(CX - (B.shape[1] - 1 - 481.5))); Bw = np.zeros_like(F); x0 = max(0, shift); w = min(W - x0, Bm.shape[1] - max(0, -shift)); Bw[:, x0:x0 + w] = Bm[:, max(0, -shift):max(0, -shift) + w]
sd = lambda m: np.clip(nd.distance_transform_edt(m) - nd.distance_transform_edt(~m), -40, 40).astype(np.float32)
bmask = Bw[..., 3] > 127; a, b = sd(mask), sd(bmask); vy, vx = np.zeros_like(a), np.zeros_like(a)
for lev in (8, 4, 2):
    f = lambda q: nd.gaussian_filter(q, lev / 2)[::lev, ::lev]; bb = nd.map_coordinates(b, [yy + vy, xx + vx], order=1, mode='nearest')
    dv, du = registration.optical_flow_ilk(f(a), f(bb), radius=9, num_warp=12, gaussian=True); z = lambda q: nd.zoom(q, (H / q.shape[0], W / q.shape[1]), order=1) * lev
    vy, vx = nd.gaussian_filter(vy + z(dv), 6), nd.gaussian_filter(vx + z(du), 6)
def pad(rgb, m):   # estende i colori oltre il bordo
    m = nd.binary_erosion(m, iterations=3); i = nd.distance_transform_edt(~m, return_indices=True)[1]; r = rgb[i[0], i[1]]; s = np.dstack([nd.gaussian_filter(r[..., c], 2) for c in range(3)]); return np.where(m[..., None], rgb, s)
Bpad = pad(Bw[..., :3], bmask); back = np.dstack([nd.map_coordinates(Bpad[..., c], [yy + vy, xx + vx], order=1, mode='nearest') for c in range(3)])
wm = nd.map_coordinates(bmask.astype(np.float32), [yy + vy, xx + vx], order=1) > .5; print('retro: sagoma coincidente', round(float((wm & mask).sum() / (wm | mask).sum()), 3))
front = pad(F[..., :3], mask); side = pad(S_[..., :3], S_[..., 3] > 127)

# ---- parti
sg = lambda ax, ay, bx, by: (bx - ax) * (yy - ay) - (by - ay) * (xx - ax)
def arm_mask(X): return full & (yy > 300) & (X < 356) & (((356 - 338) * (yy - 330) - (482 - 330) * (X - 338) > 0) & (yy <= 482) | (yy > 482)) & ~((yy > 640) & (X > 250))
armA, armB = arm_mask(xx), arm_mask(2 * CX - xx)
legs = full & (yy > 800) & ~armA & ~armB & (xx > 200) & (xx < 800); head = full & (yy < 312) & (np.abs(xx - CX) < 125) & ((np.abs(xx - CX) < 62 - np.maximum(0, yy - 245) * .55) | (yy < 235))
skull = ((xx - CX) / 72) ** 2 + ((yy - 190) / 88) ** 2 < 1; horn = head & ~skull & (yy < 205); torso = full & ~armA & ~armB & ~legs & ~head

# ---- gonfiatura
def inflate(m, it=5):
    fs = [m]; 
    while min(fs[-1].shape) > 60: fs.append(fs[-1][::2, ::2])
    u = np.zeros(fs[-1].shape)
    for l in range(len(fs) - 1, -1, -1):
        q = fs[l]; h2 = 4. ** l
        if u.shape != q.shape: u = nd.zoom(u, (q.shape[0] / u.shape[0], q.shape[1] / u.shape[1]), order=1)
        P = np.pad(u * q, 1); red = (np.indices(q.shape).sum(0) % 2) == 0
        for i in range(400 if l == len(fs) - 1 else 120):
            for c in (red, ~red):
                n = (P[:-2, 1:-1] + P[2:, 1:-1] + P[1:-1, :-2] + P[1:-1, 2:] + 2 * h2) / 4; o = P[1:-1, 1:-1]; k = c & q; o[k] += 1.75 * (n[k] - o[k]) if i < 90 else n[k] - o[k]
        u = P[1:-1, 1:-1].copy()
    return u
u = inflate(full); R = np.sqrt(np.maximum(u, 0))   # mezzo spessore "a sezione tonda"

# ---- profili di lato: y, davanti, dietro
P = np.array([[60,1262,1262],[107,1165,1222],[130,1118,1240],[160,1094,1250],[200,1080,1252],[240,1086,1243],[270,1091,1238],[300,1103,1240],[312,1125,1252],[335,1150,1264],[362,1138,1288],[400,1106,1300],[440,1092,1306],[480,1088,1304],[540,1088,1292],[580,1096,1280],[620,1106,1268],[650,1103,1262],[700,1103,1280],[750,1108,1292],[800,1113,1286],[840,1115,1264],[900,1118,1255],[960,1128,1248],[1020,1138,1243],[1080,1140,1255],[1130,1163,1283],[1180,1178,1289],[1230,1190,1288],[1300,1198,1281],[1350,1198,1282],[1400,1170,1286],[1472,1150,1270]], float)
fr = nd.gaussian_filter1d(1195 - np.interp(np.arange(H), P[:, 0], P[:, 1]), 5); bk = nd.gaussian_filter1d(1195 - np.interp(np.arange(H), P[:, 0], P[:, 2]), 5)
zc = np.zeros((H, W), np.float32); sf = np.ones_like(zc); sb = np.ones_like(zc)
def rows(reg, c, pw=1., mx=None):   # scala riga per riga perche' il punto piu' spesso tocchi i profili
    if mx is None: mx = np.array([R[y][reg[y]].max() if reg[y].any() else np.nan for y in range(H)])
    ok = ~np.isnan(mx); mx = np.interp(np.arange(H), np.where(ok)[0], mx[ok]); mx = nd.gaussian_filter1d(np.maximum(mx, 12), 7)
    r = R / mx[:, None]; r = np.where(r > .85, .85 + .2 * np.tanh((r - .85) / .2), r) ** pw / np.maximum(R, 1.)
    zc[reg] = np.broadcast_to(c[:, None], (H, W))[reg]; sf[reg] = ((fr - c)[:, None] * r)[reg]; sb[reg] = ((c - bk)[:, None] * r)[reg]
mid = (fr + bk) / 2; rows(torso | legs, mid + np.interp(np.arange(H), [330, 420, 600, 700], [0, 4, 8, -4]), .8, np.where(np.arange(H) < 815, np.array([R[y][torso[y]].max() if torso[y].any() else np.nan for y in range(H)]), np.nan)); rows(head, np.interp(np.arange(H), [100, 200, 260, 312], [-4, 14, 40, 52]), .85)
keep = zc.copy(), sf.copy(), sb.copy(); t = np.clip((np.arange(H) - 690) / 150, 0, 1)[:, None]; t = t * t * (3 - 2 * t)
for s in (-1, 1):   # cosce: dal bacino in giu' passano gradualmente dallo spessore del tronco al loro
    g = (torso | legs) & ((xx - CX) * s >= 0) & (yy > 690); col_ = R[np.arange(H), np.interp(np.arange(H), [700, 1080, 1360, 1472], [CX + s * 92, CX + s * 109, CX + s * 136, CX + s * 160]).astype(int)]; mxl = np.array([R[y][legs[y] & ((xx[y] - CX) * s > 0)].max(initial=1.) if y > 835 else col_[y] for y in range(H)]); rows(g, mid, .92, mxl)
g = (torso | legs) & (yy > 690)
for q_, k_ in zip((zc, sf, sb), keep): q_[g] = (k_ * (1 - t) + q_ * t)[g]
hz = horn; zc[hz] = np.interp(yy[hz], [66, 100, 150, 205], [-72, -45, -8, 14]); sf[hz] = sb[hz] = .85
def arm(reg, sgn):
    X = lambda v: v if sgn < 0 else 2 * CX - v; pts = [(332, 402, -42), (256, 583, -50), (143, 712, 26), (98, 790, 62), (80, 875, 88)]; best = np.full((H, W), 1e9, np.float32); z = np.zeros_like(best)
    for (ax, ay, az), (bx, by, bz) in zip(pts, pts[1:]):
        ax, bx = X(ax), X(bx); dx, dy = bx - ax, by - ay; t = np.clip(((xx - ax) * dx + (yy - ay) * dy) / (dx * dx + dy * dy), 0, 1); d = np.hypot(xx - ax - dx * t, yy - ay - dy * t); k = d < best; best = np.where(k, d, best); z = np.where(k, az + (bz - az) * t, z)
    th = np.exp(-(((xx - X(62)) / 34) ** 2 + ((yy - 735) / 26) ** 2)) * 22; zc[reg] = (z + th)[reg]; pal = np.clip((yy - 715) / 30, 0, 1) * np.clip((805 - yy) / 25, 0, 1); s = 1.02 - .42 * pal; sf[reg] = s[reg]; sb[reg] = s[reg]
arm(armA, -1); arm(armB, 1)
wgt = nd.gaussian_filter(full.astype(np.float32), 11) + 1e-6
def smooth(q, s): return np.where(full, nd.gaussian_filter(q * full, s) / (nd.gaussian_filter(full.astype(np.float32), s) + 1e-6), nd.gaussian_filter(q * full, 14) / (nd.gaussian_filter(full.astype(np.float32), 14) + 1e-6))
zc, sf, sb = smooth(zc, 9), smooth(sf, 9), smooth(sb, 9)

# ---- rilievo dal chiaroscuro
def relief(rgb, m):
    L = np.log(rgb.mean(2) + 14); glow = nd.binary_dilation(rgb.min(2) > 205, iterations=5); L = np.where(glow, np.log(60.), L); wt = m.astype(np.float32); g = lambda s: nd.gaussian_filter(L * wt, s) / (nd.gaussian_filter(wt, s) + 1e-4); h = np.zeros_like(L)
    for s, k in ((.8, .9), (1.6, 1.8), (3.2, 3.6), (6.4, 6.), (12.8, 8.)): h += np.clip(g(s) - g(s * 2), -.6, .5) * k
    return np.where(m, h, 0)
hf, hb, hs = relief(front, mask), relief(back, mask), relief(side, S_[..., 3] > 127)
edge = np.clip(nd.distance_transform_edt(full) / 9, 0, 1)
print('rilievo px', np.percentile(hf[mask], [2, 50, 98]).round(2))

# ---- volume (mezza risoluzione)
q = 2; r0 = nd.gaussian_filter(np.where(full, R, -nd.distance_transform_edt(~full) * .9), 1.)[::q, ::q]; zc2, sf2, sb2 = zc[::q, ::q], np.maximum(sf[::q, ::q], .25), np.maximum(sb[::q, ::q], .25); e2 = edge[::q, ::q]
f2, b2 = nd.gaussian_filter(hf * edge, 1.2)[::q, ::q], nd.gaussian_filter(hb * edge, 1.2)[::q, ::q]; dh = np.hypot(xx - CX, yy - HY)[::q, ::q] - (HR + 2)
zs = np.arange(-128, 134, q, dtype=np.float32); V = np.empty((len(zs),) + r0.shape, np.float32)
for i, z in enumerate(zs):
    d = z - zc2; h = np.where(d > 0, (d - f2) / sf2, (-d - b2) / sb2); k = np.sign(r0) * r0 * r0 - np.sign(h) * h * h; v = k / (np.abs(r0) + np.abs(h) + 6)
    dd = dh + 3.5 * np.exp(-((np.abs(d) - 78) / 26) ** 2) * -1.; K = 7.; m = np.clip(.5 + .5 * (v - dd) / K, 0, 1); V[i] = np.where(m > 0, v + (dd - v) * m - K * m * (1 - m), v)   # foro passante con bordo morbido
lab, n = nd.label(V > 0); sz = nd.sum(V > 0, lab, range(1, n + 1)); V[(lab > 0) & (lab != 1 + np.argmax(sz))] = -1
v, f, _, _ = measure.marching_cubes(np.pad(V, 1, constant_values=-5), 0); v = (v - 1) * q; v = np.stack([v[:, 2], v[:, 1], v[:, 0] + zs[0]], 1).astype(np.float32); f = f.astype(np.int32)
def adj(f, n):
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); A = coo_matrix((np.ones(len(e), np.float32), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr(); A.data[:] = 1; return diags(1 / np.maximum(1, np.asarray(A.sum(1)).ravel())) @ A
A = adj(f, len(v))
for i in range(4): v = v + .5 * (A @ v - v); v = v - .52 * (A @ v - v)
def normals(v, f):
    c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); n = np.zeros_like(v); [np.add.at(n, f[:, k], c) for k in range(3)]; return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)
vol = np.einsum('ij,ij->', v[f[:, 0]], np.cross(v[f[:, 1]], v[f[:, 2]])); f = f if vol > 0 else f[:, ::-1]
N0 = normals(v, f); from scipy.spatial import cKDTree
print('fitto', len(v), len(f)); lv, lf = v, f.astype(np.int32)
while len(lf) > TRI * 1.02:
    k = len(lf); lv, lf = fast_simplification.simplify(np.ascontiguousarray(lv, np.float32), np.ascontiguousarray(lf, np.int32), target_reduction=max(.02, min(.6, 1 - TRI / len(lf))), agg=6)
    if len(lf) > k * .99: break
lv = np.asarray(lv, np.float32); lf = np.asarray(lf, np.int32)
used = np.unique(lf); re = np.full(len(lv), -1); re[used] = np.arange(len(used)); lv, lf = lv[used], re[lf]
d, i = cKDTree(v).query(lv, k=6); N = N0[i].sum(1); N /= np.linalg.norm(N, axis=1, keepdims=True)
print('leggero', len(lv), len(lf), 'z', lv[:, 2].min(), lv[:, 2].max())

# ---- ossa e pesi
M = lambda x: 2 * CX - x; J = [('bacino', -1, 502, 742, 0), ('ventre', 0, 502, 650, 0), ('petto', 1, 502, 545, 0), ('collo', 2, 502, 362, -36), ('testa', 3, 502, 292, -20)]; name = {j[0]: i for i, j in enumerate(J)}
def jo(n, p, x, y, z): name[n] = len(J); J.append((n, name[p], x, y, z))
FG = {'pollice': [(103, 730, 40), (76, 726, 62), (45, 745, 72)], 'indice': [(62, 784, 60), (42, 812, 74), (28, 843, 86)], 'medio': [(80, 795, 62), (67, 830, 78), (62, 876, 90)], 'anulare': [(103, 800, 62), (98, 836, 78), (106, 873, 88)], 'mignolo': [(126, 796, 58), (131, 826, 70), (143, 853, 78)]}; tips = {}
for s, X in (('D', lambda x: x), ('S', M)):
    jo('clav' + s, 'petto', X(455), 372, -22); jo('spalla' + s, 'clav' + s, X(334), 402, -42); jo('gomito' + s, 'spalla' + s, X(256), 583, -50); jo('polso' + s, 'gomito' + s, X(143), 712, 26)
    for n, p in FG.items(): jo(n + '1' + s, 'polso' + s, X(p[0][0]), *p[0][1:]); jo(n + '2' + s, n + '1' + s, X(p[1][0]), *p[1][1:]); tips[n + '2' + s] = (X(p[2][0]), *p[2][1:])
for s, X in (('D', lambda x: x), ('S', M)): jo('anca' + s, 'bacino', X(422), 775, 0); jo('ginocchio' + s, 'anca' + s, X(393), 1078, 8); jo('caviglia' + s, 'ginocchio' + s, X(366), 1362, -42); tips['caviglia' + s] = (X(322), 1465, -10)
pos = np.array([j[2:] for j in J], float); ends = {0: [(502, 800, 0)], 1: [pos[2]], 2: [pos[3], (420, 450, 0), (584, 450, 0)], 3: [pos[4]], 4: [(502, 110, 0)]}
for i, j in enumerate(J):
    if i not in ends: ch = [k for k, c in enumerate(J) if c[1] == i]; ends[i] = [tips[j[0]]] if j[0] in tips else [pos[k] for k in ch]
def segd(p, a, b): a, b = np.array(a, float), np.array(b, float); ab = b - a; t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(p - a - t[:, None] * ab, axis=1)
D = np.stack([np.min([segd(lv, pos[i], e) for e in ends[i]], 0) for i in range(len(J))], 1)
xi, yi = np.clip(lv[:, 0].round().astype(int), 0, W - 1), np.clip(lv[:, 1].round().astype(int), 0, H - 1); near = nd.distance_transform_edt(~full, return_indices=True)[1]; yi, xi = near[0][yi, xi], near[1][yi, xi]
part = np.zeros(len(lv), int); part[armA[yi, xi]] = 1; part[armB[yi, xi]] = 2; part[legs[yi, xi] & (lv[:, 0] < CX)] = 3; part[legs[yi, xi] & (lv[:, 0] >= CX)] = 4; part[head[yi, xi] & (lv[:, 2] > -60 + 0 * lv[:, 1])] = 5
allow = np.zeros((6, len(J)), bool); arms = {s: [i for i, j in enumerate(J) if j[0].endswith(s) and not j[0].startswith(('anca', 'gin', 'cav'))] for s in 'DS'}; lg = {s: [name[k + s] for k in ('anca', 'ginocchio', 'caviglia')] for s in 'DS'}
allow[0, [0, 1, 2, 3, name['clavD'], name['clavS'], name['ancaD'], name['ancaS']]] = 1; allow[1, arms['D'][1:]] = 1; allow[2, arms['S'][1:]] = 1; allow[3, lg['D']] = 1; allow[4, lg['S']] = 1; allow[5, 4] = 1
w = np.where(allow[part], 1 / (D + 4) ** 4, 0); w[part == 0, name['ancaD']] *= (lv[part == 0, 1] > 770); w[part == 0, name['ancaS']] *= (lv[part == 0, 1] > 770)
w /= w.sum(1, keepdims=True); LA = adj(lf, len(lv)); small = np.isin(np.argmax(w, 1), [i for i, j in enumerate(J) if j[0][-2:-1] in '12'])
for i in range(14): nw = .5 * w + .5 * (LA @ w); w = np.where((small & (i > 2))[:, None], w, nw)
o = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, o, 1); ww /= ww.sum(1, keepdims=True); wq = np.round(ww * 255).astype(int); wq[:, 0] += 255 - wq.sum(1)

# ---- uscita: metri, y in su, centro = bacino a terra zero; x verso la sinistra di lui
SC = 2.4 / 1404; base = 1472.; m3 = lambda p: np.stack([(p[..., 0] - CX) * SC, (base - p[..., 1]) * SC, p[..., 2] * SC], -1)
pv = m3(lv); nn = N * [1, -1, 1]; c = np.cross(pv[lf[:, 1]] - pv[lf[:, 0]], pv[lf[:, 2]] - pv[lf[:, 0]]); fn = nn[lf].sum(1); 
if (np.einsum('ij,ij->i', c, fn) > 0).mean() < .5: lf = lf[:, ::-1]
if (np.einsum('ij,ij->i', pv - pv.mean(0), nn)).mean() < 0: nn = -nn; lf = lf[:, ::-1]
key = np.argsort(lv[lf].mean(1) @ [0, 1, 0]); lf = lf[key]; _, first = np.unique(lf.ravel(), return_index=True); order = lf.ravel()[np.sort(first)]; inv = np.empty(len(lv), int); inv[order] = np.arange(len(order)); lf = inv[lf]
mx = np.abs(pv).max(); blob = b''.join([np.round(pv[order] / mx * 32767).astype('<i2').tobytes(), np.round(nn[order] * 127).astype('i1').tobytes(), o[order].astype('u1').tobytes(), wq[order].astype('u1').tobytes(), lf.astype('<u2').tobytes()])
open(f'{out}/entita.bin', 'wb').write(blob)
json.dump({'n': len(lv), 'tri': len(lf), 'scala': float(mx), 'px': SC, 'cx': CX, 'base': base, 'foro': [0, (base - HY) * SC, float(mid[int(HY)] * SC), HR * SC], 'ossa': [[j[0], j[1]] + m3(np.array(j[2:], float)).round(5).tolist() for j in J]}, open(f'{out}/entita.json', 'w'), separators=(',', ':'))

# ---- atlante: fronte | retro sopra, lato (testa, spalla, gamba) sotto. colore; e pendenza del rilievo (rg) + ombra (b)
Y0, HH = 56, 1424; AW, AH = 2048, 2048; col = np.zeros((AH, AW, 3), np.float32) + 30; nrm = np.full((AH, AW, 3), 128, np.float32)
def shade(h, rgb, m): gy, gx = np.gradient(nd.gaussian_filter(h, .7)); cav = np.clip((h - nd.gaussian_filter(h, 7)) * .16 + .62, 0, 1); return np.dstack([gx * 60 + 128, gy * 60 + 128, cav * 255])
def put(rgb, h, m, x0, x1, y0, y1, ax, ay): k = np.clip(nd.gaussian_filter(m.astype(np.float32), 2) * 2 - .9, 0, 1)[..., None]; s = shade(h, rgb, m) * k + np.array([128, 128, 150]) * (1 - k); col[ay:ay + y1 - y0, ax:ax + x1 - x0] = rgb[y0:y1, x0:x1]; nrm[ay:ay + y1 - y0, ax:ax + x1 - x0] = s[y0:y1, x0:x1]
put(front, hf, mask, 2, 1000, Y0, Y0 + HH, 0, 0); put(back, hb, mask, 2, 1000, Y0, Y0 + HH, 1024, 0)
sm = S_[..., 3] > 127; put(side, hs, sm, 60, 280, 60, 320, 0, 1440); put(side, hs, sm, 140, 340, 300, 480, 240, 1440)
rot = lambda q: np.rot90(q); L0, L1 = 860, 1472; sc_ = side[L0:L1, 90:310]; sh = shade(hs, side, sm)[L0:L1, 90:310]; km = np.clip(nd.gaussian_filter(sm.astype(np.float32), 2) * 2 - .9, 0, 1)[L0:L1, 90:310, None]; sh = sh * km + np.array([128, 128, 150]) * (1 - km)
col[1720:1940, 0:612] = np.rot90(sc_); nrm[1720:1940, 0:612] = np.rot90(sh)
Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)).save(f'{out}/colore.webp', quality=90, method=6); Image.fromarray(np.clip(nrm, 0, 255).astype(np.uint8)).save(f'{out}/rilievo.webp', quality=88, method=6)
