# Il Pac-Man, dalle tavole alla testa 3D con mandibola. uso: testa3d.py cartella_tavole cartella_uscita   (chiusa.jpg, aperta.jpg, dettagli.jpg)
# Coordinate: raggio della testa = 1, x = verso il lato, y = su, z = avanti. La griglia gira attorno al cardine della mandibola (asse x per H): il taglio della bocca e' il bordo
# della griglia, dal labbro alto si passa sopra la testa, dietro, sotto il mento e si arriva al labbro basso. I poli sono gli angoli della bocca, fermi quando si apre.
import sys, json, numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.interpolate import PchipInterpolator
src, out = sys.argv[1], sys.argv[2]
rd = lambda n: np.asarray(Image.open(f'{src}/{n}.jpg').convert('RGB')).astype(np.float32)
A, D = rd('chiusa'), rd('dettagli'); R0, CY = 199.5, 379.5; CF, CS, CB = 239.5, 672., 1105.5
H = np.array([0, -.17, .10]); AW, AH = 2048, 1024; PAD = .02
ss = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
g2 = lambda a, b: np.exp(-(a * a + b * b))
lin = lambda c: (c / 255.) ** 2.2
# bordi delle labbra a bocca chiusa (vista di fronte)
YU = lambda x: np.interp(np.abs(x), [0, .2, .4, .5, .6, .68, .8, .9, .99], [-.078, -.080, -.090, -.098, -.112, -.138, -.143, -.155, -.170])
YL = lambda x: np.interp(np.abs(x), [0, .2, .4, .5, .6, .68, .8, .9, .99], [-.258, -.252, -.232, -.207, -.172, -.143, -.147, -.159, -.172])

# ---- sagoma di fronte: bitorzoli del bordo
bg = np.median(A[:20].reshape(-1, 3), 0); M = nd.binary_fill_holes(nd.binary_opening(np.abs(A - bg).max(2) > 26, iterations=2))
def rim(cx):
    an = np.linspace(-np.pi, np.pi, 720, endpoint=False); r = np.linspace(.85, 1.08, 240); yy = CY - np.sin(an)[:, None] * r * R0; xx = cx + np.cos(an)[:, None] * r * R0
    m = nd.map_coordinates(M.astype(np.float32), [yy, xx], order=1) > .5; return nd.gaussian_filter1d(r[m.shape[1] - 1 - np.argmax(m[:, ::-1], 1)], 1.2, mode='wrap')
RF = (rim(CF) + rim(CF)[::-1][np.r_[-1:719]]) / 2   # simmetrica basta: la tavola lo e'
def sculpt(P):   # scostamento dal raggio 1 nella direzione P (versore)
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; ax = np.abs(x); f = ss(z, .02, .45); d = np.zeros_like(x)
    an = (np.arctan2(y, x) + np.pi) / (2 * np.pi) * 720; d += (nd.map_coordinates(RF, [an], order=1, mode='wrap') - 1) * np.exp(-(z / .30) ** 2) * 1.0
    d += f * (.060 * g2((ax - .37) / .25, (y - .47 + .10 * (ax - .37)) / .085) - .175 * g2((ax - .395) / .165, (y - .285) / .080) + .022 * g2((ax - .41) / .16, (y - .175) / .05))
    d += f * (-.045 * g2(x / .07, (y - .43) / .10) + .060 * g2(x / .155, (y - .20) / .115) - .075 * g2((ax - .118) / .036, (y - .175) / .040) - .020 * g2((ax - .24) / .05, (y - .16) / .10))
    yu, yl = YU(x), YL(x); side = ss(ax, .55, .8)
    d += f * (.040 * np.exp(-((y - yu - .035) / .040) ** 2) + .045 * np.exp(-((y - yl + .040) / .048) ** 2)) * (1 - .55 * side)
    d += f * (-.050 * np.exp(-((y + .40) / .05) ** 2 - (x / .5) ** 2) + .030 * g2(x / .26, (y + .60) / .11) + .030 * g2((ax - .62) / .16, (y - .02) / .10) + .028 * g2((ax - .60) / .16, (y + .36) / .10))
    rho = np.hypot(y - H[1], z - H[2]); s = ss(ax, .72, .92)                      # pieghe a cerchio attorno all'angolo della bocca
    d += s * (.030 * np.exp(-((rho - .23) / .075) ** 2) - .030 * np.exp(-((rho - .36) / .05) ** 2) + .016 * np.exp(-((rho - .46) / .05) ** 2))
    return d
