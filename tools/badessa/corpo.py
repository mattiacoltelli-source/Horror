# Badessa, passo 2: dalle tre viste ritagliate (ritaglio.py) al volume. Ogni pezzo (cappuccio, busto, bacino, braccia, gambe, teli della gonna, velo) e' un solido
# tra due altezze lette dalla vista di lato; l'unione passa per marching cubes e si alleggerisce. uso: corpo.py cartella [triangoli]  -> cartella/corpo.npz
# Unita': 1 pixel della tavola originale (864x1152). x come nell'immagine, y in giu', z verso chi guarda (z = 440 - x della vista di lato).
import sys, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from skimage import measure
import fast_simplification
d = sys.argv[1]; TRI = int(sys.argv[2]) if len(sys.argv) > 2 else 26000
W, H, CX, SX = 864, 1152, 432., 440.; yy, xx = np.mgrid[:H, :W].astype(np.float32)
M = np.asarray(Image.open(f'{d}/fronte.png'))[::2, ::2, 3] > 127; Bm = (np.asarray(Image.open(f'{d}/retro.png'))[::2, ::2, 3] > 127)[:, ::-1]; Bm = np.roll(Bm, int(2 * CX - (W - 1)) + 1, 1)
def poly(p, both=False):
    im = Image.new('L', (W, H)); g = ImageDraw.Draw(im); g.polygon([tuple(q) for q in p], fill=1)
    if both: g.polygon([(2 * CX - x, y) for x, y in p], fill=1)
    return np.asarray(im) > 0
X = np.minimum(xx, 2 * CX - xx); sgn = xx > CX; I = lambda y, a: np.interp(y, [q[0] for q in a], [q[1] for q in a]).astype(np.float32)
sz = lambda a: [(y, SX - x) for y, x in a]      # profili letti dalla vista di lato: (y, x di lato) -> (y, z)

ARM = [(336, 215), (347, 240), (359, 262), (359, 288), (346, 302), (344, 345), (322, 380), (300, 412), (262, 462), (262, 540), (200, 640), (100, 640), (100, 500), (230, 300), (290, 220)]
OPEN = [(424, 96), (440, 96), (452, 103), (466, 114), (471, 130), (474, 160), (478, 188), (488, 212), (508, 244), (356, 244), (376, 212), (386, 188), (390, 160), (393, 130), (398, 114), (412, 103)]
FACE = [(403, 128), (417, 123), (432, 122), (447, 123), (461, 128), (469, 145), (471, 165), (468, 185), (461, 200), (448, 214), (432, 222), (416, 214), (403, 200), (396, 185), (393, 165), (395, 145)]
SCARF = [(392, 200), (472, 200), (490, 235), (508, 258), (492, 278), (470, 288), (432, 293), (394, 288), (372, 278), (356, 258), (374, 235)]
PELV = [(270, 440), (594, 440), (600, 600), (576, 664), (528, 630), (520, 606), (512, 590), (490, 577), (432, 582), (374, 577), (352, 590), (344, 606), (336, 630), (288, 664), (264, 600)]
SIDE = [(340, 575), (333, 640), (325, 700), (315, 780), (304, 860), (298, 930), (291, 1010), (230, 1010), (230, 575)]
FRONTP = [(368, 555), (378, 620), (382, 700), (383, 838), (394, 836), (400, 846), (405, 876), (415, 866), (421, 886), (430, 905), (440, 940), (452, 892), (462, 866), (476, 878), (478, 820), (481, 760), (483, 650), (496, 555)]
BACKP = [(338, 560), (343, 680), (364, 770), (375, 850), (374, 965), (408, 985), (460, 985), (492, 965), (489, 850), (500, 770), (521, 680), (526, 560)]
VEIL = [(345, 225), (344, 262), (352, 290), (378, 335), (404, 358), (432, 372), (460, 358), (486, 335), (512, 290), (520, 262), (519, 225)]
Ms = nd.binary_opening(M & np.roll(M[:, ::-1], int(2 * CX - (W - 1)), 1), iterations=4); arm = poly(ARM, True) & M; wrist = lambda X: ((X - 176) * -.42 + (yy - 520) * .9)     # >0 = oltre il polso: la mano si rifa' a parte (pugno.py)
opening, face, scarf = poly(OPEN), poly(FACE), poly(SCARF)

