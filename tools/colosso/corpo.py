"""Colosso di fuoco, passo 2: dal ritaglio frontale al corpo 3D con ossa. uso: python3 corpo.py cartella_ritagli cartella_uscita
Volume: la sagoma viene "gonfiata" (equazione di Poisson: una striscia diventa un cilindro), davanti e dietro; le pietre sporgono e la lava sta nel solco.
Uscita: corpo.bin + corpo.json (vertici, pesi, ossa), colore.webp (colore + ritaglio), fuoco.webp (R = lava, GB = verso in cui scorre)."""
import sys, json
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.sparse import coo_matrix, diags
src, out = sys.argv[1:3]
I = np.asarray(Image.open(src + '/fronte.png')).astype(np.float32) / 255; hot = np.asarray(Image.open(src + '/lava.png')).astype(np.float32) / 255
H, W = hot.shape; yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); rgb, al = I[..., :3], I[..., 3]; full = al > .3
CX, BASE, TALL = 516., 975., 15.6; SC = TALL / (BASE - 74); CORE = (521., 458.)

# ---- le parti che si muovono: linee spezzate dalla radice alla punta, in pixel
LIMBS = {
  'sxAlto': [(392, 440), (330, 440), (258, 428), (232, 372), (196, 350), (156, 376)],
  'sxMedio': [(385, 462), (352, 492), (318, 500), (270, 518)],
  'sxBasso': [(412, 520), (380, 560), (332, 566), (300, 596), (322, 634)],
  'dxAlto': [(664, 372), (712, 340), (742, 300), (760, 256), (806, 246), (829, 288)],
  'dxMedio': [(690, 396), (734, 408), (772, 400), (800, 360), (828, 358)],
  'dxBasso': [(664, 444), (700, 486), (750, 498), (788, 484), (802, 520), (782, 560)],
  'fiamma1': [(440, 300), (426, 262), (450, 226), (440, 176)],
  'fiamma2': [(545, 300), (560, 236), (520, 170), (562, 140), (572, 98)],
  'fiamma3': [(630, 310), (672, 262), (658, 222), (684, 202), (722, 200)],
  'corno': [(330, 300), (338, 210), (380, 124), (472, 76)],
  'corno2': [(318, 330), (272, 296), (256, 228)],
}
WIDE = {'corno': 74, 'corno2': 40, 'fiamma2': 44, 'fiamma1': 34, 'fiamma3': 40}
TRUNK = [('radice', 975), ('vita', 720), ('ventre', 590), ('petto', 455), ('spalle', 330)]

def inflate(m):
    fs = [m]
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
R = np.sqrt(np.maximum(inflate(full), 0)); print('mezzo spessore massimo px', round(float(R.max())))

# ---- rilievo: pietre in fuori (a placche), lava nel solco
stone = nd.gaussian_filter((1 - np.clip(hot * 1.3, 0, 1)) * full, 1.2); plate = np.minimum(nd.distance_transform_edt((hot < .25) & full), 15) / 15
lum = np.log(rgb.mean(2) + .05); wt = full.astype(np.float32); g = lambda q, s: nd.gaussian_filter(q * wt, s) / (nd.gaussian_filter(wt, s) + 1e-3)
fine = sum(np.clip(g(lum, s) - g(lum, s * 2), -.5, .5) * k for s, k in ((1.2, 1.2), (2.4, 2.4), (4.8, 3.6))) * stone
relief = nd.gaussian_filter(np.sqrt(plate), 1.6) * 15 + fine - nd.gaussian_filter(hot, 3) * 9
fire = np.clip((330 - yy) / 60, 0, 1) * np.clip((xx - 402) / 20, 0, 1)   # la chioma di fuoco: sottile
rim = np.clip(nd.distance_transform_edt(full) / 12, 0, 1); front = R * (1 - .45 * fire) + relief * rim * (1 - .6 * fire); back = R * .8 * (1 - .45 * fire)
arm = np.exp(-(np.min([np.hypot(xx - x, yy - y) for x, y in np.linspace((640, 600), (440, 690), 40)], 0) / 26) ** 2); front += arm * 20   # il braccio che gli gira attorno

