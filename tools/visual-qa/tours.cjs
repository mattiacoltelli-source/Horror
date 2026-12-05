const catalog=require('./catalog.cjs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function fixture(s,type){
 if(type==='crowd'){await s.page.evaluate(()=>{__g.door.state='over';__g.hall.enable();__g.hall.setDist(14);__g.hall.lightOn();});await s.advance(5);}
 if(type==='shrine'){
  await s.pose([-2.8,1.62,-212],Math.PI/2,-.25);await s.advance(.1);await s.page.evaluate(()=>__g.cellar.shrine.act());
  await s.pose([2.9,1.62,-210.8],-Math.PI/2,0);await s.advance(.1);await s.page.evaluate(()=>__g.cellar.shrine.act());await s.advance(1.9);
 }
}
async function art(s,only){
 let current='tunnel';
 for(const room of catalog.rooms.filter(r=>!only||r.id===only)){
  const desired=room.room||room.id;
  if(desired!==current){await s.goto(desired);current=desired;}
  await s.pose(room.pos,0,0);
  if(room.id==='planet'){await s.pose(room.pos,-Math.PI/2,0);await s.advance(.1);}
  if(room.fixture)await fixture(s,room.fixture);
  await s.page.setViewportSize(catalog.artViewport);
  for(const view of catalog.panorama){if(s.options.shot&&s.options.shot!==`art-${room.id}-${view.id}`)continue;await s.pose(room.pos,view.yaw,view.pitch);await s.shot(`art-${room.id}-${view.id}`,`art-${room.id}`,`${room.name}: ${view.id}`,{environment:room.id,fixture:room.fixture||null});}
  await s.page.setViewportSize(catalog.detailViewport);
  for(const [id,pos,angles]of room.details){
   if(s.options.shot&&s.options.shot!==`art-${room.id}-${id}`)continue;
   if(room.id==='cellar'&&id==='nota'){
    const view=await s.page.evaluate(()=>{const n=__g.notes.list.find(n=>n.room==='cellar');if(!n)return null;const p=new __g.THREE.Vector3(),q=new __g.THREE.Quaternion();n.mesh.getWorldPosition(p);n.mesh.getWorldQuaternion(q);const normal=new __g.THREE.Vector3(0,0,1).applyQuaternion(q);const eye=p.clone().addScaledVector(normal,1.6);eye.y=1.62;const dx=p.x-eye.x,dz=p.z-eye.z;return{pos:eye.toArray(),yaw:Math.atan2(-dx,-dz),pitch:Math.atan2(p.y-eye.y,Math.hypot(dx,dz))};});
    if(view)await s.pose(view.pos,view.yaw,view.pitch);else await s.pose(pos,...angles);
   }else await s.pose(pos,...angles);
   await s.shot(`art-${room.id}-${id}`,`art-${room.id}`,`${room.name}: ${id}`,{environment:room.id,fixture:room.fixture||null});
  }
  console.log('ART',room.id);
 }
}
async function sequence(s,id,times,{before,step}={}){
 if(before)await before();let previous=0;
 for(let i=0;i<times.length;i++){const t=times[i];if(step)await step(t,previous);else await s.advance(t-previous);previous=t;await s.shot(`cine-${id}-${String(i).padStart(2,'0')}`,`cine-${id}`,`${id} · ${t.toFixed(2)} s`,{event:id,eventTime:t});}
 const required={glass:['walk0','contact','slam','done'],smoke:['rising','formed','dissolving','gone'],bend:['run','done'],melt:['flow','done'],bridge:['opening','open','restoring','done'],space:[true],tv:['on','done'],agnese:[true],scare:[true],dawn:[true]};
 const key={agnese:'combat'}[id]||id,frames=s.manifest.frames.filter(f=>f.event===id),phases=[...new Set(frames.map(f=>f.effects[key]))],missing=(required[id]||[]).filter(v=>!phases.includes(v));
 s.manifest.eventCoverage??=[];s.manifest.eventCoverage.push({event:id,phases,missing,status:missing.length?'missing-phases':'captured'});
 if(missing.length)s.manifest.errors.push({mode:'cinematic',event:id,message:'Missing actual phases: '+missing.join(', ')});
 console.log('CINEMATIC',id,JSON.stringify((await s.state()).effects));
}
async function cinematic(s,only){
 const selection=only?new Set(only.split(',')):null;
 const selected=id=>selection?selection.has(id):id!=='blade'&&id!=='smoke';const go=async room=>{if((await s.state()).room!==room)await s.goto(room);else await s.ready(room);};
 if(selected('glass')){await go('tunnel');await s.pose([.1,1.62,-22.5],-Math.PI/2,0);await sequence(s,'glass',[0,.2,1,2,3.2,3.8,4.4,4.9,5.3,5.8,6.4,7,7.2,7.4,7.6,8,9,10,12]);}
 if(selected('smoke')){await go('tunnel');await s.pose([.1,1.62,-26],0,0);await sequence(s,'smoke',[0,.5,1.5,2.5,3.2,3.6,4.2,5,6,6.5,7,8,9,10],{step:async(t,p)=>{if(t>=6&&p<6)await s.pose([.1,1.62,-34],0,0);await s.advance(t-p);}});}
 if(selected('planet')){await go('tunnel');await s.page.evaluate(()=>__g.sideFold.reset());await s.pose([7,1.62,-4.5],-Math.PI/2,.22);await sequence(s,'planet',[0,.2,1,3,5,7,8.5,9.5,10,10.5,11,11.5,12,13,14,15,16]);}
 if(selected('crowd')){await go('tunnel');await s.pose([.1,1.62,-39],0,0);await s.advance(2.5);await s.pose([.1,1.62,-46],0,0);await sequence(s,'crowd',[0,.6,1.2,2,3,4,6,8,10,10.7,11.4,12,13,14,15,16,18,21,25,30],{step:async(t,p)=>{if(t>=3&&p<3)await s.pose([.1,1.62,-52.3],0,0);await s.advance(t-p);}});}
 if(selected('mirror')||selected('mirror-identity')){await go('cellar');await s.page.evaluate(()=>__g.cellar.enter());await s.pose([-1.3,1.62,-210],Math.PI/2,0);
  if(selected('mirror'))await sequence(s,'mirror',[0,.5,1,1.5,2,2.5,3,3.5,4,5,6,8,10,12,15]);else await s.advance(15);
  let t=0,index=0;for(let cycle=1;cycle<=4;cycle++){
   await s.pose([-1.3,1.62,-210],0,0);await s.advance(.6);t+=.6;await s.pose([-1.3,1.62,-210],Math.PI/2,0);let previous=0;
   for(const at of [0,.4,1,1.8,3]){await s.advance(at-previous);t+=at-previous;previous=at;await s.shot(`cine-mirror-identity-${String(index++).padStart(2,'0')}`,'cine-mirror-identity',`Specchio · ritorno ${cycle} · ${at}s`,{event:'mirror-identity',eventTime:Math.round(t*100)/100});}
  }console.log('CINEMATIC mirror: four natural look-away returns');
 }
 if(selected('crypt')){await go('cellar');await s.pose([2.8,1.62,-215.5],-Math.PI/2,-.75);await sequence(s,'crypt',[0,.5,1.5,3,5,7]);}
 if(selected('cellar-shade')){await go('cellar');await s.pose([0,1.62,-214.3],0,0);await sequence(s,'cellar-shade',[0,.05,.1,.15,.2,.25,.3,.35,.4,.45,.5,.65,1]);}
 if(selected('portal')){await go('cellar');await s.pose([2.6,1.62,-220.7],-Math.PI/2,-.18);await s.advance(.1);await s.page.evaluate(()=>__g.cellar.keypad.act());await s.page.keyboard.type('150390');await s.page.waitForTimeout(3800);await s.pose([-.5,1.62,-211.8],0,-.55);await sequence(s,'portal',[0,.3,.7,1.2,2,3,4,5,6]);}
 if(selected('space')){await go('cellar');await s.pose([-.5,1.62,-212],0,-.3);await s.page.evaluate(()=>__g.cellar.onPortal());await sequence(s,'space',[0,.2,.6,1,1.5,2,3,4,5,6,7,8,9,10,11,12,14]);}
 if(selected('bend')){await go('ward');await s.pose([0,1.62,-484.2],0,0);await sequence(s,'bend',[0,.2,.5,1,2,3,4,5,6,7,8,9,10,11,12,14].map(t=>s.options.reduced?t*2:t));}
 if(selected('melt')){await go('morgue');await s.pose([-.35,1.62,-506.6],0,.06);await s.advance(11);await s.pose([-.35,1.62,-506.6],Math.PI/2,.06);await sequence(s,'melt',[0,.3,.8,1.5,2.5,3.5,5,6.5,8,9.5,10.2,10.8,11.5,13,15]);await s.page.setViewportSize(catalog.artViewport);await s.pose([3,1.62,-507.5],Math.PI/2,.03);await s.shot('cine-melt-wide-settled','cine-melt','Colata completa · vista della parete',{event:'melt',eventTime:15});await s.page.setViewportSize(catalog.detailViewport);}
 if(selected('bridge')){await go('warehouse');await s.pose([.1,1.62,-407],0,-.65);await sequence(s,'bridge',[0,.5,1,2,3,4,5,6,7,8,10,12,14,16,19,22,25,26,27,28,29,30,32,34,36],{step:async(t,p)=>{if(t>=3&&p<3)await s.pose([.1,1.62,-407],.7,-.65);if(t>=6&&p<6)await s.pose([.1,1.62,-411],.85,-.8);if(t>=12&&p<12)await s.pose([-.55,1.62,-411],Math.PI/2,-1.02);if(t>=22&&p<22)await s.pose([.55,1.62,-411],-Math.PI/2,-1.02);if(t>=26&&p<26)await s.pose([.1,1.62,-417],Math.PI,-.6);await s.advance(t-p);}});}
 if(selected('sister')){await go('warehouse');if(!s.manifest.frames.some(f=>f.event==='bridge')){await s.pose([.1,1.62,-407],0,-.65);await s.advance(9);}await s.pose([.1,1.62,-420],0,0);
  let t=0,last=-1,previous='',index=0;
  while(t<=17){const state=await s.page.evaluate(()=>({state:__g.wh.sorella.state,t:__g.wh.sorella.t,gap:__g.wh.sorella.gap}));
   const dense=state.state==='dash'||state.state==='fade'||(state.state==='gap'&&state.gap-state.t<.4);
   if(state.state!==previous||t-last>=(dense?.05:.9)){await s.shot(`cine-sister-${String(index++).padStart(2,'0')}`,'cine-sister',`sister · ${t.toFixed(2)} s · ${state.state}`,{event:'sister',eventTime:Math.round(t*100)/100});previous=state.state;last=t;}
   await s.advance(.05);t+=.05;if(state.state==='done'&&t>last+.8)break;
  }console.log('CINEMATIC sister: phase-aware sampling');
 }
 if(selected('tv')){await go('warehouse');if((await s.state()).effects.bridge!=='done'){await s.pose([.1,1.62,-407],0,-.65);await s.advance(9);await s.pose([.1,1.62,-418],0,0);await s.advance(9);}await s.pose([-2.2,1.62,-408.1],Math.PI/4,-.55);await sequence(s,'tv',[0,.3,.6,1,1.5,2.2,3,3.8,4.5,5.5]);}
 if(selected('objects')){await go('tower');await s.pose([2.2,1.62,-305],Math.PI,0);await s.advance(4.5);await s.pose([2.2,1.62,-305],0,-.13);await sequence(s,'objects',[0,.15,.3,.5,.8,1.1,1.5,2]);}
 if(selected('bust')){await go('tower');await s.pose([-4.3,1.62,-315.5],Math.PI/2,-.1);await s.advance(1.2);await s.shot('cine-bust-before','cine-bust','Busto prima di distogliere lo sguardo',{event:'bust',eventTime:0,objectPose:await s.page.evaluate(()=>__g.tower.bust?.rotation.toArray())});await s.pose([-4.3,1.62,-315.5],0,0);await s.advance(1);await s.pose([-4.3,1.62,-315.5],Math.PI/2,-.1);await s.shot('cine-bust-after','cine-bust','Busto al ritorno dello sguardo',{event:'bust',eventTime:1,objectPose:await s.page.evaluate(()=>__g.tower.bust?.rotation.toArray())});}
 if(selected('agnese')||selected('scare')){
  await go('tower');await s.pose([0,1.62,-315],0,0);await s.advance(.1);await s.page.evaluate(()=>__g.tower.open());await s.advance(1.7);await s.page.waitForFunction(()=>__g.combat.active);await s.pose([0,1.62,-315],Math.PI,0);
  if(selected('agnese'))await sequence(s,'agnese',[0,.3,1,2,3,4,5,6,7,8,9,10]);
  if(selected('scare')){await s.page.evaluate(()=>{__g.combat.hideAll();__g.scare.trigger('sorella','');});await sequence(s,'scare',[0,.75,.9,.95,1,1.05,1.1,1.15,1.2,1.3,1.4,1.6,2,2.6]);}
 }
 if(selected('dawn')){await s.page.evaluate(async()=>{if(!__g.dawn.active){const {ENDINGS}=await import('/js/narrative-copy.js');__g.dawn.start(ENDINGS.A);}});await sequence(s,'dawn',[0,1,3,4,6,8,10,13,16,19,20,20.2,20.4,20.6,20.8,21,22,24,28]);await s.page.locator('#end').waitFor({state:'visible',timeout:15000});await s.page.waitForFunction(()=>Number(getComputedStyle(document.getElementById('end')).opacity)>.99);await s.shot('cine-dawn-end-card','cine-dawn','Carta finale dopo la dissolvenza',{event:'dawn',eventTime:28});}
 if(selected('blade')){await s.goto('tower');await s.page.evaluate(async()=>{__g.flags.bladeEnding=true;await __g.tower.blade.load();});await s.pose([.3,1.62,-302],0,0);await s.advance(3.2);await s.page.waitForFunction(()=>__g.tower.blade.active,null,{timeout:60000});await sequence(s,'blade',[0,.5,1,1.5,2,2.7,3,3.2,3.5,4,4.5,5,5.5,6,7,8,9,11],{step:async(t,p)=>{if(t>=3&&p<3)await s.page.locator('#fire').dispatchEvent('pointerdown');await s.advance(t-p);}});}
}

