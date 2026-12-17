import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';
import { escapeProgress, ESCAPE_INDEX } from '../events/hybrid-escape-state.js';
import { createEscapeCeiling } from './escape-ceiling.js';
import { abyssMaterial } from './abyss-material.js';
import { JOINTS as RUN_JOINTS, SLABS as RUN_SLABS, LANES as RUN_LANES } from '../events/escape-run.js';
export const JOINT_TELE=.55,JOINT_FALL=.8;   // giunti del soffitto: avviso (crepe, polvere, ombra), poi caduta

const clamp=THREE.MathUtils.clamp,smooth=(a,b,t)=>THREE.MathUtils.smoothstep(t,a,b);
const noise=n=>{const x=Math.sin(n*127.1+31.7)*43758.5453;return x-Math.floor(x);};
export const escapeWallOpenings=(z0,low=false)=>[{side:1,z:z0-17,w:1.8,bottom:2.05,h:5.75,panel:'escape-right'},{side:-1,z:z0-14.4,w:1.2,bottom:3.1,h:5.8,panel:'escape-left'}].slice(0,low?1:2);
function finishGeometry(g,origin=[0,0,0],scale=1.6){
 const p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv,col=[];
 for(let i=0;i<p.count;i++){
  const x=p.getX(i)+origin[0],y=p.getY(i)+origin[1],z=p.getZ(i)+origin[2],ny=n.getY(i);
  uv.setXY(i,(Math.abs(ny)>.6?x:Math.abs(n.getX(i))>.6?z:x)/scale,(Math.abs(ny)>.6?-z:y)/scale);
  const shade=(ny<-.4?.18:ny>.6?.42:.31)*(.90+.14*noise(x*5+z*2+y));col.push(shade,shade*.97,shade*.91);
 }
 g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.computeBoundingSphere();return g;
}
function slab(w,d,thickness,seed){
 const shape=new THREE.Shape(),points=[];
 for(let i=0;i<12;i++){const a=i/12*Math.PI*2,r=.82+.17*noise(seed+i*3.1);points.push([Math.cos(a)*w*.5*r,Math.sin(a)*d*.5*r]);}
 points.forEach(([x,z],i)=>i?shape.lineTo(x,z):shape.moveTo(x,z));shape.closePath();
 const g=new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:true,bevelSegments:1,bevelSize:.025,bevelThickness:.018,steps:1});g.rotateX(-Math.PI/2);g.translate(0,-thickness/2,0);return finishGeometry(g);
}
function concreteJoint(){
 // One chamfered structural block with broken ends, not stacked round drums.
 // Its long axis is installed along the roof; it tips upright during the fall.
 const ring=[[-.30,-.24],[-.25,-.32],[.24,-.31],[.32,-.22],[.30,.24],[.22,.31],[-.24,.32],[-.32,.22]],rows=[-.75,0,.75],p=[],quad=(a,b,c,d)=>p.push(...a,...b,...c,...a,...c,...d);
 const at=(row,i)=>{i%=ring.length;const[x,z]=ring[i],edge=row===1?0:1,rough=(noise(i*7+row*13)-.5)*.045;return[x+edge*rough,rows[row]+edge*(noise(i*3+row*11)-.5)*.045,z+edge*rough*.6];};
 for(let row=0;row<2;row++)for(let i=0;i<ring.length;i++)quad(at(row,i+1),at(row,i),at(row+1,i),at(row+1,i+1));
 for(const row of[0,2])for(let i=0;i<ring.length;i++){const a=at(row,i),b=at(row,i+1);p.push(0,rows[row],0,...(row===0?[...a,...b]:[...b,...a]));}
 const g=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(p,3)).setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(p.length/3*2),2));g.computeVertexNormals();finishGeometry(g,[0,6.83,0],1.8);
 const c=g.attributes.color;for(let i=0;i<c.count;i++)c.setXYZ(i,c.getX(i)*.45,c.getY(i)*.45,c.getZ(i)*.45);return g;
}
function breakSkirt(profile,source){
 const p=[],uv=[],col=[],quad=(a,b,c,d,shade)=>{for(const v of[a,b,c,a,c,d]){p.push(...v);uv.push((v[0]+v[2])/1.8,v[1]/1.8);col.push(shade,shade*.96,shade*.88);}};
 const row=profile.points,h=.24;
 for(const side of[1,2])for(let i=0;i<row.length-1;i++){
  const a=row[i],b=row[i+1];quad([a[0],-.004,a[side]],[b[0],-.004,b[side]],[b[0],-h,b[side]],[a[0],-h,a[side]],.30);
 }
 for(const i of[0,row.length-1]){const a=row[i];quad([a[0],-.004,a[1]],[a[0],-.004,a[2]],[a[0],-h,a[2]],[a[0],-h,a[1]],.23);}
 const a=row[0],b=row[row.length-1];quad([a[0],-h,a[1]],[b[0],-h,b[1]],[b[0],-h,b[2]],[a[0],-h,a[2]],.14);
 const g=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(p,3)).setAttribute('uv',new THREE.Float32BufferAttribute(uv,2)).setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.computeVertexNormals();g.computeBoundingSphere();
 const depth={value:0},mat=abyssMaterial(source,{uAbyssDepth:depth});mat.side=THREE.DoubleSide;const mesh=new THREE.Mesh(g,mat);mesh.name='frattura-pavimento-in-spessore';return{mesh,depth};
}
export function createHybridEscapeArt({parent,mats,bridge,z0,wallPanels=[],ceiling,reduced=false,low=!!globalThis.__lowQ}){
 const group=new THREE.Group();group.name='crollo-ibrido';group.visible=false;parent.add(group);
 const stone=mats.floorB.clone();stone.color.multiplyScalar(.45);stone.roughness=1;stone.roughnessMap=null;stone.normalScale?.set(.7,.7);
 const masonry=mats.brick.clone();masonry.roughness=1;
 const fracture=(mats.floorA||mats.stone).clone();fracture.color.set(0x5f5a53);fracture.roughness=1;fracture.roughnessMap=null;fracture.aoMap=null;fracture.normalScale.set(.65,.65);
 const floorSkin=mats.floorB.clone();floorSkin.roughness=1;floorSkin.roughnessMap=null;floorSkin.color.multiplyScalar(.68);
 const metal=mats.rust.clone();metal.color.set(0x29231e);metal.metalness=.12;metal.roughness=1;metal.roughnessMap=null;metal.metalnessMap=null;metal.normalScale.set(.55,.55);
 const beamParts=[],profile=new THREE.Shape();
 const outline=[[-.20,-.23],[.20,-.23],[.20,-.165],[.03,-.165],[.03,.165],[.20,.165],[.20,.23],[-.20,.23],[-.20,.165],[-.03,.165],[-.03,-.165],[-.20,-.165]];
 outline.forEach(([x,y],i)=>i?profile.lineTo(x,y):profile.moveTo(x,y));profile.closePath();
 const rolled=new THREE.ExtrudeGeometry(profile,{depth:3.4,bevelEnabled:true,bevelSize:.008,bevelThickness:.008,bevelSegments:1,steps:1});rolled.rotateY(Math.PI/2);rolled.translate(-1.7,0,0);beamParts.push(rolled);
 for(const x of[-1.2,0,1.2]){
  const plate=new THREE.BoxGeometry(.36,.34,.018).toNonIndexed();plate.translate(x,0,.052);beamParts.push(plate);
  for(const dx of[-.11,.11])for(const y of[-.11,.11]){const bolt=new THREE.CylinderGeometry(.026,.026,.018,6).toNonIndexed();bolt.rotateX(Math.PI/2);bolt.translate(x+dx,y,.073);beamParts.push(bolt);}
 }
 const beam=new THREE.Mesh(finishGeometry(mergeGeometries(beamParts),[0,2,z0-9.15],1.2),metal);beamParts.forEach(g=>g.dispose());beam.name='trave-corrosa-cadente';group.add(beam);
 const panels=[],wallRoot=new THREE.Group();wallRoot.name='muri-che-si-separano';parent.add(wallRoot);
 const openings=escapeWallOpenings(z0,low);
 for(let i=0;i<wallPanels.length;i++){
  const panel=wallPanels[i],s=openings[i],pivot=new THREE.Group(),y=(s.bottom+s.h)/2;pivot.position.set(s.side*6,y,s.z);panel.position.set(-s.side*6,-y,-s.z);pivot.add(panel);wallRoot.add(pivot);
  const raw=new THREE.BoxGeometry(.30,s.h-s.bottom,s.w).translate(s.side*.15,0,0).toNonIndexed(),p=raw.attributes.position,n=raw.attributes.normal,uv=raw.attributes.uv,P=[],N=[],UV=[],C=[];
  for(let k=0;k<p.count;k++){if(n.getX(k)===-s.side)continue;P.push(p.getX(k),p.getY(k),p.getZ(k));N.push(n.getX(k),n.getY(k),n.getZ(k));UV.push((p.getZ(k)-s.z)/2.1,(p.getY(k)+y)/1.05);C.push(.32,.30,.27);}
  const g=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(P,3)).setAttribute('normal',new THREE.Float32BufferAttribute(N,3)).setAttribute('uv',new THREE.Float32BufferAttribute(UV,2)).setAttribute('color',new THREE.Float32BufferAttribute(C,3));g.computeBoundingSphere();raw.dispose();finishGeometry(g,[s.side*6,y,s.z],1.2);const back=new THREE.Mesh(g,fracture);back.name='muratura-fratturata-in-spessore';pivot.add(back);panels.push({pivot,base:pivot.position.clone(),side:s.side});
 }
 const flyingSlab=new THREE.Mesh(slab(2.4,1.7,.34,19),[floorSkin,fracture]);flyingSlab.name='lastra-che-risale';group.add(flyingSlab);
 const deepSlab=new THREE.Mesh(flyingSlab.geometry,[floorSkin,fracture]);deepSlab.name='lastra-sotto-la-passerella';deepSlab.scale.set(.82,1,.76);group.add(deepSlab);
 const columnGeometry=concreteJoint(),jointConcrete=ceiling?.material||fracture;
 const rebarParts=[];for(const x of[-.17,.12]){const path=new THREE.CatmullRomCurve3([new THREE.Vector3(x,.60,.05),new THREE.Vector3(x,.87,.05),new THREE.Vector3(x+.08,.99,.025)]);rebarParts.push(new THREE.TubeGeometry(path,5,.011,5,false));}const joint=new THREE.ExtrudeGeometry(profile,{depth:.76,bevelEnabled:true,bevelSize:.008,bevelThickness:.008,bevelSegments:1,steps:1});joint.rotateY(Math.PI/2);joint.translate(-.38,.47,0);rebarParts.push(joint);for(let i=0;i<rebarParts.length;i++)if(rebarParts[i].index){const old=rebarParts[i];rebarParts[i]=old.toNonIndexed();old.dispose();}const rebarGeometry=mergeGeometries(rebarParts);rebarParts.forEach(g=>g.dispose());finishGeometry(rebarGeometry);
 const obstacle=new THREE.Group();obstacle.add(new THREE.Mesh(columnGeometry,jointConcrete),new THREE.Mesh(rebarGeometry,metal));obstacle.name='giunto-strutturale-sinistro';group.add(obstacle);
 const rightObstacle=new THREE.Group();rightObstacle.add(new THREE.Mesh(columnGeometry,jointConcrete),new THREE.Mesh(rebarGeometry,metal));rightObstacle.name='giunto-strutturale-destro';group.add(rightObstacle);
 const joints=[[obstacle,'impossible-run',-.52,16,1],[rightObstacle,'approach-left',.52,18.75,-1]].map(([mesh,stage,x,z,side])=>({mesh,stage,x,z,side,rest:new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI/2*side,.10*side,-.035*side)),landing:new THREE.Quaternion().setFromEuler(new THREE.Euler(.035*side,.10*side,-.035*side))}));
 const poseJoints=state=>{for(const j of joints){const begin=state.marks?.[j.stage],t=begin===undefined?-1:Math.max(0,state.age-begin-JOINT_TELE),fallTime=JOINT_FALL,hit=Math.max(0,t-fallTime),flight=Math.max(0,t)/fallTime;
  j.mesh.visible=true;j.mesh.position.set(j.x,t<fallTime?6.83-(6.83-.75)*flight*flight:.75+.035*Math.exp(-hit*8)*Math.sin(hit*23),z0-j.z);j.mesh.quaternion.slerpQuaternions(j.rest,j.landing,smooth(.08,.98,flight));
 }};
 const skirts=bridge.config.breaks.map(b=>{const s=breakSkirt(b,mats.stone);group.add(s.mesh);return s;});
 const count=low?16:32,rockGeo=slab(.34,.26,.18,29),rocks=new THREE.InstancedMesh(rockGeo,fracture,count);rocks.name='detriti-pietra-istanziati';rocks.frustumCulled=false;group.add(rocks);
 const pose=new THREE.Object3D(),rockColour=new THREE.Color();
 for(let i=0;i<count;i++){pose.position.set(0,-4,z0-13);pose.updateMatrix();rocks.setMatrixAt(i,pose.matrix);rockColour.setRGB(.75+.25*noise(i),.73+.24*noise(i),.68+.20*noise(i));rocks.setColorAt(i,rockColour);}rocks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
 const dustCount=low?20:52,dustPosition=new Float32Array(dustCount*3),dustGeometry=new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(dustPosition,3).setUsage(THREE.DynamicDrawUsage));
 const dustMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uSize:{value:low?24:32},uOpacity:{value:0}},vertexShader:'uniform float uSize;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(uSize/max(.5,-p.z),1.,14.);}',fragmentShader:'uniform float uOpacity;void main(){vec2 p=gl_PointCoord-.5;float r=dot(p,p);float a=(1.-smoothstep(.01,.25,r))*uOpacity;gl_FragColor=vec4(.30,.25,.19,a);#include <colorspace_fragment>\n}'});
 // Shader includes must start on their own line.
 dustMaterial.fragmentShader=dustMaterial.fragmentShader.replace(';#include',';\n#include');
 const dust=new THREE.Points(dustGeometry,dustMaterial);dust.name='polvere-crollo';dust.frustumCulled=false;group.add(dust);
 const cracks=[],crackColour=[];
 for(let j=0;j<5;j++){
  let x=(noise(j)-.5)*1.3,z=z0-7.5-j*2.7;
  for(let i=0;i<7;i++){const nx=x+(noise(i+j*8)-.5)*.24,nz=z-.19-noise(i+j)*.17,w=.010*(1-i/9);for(const v of[[x-w,.008,z],[x+w,.008,z],[nx,.008,nz]]){cracks.push(...v);crackColour.push(.08,.065,.047);}x=nx;z=nz;}
 }
 const cg=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(cracks,3)).setAttribute('color',new THREE.Float32BufferAttribute(crackColour,3));cg.computeVertexNormals();cg.computeBoundingSphere();
 const crackMesh=new THREE.Mesh(cg,new THREE.MeshBasicMaterial({vertexColors:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));crackMesh.name='crepe-progressive';group.add(crackMesh);
 // Corsa: ombre di avviso a terra, polvere che cade dal punto dell'impatto e macerie piccole (inciampo). Tutto nel gruppo del crollo: esiste solo durante la fuga.
 const shadowTex=(()=>{const n=64,d=new Uint8Array(n*n*4);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=(x+.5)/n*2-1,v=(y+.5)/n*2-1,r=Math.min(1,Math.hypot(u,v)),a=Math.pow(1-r*r,1.6),i=(y*n+x)*4;d[i]=150;d[i+1]=26;d[i+2]=16;d[i+3]=Math.round(255*a);}const t=new THREE.DataTexture(d,n,n,THREE.RGBAFormat);t.magFilter=t.minFilter=THREE.LinearFilter;t.needsUpdate=true;return t;})();
 const spots=[...RUN_JOINTS.map(j=>({x:j.x,d:j.d,w:1.35,l:1.7,joint:true})),...RUN_SLABS.map(h=>({x:RUN_LANES[h.lane],d:h.d,w:1.25,l:1.1,joint:false}))];
 for(const sp of spots){sp.material=new THREE.MeshBasicMaterial({map:shadowTex,transparent:true,opacity:0,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,fog:false});sp.mesh=new THREE.Mesh(new THREE.PlaneGeometry(1,1),sp.material);sp.mesh.rotation.x=-Math.PI/2;sp.mesh.position.set(sp.x,.03,z0-sp.d);sp.mesh.scale.set(sp.w,sp.l,1);sp.mesh.visible=false;sp.mesh.renderOrder=3;group.add(sp.mesh);}
 const teleN=8,teleGeo=new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(new Float32Array(spots.length*teleN*3),3).setUsage(THREE.DynamicDrawUsage));
 const teleDust=new THREE.Points(teleGeo,new THREE.PointsMaterial({color:0x9c907e,size:.075,sizeAttenuation:true,transparent:true,opacity:0,depthWrite:false,fog:false}));teleDust.frustumCulled=false;teleDust.name='polvere-avviso';teleDust.visible=false;group.add(teleDust);
 const slabGeo=slab(1.0,.84,.30,41),slabMeshes=RUN_SLABS.map((h,i)=>{const m=new THREE.Mesh(slabGeo,[floorSkin,fracture]);m.name='macerie-corsa-'+h.id;m.visible=false;m.rotation.set(0,i*1.7,0);group.add(m);return m;});
 const warn=new Float32Array(spots.length);
 const roof=createEscapeCeiling({parent:ceiling?.parent||parent,ceiling,z0,metal,low,reduced});
 const wingPivots=[];for(const side of[-1,1]){const pivot=new THREE.Group();pivot.position.set(side*6,6.22,z0-9.15);const wing=new THREE.Mesh(beam.geometry,metal);wing.scale.x=4.3/3.4;wing.position.x=-side*2.15;pivot.add(wing);roof.root.add(pivot);wingPivots.push({pivot,side});}
 const ribParts=[],supportAngles={value:new THREE.Vector4()};let supportIndex=0;
 for(const [bay,x,zz]of[[2,-.52,16],[3,.52,18.75]])for(const side of[-1,1]){
  const end=x+side*.25,span=Math.abs(side*6-end),girder=new THREE.ExtrudeGeometry(profile,{depth:span,bevelEnabled:true,bevelSize:.008,bevelThickness:.008,bevelSegments:1,steps:1});girder.rotateY(Math.PI/2);girder.translate(side<0?-6:end,6.22,z0-zz);
  // Shallow bearing seats are welded into the same girder batch and bend with
  // its wall anchor. Nothing new is suspended independently under the roof.
  const seat=new THREE.BoxGeometry(.22,.18,1.08).toNonIndexed();seat.translate(end+side*.045,6.39,z0-zz);const parts=[girder,seat];for(const dz of[-.40,.40]){const bolt=new THREE.CylinderGeometry(.026,.026,.025,6).toNonIndexed();bolt.translate(end+side*.045,6.493,z0-zz+dz);parts.push(bolt);}
  const rib=mergeGeometries(parts);parts.forEach(g=>g.dispose());finishGeometry(rib,[0,0,0],1.2);const count=rib.attributes.position.count,mask=[],pivot=[];for(let k=0;k<count;k++){for(let j=0;j<4;j++)mask.push(j===supportIndex?1:0);pivot.push(side*6,6.22);}rib.setAttribute('supportMask',new THREE.Float32BufferAttribute(mask,4));rib.setAttribute('supportPivot',new THREE.Float32BufferAttribute(pivot,2));ribParts.push(rib);supportIndex++;
 }
 const supportMaterial=metal.clone();supportMaterial.onBeforeCompile=shader=>{shader.uniforms.uRoofAngles=supportAngles;shader.vertexShader='attribute vec4 supportMask;attribute vec2 supportPivot;uniform vec4 uRoofAngles;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
 float roofAngle=dot(supportMask,uRoofAngles),roofC=cos(roofAngle),roofS=sin(roofAngle);mat2 roofTurn=mat2(roofC,roofS,-roofS,roofC);objectNormal.xy=roofTurn*objectNormal.xy;`);shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n transformed.xy=supportPivot+roofTurn*(transformed.xy-supportPivot);');};supportMaterial.customProgramCacheKey=()=> 'hanging-roof-girders-1';
 const ribs=new THREE.Mesh(mergeGeometries(ribParts),supportMaterial);ribs.name='nervature-portanti-dei-giunti';ribs.frustumCulled=false;roof.root.add(ribs);ribParts.forEach(g=>g.dispose());
 // The source members exist before the cinematic, not only after its trigger.
 roof.root.add(beam,obstacle,rightObstacle);
 const resetRoof=roof.reset;roof.reset=()=>{resetRoof();for(const w of wingPivots)w.pivot.rotation.set(0,0,0);supportAngles.value.set(0,0,0,0);beam.visible=true;beam.position.set(0,6.22,z0-9.15);beam.rotation.set(.025,.025,-.055);poseJoints({age:0,marks:{}});};roof.reset();
 const restoreMeshes=[flyingSlab,deepSlab,obstacle,rightObstacle],restoreY=new Float32Array(4),restoreRockY=new Float32Array(count);
 const wallsPose=opened=>{
  for(let i=0;i<panels.length;i++){const{pivot,base,side}=panels[i];pivot.position.copy(base);pivot.position.x-=side*opened*(1.4+i*.3);pivot.position.y+=opened*(1.2+i*.14);pivot.rotation.set(opened*.12,side*opened*.36,side*opened*.45);}
 };
 return{group,wallRoot,ceiling:roof,skirts,beam,obstacle,rightObstacle,joints,flyingSlab,deepSlab,panels,rocks,dust,ready:Promise.resolve(),
  update(state,player){
   const {index,elapsed,age,marks={}}=state,p=id=>escapeProgress(state,id),id=state.stage?.id;
   roof.update(state);for(let k=0;k<4;k++){const b=roof.bays[k<2?2:3],side=k%2?1:-1;supportAngles.value.setComponent(k,side*.62*smooth(0,.65,age-b.release));}bridge.setRoofOpen?.(roof.openness);for(const w of wingPivots)w.pivot.rotation.z=w.side*smooth(0,1.5,age-4.1)*.24;
   const gStart=marks['first-flight'],gravity=gStart===undefined?0:Math.max(0,age-gStart),opened=smooth(0,4.2,gravity),fall=smooth(1.7,4.3,age);
   const a=8*smooth(.8,2.8,p('approach-gap')*2.8),b=8*smooth(.9,3,p('last-run')*3);
   bridge.setManual(8*fall,8*fall*.97,a,b);bridge.setReality(smooth(0,1.25,gravity));
   for(let i=0;i<skirts.length;i++){const d=bridge.breakDepth.getComponent(i);skirts[i].mesh.position.y=-d;skirts[i].depth.value=d;}
   // Accelerating fall, a small damped impact, then a continuous sideways
   // release. Nothing teleports or recycles through the camera frustum.
   const bt=Math.max(0,age-4.1),impact=Math.sqrt((6.22-1.56)/1.62),after=Math.max(0,bt-impact),release=marks['approach-gap']===undefined?0:Math.max(0,age-marks['approach-gap']);
   const beamY=bt<impact?6.22-1.62*bt*bt:1.56+.07*Math.exp(-after*7)*Math.sin(after*20);
   beam.position.set(-1.6*release,beamY-2.1*release*release,z0-9.15);beam.rotation.set(.025,.025+release*.21,-.055+.06*smooth(0,impact,bt)-release*.40);beam.visible=release<5.4;
   wallsPose(opened);
   if(opened>0)for(let i=0;i<panels.length;i++){const pivot=panels[i].pivot;const drift=opened*.08*Math.sin(gravity*.6+i);pivot.position.y+=drift;pivot.rotation.z+=drift*.12;}
   const lift=smooth(0,5.6,gravity);flyingSlab.visible=gravity>0;flyingSlab.position.set(-2.0,-.45+lift*2.8+lift*.12*Math.sin(gravity*.8),z0-15.5);flyingSlab.rotation.set(lift*.23,lift*.43,lift*.15);
   deepSlab.visible=gravity>0;deepSlab.position.set(2.9,-4.1+lift*1.6,z0-17.8);deepSlab.rotation.set(.17*lift,-.4*lift,-.18*lift);
   poseJoints(state);
   const live=globalThis.__lowQ?Math.min(16,count):count;rocks.count=live;
   for(let i=0;i<live;i++){
    const source=roof.debris(i,state),birth=source.birth,t=Math.max(0,age-birth),liftAt=gStart===undefined?Infinity:Math.max(gStart,birth+1.6),startT=Math.max(0,liftAt-birth),atLift=Math.max(-12,source.y-3.1*startT*startT),blend=smooth(0,4.6,age-liftAt),target=.7+noise(i+3)*2.8;
    const fallY=Math.max(-12,source.y-3.1*t*t);pose.position.set(source.x+blend*.13*Math.sin(gravity*.6+i),age<liftAt?fallY:THREE.MathUtils.lerp(atLift,target,blend)+blend*.10*Math.sin(gravity*.8+i),source.z);
    pose.rotation.set(i*.8+t*(reduced?.025:.075),i+t*.07,i*.4+gravity*.10);pose.scale.setScalar(age>=birth?.45+noise(i+17)*.9:0);pose.updateMatrix();rocks.setMatrixAt(i,pose.matrix);
   }rocks.instanceMatrix.needsUpdate=true;rocks.visible=age>1.8;
   // World-anchored dust, released at actual impacts instead of following the
   // view. One small pass, bounded lifetime, no large translucent cards.
   let burstAge=age-1.8,originX=0,originY=3.0,originZ=z0-8.5;
   const beamHit=4.1+Math.sqrt(4.66/1.62);if(age>=beamHit){burstAge=age-beamHit;originY=1.45;originZ=z0-9.15;}
   if(marks['impossible-run']!==undefined){burstAge=age-marks['impossible-run']-(JOINT_TELE+JOINT_FALL);originX=-.52;originY=.35;originZ=z0-16.0;}
   if(marks['approach-left']!==undefined){burstAge=age-marks['approach-left']-(JOINT_TELE+JOINT_FALL);originX=.52;originY=.35;originZ=z0-18.75;}
   const roofDust=roof.dust(state),ceilingDust=roofDust&&(burstAge<0||burstAge>1.3);if(ceilingDust){burstAge=roofDust.age;originX=roofDust.x;originY=roofDust.y;originZ=roofDust.z;}
   dustGeometry.setDrawRange(0,globalThis.__lowQ?Math.min(20,dustCount):dustCount);dust.visible=burstAge>=0&&burstAge<2.8;dustMaterial.uniforms.uOpacity.value=(globalThis.__lowQ?.09:.13)*smooth(0,.15,burstAge)*(1-smooth(.5,2.8,burstAge));
   for(let i=0;i<dustCount;i++){const t=Math.max(0,burstAge-noise(i)*.15);dustPosition[i*3]=originX+(noise(i+31)-.5)*(1+t*.9);dustPosition[i*3+1]=ceilingDust?originY-.1-noise(i+47)*.25-t*.9-t*t*.22:originY+noise(i+47)*.7+t*.18;dustPosition[i*3+2]=originZ+(noise(i+79)-.5)*(1+t*.8);}dustGeometry.attributes.position.needsUpdate=true;
   cg.setDrawRange(0,Math.floor(Math.min(1,age/6)*cracks.length/9)*3);
  },
  // La fuga e' finita: il crollo resta com'e'. Solo la polvere del crollo si dirada, il resto non si muove piu'.
  // Corsa: avviso a terra (ombra + polvere) per giunti e macerie piccole, e macerie piccole in caduta. Chiamare ogni frame dopo run.update().
  updateRun(run,state){
   const marks=state?.marks||{},age=state?.age||0,pos=teleGeo.attributes.position.array;let live=false;
   for(let k=0;k<spots.length;k++){
    const sp=spots[k];let w=0,tt=0,active=false;
    if(sp.joint){const b=marks[RUN_JOINTS[k].stage];if(b!==undefined){tt=age-b;w=smooth(0,JOINT_TELE*.8,tt)*(1-smooth(JOINT_TELE+JOINT_FALL,JOINT_TELE+JOINT_FALL+.6,tt));active=tt>=0&&tt<JOINT_TELE+JOINT_FALL;}}
    else{const st=run?.slabs_?.[k-RUN_JOINTS.length];if(st?.pose){w=st.pose.warn;tt=run.time-st.t0;active=st.pose.phase==='warn'||st.pose.phase==='fall';}}
    sp.mesh.visible=w>.01;sp.material.opacity=.85*w;
    for(let n=0;n<teleN;n++){const i=(k*teleN+n)*3,fallT=(tt*1.9+noise(k*13+n*7)*3)%1;pos[i]=sp.x+(noise(k*31+n*5)-.5)*sp.w*.8;pos[i+1]=active?6-5.9*fallT*fallT:-9;pos[i+2]=z0-sp.d+(noise(k*17+n*3)-.5)*sp.l*.7;}
    live||=active;
   }
   teleGeo.attributes.position.needsUpdate=true;teleDust.visible=live;teleDust.material.opacity=.55;
   RUN_SLABS.forEach((h,i)=>{const pose=run?.slabs_?.[i]?.pose,m=slabMeshes[i];if(!pose||pose.phase==='warn'||pose.phase==='idle'){m.visible=false;return;}
    const f=pose.phase==='fall'?(6.2-pose.y)/5.9:1;m.visible=true;m.position.set(RUN_LANES[h.lane],pose.phase==='fall'?pose.y:.15,z0-h.d);m.rotation.x=(1-f)*.5+.05;m.rotation.z=(1-f)*-.35+.04;});
  },
  hideRun(){for(const sp of spots){sp.mesh.visible=false;sp.material.opacity=0;}teleDust.visible=false;for(const m of slabMeshes)m.visible=false;},
  settle(){dust.visible=false;flyingSlab.visible=false;deepSlab.visible=false;},
  beginRestore(){restoreMeshes.forEach((m,i)=>restoreY[i]=m.position.y);for(let i=0;i<rocks.count;i++){rocks.getMatrixAt(i,pose.matrix);restoreRockY[i]=pose.matrix.elements[13];}},
  restore(factor){wallsPose(factor);restoreMeshes.forEach((m,i)=>m.position.y=THREE.MathUtils.lerp(-2.2,restoreY[i],factor));for(let i=0;i<rocks.count;i++){rocks.getMatrixAt(i,pose.matrix);pose.matrix.elements[13]=restoreRockY[i]-(1-factor)*6;rocks.setMatrixAt(i,pose.matrix);}rocks.instanceMatrix.needsUpdate=true;cg.setDrawRange(0,Math.floor(factor*cracks.length/9)*3);},
  restoreSkirts(){for(let i=0;i<skirts.length;i++){const d=bridge.breakDepth.getComponent(i);skirts[i].mesh.position.y=-d;skirts[i].depth.value=d;}},
  resetWalls(){for(const p of panels){p.pivot.position.copy(p.base);p.pivot.rotation.set(0,0,0);}},
  restoreWalls(factor){wallsPose(factor);},
  hide(){group.visible=false;this.hideRun();this.resetWalls();},
 };
}
