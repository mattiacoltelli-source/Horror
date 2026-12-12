// Three closed-eyed souls only. Per-face variant slots are ready for future
// supplied art; no gaze event, animation or invented alternate texture runs now.
import * as THREE from 'three';
import { artifactTexture } from './artifact-textures.js';
export const COLUMN_SOULS=[{x:-12.5,z:-823,y:3.6,height:3.2,angle:Math.PI/2},{x:12.5,z:-836,y:6.3,height:3.7,angle:-Math.PI/2},{x:-12.5,z:-864,y:10.4,height:3.9,angle:Math.PI/2}];
export function createColumnSouls({parent,stoneMap,low=false,variants={closed:'column-soul'}}){
 const colour=artifactTexture(variants.closed),bump=artifactTexture('column-soul-bump',false),faces=[],materials=[],prepared=new Map();
 const polygonRadius=(a,h,x,z)=>{
  const step=Math.PI/6,k=Math.floor(a/step),t=a/step-k,R=1.12-.13*THREE.MathUtils.smoothstep(h,1.45,108);
  const point=q=>{const angle=q*step,r=R*(1+.075*Math.cos(angle*6)+.025*Math.sin(((q%12+12)%12)*7.3+x*.9+z*.5));return[Math.sin(angle)*r,Math.cos(angle)*r];};
  const A=point(k),B=point(k+1),dx=B[0]-A[0],dz=B[1]-A[1],den=Math.sin(a)*dz-Math.cos(a)*dx;
  return Math.abs(den)>.00001?(A[0]*dz-A[1]*dx)/den:R;
 };
 COLUMN_SOULS.forEach((s,index)=>{
  const g=new THREE.PlaneGeometry(1,1,low?10:12,low?14:16),p=g.attributes.position,uv=g.attributes.uv,stoneUV=[],colours=[];
  for(let i=0;i<p.count;i++){
   const u=uv.getX(i),v=uv.getY(i),h=s.y+(v-.5)*s.height,a=s.angle+(u-.5)*1.80,edge=THREE.MathUtils.smoothstep(Math.min(u,1-u,v,1-v),0,.17);
   const nose=.16*Math.exp(-(((u-.5)/.105)**2+((v-.48)/.16)**2)),brow=.045*Math.exp(-(((u-.5)/.30)**2+((v-.66)/.09)**2)),mouth=.055*Math.exp(-(((u-.5)/.22)**2+((v-.29)/.09)**2));
   const r=polygonRadius(a,h,s.x,s.z)+.018+(nose+brow+mouth)*edge;
   p.setXYZ(i,Math.sin(a)*r+.025*Math.sin(h*.05+s.x),h,Math.cos(a)*r+.025*Math.sin(h*.04+s.z));stoneUV.push(a/(Math.PI*2),h/6);
   const shade=.79*(1-.62*THREE.MathUtils.smoothstep(h,18,140))*.90;colours.push(shade,shade*.95,shade*.86);
  }
  g.setAttribute('uv1',new THREE.Float32BufferAttribute(stoneUV,2));g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));g.computeVertexNormals();g.computeBoundingSphere();
  const faceTexture={value:colour.texture},mat=new THREE.MeshLambertMaterial({map:colour.texture,bumpMap:bump.texture,bumpScale:.012,color:0xb3b6b9,vertexColors:true});
  mat.onBeforeCompile=shader=>{
   shader.uniforms.uSoulStone={value:stoneMap};shader.uniforms.uSoulFace=faceTexture;
   shader.vertexShader='attribute vec2 uv1;varying vec2 vSoulStoneUV;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vSoulStoneUV=uv1;');
   shader.fragmentShader='uniform sampler2D uSoulStone;uniform sampler2D uSoulFace;varying vec2 vSoulStoneUV;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`vec4 sampledDiffuseColor=texture2D(uSoulFace,vMapUv);
     vec2 soulEdge=min(vMapUv,vec2(1.)-vMapUv);float soulBlend=smoothstep(.01,.17,min(soulEdge.x,soulEdge.y));
     sampledDiffuseColor.rgb=mix(texture2D(uSoulStone,vSoulStoneUV).rgb,sampledDiffuseColor.rgb,soulBlend);diffuseColor*=sampledDiffuseColor;`);
   // A weak baked sky fill reveals the relief; fade it before the masonry seam.
   shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance+=sampledDiffuseColor.rgb*.045*soulBlend;');
  };
  mat.customProgramCacheKey=()=> 'column-imprisoned-soul-1';materials.push(mat);
  const mesh=new THREE.Mesh(g,mat);mesh.position.set(s.x,0,s.z);mesh.name='anima-colonna-'+index;mesh.userData.soul={index,variant:'closed',animated:false,height:s.y};parent.add(mesh);faces.push({mesh,faceTexture});
 });
 prepared.set('closed',colour);
 return{faces:faces.map(f=>f.mesh),materials,ready:Promise.all([colour.ready,bump.ready]),
  async prepareVariant(key){if(!variants[key])return false;const entry=artifactTexture(variants[key]);const ok=await entry.ready;if(ok)prepared.set(key,entry);return ok;},
  setVariant(index,key){const face=faces[index],entry=prepared.get(key);if(!face||!entry)return false;face.faceTexture.value=entry.texture;face.mesh.material.map=entry.texture;face.mesh.userData.soul.variant=key;return true;},variants:Object.keys(variants)};
}
