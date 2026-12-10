import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/three/loaders/GLTFLoader.js';

const cache=new Map();
// Reused across the cellar and chapel. All decoding is awaited by the existing
// scene preparation, never triggered by approaching a wall during gameplay.
function resource(name,low){
  const key=name+(low?'-low':'-high');if(cache.has(key))return cache.get(key);
  const job=(async()=>{
    const tex=new THREE.TextureLoader(),url='assets/tex/chapel/'+name;
    const [model,map,aoMap,normalMap]=await Promise.all([
      new GLTFLoader().loadAsync('assets/models/chapel/'+name+'.glb'),
      tex.loadAsync(url+'.webp'),tex.loadAsync(url+'-ao.webp'),
      low?null:tex.loadAsync(url+'-normal.webp'),
    ]);
    map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=low?1:2;
    const geometry=model.scene.getObjectByName(low?'low':'high').geometry;
    const physical=!low&&globalThis.__quality!=='mid',Material=physical?THREE.MeshStandardMaterial:THREE.MeshLambertMaterial;
    const material=new Material({map,aoMap,aoMapIntensity:.7,normalMap,normalScale:new THREE.Vector2(.36,.36),...(physical?{roughness:.98,metalness:0}:{}),color:0xa4a3a0});
    return{geometry,material};
  })();cache.set(key,job);return job;
}

export function createSculptedRelief({parent,name='sealed-hands',x,y,z,height=2,rotation=0,low=!!globalThis.__lowQ,frameMaterial}){
  const group=new THREE.Group();group.name='bassorilievo-'+name;group.position.set(x,y,z);group.rotation.y=rotation;parent.add(group);
  const aspect=name==='sealed-hands'?2/3:.4947916667,width=height*aspect;
  if(frameMaterial){
    const w=width/2+.065,h=height/2+.065,shape=new THREE.Shape();shape.moveTo(-w,-h);shape.lineTo(w,-h);shape.lineTo(w,h);shape.lineTo(-w,h);shape.closePath();
    const hole=new THREE.Path();hole.moveTo(-width/2+.025,-height/2+.025);hole.lineTo(-width/2+.025,height/2-.025);hole.lineTo(width/2-.025,height/2-.025);hole.lineTo(width/2-.025,-height/2+.025);hole.closePath();shape.holes.push(hole);
    const trim=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.085,bevelEnabled:true,bevelSize:.025,bevelThickness:.018,bevelSegments:1,curveSegments:1}),frameMaterial);trim.name='pietra-incasso-rilievo';trim.position.z=.006;group.add(trim);
  }
  const status={loaded:false,error:false};
  const ready=resource(name,low).then(({geometry,material})=>{const mesh=new THREE.Mesh(geometry,material);mesh.scale.set(height,height,Math.min(height,2.4));mesh.name='pietra-scolpita-'+name;group.add(mesh);status.loaded=true;}).catch(error=>{status.error=true;group.visible=false;console.warn('Bassorilievo non disponibile',name,error);});
  return{group,ready,status};
}
