# Badessa, passo 3: maschera (maschera.jpg), katana e fodero (spada.jpg), guanti d'arme, colori/rilievo cotti in un atlante, ossa e pesi -> assets/models/badessa/*.glb
# uso: trama.py cartella   (dopo ritaglio.py e corpo.py). Unita' di lavoro: pixel della tavola; nel file finale: metri, piedi a y=0, viso verso +z.
import sys, json, struct, io, numpy as np, xatlas, os
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.sparse import coo_matrix, diags
from scipy.spatial import Delaunay
d = sys.argv[1]; OUT = 'assets/models/badessa'; os.makedirs(OUT, exist_ok=True)
W, H, CX, SX, BASE, U = 864, 1152, 432., 440., 1111., 1.80 / 1037; yy, xx = np.mgrid[:H, :W].astype(np.float32); sm = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
m3 = lambda p: np.stack([(p[..., 0] - CX) * U, (BASE - p[..., 1]) * U, p[..., 2] * U], -1); D3 = lambda n: n * np.array([1, -1, 1.])
C = np.load(f'{d}/corpo.npz'); names = [str(n) for n in C['names']]; v, f, n, lab = C['v'].astype(float), C['f'].astype(int), C['n'].astype(float), C['lab']
if np.einsum('ij,ij->', v - np.median(v, 0), n) < 0: n = -n

def poly(p, both=False, size=(W, H), cx=CX):
    im = Image.new('L', size); g = ImageDraw.Draw(im); g.polygon([tuple(q) for q in p], fill=1)
    if both: g.polygon([(2 * cx - x, y) for x, y in p], fill=1)
    return np.asarray(im) > 0
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'corpo.py')).read(); exec('\n'.join(l for l in src.split('\n') if l[:l.find(' ')] in ('ARM', 'OPEN', 'FACE', 'SCARF', 'PELV', 'SIDE', 'FRONTP', 'BACKP', 'VEIL')))   # stessi contorni di corpo.py
S = 2; rd = lambda n: np.asarray(Image.open(f'{d}/{n}.png')).astype(np.float32); F, L_, B0 = rd('fronte'), rd('lato'), rd('retro'); B = np.roll(B0[:, ::-1], S * int(2 * CX - W) + 1, 1)   # retro specchiato: stesse x del davanti
al = lambda a: nd.binary_erosion(a[..., 3] > 200, iterations=3); up = lambda m: np.kron(m, np.ones((S, S), bool)); MF, MB, ML = al(F), al(B), al(L_)

def relief(rgb, k):   # rilievo fine dal chiaroscuro
    L = np.log(rgb.mean(2) + 22); w = k.astype(np.float32); g = lambda s: nd.gaussian_filter(L * w, s) / (nd.gaussian_filter(w, s) + 1e-4); h = np.zeros_like(L)
    for s, q in ((.9, .8), (1.8, 1.7), (3.6, 3.), (7.2, 3.5)): h += np.clip(g(s) - g(s * 2), -.5, .5) * q
    return np.where(k, h, 0)
def pad(rgb, k): i = nd.distance_transform_edt(~k, return_indices=True)[1]; r = rgb[i[0], i[1]]; far = nd.distance_transform_edt(~k)[..., None]; bl = np.dstack([nd.gaussian_filter(r[..., c], 5) for c in range(3)]); t = np.clip(far / 14, 0, 1); return r * (1 - t) + bl * t
def tone(c, pel_=False):   # pelle esangue; il resta com'e'
    L = c @ np.array([.3, .59, .11]); red = c[..., 0] - c[..., 2]; k = np.maximum(np.clip((red - 26) / 24, 0, 1) * np.clip((L - 88) / 40, 0, 1) * np.clip((c[..., 1] - 70) / 20, 0, 1), np.clip((red - 38) / 14, 0, 1) * np.clip((c[..., 1] - 44) / 14, 0, 1) * np.clip((c[..., 1] / np.maximum(c[..., 0], 1) - .5) / .08, 0, 1) if pel_ else 0); p = L[..., None] * np.array([.73, .70, .69]) + (c - L[..., None]) * .22; return c * (1 - k[..., None]) + p * k[..., None], k

