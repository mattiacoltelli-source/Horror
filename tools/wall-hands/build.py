# LE MANI DEL MURO: costruisce assets/models/wall_hand.glb (due livelli di dettaglio, 17 ossa) e assets/tex/wall_hand_{c,n}.webp
# Base: mano destra generica WebXR (MIT, wall-hands-src/LICENSE-webxr-input-profiles.md); pelle: foto in wall-hands-src. Uso: python3 tools/wall-hands/build.py
import json,struct,os,sys,numpy as np
from scipy import ndimage as nd
from PIL import Image
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from landmarks import d,P,J,NM,W,fd,fp,SRC
OUT=os.path.join(SRC,'..','..','assets','');TEX=1024
unit=lambda v:v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12);sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))

# --- scheletro: braccio -> polso -> dita (3 ossa ciascuna); i metacarpi di indice..mignolo restano col polso
wrist=J[0];axis=unit(np.array([.17,1.,.0]));names=['arm','wrist'];pos=[wrist+axis*.09,wrist];par=[-1,0];tipOf=[wrist,J[11]]
remap=np.ones(25,int)
for f,b in{'thumb':[1,2,3,4],'index':[6,7,8,9],'middle':[11,12,13,14],'ring':[16,17,18,19],'pinky':[21,22,23,24]}.items():
    for i in range(3):names.append(f+str(i+1));pos.append(J[b[i]]);par.append(1 if i==0 else len(names)-2);tipOf.append(J[b[i+1]]);remap[b[i]]=len(names)-1
    remap[b[3]]=len(names)-1
pos=np.array(pos);tipOf=np.array(tipOf);nb=len(names);BW=np.zeros((len(P),nb))
for k in range(25):BW[:,remap[k]]+=W[:,k]
dorsal={'thumb':[.55,0,-.83],'index':[.99,0,-.13],'middle':[1,0,0],'ring':[.985,0,.17],'pinky':[.95,0,.31]}
frames=[]   # colonne X (asse di flessione), Y (lungo l'osso), Z (verso il dorso)
for i,n in enumerate(names):
    y=unit(tipOf[i]-pos[i]);z=np.array(dorsal.get(n[:-1],[1,0,0]),float);z=unit(z-y*(z@y));frames.append(np.stack([np.cross(y,z),y,z],1))

# --- topologia: vertici saldati, angoli con uv; via il tappo del polso
key=np.round(P*1e5).astype(int);_,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);inv=inv.ravel()
V=P[first];B=BW[first];T0=inv[d['I']];U0=d['TEXCOORD_0'][d['I']].astype(float)
keep=~((U0[:,:,0]<.32)&(U0[:,:,1]<.25)).all(1);T0=T0[keep];U0=U0[keep]
# avambraccio: il bordo aperto del polso si estrude in 6 anelli
E={}
for t in T0:
    for a,b in((0,1),(1,2),(2,0)):E[(t[a],t[b])]=1
nx={b:a for(a,b)in E if(b,a)not in E};start=max(nx,key=lambda i:-V[i][0]*0+V[i][2]);loop=[start]
while nx[loop[-1]]!=start:loop.append(nx[loop[-1]])
R=V[loop];c0=R.mean(0);n=len(loop);print('anello polso',n,'braccio');L=[.012,.032,.065,.12,.20,.30]
off=R-c0;flat=off-np.outer(off@axis,axis);arc=np.r_[0,np.cumsum(np.linalg.norm(np.roll(R,-1,0)-R,axis=1))];arc/=arc[-1]
rings=[np.array(loop)];zlen=[0]
for s in L:
    g=sm(0,.16,s);k=np.array([1+.30*g,1,1+.24*g]);keepTilt=max(0,1-s/.05);v=c0+axis*(s+.004)+flat*k+np.outer(off@axis,axis)*keepTilt
    rings.append(np.arange(len(V),len(V)+n));V=np.r_[V,v];w=np.zeros((n,nb));w[:,0]=1;B=np.r_[B,w];zlen.append(s)
