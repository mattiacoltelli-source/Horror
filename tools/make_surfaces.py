#!/usr/bin/env python3
"""Ricava colore, rilievo (normal GL) e AO/ruvidita' dalle immagini in tools/surfaces-src.
Uso: python3 tools/make_surfaces.py   -> assets/tex/{wfloor,plaster,wceil,tstone}_{c,n,orm}.jpg
Il rilievo e' stimato dalla luminosita' (fughe, crepe e buchi scuri = piu' bassi): tutto periodico, niente giunte."""
import os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
R = os.path.join(os.path.dirname(__file__), '..'); SRC = os.path.join(R, 'tools/surfaces-src'); OUT = os.path.join(R, 'assets/tex')
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
G = lambda a, s: ndi.gaussian_filter(a, s, mode='wrap')

def noise(n, seed, scales):
    r = np.random.default_rng(seed); o = sum(w * (lambda g: (g - g.mean()) / g.std())(G(r.random((n, n)), s)) for s, w in scales); return (o - o.min()) / (o.max() - o.min())

def normal(h, k):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    v = np.dstack([-dx, dy, np.ones_like(h)]); v /= np.linalg.norm(v, axis=2, keepdims=True); return v * .5 + .5

def save(name, c, n, orm, qn=88):
    for suf, a, q, s in (('c', c, 84, 1024), ('n', n, qn, 1024), ('orm', orm, 84, 512)):
        I = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)); I = I if I.width == s else I.resize((s, s), Image.LANCZOS)
        I.save(os.path.join(OUT, f'{name}_{suf}.jpg'), quality=q, optimize=True)

def load(f): return np.asarray(Image.open(os.path.join(SRC, f)).convert('RGB')).astype(np.float32) / 255

# --- pavimento: 12x12 piastrelle; fughe quasi nere (lo sporco a macchie larghe e le pozze li mette js/world/wet-floor.js, senza ripetersi) ---
a = load('ward-floor.jpg'); L = a.mean(2); n = 1024
deep = ss(.40, .24, G(L, 1.1)) * (a[..., 0] - a[..., 2] > -.02)          # fughe, crepe, tasselli mancanti
hole = ss(.35, .7, G(((L < .50) & (a[..., 0] - a[..., 2] > .03)).astype(float), 3))   # massetto scoperto
dirt = noise(n, 4, [(60, 1), (24, .6), (7, .25)]); d = ss(.42, .72, dirt)
c = a * (1 - .55 * deep[..., None]); c = c * (1 - d[..., None] * np.array([.14, .16, .20])); c = c * .5 + c.mean(2, keepdims=True) * .5 * np.array([1, 1.01, .95])
h = -1.0 * G(deep, 1) - .9 * G(hole, 1.5) + .25 * hole * (L - G(L, 6)) * 4 + .10 * (L - G(L, 3))
save('wfloor', c, normal(h, 2.2), np.dstack([1 - .55 * np.clip(G(deep, 2) + .5 * hole, 0, 1), np.clip(.36 + .06 * d + .5 * np.maximum(deep, hole) + .08 * (dirt - .5), 0, 1), np.zeros((n, n))]))

# --- intonaco senza i mattoni disegnati (plaster-only.jpg = plaster.jpg con le zone di mattoni riempite): i mattoni sono veri, in js/world/ruined-pillars.js ---
a = load('plaster-only.jpg'); L = a.mean(2); hp = L - G(L, 14); crack = ss(.0, -.22, L - G(L, 5)); red = ss(.10, .22, a[..., 0] - a[..., 2] - .0) * ss(.62, .45, L); red = G(red, 3)
damp = ss(.40, .75, noise(n, 9, [(90, 1), (30, .5)])); c = a * (1 - .30 * damp[..., None]) * (1 - .35 * crack[..., None])
h = 1.1 * G(hp, 1.2) - .8 * G(crack, .8) - 1.4 * G(red, 2)
save('plaster', c, normal(h, 2.6), np.dstack([1 - .6 * np.clip(G(crack, 1.5) + .3 * red, 0, 1), np.clip(.90 - .16 * damp, 0, 1), np.zeros((n, n))]))

# --- controsoffitto: griglia 4x4; si ritaglia a meta' delle cornici esterne, cosi' ogni cella e' identica per misura ---
I = Image.open(os.path.join(SRC, 'ward-ceiling.jpg')).convert('RGB').crop((5, 5, 1018, 1018)).resize((1024, 1024), Image.LANCZOS)
a = np.asarray(I).astype(np.float32) / 255; L = a.mean(2); void = G((G(L, 3) < .13).astype(float), 1); h = 1.0 * (G(L, 1) - G(L, 8)) - .5 * void
save('wceil', a * (1 - .5 * void[..., None]), normal(h, 2.0), np.dstack([1 - .7 * void, np.full_like(L, .92), np.zeros_like(L)]))

# --- torre: pietra bruciata; blocchi e intonaco sporgono, fughe e fuliggine rientrano ---
a = load('burnt-stone.jpg'); L = a.mean(2); n = 1024; seam = ss(-.02, -.16, G(L, 1) - G(L, 16)); ash = ss(.30, .12, G(L, 4))
pale = ss(.46, .62, G(L, 3)); a = a * (1 - .52 * pale)[..., None]; a = a * np.clip(.42 / np.maximum(G(a.mean(2), 45), .1), .75, 1.35)[..., None]   # l'intonaco chiaro torna vicino al tono della pietra: a ripeterlo sembrava una carta a fiori
c = a * (1 - .30 * seam[..., None]); h = 1.5 * G(L - G(L, 16), 1.3) - .9 * G(seam, 1.5)
save('tstone', c, normal(h, 2.8), np.dstack([1 - .6 * G(seam, 2), np.clip(.93 - .10 * ash, 0, 1), np.zeros((n, n))]))
