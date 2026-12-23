import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';
import { prepareEscapeBuffers } from '../render/escape-preparation.js';

// The entire architecture is present from construction and is consumed.
// A single irregular cell below the ritual centre survives until the player.
export const ASCENT_TIMELINE={statueAt:1,statueDuration:4.5,soloAt:23.4,slabAt:25.4,slabAbsorbed:29.7,playerAt:25.55,nearAt:30.2,end:30.4};
export const ASCENT_LAST_SLAB = { x:0, z:-839, at:ASCENT_TIMELINE.slabAt, absorbed:ASCENT_TIMELINE.slabAbsorbed };
// Whole columns enter the sequence by ground distance from the ritual centre.
// Each shaft then fails from its upper drums down to its base.
export const ASCENT_COLUMN_ORDER=[-12.5,12.5].flatMap(x=>[-810,-823,-836,-849,-864].map(z=>({x,z,distance:Math.hypot(x,z-ASCENT_LAST_SLAB.z)}))).sort((a,b)=>a.distance-b.distance||a.x-b.x).map((p,rank)=>({...p,rank,at:2.6+rank*.9}));
const columnStart=(x,z)=>ASCENT_COLUMN_ORDER.find(p=>p.x===x&&p.z===z).at;
const MAX_PIECES=256, smooth=(a,b,t)=>THREE.MathUtils.smoothstep(t,a,b);
const noise=n=>{const x=Math.sin(n*127.1+31.7)*43758.5453;return x-Math.floor(x);};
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
  const top=new THREE.ShapeGeometry(shape),pos=top.attributes.position,idx=top.index,facets=[];top.computeBoundingBox();const minX=top.boundingBox.min.x,maxX=top.boundingBox.max.x,minZ=-top.boundingBox.max.y,maxZ=-top.boundingBox.min.y;
  for(let i=0;i<idx.count;i+=3)facets.push([0,1,2].map(j=>{const k=idx.getX(i+j);return[pos.getX(k),-pos.getY(k)];}));top.dispose();
  const topData={position:[],normal:[],uv:[],color:[]},put=(x,y,z,nx,ny,nz,shade)=>{topData.position.push(x,y,z);topData.normal.push(nx,ny,nz);topData.uv.push((ny?x:Math.abs(nx)>.7?z:x)/2.5,ny?-z/2.5:y/2.5);topData.color.push(shade,shade*.98,shade*.96);};
  for(const t of tiles){
    if(t.x+2.744<minX-.001||t.x-2.744>maxX+.001||t.z+2.244<minZ-.001||t.z-2.244>maxZ+.001)continue;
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

// A shared vertex-state texture keeps all 200+ potential attachments in a few
// material batches without exceeding Android's vertex-uniform limits.
function halfplane(poly,nx,nz,d){const out=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],da=d-nx*a[0]-nz*a[1],db=d-nx*b[0]-nz*b[1];if(da>=-1e-8)out.push(a);if((da<0)!==(db<0)){const t=da/(da-db);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}}return out;}
export function ascentFloorCells(low=false){
  const seeds=[[0,0]],island=[[-2.3,-1.1],[-1.4,-2.3],[1.0,-2.4],[2.25,-1.2],[2.35,1.15],[.8,2.2],[-1.4,2.1],[-2.4,.5]];
  for(let i=0;i<island.length;i++){const a=island[i],b=island[(i+1)%island.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),nx=dz/len,nz=-dx/len,d=nx*a[0]+nz*a[1];seeds.push([2*d*nx,2*d*nz]);}
  for(const x of low?[-17,0,17]:[-18,-9,0,9,18])for(const z of low?[-27,-10,10,28]:[-27,-14,0,14,28,37])if(Math.hypot(x,z)>7)seeds.push([x,z]);
  return seeds.map((s,i)=>{
    let poly=[[-22,-33],[22,-33],[22,39],[-22,39]];
    for(let j=0;j<seeds.length;j++)if(j!==i){const b=seeds[j];poly=halfplane(poly,b[0]-s[0],b[1]-s[1],(b[0]*b[0]+b[1]*b[1]-s[0]*s[0]-s[1]*s[1])*.5);}
    poly=poly.map(p=>p.map(x=>Math.round(x*1e5)/1e5));const points=[];
    for(let k=0;k<poly.length;k++){
      const a=poly[k],b=poly[(k+1)%poly.length];points.push([a[0],a[1]-839]);
      if((Math.abs(a[0])===22&&a[0]===b[0])||((a[1]===-33||a[1]===39)&&a[1]===b[1]))continue;
      const forward=a[0]<b[0]||(a[0]===b[0]&&a[1]<b[1]),p=forward?a:b,q=forward?b:a,dx=q[0]-p[0],dz=q[1]-p[1],len=Math.hypot(dx,dz),wiggle=(noise(p[0]*9+p[1]*11+q[0]*17+q[1]*13)-.5)*Math.min(.18,len*.06);
      if(len>.1)points.push([(a[0]+b[0])*.5-dz/len*wiggle,(a[1]+b[1])*.5+dx/len*wiggle-839]);
    }return{points,last:i===0};
  });
}
function geometryArray(data,attrs){const g=new THREE.BufferGeometry();for(const[k,a]of Object.entries(data))g.setAttribute(k,new THREE.Float32BufferAttribute(a,attrs[k].itemSize));return g;}
// Clip a prebuilt solid at an architectural seam, retaining all original
// surface attributes. Seams are placed outside the stained-glass silhouettes.
function solidCut(source,axis,edge,sign){
  const attrs=source.attributes,keys=Object.keys(attrs),out=Object.fromEntries(keys.map(k=>[k,[]])),ring=[],put=v=>keys.forEach(k=>out[k].push(...v[k]));
  const blend=(a,b,t)=>Object.fromEntries(keys.map(k=>[k,a[k].map((v,i)=>v+(b[k][i]-v)*t)]));
  for(let i=0;i<attrs.position.count;i+=3){const poly=[0,1,2].map(j=>Object.fromEntries(keys.map(k=>[k,Array.from({length:attrs[k].itemSize},(_,c)=>attrs[k].getComponent(i+j,c))]))),cl=[];
    for(let j=0;j<poly.length;j++){const a=poly[j],b=poly[(j+1)%poly.length],da=(a.position[axis]-edge)*sign,db=(b.position[axis]-edge)*sign;if(da>=-1e-7)cl.push(a);if((da<0)!==(db<0)){const v=blend(a,b,da/(da-db));cl.push(v);ring.push(v);}}
    for(let k=1;k<cl.length-1;k++){put(cl[0]);put(cl[k]);put(cl[k+1]);}
  }
  const unique=new Map();for(const v of ring)unique.set(v.position.map(x=>Math.round(x*1e5)).join(','),v);const loop=[...unique.values()],u=(axis+1)%3,v=(axis+2)%3;
  if(loop.length>2){const centre=Object.fromEntries(keys.map(k=>[k,Array.from({length:attrs[k].itemSize},(_,c)=>loop.reduce((s,p)=>s+p[k][c],0)/loop.length)]));centre.position[axis]=edge;centre.normal=[0,0,0];centre.normal[axis]=-sign;loop.sort((a,b)=>Math.atan2(a.position[v]-centre.position[v],a.position[u]-centre.position[u])-Math.atan2(b.position[v]-centre.position[v],b.position[u]-centre.position[u]));
    const cap=p=>({...p,normal:centre.normal,uv:[p.position[u]/6,p.position[v]/6],...(p.color?{color:p.color.map((c,k)=>k===3?c:c*.9)}:{})});
    for(let i=0;i<loop.length;i++){put(cap(centre));put(cap(loop[sign>0?(i+1)%loop.length:i]));put(cap(loop[sign>0?i:(i+1)%loop.length]));}
  }return geometryArray(out,attrs);
}
function splitSolid(source,axis,edges){let pieces=[source];for(const edge of edges){const next=[];for(const g of pieces){g.computeBoundingBox();if(g.boundingBox.min.getComponent(axis)<edge-1e-4&&g.boundingBox.max.getComponent(axis)>edge+1e-4){next.push(solidCut(g,axis,edge,1),solidCut(g,axis,edge,-1));g.dispose();}else next.push(g);}pieces=next;}return pieces;}

