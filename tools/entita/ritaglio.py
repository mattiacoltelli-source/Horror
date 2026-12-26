# Entita' cosmica, passo 1: dalla tavola a tre viste ritaglia fronte, lato e retro (sfondo grigio uniforme). uso: ritaglio.py tavola.jpg cartella
import sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
im = Image.open(sys.argv[1]).convert('RGB'); out = sys.argv[2]; S = 2
a = np.asarray(im.resize((im.width * S, im.height * S), Image.LANCZOS)).astype(np.float32); L = a.mean(2); H, W = L.shape
cols = np.array([10, 20, 30, 1080, 1090, 1160, 1580, 1600, 2620, 2660]); xs = np.arange(W); g = nd.gaussian_filter(L, 2)
bg = nd.gaussian_filter(np.array([np.interp(xs, cols, g[y, cols]) for y in range(H)]), (6, 30))
grad = nd.gaussian_gradient_magnitude(L, 1.2); std = np.sqrt(np.maximum(0, nd.uniform_filter(L * L, 7) - nd.uniform_filter(L, 7) ** 2)); sat = a.max(2) - a.min(2)
foot = np.arange(H)[:, None] > 1300
empty = (np.abs(bg - L) < 16) & (grad < 4.5) & (std < 5) | (foot & (L > 78) & (sat < 14) & (std < 7) & (grad < 6))
empty = nd.binary_opening(empty, iterations=2)
hand = (np.arange(H)[:, None] > 690) & (np.arange(H)[:, None] < 890)
empty |= nd.binary_opening(hand & (L > 84) & (sat < 11) & (np.abs(bg - L) < 75) & (std < 20), iterations=1)
lab, k = nd.label(nd.binary_closing(empty, iterations=1)); edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1], lab[:, 1130], lab[:, 1590]])); back = np.isin(lab, edge[edge > 0])
back = nd.binary_dilation(back, iterations=3, mask=(np.abs(bg - L) < 30) | (foot & (L > 70) & (sat < 16)) | (hand & (L > 88) & (sat < 11)))
for n, x0, x1 in (('fronte', 80, 1080), ('lato', 1180, 1560), ('retro', 1640, 2600)):
    m = ~back[:, x0:x1]; m = nd.binary_opening(m, iterations=2); l2, k = nd.label(m); s = nd.sum(m, l2, range(1, k + 1)); m = nd.binary_fill_holes(l2 == 1 + np.argmax(s))
    sub = a[:, x0:x1]
    if n != 'lato':   # il foro nel petto: l'unica apertura vera
        e = empty[:, x0:x1]; l3, k = nd.label(e); ys, xx = np.where(m); cx = xx.mean(); best = None
        for i in range(1, k + 1):
            yy, xk = np.where(l3 == i)
            if len(yy) > 2500 and abs(xk.mean() - cx) < 60 and 380 < yy.mean() < 560: best = i
        if best: h = nd.binary_dilation(l3 == best, iterations=2); m &= ~h; yy, xk = np.where(h); print(n, 'foro', xk.mean() + x0, yy.mean(), np.sqrt(len(yy) / np.pi))
    al = np.clip(nd.gaussian_filter(m.astype(np.float32), 1) * 1.6 - .4, 0, 1); ys, xx = np.where(m); print(n, xx.min() + x0, ys.min(), xx.max() + x0, ys.max())
    Image.fromarray(np.dstack([sub, al * 255]).astype(np.uint8), 'RGBA').save(f'{out}/{n}.png')
