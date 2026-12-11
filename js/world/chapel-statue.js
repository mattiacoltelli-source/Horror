import * as THREE from 'three';
import { GLTFLoader } from '../../vendor/three/loaders/GLTFLoader.js';

// Full supplied figure on a curved relief with a closed rear mantle, built
// offline. No skeleton, animation mixer, transparency or runtime sculpting.
export function createChapelStatue({parent,low=false}){
  const group=new THREE.Group();group.name='custode-colossale';group.position.set(0,3.72,-861.5);parent.add(group);
  let front=null;
  const status={loaded:false,error:false,animated:false};
  const size=64,bytes=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4,h=Math.sin(x*12.23+y*38.71)*43758.54,n=h-Math.floor(h);
    bytes[i]=bytes[i+1]=bytes[i+2]=Math.round(165+n*50);bytes[i+3]=255;
  }
  const stone=new THREE.DataTexture(bytes,size,size);stone.wrapS=stone.wrapT=THREE.RepeatWrapping;stone.minFilter=stone.magFilter=THREE.LinearFilter;stone.repeat.set(3,3);stone.needsUpdate=true;
  const physical=!low&&globalThis.__quality!=='mid',Material=low?THREE.MeshBasicMaterial:physical?THREE.MeshStandardMaterial:THREE.MeshLambertMaterial;
  // Low uses the authored fill directly; mid keeps diffuse light without the
  // PBR specular path. High retains the close stone bump detail. The portrait
  // surface covers the entire figure, including hands and worn stone folds.
  const material=new Material(low?{map:stone,color:0x3c403b,vertexColors:true}:{map:stone,color:0x76776e,vertexColors:true,...(physical?{roughness:1}:{}),bumpMap:stone,bumpScale:.012,emissive:0x373a35,emissiveMap:stone,emissiveIntensity:.48});
  if(!low)material.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;');};
  material.customProgramCacheKey=()=> 'chapel-sculpture-baked-fill-1';
  const faceMaterial=material.clone();faceMaterial.color.setHex(low?0x8c918f:0xaaaeb0);if(!low){faceMaterial.emissive.setHex(0x777977);faceMaterial.emissiveIntensity=.5;faceMaterial.bumpScale=.008;faceMaterial.onBeforeCompile=material.onBeforeCompile;}
  const ready=Promise.all([new GLTFLoader().loadAsync('assets/models/chapel/custodian.glb'),new THREE.TextureLoader().loadAsync('assets/tex/chapel/custodian-face.webp')]).then(([gltf,map])=>{
    map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=low?1:2;faceMaterial.map=map;if(!low)faceMaterial.emissiveMap=map;
    const unused=gltf.scene.getObjectByName(low?'custode-volto':'custode-volto-low');unused.parent.remove(unused);unused.geometry.dispose();
    front=gltf.scene.getObjectByName(low?'custode-volto-low':'custode-volto');
    gltf.scene.traverse(o=>{if(o.isMesh){
      o.material=o===front?faceMaterial:material;o.castShadow=o.receiveShadow=false;
      const p=o.geometry.attributes.position,n=o.geometry.attributes.normal,colors=new Float32Array(p.count*3);
      for(let i=0;i<p.count;i++){
        const key=Math.max(0,n.getX(i)*-.58+n.getY(i)*.35+n.getZ(i)*.74),a=Math.atan2(p.getX(i),p.getZ(i));
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i),crease=o===front?1:.80+.20*Math.sin(a*9+y*.021),v=(.12+.88*key)*crease;
        // Local, static sky/candle accents. No extra light, shadow or tick.
        // A broad, cool grazing accent catches one cheek and the hood edge;
        // the lower, warm accent picks out the hands above the altar candles.
        // Normals keep the folds and opposite side dark rather than filling
        // the entire portrait. These values are baked into the existing VBO.
        const skyFacing=.3+.7*Math.max(0,n.getX(i)*-.68+n.getY(i)*.45+n.getZ(i)*.57);
        const votiveFacing=.4+.6*Math.max(0,n.getX(i)*.35-n.getY(i)*.65+n.getZ(i)*.67);
        const face=z>0?Math.exp(-(((x+1.1)/3.4)**2+((y-35.9)/3.6)**2))*skyFacing:0;
        const hands=z>0?Math.exp(-(((x+.3)/2.9)**2+((y-27.7)/2.5)**2))*votiveFacing:0;
        colors[i*3]=v*.94+face*.65+hands*.60;colors[i*3+1]=v+face*.83+hands*.32;colors[i*3+2]=v*.97+face*1.05+hands*.12;
      }
      o.geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
    }});
    group.add(gltf.scene);status.loaded=true;
  }).catch(error=>{status.error=true;group.visible=false;console.warn('Custode non disponibile',error);});
  // User direction: presence is entirely static. No gaze probe, timer or tick.
  return{group,ready,status,get front(){return front;}};
}
