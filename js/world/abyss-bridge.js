// Partition existing flat surfaces into a stable path and two descending wings.
// UVs, normals and colours are interpolated once; only Y changes during motion.
import * as THREE from 'three';
import { Builder } from './tunnel.js';
import { addAbyssRim,addAbyssCracks,createAbyssStars,createAbyssFragments } from './abyss-details.js';
import { sharedSpaceSky,spaceSkyMaterial } from './shared-space-sky.js';

// Matching, piecewise-linear fracture profiles are shared by the floor and its
// exposed side faces. All clipping happens during preparation, never in play.
export function bridgeBreaks(z0,halfWidth){
 return [[11.3,12.2],[20.5,21.8]].map(([near,far],j)=>{const points=Array.from({length:9},(_,i)=>{const x=-halfWidth+2*halfWidth*i/8;return[x,z0-near+.10*Math.sin(i*2.7+j),z0-far+.10*Math.sin(i*2.1+j+.8)];});return{points,near:Math.max(...points.map(p=>p[1])),far:Math.min(...points.map(p=>p[2]))};});
}
export function breakBoundary(profile,index,x){
 const a=profile.points,n=a.length-1,t=Math.max(0,Math.min(n,(x-a[0][0])/(a[n][0]-a[0][0])*n)),i=Math.min(n-1,Math.floor(t));return a[i][index]+(a[i+1][index]-a[i][index])*(t-i);
}

export function partitionBridgeSurface(source,{start,end,halfWidth,depth,breaks=[]},matrix=null){
  const input=source.clone();if(matrix)input.applyMatrix4(matrix);
  const names=['position',...Object.keys(input.attributes).filter(n=>n!=='position')],sizes=names.map(n=>input.attributes[n].itemSize);
  const stride=sizes.reduce((a,b)=>a+b,0),arrays=names.map(()=>[]),tags=[],restY=[];
  const vertex=i=>{const out=[];for(const name of names){const a=input.attributes[name];for(let c=0;c<a.itemSize;c++)out.push(a.getComponent(i,c));}return out;};
  const clip=(poly,axis,bound,sign)=>{
    const out=[];if(!poly.length)return out;
    let a=poly[poly.length-1],da=(a[axis]-bound)*sign;
    for(const b of poly){const db=(b[axis]-bound)*sign;
      if((da>=0)!==(db>=0)){const t=da/(da-db);out.push(a.map((v,k)=>v+(b[k]-v)*t));}
      if(db>=0)out.push(b);a=b;da=db;
    }return out;
  };
  const emit=(poly,tag)=>{
    for(let i=1;i<poly.length-1;i++){
      const tri=[poly[0],poly[i],poly[i+1]],a=tri[0],b=tri[1],c=tri[2];
      if(Math.abs((b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]))<1e-10)continue;
      for(const v of tri){let offset=0;for(let n=0;n<names.length;n++){arrays[n].push(...v.slice(offset,offset+sizes[n]));offset+=sizes[n];}tags.push(tag);restY.push(v[1]);}
    }
  };
  const clipField=(poly,field)=>{
    const out=[];if(!poly.length)return out;let a=poly[poly.length-1],da=field(a);
    for(const b of poly){const db=field(b);if((da>=0)!==(db>=0)){const t=da/(da-db);out.push(a.map((v,k)=>v+(b[k]-v)*t));}if(db>=0)out.push(b);a=b;da=db;}return out;
  };
  const centre=poly=>{
    if(!breaks.length){emit(poly,0);return;}
    for(let i=0;i<8;i++){
      const x0=-halfWidth+2*halfWidth*i/8,x1=-halfWidth+2*halfWidth*(i+1)/8;
      let remaining=clip(clip(poly,0,x0,1),0,x1,-1);
      for(let j=0;j<breaks.length;j++){
        const near=v=>v[2]-breakBoundary(breaks[j],1,v[0]),far=v=>v[2]-breakBoundary(breaks[j],2,v[0]);
        emit(clipField(remaining,near),0);const below=clipField(remaining,v=>-near(v));emit(clipField(below,far),j+2);remaining=clipField(below,v=>-far(v));
      }
      emit(remaining,0);
    }
  };
  const count=input.index?.count??input.attributes.position.count;
  for(let i=0;i<count;i+=3){
    const tri=[0,1,2].map(j=>vertex(input.index?input.index.getX(i+j):i+j));
    emit(clip(tri,2,start,1),0);emit(clip(tri,2,end,-1),0);
    const middle=clip(clip(tri,2,start,-1),2,end,1);
    emit(clip(middle,0,-halfWidth,-1),-1);
    centre(clip(clip(middle,0,-halfWidth,1),0,halfWidth,-1));
    emit(clip(middle,0,halfWidth,1),1);
  }
  const geometry=new THREE.BufferGeometry();
  names.forEach((name,i)=>geometry.setAttribute(name,new THREE.Float32BufferAttribute(arrays[i],sizes[i],input.attributes[name].normalized)));
  geometry.setAttribute('bridgeWing',new THREE.Float32BufferAttribute(tags,1));
  geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);geometry.computeBoundingBox();
  geometry.boundingBox.min.y-=depth;geometry.boundingSphere=new THREE.Sphere();geometry.boundingBox.getBoundingSphere(geometry.boundingSphere);
  input.dispose();
  return{geometry,tags:new Int8Array(tags),restY:new Float32Array(restY)};
}

