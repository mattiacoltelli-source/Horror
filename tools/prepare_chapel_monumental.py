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

def read_glb(name):
    raw=(ROOT/'assets/models'/name).read_bytes(); length=struct.unpack_from('<I',raw,12)[0]
    doc=json.loads(raw[20:20+length]); offset=20+length
    binary=raw[offset+8:offset+8+struct.unpack_from('<I',raw,offset)[0]]
    def acc(index):
        a=doc['accessors'][index];v=doc['bufferViews'][a['bufferView']]
        fmt={5126:'f',5123:'H',5125:'I',5121:'B'}[a['componentType']]
        n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
        start=v.get('byteOffset',0)+a.get('byteOffset',0);stride=v.get('byteStride',struct.calcsize(fmt)*n)
        return [struct.unpack_from('<'+fmt*n,binary,start+i*stride) for i in range(a['count'])]
    p=doc['meshes'][0]['primitives'][0];attrs=p['attributes']
    return acc(attrs['POSITION']),acc(attrs['NORMAL']),acc(attrs['TEXCOORD_0']) if 'TEXCOORD_0' in attrs else None,[x[0] for x in acc(p['indices'])]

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

def statue(face_source):
    # Authored solid mantle and hands, not an enlarged animated NPC. The portrait
    # is projected onto a curved, sculpted head with a closed stone rear cowl.
    parts=[];bp=[];bu=[];bi=[]
    def add(p,uv,idx):
        start=len(bp);bp.extend(p);bu.extend(uv);bi.extend(i+start for i in idx)
    profile=[(8.58,7.6,3.9),(11,7.3,3.9),(16,6.2,3.5),(21,5.2,3.1),(26,4.8,2.85),(29,5.5,2.7),(30.4,4.4,2.5),(31,3.2,2.2),(31.5,2.7,1.8)]
    def interp(y,column):
        for a,b in zip(profile,profile[1:]):
            if y<=b[0]:return a[column]+(b[column]-a[column])*(y-a[0])/(b[0]-a[0])
        return profile[-1][column]
    p=[];uv=[];idx=[];sides=48;rows=38
    for j in range(rows+1):
        y=8.58+j/rows*(31.5-8.58);v=j/rows
        for i in range(sides+1):
            angle=i/sides*math.tau;fold=1+.095*math.sin(angle*9+v*.5)+.035*math.cos(angle*17-v*1.3)
            p.append((math.sin(angle)*interp(y,1)*fold,y+.035*math.sin(angle*7+v),math.cos(angle)*interp(y,2)*fold));uv.append((i/sides*3,v*4))
            if j<rows and i<sides:
                a=j*(sides+1)+i;b=a+sides+1;idx.extend([a,a+1,b,a+1,b+1,b])
    add(p,uv,idx)
    def ellipsoid(center,scale,sides=12,rows=8):
        p=[];uv=[];idx=[]
        for j in range(rows+1):
            t=j/rows*math.pi
            for i in range(sides+1):
                a=i/sides*math.tau;p.append(tuple(center[k]+scale[k]*q for k,q in enumerate((math.sin(a)*math.sin(t),-math.cos(t),math.cos(a)*math.sin(t)))));uv.append((i/sides,j/rows))
                if j<rows and i<sides:
                    x=j*(sides+1)+i;y=x+sides+1;idx.extend([x,x+1,y,x+1,y+1,y])
        add(p,uv,idx)
    def tube(points,radii,sides=12):
        p=[];uv=[];idx=[]
        for j,(cx,cy,cz)in enumerate(points):
            for i in range(sides+1):
                a=i/sides*math.tau;fold=1+.065*math.sin(a*7+j*.5);p.append((cx+math.sin(a)*radii[j]*fold,cy,cz+math.cos(a)*radii[j]*.8*fold));uv.append((i/sides,j*.25))
                if j<len(points)-1 and i<sides:
                    x=j*(sides+1)+i;y=x+sides+1;idx.extend([x,y,x+1,x+1,y,y+1])
        add(p,uv,idx)
    # Heavy sleeves fall from the shoulders and fold toward a sealed gesture.
    tube([(-4.6,29.3,.5),(-5.5,28,1.3),(-5.6,26,2),(-4.5,24.3,3),(-2.2,23.6,4.0)],[1.8,2.0,2.1,1.8,1.2])
    tube([(4.6,29.3,.5),(5.5,27.7,1.3),(5.6,25.5,2.2),(4.5,23,3.3),(2.6,22.1,4.1)],[1.8,2.0,2.1,1.8,1.2])
    for side,yy in [(-1,23.35),(1,21.9)]:
        ellipsoid((side*1.5,yy,4.3),(.78,.90,.38))
        for f in range(4):
            xx=side*1.5+(f-1.5)*.37;length=[1.0,1.35,1.23,.90][f]
            ellipsoid((xx,yy-.60-length*.36,4.55),(.17,length*.48,.20),8,5)
            ellipsoid((xx-side*.04,yy-.65-length*.84,4.43),(.16,.29,.19),8,5)
        ellipsoid((side*2.25,yy-.48,4.25),(.28,.65,.27),8,6)
    parts.append(('custode-corpo',bp,normals(bp,bi),bu,bi))
    im=Image.open(face_source).convert('RGB');im.thumbnail((768,768));im.save(OUT/'custodian-face.webp',quality=89,method=6)
    gray=im.convert('L').resize((129,193)).filter(ImageFilter.GaussianBlur(1.0));pixels=gray.load()
    contour=[(0,.5),(.15,.465),(.35,.44),(.60,.39),(.75,.35),(.85,.28),(.91,.18),(.947,.035),(.953,.003)]
    def width(v):
        for a,b in zip(contour,contour[1:]):
            if v<=b[0]:return a[1]+(b[1]-a[1])*(v-a[0])/(b[0]-a[0])
        return contour[-1][1]
    for label,nx,ny in [('custode-volto',48,72),('custode-volto-low',24,36)]:
        p=[];uv=[];idx=[]
        for j in range(ny+1):
            v=j/ny*.953
            for i in range(nx+1):
                u=.5+(i/nx*2-1)*width(v);xx=u-.5
                dome=.10*math.sqrt(max(0,1-(xx/.43)**2))*math.sin(math.pi*max(0,min(1,(v-.12)/.86)))
                nose=.085*math.exp(-(xx/.058)**2-((v-.52)/.13)**2)
                eyes=-.024*math.exp(-((abs(xx)-.13)/.055)**2-((v-.625)/.043)**2)
                micro=(pixels[round(u*128),round((1-v)*192)]/255-.5)*.009
                yy=(v-.5)*12;zz=(dome+nose+eyes+micro)*12
                p.append((xx*(2/3)*12,34+math.cos(.32)*yy-math.sin(.32)*zz,2.2+math.sin(.32)*yy+math.cos(.32)*zz));uv.append((u,v))
                if j<ny and i<nx:
                    a=j*(nx+1)+i;b=a+nx+1;idx.extend([a,a+1,b,a+1,b+1,b])
        parts.append((label,p,normals(p,idx),uv,idx))
    # Close the rear volume along the portrait's silhouette, following its
    # permanent downward inclination. This is actual solid-profile geometry.
    p=[];uv=[];idx=[];rows=30;sides=32
    for j in range(rows+1):
        v=j/rows*.953;radius=width(v)*(2/3)*12;yy=(v-.5)*12
        for i in range(sides+1):
            a=i/sides*math.pi;xx=-math.cos(a)*radius;zz=-math.sin(a)*3.8
            p.append((xx,34+math.cos(.32)*yy-math.sin(.32)*zz,2.2+math.sin(.32)*yy+math.cos(.32)*zz));uv.append((i/sides,j/rows))
            if j<rows and i<sides:
                x=j*(sides+1)+i;y=x+sides+1;idx.extend([x,y,x+1,x+1,y,y+1])
    parts.append(('custode-cappuccio',p,normals(p,idx),uv,idx))
    write_glb(ROOT/'assets/models/chapel/custodian.glb',parts)
    return {'highTriangles':sum(len(parts[i][4])//3 for i in [0,1,3]),'lowTriangles':sum(len(parts[i][4])//3 for i in [0,2,3]),'faceSourceSha256':hashlib.sha256(Path(face_source).read_bytes()).hexdigest()}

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
    parser=argparse.ArgumentParser();parser.add_argument('--hands',type=Path,required=True);parser.add_argument('--rose',type=Path);parser.add_argument('--face',type=Path,required=True);args=parser.parse_args();OUT.mkdir(parents=True,exist_ok=True)
    manifest={'statue':statue(args.face),'statueSources':['authored solid geometry','user supplied Gemini portrait'],'reliefs':{}}
    for name,source in [('sealed-hands',args.hands),('sculpted-wailing',OUT/'wailing-relief.webp')]:manifest['reliefs'][name]=relief(source,name)
    if args.rose:
        im=Image.open(args.rose).convert('RGB');im.resize((1024,512),Image.Resampling.LANCZOS).save(OUT/'rose-atlas.webp',quality=87,method=6)
    manifest['files']=[{'path':str(p.relative_to(ROOT)),'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}for p in sorted([*(ROOT/'assets/models/chapel').glob('*.glb'),*OUT.glob('sealed-*'),*OUT.glob('sculpted-*'),*OUT.glob('rose-atlas.webp'),*OUT.glob('custodian-face.webp')])]
    (ROOT/'docs/chapel-monumental-assets.json').write_text(json.dumps(manifest,indent=2)+'\n');print(json.dumps(manifest,indent=2))
