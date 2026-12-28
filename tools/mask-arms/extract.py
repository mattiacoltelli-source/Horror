# Misura un braccio vero (MakeHuman, base mesh e target CC0 1.0) e ne salva le sezioni in braccio.npz: serve solo per rifare quel file.
# Uso: python3 tools/mask-arms/extract.py <cartella makehuman/data>
import sys,os,numpy as np
R=sys.argv[1]+'/';unit=lambda v:v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12)
V=[];F=[];g='';J={}
for l in open(R+'3dobjs/base.obj'):
    if l[:2]=='v ':V.append([float(x) for x in l.split()[1:4]])
    elif l[:2]=='g ':g=l.split()[1]
    elif l[:2]=='f ':
        f=[int(x.split('/')[0])-1 for x in l.split()[1:]]
        if g=='body':F+=[[f[0],f[i],f[i+1]] for i in range(1,len(f)-1)]
        elif g.startswith('joint-r-'):J.setdefault(g[8:],set()).update(f)
V=np.array(V);T=np.array(F)
for n,k in(('caucasian-male-old',.5),('caucasian-male-young',.5),('universal-male-young-maxmuscle-minweight',.55),('universal-male-old-maxmuscle-minweight',.45)):
    for l in open(R+'targets/macrodetails/'+n+'.target'):
        a=l.split()
        if a and l[0]!='#':V[int(a[0])]+=k*np.array([float(x) for x in a[1:4]])
P={k:V[sorted(v)].mean(0)*.1 for k,v in J.items()};V=V*.1;W,E,Sh=P['hand'],P['elbow'],P['shoulder']
Lf,Lu=np.linalg.norm(E-W),np.linalg.norm(Sh-E);a,b=(E-W)/Lf,(Sh-E)/Lu
lat=P['finger-2-1']-P['finger-5-1'];lat=unit(lat-a*(lat@a));fing=unit((P['finger-3-1']-W));dors=unit(np.cross(lat,a));dors*=np.sign(dors@(np.cross(P['finger-2-1']-W,P['finger-5-1']-W)))*1.
# verso del dorso: il pollice sta dalla parte del palmo
th=P['finger-1-3']-W;dors*=-np.sign(dors@th) if abs(dors@unit(th))>.05 else 1
post=unit(E-(W*Lu+Sh*Lf)/(Lu+Lf));ang=lambda d:np.degrees(np.arctan2(d@lat,d@dors))
print('avambraccio',Lf,'braccio',Lu,'piega',np.degrees(np.arccos(a@b)),'gomito a',ang(post),'gradi','medio-dorso',fing@dors,'pollice',ang(unit(th)))
C=V[T].mean(1);dd_=lambda p,q:(lambda t:np.linalg.norm(C-p-np.outer(t,q-p),axis=1))(np.clip((C-p)@(q-p)/((q-p)@(q-p)),-.2,1.1));tr=V[T][np.minimum(dd_(W,E),dd_(E,Sh))<.09];print('triangoli',len(tr));N=96;S=np.r_[np.arange(-.03,Lf+Lu*.95,.004)];th_=np.arange(N)/N*2*np.pi;out=[];fr=[dors,lat]
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def cast(o,D):   # primo incontro lungo ogni raggio
    e1=tr[:,1]-tr[:,0];e2=tr[:,2]-tr[:,0];r=[]
    for d in D:
        p=np.cross(d,e2);det=(e1*p).sum(1);ok=np.abs(det)>1e-14;inv=np.where(ok,1/np.where(ok,det,1),0);t0=o-tr[:,0];u=(t0*p).sum(1)*inv;q=np.cross(t0,e1);v=(d*q).sum(1)*inv;t=(e2*q).sum(1)*inv;m=ok&(u>=-1e-6)&(v>=-1e-6)&(u+v<=1+1e-6)&(t>.002);r.append(t[m].min() if m.any() else np.nan)
    return np.array(r)
for s in S:
    k=sm(Lf-.05,Lf+.05,s);n=unit(a*(1-k)+b*k);c=W+a*min(s,Lf)+b*max(0,s-Lf)
    c=c-post*.012*np.exp(-((s-Lf)/.035)**2)
    f0=unit(dors-a*0 if s<Lf-.05 else dors);d0=dors-a*(dors@a)
    # trasporto senza torsione dal polso: ruota attorno alla cerniera
    ax=np.cross(a,b);sA=np.linalg.norm(ax);ax=ax/sA;phi=np.arccos(np.clip(a@n,-1,1));rot=lambda v:v*np.cos(phi)+np.cross(ax,v)*np.sin(phi)+ax*(ax@v)*(1-np.cos(phi));dd,ll=rot(dors),rot(lat)
    D=np.outer(np.cos(th_),dd)+np.outer(np.sin(th_),ll)
    for it in range(3):
        r=cast(c,D);r=np.where(np.isnan(r),np.nanmedian(r),r);r=np.minimum(r,.075)
        if it<2:
            x,y=r*np.cos(th_),r*np.sin(th_);A=(r*r).sum();cx,cy=(2/3)*(r*r*x).sum()/A,(2/3)*(r*r*y).sum()/A;c=c+dd*cx+ll*cy
    out.append(r)
out=np.array(out);i=lambda s:int(np.argmin(abs(S-s)))
for s in(-.02,0,.02,.06,.12,.2,Lf-.02,Lf,Lf+.03,Lf+.1,Lf+.2):print('%.3f'%s,'dorso-palmo %.1f cm  lati %.1f cm'%((out[i(s)][0]+out[i(s)][N//2])*100,(out[i(s)][N//4]+out[i(s)][3*N//4])*100))
np.savez_compressed(os.path.join(os.path.dirname(os.path.abspath(__file__)),'braccio.npz'),r=out.astype(np.float32),s=S.astype(np.float32),Lf=Lf,Lu=Lu,post=np.arctan2(post@lat,post@dors))
