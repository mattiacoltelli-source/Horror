// Shallow, solid masonry surrounds authored reliefs. Static vertices and one
// shared stone material; no displacement shader, shadow map or new light.
import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';
export function sculpturalBacking({parent,mesh,w,h,material,altar=false}){
 const parts=[];
 const box=(x,y,z,sx,sy,sz)=>{const g=new THREE.BoxGeometry(sx,sy,sz);g.translate(x,y,z);const p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv;for(let i=0;i<p.count;i++){const ax=Math.abs(n.getX(i)),ay=Math.abs(n.getY(i));uv.setXY(i,(ax>.5?p.getZ(i):p.getX(i))/1.8,(ay>.5?p.getZ(i):p.getY(i))/1.8);}parts.push(g);};
 const rim=altar?.22:.11,depth=altar?.62:.28;
 box(0,0,-depth/2,w+.08,h+.08,depth);
 for(const x of [-w/2+rim/2,w/2-rim/2])box(x,0,.014,rim,h,altar?.26:.10);
 for(const y of [-h/2+rim/2,h/2-rim/2])box(0,y,.025,w,rim,altar?.31:.12);
 if(altar){box(0,-h/2-.12,-.03,w+.36,.28,.84);box(0,h/2-.08,-.03,w+.27,.25,.78);}
 const body=new THREE.Mesh(mergeGeometries(parts),material);parts.forEach(g=>g.dispose());body.name=mesh.name+'-pietra';body.position.copy(mesh.position);body.quaternion.copy(mesh.quaternion);body.userData.architecture={depth,rim,solid:true};parent.add(body);return body;
}
export function reliefGeometry(w,h,altar=false){
 const g=new THREE.PlaneGeometry(w,h,altar?20:14,altar?16:20),p=g.attributes.position,uv=g.attributes.uv;
 for(let i=0;i<p.count;i++){
  const u=uv.getX(i),v=uv.getY(i),edge=Math.min(u,1-u,v,1-v),fade=THREE.MathUtils.smoothstep(edge,0,.07);
  let depth;
  if(altar){const arch=.11*Math.exp(-(((u-.5)/.14)**2+((v-.52)/.29)**2)),pillars=.055*(Math.exp(-(((u-.34)/.018)**2))+Math.exp(-(((u-.66)/.018)**2)));depth=arch+pillars;}
  else{depth=0;for(const[x,y,d]of [[.31,.78,.055],[.76,.60,.045],[.30,.35,.04],[.62,.27,.06]])depth+=d*Math.exp(-(((u-x)/.13)**2+((v-y)/.12)**2));}
  p.setZ(i,.008+depth*fade);
 }
 g.computeVertexNormals();g.computeBoundingSphere();return g;
}
export function installRitualIncisions(material){
 const activity={value:0};material.userData.ritualActivity=activity;
 material.onBeforeCompile=shader=>{
  shader.uniforms.uRitualActivity=activity;
  shader.fragmentShader='uniform float uRitualActivity;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    totalEmissiveRadiance*=sampledDiffuseColor.rgb;
    float ritualInk=clamp((sampledDiffuseColor.r-max(sampledDiffuseColor.g,sampledDiffuseColor.b)-.002)*48.,0.,1.);
    float ritualRadius=length(vMapUv-vec2(.5))*2.;
    float ritualFront=smoothstep(ritualRadius-.09,ritualRadius+.09,uRitualActivity);
    totalEmissiveRadiance+=vec3(.85,.055,.008)*ritualInk*(.015+ritualFront*pow(uRitualActivity,1.35));`);
 };
 material.customProgramCacheKey=()=> 'ancient-ritual-incisions-1';
 return level=>{activity.value=THREE.MathUtils.clamp(level,0,1);};
}