def surf(al, la, extra=None):   # punto della pelle lungo il raggio che parte dal cardine
    d = np.stack([np.sin(la), np.cos(la) * np.sin(al), np.cos(la) * np.cos(al)], -1); R = np.full(al.shape, .9)
    for _ in range(14):
        P = H + d * R[..., None]; n = np.linalg.norm(P, axis=-1); want = 1 + sculpt(P / n[..., None]) + (0 if extra is None else extra); R = R + (want - n) * .85
    return H + d * R[..., None]
def uv_of(al, la): return PAD + (1 - 2 * PAD) * al / (2 * np.pi), la / np.pi + .5

# ---- pelle: le tre viste fuse sull'atlante (u = giro attorno al cardine, v = lato)
aa = ((np.arange(AW) + .5) / AW - PAD) / (1 - 2 * PAD) * 2 * np.pi; ll = ((np.arange(AH) + .5) / AH - .5) * np.pi; al, la = np.meshgrid(aa, ll)
sm = lambda q, k: nd.zoom(q, (k,) * 2 + (1,) * (q.ndim - 2), order=1)
P = np.stack([nd.zoom(c, 4, order=1) for c in np.moveaxis(surf(al[::4, ::4], la[::4, ::4]), -1, 0)], -1); x, y, z = P[..., 0], P[..., 1], P[..., 2]
nr = P / np.linalg.norm(P, axis=-1, keepdims=True)
def pull(a, b, k=.955): r = np.hypot(a, b); s = np.minimum(1, k / np.maximum(r, 1e-6)); return a * s, b * s
def view(cx, a, b): a, b = pull(a, b); return np.stack([nd.map_coordinates(A[..., c], [CY - b * R0, cx + a * R0], order=3, mode='nearest') for c in range(3)], -1)
VF, VS, VB = view(CF, x, y), view(CS, -z, y), view(CB, -x, y)
wf = ss(nr[..., 2], .12, .62) ** 1.5 + 1e-4; wf = np.maximum(wf, ss(nr[..., 2], .30, .42) * (np.abs(x) < .66)); ws = ss(np.abs(nr[..., 0]), .45, .85) * (1 - ss(nr[..., 2], .55, .72)) + 1e-4; wb = ss(-nr[..., 2], .12, .62) ** 1.5 + 1e-4
def tone(V):   # toglie la luce della tavola: le tre viste hanno la stessa chiarezza media
    L = V.mean(-1); m = nd.gaussian_filter(L, 60); return V * ((62. / np.maximum(m, 14)) ** .62)[..., None]
