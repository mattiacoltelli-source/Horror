// IL MARE DELLE ANIME: il paesaggio oltre la porta laterale del primo tunnel. Stessa camera e stesso controller del corridoio, nessuna luce o passata in piu'.
// Qui si compone: terreno e corsia (come prima), colata dell'entita' (cosmic-lava.js, intatta), suolo e fiumi (souls-ground.js), cielo (souls-sky.js),
// monumenti e orizzonte (souls-monuments.js), anime, cenere e foschia (souls-spirits.js).
import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/utils/BufferGeometryUtils.js';
import { createCosmicLava } from './cosmic-lava.js';
import { createCosmicBoulders } from './cosmic-boulders.js';
import { createCosmicDeadwood } from './cosmic-details.js';
import { createCosmicCampfire } from './cosmic-campfire.js';
import { createCosmicStars } from './cosmic-stars.js';
import { createLavaMap, soulsUniforms, createSoulsGroundMaterial, refineTerrain } from './souls-ground.js';
import { createSoulsSky, HOLE, HOLE_R } from './souls-sky.js';
import { loadSoulsModels, createSoulsMonuments } from './souls-monuments.js';
import { createSoulsSpirits } from './souls-spirits.js';

export const COSMIC_ASSETS = ['assets/models/anime/suolo.webp', 'assets/tex/cosmic_lava.webp', 'assets/models/anime/cielo.webp'];
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
const smooth = (a,b,x) => { const u=clamp((x-a)/(b-a),0,1);return u*u*(3-2*u); };
const hash = (x,z) => {const a=Math.sin(x*127.1+z*311.7)*43758.5453;return a-Math.floor(a);};
const noise = (x,z) => {
  const i=Math.floor(x),j=Math.floor(z),u=smooth(0,1,x-i),v=smooth(0,1,z-j);
  return (hash(i,j)*(1-u)+hash(i+1,j)*u)*(1-v)+(hash(i,j+1)*(1-u)+hash(i+1,j+1)*u)*v;
};

