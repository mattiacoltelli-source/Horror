// Six small surface charts, baked during room preparation. RGBA stores four
// fixture contributions, including static occlusion. Runtime: one texture tap,
// four lamp levels, no ray casts, new lights, shadow maps or additional draws.
import * as THREE from 'three';
import { yieldPreparation } from '../render/scene.js';

export function segmentOccluded(p,l,boxes){
 for(const b of boxes){
  let near=.002,far=.998;
  for(let a=0;a<3;a++){
   const d=l[a]-p[a];
   if(Math.abs(d)<1e-7){if(p[a]<b[a]||p[a]>b[a+3]){far=-1;break;}}
   else{let x=(b[a]-p[a])/d,y=(b[a+3]-p[a])/d;if(x>y)[x,y]=[y,x];near=Math.max(near,x);far=Math.min(far,y);}
  }
  if(near<far)return true;
 }
 return false;
}

export function createBakedLighting({root,bounds,height,lamps,color=0xc5cfff,occluders=[],strength=.42,quality=globalThis.__quality}){
 const n=quality==='low'?24:quality==='high'?64:32,[xl,xr,zf,zn]=bounds,width=xr-xl,length=zn-zf;
 const data=new Uint8Array(n*n*6*4),texture=new THREE.DataTexture(data,n,n*6);
 texture.name='luce-precalcolata-superfici';texture.minFilter=texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=false;
 const levels={value:new THREE.Vector4()},tint={value:new THREE.Color(color)},source=lamps.slice(0,4),clones=new WeakMap();
 const U={uBakedField:{value:texture},uBakedLevels:levels,uBakedTint:tint,uBakedOrigin:{value:root.position},uBakedBounds:{value:new THREE.Vector4(xl,zf,1/width,1/length)},uBakedHeight:{value:height},uBakedStrength:{value:strength},uBakedTexel:{value:.5/n}};
 const status={prepared:false,bytes:data.byteLength,size:[n,n*6],surfaces:6,fixtures:source.length,occluders:occluders.length,bakeMs:0,maxSliceMs:0};
 const ready=(async()=>{
  const start=performance.now();let slice=start;
  for(let face=0;face<6;face++)for(let y=0;y<n;y++){
   for(let x=0;x<n;x++){
    const u=(x+.5)/n,v=(y+.5)/n;
    const p=face===0?[xl+u*width,.025,zf+v*length]:face===1?[xl+u*width,height-.025,zf+v*length]:face===2?[xl+.025,v*height,zf+u*length]:face===3?[xr-.025,v*height,zf+u*length]:face===4?[xl+u*width,v*height,zn-.025]:[xl+u*width,v*height,zf+.025];
    const normal=face===0?[0,1,0]:face===1?[0,-1,0]:face===2?[1,0,0]:face===3?[-1,0,0]:face===4?[0,0,-1]:[0,0,1];
    for(let i=0;i<source.length;i++){
     const l=source[i],dx=l[0]-p[0],dy=l[1]-p[1],dz=l[2]-p[2],d2=dx*dx+dy*dy+dz*dz,d=Math.sqrt(d2),range=l[3]||11;
     const facing=Math.max(0,(dx*normal[0]+dy*normal[1]+dz*normal[2])/Math.max(.01,d)),falloff=Math.max(0,1-d/range);
     // Broad reflected fill plus a directional component. Occluded points keep
     // a little scattered light instead of implausible pitch-black hard edges.
     let energy=(.24+.76*facing)*falloff*falloff/(1+d2*.10);
     if(energy>.001&&segmentOccluded(p,l,occluders))energy*=.14;
     // Wall/floor junctions retain a soft contact shadow in the baked field.
     const contact=face<2?Math.min(p[0]-xl,xr-p[0],p[2]-zf,zn-p[2]):Math.min(p[1],height-p[1]);
     energy*=.58+.42*THREE.MathUtils.smoothstep(contact,0,.50);
     data[((face*n+y)*n+x)*4+i]=Math.round(255*Math.sqrt(Math.min(1,energy)));
    }
   }
   if(performance.now()-slice>3){status.maxSliceMs=Math.max(status.maxSliceMs,performance.now()-slice);await yieldPreparation();slice=performance.now();}
  }
  status.maxSliceMs=Math.max(status.maxSliceMs,performance.now()-slice);status.bakeMs=performance.now()-start;status.prepared=true;texture.needsUpdate=true;
 })();
 const patch=original=>{
  if(!original||original.transparent||!(original.isMeshStandardMaterial||original.isMeshLambertMaterial))return original;
  if(clones.has(original))return clones.get(original);
  const m=original.clone(),previous=original.onBeforeCompile,key=original.customProgramCacheKey();m.bakedLightingMap=texture;
  m.onBeforeCompile=function(shader,renderer){
   previous.call(this,shader,renderer);Object.assign(shader.uniforms,U);
   shader.vertexShader='varying vec3 vBakedPosition;varying vec3 vBakedNormal;uniform vec3 uBakedOrigin;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vBakedPosition=(modelMatrix*vec4(position,1.)).xyz-uBakedOrigin;vBakedNormal=normalize(mat3(modelMatrix)*normal);');
   shader.fragmentShader='varying vec3 vBakedPosition;varying vec3 vBakedNormal;uniform sampler2D uBakedField;uniform vec4 uBakedLevels,uBakedBounds;uniform vec3 uBakedTint;uniform float uBakedHeight,uBakedStrength,uBakedTexel;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
    vec3 bn=normalize(vBakedNormal),an=abs(bn);vec2 uvB;float chart;
    if(an.y>=max(an.x,an.z)){uvB=(vBakedPosition.xz-uBakedBounds.xy)*uBakedBounds.zw;chart=bn.y>0.?0.:1.;}
    else if(an.x>=an.z){uvB=vec2((vBakedPosition.z-uBakedBounds.y)*uBakedBounds.w,vBakedPosition.y/uBakedHeight);chart=bn.x>0.?2.:3.;}
    else{uvB=vec2((vBakedPosition.x-uBakedBounds.x)*uBakedBounds.z,vBakedPosition.y/uBakedHeight);chart=bn.z<0.?4.:5.;}
    uvB=clamp(uvB,vec2(uBakedTexel),vec2(1.-uBakedTexel));uvB.y=(uvB.y+chart)/6.;
    vec4 bakedIrradiance=texture2D(uBakedField,uvB);
    float bakedEnergy=dot(bakedIrradiance*bakedIrradiance,uBakedLevels);
    reflectedLight.indirectDiffuse+=diffuseColor.rgb*uBakedTint*bakedEnergy*uBakedStrength;`);
  };
  m.customProgramCacheKey=()=>key+'|baked-surface-light-1';m.needsUpdate=true;clones.set(original,m);clones.set(m,m);return m;
 };
 return{texture,ready,status,levels,tint,strength:U.uBakedStrength,lamps:source,root,
  install(group){group.traverse(o=>{if(o.isMesh&&!o.isSkinnedMesh&&!o.isInstancedMesh)o.material=Array.isArray(o.material)?o.material.map(patch):patch(o.material);});},
  sync(active,currentColor){
   levels.value.set(0,0,0,0);if(!root.visible)return;
   for(let i=0;i<source.length;i++){const s=source[i],l=active.find(l=>Math.abs(l.x-s[0]-root.position.x)<.12&&Math.abs(l.z-s[2]-root.position.z)<.12&&Math.abs(l.y-s[1]-root.position.y)<.15);if(l){levels.value.setComponent(i,l.level??1);tint.value.setHex(l.col??currentColor??color);}}
  }};
}