// MACERIE VIVE (living, versione Alice): i pezzi strappati prendono la luce arancione del disco (facce verso il buco nero, bordi, crepe
// incandescenti), si allungano verso di lui e gli girano attorno tutti nello stesso verso; le schegge diventano braci a scia.
const LIVE_VERT_HEAD='uniform vec3 uRiftHole;varying float vRiftHot;varying vec3 vRiftToHole,vRiftLocal;';
const LIVE_VERT=`vec3 riftLocal=riftRotate(riftQuaternion(),(transformed-riftPivot)*riftPose.w);vec3 riftCentre=riftPivot+riftPose.xyz;vec3 riftDir=uRiftHole-riftCentre;float riftDist=length(riftDir);riftDir/=max(riftDist,.001);
 float riftMoved=smoothstep(.3,7.,length(riftPose.xyz)),riftNear=1.-smoothstep(7.,42.,riftDist);vRiftLocal=transformed;
 float riftPull=riftNear*riftMoved*1.5;float riftAlong=dot(riftLocal,riftDir);riftLocal=(riftLocal-riftDir*riftAlong)/(1.+riftPull*.55)+riftDir*riftAlong*(1.+riftPull);   // tirati per lungo verso il buco
 transformed=riftCentre+riftLocal;vRiftHot=riftMoved*(.45+.55*riftNear);vRiftToHole=(viewMatrix*vec4(uRiftHole-transformed,0.)).xyz;`;
