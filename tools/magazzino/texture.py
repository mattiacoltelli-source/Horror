# Texture del magazzino, disegnate da zero guardando le tavole (forme, colori, sporco). uso: python3 tools/magazzino/texture.py tavola_cripta.jpg cartella_uscita
# muro 12x6,5 m (mattoni sotto intonaco scrostato, fascia verde), cemento 4x4 m e una tavola 2048 per gli arredi (celle in CELLE, lette anche dal gioco)
import sys, json, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage as nd
R = np.random.default_rng(17)
g = lambda a, s: nd.gaussian_filter(a, s, mode='wrap')
def rumore(h, w, s, ott=4, sx=1.0):   # nuvole ripetibili in entrambe le direzioni, 0..1
    o = np.zeros((h, w)); p = 1.0
    for k in range(ott):
        n = g(R.standard_normal((h, w)), (max(.6, s / 2**k), max(.6, s * sx / 2**k))); o += p * n / n.std(); p *= .55
    o = (o - o.mean()) / o.std(); return np.clip(.5 + o * .22, 0, 1)
S = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a + 1e-9), 0, 1))
mix = lambda a, b, k: a * (1 - k[..., None]) + np.asarray(b, float) * k[..., None]
def salva(c, f, q=82): Image.fromarray(np.uint8(np.clip(c, 0, 255))).save(f, quality=q, method=6)
def normale(H, f, forza, q=80, meta=2):
    H = nd.zoom(H, 1 / meta, order=1) if meta > 1 else H; gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * forza; gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * forza
    n = np.dstack([-gx, gy, np.ones_like(H)]); n /= np.linalg.norm(n, axis=2, keepdims=True); salva(n * 127.5 + 127.5, f, q)

def muro(out):
    W, H = 2048, 1024; mx, my = W / 12, H / 6.5; Y, X = np.mgrid[:H, :W]; alt = (H - Y) / my
    f = np.floor(Y / (H / 92)); bx = (X + (f % 2) * (W / 48 / 2)) / (W / 48); i = np.floor(bx) % 48; u, v = bx % 1, (Y / (H / 92)) % 1
    wob = rumore(H, W, 5) - .5; bordo = np.minimum(np.minimum(u, 1 - u) * 3.6, np.minimum(v, 1 - v)) + wob * .16; matt = S(.07, .20, bordo)
    tono = R.random((92, 48))[f.astype(int) % 92, i.astype(int)]; gr = rumore(H, W, 2.2)
    c = mix(np.full((H, W, 3), [118, 112, 103.]) * (.72 + .5 * gr[..., None]), [0, 0, 0], np.zeros((H, W))); b = np.array([108, 80, 68.]) * (.62 + .5 * tono[..., None]) + np.array([16, 18, 20]) * (R.random((92, 48))[f.astype(int) % 92, (i.astype(int) + 7) % 48] > .7)[..., None]
    c = c * (1 - matt[..., None]) + b * (.68 + .62 * gr[..., None]) * matt[..., None]; h = matt * .45 + gr * .12
    # intonaco: grandi isole mancanti, orlo spezzato che stacca
    m = rumore(H, W, 95, 6) + .10 * (rumore(H, W, 9, 4) - .5) - .035 * S(2.2, .1, alt); pieno = S(.415, .428, m); orlo = S(.385, .418, m) * (1 - pieno); lab = S(.415, .45, m)
    n1, n2, fine = rumore(H, W, 60, 5), rumore(H, W, 14, 4), rumore(H, W, 1.4, 2); p = np.full((H, W, 3), [146, 143, 130.]) * (.60 + .42 * n1 + .20 * n2 + .16 * (fine - .5))[..., None]
    p = mix(p, [104, 98, 84], S(.56, .72, rumore(H, W, 34, 5)) * .55)
    verde = S(1.62, 1.60, alt + .012 * (n2 - .5)) * S(.36, .42, rumore(H, W, 30, 6) + .06 * (n2 - .5)); p = mix(p, np.array([84, 101, 88]), verde * .74) * (.86 + .28 * fine[..., None])
    p = mix(p, [58, 66, 58], (S(1.66, 1.63, alt) * S(1.55, 1.58, alt)) * .55 * verde)
    crepa = np.abs(rumore(H, W, 46, 5) - .5); p = mix(p, [52, 48, 43], S(.0045, .0008, crepa) * S(.45, .6, rumore(H, W, 80, 2)) * .85)
    c = c * (1 - pieno[..., None]) + p * pieno[..., None]; c = mix(c, [172, 168, 152], orlo * S(.2, .6, n2) * .55); c *= (1 - .38 * (S(.36, .413, m) * (1 - pieno)))[..., None]; h = h * (1 - pieno) + (.95 + .10 * n2 + .05 * fine) * pieno
    # colature dall'alto, umidita' in basso, sporco
    col = g(R.standard_normal((1, W)), (0, 5))[0]; col = col / col.std(); lung = nd.gaussian_filter1d(R.random(W), 14, mode='wrap'); lung = (lung - lung.min()) / np.ptp(lung); sc = S(.55, 2.0, col)[None] * S(0, 1, 1 - (6.5 - alt) / (1.2 + 4.6 * lung[None])) * (.55 + .7 * rumore(H, W, 30, 3, .12))
    ru = S(.62, .8, np.tile(nd.gaussian_filter1d(R.random(W), 60, mode='wrap')[None] * 1.0, (H, 1)) * 1.0 + .28 * (n1 - .5) + .14); c = mix(c, [92, 62, 36], np.clip(sc * ru * 1.1, 0, .8)); c = mix(c, [44, 42, 37], np.clip(sc * (1 - ru) * .62, 0, .75))
    c *= (1 - .52 * S(.75, 0, alt + .5 * (n1 - .5)) - .24 * S(5.2, 6.5, alt))[..., None]
    salva(c, out + 'muro.webp', 80); normale(h, out + 'muro_n.webp', 3.4)

