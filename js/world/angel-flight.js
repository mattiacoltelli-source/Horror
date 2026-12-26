// L'angelo della cappella, che vola (per ora solo Alice; ?angelo=1 altrove, ?angelo=orig rimette la figura piatta di fallen-angel.js).
// Corpo 3D con ossa e piume vere, una per una (tools/angel/corpo3d.py): omero, avambraccio e mano si piegano come in un uccello, le remiganti
// si aprono a ventaglio e si flettono in ritardo. Si forma dal fumo chiuso nelle ali davanti al sole nero, le apre, si tuffa nella navata,
// si impenna davanti a chi guarda, risale e torna fumo. Stessa interfaccia di createFallenAngel. Banco di prova: labs/angelo/volo.html
import * as THREE from 'three';
import { SMOKE_VERT, SMOKE_FRAG_ATLAS } from './agnese-smoke.js';
import { getMistTexture } from './mist-texture.js';
import { getNoiseTexture } from '../events/drain-presence-flow.js';
import { loadSmokeLookTextures } from '../events/smoke-look.js';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, { lerp, clamp, smoothstep } = THREE.MathUtils, X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1), RAD = Math.PI / 180;
const WAIT = 4, END = 27.5, FADE = 23.6, NODES = 6;
// canali nel tempo (secondi dalla comparsa, valore), raccordati dolcemente
const TRACK = {
  fold:  [[0, 1], [3.7, 1], [5.2, 0], [8.2, 0], [9.1, .10], [10.2, .55], [11.6, .42], [12.8, .12], [13.6, 0], [22.6, 0], [24.6, .35], [27, 1]],          // 1 = ali raccolte
  wrap:  [[0, 1], [3.6, 1], [4.7, 0], [25.0, 0], [27, .8]],                                                                                            // ali chiuse davanti al corpo, come un bozzolo
  amp:   [[0, 0], [4.6, 0], [5.6, .75], [8.0, .8], [8.9, 1.15], [9.8, .25], [10.4, .03], [12.4, .06], [13.3, 1.2], [15.5, .85], [17.6, 1.2], [19.5, 1.15], [21.2, .85], [23, .6], [25, .2]],
  rate:  [[0, .7], [8, .72], [9, .95], [12.6, .8], [13.3, 1.02], [16, .8], [18, 1.0], [21, .85], [25, .7]],
  dih:   [[0, 0], [4.6, .0], [5.4, .12], [9.4, .05], [10.3, .42], [12.2, .30], [13.4, .1], [27, .05]],                                                // ali tenute alte dietro (diedro)
  rise:  [[0, -.1], [4.6, 0], [5.4, .52], [8.4, .36], [9.6, .1], [12.4, .12], [13.6, .46], [17, .40], [18.6, .18], [22.6, .3], [27, 0]],             // punte verso l'alto nel piano dell'ala
  pitch: [[0, .16], [3.8, .14], [5.2, -.10], [8.0, .02], [8.9, -.16], [10.2, 1.22], [11.6, 1.05], [12.7, .30], [13.6, -.36], [16.6, -.10], [18.2, .22], [20.5, .30], [22.4, .22], [24, .02]],
  face:  [[0, 1], [17.2, 1], [18.6, 0], [21.6, 0], [23.2, 1]],                                                                                        // 1 = rivolto a chi guarda, 0 = lungo il volo
};
const at = (k, t) => { let i = 1; while (i < k.length - 1 && t > k[i][0]) i++; const [a, x] = k[i - 1], [b, y] = k[i]; return lerp(x, y, smoothstep(t, a, b)); };
const BONES = [.165, .235, .165], OPEN = [36, 15, -6], SHUT = [-58, 74, -84];   // ossa dell'ala (altezze del corpo) e loro angolo nel piano dell'ala, aperta e chiusa

const LIGHT = `uniform vec3 uSun,uWarm;uniform float uTime,uFill;uniform sampler2D uNoise;
  vec3 shade(vec3 A,vec3 N,vec3 V,vec3 P,float ao,float thin){vec3 L=normalize(uSun-P);float nv=max(0.,dot(N,V)),back=pow(max(0.,dot(-V,L)),2.);
    vec3 sun=vec3(1.,.60,.30),c=A*(vec3(.150,.150,.215)*(.6+.4*N.y)+vec3(.030,.026,.030))*ao*uFill;               // cielo viola, freddo
    float cd=length(uWarm-P);vec3 W=(uWarm-P)/cd;c+=A*vec3(1.,.46,.17)*max(0.,dot(N,W)*.8+.2)*ao*uFill*1.15/(1.+cd*cd*.0011);   // candele, dal basso
    c+=A*sun*max(0.,dot(N,L)*.75+.15)*ao*.55;                                                                      // sole nero: l'anello
    c+=sun*pow(1.-nv,3.)*(.05+.40*back)*(.35+.65*max(0.,dot(N,L)+.45))*ao;                                          // filo di luce sul bordo
    c+=A*sun*back*thin*.55;return c;}`;
const FORM = `uniform float uForm,uMode;uniform vec3 uCore;uniform float uH;
  float form(vec3 P,out float edge){float d=length((P-uCore)/uH),n=texture2D(uNoise,P.xy*.13+P.z*.05).r*.6+texture2D(uNoise,P.xy*.42-vec2(0.,uTime*.05)).r*.4;
    float f=uMode<1.5?uForm*2.3-d*1.15-n*.9:uForm*2.3-(1.05-d)*1.0-n*.9;edge=smoothstep(.22,.0,f);return f;}`;