# ---- zone visibili di ogni pezzo nelle tre viste
face, scarf, opn = poly(FACE), poly(SCARF), poly(OPEN); pel = poly(PELV); side_, fp, veil = poly(SIDE, True), poly(FRONTP), poly(VEIL); arm = poly(ARM, True); mid = np.abs(xx - CX) < 91
leg = (np.abs(np.minimum(xx, 2 * CX - xx) - 351) < 36) & (yy > 590); BV = poly([(367, 575), (376, 680), (379, 800), (377, 965), (487, 965), (485, 800), (488, 680), (497, 575)]); fold2 = (yy < 335) & (np.abs(xx - CX) < 200)
hoodF = mid & (yy < 250) & ~arm & (~opn | (yy < 121) | (np.abs(xx - CX) > 45)); X_ = np.minimum(xx, 2 * CX - xx)
ZF = {'cappuccio': hoodF, 'sciarpa': scarf & ~face & (yy > 214), 'velo': hoodF & (yy > 140) & ~opn, 'busto': mid & (yy > 262) & (yy < 462) & ~arm & ~scarf, 'bacino': pel & (yy < 600), 'falda': pel & (yy > 526) & (X_ < 366), 'braccio': arm, 'gamba': leg & ~pel & ~side_ & ~fp & (X_ < 380), 'teloF': fp & ~pel, 'teloD': side_ & ~pel & (X_ < 330)}
ZB = {'cappuccio': veil | mid & (yy < 250) & ~arm, 'sciarpa': veil, 'velo': veil, 'busto': mid & (yy > 262) & (yy < 455) & ~arm & ~veil, 'bacino': ZF['bacino'], 'falda': ZF['falda'], 'braccio': arm & ~veil, 'gamba': leg & ~pel & ~side_ & ~BV & (X_ < 374) & ((X_ > 324) | (yy > 960)) & (yy > 772), 'teloB': BV & ~pel, 'teloD': ZF['teloD']}
LS = {'cappuccio': [(388, 74), (430, 70), (480, 80), (505, 140), (520, 210), (478, 212), (445, 232), (425, 220), (408, 160), (390, 118), (374, 104)], 'velo': [(524, 235), (565, 400), (535, 402), (531, 330), (522, 260)], 'busto': [(336, 330), (350, 305), (378, 296), (425, 292), (440, 320), (462, 340), (468, 412), (360, 420), (345, 380)], 'bacino': [(372, 455), (462, 452), (462, 520), (450, 532), (385, 540), (360, 500)], 'falda': [(384, 536), (448, 535), (446, 580), (440, 610), (470, 636), (508, 600), (515, 605), (470, 668), (412, 640), (396, 590)], 'braccio': [(424, 270), (450, 222), (475, 212), (515, 240), (527, 300), (526, 365), (520, 420), (532, 455), (505, 540), (466, 535), (462, 440), (464, 368), (440, 300)], 'teloD': [(414, 660), (470, 672), (520, 630), (530, 720), (566, 985), (440, 1000), (436, 880), (425, 760)], 'gamba': [(436, 1000), (500, 1000), (505, 1112), (355, 1114), (372, 1085), (425, 1040)]}
ZL = {k: poly(p) for k, p in LS.items()}
base = lambda n_: n_ if n_ in ('teloF', 'teloB') else 'teloD' if n_[:4] == 'telo' else n_[:-1] if n_[-1] in 'DS' and n_[:-1] in ('falda', 'braccio', 'gamba') else n_
def layers(img, M_, zones, dark=1):
    o = {}
    for k, z in zones.items():
        q = nd.binary_erosion(up(z) & M_, iterations=2); q = q if q.any() else up(z); chiaro = (img[..., :3].mean(2) > 100) & (np.ptp(img[..., :3], axis=2) < 16) & (np.mgrid[:H * S, :W * S][0] > 640 * S) if k[:4] == 'telo' else None; q = q & ~nd.binary_dilation(chiaro, iterations=5) if chiaro is not None else q; c, skin = tone(pad(img[..., :3], q), k in ('busto', 'gamba', 'braccio')); h = relief(img[..., :3], q); L = c.mean(2); sat = c.max(2) - c.min(2)
        metal = np.clip((nd.gaussian_filter(L, 3) - 46) / 22, 0, 1) * np.clip((24 - nd.gaussian_filter(sat, 2)) / 10, 0, 1) * (1 - skin) if k in ('busto', 'bacino', 'falda', 'braccio', 'gamba') else 0 * L
        o[k] = np.dstack([c, h, metal, skin]).astype(np.float32)
    return o
TF, TB, TL = layers(F, MF, ZF), layers(B, MB, ZB), layers(L_, ML, ZL); TB['teloF'] = TF['teloF'] * [.4, .4, .4, 1, 1, 1]; TF['teloB'] = TB['teloB'] * [.42, .42, .42, 1, 1, 1]
def take(T, x, y): return np.stack([nd.map_coordinates(T[..., c], [y * S, x * S], order=1, mode='nearest') for c in range(T.shape[2])], -1)
def slope(T, x, y): h = lambda a, b: nd.map_coordinates(T[..., 3], [(y + b) * S, (x + a) * S], order=1, mode='nearest'); return (h(.7, 0) - h(-.7, 0)) / 1.4, (h(0, .7) - h(0, -.7)) / 1.4
def shade(p, nr, lb):   # colore, metallo, pelle e normale nuova in ogni punto (px)
    out = np.zeros((len(p), 6)); nn = nr.copy()
    for i, nm in enumerate(names):
        k = lb == i
        if not k.any(): continue
        b, P, N = base(nm), p[k], nr[k]; left = P[:, 0] > CX; xs = SX - P[:, 2]; ys = P[:, 1].copy(); lat = np.abs(N[:, 0]); front, back, side = np.maximum(N[:, 2], 0), np.maximum(-N[:, 2], 0), np.where(N[:, 0] * np.where(left, 1, -1) > 0, lat, 0)
        if b == 'braccio':
            a, o = np.array([-.545, .838]), np.array([-.838, -.545]); Xm = np.where(left, 2 * CX - P[:, 0], P[:, 0]); Nx = np.where(left, -N[:, 0], N[:, 0]); t = (Xm - 330) * a[0] + (P[:, 1] - 282) * a[1]; ys = np.interp(t, [-50, 102, 164, 285], [222, 362, 425, 538]); xs = np.interp(ys, [222, 300, 362, 420, 540], [470, 474, 488, 492, 486]) - (P[:, 2] + 46); side = np.maximum(Nx * o[0] + N[:, 1] * o[1], 0)
        if b == 'gamba': xs = xs + 22; side = side * (P[:, 1] > 1006)
        if b == 'cappuccio': side = np.where(opn[np.clip(P[:, 1].astype(int), 0, H - 1), np.clip(P[:, 0].astype(int), 0, W - 1)] & (N[:, 2] > -.2), 0, side)
        w = np.stack([front, back, side if b in TL else 0 * side], 1) ** 3.5 + [[1e-4, 1e-4, 0]]; w /= w.sum(1, keepdims=True); r = np.zeros((len(P), 6)); g = np.zeros((len(P), 3))
        for j, (T, X, Y) in enumerate(((TF, P[:, 0], P[:, 1]), (TB, P[:, 0], P[:, 1]), (TL, xs, ys))):
            if b not in T: continue
            r += take(T[b], X, Y) * w[:, j:j + 1]; gx, gy = slope(T[b], X, Y); q = np.zeros((len(P), 3)); q[:, 1] = gy
            if j < 2: q[:, 0] = gx
            else: q[:, 2] = -gx
            g += q * w[:, j:j + 1]
        q = N - 1.15 * (g - (g * N).sum(1, keepdims=True) * N); nn[k] = q / np.linalg.norm(q, axis=1, keepdims=True); out[k] = r
    return out, nn

