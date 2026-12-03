// Shared, bounded visibility checks. Only armed events call a probe; nothing
// moves the camera, changes the projection or scans the complete scene.
import * as THREE from 'three';

export function createGazeDirector(camera) {
  const point=new THREE.Vector3(),view=new THREE.Vector3(),direction=new THREE.Vector3(),ray=new THREE.Raycaster(),hits=[];
  const stats={checks:0,rays:0};
  const visible=o=>{for(let p=o;p;p=p.parent)if(!p.visible)return false;return true;};
  function probe({target,maxDistance=12,radius=0,occluders=[],ignore=[],interval=.2}) {
    let remaining=0,seen=false,collected=false;
    const solids=[],candidates=[],excluded=new WeakSet();for(const root of ignore)root?.traverse(o=>excluded.add(o));
    const reset=()=>{remaining=0;seen=false;collected=false;};
    const prepare=()=>{
      if(collected)return;
      solids.length=0;for(const root of occluders)root?.traverse(o=>{
        if(!o.isMesh||o.isSkinnedMesh||excluded.has(o))return;
        const material=o.material;if(Array.isArray(material)?material.some(m=>!m.transparent&&m.depthWrite):material&&!material.transparent&&material.depthWrite){
          // Mesh.raycast uses this cheap reject before testing triangles. In
          // particular, pipe and arch bounding spheres enclose empty space.
          if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();solids.push(o);
        }
      });collected=true;
    };
    return {reset,prepare,get seen(){return seen;},test(dt,enabled=true,force=false){
      if(!enabled){remaining=0;seen=false;return false;}
      remaining-=Math.max(0,dt);
      const refresh=remaining<=0||force;
      if(!refresh&&!seen)return false;
      if(refresh){remaining=interval;stats.checks++;}
      const t=typeof target==='function'?target():target;if(!t)return seen=false;
      camera.updateWorldMatrix(true,false);point.copy(t);direction.copy(point).sub(camera.position);
      const distance=direction.length();if(distance<.05||distance>maxDistance)return seen=false;
      view.copy(point).applyMatrix4(camera.matrixWorldInverse);const depth=-view.z;
      if(depth<camera.near||depth>camera.far+radius)return seen=false;
      const px=camera.projectionMatrix.elements[0]*radius/depth,py=camera.projectionMatrix.elements[5]*radius/depth;
      view.applyMatrix4(camera.projectionMatrix);
      if(Math.abs(view.x)>.92+px||Math.abs(view.y)>.92+py)return seen=false;
      // Revoke a cached hit immediately on a fast turn, using only projection
      // math. Expensive obstacle queries still run at five Hz (or on commit).
      if(!refresh)return seen;
      prepare();
      if(solids.length){
        ray.set(camera.position,direction.multiplyScalar(1/distance));ray.near=.03;ray.far=Math.max(.03,distance-.08);hits.length=0;stats.rays++;
        candidates.length=0;for(const o of solids)if(visible(o))candidates.push(o);
        ray.intersectObjects(candidates,false,hits);
        for(const hit of hits){const m=Array.isArray(hit.object.material)?hit.object.material[hit.face?.materialIndex??0]:hit.object.material;if(visible(hit.object)&&m&&!m.transparent&&m.depthWrite){hits.length=0;return seen=false;}}
        hits.length=0;
      }
      return seen=true;
    }};
  }
  function gate({probe:look,dwell=.12,maxWait=1.8,cue=null}) {
    let state='idle',age=0,held=0,nudged=false;
    const reset=()=>{state='idle';age=held=0;nudged=false;look.reset();};
    return {reset,get state(){return state;},update(dt,eligible,blocked=false){
      if(state==='fired'||state==='skipped')return false;
      if(!eligible){reset();return false;}
      const step=Math.max(0,dt);if(!step)return false;state='waiting';age+=step;
      const seen=!blocked&&look.test(step);held=seen?held+step:0;
      if(!seen&&!blocked&&!nudged&&age>.65){nudged=true;cue?.();}
      if(blocked){if(age>=maxWait)state='skipped';return false;}
      if((held>=dwell&&look.test(0,true,true))||age>=maxWait){state='fired';return true;}
      return false;
    }};
  }
  return {probe,gate,stats};
}
