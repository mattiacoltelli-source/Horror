// Laya's character trial. Same GLB, maps, mesh count and rig; refined once at
// preload, then a small pose layer on the existing game clock. No live cloth.
import * as THREE from 'three';

const smooth=THREE.MathUtils.smoothstep,clamp=THREE.MathUtils.clamp;
// Reconstruct the existing UV-sphere island by its rings, rather than trying
// to invert the source's very deep dents. No vertices or triangles are added.
function sculptHead(mesh,rotation,inverse) {
  const g=mesh.geometry,p=g.attributes.position,index=g.index,ids=new Int32Array(p.count),lookup=new Map(),vertices=[],adjacent=[];
  const v=new THREE.Vector3(),origin=new THREE.Vector3(0,1.64,.43);
  for(let i=0;i<p.count;i++){
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(n=>Math.round(n*1e5)).join(',');
    let id=lookup.get(key);if(id===undefined){id=vertices.length;lookup.set(key,id);vertices.push([p.getX(i),p.getY(i),p.getZ(i)]);adjacent.push(new Set());}ids[i]=id;
  }
  for(let i=0;i<index.count;i+=3){const a=ids[index.getX(i)],b=ids[index.getX(i+1)],c=ids[index.getX(i+2)];adjacent[a].add(b).add(c);adjacent[b].add(a).add(c);adjacent[c].add(a).add(b);}
  let pole=-1,highest=-Infinity;
  for(let i=0;i<vertices.length;i++){v.fromArray(vertices[i]).sub(origin).applyQuaternion(inverse);if(v.y>highest){highest=v.y;pole=i;}}
  const rows=new Int16Array(vertices.length).fill(-1),queue=[pole];rows[pole]=0;
  for(let i=0;i<queue.length;i++)for(const n of adjacent[queue[i]])if(rows[n]<0){rows[n]=rows[queue[i]]+1;queue.push(n);}
  const rings=[];for(const id of queue)(rings[rows[id]]??=[]).push(id);
  // Protect the known source topology: do not deform a future replacement GLB.
  if(queue.length<900||queue.length>1200||rings.length!==27)throw Error('Unexpected sister head topology');
  const positions=new Map();
  for(let row=0;row<rings.length;row++){
    const ring=rings[row],phi=row*Math.PI/(rings.length-1);let ordered;
    if(ring.length===1)ordered=ring;
    else{
      let first=ring[0],back=Infinity;
      for(const id of ring){v.fromArray(vertices[id]).sub(origin).applyQuaternion(inverse);if(v.z<back){back=v.z;first=id;}}
      ordered=[first];let previous=-1,current=first;
      for(let i=1;i<ring.length;i++){
        const candidates=[...adjacent[current]].filter(n=>rows[n]===row&&n!==previous&&n!==first);
        let next=candidates[0];
        if(i===1&&candidates.length>1)next=vertices[candidates[0]][0]>vertices[candidates[1]][0]?candidates[0]:candidates[1];
        if(next===undefined)throw Error('Broken sister head ring');ordered.push(next);previous=current;current=next;
      }
    }
    for(let i=0;i<ordered.length;i++){
      const theta=Math.PI-i*2*Math.PI/ordered.length,ny=Math.cos(phi),front=Math.cos(theta);
      const x=Math.sin(theta)*Math.sin(phi)*.076*(1-.18*smooth(-ny,.1,.95)),y=ny*.114;
      let z=Math.cos(theta)*Math.sin(phi)*(front>0?.079:.09);
      const gauss=(cx,cy,rx,ry)=>Math.exp(-(((x-cx)/rx)**2+((y-cy)/ry)**2));
      z+=smooth(front,.1,.7)*(.014*gauss(0,.004,.013,.039)+.015*gauss(0,-.021,.018,.012)-.014*gauss(-.029,.025,.017,.014)-.015*gauss(.029,.026,.017,.014)+.005*gauss(-.043,-.014,.02,.025)+.006*gauss(.041,-.015,.02,.025)+.004*gauss(0,-.057,.025,.011)-.005*gauss(0,-.061,.024,.006));
      v.set(x,y,z).applyQuaternion(rotation).add(origin);positions.set(ordered[i],v.clone());
    }
  }
  const head=mesh.skeleton.bones.findIndex(b=>b.name==='head'),headVertices=new Uint8Array(p.count),colors=new Uint8Array(p.count*3).fill(255);
  for(let i=0;i<p.count;i++){const value=positions.get(ids[i]);if(!value)continue;p.setXYZ(i,value.x,value.y,value.z);headVertices[i]=1;g.attributes.skinIndex.setXYZW(i,head,0,0,0);g.attributes.skinWeight.setXYZW(i,1,0,0,0);}
  const authoredNormals=g.attributes.normal.array.slice(),sums=new Map();g.computeVertexNormals();
  for(let i=0;i<p.count;i++)if(headVertices[i]){let sum=sums.get(ids[i]);if(!sum){sum=new THREE.Vector3();sums.set(ids[i],sum);}v.fromBufferAttribute(g.attributes.normal,i);sum.add(v);}
  for(const sum of sums.values())sum.normalize();
  for(let i=0;i<p.count;i++){
    if(!headVertices[i]){g.attributes.normal.setXYZ(i,authoredNormals[i*3],authoredNormals[i*3+1],authoredNormals[i*3+2]);continue;}
    const n=sums.get(ids[i]);g.attributes.normal.setXYZ(i,n.x,n.y,n.z);
    v.fromBufferAttribute(p,i).sub(origin).applyQuaternion(inverse);
    const gauss=(x,y,rx,ry)=>Math.exp(-(((v.x-x)/rx)**2+((v.y-y)/ry)**2));
    const shade=smooth(v.z,.02,.06)*Math.min(.78,.55*gauss(-.029,.025,.023,.02)+.52*gauss(.029,.026,.023,.02)+.76*gauss(0,-.060,.030,.011)+.15*gauss(-.051,.045,.02,.03));
    colors[i*3]=Math.round(255*(1-shade));colors[i*3+1]=Math.round(255*(1-shade*1.08));colors[i*3+2]=Math.round(255*(1-shade*1.10));
  }
  g.setAttribute('color',new THREE.Uint8BufferAttribute(colors,3,true));mesh.material.vertexColors=true;
  g.attributes.skinIndex.needsUpdate=g.attributes.skinWeight.needsUpdate=g.attributes.normal.needsUpdate=true;
  return headVertices;
}
export function createSisterPresence({root,skin,reduced=false}) {
  if(root.userData.sisterPresence)return root.userData.sisterPresence;
  const bones=new Map(),rest=[],inverse=new THREE.Quaternion();
  root.updateMatrixWorld(true);
  root.traverse(bone=>{
    if(!bone.isBone)return;
    bone.getWorldQuaternion(inverse).invert();
    const r={bone,p:bone.position.clone(),q:bone.quaternion.clone(),s:bone.scale.clone(),
      x:new THREE.Vector3(1,0,0).applyQuaternion(inverse),y:new THREE.Vector3(0,1,0).applyQuaternion(inverse),z:new THREE.Vector3(0,0,1).applyQuaternion(inverse)};
    bones.set(bone.name.replaceAll('.',''),r);rest.push(r);
  });
  // All maps/UVs stay in place. The cranial island alone is rigidly attached
  // to the existing head bone; the body's original skinning stays untouched.
  const originalRotation=new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI/10,0,-Math.PI/22.5));
  const headRotation=new THREE.Quaternion(originalRotation.x,originalRotation.z,-originalRotation.y,originalRotation.w),headInverse=headRotation.clone().invert();
  const point=new THREE.Vector3();
  root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const name=mesh.material.name,g=mesh.geometry,p=g.attributes.position;
    const headVertices=name==='skin_game'?sculptHead(mesh,headRotation,headInverse):null;
    for(let i=0;i<p.count;i++){
      let x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      if(headVertices?.[i])continue;
      // The separate jaw island has disjoint source bounds. Include its top
      // ring too: a threshold in head-local Y left a pointed strip at the neck.
      const jawIsland=name==='skin_game'&&y<1.515&&z>.38;
      const head=name==='hair'||name==='ember'||name==='tooth'?1:smooth(y,1.39,1.54)*smooth(z,.22,.33);
      if(head){
        point.set(x,y-1.64,z-.43).applyQuaternion(headInverse);
        const px=point.x,py=point.y,pz=point.z;
        // Bring the detached hanging jaw/teeth back towards the mouth. The
        // healed outline is still asymmetric and scarred, never a clean mask.
        let jawWeight=jawIsland?1:0;
        if(mesh.name==='teeth_lo')jawWeight=1;
        if(jawWeight>.01){
          point.y+=((py+.158)*.45-.065-py)*jawWeight;
          point.z+=((pz-.075)*.42+.047-pz)*jawWeight;
        }
        if(name==='tooth'){
          const lower=mesh.name==='teeth_lo',center=lower?-.077:-.069,old=lower?-.152:-.108;
          point.y=center+(py-old)*.30;point.z=.067+(pz-.10)*.65;
        }
        if(name==='ember'){point.y=.025+(py-.030)*.9;point.z=.063+(pz-.078)*.8;}
        point.y-=Math.max(0,point.y-.045)*.24*head;
        point.x*=1+.10*head;
        point.applyQuaternion(headRotation);x=point.x;y=point.y+1.64;z=point.z+.43;
      }
      if(name==='hair'){
        // Existing burnt strands gather and bend under their own weight.
        // Roots remain fixed; there are no added cards, maps or transparency.
        const fall=clamp((1.70-y)/.55,0,1),side=x<0?-1:1;
        x=x*(1-.18*fall)+side*.012*fall*fall;
        z+=fall*(.012*Math.sin(y*7+side*.8)-.008);
      }else if(name==='cloth_game'){
        const fall=clamp((1.02-y)/.48,0,1),radius=Math.hypot(x,z+.015),target=.15+.085*fall;
        const scale=radius>.001?1+(target/radius-1)*.32*fall:1;
        x*=scale;z=(z+.015)*scale-.015;y-=.028*fall*fall;
      }
      p.setXYZ(i,x,y,z);
    }
    // Keep the author's smooth split normals across the GLB's UV seams;
    // recomputing indexed normals here facets the face and the burnt strands.
    p.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere();
    if(name==='skin_game'){
      mesh.material.color.setRGB(.16,.13,.115);mesh.material.emissiveIntensity=.025;
      mesh.material.roughness=.91;mesh.material.normalScale?.setScalar(.72);
    }else if(name==='ember'){
      mesh.material=new THREE.MeshLambertMaterial({color:0x100b09,emissive:0x50200c,emissiveIntensity:.30,side:mesh.material.side});mesh.material.name='ember';
    }
    else if(name==='tooth'){
      mesh.material=new THREE.MeshLambertMaterial({color:0x30291f,side:mesh.material.side});mesh.material.name='tooth';
    }
    else if(name==='hair'){
      // Charcoal hair has diffuse highlights. The source dielectric response
      // turned its thin tubes white under the player's close flashlight.
      mesh.material=new THREE.MeshLambertMaterial({color:mesh.material.color.clone().multiplyScalar(.45),side:mesh.material.side});
      mesh.material.name='hair';
    }
    else if(name==='cloth_game')mesh.material.color.setRGB(.58,.55,.49);
  });
  const baseColor=skin?.color.clone(),q=new THREE.Quaternion();
  const rotate=(name,x=0,y=0,z=0)=>{
    const r=bones.get(name);if(!r)return;
    if(x){q.setFromAxisAngle(r.x,x);r.bone.quaternion.multiply(q);}
    if(y){q.setFromAxisAngle(r.y,y);r.bone.quaternion.multiply(q);}
    if(z){q.setFromAxisAngle(r.z,z);r.bone.quaternion.multiply(q);}
  };
  let phase='lowered';
  const presence={variant:'laya-sister-1',get phase(){return phase;},
    reset(){phase='lowered';for(const r of rest){r.bone.position.copy(r.p);r.bone.quaternion.copy(r.q);r.bone.scale.copy(r.s);}presence.reveal(0);},
    reveal(amount,distance=0){
      // Preserve the silhouette in the distant flashlight falloff without
      // washing out the face during the close approach. No extra light/glow.
      if(skin&&baseColor)skin.color.copy(baseColor).multiplyScalar((1+smooth(distance,3.5,9)*1.8)*(1+clamp(amount,0,1)*.32));
    },
    pose(mode,time=0,recognition=-1){
      // Start from the mixer pose every time, rather than accumulating offsets.
      const dash=mode==='dash',age=recognition<0?0:Math.max(0,time-recognition);
      const recognize=mode==='inspect'?1:recognition<0?0:smooth(age,0,1.25),reach=recognition<0?0:smooth(age,1.1,3.2);
      const behind=recognition<0?0:smooth(age,4.6,5.9),freeze=recognition<0?0:smooth(age,5.9,6.3);
      phase=dash?'approach':behind>.99?'frozen':behind>0?'behind':reach>.05?'reach':recognize>0?'recognize':'lowered';
      if(mode==='inspect')phase='inspect';
      for(const r of rest){
        if(dash)r.bone.quaternion.slerp(r.q,.45);else r.bone.quaternion.copy(r.q);
        r.bone.position.copy(r.p);r.bone.scale.copy(r.s);
      }
      if(dash){
        rotate('jaw',-.12);rotate('head',-.07,0,.025);
        // One reaching hand stays open: grasp or rescue remains unresolved.
        rotate('uparmL',-.30,0,-.06);rotate('foarmL',-.15);rotate('handL',.12);
      }else{
        const breath=reduced?0:(Math.sin(time*1.41)+.28*Math.sin(time*3.17+.7))*.003*(1-freeze);
        rotate('chest',breath,0,0);rotate('neck',-.045*recognize+breath*.6);
        rotate('head',.14-.22*recognize+breath,.24*behind,-.025*recognize-.035*behind);
        rotate('jaw',-.075+Math.max(0,breath)*1.5);
        rotate('uparmL',-.66*reach,0,-.05*reach);rotate('foarmL',-.33*reach);rotate('handL',.15*reach,-.035*reach,.035*reach);
        rotate('handR',reduced?0:.018*Math.sin(time*.7+.8)*(1-freeze));
      }
      for(const side of ['L','R'])for(let i=0;i<5;i++){
        const open=side==='L'?reach:0;
        const hesitation=reduced?0:.025*Math.sin(time*.83+i*.67)*(1-freeze);
        rotate('f'+i+'a'+side,.10-.13*open+hesitation);rotate('f'+i+'b'+side,.07-.09*open+hesitation*.6);
      }
    },
    // Recognition may wait for a glance; it never blocks movement/progression.
    readyToFade(time,recognition,distance,late){
      return distance<3.8||time>11||(recognition>=0&&time-recognition>7.1)||(late&&time>2.8);
    },
  };
  root.userData.sisterPresence=presence;presence.reset();return presence;
}