def inflate(q0, it=110):
    fs = [q0]
    while min(fs[-1].shape) > 50: fs.append(fs[-1][::2, ::2])
    u = np.zeros(fs[-1].shape)
    for l in range(len(fs) - 1, -1, -1):
        q = fs[l]; h2 = 4. ** l
        if u.shape != q.shape: u = nd.zoom(u, (q.shape[0] / u.shape[0], q.shape[1] / u.shape[1]), order=1)
        P = np.pad(u * q, 1); red = (np.indices(q.shape).sum(0) % 2) == 0
        for i in range(260 if l == len(fs) - 1 else it):
            for c in (red, ~red): nb = (P[:-2, 1:-1] + P[2:, 1:-1] + P[1:-1, :-2] + P[1:-1, 2:] + 2 * h2) / 4; o = P[1:-1, 1:-1]; k = c & q; o[k] += (1.7 if i < it * .75 else 1.) * (nb[k] - o[k])
        u = P[1:-1, 1:-1].copy()
    return np.sqrt(np.maximum(u, 0)).astype(np.float32)
def solid(m, zc, f, b, p=.8, R=None):   # sagoma m, piano medio zc(x,y), spessori davanti e dietro (gia' come campi), rotondita' p
    R = inflate(m) if R is None else R; mx = np.array([r[k].max() if k.any() else np.nan for r, k in zip(R, m)]); ok = ~np.isnan(mx); y = np.arange(H); mx = nd.gaussian_filter1d(np.maximum(np.interp(y, y[ok], mx[ok]), 3), 4)
    r = np.clip(R / mx[:, None], 0, 1.05) ** p; r0 = np.where(m, np.maximum(R, .3), -nd.distance_transform_edt(~m) * .9).astype(np.float32); near = nd.distance_transform_edt(~m, return_indices=True)[1]; e = lambda q: nd.gaussian_filter(q[near[0], near[1]], 1.5)
    return r0, zc, np.maximum(e(f * r / np.maximum(R, .5)), .05), np.maximum(e(b * r / np.maximum(R, .5)), .05)
def sheet(m, zf, zb): s = np.where(m, nd.distance_transform_edt(m), -nd.distance_transform_edt(~m)).astype(np.float32); return s, zf.astype(np.float32), zb.astype(np.float32)

