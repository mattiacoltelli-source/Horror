#!/usr/bin/env python3
"""Ricostruisce la sorella dalle immagini in tools/sorella-src, sullo scheletro e le animazioni originali.
Uso: python3 tools/build_sorella.py   (sorella-base.glb -> assets/models/sorella.glb)
  face-reference.jpg + face-landmarks.json (468 punti 3D del volto) : testa vera, mandibola legata all'osso jaw, bocca cava
  body-reference.jpg + dress-mask.png : camicia da notte (busto e maniche scostati dal corpo, gonna nuova con orlo bruciato in trasparenza)
Corpo, mani e gambe restano la mesh originale con pelle nuova. Personaggio di fantasia, generato."""
import sys, os, io, json
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
sys.path.insert(0, os.path.dirname(__file__))
from agnese_glb import read_glb, accessor, write_glb
H = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(H, 'sorella-src'); OUT = os.path.join(H, '../assets/models/sorella.glb')
rng = np.random.default_rng(5)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
img = lambda f: np.asarray(Image.open(os.path.join(SRC, f)).convert('RGB')).astype(np.float32) / 255
_G = [np.random.default_rng(s).random((32, 32, 32)).astype(np.float32) for s in (3, 5, 11)]
def noise3(p, f, k=0): return ndi.map_coordinates(_G[k], (p.reshape(-1, 3) * f % 32).T, order=3, mode='grid-wrap').reshape(p.shape[:-1])

j, b = read_glb(os.path.join(SRC, 'sorella-base.glb')); names = [j['nodes'][k]['name'] for k in j['skins'][0]['joints']]; B = {n: i for i, n in enumerate(names)}; NB = len(names)
def prim(m): return j['meshes'][m]['primitives'][0]
def attr(m, a): return accessor(j, b, prim(m)['attributes'][a])

class Mesh:
    """vertici con pesi densi (n x ossa); i triangoli si aggiungono a blocchi"""
    def __init__(s): s.P, s.U, s.W, s.T, s.n = [], [], [], [], 0
    def add(s, P, U, W, T):
        P, U, W, T = (np.asarray(a) for a in (P, U, W, T)); s.P.append(P); s.U.append(U); s.W.append(W); s.T.append(T + s.n); s.n += len(P)
    def done(s): return np.vstack(s.P).astype(np.float32), np.vstack(s.U).astype(np.float32), np.vstack(s.W).astype(np.float32), np.vstack(s.T).astype(np.uint16)
def w1(n, **k):
    W = np.zeros((n, NB), np.float32)
    for q, v in k.items(): W[:, B[q.replace('_', '.')]] = v
    return W / W.sum(1, keepdims=True)
def normals(P, T, weld=True):
    f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); key = np.unique(np.round(P * 20000).astype(np.int64), axis=0, return_inverse=True)[1].ravel() if weld else np.arange(len(P))
    N = np.zeros((key.max() + 1, 3)); [np.add.at(N, key[T[:, i]], f) for i in range(3)]; return unit(N[key]).astype(np.float32)
def grid(r, c, wrap=False):
    T = []
    for i in range(r - 1):
        for k in range(c if wrap else c - 1): a, d = i * c + k, i * c + (k + 1) % c; T += [[a, d, a + c], [d, d + c, a + c]]
    return np.array(T)

# =============================== TESTA ===============================
L = json.load(open(os.path.join(SRC, 'face-landmarks.json'))); px = np.array(L['px']); tri = np.array(L['tri']); K = .000385; EY = 1.645
face = np.stack([(px[:, 0] - 431) * K, EY - (px[:, 1] - 462) * K, .510 - px[:, 2] * K], 1)
face[:, 0] *= .97; face[:, 2] = .52 + (face[:, 2] - .52) * 1.08
if np.cross(face[tri[:, 1]] - face[tri[:, 0]], face[tri[:, 2]] - face[tri[:, 0]])[:, 2].sum() < 0: tri = tri[:, ::-1]
OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
UP_IN, LO_IN = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308], [95, 88, 178, 87, 14, 317, 402, 318, 324]
UP_OUT, LO_OUT = [185, 40, 39, 37, 0, 267, 269, 270, 409], [146, 91, 181, 84, 17, 314, 405, 321, 375]
EYES = ([33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246], [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466])
# quota di mandibola: armonica sulla mesh, 0 dal naso in su e sul labbro alto, 1 su labbro basso e mento
nb = [set() for _ in face]
for t in tri:
    for a, c in ((0, 1), (1, 2), (2, 0)): nb[t[a]].add(t[c]); nb[t[c]].add(t[a])
jw = np.full(len(face), .5); fix = np.zeros(len(face), bool)
def pin(ix, v): jw[ix] = v; fix[ix] = True
pin(px[:, 1] < 590, 0); pin(px[:, 1] > 712, 1); pin(UP_IN + UP_OUT, 0); pin(LO_IN + LO_OUT, 1); pin([61, 291, 78, 308], .42)
for _ in range(500):
    for i in np.where(~fix)[0]: jw[i] = np.mean([jw[k] for k in nb[i]])
PIV = np.array([0, 1.551, .412])
def open_jaw(P, w, deg=13.):
    a = np.radians(deg) * w; d = P - PIV; c, s = np.cos(a), np.sin(a)
    return PIV + np.stack([d[:, 0], d[:, 1] * c - d[:, 2] * s, d[:, 1] * s + d[:, 2] * c], 1) - np.stack([0 * w, .006 * w, 0 * w], 1)
