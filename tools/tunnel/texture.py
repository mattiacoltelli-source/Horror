# Texture del primo tunnel. uso: python3 tools/tunnel/texture.py assets/models/tunnel [muro rottura lastre]
# muro 4,3x4,3 m: intonaco grigio quasi uniforme con crepe e poca muffa, rotture con la pietra dietro (foto dell'autore in tools/tunnel/src); pavimento 2,8x5,6 m: lastre rotte, fango e pozze.
# Il pavimento e' largo quanto il tunnel: fango e ghiaia stanno sempre lungo i muri, le pozze dove il passo ha scavato.
import sys, os, numpy as np
from PIL import Image
from scipy import ndimage as nd
R = np.random.default_rng(41); TEX = os.path.join(os.path.dirname(__file__), '../../assets/tex/')
g = lambda a, s: nd.gaussian_filter(a, s, mode='wrap')
def rumore(h, w, s, ott=4, sx=1.0):   # nuvole ripetibili, 0..1 (le macchie larghe si calcolano piccole e si ingrandiscono)
    k = max(1, int(min(s, s * sx) / 6)) if ott <= 6 else 1; k = max(j for j in (1, 2, 4, 8, 16) if j <= k); o = np.zeros((h // k, w // k)); p = 1.0
    for j in range(ott):
        a = max(.6, s / k / 2**j); n = nd.gaussian_filter(R.standard_normal(o.shape), (a, max(.6, a * sx)), mode='wrap'); o += p * n / n.std(); p *= .55
    if k > 1: q = k * 2; o = nd.zoom(np.pad(o, 2, mode='wrap'), k, order=1, grid_mode=True, mode='nearest')[q:q + h, q:q + w]; o = g(o, k * .4)
    o = (o - o.mean()) / o.std(); return np.clip(.5 + o * .22, 0, 1)
S = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a + 1e-9), 0, 1))
mix = lambda a, b, k: a * (1 - k[..., None]) + np.asarray(b, float) * k[..., None]
def foto(n, w, h): return np.asarray(Image.open(TEX + n + '.jpg').convert('RGB').resize((w, h), Image.LANCZOS), float)
def salva(c, f, q=82, lato=None):
    i = Image.fromarray(np.uint8(np.clip(c, 0, 255))); i = i.resize(lato, Image.LANCZOS) if lato else i; i.save(f, quality=q, method=6)
