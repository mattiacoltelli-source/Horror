// Authored, matching concrete fractures. Every moving piece starts in its own
// geometric opening; deterministic poses also reconstruct local checkpoints.
import * as THREE from 'three';
import { ESCAPE_STAGES, ESCAPE_INDEX } from '../events/hybrid-escape-state.js';
const smooth=(a,b,t)=>THREE.MathUtils.smoothstep(t,a,b),noise=n=>{const f=Math.sin(n*127.1+31.7)*43758.5453;return f-Math.floor(f);};
export const ROOF_BAYS=[
 {id:'beam',z:9.15,w:6.7,d:2.3,at:4.1},
 {id:'gap',z:12.0,w:8.1,d:2.65,stage:'approach-gap',pre:'under-beam',delay:.8},
 {id:'left',z:16,w:8.8,d:2.8,stage:'impossible-run',pre:'revelation',delay:.2},
 {id:'right',z:18.75,w:9.2,d:2.6,stage:'approach-left',pre:'past-left-debris',delay:.2},
 {id:'last',z:21.7,w:9.6,d:2.65,stage:'last-run',pre:'past-right-debris',delay:.65},
 {id:'arrival',z:24.7,w:9.2,d:2.8,stage:'last-run',pre:'past-right-debris',delay:3.85},
];
export function roofRelease(s,b){if(b.at!=null)return b.at;const m=s.marks||{};return m[b.stage]!=null?m[b.stage]+b.delay:m[b.pre]!=null?m[b.pre]+ESCAPE_STAGES[ESCAPE_INDEX[b.pre]].duration+b.delay:Infinity;}
const PROFILE=[[-.98,-.66],[-.91,-.94],[-.53,-.90],[-.34,-1],[-.04,-.91],[.24,-.98],[.55,-.89],[.83,-.96],[.98,-.65],[.92,-.22],[1,.09],[.94,.69],[.69,.95],[.34,.88],[.12,1],[-.22,.93],[-.56,.99],[-.89,.83],[-1,.42],[-.93,.01]];
export const roofOutline=(b,z0,i)=>{const a=PROFILE.map(([x,z],k)=>[x*b.w*.5+(noise(k+i*29)-.5)*.045,z0-b.z+z*b.d*.5]),out=[];for(let k=0;k<a.length;k++){const p=a[k],q=a[(k+1)%a.length];out.push(p);if(k%3===0){const x=(p[0]+q[0])*.5,z=(p[1]+q[1])*.5,dx=-x,dz=z0-b.z-z,len=Math.hypot(dx,dz),chip=.025+.045*noise(k+i*13);out.push([x+dx/len*chip,z+dz/len*chip]);}}return out;};
const shapeOf=points=>{const sh=new THREE.Shape();points.forEach(([x,z],i)=>i?sh.lineTo(x,-z):sh.moveTo(x,-z));sh.closePath();return sh;};
function concreteGeometry(shape,origin,height){
 const g=new THREE.ExtrudeGeometry(shape,{depth:.30,steps:2,bevelEnabled:false,curveSegments:1});g.rotateX(-Math.PI/2);
 const p=g.attributes.position,uv=g.attributes.uv,col=[];
 for(let i=0;i<p.count;i++){
  const x=p.getX(i)+origin[0],z=p.getZ(i)+origin[1],y=p.getY(i);
  if(Math.abs(y-.15)<.01){p.setX(i,p.getX(i)+.026*Math.sin(x*11+z*13));p.setZ(i,p.getZ(i)+.025*Math.cos(x*17-z*9));}
 }
 g.computeVertexNormals();const n=g.attributes.normal;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i)+origin[0],z=p.getZ(i)+origin[1],y=p.getY(i)+height,ny=n.getY(i),vertical=Math.abs(ny)<.7;
  uv.setXY(i,vertical?(Math.abs(n.getX(i))>.5?z:x)/1.8:x/1.8,vertical?y/1.8:-z/1.8);
  const shade=(ny<-.7?.176:ny>.7?.25:.38)*(vertical?.82+.26*noise(x*7+y*13+z*5):1);col.push(shade,shade*(vertical?.96:1),shade*(vertical?.87:1));
 }
 g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.computeBoundingSphere();return g;
}
export function createEscapeCeiling({parent,ceiling,z0,height=6.5,metal,low=false,reduced=false}){
 const root=new THREE.Group();root.name='soffitto-fratturato';parent.add(root);
 const material=ceiling?.material||new THREE.MeshStandardMaterial({color:0x77736c,roughness:1,vertexColors:true});
 const bays=ROOF_BAYS.map((b,i)=>({...b,points:roofOutline(b,z0,i),pieces:[],release:Infinity,progress:0}));
 const outer=shapeOf([[-6,z0],[6,z0],[6,z0-36],[-6,z0-36]]);
 for(const b of bays)outer.holes.push(new THREE.Path(shapeOf(b.points).getPoints()));
 const frame=new THREE.Mesh(concreteGeometry(outer,[0,0],height),material);frame.position.y=height;frame.name='soletta-con-aperture-reali';root.add(frame);
 if(ceiling){ceiling.geometry.dispose();ceiling.removeFromParent();}
 const cracks=[],crackOwners=[],ends=[];
 const line=(a,v,width,piece=null)=>{const dx=v[0]-a[0],dz=v[1]-a[1],len=Math.hypot(dx,dz);if(len<.0001)return;for(const p of[[a[0]-dz/len*width,a[1]],[a[0]+dz/len*width,a[1]],[v[0]+dz/len*width,v[1]],[a[0]-dz/len*width,a[1]],[v[0]+dz/len*width,v[1]],[v[0]-dz/len*width,v[1]]]){cracks.push(p[0],height-.004,p[1]);crackOwners.push(piece);}};
 for(let j=0;j<bays.length;j++){
  const b=bays[j],cx=(j%2?-.12:.15),cz=z0-b.z,centre=[cx,cz],parts=low?2:3,n=b.points.length;
  // Shared crooked spokes partition each bay exactly, with no rectangular caps.
  const cuts=Array.from({length:parts},(_,k)=>Math.floor(k*n/parts));
  const spokes=cuts.map((v,k)=>{const a=b.points[v],dx=a[0]-cx,dz=a[1]-cz,len=Math.hypot(dx,dz);return Array.from({length:6},(_,q)=>{const t=q/5,wiggle=q===0||q===5?0:(noise(j*73+k*13+q)-.5)*.42;return[THREE.MathUtils.lerp(cx,a[0],t)-dz/len*wiggle,THREE.MathUtils.lerp(cz,a[1],t)+dx/len*wiggle];});});
  for(let k=0;k<parts;k++){
   const from=cuts[k],to=k===parts-1?n:cuts[k+1],points=[...spokes[k].slice(0,-1),...Array.from({length:to-from+1},(_,i)=>b.points[(from+i)%n]),...spokes[(k+1)%parts].slice(0,-1).reverse()];
   const x=points.reduce((s,p)=>s+p[0],0)/points.length,z=points.reduce((s,p)=>s+p[1],0)/points.length;
   const local=points.map(p=>[p[0]-x,p[1]-z]),pivot=new THREE.Group(),mesh=new THREE.Mesh(concreteGeometry(shapeOf(local),[x,z],height),material);
   pivot.position.set(x,height,z);pivot.add(mesh);pivot.name='soletta-staccabile-'+b.id+'-'+k;root.add(pivot);
   mesh.geometry.computeBoundingBox();const bounds=mesh.geometry.boundingBox,corners=[];for(const ax of[bounds.min.x,bounds.max.x])for(const ay of[bounds.min.y,bounds.max.y])for(const az of[bounds.min.z,bounds.max.z])corners.push(ax,ay,az);b.pieces.push({pivot,mesh,points,corners,base:pivot.position.clone(),delay:k*.16,side:x<-.1?-1:1,spin:(noise(j*11+k)-.5)*1.3});
  }
  // Stress starts at the support and spreads along the matching shared
  // fracture spokes. These ribbons travel with their own concrete fragment.
  for(let k=0;k<parts;k++){const a=spokes[k],piece=b.pieces[k];for(let q=0;q<a.length-1;q++)line(a[q],a[q+1],.019,piece);const mid=a[1];line(mid,[mid[0]+.35*(noise(k+j)-.5),mid[1]+.32],.009,piece);}
  for(let k=0;k<n;k++){const a=b.points[k],v=b.points[(k+1)%n];line(a,v,.012);if(k%3===0){const out=new THREE.Vector2(a[0],a[1]-cz).normalize();line(a,[a[0]+out.x*(.25+noise(k)*.35),a[1]+out.y*.35],.007);}}
  ends.push(cracks.length/3);
 }
 // Resting caps share one opaque draw. At separation the identical geometry
 // moves to its prepared individual mesh; only the affected indices retire.
 const pieces=bays.flatMap(b=>b.pieces),attributes={position:[],normal:[],uv:[],color:[]};let vertexCount=0;
 for(const p of pieces){const g=p.mesh.geometry;p.batchStart=vertexCount;p.batchCount=g.attributes.position.count;for(const name of Object.keys(attributes)){const a=g.attributes[name];for(let i=0;i<a.count;i++)for(let c=0;c<a.itemSize;c++)attributes[name].push(a.getComponent(i,c)+(name==='position'?p.base.getComponent(c):0));}vertexCount+=p.batchCount;}
 const batchGeometry=new THREE.BufferGeometry();for(const[name,array]of Object.entries(attributes))batchGeometry.setAttribute(name,new THREE.Float32BufferAttribute(array,name==='uv'?2:3));batchGeometry.setIndex(new THREE.Uint16BufferAttribute(Array(vertexCount).fill(0),1));batchGeometry.index.setUsage(THREE.DynamicDrawUsage);batchGeometry.computeBoundingSphere();
 const resting=new THREE.Mesh(batchGeometry,material);resting.name='soletta-chiusa-batch';root.add(resting);let previousMask=-1;
 const cg=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(cracks,3));cg.computeVertexNormals();cg.computeBoundingSphere();cg.setDrawRange(0,0);cg.attributes.position.setUsage(THREE.DynamicDrawUsage);const crackRest=new Float32Array(cracks),crackPoint=new THREE.Vector3();
 const crackMesh=new THREE.Mesh(cg,new THREE.MeshBasicMaterial({color:0x0d0a08,side:THREE.DoubleSide}));crackMesh.name='fessure-del-soffitto';root.add(crackMesh);
 const barPath=new THREE.CatmullRomCurve3([new THREE.Vector3(-.12,.08,0),new THREE.Vector3(.08,.07,0),new THREE.Vector3(.30,-.04,.025),new THREE.Vector3(.43,-.17,.04)]),barGeo=new THREE.TubeGeometry(barPath,5,.013,5,false),barCount=low?18:30;
 const bars=new THREE.InstancedMesh(barGeo,metal,barCount);bars.name='ferri-scoperti-soletta';bars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);bars.frustumCulled=false;root.add(bars);const pose=new THREE.Object3D();
 const barSites=Array.from({length:barCount},(_,i)=>{const b=bays[i%bays.length],p=b.points[(Math.floor(i/bays.length)*4+2)%b.points.length];return{b,x:p[0],z:p[1],angle:Math.atan2(-(p[1]-(z0-b.z)),-p[0])};});
 let openness=0;
 function update(s){
  let crackCount=0,mask=0,pieceIndex=0;openness=0;
  for(let i=0;i<bays.length;i++){
   const b=bays[i],at=b.release=roofRelease(s,b),t=s.age-at;b.progress=smooth(.04,1.05,t);openness=Math.max(openness,b.progress);
   const count=ends[i]-(ends[i-1]||0),fraction=smooth(at-1.65,at-.05,s.age);if(fraction>0)crackCount=(ends[i-1]||0)+Math.floor(count*fraction/3)*3;
   for(let k=0;k<b.pieces.length;k++){
    const p=b.pieces[k],raw=t-p.delay,fall=Math.max(0,raw-.16),hinge=smooth(-.2,.25,raw),drop=(i===0?1.35:3.8)*fall*fall;
    const restingCap=raw<=-.2;if(restingCap)mask|=1<<pieceIndex;p.mesh.visible=!restingCap;pieceIndex++;
    p.pivot.position.copy(p.base);p.pivot.position.x+=p.side*(.65*fall+1.25*fall*fall);p.pivot.position.y-=Math.min(48,.045*hinge+drop);p.pivot.position.z+=Math.sin(i+k)*fall*.18;
    p.pivot.rotation.set(.04*hinge+fall*(reduced?.055:.11+p.spin*.12),fall*.09,.065*p.side*hinge+p.side*fall*(reduced?.15:.32));p.pivot.visible=fall<(i===0?6.6:4.2);
    p.pivot.updateMatrix();let minX=Infinity,maxX=-Infinity,maxY=-Infinity;for(let v=0;v<p.corners.length;v+=3){crackPoint.set(p.corners[v],p.corners[v+1],p.corners[v+2]).applyMatrix4(p.pivot.matrix);minX=Math.min(minX,crackPoint.x);maxX=Math.max(maxX,crackPoint.x);maxY=Math.max(maxY,crackPoint.y);}if(maxY>-.05){const shift=maxX>5.84?5.84-maxX:minX<-5.84?-5.84-minX:0;p.pivot.position.x+=shift;p.pivot.updateMatrix();}
   }
  }
  if(mask!==previousMask){let at=0;for(let i=0;i<pieces.length;i++)if(mask&(1<<i)){const p=pieces[i];for(let k=0;k<p.batchCount;k++)batchGeometry.index.array[at++]=p.batchStart+k;}batchGeometry.index.needsUpdate=true;batchGeometry.setDrawRange(0,at);resting.visible=at>0;previousMask=mask;}
  cg.setDrawRange(0,crackCount);for(const p of pieces)p.pivot.updateMatrix();for(let i=0;i<crackCount;i++){const owner=crackOwners[i];if(!owner)continue;crackPoint.set(crackRest[i*3]-owner.base.x,-.004,crackRest[i*3+2]-owner.base.z).applyMatrix4(owner.pivot.matrix);cg.attributes.position.setXYZ(i,crackPoint.x,crackPoint.y,crackPoint.z);}cg.attributes.position.needsUpdate=true;
  bars.visible=openness>.12;bars.count=globalThis.__lowQ?Math.min(18,barCount):barCount;
  for(let i=0;i<bars.count;i++){const s=barSites[i];pose.position.set(s.x,height+.10,s.z);pose.rotation.set(0,-s.angle,0);pose.scale.setScalar(smooth(.12,.75,s.b.progress));pose.updateMatrix();bars.setMatrixAt(i,pose.matrix);}bars.instanceMatrix.needsUpdate=true;
 }
 const cues=bays.map(b=>({id:b.id,age:Infinity})),dustCue={age:0,x:0,y:height-.05,z:0},debrisSources=Array.from({length:32},(_,i)=>{const b=bays[i%bays.length],v=b.points[(i*3+2)%b.points.length];return{x:v[0],y:height+.04,z:v[1],birth:Infinity};});
 const reset=()=>update({age:0,marks:{}});reset();
 return{root,frame,bays,bars,resting,preparationRoots:[frame,resting,crackMesh,bars,...pieces.map(p=>p.mesh)],cracks:crackMesh,get openness(){return openness;},update,reset,
  events(s){for(let i=0;i<bays.length;i++)cues[i].age=roofRelease(s,bays[i]);return cues;},
  debris(i,s){const source=debrisSources[i];source.birth=roofRelease(s,bays[i%bays.length])-1.2+noise(i+9)*.65;return source;},
  dust(s){let cue=null;for(const b of bays){const age=s.age-(roofRelease(s,b)-1.3);if(age>=0&&age<2.1){dustCue.age=age;dustCue.z=z0-b.z+b.d*.4;cue=dustCue;}}return cue;},
  attachFixture(object){const position=object.position,b=bays.find(b=>Math.abs(position.z-(z0-b.z))<b.d*.48&&Math.abs(position.x)<b.w*.48);if(!b)return false;const piece=b.pieces.reduce((a,p)=>Math.hypot(p.base.x-position.x,p.base.z-position.z)<Math.hypot(a.base.x-position.x,a.base.z-position.z)?p:a);root.updateWorldMatrix(true,true);object.updateWorldMatrix(true,false);piece.pivot.attach(object);return true;},
 };
}