def jaww(w): W = np.zeros((len(w), NB), np.float32); W[:, B['jaw']] = w; W[:, B['head']] = 1 - w; return W

TX = 1024; CX, CY, CS = 166, 92, 1.30   # ritaglio della foto nella texture: colonna sinistra 690 px, resto capelli/pelle del collo
fuv = lambda p: np.stack([(p[:, 0] - CX) * CS / TX, (p[:, 1] - CY) * CS / TX], 1)
throat = Mesh(); head = Mesh(); FP = open_jaw(face, jw); FU = fuv(px); head.add(FP, FU, jaww(jw), tri)
# cranio: 8 anelli dal bordo del volto alla nuca
C0 = np.array([0, 1.658, .418]); ell = lambda d: 1 / np.sqrt((d[:, 0] / .080) ** 2 + (d[:, 1] / np.where(d[:, 1] > 0, .116, .072)) ** 2 + (d[:, 2] / .108) ** 2)
o = face[OVAL]; d0 = unit(o - C0); r0 = np.linalg.norm(o - C0, axis=1); back = unit(np.array([[0, -.30, -1.]]))[0]; out2 = unit(px[OVAL][:, :2] - np.array([[431, 520]])); n = len(OVAL); R = 9
P, U, W = [], [], []; HAIR0 = np.array([700, 8]); HW = np.array([316, 640])
om = np.arccos(np.clip(d0 @ back, -1, 1))
for q in range(R + 1):
    t = q / R * .985; d = unit((np.sin((1 - t) * om)[:, None] * d0 + np.sin(t * om)[:, None] * back) / np.sin(om)[:, None]); k = ss(0, 3.2, q)
    p = C0 + d * (r0 * (1 - k) + ell(d) * k)[:, None]; w = jw[OVAL] * (1 - ss(1, 5.5, q)); P.append(open_jaw(p, w)); W.append(jaww(w))
    U.append(fuv(px[OVAL][:, :2] + out2 * np.array([0, 26, 52])[min(q, 2)] * np.where(px[OVAL][:, 1] < 420, 1.9, .8)[:, None]) if q <= 2 else None)
ang = np.arange(n) / n
for a, z in ((0, 3), (2, R + 1)):
    if a == 0: head.add(np.vstack(P[:3]), np.vstack(U[:3]), np.vstack(W[:3]), grid(3, n, True))
    else:   # dal terzo anello in poi: capelli
        uu = [np.stack([(HAIR0[0] + HW[0] * np.abs(ang * 2 - 1)) / TX, np.full(n, (HAIR0[1] + HW[1] * (q - 2) / (R - 2)) / TX)], 1) for q in range(2, R + 1)]
        head.add(np.vstack(P[2:]), np.vstack(uu), np.vstack(W[2:]), grid(R - 1, n, True))
# bocca: due anelli verso l'interno, neri
loop = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95]; m0 = FP[loop]; mw = jw[loop]; mc = m0.mean(0); rings = [m0, m0 + [0, 0, -.012], mc + (m0 - mc) * [.95, .95, .5] + [0, 0, -.026], mc + (m0 - mc) * .25 + [0, -.004, -.050]]
rings[1][:, 1] += np.where(mw < .3, .004, -.004)
black = [(720, 990), (720, 1002), (720, 1012), (720, 1018)]; mU = [np.tile(np.array(q) / TX, (20, 1)) for q in black]; throat.add(np.vstack(rings), np.vstack(mU), np.vstack([jaww(mw)] * 4), np.vstack([grid(4, 20, True), [[60 + 0, 60 + a + 1, 60 + a] for a in range(1, 19)]]))
# orbite: piccola conca buia dietro le palpebre
eyec = []
for E_ in EYES:
    e = FP[E_]; c = e.mean(0); eyec.append(c); q = [e, c + (e - c) * .96 + [0, 0, -.007], c + (e - c) * .3 + [0, 0, -.017]]; s = np.tile(np.array([720, 1000]) / TX, (48, 1)); T = np.vstack([grid(3, 16, True), [[32, 32 + a + 1, 32 + a] for a in range(1, 15)]])
    if np.cross(e[4] - e[0], e[8] - e[0])[2] < 0: T = T[:, ::-1]
    throat.add(np.vstack(q), s, jaww(np.zeros(48)), T[:, ::-1])
# collo: dalle spalle alla base del cranio, con la pelle ustionata della foto
path = np.array([[0, 1.425, .135], [0, 1.468, .185], [0, 1.520, .236], [0, 1.568, .290], [0, 1.622, .338]]); rad = np.array([[.088, .062], [.056, .052], [.044, .045], [.041, .040], [.040, .034]]); P, U, W = [], [], []; NC = 18
for q in range(5):
    tan = unit(path[min(q + 1, 4)] - path[max(q - 1, 0)]); up = np.cross(tan, [1., 0, 0]); a = np.arange(NC + 1) / NC * 2 * np.pi   # up punta in avanti/basso (gola)
    cord = 1 + .07 * np.cos(a * 3) * (1 if 0 < q < 4 else 0)
    P.append(path[q] + np.outer(np.sin(a) * rad[q, 0] * cord, [1, 0, 0]) + np.outer(-np.cos(a) * rad[q, 1] * cord, up)); f = q / 4
    u = np.abs(((a / np.pi) % 2) - 1); U.append(np.stack([(708 + 300 * u) / TX, np.full(NC + 1, (960 - 280 * f) / TX)], 1)); W.append(w1(NC + 1, chest=max(0, 1 - f * 2.4) + 1e-6, neck=1 - abs(f - .5) * 1.7 if abs(f - .5) < .58 else 1e-6, head=max(0, f * 2 - 1) + 1e-6))
