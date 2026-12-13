import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';
import { artifactTexture } from './artifact-textures.js';
import { RELIQUARY_PROFILES } from './reliquary-profiles.js';

export const CONFESSIONAL={x:-21.94,z:-808.6,height:3.6,width:3.6*551/1024,depth:.56};
export const VOTIVE_NICHE={x:1.398,y:.67,z:-16.5,height:1.22,width:1.22*522/768,depth:.135};
const smooth=THREE.MathUtils.smoothstep;
// The frontal artwork bends over a shallow carved surface. The actual alpha
// outline also carries solid side returns, including the individual pinnacles.
// Side UVs sample a narrow strip of the supplied stone/wood, never its full face.
function createRelic({parent,name,width,height,depth,position,rotation=0,low=false,stone=false}){
 const group=new THREE.Group();group.name=name;group.position.fromArray(position);group.rotation.y=rotation;parent.add(group);
 const art=artifactTexture(name),shape=RELIQUARY_PROFILES[name];
 const surface=(u,v)=>{
  const x=Math.abs(u-.5);
  if(stone){
   const rim=smooth(x,.27,.39),arch=smooth(v,.70,.90),sill=1-smooth(Math.abs(v-.115),.018,.050);
   return .018+.061*Math.max(rim,arch)+.056*sill+.013*Math.exp(-(((v-.30)/.20)**2))*(1-rim);
  }
  const roof=smooth(v,.56,.67),post=.025*Math.exp(-(((x-.245)/.025)**2));
  return (depth-.10+post)*(1-roof)+(.105+.065*(1-smooth(x,.05,.46)))*roof+.075*(1-smooth(v,.035,.075));
 };
 const faceGeometry=new THREE.PlaneGeometry(width,height,stone?(low?8:16):(low?12:24),stone?(low?14:28):(low?24:48)),p=faceGeometry.attributes.position,uv=faceGeometry.attributes.uv;
 for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i),p.getY(i)+height/2,surface(uv.getX(i),uv.getY(i)));
 faceGeometry.computeVertexNormals();faceGeometry.computeBoundingSphere();
 const points=shape.outline,vertices=[],texcoords=[],colours=[];
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length],d0=surface(a[0]+.5,a[1]),d1=surface(b[0]+.5,b[1]);
  const quad=[[a[0]*width,a[1]*height,-.025],[b[0]*width,b[1]*height,-.025],[b[0]*width,b[1]*height,d1],[a[0]*width,a[1]*height,d0]];
  for(const k of[0,1,2,0,2,3]){
   vertices.push(...quad[k]);const v=quad[k][1]/height,t=k<2?0:1;
   // Stone return UVs stay inside an opaque carved-stone strip. The old
   // leftmost alpha edge punched long triangular holes through the thickness.
   texcoords.push(stone?.075+t*.025:.225+t*.025,stone?.22+v*.39:.10+v*.42);
   const shade=(k<2?.37:.69)*(stone?.92:1);colours.push(shade,shade,shade);
  }
 }
 const edgeGeometry=new THREE.BufferGeometry();edgeGeometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));edgeGeometry.setAttribute('uv',new THREE.Float32BufferAttribute(texcoords,2));edgeGeometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));edgeGeometry.computeVertexNormals();edgeGeometry.computeBoundingSphere();
 // The source already contains the tiny carved detail and occlusion. Lambert
 // lighting plus the real relief normals avoids a redundant albedo-derived
 // bump and expensive metal/roughness lighting on these matte surfaces.
 faceGeometry.setAttribute('color',new THREE.Float32BufferAttribute(Array(p.count*3).fill(1),3));
 const faceExpanded=faceGeometry.toNonIndexed(),geometry=mergeGeometries([faceExpanded,edgeGeometry]);faceExpanded.dispose();faceGeometry.dispose();edgeGeometry.dispose();
 const material=new THREE.MeshLambertMaterial({map:art.texture,color:stone?0xb5b0a7:0xc2b7a9,alphaTest:.5,vertexColors:true});
 const face=new THREE.Mesh(geometry,material);face.name=name+'-scultura';group.add(face);
 group.userData.artifact={integrated:true,interactive:false,depth,sideReturns:true,sourceArtwork:true,dynamicLights:0};
 return{group,materials:[material],ready:art.ready.then(ok=>{group.visible=ok;return ok;})};
}
export function createSealedConfessional({parent,low=false}){
 const s=CONFESSIONAL,result=createRelic({parent,name:'sealed-confessional',width:s.width,height:s.height,depth:s.depth,position:[s.x,0,s.z],rotation:Math.PI/2,low});
 result.blocks=(x,z,padding=.34)=>result.group.visible&&x<s.x+s.depth+padding&&Math.abs(z-s.z)<s.width/2+padding;
 return result;
}
export function createVotiveNiche({parent,low=false}){
 const s=VOTIVE_NICHE;return createRelic({parent,name:'votive-niche',width:s.width,height:s.height,depth:s.depth,position:[s.x,s.y,s.z],rotation:-Math.PI/2,low,stone:true});
}
