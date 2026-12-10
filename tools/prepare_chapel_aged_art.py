#!/usr/bin/env python3
"""Optimize the supplied aged chapel materials; preserve the original artwork."""
import hashlib
import io
import json
from pathlib import Path
import sys
import zipfile
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
SOURCES = {
    'fresco-saint': ('1796507845594.jpg', (512, 768)),
    'aged-stone': ('1796507864410.jpg', (512, 512)),
    'wear-mask': ('1796507898136.jpg', (256, 512)),
    'aged-floor': ('1796507915505.jpg', (1024, 1024)),
    'fresco-procession': ('1796508012739.jpg', (1024, 512)),
}
EXTRAS = {
    'gothic-door': ('1796664934821.jpg', (512, 768)),
    'wailing-relief': ('1796665094952.jpg', (384, 768)),
    'fresco-cosmic': ('1796665118501.jpg', (768, 512)),
}

def main():
    if len(sys.argv) not in (2, 3):
        raise SystemExit('Usage: prepare_chapel_aged_art.py ORIGINAL_ZIP [EXTRA_ZIP]')
    output = ROOT / 'assets/tex/chapel'
    output.mkdir(parents=True, exist_ok=True)
    manifest = {'sources': [Path(p).name for p in sys.argv[1:]], 'processing': 'EXIF orientation, aspect-preserving downscale, WebP encoding; grayscale wear mask. No generated replacement artwork.', 'textures': {}}
    for source, entries in zip(sys.argv[1:], [SOURCES, EXTRAS]):
      with zipfile.ZipFile(source) as archive:
        for key, (name, size) in entries.items():
            data = archive.read(name)
            original = ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert('RGB')
            image = original.copy()
            image.thumbnail(size, Image.Resampling.LANCZOS)
            if key == 'wear-mask':
                image = image.convert('L').convert('RGB')
            target = output / (key + '.webp')
            image.save(target, 'WEBP', quality=86, method=6)
            manifest['textures'][key] = {'archive': Path(source).name, 'source': name, 'sha256': hashlib.sha256(data).hexdigest(), 'originalSize': list(original.size), 'size': list(image.size), 'url': str(target.relative_to(ROOT)), 'bytes': target.stat().st_size, 'rgbaBytes': image.width * image.height * 4}
    manifest['totalBytes'] = sum(t['bytes'] for t in manifest['textures'].values())
    manifest['rgbaBytes'] = sum(t['rgbaBytes'] for t in manifest['textures'].values())
    manifest['estimatedRgbaBytesWithMipmaps'] = round(manifest['rgbaBytes'] * 4 / 3)
    (ROOT / 'docs/chapel-aged-art-manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print(json.dumps(manifest, indent=2))

if __name__ == '__main__':
    main()