# ---- atlante del corpo
AT = 2048; at = xatlas.Atlas(); at.add_mesh(v.astype(np.float32), f.astype(np.uint32), n.astype(np.float32)); po = xatlas.PackOptions(); po.resolution = AT; po.padding = 4; po.bilinear = True; co = xatlas.ChartOptions(); co.max_iterations = 2; co.normal_deviation_weight = 1.2; at.generate(co, po)
vm, F2, uv = at[0]; F2 = F2.astype(int); print('atlante', at.width, at.height, 'isole', at.chart_count, 'vertici', len(vm)); V2, N2, L2 = v[vm], n[vm], lab[vm]
def raster(uv, tri, R):
    fid = np.full((R, R), -1, np.int32); bar = np.zeros((R, R, 3), np.float32); P = uv * R - .5
    for i, t in enumerate(tri):
        a, b, c = P[t]; x0, x1, y0, y1 = max(0, int(min(a[0], b[0], c[0]))), min(R - 1, int(max(a[0], b[0], c[0])) + 1), max(0, int(min(a[1], b[1], c[1]))), min(R - 1, int(max(a[1], b[1], c[1])) + 1); den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9: continue
        Y, X = np.mgrid[y0:y1 + 1, x0:x1 + 1]; u = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den; w = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den; z = 1 - u - w; k = (u >= -1e-4) & (w >= -1e-4) & (z >= -1e-4); fid[y0:y1 + 1, x0:x1 + 1][k] = i; bar[y0:y1 + 1, x0:x1 + 1][k] = np.stack([u, w, z], -1)[k]
    return fid, bar
def tangents(p, uv, tri):   # T,B per triangolo in coordinate del modello (y in su); v del glTF scende
    e1, e2 = p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]]; a, b = uv[tri[:, 1]] - uv[tri[:, 0]], uv[tri[:, 2]] - uv[tri[:, 0]]; r = 1 / np.where(np.abs(q := a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]) < 1e-14, 1e-14, q); return (e1 * b[:, 1:2] - e2 * a[:, 1:2]) * r[:, None], (e2 * a[:, 0:1] - e1 * b[:, 0:1]) * r[:, None]
def tangent_map(nd_, ng, T, Bt):   # normale di dettaglio (modello) -> spazio tangente (verde = su nell'immagine)
    T = T - (T * ng).sum(1, keepdims=True) * ng; T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12; Bt = Bt - (Bt * ng).sum(1, keepdims=True) * ng; Bt /= np.linalg.norm(Bt, axis=1, keepdims=True) + 1e-12; return np.stack([(nd_ * T).sum(1), -(nd_ * Bt).sum(1), np.maximum((nd_ * ng).sum(1), .1)], 1)
fid, bar = raster(uv, F2, AT); on = fid >= 0; t = F2[fid[on]]; b_ = bar[on]; pp = (V2[t] * b_[..., None]).sum(1); nn_ = (N2[t] * b_[..., None]).sum(1); nn_ /= np.linalg.norm(nn_, axis=1, keepdims=True); lb = L2[t[np.arange(len(t)), b_.argmax(1)]]
r, dn = shade(pp, nn_, lb); T, Bt = tangents(m3(V2), uv, F2); tn = tangent_map(D3(dn), D3(nn_), T[fid[on]], Bt[fid[on]])
def dilate(a, on, bg=0): i = nd.distance_transform_edt(~on, return_indices=True)[1]; return a[i[0], i[1]]
def fill(vals, on, R): a = np.zeros((R, R, vals.shape[1]), np.float32); a[on] = vals; return dilate(a, on)
Lm = r[:, :3].mean(1); rough = np.clip(.94 - .5 * r[:, 4] - .30 * r[:, 5] - .1 * np.clip((Lm - 90) / 80, 0, 1) * r[:, 4], .3, 1); col = fill(np.clip(r[:, :3], 0, 255), on, AT); nrm = fill(tn / np.linalg.norm(tn, axis=1, keepdims=True) * 127.5 + 127.5, on, AT); orm = fill(np.stack([0 * Lm + 255, rough * 255, r[:, 4] * .62 * 255], 1), on, AT)
def img(a, q, R=None): im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); im = im.resize(R, Image.LANCZOS) if R else im; o = io.BytesIO(); im.save(o, 'WEBP', quality=q, method=6); return o.getvalue()

# ---- maschera: reticolo sul primo piano, forma dal profilo, fregi nella mappa di rilievo
mk = np.asarray(Image.open(f'{d}/maschera.jpg').convert('RGB')).astype(np.float32); MC = 512.; half = [(512, 270), (470, 271), (430, 277), (395, 288), (364, 306), (352, 340), (346, 372), (342, 400), (338, 440), (340, 480), (350, 540), (368, 590), (400, 632), (440, 668), (476, 690), (512, 699)]; outl = np.array(half + [(2 * MC - x, y) for x, y in half[-2:0:-1]], float)
eyeL = np.array([(360, 378), (372, 374), (396, 373), (424, 378), (450, 388), (468, 404), (477, 420), (478, 436), (468, 439), (440, 441), (410, 443), (388, 436), (370, 422), (361, 400)], float); eyeR = np.stack([2 * MC - eyeL[:, 0], eyeL[:, 1]], 1)[::-1]
def dense(p, s): o = []; [o.extend(a + (b - a) * np.linspace(0, 1, max(1, int(np.linalg.norm(b - a) / s)), endpoint=False)[:, None]) for a, b in zip(p, np.roll(p, -1, 0))]; return np.array(o)
def zface(x, y):   # (px del primo piano) -> z in unita' della tavola
    Y = (y - 270) / 4.28 + 122; dx = (x - MC) / 4.5; z = np.interp(Y, [118, 126, 140, 154, 166, 180, 192, 206, 216, 223], [64, 67, 68.5, 66, 64.5, 63.5, 62.5, 60.5, 56, 50]); z = z - 34 * (np.abs(dx) / 38) ** 2.3 * (1 + .25 * sm(Y, 185, 215))
    nose = np.interp(Y, [146, 156, 168, 178, 182, 185.5, 188], [0, 3.5, 8, 12, 11, 4, 0]); wd = np.interp(Y, [146, 178, 186], [3.4, 6.2, 7.]); z = z + nose * np.exp(-(np.abs(dx) / wd) ** 2.4); z = z + 2.2 * np.exp(-((np.abs(dx) - 20) / 9) ** 2 - ((Y - 144) / 4) ** 2) + 1.8 * np.exp(-((np.abs(dx) - 21) / 9) ** 2 - ((Y - 170) / 8) ** 2); return z + 1.6 * np.exp(-(dx / 3.) ** 2) * sm(Y, 190, 200)