VF, VS, VB = map(tone, (VF, VS, VB)); W = wf + ws + wb; low = lambda q: np.stack([nd.gaussian_filter(q[..., c], 7) for c in range(3)], -1)
lF, lS, lB = map(low, (VF, VS, VB)); C = (lF * wf[..., None] + lS * ws[..., None] + lB * wb[..., None]) / W[..., None]
p = 5.; W2 = wf ** p + ws ** p + wb ** p; C += ((VF - lF) * (wf ** p)[..., None] + (VS - lS) * (ws ** p)[..., None] + (VB - lB) * (wb ** p)[..., None]) / W2[..., None]
# in cima e sotto le viste sono di striscio: li' il disegno fine viene dal riquadro della pelle
T = D[6:424, 40:560]; tl = T.mean(-1); T = T / np.maximum(nd.gaussian_filter(tl, 26), 12)[..., None]; th, tw = T.shape[:2]
tri = lambda q, n: n - np.abs(np.mod(q, 2 * n) - n)
tile = np.stack([nd.map_coordinates(T[..., c], [np.clip(tri((z * np.where(y > 0, 1, -1) + 3 + .35 * (y < 0)) * 235, th - 2), 0, th - 1), np.clip(tri((x + 3) * 235, tw - 2), 0, tw - 1)], order=1) for c in range(3)], -1)
top = ss(np.abs(nr[..., 1]), .80, .93); C = C * (1 - top[..., None]) + (low(low(C)) * tile * 1.02) * top[..., None]
# occhi: dove c'era l'occhio va pelle della palpebra (l'occhio vero e' una sfera dietro il taglio); denti: colore delle labbra
def fill(img, mask):
    k = (~mask).astype(np.float32); acc, wt = np.zeros_like(img), np.zeros(img.shape[:2], np.float32)
    for s in (1.5, 3, 6, 12, 24, 48): w = nd.gaussian_filter(k, s); q = 1e-3 ** (np.log2(s / 1.5) + 0); acc += np.stack([nd.gaussian_filter(img[..., c] * k, s) for c in range(3)], -1) * q; wt += w * q
    r = np.where(mask[..., None], acc / np.maximum(wt, 1e-20)[..., None], img); s = nd.gaussian_filter(mask.astype(np.float32), 1.2)[..., None]; return r
eye = (z > 0) & (((np.abs(x) - .395) / .125) ** 2 + ((y - .29) / .062) ** 2 < 1); C = fill(C, eye)
C[eye] *= (.80 + .25 * np.sin((y * 95 + np.abs(x) * 12)[eye]))[:, None] * np.array([.95, .86, .92])
teeth = (z > 0) & (y < YU(x) + .004) & (y > YL(x) - .004) & (np.abs(x) < .72); C = fill(C, teeth)
C = np.clip(C, 0, 255); L = C.mean(-1)

# ---- rilievo dal chiaroscuro, normali vere (spazio della testa) dalla superficie fine
b = lambda s: nd.gaussian_filter(L, s); lum = lambda lo, hi: (b(lo) - b(hi)) / (b(hi * 1.6) + 12)
rel = np.clip(.0085 * lum(.8, 3) + .017 * lum(2.5, 9) + .034 * lum(8, 26), -.045, .030) * (1 - .8 * nd.gaussian_filter((eye | teeth).astype(np.float32), 4))
Q = surf(al, la, rel)
du = np.gradient(Q, axis=1); dv = np.gradient(Q, axis=0); N = np.cross(du, dv); N /= np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9); N *= np.sign((N * nr).sum(-1, keepdims=True).mean())
cav = np.clip(.5 + 9 * (rel - nd.gaussian_filter(rel, 14)), 0, 1)

