# IL MARE DELLE ANIME: dalle tavole ai modelli.  uso: python3 tools/anime/tavole3d.py cartella_tavole cartella_uscita   (~50 s)
# Ogni figura diventa un volume chiuso: contorno vero, gonfiaggio (equazione di Poisson), rilievo fine dalle ombre della foto, retro piu' semplice.
# Uscita: mare.bin (posizioni, uv, normali, indici), mare.json (pezzi), mare.webp (atlante 2048), mare_low.webp (1024).
import sys, json, os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import splu
from scipy.spatial import Delaunay
from skimage import measure
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ritaglia import maschere

PAD, W = 8, 2048
def ss(v, a, b): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def gonfia(m):
    """membrana gonfiata dentro la maschera (0 al bordo, 1 al massimo), risolta su griglia ridotta"""
    k = max(1, int(np.ceil(max(m.shape) / 200))); s = nd.zoom(m.astype(float), 1 / k, order=1) > .5; s = np.pad(s, 1); idx = -np.ones(s.shape, int); idx[s] = np.arange(s.sum()); y, x = np.nonzero(s); n = len(y); r, c, v = [np.arange(n)], [np.arange(n)], [np.full(n, 4.)]
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)): j = idx[y + dy, x + dx]; ok = j >= 0; r.append(np.arange(n)[ok]); c.append(j[ok]); v.append(np.full(ok.sum(), -1.))
    u = np.zeros(s.shape); u[s] = np.sqrt(np.maximum(0, splu(coo_matrix((np.concatenate(v), (np.concatenate(r), np.concatenate(c))), (n, n)).tocsc()).solve(np.ones(n)))) * k
    z = nd.zoom(u[1:-1, 1:-1], np.array(m.shape) / np.array(s.shape[:]) * (np.array(s.shape) / (np.array(s.shape) - 2)), order=1); o = np.zeros(m.shape); h, w = min(z.shape[0], m.shape[0]), min(z.shape[1], m.shape[1]); o[:h, :w] = z[:h, :w]; return o