parts = {}
HEM = np.array([(425, 930), (440, 985), (452, 1002), (462, 962), (475, 990), (487, 950), (493, 945), (500, 965), (512, 980), (520, 985), (530, 972), (540, 1001), (548, 962), (552, 936), (563, 985)], float)   # orlo strappato dei teli, dalla vista di lato
# ---- testa: cappuccio (con l'incavo del viso), sciarpa, velo sulla schiena
hood = M & ~arm & (yy < 252) & (np.abs(xx - CX) < 90); R = inflate(hood | ((yy >= 250) & (yy < 330) & (np.abs(xx - CX) < 88))); r = np.clip(R / np.maximum(nd.gaussian_filter1d(R.max(1), 4), 3)[:, None], 0, 1)
edge = I(yy, sz([(73, 410), (84, 382), (100, 367), (118, 373), (140, 392), (160, 402), (180, 410), (200, 418), (220, 427), (250, 438)])); hb = I(yy, sz([(73, 430), (80, 462), (100, 484), (140, 497), (180, 507), (220, 516), (252, 522)]))
do = nd.distance_transform_edt(~opening); di = nd.distance_transform_edt(opening); far = nd.distance_transform_edt(hood) + do; t = np.where(opening, 0, do / np.maximum(far, 1)); mid = np.minimum(-14, edge - 12)
zf = mid + (edge - mid) * np.sqrt(np.clip(1 - t ** 2.2, 0, 1)); rec = np.minimum(edge - 6, I(yy, [(96, 54), (121, 57), (128, 42), (200, 30), (244, 12)])) - 22 * (np.abs(xx - CX) / 45) ** 2; zf = np.where(opening, edge - (edge - rec) * np.clip(di / 5, 0, 1), zf)
zf = np.where(yy < 100, np.minimum(zf, mid + (edge - mid) * np.sqrt(np.clip((yy - 72) / 26, 0, 1))), zf); parts['cappuccio'] = sheet(hood, nd.gaussian_filter(zf, 1.2), mid + (hb - mid) * np.clip(r, 0, 1) ** .8)
sc = scarf | (poly([(404, 200), (460, 200), (482, 214), (502, 246), (500, 262), (364, 262), (362, 246), (382, 214)])); parts['sciarpa'] = solid(sc, np.full_like(xx, -8), I(yy, sz([(200, 424), (216, 404), (228, 392), (245, 389), (262, 384), (280, 377), (293, 380)])) + 8, np.full_like(xx, 34), .55)
vm = poly(VEIL); vz = I(yy, sz([(225, 512), (250, 520), (300, 530), (340, 541), (372, 548)])) + 20 * (np.abs(xx - CX) / 88) ** 2 + 2.2 * np.sin((xx - CX) / 9.5) * np.clip((yy - 290) / 60, 0, 1); parts['velo'] = sheet(vm, vz + 9, vz)
# ---- busto e bacino
tors = M & ~arm & (yy > 286) & (yy < 462) & (np.abs(xx - CX) < 92) | (yy >= 462) & (yy < 540) & (np.abs(xx - CX) < 70) | ((yy > 232) & (yy < 380) & (np.abs(xx - CX) < 88 - np.maximum(0, 290 - yy) * 1.7))
fr, bk = I(yy, sz([(232, 428), (262, 402), (285, 377), (302, 366), (320, 348), (340, 340), (358, 340), (380, 349), (400, 356), (420, 362), (440, 364), (460, 367), (480, 367)])), I(yy, sz([(232, 470), (262, 478), (300, 484), (350, 482), (385, 475), (410, 468), (440, 463), (460, 467), (480, 470)]))
fr = fr - 7 * np.exp(-((xx - CX) / 12) ** 2) * np.clip((yy - 292) / 18, 0, 1) * np.clip((378 - yy) / 22, 0, 1); zc = (fr + bk) / 2 - 6; parts['busto'] = solid(tors, zc, fr - zc, zc - bk, .72)
pelv = poly(PELV) & M & (yy > 448); pf, pb = I(yy, sz([(448, 366), (476, 366), (486, 356), (490, 354), (530, 352), (560, 351), (582, 354), (592, 386), (620, 400), (645, 418), (664, 446)])), I(yy, sz([(448, 466), (480, 472), (505, 486), (530, 504), (560, 514), (600, 516), (640, 508), (664, 480)]))
full = pelv & (yy < 596); parts['bacino'] = solid(full, (pf + pb) / 2, (pf - pb) / 2, (pf - pb) / 2, .72)
def outline(s, a): o = np.array([(np.where(r)[0].min() if s == 'D' else 2 * CX - np.where(r)[0].max()) if r.any() else 999 for r in M & ((xx < 345) if s == 'D' else (xx > 519))]); return o.astype(float)
for s, XX in (('D', xx), ('S', 2 * CX - xx)):   # falde d'acciaio sui fianchi: piastre curve attorno all'anca, un po' svasate
    m = poly(PELV) & M & (yy > 528) & (XX < 362); o = outline(s, 0); o = nd.gaussian_filter1d(np.minimum(o, 320), 2)[:, None]; inn = I(yy, [(528, 372), (575, 366), (590, 352), (606, 344), (630, 336), (664, 292)]); t = np.clip((inn - XX) / np.maximum(inn - o, 4), 0, 1); q = np.sqrt(np.clip(1 - t ** 2.4, 0, 1))
    e = I(yy, sz([(528, 380), (560, 386), (600, 392), (622, 404), (640, 418), (664, 455)])); b = I(yy, sz([(528, 506), (560, 516), (600, 518), (625, 512), (645, 494), (664, 470)])); zm = np.full_like(xx, -26); parts['falda' + s] = sheet(m, zm + (e - zm) * q, zm + (b - zm) * q)
