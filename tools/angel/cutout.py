# Ritaglia il fondo bianco delle immagini dell'angelo (Gemini) e scrive le texture WebP con trasparenza.
# Uso: python3 tools/angel/cutout.py corpo.jpg ala.jpg ala_spezzata.jpg
import sys, numpy as np
from PIL import Image, ImageFilter
for src, name, h in zip(sys.argv[1:4], ('body', 'wing_a', 'wing_b'), (1344, 1024, 1024)):
    im = np.asarray(Image.open(src).convert('RGB'), np.float32)
    a = np.clip((255 - im.min(axis=2) - 8) / 34, 0, 1)
    rgb = np.clip((im - (1 - a[..., None]) * 255) / np.maximum(a, .15)[..., None], 0, 255)
    rgb[a == 0] = 30
    # stringe il bordo di un pixel: via l'alone chiaro del fondo
    a = np.minimum(a, np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)), np.float32) / 255)
    out = Image.fromarray(np.dstack([rgb, a * 255]).astype(np.uint8), 'RGBA')
    out.save(f'assets/tex/angelo/{name}.webp', quality=88, method=6)
    print(name, out.size, out.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox())