def cemento(out):
    N = 1024; n1, n2, n3, f = rumore(N, N, 90, 5), rumore(N, N, 22, 5), rumore(N, N, 6, 3), rumore(N, N, .8, 2)
    c = np.full((N, N, 3), [112, 109, 101.]) * (.50 + .55 * n1 + .28 * n2 + .22 * (f - .5))[..., None]; c = mix(c, [52, 47, 40], S(.56, .74, rumore(N, N, 55, 5)) * .62); c = mix(c, [142, 136, 122], S(.66, .8, rumore(N, N, 26, 4)) * .35)
    cr = np.abs(rumore(N, N, 120, 6) - .5); k = S(.0052, .0010, cr); c = mix(c, [26, 24, 21], k * .9); Y, X = np.mgrid[:N, :N]
    for q in (X, Y): d = np.abs(q - N // 2); k = np.maximum(k, S(3.2, 1.2, d)); c = mix(c, [34, 31, 28], S(3.4, 1.4, d) * .8)   # giunti di getto ogni 4 m
    for _ in range(420):   # graniglia e scheggioline
        x, y, r = R.integers(0, N), R.integers(0, N), R.integers(1, 3); c[y:y + r, x:x + r] *= R.choice([.45, 1.5])
    salva(c, out + 'cemento.webp', 78); normale(n2 * .35 + n3 * .22 + f * .12 - k * .9, out + 'cemento_n.webp', 3.0)

A = 2048; CELLE = {}; T = np.zeros((A, A, 3)); HH = np.zeros((A, A))
def cella(nome, x, y, w, h, c, hh=None): T[y:y + h, x:x + w] = c[:h, :w]; HH[y:y + h, x:x + w] = 0 if hh is None else hh[:h, :w]; CELLE[nome] = [x, y, w, h]
def venature(h, w, col, scura=.5):   # legno, vena orizzontale
    a, b = rumore(h, w, 2.0, 3, 26), rumore(h, w, 9, 4, 9); return np.asarray(col, float) * (.44 + .62 * a + .34 * (b - .3) * scura * 2)[..., None], a * .5 + b * .2
def assi(h, w, n, col, verticale=False, vuoto=5):
    if verticale: c, k = assi(w, h, n, col); return c.transpose(1, 0, 2)[:, ::-1], k.T[:, ::-1]
    c, k = np.zeros((h, w, 3)), np.zeros((h, w)); p = h / n
    for i in range(n):
        y0, y1 = int(i * p), int((i + 1) * p); q, z = venature(y1 - y0 + 2, w, np.array(col) * R.uniform(.72, 1.16)); q, z = q[:y1 - y0], z[:y1 - y0]; e = np.minimum(np.arange(y1 - y0), np.arange(y1 - y0)[::-1])[:, None] + rumore(y1 - y0, w, 6, 2, 3) * 3 - 1.5
        c[y0:y1] = q * (.10 + .90 * S(vuoto * .4, vuoto * 1.3, e))[..., None]; k[y0:y1] = z * .4 + .6 * S(vuoto * .3, vuoto * 1.4, e)
    return c, k
def sporco(c, k=.5): h, w = c.shape[:2]; n = rumore(h, w, min(h, w) / 7, 5); e = np.minimum(np.minimum(np.arange(w)[None], np.arange(w)[::-1][None]), np.minimum(np.arange(h)[:, None], np.arange(h)[::-1][:, None])) / min(h, w); return c * (1 - k * S(.48, .75, n) - .42 * S(.12, 0, e))[..., None]
def cassa(h, w, n, col, croce=False):
    c, k = assi(h, w, n, col); t = int(h * .13); hc = np.array(col) * 1.08
    def lista(img, kk, y0, y1, x0, x1, vert=False):
        a, b = venature((x1 - x0) if vert else (y1 - y0), (y1 - y0) if vert else (x1 - x0), hc * R.uniform(.85, 1.1)); a, b = (a.transpose(1, 0, 2), b.T) if vert else (a, b); img[max(0, y0 - 4):y1 + 7, max(0, x0 - 3):x1 + 5] *= .42; img[y0:y1, x0:x1] = a; kk[y0:y1, x0:x1] = b * .3 + 1.0
    if croce:
        L = Image.fromarray(np.uint8(np.zeros((h, w)))); d = ImageDraw.Draw(L); d.line([(t, h - t), (w - t, t)], fill=255, width=t); m = np.array(L) > 0; om = nd.binary_dilation(m, iterations=6); c[om] *= .4; a, b = venature(h, w, hc); c[m] = a[m]; k[m] = 1.0 + b[m] * .3
    lista(c, k, 0, t, 0, w); lista(c, k, h - t, h, 0, w); lista(c, k, t, h - t, 0, t, True); lista(c, k, t, h - t, w - t, w, True)
    for x in (t // 2, w - t // 2):
        for y in (t // 3, t * 2 // 3 + 4, h - t // 3, h - t * 2 // 3 - 4): c[y - 3:y + 3, x - 3:x + 3] = [38, 28, 22]
    return sporco(c, .3), k
def cartone(h, w, testo=None, nastro=True, freccia=False):
    n, f, r = rumore(h, w, 60, 5), rumore(h, w, 1.0, 2), rumore(h, w, 1.0, 2, 18); c = np.array([124, 103, 78.]) * (.66 + .34 * n + .16 * (f - .5) + .12 * (r - .5))[..., None]; k = .5 + r * .1 + n * .2
    if nastro: a, b = int(w * .455), int(w * .545); c[:, a:b] = c[:, a:b] * .45 + np.array([120, 98, 62.]) * .5; c[:, a:a + 2] *= .7; c[:, b:b + 2] *= .7
    L = Image.new('L', (w, h)); d = ImageDraw.Draw(L)
    if testo: d.text((w * .08, h * .60), testo, font=ImageFont.truetype('DejaVuSans-Bold.ttf', int(h * .10)), fill=200)
    if freccia:
        for x in (.72, .84): d.line([(w * x, h * .85), (w * x, h * .66)], fill=190, width=5); d.polygon([(w * (x - .035), h * .70), (w * (x + .035), h * .70), (w * x, h * .61)], fill=190)
    c = mix(c, [46, 32, 24], np.array(L) / 255 * (.45 + .5 * rumore(h, w, 4, 3))); mac = S(.60, .72, rumore(h, w, 40, 5)); c = mix(c, [58, 42, 28], mac * .62); y = np.arange(h)[:, None] / h; c *= (1 - .42 * S(.72, 1.0, y + .2 * (n - .5)))[..., None]; return sporco(c, .3), k
def iuta(h, w):
    Y, X = np.mgrid[:h, :w]; t = .5 + .25 * np.sin(X * 2 * np.pi / 6 + 1.2 * np.sin(Y / 9)) + .25 * np.sin(Y * 2 * np.pi / 6 + 1.2 * np.sin(X / 11)); n = rumore(h, w, 50, 5); return sporco(np.array([132, 113, 80.]) * (.42 + .30 * t + .46 * n)[..., None], .4), t * .5
def metallo(h, w, col, buchi=False, r=.55):
    n, f = rumore(h, w, 24, 5), rumore(h, w, 1.2, 2); c = np.array(col, float) * (.60 + .5 * n + .2 * (f - .5))[..., None]; ru = S(r, r + .10, rumore(h, w, 16, 6)); c = mix(c, np.array([92, 60, 42]), ru * .75) * (.8 + .4 * f[..., None]); k = .6 - ru * .2 + f * .1
    if buchi:
        for y in range(14, h - 8, 26):
            for x in (int(w * .32), int(w * .68)): c[y:y + 13, x - 4:x + 4] = [9, 9, 9]; k[y:y + 13, x - 4:x + 4] = 0
    return c, k
def libri(h, w):
    c, k = np.zeros((h, w, 3)) + [10, 8, 7], np.zeros((h, w)); x = 0; P = [[74, 36, 26], [52, 40, 28], [38, 42, 34], [86, 62, 38], [44, 30, 26], [60, 54, 44], [30, 34, 42]]
    while x < w - 14:
        b = int(R.integers(20, 46)); b = min(b, w - x); y0 = int(h * R.uniform(.02, .24)); u = np.linspace(-1, 1, b)[None]; q = np.array(P[R.integers(len(P))], float) * (.45 + .75 * np.sqrt(np.clip(1 - u**2 * .92, 0, 1)))[..., None] * (.7 + .6 * rumore(h - y0, b, 5, 3))[..., None]
        for yy in (.12, .30, .72, .88): z = int((h - y0) * yy); q[z:z + 4] = q[z:z + 4] * .5 + np.array([104, 82, 44.]) * .5
        c[y0:, x:x + b] = q; k[y0:, x:x + b] = np.sqrt(np.clip(1 - u**2, 0, 1)); x += b
    return c, k
def pagine(h, w): Y = np.arange(h)[:, None]; return np.array([150, 134, 104.]) * (.42 + .25 * (np.sin(Y * 1.9) * .5 + .5) + .4 * rumore(h, w, 3, 3, 14))[..., None], np.sin(Y * 1.9) * .2 + np.zeros((h, w))
def quadro(src, q, h, w):   # dalla tavola: il dipinto raddrizzato, piu' craquelure e vernice annerita
    P = np.array(q, float); A8 = []; B8 = []
    for (X, Y), (u, v) in zip(((0, 0), (w, 0), (w, h), (0, h)), P): A8 += [[X, Y, 1, 0, 0, 0, -u * X, -u * Y], [0, 0, 0, X, Y, 1, -v * X, -v * Y]]; B8 += [u, v]
    a = np.array(Image.fromarray(src).transform((w, h), Image.PERSPECTIVE, np.linalg.solve(np.array(A8), np.array(B8)), Image.BICUBIC).filter(ImageFilter.UnsharpMask(3, 90, 2)), float); cr = np.abs(rumore(h, w, 9, 4) - .5)
    a = a * 1.75 + 8; return sporco(mix(a * (.82 + .3 * rumore(h, w, 2, 2))[..., None], [12, 10, 8], S(.02, .004, cr) * .55), .35), S(.02, .004, cr) * -.4

def arredi(src, out):
    C = np.array(Image.open(src).convert('RGB'))
    cella('cassa1', 0, 0, 512, 512, *cassa(512, 512, 5, [112, 86, 58], True)); cella('cassa2', 512, 0, 512, 384, *cassa(384, 512, 4, [96, 78, 56])); cella('cassa3', 1024, 0, 512, 384, *cassa(384, 512, 5, [84, 64, 44]))
    cella('cart1', 1536, 0, 512, 384, *cartone(384, 512, 'PROV. OSP.', True, True)); cella('cart2', 512, 384, 512, 384, *cartone(384, 512, None, True)); cella('cart3', 1024, 384, 512, 384, *cartone(384, 512, 'REP. 17', False)); cella('cart4', 1536, 384, 512, 384, *cartone(384, 512, None, False, True))
    cella('iuta', 0, 512, 512, 512, *iuta(512, 512)); cella('assi', 512, 768, 512, 512, *(lambda q: (sporco(q[0], .5), q[1]))(assi(512, 512, 5, [92, 70, 48]))); cella('scuro', 0, 1024, 512, 512, *(lambda q: (sporco(q[0], .4), q[1]))(assi(512, 512, 4, [62, 46, 34])))
    cella('asse', 512, 1280, 512, 128, *venature(128, 512, [104, 84, 60])); cella('assescura', 512, 1408, 512, 128, *venature(128, 512, [66, 50, 38]))
    cella('montante', 1024, 768, 96, 1024, *metallo(1024, 96, [62, 69, 74], True, .60)); cella('trave', 1120, 768, 416, 96, *metallo(96, 416, [64, 72, 78], False, .56)); cella('ferro', 1120, 864, 416, 416, *metallo(416, 416, [74, 68, 62], False, .46))
    cella('libri1', 1536, 768, 512, 160, *libri(160, 512)); cella('libri2', 1536, 928, 512, 160, *libri(160, 512)); cella('pagine', 1536, 1088, 256, 64, *pagine(64, 256)); cella('cuoio', 1792, 1088, 256, 192, *metallo(192, 256, [58, 34, 25], False, .9)); cella('oro', 1536, 1152, 256, 128, *metallo(128, 256, [96, 76, 46], False, .60))
    cella('pietra', 0, 1536, 512, 512, *(lambda n, f: (np.array([122, 120, 113.]) * (.72 + .28 * n + .22 * (f - .5))[..., None], n * .5))(rumore(512, 512, 34, 5), rumore(512, 512, 1.5, 2)))
    cella('cera', 1536, 1280, 128, 128, *(lambda n: (np.array([206, 190, 152.]) * (.62 + .4 * n)[..., None], n * .3))(rumore(128, 128, 14, 4)))
    cella('quadro1', 512, 1536, 384, 512, *quadro(C, [(1249, 563), (1344, 594), (1318, 756), (1215, 726)], 512, 384)); cella('stoffa', 1664, 1280, 384, 256, *(lambda n, t: (np.array([112, 98, 74.]) * (.4 + .62 * n + .14 * t)[..., None], n * .8))(rumore(256, 384, 20, 4, .4), rumore(256, 384, 1, 1)))
    salva(T, out + 'arredi.webp', 82); Image.open(out + 'arredi.webp').resize((1024, 1024), Image.LANCZOS).save(out + 'arredi_low.webp', quality=80, method=6); normale(HH, out + 'arredi_n.webp', 2.2, 76); print('celle (da copiare in js/world/storehouse.js):', json.dumps(CELLE))
if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor as E
    o = sys.argv[2].rstrip('/') + '/'
    with E(3) as e: [f.result() for f in [e.submit(muro, o), e.submit(cemento, o), e.submit(arredi, sys.argv[1], o)]]