# ---- braccia (senza mani), leggermente indietro, piene fin dentro il busto
for s, XX in (('D', xx), ('S', 2 * CX - xx)):
    a = arm & (xx < CX if s == 'D' else xx > CX) & (wrist(XX) < 3); ext = a | ((XX >= 336) & (XX < 385) & (yy > 246) & (yy < 340)); Ra = inflate(ext); zc = I(XX, [(120, -46), (300, -44), (345, -34), (385, -22)]); k = I(XX, [(180, 1.05), (252, 1.05), (270, 1.32), (320, 1.3), (345, 1.1), (385, .8)]); sq = np.clip(Ra, 0, 60)
    near = nd.distance_transform_edt(~ext, return_indices=True)[1]; kk = nd.gaussian_filter(k, 2); parts['braccio' + s] = (np.where(ext, np.maximum(Ra, .3), -nd.distance_transform_edt(~ext) * .9).astype(np.float32), zc, kk, kk)
# ---- gambe: cosce e schinieri ricostruiti anche dietro la gonna; piedi dalla sagoma
for s, XX in (('D', xx), ('S', 2 * CX - xx)):
    c, h = I(yy, [(540, 364), (640, 357), (690, 354), (760, 353), (820, 352), (880, 351), (940, 348), (1000, 344)]), I(yy, [(540, 38), (640, 34), (690, 32), (760, 30), (820, 31), (880, 32), (940, 26.5), (1000, 22)])
    m = (np.abs(XX - c) < h) & (yy > 540) & (yy < 965) | Ms & (XX > 285) & (XX < 380) & (yy >= 1008) | M & (np.abs(XX - 345) < 25) & (yy >= 950) & (yy < 1008); m = nd.binary_opening(m, iterations=1)
    f = I(yy, [(540, 48), (640, 43), (700, 38), (760, 34), (800, 38), (830, 34), (880, 26), (940, 18), (1000, 14), (1024, 21), (1036, 30), (1060, 55), (1080, 80), (1098, 99), (1110, 101)]); b = I(yy, [(540, -66), (640, -55), (700, -48), (800, -38), (880, -44), (940, -41), (1000, -33), (1060, -37), (1110, -38)])
    z0 = np.where(yy < 1000, (f + b) / 2, I(yy, [(1000, -9.5), (1040, -5), (1110, 0)])); parts['gamba' + s] = solid(m, z0, f - z0, z0 - b, I(yy, [(1000, .85), (1050, .55)]))
# ---- teli della gonna
fold = lambda a, w: a * np.sin((xx - CX) / w)
fp = poly(FRONTP) & (M | (yy < 700)); z = I(yy, [(555, 80), (585, 85), (620, 86), (700, 82), (800, 77), (940, 71)]) - 20 * (np.abs(xx - CX) / 60) ** 2 + fold(2.2, 6.5) * np.clip((yy - 600) / 120, 0, 1); parts['teloF'] = sheet(fp, z, z - 6)
bp = poly(BACKP) & (Bm | (yy < 860) | M); z = I(yy, [(560, -72), (575, -76), (650, -84), (750, -92), (850, -100), (970, -109)]) + 13 * (np.abs(xx - CX) / 60) ** 2 + fold(2.4, 7.5) * np.clip((yy - 620) / 120, 0, 1); parts['teloB'] = sheet(bp, z + 7, z)
for s, XX in (('D', xx), ('S', 2 * CX - xx)):
    inner = I(yy, [(q[1], q[0]) for q in SIDE[:7]]); outl = outline(s, 0); outl[:668] = np.maximum(outl[:668], 300) + 6; outl[960:] = 262; outl = nd.gaussian_filter1d(np.minimum(outl, 312), 6); m = poly(SIDE, True) & (xx < CX if s == 'D' else xx > CX) & (M | (yy < 850)) & (XX > outl[:, None] - 1)
    t = np.clip((inner - XX) / np.maximum(inner - outl[:, None], 4), 0, 1); e = I(yy, sz([(575, 398), (650, 411), (750, 424), (850, 432), (1010, 442)])); b = I(yy, sz([(575, 508), (650, 521), (750, 531), (880, 544), (1010, 558)])); zm = I(yy, [(575, -30), (1010, -48)]); w = 2.6 * np.sin(t * 15) * np.clip((yy - 640) / 100, 0, 1); q = np.sqrt(np.clip(1 - t ** 2, 0, 1)); parts['telo' + s] = sheet(m, zm + (e - zm) * q + w, zm + (b - zm) * q - w)