nT=[];nU=[];uva=lambda r,k:[.012+.375*(zlen[r]/L[-1]),.012+.275*arc[k]]
for r in range(len(rings)-1):
    for k in range(n):
        a,b,c,e=rings[r][k],rings[r][(k+1)%n],rings[r+1][k],rings[r+1][(k+1)%n];nT+=[[a,b,c],[b,e,c]];nU+=[[uva(r,k),uva(r,k+1),uva(r+1,k)],[uva(r,k+1),uva(r+1,k+1),uva(r+1,k)]]
T1=np.r_[T0,np.array(nT)];U1=np.r_[U0,np.array(nU)]
fa=unit(np.cross(V[T1[:,1]]-V[T1[:,0]],V[T1[:,2]]-V[T1[:,0]]));k=len(T0);out=(fa[k:]*(V[T1[k:]].mean(1)-(c0+np.outer((V[T1[k:]].mean(1)-c0)@axis,axis)))).sum(1)
if np.median(out)<0:T1[k:]=T1[k:][:,[0,2,1]];U1[k:]=U1[k:][:,[0,2,1]]
t=sm(-.028,.022,(V-wrist)@axis);w=B[:,1]+B[:,0];B[:,0]=w*t;B[:,1]=w*(1-t)   # il polso si piega su 5 cm, senza spigolo

def normals(V,T):
    f=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]);o=np.zeros_like(V)
    for i in range(3):np.add.at(o,T[:,i],f)
    return unit(o)
def subdivide(V,B,T,U):   # Loop
    N=len(V);ed=np.sort(np.r_[T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]],1);opp=np.r_[T[:,2],T[:,0],T[:,1]];ue,ix,ct=np.unique(ed,axis=0,return_inverse=True,return_counts=True);ix=ix.ravel()
    so=np.zeros((len(ue),3));np.add.at(so,ix,V[opp]);inn=ct==2;m=(V[ue[:,0]]+V[ue[:,1]])/2;ev=np.where(inn[:,None],m*.75+so/8,m)
    nbS=np.zeros_like(V);cnt=np.zeros(N);np.add.at(nbS,ue[:,0],V[ue[:,1]]);np.add.at(nbS,ue[:,1],V[ue[:,0]]);np.add.at(cnt,ue.ravel(),1);be=np.where(cnt==3,3/16,3/(8*np.maximum(cnt,1)))
    v=V*(1-cnt*be)[:,None]+nbS*be[:,None];bd=np.unique(ue[~inn]);bs=np.zeros_like(V)
    np.add.at(bs,ue[~inn][:,0],V[ue[~inn][:,1]]);np.add.at(bs,ue[~inn][:,1],V[ue[~inn][:,0]]);v[bd]=V[bd]*.75+bs[bd]/8
    eb=(B[ue[:,0]]+B[ue[:,1]])/2;k=len(T);a,b,c=(ix[:k]+N,ix[k:2*k]+N,ix[2*k:]+N);m=[(U[:,0]+U[:,1])/2,(U[:,1]+U[:,2])/2,(U[:,2]+U[:,0])/2]
    nT=np.r_[np.stack([T[:,0],a,c],1),np.stack([a,T[:,1],b],1),np.stack([c,b,T[:,2]],1),np.stack([a,b,c],1)];nU=np.r_[np.stack([U[:,0],m[0],m[2]],1),np.stack([m[0],U[:,1],m[1]],1),np.stack([m[2],m[1],U[:,2]],1),np.stack(m,1)]
    return np.r_[v,ev],np.r_[B,eb],nT,nU
def sculpt(V,T,B):   # mano ossuta: nocche larghe, falangi scavate, tendini sul dorso
    N=normals(V,T);h=np.zeros(len(V));g=lambda x,s:np.exp(-(x/s)**2);up=np.clip(N@np.array([1.,0,0]),0,1)
    for i,nm in enumerate(names):
        if i<2:continue
        F=frames[i];l=np.linalg.norm(tipOf[i]-pos[i]);r=(V-pos[i])@F;own=B[:,i]+(B[:,par[i]] if par[i]>1 else 0)
        zz=np.clip((N@F)[:,2],0,1)
        if nm[-1] in'23':h+=own*g(r[:,1],.0065)*(.0009*zz+.0005)
        if nm[-1] in'12' and nm[:-1]!='thumb':h-=own*g(r[:,1]-l*.52,l*.26)*.0007
        if nm[-1]=='1' and nm[:-1]!='thumb':
            h+=g(np.linalg.norm(r[:,:2],axis=1),.0085)*zz*.0022   # nocca
            a=pos[i];b=wrist+np.array([.012,-.012,(a[2]-wrist[2])*.35]);s=np.clip((V-a)@(b-a)/((b-a)@(b-a)),0,1);dd=(V-a-np.outer(s,b-a));dist=np.hypot(dd[:,2],dd[:,1]);h+=g(dist,.0032)*up*.0016*np.sin(np.pi*np.clip(s*.9+.1,0,1));h-=g(dist-.0095,.004)*up*.0009*np.sin(np.pi*s)
    return V+N*h[:,None]

