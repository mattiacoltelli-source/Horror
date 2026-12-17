# Sigillo a terra (sotto il fumo): dall'immagine con le linee rosse accese ricava albedo scuro (linee spente = solchi), normal map e maschera di luce.
# Uso: python3 tools/make_floor_seal_assets.py <immagine.jpg>
import sys, numpy as np
from PIL import Image
from scipy import ndimage as ndi
src = sys.argv[1]; OUT = 'assets/tex/chapel/'; S = 1024
im = Image.open(src).convert('RGB'); a = np.asarray(im).astype(np.float32) / 255
bg = np.median(np.concatenate([a[:30, :30].reshape(-1, 3), a[-30:, -30:].reshape(-1, 3), a[:30, -30:].reshape(-1, 3), a[-30:, :30].reshape(-1, 3)]), axis=0)
m = ndi.gaussian_filter(np.sqrt(((a - bg) ** 2).sum(-1)), 2) > .05
m = ndi.binary_closing(m, iterations=4); m = ndi.binary_fill_holes(m); lab, n = ndi.label(m); m = lab == (1 + int(np.argmax(ndi.sum(m, lab, range(1, n + 1)))))
ys, xs = np.nonzero(m); cx, cy = xs.mean(), ys.mean(); R = np.sqrt(m.sum() / np.pi); print('centro', cx, cy, 'R', R)
half = int(R * 1.04); x0, y0 = int(round(cx)) - half, int(round(cy)) - half
crop = im.crop((x0, y0, x0 + 2 * half, y0 + 2 * half)).resize((S, S), Image.LANCZOS); a = np.asarray(crop).astype(np.float32) / 255
yy, xx = np.mgrid[0:S, 0:S].astype(np.float32); rr = np.hypot(xx - S / 2 + .5, yy - S / 2 + .5) / (S / 2) * (2 * half / (2 * R))
alpha = np.clip((0.995 - rr) / 0.012, 0, 1)
r, g, b = a[..., 0], a[..., 1], a[..., 2]
# luce: rosso/arancio acceso (canale rosso alto e dominante). Le fiamme sopra i medaglioni restano fuori (solo vicino ai solchi: massimo locale limitato)
glow = np.clip((r - np.maximum(g, b) - .12) * 4.5, 0, 1) * np.clip((r - .45) * 5, 0, 1)
glow = ndi.gaussian_filter(glow, .6) * alpha
# albedo: dove c'e' la luce il solco e' scuro (rosso bruno spento), il resto e' la pietra com'e'
dark = np.array([.075, .04, .035], np.float32)
alb = a * (1 - glow[..., None] * .92) + dark * glow[..., None] * .92
# l'alone rosso cotto attorno alle linee viene tolto: la pietra torna grigia (solo il solco resta rosso scuro)
halo = ndi.gaussian_filter(np.clip((r - np.maximum(g, b) - .015) * 9, 0, 1), 2.5)
gray = (alb * np.array([.299, .587, .114], np.float32)).sum(-1)[..., None]
alb = alb * (1 - halo[..., None] * .96) + gray * halo[..., None] * .96
alb = np.clip(alb * .88, 0, 1)
# sangue secco: le linee sono pigmento rosso-bruno opaco con croste e zone piu' chiare/scure (niente luce propria)
rng = np.random.default_rng(7)
def nz(sig): n = ndi.gaussian_filter(rng.standard_normal((S, S)).astype(np.float32), sig); return n / (n.std() + 1e-6)
crust = np.clip(.5 + .22 * nz(1.2) + .3 * nz(6), 0, 1)
blood = np.stack([.30 + .16 * crust, .035 + .02 * crust, .03 + .015 * crust], -1)
bm = np.clip(ndi.gaussian_filter(glow, 1.0) * 1.5, 0, 1)[..., None]
alb = alb * (1 - bm * .96) + blood * bm * .96
Image.fromarray((np.dstack([alb * alpha[..., None], alpha]) * 255).astype(np.uint8), 'RGBA').save(OUT + 'seal-floor-albedo.webp', quality=82, method=6)
lum = (alb * np.array([.299, .587, .114], np.float32)).sum(-1)
base = ndi.gaussian_filter(lum, 12); h = ndi.gaussian_filter(lum, .8) * .6 + np.clip((lum - base) * 3, -1, 1) * .4 - glow * .25
h = (h - h.min()) / (np.ptp(h) + 1e-6)
gx = ndi.sobel(h, axis=1) / 8; gy = ndi.sobel(h, axis=0) / 8; k = 3.0
nx, ny, nz = -gx * k, gy * k, np.ones_like(h); l = np.sqrt(nx**2 + ny**2 + nz**2)
Image.fromarray((np.dstack([nx / l * .5 + .5, ny / l * .5 + .5, nz / l * .5 + .5]) * 255).astype(np.uint8)).save(OUT + 'seal-floor-normal.webp', quality=86, method=6)
# maschera del sangue (serve solo per un pallore minimo, stabile, nel buio): l'intensita' e il colore vengono dal materiale
Image.fromarray((np.dstack([glow, glow * .42, glow * .16]) * 255).astype(np.uint8)).save(OUT + 'seal-floor-glow.webp', quality=88, method=6)
print('ok')
