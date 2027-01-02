"""Il demone delle colonne, dalle tavole dell'autore al corpo 3D. uso: python3 -I corpo.py cartella_tavole(fronte.jpg, ventre.jpg) cartella_uscita
Il corpo e' un volume (palla irregolare + teschi + radici dei tentacoli) visto da dentro: per ogni direzione si cerca dove finisce la carne. Le cavita' sono scavate davvero, dove la tavola e' buia.
Colore, rilievo e normali sono cotti su una sola carta (il centro della carta e' il davanti, il bordo e' il retro): uno sguardo alla texture per pixel, nessuna cucitura.
Uscita: corpo.bin + corpo.json, carne.webp (colore), carne_n.webp (normali del corpo), pelle.webp (pelle dei tentacoli), pelle_n.webp (rilievo + solchi)."""
import sys, json
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import ConvexHull
src, out = sys.argv[1:3]; load = lambda n: np.asarray(Image.open(f'{src}/{n}.jpg').convert('RGB')).astype(np.float32) / 255
F, B = load('fronte'), load('ventre'); rng = np.random.default_rng(7); G = nd.gaussian_filter; ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# ---- via i riflessi delle tavole: la luce la mette il gioco
def matte(I):
    L = I.mean(2); base = nd.percentile_filter(L, 42, size=15); base = G(base, 3); hi = np.clip(L - base * 1.25 - .02, 0, 1); k = (L - hi * .86) / (L + 1e-4); C = I * k[..., None]
    grey = C.mean(2, keepdims=True); return np.clip(grey + (C - grey) * 1.25, 0, 1)
Fm, Bm = matte(F), matte(B)
def height(C, s):   # buio = fondo. 0 fondo, 1 cresta
    L = np.log(G(C.mean(2), s * .5) + .012); lo = G(L, s * 14); return np.clip(.62 + (L - lo) * .42, 0, 1) * .7 + .3 * np.clip((L + 3.9) / 2.6, 0, 1)
Fh, Bh = height(Fm, 3.), height(Bm, 1.3)

# ---- volume. 1 unita' = 100 px della tavola davanti; x destra, y su, z davanti
CX, CY, U = 545., 480., 100.
at = lambda x, y, z: np.array([(x - CX) / U, (CY - y) / U, z])
SKULL = [(438, 92, .9, .66), (645, 100, .8, .72), (425, 165, 1.9, .62), (690, 225, 2.2, .66), (772, 312, 2.0, .52), (312, 415, 2.2, .5), (520, 110, -.8, .7), (380, 190, -1.4, .7), (720, 180, -1.3, .75)]
# radici dei tentacoli: direzione (dalla tavola), quanto sono grosse
ROOT = [(330, 205, .5, .78), (255, 400, 1.3, .84), (190, 560, -.9, .74), (290, 690, 2.0, .92), (330, 860, -.4, .72), (770, 850, .2, .78), (800, 720, 1.6, .84), (800, 520, 2.1, .92), (880, 400, -.7, .74), (850, 255, -1.5, .72), (750, 185, .7, .8), (430, 520, -3.2, .8), (670, 560, -3.2, .8)]
RD = np.array([at(x, y, z) for x, y, z, _ in ROOT]); RD /= np.linalg.norm(RD, axis=1, keepdims=True); RR = np.array([r for *_, r in ROOT])
smin = lambda a, b, k: (lambda h: b * (1 - h) + a * h - k * h * (1 - h))(np.clip(.5 + .5 * (b - a) / k, 0, 1))
def sdf(P):
    q = P / np.array([3.2, 3.85, 2.95]); r = (np.abs(q) ** 2.5).sum(-1) ** (1 / 2.5); d = (r - 1) * 2.95
    d += .16 * np.sin(P[..., 0] * 1.7 + 1) * np.sin(P[..., 1] * 1.3) * np.sin(P[..., 2] * 1.9 + .6)
    for x, y, z, s in SKULL: d = smin(d, np.linalg.norm(P - at(x, y, z), axis=-1) - s, .55)
    for n, s in zip(RD, RR):
        t = np.clip(P @ n, 0, 4.15); w = np.linalg.norm(P - t[..., None] * n, axis=-1) - s * (1.45 - .165 * t); d = smin(d, w, 1.05)
    return d