def pezzo(arg):
    nome, tipo, img, m, passo = arg; h, w = m.shape; l = img.mean(-1); lab, nc = nd.label(m)
    m = np.isin(lab, [i + 1 for i in range(nc) if (lab == i + 1).sum() > 160])
    if tipo != 'anima': m = nd.binary_erosion(m, iterations=1)
    M = np.pad(m, 3); g = gonfia(M); D = nd.distance_transform_edt(M)
    if tipo == 'monolite': z = 1.05 * D.max() * (1 - (1 - np.clip(D / (D.max() * .55), 0, 1)) ** 2.2) * .8 + g * .25       # facce quasi piane, spigoli netti
    elif tipo == 'roccia': z = 1.15 * D.max() * (1 - (1 - np.clip(D / (D.max() * .8), 0, 1)) ** 2) * .6 + g * .5
    elif tipo == 'statua': z = g * 1.25
    else: z = g * .95
    L = np.pad(l, 3, mode='edge'); L = np.where(M, L, nd.gaussian_filter(L * M, 6) / np.maximum(1e-3, nd.gaussian_filter(M.astype(float), 6)))
    ril = np.clip(nd.gaussian_filter(L, 1.2) - nd.gaussian_filter(L, 9), -.12, .12) * {'monolite': 62, 'roccia': 55, 'statua': 48, 'anima': 14}[tipo] * ss(D, 1, 9); z = nd.gaussian_filter(z, 1.5) + ril
    z[~M] = 0
    # punti: contorno ricampionato + interno piu' fitto dove il rilievo cambia
    P = []; B = []
    for c in measure.find_contours(nd.gaussian_filter(M.astype(float), .8), .5):
        L_ = np.r_[0, np.cumsum(np.hypot(*np.diff(c, axis=0).T))]
        if L_[-1] < 24: continue
        k = max(6, int(L_[-1] / (passo * .75))); t = np.linspace(0, L_[-1], k, endpoint=False); P.append(np.c_[np.interp(t, L_, c[:, 0]), np.interp(t, L_, c[:, 1])]); B += [1] * k
    nb = len(B); rng = np.random.default_rng(5); curv = nd.gaussian_filter(np.abs(nd.gaussian_laplace(z, 2.5)), 3); curv = curv / (np.percentile(curv[M], 90) + 1e-6); r = passo * np.clip(1.25 - .6 * curv, .55, 1.25)
    cand = np.argwhere(D > passo * .45).astype(float); cand = cand[rng.permutation(len(cand))]; tocc = D < passo * .45; pts = []
    for y, x in cand[:26000]:
        iy, ix = int(y), int(x)
        if tocc[iy, ix]: continue
        q = r[iy, ix]; k = int(np.ceil(q)); y0, x0 = max(0, iy - k), max(0, ix - k); sub = tocc[y0:iy + k + 1, x0:ix + k + 1]; yy, xx = np.ogrid[y0 - iy:y0 - iy + sub.shape[0], x0 - ix:x0 - ix + sub.shape[1]]; sub |= yy * yy + xx * xx < q * q; pts.append((y, x))
    P = np.concatenate(P + [np.array(pts).reshape(-1, 2)]); n = len(P); T = Delaunay(P).simplices
    bar = P[T].mean(1); mid = [(P[T[:, i]] + P[T[:, (i + 1) % 3]]) / 2 for i in range(3)]; Dout = nd.distance_transform_edt(~M); dent = lambda q, t=3.2: nd.map_coordinates(Dout, q.T, order=1) < t
    T = T[dent(bar, 1.2) & dent(mid[0]) & dent(mid[1]) & dent(mid[2])]
    Z = nd.map_coordinates(z, P.T, order=1); Z[:nb] = 0; a, b, c = (P[T[:, i]] for i in range(3)); s = (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]) - (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]); T[s > 0] = T[s > 0][:, [0, 2, 1]]      # antiorario visto da davanti (y verso l'alto)
    # retro: stessi bordi, un terzo dei punti interni
    back = None
    if tipo != 'anima':
        ib = np.r_[np.arange(nb), nb + np.arange(0, n - nb, 3)]; Pb = P[ib]; Tb = Delaunay(Pb).simplices; bar = Pb[Tb].mean(1); mid = [(Pb[Tb[:, i]] + Pb[Tb[:, (i + 1) % 3]]) / 2 for i in range(3)]; Tb = Tb[dent(bar, 1.2) & dent(mid[0]) & dent(mid[1]) & dent(mid[2])]
        a, b, c = (Pb[Tb[:, i]] for i in range(3)); s = (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]) - (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]); Tb[s < 0] = Tb[s < 0][:, [0, 2, 1]]
        nuovi = np.r_[np.arange(nb), n + np.arange(len(ib) - nb)]; back = nuovi[Tb]; P = np.r_[P, Pb[nb:]]; Z = np.r_[Z, -.8 * nd.gaussian_filter(z, 4)[tuple(np.clip(Pb[nb:].astype(int), 0, np.array(z.shape) - 1).T)]]
    scala = h if tipo in ('statua', 'monolite', 'anima') else w; yy, xx = np.nonzero(M); base = yy.max() if scala == h else yy.mean(); cx = xx[yy > yy.max() - h * .12].mean() if tipo in ('statua', 'monolite') else xx.mean()
    V = np.c_[(P[:, 1] - cx) / scala, (base - P[:, 0]) / scala, Z / scala]; F = T if back is None else np.r_[T, back]
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros_like(V)
    for i in range(3): np.add.at(N, F[:, i], fn)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    return dict(nome=nome, tipo=tipo, V=V, N=N, px=P - 3, front=T, back=back, m=m, img=img)