# --- pelle dalle foto
def photo(name,box,sig,skin,er):
    im=np.asarray(Image.open(SRC+name).convert('RGB')).astype(float)[box[1]:box[3],box[0]:box[2]]/255;L=im@np.array([.3,.59,.11]);m=(L>skin[0])&(im[...,0]-im[...,2]>skin[1]);m=nd.binary_opening(m,iterations=2);lb,k=nd.label(m);m=lb==1+np.argmax(nd.sum(m,lb,range(1,k+1)));m=nd.binary_erosion(nd.binary_fill_holes(m),iterations=er)
    mf=m.astype(float);bl=lambda a,s:nd.gaussian_filter(a*mf,s)/(nd.gaussian_filter(mf,s)+1e-4);ill=.65*bl(L,sig)+.35*bl(L,sig*3);k=(.56/np.maximum(ill,.06))**.95;out=np.clip(im*k[...,None],0,1.3);return out,mf,np.array(box[:2])
def samp(ph,q):
    im,m,o=ph;c=[q[:,1]-o[1],q[:,0]-o[0]];return np.stack([nd.map_coordinates(im[...,i],c,order=1,mode='nearest') for i in range(3)],1),nd.map_coordinates(m,c,order=1,mode='constant')
dorso=photo('dorso.jpg',(255,170,1040,760),15,(.18,.045),3);palmo=photo('palmo.jpg',(680,205,975,530),6,(.17,.045),1);polso=photo('polso.jpg',(400,200,1152,780),26,(.2,.04),6)
def bake(V,T,U):
    N=normals(V,T);pp=np.zeros((TEX,TEX,3));pn=np.zeros((TEX,TEX,3));cov=np.zeros((TEX,TEX),bool);arm=np.zeros((TEX,TEX),bool);uvp=np.zeros((TEX,TEX,2))
    for t,u in zip(T,U):
        q=u*TEX-.5;lo=np.floor(q.min(0)).astype(int)-1;hi=np.ceil(q.max(0)).astype(int)+2;X,Y=np.meshgrid(np.arange(max(0,lo[0]),min(TEX,hi[0])),np.arange(max(0,lo[1]),min(TEX,hi[1])));D=(q[1]-q[0])[0]*(q[2]-q[0])[1]-(q[2]-q[0])[0]*(q[1]-q[0])[1]
        if abs(D)<1e-9:continue
        b=((X-q[0,0])*(q[2]-q[0])[1]-(q[2]-q[0])[0]*(Y-q[0,1]))/D;c=((q[1]-q[0])[0]*(Y-q[0,1])-(X-q[0,0])*(q[1]-q[0])[1])/D;m=(b>=-.02)&(c>=-.02)&(b+c<=1.02);y,x=Y[m],X[m];w=np.stack([1-b-c,b,c],-1)[m]
        pp[y,x]=w@V[t];pn[y,x]=w@N[t];cov[y,x]=True;arm[y,x]=u[:,0].max()<.39 and u[:,1].max()<.292
    y,x=np.nonzero(cov);p=pp[y,x];nn=unit(pn[y,x]);a=arm[y,x];Q=np.stack([p[:,2],-p[:,1]],1);col=np.zeros((len(p),3));ok=np.zeros(len(p))
    dors=np.where(a,sm(-.35,.35,nn[:,0]),0.);chart=x/TEX*0;   # nel foglio della mano: dorso o palmo secondo il pezzo
    side=np.zeros((TEX,TEX),bool);lab,k=nd.label(cov)
    for i in range(1,k+1):
        if (lab==i).sum()>2000:side[lab==i]=np.median(pn[lab==i][:,0])>0
    dors=np.where(a,dors,side[y,x]);Lw=(p-c0)@axis
    ca,ma=samp(dorso,fd(Q));cb,mb=samp(palmo,fp(Q))
    ref=lambda v,m:m-np.abs(np.mod(v,2*m)-m)   # avanti e indietro, senza cuciture
    s=np.clip(Lw,0,None);ang=(p-c0)[:,2]/np.maximum(.034+.02*sm(0,.16,s),.01)
    q1=np.stack([452-ref(s*2300,165),392+72*np.clip(ang,-1,1)],1);q2=np.stack([735-ref(s*2300,300),440-120*np.clip(ang,-1,1)],1);a1,m1=samp(dorso,q1);a2,m2=samp(polso,q2);ka=sm(-.004,.02,Lw)[:,None]
    # polso: dal foglio della mano all'avambraccio la foto cambia sfumando
    ca=ca*(1-ka)+a1*ka;ma=ma*(1-ka[:,0])+m1*ka[:,0];kb=sm(-.028,.004,Lw)[:,None];cb=cb*(1-kb)+a2*kb;mb=mb*(1-kb[:,0])+m2*kb[:,0]
    mean=lambda c,m:(c*(m>.9)[:,None]).sum(0)/max(1,(m>.9).sum());md,mp=mean(ca,ma*(dors>.5)),mean(cb,mb*(dors<.5));tone=np.array([.640,.535,.485]);ca=ca*(tone/md);cb=cb*(tone*np.array([1.03,.985,.97])/mp)
    col=ca*dors[:,None]+cb*(1-dors)[:,None];ok=ma*dors+mb*(1-dors)
    nail=np.zeros((TEX,TEX));rim=np.zeros((TEX,TEX));lun=np.zeros((TEX,TEX))   # unghie: placca, solco e lunula nel riferimento dell'ultima falange
    for i,nme in enumerate(names):
        if i<2 or nme[-1]!='3':continue
        F=frames[i];rr=(p-pos[i])@F;zz=(nn@F)[:,2];big=1.22 if nme=='thumb3' else .82 if nme=='pinky3' else 1.;end=rr[(np.linalg.norm(p-tipOf[i],axis=1)<.014)&(zz>0)][:,1].max();hw,hl=.0050*big,.0078*big;cy=end-hl*.93
        q=(np.abs(rr[:,0]/hw)**2.6+np.abs((rr[:,1]-cy)/hl)**2.6)**(1/2.6);on=(zz>.05)&(np.abs(rr[:,2])<.02)
        nail[y,x]=np.maximum(nail[y,x],np.where(on,1-sm(.86,.98,q),0));rim[y,x]=np.maximum(rim[y,x],np.where(on,np.exp(-((q-1.03)/.09)**2),0));lun[y,x]=np.maximum(lun[y,x],np.where(on,(1-sm(.7,1.,np.hypot(rr[:,0]/hw/.8,(rr[:,1]-cy+hl)/hl/.62))),0))
    im=np.zeros((TEX,TEX,3));mk=np.zeros((TEX,TEX));im[y,x]=col;mk[y,x]=(ok>.96)
    def fill(im,mk):   # riempie i buchi (bordi delle dita, fuori dai fogli) con la pelle vicina: piramide giu' e su, senza gradini
        lv=[(im*mk[...,None],mk)]
        while lv[-1][1].shape[0]>1:
            a,w=lv[-1];n=a.shape[0]//2;g=lambda q:q.reshape(n,2,n,2,-1).mean((1,3));w2=g(w)[...,0];a2=g(a);t=np.minimum(1,w2*4)/np.maximum(w2,1e-9);lv.append((a2*t[...,None],w2*t))
        o=lv[-1][0]/np.maximum(lv[-1][1],1e-9)[...,None]
        for a,w in lv[-2::-1]:
            up=np.stack([nd.zoom(o[...,i],2,order=1,mode='nearest',grid_mode=True) for i in range(3)],-1);o=a+up*(1-np.minimum(1,w))[...,None]
        return o
    mk=np.clip(nd.gaussian_filter(nd.binary_erosion(mk>.5,iterations=2).astype(float),1.6)*2-1,0,1)
    im=fill(im,mk);low=np.stack([nd.gaussian_filter(im[...,i],5) for i in range(3)],-1);pick=lambda uv:np.stack([nd.map_coordinates(low[...,i],[uv[:,1]*TEX-.5,uv[:,0]*TEX-.5],order=1) for i in range(3)],1)
    hu={};k0=len(T)-(len(rings)-1)*n*2*(len(T)//len(T1))   # colore dell'anello visto dalla mano: l'avambraccio parte da li'
    for t,u in zip(T0,U0):
        for a,b in zip(t,u):hu[a]=b
    H0=np.array([hu[v] for v in loop]);ce=np.array([U0[(T0==v).any(1)].reshape(-1,2).mean(0) for v in loop]);H0=H0+unit(ce-H0)*.008;A0=np.array([uva(0,k) for k in range(n)])+[.008,0];dlt=pick(H0)-pick(A0);dlt=np.r_[dlt,dlt[:1]]
    ay=np.arange(int(.300*TEX));ax=np.arange(int(.40*TEX));ar=np.clip(((ay+.5)/TEX-.012)/.275,0,1);dl=np.stack([np.interp(ar,arc,nd.gaussian_filter1d(dlt[:,i],.7,mode='nearest')) for i in range(3)],1);fall=1-sm(.0,.13,(ax+.5)/TEX-.012);im[:len(ay),:len(ax)]+=dl[:,None]*fall[None,:,None]
    N1=nd.gaussian_filter(nail,.8)[...,None];dn=np.clip(nd.gaussian_filter(np.random.default_rng(9).standard_normal((TEX,TEX)),2.5)*4,-1,1)[...,None];tn=(low*.5+np.array([.53,.45,.37])*.5)*(1+dn*.16);im=im*(1-N1*.8)+tn*N1*.8+np.array([.10,.09,.08])*(nd.gaussian_filter(lun*nail,1.5)[...,None]);R1=np.clip(nd.gaussian_filter(rim,.7),0,1)[...,None];im=im*(1-R1*np.array([.36,.42,.47]))
    rng=np.random.default_rng(5);L=im@np.array([.3,.59,.11])
    soft=nd.gaussian_filter(1-mk,2)[...,None];nz=nd.gaussian_filter(rng.standard_normal((TEX,TEX)),.8);nz2=nd.gaussian_filter(rng.standard_normal((TEX,TEX)),2.2)*3
    im*=1+((nz*.035+nz2*.03)[...,None])*(.45+.8*soft)
    big=nd.gaussian_filter(rng.standard_normal((TEX,TEX)),14)*30;gr=np.clip(big*.5+nd.gaussian_filter(rng.standard_normal((TEX,TEX)),4)*3-.12,0,1)[...,None];im=im*(1-gr*.50)+np.array([.20,.175,.15])*gr*.22   # polvere e sporco di muro
    g=(im@np.array([.3,.59,.11]))[...,None];im=g+(im-g)*.80;im=np.clip(im,0,1)
    L=im@np.array([.3,.59,.11]);H=(nd.gaussian_filter(L,.8)-nd.gaussian_filter(L,9))*1.0+.45*(nd.gaussian_filter(L,3)-nd.gaussian_filter(L,22));nb_=nd.gaussian_filter(nail,1.);H=np.clip(H,-.16,.16)*(1-.85*nb_)+.10*nb_-.13*nd.gaussian_filter(rim,1.2);H=H*np.clip(nd.gaussian_filter(cov.astype(float),2)*2-1,0,1);gy,gx=np.gradient(H);S=13.;nm=unit(np.stack([-gx*S,gy*S,np.ones_like(H)],-1))   # glTF/three: verde verso l'alto
    return im,nm,cov
if '--no-tex' not in sys.argv:
    col,nm,cov=bake(V,T1,U1);Image.fromarray((col*255).round().astype(np.uint8)).save(OUT+'tex/wall_hand_c.webp',quality=86,method=6);Image.fromarray(((nm*.5+.5)*255).round().astype(np.uint8)).save(OUT+'tex/wall_hand_n.webp',quality=84,method=6)

# --- glb
bufs=[];views=[];accs=[]
def acc(a,ct,ty,target=None,norm=False,mm=False):
    b=a.tobytes();b+=b'\0'*(-len(b)%4);views.append({'buffer':0,'byteOffset':sum(map(len,bufs)),'byteLength':len(b),**({'target':target} if target else {})});bufs.append(b);x={'bufferView':len(views)-1,'componentType':ct,'count':len(a),'type':ty}
    if norm:x['normalized']=True
    if mm:x['min']=a.min(0).tolist();x['max']=a.max(0).tolist()
    accs.append(x);return len(accs)-1
def mesh(name,V,B,T,U):
    N=normals(V,T);c=np.c_[T.reshape(-1),np.round(U.reshape(-1,2)*65535)].astype(np.int64);u,ix=np.unique(c,axis=0,return_inverse=True);ix=ix.ravel();vi=u[:,0]
    o=np.argsort(-B[vi],1)[:,:4];w=np.take_along_axis(B[vi],o,1);w/=w.sum(1,keepdims=True);w=np.round(w*255).astype(int);w[:,0]+=255-w.sum(1);n8=np.c_[np.round(N[vi]*127),np.zeros(len(vi))].astype(np.int8)
    p={'attributes':{'POSITION':acc(V[vi].astype(np.float32),5126,'VEC3',34962,mm=True),'TEXCOORD_0':acc(u[:,1:].astype(np.uint16),5123,'VEC2',34962,True),'JOINTS_0':acc(o.astype(np.uint8),5121,'VEC4',34962),'WEIGHTS_0':acc(w.astype(np.uint8),5121,'VEC4',34962,True)},'indices':acc(ix.astype(np.uint16),5123,'SCALAR',34963),'material':0}
    p['attributes']['NORMAL']=acc(n8[:,:3].copy() if False else np.c_[N[vi]].astype(np.float32),5126,'VEC3',34962);print(name,len(vi),'vertici',len(T),'triangoli');return{'name':name,'primitives':[p]}
Vh,Bh,Th,Uh=subdivide(V,B,T1,U1);lo=mesh('mano-lontana',sculpt(V,T1,B),B,T1,U1);hi=mesh('mano-vicina',sculpt(Vh,Th,Bh),Bh,Th,Uh)
def quat(M):
    from scipy.spatial.transform import Rotation as R;return R.from_matrix(M).as_quat().tolist()
G=[];nodes=[{'name':'mano','children':[1,2,3]},{'name':'mano-vicina','mesh':1,'skin':0},{'name':'mano-lontana','mesh':0,'skin':0}]
for i in range(nb):
    M=np.eye(4);M[:3,:3]=frames[i];M[:3,3]=pos[i];G.append(M);l=M if par[i]<0 else np.linalg.inv(G[par[i]])@M;nodes.append({'name':names[i],'translation':l[:3,3].tolist(),'rotation':quat(l[:3,:3])})
for i in range(nb):
    ch=[k+3 for k in range(nb) if par[k]==i]
    if ch:nodes[i+3]['children']=ch
ib=acc(np.array([np.linalg.inv(M).T for M in G],np.float32).reshape(nb,16),5126,'MAT4')
js={'asset':{'version':'2.0','generator':'tools/wall-hands/build.py','copyright':'mesh base: webxr-input-profiles generic-hand, MIT (c) 2019 Amazon'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':nodes,'meshes':[lo,hi],'skins':[{'joints':list(range(3,nb+3)),'skeleton':3,'inverseBindMatrices':ib}],'materials':[{'name':'pelle','pbrMetallicRoughness':{'metallicFactor':0,'roughnessFactor':.62}}],'accessors':accs,'bufferViews':views,'buffers':[{'byteLength':sum(map(len,bufs))}]}
j=json.dumps(js,separators=(',',':')).encode();j+=b' '*(-len(j)%4);b=b''.join(bufs);open(OUT+'models/wall_hand.glb','wb').write(struct.pack('<III',0x46546C67,2,28+len(j)+len(b))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(b),0x4E4942)+b)
for f in('models/wall_hand.glb','tex/wall_hand_c.webp','tex/wall_hand_n.webp'):print(f,os.path.getsize(OUT+f)//1024,'KB')
