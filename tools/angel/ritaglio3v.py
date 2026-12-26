# Angelo, passo 1: ritaglia le tre viste del corpo e le due facce dell'ala (sfondo grigio uniforme). uso: ritaglio3v.py corpo.jpg ala.jpg cartella
import sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
def load(p, S): im = Image.open(p).convert('RGB'); return np.asarray(im.resize((im.width * S, im.height * S), Image.LANCZOS)).astype(np.float32)
def cut(a, foot=None, tol=11, holes=60):
    L = a.mean(2); H, W = L.shape; sat = a.max(2) - a.min(2); e = 14; x = np.arange(W)   # sfondo: interpolato dai bordi, poi raffinato dove e' vuoto
    bg = np.stack([np.interp(x, [e, W - e], [np.median(r[:2 * e]), np.median(r[-2 * e:])]) for r in L]); bg = nd.gaussian_filter(bg, (8, 0)); grad = nd.gaussian_gradient_magnitude(L, 1.1)
    for i in range(2): em = (np.abs(L - bg) < 14) & (grad < 5); w = nd.gaussian_filter(em.astype(np.float32), 25) + 1e-3; bg = np.where(w > .05, nd.gaussian_filter(L * em, 25) / w, bg)
    std = np.sqrt(np.maximum(0, nd.uniform_filter(L * L, 5) - nd.uniform_filter(L, 5) ** 2)); em = (np.abs(L - bg) < tol) & (grad < 5) & (std < 4.5) & (sat < 14)
    if foot: f = np.arange(H)[:, None] > foot; em |= f & (L > 74) & (sat < 9) & (grad < 5) & (std < 4)   # ombra a terra
    em = nd.binary_opening(em, iterations=1); lab, k = nd.label(em); s = nd.sum(em, lab, range(1, k + 1)); edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])); ok = np.zeros(k + 1, bool); ok[edge] = 1; ok[1:] |= s > holes; ok[0] = 0; back = ok[lab]
    back = nd.binary_dilation(back, iterations=2, mask=np.abs(L - bg) < 26); m = nd.binary_opening(~back, iterations=1); l2, k = nd.label(m, np.ones((3, 3))); m = l2 == 1 + np.argmax(nd.sum(m, l2, range(1, k + 1)))
    return np.dstack([a, np.clip(nd.gaussian_filter(m.astype(np.float32), .9) * 1.7 - .45, 0, 1) * 255]), m
if __name__ == '__main__':
    b, w = load(sys.argv[1], 2), load(sys.argv[2], 3); out = sys.argv[3]
    for n, x0, x1 in (('fronte', 0, 500), ('lato', 580, 800), ('retro', 850, 1340)):
        c, m = cut(b[:, x0 * 2:x1 * 2], 1290, holes=150); ys, xs = np.where(m); print(n, xs.min(), xs.max(), ys.min(), ys.max()); Image.fromarray(c.astype(np.uint8), 'RGBA').save(f'{out}/{n}.png')
    for n, x0 in (('ala_sotto', 10), ('ala_sopra', 670)): c, m = cut(w[690:1650, x0 * 3:x0 * 3 + 2010], holes=120); ys, xs = np.where(m); print(n, xs.min(), xs.max(), ys.min(), ys.max()); Image.fromarray(c.astype(np.uint8), 'RGBA').save(f'{out}/{n}.png')
