# LE BRACCIA DIETRO LA MASCHERA: mano dettagliata di wall_hand.glb + avambraccio, gomito e braccio con le sezioni di un braccio vero (braccio.npz, da MakeHuman CC0),
# su cui si scolpiscono tendini, vene, capo dell'ulna e olecrano. Esce assets/models/mask_arm.glb (due livelli) e assets/tex/mask_arm_{c,n}.webp
# Uso: python3 tools/mask-arms/build.py [--no-tex]
import sys,os,json,struct,numpy as np
from scipy import ndimage as nd
from PIL import Image
HERE=os.path.dirname(os.path.abspath(__file__));OUT=os.path.join(HERE,'..','..','assets','')
unit=lambda v:v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12);sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1));rad=np.radians
LEN,FAT=1.13,1.05   # un po' piu' lungo e magro del normale
A=np.load(os.path.join(HERE,'braccio.npz'));LF,LU=float(A['Lf'])*LEN,float(A['Lu'])*LEN;POST=float(A['post']);CUT=LF+LU*.90

# --- la mano
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
b=open(OUT+'models/wall_hand.glb','rb').read();n=struct.unpack('<I',b[12:16])[0];J=json.loads(b[20:20+n]);bn=b[28+n:]
def rd(i):
    a=J['accessors'][i];v=J['bufferViews'][a['bufferView']];c=NC[a['type']];return np.frombuffer(bn,CT[a['componentType']],a['count']*c,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(a['count'],c).copy()
names=[J['nodes'][k]['name'] for k in J['skins'][0]['joints']];BIND=np.linalg.inv(rd(J['skins'][0]['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1));wrist=BIND[1,:3,3]
axis=unit(np.array([.17,1,0]));dors=unit(np.array([1.,0,0])-axis*axis[0]);lat=np.cross(axis,dors);lat*=np.sign((BIND[names.index('index1'),:3,3]-BIND[names.index('pinky1'),:3,3])@lat)
def hand(name):
    p=next(m for m in J['meshes'] if m['name']==name)['primitives'][0];g={k:rd(v) for k,v in p['attributes'].items()};T=rd(p['indices']).reshape(-1,3).astype(int);U=g['TEXCOORD_0']/65535.
    T=T[~((U[T][:,:,0]<.392)&(U[T][:,:,1]<.292)).all(1)];use=np.unique(T);m=np.zeros(len(U),int);m[use]=np.arange(len(use));T=m[T];P=g['POSITION'][use].astype(float);N=g['NORMAL'][use].astype(float);W=g['WEIGHTS_0'][use]/255.;B=np.zeros((len(use),len(names)));np.add.at(B,(np.arange(len(use))[:,None],g['JOINTS_0'][use].astype(int)),W)
    key=np.unique(np.round(P*1e5).astype(int),axis=0,return_inverse=True)[1].ravel();H=key[T];E={(int(a),int(b)) for t in H for a,b in((t[0],t[1]),(t[1],t[2]),(t[2],t[0]))};nx={b:a for a,b in E if(b,a)not in E};L=[min(nx)]
    while nx[L[-1]]!=L[0]:L.append(nx[L[-1]])
    first={int(k):i for i,k in reversed(list(enumerate(key)))};return P,N,U[use],B,T,np.array([first[k] for k in L]),key

# --- rilievo del braccio, in metri: s = distanza dal polso, t = angolo (0 dorso, 90 pollice, 180 palmo, -90 mignolo)
wrap=lambda a:np.mod(a+np.pi,2*np.pi)-np.pi
def radius(s,t):
    r=np.pad(A['r'].astype(float),((0,0),(3,3)),mode='wrap');r=nd.gaussian_filter1d(r,1.6,axis=0,mode='nearest');n_=A['r'].shape[1];i=(s/LEN-A['s'][0])/(A['s'][1]-A['s'][0]);j=np.mod(t,2*np.pi)/(2*np.pi)*n_+3;R=nd.map_coordinates(r,[i,j],order=1,mode='nearest')*FAT
    return R*(1-.10*sm(LF+.03,LF+.10,s)*1.)*(1-.05*np.exp(-((s-.10)/.06)**2))
def line(s,t,pts,w,R):   # distanza da una linea che passa per i punti (s,gradi)
    pts=np.array(pts,float);c=np.interp(s,pts[:,0],np.unwrap(rad(pts[:,1])));sl=np.gradient(np.interp(np.linspace(pts[0,0],pts[-1,0],200),pts[:,0],np.unwrap(rad(pts[:,1]))));k=1/np.sqrt(1+(R*np.interp(s,np.linspace(pts[0,0],pts[-1,0],200),sl/((pts[-1,0]-pts[0,0])/199)))**2);d=wrap(t-c)*R*k;on=sm(pts[0,0]-w*2,pts[0,0]+w*2,s)*(1-sm(pts[-1,0]-w*2,pts[-1,0]+w*2,s));return d/w,on
PD=np.degrees(POST);AN=PD+180
VEINS=[([(.0,40),(.05,62),(.10,75),(.16,100),(LF-.01,118),(LF+.06,AN-12+40)],1.9,1.15),([(.0,-20),(.04,-32),(.09,-25),(.15,-45),(.21,-70)],1.7,1.0),([(.04,-32),(.07,-8),(.12,10),(.17,38),(.21,52)],1.4,.8),([(.02,170),(.06,185),(.11,172),(.17,150),(LF,AN+14)],1.6,.8),
  ([(.10,75),(.125,52),(.16,30),(.20,20)],1.2,.7),([(.06,185),(.10,212),(.16,222),(LF-.02,AN+62),(LF+.08,AN+50)],1.6,.85),([(LF-.02,AN+14),(LF+.03,AN+30),(LF+.10,AN+38),(LF+.2,AN+34)],1.9,.9),([(LF-.01,118),(LF+.05,AN-40),(LF+.12,AN-52),(LF+.22,AN-48)],2.1,1.1)]
def relief(s,t):
    R=radius(s,t);g=lambda x:np.exp(-x*x);big=np.zeros_like(R);fine=np.zeros_like(R);vein=np.zeros_like(R);ten=np.zeros_like(R)
    dist=lambda s0,a:np.hypot(s-s0,wrap(t-rad(a))*R)
    # ossa: capo dell'ulna, stiloide del radio, cresta dell'ulna fino all'olecrano, epicondili
    big+=.0042*g(dist(.017,-48)/.0095)+.0018*g(dist(.010,88)/.011);q,on=line(s,t,[(.02,-50),(.10,-66),(LF-.02,PD)],.0055,R);big+=on*(.0016*g(q)-.0014*g((np.abs(q)-2.3)/1.1))
    big+=.0058*g(dist(LF+.002,PD)/.0135)-.0020*g((dist(LF+.004,PD)-.026)/.009)+.0040*g(dist(LF+.012,PD+80)/.0125)+.0045*g(dist(LF+.014,PD-82)/.0125);big-=.0045*g(dist(LF-.002,AN)/.021)
    # tendini: flessori sul lato del palmo, estensori sul dorso
    for pts,w,h in(([(-.005,176),(.05,178),(.125,176)],.0027,.0026),([(-.005,154),(.05,152),(.13,146)],.0030,.0024),([(.0,214),(.06,212),(.13,212)],.0032,.0018),([(-.01,12),(.04,10),(.10,6)],.0024,.0013),([(-.01,34),(.04,36),(.09,42)],.0024,.0014),([(-.01,-14),(.05,-16),(.10,-18)],.0022,.0011),([(-.01,66),(.035,58),(.075,48)],.0028,.0016)):
        q,on=line(s,t,pts,w,R);v=on*g(q);ten=np.maximum(ten,v);big+=h*(v-.55*on*g((np.abs(q)-2.)/1.))
    # solchi tra i muscoli
    for pts,w,h in(([(.07,122),(.14,126),(LF-.02,AN-14)],.0055,.0034),([(.08,-34),(.15,-30),(LF-.02,PD+58)],.0045,.0024),([(.08,42),(.15,60),(LF-.01,PD+118)],.0045,.0022),([(.09,196),(.17,206),(LF-.02,AN+40)],.0050,.0022),([(LF+.03,AN-78),(LF+.12,AN-74),(CUT,AN-70)],.0070,.0040),([(LF+.03,AN+72),(LF+.12,AN+76),(CUT,AN+80)],.0070,.0040),([(LF+.05,PD+4),(LF+.12,PD+10),(CUT,PD+12)],.0060,.0024)):
        q,on=line(s,t,pts,w,R);big-=h*on*g(q)
    big+=.0030*g(dist(LF+.10,AN)/.05)
    rv=np.random.default_rng(4)
    for pts,w,h in VEINS:
        wob=nd.gaussian_filter1d(rv.standard_normal(400),14);wob=wob/wob.std()*.0022;q,on=line(s,t+np.interp(s,np.linspace(-.02,CUT,400),wob)/R,pts,w*1e-3,R);v=on*g(q);vein=np.maximum(vein,v*h);
    fine+=.00115*vein
    # pieghe del polso e del gomito
    pal=sm(.35,-.35,np.cos(t))
    for s0,h in((.002,.0009),(.0085,.0011),(.0135,.0005)):fine-=h*pal*g((s-s0-.002*np.cos((t-np.pi)*2)-.0008*np.sin(t*7))/.0010)
    ant=np.clip(np.cos(t-rad(AN)),0,1)
    for s0,h in((LF-.006,.0013),(LF+.005,.0009)):fine-=h*sm(.25,.7,ant)*g((s-s0-.006*(1-ant)*(1 if s0>LF else -1))/.0013)
    pos_=np.clip(np.cos(t-rad(PD)),0,1)
    for k in range(-4,5):fine-=.0005*sm(.75,.95,pos_)*g((s-LF-k*.0052-.0014*np.sin(t*9+k))/.0009)
    return R,big,fine,vein,ten
SEAM=(0,)
def arm(P,N,B,loop,ns):   # anelli dal bordo della mano in su; stesse colonne del bordo
    c0=P[loop].mean(0);s0=(c0-wrist)@axis;q=P[loop]-c0;h=q@axis;x,y=q@dors,q@lat;t=np.unwrap(np.arctan2(y,x));r0=np.hypot(x,y);n=len(loop);t=np.r_[t,t[0]+np.sign(t[-1]-t[0])*2*np.pi];r0=np.r_[r0,r0[0]];h=np.r_[h,h[0]]
    # le colonne si distribuiscono da sole lungo la circonferenza, dopo qualche centimetro
    even=t[0]+np.sign(t[-1]-t[0])*np.arange(n+1)/n*2*np.pi;ss=np.linspace(0,1,ns)**1.12*(CUT-s0);V=[];S=[];TT=[]
    # raggio in bassa frequenza: quello che la griglia non regge va nella mappa del rilievo
    for s in ss:
        k=sm(.01,.06,s);th=t*(1-k)+even*k;sv=s0+s+h*(1-sm(0,.045,s));R,big,fine,_,_=relief(sv,th);R0,b0,_,_,_=relief(s0+h,th);r=R+big+fine*.7;m=sm(0,.055,s);r=r*m+(1-m)*(r0+(r-(R0+b0))*sm(0,.012,s));V.append(c0+axis*(sv-s0)[:,None]+(dors*(np.cos(th)*r)[:,None])+(lat*(np.sin(th)*r)[:,None]));S.append(sv);TT.append(th)
    V=np.array(V);S=np.array(S);TT=np.array(TT);nr,nc=S.shape;ix=np.arange(nr*nc).reshape(nr,nc);a,b,c,d=ix[:-1,:-1].ravel(),ix[:-1,1:].ravel(),ix[1:,:-1].ravel(),ix[1:,1:].ravel();T=np.r_[np.c_[a,b,c],np.c_[b,d,c]]
    fa=np.cross(V.reshape(-1,3)[T[:,1]]-V.reshape(-1,3)[T[:,0]],V.reshape(-1,3)[T[:,2]]-V.reshape(-1,3)[T[:,0]]);cen=V.reshape(-1,3)[T].mean(1);o=cen-c0;o-=np.outer(o@axis,axis)
    if np.median((fa*o).sum(1))<0:T=T[:,[0,2,1]]
    Q=V.reshape(-1,3);NN=np.zeros_like(Q);fa=np.cross(Q[T[:,1]]-Q[T[:,0]],Q[T[:,2]]-Q[T[:,0]])
    for i in range(3):np.add.at(NN,T[:,i],fa)
    NN=NN.reshape(nr,nc,3);e=NN[:,0]+NN[:,-1];NN[:,0]=NN[:,-1]=e;NN=unit(NN);s_=np.arange(nr);k=sm(0,.02,ss)[:,None,None];NN=unit(NN*k+np.r_[N[loop],N[loop[:1]]][None]*(1-k))
    TT=TT*np.sign(TT[0,-1]-TT[0,0]);sg=np.sign(even[-1]-even[0]);UV=np.stack([(S+.02)/(CUT+.02),(TT*1.-TT[:,:1]*0)/(2*np.pi)],-1);UV[...,1]-=np.floor(UV[:,:1,1].min())
    # pesi: upper, fore, twist, wrist
    f=S.ravel();w=np.zeros((len(f),len(BN)));up=sm(LF-.030,LF+.034,f);tw=np.clip((LF*.88-f)/(LF*.88-.045),0,1);wr=1-sm(-.028,.022,f)
    w[:,0]=up;w[:,1]=(1-up)*(1-tw);w[:,2]=(1-up)*tw*(1-wr);w[:,3]=(1-up)*tw*wr;return Q,NN.reshape(-1,3),UV.reshape(-1,2),w,T,sg

# --- scheletro: upper -> fore -> twist -> wrist -> dita. Y lungo l'osso verso le dita, Z verso il dorso
FR=np.stack([np.cross(-axis,dors),-axis,dors],1);BN=['upper','fore','twist']+names[1:];mk=lambda o:np.r_[np.c_[FR,o],[[0,0,0,1]]]
G=[mk(wrist+axis*(LF+LU)),mk(wrist+axis*LF),mk(wrist+axis*LF*.5)]+[BIND[i] for i in range(1,len(names))]
par=[-1,0,1,2]+[None]*(len(BN)-4)
for i,nm in enumerate(BN):
    if i>3:par[i]=3 if nm[-1]=='1' else i-1
latS=float(np.sign(np.cross(-axis,dors)@lat));print('avambraccio',LF,'braccio',LU,'taglio',CUT,'lato pollice = ',latS,'* X;  gomito a',PD)

# --- pelle: foto di pelle senza giunte (coro_pelle.webp), colore della mano al bordo, vene e tendini
TW,TH=1024,512
def tex():
    s=(np.arange(TW)+.5)/TW*(CUT+.02)-.02;t=(np.arange(TH)+.5)/TH*2*np.pi*SG;S,T=np.meshgrid(s,t);R,big,fine,vein,ten=relief(S,T);wr=lambda a,k:nd.gaussian_filter(a,k,mode=('wrap','nearest'))
    sk=np.asarray(Image.open(OUT+'tex/coro_pelle.webp').convert('RGB')).astype(float)/255;px=.17/512;c=np.stack([nd.map_coordinates(sk[...,i],[np.mod(np.arange(TH)*(512*1/TH),512)[:,None]+S*0,(S/px)%512],order=1,mode='grid-wrap') for i in range(3)],-1);L=c@np.array([.3,.59,.11])
    hc=np.asarray(Image.open(OUT+'tex/wall_hand_c.webp').convert('RGB')).astype(float)/255;edge=np.stack([nd.map_coordinates(hc[...,i],[HU[:,1]*1024-.5,HU[:,0]*1024-.5],order=1) for i in range(3)],1);print('colore al bordo',edge.mean(0));o=np.argsort(np.mod(HT,2*np.pi));tt=np.mod(HT,2*np.pi)[o];eg=np.stack([np.interp(np.mod(t,2*np.pi),tt,edge[o,i],period=2*np.pi) for i in range(3)],1);eg=nd.gaussian_filter1d(eg,14,axis=0,mode='wrap')
    c=c/c.mean((0,1));tone=edge.mean(0);k=(1-sm(.02,.09,s))[None,:,None];c=c**1.15*(eg[:,None]*k+tone*np.array([.98,1.,1.0])*(1-k))
    rg=np.random.default_rng(8);fog=lambda a,b,g:(lambda q:q/q.std()*g)(wr(rg.standard_normal((TH,TW)),(a,b)));c*=(1+fog(26,34,.07)+fog(9,12,.04))[...,None];rd_=fog(20,28,.030)[...,None];c=c+rd_*np.array([1.,-.4,-.4])
    hb=nd.gaussian_filter(big,(3,3),mode=('wrap','nearest'));cav=np.clip((wr(hb,7)-hb)/.0011,-1,1);c*=(1-.20*np.clip(cav,0,1)+.09*np.clip(-cav,0,1))[...,None]
    v=wr(vein,1.6);c=c-v[...,None]*np.array([.105,.060,.030]);cr=np.clip(-(fine-.00115*vein)/.0011,0,1);c*=(1-.34*wr(cr,.8))[...,None]
    red=np.exp(-(np.hypot(S-LF,(np.mod(T-POST+np.pi,2*np.pi)-np.pi)*R)/.024)**2)+.6*np.exp(-(np.hypot(S-.017,(np.mod(T+rad(48)+np.pi,2*np.pi)-np.pi)*R)/.013)**2);c=c*(1-red[...,None]*np.array([.06,.20,.20]))
    gr=np.clip(fog(5,7,1)*.5+fog(16,20,1)*.6-.95,0,1)[...,None];c=c*(1-gr*.45)+np.array([.18,.155,.135])*gr*.2
    h=fine*1.0+(big-wr(big,(4,5)))+.00022*np.clip((L-wr(L,5))/.05,-1.5,1.5);dv=2*np.pi*R/TH;du=(CUT+.02)/TW;gx=np.gradient(h,axis=1)/du;gy=(np.roll(h,-1,0)-np.roll(h,1,0))/2/dv;nm=unit(np.stack([-gx*1.25,-gy*1.25,np.ones_like(h)],-1))
    fl=sm(-.004,.016,s)[None,:,None];nm=unit(nm*fl+np.array([0,0,1.])*(1-fl));return np.clip(c,0,1),nm

bufs=[];views=[];accs=[]
def acc(a,ct,ty,target=None,norm=False,mm=False):
    b=a.tobytes();b+=b'\0'*(-len(b)%4);views.append({'buffer':0,'byteOffset':sum(map(len,bufs)),'byteLength':len(b),**({'target':target} if target else {})});bufs.append(b);x={'bufferView':len(views)-1,'componentType':ct,'count':len(a),'type':ty}
    if norm:x['normalized']=True
    if mm:x['min']=a.min(0).tolist();x['max']=a.max(0).tolist()
    accs.append(x);return len(accs)-1
def prim(P,N,U,B,T,mat):
    o=np.argsort(-B,1)[:,:4];w=np.take_along_axis(B,o,1);w/=w.sum(1,keepdims=True);w=np.round(w*255).astype(int);w[:,0]+=255-w.sum(1);u=acc(np.round(U*65535).astype(np.uint16),5123,'VEC2',34962,True) if mat==0 else acc(U.astype(np.float32),5126,'VEC2',34962)
    return{'attributes':{'POSITION':acc(P.astype(np.float32),5126,'VEC3',34962,mm=True),'NORMAL':acc(N.astype(np.float32),5126,'VEC3',34962),'TEXCOORD_0':u,'JOINTS_0':acc(o.astype(np.uint8),5121,'VEC4',34962),'WEIGHTS_0':acc(w.astype(np.uint8),5121,'VEC4',34962,True)},'indices':acc(T.reshape(-1).astype(np.uint16),5123,'SCALAR',34963),'material':mat}
meshes=[]
for lod,src,ns in(('vicina','mano-vicina',84),('lontana','mano-lontana',44)):
    P,N,U,B0,T,loop,key=hand(src);B=np.zeros((len(P),len(BN)));B[:,2]=B0[:,0];B[:,3:]=B0[:,1:]
    f=(P-wrist)@axis;t=sm(-.028,.022,f);w=B[:,2]+B[:,3];B[:,2]=w*t;B[:,3]=w*(1-t)
    Qa,Na,Ua,Ba,Ta,SG=arm(P,N,B,loop,ns)
    if lod=='vicina':
        q=P[loop]-P[loop].mean(0);HT=np.arctan2(q@lat,q@dors);ce=U[loop];inn=np.array([U[T[(key[T]==key[i]).any(1)]].reshape(-1,2).mean(0) for i in loop]);HU=ce+unit(inn-ce)*.012
    print(lod,'mano',len(T),'braccio',len(Ta),'triangoli; vertici',len(P),len(Qa));meshes+=[{'name':'mano-'+lod,'primitives':[prim(P,N,U,B,T,0)]},{'name':'braccio-'+lod,'primitives':[prim(Qa,Na,Ua,Ba,Ta,1)]}]
if '--no-tex' not in sys.argv:
    c,nm=tex();Image.fromarray((c*255).round().astype(np.uint8)).save(OUT+'tex/mask_arm_c.webp',quality=86,method=6);Image.fromarray(((nm*.5+.5)*255).round().astype(np.uint8)).save(OUT+'tex/mask_arm_n.webp',quality=86,method=6)
from scipy.spatial.transform import Rotation as Ro
nodes=[{'name':'braccio','children':[1,2,3,4,5]}]+[{'name':m['name'],'mesh':i,'skin':0} for i,m in enumerate(meshes)]
for i in range(len(BN)):
    l=G[i] if par[i]<0 else np.linalg.inv(G[par[i]])@G[i];nodes.append({'name':BN[i],'translation':l[:3,3].tolist(),'rotation':Ro.from_matrix(l[:3,:3]).as_quat().tolist()});ch=[k+5 for k in range(len(BN)) if par[k]==i]
    if ch:nodes[-1]['children']=ch
ib=acc(np.array([np.linalg.inv(M).T for M in G],np.float32).reshape(-1,16),5126,'MAT4')
js={'asset':{'version':'2.0','generator':'tools/mask-arms/build.py','copyright':'mano: webxr-input-profiles generic-hand, MIT (c) 2019 Amazon; braccio: sezioni da MakeHuman base mesh, CC0'},'scene':0,'scenes':[{'nodes':[0],'extras':{'fore':LF,'upper':LU,'post':POST,'side':latS}}],'nodes':nodes,'meshes':meshes,'skins':[{'joints':list(range(5,5+len(BN))),'skeleton':5,'inverseBindMatrices':ib}],'materials':[{'name':'pelle-mano'},{'name':'pelle-braccio'}],'accessors':accs,'bufferViews':views,'buffers':[{'byteLength':sum(map(len,bufs))}]}
j=json.dumps(js,separators=(',',':')).encode();j+=b' '*(-len(j)%4);bb=b''.join(bufs);open(OUT+'models/mask_arm.glb','wb').write(struct.pack('<III',0x46546C67,2,28+len(j)+len(bb))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(bb),0x4E4942)+bb)
for f in('models/mask_arm.glb','tex/mask_arm_c.webp','tex/mask_arm_n.webp'):print(f,os.path.getsize(OUT+f)//1024,'KB')
if '--vedi' in sys.argv:
    sys.path.insert(0,sys.argv[-1]);from mh import render
    a=[(Qa,Ta)];P,N,U,B0,T,loop,key=hand('mano-vicina');Q,_,_,_,Ta,_=arm(P,N,B0,loop,84);V=np.r_[P,Q];TT=np.r_[T,Ta+len(P)];c=wrist+axis*.14
    im=np.vstack([render(V,TT,v,np.cross(v,axis),(1500,300),2100,c,light=(.1,.8,.45)) for v in(dors,lat,-dors,-lat)]);Image.fromarray((np.clip(im,0,1)**.8*255).astype('uint8')).save(sys.argv[-1]+'/arm.png')