head.add(np.vstack(P), np.vstack(U), np.vstack(W), grid(5, NC + 1))
hP, hU, hW, hT = head.done(); gP, gU, gW, gT = throat.done()

# denti: umani, un po' lunghi, radici scure
teeth = Mesh(); tcol = []
def tooth(c, w, h, yaw, up, bone):
    s = np.array([[-1, 0, 1], [1, 0, 1], [1, 0, -1], [-1, 0, -1]]) * [w / 2, 0, .0022]; tip = s * [.86, 1, .45]; q = np.vstack([s, s * 1.0 + [0, .55 * h, 0], tip + [0, h, 0]]); q[:, 1] *= -1 if up else 1
    q = np.stack([q[:, 0] * np.cos(yaw) + q[:, 2] * np.sin(yaw), q[:, 1], -q[:, 0] * np.sin(yaw) + q[:, 2] * np.cos(yaw)], 1) + c; T = np.vstack([grid(3, 4, True), [[8, 9, 10], [8, 10, 11]]]); T = T if up else T[:, ::-1]
    teeth.add(q, np.repeat([[.5, .02], [.5, .5], [.5, .95]], 4, 0), jaww(np.full(12, float(bone))), T[:, ::-1])
for up, ids in ((1, UP_IN), (0, [78] + LO_IN + [308])):
    a = FP[ids]; mid = a[len(a) // 2]; cz = mid[2] - .010
    for i in range(10):
        u = (i - 4.5) / 4.5; x = u * .0225; z = cz - .012 * u * u; y = np.interp(x, a[:, 0], a[:, 1]) + (.0045 if up else -.0045); tooth(np.array([x, y, z]), .0047 * (1.15 if abs(i - 4.5) < 1.1 and up else 1), (.0105 if up else .0085) * (1 + .22 * (rng.random() - .5)), u * .75 + .12 * (rng.random() - .5), up, 0 if up else 1)
tP, tU, tW, tT = teeth.done()

# =============================== CAPELLI: ciocche bagnate a nastro ===============================
hair = Mesh(); EL = lambda d: ell(d[None])[0]
def ribbon(pts, wid, col, side=None):
    pts = np.array(pts); m = len(pts); tan = unit(np.gradient(pts, axis=0)); rad_ = unit((pts - C0) * [1, .15, 1]); sd = unit(np.cross(tan, rad_)); k = np.linspace(0, 1, m); w = wid * (1 - .45 * k ** 2)
    P = np.empty((m * 2, 3)); P[0::2] = pts - sd * w[:, None] / 2; P[1::2] = pts + sd * w[:, None] / 2; U = np.empty((m * 2, 2)); U[0::2] = np.stack([np.full(m, col / 4 + .004), k * .995], 1); U[1::2] = np.stack([np.full(m, col / 4 + .246), k * .995], 1)
    hair.add(P, U, jaww(np.zeros(m * 2)), grid(m, 2))
def strand(az, z0, length, wid, lift, i):
    """dalla riga in cima al capo (z0) segue il cranio verso l'azimut az, poi cade"""
    s = unit(np.array([-.09 * np.sign(np.sin(az)) + rng.normal(0, .03), 1, (z0 - C0[2]) / .11])); e = unit(np.array([np.sin(az), -.12, np.cos(az)])); pts = []
    for t in np.linspace(0, 1, 7): d = unit(s * (1 - t) + e * t); pts.append(C0 + d * EL(d) * (1.045 + lift + .035 * np.sin(np.pi * t) - .012 * (i % 3)))
    p = pts[-1].copy(); ph = rng.random() * 6.28; dirx = e * [1, 0, 1]
    for t in np.linspace(0, 1, 9)[1:]: pts.append(p + [0, -length * t, 0] + dirx * (.010 * np.sin(3 * t + ph) - .022 * t) + np.array([.006 * np.sin(7 * t + ph), 0, .016 * t]))
    ribbon(pts, wid, i % 4)
i = 0
for lay, (cnt, lift) in enumerate(((26, 0), (30, .035), (22, .075))):
    for q in range(cnt):
        a = (q + .5 + .5 * (rng.random() - .5)) / cnt; az = (.62 + a * (2 * np.pi - 1.24)); ab = abs((az + np.pi) % (2 * np.pi) - np.pi)   # 0 = davanti: il volto resta libero
        z0 = .505 - .15 * ss(.6, 2.4, ab) - .02 * rng.random(); ln = (.36 + .12 * rng.random()) if ab < 1.75 else (.13 + .05 * rng.random()); strand(az, z0, ln * (1 - .12 * lay), .040 - .007 * lay, lift, i); i += 1
for x0, x1, ln in ((-.030, -.046, .30), (.038, .055, .33), (-.052, -.066, .38), (.018, .030, .22), (.060, .070, .36)):   # poche ciocche sul viso
    top = np.array([x0 * .4, 1.768, .455]); pts = [top, [x0 * .8, 1.752, .492], [x0, 1.725, .522], [(x0 + x1) / 2, 1.69, .541]] + [[x1 + .004 * np.sin(5 * t + x0 * 90), 1.69 - ln * t, .548 - .012 * t] for t in np.linspace(.1, 1, 8)]; ribbon(pts, .013, i % 4); i += 1
rP, rU, rW, rT = hair.done()

# =============================== CAMICIA DA NOTTE ===============================
bP, bJ, bW, bT, bU = attr(2, 'POSITION'), attr(2, 'JOINTS_0'), attr(2, 'WEIGHTS_0'), accessor(j, b, prim(2)['indices']).reshape(-1, 3).astype(int), attr(2, 'TEXCOORD_0'); D = np.zeros((len(bP), NB), np.float32)
for k in range(4): np.add.at(D, (np.arange(len(bP)), bJ[:, k]), bW[:, k])
main = D.argmax(1); bN = attr(2, 'NORMAL')
isb = lambda *n: np.isin(main, [B[q] for q in n]); arm = isb('uparm.L', 'foarm.L', 'uparm.R', 'foarm.R')
DX, DY, DS = 256, 252, 1024 / 760.   # ritaglio 352x760 -> 474x1024
duv = lambda x, y: np.stack([(np.asarray(x) - DX) * DS / 512, (np.asarray(y) - DY) * DS / 1024], -1)
YT, MY = 1.500, (985 - 270) / (1.500 - .335); ypx = lambda y: 270 + (YT - y) * MY; hw = lambda py: np.interp(py, [270, 340, 560, 700, 800, 900, 985], [92, 97, 100, 104, 112, 124, 128])
dress = Mesh()
def torso_uv(P, zc):
    a = np.arctan2(P[:, 0], P[:, 2] - zc); a = np.where(np.abs(a) > np.pi / 2, np.sign(a) * np.pi - a, a); py = ypx(P[:, 1]); return duv(433 + hw(py) * .96 * np.sin(a), py)
def subdivide(P, N, W, T):
    cache = {}; P, N, W = list(P), list(N), list(W); out = []
    def mid(a, c):
        k = (min(a, c), max(a, c))
        if k not in cache: cache[k] = len(P); P.append((P[a] + P[c]) / 2); N.append(unit(N[a] + N[c])); W.append((W[a] + W[c]) / 2)
        return cache[k]
    for x, y, z in T: a, c, e = mid(x, y), mid(y, z), mid(z, x); out += [[x, a, e], [y, c, a], [z, e, c], [a, c, e]]
    return np.array(P), np.array(N), np.array(W), np.array(out)
key = np.unique(np.round(bP * 20000).astype(np.int64), axis=0, return_index=True, return_inverse=True); uq, inv = key[1], key[2].ravel(); wP, wW, wM, wA = bP[uq].astype(float), D[uq], main[uq], arm[uq]; wT = inv[bT]; wN = normals(wP, wT, False).astype(float)
def region(sel, lo, off, sub):
    t = wT[sel[wT].all(1) & (wP[wT][:, :, 1].max(1) > lo)]; u, r = np.unique(t, return_inverse=True); P, N, W, T = wP[u], wN[u], wW[u], r.reshape(-1, 3)
    for _ in range(sub): P, N, W, T = subdivide(P, N, W, T)
    return P + N * off(P)[:, None], W, T
ibw = lambda *n: np.isin(wM, [B[q] for q in n])
P, W, T = region((ibw('spine', 'chest', 'clav.L', 'clav.R', 'hips', 'neck', 'thigh.L', 'thigh.R') | (ibw('uparm.L', 'uparm.R') & (wP[:, 1] < 1.38))) & (np.abs(wP[:, 0]) < .19) & (wP[:, 1] > .93) & (wP[:, 1] < 1.56) & (wP[:, 2] < .30), .93, lambda p: .013 + .010 * noise3(p, 30) + .012 * ss(1.25, 1.02, p[:, 1]), 2)
zc = lambda y: np.interp(y, [.93, 1.09, 1.21, 1.33, 1.45], [-.01, .01, .045, .11, .15]); dress.add(P, torso_uv(P, zc(P[:, 1])), W, T)
for sd, cxp in ((-1, 301), (1, 565)):   # maniche: dalla spalla a tre quarti
    s = 'L' if sd > 0 else 'R'; ax = np.array([[.100, 1.448, .146], [.165, 1.442, .147], [.232, 1.31, .135], [.268, 1.16, .125], [.278, 1.03, .132], [.284, .905, .142]]) * [sd, 1, 1]; ra = [.076, .066, .051, .048, .050, .056]; tt = np.linspace(0, 5, 18); NA = 16; Pq, Uq, Wq = [], [], []
    for q, t in enumerate(tt):
        c = np.array([np.interp(t, range(6), ax[:, k]) for k in range(3)]); r = np.interp(t, range(6), ra); tan = unit(np.array([np.interp(min(t + .3, 5), range(6), ax[:, k]) - np.interp(max(t - .3, 0), range(6), ax[:, k]) for k in range(3)])); fw = unit(np.array([0, 0, 1.]) - tan * tan[2]); rt = np.cross(fw, tan); a = np.arange(NA + 1) / NA * 2 * np.pi; f = q / 17
        rr = r * (1 + .10 * np.sin(a * 3 + q * .9) * f + .07 * np.sin(q * 2.1 + a)); 
        if q == 17: rr = rr * .93
        Pq.append(c + np.outer(np.sin(a) * rr, rt) + np.outer(np.cos(a) * rr, fw)); ab = np.where(np.abs(np.sin(a)) >= 0, np.sin(a), 0); lx = np.interp(f, [0, 1], [1, 0]) * 14 * -sd; Uq.append(duv(cxp - sd * -1 * 0 + (-sd * -8) * (1 - f) * -1 + ab * np.interp(f, [0, .5, 1], [17, 23, 26]) * (1 if (rt[0] > 0) else -1) + lx * 0, np.full(NA + 1, 292 + f * 296 * .99)))
        fo = ss(2.5, 3.6, t); cl = 1 - ss(.2, 1.7, t); Wq.append(w1(NA + 1, **{'clav_' + s: cl + 1e-6, 'uparm_' + s: (1 - cl) * (1 - fo) + 1e-6, 'foarm_' + s: fo + 1e-6}))
    TT = grid(18, NA + 1); Pq = np.vstack(Pq); nrm = normals(Pq, TT, False); cen = np.repeat([[np.interp(t, range(6), ax[:, k]) for k in range(3)] for t in tt], NA + 1, 0); TT = TT if ((Pq - cen) * nrm).sum() > 0 else TT[:, ::-1]; dress.add(Pq, np.vstack(Uq), np.vstack(Wq), TT)
NR, NS = 17, 56; Pq, Uq, Wq = [], [], []   # gonna
for q in range(NR):
    f = q / (NR - 1); y = 1.075 + (.330 - 1.075) * f; a = np.arange(NS + 1) / NS * 2 * np.pi; rx = np.interp(f, [0, .15, .5, 1], [.112, .150, .190, .238]); rz = np.interp(f, [0, .15, .5, 1], [.090, .112, .160, .212]); am = .030 * ss(.02, .8, f)
    fold = am * (np.sin(a * 9 + 1.3 * np.sin(a * 2) + .6 * f) * .6 + np.sin(a * 5 + 2.) * .45); c = np.array([0, y, np.interp(f, [0, .2, 1], [.012, -.005, -.010])]); Pq.append(c + np.stack([np.sin(a) * (rx + fold), 0 * a - .012 * f * np.sin(a * 3 + 1), np.cos(a) * (rz + fold)], 1))
    ap = np.where(np.abs((a + np.pi) % (2 * np.pi) - np.pi) > np.pi / 2, np.pi - a, a); py = np.full(NS + 1, ypx(y)); Uq.append(duv(433 + hw(py) * .97 * np.sin(ap), py)); x = Pq[-1][:, 0]; L_ = ss(-.11, .11, x); th = .75 * ss(.05, .5, f); sh = .28 * ss(.7, 1, f)
    w = np.zeros((NS + 1, NB), np.float32); w[:, B['hips']] = 1 - th; w[:, B['thigh.L']] = th * L_ * (1 - sh); w[:, B['thigh.R']] = th * (1 - L_) * (1 - sh); w[:, B['shin.L']] = th * L_ * sh; w[:, B['shin.R']] = th * (1 - L_) * sh; Wq.append(w)
dress.add(np.vstack(Pq), np.vstack(Uq), np.vstack(Wq), grid(NR, NS + 1)[:, ::-1] if False else grid(NR, NS + 1)); dP, dU, dW, dT = dress.done()

# =============================== TEXTURE ===============================
def webp(a, q=86): f = io.BytesIO(); Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f, 'WEBP', quality=q, method=6, alpha_quality=80); return f.getvalue()
def jpg(a, q=86): f = io.BytesIO(); Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f, 'JPEG', quality=q, optimize=True); return f.getvalue()
def nmap(h, k):
    gx, gy = np.gradient(h, axis=1) * k, np.gradient(h, axis=0) * k; v = unit(np.dstack([-gx, gy, np.ones_like(h)])); return v * .5 + .5