def inside(p, q): im = Image.new('L', (1024, 1024)); ImageDraw.Draw(im).polygon([tuple(a) for a in p], fill=1); m = np.asarray(im) > 0; i = np.clip(np.asarray(q).round().astype(int), 0, 1023); return m[i[:, 1], i[:, 0]]
g = np.stack(np.meshgrid(np.arange(330, 700, 10.5), np.arange(262, 706, 10.5)), -1).reshape(-1, 2); g[(np.arange(len(g)) // 36) % 2 == 1, 0] += 5; ring = dense(outl, 12); el, er = dense(eyeL, 9), dense(eyeR, 9); im = Image.new('L', (1024, 1024)); dr = ImageDraw.Draw(im); dr.polygon([tuple(a) for a in outl], fill=1); dm = nd.distance_transform_edt(np.asarray(im)); i = np.clip(g.astype(int), 0, 1023); g = g[dm[i[:, 1], i[:, 0]] > 6]
de = np.min([np.linalg.norm(g[:, None] - e[None], axis=2).min(1) for e in (el, er)], 0); g = g[de > 5]; Q = np.concatenate([g, ring, el, er]); tr = Delaunay(Q).simplices; c = Q[tr].mean(1); ok = inside(outl, c); eye = inside(eyeL, c) | inside(eyeR, c); steel, eyes = tr[ok & ~eye], tr[ok & eye]
def cw(p, t): a = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); return np.where((a[:, 2] < 0)[:, None], t[:, ::-1], t)
def lift(Q, dz=0): return np.stack([(Q[:, 0] - MC) / 4.5 + CX, (Q[:, 1] - 270) / 4.28 + 122, zface(Q[:, 0], Q[:, 1]) + dz], 1)
MU = lambda Q: (Q - [324, 256]) / [376, 452]   # ritaglio del primo piano usato come texture
def vnorm(p, t): N = np.zeros_like(p); c = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); [np.add.at(N, t[:, k], c) for k in range(3)]; return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9)
def rim(Q, loop, dz):   # bordo spesso, girato verso l'interno
    a = lift(loop); b = a.copy(); b[:, 2] -= dz; n_ = len(a); i = np.arange(n_); j = (i + 1) % n_; return np.concatenate([a, b]), np.concatenate([np.stack([i, j, i + n_], 1), np.stack([j, j + n_, i + n_], 1)]), np.concatenate([MU(loop), MU(loop) if dz > 5 else np.tile(MU(np.array([[512., 560.]])), (n_, 1))])
def join(*ms): o = [[], [], [], []]; k = 0; [(o[0].append(p), o[1].append(q), o[2].append(u), o[3].append(t + s)) for (p, q, u, t), s in zip(ms, np.cumsum([0] + [len(m[0]) for m in ms[:-1]]))]; return tuple(np.concatenate(x) for x in o)
def used(p, n_, u, t): k, i = np.unique(t, return_inverse=True); return p[k], n_[k], u[k], i.reshape(-1, 3)
P = m3(lift(Q)); t = cw(P, steel); sheetm = used(P, vnorm(P, t), MU(Q), t); rs = [sheetm]
for loop, dz, s in ((ring, 7, 1), (el, 4, -1), (er, 4, -1)):
    a, t, u = rim(Q, loop, dz); p = m3(a); cen = np.array([*p[:, :2].mean(0), 0]); fn = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); fc = p[t].mean(1); w = (((fc - cen) * [1, 1, 0] * fn).sum(1) * s < 0); t = np.where(w[:, None], t[:, ::-1], t); rs.append((p, vnorm(p, t), u, t))
mask = join(*rs); PE = m3(lift(Q, -3.2)); t = cw(PE, eyes); eyem = used(PE, vnorm(PE, t), MU(Q), t)
crop = mk[256:708, 324:700]; hm = relief(crop, np.ones(crop.shape[:2], bool)); hm = nd.zoom(hm, 2, order=1); gy, gx = np.gradient(nd.gaussian_filter(hm, .8)); nm = np.dstack([-gx * 1.5, gy * 1.5, np.ones_like(gx)]); nm /= np.linalg.norm(nm, axis=2, keepdims=True); Lk = crop.mean(2); eg = up2 = None
em = Image.new('L', (1024, 1024)); [ImageDraw.Draw(em).polygon([tuple(a) for a in e], fill=1) for e in (eyeL, eyeR)]; em = (np.asarray(em) > 0)[256:708, 324:700]; ec = crop.copy(); wL = crop @ np.array([.3, .59, .11]); sk = np.clip((crop[..., 0] - crop[..., 2] - 18) / 30, 0, 1)[..., None]; ec = (ec * (1 - sk) + (wL[..., None] * [.62, .5, .47]) * sk); de_ = nd.distance_transform_edt(nd.binary_dilation(em, iterations=3)); ec *= np.clip(.25 + de_ / 16, 0, 1)[..., None]; mc = np.where(nd.binary_dilation(em, iterations=2)[..., None], ec, crop * .92)
mcol, mnrm, morm = img(mc, 90, (752, 904)), img(nm * 127.5 + 127.5, 88), img(np.dstack([0 * Lk + 255, np.where(em, 70, np.clip(150 - (nd.gaussian_filter(Lk, 2) - 80) * .5, 95, 200)), np.where(em, 0, 170)]), 86)

# ---- armi: atlante 1024x512 = katana (0-111) | fodero (112-191) | piastra d'acciaio (192-511, x 0-319) | cuoio (x 320-639)
sp = np.asarray(Image.open(f'{d}/spada.jpg').convert('RGB')).astype(np.float32); sl = sp.mean(2); AW = np.full((512, 1024, 3), 60, np.float32)
def strip(y0, y1, x0, x1, row, hh):
    c = sp[y0:y1, x0:x1]; L = c.mean(2); m = np.median(L[:4]) - L > np.where((np.arange(x0, x1) < 372) | (row > 0), 88, 62);   # manico e fodero: soglia alta, sotto c'e' la loro ombra
    m = nd.binary_fill_holes(nd.binary_closing(m, iterations=2)); l, k = nd.label(m); m = l == 1 + np.argmax(nd.sum(m, l, range(1, k + 1))); top = np.array([np.where(q)[0].min() if q.any() else np.nan for q in m.T]); bot = np.array([np.where(q)[0].max() if q.any() else np.nan for q in m.T]); ok = ~np.isnan(top); X = np.arange(x1 - x0); top, bot = np.interp(X, X[ok], top[ok]), np.interp(X, X[ok], bot[ok]); p = pad(c, nd.binary_erosion(m, iterations=3)); AW[row:row + hh] = np.asarray(Image.fromarray(np.clip(p, 0, 255).astype(np.uint8)).resize((1024, hh), Image.LANCZOS)); return x0 + X, y0 + nd.gaussian_filter1d(top, 1.), y0 + nd.gaussian_filter1d(bot, 1.), (x0, x1, y0, y1, row, hh)
