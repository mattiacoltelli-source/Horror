#!/usr/bin/env python3
"""Optimize chapel artwork and the approved stone replacement for mobile."""
import hashlib
import io
import json
import argparse
from pathlib import Path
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
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archives', type=Path, nargs='+')
    parser.add_argument('--stone-source', type=Path, required=True, help='Approved edited stone source; required to avoid restoring the rejected mottled texture.')
    args = parser.parse_args()
    if len(args.archives) not in (1, 2):
        parser.error('Supply the original ZIP and, optionally, the extra ZIP.')
    output = ROOT / 'assets/tex/chapel'
    output.mkdir(parents=True, exist_ok=True)
    manifest = {'sources': [p.name for p in args.archives], 'processing': 'EXIF orientation, aspect-preserving downscale, WebP encoding; grayscale wear mask. Stone is an approved offline imagegen edit of the existing CC0 masonry; all other source artwork is preserved.', 'textures': {}}
    for source, entries in zip(args.archives, [SOURCES, EXTRAS]):
      with zipfile.ZipFile(source) as archive:
        for key, (name, size) in entries.items():
            data = args.stone_source.read_bytes() if key == 'aged-stone' else archive.read(name)
            original = ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert('RGB')
            image = original.copy()
            image.thumbnail(size, Image.Resampling.LANCZOS)
            if key == 'wear-mask':
                image = image.convert('L').convert('RGB')
            target = output / (('ashlar-stone' if key == 'aged-stone' else key) + '.webp')
            image.save(target, 'WEBP', quality=86, method=6)
            manifest['textures'][key] = {'archive': None if key == 'aged-stone' else source.name, 'source': args.stone_source.name if key == 'aged-stone' else name, 'sha256': hashlib.sha256(data).hexdigest(), 'originalSize': list(original.size), 'size': list(image.size), 'url': str(target.relative_to(ROOT)), 'bytes': target.stat().st_size, 'rgbaBytes': image.width * image.height * 4}
            if key == 'aged-stone':
                reference = ROOT / 'tex-lib/large_sandstone_blocks.jpg'
                manifest['textures'][key]['provenance'] = {'reference': str(reference.relative_to(ROOT)), 'referenceSha256': hashlib.sha256(reference.read_bytes()).hexdigest(), 'referenceLicense': 'Poly Haven CC0; see tex-lib/README.md', 'edit': 'OpenAI imagegen offline: remove repeating cornices and green mottling, preserve weathered grey ashlar blocks. No runtime image generation.'}
    manifest['totalBytes'] = sum(t['bytes'] for t in manifest['textures'].values())
    manifest['rgbaBytes'] = sum(t['rgbaBytes'] for t in manifest['textures'].values())
    manifest['estimatedRgbaBytesWithMipmaps'] = round(manifest['rgbaBytes'] * 4 / 3)
    (ROOT / 'docs/chapel-aged-art-manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print(json.dumps(manifest, indent=2))

if __name__ == '__main__':
    main()
