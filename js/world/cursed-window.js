import * as THREE from 'three';
import { artifactTexture } from './artifact-textures.js';
export const CURSED_WINDOW={x:-8.8,y:10.8,z:-866,width:6.67,height:20};
export function createCursedWindow({parent}){
 const s=CURSED_WINDOW,group=new THREE.Group();group.name='vetrata-maledetta-sospesa';group.position.set(s.x,s.y,s.z);parent.add(group);
 const art=artifactTexture('cursed-glass'),energy={value:.54};
 const lead=new THREE.MeshStandardMaterial({color:0x151819,roughness:.88,metalness:.45});
 const material=new THREE.MeshStandardMaterial({map:art.texture,color:0xbab5b0,roughness:.67,metalness:.08,alphaTest:.5,side:THREE.DoubleSide});
 material.onBeforeCompile=shader=>{shader.uniforms.uGlassEnergy=energy;shader.fragmentShader='uniform float uGlassEnergy;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
  float glassMax=max(sampledDiffuseColor.r,max(sampledDiffuseColor.g,sampledDiffuseColor.b));
  float glassMin=min(sampledDiffuseColor.r,min(sampledDiffuseColor.g,sampledDiffuseColor.b));
  float colouredGlass=smoothstep(.008,.06,glassMax-glassMin)*smoothstep(.006,.035,glassMax);
  totalEmissiveRadiance+=sampledDiffuseColor.rgb*colouredGlass*uGlassEnergy;`);};
 material.customProgramCacheKey=()=> 'cursed-coloured-glass-1';
 const panel=new THREE.Mesh(new THREE.PlaneGeometry(s.width,s.height),material);panel.position.set(0,s.height/2,.132);panel.name='vetri-colore-senza-sfondo';group.add(panel);
 const W=s.width*.93,H=s.height*.975,spring=H-W*.75,t=.14;
 const outline=(w,h,bottom)=>{const a=new THREE.Shape();a.moveTo(-w/2,bottom);a.lineTo(w/2,bottom);a.lineTo(w/2,spring);a.quadraticCurveTo(w/2,spring+(h-spring)*.62,0,h);a.quadraticCurveTo(-w/2,spring+(h-spring)*.62,-w/2,spring);a.closePath();return a;};
 const shape=outline(W,H,.14),hole=outline(W-2*t,H-t,.14+t);shape.holes.push(new THREE.Path(hole.getPoints(20)));
 const frame=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.24,bevelEnabled:false,curveSegments:16}),lead);frame.name='telaio-vetrata-in-spessore';frame.position.z=-.12;group.add(frame);
 group.userData.artifact={suspended:true,depth:.24,selectiveEmission:true,dynamicLights:0,blackSunEmissive:false};
 return{group,materials:[lead,material],ready:art.ready,update(time){energy.value=.54*(1+.025*Math.sin(time*.12));},energy};
}