if __name__ == '__main__':
    src, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True); J = []
    for tav, tipo, kw, passo in [('statue', 'statua', {}, 13), ('monoliti', 'monolite', {}, 17), ('rovine', 'roccia', dict(minimo=700), 16), ('anime', 'anima', dict(soglia=.05, ombra=False, minimo=3000, chiudi=2), 17)]:
        a, bg, L = maschere(f'{src}/{tav}.jpg', **kw)
        # i frammenti staccati della roccia esplosa tornano col pezzo grande accanto; ordine da sinistra a destra, per righe
        if tav == 'rovine':
            cen = [(330 * c + 180, 240 * r + 150) for r in range(3) for c in range(4)]; box = [[] for _ in cen]
            for sl, q in L: x, y = (sl[1].start + sl[1].stop) / 2, (sl[0].start + sl[0].stop) / 2; box[int(np.argmin([(x - u) ** 2 + (y - v) ** 2 * 1.5 for u, v in cen]))].append((sl, q))
            L = []
            for b in box: y0, y1, x0, x1 = min(s[0].start for s, _ in b), max(s[0].stop for s, _ in b), min(s[1].start for s, _ in b), max(s[1].stop for s, _ in b); q = np.zeros((y1 - y0, x1 - x0), bool); [q.__setitem__((slice(s[0].start - y0, s[0].stop - y0), slice(s[1].start - x0, s[1].stop - x0)), q[s[0].start - y0:s[0].stop - y0, s[1].start - x0:s[1].stop - x0] | m) for s, m in b]; L.append(((slice(y0, y1), slice(x0, x1)), q))
        else: L.sort(key=lambda t: t[0][1].start)
        for i, (sl, q) in enumerate(L): J.append((f'{tipo}{i}', tipo, (np.maximum(0, a - bg * .92) if tipo == 'anima' else a)[sl].astype(np.float32), q, passo))
    with ProcessPoolExecutor(3) as ex: K = list(ex.map(pezzo, J))
    # atlante: strisce per altezza
    K_ = sorted(K, key=lambda p: -p['m'].shape[0]); cielo = np.zeros(W // 4, int)
    for p in K_:      # ogni pezzo dove finisce piu' in alto
        h, w = p['m'].shape; k = int(np.ceil((w + 2 * PAD) / 4)); alt = [cielo[i:i + k].max() for i in range(len(cielo) - k + 1)]; i = int(np.argmin(alt)); p['o'] = (i * 4 + PAD, alt[i] + PAD); cielo[i:i + k] = alt[i] + h + 2 * PAD
    y, rowh = cielo.max(), 0
    H = y + rowh; print('atlante', W, H); ALT = 1536; assert H <= ALT, H; A = np.zeros((ALT, W, 3), np.float32)
    for p in K:
        ox, oy = p['o']; h, w = p['m'].shape; m = np.pad(p['m'], PAD); im = np.pad(p['img'], ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge')
        if p['tipo'] == 'anima': t = im * ss(nd.gaussian_filter(m.astype(float), 2.5), .15, .85)[..., None] * 1.15
        else:
            r, g, b = im[..., 0], im[..., 1], im[..., 2]; l = im.mean(-1); e = np.clip((b - r) * 9 - .30, 0, 1) * ss(l, .30, .52); e = np.maximum(e, nd.gaussian_filter(e, 2.2) * .9)
            i = nd.distance_transform_edt(~nd.binary_erosion(m, iterations=2), return_distances=False, return_indices=True); im = im[tuple(i)]; e = e[tuple(i)]; l = im.mean(-1, keepdims=True); grey = l * np.array([1.03, 1.0, .965]) + (im - l) * .55; grey[..., 2] = np.minimum(grey[..., 2], grey[..., 0]); t = grey * (1 - e[..., None]) + e[..., None] * np.array([.22, .42, 1.])   # le crepe di luce sono l'unica cosa blu: lo shader le riconosce cosi'
        A[oy - PAD:oy + h + PAD, ox - PAD:ox + w + PAD] = t
    im = Image.fromarray((np.clip(A, 0, 1) * 255).astype('uint8')); im.save(f'{out}/mare.webp', quality=80, method=6); im.resize((1024, ALT // 2), Image.LANCZOS).save(f'{out}/mare_low.webp', quality=78, method=6)
    pos, uv, nor, idx, info, n0 = [], [], [], [], [], 0
    for p in K:
        ox, oy = p['o']; s = float(np.abs(p['V']).max()); pos.append((p['V'] / s * 32767).round().astype('<i2')); uv.append((np.c_[(p['px'][:, 1] + ox) / W, (p['px'][:, 0] + oy) / ALT].clip(0, 1) * 65535).round().astype('<u2')); nor.append((p['N'] * 127).round().astype('i1')); f = p['front']; b = p['back'] if p['back'] is not None else np.zeros((0, 3), int); i0 = sum(map(len, idx)); idx += [f.astype('<u2').ravel(), b.astype('<u2').ravel()]; info.append(dict(nome=p['nome'], s=round(s, 5), v=[n0, len(p['V'])], fronte=[i0, f.size], retro=[i0 + f.size, b.size], alto=round(float(p['V'][:, 1].max()), 3), largo=round(float(np.ptp(p['V'][:, 0])), 3))); n0 += len(p['V'])
        print(p['nome'], len(p['V']), 'fronte', len(f), 'retro', len(b))
    pos = np.concatenate(pos); nor = np.concatenate(nor); nor = np.c_[nor, np.zeros(len(nor), 'i1')]; buf = pos.tobytes(); buf += b'\0' * (-len(buf) % 4) + np.concatenate(uv).tobytes() + nor.tobytes() + np.concatenate(idx).tobytes(); open(f'{out}/mare.bin', 'wb').write(buf)
    json.dump(dict(vertici=n0, indici=int(sum(map(len, idx))), pezzi=info), open(f'{out}/mare.json', 'w'), separators=(',', ':'))
