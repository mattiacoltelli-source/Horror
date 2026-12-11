"""Convert the alpha-isolated supplied artwork; validate the shipped textures.

python3 tools/prepare_black_sun.py --source /path/to/isolated-corona.png
python3 tools/prepare_black_sun.py --check
The source is isolated with the image tool; this step only resizes/encodes it.
"""
import argparse
import hashlib
import json
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--source', type=Path)
parser.add_argument('--check', action='store_true')
args = parser.parse_args()
if args.source:
    source = Image.open(args.source).convert('RGBA')
    for size, name in [(1024, 'black-sun-corona'), (512, 'black-sun-corona-low')]:
        source.resize((size, size), Image.Resampling.LANCZOS).save(
            root / 'assets/tex/chapel' / (name + '.webp'), quality=92,
            method=6, alpha_quality=100)
checks = []
for name in ['black-sun-corona-low', 'black-sun-corona']:
    path = root / 'assets/tex/chapel' / (name + '.webp')
    image = Image.open(path).convert('RGBA')
    assert image.getchannel('A').getextrema() == (0, 255)
    for point in [(0, 0), (image.width-1, 0), (0, image.height-1),
                  (image.width-1, image.height-1), (image.width//2, image.height//2)]:
        assert image.getpixel(point)[3] == 0, (name, point)
    visible = gray = 0
    for r, g, b, a in image.get_flattened_data():
        if a > 32:
            visible += 1
            gray += max(r, g, b)-min(r, g, b) < 15 and r > 35
    assert gray / visible < .001, 'gray matte remnants'
    checks.append(dict(file=str(path.relative_to(root)), size=list(image.size),
                       bytes=path.stat().st_size, sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
                       visiblePixels=visible, grayPixels=gray, alphaCornersAndCentre=0))
report = dict(result='PASS', source='Supplied Black Sun image, isolated RGBA corona; real 3D core is separate',
              textures=checks)
(root / 'docs/black-sun-assets.json').write_text(json.dumps(report, indent=2)+'\n')
print(json.dumps(report, indent=2))
