// IL MARE DELLE ANIME, chi ci abita: figure senza volto appena visibili che vagano fra le pietre, cenere che attraversa l'aria, banchi di foschia bassa. Tre disegni, nessuna simulazione.
import * as THREE from 'three';
import { SOULS_GLSL } from './souls-ground.js';
import { HOLE } from './souls-sky.js';

const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
export function createSoulsSpirits({ models: M, map, U, x, z, height, low, reduced }) {
  const group = new THREE.Group(), r = rng(911); group.name = 'mare-anime';
  // ---- anime: mai sull'asse davanti all'entita', mai a portata di mano
  const souls = []; for (let i = 0; i < (low ? 16 : 34); i++) { const f = 12 + Math.pow(r(), .75) * 40, side = i % 2 ? 1 : -1, s = side * (3.6 + f * .05 + r() * (4 + f * .42)); souls.push([`anima${i % 6}`, f, s, 1.75 + r() * .35, r(), (r() - .5) * 2]); }
  let nv = 0, ni = 0; for (const s of souls) { nv += M.piece[s[0]].v[1]; ni += M.piece[s[0]].fronte[1]; }
  const L = new Float32Array(nv * 3), N = new Int8Array(nv * 4), T = new Uint16Array(nv * 2), C = new Float32Array(nv * 3), S = new Float32Array(nv * 2), I = new Uint16Array(ni); let a = 0, k = 0;
  for (const [name, f, s, h, seed, dir] of souls) { const p = M.piece[name], c = h * p.s / 32767, cx = x + f, cz = z + s, cy = height(cx, cz) + .02, flip = dir < 0 ? -1 : 1;
    for (let i = 0; i < p.v[1]; i++) { const j = p.v[0] + i; L.set([M.pos[j * 3] * c * flip, M.pos[j * 3 + 1] * c, M.pos[j * 3 + 2] * c], (a + i) * 3); N.set([M.nor[j * 4] * flip, M.nor[j * 4 + 1], M.nor[j * 4 + 2], 0], (a + i) * 4); T.set([M.uv[j * 2], M.uv[j * 2 + 1]], (a + i) * 2); C.set([cx, cy, cz], (a + i) * 3); S.set([seed, dir], (a + i) * 2); }
    for (let i = 0; i < p.fronte[1]; i++) I[k++] = M.idx[p.fronte[0] + i] + a; a += p.v[1]; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(L, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2, true)); g.setAttribute('aC', new THREE.BufferAttribute(C, 3)); g.setAttribute('aS', new THREE.BufferAttribute(S, 2)); g.setIndex(new THREE.BufferAttribute(I, 1));
  const spirits = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, uMap: { value: map } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 aC;attribute vec2 aS;varying vec2 vUv;varying float vA,vR,vY;uniform float uTime;void main(){vUv=uv;float t=uTime*${reduced ? '.0' : '1.'},ph=aS.x*6.283,y=position.y;vec3 c=aC;
      c.xz+=vec2(cos(ph*3.),sin(ph*3.)*.6)*(sin(t*.045+ph)*1.5)+vec2(aS.y*.2*sin(t*.11+ph*2.),0.);c.y+=.05+.05*sin(t*.5+ph);
      vec3 to=cameraPosition-c;float d=length(to.xz);vec2 b=to.xz/d;vec3 p=position;p.x+=sin(y*2.1+t*.7+ph)*.035*y;p.z+=sin(y*1.7-t*.5+ph)*.03;p.x*=1.+.12*smoothstep(.5,0.,y)*sin(t*.9+ph);
      vec3 w=c+vec3(b.y*p.x+b.x*p.z,p.y,-b.x*p.x+b.y*p.z);vec3 n=vec3(b.y*normal.x+b.x*normal.z,normal.y,-b.x*normal.x+b.y*normal.z);
      vR=1.-abs(dot(normalize(n),normalize(cameraPosition-w)));vY=y;float life=sin(t*.13+ph*5.);vA=smoothstep(-.55,.5,life)*smoothstep(6.,11.,d)*mix(1.,.40,smoothstep(16.,50.,d));   // vengono e vanno; se ti avvicini svaniscono
      gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: `varying vec2 vUv;varying float vA,vR,vY;uniform sampler2D uMap;${SOULS_GLSL}
      void main(){vec3 t=texture2D(uMap,vUv).rgb;float l=dot(t,vec3(.35,.4,.25));float feet=smoothstep(.0,.45,vY),wisp=.6+.4*sNoise(vec2(vUv.x*60.,vUv.y*40.-uTime*.35));
        vec3 c=vec3(.66,.74,.92)*(l*l*1.7+vR*vR*.10*step(.04,l))*wisp*feet*vA*uSky*.50;if(c.g<.002)discard;gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); spirits.name = 'mare-anime-figure'; spirits.frustumCulled = false; spirits.renderOrder = 3;
  // ---- cenere: una scatola d'aria che si ripete attorno a chi guarda; una scheggia su nove e' brace, qualcuna e' luce fredda
  const n = low ? 130 : 320, A = new Float32Array(n * 3), K = new Float32Array(n * 2); for (let i = 0; i < n; i++) { A.set([r(), r(), r()], i * 3); K.set([r(), i % 9 === 0 ? 1 : i % 13 === 0 ? 2 : 0], i * 2); }
  const ag = new THREE.BufferGeometry(); ag.setAttribute('position', new THREE.BufferAttribute(A, 3)); ag.setAttribute('aK', new THREE.BufferAttribute(K, 2)); const uPix = { value: 900 };
  const ash = new THREE.Points(ag, new THREE.ShaderMaterial({ uniforms: { ...U, uPix }, transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec2 aK;varying float vA,vK;uniform float uTime,uPix;uniform vec2 uDoor;void main(){vec3 B=vec3(26.,11.,22.),q=position*B;float t=uTime,up=aK.y>.5&&aK.y<1.5?.34:-.10;
      q+=vec3(-t*(.20+.18*aK.x)+sin(t*.4+aK.x*20.)*.5,t*up*(.6+aK.x),t*.10+cos(t*.33+aK.x*31.)*.6);vec3 o=cameraPosition-B*vec3(.5,.22,.5);vec3 p=o+mod(q-o,B);
      vec3 e=abs(p-cameraPosition)/(B*vec3(.5,1.,.5));float d=length(p-cameraPosition);vK=aK.y;vA=(1.-smoothstep(.75,1.,max(e.x,e.z)))*smoothstep(.7,2.2,d)*smoothstep(1.6,3.,p.x-uDoor.x)*(.35+.65*aK.x)*smoothstep(.10,.13,acos(clamp(dot(normalize(p-cameraPosition),vec3(${HOLE.toArray().map((v) => v.toFixed(4)).join(',')})),-1.,1.)));   // mai dentro il tunnel
      vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp((aK.y>.5?.030:.045)*(.5+aK.x)*uPix/-v.z,1.,9.);}`,
    fragmentShader: `varying float vA,vK;uniform float uTime,uSky,uSurf;void main(){float r=length(gl_PointCoord-.5)*2.,g=smoothstep(1.,.2,r)*vA;if(g<.01)discard;vec3 c=vK<.5?vec3(.050,.055,.070)*uSurf:vK<1.5?vec3(1.,.26,.03)*.75*uSurf:vec3(.55,.66,.95)*.45*uSurf;gl_FragColor=vec4(c*g,vK<.5?g*.55:0.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); ash.name = 'mare-cenere'; ash.frustumCulled = false; ash.renderOrder = 6;
  // ---- foschia bassa fra le pietre
  const mq = [], mc = [], ms = [], mi = [], banks = [[15, -9, 9, 2], [19, 10, 10, 2.4], [26, -13, 14, 3], [29, 12, 13, 2.8], [37, -7, 17, 3.2], [40, 9, 17, 3.4], [47, -2, 22, 3.6]].slice(low ? 3 : 0);
  banks.forEach(([f, s, w, h], i) => { const y = height(x + f, z + s); for (const [u, v] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { mq.push(u * w / 2, v * h, 0); mc.push(x + f, y - .3, z + s); ms.push(u, v, i * 1.7); } const b = i * 4; mi.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); });
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(mq, 3)); mg.setAttribute('aC', new THREE.Float32BufferAttribute(mc, 3)); mg.setAttribute('aS', new THREE.Float32BufferAttribute(ms, 3)); mg.setIndex(mi);
  const mist = new THREE.Mesh(mg, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 aC,aS;varying vec3 vS,vT;varying float vL;${SOULS_GLSL} void main(){vS=aS;vec3 c=aC;c.z+=sin(uTime*.03+aS.z)*1.6;vec2 b=normalize(cameraPosition.xz-c.xz);vec3 w=c+vec3(b.y*position.x,position.y,-b.x*position.x);vT=w-cameraPosition;vL=exp(-max(0.,texture2D(uLava,(aC.xz-uDoor-vec2(${(-5).toFixed(1)},${(-33).toFixed(1)}))/66.).r)*.5);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: `varying vec3 vS,vT;varying float vL;${SOULS_GLSL} void main(){float e=(1.-vS.x*vS.x)*smoothstep(0.,.25,vS.y)*(1.-smoothstep(.25,1.,vS.y));vec2 q=vec2(vS.x*2.6+vS.z*3.+uTime*.03,vS.y*1.6-uTime*.012);float n=sNoise(q)*.6+sNoise(q*2.3+4.)*.4,a=e*e*smoothstep(.25,.85,n)*.62;
      vec3 c=hazeColor(normalize(vT))*skyAt(length(vT))*1.25+vec3(.10,.026,.004)*vL*uSurf*(1.-vS.y);gl_FragColor=vec4(c,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); mist.name = 'mare-foschia'; mist.frustumCulled = false; mist.renderOrder = 2;
  group.add(mist, spirits, ash); return { group, spirits, ash, mist, count: souls.length, setPixels(v) { uPix.value = v; } };
}
