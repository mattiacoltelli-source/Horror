"""Murale dei due mondi e rune dei portali, dalle immagini fornite dall'autore (Gemini).
uso: python3 -I build.py murale.jpg rune_pianeta.jpg rune_quartiere.jpg cartella_uscita
- pic_mural_worlds.webp: via l'intonaco chiaro del bordo e delle scrostature (trasparente: si vede il muro vero), colori invecchiati
- portal_runes.webp: distanza dal segno (0.5 = bordo), 4x3 celle; rosso = pianeta, verde = quartiere"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

mur, planet, village, out = sys.argv[1:5]
im = np.asarray(Image.open(mur).convert('RGB')).astype(np.float32) / 255
soft = nd.gaussian_filter(im, (2, 2, 0)); lum = soft @ [.2126, .7152, .0722]; sat = soft.max(2) - soft.min(2); warm = soft[..., 0] - soft[..., 2]
bare = (lum > .40) & (sat < .17) & (warm > .015)
bare = nd.binary_opening(bare, iterations=1)
lab, n = nd.label(bare); size = nd.sum(bare, lab, range(1, n + 1)); edge = np.unique(np.concatenate([lab[:6].ravel(), lab[-6:].ravel(), lab[:, :6].ravel(), lab[:, -6:].ravel()]))
frame = np.isin(lab, edge[edge > 0]); H, W = lum.shape; yy, xx = np.mgrid[0:H, 0:W]
figure = ((xx - 746) / 215) ** 2 + ((yy - 340) / 290) ** 2 < 1   # la figura al centro ha pieghe chiare: non sono scrostature
chips = np.isin(lab, [i + 1 for i in range(n) if size[i] > 260]) & ~figure
hole = nd.binary_closing(frame | chips, iterations=3) & ~(figure & ~frame)
paint = nd.binary_fill_holes(nd.binary_opening(~hole, iterations=2)); lab, n = nd.label(~hole); size = nd.sum(~hole, lab, range(1, n + 1)); paint = ~hole & (lab == 1 + int(np.argmax(size)))
rng = np.random.default_rng(4)
wave = nd.gaussian_filter1d(rng.standard_normal(W), 26) ; wave = np.clip(wave / wave.std() * 16 + 20, 0, 60) * np.clip((np.abs(np.arange(W) - 746) - 70) / 120, 0, 1)   # il bordo alto era tirato a riga; il cappuccio resta
paint &= yy > 31 + wave[None] + nd.gaussian_filter(rng.standard_normal((H, W)), 3) * 30
paint = nd.binary_erosion(paint, iterations=2)
grain = nd.gaussian_filter(rng.standard_normal((H, W)), 1.1); grain /= grain.std(); blot = nd.gaussian_filter(rng.standard_normal((H, W)), 26); blot /= blot.std()
d = nd.distance_transform_edt(paint); d = np.where(d > 0, d + grain * 1.6, 0)
a = np.clip(d / 5, 0, 1) * np.clip(1.0 - .10 * np.clip(blot, 0, 3) - .05 * np.clip(grain, 0, 3), .55, 1)
g = (im @ [.2126, .7152, .0722])[..., None]; c = im * .80 + g * .20; c = c * (1 + .05 * grain[..., None]) * (.90 + .07 * blot[..., None])
c = np.clip(c, 0, 1); near = nd.distance_transform_edt(~paint, return_indices=True)[1]; c = np.where(paint[..., None], c, nd.gaussian_filter(c[near[0], near[1]], (6, 6, 0)))   # niente orlo chiaro
ys, xs = np.where(paint); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
o = Image.fromarray((np.dstack([c, a])[y0:y1, x0:x1] * 255).astype(np.uint8), 'RGBA'); o = o.resize((1280, round(1280 * o.height / o.width)), Image.LANCZOS); o.save(out + '/pic_mural_worlds.webp', quality=80, alpha_quality=70, method=6); print('murale', o.size)

def field(path):
    m = np.asarray(Image.open(path).convert('L')).astype(np.float32) / 255 > .5; H, W = m.shape
    lab, n = nd.label(nd.binary_dilation(m, iterations=16)); boxes = nd.find_objects(lab)
    boxes = sorted(((b[0].start + b[0].stop) / 2, (b[1].start + b[1].stop) / 2, b) for b in boxes if (b[0].stop - b[0].start) > 80); assert len(boxes) == 12, len(boxes)
    boxes = sum((sorted(boxes[r * 4:r * 4 + 4], key=lambda q: q[1]) for r in range(3)), []); cell = 192; sheet = np.zeros((3 * cell, 4 * cell), np.float32)
    for i, (cy, cx, b) in enumerate(boxes):
        half = max(b[0].stop - b[0].start, b[1].stop - b[1].start) / 2 + 8; k = cell / 2 / half
        jj, ii = np.mgrid[0:cell, 0:cell]; sy, sx = cy + (jj + .5 - cell / 2) / k, cx + (ii + .5 - cell / 2) / k
        own = (lab == np.bincount(lab[b].ravel())[1:].argmax() + 1) & m
        sd = (nd.distance_transform_edt(own) - nd.distance_transform_edt(~own)) * k; v = nd.map_coordinates(sd, [sy, sx], order=1, mode='nearest')
        r, q = divmod(i, 4); sheet[r * cell:(r + 1) * cell, q * cell:(q + 1) * cell] = np.clip(.5 + v / 44, 0, 1)   # 22 px di distanza per parte
    return sheet
R, G = field(planet), field(village); o = Image.fromarray((np.dstack([R, G, np.zeros_like(R)]) * 255).astype(np.uint8)); o.save(out + '/portal_runes.webp', quality=90, method=6); print('rune', o.size)
