"""Check real cutout coverage and ambiguous diagonal alpha contacts."""
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from prepare_front_reliquaries import outline

root=Path(__file__).resolve().parents[1]
source=(root/'js/world/reliquary-profiles.js').read_text()
profiles=json.loads(source.split('=',1)[1].strip().rstrip(';'))
im=Image.open(root/'assets/tex/reliquary/votive-niche.webp').convert('RGBA')
points=outline(im)
assert points==profiles['votive-niche']['outline'], 'shipped profile must match the complete generated perimeter'
mask=np.asarray(im)[:,:,3]>=128
expected=ndi.binary_fill_holes(mask)
polygon=Image.new('1',im.size)
ImageDraw.Draw(polygon).polygon([((x+.5)*im.width,(1-y)*im.height) for x,y in points],fill=1)
actual=np.asarray(polygon,dtype=bool)
iou=np.count_nonzero(actual&expected)/np.count_nonzero(actual|expected)
assert iou>.99, f'outline must enclose the entire stone silhouette: {iou}'
area=sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(points,points[1:]+points[:1]))/2
assert area>0, 'counterclockwise outline gives outward facing side returns'
# The physical thickness must sample opaque stone, including bilinear neighbours.
a=np.asarray(im)[:,:,3]
patch=a[299:601,38:54]
assert patch.min()>=250, 'the side-return UV region must not punch alpha holes through the stone'
# Several diagonal contacts previously overwrite dictionary edges and yield open chains.
fixture=np.zeros((32,32,4),dtype=np.uint8)
fixture[4:29,5:27,3]=255
fixture[3,4,3]=fixture[2,3,3]=fixture[1,2,3]=255
p=outline(Image.fromarray(fixture))
fixture_area=sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(p,p[1:]+p[:1]))/2
assert fixture_area>500/(32*32), 'diagonal alpha contacts must not truncate the main contour'
print(json.dumps({'result':'PASS','nicheVertices':len(points),'silhouetteIoU':iou,'signedArea':area,'sideAlphaMinimum':int(patch.min()),'checks':['complete stone perimeter','outward side winding','opaque stone returns','diagonal alpha-contact regression']}))
