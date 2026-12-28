# Stoffa rossa strappata e capelli: python3 -I tools/valchiria/stoffe.py -> labs/valchiria/stoffe.webp (1024x512: telo davanti, telo dietro, ciocche)
import os
import numpy as np
from PIL import Image
from scipy import ndimage
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../labs/valchiria'); rng = np.random.default_rng(4); K = 2
def smooth(n, h, w, sy, sx): a = ndimage.gaussian_filter(rng.random((h, w)), (sy, sx), mode='wrap'); return (a - a.min()) / (np.ptp(a) + 1e-9)
def cloth(w, h, ragged):
    w, h = w * K, h * K; x = np.linspace(0, 1, w)[None]; y = np.linspace(0, 1, h)[:, None]
    folds = smooth(1, h, w, 60 * K, 5 * K) * .6 + smooth(1, h, w, 90 * K, 2 * K) * .4; weave = rng.random((h, w)); weave = ndimage.gaussian_filter(weave, (2.2 * K, .35)) * .5 + ndimage.gaussian_filter(weave, (.35, 1.6 * K)) * .5; weave = (weave - weave.mean()) / weave.std()
    stain = smooth(1, h, w, 14 * K, 10 * K); c = np.array([66., 21, 21]) * (.45 + .85 * folds)[..., None] * (1 + .10 * weave)[..., None]; dark = np.clip((y - .45) * 1.1, 0, .55) + .35 * np.clip(stain - .55, 0, 1); c = c * (1 - dark)[..., None] + np.array([26., 16, 16]) * dark[..., None]
    # orlo: denti lunghi e irregolari, piu' corti ai lati; qualche strappo verticale
    t = np.linspace(0, 1, w); tooth = np.interp(t, np.sort(rng.random(26)), rng.random(26)); fine = np.interp(t, np.linspace(0, 1, 90), rng.random(90)); end = .97 - ragged * (np.abs(t - .5) * 2) ** 1.5 * .55 - ragged * tooth * .5 - .06 * fine
    d = (end[None] - y) * h
    for _ in range(9): cx, top, wd = rng.random(), rng.uniform(.5, .8), rng.uniform(.004, .012); path = cx + .02 * np.sin(y * 9 + rng.random() * 6); d = np.minimum(d, (np.abs(x - path) - wd * np.clip((y - top) / .3, 0, 1)) * w)
    for _ in range(5): cx, cy, r = rng.random(), rng.uniform(.45, .8), rng.uniform(.006, .02); d = np.minimum(d, (np.hypot((x - cx) * w / h * 1.6, (y - cy) * .6) - r) * h)
    side = (np.minimum(x, 1 - x) - .015 - .02 * np.interp(y, np.linspace(0, 1, 40), rng.random(40))) * w; d = np.minimum(d, side); fray = np.exp(-(d / (5 * K)) ** 2)[..., None]; c = c * (1 - .45 * fray) + np.array([70., 34, 30]) * .45 * fray
    a = np.clip(.5 + d / (1.6 * K), 0, 1); return np.dstack([c, a * 255])
def hair(w, h):                                                         # quattro ciocche affiancate, che si assottigliano
    w, h = w * K, h * K; y = np.linspace(0, 1, h)[:, None]; out = np.zeros((h, w, 4)); n = w // 4
    for q in range(4):
        dens = np.zeros((h, n)); shade = np.zeros((h, n)); xs = np.arange(n)[None]
        for _ in range(170):
            x0 = rng.normal(.5, .19); x0 = np.clip(x0, .06, .94); L = rng.uniform(.62, 1.02) - .25 * abs(x0 - .5); wave = x0 + (.5 - x0) * .55 * y ** 2 + .018 * np.sin(y * rng.uniform(3, 7) + rng.random() * 6) * y; r = rng.uniform(.8, 1.7) * K * (1 - .5 * y); a = np.exp(-((xs - wave * n) / r) ** 2) * np.clip((L - y) * 22, 0, 1); b = rng.uniform(.3, 1.15); shade = np.where(a > dens, b * (.72 + .28 * a), shade); dens = np.maximum(dens, a)
        c = np.array([36., 32, 34]) * shade[..., None]; out[:, q * n:(q + 1) * n] = np.dstack([c, np.clip(dens * 1.5, 0, 1) * 255])
    m = out[..., 3] > 90; idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True); out[..., :3] = out[..., :3][tuple(idx)]; return out
W = np.concatenate([cloth(256, 512, .8), cloth(384, 512, .6), hair(384, 512)], 1)
Image.fromarray(np.clip(W, 0, 255).astype(np.uint8), 'RGBA').resize((1024, 512), Image.LANCZOS).save(f'{OUT}/stoffe.webp', quality=88, method=6, exact=True)
