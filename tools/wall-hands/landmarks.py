# Punti corrispondenti fra la mano 3D distesa e le foto (dorso.jpg, palmo.jpg): da qui la pelle fotografica finisce sulla mano senza disegnarla.
import os,numpy as np
from glb import load
SRC=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','wall-hands-src','')
d=load(SRC+'webxr-hand-right.glb');P=d['POSITION'].astype(float);J=d['bind'][:,:3,3];NM=d['names'];W=np.zeros((len(P),25));
for k in range(4):np.add.at(W,(np.arange(len(P)),d['JOINTS_0'][:,k]),d['WEIGHTS_0'][:,k].astype(float)/(1 if d['WEIGHTS_0'].dtype==np.float32 else np.iinfo(d['WEIGHTS_0'].dtype).max))
Q=np.stack([P[:,2],-P[:,1]],1);K=np.stack([J[:,2],-J[:,1]],1)   # piano della mano: x=z, y=-y (dita in su)
F={'thumb':[1,2,3,4],'index':[6,7,8,9],'middle':[11,12,13,14],'ring':[16,17,18,19],'pinky':[21,22,23,24]}
def cut(f,i,t=0):   # punto sull'osso e bordi della sezione
    b=F[f];a=K[b[i]];c=K[b[min(i+1,3)]] if i<3 else K[b[3]]*2-K[b[2]];p=a+(c-a)*t;u=(c-a)/np.linalg.norm(c-a);v=np.array([-u[1],u[0]])
    own=W[:,b].sum(1)>.6;s=(Q-p);m=own&(abs(s@u)<.006);r=s[m]@v if m.any() else np.zeros(1);return p,p+v*r.max(),p+v*r.min()   # +v = lato sinistro guardando verso la punta
def tip(f):
    b=F[f];u=K[b[3]]-K[b[2]];u/=np.linalg.norm(u);own=W[:,b].sum(1)>.6;s=(Q-K[b[3]])@u;return K[b[3]]+u*s[own].max()
def px(x,y):return np.array([(x*1.087-350),(500-y*1.087)])/4200+(np.r_[(Q[:,0].min()+Q[:,0].max())/2,(Q[:,1].min()+Q[:,1].max())/2])   # dalle coordinate della vista dorsale
webs={'ti':px(228,498),'im':px(335,352),'mr':px(420,368),'rp':px(493,412)}
D=[];A=lambda m,p:D.append((m,p))
# dorso: foto 3e9ad94b, dita verso destra (ruotata: sinistra della mano = alto della foto)
dor={'index':[(668,325),(832,318),(930,333),(1018,366)],'middle':[(638,388),(813,447),(918,510),(990,562)],'ring':[(600,455),(740,551),(831,620),(907,676)],'pinky':[(562,520),(638,628),(691,681),(756,739)],'thumb':[(500,325),(625,262),(712,232),(822,192)]}
ed={'index':[None,((835,283),(828,354)),((940,308),(917,362))],'middle':[None,((830,408),(797,486)),((941,488),(896,534))],'ring':[None,((766,522),(713,580)),((851,596),(811,645))],'pinky':[None,((664,610),(610,644)),((714,663),(668,700))],'thumb':[None,((612,238),(650,298)),((702,204),(727,264))]}
def pairs(dor,ed,webp,extra,base=0):
    a=[];b=[]
    for f in dor:
        for i in range(3):
            t=base if (i==0 and f!='thumb') else 0;c,l,r=cut(f,i,t);a.append(c);b.append(dor[f][i])
            if ed[f][i]:
                q=np.array(ed[f][i],float);m=q.mean(0);a+=[l,r];b+=list(m+(q-m)*.86)   # bordi un filo dentro: niente mattoni sulle dita
                if i==2:
                    _,l2,r2=cut(f,2,.95);h=(q[0]-q[1])/2*.74;e=np.array(dor[f][2],float)*.45+np.array(dor[f][3],float)*.55;a+=[l2,r2];b+=[e+h,e-h]
        a.append(tip(f));b.append(dor[f][3])
    for k,v in webp.items():a.append(webs[k]);b.append(v)
    for m,p in extra:a.append(px(*m));b.append(p)
    return np.array(a,float),np.array(b,float)
Dm,Dp=pairs(dor,ed,{'ti':(668,298),'im':(742,386),'mr':(711,470),'rp':(645,541)},[((280,790),(385,300)),((485,790),(385,484)),((270,690),(450,299)),((510,690),(455,512)),((545,560),(530,552)),((250,455),(705,305)),((556,440),(600,600))])
pal={'index':[(435,335),(458,238),(490,168),(531,68)],'middle':[(545,365),(613,275),(690,230),(776,190)],'ring':[(612,440),(682,408),(752,382),(836,366)],'pinky':[(634,555),(688,557),(745,570),(813,590)],'thumb':[(290,640),(232,560),(188,502),(90,440)]}
ep={'index':[None,((418,226),(497,250)),((461,148),(523,188))],'middle':[None,((596,238),(633,310)),((672,194),(710,263))],'ring':[None,((664,376),(700,440)),((737,350),(766,413))],'pinky':[None,((695,522),(682,592)),((756,536),(737,602))],'thumb':[None,((178,585),(268,468)),((163,535),(213,468))]}
Pm,Pp=pairs(pal,ep,{'ti':(265,466),'im':(490,349),'mr':(585,394),'rp':(629,487)},[((280,745),(222,655)),((495,745),(425,735)),((548,560),(560,670)),((556,470),(628,606)),((250,440),(345,395)),((530,660),(490,710))],base=.45)
Pp=Pp/3+np.array([680,200])
def tps(src,dst,reg=1e-4):
    n=len(src);s=.05;X=src/s;U_=lambda r:np.where(r>0,r*r*np.log(np.maximum(r,1e-12)),0);R=np.linalg.norm(X[:,None]-X[None],axis=2);B=np.c_[np.ones(n),X];L=np.zeros((n+3,n+3));L[:n,:n]=U_(R)+np.eye(n)*reg*n;L[:n,n:]=B;L[n:,:n]=B.T;c=np.linalg.solve(L,np.r_[dst,np.zeros((3,2))])
    def f(q):
        q=q/s;o=np.empty((len(q),2))
        for i in range(0,len(q),40000):
            z=q[i:i+40000];o[i:i+40000]=U_(np.linalg.norm(z[:,None]-X[None],axis=2))@c[:n]+np.c_[np.ones(len(z)),z]@c[n:]
        return o
    return f
fd=tps(Dm,Dp,2e-3);fp=tps(Pm,Pp,2e-3)
