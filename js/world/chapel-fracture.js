import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';
import { prepareEscapeBuffers } from '../render/escape-preparation.js';

// Only these three islands and selected shafts disintegrate. Their opaque
// surfaces are present from construction; there is no replacement at release.
export const ASCENT_FLOOR_PATCHES = [
  { x:-6.4, z:-850.1, w:4.8, d:3.8, at:5.2 },
  { x:5.6, z:-849.9, w:5.2, d:3.9, at:6.5 },
  { x:0, z:-850.5, w:3.5, d:2.8, at:4.2 },
];
const MAX_PIECES=32, smooth=(a,b,t)=>THREE.MathUtils.smoothstep(t,a,b);
const noise=n=>{const x=Math.sin(n*127.1+31.7)*43758.5453;return x-Math.floor(x);};
const outline=[[-1,-.28],[-.83,-.80],[-.47,-.92],[-.16,-.81],[.12,-1],[.50,-.87],[.78,-.91],[.95,-.54],[.87,-.13],[1,.17],[.78,.67],[.42,.84],[.16,.76],[-.20,1],[-.54,.83],[-.92,.56],[-.83,.18]];
const shapeOf=points=>{const s=new THREE.Shape();points.forEach(([x,z],i)=>i?s.lineTo(x,-z):s.moveTo(x,-z));s.closePath();return s;};
const join=geometries=>{const g=mergeGeometries(geometries);geometries.forEach(p=>p.dispose());return g;};
function clipped(poly,axis,edge,sign){
  const out=[];for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],da=(a[axis]-edge)*sign,db=(b[axis]-edge)*sign;
    if(da>=-1e-8)out.push(a);if((da<0)!==(db<0)){const t=da/(da-db);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
  }return out;
}
function tileIntersection(poly,t){for(const[axis,edge,sign]of[[0,t.x-2.744,1],[0,t.x+2.744,-1],[1,t.z-2.244,1],[1,t.z+2.244,-1]]){poly=clipped(poly,axis,edge,sign);if(poly.length<3)return [];}return poly;}
function floorGeometry(shape,tiles){
  // Earcut triangulates the actual remaining slab. Clipping those triangles
  // into the original tiles retains their 12mm joints, UVs and authored shade.
  const base=new THREE.ExtrudeGeometry(shape,{depth:.30,steps:2,bevelEnabled:false,curveSegments:1});base.rotateX(-Math.PI/2);base.translate(0,-.32,0);
  const bp=base.attributes.position;for(let i=0;i<bp.count;i++)if(Math.abs(bp.getY(i)+.17)<.005){const x=bp.getX(i),z=bp.getZ(i);bp.setX(i,x+.015*Math.sin(x*17+z*13));bp.setZ(i,z+.014*Math.sin(z*19-x*11));}base.computeVertexNormals();
  const p=base.attributes.position,n=base.attributes.normal,uv=base.attributes.uv,c=[];
  for(let i=0;i<p.count;i++){const vertical=Math.abs(n.getY(i))<.7,x=p.getX(i),y=p.getY(i),z=p.getZ(i);uv.setXY(i,(vertical&&Math.abs(n.getX(i))>.7?z:x)/2.5,vertical?y/2.5:-z/2.5);const v=vertical?.31+.035*noise(x*5+y*17+z*9):.25;c.push(v,v*.98,v*.96);}base.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
  const top=new THREE.ShapeGeometry(shape),pos=top.attributes.position,idx=top.index,facets=[];
  for(let i=0;i<idx.count;i+=3)facets.push([0,1,2].map(j=>{const k=idx.getX(i+j);return[pos.getX(k),-pos.getY(k)];}));top.dispose();
  const topData={position:[],normal:[],uv:[],color:[]},put=(x,y,z,nx,ny,nz,shade)=>{topData.position.push(x,y,z);topData.normal.push(nx,ny,nz);topData.uv.push((ny?x:Math.abs(nx)>.7?z:x)/2.5,ny?-z/2.5:y/2.5);topData.color.push(shade,shade*.98,shade*.96);};
  for(const t of tiles){
    const edges=new Map(),key=p=>p.map(x=>Math.round(x*1e5)).join(',');
    for(const tri of facets){const poly=tileIntersection(tri,t);if(poly.length<3||Math.abs(THREE.ShapeUtils.area(poly.map(p=>new THREE.Vector2(...p))))<1e-7)continue;
      // Positive winding in XZ faces downward in world coordinates.
      const reverse=THREE.ShapeUtils.area(poly.map(p=>new THREE.Vector2(...p)))>0;
      for(let i=1;i<poly.length-1;i++)for(const p of reverse?[poly[0],poly[i+1],poly[i]]:[poly[0],poly[i],poly[i+1]])put(p[0],0,p[1],0,1,0,t.shade);
      for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],k=[key(a),key(b)].sort().join('|');if(edges.has(k))edges.delete(k);else edges.set(k,reverse?[a,b]:[b,a]);}
    }
    // Only tile joints and fracture edges need vertical faces. Internal
    // triangulation edges and the buried underside are never drawn.
    for(const[a,b]of edges.values()){const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len<1e-6)continue;const nx=dz/len,nz=-dx/len;for(const[p,y]of[[a,0],[b,0],[b,-.09],[a,0],[b,-.09],[a,-.09]])put(p[0],y,p[1],nx,0,nz,t.shade*.91);}
  }
  const topGeometry=new THREE.BufferGeometry();for(const[k,a]of Object.entries(topData))topGeometry.setAttribute(k,new THREE.Float32BufferAttribute(a,k==='uv'?2:3));const parts=[base,topGeometry];
  return join(parts);
}
const inside=(p,poly)=>{let hit=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;};

