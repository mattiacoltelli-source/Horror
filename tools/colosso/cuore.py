"""Colosso di fuoco, passo 3: il cuore nel petto, dalla tavola dei dettagli dell'autore. uso: python3 -I cuore.py dettagli.jpg cartella_uscita"""
import sys
import numpy as np
from PIL import Image, ImageFilter
im = Image.open(sys.argv[1]).convert('RGB').crop((146, 150, 370, 374)).resize((256, 256), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.5, 60, 0)); a = np.asarray(im).astype(np.float32) / 255
yy, xx = np.mgrid[0:256, 0:256]; r = np.hypot(xx - 128, yy - 128) / 128; hot = np.clip((a[..., 0] - a[..., 2] - .25) / .3, 0, 1); al = np.clip((1. - r) / .3, 0, 1) * np.clip(hot + np.clip((.62 - r) / .3, 0, 1), 0, 1)
Image.fromarray((np.dstack([a, al]) * 255).astype(np.uint8), 'RGBA').save(sys.argv[2] + '/cuore.webp', quality=88, method=6, exact=True)
