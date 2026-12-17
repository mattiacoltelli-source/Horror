// Logica pura della corsa (nessuna dipendenza da three): corsie, macerie a tempo, collisioni e "crollo che ti insegue".
// Le distanze `d` sono in metri dal punto 0 del magazzino (come `z` nelle fasi di hybrid-escape-state.js).
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export const LANES=[-.62,0,.62];                 // sinistra, centro, destra (il ponte e' largo 2,1 m)
export const JOINT_REACH=.56, SLAB_REACH=.52, DEPTH=.55;   // distanza laterale e lungo il corridoio che vale come colpo
export const CHASE_MAX=5, CHASE_REGEN=.5, CHASE_HIT=3.3;  // metri fra te e il crollo; ogni inciampo ne toglie CHASE_HIT, si recuperano piano
export const SETBACK=.7, SETBACK_MAX=1.2, SETBACK_RECOVER=.6;   // ogni inciampo ti fa arretrare di SETBACK m, recuperati a SETBACK_RECOVER m/s
export const TELE=.8, FALL=.45;                    // macerie piccole: avviso a terra, poi caduta

// giunti grandi: colpo mortale. x = centro, d = distanza; il segno d'animazione lo fissa la fase o il punto d'innesco (trig)
export const JOINTS=[
 {id:'left',x:-.52,d:16,stage:'impossible-run'},
 {id:'right',x:.52,d:18.75,stage:'approach-left',trig:14.4},
];
// macerie piccole: inciampo (rallenti e il crollo ti raggiunge). lane = indice in LANES
export const SLABS=[
 {id:'a',lane:1,d:10.6,trig:8.2},     // cade mentre ti abbassi sotto la trave, sul corridoio centrale: insegna a cambiare corsia (o a saltarla)
];

export function createLane(){
 const nearest=x=>{let b=0;for(let i=1;i<LANES.length;i++)if(Math.abs(LANES[i]-x)<Math.abs(LANES[b]-x))b=i;return b;};
 const L={index:1,x:0,vx:0,target:0};
 L.reset=(x=0)=>{L.x=x;L.vx=0;L.index=nearest(x);L.target=LANES[L.index];};
 L.move=dir=>{const i=clamp(L.index+dir,0,LANES.length-1);if(i===L.index)return false;L.index=i;L.target=LANES[i];return true;};
 L.step=dt=>{const before=L.x;L.x+=(L.target-L.x)*(1-Math.exp(-dt*17));L.vx=dt>0?(L.x-before)/dt:0;return L;};
 return L;
}
export const jointHit=(x,d,j,y)=>y<2.2&&Math.abs(x-j.x)<JOINT_REACH&&Math.abs(d-j.d)<DEPTH;
export const slabHit=(x,d,s,y)=>y<1.6&&Math.abs(x-LANES[s.lane])<SLAB_REACH&&Math.abs(d-s.d)<DEPTH;

// Una macerie piccola: attende l'innesco, poi avvisa (ombra + polvere), cade e resta a terra come ostacolo.
export function slabPose(t){   // t = secondi dall'innesco; ritorna fase, altezza e intensita' dell'avviso
 if(t<0)return{phase:'idle',y:99,warn:0};
 if(t<TELE)return{phase:'warn',y:99,warn:t/TELE};
 const f=(t-TELE)/FALL;
 if(f<1)return{phase:'fall',y:6.2-5.9*f*f,warn:1};
 return{phase:'down',y:.3,warn:1};
}

