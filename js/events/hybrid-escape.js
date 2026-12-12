import * as THREE from 'three';
import { createEscapeState } from './hybrid-escape-state.js';
import { createHybridEscapeArt } from '../world/hybrid-escape-art.js';

const clamp=THREE.MathUtils.clamp,smooth=(a,b,t)=>THREE.MathUtils.smoothstep(t,a,b);
export function createHybridEscape({group,mats,bridge,player,controls,camera,audio,z0,wallPanels=[],reduced=false}){
 const art=createHybridEscapeArt({parent:group,mats,bridge,z0,wallPanels,reduced}),E={prepared:false,completed:false,art};
 const start=new THREE.Vector3(),checkpointPosition=new THREE.Vector3(),euler=new THREE.Euler(0,0,0,'YXZ');
 let original=null,bed=null,lookYaw=0,lookPitch=0,duck=0,lastFoot=-1,dash=0,visibleCue=-1,pointer=null,downX=0,downY=0,gestureMoved=false,scenePitch=0,sceneYaw=0;
 const hud=document.createElement('section');hud.id='escape-hud';hud.className='escape-hud hidden';hud.setAttribute('aria-label','Fuga');
 hud.innerHTML='<div class="escape-progress" aria-hidden="true">· · · ·</div><div class="escape-pad"><button id="escape-qte" type="button"><span class="escape-symbol"></span><span class="escape-word"></span></button><div class="escape-time"><i></i></div></div><div class="escape-message" role="status" aria-live="polite"></div><div class="escape-blink"></div>';
 document.body.appendChild(hud);
 const pad=hud.querySelector('.escape-pad'),button=hud.querySelector('button'),symbol=hud.querySelector('.escape-symbol'),word=hud.querySelector('.escape-word'),bar=hud.querySelector('i'),message=hud.querySelector('.escape-message'),blink=hud.querySelector('.escape-blink'),progress=hud.querySelector('.escape-progress');
 const allowed=()=>controls.enabled&&E.active;
 const vibration=()=>{try{navigator.vibrate?.(25);}catch(_){}};
 const release=()=>{
  if(!original)return;
  if(player.motionOwner===E)player.motionOwner=original.owner;
  player.speedMul=original.speed;player.lookMul=original.look;player.frozen=original.frozen;player.speedNow=0;
  camera.fov=original.fov;camera.updateProjectionMatrix();original=null;controls.reset?.();bed?.stop();bed=null;
 };
 const model=createEscapeState({
  onStage(stage,s){
   start.copy(player.pos);visibleCue=-1;
   if(stage.action)checkpointPosition.copy(player.pos);
   if([1,3,6,7,10,13].includes(s.index))bed?.impact(s.index===7?.45:.80,s.index===3);
   bed?.level(s.index>=6?.85:.30,s.index>=6);
  },
  onAction(){message.textContent='';vibration();},
  onFail(){bed?.impact(.75);message.textContent='Riprova da qui';controls.reset?.();},
  onRetry(){player.pos.copy(checkpointPosition);start.copy(checkpointPosition);duck=0;dash=0;message.textContent=model.failures>=2?'Più tempo per reagire':'';bed?.stop(.06);bed=audio.collapseScene?.([0,2,z0-13]);},
  onFinish(){E.completed=true;hud.classList.add('hidden');release();bridge.finishManual();},
 });
 Object.defineProperties(E,{active:{get:()=>model.state==='running'||model.state==='retry'},state:{get:()=>model},group:{get:()=>art.group}});
 function submit(action,source){if(!allowed())return false;if(action==='avoid')dash=.56;return model.submit(action,source);}
 button.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(e.detail&&gestureMoved){gestureMoved=false;return;}submit(model.stage.action,'button');});
 pad.addEventListener('pointerdown',e=>{if(!allowed())return;gestureMoved=false;pointer=e.pointerId;downX=e.clientX;downY=e.clientY;try{button.setPointerCapture(pointer);}catch(_){};e.stopPropagation();});
 pad.addEventListener('pointermove',e=>{
  if(e.pointerId!==pointer||!allowed())return;e.stopPropagation();const dx=e.clientX-downX,dy=e.clientY-downY;if(Math.hypot(dx,dy)>15)gestureMoved=true;
  if(model.stage.action==='duck'&&dy>30&&dy>Math.abs(dx)*.8){pointer=null;submit('duck','swipe');}
  else if(model.stage.action==='avoid'&&dx>30&&dx>Math.abs(dy)*.8){pointer=null;submit('avoid','swipe');}
 });
 const up=e=>{if(e.pointerId===pointer)pointer=null;};pad.addEventListener('pointerup',up);pad.addEventListener('pointercancel',up);
 addEventListener('keydown',e=>{
  if(!allowed()||e.repeat)return;
  const action=model.stage.action;if((action==='jump'&&['Space','KeyE','ArrowUp'].includes(e.code))||(action==='duck'&&['ArrowDown','KeyS','ControlLeft'].includes(e.code))||(action==='avoid'&&['ArrowRight','KeyD'].includes(e.code))){e.preventDefault();e.stopImmediatePropagation();submit(action,'keyboard');}
 },true);
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&E.active){pointer=null;controls.reset?.();}});
 function ui(){
  const cue=model.state==='running'?model.stage.action:null;
  pad.classList.toggle('hidden',!cue);button.disabled=!allowed()||!cue;
  if(cue&&visibleCue!==model.index){visibleCue=model.index;word.textContent=cue==='duck'?'ABBASSATI':cue==='jump'?'SALTA':'SCHIVA';symbol.textContent=cue==='duck'?'↓':cue==='jump'?'↑':'→';button.dataset.action=cue;button.setAttribute('aria-label',word.textContent);}
  bar.style.transform='scaleX('+clamp(1-model.elapsed/model.stage.duration,0,1)+')';progress.textContent='●'.repeat(model.actions.length)+' ·'.repeat(Math.max(0,4-model.actions.length));
  blink.style.opacity=model.state==='retry'?String(smooth(.28,.65,model.retryAge)*(1-smooth(.72,.90,model.retryAge))*.95):'0';
 }
 E.ready=art.ready;
 E.prepare=async prepare=>{await E.ready;group.updateWorldMatrix(true,true);await prepare?.({roots:[...art.group.children,...art.wallRoot.children]});E.prepared=true;};
 E.start=()=>{
  if(!E.prepared||E.active||E.completed)return false;
  bridge.beginManual();original={owner:player.motionOwner??null,speed:player.speedMul??1,look:player.lookMul??1,frozen:player.frozen,fov:camera.fov};
  lookYaw=clamp(player.yaw,-.45,.45);lookPitch=clamp(player.pitch,-.28,.25);duck=scenePitch=sceneYaw=0;dash=0;lastFoot=-1;controls.reset?.();player.motionOwner=E;player.frozen=false;art.group.visible=true;hud.classList.remove('hidden');message.textContent='';bed=audio.collapseScene?.([0,2,z0-13]);model.start();ui();return true;
 };
 E.cancel=()=>{model.cancel();hud.classList.add('hidden');release();art.hide();pointer=null;};
 E.reset=()=>{E.cancel();E.completed=false;};
 E.update=enabled=>{
  if(!enabled&&E.active){E.cancel();bridge.leave();}
  if(E.completed){art.restoreSkirts();art.restoreWalls?.(clamp(bridge.left/8,0,1));if(bridge.done)art.hide();}
 };
 E.updatePlayer=(dt)=>{
  if(!E.active||!controls.enabled||dt<=0)return;
  const axes=controls.axes(),look=controls.consumeLook(),oldZ=player.pos.z;
  const freedom=reduced?1.7:.40;lookYaw=clamp(lookYaw-look.x*.0028,-freedom,freedom);lookPitch=clamp(lookPitch-look.y*.0028,-.38,.30);
  if(model.state==='running'){
   player.pos.x=clamp(player.pos.x+axes.x*dt*1.35,-.64,.64);
   if(dash){player.pos.x+=(dash-player.pos.x)*(1-Math.exp(-dt*13));if(Math.abs(player.pos.x-dash)<.025)dash=0;}
   model.step(dt,player.pos.x);
   if(!E.active)return;
   const s=model.stage,u=clamp(model.elapsed/s.duration,0,1),flight=!!s.height;
   player.pos.z=THREE.MathUtils.lerp(start.z,z0-s.z,flight?smooth(0,1,u):u);
   const targetDuck=model.index===3?1-smooth(.66,.80,model.elapsed):0;duck+=(targetDuck-duck)*(1-Math.exp(-dt*16));
   player.pos.y=1.62+(flight?Math.sin(u*Math.PI)*s.height:0)-duck*.56;
   if(model.index===10&&model.elapsed>.30&&player.pos.x<.25)model.fail('obstacle');
  }else{
   model.step(dt);if(model.state==='retry'&&!reduced)player.pos.y=1.62-Math.min(1.7,model.retryAge*model.retryAge*2.6);
  }
  if(model.index===0&&model.state==='running')message.textContent=model.elapsed<3?'Spostati con il joystick':'';else if(model.index===1)message.textContent='';
  art.update(model,player.pos);ui();
  player.speedNow=Math.abs(player.pos.z-oldZ)/Math.max(.001,dt);
  const foot=Math.floor(model.age*2.5);if(foot!==lastFoot&&player.speedNow>.2&&!model.stage.height&&model.state==='running'){lastFoot=foot;audio.step?.(.82);}
  const settle=model.index===14?1-smooth(0,2.5,model.elapsed):1,bank=reduced?0:(-player.pos.x*.055+(model.index>=7&&model.index<11?Math.sin(model.age*.9)*.026:0))*settle,shake=reduced||model.index!==3?0:Math.sin(model.age*67)*.012*(1-model.elapsed/.75);
  camera.position.copy(player.pos);camera.position.y+=shake;
  const pitchTarget=reduced?0:[4,5,11,12].includes(model.index)?-.25:model.index===7?.16:0;
  const yawTarget=!reduced&&model.index===7?-1.0*smooth(0,.9,model.elapsed)*(1-smooth(2.0,3.5,model.elapsed)):0;
  sceneYaw+=(yawTarget-sceneYaw)*(1-Math.exp(-dt*7));scenePitch+=(pitchTarget-scenePitch)*(1-Math.exp(-dt*5));player.yaw=lookYaw+sceneYaw;player.pitch=lookPitch+scenePitch;euler.set(player.pitch,player.yaw,bank,'YXZ');camera.quaternion.setFromEuler(euler);player.forward.set(0,0,-1).applyQuaternion(camera.quaternion);
  const fov=(original?.fov||68)+(reduced?0:model.stage.height?4*Math.sin(clamp(model.elapsed/model.stage.duration,0,1)*Math.PI):model.index>0&&model.index<14?2:0);
  if(Math.abs(camera.fov-fov)>.02){camera.fov+=(fov-camera.fov)*(1-Math.exp(-dt*8));camera.updateProjectionMatrix();}
 };
 return E;
}
