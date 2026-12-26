// IL MARE DELLE ANIME, le pietre: monoliti, statue colossali e rovine sospese. Modelli ricavati dalle tavole (tools/anime), fusi in due soli disegni:
// quelli vicini (metri veri) e i colossi all'orizzonte (centinaia di metri), rimpiccioliti attorno all'occhio con la parallasse giusta perche' la camera vede solo 60 m.
import * as THREE from 'three';
import { SOULS_GLSL } from './souls-ground.js';

export const FAR = 1 / 16;      // 800 m veri stanno in 50
// [pezzo, avanti, lato, misura (altezza; larghezza per le rocce), giro, inclinazione, affondo/quota, sospeso]
const NEAR = [
  // quinta sinistra: il monolite incrinato di luce, poi la statua che prega
  ['monolite3', 17.5, -7.4, 8.6, .35, -.07, -1.7], ['monolite0', 24.5, -8.6, 11.5, .2, .05, -.8], ['monolite4', 21.6, -11.6, 6.2, .5, .22, -.6], ['statua2', 31, -10.4, 13.5, .30, -.03, -1.6],
  // quinta destra: il colosso spezzato, il monolite a gradoni, uno crollato
  ['statua3', 25.5, 8.4, 10.5, -.42, .04, -1.0], ['monolite1', 33.5, 9.6, 12.5, -.2, -.04, -1.0], ['monolite5', 18.2, 7.6, 5.4, -.4, -.30, -.7], ['monolite2', 38, 13.5, 10, -.3, .12, -.8],
  // piu' in la' e ai lati, per chi si guarda intorno
  ['statua1', 41, -17, 15, .4, .08, -2.4], ['monolite5', 14, -15.5, 9, .9, .07, -.7], ['monolite2', 9, -20, 12, 1.2, -.06, -.8], ['statua0', 17, 18.5, 14, -1.38, -.05, -1.8], ['monolite0', 7.5, 17, 9.5, -1.2, .06, -.7], ['monolite3', 29, 21, 9, -.7, -.12, -.8], ['statua4', 23, -23, 16, 1.02, .03, -1.5], ['monolite1', 47, 7.8, 9, -.1, .10, -.8],
  // detriti a terra: i primi tre rivestono i massi che chiudono la corsia
  ['roccia0', 15.9, -2.0, 2.7, .15, .1, .34], ['roccia9', 15.2, -.35, 1.75, -.2, .2, .16], ['roccia0', 15.35, 1.0, 1.95, -.7, -.4, .22], ['roccia9', 6.2, -2.7, 1.5, 1.1, .4, .14], ['roccia3', 8.2, 3.7, 1.5, -.9, 0, .22],
  ['roccia7', 20.6, -6.0, 3.6, .3, 0, .25], ['roccia0', 16.7, -6.3, 1.7, .5, .2, .3], ['roccia9', 17.2, -8.6, 2.1, 1.0, -.3, .4], ['roccia10', 16.8, 5.9, 1.9, -.3, .2, .25], ['roccia3', 22.4, 6.6, 2.2, .2, 0, .5], ['roccia9', 13.2, -7.6, 2.0, .4, .3, .35], ['roccia0', 11, 8.6, 2.4, -.6, 0, .55], ['roccia1', 28.6, -8.0, 4.4, .2, -.35, .5], ['roccia4', 28.5, 9.0, 3.8, -.3, .15, .35], ['roccia11', 19, -5.6, 1.4, 0, 0, .3], ['roccia8', 36, -8, 3.4, .2, .5, 1.0], ['roccia0', 7.5, -10.5, 2.8, .9, .4, .6],
  // rovine sospese: le piattaforme sono capovolte, dal basso se ne vede il pavimento
  ['roccia4', 25, -8.6, 4.2, .2, 3.02, 13.4, 1], ['roccia3', 30, 8.8, 3.6, -.2, .3, 14.6, 1], ['roccia8', 18, 5.2, 1.5, -.2, -.3, 9.6, 1], ['roccia7', 41, 13, 7.0, -.2, 3.3, 19, 1], ['roccia11', 21, -4.2, 1.1, 0, .5, 11.4, 1], ['roccia0', 45, -15, 4.6, .2, 1.2, 19, 1], ['roccia10', 12.5, 10.5, 2.6, -.9, .6, 9.5, 1], ['roccia5', 12, -12, 3.6, .8, 2.9, 10.5, 1],
];
const DISTANT = [
  ['statua4', 330, -66, 128, .1, 0, -4], ['statua2', 300, 74, 112, -.12, 0, -6], ['statua0', 520, -168, 150, .15, 0, -8], ['statua1', 440, 158, 118, -.2, .03, -10], ['statua3', 640, 78, 96, -.05, -.03, -8],
  ['monolite0', 215, -92, 66, .1, .06, -5], ['monolite1', 230, 112, 84, -.1, -.03, -6], ['monolite2', 640, -62, 120, 0, -.05, -8], ['monolite5', 760, 128, 170, 0, .04, -8], ['monolite4', 700, -190, 150, 0, .03, -8], ['monolite3', 400, 40, 34, 0, .16, -5],
  ['monolite4', 380, 84, 74, 0, 3.02, 215, 1], ['roccia2', 470, -46, 46, 0, 0, 158, 1], ['roccia1', 380, -118, 66, .1, .4, 190, 1], ['roccia0', 560, 30, 26, 0, .7, 92, 1],
  // attorno, fino ai fianchi
  ['statua1', 210, -240, 112, .85, 0, -6], ['monolite3', 150, -150, 60, .8, -.08, -5], ['monolite5', 70, -250, 96, 1.3, .05, -5], ['statua4', 40, -330, 140, 1.45, 0, -5], ['statua0', 220, 262, 124, -.85, 0, -6], ['monolite0', 130, 175, 78, -.9, .07, -5], ['statua3', 60, 270, 104, -1.35, .03, -6], ['monolite1', -10, 230, 90, -1.6, 0, -5], ['roccia7', 170, -205, 74, .9, 3.2, 130, 1], ['roccia2', 170, 200, 70, -.9, 0, 140, 1],
];