def strands(h, w, n_, seed, dark=(.030, .024, .021), lite=(.30, .25, .22)):   # fibre verticali
    r = np.random.default_rng(seed); g = ndi.gaussian_filter(r.random((h, w)), (h * .09, .8), mode='wrap'); g2 = ndi.gaussian_filter(r.random((h, w)), (h * .16, 4), mode='wrap'); g = (g - g.mean()) / g.std() * .6 + (g2 - g2.mean()) / g2.std() * .6; v = ss(-.6, 2.4, g)[..., None]; return np.array(dark) * (1 - v) + np.array(lite) * v
fr = img('face-reference.jpg'); lum = fr.mean(2); bg = np.array(fr[60:160, 60:160].reshape(-1, 3).mean(0)); yy, xx = np.mgrid[:1152, :864]
mk = Image.new('L', (864, 1152)); ImageDraw.Draw(mk).polygon([tuple(p) for p in px[OVAL][:, :2]], fill=255); inside = np.asarray(mk) > 0
isbg = (np.abs(ndi.gaussian_filter(fr, (2, 2, 0)) - bg).max(2) < .13) & ~ndi.binary_dilation(inside, iterations=6) & (yy < 800) & ~((np.abs(xx - 431) < 130) & (yy > 200)); isbg &= ~((np.abs(xx - 431) < 196) & (yy > 225) & (yy < 770)); isbg = ndi.binary_dilation(ndi.binary_opening(isbg, iterations=2), iterations=4) & ~inside
_, (iy, ix) = ndi.distance_transform_edt(isbg, return_indices=True); fill = ndi.gaussian_filter(fr[iy, ix], (5, 5, 0)) * .55; fr2 = np.where(isbg[..., None], fill, fr)
tex = np.zeros((TX, TX, 3), np.float32); gy, gx = np.mgrid[:TX, :690]; tex[:, :690] = np.stack([ndi.map_coordinates(fr2[..., c], [gy / CS + CY, gx / CS + CX], order=3, mode='nearest') for c in range(3)], -1)
# volto piu' spettrale: occhiaie piu' profonde, meno rosa, ombre sotto gli zigomi; le labbra restano livide
u, v = gx / CS + CX, gy / CS + CY; f = np.zeros((TX, 690))
for E_ in EYES: c = px[E_].mean(0); f += np.exp(-(((u - c[0]) / 62) ** 2 + ((v - c[1] - 12) / 44) ** 2) ** 1.4) * .58
hol = sum(np.exp(-(((u - cx) / 34) ** 2 + ((v - 622) / 60) ** 2)) for cx in (300, 566)) * .30; F = tex[:, :690]; g = F.mean(2, keepdims=True); F = F * .62 + g * .38 * np.array([1, .985, .95]); F = F * (1 - np.clip(f, 0, .75)[..., None] * np.array([.78, .92, .90])) * (1 - hol[..., None])
n2 = noise3(np.dstack([u / 40, v / 40, 0 * u]), 1.0) * .6 + noise3(np.dstack([u / 13, v / 13, 0 * u + 3]), 1.0, 1) * .4; F = F * (1 - .22 * ss(.5, .85, n2)[..., None]); lips = np.exp(-(((u - 432) / 70) ** 2 + ((v - 657) / 24) ** 2) ** 2)[..., None]; F = F * (1 - lips * np.array([.42, .46, .40])); tex[:, :690] = F
tex[:660, 690:] = strands(660, 334, 0, 4)
nk = fr[775:895, 300:566]; NKH = 1024 - 660; tex[660:985, 690:] = np.asarray(Image.fromarray((nk * 255).astype(np.uint8)).resize((334, 325), Image.BICUBIC)) / 255 * .72; tex[985:, 700:760] = [.016, .006, .005]
hh = tex.mean(2); hd = ndi.gaussian_filter(hh, .9) - ndi.gaussian_filter(hh, 7); hn = nmap(np.clip(hd, -.12, .12), 7.)
# camicia
br = img('body-reference.jpg'); dm = np.asarray(Image.open(os.path.join(SRC, 'dress-mask.png'))) > 127; _, (iy, ix) = ndi.distance_transform_edt(~ndi.binary_erosion(dm, iterations=2), return_indices=True); bf = br[iy, ix]; gy, gx = np.mgrid[:1024, :512]; smp = lambda a, o=1: ndi.map_coordinates(a, [gy / DS + DY, gx / DS + DX], order=o, mode='nearest')
dt = np.stack([smp(bf[..., c], 3) for c in range(3)], -1); da = np.clip((ndi.gaussian_filter(smp(dm.astype(np.float32)), 1.0) - .5) * 3 + .5, 0, 1); py = gy / DS + DY; pxx = gx / DS + DX
da = np.where((py > 300) & (py < 930) | (np.abs(pxx - 433) > 88) & (py < 400), 1, da)   # trasparenza solo su scollo e orlo
q3 = np.dstack([pxx / 60, py / 60, 0 * py]); g1 = noise3(q3, 1.) * .55 + noise3(q3, 3.1, 1) * .3 + noise3(q3, 9.3, 2) * .15; soot = ss(.55, .85, g1) * .42 + ss(760, 985, py) * (.35 + .8 * ss(.38, .7, g1)); dt = dt * (1 - np.clip(soot, 0, .93)[..., None] * np.array([.90, .93, .95])); dt = dt * np.array([.90, .88, .83])
blood = ss(.60, .72, noise3(q3 + 7, .9, 2) * .6 + noise3(q3, 4, 0) * .4) * ss(620, 330, py) * .34; dt = dt * (1 - blood[..., None] * np.array([.42, .82, .86]))
hd = dt.mean(2); dn = nmap(np.clip(ndi.gaussian_filter(hd, 1.0) - ndi.gaussian_filter(hd, 12), -.15, .15), 9.); dimg = np.dstack([dt, da])
# corpo: pelle pallida, ustioni, fuliggine sulle dita; pieghe dal rilievo originale
def old(i): v = j['bufferViews'][j['images'][i]['bufferView']]; return np.asarray(Image.open(io.BytesIO(b[v['byteOffset']:v['byteOffset'] + v['byteLength']])).convert('RGB').resize((1024, 1024), Image.BICUBIC)).astype(np.float32) / 255
S = 1024; pos = np.zeros((S, S, 3), np.float32); cov = np.zeros((S, S), bool); finger = np.zeros((S, S), np.float32); isf = np.array([names[k].startswith('f') and names[k][1].isdigit() for k in main]).astype(np.float32); tipy = np.clip((.60 - bP[:, 1]) / .35, 0, 1) * isf
for t in bT:
    q = bU[t] * S; mn = np.clip(np.floor(q.min(0)).astype(int) - 1, 0, S - 1); mx = np.clip(np.ceil(q.max(0)).astype(int) + 1, 0, S - 1); X, Y = np.meshgrid(np.arange(mn[0], mx[0] + 1) + .5, np.arange(mn[1], mx[1] + 1) + .5); a, c, e = q; dd = (c[1] - e[1]) * (a[0] - e[0]) + (e[0] - c[0]) * (a[1] - e[1])
    if abs(dd) < 1e-9: continue
    w0 = ((c[1] - e[1]) * (X - e[0]) + (e[0] - c[0]) * (Y - e[1])) / dd; w_1 = ((e[1] - a[1]) * (X - e[0]) + (a[0] - e[0]) * (Y - e[1])) / dd; w2 = 1 - w0 - w_1; m = (w0 > -.05) & (w_1 > -.05) & (w2 > -.05)
    if m.any(): WW = np.stack([w0[m], w_1[m], w2[m]], 1); r_, c_ = Y[m].astype(int), X[m].astype(int); pos[r_, c_] = WW @ bP[t]; finger[r_, c_] = WW @ tipy[t]; cov[r_, c_] = True