# ---- maglia: griglia davanti e dietro, cucite sul bordo
def grid(step, h, sign):
    m = nd.binary_dilation(al > .04, iterations=3); gy, gx = np.mgrid[56:1000:step, 136:856:step]; cell = np.zeros((gy.shape[0] - 1, gy.shape[1] - 1), bool); cum = nd.maximum_filter(m, size=step)
    cell = cum[gy[:-1, :-1] + step // 2, gx[:-1, :-1] + step // 2]; idx = np.full(gy.shape, -1); use = np.zeros(gy.shape, bool)
    for dy in (0, 1):
        for dx in (0, 1): use[dy:gy.shape[0] - 1 + dy, dx:gy.shape[1] - 1 + dx] |= cell
    idx[use] = np.arange(use.sum()); P = np.stack([gx[use], gy[use]], 1).astype(np.float32); z = nd.map_coordinates(nd.gaussian_filter(h, 1.3), [P[:, 1], P[:, 0]], order=1) * sign
    a, b, c, d = idx[:-1, :-1][cell], idx[:-1, 1:][cell], idx[1:, :-1][cell], idx[1:, 1:][cell]; f = np.concatenate([np.stack([a, c, b], 1), np.stack([b, c, d], 1)]); f = f if sign > 0 else f[:, ::-1]
    return np.column_stack([P, z]), f
v1, f1 = grid(6, front, 1); v2, f2 = grid(12, back, -1); V = np.concatenate([v1, v2]); F = np.concatenate([f1, f2 + len(v1)]); side = np.r_[np.ones(len(v1)), -np.ones(len(v2))]
def normals(V, F):
    c = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); n = np.zeros_like(V); [np.add.at(n, F[:, k], c) for k in range(3)]; return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)
Q = np.stack([(V[:, 0] - CX) * SC, (BASE - V[:, 1]) * SC, V[:, 2] * SC], 1).astype(np.float32); N = normals(Q, F)
if (N[:len(v1), 2] > 0).mean() < .5: F = F[:, ::-1]; N = -N
print('vertici', len(Q), 'triangoli', len(F))

# ---- ossa e pesi
J, name = [], {}
def bone(n, p, x, y, z): name[n] = len(J); J.append([n, name[p] if p else -1, (x - CX) * SC, (BASE - y) * SC, z * SC])
prev = None
for n, y in TRUNK: bone(n, prev, CX, y, 0); prev = n
WT = np.zeros((len(V), 80)); ys = np.array([y for _, y in TRUNK], float); t = np.interp(-V[:, 1], -ys, np.arange(len(ys))); i0 = np.minimum(t.astype(int), len(ys) - 2); fr = t - i0; fr = fr * fr * (3 - 2 * fr)
WT[np.arange(len(V)), i0] = 1 - fr; WT[np.arange(len(V)), i0 + 1] += fr
meta = {}; best = np.full(len(V), 1e9); LW = np.zeros_like(WT); LG = np.zeros(len(V))
for ln, pts in LIMBS.items():
    p = np.array(pts, float); seg = np.linalg.norm(np.diff(p, axis=0), axis=1); s = np.r_[0, np.cumsum(seg)] / seg.sum(); nb = 3 if ln.startswith('corno') else 7 if len(pts) > 4 else 5
    q = np.stack([np.interp(np.linspace(0, 1, nb + 1), s, p[:, k]) for k in (0, 1)], 1); own = 'petto' if q[0, 1] > 420 else 'spalle'; ids = []
    for i in range(nb): bone(f'{ln}{i}', own if i == 0 else f'{ln}{i - 1}', q[i, 0], q[i, 1], 0); ids.append(name[f'{ln}{i}'])
    meta[ln] = {'ossa': ids, 'punta': [(q[-1, 0] - CX) * SC, (BASE - q[-1, 1]) * SC, 0]}
    dd = np.full(len(V), 1e9); ss = np.zeros(len(V)); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    for k in range(len(p) - 1):
        ab = p[k + 1] - p[k]; u = np.clip(((V[:, :2] - p[k]) @ ab) / (ab @ ab), 0 if k else -1, 1); d = np.linalg.norm(V[:, :2] - p[k] - np.maximum(u, 0)[:, None] * ab, axis=1); m = d < dd; dd[m] = d[m]; ss[m] = (L[k] + u[m] * np.linalg.norm(ab)) / L[-1]
    wide = WIDE.get(ln, 34); gate = np.clip((wide + 10 - dd) / 14, 0, 1) * np.clip(ss / .12, 0, 1); near = (dd / wide < best) & (gate > 0); best[near] = (dd / wide)[near]
    c = np.clip(ss * nb - .5, 0, nb - 1); a = c.astype(int); b = np.minimum(a + 1, nb - 1); LW[near] = 0; LW[np.flatnonzero(near), np.array(ids)[a[near]]] = 1 - (c - a)[near]; np.add.at(LW, (np.flatnonzero(near), np.array(ids)[b[near]]), (c - a)[near]); LG[near] = gate[near]