# ---- interno della bocca: palato e pavimento presi dal riquadro della bocca aperta, senza denti
Mq = D[0:430, 577:1150].copy(); r_, g_, b_ = Mq[..., 0], Mq[..., 1], Mq[..., 2]; yy, xx = np.mgrid[:430, :573]; mx = 861.3 - 577
tm = nd.binary_dilation(nd.binary_opening((r_ - b_ > 15) & (Mq.mean(-1) > 34) & (g_ > b_ + 4), iterations=1), iterations=6); inn = fill(Mq, tm)
c = np.linspace(-1, 1, 1024); s = np.linspace(0, 1, 256); cc, sc = np.meshgrid(c, s); th_ = cc * np.pi / 2
arc = lambda q, yc, yv: yc + (yv - yc) * np.cos(q * np.pi / 2) ** .8
lx = np.sin(th_) * 246; up = arc(cc, 226, 52); lo = arc(cc, 226, 404); rx, ru = np.sin(th_) * 92, 212 - np.cos(th_) * 44
smp = lambda X, Y: np.stack([nd.map_coordinates(inn[..., k], [Y, X + mx], order=1, mode='nearest') for k in range(3)], -1)
mixr = lambda a, q: a + (q - a) * sc
UPt = smp(mixr(lx, rx), mixr(up, ru)); LOa = smp(lx * (1 - sc * .18), lo * (1 - sc * .10) + 226 * sc * .10); LOt = UPt * (1 - ss(1 - sc, .72, .9)[..., None]) + LOa * ss(1 - sc, .72, .9)[..., None]
half = lambda y_: np.interp(y_, [250, 262, 285, 320, 350, 395], [58, 84, 106, 92, 74, 62]); tv = np.linspace(0, 1, 256); tu = np.linspace(-1, 1, 256); tU, tV = np.meshgrid(tu, tv); tY = 262 + 84 * tri(tV * 1.5, 1.)
TO = smp(tU * half(tY) * .93, tY)
# iride: srotolata dal riquadro dell'occhio (la meta' bassa, senza riflesso e palpebra)
ex, ey = 180 + 303 / 2.882, 590 + (1334 - 1122) / 2.885; ia = np.linspace(0, 8, 512, endpoint=False); IA, IR = np.meshgrid(ia, np.linspace(0, 1, 128)); seg = IA.astype(int) % 2; an = np.radians(-14 + 40 * tri(IA, 1.))
IRt = np.stack([nd.map_coordinates(D[..., k], [ey + np.sin(an) * (9 + IR * 45) * .9, ex + np.cos(an) * (9 + IR * 45)], order=1) for k in range(3)], -1)

# ---- atlante: pelle in alto, sotto palato | pavimento | lingua | iride
at = np.zeros((AH + 512, AW, 3), np.float32); at[:AH] = C; at[AH:AH + 256, :1024] = UPt; at[AH + 256:, :1024] = LOt; at[AH:AH + 256, 1024:1280] = TO; at[AH + 256:AH + 384, 1024:1536] = IRt; at = np.where(at < 1, np.array([22, 14, 16], np.float32), at)
Image.fromarray(np.clip(at, 0, 255).astype(np.uint8)).save(f'{out}/pelle.webp', quality=84, method=6)
Image.fromarray(np.dstack([np.clip(N * 127 + 128, 0, 255), cav * 255]).astype(np.uint8)[..., :3]).save(f'{out}/rilievo.webp', quality=88, method=6)
Image.fromarray((cav * 255).astype(np.uint8)).save(f'{out}/_cav.png')

# ================================================================ maglia
NL, NA = 121, 150   # colonne (da un angolo della bocca all'altro) x righe (dal labbro alto a quello basso, girando dietro)
q = np.linspace(-1, 1, NL); lam = np.sign(q) * np.abs(q) ** .92 * np.pi / 2 * .9985
relS = nd.gaussian_filter(rel, 2.2)
def ext(al_, la_): u, v = uv_of(al_, la_); return nd.map_coordinates(relS, [v * AH - .5, u * AW - .5], order=1, mode='nearest')
def seam(Y, sgn):   # angolo in cui la pelle incontra il bordo del labbro
    a = np.zeros(NL)
    for _ in range(40): P_ = surf(a, lam); r = np.hypot(P_[:, 1] - H[1], P_[:, 2] - H[2]); a = a + np.clip((Y(P_[:, 0]) - P_[:, 1]) / np.maximum(r, .05), -.1, .1) * .7
    return a
aU, aL = seam(YU, 1), seam(YL, -1); aL = np.minimum(aL, aU - 1e-3)
t = np.linspace(0, 1, NA); dens = lambda t: .55 * t + .45 * (t + .55 * np.sin(2 * np.pi * t) / (2 * np.pi) * -1)   # piu' fitta sul muso e sul mento
AL = np.stack([aU + (2 * np.pi + aL - aU) * k for k in dens(t)]); LA = np.broadcast_to(lam, AL.shape); V = surf(AL, LA, ext(AL, LA)); U_, Vv = uv_of(AL, LA)
deg = np.degrees(AL); wj = ss(deg, 196, 322)   # quanto segue la mandibola
verts = [V.reshape(-1, 3)]; uvs = [np.stack([U_, Vv * AH / (AH + 512)], -1).reshape(-1, 2)]; ws_ = [wj.reshape(-1)]; part = [np.zeros(V.shape[0] * NL)]; tris = []
def grid(r, c, o, flip=False):
    i = np.arange((r - 1) * c).reshape(r - 1, c)[:, :-1].ravel() + o; f = np.stack([i, i + 1, i + c, i + 1, i + c + 1, i + c], 1).reshape(-1, 3); return f[:, ::-1] if flip else f