kat, fod = strip(255, 395, 54, 1292, 0, 112), strip(424, 530, 254, 1166, 112, 80)
def patch(box, src, m_, ax): x0, y0, x1, y1 = [q * 2 for q in box]; q = pad(src[..., :3], m_)[y0:y1, x0:x1]; AW[192:512, ax:ax + 320] = np.asarray(Image.fromarray(np.clip(q, 0, 255).astype(np.uint8)).resize((320, 320), Image.LANCZOS))
patch((472, 432, 512, 520), L_, up(ZL['braccio']) & ML, 0); patch((400, 484, 442, 524), L_, ML, 320)
K = .4826; gx0, gy0 = 262., 316.   # impugnatura: punto della tavola che sta nel pugno
def sweep(st, xs, thick, shape, x_g=gx0, y_g=gy0, seg=8):   # nastro lungo x della tavola: Y del pugno = lama, X = taglio
    X, top, bot, (x0, x1, y0, y1, row, hh) = st; p, u, t = [], [], []; a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    for x in xs:
        T_, B_ = np.interp(x, X, top), np.interp(x, X, bot); c, r_ = (T_ + B_) / 2, (B_ - T_) / 2; q = thick(x)
        cs, sn = np.cos(a), np.sin(a)
        if shape == 'lama': sn = sn * np.clip(1.05 - np.maximum(cs, 0) ** 2, 0, 1)
        yy_ = c + r_ * cs; p.append(np.stack([(yy_ - y_g) * K, np.full(seg, (x - x_g) * K), sn * q], 1)); u.append(np.stack([np.full(seg, (x - x0) / (x1 - x0)), (row + 1 + np.clip((yy_ - y0) / (y1 - y0), 0, 1) * (hh - 2)) / 512], 1))
    n_ = len(xs); i = np.arange(seg); j = (i + 1) % seg
    for k in range(n_ - 1): b0, b1 = k * seg, (k + 1) * seg; t += [np.stack([b0 + i, b1 + i, b0 + j], 1), np.stack([b0 + j, b1 + i, b1 + j], 1)]
    for b0, w in ((0, 1), ((n_ - 1) * seg, -1)): c = np.stack([np.zeros(seg - 2, int), np.arange(1, seg - 1), np.arange(2, seg)], 1) + b0; t.append(c if w > 0 else c[:, ::-1])
    p, u, t = np.concatenate(p), np.concatenate(u), np.concatenate(t); fn = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); mid_ = np.interp(p[t][:, :, 1].mean(1), p[:, 1].reshape(n_, seg).mean(1), p[:, 0].reshape(n_, seg).mean(1)); o = p[t].mean(1) - np.stack([mid_, p[t][:, :, 1].mean(1), 0 * mid_], 1); o[-2 * (seg - 2):] = 0; o[-2 * (seg - 2):-(seg - 2), 1] = -1; o[-(seg - 2):, 1] = 1; t = np.where(((fn * o).sum(1) < 0)[:, None], t[:, ::-1], t); q = p.copy(); return p, vnorm(p, t), u, t
blade = sweep(kat, [402, 420, 436, 520, 620, 720, 820, 920, 1020, 1100, 1160, 1205, 1235, 1255, 1272, 1284, 1290], lambda x: np.interp(x, [402, 434, 438, 1200, 1290], [5, 5, 2.4, 1.9, .4]), 'lama', seg=8)
grip = sweep(kat, [56, 62, 78, 84, 150, 230, 300, 350, 362, 374], lambda x: np.interp(x, [56, 62, 78, 90, 350, 374], [7, 8.6, 8.6, 7.4, 7.4, 8]), 'manico', seg=10)
def disc(x, r_, h_, seg=22): a = np.linspace(0, 2 * np.pi, seg, endpoint=False); o = np.stack([np.cos(a) * r_, 0 * a, np.sin(a) * r_], 1); c = np.array([[2., (x - gx0) * K, 0]]); p = np.concatenate([c - [0, h_, 0], c + o * .9 - [0, h_, 0], c + o, c + o * .9 + [0, h_, 0], c + [0, h_, 0]]); i = np.arange(seg); j = (i + 1) % seg; t = [np.stack([0 * i, 1 + i, 1 + j], 1)] + [q for k in (0, 1) for q in (np.stack([1 + k * seg + i, 1 + (k + 1) * seg + i, 1 + k * seg + j], 1), np.stack([1 + k * seg + j, 1 + (k + 1) * seg + i, 1 + (k + 1) * seg + j], 1))] + [np.stack([0 * i + 1 + 3 * seg, 1 + 2 * seg + j, 1 + 2 * seg + i], 1)]; t = np.concatenate(t); q = p - c; u = np.stack([(800 + q[:, 0] / r_ * 120) / 1024, (352 + q[:, 2] / r_ * 120) / 512], 1); return p, vnorm(p, t), u, t
def flip_out(m): p, n_, u, t = m; c = p.mean(0); return (p, -n_, u, t[:, ::-1]) if ((p - c) * n_).sum() < 0 else m
tsuba = flip_out(disc(388, 27, 2.2)); sheath = sweep(fod, [256, 262, 276, 282, 340, 400, 520, 640, 760, 880, 1000, 1100, 1112, 1150, 1160], lambda x: np.interp(x, [256, 276, 282, 1100, 1150, 1160], [11, 11, 9.5, 8.5, 8.5, 5]), 'manico', x_g=262, y_g=482, seg=10)
def lump(a, b, w0, w1, h0, h1, up_, tex=0, seg=9, ring_=6, sq=.62):   # falange: superellissoide affusolato da a a b, con la piastra verso up_
    a, b, up_ = (np.asarray(q, float) for q in (a, b, up_)); ax = b - a; L = np.linalg.norm(ax); ax /= L; up_ = up_ - (up_ @ ax) * ax; up_ /= np.linalg.norm(up_); sd = np.cross(ax, up_); th = np.linspace(-np.pi / 2, np.pi / 2, ring_ + 1); ph = np.linspace(0, 2 * np.pi, seg, endpoint=False); pw = lambda c, e: np.sign(c) * np.abs(c) ** e; p, u = [], []
    for q in th: s = (pw(np.sin(q), .55) + 1) / 2; r_ = np.abs(np.cos(q)) ** .45; w, h = w0 + (w1 - w0) * s, h0 + (h1 - h0) * s; x, y = pw(np.cos(ph), sq) * w * r_, pw(np.sin(ph), sq) * h * r_; p.append(a + ax * L * s + sd * x[:, None] + up_ * y[:, None]); u.append(np.stack([(20 + tex * 320 + 280 * (.5 + .5 * x / max(w0, w1))) / 1024, (205 + 290 * s * np.ones(seg)) / 512], 1))
    i = np.arange(seg); j = (i + 1) % seg; t = np.concatenate([q for k in range(ring_) for q in (np.stack([k * seg + i, (k + 1) * seg + i, k * seg + j], 1), np.stack([k * seg + j, (k + 1) * seg + i, (k + 1) * seg + j], 1))]); p = np.concatenate(p); return flip_out((p, vnorm(p, t), np.concatenate(u), t))