export function createRun({joints=JOINTS,slabs=SLABS}={}){
 const lane=createLane();
 const R={lane,chase:CHASE_MAX,pressure:0,setback:0,time:0,joints,slabs,events:[],
  slabs_:slabs.map(s=>({t0:null,hit:false,landed:false})),joints_:joints.map(()=>({hit:false})),
  reset(x=0){lane.reset(x);R.chase=CHASE_MAX;R.pressure=0;R.setback=0;R.time=0;R.events.length=0;R.slabs_.forEach(s=>{s.t0=null;s.hit=false;s.landed=false;});R.joints_.forEach(j=>{j.hit=false;});},
  // d: distanza del giocatore; x: posizione laterale; jointY(i): altezza attuale del giunto i (dall'arte); ritorna gli eventi accaduti nel passo
  update(dt,{d,air=0,jointY=()=>99,active=true}){
   const ev=R.events;ev.length=0;R.time+=dt;
   lane.step(dt);
   slabs.forEach((s,i)=>{const st=R.slabs_[i];if(st.t0===null&&active&&d>=s.trig){st.t0=R.time;ev.push({type:'tele',kind:'slab',index:i});}});
   R.slabs_.forEach((st,i)=>{
    if(st.t0===null)return;const pose=slabPose(R.time-st.t0);st.pose=pose;
    if(pose.phase==='down'&&!st.landed){st.landed=true;ev.push({type:'impact',kind:'slab',index:i});}
    if(!st.hit&&pose.phase!=='warn'&&pose.phase!=='idle'&&slabHit(lane.x,d,slabs[i],pose.y)&&(pose.phase==='fall'||air<.4)){st.hit=true;R.chase-=CHASE_HIT;R.setback=Math.min(SETBACK_MAX,R.setback+SETBACK);ev.push({type:'stumble',kind:'slab',index:i});}
   });
   // un giunto e' un colpo pesante ma non e' piu' morte immediata: la prima volta ti sbalza nella corsia libera e ti toglie margine; due colpi ravvicinati e il crollo ti raggiunge
   joints.forEach((j,i)=>{const st=R.joints_[i];if(st.hit||!jointHit(lane.x,d,j,jointY(i)))return;st.hit=true;R.chase-=CHASE_HIT;R.setback=Math.min(SETBACK_MAX,R.setback+SETBACK);
    let best=-1;for(let l=0;l<LANES.length;l++)if(Math.abs(LANES[l]-j.x)>=JOINT_REACH+.04&&(best<0||Math.abs(l-lane.index)<Math.abs(best-lane.index)))best=l;
    if(best>=0){lane.index=best;lane.target=LANES[best];}   // sbalzato fuori dal blocco (la x scivola piano)
    ev.push({type:'stumble',kind:'joint',index:i});});
   R.chase=Math.min(CHASE_MAX,R.chase+CHASE_REGEN*dt);R.setback=Math.max(0,R.setback-SETBACK_RECOVER*dt);
   R.pressure=clamp(1-R.chase/CHASE_MAX,0,1);
   if(R.chase<=0)ev.push({type:'caught'});
   return ev;
  },
 };
 return R;
}

// Guida alla corsia: guarda solo il prossimo ostacolo annunciato (e quelli vicinissimi, che si superano insieme) e dice dove andare; `then` = poi dove andare.
// jointOn(i) = il giunto i e' gia' in avviso/caduta. Ritorna {any, blocked:[bool x3], lane, dir (-1,0,1), then (-1,0,1)}.
export const LOOK=4.5, GROUP=1.3;
export function laneAdvice(run,d,jointOn=()=>false){
 const hz=[];
 run.joints.forEach((j,i)=>{if(jointOn(i)&&!run.joints_[i].hit&&d<=j.d+DEPTH)hz.push({d:j.d,hit:l=>Math.abs(LANES[l]-j.x)<JOINT_REACH+.04});});
 run.slabs.forEach((sl,i)=>{const st=run.slabs_[i];if(st.t0!==null&&!st.hit&&d<=sl.d+DEPTH)hz.push({d:sl.d,hit:l=>l===sl.lane});});
 hz.sort((a,b)=>a.d-b.d);
 const lane=run.lane.index,none={any:false,blocked:[false,false,false],lane,dir:0,then:0};
 if(!hz.length||hz[0].d-d>LOOK)return none;
 const groupOf=k=>hz.filter(h=>h.d-hz[k].d<GROUP&&h.d>=hz[k].d),blockOf=g=>[0,1,2].map(l=>g.some(h=>h.hit(l)));
 const g1=groupOf(0),blocked=blockOf(g1),nearestFree=(bl,from)=>{let b=-1;for(let l=0;l<3;l++)if(!bl[l]&&(b<0||Math.abs(l-from)<Math.abs(b-from)))b=l;return b;};
 const safe1=blocked[lane]?nearestFree(blocked,lane):lane;
 const dir=blocked[lane]&&safe1>=0?Math.sign(safe1-lane):0;
 let then=0;const next=hz.find(h=>h.d-hz[0].d>=GROUP);
 if(next){const bl2=blockOf(groupOf(hz.indexOf(next))),s2=nearestFree(bl2,safe1>=0?safe1:lane);if(bl2[safe1>=0?safe1:lane]&&s2>=0)then=Math.sign(s2-(safe1>=0?safe1:lane));}
 return{any:true,blocked,lane,dir,then};
}
