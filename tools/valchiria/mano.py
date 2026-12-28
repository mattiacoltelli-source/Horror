# Il guanto a mezze dita: la forma e' la mano del Boia (js/world/boia/mano.json), qui se ne ridipinge la pelle. python3 -I tools/valchiria/mano.py -> labs/valchiria/mano.webp
import os
import numpy as np
from PIL import Image
from scipy import ndimage
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../labs/valchiria')
src = open(os.path.join(HERE, '../boia/mano.py')).read(); src = src[:src.index('# ---- superficie')]; exec(compile(src.replace('__file__', repr(os.path.join(HERE, '../boia/mano.py'))), 'mano', 'exec'))   # le stesse forme
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../labs/valchiria')
TW, TH = 352, 640; X0, X1, Y0, Y1 = -6.2, 9.4, -5.6, 22.75; _G = np.random.default_rng(5).random((24, 24, 24))
def noise(P, f): return ndimage.map_coordinates(_G, (P * f).reshape(-1, 3).T, order=1, mode='grid-wrap').reshape(P.shape[:-1])
def colour(P, N, back):
    fs = fingers(P); t = thumb(P); all_ = np.stack(fs + [t], -1); who = all_.argmin(-1); fmin = all_.min(-1); pd = palm(P); y = P[..., 1]
    ao = np.clip(.5 + sdf(P + N * .7) / .7 * .5, 0, 1) * np.clip(.35 + sdf(P + N * 2) / 2 * .65, 0, 1)
    skin = np.array([172., 134, 114]) * (.9 + .16 * noise(P, .6) + .08 * noise(P, 3))[..., None]; reach = np.full(y.shape, -9.); red = np.zeros_like(y); nail = np.zeros_like(y); rim = np.zeros_like(y); crease = np.zeros_like(y)
    for i, p in enumerate(CH + [THUMB]):
        mine = who == i; d = p[1] - p[0]; L = np.linalg.norm(d); s = (P - p[0]) @ (d / L); reach = np.where(mine, s - L * (.78 if i < 4 else 1.02), reach)
        for j in (1, 2): e = p[j + 1] - p[j]; e = e / np.linalg.norm(e); q = (P - p[j]) @ e; red += np.exp(-(q / .8) ** 2) * mine * (.8 if back else .3); crease += sum(np.exp(-((q - o) / .05) ** 2) for o in (-.2, .05, .28)) * mine * .45
        e = p[3] - p[2]; n = np.linalg.norm(e); e = e / n; q = (P - p[2]) @ e; up = np.array([0, 0, -1.]) if i < 4 else np.array([.75, 0, -.65]); up = up - e * (up @ e); up /= np.linalg.norm(up); w = np.cross(up, e); r = np.hypot((q - n * .84) / .72, ((P - p[2]) @ w) / (.56 if i < 3 else .46 if i == 3 else .68)); lift = (N @ up) > .35
        nail = np.maximum(nail, np.clip((1 - r) * 9, 0, 1) * mine * lift); rim = np.maximum(rim, np.exp(-((r - 1.02) / .1) ** 2) * mine * lift)
    skin *= (1 - .4 * np.clip(crease, 0, 1))[..., None]; skin += np.clip(red, 0, 1)[..., None] * np.array([8., -10, -8]); skin = skin * (1 - nail[..., None]) + np.array([168., 132, 118]) * nail[..., None]; skin *= (1 - .5 * rim)[..., None]
    bare = np.where(fmin < pd + .35, reach, -9.); on = bare < 0                                  # il cuoio copre palmo e prima falange; l'orlo e' cucito
    cell = np.abs(noise(P, 1.9) - .5) * 2; lea = np.array([52., 46, 45]) * (.62 + .5 * noise(P, .45) + .3 * noise(P, 3.7))[..., None] * (1 - .3 * np.clip(1 - cell * 6, 0, 1))[..., None]
    if back:                                                                                    # dorso: due cuciture e una placchetta di cuoio duro sulle nocche
        for x in (-1.3, .9): lea *= (1 - .5 * np.exp(-((P[..., 0] - x) / .12) ** 2) * (y > 1.5) * (y < 7.5))[..., None]
        k = np.clip((1 - np.hypot(P[..., 0] / 3.9, (y - 7.4) / 1.2)) * 6, 0, 1); lea = lea * (1 - k[..., None]) + np.array([104., 100, 100]) * (.75 + .45 * noise(P, 1.2))[..., None] * k[..., None]
    band = np.exp(-((y - .6) / .9) ** 8); lea = lea * (1 - band[..., None]) + np.array([92., 30, 29]) * (.7 + .5 * noise(P * [1, 4, 1], .8))[..., None] * band[..., None]; hem = np.exp(-((bare + .22) / .16) ** 2); lea = lea * (1 - .35 * hem[..., None]) + np.array([96., 80, 70]) * .35 * hem[..., None]
    skin *= np.clip(.45 + bare / 1.0, .45, 1)[..., None]; return np.where(on[..., None], lea, skin) * (.34 + .66 * ao)[..., None]
tex = np.zeros((TH, TW * 2, 3)); gx, gy = np.meshgrid(X0 + (np.arange(TW) + .5) / TW * (X1 - X0), Y1 - (np.arange(TH) + .5) / TH * (Y1 - Y0))
for side in (0, 1):
    s = 1 if side == 0 else -1; P = np.stack([gx, gy, np.full_like(gx, 13. * s)], -1)
    for _ in range(70): P[..., 2] -= s * np.clip(sdf(P), -.3, 1.2) * .85
    ok = (np.abs(sdf(P)) < .05) & (np.abs(P[..., 2]) < 12.5); col = np.zeros((TH, TW, 3)); Q = P[ok]; col[ok] = colour(Q, grad(Q), side == 1); idx = ndimage.distance_transform_edt(~ndimage.binary_erosion(ok, iterations=2), return_distances=False, return_indices=True); tex[:, side * TW:(side + 1) * TW] = col[tuple(idx)]
Image.fromarray(np.clip(tex, 0, 255).astype(np.uint8)).save(f'{OUT}/mano.webp', quality=88, method=6)
