# Set PBR della cantina da quattro immagini colore: python3 tools/make_cellar_textures.py muro.jpg colonne.jpg pavimento.jpg soffitto.jpg
# Chiude le giunte e ricava normale e ORM (AO/ruvidita'/metallo) dalla luminanza.
import sys
import numpy as np
from PIL import Image, ImageFilter

def seamless(a, band=40):   # sfuma i bordi opposti verso la loro media: nessun gradino alla ripetizione
    for axis in (0, 1):
        a = np.swapaxes(a, 0, axis)
        d = (a[-1] - a[0]) / 2
        for i in range(band):
            w = (1 - i / band) ** 2
            a[i] += d * w
            a[-1 - i] -= d * w
        a = np.swapaxes(a, 0, axis)
    return np.clip(a, 0, 255)

def blur(g, r):   # sfocatura che si richiude sui bordi
    p = int(r * 3) + 1
    im = Image.fromarray(np.pad(g, p, mode='wrap').astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r)), np.float32)[p:-p, p:-p]

def save(a, path, size, q):
    Image.fromarray(a.astype(np.uint8)).resize((size, size), Image.LANCZOS).save(path, quality=q, optimize=True)

for name, src, depth, rough in zip(('wall', 'pillar', 'floor', 'ceil'), sys.argv[1:5], (3.2, 2.0, 2.6, 2.8), (.92, .88, .74, .95)):
    c = seamless(np.asarray(Image.open(src).convert('RGB').resize((1024, 1024), Image.LANCZOS), np.float32).copy())
    g = c @ np.array([.3, .59, .11], np.float32)
    h = blur(g, 1.2) - blur(g, 24) * .5
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 255 * depth * 2
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 255 * depth * 2
    n = np.dstack((-dx, dy, np.ones_like(h)))   # convenzione GL
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    ao = np.clip(255 - np.maximum(blur(g, 9) - blur(g, 1.5), 0) * 3, 120, 255)   # fughe piu' scure
    orm = np.dstack((ao, np.full_like(g, rough * 255), np.zeros_like(g)))
    save(c, f'assets/tex/cellar_{name}_c.jpg', 1024, 82)
    save(n * 127.5 + 127.5, f'assets/tex/cellar_{name}_n.jpg', 512, 88)
    save(orm, f'assets/tex/cellar_{name}_orm.jpg', 512, 80)
