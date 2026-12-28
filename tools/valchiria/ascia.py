# L'ascia runica dalla tavola grande: python3 -I tools/valchiria/ascia.py -> labs/valchiria/ascia.{json,webp}, ascia_e.webp
# Il profilo e' ricalcato a mano; manico e testa sono due solidi. Assi: +Y verso la testa, +Z il filo, +-X le facce; origine nella presa.
import json, os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.spatial import Delaunay

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../labs/valchiria')
img = np.asarray(Image.open(f'{HERE}/src/ascia.jpg').convert('RGB'), np.float32); O = np.array([300, 50])     # il ritaglio parte da (300, 50) della tavola
HAFT = [(317,656),(322,640),(340,615),(355,596),(365,580),(385,556),(405,532),(422,518),(447,494),(473,473),(492,455),(512,440),(537,421),(562,399),(600,365),(640,327),(680,290),(715,252),(745,217),(775,186),(805,150),(832,118),(848,111),(862,114),(880,127),(890,148),(880,163),
        (826,232),(790,280),(740,335),(700,378),(650,415),(607,447),(590,465),(568,482),(555,492),(536,505),(520,520),(492,545),(477,560),(452,588),(438,608),(428,628),(420,640),(410,660),(407,678),(395,687),(375,690),(350,687),(328,680)]
HEAD = [(791,70),(775,78),(755,92),(740,106),(728,122),(718,140),(712,155),(725,151),(742,151),(757,158),(768,168),(773,180),(772,195),(762,208),(746,212),(744,232),(738,245),(722,262),(712,278),(688,286),(680,310),(668,338),(690,331),(720,322),(723,305),(735,290),(755,272),(775,262),(797,266),(793,256),(780,250),(790,238),(805,228),(820,225),(835,230),(850,243),(863,262),(871,285),(870,310),(862,335),(848,357),(825,376),(805,385),(788,390),(786,408),(780,432),(770,452),(760,470),
        (790,464),(830,455),(870,441),(905,424),(940,402),(970,377),(1000,341),(1025,302),(1042,268),(1057,236),(1020,239),(985,237),(950,226),(915,205),(890,183),(878,165),(870,148),(860,130),(840,128),(822,124),(808,113),(798,98),(793,82)]
A = np.array([585., 423]); D = np.array([277., -286]); D /= np.linalg.norm(D); W = np.array([-D[1], D[0]])       # lungo il manico; verso il filo
S = .70 / 753; GRIP = -118.                                                                                      # metri per pixel; la presa rispetto ad A
SQ, HALF = .66, 34.                                                                                              # il manico della tavola e' largo il doppio di una mano: si stringe
def squeeze(w): return np.where(np.abs(w) < HALF, w * SQ, w - np.sign(w) * HALF * (1 - SQ))

def bleed(a, m):
    idx = ndimage.distance_transform_edt(~ndimage.binary_erosion(m, iterations=2), return_distances=False, return_indices=True); return a[tuple(idx)]
def solid(poly, step, height):
    poly = np.array(poly, float); K = 4; hi = Image.new('L', (img.shape[1], img.shape[0])); ImageDraw.Draw(hi).polygon([tuple(p - O) for p in poly], fill=255); m = np.asarray(hi) > 0
    ring = []                                                          # contorno fitto e un po' ammorbidito
    for a, b in zip(poly, np.roll(poly, -1, 0)): n = max(1, int(np.hypot(*(b - a)) / step)); ring += [a + (b - a) * i / n for i in range(n)]
    ring = np.array(ring); H = 2.0; gx, gy = np.meshgrid(np.arange(poly[:, 0].min(), poly[:, 0].max(), step), np.arange(poly[:, 1].min(), poly[:, 1].max(), step * .87)); gx[1::2] += step / 2
    edt = ndimage.distance_transform_edt(m); q = np.stack([gx.ravel(), gy.ravel()], 1); at = lambda p: ndimage.map_coordinates(edt, [p[:, 1] - O[1], p[:, 0] - O[0]], order=1, mode='constant')
    inner = [q[at(q) > step * .6]]
    for off in (3., 9.):                                               # due giri appena dentro il bordo: lo smusso resta netto
        c = ndimage.distance_transform_edt(m); gy_, gx_ = np.gradient(ndimage.gaussian_filter(c, 1.5)); p = ring.copy()
        for _ in range(12):
            d = ndimage.map_coordinates(c, [p[:, 1] - O[1], p[:, 0] - O[0]], order=1); g = np.stack([ndimage.map_coordinates(z, [p[:, 1] - O[1], p[:, 0] - O[0]], order=1) for z in (gx_, gy_)], 1); p += g * (off - d)[:, None] * .5
        inner.append(p[np.abs(at(p) - off) < 1.2])
    inner = np.concatenate(inner); keep = []                           # niente punti troppo vicini
    from scipy.spatial import cKDTree
    for i, p in enumerate(inner[::-1]):
        if all(np.hypot(*(p - k)) > 2.2 for k in keep[-400:]): keep.append(p)
    keep = np.array(keep); keep = keep[cKDTree(ring).query(keep)[0] > 2]
    pts = np.concatenate([ring, keep]); tri = Delaunay(pts).simplices; c = pts[tri].mean(1); tri = tri[at(c) > .35]
    n = len(ring); a, w = (pts - A) @ D, (pts - A) @ W; z = height(pts, a, w, at(pts)); z[:n] = 0
    P = np.stack([z, a - GRIP, squeeze(w)], 1) * S; Q = P * [-1, 1, 1]
    e = np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]])[:, 0] < 0; tri[e] = tri[e][:, ::-1]
    back = np.arange(len(pts)); back[n:] += len(pts) - n                # il contorno e' in comune fra le due facce
    pos = np.concatenate([P, Q[n:]]); uv = np.concatenate([pts, pts[n:]]) - O; return pos, uv / [img.shape[1], img.shape[0]], np.concatenate([tri, back[tri][:, ::-1]]), m

