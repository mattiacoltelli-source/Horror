// Agnese's shared asset and small, game-clock driven performance layer.
// No timers, scene additions, cloth simulation, per-frame allocations or loads.
import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/three/loaders/GLTFLoader.js';
import { mountHands, createHandLife, createArmReach } from './agnese-hands.js';

let source;
export async function loadAgnese() {
  source ??= new GLTFLoader().loadAsync('assets/models/agnese/suor-agnese.glb').then(async gltf=>{await Promise.all([weave(gltf.scene),mountHands(gltf.scene).catch(error=>console.warn('Agnese hands unavailable; keeping the original ones',error))]);return gltf;}).catch(error=>{source=null;throw error;});
  const gltf=await source, scene=gltf.scene.clone(true), pairs=new Map();
  const pair=(a,b)=>{pairs.set(a,b);for(let i=0;i<a.children.length;i++)pair(a.children[i],b.children[i]);};pair(gltf.scene,scene);
  // SkeletonUtils' relevant operation, limited to this known GLB hierarchy.
  // Geometry, textures and material stay shared; each actor owns its bones.
  gltf.scene.traverse(original=>{
    if(!original.isSkinnedMesh)return;
    const mesh=pairs.get(original),skeleton=original.skeleton.clone();
    skeleton.bones=original.skeleton.bones.map(bone=>pairs.get(bone));
    mesh.bind(skeleton,original.bindMatrix);
  });
  return {scene,animations:gltf.animations};
}

