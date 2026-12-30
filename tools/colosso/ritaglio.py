"""Colosso di fuoco, passo 1: la vista frontale dell'autore (Gemini) separata dal fondo grigio.
uso: python3 -I ritaglio.py fronte.jpg cartella_uscita  ->  fronte.png (RGBA), lava.png (quanto e' fuoco)"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from skimage.segmentation import random_walker
src, out = sys.argv[1:3]
im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32) / 255; H, W = im.shape[:2]; yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
mx = im.max(2); lum = im @ np.float32([.2126, .7152, .0722]); warm = im[..., 0] - im[..., 2]
# il fondo: grigio liscio, un polinomio sui pixel lontani dalla figura
u, v = xx / W - .5, yy / H - .5; A = np.stack([np.ones_like(u), u, v, u * u, v * v, u * v, u ** 3, v ** 3, u * u * v, u * v * v, u ** 4, v ** 4], -1)
free = (warm < .03) & (yy < 830) & ((np.abs(xx - 512) > 330) | (yy < 60)); bg = np.zeros((H, W), np.float32)
for _ in range(3):
    c, *_ = np.linalg.lstsq(A[free], lum[free], rcond=None); bg = A @ c; free &= np.abs(lum - bg) < .02
detail = np.sqrt(nd.uniform_filter((lum - nd.gaussian_filter(lum, 4)) ** 2, 5))
box = (yy < 990) & ((yy < 800) | ((xx > 248) & (xx < 776)))   # sotto: fuori le righe della griglia
sure = box & ((warm > .30) | (lum - bg > .11) | ((detail > .035) & (np.abs(lum - bg) > .03))); sure = nd.binary_opening(sure, iterations=1)
lab, n = nd.label(nd.binary_dilation(sure, iterations=2)); size = nd.sum(sure, lab, range(1, n + 1)); sure &= lab == 1 + int(np.argmax(size))
body = nd.binary_fill_holes(nd.binary_closing(sure, iterations=3)); holes = body & ~sure; lab, n = nd.label(holes); size = nd.sum(holes, lab, range(1, n + 1)); calm = nd.mean(detail, lab, range(1, n + 1)) if n else []
for i in range(n):   # un buco piccolo o pieno di dettaglio e' roccia scura; uno grande e liscio e' aria fra i tentacoli
    if size[i] < 350 or calm[i] > .02: sure |= lab == i + 1
smooth = box & (yy < 860) & (warm < .15) & (np.abs(lum - bg) < .07) & (detail < .016); lab, n = nd.label(nd.binary_opening(smooth, iterations=3)); size = nd.sum(smooth, lab, range(1, n + 1))
air = np.isin(lab, [i + 1 for i in range(n) if size[i] > 140]); sure &= ~nd.binary_dilation(air, iterations=2)   # l'aria chiusa dentro gli anelli delle braccia
away = nd.distance_transform_edt(~sure); quiet = (away > 9) | ((warm < .07) & (np.abs(lum - bg) < .035) & (detail < .012) & (away > 1.5)); quiet |= ~box | air
seeds = np.zeros((H, W), np.int8); seeds[quiet] = 1; seeds[nd.binary_erosion(sure, iterations=1)] = 2
y0, y1, x0, x1 = 50, 1000, 130, 860; sub = np.dstack([im, (warm * .8)[..., None]])[y0:y1, x0:x1]
p = random_walker(sub, seeds[y0:y1, x0:x1], beta=900, mode='cg_j', return_full_prob=True, channel_axis=-1)[1]
a = np.zeros((H, W), np.float32); a[y0:y1, x0:x1] = p; a = np.clip((nd.gaussian_filter(a, .7) - .32) / .45, 0, 1)
lab, n = nd.label(a > .05); size = nd.sum(a, lab, range(1, n + 1)); a *= lab == 1 + int(np.argmax(size))
hot = np.clip((warm - .20) / .36, 0, 1) * np.clip((mx - .36) / .3, 0, 1) * (a > 0)
Image.fromarray((np.dstack([im, a]) * 255).astype(np.uint8), 'RGBA').save(out + '/fronte.png'); Image.fromarray((hot * 255).astype(np.uint8)).save(out + '/lava.png')
print('coperto', round(float((a > .5).mean()), 3))