export function createAngelFlight({ parent, position = [0, 59.6, -872.3], height = 12.8, reduced = false, base = 'assets/', sun = [0, 93.8, -881], warm = [0, 3, -850], low = false } = {}) {
  const H = height, home = new V3(position[0], position[1] + H * .55, position[2]);
  const group = new THREE.Group(); group.name = 'angelo-in-volo'; group.visible = false; parent.add(group);
  const status = { loaded: 0, errors: [], triangles: 0 }, noise = getNoiseTexture(), loader = new THREE.TextureLoader();
  const U = { uTime: { value: 0 }, uNoise: { value: noise }, uSun: { value: new V3(...sun) }, uWarm: { value: new V3(...warm) }, uFill: { value: 1 }, uForm: { value: 0 }, uMode: { value: 1 }, uCore: { value: home.clone() }, uH: { value: H } };
  const load = (f, srgb) => loader.loadAsync(base + 'models/angelo/' + f).then((t) => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = low ? 1 : 4; status.loaded++; return t; });
  const body = new THREE.Group(); group.add(body);   // origine = baricentro
  let B = null, bones = null, bodyMat = null;

  const buildBody = (J, buf, map) => {
    map.flipY = false; map.needsUpdate = true;
    const n = J.n, P = new Float32Array(n * 3), q = new Int16Array(buf, 0, n * 3); for (let i = 0; i < n * 3; i++) P[i] = q[i] / 32767 * J.scala * H;
    const g = new THREE.BufferGeometry(); let o = n * 6; const cut = (T, len) => { const a = new T(buf.slice(o, o + len * T.BYTES_PER_ELEMENT)); o += len * T.BYTES_PER_ELEMENT; return a; };
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(cut(Int8Array, n * 3), 3, true)); g.setAttribute('skinIndex', new THREE.BufferAttribute(cut(Uint8Array, n * 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(cut(Uint8Array, n * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(cut(Uint16Array, J.tri * 3), 1)); g.boundingSphere = new THREE.Sphere(new V3(), 1e4);
    bones = J.ossa.map(([name, , x, y, z]) => { const b = new THREE.Bone(); b.name = name; b.userData.at = new V3(x, y, z).multiplyScalar(H); return b; });
    J.ossa.forEach(([, p], i) => { const b = bones[i]; b.position.copy(b.userData.at); if (p >= 0) { b.position.sub(bones[p].userData.at); bones[p].add(b); } }); B = Object.fromEntries(bones.map((b) => [b.name, b]));
    bodyMat = new THREE.ShaderMaterial({ transparent: true, uniforms: { ...U, uMap: { value: map }, uWind: { value: new V3() } },
      vertexShader: `#include <common>
        #include <skinning_pars_vertex>
        uniform float uTime;uniform vec3 uWind;varying vec3 vB,vN0,vW,vX,vY,vZ;
        void main(){vB=position/${H.toFixed(2)};vN0=normal;mat4 sk=skinWeight.x*getBoneMatrix(skinIndex.x)+skinWeight.y*getBoneMatrix(skinIndex.y)+skinWeight.z*getBoneMatrix(skinIndex.z)+skinWeight.w*getBoneMatrix(skinIndex.w);mat4 m=modelMatrix*bindMatrixInverse*sk*bindMatrix;vec4 w=m*vec4(position,1.);
          vX=normalize(m[0].xyz);vY=normalize(m[1].xyz);vZ=normalize(m[2].xyz);
          float cl=smoothstep(.46,.02,vB.y)*step(abs(vB.x),.115),sp=length(uWind);                    // la gonna lacera sventola
          float a=uTime*(3.+sp*.32)+vB.y*21.+vB.x*24.;vec3 nn=vX*normal.x+vY*normal.y+vZ*normal.z;w.xyz+=(nn*sin(a)*.6+vX*sin(a*.63+1.)*.5+vZ*sin(a*.8+vB.x*31.)*.8)*cl*cl*(.10+sp*.022)*${(H * .13).toFixed(3)};
          vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `uniform sampler2D uMap;varying vec3 vB,vN0,vW,vX,vY,vZ;${LIGHT}${FORM}
        void main(){float e;if(form(vW,e)<0.)discard;vec3 n0=normalize(vN0);
          vec2 px=vec2(378.+vB.x*1250.-n0.x*vB.z*1250.*.55,1285.-vB.y*1250.),uv=vec2(px.x/1512.,px.y/1344.);float bk=smoothstep(.05,-.35,n0.z);
          float up=bk*smoothstep(.50,.58,vB.y);vec3 A=pow(mix(texture2D(uMap,uv).rgb,texture2D(uMap,uv,3.6).rgb,up),vec3(2.2))*2.3,r=texture2D(uMap,uv+vec2(.5,0.)).rgb;r.rg=(r.rg*255.-128.)/60.*(1.-up*.75);
          vec3 nb=normalize(n0+vec3(-r.r,r.g,0.)*1.5),N=normalize(vX*nb.x+vY*nb.y+vZ*nb.z),V=normalize(cameraPosition-vW);if(dot(N,V)<0.)N=normalize(N-dot(N,V)*1.02*V);
          vec3 c=shade(A,N,V,vW,.12+.95*r.b*r.b,0.);gl_FragColor=vec4(mix(c,vec3(.002,.002,.003),e),1.-e*.55);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    const mesh = new THREE.SkinnedMesh(g, bodyMat); mesh.name = 'angelo-corpo'; mesh.frustumCulled = false; mesh.renderOrder = 22; mesh.add(bones[0]); mesh.position.y = -H * .55; body.add(mesh); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones)); status.triangles += J.tri;
  };

  // ------------------------------------------------------------ piume: [segmento 0 omero, 1 avambraccio, 2 mano; punto; angolo aperta; angolo chiusa; lunghezza; larghezza; strato; forma]
  const F = []; let sd = 11; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  { const NP = 10, NS = low ? 11 : 14, NT = 6;
    for (let i = 0; i < NP; i++) { const k = i / (NP - 1); F.push([2, .06 + .94 * k, lerp(-86, -12, k ** .92), lerp(-91, -84, k), lerp(.335, .43, Math.sin((k * .72 + .16) * Math.PI) * .9), .052 - .008 * k, 0, k > .45 ? 0 : 1]); }
    for (let i = 0; i < NS; i++) { const k = (i + .5) / NS; F.push([1, k, lerp(-112, -88, k), lerp(-95, -91, k), lerp(.30, .335, k) - .03 * rnd(), .060, 0, 2]); }
    for (let i = 0; i < NT; i++) { const k = (i + .5) / NT; F.push([0, k, lerp(-116, -112, k), lerp(-92, -94, k), lerp(.22, .29, k), .062, 0, 3]); }
    for (const [row, len, w, off] of [[1, .185, .050, 0], [2, .115, .042, .012], [3, .072, .034, .020]]) for (const side of low && row > 1 ? [1] : [1, -1]) for (const [seg, c] of [[2, row < 3 ? 8 : 9], [1, row < 3 ? 11 : 13], [0, row < 3 ? 7 : 9]]) for (let i = 0; i < c; i++) { const k = (i + .5) / c; F.push([seg, k, (seg === 2 ? lerp(-80, -24, k) : seg === 1 ? lerp(-106, -84, k) : -108) + (rnd() - .5) * 9, -90 + (rnd() - .5) * 8, len * (.85 + rnd() * .3) * (seg === 2 ? 1.08 : 1), w, row * side, 2 + (rnd() * 2 | 0), off]); }
    for (let i = 0; i < 9; i++) F.push([0, -.12 + rnd() * .30, -96 - rnd() * 40, -90, .12 + rnd() * .10, .05, 2 + (i % 2), 3, .01]); }   // scapolari: coprono l'attacco alla schiena
  const LOOSE = reduced ? 0 : low ? 7 : 14, COUNT = F.length * 2 + LOOSE;   // le ultime si staccano e cadono
  const fG = new THREE.InstancedBufferGeometry(); { const SEG = low ? 5 : 7, p = [], ix = []; for (let i = 0; i <= SEG; i++) for (const s of [-.5, 0, .5]) p.push(s, i / SEG, 0); for (let i = 0; i < SEG; i++) for (let k = 0; k < 2; k++) { const a = i * 3 + k; ix.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } fG.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); fG.setIndex(ix); fG.instanceCount = COUNT; status.triangles += SEG * 4 * COUNT; }
  const inst = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * k), k); a.setUsage(THREE.DynamicDrawUsage); fG.setAttribute(n, a); return a; };
  const iP = inst('iP', 3), iD = inst('iD', 3), iN = inst('iN', 3), iS = inst('iS', 4), iB = inst('iB', 2);   // radice, direzione, normale, (lunghezza, larghezza, forma, seme), (flessione, torsione)
  fG.boundingSphere = new THREE.Sphere(new V3(), 1e4);
  const fMat = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { ...U, uMap: { value: null } },
    vertexShader: `attribute vec3 iP,iD,iN;attribute vec4 iS;attribute vec2 iB;varying vec2 vUv;varying vec3 vN,vW;varying float vS,vE;
      void main(){float s=position.y;vec3 D=normalize(iD),N=normalize(iN-D*dot(iN,D)),R=cross(D,N);
        float a=iB.x*s*s+.10*s*s,ca=1.-a*a*.3;vec3 c=iP+(D*s*(1.-.16*a*a*s)+N*a*s*.62+R*(fract(iS.w*7.)-.5)*.07*s*s)*iS.x;       // rachide che si piega fuori dal piano
        float tw=iB.y*s;vec3 R2=R*cos(tw)+N*sin(tw);vec3 w=c+R2*position.x*iS.y-N*abs(position.x)*iS.y*.24;
        vN=normalize(N*ca-D*a*.9+R*position.x*.9);vW=w;vS=iS.w;vE=s;vUv=vec2((position.x+.5+iS.z)*.25,1.-s);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: `uniform sampler2D uMap;varying vec2 vUv;varying vec3 vN,vW;varying float vS,vE;${LIGHT}${FORM}
      void main(){vec4 t=texture2D(uMap,vUv);float e;if(t.a<.30||form(vW,e)<0.)discard;vec3 N=normalize(vN),V=normalize(cameraPosition-vW);if(dot(N,V)<0.)N=-N;
        float br=t.r;vec3 c=shade(t.rgb*(.62+.62*fract(vS*3.7)),N,V,vW,.40+.60*vE,.55);
        vec3 H2=normalize(normalize(uSun-vW)+V);c+=vec3(.30,.26,.34)*pow(max(0.,dot(N,H2)),18.)*br*.30;gl_FragColor=vec4(mix(c,vec3(.002,.002,.003),e),smoothstep(.30,.62,t.a)*(1.-e*.55));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const feathers = new THREE.Mesh(fG, fMat); feathers.name = 'angelo-piume'; feathers.frustumCulled = false; feathers.renderOrder = 22; group.add(feathers);
  // carne dell'ala: tre fusi scuri per lato, sotto le piccole copritrici
  const armG = new THREE.CapsuleGeometry(1, 1, 3, 8); armG.translate(0, 0, 0); const arms = new THREE.InstancedMesh(armG, new THREE.ShaderMaterial({ transparent: true, uniforms: U, vertexShader: 'varying vec3 vN,vW,vL;void main(){vL=position;vec4 w=instanceMatrix*vec4(position,1.);vW=w.xyz;vN=mat3(instanceMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `varying vec3 vN,vW,vL;${LIGHT}${FORM} void main(){float e;if(form(vW,e)<0.)discard;vec3 N=normalize(vN),V=normalize(cameraPosition-vW);float n=texture2D(uNoise,vL.xy*vec2(1.3,.35)).r;gl_FragColor=vec4(mix(shade(vec3(.10,.082,.07)*(.4+n*1.2),N,V,vW,.7,0.),vec3(.002),e),1.-e*.55);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }), 6); arms.frustumCulled = false; arms.renderOrder = 21; group.add(arms); armG.boundingSphere = new THREE.Sphere(new V3(), 1e4);

  // ------------------------------------------------------------ fumo (lo stesso di suor Agnese)
  const PUFFS = low ? 40 : 64, sG = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1); sG.index = quad.index; sG.setAttribute('position', quad.attributes.position);
  const sa = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * k), k); sG.setAttribute(n, a); return a; }, sP = sa('iPos', 3), sA = sa('iA', 4), sB = sa('iB', 2), vel = new Float32Array(PUFFS * 5); sG.instanceCount = PUFFS;
  const su = { uFwd: { value: new V3(0, 0, -1) }, uLight: { value: new V3(0, 0, .75) }, uAtlas: { value: null }, uTex: { value: getMistTexture() }, uNoise: { value: noise }, uTime: U.uTime, uOpacity: { value: 1.7 } };
  const smoke = new THREE.Mesh(sG, new THREE.ShaderMaterial({ uniforms: su, vertexShader: SMOKE_VERT, fragmentShader: SMOKE_FRAG_ATLAS, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide })); smoke.name = 'angelo-fumo'; smoke.frustumCulled = false; smoke.renderOrder = 23; smoke.visible = false; parent.add(smoke);

  let tP, tD, tN;   // copie comode dei buffer
  const jobs = Promise.all([fetch(base + 'models/angelo/angelo.json').then((r) => { if (!r.ok) throw new Error('angelo.json'); return r.json(); }), fetch(base + 'models/angelo/angelo.bin').then((r) => { if (!r.ok) throw new Error('angelo.bin'); return r.arrayBuffer(); }), load('corpo.webp', true), load('piume.webp', true)])
    .then(([J, buf, map, feather]) => { map.colorSpace = THREE.NoColorSpace; buildBody(J, buf, map); fMat.uniforms.uMap.value = feather; feather.flipY = false; feather.needsUpdate = true; tP = iP.array; tD = iD.array; tN = iN.array; })
    .catch((error) => { status.errors.push(String(error?.message || error)); group.visible = false; });
  const art = loadSmokeLookTextures().then((t) => { su.uAtlas.value = t?.atlas || null; }).catch(() => {});

  // ------------------------------------------------------------ ala: catena di tre ossa per lato
  const flap = [0, 0, 0, 0], fv = [0, 0, 0, 0]; let phase0 = 0, beat = 0, bend = 0;
  const qB = new Q4(), q0 = new Q4(), q1 = new Q4(), q2 = new Q4(), qa = new Q4(), qb = new Q4(), a = new V3(), b = new V3(), c = new V3(), d = new V3(), nrm = new V3(), mt = new THREE.Matrix4(), sc = new V3(), rel = new V3();
  const joint = [new V3(), new V3(), new V3(), new V3()], dirs = [new V3(), new V3(), new V3()], quats = [q0, q1, q2];
  const wing = (side, S, off) => {   // side +1 = la sua sinistra (x>0)
    const flip = (v) => { v.x *= side; return v; }, fold = S.fold, hand = clamp(fold * 1.05 + S.flex, 0, 1), ang = [lerp(OPEN[0], SHUT[0], fold), lerp(OPEN[1], SHUT[1], clamp(fold + S.flex * .5, 0, 1)), lerp(OPEN[2], SHUT[2], hand)];
    // orientamento del piano dell'ala: battito attorno all'asse del corpo (davanti/dietro), alzata nel piano, torsione; ogni osso segue il precedente in ritardo
    const wrap = S.wrap * 1.02, rise = S.rise * (1 - fold * .75);
    q0.setFromAxisAngle(Y, flap[0] - wrap).multiply(qa.setFromAxisAngle(Z, rise)).multiply(qa.setFromAxisAngle(X, S.twist));
    q1.copy(q0).multiply(qa.setFromAxisAngle(Y, (flap[1] - flap[0]) * 1.1 - S.wrap * .55)).multiply(qa.setFromAxisAngle(X, S.twist * .5));
    q2.copy(q1).multiply(qa.setFromAxisAngle(Y, (flap[2] - flap[1]) * 1.3 - S.wrap * .55)).multiply(qa.setFromAxisAngle(X, S.twist * .5));
    joint[0].set(.034, .205 + .012 * S.lift, -.040).multiplyScalar(H);   // attacco alla scapola, dal baricentro
    for (let i = 0; i < 3; i++) { const r = ang[i] * RAD; dirs[i].set(Math.cos(r), Math.sin(r), 0).applyQuaternion(quats[i]); joint[i + 1].copy(joint[i]).addScaledVector(dirs[i], BONES[i] * H); }
    const world = (v) => flip(v).applyQuaternion(qB).add(body.position);
    for (let i = 0; i < 3; i++) { a.copy(joint[i]); b.copy(joint[i + 1]); world(a); world(b); d.copy(b).sub(a); const len = d.length(); qa.setFromUnitVectors(Y, d.normalize()); sc.set([.026, .019, .013][i] * H, len / 3 * 1.05, [.021, .015, .010][i] * H); mt.compose(c.copy(a).add(b).multiplyScalar(.5), qa, sc); arms.setMatrixAt((side > 0 ? 0 : 3) + i, mt); }
    const spread = 1 - fold;
    for (let j = 0; j < F.length; j++) {
      const f = F[j], seg = f[0], k = f[1], n = (off + j) * 3, layer = f[6], lay = Math.sign(layer), up = clamp(k, 0, 1);
      // tra un osso e l'altro il piano ruota gradualmente: curvatura morbida
      const q = quats[seg], nx = seg < 2 ? quats[seg + 1] : q; qb.copy(q); if (seg < 2) qb.slerp(nx, up * .6);
      let r = lerp(f[2], f[3], seg === 2 ? hand : fold) * RAD; if (seg === 2 && !layer) r += (S.fan * .10) * (k - .5);
      a.copy(joint[seg]).addScaledVector(dirs[seg], k * BONES[seg] * H); nrm.copy(Z).applyQuaternion(qb); d.set(Math.cos(r), Math.sin(r), 0).applyQuaternion(qb);
      if (layer) a.addScaledVector(nrm, -lay * (.007 + .004 * Math.abs(layer)) * H); else a.addScaledVector(nrm, (j * .00055 - .006) * H);   // le remiganti si sovrappongono come tegole
      if (f[8]) a.addScaledVector(d, -f[8] * H);
      if (layer) d.addScaledVector(nrm, lay * .06); world(a); flip(d).applyQuaternion(qB); flip(nrm).applyQuaternion(qB); if (side < 0) nrm.negate(); if (layer < 0) nrm.negate();
      tP[n] = a.x; tP[n + 1] = a.y; tP[n + 2] = a.z; tD[n] = d.x; tD[n + 1] = d.y; tD[n + 2] = d.z; tN[n] = nrm.x; tN[n + 1] = nrm.y; tN[n + 2] = nrm.z;
      const w = off + j, tip = seg === 2 ? .55 + .45 * k : seg === 1 ? .42 : .25; iB.array[w * 2] = (side < 0 ? -1 : 1) * (layer < 0 ? -1 : 1) * bend * tip * (layer ? .5 : 1) * (.3 + .7 * spread) + .05 * Math.sin(U.uTime.value * (2.1 + (j % 5) * .3) + j) * (.4 + S.air); iB.array[w * 2 + 1] = (seg === 2 && !layer ? .35 : .12) * bend * side;
    }
  };
  [0, 1].forEach((s) => F.forEach((f, j) => { const i = s * F.length + j; iS.setXYZW(i, f[4] * H, f[5] * H * 1.55, f[7], (j * .618 + s * .37) % 1); }));
  const loose = Array.from({ length: LOOSE }, (_, i) => ({ i: F.length * 2 + i, p: new V3(0, -900, 0), v: new V3(), on: false, s: rnd(), w: 1 + rnd() * 1.4 })); loose.forEach((l) => { iS.setXYZW(l.i, H * (.10 + l.s * .10), H * .045, l.i % 4, l.s); iP.setXYZ(l.i, 0, -900, 0); });
  const shed = (n) => { for (const l of loose) { if (l.on || n <= 0) continue; const k = (rnd() * F.length | 0) + (rnd() < .5 ? 0 : F.length); l.p.fromBufferAttribute(iP, k); l.v.copy(vNow).multiplyScalar(.35).add(c.set(rnd() - .5, rnd() * .5, rnd() - .5).multiplyScalar(3)); l.on = true; n--; } };
  const fall = (dt, t) => { for (const l of loose) { if (!l.on) continue; const sw = Math.sin(t * l.w * 1.7 + l.s * 40); l.v.multiplyScalar(Math.exp(-dt * 1.1)); l.v.y -= dt * 2.6; l.p.addScaledVector(l.v, dt); l.p.x += sw * dt * 1.6; if (l.p.y < .2) { l.on = false; l.p.y = -900; }
    iP.setXYZ(l.i, l.p.x, l.p.y, l.p.z); iD.setXYZ(l.i, Math.cos(t * l.w * .6 + l.s * 9), sw * .55, Math.sin(t * l.w * .6 + l.s * 9)); iN.setXYZ(l.i, sw * .7, 1, .3); iB.setXY(l.i, .5, 0); } };

  // ------------------------------------------------------------ volo
  const pos = home.clone(), prev = home.clone(), vNow = new V3(), acc = new V3(), vOld = new V3(), nearP = new V3(0, 21.5, -831.5), curve = { t: [], p: [] };
  const plan = (cam) => {   // il punto piu' vicino dipende da dove sta chi guarda: circa 29 m davanti
    nearP.set(clamp(cam.x * .5, -2.5, 2.5), 21, clamp(cam.z - 29, -846, -831)); const N = nearP, h = home;
    const K = [[0, 0, h.y, 0], [8.2, 0, h.y, 0], [9.1, .2, h.y + 2.4, .6], [10.4, 1.6, 55, 15.5], [11.7, 1.4, 37, 28], [12.9, N.x, N.y + .5, null, -2.5], [14.2, N.x, N.y + .8, null, 1.2], [15.6, N.x * .7, N.y + 1.9, null, 0], [17.2, N.x * .6 - .4, N.y + 3.4, null, -1.6], [18.7, -2.4, 33, 30], [20.3, -4.2, 50, 17.5], [21.8, -3.4, 63, 5], [23.2, 0, h.y + 2.4, .8], [25, .5, h.y + .6, 0], [30, 0, h.y, 0]];
    curve.t = K.map((k) => k[0]); curve.p = K.map((k) => new V3(k[1], k[2], k[3] === null ? N.z + k[4] : h.z + k[3]));
  };
  const along = (t, o) => { const T = curve.t, P = curve.p; let i = 0; while (i < T.length - 2 && t > T[i + 1]) i++; const h = T[i + 1] - T[i], u = clamp((t - T[i]) / h, 0, 1), tan = (j, ax) => { const l = Math.max(0, j - 1), r = Math.min(T.length - 1, j + 1); return (P[r][ax] - P[l][ax]) / (T[r] - T[l]); };
    for (const ax of ['x', 'y', 'z']) { const p0 = P[i][ax], p1 = P[i + 1][ax], m0 = tan(i, ax) * h, m1 = tan(i + 1, ax) * h, u2 = u * u, u3 = u2 * u; o[ax] = (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * m1; } return o; };
  const A = { yaw: 0, roll: 0, sx: 0, sz: 0, vx: 0, vz: 0, head: 0, tilt: 0 }, inv = new Q4(), eul = new THREE.Euler(0, 0, 0, 'YXZ');
  const S = { fold: 1, wrap: 1, rise: 0, twist: 0, flex: 0, lift: 0, fan: 0, air: 0 };
  let shedAt = 0;

  const pose = (t, dt, cam) => {
    const time = U.uTime.value, amp = reduced ? at(TRACK.amp, t) * .5 : at(TRACK.amp, t), rate = at(TRACK.rate, t);
    phase0 += dt * rate; const ph = phase0 % 1, down = ph < .56, w = down ? .5 - .5 * Math.cos(ph / .56 * Math.PI) : .5 + .5 * Math.cos((ph - .56) / .44 * Math.PI);   // 0 = ali alte dietro, 1 = in fondo al colpo; discesa piu' lunga e piena
    const target = lerp(.62, -.72, w) * amp + at(TRACK.dih, t); fv[0] = (target - flap[0]) / Math.max(dt, 1e-3); flap[0] = target; for (let i = 1; i < 4; i++) flap[i] += (flap[i - 1] - flap[i]) * (1 - Math.exp(-dt * [0, 13, 10, 7][i]));
    const load0 = clamp((flap[2] - flap[3]) * 1.5, -.95, .95); bend += (load0 - bend) * (1 - Math.exp(-dt * 14));   // le punte restano indietro rispetto all'ala
    if (Math.floor(phase0) !== beat) { beat = Math.floor(phase0); if (amp > .35 && t > 4.8 && t < FADE) api.onBeat?.(Math.min(1, amp), pos); }
    along(t, pos); const lift = -Math.cos((ph - .1) * Math.PI * 2) * amp; pos.y += lift * .42; if (t < 9) pos.y += .18 * Math.sin(time * .9);
    if (dt > 0) { c.copy(pos).sub(prev).divideScalar(dt); if (c.length() > 60) c.setLength(0); vNow.lerp(c, 1 - Math.exp(-dt * 9)); acc.lerp(d.copy(vNow).sub(vOld).divideScalar(dt), 1 - Math.exp(-dt * 4)); vOld.copy(vNow); } prev.copy(pos);
    const speed = vNow.length(), look = Math.atan2(cam.x - pos.x, cam.z - pos.z), fly = speed > 3 ? Math.atan2(vNow.x, vNow.z) : A.yaw, face = at(TRACK.face, t); let yw = look; { let dy = ((fly - look + Math.PI * 3) % (Math.PI * 2)) - Math.PI; yw = look + dy * (1 - face); } { let e = ((yw - A.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; A.yaw += e * (1 - Math.exp(-dt * 2.6)); A.yawV = e; }
    const side = acc.x * Math.cos(A.yaw) - acc.z * Math.sin(A.yaw), rollT = clamp(-side * .035 - (A.yawV || 0) * .24, -.5, .5); A.roll += (rollT - A.roll) * (1 - Math.exp(-dt * 3)); const pitch = at(TRACK.pitch, t) + lift * .035;
    body.position.copy(pos); body.quaternion.setFromEuler(eul.set(pitch, A.yaw, A.roll)); qB.copy(body.quaternion);
    S.fold = clamp(at(TRACK.fold, t) + (down ? 0 : .20 * Math.sin((ph - .56) / .44 * Math.PI)) * Math.min(1, amp), 0, 1); S.flex = (down ? 0 : .26 * Math.sin((ph - .56) / .44 * Math.PI)) * Math.min(1, amp); S.wrap = at(TRACK.wrap, t); S.rise = at(TRACK.rise, t) + (w - .5) * -.18 * amp; S.twist = clamp(-fv[0] * .045, -.38, .38) * Math.min(1, amp); S.lift = lift; S.fan = amp * (down ? 1 : -1); S.air = clamp(speed / 16, 0, 1);
    wing(1, S, 0); wing(-1, S, F.length); arms.instanceMatrix.needsUpdate = true;
    // corpo: braccia, testa che cerca chi guarda, gambe e gonna spinte da peso e velocita'
    const open = 1 - at([[0, 1], [3.6, 1], [5, 0], [25, 0], [27, 1]], t), dive = smoothstep(pitch, .35, 1), rear = smoothstep(-pitch, .02, .3), s1 = Math.sin(time * .8), rot = (n, x, y, z) => B[n].rotation.set(x, y, z);
    rot('bacino', .02 * s1, 0, 0); rot('ventre', lerp(.26, -.04, open) - rear * .06 - lift * .03, 0, 0); rot('petto', lerp(.32, -.08, open) - rear * .12 - lift * .05 + dive * -.10, 0, 0);
    for (const [k, s] of [['D', 1], ['S', -1]]) { rot('spalla' + k, lerp(-.75, -.05, open) + dive * .55 - rear * .06 + .05 * Math.sin(time * .9 + s) - lift * .05, 0, s * -(lerp(-.30, .26, open) + rear * .26 - dive * .12 + .03 * s1)); rot('gomito' + k, lerp(-1.75, -.28, open) + dive * .16 - rear * .06 + .05 * Math.sin(time * .9 - .8 + s), 0, s * lerp(.45, -.08, open)); rot('polso' + k, lerp(-.2, .18, open) + dive * .2 - rear * .35, 0, 0); }
    a.copy(cam); a.sub(pos); a.applyQuaternion(inv.copy(qB).invert()); a.y -= H * .4; const hy = clamp(Math.atan2(a.x, Math.max(.1, a.z)), -.7, .7) * face, hx = lerp(-.45, clamp(-Math.atan2(a.y, Math.max(.1, Math.hypot(a.x, a.z))), -1.15, .75), face); const hk = 1 - Math.exp(-dt * 3); A.head += (hy - A.head) * hk; A.tilt += (lerp(.62, hx, open) - A.tilt) * hk; rot('collo', A.tilt * .45, A.head * .45, 0); rot('testa', A.tilt * .55, A.head * .55, .10 * Math.sin(time * .31) * open);
    rel.set(0, -1, 0).addScaledVector(vNow, -.085).applyQuaternion(inv); const wantX = clamp(Math.atan2(-rel.z, -rel.y), -1.1, 1.1), wantZ = clamp(Math.atan2(rel.x, -rel.y), -.6, .6), sp = (k, v, want) => { A[v] += ((want - A[k]) * 26 - A[v] * 6.5) * dt; A[k] += A[v] * dt; }; sp('sx', 'vx', wantX); sp('sz', 'vz', wantZ);
    rot('gonna1', A.sx * .34, 0, A.sz * .34); rot('gonna2', A.sx * .33 - A.vx * .05, 0, A.sz * .33 - A.vz * .05); rot('gonna3', A.sx * .33 - A.vx * .10 + .07 * Math.sin(time * 1.3), 0, A.sz * .33 - A.vz * .10);
    bodyMat.uniforms.uWind.value.copy(vNow); U.uCore.value.copy(pos);
    if (t > 13.2 && t > shedAt && t < 21) { shedAt = t + .8 + rnd(); shed(1 + (rnd() * 2 | 0)); }
    fall(dt, time); iP.needsUpdate = iD.needsUpdate = iN.needsUpdate = iB.needsUpdate = true;
  };

  const seat = new Float32Array(PUFFS * 3), anchor = (i) => { const j = (i * 37) % (F.length * 2), u = seat[i * 3]; if (i % 3) a.fromBufferAttribute(iP, j).addScaledVector(b.fromBufferAttribute(iD, j), H * .16 * u); else a.set((u - .5) * .16, seat[i * 3 + 1] * .85 - .5, .02).multiplyScalar(H).applyQuaternion(qB).add(pos); };   // finche' non nasce, la voluta resta attaccata al suo punto della figura
  const burst = (kind, span, strength) => {   // volute nate sulla figura e spinte fuori e in alto
    su.uOpacity.value = strength; for (let i = 0; i < PUFFS; i++) { seat[i * 3] = rnd(); seat[i * 3 + 1] = rnd(); seat[i * 3 + 2] = kind;
      anchor(i);
      const dd = a.distanceTo(pos) / (H * .8), life = 3 + rnd() * 2, delay = (kind === 1 ? dd : 1 - dd) * span * .8 + rnd() * span * .35; sP.setXYZ(i, a.x + (rnd() - .5) * H * .08, a.y + (rnd() - .5) * H * .08, a.z + .6); sA.setXYZW(i, -Math.max(0, delay) / life, H * (.20 + rnd() * .10), (rnd() - .5) * 1.3, 1 + rnd() * .3); sB.setXY(i, rnd(), 0); vel.set([(a.x - pos.x) * .02 + (rnd() - .5) * .2, .08 + rnd() * .35, H * (.008 + rnd() * .014), life, 0], i * 5); }
    sP.needsUpdate = sA.needsUpdate = sB.needsUpdate = true; smoke.visible = !reduced && !!su.uAtlas.value;
  };
  const drift = (dt) => { let live = 0; for (let i = 0; i < PUFFS; i++) { const l = Math.min(1, sA.getX(i) + dt / vel[i * 5 + 3]); if (l < 1) live++; sA.setX(i, l); if (l <= 0) { if (seat[i * 3 + 2] === 2) { anchor(i); sP.setXYZ(i, a.x, a.y, a.z + .6); } continue; } sA.setY(i, sA.getY(i) + vel[i * 5 + 2] * dt * (1 - l)); sP.setXY(i, sP.getX(i) + vel[i * 5] * dt, sP.getY(i) + vel[i * 5 + 1] * dt); } sP.needsUpdate = sA.needsUpdate = true; if (!live) smoke.visible = false; };

  const ndc = new V3(), local = new V3(); let phase = 'waiting', t = 0, hidden = false, planned = false, out = false;
  const go = (next) => { phase = next; t = 0; };
  const rewind = () => { flap.fill(0); fv.fill(0); phase0 = 0; beat = 0; bend = 0; planned = out = false; shedAt = 0; pos.copy(home); prev.copy(home); vNow.setScalar(0); vOld.setScalar(0); acc.setScalar(0); for (const k in A) A[k] = 0; loose.forEach((l) => { l.on = false; iP.setXYZ(l.i, 0, -900, 0); }); };
  const camAt = (camera) => parent.worldToLocal(local.setFromMatrixPosition(camera.matrixWorld));
  const start = (camera) => { go('present'); rewind(); plan(camAt(camera)); A.yaw = Math.atan2(local.x - home.x, local.z - home.z); U.uMode.value = 1; U.uForm.value = 0; group.visible = true; pose(0, 1e-3, local); burst(1, 2.4, 1.6); };
  const api = {
    group, smoke, status, ready: Promise.all([jobs, art]), onBeat: null, get phase() { return phase; }, get time() { return t; }, get show() { return phase === 'present' ? Math.min(1, U.uForm.value) : phase === 'vanishing' ? U.uForm.value : 0; }, get position() { return pos; },
    reset() { go('waiting'); hidden = false; U.uForm.value = 0; rewind(); group.visible = smoke.visible = false; }, setHidden(v) { hidden = !!v; }, start,
    seek(sec, camera, step = 1 / 30) { while (t < sec && (phase === 'present' || phase === 'vanishing')) api.update(step, camera); },
    update(dt, camera) {
      if (!(dt > 0) || status.errors.length || !B) return; dt = Math.min(dt, .1); U.uTime.value += dt; t += dt;
      if (hidden) { if (phase !== 'waiting') go('gone'); group.visible = smoke.visible = false; return; }
      if (smoke.visible) { camera.getWorldDirection(su.uFwd.value); drift(dt); }
      if (phase === 'waiting') { if (t < WAIT) return; camera.updateMatrixWorld(); ndc.copy(home).project(camera); if (ndc.z < 1 && Math.abs(ndc.x) < .8 && Math.abs(ndc.y) < 1.05) start(camera); return; }
      if (phase === 'gone') return;
      camAt(camera); if (!planned && t > 8) { planned = true; plan(local); }
      const T = phase === 'vanishing' ? t + FADE : t; pose(T, dt, local);
      if (phase === 'present') { U.uForm.value = Math.max(U.uForm.value, smoothstep(t, .3, 4)); if (t >= FADE) { const keep = t - FADE; go('vanishing'); t = keep; U.uMode.value = 2; burst(2, 2.6, 2); } }
      else { U.uForm.value = 1 - smoothstep(t, .2, END - FADE); if (t >= END - FADE) { go('gone'); group.visible = false; } }
    },
    dispose() { for (const o of [group, smoke]) { o.traverse((m) => { m.geometry?.dispose(); m.material?.dispose?.(); }); o.removeFromParent(); } bodyMat?.uniforms.uMap.value.dispose(); fMat.uniforms.uMap.value?.dispose(); },
  };
  return api;
}