def tube(prof, tex, seg=16):   # polsino tondo lungo X: (x, mezza larghezza in Y, mezzo spessore in Z)
    a = np.linspace(0, 2 * np.pi, seg + 1); P_ = np.array(prof, float); p = np.concatenate([np.stack([np.full(seg + 1, x), np.cos(a) * w, np.sin(a) * h + 3 + max(0, x + 40) * .12], 1) for x, w, h in P_]); f_ = (P_[:, 0] - P_[0, 0]) / np.ptp(P_[:, 0]); u = np.concatenate([np.stack([((20 + 320 + 280 * np.abs(a / np.pi - 1)) if tex else (8 + 74 * np.abs(a / np.pi - 1))) / 1024, np.full(seg + 1, (215 + 270 * k if tex else 330 + 90 * k) / 512)], 1) for k in f_])
    n = seg + 1; i = np.arange(seg); t = np.concatenate([q for k in range(len(P_) - 1) for q in (np.stack([k * n + i, (k + 1) * n + i, k * n + i + 1], 1), np.stack([k * n + i + 1, (k + 1) * n + i, (k + 1) * n + i + 1], 1))]); N = vnorm(p, t); e = np.arange(len(P_)) * n; m = N[e] + N[e + seg]; N[e] = N[e + seg] = m / np.linalg.norm(m, axis=1, keepdims=True)
    return (p, N, u, t) if ((p - [0, 0, 3]) * [0, 1, 1] * N).sum() > 0 else (p, -N, u, t[:, ::-1])
def fist(r_=10.5):   # pugno destro attorno a Y: avambraccio da -X, dorso verso +Z, pollice in alto. Piastre d'acciaio sopra, cuoio sotto
    o = [tube([(-80, 9, 8), (-70, 15, 12.5), (-52, 18, 14.5), (-34, 20.5, 14), (-22, 21, 11)], 1), tube([(-74, 13, 11), (-70, 18.2, 15.4), (-58, 19.6, 16.6), (-56, 18.4, 15.4)], 0), tube([(-59, 19.6, 16.6), (-57.5, 20.8, 17.6), (-45, 21, 17), (-43, 19.6, 15.6)], 0), tube([(-46, 20.8, 16.4), (-44.5, 22, 17.6), (-30, 23.6, 17), (-28, 22.4, 15.6)], 0), lump((-40, 0, 9), (8, 0, 17), 24, 26, 8.5, 9, (0, 0, 1), 0, 11), lump((-42, 0, 0), (0, 0, 5), 21, 22, 9, 8, (0, 0, 1), 1)]
    for y, s in ((19.5, .96), (6.6, 1.04), (-6.4, 1.), (-18.6, .88)):
        k, a, b, c = (6, y, 18), (6 + 15 * s, y * .98, 3 * s), (4 + 5 * s, y * .96, -15 * s), (-9, y * .95, -15); o += [lump(k, a, 6.9 * s, 6.6 * s, 6.8, 6.2, (1, 0, 1)), lump(a, b, 6.5 * s, 6 * s, 6, 5.4, (1, 0, -.6)), lump(b, c, 5.9 * s, 5 * s, 5.4, 4.2, (0, 0, -1)), lump((k[0] - 5, y, 23), (k[0] + 7, y, 20), 5.6, 5.2, 4.4, 4, (0, 0, 1), 0, 7, 4)]
    return join(*o, lump((-36, 13, 0), (-14, 25, -9), 9, 8, 8.5, 7.5, (0, 1, 0)), lump((-14, 25, -9), (3, 24, -16), 7.4, 6.6, 7, 6, (0, 1, -.5)), lump((3, 24, -16), (15, 19, -13), 6.4, 5, 5.8, 4.6, (0, .6, -1)))
FI = fist(); sword = join(blade, grip, tsuba); acol = AW.copy(); yg, xg = np.mgrid[-159.5:160, -159.5:160]; rg = np.hypot(xg, yg); acol[192:, 640:960] = ((9 + 13 * np.exp(-((rg - 118) / 5) ** 2) + 11 * np.exp(-((rg - 72) / 4) ** 2) + 5 * np.sin(np.arctan2(yg, xg) * 8 + rg / 9) * (rg > 74) * (rg < 114))[..., None] * [1, .98, .95]); La = acol.mean(2); ha = relief(acol, np.ones(La.shape, bool)); gy, gx = np.gradient(nd.gaussian_filter(ha, .7)); na = np.dstack([-gx * 1.1, gy * 1.1, np.ones_like(gx)]); na /= np.linalg.norm(na, axis=2, keepdims=True); ro, me = np.full(La.shape, 200.), np.zeros(La.shape); ro[192:, :320], me[192:, :320] = 118, 165; ro[192:, 640:960], me[192:, 640:960] = 205, 25; xk = np.arange(1024) / 1024 * 1238 + 54; ro[:112, xk > 434], me[:112, xk > 434] = 62, 205; ro[:112, xk <= 434], me[:112, xk <= 434] = 170, 30; ro[112:192] = 95; acol[:192] *= .9
wcol, wnrm, worm = img(acol, 90), img(na * 127.5 + 127.5, 86), img(np.dstack([0 * ro + 255, ro, me]), 86)