# ---- unione, superficie, alleggerimento
q = 1.5; gy, gx = np.arange(66, 1116, q), np.arange(196 - 60, 728, q); zs = np.arange(-132, 112, q, dtype=np.float32); co = np.meshgrid(gy, gx, indexing='ij'); s_ = lambda a: nd.map_coordinates(np.asarray(a, np.float32), co, order=1, mode='nearest').astype(np.float32)
names = list(parts); V = np.full((len(zs),) + co[0].shape, -50, np.float32); Lb = np.zeros(V.shape, np.uint8)
for i, n in enumerate(names):
    p = [s_(nd.gaussian_filter(a.astype(np.float32), .7)) for a in parts[n]]
    for j, z in enumerate(zs):
        if len(p) == 4: d_ = z - p[1]; h = d_ / np.where(d_ > 0, p[2], p[3]); F = (np.sign(p[0]) * p[0] ** 2 - h * h) / (np.abs(p[0]) + np.abs(h) + 2)
        else: F = np.minimum(np.minimum(p[1] - z, z - p[2]), p[0])
        if n[:4] == 'telo' and n[-1] in 'DS': F = np.minimum(F, np.interp(SX - z, HEM[:, 0], HEM[:, 1]) - co[0])
        k = F > V[j]; V[j][k] = F[k]; Lb[j][k] = i
V = nd.gaussian_filter(np.clip(V, -6, 6), .55); lab, n = nd.label(V > 0); s = nd.sum(V > 0, lab, range(1, n + 1)); print('pezzi staccati', n, np.sort(s)[::-1][:6]); V[(lab > 0) & (lab != 1 + np.argmax(s))] = -1
v, G, _, _ = measure.marching_cubes(np.pad(V, 1, constant_values=-5), 0); v = (v - 1) * q; v = np.stack([v[:, 2] + gx[0], v[:, 1] + gy[0], v[:, 0] + zs[0]], 1).astype(np.float32); G = G.astype(np.int32)
if np.einsum('ij,ij->', v[G[:, 0]], np.cross(v[G[:, 1]], v[G[:, 2]])) < 0: G = G[:, ::-1]
from scipy.sparse import coo_matrix, diags
def adj(f, n): e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); A = coo_matrix((np.ones(len(e), np.float32), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr(); A.data[:] = 1; return diags(1 / np.maximum(1, np.asarray(A.sum(1)).ravel())) @ A
A = adj(G, len(v))
for i in range(3): v = v + .5 * (A @ v - v); v = v - .52 * (A @ v - v)
vita = (np.clip((np.abs(v[:, 1] - 464) - 14) / 12, 0, 1) < 1) & (np.abs(v[:, 0] - CX) < 62)   # dove il busto entra nella cintura: pelle liscia, senza gradino
for i in range(60): u = A @ v; v = np.where(vita[:, None], .5 * v + .5 * u, v)
c = np.cross(v[G[:, 1]] - v[G[:, 0]], v[G[:, 2]] - v[G[:, 0]]); N0 = np.zeros_like(v); [np.add.at(N0, G[:, k], c) for k in range(3)]; N0 /= np.linalg.norm(N0, axis=1, keepdims=True) + 1e-9
idx = np.clip(np.stack([(v[:, 2] - zs[0]) / q, (v[:, 1] - gy[0]) / q, (v[:, 0] - gx[0]) / q]).round().astype(int), 0, np.array(V.shape)[:, None] - 1); L0 = Lb[tuple(idx)]
lv, lf = v, G
while len(lf) > TRI * 1.02:
    k = len(lf); lv, lf = fast_simplification.simplify(np.ascontiguousarray(lv, np.float32), np.ascontiguousarray(lf, np.int32), target_reduction=max(.02, min(.6, 1 - TRI / len(lf))), agg=6)
    if len(lf) > k * .99: break
used = np.unique(lf); re = np.full(len(lv), -1); re[used] = np.arange(len(used)); lv, lf = np.asarray(lv)[used], re[lf]; dd, nn = cKDTree(v).query(lv, k=6); N = N0[nn].sum(1); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
print('corpo', len(v), '->', len(lv), len(lf), lv.min(0).round(), lv.max(0).round(), {n: int((L0[nn[:, 0]] == i).sum()) for i, n in enumerate(names)})
np.savez(f'{d}/corpo.npz', v=lv, f=lf, n=N, lab=L0[nn[:, 0]], names=np.array(names))
