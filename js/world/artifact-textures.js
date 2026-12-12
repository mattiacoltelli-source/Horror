// Supplied artwork, decoded once and shared by room instances. Ordinary Three
// textures participate in the room manager's loading barrier and GPU retirement.
import * as THREE from 'three';
const cache=new Map();
export function artifactTexture(name,colour=true){
 const key=name+'|'+colour;if(cache.has(key))return cache.get(key);
 let resolve;const entry={ready:new Promise(r=>resolve=r),loaded:false};
 entry.texture=new THREE.TextureLoader().load('assets/tex/reliquary/'+name+'.webp',()=>{entry.loaded=true;resolve(true);},undefined,()=>resolve(false));
 entry.texture.name='reliquiario-'+name;entry.texture.colorSpace=colour?THREE.SRGBColorSpace:THREE.NoColorSpace;entry.texture.anisotropy=globalThis.__quality==='low'?1:2;
 cache.set(key,entry);return entry;
}