def shell(D):
    hi = np.full(D.shape[:-1], 7.); lo = hi.copy(); done = np.zeros(hi.shape, bool)
    for t in np.arange(6.6, .6, -.16):
        q = (sdf(D * t) < 0) & ~done; lo[q] = t; hi[q] = t + .16; done |= q
    for _ in range(7): m = (lo + hi) / 2; q = sdf(D * m[..., None]) < 0; lo = np.where(q, m, lo); hi = np.where(q, hi, m)
    return lo

# ---- la carta: dal centro (davanti, un po' verso il basso) al bordo (dietro, in alto)
N = 1536; AX = np.array([0, -.34, .94]); AX /= np.linalg.norm(AX); EX = np.array([1., 0, 0]); EY = np.cross(AX, EX); GAM = .72
def card_dir(u, v):
    x, y = u * 2 - 1, v * 2 - 1; r = np.hypot(x, y) + 1e-9; an = np.pi * np.minimum(r, 1.2) ** (1 / GAM); s = np.sin(an) / r; return np.cos(an)[..., None] * AX + (s * x)[..., None] * EX + (s * y)[..., None] * EY
def dir_card(D):
    c = np.clip(D @ AX, -1, 1); x, y = D @ EX, D @ EY; l = np.hypot(x, y) + 1e-9; r = (np.arccos(c) / np.pi) ** GAM; return np.stack([.5 + .5 * r * x / l, .5 + .5 * r * y / l], -1)
up = lambda a, n: np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((n, n), Image.BICUBIC))
n0 = 448; g = (np.arange(n0) + .5) / n0; R = up(G(shell(card_dir(*np.meshgrid(g, g))), .8), N)
g = (np.arange(N) + .5) / N; u, v = np.meshgrid(g, g); D = card_dir(u, v); P = D * R[..., None]
noise = lambda s, k: (lambda q: (q - q.mean()) / q.std())(G(np.random.default_rng(k).normal(size=(N, N)), s))

# ---- cosa si vede da ogni direzione: davanti la tavola grande, sotto le costole, ai lati la stessa carne ripresa di fianco
samp = lambda I, x, y: np.stack([nd.map_coordinates(I[..., k], [y, x], order=1, mode='mirror') for k in range(3)], -1) if I.ndim == 3 else nd.map_coordinates(I, [y, x], order=1, mode='mirror')
POLY = np.array([(385, 75), (440, 45), (500, 75), (560, 100), (620, 60), (680, 60), (720, 110), (760, 180), (820, 260), (860, 330), (880, 400), (900, 520), (900, 640), (890, 720), (850, 760), (750, 830), (700, 890), (600, 905), (480, 900), (400, 865), (330, 800), (250, 760), (205, 640), (195, 540), (205, 430), (245, 330), (290, 240), (340, 150)], float)
pa = np.arctan2(POLY[:, 1] - CY, POLY[:, 0] - CX); o = np.argsort(pa); pa, pr = pa[o], np.hypot(POLY[:, 0] - CX, POLY[:, 1] - CY)[o]
def inside(x, y):   # resta dentro il busto: mai lo sfondo grigio
    a = np.arctan2(y - CY, x - CX); m = np.interp(a, pa, pr, period=2 * np.pi) * .955; r = np.hypot(x - CX, y - CY) + 1e-6; q = np.where(r < m * .8, r, m * .8 + m * .2 * np.tanh((r - m * .8) / (m * .2))); return CX + (x - CX) * q / r, CY + (y - CY) * q / r