const LIVE_FRAG_HEAD=`varying float vRiftHot;varying vec3 vRiftToHole,vRiftLocal;
float riftHash(vec3 p){p=fract(p*.3183099+vec3(.1,.2,.3));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float riftNoise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(riftHash(i),riftHash(i+vec3(1,0,0)),f.x),mix(riftHash(i+vec3(0,1,0)),riftHash(i+vec3(1,1,0)),f.x),f.y),mix(mix(riftHash(i+vec3(0,0,1)),riftHash(i+vec3(1,0,1)),f.x),mix(riftHash(i+vec3(0,1,1)),riftHash(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
const LIVE_FRAG=`if(vRiftHot>.002){float lit=max(dot(normal,normalize(vRiftToHole)),0.),rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
 vec3 wp=vRiftLocal*.85+vec3(riftNoise(vRiftLocal*3.1),riftNoise(vRiftLocal*3.1+7.),riftNoise(vRiftLocal*3.1+13.))*.85;
 float vein=(1.-smoothstep(.0,.024,abs(riftNoise(wp)-.5)))*smoothstep(.38,.64,riftNoise(vRiftLocal*.37+4.));   // crepe sottili, spezzate e rade
totalEmissiveRadiance+=vRiftHot*(vec3(1.,.46,.14)*(lit*lit*(diffuseColor.rgb*1.7+.03)+rim*.5+.008)+vec3(1.,.27,.04)*vein*vRiftHot*1.7);}`;

export function createChapelFracture({parent,low=false,reduced=false,living=false}){
  const alive=living&&!reduced;
  const root=new THREE.Group();root.name='cappella-disgregazione';parent.add(root);
  const kinds=['floor','stone','spire','metal','cloth','plinth'],batches=Object.fromEntries(kinds.map(k=>[k,[]])),pieces=[],meshByKind={},materials=[],events=[],floorPatches=[],columnRecords=[],owners=new Map(),bindings=[],transformedMeshes=new Set(),managedMeshes=[];
  const offsets=Array.from({length:MAX_PIECES},()=>new THREE.Vector4(0,0,0,1)),rotations=Array.from({length:MAX_PIECES},()=>new THREE.Vector4(0,0,0,1)),data=new Float32Array(MAX_PIECES*8);
  const transformTexture=new THREE.DataTexture(data,MAX_PIECES,2,THREE.RGBAFormat,THREE.FloatType);transformTexture.name='cappella-stato-frammenti';transformTexture.minFilter=transformTexture.magFilter=THREE.NearestFilter;transformTexture.generateMipmaps=false;
  let lastSlab=null,statuePiece=null,statueBox=null,cracks=null,grit=null,dust=null,age=0,active=false,absorption=0,candleBindings=[],candles=null,water=null,lightCasts=[],preparationExtras=[],columnSequence=ASCENT_COLUMN_ORDER;
  const crackPositions=[],crackIds=[],crackPivots=[],crackAges=[];
  const shader=(material,key)=>{const previous=material.onBeforeCompile,prior=material.customProgramCacheKey();material.riftTransformMap=transformTexture;
    material.onBeforeCompile=function(s,r){previous.call(this,s,r);s.uniforms.uRiftTransforms={value:transformTexture};if(alive)s.uniforms.uRiftHole={value:target};s.vertexShader=`attribute float riftId;attribute vec3 riftPivot;uniform sampler2D uRiftTransforms;vec4 riftOffset(){return texture2D(uRiftTransforms,vec2((riftId+.5)/${MAX_PIECES}.,.25));}vec4 riftQuaternion(){return texture2D(uRiftTransforms,vec2((riftId+.5)/${MAX_PIECES}.,.75));}vec3 riftRotate(vec4 q,vec3 p){return p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p);}\n`+s.vertexShader;
      s.vertexShader=s.vertexShader.replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\n objectNormal=riftRotate(riftQuaternion(),objectNormal);').replace('#include <begin_vertex>','#include <begin_vertex>\n vec4 riftPose=riftOffset();\n '+(alive?LIVE_VERT:'transformed=riftRotate(riftQuaternion(),(transformed-riftPivot)*riftPose.w)+riftPivot+riftPose.xyz;'));
      if(alive&&s.fragmentShader.includes('#include <emissivemap_fragment>')){s.vertexShader=LIVE_VERT_HEAD+s.vertexShader;s.fragmentShader=LIVE_FRAG_HEAD+s.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+LIVE_FRAG);}
      else if(alive)s.vertexShader=LIVE_VERT_HEAD+s.vertexShader;
    };material.customProgramCacheKey=()=>prior+'|chapel-total-rift-2-'+key+(alive?'-vive':'');material.needsUpdate=true;return material;
  };
  const record=(base,at,duration=8,metadata={})=>{const id=pieces.length+1;if(id>=MAX_PIECES)throw Error('Chapel absorption budget exceeded');const p={id,base:new THREE.Vector3(...base),at,duration,rotation:new THREE.Quaternion(),offset:new THREE.Vector3(),scale:1,consumed:false,...metadata};
    p.mass=p.polygon?Math.abs(THREE.ShapeUtils.area(p.polygon.map(v=>new THREE.Vector2(...v))))/80:p.kind==='statue'?14:p.column?p.kind==='base'?1:Math.max(.5,(Math.min(p.high,190)-p.low)/20):p.wall?(()=>{const s=p.bounds.getSize(new THREE.Vector3()),a=[s.x,s.y,s.z].sort((a,b)=>b-a);return a[0]*a[1]/100;})():3;
    if(p.column)p.columnOffset=at-columnStart(...p.column);
    pieces.push(p);events.push({age:at,id});return p;};
  const stamp=(g,p)=>{g.setAttribute('riftId',new THREE.Float32BufferAttribute(Array(g.attributes.position.count).fill(p.id),1));g.setAttribute('riftPivot',new THREE.Float32BufferAttribute(Array.from({length:g.attributes.position.count},()=>p.base.toArray()).flat(),3));return g;};
  const manage=mesh=>{const g=mesh.geometry,ids=g.attributes.riftId,ranges=[];for(let i=0;i<ids.count;){const id=ids.getX(i),start=i;while(i<ids.count&&ids.getX(i)===id)i++;ranges.push({piece:pieces[id-1],start,count:i-start});}const index=new Uint32Array(ids.count);for(let i=0;i<index.length;i++)index[i]=i;g.setIndex(new THREE.BufferAttribute(index,1).setUsage(THREE.DynamicDrawUsage));managedMeshes.push({mesh,ranges,count:-1,visible:mesh.visible});};
  const fragment=(kind,g,p)=>{batches[kind].push(stamp(g,p));return p;};
  const line=(a,b,at,p,width=.012)=>{const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)||1,q=[[a[0]-dz/len*width,a[1],a[2]+dx/len*width],[a[0]+dz/len*width,a[1],a[2]-dx/len*width],[b[0]+dz/len*width,b[1],b[2]-dx/len*width],[b[0]-dz/len*width,b[1],b[2]+dx/len*width]];for(const k of[0,1,2,0,2,3]){crackPositions.push(...q[k]);crackIds.push(p.id);crackPivots.push(...p.base.toArray());crackAges.push(at);}};
  const floorOwner=(x,z)=>floorPatches.find(p=>inside([x,z],p.points))?.piece||floorPatches.reduce((a,b)=>Math.hypot(x-a.piece.base.x,z-a.piece.base.z)<Math.hypot(x-b.piece.base.x,z-b.piece.base.z)?a:b).piece;
  const buildFloor=tiles=>{
    for(const[cellIndex,cell]of ascentFloorCells(low).entries()){
      const poly=cell.points,cx=cell.last?0:poly.reduce((s,p)=>s+p[0],0)/poly.length,cz=cell.last?-839:poly.reduce((s,p)=>s+p[1],0)/poly.length,d=Math.hypot(cx,cz+839),at=cell.last?ASCENT_TIMELINE.slabAt:8+6*(1-Math.min(1,d/48))+noise(cellIndex)*.7;
      const p=record([cx,-.15,cz],at,cell.last?4.3:7.5,{kind:'floor',polygon:poly,last:cell.last,patch:cellIndex});fragment('floor',floorGeometry(shapeOf(poly),tiles),p);if(cell.last)lastSlab=p;
      floorPatches.push({x:cx,z:cz,points:poly,pieces:[p],piece:p,last:cell.last,at});
      for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];line([a[0],.002,a[1]],[b[0],.002,b[1]],Math.max(.7,at-2.6)+i*.009,p,.009);}
    }
    const empty=new THREE.BufferGeometry();for(const[k,n]of Object.entries({position:3,normal:3,uv:2,color:3}))empty.setAttribute(k,new THREE.Float32BufferAttribute([],n));return empty;
  };
  const selectedColumn=()=>true;
  const column=(source,kind,x,z)=>{
    const levels=kind==='stone'?[1.45,16.3,29.8,48.5,74]:[74,108,148,480];
    for(let i=0;i<levels.length-1;i++){
      const slice=shaftSlice(source,x,z,levels[i],levels[i+1]),y=(levels[i]+Math.min(190,levels[i+1]))*.5,at=columnStart(x,z)+(kind==='spire'?i*.25:[3.2,2.45,1.6,.85][i]);
      const p=record([x,y,z],at,kind==='spire'?4.6:5.2,{kind,column:[x,z],low:levels[i],high:levels[i+1],exteriorCount:slice.exteriorCount});fragment(kind,slice.geometry,p);columnRecords.push(p);
      if(kind==='stone')for(let j=0;j<slice.loops[0].length;j++){const a=slice.loops[0][j].position,b=slice.loops[0][(j+1)%slice.loops[0].length].position;line([a[0]+(a[0]-x)*.004,a[1]-.014,a[2]+(a[2]-z)*.004],[b[0]+(b[0]-x)*.004,b[1]-.014,b[2]+(b[2]-z)*.004],at-1.6+j*.006,p,.012);}
    }source.dispose();return null;
  };
  const columnBase=(g,kind,x,z)=>{const key='base:'+x+':'+z;let p=owners.get(key);if(!p){p=record([x,.72,z],columnStart(x,z)+3.9,5,{kind:'base',column:[x,z],low:0,high:1.45});owners.set(key,p);columnRecords.push(p);}fragment(kind,g,p);};
  const wallOwner=(x,y,z)=>{let nearest=null,d=Infinity;for(const p of pieces)if(p.wall){const b=p.bounds,q=Math.max(b.min.x-x,0,x-b.max.x)**2+Math.max(b.min.y-y,0,y-b.max.y)**2+Math.max(b.min.z-z,0,z-b.max.z)**2;if(q<d){d=q;nearest=p;}}return nearest;};
  const architecture=(g,kind,x,y,z,wall=null)=>{
    if(wall){let parts=[g];if(wall==='left'||wall==='right'){parts=splitSolid(g,2,[-848,-835.5,-823]);parts=parts.flatMap(q=>splitSolid(q,1,[10.5,31.5]));}else if(wall==='rear'){parts=splitSolid(g,0,[-15,15]);parts=parts.flatMap(q=>splitSolid(q,1,[10,36]));}
      for(const q of parts){q.computeBoundingBox();const b=q.boundingBox.clone(),c=b.getCenter(new THREE.Vector3()),p=record(c.toArray(),12+noise(c.x+c.z)*1.5,7.5,{kind:'wall',wall,bounds:b});fragment(kind,q,p);}return;
    }
    let p;if(y<.3&&z>-872&&z<-800)p=floorOwner(x,z);
    else if(Math.abs(x)>20||z<-871||z>-801)p=wallOwner(x,y,z);
    else if(z<-852){const key=y>31?'altar-crown':x<-6?'altar-left':x>6?'altar-right':y>8.5?'altar-plinth':'altar-base';p=owners.get(key);if(!p){p=record([x,y,z],key==='altar-plinth'?17.5:15+noise(x+y)*1.0,key==='altar-plinth'?4.3:6.0,{kind:'altar',role:key});owners.set(key,p);}}
    else if(y<2.3)p=columnRecords.find(p=>p.kind==='base'&&Math.hypot(x-p.base.x,z-p.base.z)<2.1);
    if(!p){const key='detail:'+Math.round(x/4)+':'+Math.round(z/6)+':'+Math.round(y/5);p=owners.get(key);if(!p){p=record([x,y,z],12+noise(x+z)*1.5,7.4,{kind:'detail'});owners.set(key,p);}}
    fragment(kind,g,p);
  };
  const bind=(sources)=>{
    for(const[k,parts]of Object.entries(batches))if(parts.length){const material=sources[k].clone();material.onBeforeCompile=sources[k].onBeforeCompile;material.customProgramCacheKey=sources[k].customProgramCacheKey;shader(material,k);materials.push(material);const mesh=new THREE.Mesh(join(parts),material);mesh.name='cappella-frammenti-'+k;mesh.frustumCulled=false;root.add(mesh);meshByKind[k]=mesh;manage(mesh);}
    const order=Array.from({length:crackAges.length/6},(_,i)=>i).sort((a,b)=>crackAges[a*6]-crackAges[b*6]),a={position:[],riftId:[],riftPivot:[]},times=[],lead=[];for(const j of order)for(let k=0;k<6;k++){const i=j*6+k;a.position.push(...crackPositions.slice(i*3,i*3+3));a.riftId.push(crackIds[i]);a.riftPivot.push(...crackPivots.slice(i*3,i*3+3));times.push(crackAges[i]);lead.push(crackAges[i]-pieces[crackIds[i]-1].at);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(a.position,3));g.setAttribute('riftId',new THREE.Float32BufferAttribute(a.riftId,1));g.setAttribute('riftPivot',new THREE.Float32BufferAttribute(a.riftPivot,3));const ci=new Uint32Array(a.riftId.length);for(let i=0;i<ci.length;i++)ci[i]=i;g.setIndex(new THREE.BufferAttribute(ci,1).setUsage(THREE.DynamicDrawUsage));g.setDrawRange(0,0);cracks=new THREE.Mesh(g,shader(new THREE.MeshBasicMaterial({color:0x100f0e,side:THREE.DoubleSide}),'cracks'));cracks.name='cappella-fessure-sottili';cracks.frustumCulled=false;cracks.userData.times=times;cracks.userData.lead=lead;root.add(cracks);
    const gg=new THREE.IcosahedronGeometry(.065,0);gg.scale(1,.46,.78);gg.setAttribute('color',new THREE.Float32BufferAttribute(Array(gg.attributes.position.count).fill([.56,.54,.51]).flat(),3));grit=new THREE.InstancedMesh(gg,alive?new THREE.MeshBasicMaterial({color:0xff8a32,toneMapped:false}):sources.stone,low?36:64);grit.name='cappella-schegge-risucchiate';grit.instanceMatrix.setUsage(THREE.DynamicDrawUsage);grit.frustumCulled=false;root.add(grit);
    const dg=new THREE.BufferGeometry();dg.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array((low?60:108)*3),3));dg.attributes.position.setUsage(THREE.DynamicDrawUsage);dust=new THREE.Points(dg,new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uSize:{value:low?30:38},uOpacity:{value:0}},vertexShader:'uniform float uSize;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(12.,uSize/max(1.,-p.z));}',fragmentShader:'uniform float uOpacity;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;gl_FragColor=vec4(vec3(.32,.30,.27),pow(1.-r*r,2.)*uOpacity);\n#include <colorspace_fragment>\n}'}));dust.name='cappella-polvere-sospesa';dust.frustumCulled=false;root.add(dust);reset();
  };
  // Clip artwork against the exact floor cells, preserving its UVs. The old
  // seal remains a hidden interaction anchor, sharing the live ritual material.
  const floorArtwork=(object,anchor=false)=>{
    object.updateWorldMatrix(true,false);const source=(object.geometry.index?object.geometry.toNonIndexed():object.geometry.clone()).applyMatrix4(object.matrixWorld),attrs=source.attributes,keys=Object.keys(attrs),parts=[],sourceTriangles=[];
    const bounds=poly=>({minX:Math.min(...poly.map(p=>p[0])),maxX:Math.max(...poly.map(p=>p[0])),minZ:Math.min(...poly.map(p=>p[1])),maxZ:Math.max(...poly.map(p=>p[1]))}),overlap=(a,b)=>a.maxX>=b.minX-.001&&b.maxX>=a.minX-.001&&a.maxZ>=b.minZ-.001&&b.maxZ>=a.minZ-.001;
    for(let i=0;i<attrs.position.count;i+=3){const vertices=[0,1,2].map(j=>Object.fromEntries(keys.map(k=>[k,Array.from({length:attrs[k].itemSize},(_,c)=>attrs[k].getComponent(i+j,c))])));sourceTriangles.push({vertices,bounds:bounds(vertices.map(v=>[v.position[0],v.position[2]]))});}
    const whole=bounds(sourceTriangles.flatMap(t=>t.vertices.map(v=>[v.position[0],v.position[2]])));
    for(const cell of floorPatches){if(!overlap(bounds(cell.points),whole))continue;const region=new THREE.ShapeGeometry(shapeOf(cell.points)),rp=region.attributes.position,ri=region.index,out=Object.fromEntries(keys.map(k=>[k,[]])),blend=(a,b,t)=>Object.fromEntries(keys.map(k=>[k,a[k].map((v,i)=>v+(b[k][i]-v)*t)]));
      for(let j=0;j<ri.count;j+=3){const tri=[0,1,2].map(k=>{const i=ri.getX(j+k);return[rp.getX(i),-rp.getY(i)];}),orientation=Math.sign(THREE.ShapeUtils.area(tri.map(p=>new THREE.Vector2(...p))));
        const regionBounds=bounds(tri);for(const sourceTriangle of sourceTriangles){if(!overlap(regionBounds,sourceTriangle.bounds))continue;let poly=sourceTriangle.vertices;
          for(let e=0;e<3&&poly.length;e++){const a=tri[e],b=tri[(e+1)%3],dx=b[0]-a[0],dz=b[1]-a[1],field=v=>orientation*(dx*(v.position[2]-a[1])-dz*(v.position[0]-a[0])),cl=[];for(let k=0;k<poly.length;k++){const p=poly[k],q=poly[(k+1)%poly.length],da=field(p),db=field(q);if(da>=-1e-7)cl.push(p);if((da<0)!==(db<0))cl.push(blend(p,q,da/(da-db)));}poly=cl;}
          for(let k=1;k<poly.length-1;k++)for(const p of[poly[0],poly[k],poly[k+1]])for(const key of keys)out[key].push(...p[key]);
        }
      }region.dispose();if(out.position.length)parts.push(stamp(geometryArray(out,attrs),cell.piece));
    }source.dispose();
    const material=anchor?object.material:object.material.clone();if(!anchor){material.onBeforeCompile=object.material.onBeforeCompile;material.customProgramCacheKey=object.material.customProgramCacheKey;}shader(material,anchor?'seal':'seal-rim');materials.push(material);
    const mesh=new THREE.Mesh(join(parts),material);mesh.name=anchor?'sigillo-frammentato':object.name;mesh.frustumCulled=false;root.add(mesh);manage(mesh);transformedMeshes.add(mesh);object.visible=false;transformedMeshes.add(object);
  };
  const attachCandles=value=>{candles=value;const m=new THREE.Matrix4();for(let i=0;i<candles.wax.instanceMatrix.count;i++){candles.wax.getMatrixAt(i,m);const x=m.elements[12],y=m.elements[13],z=m.elements[14];let p=y<.2?floorOwner(x,z):columnRecords.find(p=>p.kind==='base'&&Math.hypot(x-p.base.x,z-p.base.z)<2)|| (Math.abs(x)>20||z<-871?wallOwner(x,y,z):owners.get('altar-base'));if(!p)p=floorOwner(x,z);candleBindings.push({piece:p,index:i,meshes:[candles.wax,candles.flames,candles.glows].map(mesh=>{const original=new THREE.Matrix4();mesh.getMatrixAt(i,original);mesh.frustumCulled=false;return{mesh,original};})});}};
  const spatialMesh=object=>{
    object.updateWorldMatrix(true,false);const old=object.geometry,g=(old.index?old.toNonIndexed():old.clone()).applyMatrix4(object.matrixWorld),pos=g.attributes.position,ids=[],pivots=[];
    for(let i=0;i<pos.count;i+=3){const x=(pos.getX(i)+pos.getX(i+1)+pos.getX(i+2))/3,y=(pos.getY(i)+pos.getY(i+1)+pos.getY(i+2))/3,z=(pos.getZ(i)+pos.getZ(i+1)+pos.getZ(i+2))/3,p=wallOwner(x,y,z);for(let k=0;k<3;k++){ids.push(p.id);pivots.push(...p.base.toArray());}}
    g.setAttribute('riftId',new THREE.Float32BufferAttribute(ids,1));g.setAttribute('riftPivot',new THREE.Float32BufferAttribute(pivots,3));const source=object.material,material=source.clone();material.onBeforeCompile=source.onBeforeCompile;material.customProgramCacheKey=source.customProgramCacheKey;for(const[k,v]of Object.entries(source))if(v?.isTexture)material[k]=v;shader(material,object.name);materials.push(material);
    object.geometry=g;old.dispose();object.material=material;object.position.set(0,0,0);object.rotation.set(0,0,0);object.scale.setScalar(1);object.updateMatrix();object.frustumCulled=false;manage(object);transformedMeshes.add(object);
  };
  const attachScene=({statue,sky,sun,water:waterSystem})=>{
    if(sun?.position)target.copy(sun.position);   // le macerie e la statua vanno verso il centro reale del buco nero (varia con la versione)
    water=waterSystem;preparationExtras=[sky,sun].filter(Boolean);parent.updateWorldMatrix(true,true);const excluded=new Set([root,sky,sun,...Object.values(meshByKind),...transformedMeshes,candles?.wax,candles?.flames,candles?.glows,...(water?.meshes||[])]);
    for(const object of parent.children){if(excluded.has(object)||/^cappella-(stone|floor|spire|metal|plinth|cloth)$/.test(object.name))continue;const box=new THREE.Box3().setFromObject(object);if(box.isEmpty())continue;
      if(object.name==='cappella-fuliggine'||object.name==='cappella-trafori-rosoni'){spatialMesh(object);continue;}
      if(object.name==='cappella-luce-vetrate'){lightCasts.push({object,opacity:object.material.opacity,visible:object.visible});continue;}
      const c=box.getCenter(new THREE.Vector3());let p;
      if(object===statue){statueBox=box.clone();p=record(c.toArray(),ASCENT_TIMELINE.statueAt,ASCENT_TIMELINE.statueDuration,{kind:'statue'});statuePiece=p;}
      else if(Math.abs(c.x)>20||c.z<-871||c.z>-801)p=wallOwner(c.x,c.y,c.z);
      else{const col=columnRecords.find(p=>p.column&&Math.hypot(c.x-p.column[0],c.z-p.column[1])<2.1&&c.y>=p.low-.1&&c.y<=p.high+.1);p=col||(c.z<-852?owners.get(c.x<-6?'altar-left':c.x>6?'altar-right':'altar-base'):floorOwner(c.x,c.z));}
      if(!p)p=record(c.toArray(),13,8,{kind:'detail'});
      object.updateMatrix();bindings.push({object,piece:p,original:object.matrix.clone(),auto:object.matrixAutoUpdate,visible:object.visible});
    }root.userData.fracture={pieces:pieces.length,columns:columnRecords.length,patches:floorPatches.length,allColumns:10,lastSlab:lastSlab?.id,statue:statuePiece?.id,physics:false,stateTextureBytes:data.byteLength};reset();
  };
  // Keep-out volume: debris never crosses the statue while it still stands.
  const keepOut=(pt,m,t)=>{if(!statueBox||t>ASCENT_TIMELINE.statueAt+ASCENT_TIMELINE.statueDuration*.9)return pt;const cx=(statueBox.min.x+statueBox.max.x)/2,cz=(statueBox.min.z+statueBox.max.z)/2,rx=(statueBox.max.x-statueBox.min.x)/2+m,rz=(statueBox.max.z-statueBox.min.z)/2+m,top=statueBox.max.y+m;if(pt.y>top||pt.y<statueBox.min.y-m)return pt;let dx=pt.x-cx,dz=pt.z-cz;if(Math.abs(dx)<1e-3&&Math.abs(dz)<1e-3)dx=1;const n=Math.hypot(dx/rx,dz/rz);if(n<1){const k=1/n,w=1-smooth(top-m*2,top,pt.y);pt.x=cx+dx*(1+(k-1)*w);pt.z=cz+dz*(1+(k-1)*w);}return pt;};
  const pose=new THREE.Object3D(),axis=new THREE.Vector3(),point=new THREE.Vector3(),target=new THREE.Vector3(0,55.8,-859),matrix=new THREE.Matrix4(),rm=new THREE.Matrix4(),tm=new THREE.Matrix4(),cm=new THREE.Matrix4();
  const configure=origin=>{
    columnSequence=ASCENT_COLUMN_ORDER.map(c=>({...c,distance:Math.hypot(c.x-origin.x,c.z-origin.z)})).sort((a,b)=>a.distance-b.distance||a.x-b.x).map((c,rank)=>({...c,rank,at:2.6+rank*.9}));
    for(const p of columnRecords)p.at=columnSequence.find(c=>c.x===p.column[0]&&c.z===p.column[1]).at+p.columnOffset;
    // Spread floor, wall and detail debris evenly (nearest first) so the hole is fed a few pieces at a time instead of one wave at the end.
    const spread=(list,from,to)=>{list.sort((a,b)=>Math.hypot(a.base.x-origin.x,a.base.z-origin.z)-Math.hypot(b.base.x-origin.x,b.base.z-origin.z)||a.id-b.id);list.forEach((p,i)=>{p.at=from+(to-from)*(list.length>1?i/(list.length-1):0);});};
    spread(pieces.filter(p=>p.kind==='floor'&&!p.last),5,14);spread(pieces.filter(p=>p.kind==='wall'||p.kind==='detail'),7,14);
    for(let i=0;i<events.length;i++)events[i].age=pieces[i].at;
    if(cracks){const g=cracks.geometry,ids=g.attributes.riftId,lead=cracks.userData.lead,order=Array.from({length:ids.count/6},(_,i)=>i),at=i=>pieces[ids.getX(i*6)-1].at+lead[i*6];order.sort((a,b)=>at(a)-at(b));let n=0;for(const j of order)for(let k=0;k<6;k++){g.index.array[n]=j*6+k;cracks.userData.times[n++]=at(j);}g.index.needsUpdate=true;}
  };
  const pieceMatrix=p=>matrix.makeTranslation(p.base.x+p.offset.x,p.base.y+p.offset.y,p.base.z+p.offset.z).multiply(rm.makeRotationFromQuaternion(p.rotation).scale(point.setScalar(p.scale))).multiply(tm.makeTranslation(-p.base.x,-p.base.y,-p.base.z));
  function update(t){age=t;active=t>0;let swallowedMass=0,totalMass=0;
    for(const p of pieces){const u=Math.max(0,Math.min(1,(t-p.at)/p.duration)),free=p.last||p.kind==='statue',travel=p.kind==='statue'?.3*smooth(.1,.94,u)+.7*Math.pow(Math.max(0,Math.min(1,(u-.1)/.84)),2.2):free?smooth(.1,.94,u):.4*smooth(.1,.94,u)+.6*Math.pow(Math.max(0,Math.min(1,(u-.1)/.84)),2.3),side=p.base.x<-.2?-1:p.base.x>.2?1:p.id%2?1:-1;
      point.copy(p.base);point.y+=smooth(0,.2,u)*(p.kind==='floor'?.8:p.kind==='statue'?3:1.3);point.lerp(target,travel);if(!p.last&&p.kind!=='statue')point.x+=side*Math.sin(travel*Math.PI)*(p.kind==='wall'?14:p.kind==='altar'?10:p.kind==='floor'?7:5);if(p.kind==='statue')point.z+=Math.sin(travel*Math.PI)*1.2;
      // The final slab peels away after lift-off, revealing its engraved face
      // and keeping its underside outside the player's central flight path.
      if(p.last)point.x+=Math.sin(travel*Math.PI)*5.5;
      if(!free||p.kind==='statue'){const sw=(alive&&p.kind!=='statue'?4.2:side*(p.kind==='statue'?1.3:2.4))*travel*travel,c=Math.cos(sw),n=Math.sin(sw),dx=point.x-target.x,dz=point.z-target.z;point.x=target.x+dx*c-dz*n;point.z=target.z+dx*n+dz*c;}   // inflow accelerates and spirals around the hole's axis
      if(p.kind!=='statue')keepOut(point,2.4,t);
      p.offset.copy(point).sub(p.base);p.scale=p.kind==='statue'?1-.08*smooth(.05,.7,u)-.92*smooth(.86,1,u):1-smooth(p.kind==='wall'?.35:p.last?.64:.5,1,u);   // the statue is crushed down as it falls in: smaller than the hole by the time it arrives
      p.consumed=u>=1;offsets[p.id].set(p.offset.x,p.offset.y,p.offset.z,p.scale);
      totalMass+=p.mass;swallowedMass+=p.mass*smooth(.82,1,u);
      if(p.last)axis.set(1,0,.2).normalize();else if(p.kind==='wall')axis.set(0,1,.12*side).normalize();else axis.set(Math.sin(p.id*3.1),.3,Math.cos(p.id*1.7)).normalize();p.rotation.setFromAxisAngle(axis,(p.last?.7*smooth(.08,.75,u):p.kind==='statue'?.035*smooth(0,.35,u)+1.5*Math.pow(smooth(.45,1,u),1.6):u*(.5+1.5*u)*(p.kind==='wall'?1.0:p.kind==='floor'?.22:.12)*.8)*(reduced?.2:1));rotations[p.id].set(p.rotation.x,p.rotation.y,p.rotation.z,p.rotation.w);
      const k=p.id*4;data[k]=p.offset.x;data[k+1]=p.offset.y;data[k+2]=p.offset.z;data[k+3]=p.scale;data[MAX_PIECES*4+k]=p.rotation.x;data[MAX_PIECES*4+k+1]=p.rotation.y;data[MAX_PIECES*4+k+2]=p.rotation.z;data[MAX_PIECES*4+k+3]=p.rotation.w;
    }absorption=totalMass?swallowedMass/totalMass:0;data[3]=data[MAX_PIECES*4+3]=1;transformTexture.needsUpdate=true;
    // Retire indices only after a piece is wholly swallowed. Buffers were
    // allocated in preparation; sub-updates let the last-slab view stay cheap.
    for(const entry of managedMeshes){let count=0;for(const r of entry.ranges)if(!r.piece.consumed)count+=r.count;if(count!==entry.count){let at=0;for(const r of entry.ranges)if(!r.piece.consumed)for(let k=0;k<r.count;k++)entry.mesh.geometry.index.array[at++]=r.start+k;entry.mesh.geometry.index.needsUpdate=true;entry.mesh.geometry.setDrawRange(0,count);entry.count=count;}entry.mesh.visible=entry.visible&&count>0;}
    if(cracks){let n=0;while(n<cracks.userData.times.length&&cracks.userData.times[n]<=t)n++;cracks.geometry.setDrawRange(0,Math.floor(n/6)*6);cracks.visible=t<ASCENT_TIMELINE.slabAt;}
    if(grit){grit.visible=active&&!reduced&&t<25;grit.count=globalThis.__lowQ?Math.min(36,grit.instanceMatrix.count):grit.instanceMatrix.count;for(let i=0;i<grit.count;i++){const p=pieces[i%pieces.length],v=Math.max(0,t-p.at+1),live=t>p.at-1&&v<6,source=p.polygon?p.polygon[i%p.polygon.length]:[p.base.x+Math.sin(i*2.3),p.base.z+Math.cos(i*2.3)];pose.position.set(source[0],p.kind==='floor'?.025:p.low||p.base.y,source[1]).lerp(target,smooth(0,6,v));keepOut(pose.position,1.2,t);pose.rotation.set(v*.35,v*.12+i,0);pose.scale.setScalar(live?(.35+noise(i+90)*1.4)*(1-smooth(4,6,v)):0);if(alive){const near=1-smooth(5,40,pose.position.distanceTo(target));pose.lookAt(target);pose.scale.x*=.7;pose.scale.y*=.7;pose.scale.z*=2+7*near;}pose.updateMatrix();grit.setMatrixAt(i,pose.matrix);}grit.instanceMatrix.needsUpdate=true;}
    if(dust){dust.visible=active&&!reduced&&t<25;dust.material.uniforms.uOpacity.value=.15*smooth(.7,3,t)*(1-smooth(20,25,t));const a=dust.geometry.attributes.position,count=globalThis.__lowQ?Math.min(60,a.count):a.count;dust.geometry.setDrawRange(0,count);for(let i=0;i<count;i++){const p=pieces[i%pieces.length],v=Math.max(0,t-p.at+1.4);point.set(p.base.x+Math.sin(i*2.77)*.6,p.kind==='floor'?.05:p.low||p.base.y,p.base.z+Math.cos(i*4.3)*.6).lerp(target,smooth(0,8,v));keepOut(point,1.2,t);a.setXYZ(i,point.x,point.y,point.z);}a.needsUpdate=true;}
    for(const b of candleBindings){pieceMatrix(b.piece);for(const m of b.meshes){cm.multiplyMatrices(matrix,m.original);m.mesh.setMatrixAt(b.index,cm);m.mesh.instanceMatrix.needsUpdate=true;}}
    if(candles){const remains=candleBindings.some(b=>!b.piece.consumed);candles.wax.visible=remains;candles.flames.visible=candles.glows.visible=remains&&candles.level.value>.001;}
    for(const b of bindings){b.object.matrixAutoUpdate=t===0?b.auto:false;b.object.matrix.multiplyMatrices(pieceMatrix(b.piece),b.original);b.object.matrixWorldNeedsUpdate=true;b.object.visible=b.visible&&!b.piece.consumed;}
    for(const b of lightCasts){b.object.material.opacity=b.opacity*(1-smooth(8,12,t));b.object.visible=b.visible&&t<12;}
    water?.setAscent?.(1-smooth(.5,3.8,t));
  }
  function reset(){update(0);if(grit)grit.visible=false;if(dust)dust.visible=false;}
  return{root,pieces,floorPatches,columnRecords,materials,meshByKind,offsets,rotations,events,transformTexture,bindings,buildFloor,column,columnBase,architecture,selectedColumn,bind,floorArtwork,attachCandles,attachScene,configure,update,reset,
    timeline:ASCENT_TIMELINE,get columnOrder(){return columnSequence;},get absorption(){return absorption;},get lastSlab(){return lastSlab;},get statuePiece(){return statuePiece;},get statueBox(){return statueBox;},get age(){return age;},get active(){return active;},get cracks(){return cracks;},get dust(){return dust;},get grit(){return grit;},get candleBindings(){return candleBindings;},
    carryPoint(source,out){pieceMatrix(lastSlab);return out.copy(source).applyMatrix4(matrix);},
    prepare(renderer,camera){return prepareEscapeBuffers(renderer,camera,[root,...[...transformedMeshes].filter(o=>o.geometry?.attributes.riftId),...bindings.map(b=>b.object),...preparationExtras]);},
  };
}
