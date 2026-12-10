#!/usr/bin/env python3
"""Offline asset build. Pillow is already used by Horror Visual Director.

No image generation, network request, model conversion or texture readback runs
inside gameplay. Source images stay outside Git; generated game assets are small.
Relief depth/normal/AO are conservative luminance approximations, not scans.
"""
import argparse, hashlib, json, math, struct
from pathlib import Path
from PIL import Image, ImageFilter

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'assets/tex/chapel'


def normals(p,indices):
    n=[[0.,0.,0.] for _ in p]
    for k in range(0,len(indices),3):
        a,b,c=[p[i] for i in indices[k:k+3]];u=[b[i]-a[i] for i in range(3)];v=[c[i]-a[i] for i in range(3)]
        q=(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])
        for index in indices[k:k+3]:
            for i in range(3):n[index][i]+=q[i]
    return [[x/max(1e-9,math.sqrt(sum(y*y for y in row))) for x in row] for row in n]

def write_glb(path,parts,nodes=None):
    binary=bytearray();views=[];accessors=[];meshes=[]
    def accessor(data,kind,component=5126):
        while len(binary)%4:binary.append(0)
        start=len(binary);fmt='f' if component==5126 else 'I';flat=[x for row in data for x in row]
        binary.extend(struct.pack('<'+fmt*len(flat),*flat));views.append({'buffer':0,'byteOffset':start,'byteLength':len(binary)-start})
        a={'bufferView':len(views)-1,'componentType':component,'count':len(data),'type':kind}
        if kind=='VEC3':a.update(min=[min(row[i] for row in data)for i in range(3)],max=[max(row[i] for row in data)for i in range(3)])
        accessors.append(a);return len(accessors)-1
    for name,p,n,uv,indices in parts:
        used=sorted(set(indices));remap={old:new for new,old in enumerate(used)}
        p=[p[i]for i in used];n=[n[i]for i in used];uv=[uv[i]for i in used];indices=[remap[i]for i in indices]
        attrs={'POSITION':accessor(p,'VEC3'),'NORMAL':accessor(n,'VEC3'),'TEXCOORD_0':accessor(uv,'VEC2')}
        meshes.append({'name':name,'primitives':[{'attributes':attrs,'indices':accessor([[i]for i in indices],'SCALAR',5125)}]})
    nodes=nodes or [{'mesh':i,'name':part[0]}for i,part in enumerate(parts)]
    children={i for node in nodes for i in node.get('children',[])}
    doc={'asset':{'version':'2.0','generator':'Horror offline monumental chapel builder'},'scene':0,'scenes':[{'nodes':[i for i in range(len(nodes))if i not in children]}],'nodes':nodes,'meshes':meshes,'buffers':[{'byteLength':len(binary)}],'bufferViews':views,'accessors':accessors}
    data=json.dumps(doc,separators=(',',':')).encode();data+=b' '*((-len(data))%4);binary+=b'\0'*((-len(binary))%4)
    path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(struct.pack('<III',0x46546c67,2,12+8+len(data)+8+len(binary))+struct.pack('<II',len(data),0x4e4f534a)+data+struct.pack('<II',len(binary),0x004e4942)+binary)