fx, fy = inside(CX + P[..., 0] * U, CY - P[..., 1] * U)
# lati, sopra, retro: proiezioni di fianco
sgn = np.where(P[..., 0] > 0, 1, -1); sx, sy = inside(CX + (P[..., 2] * .8 + .7) * U * sgn, CY - (P[..., 1] * .78 - .3) * U); tx, ty = inside(CX + P[..., 0] * .8 * U, CY + (P[..., 2] * .8 - .6) * U)
ax = np.abs(D) ** 4; ax /= ax.sum(-1, keepdims=True); j = .09 * noise(14, 1) + .05 * noise(5, 2)
b = np.array([0, -.95, -.3]); b /= np.linalg.norm(b); bz = np.cross(EX, b); bx, by = 503 + (P @ EX) * 41, 452 - (P @ -bz if bz[2] < 0 else P @ bz) * 47
wb = ss(.56, .74, D @ b + j) * ss(1.25, .95, np.hypot((bx - 503) / 112, (by - 452) / 165)); wf = ss(.16, .40, D[..., 2] + j) * (1 - wb); wt = ss(.45, .7, ax[..., 1] + j) * (1 - wf - wb); ws = 1 - wf - wb - wt
mix = lambda I, J: samp(I, fx, fy) * (wf[..., None] if I.ndim == 3 else wf) + samp(J, bx, by) * (wb[..., None] if I.ndim == 3 else wb) + samp(I, sx, sy) * (ws[..., None] if I.ndim == 3 else ws) + samp(I, tx, ty) * (wt[..., None] if I.ndim == 3 else wt)
C, H = mix(Fm, Bm), mix(Fh, Bh); root = ss(.86, .97, (D @ RD.T).max(-1)); deep = ss(.42, .0, H)
# la spina e le costole del ventre vanno fuori, in tre dimensioni
R2 = R - deep * .95 * (1 - .6 * root) + (H - .5) * .42 * (1 - .35 * root); R2 = np.maximum(R2, 1.2); fine = (G(H, .8) - G(H, 5)) * .10; R3 = G(R2, 1.1) + fine
# normali dal rilievo vero
P3 = D * R3[..., None]; du = np.gradient(P3, axis=1); dv = np.gradient(P3, axis=0); Nn = np.cross(du, dv); Nn /= np.linalg.norm(Nn, axis=-1, keepdims=True) + 1e-9; Nn *= np.sign((Nn * D).sum(-1))[..., None]
ao = np.clip(1 - np.clip(G(R2, 9) - R2, 0, 1) * 1.15 - np.clip(G(R2, 34) - R2, 0, 1.2) * .5, .1, 1)
L = C.mean(-1, keepdims=True); C = np.clip(L + (C - L) * 1.1, 0, 1); C = C + .5 * (C - G(C, (1.2, 1.2, 0))); C = np.clip(C * (.45 + .55 * ao[..., None]), 0, 1)
Image.fromarray((C * 255).astype(np.uint8)).save(out + '/carne.webp', quality=88, method=6)
Image.fromarray(((Nn * .5 + .5) * 255).astype(np.uint8)).resize((1024, 1024), Image.BOX).save(out + '/carne_n.webp', quality=76, method=6)

# ---- maglia: punti piu' fitti davanti e dove il rilievo cambia
NV = 11500; detail = G(np.hypot(*np.gradient(G(R2, 3))), 5); detail /= np.percentile(detail, 95); want = .25 + 1.0 * ss(-.35, .4, D @ AX) + 1.1 * np.clip(detail, 0, 1.3) * ss(-.5, .2, D @ AX)
cand = rng.normal(size=(400000, 3)); cand /= np.linalg.norm(cand, axis=1, keepdims=True); uv = dir_card(cand); pick = lambda I, uv, o=1: nd.map_coordinates(I, [uv[:, 1] * N - .5, uv[:, 0] * N - .5], order=o, mode='nearest')
w = pick(want, uv); cand = cand[rng.random(len(cand)) < w / w.max()]; X = cand[:NV].copy()
from scipy.spatial import cKDTree
for _ in range(14):
    i = cKDTree(X).query(cand, workers=4)[1]; S = np.zeros_like(X); np.add.at(S, i, cand); l = np.linalg.norm(S, axis=1, keepdims=True); X = np.where(l > 0, S / np.maximum(l, 1e-9), X)
