import * as THREE from 'three';
import { createEscapeState, ESCAPE_ACTIONS, escapeRate } from './hybrid-escape-state.js';
import { createEscapeDirector } from './escape-director.js';
import { prepareEscapeBuffers } from '../render/escape-preparation.js';
import { createHybridEscapeArt } from '../world/hybrid-escape-art.js';

const clamp=THREE.MathUtils.clamp,smooth=(a,b,t)=>THREE.MathUtils.smoothstep(t,a,b);
const LABEL={duck:['↓','ABBASSATI'],jump:['↑','SALTA'],right:['→','DESTRA'],left:['←','SINISTRA']};
export function createHybridEscape({group,mats,bridge,player,controls,camera,audio,z0,scene,structure,onDeath=()=>{},wallPanels=[],ceiling,renderer,reduced=false}){
 const art=createHybridEscapeArt({parent:group,mats,bridge,z0,wallPanels,ceiling,reduced}),E={prepared:false,completed:false,dead:false,art};
 const start=new THREE.Vector3(),fallStart=new THREE.Vector3(),euler=new THREE.Euler(0,0,0,'YXZ'),director=createEscapeDirector({camera,player,art,z0,reduced}),universe=bridge.group?.userData.universe;
 const deathKeep=new Set([structure,bridge.group,art.group,art.wallRoot,art.ceiling.root]);
 let original=null,worldSnapshot=null,deathDetails=[],detailsRetired=false,bed=null,fallSound=null,duck=0,stride=0,fallSide=1,visibleCue=-1,pointer=null,downX=0,downY=0,gestureMoved=false;
 const hud=document.createElement('section');hud.id='escape-hud';hud.className='escape-hud hidden';hud.setAttribute('aria-label','Fuga');
 hud.innerHTML='<div class="escape-progress" aria-hidden="true"></div><div class="escape-pad"><button id="escape-qte" type="button"><span class="escape-symbol" aria-hidden="true"><svg viewBox="0 0 32 32" focusable="false"><path d="M5 16H27M19 8L27 16L19 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" stroke-linejoin="miter"/></svg></span><span class="escape-word"></span></button><div class="escape-time"><i></i></div></div><div class="escape-message" role="status" aria-live="polite"></div><div class="escape-blink"></div>';
 document.body.appendChild(hud);
 const pad=hud.querySelector('.escape-pad'),button=hud.querySelector('button'),symbol=hud.querySelector('.escape-symbol'),word=hud.querySelector('.escape-word'),bar=hud.querySelector('i'),message=hud.querySelector('.escape-message'),blink=hud.querySelector('.escape-blink'),progress=hud.querySelector('.escape-progress');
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
   start.copy(player.pos);visibleCue=-1;
   if(['revelation','landing'].includes(stage.id))bed?.impact(.5);
   bed?.level(model.index>=6?.85:.30,model.index>=6);
  },
  onAction(){message.textContent='';vibration();},
  onFail(){fallStart.copy(player.pos);fallSide=player.pos.x<-.2?-1:1;deathDetails=structure?group.children.filter(o=>!deathKeep.has(o)&&!o.isLight).map(object=>({object,visible:object.visible})):[];director.beginFall();bed?.impact(.85);bed?.level(.32,true);fallSound=audio.space?.(7,.18);message.textContent='';controls.reset?.();camera.far=220;camera.updateProjectionMatrix();},
  onDeath(){E.dead=true;hud.classList.add('hidden');release();player.frozen=true;onDeath();},
  onFinish(){E.completed=true;hud.classList.add('hidden');release();restoreWorld();art.beginRestore();bridge.finishManual();},
 });
 Object.defineProperties(E,{active:{get:()=>model.state==='running'||model.state==='falling'},state:{get:()=>model},group:{get:()=>art.group}});
 function submit(action,source){return allowed()&&model.submit(action,source);}
 button.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(e.detail&&gestureMoved){gestureMoved=false;return;}submit(model.stage.action,'button');});
 pad.addEventListener('pointerdown',e=>{if(!allowed())return;gestureMoved=false;pointer=e.pointerId;downX=e.clientX;downY=e.clientY;try{button.setPointerCapture(pointer);}catch(_){}e.stopPropagation();});
 pad.addEventListener('pointermove',e=>{if(e.pointerId!==pointer)return;e.stopPropagation();if(Math.hypot(e.clientX-downX,e.clientY-downY)>15)gestureMoved=true;});
 const up=e=>{if(e.pointerId===pointer)pointer=null;};pad.addEventListener('pointerup',up);pad.addEventListener('pointercancel',up);
 addEventListener('keydown',e=>{
  if(!allowed()||e.repeat)return;
  const action=model.stage.action,keys={jump:['Space','KeyE','ArrowUp'],duck:['ArrowDown','KeyS','ControlLeft'],right:['ArrowRight','KeyD'],left:['ArrowLeft','KeyA']};
  if(keys[action]?.includes(e.code)){e.preventDefault();e.stopImmediatePropagation();submit(action,'keyboard');}
 },true);
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&E.active){pointer=null;controls.reset?.();}});
 function ui(){
  const cue=model.state==='running'?model.stage.action:null;
  pad.classList.toggle('hidden',!cue);button.disabled=!allowed()||!cue;
  if(cue&&visibleCue!==model.index){visibleCue=model.index;word.textContent=LABEL[cue][1];symbol.style.transform='rotate('+({duck:90,jump:-90,right:0,left:180}[cue])+'deg)';button.dataset.action=cue;button.setAttribute('aria-label',cue==='right'?'Schiva a destra':cue==='left'?'Schiva a sinistra':word.textContent);}
  bar.style.transform='scaleX('+clamp(1-model.elapsed/model.stage.duration,0,1)+')';progress.textContent='●'.repeat(model.actions.length)+' ·'.repeat(Math.max(0,ESCAPE_ACTIONS-model.actions.length));
  blink.style.opacity='0';
 }
 E.ready=art.ready;
 E.prepare=async prepare=>{await E.ready;const roots=[group,...art.group.children,...art.wallRoot.children,...art.ceiling.root.children,...art.ceiling.preparationRoots];group.updateWorldMatrix(true,true);await prepare?.({roots});await prepareEscapeBuffers(renderer,camera,roots);E.prepared=true;};
 E.start=()=>{
  if(!E.prepared||E.active||E.completed||E.dead)return false;
  bridge.beginManual();original={owner:player.motionOwner??null,speed:player.speedMul??1,look:player.lookMul??1,lookOnly:controls.lookOnly??false,frozen:player.frozen,fov:camera.fov};
  worldSnapshot={fog:scene?.fog,density:scene?.fog?.density,far:camera.far,universeY:universe?.position.y||0};director.start();duck=0;stride=0;controls.reset?.();controls.lookOnly=true;player.motionOwner=E;player.frozen=false;art.group.visible=true;document.body.classList.add('escape-cinematic');hud.classList.remove('hidden');message.textContent='';bed=audio.collapseScene?.([0,2,z0-13]);model.start();ui();return true;
 };
 E.cancel=()=>{model.cancel();hud.classList.add('hidden');document.body.classList.remove('escape-cinematic');release();restoreWorld();art.hide();art.ceiling.reset();bridge.setRoofOpen?.(0);pointer=null;};
 E.reset=()=>{E.cancel();E.completed=E.dead=false;};
 E.update=enabled=>{
  if(!enabled&&E.active){E.cancel();bridge.leave();}
  if(E.completed&&art.group.visible){art.restoreSkirts();art.restore?.(clamp(bridge.left/8,0,1));if(bridge.done)art.hide();}
 };
 E.updatePlayer=dt=>{
  if(!E.active||!controls.enabled||dt<=0)return;
  controls.consumeLook();const oldZ=player.pos.z,oldX=player.pos.x,previousAge=model.age;
  // The director owns the view and travel. Screen drags and movement axes are
  // consumed without steering; the five explicit buttons remain the input.
  if(model.state==='running'){
   model.step(dt);if(!E.active)return;
   const s=model.stage,u=clamp(model.elapsed/s.duration,0,1),flight=!!s.height,lateral=s.id==='past-left-debris'||s.id==='past-right-debris';
   const distance=Math.abs(start.z-(z0-s.z)),travel=s.action?s.duration:Math.min(s.duration,Math.max(.35,distance/3.2*escapeRate(s))),move=s.action?u:smooth(0,travel,model.elapsed);
   player.pos.z=THREE.MathUtils.lerp(start.z,z0-s.z,flight||lateral?smooth(0,1,u):move);
   player.pos.x=THREE.MathUtils.lerp(start.x,s.lane??0,smooth(0,lateral ? .52:Math.min(1.6,s.duration),model.elapsed));
   const targetDuck=s.id==='under-beam'?1-smooth(.98,1.15,model.elapsed):0;duck+=(targetDuck-duck)*(1-Math.exp(-dt*17));
   player.pos.y=1.62+(flight?Math.sin(u*Math.PI)*s.height:0)-duck*.56;
   if(s.id==='past-left-debris'&&player.pos.z<z0-15.5&&player.pos.x<.25)model.fail('obstacle');
   if(s.id==='past-right-debris'&&player.pos.z<z0-18.3&&player.pos.x>-.25)model.fail('obstacle');
  }else model.step(dt);
  if(!E.active)return;
  if(model.state==='falling'){
   const t=model.deathAge;player.pos.set(THREE.MathUtils.lerp(fallStart.x,fallSide*2.6,smooth(0,.65,t)),fallStart.y-.8*t-5.2*Math.max(0,t-.2)**2,fallStart.z-1.6*smooth(0,1.2,t));
   art.update(model,player.pos);bridge.setRoofOpen?.(1);bridge.setReality(1);if(universe)universe.position.y=player.pos.y;
   if(scene?.fog&&scene.fog===worldSnapshot?.fog)scene.fog.density=worldSnapshot.density*(1-smooth(0,3,t));
   if(t>2.7&&!detailsRetired){for(const r of deathDetails)r.object.visible=false;detailsRetired=true;}
   ui();director.fall(model,dt);return;
  }
  if(model.stage.id==='warning'&&model.state==='running')message.textContent=model.elapsed<3.5?'Preparati · premi i tasti per fuggire':'';
  else if(model.stage.id==='approach')message.textContent='';
  else if(model.stage.id==='revelation')message.textContent='';
  for(const [at,metal]of[[4.1+Math.sqrt(4.66/1.62),true],[(model.marks['impossible-run']??Infinity)+1.55,false],[(model.marks['approach-left']??Infinity)+1.55,false]])if(previousAge<at&&model.age>=at)bed?.impact(.85,metal);
  const roofEvents=art.ceiling.events(model);for(const cue of roofEvents){for(const [at,power]of[[cue.age-1.1,.20],[cue.age,.48]])if(previousAge<at&&model.age>=at)bed?.impact(power,true);}
  art.update(model,player.pos);ui();
  player.speedNow=Math.abs(player.pos.z-oldZ)/Math.max(.001,dt);
  stride+=Math.hypot(player.pos.z-oldZ,player.pos.x-oldX);if(stride>.78&&!model.stage.height&&model.stage.id!=='under-beam'){stride%=.78;audio.step?.(1.1);}
  director.update(model,dt);
 };
 return E;
}
