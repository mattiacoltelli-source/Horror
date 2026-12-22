import * as THREE from 'three';

// Procedural ageing for the Impossible Chapel stone surfaces.
//
// Problem it solves: the floor and wall albedos are single tiling textures
// (2.5 m / 6 m period), so one cracked stone or one block pattern is visible
// again and again. Instead of more textures, the original albedo stays the base
// and a cheap world-space layer is added in the fragment shader:
//   floor: per-slab random rotation/mirror/offset of the albedo (hard edges fall
//          on the 12 mm joints), slab tint, macro mottling, tide marks,
//          grime on joints, sparse hairline cracks, worn aisle.
//   walls: block-ID map (one 6 KB lossless texture derived from the ashlar
//          albedo) gives every ashlar its own tone, edge occlusion and
//          occasional crack; vertical streaks, stains, large mottling.
// Everything is ALU + one shared 256x256 noise texture; no per-frame work and
// no extra materials (the existing chapel materials are patched, and the
// fracture batch clones inherit the patch). Texture coordinates come from the
// untransformed vertex position, so slabs/columns carry their wear with them
// during the ascent.
const HASH = 'float chH(vec2 c){return fract(sin(dot(c,vec2(127.1,311.7)))*43758.5453);}';

export function createChapelNoise(size = 256, seed = 4242) {
  const data = new Uint8Array(size * size * 4);
  // un valore per nodo del reticolo, in tabelle per (periodo, seme): stessi numeri di prima, senza chiavi di testo (era mezzo secondo di blocco su telefono)
  const lattice = new Map();
  const table = (p, s) => {
    const key = p * 65536 + s; let t = lattice.get(key);
    if (!t) { lattice.set(key, t = new Float64Array(p * p)); for (let j = 0; j < p; j++) for (let i = 0; i < p; i++) { let h = Math.imul(i + 1013, 374761393) ^ Math.imul(j + 7919, 668265263) ^ Math.imul(s + seed, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); t[j * p + i] = ((h ^ (h >>> 16)) >>> 0) / 4294967296; } }
    return t;
  };
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const vnoise = (x, y, p, s) => {
    const i = Math.floor(x), j = Math.floor(y), fx = fade(x - i), fy = fade(y - j);
    const T = table(p, s), i0 = i % p, i1 = (i + 1) % p, j0 = (j % p) * p, j1 = ((j + 1) % p) * p, a = T[j0 + i0], b = T[j0 + i1], c = T[j1 + i0], d = T[j1 + i1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  const fbm = (u, v, period, octaves, s) => {
    let sum = 0, amp = .5, norm = 0, p = period;
    for (let o = 0; o < octaves; o++) { sum += amp * vnoise(u * p, v * p, p, s + o * 31); norm += amp; amp *= .5; p *= 2; }
    return sum / norm;
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, i = (y * size + x) * 4;
    const r = fbm(u, v, 4, 4, 1);
    const ridgeBase = fbm(u, v, 6, 3, 2), ridge = 1 - Math.abs(2 * ridgeBase - 1);
    const b = fbm(u, v, 3, 3, 3);
    const a = fbm(u, v, 40, 2, 4);
    const contrast = (n, k) => Math.max(0, Math.min(1, .5 + (n - .5) * k));
    data[i] = contrast(r, 1.9) * 255; data[i + 1] = Math.pow(ridge, 2.2) * 255; data[i + 2] = contrast(b, 1.8) * 255; data[i + 3] = contrast(a, 1.6) * 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.colorSpace = THREE.NoColorSpace; tex.needsUpdate = true; tex.name = 'cappella-rumore-usura';
  return tex;
}

const COMMON_VERT = 'varying vec3 vChP;\n';
const COMMON_FRAG = `uniform sampler2D uChNoise;uniform sampler2D uChBlocks;uniform vec4 uChSlab;uniform float uChMode;varying vec3 vChP;\n${HASH}\n`;

// Floor: replaces map_fragment (slab-randomised albedo) and ages after color_fragment.
const FLOOR_MAP = `
float chK=uChMode>1.5?1.:1.-smoothstep(-.6,.6,vChP.x);
vec2 chSlabF=vec2(vChP.x-uChSlab.x,uChSlab.y-vChP.z)/uChSlab.zw;
vec2 chCell=floor(chSlabF),chLoc=fract(chSlabF);
float chR1=chH(chCell),chR2=chH(chCell+17.3),chR3=chH(chCell+41.7);
vec2 chUV=vec2(vChP.x,-vChP.z)/3.2;
float chRot=floor(chR1*4.);
mat2 chM=chRot<.5?mat2(1.,0.,0.,1.):chRot<1.5?mat2(0.,1.,-1.,0.):chRot<2.5?mat2(-1.,0.,0.,-1.):mat2(0.,-1.,1.,0.);
if(chR2>.5)chM[0]*=-1.;
vec2 chUV2=chM*chUV+vec2(chR2,chR3)*7.31;
vec4 sampledDiffuseColor=texture2D(map,vMapUv);
float chWorn=smoothstep(.5,.72,texture2D(uChNoise,vChP.xz*.034+.19).r);
if(chK>.001){vec2 gx=chM*dFdx(chUV),gy=chM*dFdy(chUV);vec4 bombed=textureGrad(map,chUV2,gx,gy);
 if(chWorn>.01)bombed=mix(bombed,textureGrad(map,chUV2,gx*3.,gy*3.)*1.18,chWorn*.55);
 sampledDiffuseColor=mix(sampledDiffuseColor,bombed,chK);}
diffuseColor*=sampledDiffuseColor;
float chBump=0.;
`;
const FLOOR_AGE = `
if(chK>.001){
 vec2 nP=vChP.xz;float chFade=1.-smoothstep(18.,55.,length(vViewPosition));
 float m1=texture2D(uChNoise,nP*.021).r,m2=texture2D(uChNoise,nP*.083+.37).r;
 vec3 aged=diffuseColor.rgb*(1.+((m1-.5)*1.1+(m2-.5)*.6)*.55);
 aged*=mix(vec3(.88,.95,1.08),vec3(1.12,1.,.82),chR2)*mix(.64,1.3,chR3);
 vec2 chE=min(chLoc,1.-chLoc)*uChSlab.zw;float chD=min(chE.x,chE.y);
 float grain=texture2D(uChNoise,nP*.9).a;
 float edge=1.-smoothstep(0.,.55,chD+(grain-.5)*.4);
 aged*=1.-.5*edge;
 float st=texture2D(uChNoise,nP*.052+vec2(.21,.67)).b;
 float blot=smoothstep(.58,.76,st),tide=smoothstep(.54,.575,st)-smoothstep(.575,.61,st);
 float ochre=smoothstep(.6,.8,texture2D(uChNoise,nP*.037+vec2(.8,.15)).r);
 aged*=mix(vec3(1.),vec3(.52,.5,.46),blot)*mix(vec3(1.),vec3(1.28,.98,.7),ochre*.7)*(1.-.28*tide);
 aged.g*=1.+.06*blot;
 vec2 cp=mat2(.8,.6,-.6,.8)*nP;
 float cr=texture2D(uChNoise,cp*.19).g;
 float gate=step(.35,chR1)*smoothstep(.3,.7,m2);
 float crack=smoothstep(.93,.99,cr)*gate*chFade;
 aged*=1.-.8*crack;
 float aisle=1.-smoothstep(1.2,4.2,abs(vChP.x));
 aged*=1.+.1*aisle*(grain-.3);
 chBump=-(crack*1.2+edge*.45)*chFade;
 diffuseColor.rgb=mix(diffuseColor.rgb,aged,chK);chBump*=chK;
}
`;

// Walls / columns: age after color_fragment using the block-ID map.
const WALL_MAP = `
float chK=uChMode>1.5?1.:1.-smoothstep(-.6,.6,vChP.x);
float chBump=0.;
`;
const WALL_AGE = `
if(chK>.001){
 float cu=vChP.x+vChP.z,cy=vChP.y;vec2 cw=vec2(cu,cy);
 float chFade=1.-smoothstep(18.,55.,length(vViewPosition));
 vec4 bk=texture2D(uChBlocks,vMapUv);
 vec2 bc=floor(vMapUv);
 float bv=.7*bk.r+.3*chH(vec2(bk.r*97.,0.)+bc*1.7),bv2=fract(bk.r*5.3+chH(bc+9.)*.3);
 vec3 aged=diffuseColor.rgb*mix(.74,1.2,bv)*mix(vec3(.94,.98,1.04),vec3(1.08,1.,.86),bv2);
 aged*=.7+.3*smoothstep(0.,.6,bk.g);
 aged*=1.-.3*bk.b;
 float m1=texture2D(uChNoise,cw*.018).r,m2=texture2D(uChNoise,cw*.071+.43).r;
 aged*=1.+((m1-.5)*1.4+(m2-.5)*.6)*.7;
 float sk=texture2D(uChNoise,vec2(cu*.47,cy*.03+.3)).b;
 float streak=smoothstep(.5,.84,sk)*(1.-.6*smoothstep(10.,40.,cy));
 float salt=smoothstep(.62,.9,texture2D(uChNoise,vec2(cu*.31+.5,cy*.021)).r)*(1.-smoothstep(1.,7.,cy));
 aged*=1.-.5*streak;aged*=mix(vec3(1.),vec3(.9,.97,1.04),streak);aged*=1.+.35*salt;
 float bs=texture2D(uChNoise,cw*.043+.5).b;
 float blot=smoothstep(.52,.76,bs),tide=smoothstep(.49,.52,bs)-smoothstep(.52,.57,bs);
 aged*=mix(vec3(1.),vec3(.5,.48,.43),blot)*(1.-.24*tide);
 chBump=-(bk.b*.9+(1.-smoothstep(0.,.45,bk.g))*.35)*chFade;
 diffuseColor.rgb=mix(diffuseColor.rgb,aged,chK);chBump*=chK;
}
`;

// Cheap screen-derivative bump: candle light gets mortar/edge/crack relief.
const BUMP = `
{vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);vec3 R1=cross(sy,normal),R2=cross(normal,sx);float det=dot(sx,R1);
 vec2 dh=vec2(dFdx(chBump),dFdy(chBump))*.9;
 vec3 g=sign(det)*(dh.x*R1+dh.y*R2);normal=normalize(abs(det)*normal-g*.0025/max(.35,length(sx)+length(sy)));}
`;

export function installChapelAging(material, kind, { noise, blocks, mode = 1 }) {
  const previous = material.onBeforeCompile, prior = material.customProgramCacheKey();
  const floor = kind === 'floor';
  material.onBeforeCompile = function (shader, renderer) {
    previous?.call(this, shader, renderer);
    shader.uniforms.uChNoise = { value: noise };
    shader.uniforms.uChBlocks = { value: blocks };
    shader.uniforms.uChSlab = { value: new THREE.Vector4(-22, -800, 5.5, 4.5) };
    shader.uniforms.uChMode = { value: mode };
    shader.vertexShader = COMMON_VERT + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vChP=position;');
    let f = COMMON_FRAG + shader.fragmentShader;
    if (floor) {
      f = f.replace('#include <map_fragment>', FLOOR_MAP).replace('#include <color_fragment>', '#include <color_fragment>\n' + FLOOR_AGE);
    } else {
      f = f.replace('#include <map_fragment>', '#include <map_fragment>\n' + WALL_MAP).replace('#include <color_fragment>', '#include <color_fragment>\n' + WALL_AGE);
    }
    f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + BUMP);
    shader.fragmentShader = f;
  };
  material.customProgramCacheKey = () => prior + '|chapel-aging-2-' + kind + '-' + mode;
  material.needsUpdate = true;
  return material;
}

// Default: whole chapel (2). ?materiali=0 turns it off, ?materiali=1 ages only the left half (x<0) for before/after comparison.
export function chapelAgingMode(search = typeof location !== 'undefined' ? location.search : null) {
  if (search === null) return 0;
  const m = /[?&]materiali=(\d)/.exec(search);
  return m ? +m[1] : 2;
}
