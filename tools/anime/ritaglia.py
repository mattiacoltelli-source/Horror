# Trova le figure nelle tavole (monoliti, statue, rovine, anime): sfondo grigio sfumato -> maschera pulita per ogni pezzo.
import numpy as np
from PIL import Image
from scipy import ndimage as nd

def sfondo(a):
    """sfondo = polinomio di 3o grado adattato ai pixel lisci (iterativo: le figure restano fuori)"""
    h, w, _ = a.shape; y, x = np.mgrid[-1:1:h*1j, -1:1:w*1j]
    B = np.stack([x**i * y**j for i in range(5) for j in range(5) if i + j <= 4], -1); s = (slice(None, None, 6),) * 2
    ok = np.ones((h, w), bool); out = a
    for k in range(7):
        m = ok[s]; C, *_ = np.linalg.lstsq(B[s][m], a[s][m], rcond=None); out = B @ C
        ok = nd.binary_opening(np.abs(a - out).max(-1) < (.09 if k < 2 else .035), iterations=2)
    return out

def maschere(path, soglia=.045, minimo=2500, chiudi=3, ombra=True):
    a = np.asarray(Image.open(path).convert('RGB'), np.float32) / 255; bg = sfondo(a); l = a.mean(-1); d = np.abs(a - bg).max(-1)
    tex = np.sqrt(nd.gaussian_filter((l - nd.gaussian_filter(l, 2.2)) ** 2, 2.0))     # le ombre per terra sono lisce, la pietra no
    m = (d > soglia) & (tex > .008) | (d > soglia * 2.6) & (tex > .004) if ombra else d > soglia
    m = nd.binary_closing(m, iterations=chiudi); m = nd.binary_fill_holes(m); m = nd.binary_opening(m, iterations=2)
    lab, n = nd.label(m); out = []
    for i, sl in enumerate(nd.find_objects(lab)):
        q = lab[sl] == i + 1
        if q.sum() >= minimo: out.append((sl, q))
    return a, bg, out

if __name__ == '__main__':
    import sys
    d = sys.argv[1]
    for n, kw in [('monoliti', {}), ('statue', {}), ('rovine', dict(minimo=700)), ('anime', dict(soglia=.05, ombra=False, minimo=3000, chiudi=2))]:
        a, bg, L = maschere(f'{d}/{n}.jpg', **kw); v = a * .25 + np.array([.3, 0, .3]) * .6
        for sl, q in L: v[sl][q] = a[sl][q] * 1.4
        Image.fromarray((np.clip(v, 0, 1) * 255).astype('uint8')).save(f'{d}/_m_{n}.png'); print(n, len(L), [(sl[1].start, sl[0].start, sl[1].stop - sl[1].start, sl[0].stop - sl[0].start) for sl, _ in L])
