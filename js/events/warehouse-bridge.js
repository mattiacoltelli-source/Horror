// A real opening in the warehouse floor; the player stays on a solid strip.
import * as THREE from 'three';
import { partitionBridgeSurface,createAbyssBridgeGeometry,bridgeBreaks } from '../world/abyss-bridge.js';
import { abyssMaterial } from '../world/abyss-material.js';
import { yieldPreparation } from '../render/scene.js';

const smooth=v=>{const u=Math.max(0,Math.min(1,v));return u*u*u*(10+u*(-15+6*u));};
export function createWarehouseBridge({group,room,mats,player,audio,renderer,scene,camera,z0,width,reduced=false,narrationBusy=()=>false,gaze,escape=false}){
  const config={start:z0-8.5,end:z0-(escape?22:15.5),halfWidth:1.05,depth:8,breaks:escape?bridgeBreaks(z0,1.05):[]},radius=.32,limit=config.halfWidth-radius;
  const B={state:'idle',time:0,roomTime:0,left:0,right:0,done:false,config};
  const focus=new THREE.Vector3(-1.6,.15,z0-10),look=gaze?.probe({target:focus,maxDistance:18,radius:.4,occluders:[room.group]});
  const gazeGate=B.gazeGate=look?gaze.gate({probe:look,maxWait:1.8,cue:()=>audio.squeak?.(.5,focus)}):null;
  const surfaces=new Map(),props=[],seen=new WeakSet(),box=new THREE.Box3(),inverse=new THREE.Matrix4();
  const motion={value:reduced?1:0},breakDepth=new THREE.Vector2(),wings={uAbyssLeft:{value:0},uAbyssRight:{value:0},uAbyssReduced:motion,uBridgeBreaks:{value:breakDepth}};
  const textures=new Set(),uploaded=new WeakMap();
  const readyUploads=()=>renderer&&[...textures].some(t=>t.image&&t.image.complete!==false&&!t.isVideoTexture&&!t.isRenderTargetTexture&&!t.isCubeTexture&&uploaded.get(t)!==t.version);
  const compileQueue=new Set(),compileObjects=[];let preparing=null;
  const queueCompile=object=>{if(renderer?.compileAsync&&scene&&camera)compileQueue.add(object);};
  const collectTextures=object=>object.traverse(o=>{for(const m of [].concat(o.material||[])){
    for(const t of Object.values(m))if(t?.isTexture)textures.add(t);
    for(const u of Object.values(m.uniforms||{}))if(u.value?.isTexture)textures.add(u.value);
  }});
  const pit=createAbyssBridgeGeometry({...config,mats,width,reduced,cosmicDebris:!escape});group.add(pit);
  queueCompile(pit);
  collectTextures(room.group);collectTextures(pit);
  let previous=null,installed=false,lastLeft=-1,lastRight=-1,lastBreakX=-1,lastBreakY=-1,manual=false,restoreBreaks=new THREE.Vector2();
  const active=()=>group.visible&&(!B.done||B.collapsed);
  const valid=(x,z)=>{
    if((B.left>.002||B.right>.002)&&z<=config.start+radius&&z>=config.end-radius&&Math.abs(x)>limit)return false;
    for(let i=0;i<config.breaks.length;i++){const b=config.breaks[i];if(breakDepth.getComponent(i)>.15&&z<b.near+radius&&z>b.far-radius)return false;}
    return true;
  };
  const move=(x,z)=>{
    if(!active())return null;
    const bounds=player.box;if(!bounds)return null;
    let xx=THREE.MathUtils.clamp(x,bounds[0],bounds[1]),zz=player.pos.z;
    if(!valid(xx,zz))xx=player.pos.x;
    zz=THREE.MathUtils.clamp(z,bounds[2],bounds[3]);if(!valid(xx,zz))zz=player.pos.z;
    return[xx,zz];
  };
  const release=()=>{if(installed&&player.constrainMove===move)player.constrainMove=previous;installed=false;previous=null;};
  function surface(mesh){
    const old=surfaces.get(mesh);if(old?.geometry===mesh.geometry)return;
    mesh.updateWorldMatrix(true,false);mesh.parent.updateWorldMatrix(true,false);
    const matrix=new THREE.Matrix4().copy(mesh.parent.matrixWorld).invert().multiply(mesh.matrixWorld);
    const source=mesh.geometry,data=partitionBridgeSurface(source,config,matrix);
    if(!old){mesh.material=abyssMaterial(mesh.material,wings,true);collectTextures(mesh);queueCompile(mesh);}
    mesh.geometry=data.geometry;source.dispose();mesh.position.set(0,0,0);mesh.quaternion.identity();mesh.scale.set(1,1,1);mesh.updateMatrix();
    surfaces.set(mesh,data);lastLeft=lastRight=-1;
  }
  const floor=room.group.children.find(o=>o.material===mats.floorB);surface(floor);
  function scan(){
    group.updateWorldMatrix(true,false);inverse.copy(group.matrixWorld).invert();
    for(const object of group.children){
      if(object===room.group||object===pit)continue;
      if(surfaces.has(object)){if(surfaces.get(object).geometry!==object.geometry)surface(object);continue;}
      if(seen.has(object))continue;
      collectTextures(object);
      if(object.isLight||object.isSprite||object.isPoints){seen.add(object);continue;}
      let skinned=false;object.traverse(o=>{if(o.isSkinnedMesh)skinned=true;});if(skinned){seen.add(object);continue;}
      object.updateWorldMatrix(true,true);box.setFromObject(object).applyMatrix4(inverse);if(box.isEmpty())continue;
      seen.add(object);
      if(box.max.z<config.end||box.min.z>config.start)continue;
      const height=box.max.y-box.min.y;
      if(object.isMesh&&height<.045&&box.min.y>-.03&&box.max.y<.05){surface(object);continue;}
      const x=(box.min.x+box.max.x)/2,z=(box.min.z+box.max.z)/2;
      const supported=object.userData.supportHeight!=null?object.userData.supportHeight<2:box.min.y<.15;
      if(!supported||box.max.y>3||Math.abs(x)<config.halfWidth+.15||z>=config.start||z<=config.end)continue;
      if(object.isMesh&&Math.min(box.max.x-box.min.x,box.max.z-box.min.z)<.035)continue;
      const anchors=new Set(),depth={value:0},copies=new Map();
      object.traverse(o=>{if(!o.material)return;const copy=m=>{if(!copies.has(m))copies.set(m,abyssMaterial(m,{uAbyssDepth:depth,uAbyssReduced:motion}));return copies.get(m);};o.material=Array.isArray(o.material)?o.material.map(copy):copy(o.material);for(const m of [].concat(o.material))if(m.userData?.ageFloor)anchors.add(m.userData.ageFloor);});
      queueCompile(object);
      props.push({object,y:object.position.y,side:x<0?-1:1,anchors:[...anchors],depth});lastLeft=lastRight=-1;
    }
    // At most one ready upload per scan. Several decoded maps can otherwise
    // turn a single preparation continuation into a multi-second driver wait.
    if(renderer)for(const t of textures){
      if(t.isVideoTexture||t.isRenderTargetTexture||t.isCubeTexture){textures.delete(t);continue;}
      if(!t.image||t.image.complete===false)continue;
      if(uploaded.get(t)!==t.version){renderer.initTexture(t);uploaded.set(t,t.version);textures.delete(t);break;}textures.delete(t);
    }
    if(!preparing&&(compileQueue.size||compileObjects.length)){
      const unique=new Set(compileObjects);for(const root of compileQueue)root.traverse(o=>{if(o.isMesh||o.isPoints||o.isSprite)unique.add(o);});compileQueue.clear();
      compileObjects.splice(0,compileObjects.length,...unique);const objects=compileObjects.splice(0,4);
      const subset={traverse:visit=>objects.forEach(visit),traverseVisible(){}};
      preparing=Promise.resolve(renderer.compileAsync(subset,camera,scene)).catch(e=>console.warn('abyss preparation',e)).finally(()=>{preparing=null;});
    }
  }
  function apply(){
    if(lastLeft===B.left&&lastRight===B.right&&lastBreakX===breakDepth.x&&lastBreakY===breakDepth.y)return;
    wings.uAbyssLeft.value=B.left;wings.uAbyssRight.value=B.right;
    for(const data of surfaces.values()){
      const p=data.geometry.attributes.position;
      for(let i=0;i<p.count;i++)p.array[i*3+1]=data.restY[i]-(data.tags[i]===2?breakDepth.x:data.tags[i]===3?breakDepth.y:data.tags[i]<0?B.left:data.tags[i]>0?B.right:0);
      p.needsUpdate=true;
    }
    for(const p of props){const depth=p.side<0?B.left:B.right;p.depth.value=depth;p.object.position.y=p.y-depth;for(const anchor of p.anchors)anchor.value=depth?-depth:0;}
    const depth=Math.max(B.left,B.right);
    pit.userData.setDepth(depth);
    lastLeft=B.left;lastRight=B.right;lastBreakX=breakDepth.x;lastBreakY=breakDepth.y;
  }
  Object.defineProperties(B,{
    busy:{get:()=>!B.done&&B.state!=='idle'},holdNarration:{get:()=>B.busy||(!B.done&&B.roomTime<12)},ownsController:{get:()=>player.constrainMove===move},
    preparing:{get:()=>!!preparing||compileQueue.size>0||compileObjects.length>0||!!readyUploads()},
    stats:{get:()=>{let pitTriangles=0;pit.traverse(o=>{if(o.isMesh)pitTriangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);});return{surfaces:surfaces.size,props:props.length,vertices:[...surfaces.values()].reduce((n,s)=>n+s.restY.length,0),pitTriangles,stars:pit.getObjectByName('abisso-stelle').geometry.attributes.position.count};}},
  });
  // Il cielo del vuoto e' una cupola di 28 m: da lontano la parte opposta esce dal raggio visivo (36 m) e lascia un buco nero. Da crollo fermo segue il giocatore come un cielo vero.
  const universe=pit.userData.universe,skyHome=(config.start+config.end)/2;
  const skyFollow=()=>{universe.position.x=player.pos.x;universe.position.z=player.pos.z;};
  const skyHomeReset=()=>{universe.position.x=0;universe.position.z=skyHome;};
  B.reset=()=>{
    B.collapsed=false;skyHomeReset();gazeGate?.reset();pit.userData.setRoofOpen(0);
    release();manual=false;breakDepth.set(0,0);restoreBreaks.set(0,0);B.state='idle';B.time=B.roomTime=B.left=B.right=0;B.done=false;scan();lastLeft=lastRight=-1;apply();
    previous=player.constrainMove??null;player.constrainMove=move;installed=true;
  };
  B.leave=()=>{if(B.collapsed)return;pit.userData.setRoofOpen(0);release();manual=false;breakDepth.set(0,0);B.left=B.right=0;lastLeft=lastRight=-1;apply();B.done=true;B.state='done';};
  B.beginManual=()=>{release();manual=true;B.state='escape';B.time=0;B.done=false;};
  B.setManual=(left,right,a=0,b=0)=>{B.left=left;B.right=right;breakDepth.set(a,b);apply();};
  B.finishManual=()=>{manual=false;
    // Dopo la fuga il crollo resta: pavimento aperto, corridoio distrutto, vuoto sotto. Si resta solo vincolati alla striscia centrale.
    if(escape){B.collapsed=true;B.state='done';B.done=true;B.time=0;previous=player.constrainMove??null;player.constrainMove=move;installed=true;return;}
    restoreBreaks.copy(breakDepth);B.state='restoring';B.time=0;previous=player.constrainMove??null;player.constrainMove=move;installed=true;};
  B.breakDepth=breakDepth;
  B.setRoofOpen=value=>pit.userData.setRoofOpen(value);
  B.setReality=level=>{
    pit.userData.setDepth(Math.max(B.left,B.right));
    const stars=pit.getObjectByName('abisso-stelle'),sky=pit.getObjectByName('abisso-cielo-condiviso'),fragments=pit.getObjectByName('abisso-frammenti-sospesi');
    const reveal=Math.max(level,pit.userData.roofOpenness||0);stars.material.opacity*=reveal;sky.material.uniforms.uBrightness.value*=reveal;fragments.visible=!escape&&level>.01&&Math.max(B.left,B.right)>0;
  };
  B.update=(dt,enabled)=>{
    if(!enabled){if(installed)B.leave();return;}
    if(B.collapsed){skyFollow();pit.userData.update(dt);return;}
    if(B.done)return;
    scan();B.roomTime+=dt;
    if(manual){pit.userData.update(dt);return;}
    const p=player.pos;
    if(B.state==='idle'){
      if(p.z<config.end-1){B.done=true;B.state='done';release();return;}
      const eligible=p.z<z0-6.2&&p.z>config.end-.1&&Math.abs(p.x)<limit-.12;
      const ready=!B.preparing&&!narrationBusy();
      if(gazeGate?.state==='waiting'&&!eligible)gazeGate.reset();
      if(eligible&&ready&&(!gazeGate||gazeGate.update(dt,true))){
        if(B.onTrigger){B.onTrigger();return;}
        B.state='opening';B.time=0;audio.swell?.(reduced?6:4,.30);audio.squeak?.(1.8,new THREE.Vector3(-4,0,config.start-1));
      }
    }
    const duration=reduced?7:4.6;
    if(B.state==='opening'){
      B.time+=dt;B.left=config.depth*smooth(B.time/(duration-.3));B.right=config.depth*smooth((B.time-.3)/(duration-.3));
      if(B.time>=duration){B.state='open';B.time=0;}
    }else if(B.state==='open'){
      B.time+=dt;
      if(B.time>.8&&(p.z<config.end-.7||p.z>config.start+2.9)){B.state='restoring';B.time=0;audio.swell?.(3,.16);}
    }else if(B.state==='restoring'){
      B.time+=dt;const factor=1-smooth(B.time/(reduced?5.5:3.6));B.left=B.right=config.depth*factor;breakDepth.copy(restoreBreaks).multiplyScalar(factor);
      if(B.time>=(reduced?5.5:3.6)){B.left=B.right=0;B.done=true;B.state='done';release();}
    }
    apply();
    pit.userData.update(dt);
  };
  B.prepare=async()=>{
    await pit.userData.ready;collectTextures(pit);
    await yieldPreparation();scan();
    while(preparing||compileQueue.size||compileObjects.length||readyUploads()){await preparing;await yieldPreparation();scan();}
    look?.prepare();
  };
  B.scan=scan;B.group=pit;return B;
}
