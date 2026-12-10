import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/three/loaders/GLTFLoader.js';

const cache=new Map();
const joins=new Map();
function joinedMaterial(base,stone){
  const key=base.uuid+stone.uuid;if(joins.has(key))return joins.get(key);
  const material=base.clone();material.userData.integratedStone=true;
  material.onBeforeCompile=shader=>{
    shader.uniforms.uReliefStone={value:stone.map};
    shader.vertexShader='varying vec2 vReliefStoneUv;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vec3 rw=(modelMatrix*vec4(transformed,1.)).xyz;float side=step(.7,abs((mat3(modelMatrix)*normal).x));
      vReliefStoneUv=vec2(mix(rw.x,rw.z,side),rw.y)/6.;`);
    shader.fragmentShader='uniform sampler2D uReliefStone;varying vec2 vReliefStoneUv;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec2 ruv=vMapUv;float edge=min(min(ruv.x,1.-ruv.x),min(ruv.y,1.-ruv.y));
      float wear=.045+.016*sin(ruv.x*73.+ruv.y*51.)+.009*cos(ruv.y*113.-ruv.x*29.);
      float join=smoothstep(.002,wear,edge);
      vec3 masonry=texture2D(uReliefStone,vReliefStoneUv).rgb*vec3(.216,.220,.222);
      diffuseColor.rgb=mix(masonry,diffuseColor.rgb,join);`);
  };
  material.customProgramCacheKey=()=> 'chapel-relief-integrated-1';joins.set(key,material);return material;
}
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

export function createSculptedRelief({parent,name='sealed-hands',x,y,z,height=2,rotation=0,low=!!globalThis.__lowQ,frameMaterial,integrated=false}){
  const group=new THREE.Group();group.name='bassorilievo-'+name;group.position.set(x,y,z);group.rotation.y=rotation;parent.add(group);
  const aspect=name==='sealed-hands'?2/3:.4947916667,width=height*aspect;
  if(frameMaterial){
    const w=width/2+.065,h=height/2+.065,shape=new THREE.Shape();shape.moveTo(-w,-h);shape.lineTo(w,-h);shape.lineTo(w,h);shape.lineTo(-w,h);shape.closePath();
    const hole=new THREE.Path();hole.moveTo(-width/2+.025,-height/2+.025);hole.lineTo(-width/2+.025,height/2-.025);hole.lineTo(width/2-.025,height/2-.025);hole.lineTo(width/2-.025,-height/2+.025);hole.closePath();shape.holes.push(hole);
    const geometry=new THREE.ExtrudeGeometry(shape,{depth:integrated?.045:.085,bevelEnabled:true,bevelSize:integrated?.012:.025,bevelThickness:.018,bevelSegments:1,curveSegments:1});
    if(integrated){const p=geometry.attributes.position,uv=geometry.attributes.uv,colors=[];
      for(let i=0;i<p.count;i++){const xx=p.getX(i),yy=p.getY(i),zz=p.getZ(i),chip=Math.sin(xx*37+yy*43)*.009;p.setXYZ(i,xx+chip,yy+chip*.7,zz);uv.setXY(i,((rotation?z-Math.sin(rotation)*xx:x+xx)/6),(y+yy)/6);colors.push(.46,.45,.43);}geometry.computeVertexNormals();geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));}
    const trim=new THREE.Mesh(geometry,frameMaterial);trim.name='pietra-incasso-rilievo';trim.position.z=.006;group.add(trim);
  }
  const status={loaded:false,error:false};
  const ready=resource(name,low).then(({geometry,material})=>{const mesh=new THREE.Mesh(geometry,integrated&&frameMaterial?joinedMaterial(material,frameMaterial):material);mesh.scale.set(height,height,Math.min(height,2.4));mesh.name='pietra-scolpita-'+name;group.add(mesh);status.loaded=true;}).catch(error=>{status.error=true;group.visible=false;console.warn('Bassorilievo non disponibile',name,error);});
  return{group,ready,status};
}
