import * as THREE from 'three';
import { artifactTexture } from './artifact-textures.js';
import { CHAPEL_SIDE_WINDOWS,chapelGlassShape } from './chapel-window-layout.js';
export const CURSED_WINDOW=CHAPEL_SIDE_WINDOWS[0];
export function createCursedWindow({parent,spec=CURSED_WINDOW,stoneMaterial}){
 const s=spec,group=new THREE.Group();group.name='vetrata-parete-'+(s.side<0?'sinistra':'destra');group.position.set(s.x,s.y,s.z);group.rotation.y=-s.side*Math.PI/2;parent.add(group);
 const art=artifactTexture(s.texture),energy={value:s.energy};
 const material=new THREE.MeshStandardMaterial({map:art.texture,color:0xbab5b0,roughness:.67,metalness:.08,alphaTest:.5,side:THREE.DoubleSide});
 material.onBeforeCompile=shader=>{shader.uniforms.uGlassEnergy=energy;shader.fragmentShader='uniform float uGlassEnergy;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
  float glassMax=max(sampledDiffuseColor.r,max(sampledDiffuseColor.g,sampledDiffuseColor.b));
  float glassMin=min(sampledDiffuseColor.r,min(sampledDiffuseColor.g,sampledDiffuseColor.b));
  float colouredGlass=smoothstep(.008,.06,glassMax-glassMin)*smoothstep(.006,.035,glassMax);
  totalEmissiveRadiance+=sampledDiffuseColor.rgb*colouredGlass*uGlassEnergy;`);};
 material.customProgramCacheKey=()=> 'cursed-coloured-glass-1';
 const panel=new THREE.Mesh(new THREE.PlaneGeometry(s.width,s.height),material);panel.position.set(0,s.height/2,.132);panel.name='vetri-colore-senza-sfondo';group.add(panel);
 // The image contains its lead tracery. A single solid stone reveal gives it
 // depth and joins the real opening; no second frame is printed on the glass.
 const shape=chapelGlassShape(s,-.22),hole=chapelGlassShape(s,.04);shape.holes.push(new THREE.Path(hole.getPoints()));
 const geometry=new THREE.ExtrudeGeometry(shape,{depth:.55,bevelEnabled:true,bevelSegments:1,bevelSize:.018,bevelThickness:.018,steps:1,curveSegments:1});geometry.translate(0,0,.10);
 const p=geometry.attributes.position,n=geometry.attributes.normal,uv=geometry.attributes.uv,colours=[],v=new THREE.Vector3(),normal=new THREE.Vector3(),rotation=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),group.rotation.y);
 for(let i=0;i<p.count;i++){
  v.fromBufferAttribute(p,i).applyQuaternion(rotation).add(group.position);normal.fromBufferAttribute(n,i).applyQuaternion(rotation);
  if(Math.abs(normal.y)>.7)uv.setXY(i,v.x/6,-v.z/6);else if(Math.abs(normal.x)>.7)uv.setXY(i,v.z/6,v.y/6);else uv.setXY(i,v.x/6,v.y/6);
  const shade=.43+.075*Math.sin(v.y*1.7+v.z*2.9)*Math.cos(v.z*.8);colours.push(shade,shade*.95,shade*.87);
 }
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));geometry.computeBoundingSphere();
 const stone=stoneMaterial||new THREE.MeshStandardMaterial({color:0x35312d,roughness:1,vertexColors:true});
 const frame=new THREE.Mesh(geometry,stone);frame.name='telaio-vetrata-in-spessore';group.add(frame);
 group.userData.artifact={id:s.id,side:s.side,suspended:false,integrated:true,depth:.55,selectiveEmission:true,dynamicLights:0,blackSunEmissive:false,opening:true};
 return{group,spec:s,materials:[stone,material],ready:art.ready.then(ok=>{panel.visible=ok;return ok;}),update(time){energy.value=s.energy*(1+.025*Math.sin(time*.12));},energy};
}
