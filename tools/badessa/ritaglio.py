# Badessa, passo 1: ritaglia le tre viste (sfondo grigio). uso: ritaglio.py cartella   (fronte.jpg lato.jpg retro.jpg -> *.png raddoppiate)
import sys, os, numpy as np
from PIL import Image
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'angel'))
from ritaglio3v import cut
d = sys.argv[1]
for n in ('fronte', 'lato', 'retro'):
    im = Image.open(f'{d}/{n}.jpg').convert('RGB'); a = np.asarray(im.resize((im.width * 2, im.height * 2), Image.LANCZOS)).astype(np.float32)
    c, m = cut(a, 1960, holes=60); ys, xs = np.where(m); print(n, xs.min(), xs.max(), ys.min(), ys.max()); Image.fromarray(np.clip(c, 0, 255).astype(np.uint8), 'RGBA').save(f'{d}/{n}.png')