export async function loadSoulsModels(base) {
  const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error('Mare delle anime: ' + u); return r; }, [J, B] = await Promise.all([get(base + 'mare.json').then((r) => r.json()), get(base + 'mare.bin').then((r) => r.arrayBuffer())]);
  const n = J.vertici; let o = 0; const pos = new Int16Array(B, 0, n * 3); o = Math.ceil(n * 6 / 4) * 4; const uv = new Uint16Array(B, o, n * 2); o += n * 4; const nor = new Int8Array(B, o, n * 4); o += n * 4; const idx = new Uint16Array(B, o, J.indici);
  return { pos, uv, nor, idx, piece: Object.fromEntries(J.pezzi.map((p) => [p.nome, p])) };
}

// fonde le copie in una geometria sola; aN.w = quanto il punto guardava la foto (sui fianchi subentra la roccia); aFloat = quanto galleggia e la sua fase, aFoot = quota della base
export function mergePieces(M, list, { back = () => true, place }) {
  let nv = 0, ni = 0; const use = list.map((L) => { const p = M.piece[L[0]], b = back(L) ? p.retro[1] : 0; nv += p.v[1]; ni += p.fronte[1] + b; return [L, p, b]; });
  const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), T = new Uint16Array(nv * 2), F = new Float32Array(nv * 3), I = new (nv > 65535 ? Uint32Array : Uint16Array)(ni), m = new THREE.Matrix4(), v = new THREE.Vector3(), e = new THREE.Euler(0, 0, 0, 'YXZ'); let a = 0, k = 0, id = 0;
  for (const [L, p, b] of use) { const [name, f, s, size, turn, lean, lift, float = 0] = L, at = place(f, s), y = float ? lift : at.y + lift, c = size * p.s / 32767; e.set(0, -Math.PI / 2 + turn, lean); m.makeRotationFromEuler(e); const seed = (++id * .6180339) % 1;
    for (let i = 0; i < p.v[1]; i++) { const j = p.v[0] + i; v.set(M.pos[j * 3] * c, M.pos[j * 3 + 1] * c, M.pos[j * 3 + 2] * c).applyMatrix4(m); P.set([v.x + at.x, v.y + y, v.z + at.z], (a + i) * 3); v.set(M.nor[j * 4], M.nor[j * 4 + 1], M.nor[j * 4 + 2]).applyMatrix4(m).normalize().multiplyScalar(127); N.set([v.x, v.y, v.z, Math.max(0, M.nor[j * 4 + 2])], (a + i) * 4); T.set([M.uv[j * 2], M.uv[j * 2 + 1]], (a + i) * 2); F.set([float ? size : 0, seed * 6.283, float ? -1e3 : at.y], (a + i) * 3); }
    for (const [o, n] of [p.fronte, [p.retro[0], b]]) for (let i = 0; i < n; i++) I[k++] = M.idx[o + i] + a;
    a += p.v[1]; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aN', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2, true)); g.setAttribute('aFloat', new THREE.BufferAttribute(F, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); g.boundingSphere.radius += 2; return g;
}

