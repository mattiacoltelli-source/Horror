import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';
import { abyssMaterial } from './abyss-material.js';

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
export function createHybridEscapeArt({parent,mats,bridge,z0,wallPanels=[],reduced=false,low=!!globalThis.__lowQ}){
 const group=new THREE.Group();group.name='crollo-ibrido';group.visible=false;parent.add(group);
 const stone=mats.floorB.clone();stone.color.multiplyScalar(.45);stone.roughness=1;stone.roughnessMap=null;stone.normalScale?.set(.7,.7);
 const masonry=mats.brick.clone();masonry.roughness=1;
 const metal=mats.rust.clone();metal.color.set(0x29231e);metal.metalness=.12;metal.roughness=1;metal.roughnessMap=null;metal.metalnessMap=null;metal.normalScale.set(.55,.55);
 const beamParts=[];
 for(const y of[-.19,.19]){const g=new THREE.BoxGeometry(3.4,.065,.40);g.translate(0,y,0);beamParts.push(g);}
 beamParts.push(new THREE.BoxGeometry(3.4,.33,.06));
 const beam=new THREE.Mesh(finishGeometry(mergeGeometries(beamParts),[0,2,z0-9.15],1.2),metal);beamParts.forEach(g=>g.dispose());beam.name='trave-corrosa-cadente';group.add(beam);
 const panels=[],wallRoot=new THREE.Group();wallRoot.name='muri-che-si-separano';parent.add(wallRoot);
 const openings=escapeWallOpenings(z0,low);
 for(let i=0;i<wallPanels.length;i++){
  const panel=wallPanels[i],s=openings[i],pivot=new THREE.Group(),y=(s.bottom+s.h)/2;pivot.position.set(s.side*6,y,s.z);panel.position.set(-s.side*6,-y,-s.z);pivot.add(panel);wallRoot.add(pivot);
  const raw=new THREE.BoxGeometry(.30,s.h-s.bottom,s.w).translate(s.side*.15,0,0).toNonIndexed(),p=raw.attributes.position,n=raw.attributes.normal,uv=raw.attributes.uv,P=[],N=[],UV=[],C=[];
  for(let k=0;k<p.count;k++){if(n.getX(k)===-s.side)continue;P.push(p.getX(k),p.getY(k),p.getZ(k));N.push(n.getX(k),n.getY(k),n.getZ(k));UV.push((p.getZ(k)-s.z)/2.1,(p.getY(k)+y)/1.05);C.push(.32,.30,.27);}
  const g=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(P,3)).setAttribute('normal',new THREE.Float32BufferAttribute(N,3)).setAttribute('uv',new THREE.Float32BufferAttribute(UV,2)).setAttribute('color',new THREE.Float32BufferAttribute(C,3));g.computeBoundingSphere();raw.dispose();const back=new THREE.Mesh(g,masonry);back.name='muratura-fratturata-in-spessore';pivot.add(back);panels.push({pivot,base:pivot.position.clone(),side:s.side});
 }
 const flyingSlab=new THREE.Mesh(slab(2.2,1.5,.28,19),stone);flyingSlab.name='lastra-che-risale';group.add(flyingSlab);
 const obstacle=new THREE.Mesh(slab(.82,.82,1.50,83),stone);obstacle.name='moncone-pilastro-corsia-sinistra';group.add(obstacle);
 const skirts=bridge.config.breaks.map(b=>{const s=breakSkirt(b,mats.stone);group.add(s.mesh);return s;});
 const count=low?16:32,rockGeo=slab(.34,.26,.18,29),rocks=new THREE.InstancedMesh(rockGeo,stone,count);rocks.name='detriti-pietra-istanziati';rocks.frustumCulled=false;group.add(rocks);
 const pose=new THREE.Object3D(),rockColour=new THREE.Color();
 for(let i=0;i<count;i++){pose.position.set(0,-4,z0-13);pose.updateMatrix();rocks.setMatrixAt(i,pose.matrix);rockColour.setRGB(.75+.25*noise(i),.73+.24*noise(i),.68+.20*noise(i));rocks.setColorAt(i,rockColour);}rocks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
 const dustCount=low?20:52,dustPosition=new Float32Array(dustCount*3),dustGeometry=new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(dustPosition,3).setUsage(THREE.DynamicDrawUsage));
 const dustMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uSize:{value:low?30:42},uOpacity:{value:0}},vertexShader:'uniform float uSize;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(uSize/max(.5,-p.z),1.,22.);}',fragmentShader:'uniform float uOpacity;void main(){vec2 p=gl_PointCoord-.5;float r=dot(p,p);float a=(1.-smoothstep(.01,.25,r))*uOpacity;gl_FragColor=vec4(.30,.25,.19,a);#include <colorspace_fragment>\n}'});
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
 return{group,wallRoot,skirts,beam,obstacle,panels,rocks,dust,ready:Promise.resolve(),
  update({index,elapsed,age,state,retryAge},player){
   const reveal=index>=6?1:0,opened=index>=7?1:smooth(0,1.15,index===6?elapsed:0),fall=index<6?smooth(1.7,4.0,age):1;
   const sideDepth=8*fall;let a=index>=5?8: index===4?8*smooth(1.1,2.4,elapsed):0,b=index>=12?8:index===11?8*smooth(2.4,4.3,elapsed):0;
   bridge.setManual(sideDepth,sideDepth*.97,a,b);
   bridge.setReality(opened);
   for(let i=0;i<skirts.length;i++){const d=bridge.breakDepth.getComponent(i);skirts[i].mesh.position.y=-d;skirts[i].depth.value=d;}
   const fallAway=index>4?1:index===4?smooth(0,.8,elapsed):0;beam.position.set(-2.8*fallAway,6.25-4.83*smooth(4.0,6.8,age)-4*fallAway*fallAway,z0-9.15);beam.rotation.set(.04,.04,-.10+.17*smooth(3.8,7.2,age)-fallAway*.8);beam.visible=index<7;
   for(let i=0;i<panels.length;i++){
    const {pivot,base,side}=panels[i];pivot.position.copy(base);pivot.position.x-=side*opened*(1.4+i*.3);pivot.position.y+=opened*(1.2+Math.sin(age*.23+i)*.3);pivot.rotation.set(opened*.12,side*opened*.36,side*opened*.45);
   }
   flyingSlab.visible=index>=6;flyingSlab.position.set(-2.2,opened*(2.2+Math.sin(age*.3)*.35),z0-15.5);flyingSlab.rotation.set(opened*.22,opened*.43,opened*.17);
   obstacle.visible=index>=8;const drop=index===8?smooth(.25,2.4,elapsed):index>8?1:0;obstacle.position.set(-.63,6.8-6.05*drop,z0-16.95);obstacle.rotation.set(.05,.13,-.06);
   const live=globalThis.__lowQ?Math.min(16,count):count;rocks.count=live;
   for(let i=0;i<live;i++){
    const cycle=(age*.48+noise(i)*2.1)%2.1,side=i%2?-1:1,x=side*(1.55+noise(i+2)*2.7),initialY=3.0+noise(i+7)*2.0;
    pose.position.set(x+Math.sin(age*.31+i)*.16,reveal?1.0+noise(i+3)*1.4+cycle*1.5:initialY-cycle*cycle*2.3,z0-8.3-noise(i+11)*12.3);
    pose.rotation.set(age*(reduced?.04:.13)+i*.8,i+age*.10,i*.4);const scale=.45+noise(i+17)*1.0;pose.scale.setScalar(scale);pose.updateMatrix();rocks.setMatrixAt(i,pose.matrix);
   }rocks.instanceMatrix.needsUpdate=true;rocks.visible=age>1.8;
   const burst=index===0?smooth(.5,2.5,elapsed)*(1-smooth(3,4.5,elapsed)):index===3?1-smooth(.25,.75,elapsed):index===6?1-smooth(.3,1.15,elapsed):index===10?1-smooth(.15,.85,elapsed):0;
   dustGeometry.setDrawRange(0,globalThis.__lowQ?Math.min(20,dustCount):dustCount);
   dustMaterial.uniforms.uOpacity.value=(globalThis.__lowQ?.07:.15)*burst;
   for(let i=0;i<dustCount;i++){dustPosition[i*3]=(noise(i+31)-.5)*3.2;dustPosition[i*3+1]=.45+noise(i+47)*2.8+elapsed*.18;dustPosition[i*3+2]=player.z-1.6-noise(i+79)*4.5;}dustGeometry.attributes.position.needsUpdate=true;
   cg.setDrawRange(0,Math.floor(Math.min(1,age/6)*cracks.length/9)*3);
  },
  restoreSkirts(){for(let i=0;i<skirts.length;i++){const d=bridge.breakDepth.getComponent(i);skirts[i].mesh.position.y=-d;skirts[i].depth.value=d;}},
  resetWalls(){for(const p of panels){p.pivot.position.copy(p.base);p.pivot.rotation.set(0,0,0);}},
  restoreWalls(factor){for(let i=0;i<panels.length;i++){const p=panels[i];p.pivot.position.copy(p.base);p.pivot.position.x-=p.side*factor*(1.4+i*.3);p.pivot.position.y+=factor*1.2;p.pivot.rotation.set(factor*.12,p.side*factor*.36,p.side*factor*.45);}},
  hide(){group.visible=false;this.resetWalls();},
 };
}