export function createCosmicLandscape({x,z,xStart=x+.4,uvScale=[1.6,1.6]}) {
  const group=new THREE.Group();group.name='pianeta-alieno';
  const skyGroup=new THREE.Group();skyGroup.name='cosmo-cielo-infinito';group.add(skyGroup);
  const low=!!globalThis.__lowQ,reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
  const status={loaded:false,prepared:false,error:null};
  const U=soulsUniforms(x,z),rivers=createLavaMap(x,z);U.uLava.value=rivers.texture;
  const pending=[];
  function load(url,colour=THREE.SRGBColorSpace) {
    let resolve,reject;
    pending.push(new Promise((res,rej)=>{resolve=res;reject=rej;}));
    const t=new THREE.TextureLoader().load(url,resolve,undefined,()=>reject(new Error('Cosmic asset: '+url)));
    t.colorSpace=colour;
    t.anisotropy=low?1:4;return t;
  }
  const groundTexture=load(COSMIC_ASSETS[0],THREE.NoColorSpace);
  groundTexture.wrapS=groundTexture.wrapT=THREE.RepeatWrapping;
  const lavaTexture=load(COSMIC_ASSETS[1]);
  const skyTexture=load(COSMIC_ASSETS[2],THREE.NoColorSpace);
  const monumentTexture=load(`assets/models/anime/mare${low?'_low':''}.webp`,THREE.NoColorSpace);monumentTexture.flipY=false;
  // La torcia e la luce emisferica restano quelle di sempre (Lambert); lava, chiarore e foschia sono nel materiale.
  const terrainMaterial=createSoulsGroundMaterial({map:groundTexture,U}),rockMaterial=createSoulsGroundMaterial({map:groundTexture,U,rocks:true});   // sui massi la lava fa luce ma non scorre
  const groundTint=(wx,wz)=>{
    const forward=wx-x,cross=Math.abs(wz-z),distance=Math.hypot(forward,cross);
    const outside=Math.max(smooth(2.2,8.0,forward),smooth(.8,4.5,cross));
    const patches=.7*noise(wx*.23+11,wz*.19+17)+.3*noise(wx*.09-5,wz*.11+2);
    return (.90-.28*outside)*(.85+.15*patches)*(1-.30*smooth(22,55,distance));
  };
  // The playable strip is exactly flat, matching the existing XZ controller.
  // It now reaches the existing boulders, including a full footprint and mesh
  // interpolation margin. Relief/mountains stay outside; no per-frame height work.
  const height=(wx,wz)=>{
    const forward=wx-x,cross=Math.abs(wz-z),off=Math.hypot(Math.max(0,cross-1.1),Math.max(0,forward-15));
    const amount=smooth(0,4,off),dist=Math.hypot(forward,cross);
    const broad=noise(wx*.10,wz*.10)*.66+noise(wx*.23+7,wz*.23)*.34;
    const ridge=1-Math.abs(2*noise(wx*.17+23,wz*.17-7)-1);
    const banks=smooth(.84,1.7,cross)*((noise(wx*.9+4,wz*.8)-.5)*.14+(noise(wx*1.7,wz*1.4+8)-.5)*.05);
    return -.02+banks+amount*((broad-.45)*.65+ridge*.6+smooth(15,40,dist)*(1.3+4.3*ridge)*(.5+.5*broad));
  };
  const positions=[],indices=[],NX=48,NZ=40;
  for(let i=0;i<=NX;i++)for(let j=0;j<=NZ;j++) {
    // More samples around the first few metres, fewer on the distant silhouettes.
    const wx=xStart+Math.pow(i/NX,1.55)*(x+54-xStart);
    const q=j/NZ*2-1,row=Math.abs(j-NZ/2);
    // Explicit rows at the player-footprint boundary prevent neighbouring
    // relief triangles from interpolating into the safe walking strip.
    const cross=row<=2?row*.42:Math.pow(Math.abs(q),1.7)*34,wz=z+Math.sign(q)*cross;
    positions.push(wx,height(wx,wz),wz);
  }
  for(let i=0;i<NX;i++)for(let j=0;j<NZ;j++) {
    const a=i*(NZ+1)+j,b=a+NZ+1;indices.push(a,a+1,b,a+1,b+1,b);
  }
  // stessa superficie, piu' fitta; il rilievo nuovo non tocca la corsia ne' la colata dell'entita'
  const [P,I]=refineTerrain(positions,indices,{x,z,lava:rivers,noise,levels:low?0:1}),uvs=[],tints=[];
  for(let i=0;i<P.length;i+=3){const shade=groundTint(P[i],P[i+2]);uvs.push(P[i]/uvScale[0],P[i+2]/uvScale[1]);tints.push(.48*shade,.49*shade,.52*shade);}
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(tints,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geo.setIndex(I);geo.computeVertexNormals();geo.computeBoundingSphere();
  const terrain=new THREE.Mesh(geo,terrainMaterial);terrain.name='cosmo-terreno';group.add(terrain);
  const lava=createCosmicLava({terrainGeometry:geo,map:lavaTexture,x,z});group.add(lava.mesh,lava.fire.flames);

  let seed=613;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pieces=[];
  for(let i=0;i<18;i++) {
    const wx=x+(i<6?2.9+random()*3.6:5+random()*15),side=i%2?1:-1,scale=.18+random()*.55;
    const wz=z+side*(.94+scale*1.5+random()*(i<6?1.3:4.5));
    if(rivers.distance(wx,wz)<2.8)continue;   // niente ciottoli a mollo nella lava
    const g=new THREE.IcosahedronGeometry(1,1),p=g.attributes.position;
    const c=[],u=[];
    for(let k=0;k<p.count;k++) {
      const px=p.getX(k),py=p.getY(k),pz=p.getZ(k),r=.80+.24*noise(px*2+i,pz*2+py);
      const dx=px*r*scale*1.4,dy=py*r*scale*.55,dz=pz*r*scale;
      p.setXYZ(k,dx,dy,dz);u.push((wx+dx+dy*1.7)/uvScale[0],(wz+dz+dy*1.1)/uvScale[1]);   // anche in altezza, senno' i fianchi si stirano
      const shade=groundTint(wx+dx,wz+dz);
      c.push(.40*shade,.41*shade,.44*shade);
    }
    g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(u,2));
    g.computeVertexNormals();g.rotateY(hash(wx+17,wz-11)*Math.PI*2);g.translate(wx,height(wx,wz)+scale*.08,wz);pieces.push(g);
  }
  // i massi che chiudono la corsia restano, piu' piccoli: li rivestono le rocce nuove (souls-monuments.js)
  createCosmicBoulders({terrainGeometry:geo,x,z,groundTint,uvScale}).forEach((g,i)=>{if(i!==4){g.computeBoundingBox();const c=g.boundingBox.getCenter(new THREE.Vector3());c.y=g.boundingBox.min.y;g.translate(-c.x,-c.y,-c.z);g.scale(.5,.42,.5);g.translate(c.x,c.y,c.z);}pieces.push(g);});
  pieces.push(createCosmicDeadwood({terrainGeometry:geo,x,z}));
  const campfire=createCosmicCampfire({terrainGeometry:geo,x,z,uvScale});pieces.push(campfire.wood);group.add(campfire.flames);
  const rockGeometry=mergeGeometries(pieces);for(const g of pieces)g.dispose();rockGeometry.computeBoundingSphere();
  const rocks=new THREE.Mesh(rockGeometry,rockMaterial);rocks.name='cosmo-massi';group.add(rocks);

  // quota vera del terreno disegnato, per appoggiarci pietre e anime
  const support=new THREE.Mesh(geo),ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0);support.updateMatrixWorld(true);
  const surfaceY=(wx,wz)=>{ray.set(new THREE.Vector3(wx,100,wz),down);return ray.intersectObject(support)[0]?.point.y??0;};

  // cielo: le stelle fini di sempre (spente dentro il disco) sopra la nebulosa col buco nero
  const stars=createCosmicStars({lowQuality:low}),starMaterial=stars.material;skyGroup.add(stars);
  {const p=stars.geometry.attributes.position,q=stars.geometry.attributes.color,v=new THREE.Vector3();for(let i=0;i<p.count;i++)if(v.fromBufferAttribute(p,i).normalize().angleTo(HOLE)<HOLE_R*1.12)q.setXYZ(i,0,0,0);}
  const dome=createSoulsSky({map:skyTexture,U,low});skyGroup.add(dome);
  let monuments=null,spirits=null;
  pending.push(loadSoulsModels('assets/models/anime/').then(models=>{
    const shared={models,map:monumentTexture,U,x,z,height:surfaceY,low};
    monuments=createSoulsMonuments({...shared,ground:groundTexture});spirits=createSoulsSpirits({...shared,reduced});
    group.add(monuments.world,monuments.near,spirits.group);
  }));
  const origin=new THREE.Vector3(x,1.62,z);skyGroup.position.copy(origin);
  let prepared=null;
  const ready=Promise.all(pending).then(()=>{status.loaded=true;return true;}).catch(error=>{
    status.error=error;dome.visible=false;stars.visible=true;console.warn(error);return false;
  });
  return {
    group,groundTexture,groundMaterial:rockMaterial,ready,status,height,lava,
    followCamera(camera) {if(group.visible){skyGroup.position.copy(camera.position);const t=(globalThis.performance?.now?.()??0)/1000;U.uTime.value=t%7200;campfire.update(t);lava.update(t);monuments?.follow(camera.position);spirits?.setPixels((globalThis.innerHeight||800)*1.2/(2*Math.tan((camera.fov??68)*Math.PI/360)));}},
    setSkyBrightness(v) {U.uSky.value=v;dome.material.uniforms.uBrightness.value=v;starMaterial.color.setScalar(v*.55);},
    setSurfaceBrightness(v) {U.uSurf.value=v;lava.setBrightness(v);campfire.setBrightness(v);},
    prepare(renderer,scene,camera) {
      return prepared??=(async()=>{
        await ready;
        for(const t of [groundTexture,lavaTexture,skyTexture,monumentTexture,rivers.texture])if(t.image)renderer.initTexture(t);
        group.updateMatrixWorld(true);
        if(renderer.compileAsync)await renderer.compileAsync(group,camera,scene);else renderer.compile(group,camera,scene);
        status.prepared=true;
      })();
    },
  };
}