tris.append(grid(NA, NL, 0)); base = NA * NL
# interno: dal bordo del labbro si arrotola in dentro, gengiva, palato (o pavimento), anello della gola, tunnel buio
KS = np.r_[np.linspace(0, .26, 12), np.linspace(.26, 1, 15)[1:]]; NS = len(KS); cU, cL = V[0], V[-1]; ce = np.clip(cU[:, 0] / .97, -1, 1); arch = lambda x: .90 * np.sqrt(np.maximum(0, 1 - (np.abs(x) / .70) ** 2.6))
KP = [0, .06, .12, .19, .26, .36, .54, .78, .90, 1]   # bordo, labbro in dentro, solco, cresta della gengiva, dietro i denti, volta, gola, tunnel
def sheet(edge, up):
    sg = 1 if up else -1; th3 = ce * np.pi / 2; mid = np.cos(th3); ax = np.abs(edge[:, 0]) * .93; sx = np.sign(edge[:, 0])
    ring = np.stack([np.sin(th3) * .31, H[1] - .01 + sg * mid * (.21 if up else .17), np.full(NL, .0)], -1)
    cx = np.where(ax < .60, ax, .60 + .05 * ss(ax, .60, .92)); cz = np.where(ax < .60, arch(cx), np.interp(ax, [.60, .66, .92], [float(arch(.60)), .36, .06])); ey = edge[:, 1]
    crest = np.stack([sx * cx, ey + (.022 if up else -.012) + sg * .004 * np.sin(cx * 60), cz + .004], -1)
    lipin = edge * np.array([.955, 1, .955]) + np.array([0, sg * .010, 0]); groove = (lipin + crest) / 2 + np.stack([0 * ax, sg * .050 * mid ** .5, 0 * ax], -1)
    back = crest * np.array([.88, 1, 1]) + np.stack([0 * ax, sg * .050 * mid ** .4, -.075 * mid], -1); vault = back * .72 + ring * .28; vault[:, 1] += sg * (.13 if up else .07) * mid ** .6; vault2 = back * .36 + ring * .64; vault2[:, 1] += sg * (.17 if up else .06) * mid ** .6
    t1 = ring * np.array([.75, 1, 1]) + np.array([0, 0, -.30]); t2 = ring * np.array([.42, 1, 1]) + np.array([0, 0, -.62]); t1[:, 1] = H[1] + (ring[:, 1] - H[1]) * .75 - .03; t2[:, 1] = H[1] + (ring[:, 1] - H[1]) * .42 - .10
    return PchipInterpolator(KP, np.stack([edge, lipin, groove, crest, back, vault, vault2, ring, t1, t2]))(KS)
for up in (True, False):
    S = sheet(cU if up else cL, up); kk = KS[:, None]; side = ss(np.abs(ce), .82, 1.0)[None]; w0 = 0. if up else 1.
    w = w0 + (.5 - w0) * np.maximum(ss(kk, .55, .80), side * ss(kk, .0, .12)); w = w * np.ones((NS, NL)); w = w * (1 - ss(kk, .80, 1.) * .5)
    uu = np.broadcast_to((ce * .5 + .5) * .5 * .996 + .001, (NS, NL)); vv = (AH + (0 if up else 256) + 2 + np.interp(kk, [0, .12, .26, .78, 1], [0, .06, .16, 1, 1]) * 251) / (AH + 512) * np.ones((NS, NL))
    verts.append(S.reshape(-1, 3)); uvs.append(np.stack([uu, vv], -1).reshape(-1, 2)); ws_.append(w.reshape(-1)); part.append(np.full(NS * NL, 1) + np.broadcast_to(np.clip(kk, 0, 1) * .9, (NS, NL)).ravel()); tris.append(grid(NS, NL, base, up)); base += NS * NL