// Clip the ORIGINAL shaft triangles, interpolating their UV, normal and aged
// vertex colour. Both sides use identical intersection vertices. No new beige
// rock material, cylindrical substitute or reset of the height-based patina.
function shaftSlice(source,x,z,low,high){
  const attrs=source.attributes,keys=Object.keys(attrs),out=Object.fromEntries(keys.map(k=>[k,[]])),rings=[[],[]];
  const field=(v,h)=>{const a=Math.atan2(v.position[0]-x,v.position[2]-z);return v.position[1]-h-(h===74||h===1.45||h===480?0:.18*Math.sin(a*5+.4)+.08*Math.cos(a*3)+.065*(v.position[0]-x));};
  const interpolate=(a,b,t)=>Object.fromEntries(keys.map(k=>[k,a[k].map((v,i)=>v+(b[k][i]-v)*t)]));
  const cut=(poly,h,sign,ring)=>{
    const result=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],da=field(a,h)*sign,db=field(b,h)*sign;if(da>=-1e-7)result.push(a);if((da<0)!==(db<0)){const v=interpolate(a,b,da/(da-db));result.push(v);ring.push(v);}}return result;
  };
  const put=v=>{for(const k of keys)out[k].push(...v[k]);};
  for(let i=0;i<attrs.position.count;i+=3){let poly=[0,1,2].map(j=>Object.fromEntries(keys.map(k=>[k,Array.from({length:attrs[k].itemSize},(_,c)=>attrs[k].getComponent(i+j,c))])));poly=cut(poly,low,1,rings[0]);if(poly.length<3)continue;poly=cut(poly,high,-1,rings[1]);for(let k=1;k<poly.length-1;k++){put(poly[0]);put(poly[k]);put(poly[k+1]);}}
  const unique=ring=>{const m=new Map();for(const p of ring)m.set(p.position.map(x=>Math.round(x*1e5)).join(','),p);return[...m.values()].sort((a,b)=>Math.atan2(a.position[0]-x,a.position[2]-z)-Math.atan2(b.position[0]-x,b.position[2]-z));};
  const loops=rings.map(unique),exteriorCount=out.position.length/3;
  for(let r=0;r<2;r++){
    const loop=loops[r];if(loop.length<3)continue;const h=r?high:low;
    const centre={position:[x,h,z],normal:[0,r?1:-1,0],uv:[x/6,-z/6],color:Array.from({length:attrs.color.itemSize},(_,k)=>k===3?loop[0].color[3]:loop.reduce((s,v)=>s+v.color[k],0)/loop.length*.88)};
    for(let i=0;i<loop.length;i++){
      const a=loop[i],b=loop[(i+1)%loop.length],av=new THREE.Vector3(...a.position).sub(new THREE.Vector3(...centre.position)),bv=new THREE.Vector3(...b.position).sub(new THREE.Vector3(...centre.position)),normal=av.cross(bv).normalize().multiplyScalar(r?1:-1).toArray();
      const cap=v=>({...v,normal,uv:[v.position[0]/6,-v.position[2]/6],color:v.color.map((v,k)=>k===3?v:v*(.84+.06*noise(i+low)))}),cv={...centre,normal};
      // Winding follows the irregular radial contour, with true exposed ends.
      if(r){put(cv);put(cap(a));put(cap(b));}else{put(cv);put(cap(b));put(cap(a));}
    }
  }
  const g=new THREE.BufferGeometry();for(const k of keys)g.setAttribute(k,new THREE.Float32BufferAttribute(out[k],attrs[k].itemSize));return{geometry:g,loops,exteriorCount};
}