// Micro-trama del lino: una sola mappa di rilievo piccola (512 px, grigi) sul materiale condiviso, mascherata dalla luminosita' dell'albedo:
// solo la stoffa scura la riceve, la pelle e la cornetta restano lisce. Se la mappa non carica il personaggio resta com'era.
async function weave(scene){
  let material=null;scene.traverse(o=>{if(o.isSkinnedMesh&&!material)material=o.material;});
  if(!material||material.isMeshBasicMaterial||typeof document==='undefined')return;
  try{
    const map=await new THREE.TextureLoader().loadAsync('assets/tex/agnese_linen.jpg');
    map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(7,7);map.colorSpace=THREE.NoColorSpace;map.anisotropy=4;
    material.bumpMap=map;material.bumpScale=2.2;
    material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <bumpmap_pars_fragment>','float gClothMask=1.;\n#include <bumpmap_pars_fragment>')
        .replace('#include <map_fragment>','#include <map_fragment>\n gClothMask=1.-smoothstep(.05,.12,dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)));');
      shader.fragmentShader=shader.fragmentShader.replace('#include <bumpmap_pars_fragment>',THREE.ShaderChunk.bumpmap_pars_fragment.split('bumpScale *').join('bumpScale * gClothMask *'));
    };
    material.customProgramCacheKey=()=>'agnese-weave';material.needsUpdate=true;
  }catch(error){console.warn('Agnese weave map unavailable',error);}
}
const clamp=THREE.MathUtils.clamp,smooth=THREE.MathUtils.smoothstep;
const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function createAgnesePresence({root,animations=[],container,view,audio,reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false}) {
  const mixer=new THREE.AnimationMixer(root),actions={};
  for(const clip of animations)actions[clip.name]=mixer.clipAction(clip);
  const bones=new Map(),rest=[];
  root.traverse(bone=>{if(bone.isBone){bones.set(bone.name.replaceAll('.',''),bone);rest.push({bone,p:bone.position.clone(),q:bone.quaternion.clone(),s:bone.scale.clone()});}});
  const bone=name=>bones.get(name.replaceAll('.',''));
  const head=bone('head'),neck=bone('neck'),body=bone('body');
  const eyes=[bone('eye.L'),bone('eye.R')],lids=[bone('lid.L'),bone('lid.R')];
  const hands=[bone('hand.L'),bone('hand.R')],arms=[bone('arm.L'),bone('arm.R')];
  const fingers=[];for(const side of ['L','R'])for(let i=1;i<=5;i++){const b=bone('finger'+i+'.'+side);if(b)fingers.push(b);}
  const featureAxes=new Map();for(const b of [...eyes,...lids,...fingers])if(b)featureAxes.set(b,new THREE.Vector3().fromArray(b.userData.motionAxis||[1,0,0]).normalize());
  const feet=['L','R'].map(side=>({bone:bone('foot.'+side),leg:bone('leg.'+side),base:new THREE.Vector3()}));
  const position=new THREE.Vector3(),previous=new THREE.Vector3(),eye=new THREE.Vector3(),local=new THREE.Vector3(),target=new THREE.Vector3(),segment=new THREE.Vector3(),restSegment=new THREE.Vector3(),q=new THREE.Quaternion(),inverse=new THREE.Quaternion(),swing=new THREE.Quaternion(),euler=new THREE.Euler();
  const state={active:false,time:0,eyeYaw:0,headYaw:0,headTilt:0,bodyYaw:0,blink:0,walk:0,distance:0,mode:'watch',signature:false,updates:0,reach:0,grip:0};
  let blinkAt=3.1,blinkT=-1,signature=false,cloth=false,clothSound=null;
  const restore=()=>{for(const r of rest){r.bone.position.copy(r.p);r.bone.quaternion.copy(r.q);r.bone.scale.copy(r.s);}};
  const rotate=(bone,x,y,z)=>{if(!bone)return;euler.set(x,y,z);q.setFromEuler(euler);bone.quaternion.multiply(q);};
  const featureRotate=(bone,radians)=>{if(!bone)return;q.setFromAxisAngle(featureAxes.get(bone),radians);bone.quaternion.multiply(q);};
  const handLife=createHandLife(root),armReach=createArmReach(root,bone);
  root.updateMatrixWorld(true);
  for(const foot of feet)if(foot.bone){foot.bone.getWorldPosition(foot.base);container.worldToLocal(foot.base);}
  const actor={mixer,state,
    reset(mode='watch',useSignature=true){
      clothSound?.stop();clothSound=null;mixer.stopAllAction();restore();state.active=true;state.time=0;state.eyeYaw=state.headYaw=state.headTilt=state.blink=state.walk=state.distance=0;state.mode=mode;state.signature=signature=!!useSignature;state.updates=0;
      blinkAt=3.1;blinkT=-1;cloth=false;
      container.getWorldPosition(previous);state.bodyYaw=container.rotation.y;handLife.reset();state.reach=mode==='scare'?1:mode==='rush'?.3:0;state.grip=0;
      const action=mode==='scare'?actions.Apparition:actions.Idle;
      if(action){action.reset().setEffectiveTimeScale(mode==='scare'?1.5:1).setEffectiveWeight(1);action.setLoop(mode==='scare'?THREE.LoopOnce:THREE.LoopRepeat,Infinity);action.clampWhenFinished=mode==='scare';action.play();}
    },
    stop(){state.active=false;clothSound?.stop();clothSound=null;mixer.stopAllAction();restore();state.blink=state.walk=0;},
    update(dt,mode='watch'){
      if(!state.active||!(dt>0)||!Number.isFinite(dt))return;
      dt=Math.min(dt,.1);state.time+=dt;state.mode=mode;state.updates++;
      // Reapply clip pose before additive details; nothing accumulates on bones.
      restore();mixer.update(dt);
      container.getWorldPosition(position);view.getWorldPosition(eye);
      const dx=eye.x-position.x,dz=eye.z-position.z,distance=Math.hypot(dx,dz),desired=Math.atan2(dx,dz);
      let travel=position.distanceTo(previous);previous.copy(position);
      if(travel>1||mode==='scare'||mode==='dissolve')travel=0;
      const expressive=mode==='watch'||mode==='approach';
      const canTurn=expressive&&(!signature||state.time>1.3);
      if(canTurn){container.rotation.y+=angle(desired-container.rotation.y)*(1-Math.exp(-dt*1.35));state.bodyYaw=container.rotation.y;}
      const relative=angle(desired-container.rotation.y),pitch=clamp(Math.atan2(eye.y-(position.y+1.73),distance),-.15,.15);
      const eyeTarget=clamp(relative,-.36,.36),headTarget=expressive&&state.time>.24?clamp(relative*.65,-.27,.27):0;
      state.eyeYaw+=(eyeTarget-state.eyeYaw)*(1-Math.exp(-dt*14));
      state.headYaw+=(headTarget-state.headYaw)*(1-Math.exp(-dt*2.7));
      // This is a one-off acknowledgement, not a periodic head-wobble.
      const acknowledgement=signature?smooth(state.time,.75,2.1)*(1-smooth(state.time,4.7,6.2)):0;
      state.headTilt=reduced?0:acknowledgement*-.055;
      if(expressive){rotate(head,pitch*.45,state.headYaw,state.headTilt);rotate(neck,0,state.headYaw*.16,0);}
      if(!reduced){
        const breath=Math.sin(state.time*1.17)*.0015+Math.sin(state.time*.43)*.0004;
        if(body){body.position.y+=breath;rotate(body,breath*.8,0,breath*.4);}
        for(let i=0;i<hands.length;i++){rotate(hands[i],.018*Math.sin(state.time*.61+i*1.3),0,(i?1:-1)*.008);rotate(arms[i],0,0,(i?1:-1)*breath*1.4);}
        const tension=.075+.045*(.5+.5*Math.sin(state.time*.53+.9));
        for(let i=0;i<fingers.length;i++)featureRotate(fingers[i],tension*(.8+(i%4)*.11));
      }
      // Carica finale e spavento: le braccia si alzano verso la gola di chi guarda, il busto si butta avanti, poi le mani si stringono.
      const strangle=mode==='rush'||mode==='scare';
      state.reach=clamp(state.reach+(strangle?dt/.28:-dt/.6),0,1);state.grip=clamp(state.grip+(mode==='scare'?dt/.34:-dt/.3),0,1);
      if(state.reach>0){const k=smooth(state.reach,0,1);if(mode!=='scare')rotate(body,.13*k,0,0);armReach(eye,container,k,smooth(state.grip,0,1),state.time,reduced);}
      handLife.update(dt,state.time,mode,distance,reduced,smooth(state.reach,0,1),smooth(state.grip,0,1));
      // Iris tracking precedes head/body. Eyelids blink only at close range;
      // subtle mouth movement stays a posture change rather than lip sync.
      for(const b of eyes)featureRotate(b,state.eyeYaw*.42);
      state.blink=0;
      if(!reduced&&distance<5.5&&expressive){
        if(state.time>=blinkAt&&blinkT<0)blinkT=0;
        if(blinkT>=0){blinkT+=dt;state.blink=blinkT<.06?blinkT/.06:Math.max(0,1-(blinkT-.06)/.13);if(blinkT>.19){blinkT=-1;blinkAt=state.time+4.1+(Math.sin(state.time*2.37)+1)*1.3;}}
      }
      for(const b of lids)featureRotate(b,state.blink*.63);
      // The inherited upper lids are narrow rims. Hide the globe beneath them
      // during closure, so the white of the eye cannot shine through the blink.
      for(const b of eyes)if(b)b.scale.y*=1-.92*state.blink;
      if(!cloth&&acknowledgement>.7&&distance<6){cloth=true;if(audio?.ambienceAllowed)clothSound=audio.agneseCloth?.(position);}
      // One stride per actual distance travelled: planted half-steps continue
      // correctly at variable frame rate, while a teleport never becomes a walk.
      state.distance+=travel;
      const walking=mode==='approach'||mode==='rush',weight=walking?clamp(travel/dt/.55,0,1):0;
      state.walk+=(weight-state.walk)*(1-Math.exp(-dt*10));
      if(state.walk>.001){
        const stride=mode==='rush'?.85:.58;
        root.updateMatrixWorld(true);
        for(let i=0;i<feet.length;i++){
          const f=feet[i];if(!f.bone)continue;
          const phase=(state.distance/stride+i*.5)%1,stance=.62;
          let z,y=0;
          if(phase<stance)z=stride*(.5-phase/stance)*stance;
          else{const p=(phase-stance)/(1-stance),ease=p*p*(3-2*p);z=stride*stance*(ease-.5);y=Math.sin(p*Math.PI)*.052;}
          // A single hidden leg segment reaches its planted ankle. Keep the
          // original ankle translation: moving only that joint detached the
          // shoe from the old rigid shin mesh. No knee/physics solver is needed.
          target.copy(f.base);target.z+=z*state.walk;target.y+=y*state.walk;container.localToWorld(target);
          if(f.leg){
            f.leg.parent.worldToLocal(local.copy(target));segment.copy(local).sub(f.leg.position);
            inverse.copy(f.leg.quaternion).invert();segment.applyQuaternion(inverse);
            const length=segment.length(),restLength=f.bone.position.length()*Math.abs(f.leg.scale.y);
            restSegment.copy(f.bone.position).normalize();segment.normalize();swing.setFromUnitVectors(restSegment,segment);
            f.leg.quaternion.multiply(swing);f.leg.scale.y*=clamp(length/Math.max(.001,restLength),.90,1.08);
            inverse.copy(swing).invert();f.bone.quaternion.premultiply(inverse);
          }
          rotate(f.bone,-Math.sin(phase*Math.PI*2)*.07*state.walk,0,0);
        }
      }
    }
  };
  return actor;
}