// Real input tour: never writes player pose, effect state or simulation clock.
// Debug is read-only navigation telemetry. No checkpoint recovery masquerades as play.
async function gameplay(s){
 const p=s.page;let n=0;
 const shot=async label=>s.shot(`play-${String(n++).padStart(3,'0')}`,'gameplay',label);
 const read=()=>p.evaluate(()=>({pos:__g.player.pos.toArray(),yaw:__g.player.yaw,pitch:__g.player.pitch,room:__g.story.current(),busy:__g.story.busy(),lookMul:__g.player.lookMul||1,door:__g.door?.state,bridge:__g.wh?.bridge?.state,ended:!document.getElementById('end').classList.contains('hidden')}));
 const look=async(yaw,pitch=0)=>{for(let i=0;i<55;i++){const v=await read();let dyaw=(yaw-v.yaw+Math.PI)%(Math.PI*2);if(dyaw<0)dyaw+=Math.PI*2;dyaw-=Math.PI;const dx=Math.max(-90,Math.min(90,-dyaw/(.0042*v.lookMul))),dy=Math.max(-90,Math.min(90,-(pitch-v.pitch)/(.0042*v.lookMul)));if(Math.abs(dyaw)<.03&&Math.abs(pitch-v.pitch)<.03)return;await p.mouse.move(260,340);await p.mouse.down();await p.mouse.move(260+dx,340+dy,{steps:2});await p.mouse.up();await p.waitForFunction(v=>Math.abs(__g.player.yaw-v.yaw)>.001||Math.abs(__g.player.pitch-v.pitch)>.001,v,{timeout:10000});}throw Error('Native look failed');};
 const walk=async(predicate,label,timeout=90000,key='KeyW')=>{let lastProgress=Date.now(),anchor=null;const began=Date.now();await p.keyboard.down(key);try{while(true){const v=await read();if(predicate(v))break;if(!anchor||Math.hypot(v.pos[0]-anchor[0],v.pos[2]-anchor[2])>.08){anchor=v.pos;lastProgress=Date.now();}if(Date.now()-lastProgress>timeout||Date.now()-began>900000)throw Error('Native walk stalled or hard time budget exceeded: '+label+' '+JSON.stringify(v));await sleep(100);}}finally{await p.keyboard.up(key);}await shot(label+' · arrivo');};
 const wait=async(seconds,label)=>{for(let t=0;t<seconds;t+=5){await p.waitForTimeout(Math.min(5,seconds-t)*1000);await shot(label);}};
 const until=async(predicate,label,timeout=180000)=>{const began=Date.now();while(!await p.evaluate(predicate)){if(Date.now()-began>timeout)throw Error('Native event timeout: '+label);await p.waitForTimeout(5000);await shot(label);}await shot(label+' · completato');};
 const room=async(name)=>{await p.waitForFunction(name=>__g.story.current()===name&&!__g.story.busy(),name,{timeout:300000});await s.ready(name);await shot('Ingresso '+name);};
 await shot('Ingresso tunnel');await walk(v=>v.pos[2]<-4.4,'Verso arco');await look(-Math.PI/2,.12);await walk(v=>v.pos[0]>6.8,'Uscita pianeta',30000);await until(()=>__g.sideFold.done,'Pianeta e ritorno');await look(Math.PI/2,0);await walk(v=>v.pos[0]<.3,'Rientro tunnel',30000);await look(0,0);
 await walk(v=>v.pos[2]<-18,'Vetro');await look(-.33,0);await until(()=>__g.glassEvent.done,'Sagoma vetro');await look(0,0);await walk(v=>v.pos[2]<-26,'Fumo dalla grata');await wait(5,'Presenza formata');await walk(v=>v.pos[2]<-36,'Dissoluzione presenza');await walk(v=>v.pos[2]<-46,'Porta folla');await walk(v=>v.pos[2]<-52||v.room==='cellar','Ingresso sala della folla',45000);await wait(29,'Sala della folla');await room('cellar');
 await look(0,0);await walk(v=>v.pos[2]<-209.8,'Cantina');await look(Math.PI/2,0);await walk(v=>v.pos[0]<-1.3,'Specchio',30000);await until(()=>__g.cellar.clean,'Specchio impronta');await look(-Math.PI/2,0);await walk(v=>v.pos[0]>0,'Centro cantina',30000);await look(0,0);await walk(v=>v.pos[2]<-215.5,'Cripta');await look(-Math.PI/2,0);await wait(5,'Fratture');await look(0,0);await walk(v=>v.room==='ward','Passaggio reparto');await room('ward');
 await look(0,0);await walk(v=>v.pos[2]<-485,'Deformazione');await until(()=>__g.ward.bend.state==='done','Corridoio piegato');await walk(v=>v.room==='morgue','Ingresso obitorio');await room('morgue');await look(0,0);await walk(v=>v.pos[2]<-505.7,'Parete obitorio');await look(Math.PI/2,.06);await until(()=>__g.morgue.seep.state==='done','Colata e fuoco');await wait(3,'Braci dopo la colata');await look(-Math.PI/2,0);await walk(v=>v.pos[0]>2.2,'Porta destra',30000);await look(0,0);await walk(v=>v.pos[2]<-512,'Verso porta',30000);await p.locator('#act').click();await p.waitForTimeout(1700);await walk(v=>v.room==='warehouse','Attraversamento porta',40000);await room('warehouse');
 await look(0,-.6);await walk(v=>v.pos[2]<-407,'Ponte');await until(()=>__g.wh.bridge.state==='open','Apertura abisso');await walk(v=>v.pos[2]<-411,'Sopra universo');await look(0,0);await walk(v=>v.pos[0]<-.45,'Affaccio sul vuoto',15000,'KeyA');await look(Math.PI/2,-1.02);await wait(12,'Presenza nella nebulosa');await look(0,0);await walk(v=>v.pos[2]<-420,'Richiusura e sorella');await until(()=>__g.wh.sorella.state==='done','Sorella');await walk(v=>v.pos[2]<-425,'Armi');const pick=p.locator('#pick button[data-w="pistol"]');if(await pick.isVisible())await pick.click();await walk(v=>v.pos[2]<-427.2,'Cancello');await p.locator('#act').click();await p.waitForTimeout(2000);await walk(v=>v.room==='tower','Passaggio torre');await room('tower');await look(0,0);await walk(v=>v.pos[2]<-315,'Porta finale');await p.locator('#act').click();await p.waitForTimeout(1800);await look(Math.PI,0);await until(()=>__g.dawn.active,'Suor Agnese e jumpscare');await until(()=>__g.dawn.ended,'Epilogo');
 await p.locator('#end').waitFor({state:'visible',timeout:15000});await p.waitForFunction(()=>Number(getComputedStyle(document.getElementById('end')).opacity)>.99);await shot('Finale raggiunto');const end=await p.locator('#end').isVisible();s.manifest.gameplay={complete:end,control:'native keyboard and pointer',teleports:0,simulationOverrides:0};if(!end)throw Error('Native tour did not reach ending');
}
module.exports={art,cinematic,gameplay,sequence,fixture};