# ---- ossa (assi del mondo in posa di riposo)
J = []; ix = {}
def jo(n_, p, *c): ix[n_] = len(J); J.append((n_, ix.get(p, -1), np.array(c, float)))
jo('bacino', None, 432, 540, 5); jo('ventre', 'bacino', 432, 470, 8); jo('petto', 'ventre', 432, 390, 4); jo('collo', 'petto', 432, 262, -6); jo('testa', 'collo', 432, 226, -2); jo('velo1', 'petto', 432, 250, -78); jo('velo2', 'velo1', 432, 312, -92)
for s, X in (('D', lambda x: x), ('S', lambda x: 2 * CX - x)): jo('spalla' + s, 'petto', X(330), 282, -38); jo('gomito' + s, 'spalla' + s, X(246), 414, -46); jo('polso' + s, 'gomito' + s, X(178), 517, -46); jo('anca' + s, 'bacino', X(362), 560, -8); jo('ginocchio' + s, 'anca' + s, X(352), 820, -2); jo('piede' + s, 'ginocchio' + s, X(343), 1022, -12); jo('telo' + s + '1', 'bacino', X(320), 600, -30); jo('telo' + s + '2', 'telo' + s + '1', X(296), 790, -44)
jo('teloF1', 'bacino', 432, 575, 80); jo('teloF2', 'teloF1', 432, 740, 79); jo('teloB1', 'bacino', 432, 575, -78); jo('teloB2', 'teloB1', 432, 760, -94)
w = np.zeros((len(v), len(J))); y = v[:, 1]; Xa = np.minimum(v[:, 0], 2 * CX - v[:, 0]); put = lambda k, b, a: w.__setitem__((k, ix[b]), w[k, ix[b]] + a)
for i, nm_ in enumerate(names):
    k = np.where(lab == i)[0]; Y, b, s = y[k], base(nm_), nm_[-1]
    if b == 'cappuccio': q = 1 - sm(Y, 205, 246); put(k, 'testa', q); put(k, 'petto', (1 - q))
    elif b == 'sciarpa': q = 1 - sm(Y, 218, 262); put(k, 'collo', q); put(k, 'petto', 1 - q)
    elif b == 'velo': q = sm(Y, 235, 285); z = sm(Y, 290, 345); put(k, 'petto', 1 - q); put(k, 'velo1', q * (1 - z)); put(k, 'velo2', q * z)
    elif b == 'busto': q = 1 - sm(Y, 395, 455); z = sm(Y, 440, 500); put(k, 'petto', q); put(k, 'ventre', (1 - q) * (1 - z)); put(k, 'bacino', (1 - q) * z)
    elif b == 'bacino': q = 1 - sm(Y, 446, 486); put(k, 'ventre', q); put(k, 'bacino', 1 - q)
    elif b == 'falda': q = .35 * sm(Y, 560, 650); put(k, 'bacino', 1 - q); put(k, 'telo' + s + '1', q)
    elif b == 'braccio': t = (Xa[k] - 330) * -.545 + (Y - 282) * .838; q = sm(t, 128, 172); z = 1 - sm(t, -75, -5); put(k, 'gomito' + s, q); put(k, 'petto', (1 - q) * z * .8); put(k, 'spalla' + s, (1 - q) * (1 - z * .8))
    elif b == 'gamba': h = sm(Y, 545, 610); q = sm(Y, 785, 855); z = sm(Y, 1000, 1040); put(k, 'bacino', 1 - h); put(k, 'anca' + s, h * (1 - q)); put(k, 'ginocchio' + s, h * q * (1 - z)); put(k, 'piede' + s, h * q * z)
    else: q = sm(Y, 590, 690); z = sm(Y, 700, 880); put(k, 'bacino', 1 - q); put(k, nm_ + '1', q * (1 - z)); put(k, nm_ + '2', q * z)
e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(v),) * 2).tocsr(); A.data[:] = 1; A = diags(1 / np.asarray(A.sum(1)).ravel()) @ A
for i in range(3): w = .5 * w + .5 * (A @ w)
o4 = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, o4, 1); ww /= ww.sum(1, keepdims=True); wq = np.round(ww * 255).astype(int); wq[:, 0] += 255 - wq.sum(1); o4[wq == 0] = 0

