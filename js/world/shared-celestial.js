// Il cielo che la Cappella Impossibile riprende dal vecchio pianeta: stelle fini, nebulose e orientamento della volta.
// Il pianeta ora ha un cielo suo (souls-sky.js); qui resta la fonte per chi lo riusa, creata solo quando serve.
import * as THREE from 'three';
import { createCosmicStars } from './cosmic-stars.js';
import { createCosmicSkyPlates } from './cosmic-sky-plates.js';
import { COSMIC_SKY_IMAGE } from './cosmic-sky-image.js';

let shared=null;
export function sharedCelestial() {
  if(shared)return shared;
  const lowQuality=!!globalThis.__lowQ,group=new THREE.Group(),dome=new THREE.Object3D();let done;
  const ready=new Promise(resolve=>{done=resolve;});
  const map=new THREE.TextureLoader().load(COSMIC_SKY_IMAGE,()=>done(true),undefined,()=>{plates.visible=false;done(false);});
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=lowQuality?1:2;
  const plates=createCosmicSkyPlates(map,{lowQuality});
  dome.name='cosmo-cielo-portale';dome.quaternion.setFromUnitVectors(new THREE.Vector3(.69,.08,-.72).normalize(),new THREE.Vector3(Math.cos(.4),Math.sin(.4),0));
  group.add(createCosmicStars({lowQuality}),plates,dome);
  return shared={group,ready};
}