# lingua: spessa, solco al centro, appoggiata al pavimento; part 3 + posizione (0 radice, .9 punta)
TL, TW = 26, 17; f = np.linspace(0, 1, TL)[:, None]; a_ = np.linspace(-1, 1, TW)[None] * np.pi; wd = .315 * np.sqrt(np.clip(1 - np.maximum(0, (f - .62) / .385) ** 2, 0, 1)) * (.80 + .2 * ss(f, 0, .3)); tz = -.12 + .82 * f; cy = -.325 - .03 * f + .05 * np.sin(f * np.pi)
X = np.sin(a_) * wd; Y = cy + np.cos(a_) * (.105 * (1 - .45 * f)) * np.sqrt(np.clip(wd / .2, 0, 1)) - .045 * np.exp(-(np.sin(a_) / .20) ** 2) * (np.cos(a_) > 0) * (1 - f * .6); Z = tz * np.ones_like(X)
verts.append(np.stack([X, Y, Z], -1).reshape(-1, 3)); uu = 1024 + 3 + (np.sin(a_) * .5 + .5) * 250; vv = AH + 3 + f * 250; uvs.append(np.stack([uu * np.ones_like(X) / AW, vv * np.ones_like(X) / (AH + 512)], -1).reshape(-1, 2)); ws_.append((.55 + .42 * ss(f, 0, .5) * np.ones_like(X)).ravel()); part.append((3 + f * .9 * np.ones_like(X)).ravel()); tris.append(grid(TL, TW, base)); base += TL * TW
# denti: coni curvi, punta liscia; part 5 + altezza (0 gengiva, .9 punta)
UPT = [(.072, .150, .052), (.185, .115, .036), (.288, .160, .046), (.385, .120, .040), (.452, .100, .034), (.508, .085, .030), (.556, .074, .026), (.598, .066, .024), (.42, .150, .038), (.53, .100, .028)]
LOT = [(.030, .078, .027), (.080, .135, .048), (.128, .092, .032), (.186, .125, .040), (.236, .105, .036), (.300, .185, .052), (.352, .110, .036), (.398, .125, .038), (.446, .105, .034), (.490, .110, .034), (.532, .085, .028), (.572, .080, .026), (.606, .070, .024)]
rng = np.random.default_rng(5); NR, NK = 9, 7
for up, L_ in ((True, UPT), (False, LOT)):
    for n_, (x0, ln, wdt) in enumerate(L_):
        for sg in (-1, 1):
            j = rng.normal(size=6); inner = up and n_ >= 8; x1 = x0 * sg; y0 = (YU(x1) + .030) if up else (YL(x1) - .030); z0 = float(arch(x1)) - (.0 if up else .022) - (.075 if inner else 0); dn = -1 if up else 1
            tx = np.array([1, 0, -np.sign(x1) * min(3.2, 1.3 * (abs(x1) / .70) ** 1.6 / max(.12, float(arch(x1)) ** 1))]); tx /= np.linalg.norm(tx); nz = np.array([-tx[2], 0, tx[0]]); nz *= np.sign(nz[2]) if nz[2] else 1
            wdt = wdt * 1.32; ln2 = ln * ((1.10 if up else 1.30) + .07 * j[0]); F = np.linspace(0, 1, NK)[:, None]; an = np.linspace(0, 2 * np.pi, NR)[None]; r = wdt * (1 - F ** 1.7) ** .85 * (1 + .10 * np.sin(F * np.pi)); r[-1] = .0006
            bend = -.22 * ln2 * F ** 2 * (1 + .3 * j[1]) + .03 * F; lean = .05 * j[2] * F * ln2 * 2
            Pn = np.array([x1, y0, z0]) + (np.cos(an) * r + lean)[..., None] * tx + (np.sin(an) * r * .82 + bend)[..., None] * nz + ((F * (ln2 + .03) - .0) * dn * np.ones_like(an))[..., None] * np.array([0, 1, 0])
            verts.append(Pn.reshape(-1, 3)); uvs.append(np.stack([(an / 6.2832 + rng.random()) * np.ones((NK, 1)) % 1, F * np.ones_like(an)], -1).reshape(-1, 2)); ws_.append(np.full(NR * NK, 0. if up else 1.)); part.append((5 + F * .9 * np.ones_like(an)).ravel()); tq = grid(NK, NR, base, not up); f3 = Pn.reshape(-1, 3)[tq - base]; n3 = np.cross(f3[:, 1] - f3[:, 0], f3[:, 2] - f3[:, 0]); tq = tq[:, ::-1] if (n3 * (f3.mean(1) - np.array([x1, 0, z0])) * np.array([1, 0, 1])).sum() < 0 else tq; tris.append(tq); base += NR * NK
