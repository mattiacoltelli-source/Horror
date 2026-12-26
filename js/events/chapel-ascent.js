import * as THREE from 'three';

// The visit owns a reversible architectural disintegration, then the existing
// passage. The panorama, sculpture and final narrative remain shared.
export function createChapelAscent({view,scene,camera,player,controls,audio,fade,soleLight,reduced=false,onCross=()=>{}}){
 const angelAt=new THREE.Vector3(0,6,-1250);
 const realm=new THREE.Group();realm.name='cappella-oltre-il-sole';realm.visible=false;scene.add(realm);
 const locked=new Float64Array(2),holdPosition=()=>{locked[0]=player.pos.x;locked[1]=player.pos.z;return locked;};
 const fracture=view.monument?.fracture,sun=view.monument?.sun,plan=fracture?.timeline||{statueAt:1,soloAt:23.4,slabAt:25.4,playerAt:25.55,nearAt:30.2,end:30.4};
 const state={phase:'idle',age:0},liftDuration=reduced?2.4:plan.end,realmDuration=9.4,look={manual:false,yaw:player.yaw,pitch:player.pitch,baseYaw:player.yaw,basePitch:player.pitch};
 const start=new THREE.Vector3(),target=new THREE.Vector3(),delta=new THREE.Vector3(),q0=new THREE.Quaternion(),q1=new THREE.Quaternion(),altarLook=new THREE.Quaternion(),floorLook=new THREE.Quaternion(),columnsLook=new THREE.Quaternion(),statueLook=new THREE.Quaternion(),lastLook=new THREE.Quaternion(),q=new THREE.Quaternion(),euler=new THREE.Euler(0,0,0,'YXZ');
 const fired=new Set();
 const sigil=view.group.getObjectByName('cappella-arte-sigil'),sigilColor=sigil?.material.color.clone(),glowColor=new THREE.Color(0xc25436);
 let sky=null,vision=null,angel=null,rise=null,bed=null,strain=null,done=null,original=null,lookOwned=false;
 const applyLook=()=>{player.yaw=look.manual?look.yaw:look.baseYaw;player.pitch=look.manual?look.pitch:look.basePitch;camera.position.copy(player.pos);camera.quaternion.setFromEuler(euler.set(player.pitch,player.yaw,0));player.forward?.set(0,0,-1).applyQuaternion(camera.quaternion);};
 const lookOwner={updatePlayer(dt){
   if(state.phase!=='lift')return;
   if(controls?.enabled!==false){const input=controls?.consumeLook?.()||{x:0,y:0},keys=controls?.keys,k=6*Math.min(.1,Math.max(0,dt))*60,dx=input.x+(keys?.has('ArrowRight')?k:0)-(keys?.has('ArrowLeft')?k:0),dy=input.y+(keys?.has('ArrowDown')?k:0)-(keys?.has('ArrowUp')?k:0);
    if(dx||dy){if(!look.manual){look.yaw=player.yaw;look.pitch=player.pitch;look.manual=true;}look.yaw-=dx*.0042;look.pitch=THREE.MathUtils.clamp(look.pitch-dy*.0042,-1.42,1.42);}
   }player.speedNow=0;applyLook();
 }};
 const releaseLook=()=>{if(!lookOwned)return;if(player.motionOwner===lookOwner){player.motionOwner=original?.owner??null;if(controls){controls.lookOnly=original?.lookOnly??false;controls.reset?.();}}lookOwned=false;look.manual=false;};
 const ready=view.ready.then(()=>{
  const source=view.group.getObjectByName('cappella-cielo');
  if(source){sky=source.clone(true);sky.name='oltre-cielo-condiviso';sky.traverse(o=>{if(o.material){const old=o.material;o.material=old.clone();for(const [name,uniform]of Object.entries(old.uniforms||{}))if(uniform.value?.isTexture)o.material.uniforms[name].value=uniform.value;o.material.onBeforeCompile=old.onBeforeCompile;o.material.customProgramCacheKey=old.customProgramCacheKey;if(o.material.uniforms?.uBrightness)o.material.uniforms.uBrightness.value=1.12;if(o.material.uniforms?.uLensStrength)o.material.uniforms.uLensStrength.value=0;}});sky.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),-.5));realm.add(sky);}
  const statue=view.monument?.statue;
  if(statue?.status.loaded){
   vision=statue.group.clone(true);vision.name='oltre-custode';vision.position.set(0,0,0);vision.scale.multiplyScalar(1.65);vision.updateMatrixWorld(true);
   const box=new THREE.Box3().setFromObject(vision),center=box.getCenter(new THREE.Vector3());
   vision.position.set(-center.x,-16-box.min.y,-1278-center.z);realm.add(vision);
  }
 });
 const stop=()=>{rise?.stop?.(.15);rise=null;bed?.stop?.(.3);bed=null;strain?.stop?.(.2);strain=null;};
 const restore=()=>{releaseLook();sun?.setAbsorption?.(0);sigil?.userData.setRitualActivity?.(0);if(sigilColor)sigil.material.color.copy(sigilColor);if(original){player.speedMul=original.speed;player.lookMul=original.look;player.constrainMove=original.move;camera.fov=original.fov;if(state.phase==='lift'&&soleLight&&original.sunIntensity!=null)soleLight.intensity=original.sunIntensity;camera.updateProjectionMatrix();original=null;}};
 const cross=()=>{
  releaseLook();state.phase='realm';state.age=0;view.group.visible=false;realm.visible=true;onCross();
  // l'angelo prende il posto della statua (che resta di riserva se l'angelo non c'e')
  angel=view.monument?.angel?.vision?.(realm,angelAt,camera)?view.monument.angel:null;if(vision)vision.visible=!angel;
  scene.fog.density=0;scene.background?.setHex?.(0x000004);
  player.pos.set(0,2,-1200);player.yaw=0;player.pitch=.13;player.speedMul=0;player.constrainMove=holdPosition;player.lookMul=.65;player.frozen=false;player.speedNow=0;
  camera.fov=68;camera.updateProjectionMatrix();rise?.stop?.(.3);rise=null;bed=audio.blackSun?.([0,7,-1240]);
  strain?.stop?.(.3);strain=null;
 };
 return{realm,state,ready,get vision(){return vision;},get lookState(){return{...look};},liftDuration,realmDuration,
  start(onDone){
   if(state.phase!=='idle')return false;
   original={speed:player.speedMul,look:player.lookMul,fov:camera.fov,move:player.constrainMove,sunIntensity:soleLight?.intensity,owner:player.motionOwner??null,lookOnly:controls?.lookOnly??false};done=onDone;state.phase='lift';state.age=0;
   start.copy(player.pos);target.copy(view.monument?.sun.group.position||new THREE.Vector3(0,55.8,-859));
   fracture?.configure?.(start);
   q0.setFromEuler(euler.set(player.pitch,player.yaw,0));delta.copy(target).sub(start);q1.setFromEuler(euler.set(Math.atan2(delta.y,Math.hypot(delta.x,delta.z)),Math.atan2(-delta.x,-delta.z),0));
   delta.set(0,18,-859).sub(start);altarLook.setFromEuler(euler.set(Math.atan2(delta.y,Math.hypot(delta.x,delta.z)),Math.atan2(-delta.x,-delta.z),0));const first=fracture?.columnOrder?.[0];delta.set(first?.x||-12.5,38,first?.z||-836).sub(start);columnsLook.setFromEuler(euler.set(Math.atan2(delta.y,Math.hypot(delta.x,delta.z)),Math.atan2(-delta.x,-delta.z),0));floorLook.setFromEuler(euler.set(-.48,0,0));lastLook.setFromEuler(euler.set(-.76,0,0));
   player.frozen=true;player.speedNow=0;player.shake=0;fade.style.background='#000';fade.style.transition='none';fade.style.opacity=0;
   look.manual=false;look.yaw=look.baseYaw=player.yaw;look.pitch=look.basePitch=player.pitch;controls?.reset?.();if(controls)controls.lookOnly=true;player.motionOwner=lookOwner;lookOwned=true;
   fracture?.reset();fired.clear();rise=audio.space?.(liftDuration,.20);if(!reduced)strain=audio.collapseScene?.([0,9,-849]);return true;
  },
  cancel(){stop();restore();angel?.reset();angel=null;fracture?.reset();fired.clear();realm.visible=false;state.phase='idle';state.age=0;done=null;},
  update(dt){
   if(!(dt>0)||!Number.isFinite(dt)||state.phase==='idle'||state.phase==='done')return;
   state.age+=dt;const t=state.age;
   if(state.phase==='lift'){
    if(sigil?.userData.setRitualActivity)sigil.userData.setRitualActivity(THREE.MathUtils.smoothstep(t,.12,2.4));
    else if(sigilColor)sigil.material.color.copy(sigilColor).lerp(glowColor,Math.min(1,t/1.1)*.8);
    if(!reduced){
     fracture?.update(t);
     sun?.setAbsorption?.(fracture?.absorption||0);
     // The player follows the final slab, reaching the near horizon last.
     // Stop outside the front shell while the fade crosses it: a front-sided
     // absorbing sphere must never disappear because the camera got inside.
     const flight=THREE.MathUtils.smoothstep(t,plan.playerAt,plan.nearAt),distance=start.distanceTo(target),horizon=(sun?.radius||3.58)+.12;
     player.pos.lerpVectors(start,target,flight*Math.max(0,1-horizon/distance));
     const sp=fracture?.statuePiece;if(sp){delta.copy(sp.base).add(sp.offset);delta.y+=5*sp.scale;delta.sub(player.pos);}else delta.copy(target).sub(player.pos);statueLook.setFromEuler(euler.set(Math.atan2(delta.y,Math.hypot(delta.x,delta.z)),Math.atan2(-delta.x,-delta.z),0));
     q.slerpQuaternions(q0,altarLook,THREE.MathUtils.smoothstep(t,.15,2));q.slerp(columnsLook,THREE.MathUtils.smoothstep(t,2,4));q.slerp(floorLook,THREE.MathUtils.smoothstep(t,4.8,7.2));q.slerp(altarLook,THREE.MathUtils.smoothstep(t,8,11));q.slerp(statueLook,THREE.MathUtils.smoothstep(t,plan.statueAt-1.3,plan.statueAt+.7)*(1-THREE.MathUtils.smoothstep(t,plan.statueAt+3.5,plan.statueAt+5.5)));q.slerp(lastLook,THREE.MathUtils.smoothstep(t,plan.soloAt-.5,plan.soloAt+1.1));q.slerp(q1,THREE.MathUtils.smoothstep(t,plan.slabAt-.8,plan.slabAt+1));euler.setFromQuaternion(q,'YXZ');look.basePitch=euler.x;look.baseYaw=euler.y;camera.fov=68+8*THREE.MathUtils.smoothstep(t,2,8);camera.updateProjectionMatrix();
     if(soleLight&&original.sunIntensity!=null)soleLight.intensity=original.sunIntensity*(1+.55*THREE.MathUtils.smoothstep(t,2.5,9));
     strain?.level?.(.10+.48*THREE.MathUtils.smoothstep(t,2,12),true);
     for(const cue of fracture?.events||[])if(t>=cue.age&&!fired.has(cue.id)){fired.add(cue.id);strain?.impact?.(cue.age<6?.28:.38,false);}
    }
    applyLook();
    fade.style.opacity=THREE.MathUtils.smoothstep(t,liftDuration-(reduced?1.2:.7),liftDuration);
    if(t>=liftDuration){fade.style.opacity=1;cross();}
   }else{
    fade.style.opacity=1-THREE.MathUtils.smoothstep(t,0,1.5)+THREE.MathUtils.smoothstep(t,realmDuration-1.6,realmDuration);
    if(!reduced){const u=Math.min(1,t/realmDuration);player.pos.z=-1200-10*(1-Math.pow(1-u,2));player.pos.y=2+2*u;}
    if(sky)sky.position.copy(player.pos);
    angel?.update(dt,camera);
    if(t>=realmDuration){fade.style.opacity=1;state.phase='done';stop();restore();player.frozen=true;const callback=done;done=null;callback?.();}
   }
  }
 };
}