_, (iy, ix) = ndi.distance_transform_edt(~cov, return_indices=True); pos = pos[iy, ix]; finger = finger[iy, ix]
f1, f2, f3 = noise3(pos, 9), noise3(pos, 38, 1), noise3(pos, 170, 2); mott = f1 * .45 + f2 * .35 + f3 * .2; burn = ss(.53, .62, f1 * .55 + f2 * .33 + f3 * .12); raw = ss(.40, .62, noise3(pos, 90, 0) * .6 + f3 * .4); vein = ss(.045, .0, np.abs(noise3(pos * [1, .45, 1], 46, 1) - .5)) * .5
skin = np.array([.56, .505, .465]) * (.78 + .44 * mott)[..., None]; skin = skin * (1 - vein[..., None] * np.array([.34, .22, .14])); wound = np.array([.25, .105, .085]) * (1 - raw[..., None]) + np.array([.06, .046, .043]) * raw[..., None]
sk = skin * (1 - burn[..., None]) + wound * burn[..., None]; edge = np.exp(-((burn - .3) / .25) ** 2)[..., None]; sk = sk * (1 - edge * np.array([.10, .25, .24])); soot = np.clip(ss(.05, .95, finger) * .85 + ss(.16, .0, pos[..., 1]) * .55 + ss(.55, .8, f2 * .5 + f1 * .5) * .4, 0, .9); sk = sk * (1 - soot[..., None])
emit = old(0) * burn[..., None]; on = old(1) * 2 - 1; hs = sk.mean(2); en = nmap(np.clip(ndi.gaussian_filter(hs, .8) - ndi.gaussian_filter(hs, 5), -.1, .1), 7.) * 2 - 1; sn = unit(np.dstack([on[..., :2] * .7 + en[..., :2], np.maximum(on[..., 2:], .3)])) * .5 + .5
# ciocche: 4 disegni, colore neutro (il gioco lo tinge), punte sfrangiate
ha = np.zeros((512, 256), np.float32); hc = strands(512, 256, 0, 9, (.42, .42, .42), (1, 1, 1))
r = np.random.default_rng(21)
for c in range(4):
    A = Image.new('L', (64 * 4, 512 * 2)); d = ImageDraw.Draw(A)
    for q in range(46):
        x0 = 128 + r.normal(0, 1) * 44; x0 = np.clip(x0, 18, 238); x1 = 128 + (x0 - 128) * r.uniform(.2, .75) + r.normal(0, 14); end = r.uniform(.55, 1) * 1020; ph = r.random() * 6; pt = [(x0 + (x1 - x0) * (t ** 1.4) + 6 * np.sin(ph + 5 * t), t * end) for t in np.linspace(0, 1, 24)]; d.line(pt, fill=255, width=int(r.choice([5, 7, 9, 13])))
    ha[:, c * 64:(c + 1) * 64] = np.asarray(A.resize((64, 512), Image.LANCZOS)).astype(np.float32) / 255