Vx = np.concatenate(verts); T_ = np.concatenate(tris); uv = np.concatenate(uvs); w = np.concatenate(ws_); pr = np.concatenate(part)
fa = Vx[T_]; ar = np.linalg.norm(np.cross(fa[:, 1] - fa[:, 0], fa[:, 2] - fa[:, 0]), axis=1); T_ = T_[ar > 1e-8]
for lo_, hi_ in ((1, 3), (3, 5)):   # palato rivolto alla cavita', lingua verso fuori
    k = (pr[T_[:, 0]] >= lo_) & (pr[T_[:, 0]] < hi_); f3 = Vx[T_[k]]; n3 = np.cross(f3[:, 1] - f3[:, 0], f3[:, 2] - f3[:, 0]); m3 = f3.mean(1)
    if lo_ == 1: want = np.array([0, H[1], .35]) - m3
    else: want = m3 - np.c_[0 * m3[:, 0], np.interp(m3[:, 2], tz[:, 0], cy[:, 0]), m3[:, 2]]
    for up_ in ((0, 1) if lo_ == 1 else (0,)):
        sel = np.where(k)[0]; g_s = (Vx[T_[sel, 0], 1] > H[1]) == bool(up_) if lo_ == 1 else np.ones(len(sel), bool); d_ = (n3 * want).sum(1)[g_s]
        print('verso', lo_, up_, np.sign(d_).mean()); 
        if d_.sum() < 0: T_[sel[g_s]] = T_[sel[g_s]][:, ::-1]
fn = np.cross(Vx[T_[:, 1]] - Vx[T_[:, 0]], Vx[T_[:, 2]] - Vx[T_[:, 0]]); nn = np.zeros_like(Vx); [np.add.at(nn, T_[:, k], fn) for k in range(3)]; nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-12)
o_ = (pr < 1) ; print('verso pelle', np.sign((nn[o_] * Vx[o_]).sum(1)).mean(), 'vertici', len(Vx), 'triangoli', len(T_), 'denti verso', [(pr >= 5).sum()])
w = w * (1 - .62 * ss(np.abs(Vx[:, 0]), .50, .97))   # ai lati si apre meno: angoli tirati, non un cassetto
SC = 1.3; buf = (np.clip(Vx / SC, -1, 1) * 32767).astype('<i2').tobytes() + np.round(np.clip(uv, 0, 1) * 65535).astype('<u2').tobytes() + np.c_[np.round(nn * 127).astype('i1')].tobytes() + np.round(w * 255).astype('u1').tobytes() + np.round(pr * 32).astype('u1').tobytes()
buf += b'\0' * (-len(buf) % 4) + T_.astype('<u2').tobytes(); open(f'{out}/pacman.bin', 'wb').write(buf)
json.dump({'n': len(Vx), 'tri': int(len(T_)), 'scala': SC, 'cardine': H.tolist(), 'occhio': [.395, .287], 'atlante': [AW, AH + 512]}, open(f'{out}/pacman.json', 'w'))
