import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';
import { artifactTexture } from './artifact-textures.js';
import { addContactShadow } from './contact-shadows.js';
export const LECTERN={x:-10.3,z:-846.3,width:1.9,depth:1.30};
export function createRitualLectern({parent,stoneMap}){
 const group=new THREE.Group();group.name='leggio-del-sole-nero';group.position.set(LECTERN.x,0,LECTERN.z);parent.add(group);
 const stone=new THREE.MeshStandardMaterial({map:stoneMap,color:0x85847b,roughness:.96,metalness:0});
 const paper=new THREE.MeshStandardMaterial({color:0x9c8966,roughness:1});
 const leather=new THREE.MeshStandardMaterial({color:0x302019,roughness:.94,metalness:0});
 const plates=[],covers=[],leaves=[];
 const block=(list,x,y,z,w,h,d,angle=0)=>{const g=new THREE.BoxGeometry(w,h,d);g.rotateX(angle);g.translate(x,y,z);list.push(g);};
 block(plates,0,.075,0,.76,.15,.80);block(plates,0,.20,0,.57,.11,.61);
 const shaft=new THREE.CylinderGeometry(.19,.25,.90,8);shaft.translate(0,.68,0);plates.push(shaft);
 block(plates,0,1.18,0,.53,.18,.55);block(plates,0,1.30,0,1.9,.13,1.30,.40);
 // Small pointed stone braces carry the broad reading slab.
 for(const x of [-.56,.56]){const rib=new THREE.ConeGeometry(.15,.43,4);rib.rotateZ(Math.PI);rib.translate(x,1.08,0);plates.push(rib);}
 const body=new THREE.Mesh(mergeGeometries(plates),stone);body.name='leggio-gotico-pietra';group.add(body);plates.forEach(g=>g.dispose());
 const book=new THREE.Group();book.name='libro-rituale-aperto';book.position.y=1.38;book.rotation.x=.40;group.add(book);
 for(const sign of [-1,1]){
  const cover=new THREE.BoxGeometry(.85,.035,1.12);cover.rotateZ(sign*.07);cover.translate(sign*.42,.025,0);covers.push(cover);
  const pages=new THREE.BoxGeometry(.82,.065,1.075);pages.rotateZ(sign*.07);pages.translate(sign*.415,.074,0);leaves.push(pages);
 }
 const binding=new THREE.CylinderGeometry(.045,.045,1.13,10);binding.rotateX(Math.PI/2);binding.translate(0,.035,0);covers.push(binding);
 for(const [list,material,name]of [[covers,leather,'copertina-e-rilegatura'],[leaves,paper,'taglio-pagine-in-spessore']]){const mesh=new THREE.Mesh(mergeGeometries(list),material);mesh.name=name;book.add(mesh);list.forEach(g=>g.dispose());}
 const artwork=artifactTexture('ritual-book'),pageMat=new THREE.MeshStandardMaterial({map:artwork.texture,color:0xc9bd9c,roughness:1,alphaTest:.5,emissive:0x51402a,emissiveMap:artwork.texture,emissiveIntensity:.75});
 const geo=new THREE.PlaneGeometry(1.7,1.13,14,8),p=geo.attributes.position,uv=geo.attributes.uv;
 for(let i=0;i<p.count;i++){const x=p.getX(i),z=-p.getY(i);p.setXYZ(i,x,.09+.05*Math.pow(Math.abs(x)/.85,.85)+.002*Math.sin(z*12),z);}
 geo.computeVertexNormals();geo.computeBoundingSphere();const spread=new THREE.Mesh(geo,pageMat);spread.name='pagine-sole-nero-figura-senza-volto';book.add(spread);
 book.userData.artifact={illustrations:'supplied',interactive:false,width:1.7,pageStack:.065,cover:.035,binding:true};
 addContactShadow(group,{x:0,z:0,w:.75,d:.8,strength:.3});
 return{group,book,materials:[stone,paper,leather,pageMat],ready:artwork.ready,blocks:(x,z,padding=.34)=>Math.abs(x-LECTERN.x)<LECTERN.width/2+padding&&Math.abs(z-LECTERN.z)<LECTERN.depth/2+padding};
}