T = ConvexHull(X).simplices; c = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]); flip = (c * X[T[:, 0]]).sum(1) < 0; T[flip] = T[flip][:, ::-1]
uv = dir_card(X); V = X * pick(G(R2, 1.6), uv)[:, None]; kind = np.zeros(len(V)); nrm = np.zeros_like(V); c = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); [np.add.at(nrm, T[:, k], c) for k in range(3)]; nrm /= np.linalg.norm(nrm, axis=1, keepdims=True)
surf = lambda d: d * pick(G(R2, 3), dir_card(d[None]))[0]
# ---- uncini sotto e spine sopra
def horn(p, d, side, L, r, bend):
    global V, T, uv, kind, nrm; n, m = 7, 6; d = d / np.linalg.norm(d); side = side - d * (side @ d); side /= np.linalg.norm(side); e = np.cross(d, side); k0 = len(V); vs, ns = [], []; p = p.copy()
    for i in range(n + 1):
        a = bend * i / n; t = d * np.cos(a) + side * np.sin(a); s2 = side * np.cos(a) - d * np.sin(a); rr = r * (1 - (i / n) ** 1.25) + .008
        for q in range(m): h = 2 * np.pi * q / m; o = s2 * np.cos(h) + e * np.sin(h); vs.append(p + o * rr); ns.append(o)
        p = p + t * L / n
    f = [(k0 + i * m + q, k0 + i * m + (q + 1) % m, k0 + (i + 1) * m + q) for i in range(n) for q in range(m)] + [(k0 + i * m + (q + 1) % m, k0 + (i + 1) * m + (q + 1) % m, k0 + (i + 1) * m + q) for i in range(n) for q in range(m)]
    V = np.vstack([V, vs]); nrm = np.vstack([nrm, ns]); uv = np.vstack([uv, np.repeat([[.5, .5]], len(vs), 0)]); kind = np.r_[kind, np.repeat(np.linspace(.35, 1, n + 1), m)]; T = np.vstack([T, f])
unit = lambda *a: np.array(a, float) / np.linalg.norm(a)
for d, L, r in [((-.28, -.9, .35), 1.5, .17), ((.22, -.92, .4), 1.75, .19), ((.5, -.82, .15), 1.3, .15), ((-.05, -.97, .18), .8, .12), ((-.5, -.84, .05), 1.05, .13), ((.1, -.95, -.35), 1.2, .15), ((-.25, -.9, -.45), .95, .13), ((.4, -.8, -.5), .9, .12), ((-.12, -.93, .5), .6, .1), ((.36, -.9, .34), .7, .1)]:
    d = unit(*d); horn(surf(d) - d * .25, unit(d[0] * .7, -1, d[2] * .5), unit(-d[0] + .2, 0, 1), L, r, rng.uniform(.5, 1.1))
for d, L, r in [((-.2, .95, .1), .8, .09), ((.24, .95, .15), 1.1, .1), ((.0, .9, -.35), .7, .08), ((.55, .8, -.2), .6, .07), ((-.5, .82, -.3), .75, .08), ((.15, .7, -.7), .9, .1), ((-.3, .45, -.85), .8, .1), ((.35, .3, -.88), .8, .1)]:
    d = unit(*d); horn(surf(d) - d * .15, d, unit(.3, .1, -1), L, r, .35)
# ---- occhi: dentro le cavita' (posizione nella tavola, raggio)
EYES = [(660, 246, .2), (706, 262, .15), (582, 408, .24), (690, 497, .3), (408, 648, .33), (512, 262, .14), (402, 522, .19), (520, 690, .17), (765, 722, .2), (450, 258, .12)]
eyes = []; flat = np.where(D[..., 2] > .3, np.hypot(fx - 0, 0) * 0, 1e9)
for x, y, r in EYES:
    q = np.hypot(CX + P3[..., 0] * U - x, CY - P3[..., 1] * U - y) + flat; k = np.unravel_index(np.argmin(q), q.shape); d = D[k]; rim = nd.maximum_filter(R2[max(0, k[0] - 24):k[0] + 24, max(0, k[1] - 24):k[1] + 24], 5).mean(); eyes.append([*(d * (rim - r * .72)), r, *d])
