# Ricava gli asset del Sigillo Proibito dall'immagine d'origine: albedo (alpha = disco), normal map, maschera dati (R=incisione, G=vene, B=altezza).
# Uso: python3 tools/make_seal_assets.py <immagine.png>
import sys, numpy as np
from PIL import Image
from scipy import ndimage as ndi
src = sys.argv[1]; OUT = 'assets/tex/chapel/'; S = 1024
im = Image.open(src).convert('RGB'); a = np.asarray(im).astype(np.float32) / 255
lum = a @ np.array([.299, .587, .114], np.float32)
# disco: distanza dal colore del fondo (grigio piatto negli angoli)
bg = np.median(np.concatenate([a[:30, :30].reshape(-1, 3), a[-30:, -30:].reshape(-1, 3), a[:30, -30:].reshape(-1, 3), a[-30:, :30].reshape(-1, 3)]), axis=0)
m = ndi.gaussian_filter(np.sqrt(((a - bg) ** 2).sum(-1)), 2) > .085
m = ndi.binary_closing(m, iterations=6); m = ndi.binary_fill_holes(m)
lab, n = ndi.label(m); sizes = ndi.sum(m, lab, range(1, n + 1)); m = lab == (1 + int(np.argmax(sizes)))
ys, xs = np.nonzero(m); cx, cy = xs.mean(), ys.mean(); R = np.sqrt(m.sum() / np.pi)
print('centro', cx, cy, 'raggio', R)
# ritaglio quadrato centrato sul disco, un filo piu' largo, poi disco perfetto con bordo morbido
half = int(R * 1.04); x0, y0 = int(round(cx)) - half, int(round(cy)) - half
box = (x0, y0, x0 + 2 * half, y0 + 2 * half)
crop = im.crop(box).resize((S, S), Image.LANCZOS); a = np.asarray(crop).astype(np.float32) / 255
yy, xx = np.mgrid[0:S, 0:S].astype(np.float32); rr = np.hypot(xx - S / 2 + .5, yy - S / 2 + .5) / (S / 2) * (2 * half / (2 * R))   # 1 = bordo del disco
alpha = np.clip((0.995 - rr) / 0.012, 0, 1)
lum = a @ np.array([.299, .587, .114], np.float32)
# albedo: scurito leggermente, fuori dal disco niente
alb = np.clip(a * 1.0, 0, 1) * alpha[..., None]
Image.fromarray((np.dstack([alb, alpha]) * 255).astype(np.uint8), 'RGBA').save(OUT + 'seal-albedo.webp', quality=82, method=6)
# altezza: dettaglio locale della luminanza (incisioni = piu' scure = piu' basse), liscio a grande scala
base = ndi.gaussian_filter(lum, 14); detail = lum - base
h = ndi.gaussian_filter(lum, .8) * .55 + np.clip(detail * 3.2, -1, 1) * .45 + .0
h = (h - h[alpha > .5].min()) / (np.ptp(h[alpha > .5]) + 1e-6); h = np.clip(h, 0, 1)
# normal map da altezza (Sobel), Y verso l'alto in UV (flip per convenzione three: v verso l'alto)
gx = ndi.sobel(h, axis=1) / 8; gy = ndi.sobel(h, axis=0) / 8
k = 3.2
nx, ny, nz = -gx * k, gy * k, np.ones_like(h); l = np.sqrt(nx**2 + ny**2 + nz**2); nx, ny, nz = nx / l, ny / l, nz / l
nrm = np.dstack([nx * .5 + .5, ny * .5 + .5, nz * .5 + .5])
Image.fromarray((nrm * 255).astype(np.uint8)).save(OUT + 'seal-normal.webp', quality=86, method=6)
# incisione: sotto la media locale e scuro (glifi, linee, fessure)
eng = np.clip((base - lum) * 5.5 - .06, 0, 1); eng = ndi.gaussian_filter(eng, .7) * alpha
# vene rosse: canale rosso dominante
rd = a[..., 0] - np.maximum(a[..., 1], a[..., 2]); vein = np.clip((rd - .06) * 8, 0, 1); vein = ndi.gaussian_filter(vein, .8) * alpha
vein = np.clip(vein * 1.6, 0, 1)
Image.fromarray((np.dstack([eng, vein, h]) * 255).astype(np.uint8)).save(OUT + 'seal-data.webp', quality=86, method=6)
print('ok')