def statue(figure_source):
    # Full supplied figure on a curved, closed volume. The authored silhouette,
    # sleeve/hand relief and solid rear keep oblique views from becoming a card.
    # This is deliberately a mobile 2.5D sculpture, not a photogrammetric scan.
    source=Image.open(figure_source).convert('RGB')
    if source.size!=(832,1248):
        raise ValueError('Use the original 832x1248 full figure supplied in zik.zip')
    im=source.copy();im.thumbnail((768,768));im.save(OUT/'custodian-face.webp',quality=89,method=6)
    gray=source.convert('L').filter(ImageFilter.GaussianBlur(2));pixels=gray.load()
    # All outline coordinates are inside the stone, never the grey backdrop.
    contour=[(50,411,416),(58,389,439),(75,368,459),(100,351,477),
      (150,338,491),(220,328,499),(255,323,502),(271,307,523),
      (290,275,550),(320,257,569),(360,246,582),(400,233,597),
      (445,221,608),(480,210,620),(510,205,624),(550,212,618),
      (600,216,614),(650,226,607),(700,240,595),(800,245,588),
      (900,242,586),(970,251,582),(1040,254,579),(1100,239,590),
      (1140,233,595),(1164,221,608),(1180,218,611),(1200,219,611),(1222,222,609)]
    depth=[(50,.02),(85,1.0),(150,1.9),(240,1.9),(280,1.5),
      (340,2.1),(460,2.5),(560,2.7),(700,2.4),(900,2.1),(1100,2.2),(1165,2.9),(1222,3.0)]
    def interpolate(table,y,column):
        for a,b in zip(table,table[1:]):
            if y<=b[0]:return a[column]+(b[column]-a[column])*(y-a[0])/(b[0]-a[0])
        return table[-1][column]
    scale=31.8/(1222-50)
    def pose(point):
        # A permanent downward head inclination, blended through the cowl.
        # Applied identically to front and back before normals are authored.
        x,y,z=point;t=max(0,min(1,(y-31)/3));angle=.28*t*t*(3-2*t)
        yy=y-34
        return(x,34+math.cos(angle)*yy-math.sin(angle)*z,math.sin(angle)*yy+math.cos(angle)*z)
    parts=[]
    for label,nx,ny in [('custode-volto',48,104),('custode-volto-low',24,52)]:
        p=[];uv=[];idx=[]
        for j in range(ny+1):
            v=j/ny;sy=1222-v*1172;left=interpolate(contour,sy,1);right=interpolate(contour,sy,2)
            radius=interpolate(depth,sy,1)
            for i in range(nx+1):
                t=i/nx*2-1;sx=left+(right-left)*i/nx;edge=math.sqrt(max(0,1-t*t))
                nose=.65*math.exp(-((sx-414)/22)**2-((sy-198)/30)**2)
                hands=.85*math.exp(-((sx-402)/68)**2-((sy-485)/34)**2)+.70*math.exp(-((sx-438)/70)**2-((sy-557)/31)**2)
                folds=(pixels[round(sx),round(sy)]/255-.4)*.26
                p.append(pose(((sx-416)*scale,8.58+v*31.8,(radius+nose+hands+folds)*edge)))
                uv.append((sx/832,1-sy/1248))
                if j<ny and i<nx:
                    a=j*(nx+1)+i;b=a+nx+1;idx.extend([a,a+1,b,a+1,b+1,b])
        parts.append((label,p,normals(p,idx),uv,idx))
    # A closed, folded rear mantle shares the exact outer edge of the portrait.
    # No alpha blending, billboard rotation, runtime deformation or extra LOD
    # object remains resident after scene preparation.
    p=[];uv=[];idx=[];rows=64;sides=24
    for j in range(rows+1):
        v=j/rows;sy=1222-v*1172;left=interpolate(contour,sy,1);right=interpolate(contour,sy,2)
        center=((left+right)*.5-416)*scale;radius=(right-left)*.5*scale;dep=interpolate(depth,sy,1)
        for i in range(sides+1):
            a=i/sides*math.pi;fold=1+.09*math.sin(a*9+v*.9)*math.sin(a)
            p.append(pose((center-math.cos(a)*radius,8.58+v*31.8,-math.sin(a)*dep*fold)));uv.append((i/sides*3,v*6))
            if j<rows and i<sides:
                x=j*(sides+1)+i;y=x+sides+1;idx.extend([x,y,x+1,x+1,y,y+1])
    parts.append(('custode-cappuccio',p,normals(p,idx),uv,idx))
    write_glb(ROOT/'assets/models/chapel/custodian.glb',parts)
    return {'highTriangles':sum(len(parts[i][4])//3 for i in [0,2]),'lowTriangles':sum(len(parts[i][4])//3 for i in [1,2]),'figureSourceSha256':hashlib.sha256(Path(figure_source).read_bytes()).hexdigest(),'headInclinationRadians':.28,'technique':'full supplied figure on curved front relief with closed rear mantle; fixed downward head inclination; static 2.5D'}

def relief(image,name):
    src=Image.open(image).convert('RGB');src.thumbnail((768,768));src.save(OUT/(name+'.webp'),quality=85,method=6)
    aspect=src.width/src.height;small=src.convert('L').resize((129,193)).filter(ImageFilter.GaussianBlur(1.1))
    pix=small.load();normal=Image.new('RGB',small.size);ao=Image.new('L',small.size);nd=normal.load();ad=ao.load()
    for y in range(small.height):
        for x in range(small.width):
            dx=(pix[min(x+1,128),y]-pix[max(x-1,0),y])*.011;dy=(pix[x,min(y+1,192)]-pix[x,max(y-1,0)])*.011
            length=math.sqrt(dx*dx+dy*dy+1);nd[x,y]=(round(127.5-dx/length*127.5),round(127.5+dy/length*127.5),round(127.5+127.5/length));ad[x,y]=min(255,round(155+pix[x,y]*.48))
    normal.save(OUT/(name+'-normal.webp'),lossless=True,method=6);ao.convert('RGB').save(OUT/(name+'-ao.webp'),lossless=True,method=6)
    parts=[]
    for label,nx,ny in [('high',32,48),('low',16,24)]:
        p=[];uv=[];indices=[]
        for y in range(ny+1):
            for x in range(nx+1):
                u=x/nx;v=y/ny;edge=min(u,1-u,v,1-v);fade=min(1,max(0,edge*22));h=pix[round(u*128),round((1-v)*192)]/255
                p.append(((u-.5)*aspect,v-.5,.005+fade*(.012+h*.046)));uv.append((u,v))
                if y<ny and x<nx:
                    a=y*(nx+1)+x;b=a+nx+1;indices.extend([a,a+1,b,a+1,b+1,b])
        parts.append((label,p,normals(p,indices),uv,indices))
    write_glb(ROOT/('assets/models/chapel/'+name+'.glb'),parts)
    return {'aspect':aspect,'sourceSha256':hashlib.sha256(Path(image).read_bytes()).hexdigest(),'depth':'approximate luminance, max 0.058 image-height units'}

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--hands',type=Path,required=True);parser.add_argument('--rose',type=Path);parser.add_argument('--figure',type=Path,required=True);args=parser.parse_args();OUT.mkdir(parents=True,exist_ok=True)
    manifest={'statue':statue(args.figure),'statueSources':['authored curved front and closed rear geometry','user supplied full Gemini figure from zik.zip'],'reliefs':{}}
    for name,source in [('sealed-hands',args.hands),('sculpted-wailing',OUT/'wailing-relief.webp')]:manifest['reliefs'][name]=relief(source,name)
    if args.rose:
        im=Image.open(args.rose).convert('RGB');im.resize((1024,512),Image.Resampling.LANCZOS).save(OUT/'rose-atlas.webp',quality=87,method=6)
    manifest['files']=[{'path':str(p.relative_to(ROOT)),'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}for p in sorted([*(ROOT/'assets/models/chapel').glob('*.glb'),*OUT.glob('sealed-*'),*OUT.glob('sculpted-*'),*OUT.glob('rose-atlas.webp'),*OUT.glob('custodian-face.webp')])]
    (ROOT/'docs/chapel-monumental-assets.json').write_text(json.dumps(manifest,indent=2)+'\n');print(json.dumps(manifest,indent=2))