def pend(H, forza): return -(np.roll(H, -1, 1) - np.roll(H, 1, 1)) * forza, (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * forza
def incl(n): z = np.maximum(n[..., 2] / 127.5 - 1, .2); return (n[..., 0] / 127.5 - 1) / z, (n[..., 1] / 127.5 - 1) / z
def normale(gx, gy, f, q, lato): n = np.dstack([gx, gy, np.ones_like(gx)]); n /= np.linalg.norm(n, axis=2, keepdims=True); salva(n * 127.5 + 127.5, f, q, lato)
def storta(a, dx, dy):   # sposta i pixel, ripetibile
    h, w = a.shape[:2]; Y, X = np.mgrid[:h, :w]; c = [(Y + dy) % h, (X + dx) % w]
    return np.dstack([nd.map_coordinates(a[..., i], c, order=1, mode='grid-wrap') for i in range(a.shape[2])]) if a.ndim == 3 else nd.map_coordinates(a, c, order=1, mode='grid-wrap')
lum = lambda c: c @ np.array([.3, .59, .11])

SRC = os.path.join(os.path.dirname(__file__), 'src/')
src = lambda n: np.asarray(Image.open(SRC + n + '.jpg').convert('RGB'), float)
TINTA = np.array([1.0, .985, .945])
def tono(c, gamma, chiaro=104.):   # grigio sporco quasi uniforme: resta un filo del colore della foto
    L = lum(c); return (chiaro * (np.maximum(L, 1) / 158) ** gamma)[..., None] * TINTA + (c - L[..., None]) * .55

def muro(out):
    # intonaco grigio quasi in tinta unita (foto in src/, 1024 px = 2,15 m): quattro copie girate e fuse a macchie larghe, cosi' le crepe non si ripetono in fila
    N = 2048; Y, X = np.mgrid[:N, :N]; alt = np.minimum(Y, N - Y) / N * 4.3   # base dei muri (e colmo della volta) a v = 0
    c0, h0 = src('muro'), lum(src('rilievo')); yy, xx = np.mgrid[:1024, :1024]; pz = S(30, 17, np.hypot(xx - 66, yy - 139)); c0 = mix(c0, np.roll(c0, -75, 1), pz); h0 = h0 * (1 - pz) + np.roll(h0, -75, 1) * pz   # via il forellino: ripetuto si notava
    crepa = np.clip(g(h0, 9) - h0 - 13, 0, 70) / 70; fine = lum(c0) - g(lum(c0), 7)
    st = np.dstack([c0, crepa * 255, fine]); giri = [st, np.roll(st[:, ::-1], (387, 611), (0, 1)), np.roll(st[::-1], (702, 233), (0, 1))]; q = [np.tile(a, (2, 2, 1)) for a in giri]
    k1, k2 = S(.485, .515, rumore(N, N, 170, 3)), S(.56, .59, rumore(N, N, 150, 3)); m = q[0] * (1 - k1[..., None]) + q[1] * k1[..., None]; m = m * (1 - k2[..., None]) + q[2] * k2[..., None]
    c, cr, fi = tono(m[..., :3], 1.45), m[..., 3] / 255, m[..., 4]; n2, n3 = rumore(N, N, 34, 5), rumore(N, N, 7, 4)
    c *= (1 - .62 * S(.05, .55, cr))[..., None] * (.95 + .10 * rumore(N, N, 260, 3))[..., None]
    umido = S(1.05, .0, alt + .5 * (rumore(N, N, 120, 4) - .5)); c *= (1 - .26 * umido)[..., None]                      # umido che sale: solo piu' scuro
    col = S(.42, .95, rumore(N, N, 190, 3, .16)); c *= (1 - .13 * col)[..., None]                                          # colature lunghe e sfumate, appena accennate
    mf = S(.50, .74, n3 * .5 + n2 * .5) * S(.10, .9, umido * .8 + .45 * S(.62, .78, rumore(N, N, 90, 5))); c = mix(c, np.array([56, 59, 51.]) * (.8 + .4 * n3[..., None]), mf * .30)   # muffa sottile, quasi solo in basso
    H = -2.6 * cr ** .7 + fi * .021 + 5.0 * rumore(N, N, 95, 2) + .7 * rumore(N, N, 30, 2); gx, gy = pend(g(H, .7), 1.5)   # crepe incise, mano di cazzuola irregolare
    print('muro', c.mean((0, 1)).round(), 'scarto', lum(c).std().round(1)); salva(c, out + 'muro.webp', 82); salva(c, out + 'muro_low.webp', 80, (1024, 1024)); normale(gx, gy, out + 'muro_n.webp', 80, (1024, 1024))

def rottura(out):
    # dove l'intonaco e' caduto: colore e rilievo dalla foto, contorno e profondita' vera (cm) per la geometria in js/world/tunnel-break-data.js
    r, m = src('rotto'), src('muro'); k = nd.binary_fill_holes(nd.binary_closing(nd.gaussian_filter(np.abs(r - m).mean(2), 2.5) > 16, iterations=8)); k = nd.binary_opening(k, iterations=6); l, n = nd.label(k); k = l == 1 + np.argmax(nd.sum(k, l, range(1, n + 1)))
    d = nd.distance_transform_edt(k); L = nd.gaussian_filter(lum(r), 3.5); pietra = S(122, 104, L) * S(3, 16, d)
    cm = (1 - pietra) * ((1.3 * S(0, 5, d) + 2.0 * S(5, 52, d)) * (1 - S(45, 85, d)) + 5.6 * S(45, 85, d)) + pietra * (4.2 + .012 * (104 - L)); cm = nd.gaussian_filter(np.clip(cm, 0, 7), 3.5) * S(0, 4, d)
    cx, cy, A = 500, 505, 64; raggi = []
    for i in range(A):   # contorno a stella attorno al centro, y verso l'alto
        a = i / A * 2 * np.pi; t = np.arange(20, 420, .5); p = k[np.int32(cy - np.sin(a) * t), np.int32(cx + np.cos(a) * t)]; raggi.append(round(float(t[np.nonzero(p)[0].max()]) - 2, 1))
    x0, y0, lato = 148, 172, 700; q = cm[y0:y0 + lato, x0:x0 + lato]; g64 = np.asarray(Image.fromarray(q.astype(np.float32)).resize((64, 64), Image.BOX)); import base64
    open(os.path.join(os.path.dirname(__file__), '../../js/world/tunnel-break-data.js'), 'w').write("// generato da tools/tunnel/texture.py: contorno (px) e profondita' (0..7 cm, 64x64) dell'intonaco caduto, dalla foto src/rotto.jpg\nexport const BREAK = { center: [%d, %d], box: [%d, %d, %d], radii: %s, depth: '%s' };\n" % (cx, cy, x0, y0, lato, raggi, base64.b64encode(np.uint8(g64 / 7 * 255).tobytes()).decode()))
    c = tono(r, 1.45) * (1 - k[..., None]) + tono(r, 1.15, 100.) * k[..., None]; f = lum(r); H = (f - nd.gaussian_filter(f, 2.2)) * .016 + (nd.gaussian_filter(f, 2) - nd.gaussian_filter(f, 14)) * .026; gx, gy = pend(H, 1.6); b = np.s_[y0:y0 + lato, x0:x0 + lato]
    print('rottura', c[k].mean(0).round()); salva(c[b], out + 'rottura.webp', 82); normale(gx[b], gy[b], out + 'rottura_n.webp', 80, (512, 512))

def lastre(out):
    W, H = 1024, 2048; m1 = W / 2.8; Y, X = np.mgrid[:H, :W].astype(float); wx, wy = X + (rumore(H, W, 40, 4) - .5) * 26, (Y + (rumore(H, W, 46, 4) - .5) * 30) % H
    dist, ident = np.full((H, W), 1e9), np.zeros((H, W), int); y, r, n = 0.0, 0, 1; righe = R.uniform(.40, .78, 9); righe *= H / m1 / righe.sum()
    for a in righe:   # corsi di lastre di larghezza diversa, qualcuna spezzata in diagonale
        y1 = y + a * m1; x = -R.uniform(0, .5) * m1
        while x < W + 60:
            x1 = x + R.uniform(.42, .98) * m1; j = np.minimum(np.minimum(wx - x, x1 - wx), np.minimum(wy - y, y1 - wy)); dentro = j >= 0
            if R.random() < .62:
                th = R.uniform(0, 3.14); l = (wx - (x + x1) / 2 - R.uniform(-20, 20)) * np.cos(th) + (wy - (y + y1) / 2) * np.sin(th) + (rumore(H, W, 18, 4) - .5) * 26; ident[dentro & (l > 0)] = n; n += 1; j = np.minimum(j, np.abs(l) * R.uniform(1.2, 2.6)); ident[dentro & (l <= 0)] = n
            else: ident[dentro] = n
            dist[dentro] = j[dentro]; n += 1; x = x1
        y = y1
    n1, n2, n3, f = rumore(H, W, 90, 5), rumore(H, W, 24, 5), rumore(H, W, 7, 4), rumore(H, W, .8, 2); tono, quota = R.uniform(.70, 1.18, n + 2)[ident], R.uniform(0, 1, n + 2)[ident]
    st = lum(foto('plaster_c', 1024, 1024)); st = np.clip(st - g(st, 30), -80, 40); O = R.integers(0, 1024, (2, n + 2)); det = st[(Y.astype(int) + O[0][ident]) % 1024, (X.astype(int) + O[1][ident]) % 1024]; fb = np.tile(foto('floorB_c', 1024, 1024), (2, 1, 1)); fa = np.tile(foto('floorA_c', 1024, 1024), (2, 1, 1))
    orlo = S(.5, 5, dist + (n3 - .5) * 8 + (n2 - .5) * 5); c = np.array([128, 124, 113.]) * (tono * (.66 + .40 * n1 + .28 * (n2 - .5) + .16 * (f - .5)))[..., None] + det[..., None] * .72
    c = mix(c, [150, 145, 130], S(.58, .72, n2) * .30); c = mix(c, [74, 74, 60], S(.52, .72, rumore(H, W, 50, 5)) * .45)
    # fango: riempie i giunti, copre le lastre basse, si ammucchia lungo i muri con la ghiaia
    lato = np.minimum(X, W - X) / m1; q = .50 * n1 + .32 * n2 + .18 * n3 - .16 * quota + .34 * S(.42, .0, lato) + .10 * (1 - orlo); fango = S(.452, .505, q); lum_b, lum_a = lum(fb), lum(fa); fg = np.array([80, 71, 57.]) * (.30 + .70 * lum_b[..., None] / 165) * (.70 + .5 * n2)[..., None]
    gh = S(.62, .80, q + .10 * (n2 - .5)); fg = fg * (1 - gh[..., None]) + np.array([.60, .575, .52]) * fa * (.40 + .60 * S(90, 170, lum_a))[..., None] * gh[..., None]
    c = mix(np.array([44, 39, 32.]) * (.5 + n3[..., None]), c, orlo); c = c * (1 - fango[..., None]) + fg * fango[..., None]; h = (orlo * (.9 + .5 * quota) + n3 * .22 + f * .06 + det * .006) * (1 - fango) + fango * (.75 + .35 * n2 + (lum_b / 255 - .6) * .5 + gh * (lum_a / 255 - .5) * 2.0)
    # pozze: liscio e scuro; quanto e' bagnato sta nel blu della mappa del rilievo, lo legge il materiale
    v = g(h, 26) * .22 + rumore(H, W, 120, 4) + .05 * (n2 - .5); t = np.quantile(v, .20); poz = S(t + .012, t - .012, v + .03 * (h - .9)); umido = S(t + .10, t, v + .03 * (h - .9)); c *= (1 - .34 * umido - .20 * poz)[..., None]
    ex, ey = pend(g(h, .7), 1.35); gx, gy = ex * (1 - .96 * poz), ey * (1 - .96 * poz); z = 1 / np.sqrt(1 + gx**2 + gy**2)
    print('lastre', c.mean((0, 1)).round(), 'fango', fango.mean().round(2), 'pozze', poz.mean().round(2)); salva(c, out + 'lastre.webp', 80); salva(np.dstack([gx * z * 127.5 + 127.5, gy * z * 127.5 + 127.5, np.clip(umido * .35 + poz * .65, 0, 1) * 255]), out + 'lastre_n.webp', 80)

if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor as E
    o = sys.argv[1].rstrip('/') + '/'
    fare = [k for k in (muro, rottura, lastre) if len(sys.argv) < 3 or k.__name__ in sys.argv[2:]]   # dopo la cartella: solo i pezzi da rifare
    with E(3) as e: [x.result() for x in [e.submit(k, o) for k in fare]]