const FARZ = 'gl_Position.z=gl_Position.w*mix(.99986,.999995,clamp(gl_Position.w/56.,0.,1.));';      // i lontani stanno sempre dietro a cio' che e' vicino e davanti al cielo
function stoneMaterial({ map, rock, U, far }) {
  return new THREE.ShaderMaterial({ uniforms: { ...U, uMap: { value: map }, uRock: { value: rock } }, defines: far ? { FAR_WORLD: 1 } : {}, fog: false, transparent: far, depthWrite: true,
    vertexShader: `attribute vec3 aFloat;attribute vec4 aN;varying vec2 vUv;varying vec3 vN,vP,vT;varying float vH,vF;uniform float uTime;void main(){vUv=uv;vF=aN.w;vec3 p=position;
      if(aFloat.x>0.){float t=uTime*.16+aFloat.y;p.y+=sin(t)*aFloat.x*.045;p.x+=cos(t*.7)*aFloat.x*.02;}
      vec4 w=modelMatrix*vec4(p,1.);vN=mat3(modelMatrix)*aN.xyz;vP=p;vH=p.y-aFloat.z;vT=w.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*w;
      #ifdef FAR_WORLD
        ${FARZ}
      #endif
    }`,
    fragmentShader: `varying vec2 vUv;varying vec3 vN,vP,vT;varying float vH,vF;uniform sampler2D uMap,uRock;${SOULS_GLSL}
      void main(){vec3 t=texture2D(uMap,vUv).rgb;float em=clamp((t.b-t.r)*2.1-.06,0.,1.),g=(t.r+t.g)*.5;vec3 A=t*t*vec3(1.,1.,1.03);vec3 n=normalize(vN),v=normalize(vT);if(!gl_FrontFacing)n=-n;
        #ifndef FAR_WORLD
          float sideK=smoothstep(.62,.22,vF);if(sideK>0.){vec2 q=abs(n.x)>abs(n.z)?vP.zy:vP.xy;vec3 a=texture2D(uRock,q*.23).rgb,b=texture2D(uRock,q.yx*.071+.4).rgb;float k=(a.b*.6+b.b*.5);A=mix(A,vec3(k*k*1.15),sideK);em*=1.-sideK;}
        #endif
        #ifdef FAR_WORLD
          float dist=length(vT)*${(1 / FAR).toFixed(1)},fog=1.-exp(-pow(dist/520.,1.25)*(.30+1.15*exp(-max(0.,vH)*.030)));
        #else
          float dist=length(vT),fog=(1.-exp(-pow(dist/62.,1.6)))*(.35+.65*exp(-max(0.,vH)*.16));
        #endif
        #ifdef FAR_WORLD
          float sky=uSky;
        #else
          float sky=skyAt(dist);
        #endif
        float back=max(0.,dot(n,normalize(vec3(.90,.42,.04)))),rim=pow(1.-abs(dot(n,v)),2.5);
        vec3 c=A*(vec3(.30,.335,.43)*(.50+.50*n.y)+vec3(.20,.22,.29))*sky+A*vec3(1.7,1.9,2.5)*back*sky+vec3(.034,.039,.054)*rim*(.4+g)*sky;      // luce fredda dall'orizzonte e dal buco nero
        #ifdef FAR_WORLD
          c+=A*vec3(1.5,.36,.05)*exp(-max(0.,vH)*.050)*(.6-.4*n.y)*uSurf;
        #else
          float d=max(lavaAt(vP.xz).r,0.),low=exp(-max(0.,vH)*.30);A*=mix(1.,.62,low);c*=mix(1.,.55,low);c+=A*vec3(5.2,.95,.085)*exp(-d*.42)*low*(.62-.38*n.y)*(.92+.08*sin(uTime*1.3+vP.x))*uSurf;c*=.45+.55*smoothstep(-.2,1.4,vH);
        #endif
        float beat=.55+.45*sin(uTime*.55+vP.x*.35+vP.z*.21);c+=vec3(.62,.70,1.)*em*em*(.55+1.1*beat)*sky;
        c=mix(c,hazeColor(v)*sky,fog);gl_FragColor=vec4(c+dither(gl_FragCoord.xy),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
}

export function createSoulsMonuments({ models, map, ground, U, x, z, height, low }) {
  const near = new THREE.Mesh(mergePieces(models, NEAR.filter((L, i) => !low || i % 4 !== 3 || i < 8), { back: (L) => !low && L[1] < 20, place: (f, s) => ({ x: x + f, y: height(x + f, z + s), z: z + s }) }), stoneMaterial({ map, rock: ground, U, far: false })); near.name = 'mare-monumenti';
  // i colossi: gruppo che segue l'occhio di (1 - scala), cosi' la parallasse e' quella di oggetti a centinaia di metri
  const world = new THREE.Group(); world.name = 'mare-orizzonte'; world.scale.setScalar(FAR);
  const rise = (f, s) => { const r = Math.hypot(f, s), a = Math.abs(Math.atan2(s, f)); return -4 + 20 * THREE.MathUtils.smoothstep(r, 90, 620) + 26 * THREE.MathUtils.smoothstep(a, .16, .75) * THREE.MathUtils.smoothstep(r, 120, 420); };
  const colossi = new THREE.Mesh(mergePieces(models, DISTANT.filter((L, i) => !low || i < 14 || i % 2), { back: () => false, place: (f, s) => ({ x: f, y: rise(f, s), z: s }) }), stoneMaterial({ map, rock: ground, U, far: true })); colossi.name = 'mare-colossi'; colossi.renderOrder = -10; colossi.frustumCulled = false;
  const P = [], I = [], R = low ? 14 : 22, K = low ? 44 : 80, wob = (a, b) => Math.sin(a * 7.1 + b * .031) * .5 + Math.sin(a * 17.3 - b * .013 + 2) * .3 + Math.sin(a * 31.7 + b * .05) * .2;
  for (let i = 0; i <= R; i++) for (let j = 0; j <= K; j++) { const r = 52 + Math.pow(i / R, 1.7) * 780, a = (j / K * 2 - 1) * 2.05, f = Math.cos(a) * r, s = Math.sin(a) * r; P.push(f, rise(f, s) + wob(a, r) * r * .012 * (.25 + THREE.MathUtils.smoothstep(Math.abs(a), .1, .5)), s); if (i < R && j < K) { const p = i * (K + 1) + j, q = p + K + 1; I.push(p, p + 1, q, p + 1, q + 1, q); } }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); pg.setIndex(I); pg.computeVertexNormals();
  const plain = new THREE.Mesh(pg, new THREE.ShaderMaterial({ uniforms: { ...U, uMap: { value: ground } }, transparent: true, depthWrite: true, side: THREE.DoubleSide, fog: false,
    vertexShader: `varying vec3 vP,vN,vT;void main(){vP=position;vN=normal;vec4 w=modelMatrix*vec4(position,1.);vT=w.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*w;${FARZ}}`,
    fragmentShader: `varying vec3 vP,vN,vT;uniform sampler2D uMap;${SOULS_GLSL}
      void main(){vec3 v=normalize(vT),n=normalize(vN);if(n.y<0.)n=-n;float dist=length(vT)*${(1 / FAR).toFixed(1)};vec3 t=texture2D(uMap,vP.xz/74.).rgb,u=texture2D(uMap,vP.zx/21.+.3).rgb;float e=max(0.,(t.r-t.b)*1.39),g=t.b*.6+u.b*.6;
        float zone=max(smoothstep(.50,.72,sNoise(vP.xz*.011+3.)),smoothstep(26.,4.,abs(vP.z+14.*sin(vP.x*.017))));
        vec3 c=g*g*(vec3(.30,.34,.46)*uSky*(.4+.6*max(0.,dot(n,normalize(vec3(.9,.4,0.)))))+vec3(1.,.25,.03)*e*zone*uSurf)+(vec3(1.,.21,.02)*e*e*1.5+vec3(1.,.5,.1)*pow(e,5.))*zone*uSurf*exp(-dist*.0022);
        gl_FragColor=vec4(mix(c,hazeColor(v)*uSky,1.-exp(-pow(dist/330.,1.35)))+dither(gl_FragCoord.xy),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); plain.name = 'mare-pianura'; plain.renderOrder = -11; plain.frustumCulled = false;
  world.add(plain, colossi); const origin = new THREE.Vector3(x, 0, z);
  return { near, world, follow(eye) { world.position.copy(origin).multiplyScalar(FAR).addScaledVector(eye, 1 - FAR); } };
}