export function createAbyssBridgeGeometry({mats,width,start,end,halfWidth,depth,reduced=false,breaks=[],cosmicDebris=true}){
  const b=new Builder(),material=new THREE.MeshBasicMaterial({map:mats.floorB.map,vertexColors:true,fog:false,toneMapped:false});
  // The bevels stay below the original floor. Width, walkable surface and
  // perimeter thickness remain unchanged; cracks share the same static draw.
  addAbyssRim(b,{width,start,end,halfWidth,breaks});
  const rimTriangles=b.bucket('edge').p.length/9;
  addAbyssCracks(b,{width,start,end});
  const crackTriangles=b.bucket('edge').p.length/9-rimTriangles;
  const group=b.build({edge:material});group.name='pozzo-sotto-il-ponte';
  const universe=new THREE.Group();universe.name='abisso-universo';universe.position.z=(start+end)/2;group.add(universe);
  // The actual tunnel/chapel panorama, with the same decoded GPU texture.
  // A small dome fits inside the warehouse's existing 36 m camera range;
  // walls, the stable strip and the closing floor continue to occlude it.
  const panorama=sharedSpaceSky(),skyMaterial=spaceSkyMaterial(panorama.target.texture);
  const sky=new THREE.Mesh(new THREE.SphereGeometry(28,12,8),skyMaterial);
  sky.name='abisso-cielo-condiviso';sky.renderOrder=-13;sky.visible=false;
  sky.rotation.set(Math.PI*.65,-.6,.7);universe.add(sky);
  let skyReady=false,openness=0,roofOpenness=0;
  const showSky=()=>{const u=Math.max(openness,roofOpenness);sky.visible=skyReady&&u>0;skyMaterial.uniforms.uBrightness.value=.85*u;};
  const panoramaReady=panorama.ready.then(loaded=>{skyReady=loaded;showSky();return loaded;});
  const stars=createAbyssStars({lowQuality:!!globalThis.__lowQ});universe.add(stars);
  const fragments=createAbyssFragments(mats.floorB.map,{lowQuality:!!globalThis.__lowQ});universe.add(fragments);
  group.userData.ready=panoramaReady;group.userData.universe=universe;group.userData.age=0;
  group.userData.detailStats={rimTriangles,crackTriangles,fragments:fragments.count};
  group.userData.setRoofOpen=value=>{roofOpenness=Math.max(0,Math.min(1,value));group.userData.roofOpenness=roofOpenness;showSky();};
  group.userData.setDepth=d=>{
    const u=Math.min(1,Math.max(0,d/5.2));stars.material.opacity=.85*Math.max(roofOpenness,u*u*(3-2*u));
    openness=u*u*(3-2*u);showSky();
    fragments.visible=cosmicDebris&&u>0;
    if(u===0&&roofOpenness===0){group.userData.age=0;universe.rotation.y=0;stars.material.color.setScalar(1);}
  };
  // Only one transform and one colour uniform change. Vertex buffers stay
  // static, with the pivot centred under the bridge rather than at world zero.
  group.userData.update=dt=>{
    if(stars.material.opacity===0)return;
    const time=group.userData.age+=Math.max(0,dt);
    if(reduced)return;
    universe.rotation.y=time*.012%(Math.PI*2);
    stars.material.color.setScalar(.88+.10*Math.sin(time*.72)+.02*Math.sin(time*1.17+.5));
  };
  return group;
}