himg = np.dstack([hc, ha]); tc = np.linspace(0, 1, 64)[:, None, None]; timg = np.tile(np.array([.20, .09, .06]) * (1 - ss(0, .35, tc)) + np.array([.62, .54, .38]) * ss(0, .35, tc) * (1 - .35 * ss(.6, 1, tc)), (1, 8, 1))

# =============================== GLB ===============================
g = {k: j[k] for k in ('asset', 'scene', 'scenes', 'nodes', 'samplers')}; g['animations'] = json.loads(json.dumps(j['animations'])); g['skins'] = json.loads(json.dumps(j['skins'])); g['accessors'], g['bufferViews'], g['images'], g['textures'], g['materials'], g['meshes'] = [], [], [], [], [], []; buf = bytearray()
def view(data, target=None):
    while len(buf) % 4: buf.append(0)
    v = {'buffer': 0, 'byteOffset': len(buf), 'byteLength': len(data)}; buf.extend(data); g['bufferViews'].append(v if not target else {**v, 'target': target}); return len(g['bufferViews']) - 1
CTN = {np.dtype(np.float32): 5126, np.dtype(np.uint16): 5123, np.dtype(np.uint8): 5121}; TY = {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4'}
def acc(a, target=None, mm=False, extra=None):
    a = np.ascontiguousarray(a); o = {'bufferView': view(a.tobytes(), target), 'componentType': CTN[a.dtype], 'count': len(a), 'type': TY[a.shape[1]], **(extra or {})}
    if mm: o['min'], o['max'] = a.min(0).tolist(), a.max(0).tolist()
    g['accessors'].append(o); return len(g['accessors']) - 1
memo = {}
def copy(i):
    if i not in memo: s = j['accessors'][i]; memo[i] = acc(accessor(j, b, i), None, 'min' in s, {'normalized': True} if s.get('normalized') else None)
    return memo[i]
for a in g['animations']:
    for s in a['samplers']: s['input'], s['output'] = copy(s['input']), copy(s['output'])
for s in g['skins']: s['inverseBindMatrices'] = copy(s['inverseBindMatrices'])
def image(data, mime):
    g['images'].append({'bufferView': view(data), 'mimeType': mime}); n_ = len(g['images']) - 1; g['textures'].append({'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': n_}}} if 'webp' in mime else {'sampler': 0, 'source': n_}); return {'index': len(g['textures']) - 1}
