import * as THREE from 'three';
import { createEscapeState, ESCAPE_ACTIONS } from './hybrid-escape-state.js';
import { createEscapeDirector } from './escape-director.js';
import { createEscapeMotion } from './escape-motion.js';
import { prepareEscapeBuffers } from '../render/escape-preparation.js';
import { createHybridEscapeArt, JOINT_TELE, JOINT_FALL } from '../world/hybrid-escape-art.js';
import { createRun, laneAdvice, JOINTS } from './escape-run.js';

const clamp=THREE.MathUtils.clamp,smooth=(a,b,t)=>THREE.MathUtils.smoothstep(t,a,b);
const LABEL={duck:['↓','ABBASSATI'],jump:['↑','SALTA']};
const LANE_STAGES=new Set(['warning','approach','duck','under-beam','approach-gap','impossible-run','approach-left','last-run']);   // qui il giocatore sceglie la corsia; negli altri la camera e' d'autore
const SWIPE=26;
const CAUSE={obstacle:'Il blocco ti ha schiacciato: cambia corsia.',crushed:'Due colpi: il crollo ti ha raggiunto.',miss:'Troppo lento.'};
export function createHybridEscape({group,mats,bridge,player,controls,camera,audio,z0,scene,structure,onDeath=()=>{},wallPanels=[],ceiling,renderer,reduced=false}){
 const art=createHybridEscapeArt({parent:group,mats,bridge,z0,wallPanels,ceiling,reduced}),E={prepared:false,completed:false,dead:false,art};
 const motion=createEscapeMotion({z0}),fallStart=new THREE.Vector3(),euler=new THREE.Euler(0,0,0,'YXZ'),director=createEscapeDirector({camera,player,art,z0,reduced}),universe=bridge.group?.userData.universe;
 const deathKeep=new Set([structure,bridge.group,art.group,art.wallRoot,art.ceiling.root]);
 let lastCue=null,lastAllowed=null,lastProgress='',lastBar=-1;
 let original=null,worldSnapshot=null,deathDetails=[],detailsRetired=false,bed=null,fallSound=null,stride=0,fallSide=1,visibleCue=-1,pointer=null,downX=0,downY=0,gestureMoved=false,swipe=null,lastPressure=-1,lastGuide='';
 const run=createRun();
 const hud=document.createElement('section');hud.id='escape-hud';hud.className='escape-hud hidden';hud.setAttribute('aria-label','Fuga');
 hud.innerHTML='<div class="escape-progress" aria-hidden="true"></div><div class="escape-pad"><button id="escape-qte" type="button"><span class="escape-symbol" aria-hidden="true"><svg viewBox="0 0 32 32" focusable="false"><path d="M5 16H27M19 8L27 16L19 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" stroke-linejoin="miter"/></svg></span><span class="escape-word"></span></button><div class="escape-time"><i></i></div></div><div class="escape-message" role="status" aria-live="polite"></div><div class="escape-blink"></div><div class="escape-dust" aria-hidden="true"></div><div class="escape-edge l" aria-hidden="true"><svg viewBox="0 0 48 96"><path d="M40 8L10 48L40 88M40 8" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="square"/></svg></div><div class="escape-edge r" aria-hidden="true"><svg viewBox="0 0 48 96"><path d="M8 8L38 48L8 88" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="square"/></svg></div><div class="escape-lanes hidden" aria-hidden="true"><div class="escape-cells"><i></i><i></i><i></i></div><div class="escape-turn"><svg viewBox="0 0 32 32" focusable="false"><path d="M5 16H27M19 8L27 16L19 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/></svg><span></span></div></div>';
 document.body.appendChild(hud);
 const pad=hud.querySelector('.escape-pad'),button=hud.querySelector('button'),symbol=hud.querySelector('.escape-symbol'),word=hud.querySelector('.escape-word'),bar=hud.querySelector('i'),message=hud.querySelector('.escape-message'),blink=hud.querySelector('.escape-blink'),dustVeil=hud.querySelector('.escape-dust'),lanesEl=hud.querySelector('.escape-lanes'),edgeL=hud.querySelector('.escape-edge.l'),edgeR=hud.querySelector('.escape-edge.r'),cells=[...hud.querySelectorAll('.escape-cells i')],turnEl=hud.querySelector('.escape-turn'),turnWord=turnEl.querySelector('span'),progress=hud.querySelector('.escape-progress');
 const allowed=()=>controls.enabled&&E.active;
 const vibration=()=>{try{navigator.vibrate?.(25);}catch(_){}};
 const release=()=>{
  if(!original)return;
  if(player.motionOwner===E)player.motionOwner=original.owner;
  player.speedMul=original.speed;player.lookMul=original.look;player.frozen=original.frozen;player.speedNow=0;
  controls.lookOnly=original.lookOnly;camera.fov=original.fov;camera.updateProjectionMatrix();camera.quaternion.setFromEuler(euler.set(player.pitch,player.yaw,0));original=null;controls.reset?.();bed?.stop();bed=null;fallSound?.stop?.(.2);fallSound=null;
  if(!E.dead)document.body.classList.remove('escape-cinematic');
 };
 const restoreWorld=()=>{for(const r of deathDetails)if(detailsRetired)r.object.visible=r.visible&&!(globalThis.__lowQ&&r.object.userData.decor);deathDetails=[];detailsRetired=false;if(!worldSnapshot)return;if(universe)universe.position.y=worldSnapshot.universeY;if(scene?.fog&&scene.fog===worldSnapshot.fog)scene.fog.density=worldSnapshot.density;camera.far=worldSnapshot.far;camera.updateProjectionMatrix();worldSnapshot=null;};
 const model=createEscapeState({
  onStage(stage){
   motion.enter(stage,player.pos);visibleCue=-1;
   if(['revelation','landing'].includes(stage.id))bed?.impact(.5);
   bed?.level(model.index>=6?.85:.30,model.index>=6);
  },
  onStep(dt,state){const x=player.pos.x;player.speedNow=motion.sample(state.stage,state.elapsed,player.pos).speed;if(LANE_STAGES.has(state.stage.id))player.pos.x=x;},   // nei tratti a corsie la x e' del giocatore
  onAction(){message.textContent='';vibration();},
  onFail(reason){E.failReason=reason;fallStart.copy(player.pos);fallSide=player.pos.x<-.2?-1:1;deathDetails=structure?group.children.filter(o=>!deathKeep.has(o)&&!o.isLight).map(object=>({object,visible:object.visible})):[];director.beginFall();bed?.impact(.85);bed?.level(.32,true);fallSound=audio.space?.(3.2,.18);dustVeil.style.opacity=0;lanesEl.classList.add('hidden');lastGuide='';message.textContent=CAUSE[reason]||'';controls.reset?.();camera.far=220;camera.updateProjectionMatrix();},
  onDeath(){E.dead=true;hud.classList.add('hidden');release();player.frozen=true;onDeath();},
  onFinish(){E.completed=true;hud.classList.add('hidden');release();restoreWorld();art.settle();bridge.finishManual();},
 });
 Object.defineProperties(E,{active:{get:()=>model.state==='running'||model.state==='falling'},state:{get:()=>model},group:{get:()=>art.group}});
 function submit(action,source){return allowed()&&model.submit(action,source);}
 button.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(e.detail&&gestureMoved){gestureMoved=false;return;}submit(model.stage.action,'button');});
 pad.addEventListener('pointerdown',e=>{if(!allowed())return;gestureMoved=false;pointer=e.pointerId;downX=e.clientX;downY=e.clientY;try{button.setPointerCapture(pointer);}catch(_){}e.stopPropagation();});
 pad.addEventListener('pointermove',e=>{if(e.pointerId!==pointer)return;e.stopPropagation();if(Math.hypot(e.clientX-downX,e.clientY-downY)>15)gestureMoved=true;});
 const up=e=>{if(e.pointerId===pointer)pointer=null;};pad.addEventListener('pointerup',up);pad.addEventListener('pointercancel',up);
 // Comandi: swipe sinistra/destra = corsia, su = salta, giu' = abbassati; un tocco a meta' schermo cambia corsia. Tastiera: A/D/frecce, W/su/Spazio, S/giu'.
 function move(dir){if(!allowed()||model.state!=='running'||!LANE_STAGES.has(model.stage.id))return;if(run.lane.move(dir)){try{navigator.vibrate?.(8);}catch(_){}}}
 function act(action,source){return allowed()&&model.state==='running'&&submit(action,source);}
 addEventListener('keydown',e=>{
  if(!allowed()||e.repeat)return;
  const c=e.code,keys={jump:['Space','KeyE','ArrowUp','KeyW'],duck:['ArrowDown','KeyS','ControlLeft'],left:['ArrowLeft','KeyA'],right:['ArrowRight','KeyD']};
  const hit=Object.keys(keys).find(k=>keys[k].includes(c));if(!hit)return;
  e.preventDefault();e.stopImmediatePropagation();
  if(hit==='left')move(-1);else if(hit==='right')move(1);else act(hit,'keyboard');
 },true);
 document.addEventListener('pointerdown',e=>{if(!allowed()||e.target.closest?.('.escape-pad'))return;swipe={id:e.pointerId,x:e.clientX,y:e.clientY,t:performance.now(),used:false};},true);
 document.addEventListener('pointermove',e=>{
  if(!swipe||e.pointerId!==swipe.id||!allowed())return;
  const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;
  if(Math.abs(dx)>=SWIPE&&Math.abs(dx)>=Math.abs(dy)*.8){move(dx>0?1:-1);swipe.x=e.clientX;swipe.y=e.clientY;swipe.used=true;}
  else if(Math.abs(dy)>=SWIPE&&Math.abs(dy)>Math.abs(dx)){act(dy<0?'jump':'duck','swipe');swipe.x=e.clientX;swipe.y=e.clientY;swipe.used=true;}
 },true);
 const endSwipe=e=>{
  if(!swipe||e.pointerId!==swipe.id)return;
  const s0=swipe;swipe=null;
  if(e.type==='pointerup'&&!s0.used&&allowed()&&performance.now()-s0.t<350&&Math.hypot(e.clientX-s0.x,e.clientY-s0.y)<14)move(e.clientX<innerWidth/2?-1:1);
 };
 document.addEventListener('pointerup',endSwipe,true);document.addEventListener('pointercancel',endSwipe,true);
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&E.active){pointer=null;swipe=null;controls.reset?.();}});
 function ui(){
  const cue=model.state==='running'?model.stage.action:null;
  const enabled=allowed()&&!!cue;
  if(cue!==lastCue){pad.classList.toggle('hidden',!cue);lastCue=cue;lastBar=-1;}
  if(enabled!==lastAllowed){button.disabled=!enabled;lastAllowed=enabled;}
  if(cue&&visibleCue!==model.index){visibleCue=model.index;word.textContent=LABEL[cue][1];symbol.style.transform='rotate('+({duck:90,jump:-90,right:0,left:180}[cue])+'deg)';button.dataset.action=cue;button.setAttribute('aria-label',cue==='right'?'Schiva a destra':cue==='left'?'Schiva a sinistra':word.textContent);}
  const fraction=Math.round(clamp(1-model.elapsed/model.stage.duration,0,1)*100)/100;
  if(cue&&fraction!==lastBar){bar.style.transform='scaleX('+fraction+')';lastBar=fraction;}
  const dots='●'.repeat(model.actions.length)+' ·'.repeat(Math.max(0,ESCAPE_ACTIONS-model.actions.length));
  if(dots!==lastProgress){progress.textContent=dots;lastProgress=dots;}
 }
 E.ready=art.ready;E.run=run;
 E.prepare=async prepare=>{await E.ready;const roots=[group,...art.group.children,...art.wallRoot.children,...art.ceiling.root.children,...art.ceiling.preparationRoots];group.updateWorldMatrix(true,true);await prepare?.({roots});await prepareEscapeBuffers(renderer,camera,roots);E.prepared=true;};
 E.start=()=>{
  if(!E.prepared||E.active||E.completed||E.dead)return false;
  bridge.beginManual();original={owner:player.motionOwner??null,speed:player.speedMul??1,look:player.lookMul??1,lookOnly:controls.lookOnly??false,frozen:player.frozen,fov:camera.fov};
  worldSnapshot={fog:scene?.fog,density:scene?.fog?.density,far:camera.far,universeY:universe?.position.y||0};director.start();motion.reset();stride=0;controls.reset?.();controls.lookOnly=true;player.motionOwner=E;player.frozen=false;art.group.visible=true;document.body.classList.add('escape-cinematic');hud.classList.remove('hidden');message.textContent='';bed=audio.collapseScene?.([0,2,z0-13]);run.reset(player.pos.x);lastFree=-1;lastPressure=-1;lastGuide='';lanesEl.classList.add('hidden');dustVeil.style.opacity=0;swipe=null;model.start();ui();return true;
 };
 E.cancel=()=>{model.cancel();run.reset(0);lastGuide='';lanesEl.classList.add('hidden');dustVeil.style.opacity=0;swipe=null;hud.classList.add('hidden');document.body.classList.remove('escape-cinematic');release();restoreWorld();art.hide();art.ceiling.reset();bridge.setRoofOpen?.(0);pointer=null;};
 E.reset=()=>{E.cancel();E.completed=E.dead=false;};
 E.update=enabled=>{
  if(!enabled&&E.active){E.cancel();bridge.leave();}
 };
 // Corsa in tempo reale: la corsia comanda la x, il crollo che ti insegue e gli inciampi arretrano la z; i colpi mortali uccidono.
 function runStep(dt){
  const stage=model.stage,free=LANE_STAGES.has(stage.id);
  if(free&&lastFree===-1)run.lane.reset(player.pos.x);
  lastFree=free?model.index:-1;
  if(free)player.pos.x=run.lane.x;
  player.pos.z+=run.setback;
  const d=z0-player.pos.z;
  if(model.marks['approach-left']===undefined&&d>=14.4)model.setMark('approach-left');
  const air=Math.max(0,player.pos.y-1.62);
  const ev=run.update(dt,{d,air,active:true,jointY:i=>art.joints[i].mesh.position.y});
  for(const e of ev){
   if(e.type==='tele')bed?.impact(.16,true);
   else if(e.type==='impact')bed?.impact(.55,true);
   else if(e.type==='stumble'){hitMessage();vibration();bed?.impact(.7,true);director.kick();dustVeil.classList.remove('hit');void dustVeil.offsetWidth;dustVeil.classList.add('hit');}
   else if(e.type==='crush'&&E.active){E.failIndex=e.index;model.fail('obstacle');return;}
   else if(e.type==='caught'&&E.active){model.fail('crushed');return;}
  }
  // Guida: le 3 corsie sono sempre visibili nei tratti liberi (il pallino segue il dito); le corsie colpite sono rosse e una grande freccia dice dove andare
  const adv=free?laneAdvice(run,d,i=>model.marks[JOINTS[i].stage]!==undefined):null;
  const demo=free&&model.stage.id==='warning'?[1,0,1,2][Math.floor(model.realAge*1.3)%4]:-1;   // all'inizio il pallino fa vedere le corsie da solo
  const key=!free?'':adv.blocked.map(Number).join('')+(demo>=0?'d'+demo:adv.lane)+adv.dir+adv.then+(adv.any?'a':'-');
  if(key!==lastGuide){
   lastGuide=key;lanesEl.classList.toggle('hidden',!key);
   if(key){cells.forEach((c,l)=>{c.className=(adv.blocked[l]?'x ':'')+((demo>=0?demo:adv.lane)===l?'me':'');});
    lanesEl.classList.toggle('calm',!adv.any);
    const dir=demo>=0?0:adv.dir,then=demo>=0?0:adv.then,W=['A SINISTRA','','A DESTRA'];turnEl.classList.toggle('on',dir!==0||then!==0||demo>=0);turnEl.dataset.dir=dir;turnWord.textContent=dir!==0?'SPOSTATI '+W[dir+1]:then!==0?'RESTA QUI · POI '+W[then+1]:demo>=0?'SCORRI DI LATO':'';
    edgeL.classList.toggle('on',dir<0&&demo<0);edgeR.classList.toggle('on',dir>0&&demo<0);}
  }
  if(Math.abs(run.pressure-lastPressure)>.02){lastPressure=run.pressure;dustVeil.style.opacity=Math.min(.85,run.pressure*1.1);}
 }
 let lastFree=-1;
 function hitMessage(){message.textContent='COLPITO · un altro colpo e cadi';const t=message.textContent;setTimeout(()=>{if(message.textContent===t)message.textContent='';},1800);}
 E.updatePlayer=dt=>{
  if(!E.active||!controls.enabled||dt<=0)return;
  controls.consumeLook();const oldZ=player.pos.z,oldX=player.pos.x,previousAge=model.age;
  // The director owns the view and travel. Screen drags and movement axes are
  // consumed without steering; the five explicit buttons remain the input.
  if(model.state==='running'){
   model.step(dt);if(!E.active)return;
   runStep(dt);if(!E.active)return;
  }else model.step(dt);
  if(!E.active)return;
  if(model.state==='falling'){
   const t=model.deathAge;player.pos.set(THREE.MathUtils.lerp(fallStart.x,fallSide*2.6,smooth(0,.65,t)),fallStart.y-.8*t-5.2*Math.max(0,t-.2)**2,fallStart.z-1.6*smooth(0,1.2,t));
   art.update(model,player.pos);bridge.setRoofOpen?.(1);bridge.setReality(1);if(universe)universe.position.y=player.pos.y;
   if(scene?.fog&&scene.fog===worldSnapshot?.fog)scene.fog.density=worldSnapshot.density*(1-smooth(0,3,t));
   if(t>2.7&&!detailsRetired){for(const r of deathDetails)r.object.visible=false;detailsRetired=true;}
   ui();director.fall(model,dt);return;
  }
  if(model.stage.id==='warning'&&model.state==='running'){const text=model.elapsed<4?'Scorri il dito a sinistra o a destra per cambiare corsia':'';if(message.textContent!==text)message.textContent=text;}
  else if(model.stage.id==='approach'&&message.textContent)message.textContent='';
  else if(model.stage.id==='revelation'&&message.textContent)message.textContent='';
  for(const [at,metal]of[[4.1+Math.sqrt(4.66/1.62),true],[(model.marks['impossible-run']??Infinity)+JOINT_TELE+JOINT_FALL,false],[(model.marks['approach-left']??Infinity)+JOINT_TELE+JOINT_FALL,false]])if(previousAge<at&&model.age>=at)bed?.impact(.85,metal);
  const roofEvents=art.ceiling.events(model);for(const cue of roofEvents){for(const [at,power]of[[cue.age-1.1,.20],[cue.age,.48]])if(previousAge<at&&model.age>=at)bed?.impact(power,true);}
  art.update(model,player.pos);art.updateRun(run,model);ui();
  player.speedNow=Math.abs(player.pos.z-oldZ)/Math.max(.001,dt);
  stride+=Math.hypot(player.pos.z-oldZ,player.pos.x-oldX);if(stride>.78&&!model.stage.height&&model.stage.id!=='under-beam'){stride%=.78;audio.step?.(1.1);}
  director.update(model,dt,run.lane.vx);
 };
 return E;
}