WT = WT * (1 - LG[:, None]) + LW * LG[:, None]; WT = WT[:, :len(J)]
e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(V),) * 2).tocsr(); A.data[:] = 1; A = diags(1 / np.maximum(1, np.asarray(A.sum(1)).ravel())) @ A
for _ in range(3): WT = .5 * WT + .5 * (A @ WT)
o = np.argsort(-WT, 1)[:, :4]; w = np.take_along_axis(WT, o, 1); w /= w.sum(1, keepdims=True); wq = np.round(w * 255).astype(int); wq[:, 0] += 255 - wq.sum(1)

mx = float(np.abs(Q).max()); print('ossa', len(J), 'misura', mx)
open(out + '/corpo.bin', 'wb').write(b''.join([np.round(Q / mx * 32767).astype('<i2').tobytes(), np.round(N * 127).astype('i1').tobytes(), o.astype('u1').tobytes(), wq.astype('u1').tobytes(), F.astype('<u2').tobytes()]))

# ---- texture: ritaglio stretto, ingrandito e un poco affilato
X0, X1, Y0, Y1 = 136, 856, 56, 1000; TW, TH = 1024, 1344
json.dump({'n': len(Q), 'tri': len(F), 'scala': mx, 'px': SC, 'cx': CX, 'base': BASE, 'riquadro': [(X0 - CX) * SC, (X1 - CX) * SC, (BASE - Y1) * SC, (BASE - Y0) * SC], 'cuore': [(CORE[0] - CX) * SC, (BASE - CORE[1]) * SC, float(front[int(CORE[1]), int(CORE[0])] * SC)],
           'ossa': [[j[0], j[1]] + [round(float(x), 4) for x in j[2:]] for j in J], 'arti': meta}, open(out + '/corpo.json', 'w'), separators=(',', ':'))
near = nd.distance_transform_edt(al < .97, return_indices=True)[1]; col = rgb[near[0], near[1]]; col = np.where((al < .97)[..., None], nd.gaussian_filter(col, (1.5, 1.5, 0)), rgb)   # il colore continua oltre il bordo: niente filo grigio
def big(q): return np.asarray(Image.fromarray(q[Y0:Y1, X0:X1].astype(np.float32), 'F').resize((TW, TH), Image.LANCZOS))
C = np.dstack([big(col[..., k]) for k in range(3)]); C = np.clip(C + .55 * (C - nd.gaussian_filter(C, (1.6, 1.6, 0))), 0, 1); a = np.clip(big(al), 0, 1)
Image.fromarray((np.dstack([C, a]) * 255).astype(np.uint8), 'RGBA').save(out + '/colore.webp', quality=88, method=6, exact=True)
# verso della corrente: lungo le vene; giu' nel corpo, verso la punta nei tentacoli, su nella chioma
h = nd.gaussian_filter(hot * .6 + rgb.mean(2) * hot, 1.); gx, gy = nd.sobel(h, 1), nd.sobel(h, 0); Jxx, Jyy, Jxy = (nd.gaussian_filter(q, 5) for q in (gx * gx, gy * gy, gx * gy)); th = .5 * np.arctan2(2 * Jxy, Jxx - Jyy) + np.pi / 2; tx, ty = np.cos(th), np.sin(th)
rx, ry = np.zeros((H, W)), np.ones((H, W)); d0 = np.full((H, W), 1e9)
for ln, pts in LIMBS.items():
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        dx, dy = bx - ax, by - ay; u = np.clip(((xx - ax) * dx + (yy - ay) * dy) / (dx * dx + dy * dy), 0, 1); d = np.hypot(xx - ax - u * dx, yy - ay - u * dy); m = (d < d0) & (d < WIDE.get(ln, 34)); d0[m] = d[m]; l = np.hypot(dx, dy); rx[m] = dx / l; ry[m] = dy / l
up = (yy < 345) & (xx > 402) & (d0 > 50); rx[up] = 0; ry[up] = -1; s = np.sign(tx * rx + ty * ry + 1e-6); tx, ty = nd.gaussian_filter(tx * s, 3) + rx * .25, nd.gaussian_filter(ty * s, 3) + ry * .25; l = np.hypot(tx, ty) + 1e-6
f = np.dstack([big(hot), big(tx / l) * .5 + .5, big(ty / l) * .5 + .5]); Image.fromarray((np.clip(f, 0, 1) * 255).astype(np.uint8)).resize((TW // 2, TH // 2), Image.BOX).save(out + '/fuoco.webp', quality=90, method=6)