export function createChapelFracture({parent,low=false,reduced=false}){
  const root=new THREE.Group();root.name='cappella-disgregazione';parent.add(root);
  const pieces=[],batches={floor:[],stone:[],spire:[]},meshByKind={},materials=[],offsets=Array.from({length:MAX_PIECES},()=>new THREE.Vector4(0,0,0,1)),rotations=Array.from({length:MAX_PIECES},()=>new THREE.Vector4(0,0,0,1));
  const events=[],crackPositions=[],crackIds=[],crackPivots=[],crackAges=[],floorPatches=[],columnRecords=[];
  const shader=(material,key)=>{
    const previous=material.onBeforeCompile,prior=material.customProgramCacheKey();
    material.onBeforeCompile=function(s,r){previous.call(this,s,r);s.uniforms.uRiftOffset={value:offsets};s.uniforms.uRiftRotation={value:rotations};
      s.vertexShader=`attribute float riftId;attribute vec3 riftPivot;uniform vec4 uRiftOffset[${MAX_PIECES}],uRiftRotation[${MAX_PIECES}];vec3 riftRotate(vec4 q,vec3 p){return p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p);}\n`+s.vertexShader;
      s.vertexShader=s.vertexShader.replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\n objectNormal=riftRotate(uRiftRotation[int(riftId)],objectNormal);');
      s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n transformed=riftRotate(uRiftRotation[int(riftId)],(transformed-riftPivot)*uRiftOffset[int(riftId)].w)+riftPivot+uRiftOffset[int(riftId)].xyz;');
    };material.customProgramCacheKey=()=>prior+'|chapel-rift-1-'+key;material.needsUpdate=true;return material;
  };
  const fragment=(kind,g,pivot,at,metadata={})=>{
    const id=pieces.length+1;if(id>=MAX_PIECES)throw Error('Chapel fracture piece budget exceeded');
    const p={id,kind,base:new THREE.Vector3(...pivot),at,rotation:new THREE.Quaternion(),offset:new THREE.Vector3(),...metadata};pieces.push(p);events.push({age:at,id});
    g.setAttribute('riftId',new THREE.Float32BufferAttribute(Array(g.attributes.position.count).fill(id),1));g.setAttribute('riftPivot',new THREE.Float32BufferAttribute(Array.from({length:g.attributes.position.count},()=>pivot).flat(),3));batches[kind].push(g);return p;
  };
  const line=(a,b,at,owner=null,width=.012)=>{
    const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)||1;
    const q=[[a[0]-dz/len*width,a[1],a[2]+dx/len*width],[a[0]+dz/len*width,a[1],a[2]-dx/len*width],[b[0]+dz/len*width,b[1],b[2]-dx/len*width],[b[0]-dz/len*width,b[1],b[2]+dx/len*width]];
    for(const k of[0,1,2,0,2,3]){crackPositions.push(...q[k]);crackIds.push(owner?.id||0);crackPivots.push(...(owner?.base.toArray()||[0,0,0]));crackAges.push(at);}
  };
  const buildFloor=tiles=>{
    const outer=shapeOf([[-22,-800],[22,-800],[22,-872],[-22,-872]]);
    ASCENT_FLOOR_PATCHES.forEach((spec,index)=>{
      const points=outline.map(([x,z])=>[spec.x+x*spec.w*.5,spec.z+z*spec.d*.5]);floorPatches.push({...spec,points,pieces:[]});outer.holes.push(new THREE.Path(shapeOf(points).getPoints()));
      const n=points.length,parts=low?2:3,cuts=Array.from({length:parts},(_,i)=>Math.floor(i*n/parts));
      const spokes=cuts.map((j,k)=>{const a=points[j],cx=spec.x,cz=spec.z,dx=a[0]-cx,dz=a[1]-cz,len=Math.hypot(dx,dz);return Array.from({length:5},(_,q)=>{const t=q/4,wiggle=q===0||q===4?0:(noise(index*17+k*5+q)-.5)*.24;return[cx+dx*t-dz/len*wiggle,cz+dz*t+dx/len*wiggle];});});
      for(let k=0;k<parts;k++){
        const from=cuts[k],to=k===parts-1?n:cuts[k+1],poly=[...spokes[k].slice(0,-1),...Array.from({length:to-from+1},(_,i)=>points[(from+i)%n]),...spokes[(k+1)%parts].slice(0,-1).reverse()];
        const cx=poly.reduce((s,p)=>s+p[0],0)/poly.length,cz=poly.reduce((s,p)=>s+p[1],0)/poly.length;
        const p=fragment('floor',floorGeometry(shapeOf(poly),tiles),[cx,-.15,cz],spec.at+k*.21,{polygon:poly,patch:index});floorPatches[index].pieces.push(p);
      }
      for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length],dx=a[0]-spec.x,dz=a[1]-spec.z,len=Math.hypot(dx,dz);line([a[0]+dx/len*.018,.002,a[1]+dz/len*.018],[b[0]+(b[0]-spec.x)/Math.hypot(b[0]-spec.x,b[1]-spec.z)*.018,.002,b[1]+(b[1]-spec.z)/Math.hypot(b[0]-spec.x,b[1]-spec.z)*.018],spec.at-2.4+i*.025);if(i%4===0)line([a[0]+dx/len*.05,.002,a[1]+dz/len*.05],[a[0]+dx/len*.29,.002,a[1]+dz/len*.29],spec.at-1.6+i*.02,null,.006);}
    });
    return floorGeometry(outer,tiles);
  };
  const selectedColumn=(x,z)=>z===-849||(!low&&z===-836&&x<0);
  const column=(source,kind,x,z)=>{
    const levels=kind==='stone'?[1.45,7.2,16.3,29.8,48.5,74]:[74,108,148,480],staticParts=[];
    for(let i=0;i<levels.length-1;i++){
      const slice=shaftSlice(source,x,z,levels[i],levels[i+1]);
      if(kind==='stone'&&i===0){staticParts.push(slice.geometry);continue;}
      const y=(levels[i]+Math.min(190,levels[i+1]))*.5,stagger=(x>0?.55:0)+(z===-836?1.1:0),at=(kind==='spire'?3.4+i*.20:[0,7.4,6.2,4.9,3.8][i])+stagger;
      const p=fragment(kind,slice.geometry,[x,y,z],at,{column:[x,z],low:levels[i],high:levels[i+1],exteriorCount:slice.exteriorCount});columnRecords.push(p);
      if(kind==='stone')for(let j=0;j<slice.loops[0].length;j++){const a=slice.loops[0][j].position,b=slice.loops[0][(j+1)%slice.loops[0].length].position,dx=a[0]-x,dz=a[2]-z;line([a[0]+dx*.004,a[1]-.014,a[2]+dz*.004],[b[0]+(b[0]-x)*.004,b[1]-.014,b[2]+(b[2]-z)*.004],at-1.6+j*.006,p,.012);}
    }
    source.dispose();return staticParts.length?join(staticParts):null;
  };
  let cracks=null,dust=null,grit=null,age=0,active=false,candleBindings=[];
  const bind=(sources)=>{
    for(const[k,parts]of Object.entries(batches))if(parts.length){const material=sources[k].clone();material.onBeforeCompile=sources[k].onBeforeCompile;material.customProgramCacheKey=sources[k].customProgramCacheKey;shader(material,k);materials.push(material);const mesh=new THREE.Mesh(join(parts),material);mesh.name='cappella-frammenti-'+k;mesh.frustumCulled=false;root.add(mesh);meshByKind[k]=mesh;}
    // Sorted draw range grows hairline fissures in chronological order. The
    // column ribbons follow the exact same transform as their source surface.
    const order=Array.from({length:crackAges.length/6},(_,i)=>i).sort((a,b)=>crackAges[a*6]-crackAges[b*6]),a={position:[],riftId:[],riftPivot:[]},times=[];
    for(const j of order)for(let k=0;k<6;k++){const i=j*6+k;a.position.push(...crackPositions.slice(i*3,i*3+3));a.riftId.push(crackIds[i]);a.riftPivot.push(...crackPivots.slice(i*3,i*3+3));times.push(crackAges[i]);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(a.position,3));g.setAttribute('riftId',new THREE.Float32BufferAttribute(a.riftId,1));g.setAttribute('riftPivot',new THREE.Float32BufferAttribute(a.riftPivot,3));g.setDrawRange(0,0);cracks=new THREE.Mesh(g,shader(new THREE.MeshBasicMaterial({color:0x100f0e,side:THREE.DoubleSide}),'cracks'));cracks.name='cappella-fessure-sottili';cracks.frustumCulled=false;cracks.userData.times=times;root.add(cracks);
    const gritGeo=new THREE.IcosahedronGeometry(.065,0);gritGeo.scale(1,.46,.78);gritGeo.setAttribute('color',new THREE.Float32BufferAttribute(Array(gritGeo.attributes.position.count).fill([.56,.54,.51]).flat(),3));grit=new THREE.InstancedMesh(gritGeo,sources.stone,low?36:64);grit.name='cappella-schegge-risucchiate';grit.instanceMatrix.setUsage(THREE.DynamicDrawUsage);grit.frustumCulled=false;root.add(grit);
    const dg=new THREE.BufferGeometry();dg.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array((low?60:108)*3),3));dg.attributes.position.setUsage(THREE.DynamicDrawUsage);
    dust=new THREE.Points(dg,new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uSize:{value:low?30:38},uOpacity:{value:0}},vertexShader:'uniform float uSize;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(12.,uSize/max(1.,-p.z));}',fragmentShader:'uniform float uOpacity;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;gl_FragColor=vec4(vec3(.32,.30,.27),pow(1.-r*r,2.)*uOpacity);\n#include <colorspace_fragment>\n}'}));dust.name='cappella-polvere-sospesa';dust.frustumCulled=false;root.add(dust);
    root.userData.fracture={pieces:pieces.length,columns:columnRecords.length,patches:floorPatches.length,draws:Object.keys(meshByKind).length+3,physics:false};reset();
  };
  const pose=new THREE.Object3D(),axis=new THREE.Vector3(),point=new THREE.Vector3(),capture=new THREE.Vector3(),matrix=new THREE.Matrix4(),rotationMatrix=new THREE.Matrix4(),translationMatrix=new THREE.Matrix4(),candleMatrix=new THREE.Matrix4();
  function update(t){
    age=t;active=t>0;
    for(const p of pieces){
      const elapsed=Math.max(0,t-p.at),lift=smooth(0,2.4,elapsed),draw=smooth(1.7,12.5,elapsed),side=p.base.x<-.2?-1:p.base.x>.2?1:p.id%2?1:-1;
      // Two slow streams flank the core. Large drums must never sweep across
      // its silhouette or the player's central flight path in portrait view.
      const radius=(p.kind==='floor'?7.8:13.8)+(p.id%3)*.65;
      capture.set(side*(radius+Math.sin(elapsed*.12+p.id)*.65),55.8+Math.sin(p.id*2.7)*4,-861+Math.cos(elapsed*.11+p.id)*2.2);
      point.copy(p.base);point.y+=lift*(p.kind==='floor'?1.0:1.9);point.x+=(p.base.x<0?-1:1)*lift*.23;point.lerp(capture,draw);
      point.x+=side*Math.sin(draw*Math.PI)*(p.kind==='floor'?2.4:.6);
      p.offset.copy(point).sub(p.base);offsets[p.id].set(p.offset.x,p.offset.y,p.offset.z,1);
      axis.set(Math.sin(p.id*3.1),.3,Math.cos(p.id*1.7)).normalize();p.rotation.setFromAxisAngle(axis,elapsed*(p.kind==='floor'?.075:.018)*(reduced?.2:1));rotations[p.id].set(p.rotation.x,p.rotation.y,p.rotation.z,p.rotation.w);
    }
    if(cracks){let count=0;while(count<cracks.userData.times.length&&cracks.userData.times[count]<=t)count++;cracks.geometry.setDrawRange(0,Math.floor(count/6)*6);}
    if(grit){grit.visible=active&&!reduced;grit.count=globalThis.__lowQ?Math.min(36,grit.instanceMatrix.count):grit.instanceMatrix.count;for(let i=0;i<grit.count;i++){
      const p=pieces[i%pieces.length],elapsed=t-(p.at-1.0+noise(i)*.7),v=Math.max(0,elapsed),live=elapsed>0&&elapsed<8;
      const source=p.polygon?p.polygon[i%p.polygon.length]:[p.base.x+Math.sin(i*2.3),p.base.z+Math.cos(i*2.3)];point.set(source[0],p.kind==='floor'?.025:p.low,source[1]);point.y+=v*.25+v*v*.26;point.x+=Math.sin(i*7.1)*v*.14;point.z+=Math.cos(i*1.7)*v*.13;
      pose.position.copy(point);pose.rotation.set(v*.35,v*.12+i,0);pose.scale.setScalar(live?.35+noise(i+90)*1.4:0);pose.updateMatrix();grit.setMatrixAt(i,pose.matrix);
    }grit.instanceMatrix.needsUpdate=true;}
    if(dust){dust.visible=active&&!reduced;dust.material.uniforms.uOpacity.value=.15*smooth(.7,3,t)*(1-smooth(15,19,t));const a=dust.geometry.attributes.position,count=globalThis.__lowQ?Math.min(60,a.count):a.count;dust.geometry.setDrawRange(0,count);for(let i=0;i<count;i++){const p=pieces[i%pieces.length],v=Math.max(0,t-p.at+1.4),spread=.2+Math.min(2,v)*.38;point.set(p.base.x+Math.sin(i*2.77)*spread,p.kind==='floor'?.05:p.low,p.base.z+Math.cos(i*4.3)*spread);point.y+=v*.25+v*v*.075;a.setXYZ(i,point.x,point.y,point.z);}a.needsUpdate=true;}
    for(const b of candleBindings){const p=b.piece;matrix.makeTranslation(p.base.x+p.offset.x,p.base.y+p.offset.y,p.base.z+p.offset.z).multiply(rotationMatrix.makeRotationFromQuaternion(p.rotation)).multiply(translationMatrix.makeTranslation(-p.base.x,-p.base.y,-p.base.z));for(const m of b.meshes){candleMatrix.multiplyMatrices(matrix,m.original);m.mesh.setMatrixAt(b.index,candleMatrix);m.mesh.instanceMatrix.needsUpdate=true;}}
  }
  function reset(){update(0);if(grit)grit.visible=false;if(dust)dust.visible=false;}
  const attachCandles=candles=>{
    const wax=candles.wax,flames=candles.flames,glows=candles.glows,m=new THREE.Matrix4();
    for(let i=0;i<wax.instanceMatrix.count;i++){wax.getMatrixAt(i,m);const x=m.elements[12],z=m.elements[14],p=pieces.find(p=>p.polygon&&inside([x,z],p.polygon));if(!p)continue;
      candleBindings.push({piece:p,index:i,meshes:[wax,flames,glows].map(mesh=>{const original=new THREE.Matrix4();mesh.getMatrixAt(i,original);mesh.frustumCulled=false;return{mesh,original};})});
    }
  };
  return{root,pieces,floorPatches,columnRecords,materials,meshByKind,offsets,rotations,events,buildFloor,column,selectedColumn,bind,attachCandles,update,reset,
    get age(){return age;},get active(){return active;},get cracks(){return cracks;},get dust(){return dust;},get grit(){return grit;},get candleBindings(){return candleBindings;},
    prepare(renderer,camera){return prepareEscapeBuffers(renderer,camera,[root]);},
  };
}
