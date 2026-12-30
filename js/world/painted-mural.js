// Authored paintings remain intact. One small shared plaster atlas breaks up
// their silhouettes, reveals the real wall through losses and ages the paint.
import * as THREE from 'three';
import { writingDecals } from './blood.js';

let edgeMask;
function plasterAtlas() {
  if (edgeMask) return edgeMask;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), data = g.createImageData(256, 256);
  const smooth = (a,b,x) => {const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
  for(let tile=0;tile<4;tile++){
    let seed=341+tile*911;const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const phase=random()*6.28,losses=[];
    for(let i=0;i<7;i++){
      const side=i%4,along=12+random()*104,depth=2+random()*9;
      losses.push([side===0?depth:side===1?127-depth:along,side===2?depth:side===3?127-depth:along,7+random()*16,.7+random()*.7]);
    }
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const edge=Math.min(x-3-Math.sin(y*.13+phase)*2,127-x-4-Math.sin(y*.073-phase)*3,y-3-Math.sin(x*.09+phase)*3,127-y-5-Math.sin(x*.12-phase)*3);
      let alpha=smooth(0,5,edge);
      for(const[cx,cy,r,stretch]of losses){
        const chipped=r*(1+.10*Math.sin(x*.71+y*.37)+.12*Math.sin(y*.43-x*.29));
        alpha*=smooth(-1.5,2.5,Math.hypot(x-cx,(y-cy)*stretch)-chipped);
      }
      // Fine splits run through the lateral plaster, leaving the central
      // figures legible. Open areas multiply the image's existing alpha.
      const crackX=19+tile*3+Math.sin(y*.038+phase)*5+Math.sin(y*.17)*1.2;
      const crack=Math.min(Math.abs(x-crackX),Math.abs(x-(108-tile*2+Math.sin(y*.06-phase)*3)));
      alpha*=.24+.76*smooth(.25,1.05,crack);
      const mottle=.5+.3*Math.sin(x*.057+Math.sin(y*.043)+phase)+.2*Math.sin(y*.13-x*.041);
      const i=(((tile>>1)*128+y)*256+(tile%2)*128+x)*4;
      data.data[i]=Math.round(255*(.84+.16*mottle));
      data.data[i+1]=Math.round(alpha*255);
      data.data[i+2]=Math.round(mottle*255);data.data[i+3]=255;
    }
  }
  g.putImageData(data, 0, 0);
  edgeMask = new THREE.CanvasTexture(c);edgeMask.name='intonaco-affreschi-condiviso';edgeMask.channel=1;
  return edgeMask;
}
export function weatherMuralEdges(mesh) {
  if(mesh.userData.fresco)return mesh;
  const mat=mesh.material,old=mesh.geometry,w=old.parameters.width,h=old.parameters.height;
  const tile=Math.abs(Math.round(mesh.position.x*17+mesh.position.y*31+mesh.position.z*13))%4;
  // Static, shallow plaster waviness. Less than a centimetre deep, within
  // the existing wall offset; no floating frame or animated displacement.
  const geo=new THREE.PlaneGeometry(w,h,Math.min(16,Math.max(2,Math.ceil(w/.6))),Math.min(16,Math.max(2,Math.ceil(h/.6))));
  const uv=geo.attributes.uv,alphaUv=new Float32Array(uv.count*2),p=geo.attributes.position;
  for(let i=0;i<uv.count;i++){
    const u=uv.getX(i),v=uv.getY(i);
    alphaUv[i*2]=(tile%2)*.5+(1.5+u*125)/256;
    alphaUv[i*2+1]=Math.floor(tile/2)*.5+(1.5+v*125)/256;
    p.setZ(i,.003*Math.sin(u*11+tile)*Math.sin(v*9-tile));
  }
  geo.setAttribute('uv1',new THREE.BufferAttribute(alphaUv,2));geo.computeVertexNormals();geo.computeBoundingSphere();mesh.geometry=geo;old.dispose();
  mat.alphaMap=plasterAtlas();mat.roughness=.98;
  const previous=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  mat.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer);
    // Reuse the alpha-map lookup for pigment wear: no new fragment samples,
    // procedural noise, uniforms or per-frame CPU work.
    shader.fragmentShader=shader.fragmentShader.replace('#include <alphamap_fragment>',`vec4 frescoSurface=texture2D(alphaMap,vAlphaMapUv);
      diffuseColor.a*=frescoSurface.g;
      float pigmentGrey=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(pigmentGrey)*vec3(1.,.96,.89),.12+.10*frescoSurface.b)*frescoSurface.r;`)
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance*=frescoSurface.r;');
  };
  mat.customProgramCacheKey=()=>key+'|fresco-plaster-2';mat.needsUpdate=true;
  mesh.userData.fresco={tile,staticPlaster:true,depth:.006};
  return mesh;
}

export function addInfernalMural(group) {
  const mesh = writingDecals(group, [{
    img: 'assets/tex/pic_mural_infernal_smoke.webp', aspect: 1280 / 692,
    p: [1.38, 1.13, -28.5], wall: '-x', w: 3.48, rot: 0, a: .91, plain: true,
  }])[0];
  weatherMuralEdges(mesh);
  mesh.name = 'murale-infernale-del-tunnel'; return mesh;
}

// di fronte ai due archi: il fuoco davanti a quello del pianeta, il villaggio allagato davanti a quello del quartiere (la luce dei veli cade sulla meta' giusta)
export const WORLDS_MURAL = { z: -4.95, w: 3.9 };
export function addWorldsMural(group) {
  const mesh = writingDecals(group, [{
    img: 'assets/tex/pic_mural_worlds.webp', aspect: 1453 / 598,
    p: [-1.38, 1.03, WORLDS_MURAL.z], wall: '+x', w: WORLDS_MURAL.w, rot: 0, a: .95, plain: true,
  }])[0];
  mesh.material.roughness = .98;   // le scrostature sono gia' nell'immagine: quelle comuni mangerebbero il cappuccio
  mesh.name = 'murale-dei-due-mondi'; return mesh;
}

// ultima campata a destra, prima della grata in fondo
export function addPacmanMural(group) {
  const mesh = writingDecals(group, [{
    img: 'assets/tex/pic_mural_pacman.webp', aspect: 1280 / 720,
    p: [1.38, 1.14, -47.1], wall: '-x', w: 3.9, rot: 0, a: .96, plain: true,
  }])[0];
  weatherMuralEdges(mesh);
  mesh.name = 'murale-pacman-del-tunnel'; return mesh;
}
