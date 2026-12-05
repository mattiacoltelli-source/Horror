#!/usr/bin/env python3
"""Pack the supplied chapel artwork. Resize/encode only; no generated substitutes.

python3 tools/prepare_chapel_art.py /path/to/1796498043595.zip
Uses the Pillow installation already used by Horror Visual Director.
"""
import hashlib
import io
import json
from pathlib import Path
import sys
import zipfile
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
SOURCES = {
    'relief': ('1796497810074.jpg', (1024, 1024)),
    'altar': ('1796498019289.jpg', (1024, 1024)),
    'sigil': ('1796497991596.jpg', (512, 512)),
    'niche': ('1796498043595.jpg', (512, 768)),
}

def main():
    output = ROOT / 'assets/tex/chapel'
    output.mkdir(parents=True, exist_ok=True)
    manifest = {'source': Path(sys.argv[1]).name, 'processing': 'EXIF orientation, aspect-preserving downscale, WebP encoding; no cropping or artwork generation', 'textures': {}, 'referenceOnly': '1796497785959.jpg'}
    with zipfile.ZipFile(sys.argv[1]) as archive:
        for key, (name, size) in SOURCES.items():
            data = archive.read(name)
            original = ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert('RGB')
            image = original.copy()
            image.thumbnail(size, Image.Resampling.LANCZOS)
            target = output / (key + '.webp')
            image.save(target, 'WEBP', quality=90 if key == 'sigil' else 86, method=6)
            manifest['textures'][key] = {'source': name, 'sha256': hashlib.sha256(data).hexdigest(), 'originalSize': list(original.size), 'size': list(image.size), 'url': str(target.relative_to(ROOT)), 'bytes': target.stat().st_size, 'rgbaBytes': image.width * image.height * 4}
    manifest['totalBytes'] = sum(t['bytes'] for t in manifest['textures'].values())
    manifest['rgbaBytes'] = sum(t['rgbaBytes'] for t in manifest['textures'].values())
    manifest['estimatedRgbaBytesWithMipmaps'] = round(manifest['rgbaBytes'] * 4 / 3)
    (ROOT / 'docs/chapel-art-manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print(json.dumps(manifest, indent=2))

if __name__ == '__main__':
    main()