def material(name, rough, tex_=None, nrm=None, scale=1., col=(1, 1, 1, 1), **k): g['materials'].append({'name': name, 'doubleSided': True, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': rough, 'baseColorFactor': list(col), **({'baseColorTexture': tex_} if tex_ else {})}, **({'normalTexture': {**nrm, 'scale': scale}} if nrm else {}), **k}); return len(g['materials']) - 1
def put(name, P, U, W, T, mat, N=None):
    ix = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, ix, 1); w /= w.sum(1, keepdims=True); N = normals(P, T) if N is None else N
    g['meshes'].append({'name': name, 'primitives': [{'attributes': {'POSITION': acc(P.astype(np.float32), 34962, True), 'NORMAL': acc(N.astype(np.float32), 34962), 'TEXCOORD_0': acc(U.astype(np.float32), 34962), 'JOINTS_0': acc(ix.astype(np.uint8), 34962), 'WEIGHTS_0': acc(w.astype(np.float32), 34962)}, 'indices': acc(T.reshape(-1, 1).astype(np.uint16), 34963), 'material': mat}]}); return len(g['meshes']) - 1
W_ = 'image/webp'; mats = {'ember': material('ember', .5, col=(0, 0, 0, 1), emissiveFactor=[1, .22, .03], extensions={'KHR_materials_emissive_strength': {'emissiveStrength': 1.6}}),
  'hair': material('hair', .62, image(webp(himg, 80), W_), col=(.045, .036, .032, 1), alphaMode='MASK', alphaCutoff=.42), 'skin': material('skin_game', .62, image(webp(sk, 82), W_), image(jpg(sn, 84), 'image/jpeg'), 1., emissiveFactor=[1, 1, 1], emissiveTexture=image(jpg(emit, 80), 'image/jpeg')),
  'head': material('head_game', .55, image(webp(tex, 90), W_), image(jpg(hn, 86), 'image/jpeg'), .8), 'dress': material('cloth_game', .92, image(webp(dimg, 86), W_), image(jpg(dn, 84), 'image/jpeg'), 1., alphaMode='MASK', alphaCutoff=.5), 'throat': material('gola', 1., col=(.0035, .0008, .0006, 1), extensions={'KHR_materials_unlit': {}}), 'tooth': material('tooth', .35, image(jpg(timg, 90), 'image/jpeg'))}
# occhi: le braci originali, portate dentro le orbite nuove
eP, eU, eT = attr(0, 'POSITION').astype(float).copy(), attr(0, 'TEXCOORD_0'), accessor(j, b, prim(0)['indices']).reshape(-1, 3).astype(int); h2 = len(eP) // 2; cs = sorted(eyec, key=lambda c: c[0]); order = cs if eP[:h2, 0].mean() < eP[h2:, 0].mean() else cs[::-1]
for s, c in zip((slice(0, h2), slice(h2, None)), order): eP[s] = c + [0, -.0006, -.0075] + (eP[s] - eP[s].mean(0)) * .82
# corpo senza la vecchia testa, e senza cio' che la camicia copre del tutto
yb = bP[:, 1][bT]; hid = (np.isin(main, [B[q] for q in ('hips', 'spine', 'chest', 'clav.L', 'clav.R', 'uparm.L', 'uparm.R', 'foarm.L', 'foarm.R')])[bT].all(1) & (yb > .97).all(1) & (yb < 1.435).all(1)) | np.isin(main, [B['uparm.L'], B['uparm.R']])[bT].any(1) | (np.isin(main, [B['hips'], B['thigh.L'], B['thigh.R']])[bT].any(1) & (yb > .56).all(1))
keep = ~(np.isin(main, [B['head'], B['jaw']])[bT].any(1) | hid); Tk = bT[keep]; us = np.unique(Tk); rm = np.full(len(bP), -1); rm[us] = np.arange(len(us))
M = {'eyes': put('eyes', eP, eU, jaww(np.zeros(len(eP))), eT, mats['ember']), 'hair': put('hair', rP, rU, rW, rT, mats['hair']), 'lo_skin': put('body', bP[us], bU[us], D[us], rm[Tk], mats['skin'], bN[us]), 'skirt': put('dress', dP, dU, dW, dT, mats['dress']), 'teeth_lo': put('teeth', tP, tU, tW, tT, mats['tooth']), 'teeth_up': put('head', hP, hU, hW, hT, mats['head'])}
g['nodes'] = json.loads(json.dumps(g['nodes']))
for q in g['nodes']:
    if q.get('name') in M: q['mesh'] = M[q['name']]; q['name'] = {'teeth_lo': 'teeth', 'teeth_up': 'face', 'skirt': 'dress'}.get(q['name'], q['name'])
g['nodes'].append({'name': 'throat', 'mesh': put('throat', gP, gU, gW, gT, mats['throat']), 'skin': 0}); g['nodes'][-2]['children'].append(len(g['nodes']) - 1)
g['extensionsUsed'] = ['KHR_materials_unlit', 'KHR_materials_emissive_strength', 'EXT_texture_webp']; g['extensionsRequired'] = ['EXT_texture_webp']; g['buffers'] = [{'byteLength': len(buf)}]
write_glb(OUT, g, bytes(buf)); print('triangoli', sum(g['accessors'][m['primitives'][0]['indices']]['count'] // 3 for m in g['meshes']), 'KB', os.path.getsize(OUT) // 1024, 'viso', len(hP), 'camicia', len(dP))
if '--debug' in sys.argv: Image.fromarray((np.clip(np.hstack([tex, dimg[..., :3], sk]), 0, 1) * 255).astype(np.uint8)).save(sys.argv[-1])