def haft_h(p, a, w, d):
    r = np.interp(a, [-420, -330, -260, 0, 380], [46, 42, 37, 32, 31]); return np.sqrt(np.maximum(0, 1 - (1 - np.minimum(d / r, 1)) ** 2)) * r * SQ * np.interp(a, [-370, -300], [.8, 1])
def head_h(p, a, w, d):
    plate = np.minimum(d * .2, 5.5) + 13 * np.exp(-(np.maximum(0, np.abs(w) - 26) / 42.) ** 2) * np.clip((a - 130) / 60, 0, 1) * np.clip(d / 12, 0, 1)
    wrap = (np.sqrt(np.maximum(0, 1 - np.minimum(np.abs(w) / 38, 1) ** 2)) * 25) * np.clip(d / 4 + .5, 0, 1); return np.maximum(plate, wrap)
haft, head = solid(HAFT, 13, haft_h), solid(HEAD, 11, head_h)

both = haft[3] | head[3]; col = bleed(img, head[3]); hc = bleed(img, haft[3] & ~ndimage.binary_dilation(head[3], iterations=4)); near = ndimage.distance_transform_edt(~head[3]) < ndimage.distance_transform_edt(~haft[3])
tex_head, tex_haft = np.where((head[3] | near)[..., None], col, hc), hc
r, g, b = [tex_head[..., i] for i in range(3)]; glow = np.clip((np.minimum(r, b) - g - 12) / 34, 0, 1) * (ndimage.distance_transform_edt(head[3]) > 13)     # rune e gemma; non il filo, che riflette soltanto
glow = np.maximum(glow, np.clip((g - 185) / 40, 0, 1) * (ndimage.gaussian_filter(glow, 7) > .3)); glow = ndimage.gaussian_filter(glow, .6); out = np.concatenate([tex_head, tex_haft], 1)          # due colonne: testa e manico
lum = out.mean(2, keepdims=True); blur = np.stack([ndimage.gaussian_filter(out[..., i], 1.4) for i in range(3)], 2); out = np.clip(out + (out - blur) * .7, 0, 255)
g2 = np.concatenate([glow, glow * 0], 1); out *= (1 - .35 * g2)[..., None]
Image.fromarray(out.astype(np.uint8)).save(f'{OUT}/ascia.webp', quality=88, method=6)
Image.fromarray(np.clip(np.concatenate([tex_head, tex_haft], 1) * g2[..., None] * 1.15, 0, 255).astype(np.uint8)).resize((out.shape[1] // 2, out.shape[0] // 2), Image.LANCZOS).save(f'{OUT}/ascia_e.webp', quality=86, method=6)
def pack(s, col_): return {'position': [round(float(v), 4) for v in s[0].ravel()], 'uv': [round(float(v), 4) for v in np.stack([(s[1][:, 0] + col_) / 2, 1 - s[1][:, 1]], 1).ravel()], 'index': [int(i) for i in s[2].ravel()]}
json.dump({'head': pack(head, 0), 'haft': pack(haft, 1), 'top': round(float(head[0][:, 1].max()), 3), 'edge': [round(float(v), 3) for v in head[0][head[0][:, 2].argmax()]], 'low': round(float(haft[0][:, 1].min()), 3)}, open(f'{OUT}/ascia.json', 'w'), separators=(',', ':'))
print('testa', len(head[2]), 'manico', len(haft[2]), 'triangoli;', 'y', haft[0][:, 1].min(), head[0][:, 1].max(), 'filo z', head[0][:, 2].min(), head[0][:, 2].max())