mx = float(np.abs(V).max()); nv, nt = len(V), len(T); print('vertici', nv, 'triangoli', nt, 'misura', mx, 'fondo max', float((R - R2).max()))
open(out + '/corpo.bin', 'wb').write(b''.join([np.round(V / mx * 32767).astype('<i2').tobytes(), np.round(nrm * 127).astype('i1').tobytes(), np.round(kind * 127).astype('i1').tobytes(), np.round(uv * 65535).astype('<u2').tobytes(), T.astype('<u2').tobytes()]))
rnd = lambda a: [round(float(x), 4) for x in a]
json.dump({'n': nv, 'tri': nt, 'scala': mx, 'radici': [rnd([*n, r, pick(R, dir_card(n[None]))[0]]) for n, r in zip(RD, RR)], 'occhi': [rnd(e) for e in eyes]}, open(out + '/corpo.json', 'w'), separators=(',', ':'))

# ---- pelle dei tentacoli: placche ad anello, cordoni, tubercoli e rughe scolpiti; i colori sono quelli della tavola, dal solco alla cresta. Si ripete nei due versi
PW, PH = 1024, 512; W = ('wrap', 'wrap'); gs, ga = np.meshgrid((np.arange(PW) + .5) / PW, (np.arange(PH) + .5) / PH)   # s lungo il tentacolo, a attorno
def nz(sy, sx, k): q = G(np.random.default_rng(k).normal(size=(PH, PW)), (sy, sx), mode='wrap'); return q / q.std()
def cells(n, k, sy=1.):   # distanza dal seme piu' vicino e dal bordo della cella
    r = np.random.default_rng(k); q = r.random((n, 2)) * [PW, PH]; q = np.concatenate([q + [i * PW, j * PH] for i in (-1, 0, 1) for j in (-1, 0, 1)]); d, i = cKDTree(q * [1, sy]).query(np.stack([gs * PW, ga * PH * sy], -1).reshape(-1, 2), k=2, workers=4); return d[:, 0].reshape(PH, PW), (d[:, 1] - d[:, 0]).reshape(PH, PW), i[:, 0].reshape(PH, PW) % n
RINGS = 11; f = gs * RINGS + .16 * nz(40, 26, 11) + .22 * np.sin(ga * 2 * np.pi * 2 + 1) * .5; fr = f - np.floor(f); plate = ss(0, .2, fr) * (1 - .55 * ss(.3, 1, fr))   # ogni anello si accavalla sul successivo
cord = .5 + .5 * np.sin(ga * 2 * np.pi * 7 + .9 * nz(30, 60, 12)); d1, e1, i1 = cells(130, 13, 1.); tub = np.sqrt(np.clip(1 - (d1 / (9 + 10 * np.random.default_rng(3).random(130)[i1])) ** 2, 0, 1)); d2, e2, _ = cells(1500, 14); scale = np.clip(e2 / 9, 0, 1) ** .6; wr = np.abs(nz(5, 1.6, 15)) ** .7
ht = .46 * plate + .16 * cord + .34 * tub * (.5 + .5 * plate) + .16 * scale * (1 - tub) + .07 * (1 - np.clip(wr, 0, 1.6) / 1.6) + .05 * nz(1.2, 1.2, 16) * .5; ht = (ht - ht.min()) / (ht.max() - ht.min())
pal = Fm[330:820, 330:800].reshape(-1, 3); l = pal.mean(1); qs = np.quantile(l, [.04, .22, .48, .72, .90, .975]); ramp = np.array([pal[np.abs(l - q) < .012].mean(0) for q in qs]); print('colori', np.round(ramp, 3).tolist())
cv = np.clip(1 - (G(ht, 9, mode='wrap') - ht) * 2.6, .2, 1); tone = np.clip(ht * .95 + .1 * nz(16, 16, 17) * .6 + .05 * nz(2, 2, 18) * .7, 0, 1); col = np.stack([np.interp(tone, np.linspace(0, 1, 6), ramp[:, k]) for k in range(3)], -1)
red = ss(-.4, 2.2, nz(26, 40, 19))[..., None]; col = col * (1 - red) + red * col * np.array([1.12, .80, .78]); col *= (.3 + .7 * cv ** 1.5)[..., None]
gx = (np.roll(ht, -1, 1) - np.roll(ht, 1, 1)) * 5.5; gy = (np.roll(ht, -1, 0) - np.roll(ht, 1, 0)) * 5.5; im = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
im(col).save(out + '/pelle.webp', quality=86, method=6); im(np.dstack([.5 - gx, .5 - gy, cv])).save(out + '/pelle_n.webp', quality=74, method=6)
