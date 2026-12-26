# Suolo e cielo del Mare delle Anime.  uso: python3 tools/anime/suolo_cielo.py cartella_tavole cartella_uscita
# suolo.webp: 1024, ripetibile; la roccia e' grigia pura, l'unico colore (arancio) sono le crepe: lo shader accende solo quelle dove serve.
# cielo.webp: nebulosa senza stelle e senza buco nero (le stelle sono punti veri e il buco nero lo disegna lo shader, nitido a ogni risoluzione).
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
src, out = sys.argv[1:3]
def ss(v, a, b): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
a = np.asarray(Image.open(f'{src}/suolo.jpg').convert('RGB'), np.float32) / 255; n = a.shape[0]
e = np.clip((a[..., 0] - a[..., 2]) * 1.5 - .12, 0, 1); l = a.mean(-1); scuro = nd.minimum_filter(l, 9); near = nd.gaussian_filter(nd.maximum_filter(e, 7), 2)
g = l * (1 - near) + np.minimum(l, .06 + .25 * scuro) * near; g = g - nd.gaussian_filter(g, 90, mode='wrap') + g.mean()          # luce uniforme: niente macchie che si ripetono
def ripetibile(x, b=110):      # i bordi sfumano nella stessa immagine spostata di mezzo giro
    w = np.minimum(np.arange(n), np.arange(n)[::-1]); w = ss(w.astype(float), 6, b); y = np.roll(x, n // 2, 1); x = x * w[None, :] + y * (1 - w[None, :]); y = np.roll(x, n // 2, 0); return x * w[:, None] + y * (1 - w[:, None])
g, e = ripetibile(np.clip(g, 0, 1)), ripetibile(e); t = np.stack([g + e * .62, g + e * .05, g - e * .10], -1)
Image.fromarray((np.clip(t, 0, 1) * 255).astype('uint8')).save(f'{out}/suolo.webp', quality=78, method=6)
c = np.asarray(Image.open(f'{src}/cielo.jpg').convert('RGB'), np.float32) / 255; h, w, _ = c.shape; y, x = np.mgrid[:h, :w]; r = np.hypot(x - 589, y - 216)
c = np.stack([np.minimum(c[..., i], nd.median_filter(c[..., i], 7) + .012) for i in range(3)], -1); m = 1 - ss(r, 88, 150)
fondo = np.stack([nd.gaussian_filter(c[..., i] * (r > 150), 45) / np.maximum(1e-3, nd.gaussian_filter((r > 150).astype(np.float32), 45)) for i in range(3)], -1); c = c * (1 - m[..., None]) + fondo * m[..., None]
c = np.stack([nd.gaussian_filter(c[..., i], .7) for i in range(3)], -1); c = np.sqrt(np.clip(c, 0, 1))      # radice: piu' livelli nel buio, lo shader rieleva al quadrato
Image.fromarray((c * 255 + np.random.default_rng(1).random(c.shape) * .9).clip(0, 255).astype('uint8')).resize((1536, 640), Image.LANCZOS).save(f'{out}/cielo.webp', quality=82, method=6)
