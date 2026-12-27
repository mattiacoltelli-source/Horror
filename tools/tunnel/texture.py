# Texture del primo tunnel. uso: python3 tools/tunnel/texture.py assets/models/tunnel
# muro 4,3x4,3 m: intonaco scrostato su corsi irregolari di pietra e laterizio (parte dalle foto gia' nel gioco: cellar_wall, plaster); pavimento 2,8x5,6 m: lastre rotte, fango e pozze.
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

def muro(out):
    N = 2048; Y, X = np.mgrid[:N, :N]; alt = np.minimum(Y, N - Y) / N * 4.3   # base dei muri (e colmo della volta) a v = 0
    # sotto l'intonaco: corsi irregolari larghi una spanna, tinta terra bagnata, malta scavata e scura
    t = lambda a: (lambda q: np.vstack([q if k % 2 == 0 else np.roll(q, 341, 1) for k in range(5)]))(np.tile(a, (1, 3, 1))); w3, h5 = N // 3 + 1, N // 5 + 1
    t2 = lambda a: np.asarray(Image.fromarray(np.uint8(np.clip(t(a), 0, 255))).resize((N, N), Image.LANCZOS), float)
    dx, dy = (rumore(N, N, 70, 3) - .5) * 30, (rumore(N, N, 120, 3, 1.4) - .5) * 34; b = storta(t2(foto('cellar_wall_c', w3, h5)), dx, dy); bn = storta(t2(foto('cellar_wall_n', w3, h5)), dx, dy); L = lum(b); b = b + (L - g(L, 3))[..., None] * .9
    n1, n2, n3, f = rumore(N, N, 150, 5), rumore(N, N, 34, 5), rumore(N, N, 9, 4), rumore(N, N, .9, 2); matt = S(.30, .75, g(np.clip(L / 135 - .2, 0, 1), 3))
    c = b * np.array([.80, .70, .60]) * (.60 + .40 * rumore(N, N, 20, 2, 2.4) + .34 * (n2 - .5))[..., None]; c = mix(c, c * np.array([1.10, .90, .80]), S(.50, .66, rumore(N, N, 16, 2, 2.4)) * .7); c = mix(c, lum(c)[..., None] * np.array([1.06, .99, .88]), np.full((N, N), .34)); c = mix(c, [50, 47, 39], S(.5, .78, n1) * .42); h = matt * .5
    # intonaco: grana e screpolature dalla foto (due copie sfalsate, mai la stessa macchia due volte), colore a nuvole
    p0, pn = np.tile(foto('plaster_c', 1024, 1024), (2, 2, 1)), np.tile(foto('plaster_n', 1024, 1024), (2, 2, 1)); k = S(.44, .56, rumore(N, N, 110, 3)); r2 = lambda a: np.roll(a[:, ::-1], (430, 700), (0, 1))
    alta = lambda a: lum(a) - g(lum(a), 34); d = alta(p0) * (1 - k) + alta(r2(p0)) * k; q1, q2 = incl(pn), incl(r2(pn)); pgx, pgy = q1[0] * (1 - k) - q2[0] * k, q1[1] * (1 - k) + q2[1] * k
    p = np.array([150, 143, 124.]) * (.66 + .38 * n1 + .26 * (n2 - .5) + .10 * (f - .5))[..., None] + np.clip(d, -80, 46)[..., None] * .74
    p = mix(p, np.array([172, 164, 142.]) * (.8 + .3 * n3[..., None]), S(.60, .72, rumore(N, N, 60, 6)) * .50)      # mani di calce piu' chiare
    p = mix(p, np.array([112, 100, 78.]) * (.75 + .4 * n3[..., None]), S(.56, .74, rumore(N, N, 85, 6)) * .62)      # umido giallo-bruno
    p = mix(p, np.array([60, 61, 49.]) * (.7 + .5 * n3[..., None]) + np.clip(d, -40, 30)[..., None] * .5, S(.55, .80, rumore(N, N, 46, 7) + .16 * (n3 - .5)) * .74)         # muffa
    # dove manca: isole grandi, orlo spezzato; piu' mattoni verso terra
    m = rumore(N, N, 125, 6) + .13 * (rumore(N, N, 15, 4) - .5) + .035 * (n3 - .5) - .10 * S(1.15, .0, alt); q = np.quantile(m, .40)
    pieno = S(q - .003, q + .005, m); orlo = S(q - .030, q - .002, m) * (1 - pieno); sotto = S(q - .055, q - .004, m) * (1 - pieno)
    strato = S(q + .040, q + .043, m + .05 * (n2 - .5)) * pieno                                                            # finitura rimasta sopra l'arriccio
    arr = np.array([120, 112, 95.]) * (.62 + .45 * n2 + .32 * (f - .5) + .2 * (n3 - .5))[..., None]; p = p * strato[..., None] + arr * (1 - strato[..., None])
    c *= (1 - .50 * sotto * (.4 + 1.2 * n2))[..., None]; c = c * (1 - pieno[..., None]) + p * pieno[..., None]; taglio = S(q - .003, q + .002, m) * S(q + .012, q + .004, m); c = mix(c, [168, 160, 140], taglio * S(.35, .6, n2) * .55)
    tagl2 = S(q + .040, q + .042, m + .05 * (n2 - .5)) * S(q + .052, q + .045, m + .05 * (n2 - .5)); c = mix(c, [176, 170, 152], tagl2 * .35)
    h = h * (1 - pieno) + (1.25 + .55 * strato + .16 * n3 + .05 * f) * pieno; ex, ey = pend(g(h, .8), 1.5); bx, by = incl(bn)
    gx = ex + bx * 1.15 * (1 - pieno) + pgx * .55 * strato; gy = ey + by * 1.15 * (1 - pieno) + pgy * .55 * strato
    c *= (1 - .18 * S(.55, .85, rumore(N, N, 240, 3)))[..., None]
    print('muro', c.mean((0, 1)).round(), 'intonaco', pieno.mean().round(2)); salva(c, out + 'muro.webp', 80); salva(c, out + 'muro_low.webp', 78, (1024, 1024)); normale(gx, gy, out + 'muro_n.webp', 78, (1024, 1024))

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
    with E(2) as e: [x.result() for x in [e.submit(muro, o), e.submit(lastre, o)]]