# ---- glb
def glb(path, build):
    G = {'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'materials': [], 'textures': [], 'images': [], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}], 'accessors': [], 'bufferViews': [], 'buffers': [{}], 'extensionsUsed': ['EXT_texture_webp', 'KHR_mesh_quantization'], 'extensionsRequired': ['EXT_texture_webp', 'KHR_mesh_quantization']}; blob = bytearray()
    def view(b, tgt=None): 
        while len(blob) % 4: blob.append(0)
        G['bufferViews'].append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(b), **({'target': tgt} if tgt else {})}); blob.extend(b); return len(G['bufferViews']) - 1
    def acc(a, ty, ct, norm=False, tgt=34962, mm=False): a = np.ascontiguousarray(a); st = a.dtype.itemsize * (a.shape[1] if a.ndim > 1 else 1); o = {'bufferView': view(a.tobytes(), tgt), 'componentType': ct, 'count': len(a), 'type': ty}; norm and o.update(normalized=True); mm and o.update(min=a.min(0).tolist(), max=a.max(0).tolist()); G['accessors'].append(o); return len(G['accessors']) - 1
    def tex(b): G['images'].append({'bufferView': view(b), 'mimeType': 'image/webp'}); G['textures'].append({'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': len(G['images']) - 1}}}); return len(G['textures']) - 1
    def mat(n_, c, nm, om, ns=1.): G['materials'].append({'name': n_, 'pbrMetallicRoughness': {'baseColorTexture': {'index': tex(c)}, 'metallicRoughnessTexture': {'index': tex(om)}, 'metallicFactor': 1, 'roughnessFactor': 1}, 'normalTexture': {'index': tex(nm), 'scale': ns}}); return len(G['materials']) - 1
    def mesh(n_, m, mt, skin=None):
        p, q, u, t = m; pad4 = lambda a: np.concatenate([a, np.zeros((len(a), 1), a.dtype)], 1); at_ = {'POSITION': acc(p.astype('<f4'), 'VEC3', 5126, mm=True), 'NORMAL': acc(np.round(q * 127).clip(-127, 127).astype('i1') if False else q.astype('<f4'), 'VEC3', 5126), 'TEXCOORD_0': acc(np.round(np.clip(u, 0, 1) * 65535).astype('<u2'), 'VEC2', 5123, True)}
        if skin: at_['JOINTS_0'] = acc(skin[0].astype('u1'), 'VEC4', 5121); at_['WEIGHTS_0'] = acc(skin[1].astype('u1'), 'VEC4', 5121, True)
        G['meshes'].append({'name': n_, 'primitives': [{'attributes': at_, 'indices': acc(t.reshape(-1).astype('<u2'), 'SCALAR', 5123, tgt=34963), 'material': mt}]}); return len(G['meshes']) - 1
    build(G, acc, mat, mesh); G['buffers'][0]['byteLength'] = len(blob)
    while len(blob) % 4: blob.append(0)
    G['buffers'][0]['byteLength'] = len(blob); js = json.dumps(G, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob)); print(path, os.path.getsize(path) // 1024, 'KB', [len(a['primitives']) for a in G['meshes']])
def shift(m, o): return (m[0] - o, *m[1:])
JP = m3(np.stack([j[2] for j in J]))
def hand(m, R): return ((m[0] * U) @ R.T, m[1] @ R.T, m[2], m[3])   # dal pugno (unita' tavola) al modello
Ra = np.stack([np.array([-.551, -.834, 0]), np.array([0, 0, 1.]), np.array([-.834, .551, 0])], 1); mir = np.array([-1, 1, 1.]); reach = np.array([-.551, -.834, 0]) * 58 * U
def flipx(m): return (m[0] * mir, m[1] * mir, m[2], m[3][:, ::-1])
def body(G, acc, mat, mesh):
    mb, mm_, mw = mat('corpo', img(col, 86), img(nrm, 84, (1024, 1024)), img(orm, 82, (1024, 1024)), 1.), mat('maschera', mcol, mnrm, morm), mat('armi', wcol, wnrm, worm)
    for i, (n_, p, c) in enumerate(J): G['nodes'].append({'name': n_, 'translation': (JP[i] - (JP[p] if p >= 0 else 0)).round(6).tolist()})
    for i, (n_, p, c) in enumerate(J):
        if p >= 0: G['nodes'][p].setdefault('children', []).append(i)
    ib = np.tile(np.eye(4, dtype='<f4'), (len(J), 1, 1)); ib[:, 3, :3] = -JP; G['skins'] = [{'joints': list(range(len(J))), 'inverseBindMatrices': acc(ib.reshape(-1, 16), 'MAT4', 5126, tgt=None), 'skeleton': 0}]
    def node(n_, msh, par=None, **k): G['nodes'].append({'name': n_, 'mesh': msh, **k}); i = len(G['nodes']) - 1; (G['nodes'][par].setdefault('children', []) if par is not None else G['scenes'][0]['nodes']).append(i); return i
    P2 = m3(V2); t = F2; nv = D3(N2); cr = np.cross(P2[t[:, 1]] - P2[t[:, 0]], P2[t[:, 2]] - P2[t[:, 0]]); t = t[:, ::-1] if ((cr * nv[t].sum(1)).sum(1) > 0).mean() < .5 else t
    G['scenes'][0]['nodes'].append(0); node('badessa', mesh('corpo', (P2, nv, uv, t), mb, (o4[vm], wq[vm])), skin=0); h = ix['testa']; node('maschera', mesh('maschera', shift(mask, JP[h]), mm_), h); node('occhi', mesh('occhi', shift(eyem, JP[h]), mm_), h)
    fr_ = hand(FI, Ra); fr_ = (fr_[0] + reach, *fr_[1:]); G['nodes'].append({'name': 'presa', 'translation': reach.round(6).tolist()}); pi_ = len(G['nodes']) - 1; G['nodes'][ix['polsoD']].setdefault('children', []).append(pi_); node('pugnoD', mesh('pugnoD', fr_, mw), ix['polsoD']); node('pugnoS', mesh('pugnoS', flipx(fr_), mw), ix['polsoS']); node('katana', mesh('katana', hand(sword, Ra), mw), pi_)
    yv = np.array([.16, -.46, -.87]); yv /= np.linalg.norm(yv); xv = np.array([0, -1., .4]); xv -= yv * (xv @ yv); xv /= np.linalg.norm(xv); Rf = np.stack([xv, yv, np.cross(xv, yv)], 1); node('fodero', mesh('fodero', hand(sheath, Rf), mw), ix['bacino'], translation=(m3(np.array([574., 500., 62.])) - JP[0]).round(6).tolist())
def only(G, acc, mat, mesh): mm_ = mat('maschera', mcol, mnrm, morm); h = JP[ix['testa']]; [(G['nodes'].append({'name': n_, 'mesh': mesh(n_, shift(m, h), mm_)}), G['scenes'][0]['nodes'].append(len(G['nodes']) - 1)) for n_, m in (('maschera', mask), ('occhi', eyem))]
glb(f'{OUT}/badessa.glb', body); glb(f'{OUT}/maschera.glb', only); print('triangoli: corpo', len(F2), 'maschera', len(mask[3]), 'occhi', len(eyem[3]), 'pugno', len(FI[3]), 'spada', len(sword[3]), 'fodero', len(sheath[3]))
Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)).resize((900, 900)).save(f'{d}/atl.jpg'); Image.fromarray(np.clip(AW, 0, 255).astype(np.uint8)).save(f'{d}/armi.jpg')
